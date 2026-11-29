import { test } from "node:test";
import assert from "node:assert/strict";
import { BASE, call, getModels, makeEnv } from "./_helpers.js";

function options(origin, path = "/api/chat") {
  const headers = { "access-control-request-method": "POST", "access-control-request-headers": "content-type" };
  if (origin) headers.origin = origin;
  return new Request(`${BASE}${path}`, { method: "OPTIONS", headers });
}

test("preflight desde origen permitido → 204 con cabeceras CORS", async () => {
  const { env } = makeEnv();
  for (const origin of ["https://atoperez.dev", "https://darkatov.github.io", "http://localhost:8766", "http://127.0.0.1:8766"]) {
    const { status, headers } = await call(env, options(origin));
    assert.equal(status, 204, origin);
    assert.equal(headers.get("access-control-allow-origin"), origin);
    assert.match(headers.get("access-control-allow-methods"), /POST/);
    assert.match(headers.get("access-control-allow-headers"), /content-type/i);
    assert.match(headers.get("vary"), /Origin/);
  }
});

test("preflight desde origen no permitido → 403 sin Access-Control-Allow-Origin", async () => {
  const { env } = makeEnv();
  const { status, headers, body } = await call(env, options("https://evil.example"));
  assert.equal(status, 403);
  assert.equal(headers.get("access-control-allow-origin"), null);
  assert.equal(body.error, "origin");
  assert.match(headers.get("vary"), /Origin/);
});

test("preflight sin Origin → 403", async () => {
  const { env } = makeEnv();
  const { status } = await call(env, options(null));
  assert.equal(status, 403);
});

test("GET desde origen permitido incluye Access-Control-Allow-Origin y Vary", async () => {
  const { env } = makeEnv();
  const { status, headers } = await call(env, getModels({ origin: "https://darkatov.github.io" }));
  assert.equal(status, 200);
  assert.equal(headers.get("access-control-allow-origin"), "https://darkatov.github.io");
  assert.match(headers.get("vary"), /Origin/);
});

test("GET desde origen no permitido → 403 y sin cabecera CORS", async () => {
  const { env, mock } = makeEnv();
  const { status, headers, body } = await call(env, getModels({ origin: "https://atoperez.dev.evil.example" }));
  assert.equal(status, 403);
  assert.equal(body.error, "origin");
  assert.equal(headers.get("access-control-allow-origin"), null);
  assert.equal(mock.calls.length, 0, "no debe llamar a ningún proveedor");
});

test("petición sin Origin (no navegador) se atiende pero sin cabecera CORS", async () => {
  const { env } = makeEnv();
  const { status, headers } = await call(env, getModels({ origin: null }));
  assert.equal(status, 200);
  assert.equal(headers.get("access-control-allow-origin"), null);
  assert.match(headers.get("vary"), /Origin/);
});

test("ALLOWED_ORIGINS personalizado sustituye a la lista por defecto", async () => {
  const { env } = makeEnv({ ALLOWED_ORIGINS: "https://otra.example, http://localhost:3000/" });
  assert.equal((await call(env, options("https://otra.example"))).status, 204);
  assert.equal((await call(env, options("http://localhost:3000"))).status, 204);
  assert.equal((await call(env, options("https://atoperez.dev"))).status, 403);
});

test("ALLOWED_ORIGINS vacío usa la lista por defecto", async () => {
  const { env } = makeEnv({ ALLOWED_ORIGINS: "" });
  assert.equal((await call(env, options("https://atoperez.dev"))).status, 204);
  assert.equal((await call(env, options("https://evil.example"))).status, 403);
});

test("cabeceras de seguridad en las respuestas JSON", async () => {
  const { env } = makeEnv();
  const { headers } = await call(env, getModels());
  assert.match(headers.get("content-type"), /^application\/json/);
  assert.equal(headers.get("x-content-type-options"), "nosniff");
  assert.equal(headers.get("cache-control"), "no-store");
});
