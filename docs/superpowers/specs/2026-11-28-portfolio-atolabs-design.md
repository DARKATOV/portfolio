# Portfolio atoperez.dev — diseño (estilo Ato Labs)

Fecha: 2026-11-28 · Estado: aprobado (maqueta v2 revisada en navegador)

## Intención
Web personal de Antonio Leonardo (Ato) Pérez Pereira en atoperez.dev. Presenta su perfil
de ingeniero industrial y de software y sirve de escaparate de los servicios de Ato Labs
(soluciones tecnológicas, automatización, ciberseguridad) y de los cursos futuros de
Ato Labs Academy. Debe sentirse parte de la misma marca que atolabsofficial.com y que
las presentaciones comerciales de 2026.

## Objetivos
- Estilo de marca: fondo #0e0e10 con cuadrícula, rojo #d7141f, títulos Montserrat 800, texto Inter.
  Secciones oscuras alternadas con secciones blancas con franja roja (como las páginas interiores de los PDF).
- Secciones: portada (7 años · 4 áreas · 118 p.), Qué hago (6 roles), Soluciones (4 presentaciones
  completas en visor página a página + descarga PDF), Investigación (3 páginas con marca de agua de la
  edición 2026 + referencia al proyecto de grado 2020), Experiencia (Ato Labs 2024–actualidad, Kreacia,
  ProOil, MigraCode, otras), Formación (Google Cloud DevOps Engineer 1.ª ed. CNTG, USB, PCAP, MigraCode,
  certificaciones), Academy (3 cursos «próximamente»), Contacto.
- Responsive sin desbordes a 375 px; visor usable con teclado.

## No objetivos / anti-objetivos
- No publicar datos personales: ni DNI/NIF, IBAN, teléfono, dirección ni email; ni facturas ni el
  nombre/importe de clientes. La página 2 de la tesis (NIF) nunca se publica. La lista concreta de
  términos vigilados vive en `tests/private-terms.txt`, que no se sube al repo.
- No publicar la tesis completa ni su método detallado: solo portada, arquitectura (p. 47) y costes
  (p. 57), a 72 ppp con marca de agua.
- Sin modo claro/oscuro automático: tema fijo de marca.
- Sin frameworks ni paso de build.

## Enfoques considerados
1. **HTML/CSS/JS estático + GitHub Actions a Pages (elegido).** Sin dependencias, despliegue automático
   desde `main` en cada push que toque `site/`.
2. Reparar la app CRA existente (`atoperezdev/`): rota (imports erróneos) y CRA está obsoleto.
3. Generador estático (Astro/Eleventy): añade build y dependencias sin beneficio para una página.

## Decisiones
- Código en `site/` (index.html, assets/). Se elimina `atoperezdev/`.
- Despliegue: workflow `.github/workflows/pages.yml` (upload-pages-artifact + deploy-pages); la fuente de
  Pages pasa de rama `gh-pages` a «GitHub Actions» (requiere OK del usuario).
- Dominio: `atoperez.dev` se asigna cuando el usuario verifique el dominio en GitHub (bloqueado hoy por otra cuenta).
- Fuentes desde Google Fonts.

## Pendiente de confirmar por el usuario (marcado como decisión mía)
Fecha «2024 – actualidad» de Ato Labs, año 2026 del curso DevOps, títulos de los cursos de Academy.
