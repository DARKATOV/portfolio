import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_USD_EUR, estimateCost, priceFor } from "../src/pricing.js";
import { call, compare, makeEnv, postChat } from "./_helpers.js";

test("priceFor: primera regla que encaja por proveedor e id", () => {
  assert.deepEqual(priceFor("anthropic", "claude-fable-5-2"), { input: 8, output: 40 });
  assert.deepEqual(priceFor("anthropic", "claude-opus-5-5"), { input: 4, output: 20 });
  assert.deepEqual(priceFor("anthropic", "claude-haiku-5-5"), { input: 0.1, output: 0.5 });
  assert.deepEqual(priceFor("google", "gemini-2.5-flash-lite"), { input: 0.1, output: 0.4 });
  assert.deepEqual(priceFor("openai", "gpt-5-mini"), { input: 0.25, output: 2 });
  assert.deepEqual(priceFor("zai", "glm-4.5-flash"), { input: 0, output: 0 });
  assert.equal(priceFor("otro", "x"), null);
});

test("estimateCost: USD por millón × tokens, y EUR con el tipo de cambio", () => {
  // 1000 × 4 $/M + 500 × 20 $/M = 0,004 + 0,01 = 0,014 $
  assert.deepEqual(estimateCost("anthropic", "claude-opus-5-5", { input: 1000, output: 500 }, 0.9), { usd: 0.014, eur: 0.0126 });
  const d = estimateCost("anthropic", "claude-opus-5-5", { input: 1000, output: 500 }, NaN);
  assert.equal(d.eur, Math.round(0.014 * DEFAULT_USD_EUR * 1e6) / 1e6);
  assert.equal(estimateCost("otro", "x", { input: 1, output: 1 }, 0.9), null);
});

test("chat: cada resultado con uso trae coste {usd, eur}", async () => {
  const { env } = makeEnv({ USD_EUR: "0.5" });
  const { body } = await call(env, postChat(compare()));
  const claude = body.results.find((r) => r.provider === "anthropic");
  // Mock de Anthropic: 10 de entrada y 5 de salida con claude-fable-5-2 (8/40 $/M).
  assert.deepEqual(claude.cost, { usd: 0.00028, eur: 0.00014 });
  const openai = body.results.find((r) => r.provider === "openai");
  assert.ok(!("cost" in openai), "sin uso no hay coste");
});
