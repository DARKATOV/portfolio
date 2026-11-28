# Portfolio atoperez.dev (estilo Ato Labs) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Publicar la maqueta v2 aprobada como sitio estático en `site/`, desplegado a GitHub Pages con Actions.

**Architecture:** Una página `site/index.html` (HTML+CSS+JS inline) con `site/assets/` (imágenes de presentaciones, 3 páginas de tesis, PDFs). Un script Python sin dependencias `tests/check_site.py` valida estructura, enlaces locales y ausencia de datos personales. Workflow `.github/workflows/pages.yml` publica `site/`.

**Tech Stack:** HTML/CSS/JS, Google Fonts (Inter, Montserrat), Python 3 stdlib para checks, GitHub Actions (`actions/upload-pages-artifact@v3`, `actions/deploy-pages@v4`).

**Spec:** `docs/superpowers/specs/2026-11-28-portfolio-atolabs-design.md`

## Global Constraints
- Colores: `#0e0e10`, `#d7141f`; títulos Montserrat 800; texto Inter.
- Prohibido en `site/`: los términos de `tests/private-terms.txt` (local, no versionado) y `tesis-p2`.
- Tesis: solo `tesis-p1.jpg`, `tesis-p47.jpg`, `tesis-p57.jpg`.
- Sin paso de build; sin banner de «Vista previa».
- Nada de commit/push sin OK explícito del usuario.

## Review Focus
- Enlace local roto (imagen/PDF referenciado que no existe en `site/assets`) → check_site falla.
- Dato personal colado en HTML o en nombres de archivo → check_site falla.
- Desborde horizontal a 375 px → verificación en navegador (Task 3).
- Visor: Escape/flechas y cierre sin dejar `overflow:hidden` en body → verificación en navegador.
- Sitio servido en subruta (`/portfolio/`) antes del dominio → todas las rutas relativas (check_site rechaza `src="/` y `href="/`).

---

### Task 1: Sitio en `site/` + check

**Files:**
- Create: `tests/check_site.py`, `site/index.html` (desde `../maqueta/portfolio-v2.html`), `site/assets/**` (desde `../maqueta/assets`)

**Interfaces:**
- Produces: `python tests/check_site.py` → exit 0 e imprime `OK`; exit 1 listando fallos.

- [ ] **Step 1: Write the check** — `check_site.py` comprueba: (a) existe `site/index.html`; (b) contiene ids `inicio, perfil, soluciones, investigacion, experiencia, formacion, academy, contacto`; (c) todo `src=`/`href=` relativo existe bajo `site/` (incluye rutas `assets/{key}/NN.jpg` para keys `ciberseguridad:12, aplicaciones:13, web:13, automatizacion:13`); (d) ninguna ruta absoluta `"/...`; (e) ninguna cadena prohibida (Global Constraints) en archivos de texto ni en nombres de archivo; (f) no aparece `class="banner"`.
- [ ] **Step 2: Run** `python tests/check_site.py` → FAIL (`site/index.html` no existe).
- [ ] **Step 3:** Copiar maqueta y assets; quitar el banner y su CSS.
- [ ] **Step 4: Run** `python tests/check_site.py` → `OK`.

### Task 2: Limpieza del repo y despliegue

**Files:**
- Delete: `atoperezdev/`
- Create: `.github/workflows/pages.yml`, `site/CNAME` (`atoperez.dev`)
- Modify: `README.md`

- [ ] **Step 1:** Workflow: `on: push` a `main` con `paths: [site/**, .github/workflows/pages.yml]` + `workflow_dispatch`; permisos `pages: write`, `id-token: write`, `contents: read`; job `deploy` con checkout, `configure-pages@v5`, `upload-pages-artifact@v3` (`path: site`), `deploy-pages@v4`; job previo que ejecuta `python tests/check_site.py`.
- [ ] **Step 2:** README: qué es, cómo ver en local (`python -m http.server -d site`), cómo se despliega, `tests/check_site.py`.
- [ ] **Step 3: Run** `python tests/check_site.py` → `OK`; `git status` muestra borrado de `atoperezdev/` y nuevos archivos.

### Task 3: Verificación en navegador

- [ ] Servir `site/` en 127.0.0.1:8766; comprobar consola sin errores, todas las imágenes cargan, `scrollWidth == innerWidth` a 375 px, visor abre/navega/cierra con teclado.

### Task 4 (requiere OK del usuario): Commit, push y fuente de Pages

- [ ] Commit en rama `feat/atolabs-site`, PR o push a `main` según el usuario.
- [ ] `gh api -X PUT repos/DARKATOV/portfolio/pages -f build_type=workflow`.
- [ ] Dominio: `-f cname=atoperez.dev` tras verificar el dominio en GitHub.
