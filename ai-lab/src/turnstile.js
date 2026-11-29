// Verificación de Cloudflare Turnstile en el servidor (siteverify).

import { allowedOrigins } from "./cors.js";
import { fetchWithTimeout, getFetch, hasSecret } from "./util.js";

export const SITEVERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]", "::1"]);

/**
 * Hostnames públicos en los que se acepta un token: los de ALLOWED_ORIGINS
 * excluyendo localhost / 127.0.0.1 / ::1.
 */
export function allowedCaptchaHosts(env) {
  const hosts = new Set();
  for (const origin of allowedOrigins(env)) {
    let host;
    try {
      host = new URL(origin).hostname.toLowerCase();
    } catch {
      continue;
    }
    if (!host || LOCAL_HOSTS.has(host)) continue;
    hosts.add(host);
  }
  return hosts;
}

/**
 * Verifica el token de Turnstile.
 * @returns {Promise<"ok"|"fail"|"unavailable">}
 *   "ok" solo si siteverify responde success === true y el hostname del token
 *   está entre los hosts públicos permitidos (salvo ALLOW_LOCAL_CAPTCHA === "1",
 *   pensado solo para desarrollo local con las claves de prueba);
 *   "fail" si el token es inválido/caducado/reutilizado o de otro hostname;
 *   "unavailable" si falta TURNSTILE_SECRET o siteverify no responde (se falla en cerrado).
 */
export async function verifyTurnstile(env, token, ip) {
  if (typeof token !== "string" || token.trim() === "") return "fail";
  if (!hasSecret(env, "TURNSTILE_SECRET")) return "unavailable";

  const form = new FormData();
  form.append("secret", env.TURNSTILE_SECRET);
  form.append("response", token);
  if (ip && ip !== "unknown") form.append("remoteip", ip);

  let res;
  try {
    res = await fetchWithTimeout(getFetch(env), SITEVERIFY_URL, { method: "POST", body: form }, 10000);
  } catch {
    return "unavailable";
  }
  if (!res.ok) return "unavailable";

  let data;
  try {
    data = await res.json();
  } catch {
    return "unavailable";
  }
  if (!data || data.success !== true) return "fail";

  // En local (wrangler dev) las claves de prueba devuelven un hostname ficticio:
  // ALLOW_LOCAL_CAPTCHA = "1" desactiva la comprobación. Nunca en producción.
  if (env?.ALLOW_LOCAL_CAPTCHA === "1") return "ok";

  const hostname = typeof data.hostname === "string" ? data.hostname.trim().toLowerCase() : "";
  return hostname && allowedCaptchaHosts(env).has(hostname) ? "ok" : "fail";
}
