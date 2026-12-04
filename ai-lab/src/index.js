// Laboratorio de IA de atoperez.dev — Cloudflare Worker.
//   GET  /api/models  → proveedores/modelos disponibles + límites + mensajes restantes
//   POST /api/chat    → un modelo ("single") o todos ("compare"), con Turnstile y cuotas
// Nunca se registra el contenido de los mensajes ni las claves.

import { corsHeaders, isAllowedOrigin, preflight } from "./cors.js";
import { getRemaining, hasValidSalt, limitsConfig, reserve } from "./limits.js";
import { compareTargets, getModelList, providerById } from "./models.js";
import { ERRORS } from "./providers/common.js";
import { estimateCost } from "./pricing.js";
import { verifyTurnstile } from "./turnstile.js";
import { TimeoutError, clientIp, intVar, json, withTimeout } from "./util.js";

const MAX_BODY_BYTES = 16 * 1024;
const CALL_GUARD_MS = 35000; // red de seguridad por encima del timeout de 30 s de cada proveedor

const ROUTES = {
  "/api/models": "GET",
  "/api/chat": "POST",
};

export default {
  async fetch(request, env) {
    const cors = corsHeaders(request, env);
    try {
      return await handle(request, env, cors);
    } catch (err) {
      // Solo el tipo de error: nada de contenido ni de claves.
      console.error("ai-lab: error no controlado", err?.name || "Error");
      return json({ error: "unavailable" }, 503, cors);
    }
  },
};

async function handle(request, env, cors) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, "") || "/";
  const method = ROUTES[path];
  if (!method) return json({ error: "not_found" }, 404, cors);

  if (request.method === "OPTIONS") return preflight(request, env);

  // Un navegador en un origen no permitido no debe poder usar la API.
  const origin = request.headers.get("origin");
  if (origin && !isAllowedOrigin(origin, env)) return json({ error: "origin" }, 403, cors);

  if (request.method !== method) {
    return json({ error: "method_not_allowed" }, 405, { ...cors, allow: `${method}, OPTIONS` });
  }

  // Sin una sal fuerte no se puede anonimizar la IP: se falla en cerrado.
  if (!hasValidSalt(env)) {
    console.error("ai-lab: IP_SALT ausente o demasiado corta");
    return json({ error: "unavailable" }, 503, cors);
  }

  return path === "/api/models" ? handleModels(request, env, cors) : handleChat(request, env, cors);
}

function publicLimits(env) {
  return {
    messagesPerVisitor: limitsConfig(env).messagesPerVisitor,
    maxChars: intVar(env, "MAX_CHARS", 1000),
  };
}

function publicProviders(providers) {
  return providers.map((p) => ({ id: p.id, name: p.name, models: p.models.map((m) => ({ id: m.id, name: m.name })) }));
}

async function handleModels(request, env, cors) {
  const [providers, remaining] = await Promise.all([getModelList(env), getRemaining(env, clientIp(request))]);
  return json({ providers: publicProviders(providers), limits: publicLimits(env), remaining }, 200, cors);
}

const invalid = (detail, cors) => json({ error: "invalid", detail }, 400, cors);

async function readBody(request) {
  const declared = Number.parseInt(request.headers.get("content-length") ?? "", 10);
  if (Number.isFinite(declared) && declared > MAX_BODY_BYTES) return { tooLarge: true };
  const text = await request.text();
  if (new TextEncoder().encode(text).byteLength > MAX_BODY_BYTES) return { tooLarge: true };
  try {
    return { data: JSON.parse(text) };
  } catch {
    return { badJson: true };
  }
}

async function handleChat(request, env, cors) {
  const body = await readBody(request);
  if (body.tooLarge) return invalid("Petición demasiado grande.", cors);
  if (body.badJson || !body.data || typeof body.data !== "object" || Array.isArray(body.data)) {
    return invalid("El cuerpo debe ser un objeto JSON.", cors);
  }
  const { mode, provider, model, message, token } = body.data;

  // 1. Sin token de captcha no se hace nada más.
  if (typeof token !== "string" || token.trim() === "") return json({ error: "captcha" }, 403, cors);

  // 2. Validación de la entrada.
  const maxChars = intVar(env, "MAX_CHARS", 1000);
  if (mode !== "single" && mode !== "compare") return invalid("mode debe ser \"single\" o \"compare\".", cors);
  if (typeof message !== "string") return invalid("message debe ser texto.", cors);
  const text = message.trim();
  if (text.length === 0) return invalid("El mensaje está vacío.", cors);
  if (text.length > maxChars) return invalid(`El mensaje supera los ${maxChars} caracteres.`, cors);

  const providers = await getModelList(env);
  if (providers.length === 0) return json({ error: "unavailable" }, 503, cors);

  let targets;
  if (mode === "single") {
    if (typeof provider !== "string" || typeof model !== "string") {
      return invalid("Faltan provider y model.", cors);
    }
    const p = providers.find((x) => x.id === provider);
    const m = p?.models.find((x) => x.id === model);
    if (!p || !m) return invalid("Modelo no disponible.", cors);
    targets = [{ provider: p, model: m }];
  } else {
    targets = compareTargets(providers, Math.max(1, intVar(env, "COMPARE_MAX", 12)), env);
  }

  // 3. Captcha verificado en el servidor ANTES de consumir cuota.
  const ip = clientIp(request);
  const captcha = await verifyTurnstile(env, token, ip);
  if (captcha === "unavailable") return json({ error: "unavailable" }, 503, cors);
  if (captcha !== "ok") return json({ error: "captcha" }, 403, cors);

  // 4. Cuotas: visitante (429) y tope diario global (503). Se reserva antes de llamar.
  // «Comparar»: como mucho una vez por visitante y día (clave c:<hash>:<fecha>).
  const quota = await reserve(env, ip, targets.length, { compare: mode === "compare" });
  if (!quota.ok) {
    if (quota.error === "limit") return json({ error: "limit", remaining: 0 }, 429, cors);
    if (quota.error === "compare_limit") return json({ error: "compare_limit", remaining: quota.remaining }, 429, cors);
    return json({ error: "budget" }, 503, cors);
  }

  // 5. Llamadas (en paralelo en «comparar»).
  const settled = await Promise.allSettled(targets.map((t) => runOne(env, t, text)));
  const results = settled.map((s, i) =>
    s.status === "fulfilled"
      ? s.value
      : { ...describe(targets[i]), ok: false, error: ERRORS.unknown, ms: 0 },
  );
  return json({ remaining: quota.remaining, results }, 200, cors);
}

function describe({ provider, model }) {
  return { provider: provider.id, providerName: provider.name, model: model.id, modelName: model.name };
}

async function runOne(env, target, message) {
  const impl = providerById(target.provider.id);
  const started = Date.now();
  let out;
  try {
    out = await withTimeout(() => impl.call(env, target.model.id, message), CALL_GUARD_MS);
  } catch (err) {
    out = { ok: false, error: err instanceof TimeoutError ? ERRORS.timeout : ERRORS.unknown };
  }
  const ms = Date.now() - started;
  const result = { ...describe(target), ok: out?.ok === true, ms };
  if (result.ok) {
    result.text = String(out.text);
    if (out.usage) {
      result.usage = { input: out.usage.input, output: out.usage.output };
      const cost = estimateCost(target.provider.id, target.model.id, result.usage, Number.parseFloat(env.USD_EUR));
      if (cost) result.cost = cost;
    }
  } else result.error = typeof out?.error === "string" ? out.error : ERRORS.unknown;
  return result;
}
