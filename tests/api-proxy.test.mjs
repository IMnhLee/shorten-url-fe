import assert from "node:assert/strict";
import { createServer } from "node:http";
import { after, before, beforeEach, test } from "node:test";
import { gzipSync } from "node:zlib";

import { DELETE, GET, POST } from "../app/api/[...path]/route.ts";

const FE = "https://fe.example";

let server;
let backendUrl;
let seen;
let respond;

before(async () => {
  server = createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    seen = {
      method: req.method,
      url: req.url,
      headers: req.headers,
      body: Buffer.concat(chunks).toString(),
    };
    respond(res);
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  backendUrl = `http://127.0.0.1:${server.address().port}`;
});

after(() => {
  server.closeAllConnections();
  server.close();
});

beforeEach(() => {
  process.env.BACKEND_URL = backendUrl;
  seen = undefined;
  respond = (res) => res.end("{}");
});

test("forwards path and query", async () => {
  await GET(new Request(`${FE}/api/urls?page=0&size=20&sort=createdAt,desc`));
  assert.equal(seen.method, "GET");
  assert.equal(seen.url, "/api/urls?page=0&size=20&sort=createdAt,desc");
});

// Next.js answers HEAD by calling the exported GET handler.
test("forwards HEAD without a body", async () => {
  const res = await GET(new Request(`${FE}/api/urls`, { method: "HEAD" }));
  assert.equal(res.status, 200);
  assert.equal(seen.method, "HEAD");
});

test("forwards method and body, drops Origin", async () => {
  const body = JSON.stringify({ url: "https://example.com" });
  await POST(
    new Request(`${FE}/api/urls`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: "http://localhost:3000",
        Cookie: "a=b",
      },
      body,
    })
  );
  assert.equal(seen.method, "POST");
  assert.equal(seen.body, body);
  assert.equal(seen.headers["content-type"], "application/json");
  assert.equal(seen.headers.origin, undefined);
  assert.equal(seen.headers.cookie, undefined);
});

test("passes backend errors through", async () => {
  respond = (res) => {
    res.statusCode = 400;
    res.end("bad url");
  };
  const res = await GET(new Request(`${FE}/api/urls`));
  assert.equal(res.status, 400);
  assert.equal(await res.text(), "bad url");
});

test("returns empty 204", async () => {
  respond = (res) => {
    res.statusCode = 204;
    res.end();
  };
  const res = await DELETE(
    new Request(`${FE}/api/urls/abc`, { method: "DELETE" })
  );
  assert.equal(seen.method, "DELETE");
  assert.equal(res.status, 204);
  assert.equal(await res.text(), "");
});

test("drops encoding headers", async () => {
  respond = (res) => {
    const body = gzipSync(JSON.stringify({ ok: true }));
    res.setHeader("Content-Type", "application/json");
    res.setHeader("Content-Encoding", "gzip");
    res.setHeader("Content-Length", body.length);
    res.end(body);
  };
  const res = await GET(new Request(`${FE}/api/urls`));
  assert.equal(res.headers.get("content-type"), "application/json");
  assert.equal(res.headers.get("content-encoding"), null);
  assert.equal(res.headers.get("content-length"), null);
  assert.deepEqual(await res.json(), { ok: true });
});

test("returns 502 when backend is unreachable", async () => {
  const closed = createServer();
  await new Promise((resolve) => closed.listen(0, "127.0.0.1", resolve));
  const { port } = closed.address();
  await new Promise((resolve) => closed.close(resolve));
  process.env.BACKEND_URL = `http://127.0.0.1:${port}`;

  const res = await GET(new Request(`${FE}/api/urls`));
  assert.equal(res.status, 502);
  assert.equal(await res.text(), "Backend is unavailable");
});
