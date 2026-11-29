// Utilidades de test: KV falso, fetch simulado con proveedores de mentira,
// entorno y constructores de peticiones. Ninguna llamada sale a la red.

import worker from "../src/index.js";

// Valores falsos para comprobar que NUNCA aparecen en una respuesta.
export const SECRETS = {
  ANTHROPIC_API_KEY: "sk-ant-FAKE-test-key-0000",
  GEMINI_API_KEY: "AIza-FAKE-test-key-1111",
  OPENAI_API_KEY: "sk-FAKE-test-key-2222",
  TURNSTILE_SECRET: "turnstile-FAKE-secret-3333",
  IP_SALT: "salt-FAKE-4444-long-enough",
};

// Claves de los proveedores compatibles con OpenAI añadidos después. No van en
// el entorno por defecto (los tests base cuentan 3 proveedores): se activan con
// makeEnv(EXTRA_SECRETS) o una parte de ellas.
export const EXTRA_SECRETS = {
  XAI_API_KEY: "xai-FAKE-test-key-5555",
  MOONSHOT_API_KEY: "sk-moon-FAKE-test-key-6666",
  ZAI_API_KEY: "zai-FAKE-test-key-7777",
};

export const GOOD_TOKEN = "good-token";

/** El SDK de Anthropic envía la clave como x-api-key o como Authorization: Bearer (según versión). */
export function anthropicKeyFrom(headers) {
  const auth = headers.get("authorization");
  if (auth && auth.startsWith("Bearer ")) return auth.slice("Bearer ".length);
  return headers.get("x-api-key");
}
export const ORIGIN = "https://atoperez.dev";
export const BASE = "https://lab.example.workers.dev";

export class FakeKV {
  constructor() {
    this.map = new Map();
    this.puts = [];
  }
  async get(key) {
    return this.map.has(key) ? this.map.get(key) : null;
  }
  async put(key, value, opts = {}) {
    this.map.set(key, String(value));
    this.puts.push({ key, value: String(value), opts });
  }
  async delete(key) {
    this.map.delete(key);
  }
  keys(prefix = "") {
    return [...this.map.keys()].filter((k) => k.startsWith(prefix));
  }
}

const jsonResponse = (body, status = 200, headers = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "x-should-retry": "false", ...headers },
  });
export { jsonResponse };

// ---------- Datos de los proveedores simulados ----------

export const ANTHROPIC_LIST = [
  { id: "claude-legacy-4", display_name: "Claude Legacy 4", type: "model", created_at: "2025-01-01T00:00:00Z" },
  { id: "claude-haiku-5-5", display_name: "Claude Haiku 5.5", type: "model", created_at: "2026-10-01T00:00:00Z" },
  { id: "claude-sonnet-5-5", display_name: "Claude Sonnet 5.5", type: "model", created_at: "2026-10-01T00:00:00Z" },
  { id: "claude-opus-5-5", display_name: "Claude Opus 5.5", type: "model", created_at: "2026-10-01T00:00:00Z" },
  { id: "claude-fable-5-2", display_name: "Claude Fable 5.2", type: "model", created_at: "2026-11-01T00:00:00Z" },
];

