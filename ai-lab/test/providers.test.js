// Proveedores compatibles con OpenAI añadidos: xAI (Grok), Moonshot (Kimi) y Z.ai (GLM).

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  COMPATIBLE,
  EXTRA_SECRETS,
  MOONSHOT_LIST,
  XAI_LIST,
  ZAI_LIST,
  call,
  compare,
  getModels,
  isCompatibleChat,
  jsonResponse,
  makeEnv,
  postChat,
  single,
} from "./_helpers.js";
import { SYSTEM } from "../src/providers/common.js";
import { ZAI_DEFAULT_MODEL, filterMoonshotModels, filterXaiModels, filterZaiModels } from "../src/models.js";

const ids = (list) => list.map((m) => m.id);
const byProvider = (body, id) => body.providers.find((p) => p.id === id);
const listCall = (mock, id) => mock.callsTo(COMPATIBLE[id].host, `${COMPATIBLE[id].base}/models`)[0];
const NEW = [
  ["xai", "XAI_API_KEY", "grok-4"],
  ["moonshot", "MOONSHOT_API_KEY", "kimi-latest"],
  ["zai", "ZAI_API_KEY", "glm-4.5-flash"],
];
const env6 = (overrides = {}) => makeEnv({ ...EXTRA_SECRETS, ...overrides });

// ---------- Listado y filtros ----------

test("con las claves nuevas aparecen xai, moonshot y zai detrás de openai, con nombre e ids filtrados", async () => {
  const { env, mock } = env6();
  const { status, body } = await call(env, getModels());
  assert.equal(status, 200);
  assert.deepEqual(ids(body.providers), ["anthropic", "google", "openai", "xai", "moonshot", "zai"]);
  assert.equal(byProvider(body, "xai").name, "xAI · Grok");
  assert.equal(byProvider(body, "moonshot").name, "Moonshot · Kimi");
  assert.equal(byProvider(body, "zai").name, "Z.ai · GLM");
  // Más reciente primero por `created`; sin imagen/visión/vídeo/tts ni ids ajenos.
  assert.deepEqual(ids(byProvider(body, "xai").models), ["grok-4-fast", "grok-4", "grok-3-mini"]);
  assert.deepEqual(ids(byProvider(body, "moonshot").models), ["kimi-k2-thinking", "kimi-k2-0905-preview", "kimi-latest", "moonshot-v1-8k"]);
  // Sin `created`: orden de la API; fuera variantes "v", voz y no-glm.
  assert.deepEqual(ids(byProvider(body, "zai").models), ["glm-4.6", "glm-4.5", "glm-4.5-flash"]);
  for (const id of ["xai", "moonshot", "zai"]) {
    for (const m of byProvider(body, id).models) assert.equal(m.name, m.id);
  }
  for (const [id, secret] of NEW) {
    const req = listCall(mock, id);
    assert.equal(req.method, "GET");
    assert.equal(req.headers.get("authorization"), `Bearer ${EXTRA_SECRETS[secret]}`);
  }
});

test("listas blancas XAI_MODELS / MOONSHOT_MODELS / ZAI_MODELS y tope por proveedor", () => {
  const base = { MAX_MODELS_PER_PROVIDER: "6" };
  assert.deepEqual(ids(filterXaiModels(XAI_LIST, { ...base, XAI_MODELS: "grok-3-mini, grok-2-vision-1212" })), ["grok-3-mini"]);
  assert.deepEqual(ids(filterMoonshotModels(MOONSHOT_LIST, { ...base, MOONSHOT_MODELS: "kimi-latest,moonshot-v1-8k-vision-preview" })), ["kimi-latest"]);
  assert.deepEqual(ids(filterZaiModels(ZAI_LIST, { ...base, ZAI_MODELS: "glm-4.5-flash" })), ["glm-4.5-flash"]);
  assert.deepEqual(ids(filterXaiModels(XAI_LIST, { MAX_MODELS_PER_PROVIDER: "1" })), ["grok-4-fast"]);
  assert.deepEqual(ids(filterMoonshotModels(MOONSHOT_LIST, { MAX_MODELS_PER_PROVIDER: "2" })), ["kimi-k2-thinking", "kimi-k2-0905-preview"]);
});

