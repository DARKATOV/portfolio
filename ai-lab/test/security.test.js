import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { GOOD_TOKEN, SECRETS, call, compare, getModels, jsonResponse, makeEnv, postChat, single } from "./_helpers.js";
import { visitorId } from "../src/util.js";
import { visitorKey } from "../src/limits.js";
import { allowedCaptchaHosts, verifyTurnstile } from "../src/turnstile.js";

const isSiteverify = (r) => r.u.host === "challenges.cloudflare.com";
const providerCalls = (mock) =>
  mock.calls.filter((r) => ["api.anthropic.com", "generativelanguage.googleapis.com", "api.openai.com"].includes(r.u.host) && r.method === "POST");
const today = () => new Date().toISOString().slice(0, 10);

// ---------- .gitignore ----------

test(".gitignore ignora .dev.vars*, .env y .env.* pero no .dev.vars.example", () => {
  const lines = readFileSync(new URL("../.gitignore", import.meta.url), "utf8").split(/\r?\n/).map((l) => l.trim());
  for (const rule of [".dev.vars*", "!.dev.vars.example", ".env", ".env.*"]) assert.ok(lines.includes(rule), rule);
  assert.ok(lines.indexOf("!.dev.vars.example") > lines.indexOf(".dev.vars*"), "la excepción va después del patrón");
});

// ---------- IP_SALT obligatoria ----------

test("sin IP_SALT o con menos de 16 caracteres → 503 unavailable en /api/chat y /api/models", async () => {
  for (const salt of [undefined, "", "corta", "x".repeat(15)]) {
    const { env, mock, kv } = makeEnv({ IP_SALT: salt });
    const m = await call(env, getModels());
    assert.equal(m.status, 503, String(salt));
    assert.deepEqual(m.body, { error: "unavailable" });
    const c = await call(env, postChat(single("openai", "gpt-5")));
    assert.equal(c.status, 503);
    assert.deepEqual(c.body, { error: "unavailable" });
    assert.equal(mock.calls.length, 0, "no se llama a nada");
    assert.deepEqual(kv.keys(""), [], "no se escribe nada en KV");
  }
});

test("IP_SALT de exactamente 16 caracteres se acepta", async () => {
  const { env } = makeEnv({ IP_SALT: "x".repeat(16) });
  assert.equal((await call(env, getModels())).status, 200);
  assert.equal((await call(env, postChat(single("openai", "gpt-5")))).status, 200);
});

test("visitorKey lanza sin sal válida (nunca hashea sin sal)", async () => {
  await assert.rejects(visitorKey({ IP_SALT: "" }, "203.0.113.7"));
  await assert.rejects(visitorKey({}, "203.0.113.7"));
});

// ---------- IPv6 /64 ----------

test("visitorId: IPv4 sin cambios, IPv6 reducida a /64", () => {
  assert.equal(visitorId("203.0.113.7"), "203.0.113.7");
  assert.equal(visitorId("2001:db8:1:2:3:4:5:6"), "2001:0db8:0001:0002::/64");
  assert.equal(visitorId("2001:DB8:1:2::abcd"), "2001:0db8:0001:0002::/64");
  assert.equal(visitorId("2001:db8::1"), "2001:0db8:0000:0000::/64");
  assert.equal(visitorId("::1"), "0000:0000:0000:0000::/64");
  assert.equal(visitorId("::ffff:192.0.2.1"), "192.0.2.1", "IPv4 mapeada → IPv4");
  assert.equal(visitorId("unknown"), "unknown");
});

test("dos IPv6 del mismo /64 comparten cuota; otro /64 no", async () => {
  const { env } = makeEnv();
  const a = await call(env, postChat(single("openai", "gpt-5"), { ip: "2001:db8:aa:bb:1:2:3:4" }));
  assert.equal(a.body.remaining, 2);
  const b = await call(env, postChat(single("openai", "gpt-5"), { ip: "2001:db8:aa:bb:ffff::9" }));
  assert.equal(b.body.remaining, 1, "mismo /64");
  const c = await call(env, postChat(single("openai", "gpt-5"), { ip: "2001:db8:aa:bc::1" }));
  assert.equal(c.body.remaining, 2, "otro /64");
  assert.equal((await call(env, getModels({ ip: "2001:db8:aa:bb::77" }))).body.remaining, 1);
});

// ---------- Turnstile: hostname ----------

test("allowedCaptchaHosts excluye localhost y 127.0.0.1", () => {
  const { env } = makeEnv();
  assert.deepEqual([...allowedCaptchaHosts(env)].sort(), ["atoperez.dev", "darkatov.github.io"]);
});

test("token con hostname no permitido (o ausente) → 403 captcha sin consumir cuota", async () => {
  for (const hostname of ["evil.example", "localhost", "127.0.0.1", undefined]) {
    const { env, mock, kv } = makeEnv();
    mock.on(isSiteverify, () => jsonResponse({ success: true, hostname }));
    const { status, body } = await call(env, postChat(single("openai", "gpt-5")));
    assert.equal(status, 403, String(hostname));
    assert.equal(body.error, "captcha");
    assert.equal(providerCalls(mock).length, 0);
    assert.deepEqual(kv.keys("v:"), []);
  }
});

