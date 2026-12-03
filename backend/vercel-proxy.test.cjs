const test = require("node:test");
const assert = require("node:assert/strict");
const proxy = require("../api/v1/[...path].js");

const originalWorkerUrl = process.env.KAWKAB_WORKER_URL;
const originalFetch = globalThis.fetch;

function mockResponse() {
  return {
    statusCode: 200,
    headers: {},
    body: null,
    setHeader(name, value) { this.headers[name.toLowerCase()] = value; return this; },
    status(code) { this.statusCode = code; return this; },
    json(value) { this.body = value; return this; },
    end(value) { this.body = value; return this; },
  };
}
function request(method, url, headers = {}, chunks = []) {
  return {
    method, url, headers,
    async *[Symbol.asyncIterator]() {
      for (const chunk of chunks) yield chunk;
    },
  };
}
test.afterEach(() => {
  if (originalWorkerUrl === undefined) delete process.env.KAWKAB_WORKER_URL;
  else process.env.KAWKAB_WORKER_URL = originalWorkerUrl;
  globalThis.fetch = originalFetch;
});

test("proxy stays disabled until its upstream is configured", async () => {
  delete process.env.KAWKAB_WORKER_URL;
  const res = mockResponse();
  await proxy(request("GET", "/api/v1/health"), res);
  assert.equal(res.statusCode, 503);
  assert.equal(res.body.error, "API_NOT_CONFIGURED");
});

test("proxy rejects methods outside the API allowlist", async () => {
  process.env.KAWKAB_WORKER_URL = "https://api.example.workers.dev";
  const res = mockResponse();
  await proxy(request("PATCH", "/api/v1/projects/123"), res);
  assert.equal(res.statusCode, 405);
  assert.match(res.headers.allow, /PUT/);
});

test("proxy forwards same-origin cookies and preserves separate Set-Cookie headers", async () => {
  process.env.KAWKAB_WORKER_URL = "https://api.example.workers.dev";
  let observed;
  globalThis.fetch = async (url, options) => {
    observed = { url: String(url), options };
    const headers = new Headers({ "content-type": "application/json" });
    headers.append("set-cookie", "session=one; Secure; HttpOnly");
    headers.append("set-cookie", "csrf=two; Secure");
    return new Response('{"ok":true}', { status: 200, headers });
  };
  const res = mockResponse();
  await proxy(request("GET", "/api/v1/health?probe=1", {
    origin: "https://kawkab-alcartoon.vercel.app",
    cookie: "old_session=abc",
    accept: "application/json",
  }), res);

  assert.equal(observed.url, "https://api.example.workers.dev/api/v1/health?probe=1");
  assert.equal(observed.options.headers.get("origin"), "https://kawkab-alcartoon.vercel.app");
  assert.equal(observed.options.headers.get("cookie"), "old_session=abc");
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.headers["set-cookie"], [
    "session=one; Secure; HttpOnly",
    "csrf=two; Secure",
  ]);
});

test("proxy enforces the same 128 KiB request body limit as the Worker", async () => {
  process.env.KAWKAB_WORKER_URL = "https://api.example.workers.dev";
  globalThis.fetch = async () => { throw new Error("fetch must not be called"); };
  const res = mockResponse();
  await proxy(request("POST", "/api/v1/auth/login", {
    origin: "https://kawkab-alcartoon.vercel.app",
    "content-type": "application/json",
  }, [Buffer.alloc(128 * 1024 + 1)]), res);
  assert.equal(res.statusCode, 413);
  assert.equal(res.body.error, "BODY_TOO_LARGE");
});
