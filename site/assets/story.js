/* Esfera de partículas guiada por el scroll: baja, se forma y se transforma en
   una forma distinta por cada panel. Canvas 2D sin dependencias. */
(() => {
  const root = document.querySelector('[data-story]');
  if (!root || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  root.classList.add('live');

  const stage = root.querySelector('.stage');
  const cv = root.querySelector('canvas');
  const ctx = cv.getContext('2d');
  const panels = [...root.querySelectorAll('.panel')];
  const dots = [...root.querySelectorAll('.srail button')];
  const small = innerWidth < 900;
  const N = small ? 1300 : 2600;
  const ACC = Math.round(N * 0.07);          // partículas con acento rojo
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const ease = t => t * t * (3 - 2 * t);

  function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  const R = rng(11);

  /* formas: N puntos en [-1,1]^3 */
  const shapes = {
    sphere: () => Array.from({ length: N }, (_, i) => {
      const y = 1 - (i + .5) / N * 2, r = Math.sqrt(1 - y * y), a = i * 2.399963;
      return [Math.cos(a) * r, y, Math.sin(a) * r];
    }),
    cube: () => Array.from({ length: N }, () => {
      const f = Math.floor(R() * 6), u = R() * 2 - 1, v = R() * 2 - 1, s = f % 2 ? 1 : -1, k = .78;
      const p = f < 2 ? [s, u, v] : f < 4 ? [u, s, v] : [u, v, s];
      return p.map(c => c * k);
    }),
    torus: () => Array.from({ length: N }, () => {
      const a = R() * Math.PI * 2, b = R() * Math.PI * 2, Rr = .72, r = .3;
      return [(Rr + r * Math.cos(b)) * Math.cos(a), r * Math.sin(b) * 1.15, (Rr + r * Math.cos(b)) * Math.sin(a)];
    }),
    wave: () => Array.from({ length: N }, () => {
      const x = R() * 2 - 1, z = R() * 2 - 1;
      return [x * .95, Math.sin(x * 4.2) * Math.cos(z * 4.2) * .28, z * .95];
    })
  };
  const order = panels.map(p => shapes[p.dataset.shape]());

  const scat = Array.from({ length: N }, () => [R(), R(), R()]);   // posición dispersa
  const delay = Float32Array.from({ length: N }, () => R() * .5);
  const out = new Float32Array(N * 3);

  let w = 0, h = 0, dpr = 1, px = 0, py = 0, tx = 0, ty = 0, smooth = -1, on = true, cur = -2;
  function size() {
    w = stage.clientWidth; h = stage.clientHeight; dpr = Math.min(devicePixelRatio || 1, 2);
    cv.width = w * dpr; cv.height = h * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  new ResizeObserver(size).observe(stage); size();
  new IntersectionObserver(([e]) => { if ((on = e.isIntersecting)) requestAnimationFrame(frame); }).observe(root);
  addEventListener('pointermove', e => { tx = e.clientX / innerWidth - .5; ty = e.clientY / innerHeight - .5; }, { passive: true });
  dots.forEach((b, i) => b.addEventListener('click', () => {
    const span = root.offsetHeight - innerHeight;
    scrollTo({ top: root.offsetTop + span * (.16 + .84 * (i + .5) / panels.length), behavior: 'smooth' });
  }));

  function frame(now) {
    if (!on) return;
    const top = -root.getBoundingClientRect().top, span = root.offsetHeight - innerHeight;
    const s = clamp(top / span);
    smooth = smooth < 0 ? s : smooth + (s - smooth) * .14;
    px += (tx - px) * .06; py += (ty - py) * .06;
    const t = now / 1000, n = panels.length;

    const g = ease(clamp(smooth / .16));                 // dispersas → esfera, bajando
    const m = clamp((smooth - .16) / .84) * n;            // línea de tiempo de paneles
    const idx = Math.min(n - 1, Math.floor(m)), frac = m - idx;
    const next = Math.min(n - 1, idx + 1);
    const mt = idx === n - 1 ? 0 : ease(clamp((frac - .62) / .38));
    const A = order[idx], B = order[next];

    const R0 = Math.min(w, h) * (small ? .25 : .3);
    const cxT = small ? w * .5 : w * .7, cyT = small ? h * .3 : h * .5;
    const cx = w * .5 + (cxT - w * .5) * g;
    const cy = -h * .25 + (cyT + h * .25) * g;            // entra desde arriba
    const rot = t * .32 + px * 1.1 + smooth * 5, tilt = -.2 + py * .55;
    const cr = Math.cos(rot), sr = Math.sin(rot), ct = Math.cos(tilt), st = Math.sin(tilt);

    ctx.clearRect(0, 0, w, h);
    for (let i = 0; i < N; i++) {
      const ti = ease(clamp((g * 1.55 - delay[i]) / 1)), ps = scat[i];
      const a = A[i], b = B[i], k = ease(clamp((mt * 1.5 - delay[i] * .9)));
      let X = a[0] + (b[0] - a[0]) * k, Y = a[1] + (b[1] - a[1]) * k, Z = a[2] + (b[2] - a[2]) * k;
      const burst = k * (1 - k) * 1.6;                    // las partículas se abren al transformarse
      X += scat[i][0] * burst * .6 - .3 * burst; Y += scat[i][1] * burst * .6 - .3 * burst;
      const x1 = X * cr + Z * sr, z1 = Z * cr - X * sr;
      const y2 = Y * ct - z1 * st, z2 = z1 * ct + Y * st;
      const pf = 3.2 / (3.2 - z2);
      const sx = cx + x1 * R0 * pf, sy = cy + y2 * R0 * pf;
      const dx = ps[0] * w + Math.sin(t * .3 + i) * 10, dy = ps[1] * h + Math.cos(t * .27 + i * 1.3) * 10;
      out[i * 3] = dx + (sx - dx) * ti; out[i * 3 + 1] = dy + (sy - dy) * ti;
      out[i * 3 + 2] = ti > .01 ? clamp((z2 + 1) / 2) * ti + (1 - ti) * ps[2] * .6 : ps[2] * .6;
    }
    draw(0, N - ACC, 'rgba(236,236,240,', 1); draw(N - ACC, N, 'rgba(226,60,70,', 1.15);

    /* paneles */
    const act = smooth < .12 ? -1 : Math.min(n - 1, Math.floor(m + .12));
    if (act !== cur) {
      cur = act;
      panels.forEach((p, i) => { p.classList.toggle('on', i === act); p.classList.toggle('past', i < act); p.inert = i !== act; });
      dots.forEach((d, i) => d.setAttribute('aria-current', String(i === act)));
      root.classList.toggle('in', act >= 0);
    }
    requestAnimationFrame(frame);
  }

  function draw(from, to, col, sc) {
    for (let i = from; i < to; i++) {
      const z = out[i * 3 + 2], r = (.7 + z * 1.5) * sc * (small ? .85 : 1);
      ctx.fillStyle = col + (.25 + z * .75).toFixed(2) + ')';
      ctx.fillRect(out[i * 3] - r / 2, out[i * 3 + 1] - r / 2, r, r);
    }
  }
})();
