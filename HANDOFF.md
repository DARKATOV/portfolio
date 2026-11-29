# HANDOFF · atoperez.dev

Documento de traspaso para cualquier persona o asistente de IA que continúe este proyecto.
Léelo entero antes de tocar nada. Estado a **29 de noviembre de 2026** (6 proveedores de IA activos;
ciclo «laboratorio v2»: comparar el mejor modelo, tokens, coste, logos y PDF).

---

## 1. Qué es

Web personal de **Antonio Leonardo (Ato) Pérez Pereira**, ingeniero industrial y de software,
con la estética de su marca **Ato Labs** (https://atolabsofficial.com).

- **Producción:** https://atoperez.dev (también https://darkatov.github.io/portfolio/)
- **Repo:** https://github.com/DARKATOV/portfolio (público)
- **Idioma de la web y de la comunicación con el propietario:** español, con tildes correctas.

## 2. Arquitectura

```
site/              Web estática (HTML + CSS + JS, sin build). index.html es la página completa.
  assets/          Imágenes, PDFs de presentaciones, previas de tesis, logo, widget del laboratorio IA.
ai-lab/            Backend del laboratorio de IA: Cloudflare Worker (JS, ES modules).
  src/             index.js (router), cors, turnstile, limits, models, pricing, util, providers/*.
  test/            node:test (83 tests). `npm test` dentro de ai-lab/.
  wrangler.toml    Configuración del Worker (KV, variables públicas). Los secretos NO están aquí.
tests/check_site.py  Comprobación del sitio: secciones, enlaces locales, sin datos personales ni claves.
.github/workflows/pages.yml  CI: check_site + tests de ai-lab → despliegue de site/ a GitHub Pages.
docs/superpowers/  Especificaciones y plan de diseño.
```

### Despliegue
- **Web:** cada push a `main` que toque `site/`, `ai-lab/`, `tests/check_site.py` o el workflow
  ejecuta el CI y publica `site/` en GitHub Pages. No hay que hacer nada a mano.
- **Backend (Worker):** NO se despliega con el CI. Se despliega a mano desde `ai-lab/`:
  `npx wrangler deploy` (requiere `npx wrangler login` con la cuenta Cloudflare del propietario).
- **Dominio:** atoperez.dev registrado en **Squarespace Domains**. DNS: 4 registros A de GitHub Pages
  (185.199.108–111.153), CNAME `www` → darkatov.github.io, TXT `_github-pages-challenge-DARKATOV`
  (verificación). Dominio verificado en GitHub y HTTPS obligatorio activado.

## 3. Contenido de la web (secciones, en orden)

`inicio` · `perfil` · `ruta` · `soluciones` · `investigacion` · `experiencia` · `formacion` ·
`laboratorio-ia` · `contacto`

- **Academy: eliminada** (29-11-2026). La formación se ofrece desde Ato Labs; no volver a añadirla aquí.
- **Experiencia / Trayectoria:** resumen + franja de empresas que se desplaza lateralmente (`.logos`).
  Las «marcas» son monogramas en CSS (iniciales); el de Ato Labs usa su logo real. Para poner logos
  reales, sustituir el `<span class="co-mark">` por un `<img class="co-mark">` (46×46) en las DOS listas
  (la segunda es la copia `aria-hidden` que hace el bucle). Con `prefers-reduced-motion` queda estática.

- **Ruta tecnológica:** 10 etapas, de C++ en la universidad (2013) a Ato Labs (2024–actualidad).
- **Soluciones:** 4 presentaciones comerciales completas (ciberseguridad, aplicaciones, web,
  automatización) en visor página a página + PDF.
- **Investigación (pestañas):** informe 2026 (GMAO + IA sobre Google), proyecto de grado 2020
  (USB, Sobresaliente) y **Byteball Project · Team 36 · 4.º premio (2018)**.
  Solo 3 páginas de vista previa por documento, con marca de agua.
- **Laboratorio de IA:** ver sección 4.
- **Contacto:** formulario Web3Forms con hCaptcha; el email del propietario NO aparece en el código.

## 4. Laboratorio de IA

- **Worker:** https://atoperez-ai-lab.atoperez-ai-lab.workers.dev
  (`GET /api/models`, `POST /api/chat`). Contrato y diseño: `docs/superpowers/specs/2026-11-28-ai-lab-design.md`.
- **Widget:** `site/assets/ai-lab.js|css|config.js` + `ai-lab-pdf.js` + `logos/*.svg`. Config pública:
  endpoint + site key de Turnstile. Con `endpoint` vacío y en localhost funciona en **modo demostración**
  (respuestas, tokens y costes simulados).
- **Comparar = el mejor modelo de cada compañía** (uno por proveedor). Mejor = `<PROVEEDOR>_BEST` en
  `wrangler.toml` (`ANTHROPIC_BEST`, `GOOGLE_BEST`, `OPENAI_BEST`, `XAI_BEST`, `MOONSHOT_BEST`, `ZAI_BEST`)
  si está en la lista; si no, el primero de la lista que no sea ligero (mini, nano, lite, flash, fast,
  haiku, air). Hoy Anthropic → `claude-fable-5-2` (el más caro: 8/40 $/M); cambiar con `ANTHROPIC_BEST`.
- **Tokens y coste:** cada resultado trae `usage {input, output}` (lo que informa la API del proveedor)
  y `cost {usd, eur}`. Precios en `ai-lab/src/pricing.js` (USD por millón, **estimaciones a revisar**
  cuando cambien las tarifas; los `-flash` de Z.ai salen «Gratis»). Tipo de cambio: `USD_EUR` (0.87).
- **Logos de proveedor:** `site/assets/logos/` (de @lobehub/icons, MIT; ver su README.txt). Se ven en el
  desplegable propio (botón + listbox ARIA que refleja los `<select>` nativos, ocultos) y abajo a la
  derecha de cada tarjeta.
- **PDF:** botón «Descargar PDF» tras cada respuesta/comparación. Lo genera `ai-lab-pdf.js` en el
  navegador, sin librerías: A4, cabecera negra con logo de Ato Labs, acentos rojos, pregunta, métricas y
  respuestas. Fuentes estándar del PDF (WinAnsi): el español y el € salen bien; emojis o caracteres
  chinos (p. ej. alguna respuesta de GLM/Kimi) salen como «?».
- **Límites:** 3 mensajes y 1 comparación por visitante y día; tope diario global de llamadas;
  captcha Turnstile verificado en servidor; CORS solo para atoperez.dev, darkatov.github.io y localhost.
- **Proveedores** (aparecen solo si su secreto existe):

| Proveedor | Secreto | Estado (29-11-2026) |
|---|---|---|
| Anthropic · Claude | `ANTHROPIC_API_KEY` | ✅ Activo (clave de **workspace** Default; una clave de usuario/organización da 400) |
| Google · Gemini | `GEMINI_API_KEY` | ✅ Activo |
| OpenAI · ChatGPT | `OPENAI_API_KEY` | ✅ Activo (permisos: List models=Read, Model capabilities=Write) |
| xAI · Grok | `XAI_API_KEY` | ✅ Activo (6 modelos grok-4.x) |
| Moonshot · Kimi | `MOONSHOT_API_KEY` | ✅ Activo (kimi-k3.1-pro, kimi-k3) |
| Z.ai · GLM | `ZAI_API_KEY` | ✅ Clave activa; muestra `glm-4.5-flash` (respaldo de `ZAI_MODELS`). La guía actual de Z.ai usa `glm-5.3`: si la respuesta falla, cambiar `ZAI_MODELS` en `wrangler.toml` |

- **Otros secretos del Worker:** `TURNSTILE_SECRET`, `IP_SALT`. Se gestionan con
  `npx wrangler secret put NOMBRE` (la clave se pega cuando la pide; **nunca** en el chat ni en el repo).
- **Caché de modelos:** KV `models:v1` (6 h). Para refrescar tras añadir una clave:
  `npx wrangler kv key delete "models:v1" --binding LAB_KV --remote`.
- **Diagnóstico:** observability activada; los fallos de proveedores se registran (tipo, HTTP y mensaje
  de la API, nunca claves) en Cloudflare → Workers → atoperez-ai-lab → Observability.

## 5. Reglas del proyecto (respétalas)

1. **Flujo conservador:** un issue por cambio → rama desde `main` → commits pequeños con
   `Closes #N` → PR con milestone → merge **con commit de merge** (no squash) → comprobar producción.
2. **Sin push directo a `main`.**
3. **Antes de cada commit:** `python tests/check_site.py` y `npm test` en `ai-lab/` en verde.
4. **Privacidad:** el repo es público. Nunca DNI/NIF, IBAN, teléfono, dirección, email personal,
   carnets, datos de clientes ni nombres/carnets de coautores. La lista de términos vigilados vive en
   `tests/private-terms.txt`, **local y fuera de git** (créala en tu equipo si trabajas desde otra cuenta).
   Páginas excluidas a propósito: tesis 2026 p. 2 (NIF), tesis 2020 p. 3 (carnet) y p. 137 (email).
5. **Claves:** ninguna clave secreta en `site/` (el check lo bloquea). La site key pública de
   Turnstile sí puede estar en `ai-lab.config.js`.
6. **Código limpio:** HTML/CSS/JS sin dependencias en la web; sin `innerHTML` con texto externo;
   respetar `prefers-reduced-motion`; probar a 375 px sin desbordes.
7. **Commits:** mensajes en inglés, cuerpo descriptivo, trailer de coautoría si aplica.

## 6. Historial

| PR | Contenido | Issues |
|---|---|---|
| #6 | Portfolio v2: ruta tecnológica, investigación (2020 + Byteball), laboratorio de IA | #1 #2 #3 |
| #7 | Despliegue del backend y conexión de la web | #4 |
| #9 | Proveedores Grok, Kimi y Z.ai | #8 |
| — | Dominio atoperez.dev (configuración DNS/GitHub, sin código) | #5 |
| #13 | Handoff con los 6 proveedores activos | — |
| (rama `claude/busy-mccarthy-erzwaq`) | Sin Academy, trayectoria con franja de empresas, CTA inclusivo, comparar el mejor modelo, tokens, coste €/$, logos, PDF | #14–#21, #23 (#22 = despliegue manual) |

Milestone: **Portfolio v2 · atoperez.dev** (https://github.com/DARKATOV/portfolio/milestone/1).

## 7. Pendiente / ideas

- **Desplegar el Worker** con los cambios del 29-11-2026 (issue #22): sin despliegue, la web nueva sigue
  funcionando, pero «comparar» usa el reparto antiguo y no salen tokens ni coste. Desde `ai-lab/`:
  `npx wrangler deploy` y después `npx wrangler kv key delete "models:v1" --binding LAB_KV --remote`.
- **Probar en producción** «Comparar el mejor modelo de cada compañía» con los 6 proveedores y descargar el PDF.
- **Revisar precios** de `src/pricing.js` contra las consolas de cada proveedor (sobre todo Grok, Kimi y GLM).
- **Z.ai:** confirmar en su consola el id del modelo (gratuito si existe) y ajustar `ZAI_MODELS` (rama `chore/zai-models`). No usar la clave del «GLM Coding Plan» (otro endpoint).
- Consolas: Z.ai https://z.ai/manage-apikey/apikey-list · Kimi https://platform.moonshot.ai · Grok https://console.x.ai.
- Poner **límites de gasto** en las consolas de Anthropic y OpenAI.
- Mejoras de seguridad aplazadas (aceptables para una demo de 3 mensajes): contadores atómicos con
  Durable Objects y límite de tasa en `/api/models`.
- Revisar en la web los textos marcados como decisión del asistente: fecha «2024 – actualidad» de
  Ato Labs, año del curso Google Cloud DevOps (2026) y el nombre
  del concurso de Byteball («Novedades del mundo cripto», aportado por el propietario).
- El propietario planea una **nueva versión de la web** con más funcionalidades y **apps privadas**
  en otros repos.

## 8. Aprendizajes prácticos (evitan tiempo perdido)

- **Claves de Anthropic:** debe ser una clave con ámbito de **workspace** (p. ej. Default). Las claves
  de usuario/organización devuelven `400 This API key is not scoped to a workspace`. Hay una clave de
  ámbito «Organización» sin uso que conviene borrar en la consola.
- **ChatGPT Plus / Claude Pro / Gemini app no incluyen API.** La API se paga aparte en cada consola.
- **`wrangler secret put`** se ejecuta desde `ai-lab/` y lleva el **nombre** del secreto; el valor se
  pega cuando lo pide. Una clave de Gemini quedó expuesta en el chat y debe estar ya rotada.
- **Squarespace** pide verificación con clave de acceso (passkey) antes de editar DNS.
- **Windows/PowerShell 5.1:** los mensajes de commit con comillas dobles rompen los argumentos; usar
  `git commit -F archivo`.
- **GitHub Pages + Actions:** si un despliegue falla con «No artifacts named github-pages», relanzar
  con un `workflow_dispatch` nuevo, no con «re-run» (duplica el artefacto).
- **Caché del laboratorio:** tras añadir/cambiar una clave, borrar `models:v1` en KV; la propagación
  tarda ~1 min.
- **Sesiones de Claude Code en la nube:** no pueden usar Wrangler ni llegar al Worker (*.workers.dev lo
  bloquea el proxy y no hay sesión de Cloudflare). El código y los tests sí; el `wrangler deploy`, los
  `secret put` y la prueba en producción se hacen desde el equipo del propietario.
- **`wrangler secret put` sin pegar la clave a mano:** `echo CLAVE | npx wrangler secret put NOMBRE` funciona,
  pero deja la clave en el historial de la terminal; mejor el modo interactivo (la pide y no se ve).

## 9. Archivos fuera del repo (equipo del propietario)

- `C:\Users\atope\Documents\atodev\maqueta\`: maquetas v1 y v2 del diseño (referencia histórica).
- `tests/private-terms.txt` y `.claude/` (configuración de vista previa local): ignorados por git.
- Fuentes originales en `Descargas`: presentaciones 2026, informe de tesis 2026 y `TESIS FINAL.pdf`
  (2020). El documento de Byteball está en el apartado «Destacado» de LinkedIn.

## 10. Cómo empezar desde otra cuenta o sesión

```bash
git clone https://github.com/DARKATOV/portfolio && cd portfolio
python tests/check_site.py                 # crea antes tests/private-terms.txt (sección 5.4)
cd ai-lab && npm ci && npm test            # 83 tests
python -m http.server 8766 -d ../site      # vista local (laboratorio en modo demostración)
```

Para tocar el Worker hace falta acceso a la cuenta Cloudflare del propietario (`npx wrangler login`).
Para tocar el dominio, acceso a Squarespace Domains y a la configuración de Pages del repo.