const gen = ["generateContent", "countTokens"];
export const GOOGLE_LIST = [
  { name: "models/gemini-2.0-flash", displayName: "Gemini 2.0 Flash", supportedGenerationMethods: gen },
  { name: "models/gemini-2.5-flash", displayName: "Gemini 2.5 Flash", supportedGenerationMethods: gen },
  { name: "models/gemini-1.5-flash", displayName: "Gemini 1.5 Flash", supportedGenerationMethods: gen },
  { name: "models/gemini-2.5-pro", displayName: "Gemini 2.5 Pro", supportedGenerationMethods: gen },
  { name: "models/gemini-exp-1206", displayName: "Gemini Experimental 1206", supportedGenerationMethods: gen },
  { name: "models/gemini-2.5-flash-lite", displayName: "Gemini 2.5 Flash-Lite", supportedGenerationMethods: gen },
  { name: "models/gemini-3-pro-preview", displayName: "Gemini 3 Pro Preview", supportedGenerationMethods: gen },
  { name: "models/gemini-2.5-flash-preview-tts", displayName: "TTS", supportedGenerationMethods: gen },
  { name: "models/gemini-embedding-001", displayName: "Embedding", supportedGenerationMethods: ["embedContent"] },
  { name: "models/gemini-2.5-flash-image", displayName: "Image", supportedGenerationMethods: gen },
  { name: "models/gemini-live-2.5-flash", displayName: "Live", supportedGenerationMethods: gen },
  { name: "models/gemini-2.5-flash-native-audio-dialog", displayName: "Native audio", supportedGenerationMethods: gen },
  { name: "models/gemini-robotics-er-1.5-preview", displayName: "Robotics", supportedGenerationMethods: gen },
  { name: "models/gemini-2.5-computer-use-preview", displayName: "Computer use", supportedGenerationMethods: gen },
  { name: "models/gemini-pro-vision", displayName: "Old vision", supportedGenerationMethods: ["countTokens"] },
  { name: "models/gemma-3-27b-it", displayName: "Gemma 3 27B", supportedGenerationMethods: gen },
  { name: "models/aqa", displayName: "AQA", supportedGenerationMethods: ["generateAnswer"] },
  { name: "models/text-embedding-004", displayName: "Text embedding", supportedGenerationMethods: ["embedContent"] },
];

export const OPENAI_LIST = [
  { id: "chatgpt-4o-latest", created: 100, object: "model" },
  { id: "gpt-5", created: 300, object: "model" },
  { id: "gpt-5-2025-08-07", created: 298, object: "model" },
  { id: "gpt-5-mini", created: 299, object: "model" },
  { id: "gpt-4o-realtime-preview", created: 297, object: "model" },
  { id: "gpt-4o-mini-tts", created: 296, object: "model" },
  { id: "gpt-image-1", created: 295, object: "model" },
  { id: "o3-pro", created: 294, object: "model" },
  { id: "o4-mini", created: 290, object: "model" },
  { id: "gpt-5-codex", created: 289, object: "model" },
  { id: "gpt-4o-search-preview", created: 288, object: "model" },
  { id: "gpt-4o-transcribe", created: 287, object: "model" },
  { id: "gpt-audio", created: 286, object: "model" },
  { id: "gpt-3.5-turbo-instruct", created: 50, object: "model" },
  { id: "text-embedding-3-large", created: 280, object: "model" },
  { id: "omni-moderation-latest", created: 279, object: "model" },
  { id: "computer-use-preview", created: 278, object: "model" },
  { id: "dall-e-3", created: 277, object: "model" },
  { id: "whisper-1", created: 276, object: "model" },
];

export const XAI_LIST = [
  { id: "grok-3-mini", created: 200, object: "model" },
  { id: "grok-4", created: 400, object: "model" },
  { id: "grok-2-vision-1212", created: 150, object: "model" },
  { id: "grok-2-image-1212", created: 151, object: "model" },
  { id: "grok-imagine-video", created: 450, object: "model" },
  { id: "grok-4-fast", created: 410, object: "model" },
  { id: "grok-tts-1", created: 420, object: "model" },
  { id: "other-model", created: 500, object: "model" },
];

export const MOONSHOT_LIST = [
  { id: "moonshot-v1-8k", created: 100, object: "model" },
  { id: "kimi-k2-0905-preview", created: 300, object: "model" },
  { id: "moonshot-v1-8k-vision-preview", created: 310, object: "model" },
  { id: "kimi-latest", created: 200, object: "model" },
  { id: "kimi-k2-thinking", created: 320, object: "model" },
  { id: "embedding-x", created: 330, object: "model" },
];

