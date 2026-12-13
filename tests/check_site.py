"""Static checks for site/: structure, local links and no personal data.

Personal terms that must never be published are NOT stored in this public
repo. They are read from tests/private-terms.txt (git-ignored, one term per
line) and/or the PRIVATE_TERMS environment variable (newline separated).
"""
import json
import os
import pathlib
import re
import sys

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parent / "site"
SECTIONS = ["inicio", "perfil", "trayectoria", "soluciones", "proyectos", "investigacion", "laboratorio-ia",
            "formacion", "contacto"]
FEATURED = ["kalkulathor", "contacts-api", "pokedex", "tareas-django"]  # con captura, en el carrusel
PROJECTS = FEATURED + ["meteo", "python", "contador", "palabras"]  # el resto, en «Ver los otros 4»
PLANS = ["presencia", "atencion", "asistente-ia"]  # planes para pymes, en #soluciones
DECKS = {"ciberseguridad": 12, "aplicaciones": 13, "web": 13, "automatizacion": 13}
TEXT_EXT = {".html", ".css", ".js", ".txt", ".md", ""}
# Anything shaped like a provider API key must never ship in the static site.
KEY_PATTERNS = [
    re.compile(r"sk-ant-[A-Za-z0-9_\-]{10,}"),
    re.compile(r"sk-(?:proj-)?[A-Za-z0-9_\-]{20,}"),
    re.compile(r"AIza[0-9A-Za-z_\-]{30,}"),
    re.compile(r"0x4AAAA[0-9A-Za-z_\-]{24,}"),  # Turnstile *secret* keys (public site keys are shorter)
]


def private_terms() -> list:
    terms = ["tesis-p2."]  # thesis page 2 carries a tax id
    local = HERE / "private-terms.txt"
    if local.exists():
        terms += local.read_text(encoding="utf-8").splitlines()
    terms += os.environ.get("PRIVATE_TERMS", "").splitlines()
    return [t.strip() for t in terms if t.strip() and not t.startswith("#")]


FORBIDDEN = private_terms()


