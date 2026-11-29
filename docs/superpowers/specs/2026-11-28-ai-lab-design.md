# Laboratorio de IA en atoperez.dev — diseño

Fecha: 2026-11-28 · Estado: aprobado por el usuario (descripción detallada en el chat); decisiones técnicas mías marcadas.

## Intención
Que un visitante pruebe modelos de IA de varios proveedores (Claude/Anthropic, Gemini/Google, ChatGPT/OpenAI)
desde la web: elegir un modelo y enviar un mensaje, o preguntar lo mismo a todos y comparar respuestas.
Máximo 3 mensajes por visitante, captcha antes de cada envío. Demuestra la capacidad de integración de IA.

## UI (decidida por el usuario)
- Recuadro con, arriba a la izquierda, selector de proveedor + modelo.
- Casilla «Preguntar a todos los modelos»: al marcarla se deshabilitan los selectores.
- Debajo, el mensaje; debajo, el resultado.
- Un modelo → una respuesta tipo mensaje. Todos → carrusel con una tarjeta por modelo.
- Captcha verificado antes de cada envío; contador «te quedan N de 3».

## Restricciones
- Las claves de API **nunca** llegan al navegador ni al repo: viven como secretos del backend.
- GitHub Pages es estático → hace falta un backend mínimo.
- Coste acotado: 3 mensajes/visitante/día, tope diario global de llamadas, `max_tokens` bajo, mensaje ≤ 1000 caracteres.
- Sin registrar el contenido de los mensajes.

## Enfoques considerados
1. **Cloudflare Worker + Turnstile + KV (elegido, decisión mía).** Gratis, una sola cuenta da backend, captcha
   verificable en servidor y almacén para los límites. Despliegue con `wrangler`.
2. Función de Vercel (cuenta ya existente): sin almacén ni captcha integrados → servicios extra (Upstash, hCaptcha).
3. Llamar a las APIs desde el navegador: expone las claves. Descartado.

## Contrato API (Worker)
- `GET /api/models` → `{ providers:[{id,name,models:[{id,name}]}], limits:{messagesPerVisitor,maxChars}, remaining }`.
  Solo aparecen proveedores con clave configurada. Lista de modelos obtenida de cada API de modelos, filtrada y cacheada.
- `POST /api/chat` `{ mode:"single"|"compare", provider?, model?, message, token }` →
  `{ remaining, results:[{provider,providerName,model,modelName,ok,text?,error?,ms,usage?,cost?}] }`.
  - `usage: {input, output}`: tokens que informa el proveedor (solo si la respuesta es correcta).
  - `cost: {usd, eur}`: coste aproximado (tabla `src/pricing.js` y tipo `USD_EUR`).
  - «compare» consulta **un modelo por proveedor**, el mejor (`<PROVEEDOR>_BEST` o el primero no ligero),
    como mucho `COMPARE_MAX`. (Cambio del 29-11-2026; antes era un reparto por turnos.)
  400 entrada inválida · 403 captcha · 429 límite de visitante · 503 tope diario o sin proveedores.
- CORS solo para los orígenes permitidos (atoperez.dev, darkatov.github.io, localhost).

## Proveedores
- Anthropic: SDK oficial `@anthropic-ai/sdk` (`messages.create`, `models.list`), `output_config.effort: "low"` en
  modelos actuales, gestión de `stop_reason: "refusal"`. Sin `fallbacks` de servidor: en un comparador la respuesta
  debe ser del modelo elegido (decisión mía).
- Google: REST `generativelanguage.googleapis.com/v1beta` (`models`, `:generateContent`).
- OpenAI: REST `api.openai.com/v1` (`models`, `chat/completions`).

## Fuera de alcance
Historial multi-turno, streaming, subida de archivos, cuentas de usuario.
