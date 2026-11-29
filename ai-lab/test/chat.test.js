import { test } from "node:test";
import assert from "node:assert/strict";
import {
  GOOD_TOKEN,
  SECRETS,
  anthropicKeyFrom,
  call,
  compare,
  getModels,
  jsonResponse,
  makeEnv,
  postChat,
  single,
} from "./_helpers.js";
import { SYSTEM } from "../src/providers/common.js";

const isAnthropicMsg = (r) => r.u.host === "api.anthropic.com" && r.u.pathname === "/v1/messages";
const isGoogleGen = (r) => r.u.host === "generativelanguage.googleapis.com" && r.u.pathname.endsWith(":generateContent");
const isOpenAIChat = (r) => r.u.host === "api.openai.com" && r.u.pathname === "/v1/chat/completions";
const providerCalls = (mock) => mock.calls.filter((r) => isAnthropicMsg(r) || isGoogleGen(r) || isOpenAIChat(r));
const visitorKeys = (kv) => kv.keys("v:");

// ---------- Captcha ----------

test("sin token → 403 captcha, sin llamar a siteverify ni a proveedores, sin tocar cuotas", async () => {
  for (const token of [undefined, "", "   "]) {
    const { env, mock, kv } = makeEnv();
    const { status, body } = await call(env, postChat({ mode: "single", provider: "anthropic", model: "claude-opus-5-5", message: "hola", token }));
    assert.equal(status, 403);
    assert.equal(body.error, "captcha");
    assert.equal(mock.calls.length, 0, "no debe haber ninguna llamada saliente");
    assert.deepEqual(visitorKeys(kv), []);
  }
});

test("captcha inválido → 403 y la cuota NO se consume", async () => {
  const { env, mock, kv } = makeEnv();
  const { status, body } = await call(env, postChat({ ...single("anthropic", "claude-opus-5-5"), token: "token-malo" }));
  assert.equal(status, 403);
  assert.equal(body.error, "captcha");
  assert.equal(providerCalls(mock).length, 0);
  assert.deepEqual(visitorKeys(kv), []);
  assert.equal(kv.keys("g:").length, 0);
  const models = await call(env, getModels());
  assert.equal(models.body.remaining, 3);
});

test("siteverify recibe secret, response y remoteip (CF-Connecting-IP)", async () => {
  const { env, mock } = makeEnv();
  await call(env, postChat(single("anthropic", "claude-opus-5-5"), { ip: "198.51.100.23" }));
  const [verify] = mock.callsTo("challenges.cloudflare.com", "/turnstile/v0/siteverify");
  assert.equal(verify.method, "POST");
  assert.equal(verify.form.get("secret"), SECRETS.TURNSTILE_SECRET);
  assert.equal(verify.form.get("response"), GOOD_TOKEN);
  assert.equal(verify.form.get("remoteip"), "198.51.100.23");
});

test("siteverify caído o sin TURNSTILE_SECRET → 503 unavailable sin consumir cuota", async () => {
  const down = makeEnv();
  down.mock.on((r) => r.u.host === "challenges.cloudflare.com", () => jsonResponse({}, 502));
  const a = await call(down.env, postChat(single("anthropic", "claude-opus-5-5")));
  assert.equal(a.status, 503);
  assert.equal(a.body.error, "unavailable");
  assert.deepEqual(visitorKeys(down.kv), []);

  const noSecret = makeEnv({ TURNSTILE_SECRET: "" });
  const b = await call(noSecret.env, postChat(single("anthropic", "claude-opus-5-5")));
  assert.equal(b.status, 503);
  assert.equal(providerCalls(noSecret.mock).length, 0);
});

// ---------- Cuotas ----------

