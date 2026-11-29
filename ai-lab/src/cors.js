// CORS: solo los orígenes de ALLOWED_ORIGINS reciben cabeceras de acceso.

import { json } from "./util.js";

export const DEFAULT_ORIGINS =
  "https://atoperez.dev,https://darkatov.github.io,http://localhost:8766,http://127.0.0.1:8766";

export function allowedOrigins(env) {
  const raw = env?.ALLOWED_ORIGINS && String(env.ALLOWED_ORIGINS).trim() ? env.ALLOWED_ORIGINS : DEFAULT_ORIGINS;
  return String(raw)
    .split(",")
    .map((s) => s.trim().replace(/\/+$/, ""))
    .filter(Boolean);
}

export function isAllowedOrigin(origin, env) {
  return typeof origin === "string" && allowedOrigins(env).includes(origin);
}

/**
 * Cabeceras CORS para la respuesta. Siempre incluye `Vary: Origin`;
 * `Access-Control-Allow-Origin` solo si el origen está permitido.
 */
export function corsHeaders(request, env) {
  const origin = request.headers.get("origin");
  const headers = { vary: "Origin" };
  if (isAllowedOrigin(origin, env)) {
    headers["access-control-allow-origin"] = origin;
  }
  return headers;
}

/** Respuesta a una petición OPTIONS (preflight). */
export function preflight(request, env) {
  const origin = request.headers.get("origin");
  if (!isAllowedOrigin(origin, env)) {
    return json({ error: "origin" }, 403, { vary: "Origin" });
  }
  return new Response(null, {
    status: 204,
    headers: {
      vary: "Origin",
      "access-control-allow-origin": origin,
      "access-control-allow-methods": "GET, POST, OPTIONS",
      "access-control-allow-headers": "Content-Type",
      "access-control-max-age": "86400",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
    },
  });
}