test("z.ai: si el listado falla o queda vacío se usa ZAI_MODELS (por defecto glm-4.5-flash)", async () => {
  // Fallo HTTP, sin ZAI_MODELS → modelo gratuito por defecto.
  const failing = env6({ ZAI_MODELS: undefined });
  failing.mock.on((r) => r.u.host === "api.z.ai" && r.method === "GET", () => jsonResponse({ error: { message: "x" } }, 500));
  const a = await call(failing.env, getModels());
  assert.deepEqual(ids(byProvider(a.body, "zai").models), [ZAI_DEFAULT_MODEL]);
  assert.equal(ZAI_DEFAULT_MODEL, "glm-4.5-flash");

  // Error de red con ZAI_MODELS → esa lista.
  const offline = env6({ ZAI_MODELS: "glm-4.6, glm-4.5-flash" });
  offline.mock.on((r) => r.u.host === "api.z.ai" && r.method === "GET", () => {
    throw new TypeError("network down");
  });
  const b = await call(offline.env, getModels());
  assert.deepEqual(ids(byProvider(b.body, "zai").models), ["glm-4.6", "glm-4.5-flash"]);
  // Los demás proveedores no se ven afectados.
  assert.deepEqual(ids(b.body.providers), ["anthropic", "google", "openai", "xai", "moonshot", "zai"]);

  // Listado vacío (o sin ningún glm- válido) → respaldo.
  assert.deepEqual(ids(filterZaiModels([], {})), [ZAI_DEFAULT_MODEL]);
  assert.deepEqual(ids(filterZaiModels([{ id: "glm-4.5v" }, { id: "cogview-4" }], {})), [ZAI_DEFAULT_MODEL]);

  // El modelo de respaldo se puede usar en un mensaje.
  const chat = await call(failing.env, postChat(single("zai", "glm-4.5-flash")));
  assert.equal(chat.status, 200);
  assert.equal(chat.body.results[0].text, "Hola desde glm-4.5-flash");
});

test("xai o moonshot: si falla su listado se omite solo ese proveedor", async () => {
  const { env, mock } = env6();
  mock.on((r) => r.u.host === "api.x.ai" && r.method === "GET", () => jsonResponse({ error: { message: `bad ${EXTRA_SECRETS.XAI_API_KEY}` } }, 401));
  const { status, body, text } = await call(env, getModels());
  assert.equal(status, 200);
  assert.deepEqual(ids(body.providers), ["anthropic", "google", "openai", "moonshot", "zai"]);
  assert.ok(!text.includes(EXTRA_SECRETS.XAI_API_KEY));
});

test("la caché se invalida al añadir una clave nueva o cambiar su lista blanca", async () => {
  const { env, mock } = makeEnv();
  assert.deepEqual(ids((await call(env, getModels())).body.providers), ["anthropic", "google", "openai"]);
  env.MOONSHOT_API_KEY = EXTRA_SECRETS.MOONSHOT_API_KEY;
  mock.reset();
  assert.deepEqual(ids((await call(env, getModels())).body.providers), ["anthropic", "google", "openai", "moonshot"]);
  assert.ok(mock.calls.length > 0);

  env.MOONSHOT_MODELS = "kimi-latest";
  mock.reset();
  const third = await call(env, getModels());
  assert.ok(mock.calls.length > 0, "cambiar MOONSHOT_MODELS rehace la lista");
  assert.deepEqual(ids(byProvider(third.body, "moonshot").models), ["kimi-latest"]);
});

// ---------- Forma de la petición ----------

