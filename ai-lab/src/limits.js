// Límites: mensajes por visitante y día, una comparación por visitante y día
// y tope global de llamadas diario (KV).
// KV es eventualmente consistente: los límites son "blandos" ante ráfagas
// simultáneas, suficiente para acotar costes en un portfolio.

import { intVar, sha256Hex, todayUTC, visitorId } from "./util.js";

const TTL_SECONDS = 172800; // 48 h: las claves caducan solas.
export const MIN_SALT_LENGTH = 16;

export function limitsConfig(env) {
  return {
    messagesPerVisitor: intVar(env, "MESSAGES_PER_VISITOR", 3),
    comparesPerVisitor: 1,
    dailyCallCap: intVar(env, "DAILY_CALL_CAP", 200),
  };
}

/** true si IP_SALT existe y tiene al menos MIN_SALT_LENGTH caracteres. */
export function hasValidSalt(env) {
  return typeof env?.IP_SALT === "string" && env.IP_SALT.length >= MIN_SALT_LENGTH;
}

export class MissingSaltError extends Error {
  constructor() {
    super("IP_SALT ausente o demasiado corta");
    this.name = "MissingSaltError";
  }
}

/** Hash anónimo del visitante (IPv6 reducida a /64). Nunca se guarda la IP en claro. */
export async function visitorHash(env, ip) {
  if (!hasValidSalt(env)) throw new MissingSaltError();
  return sha256Hex(env.IP_SALT + visitorId(ip));
}

/** Clave de la cuota de mensajes del visitante. */
export async function visitorKey(env, ip, date = todayUTC()) {
  return `v:${await visitorHash(env, ip)}:${date}`;
}

/** Clave de la cuota de comparaciones del visitante. */
export async function compareKey(env, ip, date = todayUTC()) {
  return `c:${await visitorHash(env, ip)}:${date}`;
}

export function globalKey(date = todayUTC()) {
  return `g:${date}`;
}

async function readCount(kv, key) {
  const raw = await kv.get(key);
  const n = Number.parseInt(raw ?? "0", 10);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

/** Mensajes que le quedan hoy al visitante (sin consumir). */
export async function getRemaining(env, ip) {
  const { messagesPerVisitor } = limitsConfig(env);
  const used = await readCount(env.LAB_KV, await visitorKey(env, ip));
  return Math.max(0, messagesPerVisitor - used);
}

/**
 * Comprueba los límites y, si caben, reserva ANTES de llamar a los proveedores.
 * Orden: límite del visitante → límite de comparaciones (solo "compare") →
 * tope global → reservar. Si algo no cabe, no se toca ninguna cuota.
 * @returns {Promise<{ok:true, remaining:number} | {ok:false, error:"limit"|"compare_limit"|"budget", remaining?:number}>}
 */
export async function reserve(env, ip, callsNeeded, { compare = false } = {}) {
  const kv = env.LAB_KV;
  const { messagesPerVisitor, comparesPerVisitor, dailyCallCap } = limitsConfig(env);
  const date = todayUTC();
  const vKey = await visitorKey(env, ip, date);
  const cKey = await compareKey(env, ip, date);
  const gKey = globalKey(date);

  const used = await readCount(kv, vKey);
  if (used >= messagesPerVisitor) return { ok: false, error: "limit" };
  const remainingNow = Math.max(0, messagesPerVisitor - used);

  let comparesUsed = 0;
  if (compare) {
    comparesUsed = await readCount(kv, cKey);
    if (comparesUsed >= comparesPerVisitor) return { ok: false, error: "compare_limit", remaining: remainingNow };
  }

  const calls = await readCount(kv, gKey);
  if (calls + callsNeeded > dailyCallCap) return { ok: false, error: "budget" };

  const newCount = used + 1;
  await kv.put(vKey, String(newCount), { expirationTtl: TTL_SECONDS });
  if (compare) await kv.put(cKey, String(comparesUsed + 1), { expirationTtl: TTL_SECONDS });
  await kv.put(gKey, String(calls + callsNeeded), { expirationTtl: TTL_SECONDS });
  return { ok: true, remaining: Math.max(0, messagesPerVisitor - newCount) };
}
