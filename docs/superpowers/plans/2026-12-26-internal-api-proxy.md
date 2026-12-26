# Internal API Proxy Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The browser calls only the FE domain; the FE server forwards `/api/*` to the backend over a Docker network.

**Architecture:** A catch-all Route Handler proxies requests to `BACKEND_URL`, read per request. Both compose projects join an external network where the backend is reachable as `shorten-url-api`.

**Tech Stack:** Next.js 16.2.3 Route Handlers, `node:test` (no new dependency), Docker Compose.

**Spec:** `docs/superpowers/specs/2026-12-26-internal-api-proxy-design.md`

## Global Constraints

- Before writing code, run `npm ci` and read `node_modules/next/dist/docs/01-app/02-guides/backend-for-frontend.md` (required by `AGENTS.md`).
- Network `shorten-url-net`, alias `shorten-url-api`, `BACKEND_URL=http://shorten-url-api:8080`, default `http://localhost:8080`.
- `NEXT_PUBLIC_API_URL` must not remain in code, Dockerfile or compose file.
- The backend's database stays off `shorten-url-net`.
- Work on branch `feat/internal-api-proxy` in each repo. Do not push: a push to `main` or `master` deploys.
- `../shorten-url` has the user's uncommitted changes. Stage only `docker-compose.yml` there.

## Review Focus

- Backend down: 502 with a readable message, not a crash (Task 1).
- Backend 4xx: status and body reach the browser unchanged (Task 1).
- DELETE returning 204: an empty 204, not an error (Task 1).
- Requests from an origin the backend's CORS does not list: still work, as `Origin` is dropped (Task 1).
- Compressed backend response: no stale `content-encoding` or `content-length` (Task 1).

---

### Task 1: Proxy and FE switch-over

**Files:**
- Create: `app/api/[...path]/route.ts`, `tests/api-proxy.test.mjs`
- Modify: `lib/api.ts`, `package.json`, `Dockerfile`, `docker-compose.yml`, `README.md`

**Interfaces:**
- Consumes: the network and alias from Global Constraints.
- Produces: `GET`, `POST`, `PUT`, `PATCH`, `DELETE`, each `(request: Request) => Promise<Response>`.

- [ ] **Step 1: Create the branch and install:** `git switch -c feat/internal-api-proxy; npm ci`

- [ ] **Step 2: Write the failing tests** in `tests/api-proxy.test.mjs`. Start a `node:http` stub backend on port 0, set `process.env.BACKEND_URL` to it, and import the handlers from `../app/api/[...path]/route.ts`. Add `"test": "node --test tests/*.test.mjs"` to `package.json`. Needs Node 22.18 or later locally.

| Test | Assertions |
|---|---|
| `forwards path and query` | stub sees `/api/urls?page=0&size=20&sort=createdAt,desc` |
| `forwards method and body, drops Origin` | stub sees `POST`, `{"url":"https://example.com"}`, `content-type: application/json`, and no `origin` or `cookie` |
| `passes backend errors through` | stub sends 400 `bad url`; response is 400 with text `bad url` |
| `returns empty 204` | DELETE; status 204, empty text |
| `drops encoding headers` | stub sends gzipped JSON; body parses, no `content-encoding` or `content-length` |
| `returns 502 when backend is unreachable` | `BACKEND_URL` set to a closed port; status 502, text `Backend is unavailable` |

- [ ] **Step 3: Run** `npm test`. Expected: FAIL, module not found.

- [ ] **Step 4: Implement the route.** Build the target from the incoming URL's `pathname + search` and `process.env.BACKEND_URL || "http://localhost:8080"`, read inside the handler. Forward only `content-type` and `accept`. Buffer the body for methods other than GET. Call `fetch` with `redirect: "manual"`, `cache: "no-store"` and a 30 second timeout. Copy response headers except `content-encoding`, `content-length`, `transfer-encoding` and `connection`. Any `fetch` failure is logged and returns the 502 above.

- [ ] **Step 5: Run** `npm test`. Expected: 6 pass.

- [ ] **Step 6: Switch the FE over**
  - `lib/api.ts`: delete `BASE_URL`; call `fetch(path, ...)`.
  - `Dockerfile`: delete the `NEXT_PUBLIC_API_URL` `ARG`, `ENV` and their comment.
  - `docker-compose.yml`: delete `args`; add `environment: BACKEND_URL: http://shorten-url-api:8080`; join `shorten-url-net`, declared at top level with `external: true`.
  - `README.md`: document `BACKEND_URL`, `docker network create shorten-url-net`, and deploying the backend first.

- [ ] **Step 7: Verify**
  - `npm run lint`, `npx tsc --noEmit` and `docker compose config` exit 0 (run in parallel); then `npm run build` lists `/api/[...path]` as dynamic (`ƒ`).
  - `git grep NEXT_PUBLIC_API_URL -- ':!docs'` prints nothing.
  - Run the standalone server with `BACKEND_URL` pointing at a stub started after the build. `curl` to `/api/urls` on the FE port returns the stub's JSON, which proves the address is read at runtime.

- [ ] **Step 8: Commit** the files above plus `docs/superpowers`: `feat: proxy API calls through the frontend server`

### Task 2: Backend joins the shared network

**Files:**
- Modify: `../shorten-url/docker-compose.yml`

**Interfaces:**
- Produces: hostname `shorten-url-api`, port 8080, on `shorten-url-net`.

- [ ] **Step 1: Create the branch** in `../shorten-url`: `git switch -c feat/internal-api-proxy` (uncommitted changes carry over untouched).
- [ ] **Step 2: Edit `app`:** set `networks` to `default` (keeps access to `db`) and `shorten-url-net` with `aliases: [shorten-url-api]`. Declare `shorten-url-net` at top level with `external: true`. Leave `db` unchanged.
- [ ] **Step 3: Verify** with `docker compose config`: `app` lists both networks and the alias; `db` lists only `default`.
- [ ] **Step 4: End-to-end check** (needs Docker Desktop running): `docker network create shorten-url-net`, start the backend, then the FE. `curl http://127.0.0.1:8081/api/urls` returns the backend's JSON. If Docker is not running, report this step as not done.
- [ ] **Step 5: Commit only** `docker-compose.yml`: `feat: join shared network for frontend proxy`

## Rollout (done by the user)

1. On the server: `docker network create shorten-url-net`
2. Merge and push the backend, and wait for its deploy.
3. Merge and push the FE.
4. In the browser's network tab, confirm `/api/urls` goes to the FE domain.
