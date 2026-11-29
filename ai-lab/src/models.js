// Lista de modelos disponibles: se pide a la API de cada proveedor con clave,
// se filtra y se cachea en KV ("models:v1") durante 6 horas.

import { hasSecret, intVar, kvGetJson, listVar } from "./util.js";
import { callAnthropic, listAnthropicModels } from "./providers/anthropic.js";
import { callGoogle, listGoogleModels } from "./providers/google.js";
import { moonshot, openai, xai, zai } from "./providers/openai.js";

export const CACHE_KEY = "models:v1";
export const CACHE_TTL = 21600; // 6 h
export const CACHE_TTL_PARTIAL = 300; // 5 min si algún proveedor falló al listar

/** Z.ai: si el listado falla se usa la lista ZAI_MODELS (o este modelo gratuito). */
export const ZAI_DEFAULT_MODEL = "glm-4.5-flash";

async function listOrEmpty(provider, env) {
  try {
    return await provider.list(env);
  } catch (e) {
    console.warn(`models: ${e?.message || "list failed"} (se usa la lista de respaldo)`);
    return [];
  }
}

// Orden fijo de proveedores (también el orden de resultados en «comparar»).
export const PROVIDERS = [
  { id: "anthropic", name: "Anthropic · Claude", secret: "ANTHROPIC_API_KEY", list: listAnthropicModels, call: callAnthropic },
  { id: "google", name: "Google · Gemini", secret: "GEMINI_API_KEY", list: listGoogleModels, call: callGoogle },
  { id: "openai", name: "OpenAI · ChatGPT", ...openai },
  { id: "xai", name: "xAI · Grok", ...xai },
  { id: "moonshot", name: "Moonshot · Kimi", ...moonshot },
  { id: "zai", name: "Z.ai · GLM", ...zai, list: (env) => listOrEmpty(zai, env) },
];

export function providerById(id) {
  return PROVIDERS.find((p) => p.id === id);
}

// ---------- Filtros (funciones puras, testeables) ----------

export function selectAnthropicModels(raw, env) {
  const cap = intVar(env, "MAX_MODELS_PER_PROVIDER", 6);
  const allow = listVar(env, "ANTHROPIC_MODELS");
  const byId = new Map(raw.map((m) => [m.id, m.name || m.id]));
  const picked = allow.length
    ? allow.filter((id) => byId.has(id)).map((id) => ({ id, name: byId.get(id) }))
    : raw.filter((m) => m.id.startsWith("claude-")).map((m) => ({ id: m.id, name: m.name || m.id }));
  return picked.slice(0, cap);
}

const GEMINI_EXCLUDE = /embedding|tts|image|audio|live|robotics|computer-use|aqa|learnlm|native/i;

function geminiVersion(id) {
  const m = /^gemini-(\d+(?:\.\d+)?)/.exec(id);
  return m ? Number.parseFloat(m[1]) : -1;
}

export function filterGoogleModels(raw, env) {
  const cap = intVar(env, "MAX_MODELS_PER_PROVIDER", 6);
  const allow = new Set(listVar(env, "GEMINI_MODELS"));
  return raw
    .filter((m) => typeof m?.name === "string" && m.name.startsWith("models/gemini"))
    .filter((m) => Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.includes("generateContent"))
    .map((m) => ({ id: m.name.slice("models/".length), name: m.displayName || m.name.slice("models/".length) }))
    .filter((m) => !GEMINI_EXCLUDE.test(m.id))
    .filter((m) => allow.size === 0 || allow.has(m.id))
    // Más reciente primero por número de versión; a igual versión, el id más corto
    // (el modelo "base" antes que sus variantes preview).
    .sort((a, b) => geminiVersion(b.id) - geminiVersion(a.id) || a.id.length - b.id.length || a.id.localeCompare(b.id))
    .slice(0, cap);
}

const OPENAI_INCLUDE = /^(gpt-|o\d|chatgpt-)/;
const OPENAI_EXCLUDE = /audio|realtime|live|healthcare|tts|transcribe|image|search|embedding|instruct|moderation|codex|computer/;
const OPENAI_SNAPSHOT = /-\d{4}-\d{2}-\d{2}$/;
// Modelos "-pro" (o1-pro, o3-pro, gpt-5-pro…): solo Responses API y muy caros.
const OPENAI_PRO = /-pro(-|$)/;

/**
 * Filtro común de las APIs compatibles con OpenAI ({id, created?}): `keep(id)`,
 * lista blanca opcional `allowVar`, más reciente primero (por `created`; sin él se
 * conserva el orden de la API), tope por proveedor. Nombre visible = id.
 */
function filterById(raw, env, allowVar, keep) {
  const cap = intVar(env, "MAX_MODELS_PER_PROVIDER", 6);
  const allow = new Set(listVar(env, allowVar));
  return raw
    .filter((m) => typeof m?.id === "string" && keep(m.id))
    .filter((m) => allow.size === 0 || allow.has(m.id))
    .sort((a, b) => (Number(b.created) || 0) - (Number(a.created) || 0))
    .slice(0, cap)
    .map((m) => ({ id: m.id, name: m.id }));
}

export function filterOpenAIModels(raw, env) {
  return filterById(raw, env, "OPENAI_MODELS", (id) =>
    OPENAI_INCLUDE.test(id) && !OPENAI_EXCLUDE.test(id) && !OPENAI_SNAPSHOT.test(id) && !OPENAI_PRO.test(id));
}

