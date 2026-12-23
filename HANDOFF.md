# HANDOFF · atoperez.dev

Documento de traspaso para cualquier persona o asistente de IA que continúe este proyecto.
Léelo entero antes de tocar nada. Estado a **23 de diciembre de 2026** (sin servicios ni planes, que viven en atolabsofficial.com; fondo de puntos animado; portada compacta de ~8.700 px, laboratorio de IA en su propia página `/lab`, 6 proveedores de IA activos, versión en inglés, CV de una página y vistas previas sociales).

---

## 1. Qué es

Web personal de **Antonio Leonardo (Ato) Pérez Pereira**, ingeniero industrial y de software,
con la estética de su marca **Ato Labs** (https://atolabsofficial.com).

- **Producción:** https://atoperez.dev (también https://darkatov.github.io/portfolio/)
- **Repo:** https://github.com/DARKATOV/portfolio (público)
- **Idioma de la web y de la comunicación con el propietario:** español, con tildes correctas.

## 2. Arquitectura

```
site/              Web estática (HTML + CSS + JS, sin build). index.html es la portada (español).
  en/index.html    Versión en inglés (misma estructura; rutas relativas con ../assets/).
  lab/, en/lab/    Página del laboratorio de IA (ES/EN), con el mismo menú y pie.
  assets/site.css  Estilos compartidos por la portada y el laboratorio (antes, un <style> en cada página).
  assets/          Imágenes, PDFs de presentaciones, previas de tesis, logo, widget del laboratorio IA.
ai-lab/            Backend del laboratorio de IA: Cloudflare Worker (JS, ES modules).
  src/             index.js (router), cors, turnstile, limits, models, util, providers/*.
  test/            node:test (83 tests). `npm test` dentro de ai-lab/.
  wrangler.toml    Configuración del Worker (KV, variables públicas). Los secretos NO están aquí.
tools/build_cv.py  Genera los CV en PDF (site/assets/cv-ato-perez-es|en.pdf) con Chrome sin interfaz.
tools/cv/          Plantillas del CV: cv.es.html, cv.en.html y cv.css (diseño de la web, A4, una página).
tools/build_social_previews.py  Genera las imágenes 1280×640 de vista previa social de los repos (requiere Pillow).
tests/check_site.py  Comprobación del sitio: secciones, enlaces locales, sin datos personales ni claves.
.github/workflows/pages.yml  CI: check_site + tests de ai-lab → despliegue de site/ a GitHub Pages.
docs/superpowers/  Especificaciones y plan de diseño.
docs/social-previews/  PNG de vista previa social de 10 repos (`_src/` = capturas de origen).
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

`inicio` · `perfil` · `trayectoria` · `proyectos` · `investigacion` · `formacion` · `laboratorio-ia` · `contacto`

Objetivo de la v2.2 (milestone «Home compacta»): que la portada se lea en ~10 pantallas. Lo largo va en desplegables
(`<details class="more">`) o en su propia página. Antes de añadir una sección nueva, valora si cabe en una existente.

- **Trayectoria** (`#trayectoria`): una sola línea de tiempo compacta (fusiona la antigua ruta tecnológica y la
  experiencia): 10 entradas con fecha, tipo, organización y una línea. El bloque «Inicios · antes de la IA»
  (`#inicios-pre-ia`) va plegado dentro de la entrada 2021 – 2023.
- **Servicios y planes:** retirados. Las presentaciones, los precios y los planes para pymes viven en
  **atolabsofficial.com** (repo `atolabs-web`); aquí solo queda el enlace al final de «Perfil» (`.biz`). El check
  impide que vuelvan. Los 4 PDF siguen en `site/assets/*.pdf` para no romper los enlaces ya enviados a clientes.
- **Fondo animado** (`assets/fondo.js`): puntos que flotan y forman una figura en cada sección. Cada hueco es un
  `<i class="fig" data-figura="sistema|espiral|codigo|lupa|sobre">`. Sin dependencias; con movimiento reducido
  se dibuja un solo fotograma.
