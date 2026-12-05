"""Build the CV PDFs (ES and EN) for atoperez.dev.

The CV is an HTML page per language (tools/cv/cv.es.html, tools/cv/cv.en.html)
with a shared stylesheet (tools/cv/cv.css), printed to an A4 PDF with headless
Chrome/Chromium. It uses the site's design: red top bar, Montserrat + Inter,
ink #0e0e10 and red #d7141f.

No email, phone or address: contact goes through the form at atoperez.dev.

Usage:
    python tools/build_cv.py site/assets

Needs Chrome, Chromium or Edge. Set CHROME=/path/to/browser if it is not found.
Fonts load from Google Fonts; without a connection the locally installed
Montserrat and Inter are used, or a system sans-serif as a last resort.
"""
import os
import pathlib
import shutil
import subprocess
import sys
import tempfile

HERE = pathlib.Path(__file__).resolve().parent / "cv"
OUTPUTS = {"es": "cv-ato-perez-es.pdf", "en": "cv-ato-perez-en.pdf"}
CANDIDATES = [
    "google-chrome", "google-chrome-stable", "chromium", "chromium-browser", "chrome", "msedge",
    r"C:\Program Files\Google\Chrome\Application\chrome.exe",
    r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
    r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
]


def find_browser() -> str:
    env = os.environ.get("CHROME")
    if env:
        return env
    for name in CANDIDATES:
        found = shutil.which(name) or (name if os.path.isfile(name) else None)
        if found:
            return found
    sys.exit("No se encontró Chrome/Chromium/Edge. Define la variable CHROME con su ruta.")


def build(lang: str, out_dir: pathlib.Path, browser: str) -> pathlib.Path:
    src = HERE / f"cv.{lang}.html"
    out = out_dir / OUTPUTS[lang]
    with tempfile.TemporaryDirectory() as profile:
        subprocess.run(
            [browser, "--headless=new", "--no-sandbox", "--disable-gpu", "--no-pdf-header-footer",
             f"--user-data-dir={profile}", f"--print-to-pdf={out.resolve()}", src.resolve().as_uri()],
            check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=120,
        )
    if not out.exists() or out.stat().st_size == 0:
        sys.exit(f"No se generó {out}")
    return out


if __name__ == "__main__":
    target = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else ".")
    target.mkdir(parents=True, exist_ok=True)
    chrome = find_browser()
    for code in OUTPUTS:
        print(build(code, target, chrome))
