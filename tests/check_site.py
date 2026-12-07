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
SECTIONS = ["inicio", "perfil", "ruta", "soluciones", "investigacion", "laboratorio-ia",
            "experiencia", "formacion", "academy", "contacto"]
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
    for key, n in DECKS.items():
        for i in range(1, n + 1):
            if not (ROOT / "assets" / key / f"{i:02d}.jpg").exists():
                errors.append(f"falta assets/{key}/{i:02d}.jpg")
        if not (ROOT / "assets" / f"{key}.pdf").exists():
            errors.append(f"falta assets/{key}.pdf")

    # NFC contact page: never indexed, data only as ciphertext
    card = ROOT / "card-personal-contact"
    if card.exists():
        page = (card / "index.html").read_text(encoding="utf-8")
        if 'name="robots" content="noindex' not in page:
            errors.append("card-personal-contact sin noindex")
        if "card-personal-contact" in html:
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

    if errors:
        print("FAIL:\n  " + "\n  ".join(sorted(set(errors))))
        return 1
    print("OK")
    return 0


if __name__ == "__main__":
    sys.exit(main())
