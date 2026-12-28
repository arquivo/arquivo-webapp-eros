'use strict';

// The outbound requests with the real fetch, against a local server: the other tests
// of these handlers mock fetch, so they cannot tell what goes on the wire.

jest.mock('config');
const mockLogger = { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() };
jest.mock('../logger', () => () => mockLogger);

const http = require('node:http');
const config = require('config');
const archivePageNow = require('../services-archivepagenow');
const wayback = require('../wayback');

describe('outbound requests with the real fetch', () => {
    let server, origin, received, handle;

    beforeAll(async () => {
        server = http.createServer((req, res) => {
            received.push({ method: req.method, url: req.url });
            handle(req, res);
        });
        await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
        origin = `http://127.0.0.1:${server.address().port}`;
    });

    afterAll(() => new Promise(resolve => server.close(resolve)));

    beforeEach(() => {
        jest.clearAllMocks();
        received = [];
        const realGet = config.get;
        jest.spyOn(config, 'get').mockImplementation(key => ({
            'backend.url': origin,
            'pywb.url': origin + '/noFrame/replay',
        })[key] ?? realGet(key));
    });

    afterEach(() => config.get.mockRestore());

    describe('the ArchivePageNow logging request', () => {
        // Resolves once the server has answered the logging request
        const loggingRequest = () => new Promise(resolve => {
            handle = (req, res) => {
                res.end();
                resolve();
            };
        });

        it('POSTs the exact request line the backend logs', async () => {
            const answered = loggingRequest();

            archivePageNow({
                query: { url: 'http://example.com/a?b=1&c=2' },
                get: () => "Mozilla/5.0 (Test; it's)",
                ip: '::ffff:127.0.0.1',
            }, { render: jest.fn() });
            await answered;

            // ' goes out as %27 (WHATWG URL normalisation); ( ) stay literal, space is %20
            expect(received).toEqual([{
                method: 'POST',
                url: '/services/archivepagenow?url=http%3A%2F%2Fexample.com%2Fa%3Fb%3D1%26c%3D2&success=true'
                    + '&logging=true&user-agent=Mozilla%2F5.0%20(Test%3B%20it%27s)&ip=%3A%3Affff%3A127.0.0.1',
            }]);
        });

        it('logs only the name and code when the backend cannot be reached', async () => {
            const closed = http.createServer();
            await new Promise(resolve => closed.listen(0, '127.0.0.1', resolve));
            const unreachable = `http://127.0.0.1:${closed.address().port}`;
            await new Promise(resolve => closed.close(resolve));
            config.get.mockImplementation(key => key === 'backend.url' ? unreachable : 'unused');
            const logged = new Promise(resolve => mockLogger.error.mockImplementation(resolve));

            archivePageNow({ query: { url: 'http://example.com/page' }, get: () => 'agent', ip: '203.0.113.9' },
                { render: jest.fn() });

            // The errno of ECONNREFUSED depends on the OS
            expect(await logged).toMatch(new RegExp('^Backend logging failed - name: "TypeError", '
                + 'cause: \\(name: "Error", code: "ECONNREFUSED", errno: "-\\d+", syscall: "connect"\\)$'));
        });
    });

    describe('the wayback replay check', () => {
        it('follows a pywb redirect and sends the user to the URL pywb settled on', async () => {
            handle = (req, res) => {
                if (req.url === '/noFrame/replay/20230101120000/example.com') {
                    res.writeHead(302, { Location: '/noFrame/replay/20230101120000/www.example.com' }).end();
                } else {
                    // A page bigger than the socket buffers, which wayback never reads
                    res.end('x'.repeat(1024 * 1024));
                }
            };
            const redirected = new Promise(resolve => {
                wayback({ url: '/wayback/20230101120000/example.com' }, { redirect: resolve, render: jest.fn() });
            });

            expect(await redirected).toBe('/wayback/20230101120000/www.example.com');
            expect(received.map(request => request.url)).toEqual([
                '/noFrame/replay/20230101120000/example.com',
                '/noFrame/replay/20230101120000/www.example.com',
                '/noFrame/replay/20230101120000/www.example.com',
            ]);
        });

        it('renders the 404 page when pywb answers with an error', async () => {
            handle = (req, res) => res.writeHead(404).end();
            const res = { status: jest.fn().mockReturnThis() };
            const rendered = new Promise(resolve => { res.render = resolve; });

            wayback({ url: '/wayback/20230101120000/example.com' }, res);

            expect(await rendered).toBe('pages/arquivo-404');
            expect(res.status).toHaveBeenCalledWith(404);
            expect(mockLogger.error).toHaveBeenCalledWith(
                'Something went wrong while trying to fetch the replay URL. Status: 404');
        });
    });
});
