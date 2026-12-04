"""Build the CV PDFs (ES and EN) for atoperez.dev from public site content only.
No email, phone or address: contact goes through the form at atoperez.dev."""
from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from reportlab.lib.colors import HexColor
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import (BaseDocTemplate, Frame, PageTemplate, Paragraph, Spacer, KeepTogether)
from reportlab.lib.styles import ParagraphStyle

F = "/usr/share/fonts/truetype/crosextra/"
pdfmetrics.registerFont(TTFont("C", F + "Carlito-Regular.ttf"))
pdfmetrics.registerFont(TTFont("CB", F + "Carlito-Bold.ttf"))
pdfmetrics.registerFont(TTFont("CI", F + "Carlito-Italic.ttf"))
pdfmetrics.registerFontFamily("C", normal="C", bold="CB", italic="CI", boldItalic="CB")

RED, INK, MUTED, LINE = HexColor("#d7141f"), HexColor("#0e0e10"), HexColor("#5e5e66"), HexColor("#d9d9de")

def styles():
    return dict(
        name=ParagraphStyle("name", fontName="CB", fontSize=24, leading=27, textColor=INK),
        role=ParagraphStyle("role", fontName="CB", fontSize=12, leading=15, textColor=RED, spaceBefore=2),
        meta=ParagraphStyle("meta", fontName="C", fontSize=9.5, leading=13, textColor=MUTED, spaceBefore=3),
        h=ParagraphStyle("h", fontName="CB", fontSize=10.5, leading=13, textColor=RED, spaceBefore=10, spaceAfter=3),
        body=ParagraphStyle("body", fontName="C", fontSize=10.5, leading=14, textColor=INK),
        job=ParagraphStyle("job", fontName="CB", fontSize=11, leading=14, textColor=INK, spaceBefore=5),
        when=ParagraphStyle("when", fontName="C", fontSize=9.5, leading=12, textColor=MUTED),
        bul=ParagraphStyle("bul", fontName="C", fontSize=10.5, leading=14, textColor=INK, leftIndent=9, bulletIndent=0),
        foot=ParagraphStyle("foot", fontName="CI", fontSize=8.5, leading=11, textColor=MUTED, spaceBefore=10),
    )

