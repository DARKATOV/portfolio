import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ANTHROPIC_LIST,
  BASE,
  GOOGLE_LIST,
  OPENAI_LIST,
  ORIGIN,
  SECRETS,
  anthropicKeyFrom,
  call,
  getModels,
  jsonResponse,
  makeEnv,
} from "./_helpers.js";
import { CACHE_KEY, CACHE_TTL, bestModel, compareTargets, filterGoogleModels, filterOpenAIModels, selectAnthropicModels } from "../src/models.js";

const ids = (list) => list.map((m) => m.id);
const byProvider = (body, id) => body.providers.find((p) => p.id === id);

test("GET /api/models devuelve el contrato completo", async () => {
  const { env } = makeEnv();
  const { status, body } = await call(env, getModels());
  assert.equal(status, 200);
  assert.deepEqual(ids(body.providers), ["anthropic", "google", "openai"]);
  for (const p of body.providers) {
    assert.equal(typeof p.name, "string");
    assert.ok(p.models.length > 0);
    for (const m of p.models) assert.deepEqual(Object.keys(m).sort(), ["id", "name"]);
  }
  assert.deepEqual(body.limits, { messagesPerVisitor: 3, maxChars: 1000 });
  assert.equal(body.remaining, 3);
});

test("anthropic: lista blanca en su orden, nombre = display_name, ids no listados fuera", async () => {
  const { env } = makeEnv();
  const { body } = await call(env, getModels());
  const anthropic = byProvider(body, "anthropic");
  assert.deepEqual(ids(anthropic.models), ["claude-fable-5-2", "claude-opus-5-5", "claude-sonnet-5-5", "claude-haiku-5-5"]);
  assert.equal(anthropic.models[1].name, "Claude Opus 5.5");
});

test("anthropic: sin lista blanca se quedan los claude-* en el orden de la API", () => {
  const raw = [...ANTHROPIC_LIST.map((m) => ({ id: m.id, name: m.display_name })), { id: "otro-modelo", name: "x" }];
  const out = selectAnthropicModels(raw, { ANTHROPIC_MODELS: "", MAX_MODELS_PER_PROVIDER: "6" });
  assert.deepEqual(ids(out), ANTHROPIC_LIST.map((m) => m.id));
});

test("anthropic: models.list() pagina automáticamente", async () => {
  const { env, mock } = makeEnv({ GEMINI_API_KEY: "", OPENAI_API_KEY: "" });
  mock.on(
    (r) => r.u.host === "api.anthropic.com" && r.u.pathname === "/v1/models",
    (r) => {
      if (!r.u.searchParams.get("after_id")) {
        return jsonResponse({ data: ANTHROPIC_LIST.slice(0, 2), has_more: true, first_id: ANTHROPIC_LIST[0].id, last_id: ANTHROPIC_LIST[1].id });
      }
      return jsonResponse({ data: ANTHROPIC_LIST.slice(2), has_more: false, first_id: ANTHROPIC_LIST[2].id, last_id: ANTHROPIC_LIST.at(-1).id });
    },
  );
  const { body } = await call(env, getModels());
  assert.equal(mock.callsTo("api.anthropic.com", "/v1/models").length, 2);
  assert.deepEqual(ids(byProvider(body, "anthropic").models), ["claude-fable-5-2", "claude-opus-5-5", "claude-sonnet-5-5", "claude-haiku-5-5"]);
  const first = mock.callsTo("api.anthropic.com", "/v1/models")[0];
  assert.equal(anthropicKeyFrom(first.headers), SECRETS.ANTHROPIC_API_KEY);
});

test("google: filtra por generateContent, prefijo gemini y exclusiones; ordena por versión; tope por proveedor", async () => {
  const { env, mock } = makeEnv();
  const { body } = await call(env, getModels());
  const google = byProvider(body, "google");
  assert.deepEqual(ids(google.models), [
    "gemini-3-pro-preview",
    "gemini-2.5-pro",
    "gemini-2.5-flash",
    "gemini-2.5-flash-lite",
    "gemini-2.0-flash",
    "gemini-1.5-flash",
  ]);
  assert.equal(google.models[1].name, "Gemini 2.5 Pro");
  const listCall = mock.callsTo("generativelanguage.googleapis.com", "/v1beta/models")[0];
  assert.equal(listCall.u.searchParams.get("pageSize"), "1000");
  assert.equal(listCall.headers.get("x-goog-api-key"), SECRETS.GEMINI_API_KEY);
  assert.equal(listCall.u.searchParams.get("key"), null, "la clave no debe ir en la URL");
});

