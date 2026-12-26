# shorten-url-fe

Frontend web for the **shorten-url** project.

## Tech

- Next.js (TypeScript)

## Development

```bash
npm install
npm run dev
```

Open http://localhost:3000

## Environment

The browser only calls this app. The server forwards `/api/*` and short links (`/{shortCode}`) to the backend.

For short links to use this app's domain, set the backend's `app.base-url` (`APP_BASE_URL`) to it.

| Variable | Default | Description |
|---|---|---|
| `BACKEND_URL` | `http://localhost:8080` | Backend address, read by the server at runtime |

For local development, set it in `.env.local` if the backend runs elsewhere.

## Deploy with Docker

The frontend reaches the backend over a shared Docker network. Create it once per host:

```bash
docker network create shorten-url-net
```

Start the backend first, then the frontend:

```bash
docker compose up --build -d
```

## Build

```bash
npm run build
npm run start
```