DATA = {
"es": dict(
    file="cv-ato-perez-es.pdf", title="CV · Antonio Leonardo (Ato) Pérez Pereira",
    role="Ingeniero industrial y de software · Tech lead · Ato Labs",
    meta='Santiago de Compostela, Galicia · presencial en Galicia y remoto · '
         '<a href="https://atoperez.dev/#contacto" color="#d7141f">atoperez.dev</a> · '
         '<a href="https://www.linkedin.com/in/ato-perez/" color="#d7141f">linkedin.com/in/ato-perez</a> · '
         '<a href="https://github.com/DARKATOV" color="#d7141f">github.com/DARKATOV</a>',
    H=["Perfil", "Experiencia", "Proyectos destacados", "Formación", "Certificaciones", "Competencias", "Idiomas"],
    profile="Combino la visión de un ingeniero de mantenimiento industrial con la de un desarrollador back-end y full stack. "
            "Diseño sistemas, arquitecturas de datos y automatizaciones con IA y en la nube que resuelven problemas reales de negocio, "
            "y dirijo el proyecto desde la idea hasta la implantación. Siete años creando soluciones tecnológicas, por cuenta ajena y como autónomo.",
    jobs=[
        ("Consultor de soluciones tecnológicas y director de proyectos · Ato Labs", "2024 – actualidad · Autónomo · Galicia y remoto",
         ["Diseño e implantación de soluciones tecnológicas y de automatización para empresas: diseño de sistemas, arquitectura de datos, cloud y Google Workspace, ciberseguridad y dirección de proyectos.",
          "Destacado: consultoría y viabilidad técnica de un software de gestión multiplataforma (Flutter) para el sector inmobiliario, con integraciones vía API, indicadores, escalabilidad SaaS e IA aplicada."]),
        ("Desarrollador back-end · Kreacia Labs", "dic. 2023 – actualidad · Jornada parcial · Remoto",
         ["Back-end y web scraping en Python a escala con Scrapy, Beautiful Soup, Splash y Celery (GitLab)."]),
        ("Programador full stack · ProOil de México", "may. 2022 – dic. 2023 · Remoto",
         ["Aplicación multiplataforma (Windows, Android e iOS) en Flutter y Dart para la gestión operativa de la empresa, con BI."]),
        ("Programador full stack · MigraCode Barcelona", "dic. 2020 – sept. 2021 · Formación + proyecto",
         ["Web de SOS Racisme Barcelona con React, Node.js y SQL, en equipo."]),
        ("Otros", "", ["Consejo ejecutivo, Federación Venezolana de Deportes Electrónicos (2018 – actualidad) · Emprendedor independiente, CrowdFlower Inc. (2016 – 2019) · Asesor de proyectos de mantenimiento, Club Camurí Grande (2015 – 2017)."]),
    ],
    projects=[
        "<b>Investigación: gestión del mantenimiento asistida por IA sobre Google</b> (informe 2026), evolución de mi proyecto de grado de 2020 (mención Sobresaliente).",
        "<b>Contacts API</b>: Express 5, Zod 4, SQLite, OpenAPI 3.1 y Docker; errores RFC 9457, rate limiting, 48 tests.",
        "<b>Tareas</b>: gestor multiusuario en Django 6.1 y PostgreSQL, endurecido para producción, 99 % de cobertura.",
        "<b>Kalkulathor</b> (Flutter) y <b>Pokédex</b> (React 19, TypeScript): tests, CI y demo web. Código en github.com/DARKATOV.",
        "<b>Laboratorio de IA</b> en atoperez.dev: Cloudflare Worker que compara 6 proveedores de modelos con captcha y límites.",
    ],
    edu=[
        ("Ingeniería de Mantenimiento Industrial · Universidad Simón Bolívar", "2013 – 2019 · Presidente de la AIM · Proyecto de grado: Sobresaliente"),
        ("Google Cloud DevOps Engineer · CNTG (Centro de Novas Tecnoloxías de Galicia)", "2026"),
        ("Full Stack Developer · MigraCode Barcelona", "2020 – 2021"),
    ],
    certs="PCAP – Certified Associate in Python Programming (2024) · Arquitectura Big Data (SEPE, 2024) · IA Aplicada a la Empresa (250 h) · "
          "Base de Datos Avanzadas · Big Data y Business Intelligence · Big Data y Transformación Digital · Python Total · Análisis de Datos con Excel · "
          "Fundamentos de la codificación I y II · Byteball Project, 4.º premio (2018).",
    skills="<b>Lenguajes:</b> Python, Dart, JavaScript/TypeScript, SQL, C++ · <b>Frameworks:</b> Flutter, NestJS, Express, React, Django · "
           "<b>Cloud y datos:</b> Google Cloud (Cloud Run, Cloud SQL, Secret Manager), Firebase, Docker, MySQL, PostgreSQL, BI · "
           "<b>Automatización e IA:</b> Make, n8n, Google Apps Script, scraping, asistentes de IA · <b>Gestión:</b> Jira, Confluence, Figma, GitHub, CI/CD.",
    langs="Español (nativo) · Inglés (básico).",
    foot="Contacto a través del formulario de atoperez.dev. Versión actualizada en https://atoperez.dev",
),
"en": dict(
    file="cv-ato-perez-en.pdf", title="CV · Antonio Leonardo (Ato) Pérez Pereira",
    role="Industrial and software engineer · Tech lead · Ato Labs",
    meta='Santiago de Compostela, Galicia, Spain · on site in Galicia and remote · '
         '<a href="https://atoperez.dev/en/#contacto" color="#d7141f">atoperez.dev</a> · '
         '<a href="https://www.linkedin.com/in/ato-perez/" color="#d7141f">linkedin.com/in/ato-perez</a> · '
         '<a href="https://github.com/DARKATOV" color="#d7141f">github.com/DARKATOV</a>',
    H=["Profile", "Experience", "Selected projects", "Education", "Certifications", "Skills", "Languages"],
    profile="I combine the view of an industrial maintenance engineer with that of a back-end and full stack developer. "
            "I design systems, data architectures and AI and cloud automations that solve real business problems, "
            "and I lead projects from the idea to the rollout. Seven years building technology solutions, as an employee and as a freelancer.",
    jobs=[
        ("Technology solutions consultant and project manager · Ato Labs", "2024 – present · Freelance · Galicia and remote",
         ["Design and rollout of technology and automation solutions for businesses: systems design, data architecture, cloud and Google Workspace, cybersecurity and project management.",
          "Highlight: consulting and technical feasibility for a cross-platform management software (Flutter) for a real estate company, with API integrations, KPIs, SaaS scalability and applied AI."]),
        ("Back-end developer · Kreacia Labs", "Dec 2023 – present · Part time · Remote",
         ["Back end and web scraping in Python at scale with Scrapy, Beautiful Soup, Splash and Celery (GitLab)."]),
        ("Full stack developer · ProOil de México", "May 2022 – Dec 2023 · Remote",
         ["Cross-platform application (Windows, Android and iOS) in Flutter and Dart for the company's operations management, with BI."]),
        ("Full stack developer · MigraCode Barcelona", "Dec 2020 – Sep 2021 · Training + project",
         ["Website for SOS Racisme Barcelona with React, Node.js and SQL, as a team."]),
        ("Other", "", ["Executive board, Venezuelan Esports Federation (2018 – present) · Independent entrepreneur, CrowdFlower Inc. (2016 – 2019) · Maintenance projects advisor, Club Camurí Grande (2015 – 2017)."]),
    ],
    projects=[
        "<b>Research: AI-assisted maintenance management on Google</b> (2026 report), an evolution of my 2020 degree project (graded Outstanding).",
        "<b>Contacts API</b>: Express 5, Zod 4, SQLite, OpenAPI 3.1 and Docker; RFC 9457 errors, rate limiting, 48 tests.",
        "<b>Tareas</b>: multi-user task manager in Django 6.1 and PostgreSQL, hardened for production, 99% coverage.",
        "<b>Kalkulathor</b> (Flutter) and <b>Pokédex</b> (React 19, TypeScript): tests, CI and web demo. Code at github.com/DARKATOV.",
        "<b>AI Lab</b> at atoperez.dev: a Cloudflare Worker that compares 6 model providers, with captcha and limits.",
    ],
    edu=[
        ("Industrial Maintenance Engineering · Universidad Simón Bolívar", "2013 – 2019 · President of the AIM · Degree project graded Outstanding"),
        ("Google Cloud DevOps Engineer · CNTG (Centro de Novas Tecnoloxías de Galicia)", "2026"),
        ("Full Stack Developer · MigraCode Barcelona", "2020 – 2021"),
    ],
    certs="PCAP – Certified Associate in Python Programming (2024) · Big Data Architecture (SEPE, 2024) · AI Applied to Business (250 h) · "
          "Advanced Databases · Big Data and Business Intelligence · Big Data and Digital Transformation · Python Total · Data Analysis with Excel · "
          "Coding Fundamentals I and II · Byteball Project, 4th prize (2018).",
    skills="<b>Languages:</b> Python, Dart, JavaScript/TypeScript, SQL, C++ · <b>Frameworks:</b> Flutter, NestJS, Express, React, Django · "
           "<b>Cloud and data:</b> Google Cloud (Cloud Run, Cloud SQL, Secret Manager), Firebase, Docker, MySQL, PostgreSQL, BI · "
           "<b>Automation and AI:</b> Make, n8n, Google Apps Script, scraping, AI assistants · <b>Delivery:</b> Jira, Confluence, Figma, GitHub, CI/CD.",
    langs="Spanish (native) · English (basic).",
    foot="Contact through the form at atoperez.dev. Latest version at https://atoperez.dev/en/",
),
}

