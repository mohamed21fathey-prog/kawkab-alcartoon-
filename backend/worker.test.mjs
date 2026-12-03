import test from "node:test";
import assert from "node:assert/strict";
import worker from "./worker.js";

const origin = "https://kawkab-alcartoon.vercel.app";
const env = (db = { prepare: () => ({ first: async () => ({ ok: 1 }) }) }) => ({
  ALLOWED_ORIGIN: origin,
  DB: db,
});

test("health endpoint confirms a reachable D1 binding", async () => {
  const response = await worker.fetch(
    new Request("https://api.example.test/api/v1/health"),
    env(),
  );
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    ok: true,
    service: "kawkab-api",
    database: "connected",
  });
});

test("health endpoint fails closed when D1 is unavailable", async () => {
  const response = await worker.fetch(
    new Request("https://api.example.test/api/v1/health"),
    env({ prepare: () => ({ first: async () => { throw new Error("D1 offline"); } }) }),
  );
  assert.equal(response.status, 503);
  assert.equal((await response.json()).database, "unavailable");
});

test("preflight explicitly permits project updates with PUT", async () => {
  const response = await worker.fetch(
    new Request("https://api.example.test/api/v1/projects/example", {
      method: "OPTIONS",
      headers: {
        Origin: origin,
        "Access-Control-Request-Method": "PUT",
        "Access-Control-Request-Headers": "content-type,x-csrf-token",
      },
    }),
    env(),
  );
  assert.equal(response.status, 204);
  assert.match(response.headers.get("access-control-allow-methods") || "", /PUT/);
});

test("login rejects JSON null as a client error, not an internal error", async () => {
  const response = await worker.fetch(
    new Request("https://api.example.test/api/v1/auth/login", {
      method: "POST",
      headers: { Origin: origin, "Content-Type": "application/json" },
      body: "null",
    }),
    env(),
  );
  assert.equal(response.status, 400);
  assert.equal((await response.json()).error, "INVALID_BODY");
});

test("requests from an unexpected origin are rejected", async () => {
  const response = await worker.fetch(
    new Request("https://api.example.test/api/v1/health", {
      headers: { Origin: "https://attacker.example" },
    }),
    env(),
  );
  assert.equal(response.status, 403);
});
