import assert from "node:assert/strict";
import { createServer } from "node:http";
import { after, before, beforeEach, test } from "node:test";

import { GET } from "../app/[shortCode]/route.ts";

const FE = "https://fe.example";

let server;
let seen;
let respond;

before(async () => {
  server = createServer((req, res) => {
    seen = { method: req.method, url: req.url, headers: req.headers };
    respond(res);
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  process.env.BACKEND_URL = `http://127.0.0.1:${server.address().port}`;
});

after(() => {
  server.closeAllConnections();
  server.close();
});

beforeEach(() => {
  seen = undefined;
  respond = (res) => {
    res.writeHead(302, { Location: "https://example.com/target?a=1" });
    res.end();
  };
});

function visit(path, headers = {}) {
  const url = new URL(path, FE);
  return GET(new Request(url, { headers }), {
    params: Promise.resolve({ shortCode: url.pathname.slice(1) }),
  });
}

test("passes the backend's redirect to the browser", async () => {
  const res = await visit("/9WIo12nlDJa");
  assert.equal(seen.url, "/9WIo12nlDJa");
  assert.equal(res.status, 302);
  assert.equal(res.headers.get("location"), "https://example.com/target?a=1");
});

test("forwards Referer and User-Agent for click stats", async () => {
  await visit("/abc", {
    Referer: "https://news.example/",
    "User-Agent": "TestBrowser/1.0",
    Cookie: "a=b",
  });
  assert.equal(seen.headers.referer, "https://news.example/");
  assert.equal(seen.headers["user-agent"], "TestBrowser/1.0");
  assert.equal(seen.headers.cookie, undefined);
});

test("passes 404 and 410 through", async () => {
  for (const status of [404, 410]) {
    respond = (res) => {
      res.statusCode = status;
      res.end();
    };
    assert.equal((await visit("/abc")).status, status);
  }
});

test("rejects invalid codes without calling the backend", async () => {
  for (const path of ["/robots.txt", "/abcdefghijkl", "/a-b", "/api%2Furls"]) {
    assert.equal((await visit(path)).status, 404, path);
    assert.equal(seen, undefined, path);
  }
});
