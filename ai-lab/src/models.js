// Lista de modelos disponibles: se pide a la API de cada proveedor con clave,
// se filtra y se cachea en KV ("models:v1") durante 6 horas.

import { hasSecret, intVar, kvGetJson, listVar } from "./util.js";
import { callAnthropic, listAnthropicModels } from "./providers/anthropic.js";
import { callGoogle, listGoogleModels } from "./providers/google.js";
import { callOpenAI, listOpenAIModels } from "./providers/openai.js";

export const CACHE_KEY = "models:v1";
export const CACHE_TTL = 21600; // 6 h
export const CACHE_TTL_PARTIAL = 300; // 5 min si algún proveedor falló al listar

// Orden fijo de proveedores (también el orden de resultados en «comparar»).
export const PROVIDERS = [
  { id: "anthropic", name: "Anthropic · Claude", secret: "ANTHROPIC_API_KEY", list: listAnthropicModels, call: callAnthropic },
  { id: "google", name: "Google · Gemini", secret: "GEMINI_API_KEY", list: listGoogleModels, call: callGoogle },
  { id: "openai", name: "OpenAI · ChatGPT", secret: "OPENAI_API_KEY", list: listOpenAIModels, call: callOpenAI },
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

export function filterOpenAIModels(raw, env) {
  const cap = intVar(env, "MAX_MODELS_PER_PROVIDER", 6);
  const allow = new Set(listVar(env, "OPENAI_MODELS"));
  return raw
    .filter((m) => typeof m?.id === "string")
    .filter((m) => OPENAI_INCLUDE.test(m.id) && !OPENAI_EXCLUDE.test(m.id) && !OPENAI_SNAPSHOT.test(m.id) && !OPENAI_PRO.test(m.id))
    .filter((m) => allow.size === 0 || allow.has(m.id))
    .sort((a, b) => (Number(b.created) || 0) - (Number(a.created) || 0))
    .slice(0, cap)
    .map((m) => ({ id: m.id, name: m.id }));
}

const FILTERS = {
  anthropic: selectAnthropicModels,
  google: filterGoogleModels,
  openai: filterOpenAIModels,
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

/**
 * Modelos a consultar en «comparar»: reparto por turnos entre proveedores hasta
 * COMPARE_MAX (para que ninguno se quede fuera), devueltos en orden proveedor → lista.
 */
export function compareTargets(providers, max) {
  const picked = providers.map(() => []);
  let total = 0;
  for (let round = 0; total < max; round++) {
    let added = false;
    providers.forEach((p, i) => {
      if (total < max && round < p.models.length) {
        picked[i].push(p.models[round]);
        total++;
        added = true;
      }
    });
    if (!added) break;
  }
  return providers.flatMap((p, i) => picked[i].map((m) => ({ provider: p, model: m })));
}
