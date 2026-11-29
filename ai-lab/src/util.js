// Utilidades compartidas: respuestas JSON, timeouts, hash y lectura de variables.

const BASE_HEADERS = {
  "content-type": "application/json; charset=utf-8",
  "x-content-type-options": "nosniff",
  "cache-control": "no-store",
};

/** Respuesta JSON con las cabeceras de seguridad comunes. */
export function json(body, status = 200, extraHeaders = {}) {
  const headers = new Headers(BASE_HEADERS);
  for (const [k, v] of Object.entries(extraHeaders)) headers.set(k, v);
  return new Response(JSON.stringify(body), { status, headers });
}

/**
 * fetch usado para TODA llamada saliente (proveedores, Turnstile, listas de modelos).
 * `env.__FETCH__` existe solo para los tests (inyección de un fetch simulado);
 * en producción nunca se define y se usa el fetch global del Worker.
 */
export function getFetch(env) {
  if (env && typeof env.__FETCH__ === "function") return env.__FETCH__;
  return globalThis.fetch.bind(globalThis);
}

export class TimeoutError extends Error {
  constructor(ms) {
    super(`timeout after ${ms} ms`);
    this.name = "TimeoutError";
  }
}

/**
 * Ejecuta `task(signal)` con un límite de tiempo. Al vencer, aborta la señal y
 * rechaza con TimeoutError aunque la tarea ignore la señal.
 */
export async function withTimeout(task, ms) {
  const controller = new AbortController();
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new TimeoutError(ms));
    }, ms);
  });
  try {
    return await Promise.race([task(controller.signal), timeout]);
  } finally {
    clearTimeout(timer);
  }
}

/** fetch con timeout (por defecto 30 s). */
export function fetchWithTimeout(fetchFn, url, init = {}, ms = 30000) {
  return withTimeout((signal) => fetchFn(url, { ...init, signal }), ms);
}

/** SHA-256 en hexadecimal (Web Crypto, disponible en Workers y en Node). */
export async function sha256Hex(text) {
  const data = new TextEncoder().encode(String(text));
  const digest = await crypto.subtle.digest("SHA-256", data);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Fecha UTC en formato YYYY-MM-DD. */
export function todayUTC(now = new Date()) {
  return now.toISOString().slice(0, 10);
}

/** Entero positivo desde una variable de entorno, con valor por defecto. */
export function intVar(env, name, fallback) {
  const n = Number.parseInt(env?.[name] ?? "", 10);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

/** Lista separada por comas (sin vacíos ni espacios). */
export function listVar(env, name) {
  return String(env?.[name] ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

/** true si la variable existe y no está vacía. */
export function hasSecret(env, name) {
  return typeof env?.[name] === "string" && env[name].trim() !== "";
}

/** IP del visitante (Cloudflare la pone en CF-Connecting-IP). */
export function clientIp(request) {
  return request.headers.get("cf-connecting-ip") || "unknown";
}

/** Expande una IPv6 (admite "::" y sufijo IPv4) a 8 hextetos; null si no es válida. */
function expandIPv6(addr) {
  let s = String(addr).trim().toLowerCase();
  if (s.startsWith("[") && s.endsWith("]")) s = s.slice(1, -1);
  const zone = s.indexOf("%");
  if (zone !== -1) s = s.slice(0, zone);
  // Sufijo IPv4 embebido (p. ej. ::ffff:192.0.2.1) → dos hextetos.
  const v4 = s.match(/^(.*:)(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (v4) {
    const o = v4.slice(2, 6).map(Number);
    if (o.some((n) => n > 255)) return null;
    s = `${v4[1]}${((o[0] << 8) | o[1]).toString(16)}:${((o[2] << 8) | o[3]).toString(16)}`;
  }
  const parts = s.split("::");
  if (parts.length > 2) return null;
  const head = parts[0] ? parts[0].split(":") : [];
  const tail = parts.length === 2 && parts[1] ? parts[1].split(":") : [];
  let groups;
  if (parts.length === 2) {
    const fill = 8 - head.length - tail.length;
    if (fill < 1) return null;
    groups = [...head, ...Array(fill).fill("0"), ...tail];
  } else {
    groups = head;
  }
  if (groups.length !== 8 || groups.some((g) => !/^[0-9a-f]{1,4}$/.test(g))) return null;
  return groups.map((g) => g.padStart(4, "0"));
}

/**
 * Identificador del visitante a partir de su IP. IPv4 se usa tal cual; IPv6 se
 * reduce a su prefijo /64 (los 4 primeros hextetos), porque un mismo cliente
 * suele disponer de todo un /64 y rotar las direcciones dentro de él.
 */
export function visitorId(ip) {
  const raw = String(ip ?? "");
  if (!raw.includes(":")) return raw;
  const groups = expandIPv6(raw);
  if (!groups) return raw;
  // IPv4 mapeada (::ffff:a.b.c.d): se trata como la IPv4 que contiene.
  if (groups.slice(0, 5).every((g) => g === "0000") && groups[5] === "ffff") {
    const a = Number.parseInt(groups[6], 16);
    const b = Number.parseInt(groups[7], 16);
    return [a >> 8, a & 255, b >> 8, b & 255].join(".");
  }
  return `${groups.slice(0, 4).join(":")}::/64`;
}

/** Lee un JSON de KV; devuelve null si no existe o está corrupto. */
export async function kvGetJson(kv, key) {
  const raw = await kv.get(key);
  if (raw == null) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}