test("3 mensajes por visitante y después 429 limit", async () => {
  const { env, mock } = makeEnv();
  const remaining = [];
  for (let i = 0; i < 3; i++) {
    const { status, body } = await call(env, postChat(single("openai", "gpt-5")));
    assert.equal(status, 200);
    remaining.push(body.remaining);
  }
  assert.deepEqual(remaining, [2, 1, 0]);
  const before = providerCalls(mock).length;
  const fourth = await call(env, postChat(single("openai", "gpt-5")));
  assert.equal(fourth.status, 429);
  assert.deepEqual(fourth.body, { error: "limit", remaining: 0 });
  assert.equal(providerCalls(mock).length, before, "no llama al proveedor tras el límite");

  // Otro visitante (otra IP) sigue teniendo sus 3 mensajes.
  const other = await call(env, postChat(single("openai", "gpt-5"), { ip: "192.0.2.50" }));
  assert.equal(other.status, 200);
  assert.equal(other.body.remaining, 2);
  // GET /api/models informa sin consumir.
  assert.equal((await call(env, getModels())).body.remaining, 0);
  assert.equal((await call(env, getModels({ ip: "192.0.2.50" }))).body.remaining, 2);
});

test("la clave del visitante es un hash con sal + fecha UTC (la IP no se guarda en claro) y TTL 48 h", async () => {
  const { env, kv } = makeEnv();
  await call(env, postChat(single("openai", "gpt-5"), { ip: "203.0.113.99" }));
  const [key] = visitorKeys(kv);
  const today = new Date().toISOString().slice(0, 10);
  assert.match(key, new RegExp(`^v:[0-9a-f]{64}:${today}$`));
  assert.ok(!key.includes("203.0.113.99"));
  const put = kv.puts.find((p) => p.key === key);
  assert.equal(put.opts.expirationTtl, 172800);
  assert.equal(kv.map.get(`g:${today}`), "1");
});

test("tope diario global → 503 budget sin consumir la cuota del visitante", async () => {
  const { env, mock, kv } = makeEnv({ DAILY_CALL_CAP: "2" });
  const today = new Date().toISOString().slice(0, 10);
  await kv.put(`g:${today}`, "2");
  const { status, body } = await call(env, postChat(single("anthropic", "claude-opus-5-5")));
  assert.equal(status, 503);
  assert.equal(body.error, "budget");
  assert.deepEqual(visitorKeys(kv), []);
  assert.equal(providerCalls(mock).length, 0);
  assert.equal((await call(env, getModels())).body.remaining, 3);
});

test("compare necesita tantas llamadas como modelos: si no caben en el tope → 503 budget", async () => {
  const { env, kv } = makeEnv({ DAILY_CALL_CAP: "2" });
  const { status, body } = await call(env, postChat(compare()));
  assert.equal(status, 503);
  assert.equal(body.error, "budget");
  assert.deepEqual(visitorKeys(kv), []);
  // Un mensaje individual sí cabe.
  assert.equal((await call(env, postChat(single("google", "gemini-2.5-pro")))).status, 200);
});

// ---------- Validación ----------

test("entrada inválida → 400 invalid (sin consumir captcha ni cuota)", async () => {
  const { env, mock, kv } = makeEnv();
  const cases = [
    { ...single("anthropic", "claude-opus-5-5"), message: "" },
    { ...single("anthropic", "claude-opus-5-5"), message: "    \n  " },
    { ...single("anthropic", "claude-opus-5-5"), message: "x".repeat(1001) },
    { ...single("anthropic", "claude-opus-5-5"), message: 42 },
    { ...single("anthropic", "claude-inventado-9") },
    { ...single("openai", "claude-opus-5-5") },
    { ...single("mistral", "mistral-large") },
    { mode: "single", message: "hola", token: GOOD_TOKEN },
    { ...single("anthropic", "claude-opus-5-5"), mode: "todos" },
    { ...single("anthropic", "claude-opus-5-5"), mode: undefined },
  ];
  for (const payload of cases) {
    const { status, body } = await call(env, postChat(payload));
    assert.equal(status, 400, JSON.stringify(payload).slice(0, 80));
    assert.equal(body.error, "invalid");
    assert.equal(typeof body.detail, "string");
  }
  assert.equal(mock.callsTo("challenges.cloudflare.com").length, 0);
  assert.equal(providerCalls(mock).length, 0);
  assert.deepEqual(visitorKeys(kv), []);
});