test("google: lista blanca GEMINI_MODELS y tope MAX_MODELS_PER_PROVIDER", () => {
  const allow = filterGoogleModels(GOOGLE_LIST, { GEMINI_MODELS: "gemini-2.0-flash, gemini-2.5-flash, gemini-2.5-flash-preview-tts", MAX_MODELS_PER_PROVIDER: "6" });
  assert.deepEqual(ids(allow), ["gemini-2.5-flash", "gemini-2.0-flash"]);
  const capped = filterGoogleModels(GOOGLE_LIST, { GEMINI_MODELS: "", MAX_MODELS_PER_PROVIDER: "2" });
  assert.deepEqual(ids(capped), ["gemini-3-pro-preview", "gemini-2.5-pro"]);
});

test("openai: incluye gpt-/o*/chatgpt-, excluye especiales, snapshots y -pro; ordena por created", async () => {
  const { env, mock } = makeEnv();
  const { body } = await call(env, getModels());
  const openai = byProvider(body, "openai");
  assert.deepEqual(ids(openai.models), ["gpt-5", "gpt-5-mini", "o4-mini", "chatgpt-4o-latest"]);
  assert.equal(openai.models[0].name, "gpt-5");
  const listCall = mock.callsTo("api.openai.com", "/v1/models")[0];
  assert.equal(listCall.headers.get("authorization"), `Bearer ${SECRETS.OPENAI_API_KEY}`);
});

test("openai: lista blanca OPENAI_MODELS y tope", () => {
  const allow = filterOpenAIModels(OPENAI_LIST, { OPENAI_MODELS: "o4-mini,gpt-5-2025-08-07", MAX_MODELS_PER_PROVIDER: "6" });
  assert.deepEqual(ids(allow), ["o4-mini"]);
  const capped = filterOpenAIModels(OPENAI_LIST, { OPENAI_MODELS: "", MAX_MODELS_PER_PROVIDER: "2" });
  assert.deepEqual(ids(capped), ["gpt-5", "gpt-5-mini"]);
});

test("solo aparecen proveedores con clave configurada", async () => {
  const { env, mock } = makeEnv({ ANTHROPIC_API_KEY: "", OPENAI_API_KEY: undefined });
  const { body } = await call(env, getModels());
  assert.deepEqual(ids(body.providers), ["google"]);
  assert.equal(mock.callsTo("api.anthropic.com").length, 0);
  assert.equal(mock.callsTo("api.openai.com").length, 0);
});

test("sin ninguna clave: 200 con providers vacío", async () => {
  const { env } = makeEnv({ ANTHROPIC_API_KEY: "", GEMINI_API_KEY: "", OPENAI_API_KEY: "" });
  const { status, body } = await call(env, getModels());
  assert.equal(status, 200);
  assert.deepEqual(body.providers, []);
});

test("si falla el listado de un proveedor se omite, sin romper la respuesta", async () => {
  const { env, mock, kv } = makeEnv();
  mock.on((r) => r.u.host === "api.openai.com" && r.u.pathname === "/v1/models", () => jsonResponse({ error: { message: `bad key ${SECRETS.OPENAI_API_KEY}` } }, 401));
  mock.on((r) => r.u.host === "generativelanguage.googleapis.com" && r.method === "GET", () => {
    throw new TypeError("network down");
  });
  const { status, body, text } = await call(env, getModels());
  assert.equal(status, 200);
  assert.deepEqual(ids(body.providers), ["anthropic"]);
  assert.ok(!text.includes(SECRETS.OPENAI_API_KEY));
  // Con fallos parciales la caché dura poco (para reintentar pronto).
  const put = kv.puts.find((p) => p.key === CACHE_KEY);
  assert.ok(put.opts.expirationTtl < CACHE_TTL);
});

