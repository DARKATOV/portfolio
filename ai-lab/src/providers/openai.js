// Proveedores con API compatible con OpenAI (chat/completions + GET /models):
// OpenAI (ChatGPT), xAI (Grok), Moonshot (Kimi) y Z.ai (GLM).

import { TimeoutError, fetchWithTimeout, getFetch } from "../util.js";
import { ERRORS, SYSTEM, TIMEOUT_MS, errorForStatus, normalizeUsage } from "./common.js";

export const OPENAI_BASE = "https://api.openai.com/v1";
export const XAI_BASE = "https://api.x.ai/v1";
export const MOONSHOT_BASE = "https://api.moonshot.ai/v1";
export const ZAI_BASE = "https://api.z.ai/api/paas/v4";

const MAX_TOKENS = 2048;

/**
 * Crea las funciones de un proveedor compatible con OpenAI.
 * - `secret`: nombre de la variable con la clave (se envía como Bearer).
 * - `tokenParam`: "max_tokens" (por defecto, el más soportado) o
 *   "max_completion_tokens" (el que exige OpenAI para sus modelos de razonamiento).
 * Devuelve { secret, list(env), call(env, model, message) }.
 */
export function createOpenAICompatible({ baseUrl, secret, tokenParam = "max_tokens" }) {
  const auth = (env) => `Bearer ${env[secret]}`;

  /** Lista cruda de modelos ({id, created?}). Lanza si la API falla. */
  async function list(env) {
    const res = await fetchWithTimeout(getFetch(env), `${baseUrl}/models`, {
      method: "GET",
      headers: { authorization: auth(env) },
    }, TIMEOUT_MS);
    if (!res.ok) throw new Error(`${new URL(baseUrl).host} models HTTP ${res.status}`);
    const data = await res.json();
    return Array.isArray(data.data) ? data.data : [];
  }

  /** Envía un mensaje. Nunca lanza: devuelve {ok, text, usage?|error}. */
  async function call(env, model, message) {
    const body = {
      model,
      messages: [
        { role: "system", content: SYSTEM },
        { role: "user", content: message },
      ],
      [tokenParam]: MAX_TOKENS,
    };

    let res;
    try {
      res = await fetchWithTimeout(getFetch(env), `${baseUrl}/chat/completions`, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: auth(env) },
        body: JSON.stringify(body),
      }, TIMEOUT_MS);
    } catch (err) {
      return { ok: false, error: err instanceof TimeoutError ? ERRORS.timeout : ERRORS.unavailable };
    }
    if (!res.ok) return { ok: false, error: errorForStatus(res.status) };

    let data;
    try {
      data = await res.json();
    } catch {
      return { ok: false, error: ERRORS.unknown };
    }

    const choice = Array.isArray(data?.choices) ? data.choices[0] : undefined;
    const msg = choice?.message;
    if (!msg) return { ok: false, error: ERRORS.empty };
    if (msg.refusal) return { ok: false, error: ERRORS.refusal };

    const text = typeof msg.content === "string" ? msg.content.trim() : "";
    if (!text) {
      if (choice.finish_reason === "content_filter" || choice.finish_reason === "sensitive") return { ok: false, error: ERRORS.safety };
      if (choice.finish_reason === "length") return { ok: false, error: ERRORS.length };
      return { ok: false, error: ERRORS.empty };
    }
    // completion_tokens incluye los tokens de razonamiento (se facturan como salida).
    const usage = normalizeUsage(data.usage?.prompt_tokens, data.usage?.completion_tokens);
    return usage ? { ok: true, text, usage } : { ok: true, text };
  }

  return { secret, list, call };
}

export const openai = createOpenAICompatible({ baseUrl: OPENAI_BASE, secret: "OPENAI_API_KEY", tokenParam: "max_completion_tokens" });
export const xai = createOpenAICompatible({ baseUrl: XAI_BASE, secret: "XAI_API_KEY" });
export const moonshot = createOpenAICompatible({ baseUrl: MOONSHOT_BASE, secret: "MOONSHOT_API_KEY" });
export const zai = createOpenAICompatible({ baseUrl: ZAI_BASE, secret: "ZAI_API_KEY" });