test("mensaje de exactamente MAX_CHARS caracteres se acepta (y se recorta)", async () => {
  const { env, mock } = makeEnv();
  const { status } = await call(env, postChat({ ...single("openai", "gpt-5"), message: `  ${"a".repeat(1000)}  ` }));
  assert.equal(status, 200);
  const [req] = mock.calls.filter(isOpenAIChat);
  assert.equal(req.json().messages[1].content, "a".repeat(1000));
});

test("JSON roto, no-objeto o cuerpo > 16 KB → 400", async () => {
  const { env } = makeEnv();
  for (const raw of ["{no es json", "[1,2,3]", "null", '"texto"']) {
    const { status, body } = await call(env, postChat(null, { raw }));
    assert.equal(status, 400, raw);
    assert.equal(body.error, "invalid");
  }
  const big = JSON.stringify({ ...single("openai", "gpt-5"), padding: "x".repeat(17 * 1024) });
  const { status, body } = await call(env, postChat(null, { raw: big }));
  assert.equal(status, 400);
  assert.equal(body.error, "invalid");
});

test("sin proveedores configurados → 503 unavailable", async () => {
  const { env } = makeEnv({ ANTHROPIC_API_KEY: "", GEMINI_API_KEY: "", OPENAI_API_KEY: "" });
  const { status, body } = await call(env, postChat(compare()));
  assert.equal(status, 503);
  assert.equal(body.error, "unavailable");
});

// ---------- Un modelo: forma exacta de cada petición ----------

test("single anthropic: SDK oficial, max_tokens 1024, system arriba, effort low, sin thinking/temperature", async () => {
  const { env, mock } = makeEnv();
  const { status, body } = await call(env, postChat(single("anthropic", "claude-opus-5-5", "¿Qué es Rust?")));
  assert.equal(status, 200);
  assert.equal(body.remaining, 2);
  assert.equal(body.results.length, 1);
  const r = body.results[0];
  assert.equal(r.provider, "anthropic");
  assert.equal(r.providerName, "Anthropic · Claude");
  assert.equal(r.model, "claude-opus-5-5");
  assert.equal(r.modelName, "Claude Opus 5.5");
  assert.equal(r.ok, true);
  assert.equal(r.text, "Hola desde claude-opus-5-5", "solo bloques text, sin el thinking");
  assert.equal(typeof r.ms, "number");

  const [req] = mock.calls.filter(isAnthropicMsg);
  assert.equal(req.method, "POST");
  assert.equal(anthropicKeyFrom(req.headers), SECRETS.ANTHROPIC_API_KEY);
  assert.ok(req.headers.get("anthropic-version"));
  const sent = req.json();
  assert.equal(sent.model, "claude-opus-5-5");
  assert.equal(sent.max_tokens, 1024);
  assert.equal(sent.system, SYSTEM);
  assert.deepEqual(sent.messages, [{ role: "user", content: "¿Qué es Rust?" }]);
  assert.deepEqual(sent.output_config, { effort: "low" });
  for (const banned of ["thinking", "temperature", "top_p", "top_k"]) assert.ok(!(banned in sent), banned);
});

