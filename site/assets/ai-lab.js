/*
  Laboratorio de IA · atoperez.dev
  Widget sin dependencias para probar modelos de Anthropic (Claude), Google (Gemini), OpenAI (ChatGPT),
  xAI (Grok), Moonshot (Kimi) y Z.ai (GLM).

  - Configuración pública en window.AI_LAB_CONFIG (assets/ai-lab.config.js). Aquí no hay claves de API.
  - Sin endpoint: modo demostración en localhost / 127.0.0.1; «en configuración» en la web publicada.
  - Seguridad: todo texto que llega del servidor (o del visitante) se inserta con textContent
    o nodos de texto. No se usa innerHTML.
*/
(function () {
  'use strict';
  const EN = /^en\b/i.test(document.documentElement.lang || '');
  const tr = (es, en) => (EN ? en : es);

  const TURNSTILE_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
  const KNOWN = ['anthropic', 'google', 'openai', 'xai', 'moonshot', 'zai'];
  const LOCAL_RE = /^(localhost|127\.0\.0\.1|\[::1\])$/i;
  const DEF = { limit: 3, maxChars: 1000 };
  const T_MODELS = 15000;
  const T_CHAT = 120000;
  const PICK_KEY = 'ailab-pick';
  const DEMO_KEY = 'ailab-demo-quota';
  const DEMO_COMPARE_KEY = 'ailab-demo-compare';
  const LOGO_BASE = (function () {
    try { return new URL('logos/', document.currentScript.src).href; } catch (_) { return 'assets/logos/'; }
  })();
  const COMPARE_LIMIT_TEXT = tr('Ya has usado la comparación de hoy; puedes seguir preguntando a un modelo.', 'You have already used today\'s comparison; you can keep asking one model.');

  const MOCK = {
    providers: [
      { id: 'anthropic', name: 'Claude (Anthropic)', models: [
        { id: 'claude-opus-5-5', name: 'Claude Opus 5.5' },
        { id: 'claude-sonnet-5-5', name: 'Claude Sonnet 5.5' },
        { id: 'claude-haiku-5-5', name: 'Claude Haiku 5.5' }
      ] },
      { id: 'google', name: 'Gemini (Google)', models: [
        { id: 'gemini-3-pro', name: 'Gemini 3 Pro' },
        { id: 'gemini-3-flash', name: 'Gemini 3 Flash' }
      ] },
      { id: 'openai', name: 'ChatGPT (OpenAI)', models: [
        { id: 'gpt-5', name: 'GPT-5' },
        { id: 'gpt-5-mini', name: 'GPT-5 mini' }
      ] },
      { id: 'xai', name: 'xAI · Grok', models: [
        { id: 'grok-4', name: 'grok-4' }
      ] },
      { id: 'moonshot', name: 'Moonshot · Kimi', models: [
        { id: 'kimi-k2', name: 'kimi-k2' }
      ] },
      { id: 'zai', name: 'Z.ai · GLM', models: [
        { id: 'glm-4.5-flash', name: 'glm-4.5-flash' }
      ] }
    ],
    limits: { messagesPerVisitor: 3, maxChars: 1000 }
  };
  const MOCK_OPENERS = [
    tr('Te lo resumo en pocas líneas.', 'Here it is in a few lines.'),
    tr('Vamos por partes para que quede claro.', 'Let\'s take it step by step.'),
    tr('Aquí tienes una respuesta breve y práctica.', 'Here is a short, practical answer.'),
    tr('Te propongo verlo con un enfoque práctico.', 'Let\'s look at it from a practical angle.'),
    tr('Respuesta corta, con lo esencial.', 'Short answer, just the essentials.')
  ];

  function start() {
    const root = document.getElementById('ail');
    if (!root || root.getAttribute('data-ail-init')) return;
    root.setAttribute('data-ail-init', '1');

    const byId = id => document.getElementById(id);
    const els = {
      head: byId('ail-head'), noteText: byId('ail-note-text'), noteSub: byId('ail-note-sub'),
      form: byId('ail-form'), pick: byId('ail-pick'), provider: byId('ail-provider'), model: byId('ail-model'),
      toggle: byId('ail-toggle'), all: byId('ail-all'), hint: byId('ail-hint'),
      text: byId('ail-text'), chars: byId('ail-chars'), captcha: byId('ail-captcha'),
      send: byId('ail-send'), sendLabel: byId('ail-send-label'), quota: byId('ail-quota'),
      status: byId('ail-status'), result: byId('ail-result')
    };
    for (const k in els) if (!els[k]) return;

    const cfg = readConfig();
    const MODE = cfg.raw ? (cfg.endpoint ? 'live' : 'off') : (LOCAL_RE.test(location.hostname) ? 'mock' : 'off');

    const S = {
      providers: [], limit: DEF.limit, maxChars: DEF.maxChars, remaining: DEF.limit,
      enabled: false, busy: false, token: '', widgetId: null, rendered: false, captchaStarted: false,
      statusKey: '', tick: 0
    };

    const needsToken = () => MODE === 'mock' || (MODE === 'live' && !!cfg.siteKey);

    /* ---------- utilidades ---------- */
    function el(tag, cls, text) {
      const n = document.createElement(tag);
      if (cls) n.className = cls;
      if (text !== undefined && text !== null) n.textContent = String(text);
      return n;
    }
    function clear(n) { while (n.firstChild) n.removeChild(n.firstChild); }
    function str(v, max) { return typeof v === 'string' ? v.slice(0, max || 200) : ''; }
    function num(v, d) { return typeof v === 'number' && isFinite(v) ? v : d; }
    function plural(n, one, many) { return n + ' ' + (n === 1 ? one : many); }
    function reduced() {
      try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (_) { return false; }
    }
    function delay(ms) { return new Promise(r => setTimeout(r, ms)); }

    const mem = {};
    const store = {
      get(k) {
        let v = null;
        try { v = window.localStorage.getItem(k); } catch (_) { v = null; }
        if (v === null && Object.prototype.hasOwnProperty.call(mem, k)) v = mem[k];
        try { return v ? JSON.parse(v) : null; } catch (_) { return null; }
      },
      set(k, val) {
        let s = '';
        try { s = JSON.stringify(val); } catch (_) { return; }
        mem[k] = s;
        try { window.localStorage.setItem(k, s); } catch (_) { /* almacenamiento no disponible */ }
      }
    };

    function readConfig() {
      let c = {};
      try {
        const w = window.AI_LAB_CONFIG;
        if (w && typeof w === 'object') c = w;
      } catch (_) { c = {}; }
      const raw = typeof c.endpoint === 'string' ? c.endpoint.trim() : '';
      const siteKey = typeof c.turnstileSiteKey === 'string' ? c.turnstileSiteKey.trim() : '';
      return { raw: raw, endpoint: cleanEndpoint(raw), siteKey: siteKey };
    }
    function cleanEndpoint(v) {
      if (!v) return '';
      try {
        const u = new URL(v);
        const local = LOCAL_RE.test(u.hostname);
        if (u.protocol !== 'https:' && !(u.protocol === 'http:' && local)) return '';
        return (u.origin + u.pathname).replace(/\/+$/, '');
      } catch (_) { return ''; }
    }


    /* ---------- logos y desplegables con logo ---------- */
    function logo(pid, alt, cls) {
      const box = el('span', 'ail-logo' + (cls ? ' ' + cls : ''));
      if (KNOWN.indexOf(pid) < 0) { box.classList.add('is-empty'); return box; }
      const img = document.createElement('img');
      img.src = LOGO_BASE + pid + '.svg';
      img.alt = alt || '';
      img.width = 20;
      img.height = 20;
      img.decoding = 'async';
      box.appendChild(img);
      return box;
    }
    let ddSeq = 0;
    /*
      Desplegable propio (botón + listbox ARIA) que refleja un <select> nativo.
      El <select> sigue siendo la fuente de verdad (value, disabled, change);
      queda oculto y fuera del orden de tabulación.
    */
    function dropdown(select, iconOf) {
      const id = 'ail-dd-' + (++ddSeq);
      const label = document.querySelector('label[for="' + select.id + '"]');
      if (label && !label.id) label.id = select.id + '-label';
      const box = el('div', 'ail-dd');
      const btn = el('button', 'ail-dd-btn');
      btn.type = 'button';
      btn.id = id + '-btn';
      btn.setAttribute('aria-haspopup', 'listbox');
      btn.setAttribute('aria-expanded', 'false');
      if (label) btn.setAttribute('aria-labelledby', label.id + ' ' + btn.id);
      const face = el('span', 'ail-dd-face');
      btn.appendChild(face);
      const list = el('ul', 'ail-dd-list');
      list.id = id + '-list';
      list.setAttribute('role', 'listbox');
      list.tabIndex = -1;
      if (label) list.setAttribute('aria-labelledby', label.id);
      list.hidden = true;
      btn.setAttribute('aria-controls', list.id);
      box.appendChild(btn);
      box.appendChild(list);
      select.classList.add('ail-native');
      select.tabIndex = -1;
      select.setAttribute('aria-hidden', 'true');
      select.parentNode.insertBefore(box, select.nextSibling);
      if (label) label.addEventListener('click', e => { e.preventDefault(); if (!btn.disabled) btn.focus(); });

      let active = -1;
      const opts = () => Array.prototype.slice.call(select.options).filter(o => o.value);
      function refresh() {
        clear(face);
        const o = select.options[select.selectedIndex];
        const v = o ? o.value : '';
        if (v) face.appendChild(logo(iconOf(v)));
        face.appendChild(el('span', 'ail-dd-text', o ? o.text : ''));
        btn.disabled = select.disabled || !opts().length;
        if (btn.disabled) close(false);
      }
      function mark(i) {
        const items = list.children;
        if (!items.length) return;
        active = Math.max(0, Math.min(items.length - 1, i));
        for (let j = 0; j < items.length; j++) items[j].classList.toggle('is-active', j === active);
        list.setAttribute('aria-activedescendant', items[active].id);
        const it = items[active];
        if (it.offsetTop < list.scrollTop) list.scrollTop = it.offsetTop;
        else if (it.offsetTop + it.offsetHeight > list.scrollTop + list.clientHeight) list.scrollTop = it.offsetTop + it.offsetHeight - list.clientHeight;
      }
      function open() {
        if (btn.disabled || !list.hidden) return;
        clear(list);
        opts().forEach((o, i) => {
          const li = el('li', 'ail-dd-opt');
          li.id = id + '-o' + i;
          li.setAttribute('role', 'option');
          li.setAttribute('aria-selected', o.value === select.value ? 'true' : 'false');
          li.appendChild(logo(iconOf(o.value)));
          li.appendChild(el('span', null, o.text));
          li.addEventListener('mousedown', e => e.preventDefault());
          li.addEventListener('click', () => pick(i));
          li.addEventListener('mousemove', () => { if (active !== i) mark(i); });
          list.appendChild(li);
        });
        list.hidden = false;
        box.classList.add('is-open');
        btn.setAttribute('aria-expanded', 'true');
        const cur = opts().findIndex(o => o.value === select.value);
        list.focus();
        mark(cur < 0 ? 0 : cur);
      }
      function close(focus) {
        if (list.hidden) return;
        list.hidden = true;
        box.classList.remove('is-open');
        btn.setAttribute('aria-expanded', 'false');
        list.removeAttribute('aria-activedescendant');
        if (focus) btn.focus();
      }
      function pick(i) {
        const o = opts()[i];
        close(true);
        if (!o || o.value === select.value) return;
        select.value = o.value;
        select.dispatchEvent(new Event('change', { bubbles: true }));
        refresh();
      }
      btn.addEventListener('click', () => { if (list.hidden) open(); else close(true); });
      btn.addEventListener('keydown', e => {
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); open(); }
      });
      list.addEventListener('keydown', e => {
        const n = list.children.length;
        if (e.key === 'ArrowDown') { e.preventDefault(); mark(active + 1); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); mark(active - 1); }
        else if (e.key === 'Home') { e.preventDefault(); mark(0); }
        else if (e.key === 'End') { e.preventDefault(); mark(n - 1); }
        else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(active); }
        else if (e.key === 'Escape') { e.preventDefault(); close(true); }
        else if (e.key === 'Tab') { close(false); }
      });
      list.addEventListener('blur', () => setTimeout(() => { if (!box.contains(document.activeElement)) close(false); }, 0));
      document.addEventListener('click', e => { if (!box.contains(e.target)) close(false); });
      select.addEventListener('change', refresh);
      refresh();
      return { refresh: refresh };
    }
    const ddProvider = dropdown(els.provider, v => v);
    const ddModel = dropdown(els.model, () => els.provider.value);
    function refreshPickers() { ddProvider.refresh(); ddModel.refresh(); }

    /* ---------- estado visible ---------- */
    function setNote(state, text, sub) {
      root.setAttribute('data-state', state);
      els.noteText.textContent = text;
      els.noteSub.textContent = sub || '';
      const old = els.head.querySelector('.ail-retry');
      if (old) old.parentNode.removeChild(old);
    }
    function say(text, kind, key) {
      els.status.textContent = text || '';
      els.status.className = 'ail-status' + (kind ? ' ' + kind : '');
      S.statusKey = text ? (key || '') : '';
    }
    function placeholder(sel, text) { clear(sel); sel.appendChild(new Option(text, '')); refreshPickers(); }
    function limitText() {
      return S.limit === 1 ? tr('Has usado tu mensaje de hoy', 'You have used your message for today') : tr('Has usado tus ', 'You have used your ') + S.limit + tr(' mensajes de hoy', ' messages for today');
    }
    function summary() {
      const models = S.providers.reduce((n, p) => n + p.models.length, 0);
      return plural(S.providers.length, tr('proveedor', 'provider'), tr('proveedores', 'providers')) + ' · ' + plural(models, tr('modelo', 'model'), tr('modelos', 'models'));
    }

    function renderQuota() {
      const q = els.quota;
      q.hidden = !S.enabled;
      if (!S.enabled) return;
      clear(q);
      const left = Math.max(0, Math.min(S.remaining, S.limit));
      q.classList.toggle('is-zero', left === 0);
      if (left === 0) { q.textContent = limitText(); return; }
      q.appendChild(document.createTextNode(left === 1 ? tr('Te queda ', 'You have ') : tr('Te quedan ', 'You have ')));
      q.appendChild(el('b', null, left));
      q.appendChild(document.createTextNode(tr(' de ', ' of ') + S.limit + (S.limit === 1 ? tr(' mensaje', ' message left') : tr(' mensajes', ' messages left'))));
    }

    function sync() {
      const open = S.enabled && S.remaining > 0;
      const can = open && !S.busy;
      const compare = els.all.checked;
      els.all.disabled = !can;
      els.provider.disabled = !can || compare;
      els.model.disabled = !can || compare;
      els.pick.classList.toggle('is-off', !can || compare);
      els.toggle.classList.toggle('is-off', !can);
      els.text.disabled = !open;
      els.text.readOnly = S.busy;
      els.send.disabled = !can;
      els.send.setAttribute('aria-busy', S.busy ? 'true' : 'false');
      els.sendLabel.textContent = S.busy
        ? (compare ? tr('Comparando…', 'Comparing…') : tr('Enviando…', 'Sending…'))
        : (compare ? tr('Comparar respuestas', 'Compare answers') : tr('Enviar', 'Send'));
      els.hint.textContent = compare
        ? tr('Responde a la vez el mejor modelo de cada compañía (uno por proveedor) y verás las respuestas en un carrusel. Cuenta como un solo mensaje.', 'The best model of each company (one per provider) answers at once and you will see the answers in a carousel. It counts as one message.')
        : tr('Responde el modelo que elijas en los selectores.', 'The model you choose in the selectors answers.');
      els.captcha.hidden = !open || !needsToken();
      renderQuota();
      refreshPickers();
    }

    function updateCount() {
      const n = els.text.value.length;
      els.chars.textContent = n + ' / ' + S.maxChars;
      els.chars.classList.toggle('is-near', n >= S.maxChars * 0.9);
    }

    /* ---------- modelos ---------- */
    function parseProviders(list) {
      if (!Array.isArray(list)) return [];
      const out = [];
      list.slice(0, 12).forEach(p => {
        if (!p || typeof p !== 'object') return;
        const id = str(p.id, 40);
        const name = str(p.name, 80) || id;
        const models = (Array.isArray(p.models) ? p.models : [])
          .map(m => (m && typeof m === 'object') ? { id: str(m.id, 120), name: str(m.name, 120) || str(m.id, 120) } : null)
          .filter(m => m && m.id)
          .slice(0, 40);
        if (id && models.length) out.push({ id: id, name: name, models: models });
      });
      return out;
    }
    function currentProvider() {
      const id = els.provider.value;
      for (const p of S.providers) if (p.id === id) return p;
      return S.providers[0] || null;
    }
    function fillProviders() {
      const saved = store.get(PICK_KEY) || {};
      clear(els.provider);
      S.providers.forEach(p => els.provider.appendChild(new Option(p.name, p.id)));
      if (S.providers.some(p => p.id === saved.p)) els.provider.value = saved.p;
      fillModels(saved.m);
    }
    function fillModels(prefer) {
      const p = currentProvider();
      clear(els.model);
      if (!p) return;
      p.models.forEach(m => els.model.appendChild(new Option(m.name, m.id)));
      if (prefer && p.models.some(m => m.id === prefer)) els.model.value = prefer;
      refreshPickers();
    }
    function savePick() { store.set(PICK_KEY, { p: els.provider.value, m: els.model.value }); }
    function modelName() {
      const o = els.model.options[els.model.selectedIndex];
      return o ? o.text : tr('El modelo', 'The model');
    }

    function applyModels(d) {
      d = d && typeof d === 'object' ? d : {};
      const lim = d.limits && typeof d.limits === 'object' ? d.limits : {};
      S.limit = Math.max(1, Math.floor(num(lim.messagesPerVisitor, DEF.limit)));
      S.maxChars = Math.max(1, Math.min(20000, Math.floor(num(lim.maxChars, DEF.maxChars))));
      S.remaining = Math.max(0, Math.floor(num(d.remaining, S.limit)));
      S.providers = parseProviders(d.providers);
      els.text.maxLength = S.maxChars;
      updateCount();
      if (!S.providers.length) { configState(); return; }
      S.enabled = true;
      fillProviders();
      sync();
    }

    function configState() {
      S.enabled = false;
      setNote('config', tr('El laboratorio está en configuración', 'The lab is being set up'), tr('Muy pronto podrás probar aquí los modelos de Claude, Gemini y ChatGPT.', 'Very soon you will be able to try Claude, Gemini and ChatGPT models here.'));
      placeholder(els.provider, tr('No disponible', 'Not available'));
      placeholder(els.model, tr('No disponible', 'Not available'));
      say('');
      sync();
    }
    function errorState(text) {
      S.enabled = false;
      setNote('error', tr('Laboratorio no disponible', 'Lab not available'), text);
      placeholder(els.provider, tr('No disponible', 'Not available'));
      placeholder(els.model, tr('No disponible', 'Not available'));
      const b = el('button', 'ail-retry', tr('Reintentar', 'Retry'));
      b.type = 'button';
      b.addEventListener('click', () => {
        b.disabled = true;
        boot().catch(() => errorState(tr('No se pudo iniciar el laboratorio. Recarga la página.', 'The lab could not start. Reload the page.')));
      });
      els.head.appendChild(b);
      sync();
    }

    /* ---------- red ---------- */
    async function request(path, opts, ms) {
      const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
      const timer = ctrl ? setTimeout(() => ctrl.abort(), ms) : 0;
      try {
        const init = Object.assign({ credentials: 'omit', cache: 'no-store', mode: 'cors' }, opts);
        if (ctrl) init.signal = ctrl.signal;
        const r = await fetch(cfg.endpoint + path, init);
        let data = null;
        try { data = await r.json(); } catch (_) { data = null; }
        return { status: r.status, data: data && typeof data === 'object' && !Array.isArray(data) ? data : {} };
      } catch (_) {
        return { status: 0, data: {}, timeout: !!(ctrl && ctrl.signal.aborted) };
      } finally {
        if (timer) clearTimeout(timer);
      }
    }

    /* ---------- captcha ---------- */
    function loadTurnstile() {
      return new Promise((resolve, reject) => {
        const ready = () => window.turnstile && typeof window.turnstile.render === 'function';
        if (ready()) { resolve(window.turnstile); return; }
        let s = document.querySelector('script[src^="https://challenges.cloudflare.com/turnstile/"]');
        if (!s) {
          s = document.createElement('script');
          s.src = TURNSTILE_SRC;
          s.async = true;
          document.head.appendChild(s);
        }
        const t = setTimeout(() => reject(new Error('timeout')), 20000);
        s.addEventListener('load', () => { clearTimeout(t); if (ready()) resolve(window.turnstile); else reject(new Error('turnstile')); });
        s.addEventListener('error', () => { clearTimeout(t); reject(new Error('turnstile')); });
      });
    }
    function startCaptcha() {
      if (S.captchaStarted || MODE !== 'live' || !cfg.siteKey) return;
      S.captchaStarted = true;
      loadTurnstile().then(ts => {
        if (S.rendered) return;
        clear(els.captcha);
        const w = els.captcha.getBoundingClientRect().width || 0;
        S.widgetId = ts.render(els.captcha, {
          sitekey: cfg.siteKey,
          theme: 'dark',
          language: EN ? 'en' : 'es',
          size: w >= 300 ? 'flexible' : 'compact',
          callback: t => {
            S.token = typeof t === 'string' ? t : '';
            if (S.token && S.statusKey === 'captcha') say('');
          },
          'expired-callback': () => { S.token = ''; },
          'timeout-callback': () => { S.token = ''; },
          'error-callback': () => { S.token = ''; return true; }
        });
        S.rendered = true;
      }).catch(() => {
        S.captchaStarted = false;
        say(tr('No se pudo cargar el captcha. Desactiva el bloqueador de contenido o recarga la página.', 'The captcha could not load. Turn off your content blocker or reload the page.'), 'err', 'captcha-load');
      });
    }
    function lazyCaptcha() {
      if (MODE !== 'live' || !cfg.siteKey || S.captchaStarted) return;
      let io = null;
      const go = () => {
        if (io) io.disconnect();
        root.removeEventListener('focusin', go);
        startCaptcha();
      };
      root.addEventListener('focusin', go);
      if ('IntersectionObserver' in window) {
        io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) go(); }, { rootMargin: '300px 0px' });
        io.observe(root);
      } else {
        go();
      }
    }
    function mockCaptcha() {
      clear(els.captcha);
      const lab = el('label', 'ail-fake');
      const box = document.createElement('input');
      box.type = 'checkbox';
      box.id = 'ail-fake-check';
      const txt = el('span', null, tr('No soy un robot', 'I\'m not a robot'));
      txt.appendChild(el('small', null, tr('Captcha simulado · modo demostración', 'Simulated captcha · demo mode')));
      lab.appendChild(box);
      lab.appendChild(txt);
      box.addEventListener('change', () => {
        S.token = box.checked ? 'demo-token' : '';
        if (S.token && S.statusKey === 'captcha') say('');
      });
      els.captcha.appendChild(lab);
    }
    function resetCaptcha() {
      S.token = '';
      if (MODE === 'mock') {
        const c = els.captcha.querySelector('input[type=checkbox]');
        if (c) c.checked = false;
        return;
      }
      if (S.rendered && window.turnstile && typeof window.turnstile.reset === 'function') {
        try { window.turnstile.reset(S.widgetId); } catch (_) { /* widget ya no existe */ }
      }
    }

    /* ---------- modo demostración ---------- */
    function today() {
      const d = new Date();
      return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    }
    function demoUsed() {
      const q = store.get(DEMO_KEY);
      return q && q.d === today() ? Math.max(0, Math.floor(num(q.n, 0))) : 0;
    }
    function demoComparesUsed() {
      const q = store.get(DEMO_COMPARE_KEY);
      return q && q.d === today() ? Math.max(0, Math.floor(num(q.n, 0))) : 0;
    }
    function demoRemaining() { return Math.max(0, MOCK.limits.messagesPerVisitor - demoUsed()); }
    function mockAnswer(p, m, message, i) {
      const q = message.length > 90 ? message.slice(0, 87) + '…' : message;
      return [
        '**' + m.name + '** · ' + MOCK_OPENERS[i % MOCK_OPENERS.length],
        '',
        tr('Has preguntado: «', 'You asked: «') + q + tr('». Esta es una **respuesta simulada**: con el laboratorio conectado, el servidor enviaría tu mensaje a ', '». This is a **simulated answer**: with the lab connected, the server would send your message to ') + p.name + tr(' y aquí verías la respuesta real de `', ' and you would see the real answer from `') + m.id + '`.',
        '',
        tr('- Las claves de API viven solo en el servidor.', '- API keys live only on the server.'),
        tr('- Cada envío se valida con captcha y cuenta para tu límite diario.', '- Every request is checked with a captcha and counts towards your daily limit.'),
        tr('- Al comparar, responde a la vez el mejor modelo de cada compañía.', '- When comparing, the best model of each company answers at once.'),
        '',
        '```js',
        'await fetch(endpoint + "/api/chat", { method: "POST", body });',
        '```'
      ].join('\n');
    }
    async function mockChat(body) {
      const limit = MOCK.limits.messagesPerVisitor;
      await delay(250);
      if (!body.token) return { status: 403, data: { error: 'captcha' } };
      const used = demoUsed();
      if (used >= limit) return { status: 429, data: { error: 'limit', remaining: 0 } };
      // Igual que el servidor: una sola comparación por visitante y día.
      if (body.mode === 'compare' && demoComparesUsed() >= 1) {
        return { status: 429, data: { error: 'compare_limit', remaining: Math.max(0, limit - used) } };
      }
      let targets = [];
      if (body.mode === 'compare') {
        MOCK.providers.forEach(p => targets.push({ p: p, m: p.models[0] }));
      } else {
        const p = MOCK.providers.find(x => x.id === body.provider);
        const m = p && p.models.find(x => x.id === body.model);
        if (!m) return { status: 400, data: { error: 'invalid', detail: 'model' } };
        targets = [{ p: p, m: m }];
      }
      store.set(DEMO_KEY, { d: today(), n: used + 1 });
      if (body.mode === 'compare') store.set(DEMO_COMPARE_KEY, { d: today(), n: demoComparesUsed() + 1 });
      const results = await Promise.all(targets.map((t, i) => {
        const ms = 600 + Math.round(Math.random() * 1600);
        return delay(ms).then(() => ({
          provider: t.p.id, providerName: t.p.name, model: t.m.id, modelName: t.m.name,
          ok: true, text: mockAnswer(t.p, t.m, body.message, i), ms: ms,
          usage: { input: 60 + Math.round(body.message.length / 4), output: 120 + Math.round(Math.random() * 180) }
        })).then(r => {
          const usd = (r.usage.input * 2 + r.usage.output * 10) / 1e6;
          r.cost = { usd: usd, eur: usd * 0.87 };
          return r;
        });
      }));
      return { status: 200, data: { remaining: Math.max(0, limit - used - 1), results: results } };
    }

    /* ---------- formato seguro (solo createElement / textContent) ---------- */
    function inline(text, into) {
      const re = /`([^`\n]+)`|\*\*([^*\n]+?)\*\*/g;
      let last = 0;
      let m;
      while ((m = re.exec(text))) {
        if (m.index > last) into.appendChild(document.createTextNode(text.slice(last, m.index)));
        into.appendChild(m[1] !== undefined ? el('code', null, m[1]) : el('strong', null, m[2]));
        last = re.lastIndex;
      }
      if (last < text.length) into.appendChild(document.createTextNode(text.slice(last)));
    }
    function format(src, into) {
      const lines = String(src).replace(/\r\n?/g, '\n').slice(0, 40000).split('\n');
      let para = null;
      let list = null;
      let lang = null;
      let code = [];
      const flushCode = () => {
        const pre = el('pre');
        if (lang) pre.setAttribute('data-lang', lang);
        pre.appendChild(el('code', null, code.join('\n')));
        into.appendChild(pre);
        lang = null;
        code = [];
      };
      for (const line of lines) {
        if (lang !== null) {
          if (/^\s*```\s*$/.test(line)) flushCode(); else code.push(line);
          continue;
        }
        let m = /^\s*```\s*([\w+#.-]{0,20})\s*$/.exec(line);
        if (m) { para = null; list = null; lang = m[1] || ''; code = []; continue; }
        if (!line.trim()) { para = null; list = null; continue; }
        if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) { para = null; list = null; into.appendChild(el('hr')); continue; }
        if ((m = /^\s{0,3}#{1,6}\s+(.+?)\s*#*\s*$/.exec(line))) {
          para = null; list = null;
          const h = el('p', 'ail-h');
          const b = el('strong');
          inline(m[1], b);
          h.appendChild(b);
          into.appendChild(h);
          continue;
        }
        if ((m = /^\s*[-*•]\s+(.*)$/.exec(line))) {
          para = null;
          if (!list || list.tagName !== 'UL') { list = el('ul'); into.appendChild(list); }
          const li = el('li');
          inline(m[1], li);
          list.appendChild(li);
          continue;
        }
        if ((m = /^\s*(\d{1,3})[.)]\s+(.*)$/.exec(line))) {
          para = null;
          if (!list || list.tagName !== 'OL') {
            list = el('ol');
            if (m[1] !== '1') list.start = parseInt(m[1], 10);
            into.appendChild(list);
          }
          const li = el('li');
          inline(m[2], li);
          list.appendChild(li);
          continue;
        }
        list = null;
        if (!para) { para = el('p'); into.appendChild(para); } else { para.appendChild(document.createElement('br')); }
        inline(line, para);
      }
      if (lang !== null) flushCode();
    }

    /* ---------- resultados ---------- */
    function parseResults(list) {
      if (!Array.isArray(list)) return [];
      return list.slice(0, 30).filter(r => r && typeof r === 'object').map(r => ({
        provider: str(r.provider, 40),
        providerName: str(r.providerName, 80) || str(r.provider, 40) || 'IA',
        model: str(r.model, 120),
        modelName: str(r.modelName, 120) || str(r.model, 120) || tr('Modelo', 'Model'),
        ok: r.ok === true && typeof r.text === 'string' && r.text.trim() !== '',
        text: str(r.text, 40000),
        error: str(r.error, 300),
        ms: num(r.ms, NaN),
        usage: parseUsage(r.usage),
        cost: parseCost(r.cost)
      }));
    }
    function parseCost(c) {
      if (!c || typeof c !== 'object') return null;
      const usd = num(c.usd, NaN);
      const eur = num(c.eur, NaN);
      return isFinite(usd) && isFinite(eur) && usd >= 0 && eur >= 0 ? { usd: usd, eur: eur } : null;
    }
    function parseUsage(u) {
      if (!u || typeof u !== 'object') return null;
      const i = Math.max(0, Math.floor(num(u.input, 0)));
      const o = Math.max(0, Math.floor(num(u.output, 0)));
      return (i || o) ? { input: i, output: o } : null;
    }
    function fmtSec(ms) {
      const s = Math.max(0, ms) / 1000;
      try { return s.toLocaleString(EN ? 'en-GB' : 'es-ES', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' s'; } catch (_) { return s.toFixed(1) + ' s'; }
    }
    function fmtInt(n) {
      try { return n.toLocaleString(EN ? 'en-GB' : 'es-ES'); } catch (_) { return String(n); }
    }
    function fmtMoney(v, cur) {
      const opts = { style: 'currency', currency: cur };
      if (v > 0 && v < 0.01) { opts.maximumSignificantDigits = 2; } else { opts.minimumFractionDigits = 2; opts.maximumFractionDigits = 4; }
      try { return v.toLocaleString(EN ? 'en-GB' : 'es-ES', opts); } catch (_) { return v.toFixed(4) + (cur === 'EUR' ? ' €' : ' $'); }
    }
    function costText(c) {
      if (c.usd === 0) return tr('Gratis', 'Free');
      return '≈ ' + fmtMoney(c.eur, 'EUR') + ' · ' + fmtMoney(c.usd, 'USD');
    }
    function tokensText(u) {
      return fmtInt(u.input + u.output) + ' tokens';
    }
    function questionNode(ctx) {
      const q = el('div', 'ail-q');
      q.appendChild(el('span', 'ail-q-label', ctx.label));
      q.appendChild(el('p', 'ail-q-text', ctx.message));
      return q;
    }
    function card(r) {
      const c = el('article', 'ail-card' + (r.ok ? '' : ' is-err'));
      c.setAttribute('data-p', KNOWN.indexOf(r.provider) >= 0 ? r.provider : 'other');
      const head = el('header', 'ail-card-head');
      head.appendChild(el('span', 'ail-badge', r.providerName));
      head.appendChild(el('h3', 'ail-card-model', r.modelName));
      const meta = el('div', 'ail-meta');
      if (isFinite(r.ms)) {
        const t = el('span', 'ail-ms');
        t.appendChild(el('span', 'ail-sr', tr('Tiempo de respuesta: ', 'Response time: ')));
        t.appendChild(document.createTextNode(fmtSec(r.ms)));
        meta.appendChild(t);
      }
      if (r.usage) {
        const k = el('span', 'ail-tok');
        k.title = tr('Entrada: ', 'Input: ') + fmtInt(r.usage.input) + tr(' · Salida: ', ' · Output: ') + fmtInt(r.usage.output) + tr(' (tokens medidos por el proveedor)', ' (tokens measured by the provider)');
        k.appendChild(el('span', 'ail-sr', tr('Tokens consumidos: ', 'Tokens used: ')));
        k.appendChild(document.createTextNode(tokensText(r.usage)));
        k.appendChild(el('small', null, fmtInt(r.usage.input) + tr(' entrada · ', ' in · ') + fmtInt(r.usage.output) + tr(' salida', ' out')));
        meta.appendChild(k);
      }
      if (r.cost) {
        const m = el('span', 'ail-cost');
        m.title = tr('Coste aproximado según las tarifas públicas del proveedor', 'Approximate cost based on the provider\'s public pricing');
        m.appendChild(el('span', 'ail-sr', tr('Coste aproximado: ', 'Approximate cost: ')));
        m.appendChild(document.createTextNode(costText(r.cost)));
        meta.appendChild(m);
      }
      if (meta.firstChild) head.appendChild(meta);
      c.appendChild(head);
      const body = el('div', 'ail-text');
      if (r.ok) format(r.text, body);
      else body.appendChild(el('p', 'ail-err', r.error || tr('Este modelo no ha podido responder.', 'This model could not answer.')));
      c.appendChild(body);
      const foot = el('footer', 'ail-card-foot');
      foot.appendChild(logo(r.provider, tr('Logo de ', 'Logo of ') + r.providerName, 'is-lg'));
      c.appendChild(foot);
      return c;
    }
    function finish(nodes) {
      clear(els.result);
      nodes.forEach(n => els.result.appendChild(n));
      els.result.setAttribute('aria-busy', 'false');
    }
    function renderAlert(ctx, text) {
      finish([questionNode(ctx), el('p', 'ail-alert', text)]);
    }
    function renderSingle(ctx, r) {
      finish([questionNode(ctx), card(r)]);
    }
    function renderCarousel(ctx, results) {
      const n = results.length;
      const wrap = el('div', 'ail-car');
      wrap.setAttribute('role', 'region');
      wrap.setAttribute('aria-roledescription', 'carrusel');
      wrap.setAttribute('aria-label', tr('Respuestas del mejor modelo de ', 'Answers from the best model of ') + plural(n, tr('compañía', 'company'), tr('compañías', 'companies')));

      const bar = el('div', 'ail-car-bar');
      const count = el('p', 'ail-car-count');
      const nav = el('div', 'ail-car-nav');
      const mkNav = (txt, label) => {
        const b = el('button', 'ail-nav', txt);
        b.type = 'button';
        b.setAttribute('aria-label', label);
        return b;
      };
      const prev = mkNav('←', tr('Respuesta anterior', 'Previous answer'));
      const next = mkNav('→', tr('Respuesta siguiente', 'Next answer'));
      nav.appendChild(prev);
      nav.appendChild(next);
      bar.appendChild(count);
      bar.appendChild(nav);

      const track = el('div', 'ail-track');
      track.tabIndex = 0;
      track.setAttribute('aria-label', tr('Respuestas. Usa las flechas izquierda y derecha para cambiar de modelo.', 'Answers. Use the left and right arrows to switch model.'));
      const slides = results.map((r, i) => {
        const s = card(r);
        s.classList.add('ail-slide');
        s.setAttribute('role', 'group');
        s.setAttribute('aria-roledescription', 'diapositiva');
        s.setAttribute('aria-label', (i + 1) + tr(' de ', ' of ') + n + ': ' + r.modelName);
        track.appendChild(s);
        return s;
      });

      const dots = el('div', 'ail-dots');
      dots.setAttribute('role', 'group');
      dots.setAttribute('aria-label', tr('Elegir respuesta', 'Choose answer'));
      const dotBtns = results.map((r, i) => {
        const b = el('button', 'ail-dot');
        b.type = 'button';
        b.setAttribute('aria-label', tr('Respuesta ', 'Answer ') + (i + 1) + tr(' de ', ' of ') + n + ': ' + r.modelName);
        b.addEventListener('click', () => go(i));
        dots.appendChild(b);
        return b;
      });

      let idx = 0;
      let raf = 0;
      function set(i) {
        idx = i;
        count.textContent = tr('Mejor modelo de cada compañía · ', 'Best model of each company · ') + (i + 1) + tr(' de ', ' of ') + n;
        prev.disabled = i <= 0;
        next.disabled = i >= n - 1;
        dotBtns.forEach((b, j) => {
          if (j === i) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current');
        });
      }
      function go(i) {
        i = Math.max(0, Math.min(n - 1, i));
        const left = slides[i].offsetLeft - slides[0].offsetLeft;
        try { track.scrollTo({ left: left, behavior: reduced() ? 'auto' : 'smooth' }); } catch (_) { track.scrollLeft = left; }
        set(i);
      }
      track.addEventListener('scroll', () => {
        if (raf) return;
        raf = requestAnimationFrame(() => {
          raf = 0;
          const x = track.scrollLeft;
          const base = slides[0].offsetLeft;
          let best = 0;
          let bd = Infinity;
          slides.forEach((s, j) => {
            const d = Math.abs(s.offsetLeft - base - x);
            if (d < bd) { bd = d; best = j; }
          });
          if (best !== idx) set(best);
        });
      }, { passive: true });
      prev.addEventListener('click', () => go(idx - 1));
      next.addEventListener('click', () => go(idx + 1));
      wrap.addEventListener('keydown', e => {
        if (e.altKey || e.ctrlKey || e.metaKey) return;
        let to = null;
        if (e.key === 'ArrowLeft') to = idx - 1;
        else if (e.key === 'ArrowRight') to = idx + 1;
        else if (e.key === 'Home' && e.target === track) to = 0;
        else if (e.key === 'End' && e.target === track) to = n - 1;
        if (to === null) return;
        e.preventDefault();
        go(to);
      });

      wrap.appendChild(bar);
      wrap.appendChild(track);
      if (n > 1) wrap.appendChild(dots); else { bar.removeChild(nav); }
      set(0);
      finish([questionNode(ctx), wrap]);
    }

    function showLoading(ctx) {
      clear(els.result);
      els.result.setAttribute('aria-busy', 'true');
      const box = el('div', 'ail-loading');
      const wait = el('p', 'ail-wait');
      const dots = el('span', 'ail-typing');
      dots.setAttribute('aria-hidden', 'true');
      dots.appendChild(el('i'));
      dots.appendChild(el('i'));
      dots.appendChild(el('i'));
      const secs = el('span', 'ail-secs', '0 s');
      secs.setAttribute('aria-hidden', 'true');
      wait.appendChild(dots);
      wait.appendChild(el('span', null, ctx.compare ? tr('Consultando el mejor modelo de cada compañía…', 'Asking the best model of each company…') : ctx.model + tr(' está pensando…', ' is thinking…')));
      wait.appendChild(secs);
      const sk = el('div', 'ail-skel');
      sk.setAttribute('aria-hidden', 'true');
      sk.appendChild(el('i'));
      sk.appendChild(el('i'));
      sk.appendChild(el('i'));
      box.appendChild(wait);
      box.appendChild(sk);
      els.result.appendChild(questionNode(ctx));
      els.result.appendChild(box);
      const t0 = Date.now();
      stopTimer();
      S.tick = setInterval(() => { secs.textContent = Math.round((Date.now() - t0) / 1000) + ' s'; }, 1000);
      const r = box.getBoundingClientRect();
      if (r.bottom > window.innerHeight || r.top < 0) {
        try { box.scrollIntoView({ block: 'nearest', behavior: reduced() ? 'auto' : 'smooth' }); } catch (_) { /* sin scroll */ }
      }
    }
    function stopTimer() { if (S.tick) { clearInterval(S.tick); S.tick = 0; } }

    function errorText(res) {
      const code = str(res.data && res.data.error, 40);
      switch (res.status) {
        case 0:
          return res.timeout
            ? tr('La respuesta está tardando demasiado. Inténtalo de nuevo en unos minutos.', 'The answer is taking too long. Please try again in a few minutes.')
            : tr('No se pudo conectar con el laboratorio. Comprueba tu conexión e inténtalo de nuevo.', 'Could not connect to the lab. Check your connection and try again.');
        case 400:
          return tr('No se pudo procesar el mensaje. Revisa el texto (máximo ', 'The message could not be processed. Check the text (up to ') + S.maxChars + tr(' caracteres) y el modelo elegido, e inténtalo de nuevo.', ' characters) and the chosen model, and try again.');
        case 403:
          return tr('No hemos podido verificar el captcha. Complétalo de nuevo y vuelve a enviar tu mensaje.', 'We could not verify the captcha. Complete it again and resend your message.');
        case 429:
          if (code === 'compare_limit') return COMPARE_LIMIT_TEXT;
          return limitText() + tr('. Vuelve mañana para seguir probando.', '. Come back tomorrow to keep trying.');
        case 503:
          return code === 'budget'
            ? tr('El laboratorio ha alcanzado su límite de uso de hoy. Vuelve mañana para probarlo.', 'The lab has reached today\'s usage limit. Come back tomorrow to try it.')
            : tr('Los modelos no están disponibles en este momento. Inténtalo de nuevo más tarde.', 'The models are not available right now. Please try again later.');
        default:
          return tr('Ha ocurrido un error en el servidor. Inténtalo de nuevo en unos minutos.', 'A server error occurred. Please try again in a few minutes.');
      }
    }

    function handle(res, ctx) {
      const d = res.data || {};
      if (typeof d.remaining === 'number' && isFinite(d.remaining)) S.remaining = Math.max(0, Math.floor(d.remaining));
      else if (res.status === 200) S.remaining = Math.max(0, S.remaining - 1);
      if (res.status === 429 && str(d.error, 40) !== 'compare_limit') S.remaining = 0;

      if (res.status === 200) {
        const results = parseResults(d.results);
        if (!results.length) { renderAlert(ctx, tr('No se ha recibido ninguna respuesta. Inténtalo de nuevo.', 'No answer was received. Please try again.')); return; }
        if (ctx.compare) renderCarousel(ctx, results);
        else renderSingle(ctx, results[0]);
        return;
      }
      renderAlert(ctx, errorText(res));
    }

    /* ---------- envío ---------- */
    async function send() {
      if (S.busy || !S.enabled) return;
      if (S.remaining <= 0) { sync(); say(limitText() + '.', 'err', 'limit'); return; }
      const message = els.text.value.trim();
      if (!message) { say(tr('Escribe un mensaje antes de enviar.', 'Write a message before sending.'), 'err', 'empty'); els.text.focus(); return; }
      if (message.length > S.maxChars) { say(tr('El mensaje supera los ', 'The message is longer than ') + S.maxChars + tr(' caracteres.', ' characters.'), 'err', 'long'); els.text.focus(); return; }
      const compare = els.all.checked;
      const provider = els.provider.value;
      const model = els.model.value;
      if (!compare && (!provider || !model)) { say(tr('Elige un proveedor y un modelo.', 'Choose a provider and a model.'), 'err', 'pick'); return; }
      if (needsToken() && !S.token) {
        say(tr('Completa el captcha antes de enviar.', 'Complete the captcha before sending.'), 'err', 'captcha');
        if (MODE === 'live') startCaptcha();
        return;
      }

      const body = { mode: compare ? 'compare' : 'single', message: message, token: S.token };
      if (!compare) { body.provider = provider; body.model = model; savePick(); }
      const ctx = {
        compare: compare,
        message: message,
        model: compare ? '' : modelName(),
        label: compare ? tr('Tu mensaje · el mejor modelo de cada compañía', 'Your message · the best model of each company') : tr('Tu mensaje · ', 'Your message · ') + modelName()
      };
      const hadFocus = document.activeElement === els.send;

      S.busy = true;
      say('');
      sync();
      showLoading(ctx);

      let res;
      try {
        res = MODE === 'mock'
          ? await mockChat(body)
          : await request('/api/chat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
            body: JSON.stringify(body)
          }, T_CHAT);
      } catch (_) {
        res = { status: 0, data: {} };
      }

      stopTimer();
      S.busy = false;
      resetCaptcha();
      try { handle(res, ctx); } catch (_) { renderAlert(ctx, errorText({ status: -1, data: {} })); }
      sync();
      if (hadFocus && !els.send.disabled) els.send.focus();
    }

    /* ---------- arranque ---------- */
    async function boot() {
      updateCount();
      if (MODE === 'off') { configState(); return; }
      if (MODE === 'mock') {
        applyModels({ providers: MOCK.providers, limits: MOCK.limits, remaining: demoRemaining() });
        setNote('demo', tr('Modo demostración local · respuestas simuladas', 'Local demo mode · simulated answers'), summary());
        mockCaptcha();
        sync();
        return;
      }
      setNote('loading', tr('Cargando modelos…', 'Loading models…'), '');
      placeholder(els.provider, tr('Cargando…', 'Loading…'));
      placeholder(els.model, tr('Cargando…', 'Loading…'));
      sync();
      const res = await request('/api/models', { method: 'GET', headers: { Accept: 'application/json' } }, T_MODELS);
      if (res.status === 200) {
        applyModels(res.data);
        if (S.enabled) {
          setNote('ready', tr('Laboratorio conectado', 'Lab connected'), summary());
          if (S.remaining > 0) lazyCaptcha();
        }
        return;
      }
      if (res.status === 503 && str(res.data.error, 40) !== 'budget') { configState(); return; }
      if (res.status === 503) { errorState(tr('Se ha alcanzado el límite de uso de hoy. Vuelve mañana para probarlo.', 'Today\'s usage limit has been reached. Come back tomorrow to try it.')); return; }
      errorState(res.status === 0 && res.timeout
        ? tr('El servidor está tardando en responder. Inténtalo de nuevo en unos minutos.', 'The server is slow to respond. Please try again in a few minutes.')
        : tr('No se pudo conectar con el laboratorio. Inténtalo de nuevo en unos minutos.', 'Could not connect to the lab. Please try again in a few minutes.'));
    }

    els.provider.addEventListener('change', () => { fillModels(); savePick(); });
    els.model.addEventListener('change', savePick);
    els.all.addEventListener('change', sync);
    els.text.addEventListener('input', () => {
      updateCount();
      if (S.statusKey === 'empty' || S.statusKey === 'long') say('');
    });
    els.text.addEventListener('keydown', e => {
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); send(); }
    });
    els.form.addEventListener('submit', e => { e.preventDefault(); send(); });

    boot().catch(() => errorState(tr('No se pudo iniciar el laboratorio. Recarga la página.', 'The lab could not start. Reload the page.')));
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
