'use strict';

// e2e/contrast.js, which the colour-contrast and focus specs (e2e/webapp/accessibility)
// use to measure what axe leaves undecided: the layers it reads at a point, and the
// lowest contrast of a colour over them, gradients included.

const { parseColour, contrastRatio, layersAt, lowestContrast } = require('../e2e/contrast');

const WHITE = parseColour('rgb(255, 255, 255)');
const BLACK = parseColour('rgb(0, 0, 0)');

/**
 * The layers layersAt reads at one point over elements with these computed background
 * colours and images, from the top down, with a stand-in for the page's document.
 */
function layersOver(elements) {
    const styles = new Map(elements.map((style) => [style, {
        opacity: '1',
        backgroundColor: 'rgba(0, 0, 0, 0)',
        backgroundImage: 'none',
        backgroundPosition: '0% 0%',
        ...style,
    }]));
    global.document = { elementsFromPoint: () => elements };
    global.getComputedStyle = (element, pseudo) => (pseudo ? { content: 'none' } : styles.get(element));
    try {
        return layersAt([{ x: 0, y: 0 }])[0];
    } finally {
        delete global.document;
        delete global.getComputedStyle;
    }
}

const bar = (backgroundImage) => layersOver([{ backgroundImage, backgroundColor: 'rgb(10, 36, 106)' }]);

describe('layersAt', () => {
    it('records no gradient for a plain background colour or an image file', () => {
        expect(bar('none')[0].gradient).toBeUndefined();
        expect(bar('url("magnifier.svg")')[0]).toMatchObject({ image: 'magnifier.svg', gradient: undefined });
    });

    it('records the colour stops of a gradient', () => {
        expect(bar('linear-gradient(to right, rgb(10, 36, 106), rgb(42, 90, 150))')[0].gradient)
            .toEqual(['rgb(10, 36, 106)', 'rgb(42, 90, 150)']);
        expect(bar('radial-gradient(circle, rgba(0, 0, 0, 0) 0%, color(srgb 1 1 1) calc(50% + 2px))')[0].gradient)
            .toEqual(['rgba(0, 0, 0, 0)', 'color(srgb 1 1 1)']);
    });

    it.each([
        ['a colour in another notation', 'linear-gradient(to right, rgb(10, 36, 106), oklch(0.9 0.05 250))'],
        ['a colour in another colour space', 'linear-gradient(rgb(10, 36, 106), color(display-p3 1 1 1))'],
        ['another interpolation space', 'linear-gradient(in oklab to right, rgb(10, 36, 106), rgb(42, 90, 150))'],
        ['several gradients', 'linear-gradient(rgb(0, 0, 0), rgb(1, 1, 1)), linear-gradient(rgb(2, 2, 2), rgb(3, 3, 3))'],
        ['a gradient over an image', 'url("magnifier.svg"), linear-gradient(rgb(0, 0, 0), rgb(1, 1, 1))'],
    ])('marks a gradient it can\'t read, with %s, as unreadable', (_, image) => {
        expect(bar(image)[0].gradient).toBeNull();
    });
});

describe('lowestContrast', () => {
    it('is the contrast on the background colour when there is no gradient', () => {
        const lowest = lowestContrast(WHITE, bar('none'));

        expect(lowest.ratio).toBeCloseTo(contrastRatio(WHITE, parseColour('rgb(10, 36, 106)')), 5);
    });

    it('measures every stop of a gradient, inner stops included', () => {
        const lowest = lowestContrast(WHITE, bar('linear-gradient(to right, rgb(10, 36, 106), rgb(192, 192, 192), rgb(42, 90, 150))'));

        expect(lowest.ratio).toBeCloseTo(1.82, 2);
        expect(lowest.background).toEqual({ r: 192, g: 192, b: 192, a: 1 });
    });

    it('measures between the stops, where a mix of two colours can be darker than both', () => {
        const ends = ['rgb(255, 0, 0)', 'rgb(0, 255, 0)'].map((stop) => contrastRatio(BLACK, parseColour(stop)));
        const lowest = lowestContrast(BLACK, bar('linear-gradient(rgb(255, 0, 0), rgb(0, 255, 0))'));

        expect(lowest.ratio).toBeLessThan(Math.min(...ends));
    });

    it('composites a translucent stop over the colour below it', () => {
        const lowest = lowestContrast(WHITE, bar('linear-gradient(rgba(255, 255, 255, 0), rgba(255, 255, 255, 0.5))'));

        expect(lowest.ratio).toBeLessThan(contrastRatio(WHITE, parseColour('rgb(10, 36, 106)')));
        expect(lowest.background).toEqual({ r: 132.5, g: 145.5, b: 180.5, a: 1 });
    });

    it('mixes the stops premultiplied by their alpha, as browsers draw them', () => {
        // From transparent to white over a white page is white all along; mixed without
        // the alpha, the steps would be greys.
        const page = layersOver([{ backgroundImage: 'linear-gradient(rgba(0, 0, 0, 0), rgb(255, 255, 255))', backgroundColor: 'rgb(255, 255, 255)' }]);

        expect(lowestContrast(BLACK, page).ratio).toBeCloseTo(21, 5);
    });

    it('can\'t tell over a gradient it can\'t read', () => {
        expect(lowestContrast(WHITE, bar('linear-gradient(rgb(10, 36, 106), oklch(0.9 0.05 250))'))).toBeUndefined();
    });
});