test("anthropic: output_config.effort solo para ids conocidos", async () => {
  const { env, mock } = makeEnv({ ANTHROPIC_MODELS: "claude-opus-5-5,claude-custom-x" });
  mock.on(
    (r) => r.u.host === "api.anthropic.com" && r.u.pathname === "/v1/models",
    () => jsonResponse({ data: [{ id: "claude-opus-5-5", display_name: "Claude Opus 5.5" }, { id: "claude-custom-x", display_name: "Custom X" }], has_more: false }),
  );
  const { status } = await call(env, postChat(single("anthropic", "claude-custom-x")));
  assert.equal(status, 200);
  const [req] = mock.calls.filter(isAnthropicMsg);
  const sent = req.json();
  assert.equal(sent.model, "claude-custom-x");
  assert.ok(!("output_config" in sent));
});

test("anthropic: stop_reason refusal → ok:false con mensaje en español", async () => {
  const { env, mock } = makeEnv();
  mock.on(isAnthropicMsg, () =>
    jsonResponse({ id: "m", type: "message", role: "assistant", model: "claude-opus-5-5", content: [], stop_reason: "refusal", usage: { input_tokens: 1, output_tokens: 0 } }),
  );
  const { status, body } = await call(env, postChat(single("anthropic", "claude-opus-5-5")));
  assert.equal(status, 200);
  assert.equal(body.results[0].ok, false);
  assert.equal(body.results[0].error, "El modelo ha declinado responder a este mensaje.");
  assert.ok(!("text" in body.results[0]));
});

test("anthropic: errores tipados del SDK → mensajes cortos sin cuerpo del proveedor", async () => {
  const cases = [
    [429, "rate_limit_error", /saturado/],
    [401, "authentication_error", /configuración/],
    [400, "invalid_request_error", /rechazado/],
    [529, "overloaded_error", /no está disponible/],
  ];
  for (const [statusCode, type, expected] of cases) {
    const { env, mock } = makeEnv();
    mock.on(isAnthropicMsg, () => jsonResponse({ type: "error", error: { type, message: `detalle interno ${SECRETS.ANTHROPIC_API_KEY}` } }, statusCode));
    const { body, text } = await call(env, postChat(single("anthropic", "claude-sonnet-5-5")));
    assert.equal(body.results[0].ok, false);
    assert.match(body.results[0].error, expected, String(statusCode));
    assert.ok(!text.includes("detalle interno"));
    assert.ok(!text.includes(SECRETS.ANTHROPIC_API_KEY));
  }
});

test("single google: REST generateContent con x-goog-api-key, systemInstruction y maxOutputTokens 2048", async () => {
  const { env, mock } = makeEnv();
  const { status, body } = await call(env, postChat(single("google", "gemini-2.5-pro", "Hola Gemini")));
  assert.equal(status, 200);
  const r = body.results[0];
  assert.equal(r.provider, "google");
  assert.equal(r.modelName, "Gemini 2.5 Pro");
  assert.equal(r.ok, true);
  assert.equal(r.text, "Hola desde gemini-2.5-pro", "sin las partes thought");

  const [req] = mock.calls.filter(isGoogleGen);
  assert.equal(req.method, "POST");
  assert.equal(req.u.pathname, "/v1beta/models/gemini-2.5-pro:generateContent");
  assert.equal(req.headers.get("x-goog-api-key"), SECRETS.GEMINI_API_KEY);
  assert.equal(req.u.searchParams.get("key"), null);
  const sent = req.json();
  assert.deepEqual(sent.systemInstruction, { parts: [{ text: SYSTEM }] });
  assert.deepEqual(sent.contents, [{ role: "user", parts: [{ text: "Hola Gemini" }] }]);
  assert.equal(sent.generationConfig.maxOutputTokens, 2048);
});

test("google: blockReason o finishReason SAFETY → ok:false (rechazo)", async () => {
  for (const reply of [
    { promptFeedback: { blockReason: "SAFETY" } },
    { candidates: [{ content: { parts: [] }, finishReason: "SAFETY" }] },
  ]) {
    const { env, mock } = makeEnv();
    mock.on(isGoogleGen, () => jsonResponse(reply));
    const { body } = await call(env, postChat(single("google", "gemini-2.5-flash")));
    assert.equal(body.results[0].ok, false);
    assert.match(body.results[0].error, /seguridad/);
  }
});

