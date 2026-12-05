# Services-status-api

A small Express API + dashboard that reports the status of the Docker containers running on the host. It talks to the Docker Engine through `/var/run/docker.sock` and exposes the data as JSON, with a lightweight self-updating HTML dashboard at `/`.

## Features

- Lists all containers (running and stopped) with name, image, state, and status/uptime
- Sorts containers alphabetically by name
- Built-in dashboard that refreshes every 5 seconds
- CORS enabled so the API can be consumed from a frontend hosted elsewhere (e.g. Cloudflare Pages)
- Minimal dependencies: Express + dockerode

## API

### `GET /api/containers`

Returns a JSON array of containers:

```json
[
  {
    "name": "nginx",
    "image": "nginx:latest",
    "state": "running",
    "status": "Up 3 hours"
  },
  {
    "name": "old-worker",
    "image": "worker:1.0",
    "state": "exited",
    "status": "Exited (0) 2 days ago"
  }
]
```

### `GET /`

Serves the dashboard HTML.

## Quick start (local)

Requires Node.js 22+ and access to a Docker socket at `/var/run/docker.sock`.

```bash
npm ci
node server.js
```

The server listens on `0.0.0.0:5050`:

- Dashboard: http://localhost:5050/
- API: http://localhost:5050/api/containers

## Run with Docker

Build and run the included image, mounting the Docker socket read-only:

```bash
docker build -t services-status-api .
docker run --rm \
  -p 8093:5050 \
  --memory=64m \
  --memory-reservation=16m \
  -e NODE_OPTIONS=--max-old-space-size=48 \
  -e CORS_ALLOWED_ORIGINS="*" \
  -v /var/run/docker.sock:/var/run/docker.sock:ro \
  services-status-api
```

Or use Docker Compose:

```bash
docker compose up -d --build
```

The dashboard/API will be available at http://localhost:8093/ (change the host port in `docker-compose.yml` if needed).

> Note: the container needs the Docker socket to query container state. Mounting it `:ro` is sufficient and safer than read/write.

## Frontend / CORS

CORS is restricted to the origins listed in the `CORS_ALLOWED_ORIGINS` environment variable (comma-separated). Set it in `.env` (see `.env.example`).

For matching requests the API responds with:

```
Access-Control-Allow-Origin: <the requesting origin>
Access-Control-Allow-Methods: GET, OPTIONS
Access-Control-Allow-Headers: Content-Type
Vary: Origin
```

Matching is by hostname and protocol, so any port on those hosts is accepted (useful for local/Tailscale addresses). Requests from other origins get no `Access-Control-Allow-Origin` header and will be blocked by the browser. `OPTIONS` preflight requests are answered with `204`. Set `CORS_ALLOWED_ORIGINS=*` to allow any origin. If the variable is unset, the server defaults to `*`.

## Configuration

Copy `.env.example` to `.env` and edit it to set the allowed origins. The example uses `*` (allow any origin); replace it with your specific origins for a locked-down setup:

```bash
cp .env.example .env
```

For a local run, load the file with Node's built-in `--env-file` flag (Node 20.6+):

```bash
node --env-file=.env server.js
```

Docker Compose reads `.env` automatically for variable interpolation; `CORS_ALLOWED_ORIGINS` is passed into the container from `.env`:

```bash
docker compose up -d --build
```

- `PORT` — the service currently listens on a hardcoded port `5050` in `server.js`. The `PORT` variable in the Dockerfile/Compose file is set to `5050` to match; if you change one, change the other (and the port mapping in `docker-compose.yml`).
- `CONTAINERS` — comma-separated container names to show (e.g. `CONTAINERS=nginx,postgres`). Leave unset/empty to show all containers.
- Docker socket path — hardcoded as `/var/run/docker.sock` in `server.js`.
- Memory — the Compose service is capped at `96m` (`mem_limit`) with a `32m` soft reservation. `NODE_OPTIONS=--max-old-space-size=48` keeps Node's heap below the cap, leaving room for runtime overhead. For a plain `docker run`, the equivalent flags are shown above. If you raise/lower the cap, adjust both values together, then recreate the container with `docker compose up -d`.

## Project structure

```
.
├── server.js            # Express app, API endpoint, dashboard, CORS middleware
├── .env.example         # Example CORS_ALLOWED_ORIGINS value
├── Dockerfile           # Node 22 Alpine image
├── docker-compose.yml   # Container definition with socket mount and port mapping
├── package.json
└── README.md
```

## License

ISC — see [LICENSE](LICENSE).
