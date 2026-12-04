// Anthropic (Claude) con el SDK oficial @anthropic-ai/sdk.

import Anthropic from "@anthropic-ai/sdk";
import { getFetch } from "../util.js";
import { ERRORS, SYSTEM, TIMEOUT_MS, errorForStatus, normalizeUsage } from "./common.js";

// Modelos que aceptan output_config.effort. Para cualquier otro id se omite.
export const EFFORT_MODELS = new Set([
  "claude-fable-5-2",
  "claude-opus-5-5",
  "claude-sonnet-5-5",
  "claude-haiku-5-5",
  "claude-opus-5",
  "claude-sonnet-5",
  "claude-fable-5-1",
  "claude-fable-5",
]);

/** Cliente del SDK. Todo el tráfico pasa por getFetch(env) (inyectable en tests). */
export function anthropicClient(env) {
  return new Anthropic({
    apiKey: env.ANTHROPIC_API_KEY,
    baseURL: "https://api.anthropic.com",
    fetch: getFetch(env),
    maxRetries: 1,
    timeout: TIMEOUT_MS,
  });
}

/** Lista cruda de modelos (el iterador asíncrono pagina solo). */
export async function listAnthropicModels(env) {
  const client = anthropicClient(env);
  const out = [];
  for await (const m of client.models.list({ limit: 100 })) {
    out.push({ id: m.id, name: m.display_name || m.id });
  }
  return out;
}

/** Envía un mensaje a un modelo de Claude. Nunca lanza: devuelve {ok, text, usage?|error}. */
export async function callAnthropic(env, model, message) {
  const client = anthropicClient(env);
  const params = {
    model,
    max_tokens: 1024,
    system: SYSTEM,
    messages: [{ role: "user", content: message }],
  };
  // Sin thinking/temperature/top_p/top_k: los modelos actuales los rechazan.
  if (EFFORT_MODELS.has(model)) params.output_config = { effort: "low" };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await client.messages.create(params, { signal: controller.signal });
    if (response.stop_reason === "refusal") return { ok: false, error: ERRORS.refusal };

    const text = (response.content || [])
      .filter((block) => block.type === "text")
      .map((block) => block.text)
      .join("")
      .trim();
    if (!text) {
      return { ok: false, error: response.stop_reason === "max_tokens" ? ERRORS.length : ERRORS.empty };
    }
    const usage = normalizeUsage(response.usage?.input_tokens, response.usage?.output_tokens);
    return usage ? { ok: true, text, usage } : { ok: true, text };
  } catch (err) {
    return { ok: false, error: anthropicErrorMessage(err) };
  } finally {
    clearTimeout(timer);
  }
}

/** Errores tipados del SDK, del más específico al más general. */
export function anthropicErrorMessage(err) {
  if (err instanceof Anthropic.RateLimitError) return ERRORS.rateLimit;
  if (err instanceof Anthropic.AuthenticationError) return ERRORS.auth;
  if (err instanceof Anthropic.BadRequestError) return ERRORS.badRequest;
  if (err instanceof Anthropic.NotFoundError) return ERRORS.notFound;
  if (err instanceof Anthropic.APIConnectionTimeoutError || err instanceof Anthropic.APIUserAbortError) {
    return ERRORS.timeout;
  }
  if (err instanceof Anthropic.APIError) {
    return typeof err.status === "number" ? errorForStatus(err.status) : ERRORS.unavailable;
  }
  return ERRORS.unknown;
}
