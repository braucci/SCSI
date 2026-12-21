/* ==========================================================================
   Interattivi delle slide sull'impianto combustibile.
   Ogni widget si attiva quando la sua slide entra in scena (enter) e si
   ferma quando esce (leave).
   ========================================================================== */
(() => {
  'use strict';
  const W = (window.Widgets = window.Widgets || {});
  const NS = 'http://www.w3.org/2000/svg';

  /* ---------- utilità ---------- */
  function S(tag, attrs, parent) {
    const e = document.createElementNS(NS, tag);
    if (attrs) for (const k in attrs) {
      if (k === 'text') e.textContent = attrs[k];
      else e.setAttribute(k, attrs[k]);
    }
    if (parent) parent.appendChild(e);
    return e;
  }
  const fmt = (x, d = 1) => Number(x).toFixed(d).replace('.', ',').replace('-', '−');
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const C = {
    hp: '#ff7a45', lp: '#5aa9ff', cyan: '#43cdf5', amber: '#ffb224', green: '#3be081', red: '#ff5a4e',
    yellow: '#ffd84a', text: '#e6eef3', soft: '#9fb3c1', dim: '#50626f', line: '#243540', grid: '#1c2c37',
    metal: '#5d7180', metalFill: '#1a2933', steel: '#9fb3c1'
  };
  function loop(fn) {
    let id = null, last = 0;
    const tick = now => { const dt = last ? Math.min(0.05, (now - last) / 1000) : 0; last = now; fn(dt); id = requestAnimationFrame(tick); };
    return {
      start() { if (id === null) { last = 0; id = requestAnimationFrame(tick); } },
      stop() { if (id !== null) { cancelAnimationFrame(id); id = null; } }
    };
  }
  const bindRange = (el, name, cb) => { const i = el.querySelector(`input[data-i="${name}"]`); i.addEventListener('input', cb); return i; };
  const out = (el, name) => el.querySelector(`[data-o="${name}"]`);
  const pressGroup = (buttons, active) => buttons.forEach(b => b.setAttribute('aria-pressed', String(b === active)));
  let mkN = 0;
  function arrowHead(svg, color) {
    const id = 'mk' + (++mkN);
    const d = S('defs', {}, svg);
    const m = S('marker', { id, viewBox: '0 0 10 10', refX: 8, refY: 5, markerWidth: 4, markerHeight: 4, orient: 'auto-start-reverse' }, d);
    S('path', { d: 'M0,0 L10,5 L0,10 z', fill: color }, m);
    return `url(#${id})`;
  }
  function T(parent, attrs, base, sub, rest) {
    const t = S('text', attrs, parent);
    t.appendChild(document.createTextNode(base));
    if (sub) { const ts = S('tspan', { 'baseline-shift': 'sub', 'font-size': '75%' }, t); ts.textContent = sub; }
    if (rest) { const ts = S('tspan', {}, t); ts.textContent = rest; }
    return t;
  }
  const kN = N => (N >= 1000 ? `${fmt(N / 1000, N >= 100000 ? 0 : 1)} kN` : `${fmt(N, 0)} N`);
  const pres = p => (p >= 1e6 ? `${fmt(p / 1e6, 2)} MPa` : `${fmt(p / 1e3, 0)} kPa`);

  function valve(g, x, y, open, vertical, color) {
    S('circle', { cx: x, cy: y, r: 20, fill: '#0c161d', stroke: color, 'stroke-width': 3 }, g);
    const along = vertical ? `M${x},${y - 15} V${y + 15}` : `M${x - 15},${y} H${x + 15}`;
    const across = vertical ? `M${x - 15},${y} H${x + 15}` : `M${x},${y - 15} V${y + 15}`;
    S('path', { d: open ? along : across, stroke: color, 'stroke-width': 4 }, g);
  }
  const flowPath = (g, d, c, w, live) => {
    S('path', { d, stroke: c, 'stroke-width': w, fill: 'none', 'stroke-linejoin': 'round' }, g);
    if (live) S('path', { class: 'fl', d, stroke: '#0c161d', 'stroke-width': 3, fill: 'none', 'stroke-dasharray': '10 16' }, g);
  };

  const FT = 0.3048;
  const isaP = h => (h <= 11000 ? 101325 * Math.pow(1 - 2.25577e-5 * h, 5.25588) : 22632.06 * Math.exp(-(h - 11000) / 6341.62));
  const isaH = p => (p >= 22632.06 ? (1 - Math.pow(p / 101325, 1 / 5.25588)) / 2.25577e-5 : 11000 - 6341.62 * Math.log(p / 22632.06));
  const fint = x => String(Math.round(x)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  const ftTxt = h => `${fint(h)} ft`;

  C.fuel = '#ffb224';

  /* =========================================================== DENSITÀ E MASSA */
  W.densita = el => {
    const svg = el.querySelector('.de-svg');
    const iV = bindRange(el, 'V', draw), iT = bindRange(el, 'T', draw);
    const g = S('g', {}, svg);
    function draw() {
      const V = +iV.value, T = +iT.value;
      out(el, 'V').textContent = `${fint(V)} L`; out(el, 'T').textContent = `${fmt(T, 0)} °C`;
      const r = 0.8 * (1 - 0.0009 * (T - 15)), m = V * r, m15 = V * 0.8;
      out(el, 'r').textContent = `${fmt(r, 4)} kg/L`; out(el, 'm').textContent = `${fint(m)} kg`;
      out(el, 'd').textContent = `${m - m15 >= 0 ? '+' : '−'}${fint(Math.abs(m - m15))} kg, ${fmt((m / m15 - 1) * 100, 1)} %`;
      g.textContent = '';
      // termometro
      const ty = t => 260 - (t + 40) / 85 * 200;
      S('rect', { x: 70, y: 50, width: 26, height: 220, rx: 13, fill: '#13212a', stroke: C.metal, 'stroke-width': 3 }, g);
      S('rect', { x: 76, y: ty(T), width: 14, height: 266 - ty(T), rx: 7, fill: T > 15 ? C.hp : C.cyan }, g);
      S('circle', { cx: 83, cy: 278, r: 22, fill: T > 15 ? C.hp : C.cyan }, g);
      S('path', { d: `M100,${ty(15)} H130`, stroke: C.soft, 'stroke-width': 2 }, g);
      S('text', { x: 136, y: ty(15) + 6, fill: C.soft, 'font-size': 18, text: '15 °C' }, g);
      // barre
      const K = 300 / 50000;
      const bar = (y, lab, val, c) => {
        S('text', { x: 230, y: y + 30, fill: C.soft, 'font-size': 21, text: lab }, g);
        S('rect', { x: 430, y, width: val * K, height: 44, rx: 4, fill: c }, g);
        S('text', { x: 440 + val * K, y: y + 31, fill: C.text, 'font-size': 22, 'font-family': 'JetBrains Mono, monospace', text: `${fint(val)} kg` }, g);
      };
      bar(70, 'massa a 15 °C', m15, C.dim);
      bar(150, `massa a ${fmt(T, 0)} °C`, m, C.fuel);
      S('text', { x: 230, y: 270, fill: C.soft, 'font-size': 20, text: `stessi ${fint(V)} litri, densità ${fmt(r, 3)} kg/L` }, g);
    }
    draw();
    return {};
  };

  /* =========================================================== BENDING RELIEF */
  W.ala = el => {
    const svg = el.querySelector('.al-svg');
    const im = bindRange(el, 'm', draw), iN = bindRange(el, 'n', draw);
    const aU = arrowHead(svg, C.cyan), aD = arrowHead(svg, C.fuel);
    const g = S('g', {}, svg);
    function draw() {
      const m = +im.value, n = +iN.value;
      out(el, 'm').textContent = `${fint(m)} kg`; out(el, 'n').textContent = fmt(n, 1);
      const ML = n * 78000 * 9.81 / 2 * 5.94, Mc = n * (m / 2) * 9.81 * 6.3;
      out(el, 'ML').textContent = `${fmt(ML / 1e6, 2)} MN m`;
      out(el, 'Mc').textContent = `${fmt(Mc / 1e6, 2)} MN m, ${fmt(Mc / ML * 100, 1)} %`;
      g.textContent = '';
      const X0 = 120, X1 = 960, Y = 200, sx = (X1 - X0) / 14;
      S('rect', { x: 40, y: 120, width: 80, height: 160, rx: 30, fill: '#13212a', stroke: C.metal, 'stroke-width': 3 }, g);
      S('path', { d: `M${X0},${Y - 22} L${X1},${Y - 8} L${X1},${Y + 8} L${X0},${Y + 22} Z`, fill: C.metalFill, stroke: C.metal, 'stroke-width': 3 }, g);
      const f = clamp(m / 16000, 0, 1);
      if (f > 0) S('path', { d: `M${X0 + 2.8 * sx},${Y - 18} L${X0 + 9.8 * sx},${Y - 14} L${X0 + 9.8 * sx},${Y + 14} L${X0 + 2.8 * sx},${Y + 18} Z`, fill: C.fuel, opacity: 0.25 + 0.6 * f }, g);
      // portanza
      const xl = X0 + 5.94 * sx, xc = X0 + 6.3 * sx;
      const hl = 60 + n * 30, hc = 20 + n * f * 60;
      S('path', { d: `M${xl},${Y - 26} V${Y - 26 - hl}`, stroke: C.cyan, 'stroke-width': 8, 'marker-end': aU }, g);
      S('text', { x: xl - 14, y: Y - 40 - hl, 'text-anchor': 'end', fill: C.cyan, 'font-size': 22, 'font-weight': 700, text: `portanza a 5,94 m` }, g);
      if (m > 0) {
        S('path', { d: `M${xc},${Y + 26} V${Y + 26 + hc}`, stroke: C.fuel, 'stroke-width': 8, 'marker-end': aD }, g);
        S('text', { x: xc + 14, y: Y + 30 + hc, fill: C.fuel, 'font-size': 22, 'font-weight': 700, text: `combustibile a 6,3 m` }, g);
      }
      // momento netto
      const w = 400 * (ML - Mc) / (ML), w0 = 400;
      S('rect', { x: 540, y: 336, width: w0, height: 22, fill: C.dim, opacity: 0.6 }, g);
      S('rect', { x: 540, y: 336, width: w, height: 22, fill: C.cyan }, g);
      S('text', { x: 530, y: 354, 'text-anchor': 'end', fill: C.soft, 'font-size': 20, text: 'momento alla radice' }, g);
    }
    draw();
    return {};
  };

  /* =========================================================== SCARICO RAPIDO */
  W.scarico = el => {
    const svg = el.querySelector('.sc-svg');
    const iW = bindRange(el, 'W', draw), iL = bindRange(el, 'L', draw), ir = bindRange(el, 'r', draw);
    const bG = el.querySelector('[data-act="go"]');
    const g = S('g', {}, svg);
    let k = 0, on = false;
    const anim = loop(dt => { if (!on) return; k = Math.min(1, k + dt / 5); draw(); if (k >= 1) on = false; });
    function draw() {
      const W0 = +iW.value, L = +iL.value, r = +ir.value;
      out(el, 'W').textContent = `${fint(W0)} kg`; out(el, 'L').textContent = `${fint(L)} kg`; out(el, 'r').textContent = `${fint(r)} kg/min`;
      const dm = Math.max(0, W0 - L), t = dm / r;
      out(el, 'dm').textContent = `${fint(dm)} kg`; out(el, 't').textContent = dm > 0 ? `${fmt(t, 1)} min` : 'nessuno scarico';
      g.textContent = '';
      const X0 = 90, X1 = 960, Y0 = 260, Y1 = 30, WM = 92000, WN = 45000, TM = Math.max(t, 10) * 1.1;
      const X = tt => X0 + tt / TM * (X1 - X0), Y = w => Y0 - (w - WN) / (WM - WN) * (Y0 - Y1);
      S('path', { d: `M${X0},${Y1} V${Y0} H${X1}`, fill: 'none', stroke: C.metal, 'stroke-width': 2 }, g);
      S('path', { d: `M${X0},${Y(L)} H${X1}`, stroke: C.green, 'stroke-width': 2.5, 'stroke-dasharray': '10 8' }, g);
      S('text', { x: X1, y: Y(L) - 10, 'text-anchor': 'end', fill: C.green, 'font-size': 19, text: 'massimo all\'atterraggio' }, g);
      S('path', { d: `M${X0},${Y(W0)} L${X(t)},${Y(Math.min(W0, L))} H${X1}`, fill: 'none', stroke: C.fuel, 'stroke-width': 4 }, g);
      const tt = k * t, w = W0 - Math.min(dm, r * tt);
      S('circle', { cx: X(tt), cy: Y(w), r: 9, fill: C.text }, g);
      S('text', { x: X(tt) + 14, y: Y(w) - 12, fill: C.text, 'font-size': 20, 'font-family': 'JetBrains Mono, monospace', text: `${fint(w)} kg` }, g);
      S('text', { x: X1, y: Y0 + 28, 'text-anchor': 'end', fill: C.soft, 'font-size': 18, text: 'tempo [min]' }, g);
      for (let m = 0; m <= TM; m += 5) S('text', { x: X(m), y: Y0 + 24, 'text-anchor': 'middle', fill: C.soft, 'font-size': 16, text: m }, g);
    }
    bG.addEventListener('click', () => { k = 0; on = true; });
    draw();
    return { enter() { anim.start(); }, leave() { anim.stop(); on = false; k = 0; draw(); } };
  };

  /* =========================================================== SONDA CAPACITIVA */
  W.misura = el => {
    const svg = el.querySelector('.ms-svg');
    const iv = bindRange(el, 'v', draw);
    const g = S('g', {}, svg);
    const H = 260, W0 = 120, W1 = 360; // larghezza in basso e in alto
    const Vh = h => (W0 * h + (W1 - W0) * h * h / (2 * H)) / (W0 * H + (W1 - W0) * H / 2);
    const hOfV = v => { let lo = 0, hi = H; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (Vh(m) < v) lo = m; else hi = m; } return (lo + hi) / 2; };
    function draw() {
      const v = +iv.value / 100; out(el, 'v').textContent = `${iv.value} %`;
      const h = hOfV(v), Cp = 40.1 * (1 + 1.1 * h / H);
      out(el, 'h').textContent = `${fmt(h / H * 100, 0)} %`; out(el, 'C').textContent = `${fmt(Cp, 1)} pF`;
      g.textContent = '';
      const cx = 260, yb = 340, yt = yb - H;
      const wAt = hh => W0 + (W1 - W0) * hh / H;
      S('path', { d: `M${cx - W0 / 2},${yb} L${cx + W0 / 2},${yb} L${cx + W1 / 2},${yt} L${cx - W1 / 2},${yt} Z`, fill: '#13212a', stroke: C.metal, 'stroke-width': 4 }, g);
      if (h > 0) S('path', { d: `M${cx - W0 / 2},${yb} L${cx + W0 / 2},${yb} L${cx + wAt(h) / 2},${yb - h} L${cx - wAt(h) / 2},${yb - h} Z`, fill: C.fuel, opacity: 0.55 }, g);
      S('rect', { x: cx - 14, y: yt - 10, width: 28, height: H + 10, fill: 'none', stroke: C.text, 'stroke-width': 3 }, g);
      S('rect', { x: cx - 5, y: yt - 10, width: 10, height: H + 10, fill: C.steel }, g);
      S('text', { x: cx, y: yt - 22, 'text-anchor': 'middle', fill: C.soft, 'font-size': 19, text: 'sonda' }, g);
      // curva livello-volume
      const X0 = 560, X1 = 960, Y0 = 340, Y1 = 60;
      S('path', { d: `M${X0},${Y1} V${Y0} H${X1}`, fill: 'none', stroke: C.metal, 'stroke-width': 2 }, g);
      S('path', { d: `M${X0},${Y0} L${X1},${Y1}`, stroke: C.dim, 'stroke-width': 2, 'stroke-dasharray': '6 6' }, g);
      const pts = []; for (let i = 0; i <= 40; i++) { const hh = H * i / 40; pts.push(`${i ? 'L' : 'M'}${X0 + hh / H * (X1 - X0)},${Y0 - Vh(hh) * (Y0 - Y1)}`); }
      S('path', { d: pts.join(' '), fill: 'none', stroke: C.fuel, 'stroke-width': 4 }, g);
      S('circle', { cx: X0 + h / H * (X1 - X0), cy: Y0 - v * (Y0 - Y1), r: 8, fill: C.text }, g);
      S('text', { x: X1, y: Y0 + 28, 'text-anchor': 'end', fill: C.soft, 'font-size': 18, text: 'livello' }, g);
      S('text', { x: X0 + 8, y: Y1 - 10, fill: C.soft, 'font-size': 18, text: 'volume' }, g);
      S('text', { x: X1 - 6, y: Y1 + 30, 'text-anchor': 'end', fill: C.dim, 'font-size': 17, text: 'prisma: retta' }, g);
    }
    draw();
    return {};
  };

  /* =========================================================== ALIMENTAZIONE INCROCIATA */
  W.crossfeed = el => {
    const svg = el.querySelector('.cf-svg');
    const scB = Array.from(el.querySelectorAll('[data-sc]'));
    const msg = el.closest('.slide').querySelector('.cf-msg');
    const g = S('g', {}, svg);
    let sc = 'ok', off = 0;
    const anim = loop(dt => { off = (off + dt * 40) % 26; g.querySelectorAll('.fl').forEach(p => p.setAttribute('stroke-dashoffset', String(-off))); });
    const SC = {
      ok: { L: 0.8, Cn: 0.5, R: 0.8, pL: 1, pC: 1, pR: 1, x: 0, e1: 1, e2: 1, fL: 0, m: 'Volo normale: ogni ala alimenta il suo motore; il serbatoio centrale, consumato per primo, alimenta entrambi. La crossfeed è chiusa.' },
      pump: { L: 0.8, Cn: 0, R: 0.7, pL: 0, pC: 0, pR: 1, x: 1, e1: 1, e2: 1, fL: 1, m: 'Pompe sinistre in avaria: si apre la crossfeed e le pompe destre alimentano anche il motore 1. Ogni pompa è dimensionata per bastare da sola.' },
      eng: { L: 0.75, Cn: 0, R: 0.75, pL: 1, pC: 0, pR: 1, x: 1, e1: 0, e2: 1, fL: 0, m: 'Motore 1 spento: con la crossfeed aperta il motore 2 beve anche dall\'ala sinistra. L\'autonomia non si perde e il velivolo resta bilanciato.' },
      imb: { L: 0.4, Cn: 0, R: 0.75, pL: 0, pC: 0, pR: 1, x: 1, e1: 1, e2: 1, fL: 0, m: 'Squilibrio: l\'ala destra è più piena. Si spengono le pompe sinistre e si apre la crossfeed: l\'ala destra alimenta entrambi i motori finché i livelli tornano uguali.' }
    };
    function tank(x, w, lev, label) {
      S('rect', { x, y: 50, width: w, height: 130, rx: 10, fill: '#13212a', stroke: C.metal, 'stroke-width': 3 }, g);
      S('rect', { x: x + 4, y: 176 - 122 * lev, width: w - 8, height: 122 * lev, rx: 6, fill: C.fuel, opacity: 0.5 }, g);
      S('text', { x: x + w / 2, y: 36, 'text-anchor': 'middle', fill: C.soft, 'font-size': 20, text: `${label}, ${fmt(lev * 100, 0)} %` }, g);
    }
    function pump(x, y, on, fail) {
      S('circle', { cx: x, cy: y, r: 16, fill: '#0c161d', stroke: fail ? C.amber : on ? C.green : C.dim, 'stroke-width': 3 }, g);
      S('path', { d: `M${x - 7},${y + 6} L${x},${y - 8} L${x + 7},${y + 6} Z`, fill: fail ? C.amber : on ? C.green : C.dim }, g);
    }
    function draw() {
      const s = SC[sc]; g.textContent = '';
      tank(40, 320, s.L, 'ala sinistra'); tank(420, 260, s.Cn, 'centrale'); tank(740, 320, s.R, 'ala destra');
      const lL = s.pL || (s.x && (s.pR || s.pC)), lR = s.pR || (s.x && (s.pL || s.pC));
      const c1 = s.e1 && lL, c2 = s.e2 && lR;
      flowPath(g, 'M200,176 V470', s.pL ? C.fuel : (c1 ? C.fuel : C.dim), 10, c1);
      flowPath(g, 'M900,176 V470', s.pR ? C.fuel : (c2 ? C.fuel : C.dim), 10, c2);
      if (s.pC) { flowPath(g, 'M500,176 V260 H200', C.fuel, 8, true); flowPath(g, 'M600,176 V260 H900', C.fuel, 8, true); }
      else { S('path', { d: 'M500,176 V260 H200 M600,176 V260 H900', stroke: C.dim, 'stroke-width': 4, fill: 'none' }, g); }
      flowPath(g, 'M200,360 H528', s.x ? C.fuel : C.dim, 8, s.x && (s.pL !== s.pR || !s.e1));
      flowPath(g, 'M572,360 H900', s.x ? C.fuel : C.dim, 8, s.x && (s.pL !== s.pR || !s.e1));
      valve(g, 550, 360, s.x, false, s.x ? C.green : C.text);
      S('text', { x: 550, y: 330, 'text-anchor': 'middle', fill: C.soft, 'font-size': 19, text: 'crossfeed' }, g);
      pump(160, 160, s.pL, s.fL); pump(240, 160, s.pL, s.fL);
      pump(500, 160, s.pC, 0); pump(600, 160, s.pC, 0);
      pump(860, 160, s.pR, 0); pump(940, 160, s.pR, 0);
      const eng = (x, on, t) => { S('rect', { x: x - 90, y: 470, width: 180, height: 60, rx: 26, fill: '#13212a', stroke: on ? C.green : C.dim, 'stroke-width': 3 }, g); S('text', { x, y: 508, 'text-anchor': 'middle', fill: on ? C.text : C.dim, 'font-size': 22, 'font-weight': 700, text: t }, g); };
      eng(200, s.e1, 'MOTORE 1'); eng(900, s.e2, 'MOTORE 2');
      for (const x of [200, 900]) { S('rect', { x: x - 14, y: 420, width: 28, height: 22, fill: '#0c161d', stroke: C.text, 'stroke-width': 2 }, g); }
      S('text', { x: 236, y: 438, fill: C.soft, 'font-size': 17, text: 'tagliafuoco' }, g);
      if (sc === 'imb') S('text', { x: 550, y: 230, 'text-anchor': 'middle', fill: C.amber, 'font-size': 22, 'font-weight': 700, text: 'SQUILIBRIO' }, g);
      msg.textContent = s.m;
    }
    scB.forEach(b => b.addEventListener('click', () => { sc = b.dataset.sc; pressGroup(scB, b); draw(); }));
    draw();
    return { enter() { anim.start(); }, leave() { anim.stop(); } };
  };

  /* =========================================================== BANDA DI FUNZIONAMENTO */
  W.banda = el => {
    const svg = el.querySelector('.bd-svg');
    const iK = bindRange(el, 'K', draw);
    const g = S('g', {}, svg);
    const PMIN = 50, PMAX = 350, QMIN = 0.3, QMAX = 1.2, KM = (PMAX - PMIN) / (QMAX * QMAX - QMIN * QMIN);
    out(el, 'Km').textContent = `${fmt(KM, 0)}`;
    function draw() {
      const K = +iK.value; out(el, 'K').textContent = String(K);
      g.textContent = '';
      const X0 = 90, X1 = 960, Y0 = 380, Y1 = 30, QX = 1.4, PX = 900;
      const X = q => X0 + q / QX * (X1 - X0), Y = p => Y0 - clamp(p, 0, PX) / PX * (Y0 - Y1);
      S('path', { d: `M${X0},${Y1} V${Y0} H${X1}`, fill: 'none', stroke: C.metal, 'stroke-width': 2 }, g);
      for (const p of [0, 200, 400, 600, 800]) S('text', { x: X0 - 10, y: Y(p) + 6, 'text-anchor': 'end', fill: C.soft, 'font-size': 17, text: p }, g);
      for (const q of [0, 0.4, 0.8, 1.2]) S('text', { x: X(q), y: Y0 + 26, 'text-anchor': 'middle', fill: C.soft, 'font-size': 17, text: fmt(q, 1) }, g);
      S('text', { x: X0 + 8, y: Y1 + 4, fill: C.soft, 'font-size': 18, text: 'pressione alla pompa [kPa]' }, g);
      S('text', { x: X1, y: Y0 - 10, 'text-anchor': 'end', fill: C.soft, 'font-size': 18, text: 'portata [kg/s]' }, g);
      let up = '', lo = '';
      for (let i = 0; i <= 40; i++) { const q = QMIN + (QMAX - QMIN) * i / 40; up += `${i ? 'L' : 'M'}${X(q)},${Y(PMAX + K * q * q)} `; lo += `${i ? 'L' : 'M'}${X(q)},${Y(PMIN + K * q * q)} `; }
      let band = up; for (let i = 40; i >= 0; i--) { const q = QMIN + (QMAX - QMIN) * i / 40; band += `L${X(q)},${Y(PMIN + K * q * q)} `; }
      S('path', { d: band + 'Z', fill: C.cyan, opacity: 0.15 }, g);
      S('path', { d: up, fill: 'none', stroke: C.amber, 'stroke-width': 3 }, g);
      S('path', { d: lo, fill: 'none', stroke: C.cyan, 'stroke-width': 3 }, g);
      S('text', { x: X(QMAX) + 8, y: Y(PMAX + K * QMAX * QMAX) + 6, fill: C.amber, 'font-size': 18, text: 'p MAX + KQ²' }, g);
      S('text', { x: X(QMAX) + 8, y: Y(PMIN + K * QMAX * QMAX) + 6, fill: C.cyan, 'font-size': 18, text: 'p MIN + KQ²' }, g);
      const lowTop = PMIN + K * QMAX * QMAX, upBot = PMAX + K * QMIN * QMIN;
      if (lowTop <= upBot) {
        const pc = (lowTop + upBot) / 2;
        S('path', { d: `M${X(QMIN)},${Y(pc)} H${X(QMAX)}`, stroke: C.green, 'stroke-width': 5 }, g);
        S('text', { x: X(QMIN), y: Y(pc) - 12, fill: C.green, 'font-size': 20, 'font-weight': 700, text: `pompa a ${fmt(pc, 0)} kPa: sta nella banda` }, g);
      } else {
        S('path', { d: `M${X(QMAX)},${Y(lowTop)} H${X(QMIN)}`, stroke: C.red, 'stroke-width': 3, 'stroke-dasharray': '8 6' }, g);
        S('path', { d: `M${X(QMIN)},${Y(upBot)} H${X(QMAX)}`, stroke: C.red, 'stroke-width': 3, 'stroke-dasharray': '8 6' }, g);
        S('text', { x: X0 + 20, y: 76, fill: C.red, 'font-size': 20, 'font-weight': 700, text: 'nessuna pressione costante va bene: serve una pompa regolata' }, g);
      }
    }
    draw();
    return {};
  };
})();