// Z.ai no devuelve `created`: se conserva el orden de la API.
export const ZAI_LIST = [
  { id: "glm-4.6", object: "model" },
  { id: "glm-4.5v", object: "model" },
  { id: "glm-4.5", object: "model" },
  { id: "glm-4.1v-thinking-flash", object: "model" },
  { id: "glm-4.5-flash", object: "model" },
  { id: "glm-4-voice", object: "model" },
  { id: "cogview-4", object: "model" },
];

/** Host y prefijo de ruta de cada API compatible con OpenAI simulada. */
export const COMPATIBLE = {
  openai: { host: "api.openai.com", base: "/v1", list: OPENAI_LIST },
  xai: { host: "api.x.ai", base: "/v1", list: XAI_LIST },
  moonshot: { host: "api.moonshot.ai", base: "/v1", list: MOONSHOT_LIST },
  zai: { host: "api.z.ai", base: "/api/paas/v4", list: ZAI_LIST },
};

/** true si la petición es un chat/completions del proveedor `id`. */
export const isCompatibleChat = (id) => (r) =>
  r.u.host === COMPATIBLE[id].host && r.u.pathname === `${COMPATIBLE[id].base}/chat/completions` && r.method === "POST";

// ---------- fetch simulado ----------

async function normalize(input, init = {}) {
  const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  const method = String(init.method || (typeof input === "object" && input.method) || "GET").toUpperCase();
  const headers = new Headers(init.headers || (typeof input === "object" && !(input instanceof URL) ? input.headers : undefined));
  let bodyText = null;
  let form = null;
  const body = init.body;
  if (body instanceof FormData) form = body;
  else if (typeof body === "string") bodyText = body;
  else if (body != null) bodyText = await new Response(body).text();
  return {
    url,
    u: new URL(url),
    method,
    headers,
    bodyText,
    form,
    json() {
      return JSON.parse(bodyText);
    },
  };
}

/**
 * fetch simulado. `handlers` se evalúan en orden; los añadidos con `on()` van
 * delante de los de por defecto, así cada test puede sobrescribir un caso.
 */
export function createMockFetch() {
  const calls = [];
  const custom = [];

  const defaults = [
    // Turnstile siteverify
    {
      match: (r) => r.u.host === "challenges.cloudflare.com" && r.u.pathname === "/turnstile/v0/siteverify",
      respond: (r) =>
        jsonResponse({
          success: r.form?.get("secret") === SECRETS.TURNSTILE_SECRET && r.form?.get("response") === GOOD_TOKEN,
          hostname: "atoperez.dev",
        }),
    },
    // Anthropic
    {
      match: (r) => r.u.host === "api.anthropic.com" && r.u.pathname === "/v1/models" && r.method === "GET",
      respond: () => jsonResponse({ data: ANTHROPIC_LIST, has_more: false, first_id: ANTHROPIC_LIST[0].id, last_id: ANTHROPIC_LIST.at(-1).id }),
    },
    {
      match: (r) => r.u.host === "api.anthropic.com" && r.u.pathname === "/v1/messages" && r.method === "POST",
      respond: (r) => {
        const b = r.json();
        return jsonResponse({
          id: "msg_test",
          type: "message",
          role: "assistant",
          model: b.model,
          content: [
            { type: "thinking", thinking: "razonamiento interno", signature: "sig" },
            { type: "text", text: `Hola desde ${b.model}` },
          ],
          stop_reason: "end_turn",
          stop_sequence: null,
          usage: { input_tokens: 10, output_tokens: 5 },
        });
      },
    },
    // Google
    {
      match: (r) => r.u.host === "generativelanguage.googleapis.com" && r.u.pathname === "/v1beta/models" && r.method === "GET",
      respond: () => jsonResponse({ models: GOOGLE_LIST }),
    },
    {
      match: (r) => r.u.host === "generativelanguage.googleapis.com" && r.u.pathname.endsWith(":generateContent"),
      respond: (r) => {
        const id = decodeURIComponent(r.u.pathname.slice("/v1beta/models/".length, -":generateContent".length));
        return jsonResponse({
          candidates: [
            {
              content: { role: "model", parts: [{ text: "pensando…", thought: true }, { text: `Hola desde ${id}` }] },
              finishReason: "STOP",
            },
          ],
        });
      },
    },
    // OpenAI, xAI, Moonshot y Z.ai (misma API)
    ...Object.entries(COMPATIBLE).flatMap(([id, { host, base, list }]) => [
      {
        match: (r) => r.u.host === host && r.u.pathname === `${base}/models` && r.method === "GET",
        respond: () => jsonResponse({ object: "list", data: list }),
      },
      {
        match: isCompatibleChat(id),
        respond: (r) => {
          const b = r.json();
          return jsonResponse({
            id: "chatcmpl_test",
            object: "chat.completion",
            choices: [{ index: 0, message: { role: "assistant", content: `Hola desde ${b.model}`, refusal: null }, finish_reason: "stop" }],
          });
        },
      },
    ]),
  ];

  async function fetch(input, init) {
    const req = await normalize(input, init);
    calls.push(req);
    for (const h of [...custom, ...defaults]) {
      if (h.match(req)) return h.respond(req);
    }
    return jsonResponse({ error: `sin mock para ${req.method} ${req.url}` }, 500);
  }

  return {
    fetch,
    calls,
    on(match, respond) {
      custom.unshift({ match, respond });
    },
    callsTo(host, pathPart = "") {
      return calls.filter((c) => c.u.host === host && c.u.pathname.includes(pathPart));
    },
    reset() {
      calls.length = 0;
    },
  };
}

