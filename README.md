# atoperez.dev

> Traspaso del proyecto (estado, arquitectura, reglas y pendientes): [HANDOFF.md](HANDOFF.md)  
> Guía para sesiones de Claude Code: [CLAUDE.md](CLAUDE.md)

Web personal de Antonio Leonardo (Ato) Pérez Pereira, con el estilo de [Ato Labs](https://atolabsofficial.com/).

- `site/` — sitio estático (HTML, CSS y JS sin build) y sus `assets/`.
- `tests/check_site.py` — comprueba secciones, enlaces locales y que no se publiquen datos personales.
- `.github/workflows/pages.yml` — ejecuta el check y despliega `site/` a GitHub Pages en cada push a `main`.

## Ver en local

```bash
python -m http.server 8000 -d site
python tests/check_site.py
```
