# atoperez.dev

> Traspaso del proyecto (estado, arquitectura, reglas y pendientes): [HANDOFF.md](HANDOFF.md)

Web personal de Antonio Leonardo (Ato) Pérez Pereira, con el estilo de [Ato Labs](https://atolabsofficial.com/).

- `site/` — sitio estático (HTML, CSS y JS sin build) y sus `assets/`.
- `tests/check_site.py` — comprueba secciones, enlaces locales y que no se publiquen datos personales.
- `.github/workflows/pages.yml` — ejecuta el check y despliega `site/` a GitHub Pages en cada push a `main`.

## Ver en local

```bash
python -m http.server 8000 -d site
python tests/check_site.py
```

## Tarjeta NFC · `/card-personal-contact/`

Página privada para guardar el contacto (.vcf), solo accesible desde el chip NFC de la tarjeta.

- Los datos viven en `private/contacto.json` (git-ignored) y se publican **cifrados** (AES-GCM)
  en `site/card-personal-contact/contact.enc.json`.
- La clave está en `private/nfc-key.txt` (git-ignored) y solo se graba en el chip, en el fragmento
  de la URL (`#k=…`), que el navegador nunca envía al servidor. Sin clave la página no muestra nada.
- `noindex` y sin enlaces desde la web; el check falla si `index.html` la enlaza.

```bash
cp private/contacto.example.json private/contacto.json   # rellenar email, teléfono, WhatsApp
node tools/encrypt-contact.mjs            # cifra con la clave actual e imprime la URL del chip
node tools/encrypt-contact.mjs --rotate   # clave nueva: hay que reprogramar los chips
```
