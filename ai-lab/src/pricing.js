// Coste APROXIMADO de cada respuesta a partir de los tokens que informa el proveedor.
// Precios públicos en USD por millón de tokens (entrada, salida), revisados el
// 29-11-2026. Son una estimación para el visitante, no una factura: revísalos
// cuando cambien las tarifas. Se usa la primera regla que encaja con el id.

export const PRICES_UPDATED = "2026-11-29";

// [proveedor, patrón del id, USD/M entrada, USD/M salida]
export const PRICE_RULES = [
  // Anthropic
  ["anthropic", /^claude-(fable|mythos)-5-2/, 8, 40],
  ["anthropic", /^claude-(fable|mythos)-5/, 10, 50],
  ["anthropic", /^claude-opus-5-5/, 4, 20],
  ["anthropic", /^claude-opus/, 5, 25],
  ["anthropic", /^claude-sonnet-5/, 2, 10],
  ["anthropic", /^claude-sonnet/, 3, 15],
  ["anthropic", /^claude-haiku-5-5/, 0.1, 0.5],
  ["anthropic", /^claude-haiku/, 1, 5],
  // Google (Gemini)
  ["google", /flash-lite/, 0.1, 0.4],
  ["google", /flash/, 0.3, 2.5],
  ["google", /pro/, 2, 12],
  ["google", /./, 0.3, 2.5],
  // OpenAI
  ["openai", /nano/, 0.05, 0.4],
  ["openai", /^o\d.*mini/, 1.1, 4.4],
  ["openai", /mini/, 0.25, 2],
  ["openai", /^o\d/, 2, 8],
  ["openai", /^(gpt-4o|chatgpt-4o)/, 2.5, 10],
  ["openai", /^gpt-4\.1/, 2, 8],
  ["openai", /./, 1.25, 10],
  // xAI (Grok)
  ["xai", /mini/, 0.3, 0.5],
  ["xai", /fast/, 0.2, 0.5],
  ["xai", /./, 3, 15],
  // Moonshot (Kimi)
  ["moonshot", /^moonshot-v1/, 0.2, 2],
  ["moonshot", /turbo/, 1.15, 8],
  ["moonshot", /./, 0.6, 2.5],
  // Z.ai (GLM): los modelos -flash son gratuitos.
  ["zai", /flash/, 0, 0],
  ["zai", /air/, 0.2, 1.1],
  ["zai", /./, 0.6, 2.2],
];

/** Precio {input, output} en USD por millón de tokens, o null si no hay regla. */
export function priceFor(providerId, modelId) {
  const rule = PRICE_RULES.find(([p, re]) => p === providerId && re.test(String(modelId)));
  return rule ? { input: rule[2], output: rule[3] } : null;
}

const round = (n) => Math.round(n * 1e6) / 1e6;

/**
 * Coste estimado {usd, eur} de un uso {input, output}. `usdToEur` es el tipo de
 * cambio (variable USD_EUR). Devuelve null si no hay precio para el modelo.
 */
export function estimateCost(providerId, modelId, usage, usdToEur) {
  const price = priceFor(providerId, modelId);
  if (!price || !usage) return null;
  const usd = (usage.input * price.input + usage.output * price.output) / 1e6;
  const rate = Number.isFinite(usdToEur) && usdToEur > 0 ? usdToEur : DEFAULT_USD_EUR;
  return { usd: round(usd), eur: round(usd * rate) };
}

export const DEFAULT_USD_EUR = 0.87;