// ---------- Entorno y peticiones ----------

export function makeEnv(overrides = {}) {
  const mock = createMockFetch();
  const env = {
    LAB_KV: new FakeKV(),
    ALLOWED_ORIGINS: "https://atoperez.dev,https://darkatov.github.io,http://localhost:8766,http://127.0.0.1:8766",
    MESSAGES_PER_VISITOR: "3",
    DAILY_CALL_CAP: "200",
    COMPARE_MAX: "12",
    MAX_MODELS_PER_PROVIDER: "6",
    MAX_CHARS: "1000",
    ANTHROPIC_MODELS: "claude-fable-5-2,claude-opus-5-5,claude-sonnet-5-5,claude-haiku-5-5",
    GEMINI_MODELS: "",
    OPENAI_MODELS: "",
    ...SECRETS,
    __FETCH__: mock.fetch,
    ...overrides,
  };
  return { env, mock, kv: env.LAB_KV };
}

const ctx = { waitUntil() {}, passThroughOnException() {} };

/** Ejecuta el Worker y devuelve { res, status, body, text, headers }. */
export async function call(env, request) {
  const res = await worker.fetch(request, env, ctx);
  const text = res.status === 204 ? "" : await res.text();
  let body = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = null;
  }
  return { res, status: res.status, body, text, headers: res.headers };
}

export function getModels({ origin = ORIGIN, ip = "203.0.113.7" } = {}) {
  const headers = { "cf-connecting-ip": ip };
  if (origin) headers.origin = origin;
  return new Request(`${BASE}/api/models`, { method: "GET", headers });
}

export function postChat(payload, { origin = ORIGIN, ip = "203.0.113.7", raw } = {}) {
  const headers = { "cf-connecting-ip": ip, "content-type": "application/json" };
  if (origin) headers.origin = origin;
  return new Request(`${BASE}/api/chat`, {
    method: "POST",
    headers,
    body: raw !== undefined ? raw : JSON.stringify(payload),
  });
}

export function single(provider, model, message = "Hola, ¿qué tal?") {
  return { mode: "single", provider, model, message, token: GOOD_TOKEN };
}

export function compare(message = "Explica qué es un LLM.") {
  return { mode: "compare", message, token: GOOD_TOKEN };
}