test("token de darkatov.github.io se acepta", async () => {
  const { env, mock } = makeEnv();
  mock.on(isSiteverify, () => jsonResponse({ success: true, hostname: "darkatov.github.io" }));
  assert.equal((await call(env, postChat(single("openai", "gpt-5")))).status, 200);
});

test("ALLOW_LOCAL_CAPTCHA=\"1\" acepta cualquier hostname; otros valores no", async () => {
  const mk = (flag) => {
    const { env, mock } = makeEnv({ ALLOW_LOCAL_CAPTCHA: flag });
    mock.on(isSiteverify, () => jsonResponse({ success: true, hostname: "localhost" }));
    return env;
  };
  assert.equal(await verifyTurnstile(mk("1"), GOOD_TOKEN, "203.0.113.7"), "ok");
  assert.equal(await verifyTurnstile(mk("true"), GOOD_TOKEN, "203.0.113.7"), "fail");
  assert.equal(await verifyTurnstile(mk(undefined), GOOD_TOKEN, "203.0.113.7"), "fail");
  // success:false sigue fallando aunque se permita lo local.
  const { env, mock } = makeEnv({ ALLOW_LOCAL_CAPTCHA: "1" });
  mock.on(isSiteverify, () => jsonResponse({ success: false, hostname: "localhost" }));
  assert.equal(await verifyTurnstile(env, GOOD_TOKEN, "203.0.113.7"), "fail");
});

test("ai-lab.config.js ya no aconseja añadir localhost al widget", () => {
  const src = readFileSync(new URL("../../site/assets/ai-lab.config.js", import.meta.url), "utf8");
  assert.ok(!/y localhost a la lista/i.test(src));
});

// ---------- Comparar: 1 por visitante y día ----------

test("compare: segunda comparación del día → 429 compare_limit con remaining, sin llamar a proveedores", async () => {
  const { env, mock, kv } = makeEnv();
  const first = await call(env, postChat(compare()));
  assert.equal(first.status, 200);
  assert.equal(first.body.remaining, 2);
  const [cKey] = kv.keys("c:");
  assert.match(cKey, new RegExp(`^c:[0-9a-f]{64}:${today()}$`));
  assert.equal(kv.map.get(cKey), "1");
  assert.equal(kv.puts.find((p) => p.key === cKey).opts.expirationTtl, 172800);
  // La parte hash coincide con la del visitante.
  assert.equal(cKey.slice(2), kv.keys("v:")[0].slice(2));

  const before = providerCalls(mock).length;
  const g = kv.map.get(`g:${today()}`);
  const second = await call(env, postChat(compare()));
  assert.equal(second.status, 429);
  assert.deepEqual(second.body, { error: "compare_limit", remaining: 2 });
  assert.equal(providerCalls(mock).length, before);
  assert.equal(kv.map.get(`g:${today()}`), g, "no consume tope global");

  // Sigue pudiendo preguntar a un modelo.
  const s = await call(env, postChat(single("openai", "gpt-5")));
  assert.equal(s.status, 200);
  assert.equal(s.body.remaining, 1);
});

test("compare: el límite se comprueba y reserva antes de llamar (captcha inválido no lo consume)", async () => {
  const { env, kv } = makeEnv();
  const bad = await call(env, postChat({ ...compare(), token: "malo" }));
  assert.equal(bad.status, 403);
  assert.deepEqual(kv.keys("c:"), []);
  assert.equal((await call(env, postChat(compare()))).status, 200);
});

test("compare: tope global insuficiente → 503 budget sin gastar la comparación", async () => {
  const { env, kv } = makeEnv({ DAILY_CALL_CAP: "5" });
  assert.equal((await call(env, postChat(compare()))).status, 503);
  assert.deepEqual(kv.keys("c:"), []);
});

test("compare: sin mensajes restantes manda limit (no compare_limit)", async () => {
  const { env } = makeEnv({ MESSAGES_PER_VISITOR: "1" });
  assert.equal((await call(env, postChat(single("openai", "gpt-5")))).status, 200);
  const r = await call(env, postChat(compare()));
  assert.equal(r.status, 429);
  assert.deepEqual(r.body, { error: "limit", remaining: 0 });
});

test("compare_limit es por visitante: otra IP puede comparar", async () => {
  const { env } = makeEnv();
  assert.equal((await call(env, postChat(compare()))).status, 200);
  assert.equal((await call(env, postChat(compare(), { ip: "192.0.2.200" }))).status, 200);
});

test("frontend: mensaje en español para compare_limit, también en modo demo", () => {
  const src = readFileSync(new URL("../../site/assets/ai-lab.js", import.meta.url), "utf8");
  assert.ok(src.includes("Ya has usado la comparación de hoy; puedes seguir preguntando a un modelo."));
  assert.match(src, /error: 'compare_limit'/, "mockChat imita el error");
  assert.ok(!Object.values(SECRETS).some((s) => src.includes(s)));
});