def main() -> int:
    errors = []
    index = ROOT / "index.html"
    if not index.exists():
        print("FAIL: site/index.html no existe")
        return 1
    html = index.read_text(encoding="utf-8")

    for sid in SECTIONS:
        if f'id="{sid}"' not in html:
            errors.append(f"falta sección #{sid}")

    if 'id="academy"' in html or "Academy" in html:
        errors.append("la sección Academy se retiró (#14)")
    if 'class="banner"' in html:
        errors.append("queda el banner de vista previa")

    # contact form
    for needle, msg in [
        ('id="contact-form"', "falta el formulario #contact-form"),
        ('name="access_key"', "falta access_key de Web3Forms"),
        ('class="h-captcha"', "falta el captcha"),
        ('name="botcheck"', "falta el honeypot botcheck"),
        ('value="Otro"', "falta la opción «Otro» en el asunto"),
        ('name="message"', "falta el cuerpo del mensaje"),
    ]:
        if needle not in html:
            errors.append(msg)
    if "contact-us" in html:
        errors.append("sigue el contacto de Ato Labs")
    if "PEGA_AQUI_TU_ACCESS_KEY" in html:
        errors.append("access_key de Web3Forms sin configurar (PEGA_AQUI_TU_ACCESS_KEY)")

    refs = set(re.findall(r'(?:src|href)="([^"#]+)"', html))
    for ref in refs:
        if ref.startswith("/"):
            errors.append(f"ruta absoluta: {ref}")
        elif not re.match(r"^(https?:|mailto:)", ref) and not (ROOT / ref).exists():
            errors.append(f"enlace roto: {ref}")
    for slug in FEATURED:
        if f'assets/proyectos/{slug}.webp' not in html:
            errors.append(f"falta la captura del proyecto destacado {slug}")
    for slug in PROJECTS:
        if f'data-proj="{slug}"' not in html:
            errors.append(f"falta el proyecto {slug}")
    if html.count('class="proj-date"') != len(PROJECTS):
        errors.append("cada proyecto debe mostrar su fecha de creación")
    for slug in PLANS:
        if f'data-plan="{slug}"' not in html:
            errors.append(f"falta el plan {slug}")
    if 'id="inicios-pre-ia"' not in html:
        errors.append("falta el bloque de inicios pre-IA")
    if 'href="#proyectos"' not in html:
        errors.append("falta el enlace a #proyectos en el menú")
    for key, n in DECKS.items():
        for i in range(1, n + 1):
            if not (ROOT / "assets" / key / f"{i:02d}.jpg").exists():
                errors.append(f"falta assets/{key}/{i:02d}.jpg")
        if not (ROOT / "assets" / f"{key}.pdf").exists():
            errors.append(f"falta assets/{key}.pdf")

    for cv in ("cv-ato-perez-es.pdf", "cv-ato-perez-en.pdf"):
        if not (ROOT / "assets" / cv).exists():
            errors.append(f"falta assets/{cv}")

    # English version: same structure, relative links resolved from site/en/
    en = ROOT / "en" / "index.html"
    if not en.exists():
        errors.append("falta site/en/index.html (versión en inglés)")
    else:
        en_html = en.read_text(encoding="utf-8")
        if '<html lang="en"' not in en_html:
            errors.append("en/index.html debe declarar lang=\"en\"")
        for sid in SECTIONS:
            if f'id="{sid}"' not in en_html:
                errors.append(f"en: falta sección #{sid}")
        for slug in PROJECTS:
            if f'data-proj="{slug}"' not in en_html:
                errors.append(f"en: falta el proyecto {slug}")
        for slug in PLANS:
            if f'data-plan="{slug}"' not in en_html:
                errors.append(f"en: falta el plan {slug}")
        for ref in set(re.findall(r'(?:src|href)="([^"#]+)"', en_html)):
            if ref.startswith("/"):
                errors.append(f"en: ruta absoluta: {ref}")
            elif not re.match(r"^(https?:|mailto:)", ref) and not (ROOT / "en" / ref).resolve().exists():
                errors.append(f"en: enlace roto: {ref}")
        if 'hreflang="en"' not in html or 'hreflang="es"' not in en_html:
            errors.append("faltan los enlaces entre idiomas (hreflang)")

    # NFC contact page: never indexed, data only as ciphertext
    card = ROOT / "card-personal-contact"
    if card.exists():
        page = (card / "index.html").read_text(encoding="utf-8")
        if 'name="robots" content="noindex' not in page:
            errors.append("card-personal-contact sin noindex")
        if "card-personal-contact" in html or (en.exists() and "card-personal-contact" in en.read_text(encoding="utf-8")):
            errors.append("index.html enlaza la página privada de contacto")
        enc = card / "contact.enc.json"
        if not enc.exists():
            errors.append("falta card-personal-contact/contact.enc.json")
        elif set(json.loads(enc.read_text(encoding="utf-8"))) != {"v", "iv", "ct"}:
            errors.append("contact.enc.json no tiene el formato cifrado esperado")

    for path in ROOT.rglob("*"):
        rel = path.relative_to(ROOT).as_posix()
        for bad in FORBIDDEN:
            if bad in rel:
                errors.append(f"nombre prohibido: {rel}")
        if path.is_file() and path.suffix in TEXT_EXT:
            text = path.read_text(encoding="utf-8", errors="ignore")
            for bad in FORBIDDEN:
                if bad in text:
                    errors.append(f"dato prohibido '{bad}' en {rel}")
            for pat in KEY_PATTERNS:
                if pat.search(text):
                    errors.append(f"posible clave de API en {rel}")

    # AI lab: own page per language, teaser on the home page
    for rel, lang, other in (("lab/index.html", "es", "en"), ("en/lab/index.html", "en", "es")):
        lab = ROOT / rel
        if not lab.exists():
            errors.append(f"falta site/{rel} (laboratorio de IA)")
            continue
        lab_html = lab.read_text(encoding="utf-8")
        if f'<html lang="{lang}"' not in lab_html:
            errors.append(f"{rel}: debe declarar lang=\"{lang}\"")
        for needle in ('id="ail"', 'id="ail-form"', "ai-lab.config.js", "ai-lab.js", "ai-lab.css", f'hreflang="{other}"'):
            if needle not in lab_html:
                errors.append(f"{rel}: falta {needle}")
        for ref in set(re.findall(r'(?:src|href)="([^"#]+)"', lab_html)):
            if ref.startswith("/"):
                errors.append(f"{rel}: ruta absoluta: {ref}")
            elif not re.match(r"^(https?:|mailto:)", ref) and not (lab.parent / ref).resolve().exists():
                errors.append(f"{rel}: enlace roto: {ref}")
    for name, page in (("index.html", html), ("en/index.html", en_html if en.exists() else "")):
        if 'href="lab/"' not in page:
            errors.append(f"{name}: falta el enlace al laboratorio (lab/)")
        if 'id="ail"' in page:
            errors.append(f"{name}: el widget del laboratorio vive ahora en lab/")

    if errors:
        print("FAIL:\n  " + "\n  ".join(sorted(set(errors))))
        return 1
    print("OK")
    return 0


if __name__ == "__main__":
    sys.exit(main())
