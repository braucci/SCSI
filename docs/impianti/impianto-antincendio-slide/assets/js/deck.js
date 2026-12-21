/* ==========================================================================
   Motore delle slide — navigazione per LIM, tastiera, telecomando e touch.
   Nessuna dipendenza esterna: funziona aprendo index.html anche offline.
   ========================================================================== */
(() => {
  'use strict';

  const W = 1920, H = 1080;
  const stage = document.getElementById('stage');
  const slides = Array.from(document.querySelectorAll('.slide'));
  const total = slides.length;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));

  let cur = -1;
  let penOn = false;
  const drawings = new Map();      // slide -> ImageData della penna
  const instances = new Map();     // slide -> widget inizializzati

  /* ---------- memoria locale (facoltativa, protetta) ---------- */
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* niente */ } }
  };

  /* ---------- adattamento allo schermo ---------- */
  function fit() {
    const s = Math.min(window.innerWidth / W, window.innerHeight / H);
    stage.style.transform = `translate(-50%, -50%) scale(${s})`;
  }
  window.addEventListener('resize', fit);
  fit();

  /* ---------- formule (KaTeX locale) ---------- */
  function renderMath(root) {
    if (typeof window.renderMathInElement !== 'function') return;
    window.renderMathInElement(root, {
      delimiters: [
        { left: '\\[', right: '\\]', display: true },
        { left: '\\(', right: '\\)', display: false }
      ],
      throwOnError: false,
      strict: false
    });
  }
  window.Deck = window.Deck || {};
  window.Deck.renderMath = renderMath;
  window.Deck.tex = (src, display = false) => {
    if (!window.katex) return src;
    return window.katex.renderToString(src, { throwOnError: false, displayMode: display, strict: false });
  };
  renderMath(document.body);

  /* ---------- API per i widget ---------- */
  const api = {
    get current() { return slides[cur]; },
    isActive: el => !!el.closest('.slide.active'),
    tex: window.Deck.tex,
    renderMath,
    reducedMotion: () => window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    theme: () => document.documentElement.dataset.theme
  };
  window.Deck.api = api;

  /* ---------- passi (comparsa progressiva) ---------- */
  function stepGroups(slide) {
    const els = $$('.step', slide);
    const map = new Map();
    els.forEach((el, i) => {
      const key = el.dataset.step !== undefined ? parseFloat(el.dataset.step) : 1000 + i;
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(el);
    });
    return Array.from(map.keys()).sort((a, b) => a - b).map(k => map.get(k));
  }
  function setSteps(slide, n) {
    stepGroups(slide).forEach((g, i) => g.forEach(el => el.classList.toggle('on', i < n)));
  }
  function stepsShown(slide) {
    return stepGroups(slide).filter(g => g[0].classList.contains('on')).length;
  }
  function stepCount(slide) { return stepGroups(slide).length; }

  /* ---------- widget interattivi ---------- */
  function widgetsOf(slide) {
    if (!instances.has(slide)) {
      const list = [];
      $$('[data-widget]', slide).forEach(el => {
        const make = window.Widgets && window.Widgets[el.dataset.widget];
        if (typeof make === 'function') {
          try { list.push(make(el, api) || {}); }
          catch (err) { console.error('Widget', el.dataset.widget, err); }
        }
      });
      instances.set(slide, list);
    }
    return instances.get(slide);
  }
  const call = (slide, fn, ...args) =>
    widgetsOf(slide).forEach(w => { if (typeof w[fn] === 'function') { try { w[fn](...args); } catch (e) { console.error(e); } } });

  /* ---------- navigazione ---------- */
  const counter = $('#counter');
  const fill = $('.busbar-fill');
  const secLabel = $('#secLabel');

  function go(i, dir = 'jump') {
    if (i < 0 || i >= total || i === cur) return;
    const old = slides[cur];
    if (old) {
      savePen(old);
      old.classList.remove('active', 'from-back');
      old.setAttribute('aria-hidden', 'true');
      call(old, 'leave');
    }
    cur = i;
    const s = slides[cur];
    setSteps(s, dir === 'back' ? stepCount(s) : 0);
    s.classList.toggle('from-back', dir === 'back');
    s.removeAttribute('aria-hidden');
    // riavvia le animazioni d'ingresso
    void s.offsetWidth;
    s.classList.add('active');
    stage.classList.toggle('on-cover', s.hasAttribute('data-cover'));
    call(s, 'enter', dir);
    restorePen(s);
    updateChrome();
    try { history.replaceState(null, '', '#/' + (cur + 1)); } catch (e) { /* file:// in alcuni browser */ }
  }

  function next() {
    const s = slides[cur];
    const n = stepsShown(s);
    if (n < stepCount(s)) { setSteps(s, n + 1); call(s, 'step', n + 1); updateChrome(); return; }
    go(cur + 1, 'fwd');
  }
  function prev() {
    const s = slides[cur];
    const n = stepsShown(s);
    if (n > 0) { setSteps(s, n - 1); call(s, 'step', n - 1); updateChrome(); return; }
    go(cur - 1, 'back');
  }

  function updateChrome() {
    const s = slides[cur];
    counter.textContent = `${cur + 1} / ${total}`;
    const steps = stepCount(s);
    const frac = (cur + (steps ? stepsShown(s) / (steps + 1) : 0)) / (total - 1);
    fill.style.width = (Math.min(1, frac) * 100).toFixed(2) + '%';
    secLabel.textContent = s.dataset.section || '';
    $('#btnPrev').disabled = cur === 0 && stepsShown(s) === 0;
    $('#btnNext').disabled = cur === total - 1 && stepsShown(s) === steps;
    const hint = $('#stepHint');
    const left = steps - stepsShown(s);
    hint.hidden = left <= 0;
    hint.textContent = left > 0 ? `+${left}` : '';
  }

  /* tacche delle sezioni sulla barra di avanzamento */
  (function buildTicks() {
    const ticks = $('.busbar-ticks');
    let last = null;
    slides.forEach((s, i) => {
      if (s.dataset.section && s.dataset.section !== last && i > 0) {
        const t = document.createElement('i');
        t.style.left = (i / (total - 1) * 100) + '%';
        t.title = s.dataset.section;
        ticks.appendChild(t);
      }
      last = s.dataset.section;
    });
  })();

  /* ---------- indice ---------- */
  const indexOverlay = $('#indexOverlay');
  (function buildIndex() {
    const list = $('#indexList');
    let group = null, last = null;
    slides.forEach((s, i) => {
      const sec = s.dataset.section || 'Apertura';
      if (sec !== last) {
        group = document.createElement('li');
        group.className = 'idx-group';
        group.innerHTML = `<p class="idx-sec"></p><ol></ol>`;
        group.querySelector('.idx-sec').textContent = sec;
        list.appendChild(group);
        last = sec;
      }
      const li = document.createElement('li');
      const b = document.createElement('button');
      b.type = 'button';
      b.innerHTML = `<span class="idx-n">${i + 1}</span><span class="idx-t"></span>`;
      b.querySelector('.idx-t').textContent = s.dataset.title || ('Slide ' + (i + 1));
      b.addEventListener('click', () => { toggleIndex(false); go(i); });
      li.appendChild(b);
      group.querySelector('ol').appendChild(li);
    });
  })();
  function toggleIndex(force) {
    const open = force !== undefined ? force : !indexOverlay.classList.contains('open');
    indexOverlay.classList.toggle('open', open);
    indexOverlay.setAttribute('aria-hidden', String(!open));
    if (open) {
      $$('#indexList button').forEach((b, i) => b.classList.toggle('current', i === cur));
      const c = $('#indexList button.current'); if (c) c.focus({ preventScroll: true });
    }
  }

  /* ---------- tema, schermo intero, oscuramento ---------- */
  function setTheme(t) {
    document.documentElement.dataset.theme = t;
    store.set('ie-theme', t);
    $('#btnTheme').setAttribute('aria-label', t === 'cockpit' ? 'Tema chiaro (aula illuminata)' : 'Tema scuro (aula oscurata)');
    slides.forEach(s => call(s, 'theme', t));
  }
  setTheme(store.get('ie-theme') || 'aula');
  const toggleTheme = () => setTheme(document.documentElement.dataset.theme === 'cockpit' ? 'aula' : 'cockpit');

  function toggleFullscreen() {
    const d = document;
    if (!d.fullscreenElement && !d.webkitFullscreenElement) {
      const el = d.documentElement;
      (el.requestFullscreen || el.webkitRequestFullscreen || (() => {})).call(el);
    } else {
      (d.exitFullscreen || d.webkitExitFullscreen || (() => {})).call(d);
    }
  }
  const blackout = $('#blackout');
  const toggleBlackout = () => blackout.classList.toggle('on');
  blackout.addEventListener('click', toggleBlackout);

  /* ---------- penna per la LIM ---------- */
  const pen = $('#penLayer');
  const ctx = pen.getContext('2d', { willReadFrequently: true });
  let penDirty = false;
  let penColor = '#ff3b30', drawing = false, lastPt = null;
  function penPos(e) {
    const r = pen.getBoundingClientRect();
    return { x: (e.clientX - r.left) * W / r.width, y: (e.clientY - r.top) * H / r.height };
  }
  function setPen(on) {
    penOn = on;
    stage.classList.toggle('pen-on', on);
    $('#btnPen').setAttribute('aria-pressed', String(on));
  }
  pen.addEventListener('pointerdown', e => {
    if (!penOn) return;
    drawing = true; penDirty = true; lastPt = penPos(e);
    pen.setPointerCapture(e.pointerId);
    ctx.beginPath(); ctx.arc(lastPt.x, lastPt.y, 3, 0, Math.PI * 2); ctx.fillStyle = penColor; ctx.fill();
  });
  pen.addEventListener('pointermove', e => {
    if (!drawing) return;
    const p = penPos(e);
    ctx.strokeStyle = penColor; ctx.lineWidth = 6; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(lastPt.x, lastPt.y); ctx.lineTo(p.x, p.y); ctx.stroke();
    lastPt = p;
  });
  const endDraw = () => { drawing = false; };
  pen.addEventListener('pointerup', endDraw);
  pen.addEventListener('pointercancel', endDraw);
  function savePen(s) {
    if (penDirty) drawings.set(s, ctx.getImageData(0, 0, W, H));
    penDirty = false;
    ctx.clearRect(0, 0, W, H);
  }
  function restorePen(s) { if (drawings.has(s)) ctx.putImageData(drawings.get(s), 0, 0); }
  $$('.pen-color').forEach(b => b.addEventListener('click', () => {
    penColor = b.dataset.color;
    $$('.pen-color').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
  }));
  $('#penClear').addEventListener('click', () => { ctx.clearRect(0, 0, W, H); drawings.delete(slides[cur]); penDirty = false; });
  $('#penClose').addEventListener('click', () => setPen(false));

  /* ---------- pulsanti ---------- */
  $('#btnPrev').addEventListener('click', prev);
  $('#btnNext').addEventListener('click', next);
  $('#btnIndex').addEventListener('click', () => toggleIndex());
  $('#btnPen').addEventListener('click', () => setPen(!penOn));
  $('#btnTheme').addEventListener('click', toggleTheme);
  $('#btnFull').addEventListener('click', toggleFullscreen);
  $('#indexClose').addEventListener('click', () => toggleIndex(false));
  $$('[data-goto]').forEach(b => b.addEventListener('click', () => {
    const target = document.getElementById(b.dataset.goto);
    const i = slides.indexOf(target);
    if (i >= 0) go(i);
  }));

  /* ---------- tastiera e telecomando ---------- */
  document.addEventListener('keydown', e => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const t = e.target;
    const inField = t.closest && t.closest('input, select, textarea');
    const onButton = t.closest && t.closest('button');
    if (inField && /^Arrow/.test(e.key)) return;
    if (onButton && (e.key === ' ' || e.key === 'Enter')) return;
    if (indexOverlay.classList.contains('open') && e.key !== 'Escape') return;
    switch (e.key) {
      case 'ArrowRight': case 'ArrowDown': case 'PageDown': case ' ':
        e.preventDefault(); next(); break;
      case 'ArrowLeft': case 'ArrowUp': case 'PageUp': case 'Backspace':
        e.preventDefault(); prev(); break;
      case 'Home': e.preventDefault(); go(0); break;
      case 'End': e.preventDefault(); go(total - 1); break;
      case 'f': case 'F': toggleFullscreen(); break;
      case 'o': case 'O': case 'i': case 'I': toggleIndex(); break;
      case 't': case 'T': toggleTheme(); break;
      case 'p': case 'P': setPen(!penOn); break;
      case 'b': case 'B': case '.': toggleBlackout(); break;
      case 'Escape':
        if (indexOverlay.classList.contains('open')) toggleIndex(false);
        else if (penOn) setPen(false);
        else if (blackout.classList.contains('on')) toggleBlackout();
        break;
      default: break;
    }
  });

  /* ---------- scorrimento con il dito ---------- */
  let sw = null;
  stage.addEventListener('pointerdown', e => {
    if (penOn) return;
    if (e.target.closest('button, input, select, a, label, .widget, .no-swipe, .overlay')) return;
    sw = { x: e.clientX, y: e.clientY, t: performance.now() };
  });
  stage.addEventListener('pointerup', e => {
    if (!sw) return;
    const dx = e.clientX - sw.x, dy = e.clientY - sw.y, dt = performance.now() - sw.t;
    sw = null;
    if (dt < 900 && Math.abs(dx) > 90 && Math.abs(dx) > Math.abs(dy) * 1.5) { dx < 0 ? next() : prev(); }
  });

  window.Deck.go = go;

  /* ---------- avvio ---------- */
  slides.forEach(s => s.setAttribute('aria-hidden', 'true'));
  const m = /#\/(\d+)/.exec(location.hash);
  const start = m ? Math.min(Math.max(parseInt(m[1], 10) - 1, 0), total - 1) : 0;
  go(start);
  window.addEventListener('hashchange', () => {
    const mm = /#\/(\d+)/.exec(location.hash);
    if (mm) go(Math.min(Math.max(parseInt(mm[1], 10) - 1, 0), total - 1));
  });
  document.documentElement.classList.add('ready');
})();