test("single openai: chat/completions con Bearer, system+user y max_completion_tokens 2048", async () => {
  const { env, mock } = makeEnv();
  const { status, body } = await call(env, postChat(single("openai", "o4-mini", "Hola GPT")));
  assert.equal(status, 200);
  const r = body.results[0];
  assert.equal(r.provider, "openai");
  assert.equal(r.model, "o4-mini");
  assert.equal(r.modelName, "o4-mini");
  assert.equal(r.text, "Hola desde o4-mini");

  const [req] = mock.calls.filter(isOpenAIChat);
  assert.equal(req.method, "POST");
  assert.equal(req.headers.get("authorization"), `Bearer ${SECRETS.OPENAI_API_KEY}`);
  const sent = req.json();
  assert.equal(sent.model, "o4-mini");
  assert.deepEqual(sent.messages, [
    { role: "system", content: SYSTEM },
    { role: "user", content: "Hola GPT" },
  ]);
  assert.equal(sent.max_completion_tokens, 2048);
  assert.ok(!("max_tokens" in sent));
});

test("openai: refusal y contenido vacío → ok:false", async () => {
  const replies = [
    [{ message: { role: "assistant", content: null, refusal: "No puedo ayudar con eso." }, finish_reason: "stop" }, /declinado/],
    [{ message: { role: "assistant", content: "" }, finish_reason: "length" }, /longitud/],
    [{ message: { role: "assistant", content: "" }, finish_reason: "stop" }, /no ha devuelto texto/],
  ];
  for (const [choice, expected] of replies) {
    const { env, mock } = makeEnv();
    mock.on(isOpenAIChat, () => jsonResponse({ choices: [choice] }));
    const { body, text } = await call(env, postChat(single("openai", "gpt-5")));
    assert.equal(body.results[0].ok, false);
    assert.match(body.results[0].error, expected);
    assert.ok(!text.includes("No puedo ayudar con eso."), "no se reenvía el texto del proveedor");
  }
});

// ---------- Comparar ----------

test("compare: el mejor modelo de cada compañía (uno por proveedor), cuenta como 1 mensaje", async () => {
  const { env, mock, kv } = makeEnv();
  const { status, body } = await call(env, postChat(compare("¿Qué es la entropía?")));
  assert.equal(status, 200);
  assert.equal(body.remaining, 2, "compare cuenta como UN mensaje");
  assert.deepEqual(
    body.results.map((r) => `${r.provider}/${r.model}`),
    ["anthropic/claude-fable-5-2", "google/gemini-3-pro-preview", "openai/gpt-5"],
  );
  for (const r of body.results) {
    assert.equal(r.ok, true);
    assert.equal(r.text, `Hola desde ${r.model}`);
    assert.equal(typeof r.ms, "number");
    assert.equal(typeof r.providerName, "string");
    assert.equal(typeof r.modelName, "string");
  }
  assert.equal(providerCalls(mock).length, 3);
  const today = new Date().toISOString().slice(0, 10);
  assert.equal(kv.map.get(`g:${today}`), "3", "el tope global cuenta llamadas reales");
});

test("compare: COMPARE_MAX limita el número de compañías", async () => {
  const { env } = makeEnv({ COMPARE_MAX: "2" });
  const { body } = await call(env, postChat(compare()));
  assert.deepEqual(body.results.map((r) => r.provider), ["anthropic", "google"]);
});

