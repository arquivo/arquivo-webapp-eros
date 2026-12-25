[![Quality Gate Status](https://sonarcloud.io/api/project_badges/measure?project=arquivo_responsive-design&metric=alert_status)](https://sonarcloud.io/summary/new_code?id=arquivo_responsive-design)

# Getting Started

## Prerequisites

- Docker and Docker Compose (recommended), OR
- Node.js 20+ (for local development)

## Configuration

Review `config/default.properties` to configure API endpoints and other settings before running the application. `config/custom-environment-variables.json` lists the settings that environment variables can override, among them:

- `SESSION_SECRET` (`session.secret`): the secret that signs the session cookie. `config/default.properties` only has a placeholder; with `NODE_ENV=production` the app refuses to start while `SESSION_SECRET` is unset or still the placeholder. Set it to a strong random value, e.g. `openssl rand -hex 32` (see [Production Mode](#production-mode)).
- `EXPRESS_TRUST_PROXY` (`express.trust.proxy`): which reverse proxies may set the client IP with `X-Forwarded-For` (Express "trust proxy"). Empty by default: no proxy is trusted. Behind a proxy, set it to the exact number of proxy hops (e.g. `1`) or to the proxy addresses/subnets (e.g. `172.16.0.0/12`). `true` is refused at startup: it would let any client choose its IP with `X-Forwarded-For`. A higher hop count, `0.0.0.0/0` or `::/0` would do the same. The tracking log and the IP sent with Archive Page Now requests come from this setting: when upgrading from a version that read `X-Forwarded-For` directly, set it in the same release, or both record the proxy's address.
- `LOGGER_LEVEL` (`logger.level`): the lowest log level written, `info` by default. `debug` writes personal data (submitted URLs, error messages): enable it only briefly, never by default in production.
- `EMBARGO_EXEMPT_DOMAINS` (`embargo.exempt.domains`): comma-separated domains whose captures skip the 1-year embargo in URL search and in the list of versions on the replay page. `blogs.sapo.pt` by default, which also covers `xpto.blogs.sapo.pt`; empty applies the embargo to every site. The match is on each capture's host, so a look-alike such as `blogs.sapo.pt.example.com` doesn't match. The app refuses to start on an entry that is not a domain name with at least two labels (`*`, `pt`, URLs, IP addresses). Page and image search and replay itself are filtered by their backends, not by this setting.

Logs go to stdout by default (`logger.type = console`). Their retention and rotation are up to the runtime environment (e.g. the container log driver), not the app. With `logger.type = file` or `daily`, the app writes the files under `logger.dir` (and rotates them daily for `daily`) but never deletes them: removing old files is also the runtime's job.

## Docker (Recommended)

The project includes a multi-stage Dockerfile optimized for both development and production environments.

### Development Mode

Run with hot-reload enabled (using nodemon):

```bash
# Start the development container
docker compose up

# Rebuild after dependency changes
docker compose up --build

# Stop containers
docker compose down

# Run the tests inside the development container
docker compose -f docker-compose.yml run node npm run test
```

The application will be available at: http://localhost:3000/

**Features:**
- Hot-reload with nodemon (code changes reflect automatically)
- Volume mounting for live development
- All devDependencies installed for testing
- Healthcheck enabled (checks every 30s)

### Production Mode

Run optimized production build:

```bash
# Build and start production container
SESSION_SECRET=$(openssl rand -hex 32) docker compose -f docker-compose.prod.yml up --build

# Run in detached mode
docker compose -f docker-compose.prod.yml up -d --build

# View logs
docker compose -f docker-compose.prod.yml logs -f

# Stop containers
docker compose -f docker-compose.prod.yml down
```

In production mode (`NODE_ENV=production`), `/switchlang` only switches the language for pages on the `backend.url` host; from any other host, such as the production compose file at http://localhost:3000, it goes to the home page and the language stays the same. The `og:image` of every page, the picture of a shared link, is also on the origin of `backend.url`: when `backend.url` is a host only reachable from inside the network, shared links get an image URL that the social networks can't fetch. The Docker image and the production compose file already set `NODE_ENV=production`; production runs outside Docker should set it too.

**Production optimizations:**
- Minimal image size (production dependencies only)
- Runs as non-root user for security
- No volume mounting (immutable container)
- Auto-restart on failure
- Healthcheck for monitoring

### Docker Architecture

The Dockerfile uses a multi-stage build:
- **base**: Node.js 20 Alpine with dumb-init and curl
- **dependencies**: Shared layer with application files
- **development**: Extends dependencies with devDependencies
- **production-deps**: Production dependencies only
- **production**: Optimized final image

### Troubleshooting

**Rebuild without cache:**
```bash
docker compose build --no-cache
```

**Access container shell:**
```bash
docker compose exec node sh
```

**View container logs:**
```bash
docker compose logs -f node
```

**Check container health:**
```bash
docker compose ps
```

## Node (Local Development)

Run directly with Node.js (requires Node.js 20+):

```bash
# Install dependencies
npm install

# Run in development mode (with auto-reload)
npm run dev

# Run in production mode
npm start

# Run tests
npm test

# Run tests with coverage
npm run test:coverage

# Run accessibility tests (WCAG 2.1 AA — no external APIs needed)
npm run test:a11y
```

## Site header and replay UI

Every page, and the replay UI around archived pages, has the same header, made from one template, script and stylesheet: see [docs/site-header.md](docs/site-header.md).

How the date pickers, the dialogs and the menus work with a keyboard: see [docs/accessibility.md](docs/accessibility.md).

The replay UI (in framed pywb and on `/wayback`) is served by this app as `/replay-ui/replay-ui.js` and `/replay-ui/replay-ui.css`. See [docs/replay-ui.md](docs/replay-ui.md) for how a replay page loads them.

## Appearance themes

Users choose Predefinido, Escuro, Retro 1995, GeoCities, Retro 2000, Retro 2005 or Sistema (which follows the operating system's light or dark setting) under Aparência, in the site header's main menu; the choice is kept in the browser, with no account or cookie.

Every colour, font family, corner radius, bevel and gradient of the interface is a theme token, a `--aru-*` custom property defined in `src/ui/tokens.css` and loaded on every page and in the replay UI: see [docs/themes.md](docs/themes.md).

## Health Check

Both Docker and production deployments include health checks that verify the application responds on port 3000. The healthcheck runs every 30 seconds with a 10-second timeout and 3 retries.