- **Color:** el rojo es solo acento (botón principal, palabra rotatoria, subrayados, puntos y estado actual). Nada de
  paneles ni fondos rojos.
- **Investigación (3 tarjetas):** informe 2026 (GMAO + IA sobre Google), proyecto de grado 2020
  (USB, Sobresaliente) y **Byteball Project · Team 36 · 4.º premio (2018)**. Las vistas previas (3 páginas por
  documento, con marca de agua) y el detalle van en el desplegable de cada tarjeta.
- **Formación:** 4 tarjetas visibles; las 6 certificaciones, en un desplegable.
- **Laboratorio de IA:** en la portada solo hay un anuncio (`#laboratorio-ia`) con los logos y el botón a `lab/`;
  el widget vive en `site/lab/` y `site/en/lab/`. Ver sección 4.
- **Academy:** retirada (#14). La formación se ofrece desde Ato Labs.
- **Foto de perfil:** `assets/ato-perez-400|800.webp` (WebP, `srcset`), en el panel lateral del hero (`.me`).
- **Contacto:** formulario Web3Forms con hCaptcha; el email del propietario NO aparece en el código.

### Sección Proyectos

Ocho repositorios reescritos en diciembre de 2026, cada uno con milestone «v2.0 · Portfolio 2026»,
issues, una PR fusionada con commit de merge y CI. Las tarjetas están en `site/index.html`
(`#proyectos`) y sus capturas en `site/assets/proyectos/` (WebP 960×600).
Cada tarjeta indica cuándo se creó el repositorio y que se reescribió en diciembre de 2026.
El **carrusel** (`#proj-carousel`: scroll-snap, botones, puntos y teclado; 1 tarjeta en móvil, 2 en escritorio) muestra
los 4 destacados (Kalkulathor, Contacts API, Pokédex y Tareas). Los otros 4 van en el desplegable «Ver los otros 4
proyectos» (`#mas-proyectos`) con ficha compacta. Cada proyecto lleva `data-proj="<slug>"` (lo exige el check).

**Inicios · antes de la IA** (`#inicios-pre-ia`, dentro de la trayectoria): lista de 7 versiones originales de 2021 a 2023,
con mes y año de creación del repo y enlace al commit original en GitHub. Está en ES y EN; si se añade o cambia un proyecto, repetirlo en las dos.

| Proyecto | Repo | Demo | Publicación |
|---|---|---|---|
| Kalkulathor (Flutter) | `calculadora` | darkatov.github.io/calculadora | CI → rama `gh-pages` |
| Meteo (JS + Open-Meteo) | `wheather-api` | darkatov.github.io/wheather-api | Pages desde `master` (raíz) |
| Pokédex (React 19) | `pokedex` | darkatov.github.io/pokedex | CI → rama `gh-pages` |
| Contacts API (Express 5) | `expressProject` | darkatov.github.io/expressProject (referencia) | CI → rama `gh-pages` |
| Proyectos de Python | `pythonUdemy` | — (terminal) | — |
| Tareas (Django 6.1) | `djangocrud` | — (Docker) | — |
| Contador | `html-css-counter` | darkatov.github.io/html-css-counter | Pages desde `main` (raíz) |
| Palabras del día | `vocabularyBank` | darkatov.github.io/vocabularyBank | Pages desde `master` (raíz) |

**Pasos manuales pendientes** (la sesión de IA no puede cambiar ajustes de repositorio):
- *Settings → Pages* en `calculadora`, `pokedex` y `expressProject`: «Deploy from a branch» → `gh-pages` / root.
- *Settings → Pages* en `vocabularyBank`: «Deploy from a branch» → `master` / root.
- Hacer **público** `djangocrud` (antes, cambiar la contraseña antigua de PostgreSQL si se reutiliza en algún sitio:
  sigue en su historial).
- Revocar la clave antigua de Weatherbit (sigue en el historial de `wheather-api`).
- Descripción, web y *topics* de cada repo (opcional).
- Subir la **vista previa social** de cada repo (*Settings → Social preview*) desde `docs/social-previews/<repo>-social-preview.png`.
  Son 10: los 8 proyectos más `sos-racisme-redesign` y `portfolio`. GitHub no permite hacerlo por API.

### Versión en inglés y CV

- **`site/en/index.html`** es la traducción completa de `site/index.html`. **Cualquier cambio de contenido en la
  versión española debe repetirse en la inglesa** (el check exige las mismas secciones y tarjetas, `lang="en"`,
  enlaces relativos válidos y los `hreflang` cruzados). Las presentaciones y documentos siguen en español y la
  página inglesa lo indica.
- El widget del laboratorio (`assets/ai-lab.js`) sigue el idioma de la página con `tr('es', 'en')`.
- **CV:** el contenido está en `tools/cv/cv.es.html` y `tools/cv/cv.en.html` (estilos en `tools/cv/cv.css`).
  `python tools/build_cv.py site/assets` los imprime a PDF con Chrome, Chromium o Edge (variable `CHROME` si no lo
  encuentra). Debe caber en **una página A4**: si crece, recorta texto antes que reducir la letra. Sin email,
  teléfono ni dirección: el contacto es el formulario. **Web y CV deben decir lo mismo**: si cambia la experiencia,
  el perfil, la formación o los idiomas en la web (ES y EN), actualiza también las dos plantillas y regenera.
- **Experiencia actual:** el puesto de *Tech Lead y arquitecto de software* (2025 – actualidad) figura como
  «empresa del sector inmobiliario · confidencial». Decisión del propietario: **no nombrar la empresa** en la web,
  el CV ni los commits.

## 4. Laboratorio de IA

- **Worker:** https://atoperez-ai-lab.atoperez-ai-lab.workers.dev
  (`GET /api/models`, `POST /api/chat`). Contrato y diseño: `docs/superpowers/specs/2026-11-28-ai-lab-design.md`.
- **Páginas:** `site/lab/index.html` y `site/en/lab/index.html` (solo ellas cargan `ai-lab.js|css|config.js`).
- **Widget:** `site/assets/ai-lab.js|css|config.js`. Config pública: endpoint + site key de Turnstile.
  En localhost funciona en **modo demostración** (respuestas simuladas).
- **Comparar:** consulta solo el **mejor modelo de cada compañía** (uno por proveedor, máx. `COMPARE_MAX`).
  «Mejor» = `<PROVEEDOR>_BEST` (`ANTHROPIC_BEST`, `GOOGLE_BEST`, `OPENAI_BEST`, `XAI_BEST`, `MOONSHOT_BEST`, `ZAI_BEST`)
  si está en la lista; si no, el primero que no sea ligero (mini, flash, lite…).
- **Tokens y coste:** cada resultado trae `usage {input, output}` (lo que informa la API) y `cost {usd, eur}`
  aproximado con las tarifas de `ai-lab/src/pricing.js` y `USD_EUR` (`wrangler.toml`). La tarjeta los muestra bajo el
  tiempo de respuesta y lleva el logo del proveedor abajo a la derecha; los selectores son desplegables con logo
  (`site/assets/logos/`, de `@lobehub/icons`, MIT). Todo bilingüe ES/EN.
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
7. **Commits y PR como trabajo propio:** mensajes en inglés y cuerpo descriptivo, firmados solo como
   DARKATOV con el email `76508674+DARKATOV@users.noreply.github.com` (nunca el personal), **sin**
   `Co-Authored-By`, sin enlaces de sesión y sin pies «Generated with…». El historial de `main` se
   reescribió el 2-12-2026 para cumplirlo (contenido idéntico).

## 6. Historial

| PR | Contenido | Issues |
|---|---|---|
| #6 | Portfolio v2: ruta tecnológica, investigación (2020 + Byteball), laboratorio de IA | #1 #2 #3 |
| #7 | Despliegue del backend y conexión de la web | #4 |
| #9 | Proveedores Grok, Kimi y Z.ai | #8 |
| — | Dominio atoperez.dev (configuración DNS/GitHub, sin código) | #5 |
| #26 | Sección Proyectos y regla de autoría | #24 #25 |
| #28 | Bloque «Inicios · antes de la IA» (7 versiones originales) | #27 |
| #30 | Fecha de creación en cada tarjeta de proyecto | #29 |
| #33 | Versión en inglés y CV en PDF (ES/EN) | #31 #32 |
| #35 | Carrusel de proyectos en móvil y escritorio | #34 |
| #37 | Vistas previas sociales de los repos y `build_social_previews.py` | #36 |
| #39 | Sincronización del HANDOFF con el estado actual | #38 |
| #41 | Laboratorio v2: mejor modelo por compañía, tokens, coste y logos (recuperado de `claude/busy-mccarthy-erzwaq`) | #16 #17 #18 #19 |
| #43 | CV de una página con el diseño de la web (HTML + Chrome) y web alineada con el CV: Tech Lead, perfil full stack, inglés B1/B2 | #42 |
| #50 | Portada compacta (de ~16.000 a ~9.500 px): trayectoria única, 4 proyectos destacados, investigación y formación en tarjetas, sin Academy, laboratorio en `/lab`, foto de perfil, campo «¿Cuál?» oculto | #44 #45 #46 #14 #47 #20 #48 #49 |
| #52 | Página de contacto privada para la tarjeta NFC | — |
| #54 | Planes para pymes con alta y cuota mensual | — |
| este | Menos rojo, fondo de puntos animado y servicios/planes trasladados a atolabsofficial.com | — |

Milestones: **Portfolio v2 · atoperez.dev** (https://github.com/DARKATOV/portfolio/milestone/1),
**Portfolio v2.1 · Proyectos** (https://github.com/DARKATOV/portfolio/milestone/2) y
**Portfolio v2.2 · Home compacta** (https://github.com/DARKATOV/portfolio/milestone/3).

## 7. Pendiente / ideas

- **Desplegar el Worker** (`npx wrangler deploy` en `ai-lab/`) tras fusionar el PR del laboratorio v2: la web se publica sola, el Worker no. Después, probar en producción «Comparar el mejor modelo de cada compañía» con los 6 proveedores (requiere resolver el captcha en la web).
- **Z.ai:** confirmar en su consola el id del modelo (gratuito si existe) y ajustar `ZAI_MODELS` (rama `chore/zai-models`). No usar la clave del «GLM Coding Plan» (otro endpoint).
- Consolas: Z.ai https://z.ai/manage-apikey/apikey-list · Kimi https://platform.moonshot.ai · Grok https://console.x.ai.
- Poner **límites de gasto** en las consolas de Anthropic y OpenAI.
- Mejoras de seguridad aplazadas (aceptables para una demo de 3 mensajes): contadores atómicos con
  Durable Objects y límite de tasa en `/api/models`.
- Revisar en la web los textos marcados como decisión del asistente: fecha «2024 – actualidad» de
  Ato Labs, año del curso Google Cloud DevOps (2026), títulos de los cursos de Academy y el nombre
  del concurso de Byteball («Novedades del mundo cripto», aportado por el propietario).
- **Ciclo «laboratorio v2» pendiente** (la rama `claude/busy-mccarthy-erzwaq` nació del historial anterior
  a la reescritura del 2-12; hay que portar sus commits, no fusionarla): #15 franja de logos de empresas en la
  trayectoria (ya compactada en #44) y #21 descarga de la consulta en PDF (`ai-lab-pdf.js`, necesita versión inglesa).
  #14 y #20 se resolvieron en la v2.2.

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
