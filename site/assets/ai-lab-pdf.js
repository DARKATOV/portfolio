/*
  Laboratorio de IA · exportación a PDF (atoperez.dev)
  Genera en el navegador, sin dependencias, un PDF A4 con la consulta y las respuestas,
  con el estilo de la web (rojo, negro y blanco) y el logo de Ato Labs.

  - Fuentes estándar del PDF (Helvetica, Helvetica-Bold, Courier) con WinAnsiEncoding:
    cubren el español; los caracteres fuera de ese juego se sustituyen por «?».
  - Imágenes (logo de Ato Labs y de cada proveedor) rasterizadas a JPEG con <canvas>.
  - Uso: window.AiLabPdf.download({ question, compare, results, logoBase }) → Promise.
*/
(function () {
  'use strict';

  const W = 595.28, H = 841.89, M = 48;           // A4 en puntos y margen lateral
  const TOP = 128, BOTTOM = 62;                    // zona útil bajo la cabecera / sobre el pie
  const RED = [215, 20, 31], INK = [14, 14, 16], GREY = [94, 94, 102], LIGHT = [242, 242, 244], MUTED = [154, 154, 163];

  /* ---------- texto: WinAnsi + medida ---------- */
  const WIN = { 0x20ac: 0x80, 0x201a: 0x82, 0x192: 0x83, 0x201e: 0x84, 0x2026: 0x85, 0x2020: 0x86, 0x2021: 0x87, 0x2c6: 0x88,
    0x2030: 0x89, 0x160: 0x8a, 0x2039: 0x8b, 0x152: 0x8c, 0x17d: 0x8e, 0x2018: 0x91, 0x2019: 0x92, 0x201c: 0x93, 0x201d: 0x94,
    0x2022: 0x95, 0x2013: 0x96, 0x2014: 0x97, 0x2dc: 0x98, 0x2122: 0x99, 0x161: 0x9a, 0x203a: 0x9b, 0x153: 0x9c, 0x17e: 0x9e, 0x178: 0x9f };
  function clean(s) {
    return String(s == null ? '' : s)
      .replace(/\r\n?/g, '\n').replace(/\t/g, '    ')
      .replace(/[ -​  ]/g, ' ')
      .replace(/[−‐‑]/g, '-')
      .replace(/[←]/g, '<-').replace(/[→]/g, '->')
      .replace(/[≤]/g, '<=').replace(/[≥]/g, '>=');
  }
  function encode(s) {
    let out = '';
    for (const ch of s) {
      const c = ch.codePointAt(0);
      let b;
      if (c >= 0x20 && c <= 0x7e) b = c;
      else if (c >= 0xa0 && c <= 0xff) b = c;
      else if (WIN[c] !== undefined) b = WIN[c];
      else b = 0x3f; // ?
      out += b.toString(16).padStart(2, '0');
    }
    return '<' + out + '>';
  }
  let ctx2d = null;
  function measure(text, font, size) {
    if (font === 'F3') return [...text].length * 0.6 * size;
    if (!ctx2d) ctx2d = document.createElement('canvas').getContext('2d');
    ctx2d.font = (font === 'F2' ? 'bold ' : '') + '100px Helvetica, Arial, "Liberation Sans", sans-serif';
    return ctx2d.measureText(text).width / 100 * size;
  }
  function wrap(text, font, size, width) {
    const lines = [];
    for (const para of clean(text).split('\n')) {
      if (!para.trim()) { lines.push(''); continue; }
      const words = para.split(/(\s+)/);
      let line = '';
      for (const w of words) {
        const next = line + w;
        if (measure(next.trimEnd(), font, size) <= width || !line.trim()) {
          if (measure(next, font, size) > width && !line.trim()) {
            // palabra más larga que la línea: se corta por caracteres
            let chunk = '';
            for (const ch of next) {
              if (measure(chunk + ch, font, size) > width && chunk) { lines.push(chunk); chunk = ''; }
              chunk += ch;
            }
            line = chunk;
          } else {
            line = next;
          }
        } else {
          lines.push(line.trimEnd());
          line = w.trim() ? w : '';
        }
      }
      lines.push(line.trimEnd());
    }
    return lines;
  }

  /* ---------- imágenes ---------- */
  function loadImg(src) {
    return new Promise(resolve => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    });
  }
  function jpeg(img, px, bg, pad, radius) {
    const c = document.createElement('canvas');
    c.width = c.height = px;
    const g = c.getContext('2d');
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, px, px);
    g.fillStyle = bg;
    if (radius) {
      g.beginPath();
      g.moveTo(radius, 0); g.arcTo(px, 0, px, px, radius); g.arcTo(px, px, 0, px, radius);
      g.arcTo(0, px, 0, 0, radius); g.arcTo(0, 0, px, 0, radius); g.closePath(); g.fill();
    } else {
      g.fillRect(0, 0, px, px);
    }
    if (img) g.drawImage(img, pad, pad, px - pad * 2, px - pad * 2);
    const b64 = c.toDataURL('image/jpeg', 0.92).split(',')[1];
    return { w: px, h: px, data: atob(b64) };
  }

  /* ---------- maquetación ---------- */
  const rgb = (c, op) => (c[0] / 255).toFixed(3) + ' ' + (c[1] / 255).toFixed(3) + ' ' + (c[2] / 255).toFixed(3) + ' ' + op;
  const n = v => (Math.round(v * 100) / 100).toString();

  function Doc() {
    this.pages = [];
    this.newPage();
  }
  Doc.prototype.newPage = function () {
    this.ops = [];
    this.pages.push(this.ops);
    this.y = TOP;
  };
  Doc.prototype.ensure = function (h) { if (this.y + h > H - BOTTOM) this.newPage(); };
  Doc.prototype.rect = function (x, y, w, h, color) {
    this.ops.push(rgb(color, 'rg') + ' ' + n(x) + ' ' + n(H - y - h) + ' ' + n(w) + ' ' + n(h) + ' re f');
  };
  Doc.prototype.text = function (x, y, str, font, size, color) {
    this.ops.push('BT /' + font + ' ' + n(size) + ' Tf ' + rgb(color, 'rg') + ' ' + n(x) + ' ' + n(H - y) + ' Td ' + encode(str) + ' Tj ET');
  };
  Doc.prototype.image = function (name, x, y, w, h) {
    this.ops.push('q ' + n(w) + ' 0 0 ' + n(h) + ' ' + n(x) + ' ' + n(H - y - h) + ' cm /' + name + ' Do Q');
  };
  /** Párrafo con salto de página automático. */
  Doc.prototype.para = function (str, o) {
    const font = o.font || 'F1', size = o.size || 10.5, lh = o.lh || size * 1.45, x = o.x || M, width = o.width || (W - M * 2);
    for (const line of wrap(str, font, size, width)) {
      this.ensure(lh);
      if (o.bg) this.rect(x - 8, this.y - 2, width + 16, lh, o.bg);
      if (line) this.text(x, this.y + size, line, font, size, o.color || INK);
      this.y += lh;
    }
  };

  function inlinePlain(s) { return s.replace(/\*\*([^*\n]+?)\*\*/g, '$1').replace(/`([^`\n]+)`/g, '$1'); }

  /** Markdown sencillo (el mismo que muestra la web) a párrafos del PDF. */
  function body(doc, src) {
    const lines = clean(src).split('\n');
    let code = null;
    for (const raw of lines) {
      if (code) {
        if (/^\s*```\s*$/.test(raw)) { doc.y += 6; code = null; continue; }
        doc.para(raw || ' ', { font: 'F3', size: 8.6, lh: 12.4, x: M + 10, width: W - M * 2 - 20, bg: LIGHT, color: INK });
        continue;
      }
      if (/^\s*```/.test(raw)) { code = true; doc.y += 4; continue; }
      if (!raw.trim()) { doc.y += 6; continue; }
      if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(raw)) { doc.ensure(10); doc.rect(M, doc.y + 4, W - M * 2, 0.6, [220, 220, 224]); doc.y += 10; continue; }
      let m = /^\s{0,3}#{1,6}\s+(.+?)\s*#*\s*$/.exec(raw);
      if (m) { doc.y += 2; doc.para(inlinePlain(m[1]), { font: 'F2', size: 11.5 }); continue; }
      m = /^(\s*)[-*•]\s+(.*)$/.exec(raw);
      if (m) {
        const indent = Math.min(3, Math.floor(m[1].length / 2)) * 12;
        doc.ensure(15);
        doc.text(M + 4 + indent, doc.y + 10.5, '•', 'F2', 10.5, RED);
        doc.para(inlinePlain(m[2]), { x: M + 16 + indent, width: W - M * 2 - 16 - indent });
        continue;
      }
      m = /^\s*(\d{1,3})[.)]\s+(.*)$/.exec(raw);
      if (m) {
        doc.ensure(15);
        doc.text(M, doc.y + 10.5, m[1] + '.', 'F2', 10.5, RED);
        doc.para(inlinePlain(m[2]), { x: M + 18, width: W - M * 2 - 18 });
        continue;
      }
      doc.para(inlinePlain(raw), {});
    }
  }

  function fmtSec(ms) { return (Math.max(0, ms) / 1000).toFixed(1).replace('.', ',') + ' s'; }
  function fmtInt(v) { return String(v).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
  function fmtMoney(v, sym) {
    if (v === 0) return '0 ' + sym;
    const s = v < 0.01 ? Number(v.toPrecision(2)).toString() : v.toFixed(4).replace(/0+$/, '').replace(/\.$/, '');
    return s.replace('.', ',') + ' ' + sym;
  }
  function metrics(r) {
    const out = [];
    if (isFinite(r.ms)) out.push('Tiempo ' + fmtSec(r.ms));
    if (r.usage) out.push(fmtInt(r.usage.input + r.usage.output) + ' tokens (' + fmtInt(r.usage.input) + ' entrada · ' + fmtInt(r.usage.output) + ' salida)');
    if (r.cost) out.push(r.cost.usd === 0 ? 'Gratis' : 'aprox. ' + fmtMoney(r.cost.eur, '€') + ' · ' + fmtMoney(r.cost.usd, 'US$'));
    return out.join('  ·  ');
  }
  function stamp(d) {
    const p = v => String(v).padStart(2, '0');
    return p(d.getDate()) + '/' + p(d.getMonth() + 1) + '/' + d.getFullYear() + ' · ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }

  /* ---------- ensamblado del archivo PDF ---------- */
  function build(pages, images) {
    const objs = [];
    const add = s => { objs.push(s); return objs.length; };
    const catalog = add(null), pagesId = add(null);
    const fonts = {
      F1: add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'),
      F2: add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'),
      F3: add('<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >>')
    };
    const xo = [];
    Object.keys(images).forEach(name => {
      const im = images[name];
      const id = add('<< /Type /XObject /Subtype /Image /Width ' + im.w + ' /Height ' + im.h +
        ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + im.data.length + ' >>\nstream\n' + im.data + '\nendstream');
      xo.push('/' + name + ' ' + id + ' 0 R');
    });
    const res = '<< /Font << /F1 ' + fonts.F1 + ' 0 R /F2 ' + fonts.F2 + ' 0 R /F3 ' + fonts.F3 + ' 0 R >> /XObject << ' + xo.join(' ') + ' >> >>';
    const kids = pages.map(ops => {
      const stream = ops.join('\n');
      const content = add('<< /Length ' + stream.length + ' >>\nstream\n' + stream + '\nendstream');
      return add('<< /Type /Page /Parent ' + pagesId + ' 0 R /MediaBox [0 0 ' + n(W) + ' ' + n(H) + '] /Resources ' + res + ' /Contents ' + content + ' 0 R >>');
    });
    objs[catalog - 1] = '<< /Type /Catalog /Pages ' + pagesId + ' 0 R >>';
    objs[pagesId - 1] = '<< /Type /Pages /Kids [' + kids.map(k => k + ' 0 R').join(' ') + '] /Count ' + kids.length + ' >>';
    const info = add('<< /Title ' + encode('Consulta · Laboratorio de IA · Ato Labs') + ' /Author ' + encode('Ato Labs · atoperez.dev') + ' /Producer ' + encode('atoperez.dev') + ' >>');

    let out = '%PDF-1.4\n%\xe2\xe3\xcf\xd3\n';
    const offs = [];
    objs.forEach((o, i) => { offs.push(out.length); out += (i + 1) + ' 0 obj\n' + o + '\nendobj\n'; });
    const xref = out.length;
    out += 'xref\n0 ' + (objs.length + 1) + '\n0000000000 65535 f \n' + offs.map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('');
    out += 'trailer\n<< /Size ' + (objs.length + 1) + ' /Root ' + catalog + ' 0 R /Info ' + info + ' 0 R >>\nstartxref\n' + xref + '\n%%EOF';
    const bytes = new Uint8Array(out.length);
    for (let i = 0; i < out.length; i++) bytes[i] = out.charCodeAt(i) & 0xff;
    return new Blob([bytes], { type: 'application/pdf' });
  }

  /* ---------- documento ---------- */
  async function make(opts) {
    const results = Array.isArray(opts.results) ? opts.results : [];
    const base = opts.logoBase || 'assets/';
    const when = new Date();
    const images = {};
    const brand = await loadImg(base + 'logo-atolabs.png');
    images.Brand = jpeg(brand, 160, '#0e0e10', 0, 0);
    const provIds = [...new Set(results.map(r => r.provider).filter(id => /^[a-z]+$/.test(id || '')))];
    for (const id of provIds) {
      const img = await loadImg(base + 'logos/' + id + '.svg');
      if (img) images['P_' + id] = jpeg(img, 96, '#1d1d21', 22, 18);
    }

    const doc = new Doc();
    // Pregunta
    doc.text(M, doc.y, opts.compare ? 'COMPARACIÓN · EL MEJOR MODELO DE CADA COMPAÑÍA' : 'CONSULTA A UN MODELO', 'F2', 8.5, RED);
    doc.y += 10;
    doc.para('Tu pregunta', { font: 'F2', size: 18, lh: 24 });
    doc.y += 6;
    const qLines = wrap(opts.question || '', 'F1', 11, W - M * 2 - 30);
    const qh = qLines.length * 16 + 22;
    if (doc.y + qh > H - BOTTOM) doc.newPage();
    doc.rect(M, doc.y, W - M * 2, qh, LIGHT);
    doc.rect(M, doc.y, 3, qh, RED);
    let qy = doc.y + 11;
    qLines.forEach(l => { doc.text(M + 18, qy + 11, l, 'F1', 11, INK); qy += 16; });
    doc.y += qh + 22;

    // Respuestas
    results.forEach((r, i) => {
      doc.ensure(90);
      if (i > 0) { doc.rect(M, doc.y, W - M * 2, 0.8, [225, 225, 229]); doc.y += 18; }
      const chip = images['P_' + r.provider] ? 30 : 0;
      const top = doc.y;
      doc.text(M, top + 8, String(r.providerName || r.provider || '').toUpperCase(), 'F2', 8.5, RED);
      const name = wrap(r.modelName || r.model || 'Modelo', 'F2', 14, W - M * 2 - chip - 12);
      let ty = top + 26;
      name.forEach(l => { doc.text(M, ty, l, 'F2', 14, INK); ty += 18; });
      if (chip) doc.image('P_' + r.provider, W - M - chip, top, chip, chip);
      doc.y = Math.max(ty - 6, top + chip + 4);
      const meta = metrics(r);
      if (meta) doc.para(meta, { size: 8.8, color: GREY, lh: 13, width: W - M * 2 });
      doc.y += 8;
      if (r.ok) body(doc, r.text);
      else doc.para(r.error || 'Este modelo no ha podido responder.', { color: RED });
      doc.y += 12;
    });

    doc.ensure(40);
    doc.y += 6;
    doc.para('Respuestas generadas por modelos de IA de terceros: revísalas antes de usarlas. Tokens según cada proveedor; costes aproximados con tarifas públicas.', { size: 8, color: MUTED, lh: 11.5 });

    // Cabecera y pie en todas las páginas
    const total = doc.pages.length;
    doc.pages.forEach((ops, i) => {
      const head = [];
      const d = { ops: head };
      Doc.prototype.rect.call(d, 0, 0, W, 92, INK);
      Doc.prototype.rect.call(d, 0, 92, W, 4, RED);
      Doc.prototype.image.call(d, 'Brand', M, 22, 48, 48);
      Doc.prototype.text.call(d, M + 62, 42, 'ATO LABS', 'F2', 17, [255, 255, 255]);
      Doc.prototype.text.call(d, M + 62, 59, 'Laboratorio de IA · atoperez.dev', 'F1', 9.5, MUTED);
      const st = stamp(when);
      Doc.prototype.text.call(d, W - M - measure(st, 'F1', 9), 42, st, 'F1', 9, [255, 255, 255]);
      const tag = 'Convergencia digital';
      Doc.prototype.text.call(d, W - M - measure(tag, 'F2', 8), 59, tag, 'F2', 8, RED);
      Doc.prototype.rect.call(d, M, H - 40, W - M * 2, 0.8, RED);
      Doc.prototype.text.call(d, M, H - 26, 'atoperez.dev · Ato Labs', 'F1', 8, GREY);
      const pg = 'Página ' + (i + 1) + ' de ' + total;
      Doc.prototype.text.call(d, W - M - measure(pg, 'F1', 8), H - 26, pg, 'F1', 8, GREY);
      ops.unshift.apply(ops, head);
    });

    return build(doc.pages, images);
  }

  async function download(opts) {
    const blob = await make(opts || {});
    const d = new Date();
    const p = v => String(v).padStart(2, '0');
    const name = 'atolabs-laboratorio-ia-' + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes()) + '.pdf';
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    return name;
  }

  window.AiLabPdf = { make: make, download: download };
})();