test("single xai/moonshot/zai: POST {base}/chat/completions con Bearer, system+user y max_tokens 2048", async () => {
  for (const [id, secret, model] of NEW) {
    const { env, mock } = env6();
    const { status, body } = await call(env, postChat(single(id, model, `Hola ${id}`)));
    assert.equal(status, 200, id);
    const r = body.results[0];
    assert.equal(r.provider, id);
    assert.equal(r.model, model);
    assert.equal(r.modelName, model);
    assert.equal(r.ok, true);
    assert.equal(r.text, `Hola desde ${model}`);

    const [req] = mock.calls.filter(isCompatibleChat(id));
    assert.ok(req, `${id}: debe llamar a chat/completions`);
    assert.equal(req.url, `https://${COMPATIBLE[id].host}${COMPATIBLE[id].base}/chat/completions`);
    assert.equal(req.headers.get("authorization"), `Bearer ${EXTRA_SECRETS[secret]}`);
    assert.equal(req.headers.get("content-type"), "application/json");
    const sent = req.json();
    assert.equal(sent.model, model);
    assert.deepEqual(sent.messages, [
      { role: "system", content: SYSTEM },
      { role: "user", content: `Hola ${id}` },
    ]);
    assert.equal(sent.max_tokens, 2048);
    assert.ok(!("max_completion_tokens" in sent), id);
  }
});

test("compatibles: errores HTTP, filtros y vacíos → mensajes cortos sin el cuerpo del proveedor", async () => {
  const cases = [
    [() => jsonResponse({ error: { message: `detalle interno ${EXTRA_SECRETS.XAI_API_KEY}` } }, 429), /saturado/],
    [() => jsonResponse({ error: { message: "detalle interno" } }, 401), /configuración/],
    [() => jsonResponse({ error: { message: "detalle interno" } }, 503), /no está disponible/],
    [() => jsonResponse({ choices: [{ message: { role: "assistant", content: "" }, finish_reason: "sensitive" }] }), /seguridad/],
    [() => jsonResponse({ choices: [{ message: { role: "assistant", content: "" }, finish_reason: "length" }] }), /longitud/],
    [() => jsonResponse({ choices: [] }), /no ha devuelto texto/],
  ];
  for (const [id, , model] of NEW) {
    for (const [reply, expected] of cases) {
      const { env, mock } = env6();
      mock.on(isCompatibleChat(id), reply);
      const { body, text } = await call(env, postChat(single(id, model)));
      assert.equal(body.results[0].ok, false);
      assert.match(body.results[0].error, expected, id);
      assert.ok(!text.includes("detalle interno"));
      for (const secret of Object.values(EXTRA_SECRETS)) assert.ok(!text.includes(secret));
    }
  }
});

// ---------- Comparar ----------

test("compare incluye los proveedores nuevos (reparto por turnos) y un fallo queda aislado", async () => {
  const { env, mock } = env6();
  mock.on(isCompatibleChat("xai"), () => jsonResponse({ error: { message: `caído ${EXTRA_SECRETS.XAI_API_KEY}` } }, 500));
  mock.on(isCompatibleChat("zai"), (r) => {
    if (r.json().model === "glm-4.5") throw new TypeError("fallo de red");
    return jsonResponse({ choices: [{ message: { role: "assistant", content: `Hola desde ${r.json().model}` }, finish_reason: "stop" }] });
  });
  const { status, body, text } = await call(env, postChat(compare()));
  assert.equal(status, 200);
  assert.equal(body.remaining, 2);
  // Tope 12 entre 6 proveedores → 2 modelos de cada uno, en orden de proveedor.
  assert.equal(body.results.length, 12);
  assert.deepEqual(
    [...new Set(body.results.map((r) => r.provider))],
    ["anthropic", "google", "openai", "xai", "moonshot", "zai"],
  );
  const failed = body.results.filter((r) => !r.ok).map((r) => `${r.provider}/${r.model}`);
  assert.deepEqual(failed, ["xai/grok-4-fast", "xai/grok-4", "zai/glm-4.5"]);
  for (const r of body.results) {
    if (r.ok) assert.equal(r.text, `Hola desde ${r.model}`);
    else assert.ok(!("text" in r));
  }
  assert.ok(!text.includes("caído"));
  assert.ok(!text.includes(EXTRA_SECRETS.XAI_API_KEY));
});
