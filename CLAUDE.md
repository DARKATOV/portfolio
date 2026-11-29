# CLAUDE.md · atoperez.dev

Guía rápida para sesiones de Claude Code. El contexto completo (arquitectura, despliegue,
estado del laboratorio de IA, historial, pendientes y aprendizajes) está en **[HANDOFF.md](HANDOFF.md)**:
léelo al empezar. Si cambias algo que el handoff describe, actualiza los dos archivos en el mismo PR.

## Proyecto

- Web personal de Ato con la estética de Ato Labs. Producción: https://atoperez.dev (GitHub Pages).
- `site/`: HTML + CSS + JS estático, sin build ni dependencias. `index.html` es la página completa.
- `ai-lab/`: backend del laboratorio de IA, Cloudflare Worker (JS, ES modules) con tests `node:test`.
- Textos de la web y comunicación con el propietario en **español con tildes**. Código y commits en inglés.

## Comandos

```bash
python tests/check_site.py           # comprobación del sitio (necesita tests/private-terms.txt, local)
cd ai-lab && npm ci && npm test      # tests del Worker
python -m http.server 8766 -d site   # vista local (laboratorio en modo demostración)
```

- La web se despliega sola con el CI al hacer merge en `main`.
- El Worker **no** se despliega con el CI: `npx wrangler deploy` desde `ai-lab/`, a mano, con la
  cuenta Cloudflare del propietario. Los secretos van con `npx wrangler secret put NOMBRE`.

## Reglas

1. Un issue por cambio → rama desde `main` → commits pequeños con `Closes #N` / `Refs #N` →
   PR con milestone → merge **con commit de merge** (no squash) → comprobar producción.
2. Nunca push directo a `main`. El propietario aprueba cada merge.
3. Antes de cada commit: `python tests/check_site.py` y `npm test` en `ai-lab/`, ambos en verde.
4. Repo **público**: nunca DNI/NIF, IBAN, teléfono, dirección, email personal, carnets, datos de
   clientes ni de coautores. Ninguna clave secreta en `site/` ni en el repo (tampoco en el chat).
5. Web sin dependencias, sin `innerHTML` con texto externo, respetando `prefers-reduced-motion`
   y sin desbordes a 375 px.
6. Commits y PR firmados como trabajo del propietario (cuenta DARKATOV): **sin** trailers
   `Co-Authored-By`, enlaces de sesión ni pies «Generated with…».
