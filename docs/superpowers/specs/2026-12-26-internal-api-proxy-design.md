# Internal API proxy: design

Status: approved 2026-12-26

## Intent

The browser should only call the FE's public domain. The FE server forwards
`/api/*` to the backend over a Docker network, so the UI no longer uses the
backend's public domain for API calls.

## Goals

- `lib/api.ts` uses relative `/api/...` paths.
- `app/api/[...path]/route.ts` forwards method, query, body and status to
  `BACKEND_URL`, which is read at runtime. It returns 502 if the backend is
  unreachable.
- The browser's `Origin` header is not forwarded, so the backend's CORS filter
  does not reject proxied requests.
- `NEXT_PUBLIC_API_URL` is removed from the code, Dockerfile and compose file.
- Both compose projects join the external network `shorten-url-net`. The backend
  `app` service has the alias `shorten-url-api`. The database stays off it.

## Non-goals

- Changing short link redirects (`/{shortCode}`), which stay on the backend's
  public domain.
- Changing the backend's `app.base-url` or CORS configuration.
- Blocking public `/api/*` on the backend domain.

## Constraints

- The two repos deploy separately with `docker compose up --build -d`.
- `docker network create shorten-url-net` must be run once on the server before
  deploying. The backend is deployed before the FE.
- Local development without Docker defaults to `http://localhost:8080`.

## Approaches

1. **Route Handler (chosen):** runtime configuration and control over headers,
   for a small amount of code.
2. **Next.js `rewrites`:** less code, but the destination is fixed at build time
   and the browser's `Origin` is forwarded.
3. **Nginx container:** same result with one more service to run.

## Left to the builder

Exact header filtering, error body wording and test method.