const XAI_EXCLUDE = /image|vision|imagine|video|tts/;

export function filterXaiModels(raw, env) {
  return filterById(raw, env, "XAI_MODELS", (id) => id.startsWith("grok-") && !XAI_EXCLUDE.test(id));
}

export function filterMoonshotModels(raw, env) {
  return filterById(raw, env, "MOONSHOT_MODELS", (id) => /^(kimi-|moonshot-v1)/.test(id) && !id.includes("vision"));
}

// Fuera visión (glm-4.5v, glm-4.1v-thinking…), audio, voz e imagen.
const ZAI_EXCLUDE = /vision|audio|voice|image|asr|tts|realtime|^glm-\d+(?:\.\d+)?v/;

/** Z.ai: si el listado no deja ningún modelo, se usa ZAI_MODELS (o ZAI_DEFAULT_MODEL). */
export function filterZaiModels(raw, env) {
  const listed = filterById(raw, env, "ZAI_MODELS", (id) => id.startsWith("glm-") && !ZAI_EXCLUDE.test(id));
  if (listed.length) return listed;
  const fallback = listVar(env, "ZAI_MODELS");
  return (fallback.length ? fallback : [ZAI_DEFAULT_MODEL])
    .slice(0, intVar(env, "MAX_MODELS_PER_PROVIDER", 6))
    .map((id) => ({ id, name: id }));
}

const FILTERS = {
  anthropic: selectAnthropicModels,
  google: filterGoogleModels,
  openai: filterOpenAIModels,
  xai: filterXaiModels,
  moonshot: filterMoonshotModels,
  zai: filterZaiModels,
};

// ---------- Construcción + caché ----------

/**
 * Firma de la configuración: si cambia (se añade/quita una clave o una lista blanca),
 * la caché se ignora. Solo contiene booleanos y listas públicas, nunca secretos.
 */
export function configSignature(env) {
  return JSON.stringify([
    PROVIDERS.map((p) => hasSecret(env, p.secret)),
    env.ANTHROPIC_MODELS ?? "",
    env.GEMINI_MODELS ?? "",
    env.OPENAI_MODELS ?? "",
    env.XAI_MODELS ?? "",
    env.MOONSHOT_MODELS ?? "",
    env.ZAI_MODELS ?? "",
    env.MAX_MODELS_PER_PROVIDER ?? "",
  ]);
}

async function buildModelList(env) {
  const configured = PROVIDERS.filter((p) => hasSecret(env, p.secret));
  const settled = await Promise.allSettled(
    configured.map(async (p) => ({ p, models: FILTERS[p.id](await p.list(env), env) })),
  );
  const providers = [];
  let partial = false;
  for (const s of settled) {
    if (s.status === "fulfilled" && s.value.models.length) {
      providers.push({ id: s.value.p.id, name: s.value.p.name, models: s.value.models });
    } else if (s.status === "fulfilled") {
      console.warn(`models: ${s.value.p.id} returned 0 models after filtering`);
    } else {
      partial = true; // el proveedor se omite; solo se registra tipo y estado HTTP, nunca el cuerpo
      const e = s.reason || {};
      const detail = e.error?.error?.message ? ` – ${String(e.error.error.message).slice(0, 160)}` : "";
      console.warn(`models: provider failed: ${e.name || "Error"} ${e.status || ""}${detail}`);
    }
  }
  return { providers, partial };
}

/** Lista combinada de proveedores y modelos (cacheada). */
export async function getModelList(env) {
  const sig = configSignature(env);
  const cached = await kvGetJson(env.LAB_KV, CACHE_KEY);
  if (cached && cached.sig === sig && Array.isArray(cached.providers)) {
    return cached.providers;
  }
  const { providers, partial } = await buildModelList(env);
  if (PROVIDERS.some((p) => hasSecret(env, p.secret))) {
    await env.LAB_KV.put(CACHE_KEY, JSON.stringify({ sig, providers }), {
      expirationTtl: partial ? CACHE_TTL_PARTIAL : CACHE_TTL,
    });
  }
  return providers;
}

// Modelos «ligeros» (más baratos y rápidos): en «comparar» se prefieren los demás.
const LIGHT_MODEL = /(^|[-.])(mini|nano|lite|flash|fast|haiku|small|tiny|air|instant)([-.]|$)/i;

/**
 * Mejor modelo de un proveedor para «comparar»:
 * 1. `<PROVEEDOR>_BEST` (p. ej. ANTHROPIC_BEST) si está en su lista;
 * 2. si no, el primero de la lista que no sea una variante ligera;
 * 3. si todos son ligeros, el primero.
 * Las listas ya vienen ordenadas de más reciente/capaz a menos.
 */
export function bestModel(provider, env = {}) {
  const models = provider.models || [];
  const wanted = String(env[`${provider.id.toUpperCase()}_BEST`] ?? "").trim();
  return (wanted && models.find((m) => m.id === wanted))
    || models.find((m) => !LIGHT_MODEL.test(m.id))
    || models[0];
}

/**
 * Modelos a consultar en «comparar»: el mejor modelo de cada compañía (uno por
 * proveedor), en el orden fijo de proveedores y como mucho `max`.
 */
export function compareTargets(providers, max, env = {}) {
  return providers
    .map((p) => ({ provider: p, model: bestModel(p, env) }))
    .filter((t) => t.model)
    .slice(0, Math.max(0, max));
}