def rule(c, d):
    pass

def build(lang, out_dir):
    d, s = DATA[lang], styles()
    path = f"{out_dir}/{d['file']}"
    doc = BaseDocTemplate(path, pagesize=A4, leftMargin=18*mm, rightMargin=18*mm, topMargin=16*mm, bottomMargin=14*mm,
                          title=d["title"], author="Antonio Leonardo Pérez Pereira", subject="Curriculum vitae")
    def deco(c, _doc):
        c.saveState(); c.setFillColor(RED); c.rect(0, A4[1]-5*mm, A4[0], 5*mm, stroke=0, fill=1)
        c.setFont("C", 8); c.setFillColor(MUTED); c.drawRightString(A4[0]-18*mm, 8*mm, f"atoperez.dev · {_doc.page}"); c.restoreState()
    doc.addPageTemplates([PageTemplate(frames=[Frame(doc.leftMargin, doc.bottomMargin, doc.width, doc.height, id="f")], onPage=deco)])
    H = d["H"]; st = []
    st += [Paragraph("Antonio Leonardo (Ato) Pérez Pereira", s["name"]), Paragraph(d["role"], s["role"]), Paragraph(d["meta"], s["meta"])]
    def head(t): return Paragraph(t.upper(), s["h"])
    st += [head(H[0]), Paragraph(d["profile"], s["body"])]
    st.append(head(H[1]))
    for title, when, bullets in d["jobs"]:
        blk = [Paragraph(title, s["job"])]
        if when: blk.append(Paragraph(when, s["when"]))
        blk += [Paragraph(b, s["bul"], bulletText="•") for b in bullets]
        st.append(KeepTogether(blk))
    st += [head(H[2])] + [Paragraph(p, s["bul"], bulletText="•") for p in d["projects"]]
    edu = [head(H[3])]
    for t, w in d["edu"]:
        edu += [Paragraph(t, s["job"]), Paragraph(w, s["when"])]
    st.append(KeepTogether(edu))
    st += [KeepTogether([head(H[4]), Paragraph(d["certs"], s["body"])]), KeepTogether([head(H[5]), Paragraph(d["skills"], s["body"])]),
           KeepTogether([head(H[6]), Paragraph(d["langs"], s["body"]), Paragraph(d["foot"], s["foot"])])]
    doc.build(st)
    return path

if __name__ == "__main__":
    import sys
    out = sys.argv[1] if len(sys.argv) > 1 else "."
    for l in ("es", "en"): print(build(l, out))
