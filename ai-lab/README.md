# Laboratorio de IA — backend (Cloudflare Worker)

Backend del **Laboratorio de IA** de [atoperez.dev](https://atoperez.dev): permite que un visitante pruebe
modelos de **Anthropic (Claude)**, **Google (Gemini)**, **OpenAI (ChatGPT)**, **xAI (Grok)**, **Moonshot (Kimi)**
y **Z.ai (GLM)** desde la web, con un modelo
concreto o preguntando lo mismo a todos para comparar respuestas.

- Máximo **3 mensajes por visitante y día** (el modo «comparar» cuenta como 1 y solo se puede usar **una vez al día**).
- **Captcha Cloudflare Turnstile** verificado en el servidor antes de cada envío.
- Las **claves de API nunca llegan al navegador ni al repositorio**: viven como secretos del Worker.
- No se registra el contenido de los mensajes. La IP solo se guarda como hash con sal.

## Arquitectura

```
Navegador (GitHub Pages: site/)
  │  1. Turnstile genera un token
  │  2. POST /api/chat { mode, provider, model, message, token }
  ▼
Cloudflare Worker  (ai-lab/src/index.js)
  ├─ CORS: solo orígenes de ALLOWED_ORIGINS
  ├─ Valida la entrada (≤ 1000 caracteres, cuerpo ≤ 16 KB)
  ├─ Verifica el token en challenges.cloudflare.com (siteverify)
  ├─ KV (LAB_KV): cuota del visitante + tope diario global + caché de modelos (6 h)
  └─ Proveedores en paralelo (30 s de timeout cada uno)
       ├─ Anthropic → SDK oficial @anthropic-ai/sdk (messages.create / models.list)
       ├─ Google    → REST generativelanguage.googleapis.com/v1beta
       └─ Compatibles con OpenAI (chat/completions + GET /models, src/providers/openai.js)
            ├─ OpenAI   → api.openai.com/v1
            ├─ xAI      → api.x.ai/v1
            ├─ Moonshot → api.moonshot.ai/v1
            └─ Z.ai     → api.z.ai/api/paas/v4
```

| Archivo | Qué hace |
| --- | --- |
| `src/index.js` | Router: `GET /api/models`, `POST /api/chat`, `OPTIONS`; 404/405 para lo demás |
| `src/cors.js` | Lista de orígenes permitidos, cabeceras CORS y preflight |
| `src/turnstile.js` | Verificación del captcha en el servidor |
| `src/limits.js` | Cuota por visitante (`v:<hash>:<fecha>`) y tope global (`g:<fecha>`) |
| `src/models.js` | Lista de modelos por proveedor: filtrado, orden, caché y reparto de «comparar» |
| `src/providers/*.js` | Llamada a cada proveedor y traducción de errores a mensajes cortos en español |
| `src/util.js` | Respuestas JSON, timeouts, SHA-256 y lectura de variables |

## API

`GET /api/models`

```json
{
  "providers": [{ "id": "anthropic", "name": "Anthropic · Claude", "models": [{ "id": "claude-opus-5-5", "name": "Claude Opus 5.5" }] }],
  "limits": { "messagesPerVisitor": 3, "maxChars": 1000 },
  "remaining": 3
}
```

Solo aparecen los proveedores cuya clave está configurada. `remaining` no consume cuota.

`POST /api/chat` con `{ "mode": "single" | "compare", "provider"?, "model"?, "message", "token" }`

```json
{
  "remaining": 2,
  "results": [
    { "provider": "anthropic", "providerName": "Anthropic · Claude", "model": "claude-opus-5-5",
      "modelName": "Claude Opus 5.5", "ok": true, "text": "…", "ms": 1840 }
  ]
}
```

- `single`: un resultado para el par proveedor/modelo (debe estar en la lista actual).
- `compare`: un resultado por modelo de todos los proveedores (máximo `COMPARE_MAX`, repartido por turnos
  entre proveedores), en paralelo; cuenta como **un** mensaje del visitante pero como N llamadas del tope global.
- Si un modelo falla, su resultado lleva `ok: false` y `error` (frase corta en español); el resto no se ve afectado.

| Código | Cuerpo | Cuándo |
| --- | --- | --- |
| 400 | `{ "error": "invalid", "detail": "…" }` | JSON roto, mensaje vacío o largo, modo o modelo no válido, cuerpo > 16 KB |
| 403 | `{ "error": "captcha" }` | Falta el token o Turnstile lo rechaza (no se consume cuota) |
| 403 | `{ "error": "origin" }` | Petición de navegador desde un origen no permitido |
| 429 | `{ "error": "limit", "remaining": 0 }` | El visitante ya usó sus mensajes de hoy |
| 429 | `{ "error": "compare_limit", "remaining": N }` | El visitante ya usó su comparación de hoy (puede seguir con un modelo) |
| 503 | `{ "error": "budget" }` | Se alcanzó el tope diario global de llamadas (no se consume la cuota del visitante) |
| 503 | `{ "error": "unavailable" }` | Falta `IP_SALT` (o tiene < 16 caracteres), ningún proveedor configurado, Turnstile caído o error interno |

Orden de comprobaciones en `/api/chat`: `IP_SALT` válida → token presente → validación → captcha (incluido el
hostname) → cuota del visitante → comparación del día (solo `compare`, clave `c:<hash>:<fecha>`) → tope global →
reserva → llamadas a los proveedores.

**Captcha y hostname.** Además de `success`, el Worker exige que el `hostname` que devuelve siteverify sea uno
de los hosts públicos de `ALLOWED_ORIGINS` (se excluyen `localhost` y `127.0.0.1`). La variable
`ALLOW_LOCAL_CAPTCHA = "1"` desactiva esa comprobación **solo para desarrollo local** con las claves de prueba
(que devuelven un hostname ficticio); no la definas nunca en producción.

## Despliegue paso a paso

Requisitos: Node.js 22 o superior (los tests usan globs de `node --test`) y una cuenta gratuita de Cloudflare.

1. **Cuenta de Cloudflare**: créala en <https://dash.cloudflare.com/sign-up> (el plan gratuito basta).
2. **Dependencias**:
   ```bash
   cd ai-lab
   npm install
   ```
3. **Iniciar sesión con Wrangler** (abre el navegador):
   ```bash
   npx wrangler login
   ```
4. **Crear el almacén KV** y pegar el `id` que devuelve en `wrangler.toml` (sustituye `REEMPLAZAR_CON_ID_KV`):
   ```bash
   npx wrangler kv namespace create LAB_KV
   ```
5. **Crear el widget de Turnstile**: panel de Cloudflare → *Turnstile* → *Add widget*.
   - Nombre: `atoperez-ai-lab` · Modo: *Managed*.
   - Hostnames: `atoperez.dev` y `darkatov.github.io`.
   - Copia la **Site Key** (pública, va en el frontend) y la **Secret Key** (secreta, va al Worker).
6. **Guardar los secretos** (cada comando pide el valor; no queda en ningún archivo):
   ```bash
   npx wrangler secret put TURNSTILE_SECRET
   npx wrangler secret put IP_SALT            # obligatoria: cadena aleatoria de 16+ caracteres
   npx wrangler secret put ANTHROPIC_API_KEY  # solo los proveedores que quieras activar
   npx wrangler secret put GEMINI_API_KEY
   npx wrangler secret put OPENAI_API_KEY
   npx wrangler secret put XAI_API_KEY        # opcionales: ver «Proveedores adicionales»
   npx wrangler secret put MOONSHOT_API_KEY
   npx wrangler secret put ZAI_API_KEY
   ```
   Para generar una sal: `node -e "console.log(crypto.randomUUID() + crypto.randomUUID())"`.
   Un proveedor sin clave simplemente no aparece en el selector.
7. **Desplegar**:
   ```bash
   npx wrangler deploy
   ```
   Wrangler muestra la URL del Worker, del estilo `https://atoperez-ai-lab.<tu-subdominio>.workers.dev`.
8. **Comprobar**:
   ```bash
   curl https://atoperez-ai-lab.<tu-subdominio>.workers.dev/api/models
   ```
9. **Conectar el frontend**: pon la URL del Worker (endpoint, sin barra final) y la **Site Key** de Turnstile en
   `site/assets/ai-lab.config.js`, haz commit y deja que GitHub Pages publique.

Si más adelante cambias de dominio, actualiza `ALLOWED_ORIGINS` en `wrangler.toml` y los hostnames del widget de
Turnstile, y vuelve a desplegar.

## Cómo conseguir cada clave de API

> **Importante:** las suscripciones de chat (Claude Pro/Max, Gemini en la app/Google AI Pro, ChatGPT Plus/Pro)
> **no incluyen acceso a la API**. La API se contrata y factura aparte, en la consola de desarrolladores de
> cada empresa. Tu suscripción personal no sirve para conectar este laboratorio.

- **Anthropic (Claude)** — <https://console.anthropic.com>
  1. Crea la cuenta de la consola (es distinta de la suscripción de claude.ai, aunque uses el mismo correo).
  2. *Billing*: compra **créditos prepago** (la API no tiene plan gratuito).
  3. *API Keys* → *Create Key* → guárdala con `npx wrangler secret put ANTHROPIC_API_KEY`.
  4. Recomendado: en *Limits* fija un **límite de gasto mensual** bajo.
- **Google (Gemini)** — <https://aistudio.google.com>
  1. *Get API key* → *Create API key* (crea o elige un proyecto de Google Cloud).
  2. Tiene **nivel gratuito** con límites de peticiones por minuto/día; si lo superas, el modelo devolverá un
     error de saturación hasta que se reinicie el cupo. En el nivel gratuito Google puede usar el contenido para
     mejorar sus productos; si eso te preocupa, activa la facturación del proyecto.
  3. Guárdala con `npx wrangler secret put GEMINI_API_KEY`.
- **OpenAI (ChatGPT)** — <https://platform.openai.com>
  1. *Settings → Billing*: añade **créditos prepago** (la API no es gratuita aunque tengas ChatGPT Plus).
  2. *API keys* → *Create new secret key* (mejor una clave de proyecto) → `npx wrangler secret put OPENAI_API_KEY`.
  3. Recomendado: fija un **presupuesto/límite** del proyecto. Algunos modelos pueden exigir verificar la
     organización; si un modelo da error, déjalo fuera con `OPENAI_MODELS`.

### Proveedores adicionales (Grok, Kimi, Z.ai)

Los tres usan una API compatible con OpenAI. Son opcionales: **un proveedor sin clave no aparece** en el
selector ni en «comparar». Cada comando se ejecuta desde la carpeta `ai-lab` y pide el valor por teclado.
**Nunca pegues una clave en un chat, issue o commit**: solo en el prompt de `wrangler secret put`.

- **xAI (Grok)** — <https://console.x.ai>
  1. Crea la cuenta y, en *API Keys*, genera una clave. Puede que tengas que **añadir créditos** antes de usarla.
  2. Guárdala:
     ```bash
     npx wrangler secret put XAI_API_KEY
     ```
  3. Opcional: limita los modelos con `XAI_MODELS` en `wrangler.toml`.
- **Moonshot (Kimi)** — <https://platform.moonshot.ai>
  1. En *API Keys* crea una clave. El coste es bajo, pero funciona con **saldo prepago (recarga)**.
  2. Guárdala:
     ```bash
     npx wrangler secret put MOONSHOT_API_KEY
     ```
  3. Opcional: limita los modelos con `MOONSHOT_MODELS`.
- **Z.ai (GLM)** — plataforma abierta de <https://z.ai> (documentación en <https://docs.z.ai>)
  1. En *API Keys* crea una clave. Los modelos **GLM Flash** (p. ej. `glm-4.5-flash`) son **gratuitos**.
  2. Guárdala:
     ```bash
     npx wrangler secret put ZAI_API_KEY
     ```
  3. `ZAI_MODELS` (por defecto `glm-4.5-flash`) es la lista blanca y, además, la lista de respaldo si falla el
     listado de modelos de la API. Vacía, se ofrecen todos los `glm-*` de texto.

Después, `npx wrangler deploy`: la caché de modelos se recalcula sola al detectar las claves nuevas.

## Control de costes

| Mecanismo | Valor por defecto | Dónde |
| --- | --- | --- |
| Mensajes por visitante y día | 3 | `MESSAGES_PER_VISITOR` |
| Tope global de llamadas a proveedores por día | 200 | `DAILY_CALL_CAP` |
| Modelos máximos en «comparar» | 12 | `COMPARE_MAX` |
| Modelos ofrecidos por proveedor | 6 | `MAX_MODELS_PER_PROVIDER` |
| Longitud del mensaje | 1000 caracteres | `MAX_CHARS` |
| Tokens de salida | Claude 1024 · Gemini 2048 · OpenAI, Grok, Kimi y GLM 2048 | código de cada proveedor |
| Esfuerzo de razonamiento | `effort: "low"` en los Claude actuales | `src/providers/anthropic.js` |
| Listas blancas de modelos | `ANTHROPIC_MODELS`, `GEMINI_MODELS`, `OPENAI_MODELS`, `XAI_MODELS`, `MOONSHOT_MODELS`, `ZAI_MODELS` | `wrangler.toml` |

- Una sola conversación de un turno, sin historial ni streaming: cada mensaje es una llamada corta.
- Los modelos `-pro` de OpenAI (solo Responses API y muy caros) se excluyen automáticamente.
- Además, fija **límites de gasto en cada consola** (Anthropic *Limits*, presupuesto del proyecto de OpenAI,
  alertas de facturación de Google Cloud). Es la red de seguridad definitiva.
- KV es eventualmente consistente: ante ráfagas simultáneas los límites son «blandos» (pueden colarse unas
  pocas peticiones de más). Para un portfolio es suficiente; si necesitaras límites estrictos, usa Durable Objects.

Tras cambiar variables, `npx wrangler deploy`. La lista de modelos se cachea 6 h en KV, pero se recalcula sola si
cambian las claves configuradas o las listas blancas. Para forzarlo manualmente:

```bash
npx wrangler kv key delete models:v1 --binding LAB_KV --remote
```

## Desarrollo local

1. Copia `.dev.vars.example` a `.dev.vars` (está en `.gitignore`) y rellena las claves que quieras probar.
   Usa las **claves de prueba de Turnstile**:
   - Site key (frontend) que siempre pasa: `1x00000000000000000000AA`
   - Secret key (Worker) que siempre pasa: `1x0000000000000000000000000000000AA`
   - Para probar el rechazo: secret `2x0000000000000000000000000000000AA`.
   - Pon `ALLOW_LOCAL_CAPTCHA="1"` en `.dev.vars` (ya viene en el ejemplo): las claves de prueba no devuelven
     tu hostname. No añadas `localhost` al widget de producción.
2. Arranca el Worker (KV se simula en local, en `.wrangler/`):
   ```bash
   npx wrangler dev
   ```
   Queda en `http://localhost:8787`.
3. Sirve la web (`python -m http.server 8766 --directory site`, ya permitido en `ALLOWED_ORIGINS`) y apunta
   `site/assets/ai-lab.config.js` a `http://localhost:8787` con la site key de prueba.

Con claves reales, cada mensaje local consume créditos de verdad.

## Tests

```bash
npm test
```

Usan `node:test`, un KV falso en memoria y un `fetch` simulado: **ninguna llamada sale a la red** y no hace
falta ninguna clave. Cubren CORS, captcha, cuotas, tope global, validación, la forma exacta de cada petición a
los proveedores, rechazos, «comparar», filtrado y caché de modelos, y que ningún secreto aparezca en las respuestas.

`env.__FETCH__` es **solo para tests**: permite inyectar el `fetch` simulado (todas las llamadas salientes,
incluido el SDK de Anthropic, pasan por él). No lo definas nunca en `wrangler.toml` ni como secreto.

## Seguridad y privacidad

- Claves solo como secretos de Cloudflare (`wrangler secret put`); `.dev.vars` está ignorado por git.
- Los errores que ve el visitante son frases propias: nunca se reenvía el cuerpo de respuesta de un proveedor.
- No se registra el contenido de los mensajes; ante un error interno solo se registra el tipo de error.
- La IP se guarda como `SHA-256(IP_SALT + IP)` y las claves de KV caducan a las 48 h. Las IPv6 se reducen a
  su prefijo `/64` antes del hash (un mismo cliente suele tener todo un /64). Sin `IP_SALT` válida la API
  responde 503 en lugar de guardar hashes sin sal.
- `.dev.vars*` y `.env*` están en `.gitignore` (salvo `.dev.vars.example`).
- Respuestas con `Cache-Control: no-store` y `X-Content-Type-Options: nosniff`.