test("compare: si un proveedor falla, solo sus resultados son ok:false", async () => {
  const { env, mock } = makeEnv();
  mock.on(isGoogleGen, (r) => {
    if (r.u.pathname.includes("gemini-2.5-pro")) throw new TypeError("fallo de red");
    return jsonResponse({ error: { message: `cuota agotada ${SECRETS.GEMINI_API_KEY}` } }, 429);
  });
  mock.on(isOpenAIChat, (r) => {
    if (r.json().model === "o4-mini") return jsonResponse({ error: { message: "server error" } }, 500);
    return jsonResponse({ choices: [{ message: { role: "assistant", content: `Hola desde ${r.json().model}` }, finish_reason: "stop" }] });
  });
  const { status, body, text } = await call(env, postChat(compare()));
  assert.equal(status, 200);
  assert.equal(body.remaining, 2);
  const failed = body.results.filter((r) => !r.ok).map((r) => r.model);
  assert.deepEqual(failed, ["gemini-3-pro-preview"]);
  for (const r of body.results) {
    if (r.ok) assert.equal(r.text, `Hola desde ${r.model}`);
    else {
      assert.equal(typeof r.error, "string");
      assert.ok(!("text" in r));
    }
  }
  assert.ok(!text.includes("cuota agotada"));
  assert.ok(!text.includes(SECRETS.GEMINI_API_KEY));
});

// ---------- Secretos ----------

test("ningún secreto aparece en ninguna respuesta (éxitos, errores y fallos de proveedor)", async () => {
  const { env, mock } = makeEnv();
  const leak = () => () => jsonResponse({ error: { message: `echo ${Object.values(SECRETS).join(" ")}` } }, 400);
  const bodies = [];
  const collect = async (req) => bodies.push((await call(env, req)).text);

  await collect(getModels());
  await collect(postChat(single("anthropic", "claude-opus-5-5")));
  await collect(postChat({ ...single("anthropic", "claude-opus-5-5"), token: "malo" }));
  await collect(postChat({ ...single("anthropic", "claude-opus-5-5"), message: "" }));
  await collect(postChat(null, { raw: "{roto" }));
  mock.on(isAnthropicMsg, leak());
  mock.on(isGoogleGen, leak());
  mock.on(isOpenAIChat, leak());
  await collect(postChat(compare(), { ip: "192.0.2.77" }));
  await collect(postChat(single("openai", "gpt-5"), { ip: "192.0.2.78" }));

  assert.ok(bodies.length >= 7);
  for (const text of bodies) {
    for (const [name, secret] of Object.entries(SECRETS)) {
      assert.ok(!text.includes(secret), `${name} filtrado en: ${text.slice(0, 120)}`);
    }
    assert.ok(!text.includes("echo "), "no se reenvía el cuerpo del proveedor");
  }
});

// ---------- Uso de tokens ----------

test("usage: cada resultado trae los tokens de entrada y salida de su proveedor", async () => {
  const { env, mock } = makeEnv();
  mock.on(isGoogleGen, () => jsonResponse({
    candidates: [{ content: { parts: [{ text: "Hola" }] }, finishReason: "STOP" }],
    usageMetadata: { promptTokenCount: 7, candidatesTokenCount: 3, thoughtsTokenCount: 4 },
  }));
  mock.on(isOpenAIChat, () => jsonResponse({
    choices: [{ message: { role: "assistant", content: "Hola" }, finish_reason: "stop" }],
    usage: { prompt_tokens: 12, completion_tokens: 8, total_tokens: 20 },
  }));
  const { body } = await call(env, postChat(compare()));
  const byProvider = Object.fromEntries(body.results.map((r) => [r.provider, r.usage]));
  assert.deepEqual(byProvider.anthropic, { input: 10, output: 5 });
  assert.deepEqual(byProvider.google, { input: 7, output: 7 }, "el pensamiento cuenta como salida");
  assert.deepEqual(byProvider.openai, { input: 12, output: 8 });
});

test("usage: si la API no informa del uso, el resultado no trae el campo", async () => {
  const { env } = makeEnv();
  const { body } = await call(env, postChat(single("openai", "gpt-5")));
  assert.equal(body.results[0].ok, true);
  assert.ok(!("usage" in body.results[0]));
});