test("la lista se cachea en KV (models:v1, 6 h) y no se vuelve a pedir", async () => {
  const { env, mock, kv } = makeEnv();
  await call(env, getModels());
  const listCalls = mock.calls.length;
  assert.equal(listCalls, 3, "una llamada de listado por proveedor");
  const put = kv.puts.find((p) => p.key === CACHE_KEY);
  assert.ok(put, "debe guardar models:v1");
  assert.equal(put.opts.expirationTtl, 21600);
  for (const secret of Object.values(SECRETS)) assert.ok(!put.value.includes(secret), "la caché no guarda secretos");

  const second = await call(env, getModels({ ip: "198.51.100.9" }));
  assert.equal(second.status, 200);
  assert.equal(mock.calls.length, listCalls, "la segunda petición sale de la caché");
});

test("la caché se ignora si cambia la configuración de claves", async () => {
  const { env, mock } = makeEnv({ OPENAI_API_KEY: "" });
  const first = await call(env, getModels());
  assert.deepEqual(ids(first.body.providers), ["anthropic", "google"]);
  env.OPENAI_API_KEY = SECRETS.OPENAI_API_KEY;
  mock.reset();
  const second = await call(env, getModels());
  assert.deepEqual(ids(second.body.providers), ["anthropic", "google", "openai"]);
  assert.ok(mock.calls.length > 0);
});

test("compareTargets: el mejor modelo de cada compañía, uno por proveedor, en orden y con tope", () => {
  const providers = [
    { id: "anthropic", models: [{ id: "claude-fable-5-2" }, { id: "claude-haiku-5-5" }] },
    { id: "google", models: [{ id: "gemini-3-flash" }, { id: "gemini-3-pro" }] },
    { id: "openai", models: [{ id: "gpt-5-mini" }, { id: "gpt-5" }] },
    { id: "xai", models: [{ id: "grok-4-fast" }, { id: "grok-4" }] },
    { id: "zai", models: [{ id: "glm-4.5-flash" }] },
  ];
  const pick = (max, env) => compareTargets(providers, max, env).map((t) => `${t.provider.id}/${t.model.id}`);
  assert.deepEqual(pick(12), ["anthropic/claude-fable-5-2", "google/gemini-3-pro", "openai/gpt-5", "xai/grok-4", "zai/glm-4.5-flash"]);
  assert.deepEqual(pick(2), ["anthropic/claude-fable-5-2", "google/gemini-3-pro"]);
  // <PROVEEDOR>_BEST manda si el modelo está en la lista; si no, se ignora.
  assert.deepEqual(pick(12, { ANTHROPIC_BEST: "claude-haiku-5-5", OPENAI_BEST: "no-existe" }).slice(0, 3),
    ["anthropic/claude-haiku-5-5", "google/gemini-3-pro", "openai/gpt-5"]);
});

test("bestModel: evita variantes ligeras (mini, nano, lite, flash, fast, haiku, air)", () => {
  const ids = ["x-mini", "x-nano", "x-flash-lite", "x-fast", "claude-haiku-5-5", "glm-4.5-air", "x-pro"];
  assert.equal(bestModel({ id: "p", models: ids.map((id) => ({ id })) }).id, "x-pro");
  assert.equal(bestModel({ id: "p", models: [{ id: "a-mini" }, { id: "b-nano" }] }).id, "a-mini");
});

test("rutas: 404 desconocida, 405 método incorrecto", async () => {
  const { env } = makeEnv();
  const notFound = await call(env, new Request(`${BASE}/otra`, { headers: { origin: ORIGIN } }));
  assert.equal(notFound.status, 404);
  const wrong1 = await call(env, new Request(`${BASE}/api/models`, { method: "POST", headers: { origin: ORIGIN }, body: "{}" }));
  assert.equal(wrong1.status, 405);
  assert.match(wrong1.headers.get("allow"), /GET/);
  const wrong2 = await call(env, new Request(`${BASE}/api/chat`, { method: "GET", headers: { origin: ORIGIN } }));
  assert.equal(wrong2.status, 405);
  assert.match(wrong2.headers.get("allow"), /POST/);
});
