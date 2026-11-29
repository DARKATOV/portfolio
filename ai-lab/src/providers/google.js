// Google (Gemini) vía REST: generativelanguage.googleapis.com/v1beta.

import { TimeoutError, fetchWithTimeout, getFetch } from "../util.js";
import { ERRORS, SYSTEM, TIMEOUT_MS, errorForStatus, normalizeUsage } from "./common.js";

export const GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta";

const SAFETY_FINISH = new Set(["SAFETY", "PROHIBITED_CONTENT", "BLOCKLIST", "SPII", "IMAGE_SAFETY"]);

/** Lista cruda de modelos (sigue nextPageToken, como mucho 5 páginas). */
export async function listGoogleModels(env) {
  const fetchFn = getFetch(env);
  const out = [];
  let pageToken = "";
  for (let page = 0; page < 5; page++) {
    const url = `${GEMINI_BASE}/models?pageSize=1000${pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : ""}`;
    const res = await fetchWithTimeout(fetchFn, url, {
      method: "GET",
      headers: { "x-goog-api-key": env.GEMINI_API_KEY },
    }, TIMEOUT_MS);
    if (!res.ok) throw new Error(`google models HTTP ${res.status}`);
    const data = await res.json();
    out.push(...(Array.isArray(data.models) ? data.models : []));
    pageToken = data.nextPageToken || "";
    if (!pageToken) break;
  }
  return out;
}

/** Envía un mensaje a un modelo de Gemini. Nunca lanza: devuelve {ok, text, usage?|error}. */
export async function callGoogle(env, model, message) {
  const url = `${GEMINI_BASE}/models/${encodeURIComponent(model)}:generateContent`;
  const body = {
    systemInstruction: { parts: [{ text: SYSTEM }] },
    contents: [{ role: "user", parts: [{ text: message }] }],
    generationConfig: { maxOutputTokens: 2048 },
  };

  let res;
  try {
    res = await fetchWithTimeout(getFetch(env), url, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": env.GEMINI_API_KEY },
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

  if (data?.promptFeedback?.blockReason) return { ok: false, error: ERRORS.safety };
  const candidate = Array.isArray(data?.candidates) ? data.candidates[0] : undefined;
  if (!candidate) return { ok: false, error: ERRORS.empty };

  const parts = Array.isArray(candidate.content?.parts) ? candidate.content.parts : [];
  const text = parts
    .filter((p) => p && p.thought !== true && typeof p.text === "string")
    .map((p) => p.text)
    .join("")
    .trim();

  if (!text) {
    if (SAFETY_FINISH.has(candidate.finishReason)) return { ok: false, error: ERRORS.safety };
    if (candidate.finishReason === "MAX_TOKENS") return { ok: false, error: ERRORS.length };
    return { ok: false, error: ERRORS.empty };
  }
  if (SAFETY_FINISH.has(candidate.finishReason)) return { ok: false, error: ERRORS.safety };
  // Los tokens de pensamiento se facturan como salida.
  const meta = data.usageMetadata || {};
  const hasOutput = meta.candidatesTokenCount !== undefined || meta.thoughtsTokenCount !== undefined;
  const output = hasOutput ? (Number(meta.candidatesTokenCount) || 0) + (Number(meta.thoughtsTokenCount) || 0) : undefined;
  const usage = normalizeUsage(meta.promptTokenCount, output);
  return usage ? { ok: true, text, usage } : { ok: true, text };
}
