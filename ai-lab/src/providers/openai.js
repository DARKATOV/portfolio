// OpenAI (ChatGPT) vía REST: api.openai.com/v1.

import { TimeoutError, fetchWithTimeout, getFetch } from "../util.js";
import { ERRORS, SYSTEM, TIMEOUT_MS, errorForStatus } from "./common.js";

export const OPENAI_BASE = "https://api.openai.com/v1";

/** Lista cruda de modelos. */
export async function listOpenAIModels(env) {
  const res = await fetchWithTimeout(getFetch(env), `${OPENAI_BASE}/models`, {
    method: "GET",
    headers: { authorization: `Bearer ${env.OPENAI_API_KEY}` },
  }, TIMEOUT_MS);
  if (!res.ok) throw new Error(`openai models HTTP ${res.status}`);
  const data = await res.json();
  return Array.isArray(data.data) ? data.data : [];
}

/** Envía un mensaje a un modelo de OpenAI. Nunca lanza: devuelve {ok, text|error}. */
export async function callOpenAI(env, model, message) {
  const body = {
    model,
    messages: [
      { role: "system", content: SYSTEM },
      { role: "user", content: message },
    ],
    max_completion_tokens: 2048,
  };

  let res;
  try {
    res = await fetchWithTimeout(getFetch(env), `${OPENAI_BASE}/chat/completions`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${env.OPENAI_API_KEY}` },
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
    if (choice.finish_reason === "content_filter") return { ok: false, error: ERRORS.safety };
    if (choice.finish_reason === "length") return { ok: false, error: ERRORS.length };
    return { ok: false, error: ERRORS.empty };
  }
  return { ok: true, text };
}
