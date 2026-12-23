/* Fondo de puntos: flotan por la página y, al llegar a cada sección, forman una figura.
   Cada hueco <i class="fig" data-figura="…"> indica dónde y qué figura. Sin dependencias. */
(function(){
  const cv = document.createElement('canvas'), ctx = cv.getContext('2d');
  if(!ctx) return;
  cv.id = 'fondo'; cv.setAttribute('aria-hidden', 'true'); document.body.prepend(cv);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const small = innerWidth < 1000, N = small ? 800 : 1700, FORM = Math.round(N * .8), ACC = Math.round(N * .06);
  const TAU = Math.PI * 2;
  let seed = 11;
  const r = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const jit = (p, s) => [p[0] + (r() - .5) * s, p[1] + (r() - .5) * s, p[2] + (r() - .5) * s];
  const sign = () => r() < .5 ? -1 : 1;

  /* figuras en coordenadas de -1 a 1; los primeros ACC puntos son los rojos */
  const F = {
    /* perfil: un sistema dentro de otro */
    sistema: i => {
      const s = i < ACC ? .22 : (r() < .62 ? .74 : .44);
      if(i >= ACC && r() < .2){ const v = [sign(), sign(), sign()]; return mix(v.map(c => c * .44), v.map(c => c * .74), r()); }
      const v = [sign(), sign(), sign()]; v[Math.floor(r() * 3)] = r() * 2 - 1; return v.map(c => c * s);
    },
    /* trayectoria: una espiral que sube */
    espiral: i => {
      const t = i < ACC ? .9 + r() * .1 : r(), k = i % 2 ? 0 : Math.PI, a = t * TAU * 1.6 + k;
      if(i >= ACC && r() < .16){ const q = Math.round(t * 13) / 13, b = q * TAU * 1.6, w = (r() * 2 - 1) * .5; return [Math.cos(b) * w, 1 - q * 2, Math.sin(b) * w]; }
      return jit([Math.cos(a) * .52, 1 - t * 2, Math.sin(a) * .52], .07);
    },
    /* proyectos: </> */
    codigo: i => {
      if(i < ACC) return jit(mix([.17, -.62, 0], [-.17, .62, 0], r()), .07);
      const s = sign(), t = r(); return jit(t < .5 ? mix([s * .42, -.5, 0], [s * .95, 0, 0], t * 2) : mix([s * .95, 0, 0], [s * .42, .5, 0], t * 2 - 1), .11);
    },
    /* investigación: lupa */
    lupa: i => {
      const a = r() * TAU, b = r() * TAU, c = -.2;
      if(i < ACC){ const f = Math.acos(2 * r() - 1); return [c + .16 * Math.sin(f) * Math.cos(a), c + .16 * Math.sin(f) * Math.sin(a), .16 * Math.cos(f)]; }
      const k = r();
      if(k < .52){ const R = .64 + Math.cos(b) * .07; return [c + Math.cos(a) * R, c + Math.sin(a) * R, Math.sin(b) * .07]; }
      if(k < .74){ const u = .32 + r() * .56, e = Math.cos(b) * .07; return [u - e, u + e, Math.sin(b) * .09]; }
      const q = k < .87 ? .3 : .45; return [c + Math.cos(a) * q, c + Math.sin(a) * q, 0];
    },
    /* contacto: sobre */
    sobre: i => {
      if(i < ACC){ const a = r() * TAU, q = Math.sqrt(r()) * .1; return [Math.cos(a) * q, .1 + Math.sin(a) * q, .08]; }
      const t = r(), k = r();
      if(k < .5){ const p = t * 4, s = Math.floor(p), f = p - s, q = [[-1, -.62], [1, -.62], [1, .62], [-1, .62], [-1, -.62]]; return jit([q[s][0] + (q[s + 1][0] - q[s][0]) * f, q[s][1] + (q[s + 1][1] - q[s][1]) * f, 0], .04); }
      if(k < .8) return jit(t < .5 ? mix([-1, -.62, 0], [0, .1, .08], t * 2) : mix([0, .1, .08], [1, -.62, 0], t * 2 - 1), .04);
      return jit(t < .5 ? mix([-1, .62, 0], [-.3, -.04, 0], t * 2) : mix([1, .62, 0], [.3, -.04, 0], t * 2 - 1), .03);
    }
  };
  const figs = [...document.querySelectorAll('.fig')].map(el => ({el, p: Array.from({length: FORM}, (_, i) => F[el.dataset.figura](i))}));

  const libre = Array.from({length: N}, () => [r(), r(), .25 + r() * .75]), vel = Float32Array.from({length: N}, () => .07 + r() * .08);
  const px = new Float32Array(N), py = new Float32Array(N), peso = new Float32Array(N);
  let W = 0, H = 0, D = 1, y0 = scrollY, mx = 0, my = 0, ax = 0, ay = 0, primero = true;
  function medir(){ W = innerWidth; H = innerHeight; D = Math.min(devicePixelRatio || 1, 2); cv.width = W * D; cv.height = H * D; ctx.setTransform(D, 0, 0, D, 0, 0); }
  medir(); addEventListener('resize', () => { medir(); if(reduce) cuadro(0); });
  if(matchMedia('(pointer:fine)').matches) addEventListener('pointermove', e => { mx = e.clientX / W - .5; my = e.clientY / H - .5; }, {passive: true});

  function cuadro(ms){
    const t = ms / 1000, y = scrollY, dy = y - y0; y0 = y;
    ax += (mx - ax) * .05; ay += (my - ay) * .05;
    /* figura más cercana al centro de la pantalla */
    let f = null, w = 0, cx = 0, cy = 0, E = 0;
    for(const g of figs){
      const b = g.el.getBoundingClientRect(), c = b.top + b.height / 2, v = Math.min(1, Math.max(0, (.62 - Math.abs(c / H - .46)) / .2));
      if(b.width && v > w){ f = g; w = v; cx = b.left + b.width / 2; cy = c; E = b.width * .46; }
    }
    const ry = Math.sin(t * .4) * .5 + ax * 1.1, rx = -.14 + ay * .6, cY = Math.cos(ry), sY = Math.sin(ry), cX = Math.cos(rx), sX = Math.sin(rx);
    ctx.clearRect(0, 0, W, H);
    for(let i = 0; i < N; i++){
      const a = libre[i], z = a[2], alto = H + 40;
      let tx = a[0] * W + Math.sin(t * .28 + i) * 12 - ax * 44 * z, ty = ((a[1] * alto - y * .12 * z) % alto + alto) % alto - 20 + Math.cos(t * .24 + i * 1.3) * 12 - ay * 44 * z, q = 0;
      if(f && i < FORM && w > .02){
        const p = f.p[i], X = p[0] * cY + p[2] * sY, Z = p[2] * cY - p[0] * sY, Y = p[1] * cX - Z * sX, per = 3.2 / (3.2 - (Z * cX + p[1] * sX));
        q = w; tx += (cx + X * E * per - tx) * w; ty += (cy + Y * E * per - ty) * w;
      }
      if(primero || Math.abs(ty - py[i]) > H * .8 && !q){ px[i] = tx; py[i] = ty; }
      else { py[i] -= dy * peso[i]; px[i] += (tx - px[i]) * vel[i]; py[i] += (ty - py[i]) * vel[i]; }
      peso[i] += (q - peso[i]) * .08;
      const rojo = i < ACC, s = (rojo ? 1.9 : 1.2) + z * .8;
      ctx.globalAlpha = (.16 + z * .2) * (1 - peso[i]) + (.45 + z * .45) * peso[i];
      ctx.fillStyle = rojo ? '#ff2a36' : '#f2f2f4';
      ctx.fillRect(px[i], py[i], s, s);
    }
    ctx.globalAlpha = 1; primero = false;
    if(!reduce) requestAnimationFrame(cuadro);
  }
  requestAnimationFrame(cuadro);
})();
