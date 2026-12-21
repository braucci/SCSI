/* ==========================================================================
   Interattivi delle slide sull'impianto oleodinamico.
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

  /* =========================================================== TORCHIO IDRAULICO */
  W.torchio = el => {
    const svg = el.querySelector('.tq-svg');
    const i1 = bindRange(el, 'd1', draw), i2 = bindRange(el, 'd2', draw), iF = bindRange(el, 'F1', draw), iS = bindRange(el, 's1', draw);
    const aDown = arrowHead(svg, C.amber), aUp = arrowHead(svg, C.green);
    const g = S('g', {}, svg);
    const X1 = 190, X2 = 650, TOP = 50, BOT = 330, Y0 = 170, K = 1.5;
    function draw() {
      const d1 = +i1.value, d2 = +i2.value, F1 = +iF.value, s1 = +iS.value;
      const A1 = Math.PI * d1 * d1 / 4 * 1e-6, A2 = Math.PI * d2 * d2 / 4 * 1e-6;
      const p = F1 / A1, F2 = p * A2, s2 = s1 * (d1 / d2) ** 2;
      out(el, 'd1').textContent = `${d1} mm`; out(el, 'd2').textContent = `${d2} mm`;
      out(el, 'F1').textContent = `${F1} N`; out(el, 's1').textContent = `${s1} mm`;
      out(el, 'p').textContent = pres(p); out(el, 'F2').textContent = kN(F2);
      out(el, 's2').textContent = `${fmt(s2, s2 < 1 ? 2 : 1)} mm`;
      g.textContent = '';
      const w1 = d1 * 2, w2 = d2 * 2;
      const y1 = Y0 + s1 * K, y2 = Y0 - s2 * K;
      // olio
      S('rect', { x: X1 - w1 / 2, y: y1, width: w1, height: BOT - y1 + 30, fill: C.hp, opacity: 0.32 }, g);
      S('rect', { x: X2 - w2 / 2, y: y2, width: w2, height: BOT - y2 + 30, fill: C.hp, opacity: 0.32 }, g);
      S('rect', { x: X1 - w1 / 2, y: BOT, width: X2 - X1 + w1 / 2, height: 30, fill: C.hp, opacity: 0.32 }, g);
      // pareti
      const wall = { fill: 'none', stroke: C.metal, 'stroke-width': 5, 'stroke-linejoin': 'round' };
      S('path', Object.assign({ d: `M${X1 - w1 / 2},${TOP} V${BOT + 30} H${X2 - w2 / 2} V${TOP} M${X2 + w2 / 2},${TOP} V${BOT + 30} H${X1 + w1 / 2}` }, wall), g);
      S('path', Object.assign({ d: `M${X1 + w1 / 2},${TOP} V${BOT}` }, wall), g);
      S('path', Object.assign({ d: `M${X1 + w1 / 2},${BOT} H${X2 - w2 / 2}` }, wall), g);
      // pistoni
      S('rect', { x: X1 - w1 / 2 + 3, y: y1 - 18, width: w1 - 6, height: 18, fill: C.steel, rx: 2 }, g);
      S('rect', { x: X2 - w2 / 2 + 3, y: y2 - 18, width: w2 - 6, height: 18, fill: C.steel, rx: 2 }, g);
      // forze
      S('path', { d: `M${X1},${y1 - 110} V${y1 - 26}`, stroke: C.amber, 'stroke-width': 6, 'marker-end': aDown }, g);
      S('text', { x: X1 + 18 + w1 / 2, y: y1 - 80, fill: C.amber, 'font-size': 26, 'font-weight': 700, text: `F₁ = ${F1} N` }, g);
      S('path', { d: `M${X2},${y2 - 22} V${y2 - 110}`, stroke: C.green, 'stroke-width': 8, 'marker-end': aUp }, g);
      S('text', { x: X2 + 20, y: y2 - 76, fill: C.green, 'font-size': 26, 'font-weight': 700, text: `F₂ = ${kN(F2)}` }, g);
      S('text', { x: (X1 + X2) / 2, y: BOT + 64, 'text-anchor': 'middle', fill: C.soft, 'font-size': 22, text: `stessa pressione ovunque: ${pres(p)}` }, g);
    }
    draw();
    return {};
  };

  /* =========================================================== PERDITE DI CARICO */
  W.perdite = el => {
    const svg = el.querySelector('.pd-svg');
    const iQ = bindRange(el, 'Q', draw), iD = bindRange(el, 'D', draw), iN = bindRange(el, 'nu', draw);
    const aR = arrowHead(svg, C.cyan);
    const g = S('g', {}, svg);
    const streaks = S('g', {}, svg);
    const RHO = 850, L = 2, CY = 140;
    let v = 1, off = 0, R = 60;
    const anim = loop(dt => {
      off = (off + dt * v * 120) % 40;
      streaks.querySelectorAll('path').forEach((p, k) => p.setAttribute('stroke-dashoffset', String(-off * (k % 2 ? 0.8 : 1))));
    });
    function draw() {
      const Q = +iQ.value, D = +iD.value, nu = +iN.value;
      out(el, 'Q').textContent = `${Q} L/min`; out(el, 'D').textContent = `${D} mm`; out(el, 'nu').textContent = `${nu} cSt`;
      const A = Math.PI * (D / 1000) ** 2 / 4;
      v = Q / 60000 / A;
      const Re = v * (D / 1000) / (nu * 1e-6);
      const lamL = Re2 => 64 / Re2, lamT = Re2 => 0.3164 * Re2 ** -0.25;
      let lam, reg;
      if (Re < 2000) { lam = lamL(Re); reg = 'laminare'; }
      else if (Re > 4000) { lam = lamT(Re); reg = 'turbolento'; }
      else { const t = (Re - 2000) / 2000; lam = lamL(2000) * (1 - t) + lamT(4000) * t; reg = 'transizione'; }
      const dp = lam * (L / (D / 1000)) * RHO * v * v / 2;
      out(el, 'v').textContent = `${fmt(v, 2)} m/s`;
      out(el, 'Re').textContent = `${fmt(Re, 0)}, ${reg}`;
      out(el, 'dp').textContent = `${dp >= 1e5 ? fmt(dp / 1e6, 2) + ' MPa' : fmt(dp / 1e3, 1) + ' kPa'} (${fmt(dp / 21e6 * 100, dp / 21e6 < 0.01 ? 2 : 1)} %)`;
      g.textContent = ''; streaks.textContent = '';
      R = clamp(D * 4.4, 26, 112);
      S('rect', { x: 60, y: CY - R, width: 880, height: 2 * R, fill: C.hp, opacity: 0.16 }, g);
      S('path', { d: `M60,${CY - R} H940 M60,${CY + R} H940`, stroke: C.metal, 'stroke-width': 6 }, g);
      // profilo di velocità
      const X0 = 300, LMAX = 230, n = 9;
      const prof = [];
      for (let k = 0; k <= 40; k++) {
        const y = -1 + k / 20;
        const u = reg === 'laminare' ? 1 - y * y : Math.pow(Math.max(0, 1 - Math.abs(y)), 1 / 7);
        prof.push(`${k ? 'L' : 'M'}${X0 + u * LMAX},${CY + y * R}`);
      }
      S('path', { d: `M${X0},${CY - R} V${CY + R}`, stroke: C.soft, 'stroke-width': 2 }, g);
      S('path', { d: prof.join(' '), fill: 'none', stroke: C.cyan, 'stroke-width': 3 }, g);
      for (let k = 1; k < n; k++) {
        const y = -1 + 2 * k / n;
        const u = reg === 'laminare' ? 1 - y * y : Math.pow(Math.max(0, 1 - Math.abs(y)), 1 / 7);
        if (u * LMAX > 14) S('path', { d: `M${X0},${CY + y * R} H${X0 + u * LMAX - 4}`, stroke: C.cyan, 'stroke-width': 2.5, 'marker-end': aR }, g);
      }
      S('text', { x: X0 + 10, y: CY - R - 14, fill: C.cyan, 'font-size': 22, text: reg === 'laminare' ? 'profilo parabolico: moto laminare' : 'profilo piatto: moto turbolento' }, g);
      for (let k = 0; k < 3; k++) {
        const y = CY + (k - 1) * R * 0.55;
        S('path', { d: `M640,${y} H930`, stroke: C.text, 'stroke-width': 2, 'stroke-dasharray': '14 26', opacity: 0.55 }, streaks);
      }
      // caduta di pressione lungo il tubo
      const frac = clamp(dp / 21e6, 0, 1);
      S('text', { x: 60, y: 300, fill: C.soft, 'font-size': 22, text: 'pressione all\'ingresso' }, g);
      S('text', { x: 940, y: 300, 'text-anchor': 'end', fill: C.soft, 'font-size': 22, text: `all'uscita: ${fmt(100 - frac * 100, frac < 0.001 ? 3 : 1)} % dei 21 MPa` }, g);
      S('path', { d: `M60,${CY + R + 22} L940,${CY + R + 22 + clamp(frac * 900, 1.5, 40)}`, stroke: C.amber, 'stroke-width': 4 }, g);
    }
    draw();
    return { enter() { anim.start(); }, leave() { anim.stop(); } };
  };

  /* =========================================================== MARTINETTO */
  W.martinetto = el => {
    const svg = el.querySelector('.mt-svg');
    const ip = bindRange(el, 'p', draw), iD = bindRange(el, 'D', draw), id = bindRange(el, 'ds', draw), iQ = bindRange(el, 'Q', draw);
    const bOut = el.querySelector('[data-act="out"]'), bIn = el.querySelector('[data-act="in"]');
    const aF = arrowHead(svg, C.amber);
    const g = S('g', {}, svg);
    const XL = 110, XR = 560, CY = 150, STROKE = 300;
    let pos = 60, dir = 0, vo = 0, vi = 0, Fo = 0, Fi = 0;
    const anim = loop(dt => {
      if (!dir) return;
      const v = dir > 0 ? vo : vi; // mm/s
      pos = clamp(pos + dir * v * 2.4 * dt, 0, STROKE);
      if (pos <= 0 || pos >= STROKE) { dir = 0; pressGroup([bOut, bIn], null); }
      render();
    });
    function draw() {
      const p = +ip.value, D = +iD.value;
      id.max = String(D - 12);
      const ds = Math.min(+id.value, D - 12);
      const Q = +iQ.value;
      out(el, 'p').textContent = `${fmt(p, 1)} MPa`; out(el, 'D').textContent = `${D} mm`;
      out(el, 'ds').textContent = `${ds} mm`; out(el, 'Q').textContent = `${Q} L/min`;
      const A = Math.PI * D * D / 4, A2 = Math.PI * (D * D - ds * ds) / 4; // mm²
      Fo = p * A; Fi = p * A2; // N (MPa·mm²)
      const q = Q * 1e6 / 60; // mm³/s
      vo = q / A; vi = q / A2;
      out(el, 'Fo').textContent = kN(Fo); out(el, 'Fi').textContent = kN(Fi);
      out(el, 'vo').textContent = `${fmt(vo, 0)} mm/s`; out(el, 'vi').textContent = `${fmt(vi, 0)} mm/s`;
      render();
    }
    function render() {
      const D = +iD.value, ds = Math.min(+id.value, D - 12);
      const H = clamp(D * 1.9, 70, 230), h = clamp(ds * 1.9, 20, H - 30);
      const xp = XL + 6 + pos;
      g.textContent = '';
      const capC = dir > 0 ? C.hp : dir < 0 ? C.lp : C.dim, rodC = dir < 0 ? C.hp : dir > 0 ? C.lp : C.dim;
      S('rect', { x: XL + 4, y: CY - H / 2 + 4, width: xp - XL - 4, height: H - 8, fill: capC, opacity: 0.45 }, g);
      S('rect', { x: xp + 24, y: CY - H / 2 + 4, width: XR - xp - 28, height: H - 8, fill: rodC, opacity: 0.45 }, g);
      S('rect', { x: XL, y: CY - H / 2, width: XR - XL, height: H, fill: 'none', stroke: C.metal, 'stroke-width': 6, rx: 6 }, g);
      S('rect', { x: xp + 12, y: CY - h / 2, width: 340, height: h, fill: C.steel, rx: 3 }, g);
      S('rect', { x: xp, y: CY - H / 2 + 5, width: 26, height: H - 10, fill: C.text, rx: 3 }, g);
      S('rect', { x: xp + 352, y: CY - 60, width: 40, height: 120, fill: C.metal, rx: 4 }, g);
      // luce dello stelo nella testata
      S('rect', { x: XR - 3, y: CY - h / 2 - 6, width: 8, height: h + 12, fill: C.metal }, g);
      // attacchi
      S('path', { d: `M${XL + 40},${CY + H / 2} V300 M${XR - 40},${CY + H / 2} V300`, stroke: C.metal, 'stroke-width': 8 }, g);
      S('path', { d: `M${XL + 40},${CY + H / 2} V300`, stroke: capC, 'stroke-width': 5 }, g);
      S('path', { d: `M${XR - 40},${CY + H / 2} V300`, stroke: rodC, 'stroke-width': 5 }, g);
      S('text', { x: XL + 40, y: 336, 'text-anchor': 'middle', fill: C.soft, 'font-size': 22, text: 'camera piena' }, g);
      S('text', { x: XR - 40, y: 336, 'text-anchor': 'middle', fill: C.soft, 'font-size': 22, text: 'camera anulare' }, g);
      if (dir) {
        const F = dir > 0 ? Fo : Fi, x0 = xp + 400;
        S('path', { d: dir > 0 ? `M${x0},${CY} H${x0 + 120}` : `M${x0 + 120},${CY} H${x0 + 6}`, stroke: C.amber, 'stroke-width': 7, 'marker-end': aF }, g);
        S('text', { x: x0 + 10, y: CY - 22, fill: C.amber, 'font-size': 26, 'font-weight': 700, text: kN(F) }, g);
      } else {
        S('text', { x: 980, y: 40, 'text-anchor': 'end', fill: C.soft, 'font-size': 22, text: 'Premi Estrai o Rientra' }, g);
      }
    }
    bOut.addEventListener('click', () => { dir = 1; pressGroup([bOut, bIn], bOut); render(); });
    bIn.addEventListener('click', () => { dir = -1; pressGroup([bOut, bIn], bIn); render(); });
    draw();
    return { enter() { anim.start(); }, leave() { anim.stop(); dir = 0; pressGroup([bOut, bIn], null); render(); } };
  };

  /* =========================================================== ARIA O OLIO */
  W.aria = el => {
    const svg = el.querySelector('.ar-svg');
    const iF = bindRange(el, 'F', draw);
    const g = S('g', {}, svg);
    const K = 0.37; // px per mm
    function draw() {
      const F = +iF.value * 1000;
      out(el, 'F').textContent = `${iF.value} kN`;
      const Do = Math.sqrt(4 * F / (Math.PI * 21e6)) * 1000, Da = Math.sqrt(4 * F / (Math.PI * 0.2e6)) * 1000;
      g.textContent = '';
      const cy = 250;
      S('circle', { cx: 170, cy, r: Do * K / 2, fill: C.hp, stroke: C.text, 'stroke-width': 2 }, g);
      S('circle', { cx: 680, cy, r: Da * K / 2, fill: C.lp, 'fill-opacity': 0.35, stroke: C.lp, 'stroke-width': 3 }, g);
      S('text', { x: 170, y: 52, 'text-anchor': 'middle', fill: C.hp, 'font-size': 28, 'font-weight': 700, text: 'olio, 21 MPa' }, g);
      S('text', { x: 170, y: 86, 'text-anchor': 'middle', fill: C.text, 'font-size': 26, text: `D = ${fmt(Do, 0)} mm` }, g);
      S('text', { x: 680, y: 52, 'text-anchor': 'middle', fill: C.lp, 'font-size': 28, 'font-weight': 700, text: 'aria, 0,2 MPa' }, g);
      S('text', { x: 680, y: 86, 'text-anchor': 'middle', fill: C.text, 'font-size': 26, text: `D = ${fmt(Da, 0)} mm` }, g);
      S('text', { x: 170, y: 440, 'text-anchor': 'middle', fill: C.soft, 'font-size': 22, text: `area ${fmt(21 / 0.2, 0)} volte più piccola` }, g);
      // righello 1 m
      S('path', { d: `M60,470 h${1000 * K} M60,460 v20 M${60 + 1000 * K},460 v20`, stroke: C.soft, 'stroke-width': 3 }, g);
      S('text', { x: 60 + 500 * K, y: 495, 'text-anchor': 'middle', fill: C.soft, 'font-size': 20, text: '1 m' }, g);
    }
    draw();
    return {};
  };

  /* =========================================================== ARCHITETTURA A320 */
  W.a320 = el => {
    const svg = el.querySelector('.hy-svg');
    const scB = Array.from(el.querySelectorAll('[data-sc]'));
    const bY = el.querySelector('[data-act="yel"]');
    const msg = el.closest('.slide').querySelector('.hy-msg');
    const g = S('g', {}, svg);
    let sc = 'ok', yElec = false, ratOut = false, timer = null, off = 0;
    const COL = { G: { x: 190, c: C.green, n: 'VERDE' }, B: { x: 550, c: C.lp, n: 'BLU' }, Y: { x: 910, c: C.yellow, n: 'GIALLO' } };
    const USERS = {
      G: ['carrello', 'freni normali', 'slat e flap', 'comandi di volo'],
      B: ['comandi di volo', 'slat', 'generatore d\'emergenza'],
      Y: ['flap', 'freni di parcheggio', 'portelli cargo', 'comandi di volo']
    };
    const anim = loop(dt => { off = (off + dt * 40) % 24; g.querySelectorAll('.fl').forEach(p => p.setAttribute('stroke-dashoffset', String(-off))); });
    function state() {
      const e1 = sc === 'ok' || sc === 'e2', e2 = sc === 'ok' || sc === 'e1', ac = e1 || e2;
      const S0 = { G: { p: 0, src: null }, B: { p: 0, src: null }, Y: { p: 0, src: null }, ptu: 0, ac };
      if (e1) S0.G = { p: 3000, src: 'edp1' };
      if (e2) S0.Y = { p: 3000, src: 'edp2' };
      else if (yElec && ac) S0.Y = { p: 3000, src: 'eY' };
      if (S0.G.p && !S0.Y.p) { S0.Y = { p: 3000, src: 'ptu' }; S0.ptu = 1; }
      else if (S0.Y.p && !S0.G.p) { S0.G = { p: 3000, src: 'ptu' }; S0.ptu = -1; }
      if (ac) S0.B = { p: 3000, src: 'eB' };
      else if (ratOut) S0.B = { p: 2500, src: 'rat' };
      return S0;
    }
    function box(x, y, w, label, on, fail) {
      const stroke = on ? C.green : fail ? C.amber : C.dim;
      S('rect', { x: x - w / 2, y, width: w, height: 46, rx: 6, fill: '#13212a', stroke, 'stroke-width': on ? 3 : 2 }, g);
      S('text', { x, y: y + 31, 'text-anchor': 'middle', fill: on ? C.text : fail ? C.amber : C.dim, 'font-size': 20, 'font-weight': 600, text: label }, g);
    }
    function render() {
      const st = state();
      g.textContent = '';
      for (const k of ['G', 'B', 'Y']) {
        const c = COL[k], s = st[k], live = s.p > 0;
        S('text', { x: c.x, y: 40, 'text-anchor': 'middle', fill: c.c, 'font-size': 26, 'font-weight': 700, 'letter-spacing': 2, text: c.n }, g);
        S('text', { x: c.x, y: 96, 'text-anchor': 'middle', fill: live ? C.green : C.amber, 'font-size': 44, 'font-weight': 700, 'font-family': 'JetBrains Mono, monospace', text: String(s.p) }, g);
        S('text', { x: c.x, y: 124, 'text-anchor': 'middle', fill: C.soft, 'font-size': 18, text: 'psi' }, g);
        // linea del circuito
        S('path', { d: `M${c.x},140 V430`, stroke: live ? c.c : C.dim, 'stroke-width': live ? 8 : 5, opacity: live ? 1 : 0.6 }, g);
        if (live) S('path', { class: 'fl', d: `M${c.x},140 V430`, stroke: '#0c161d', 'stroke-width': 3, 'stroke-dasharray': '10 14' }, g);
        USERS[k].forEach((u, i) => S('text', { x: c.x + 22, y: 456 + i * 26, fill: live ? C.text : C.dim, 'font-size': 20, text: u }, g));
        S('rect', { x: c.x - 9, y: 440, width: 18, height: 18 + (USERS[k].length - 1) * 26, fill: live ? c.c : C.dim, opacity: 0.5, rx: 3 }, g);
      }
      const e1 = sc === 'ok' || sc === 'e2', e2 = sc === 'ok' || sc === 'e1';
      // PTU fra verde e giallo
      const py = 330, px = (COL.B.x + COL.Y.x) / 2;
      const ptuOn = st.ptu !== 0;
      S('path', { d: `M${COL.G.x},${py} H${COL.Y.x}`, stroke: ptuOn ? C.text : C.dim, 'stroke-width': 3, 'stroke-dasharray': ptuOn ? 'none' : '6 8' }, g);
      S('rect', { x: px - 60, y: py - 26, width: 120, height: 52, rx: 8, fill: '#13212a', stroke: ptuOn ? C.green : C.dim, 'stroke-width': ptuOn ? 3 : 2 }, g);
      S('text', { x: px, y: py + 8, 'text-anchor': 'middle', fill: ptuOn ? C.green : C.dim, 'font-size': 22, 'font-weight': 700, text: 'PTU' }, g);
      if (ptuOn) S('text', { x: px, y: py + 54, 'text-anchor': 'middle', fill: C.green, 'font-size': 19, text: st.ptu > 0 ? 'dal verde al giallo' : 'dal giallo al verde' }, g);
      box(COL.G.x, 170, 200, 'POMPA MOTORE 1', st.G.src === 'edp1', !e1);
      box(COL.B.x, 170, 200, 'POMPA ELETTRICA', st.B.src === 'eB', !st.ac);
      box(COL.B.x, 240, 200, sc === 'both' && !ratOut ? 'RAT IN USCITA' : 'RAT', st.B.src === 'rat', sc === 'both' && !ratOut);
      box(COL.Y.x, 170, 200, 'POMPA MOTORE 2', st.Y.src === 'edp2', !e2);
      box(COL.Y.x, 240, 200, 'POMPA ELETTRICA', st.Y.src === 'eY', yElec && !st.ac);
      S('text', { x: 20, y: 590, fill: st.ac ? C.soft : C.amber, 'font-size': 19, text: st.ac ? 'Corrente alternata disponibile' : 'Corrente alternata assente: niente pompe elettriche' }, g);
      // messaggio
      const M = {
        ok: 'Volo normale: verde dal motore 1, giallo dal motore 2, blu dalla pompa elettrica. La PTU è ferma: le pressioni sono uguali.',
        e1: 'Motore 1 spento: la pompa del verde si ferma. La PTU sente la differenza di pressione e trasferisce potenza dal giallo al verde. Il blu resta sulla sua pompa elettrica.',
        e2: 'Motore 2 spento: si ferma la pompa del giallo. La PTU trasferisce potenza dal verde al giallo, senza mescolare i fluidi.',
        both: ratOut ? 'Entrambi i motori spenti: niente pompe meccaniche e niente generatori. La RAT, uscita da sola, pressurizza il blu a circa 2500 psi: restano i comandi essenziali e il generatore d\'emergenza.' : 'Entrambi i motori spenti: si fermano tutte le pompe. La RAT sta uscendo nel vento relativo…'
      };
      let m = M[sc];
      if (yElec && !st.ac) m += ' Senza corrente alternata la pompa elettrica gialla non può girare.';
      else if (yElec && sc === 'e2') m = 'Motore 2 spento, pompa elettrica gialla accesa: il giallo torna in pressione da solo e la PTU si ferma.';
      else if (yElec && sc === 'e1') m = 'Motore 1 spento: il giallo, con la sua pompa e quella elettrica, regge anche il verde tramite la PTU.';
      msg.textContent = m;
    }
    function setSc(k) {
      sc = k; ratOut = false; clearTimeout(timer);
      if (k === 'both') timer = setTimeout(() => { ratOut = true; render(); }, 3000);
      pressGroup(scB, scB.find(b => b.dataset.sc === k)); render();
    }
    scB.forEach(b => b.addEventListener('click', () => setSc(b.dataset.sc)));
    bY.addEventListener('click', () => { yElec = !yElec; bY.setAttribute('aria-pressed', String(yElec)); render(); });
    render();
    return { enter() { anim.start(); }, leave() { anim.stop(); clearTimeout(timer); if (sc === 'both') { ratOut = true; render(); } } };
  };

  /* =========================================================== POMPA A PISTONCINI ASSIALI */
  W.pompa = el => {
    const svg = el.querySelector('.pp-svg');
    const ia = bindRange(el, 'a', draw), iN = bindRange(el, 'n', draw);
    const nB = Array.from(el.querySelectorAll('[data-n]'));
    let N = 9, phi = 0;
    const AMAX = 18 * Math.PI / 180, VMAX = 6.0;
    const side = S('g', {}, svg), front = S('g', {}, svg), chart = S('g', {}, svg);
    const flowAt = (th, n) => { let s = 0; for (let i = 0; i < n; i++) s += Math.max(0, Math.sin(th + 2 * Math.PI * i / n)); return s; };
    const ripple = n => { let mn = Infinity, mx = -Infinity; for (let k = 0; k < 2000; k++) { const f = flowAt(2 * Math.PI * k / 2000, n); mn = Math.min(mn, f); mx = Math.max(mx, f); } return { mn, mx, mean: n / Math.PI }; };
    let rp = ripple(9), cursor = null;
    const anim = loop(dt => {
      phi = (phi + dt * 2 * Math.PI * (+iN.value / 4000) * 0.35) % (2 * Math.PI);
      drawFront();
      if (cursor) { const x = 80 + phi / (2 * Math.PI) * 960; cursor.setAttribute('d', `M${x},340 V560`); }
    });
    function drawSide() {
      side.textContent = '';
      const a = +ia.value * Math.PI / 180;
      const cx = 170, cy = 160, R = 70, L = 130;
      S('text', { x: 40, y: 34, fill: C.soft, 'font-size': 21, text: 'vista laterale' }, side);
      // piattello inclinato
      const dx = 120 * Math.tan(a);
      S('path', { d: `M${cx + dx},${cy - 120} L${cx - dx},${cy + 120}`, stroke: C.amber, 'stroke-width': 10, 'stroke-linecap': 'round' }, side);
      S('text', { x: cx - 120, y: cy + 150, fill: C.amber, 'font-size': 20, text: `piattello, ${ia.value}°` }, side);
      // tamburo
      S('rect', { x: cx + 90, y: cy - 110, width: 230, height: 220, rx: 10, fill: C.metalFill, stroke: C.metal, 'stroke-width': 4 }, side);
      for (const sgn of [-1, 1]) {
        const y = cy + sgn * R;
        const xs = cx - sgn * R * Math.tan(a); // contatto col piattello
        S('rect', { x: cx + 90, y: y - 18, width: 200, height: 36, fill: sgn < 0 ? C.hp : C.lp, opacity: 0.35 }, side);
        S('rect', { x: xs, y: y - 14, width: cx + 90 + L - xs, height: 28, fill: C.steel, rx: 4 }, side);
      }
      S('path', { d: `M${cx + 335},${cy - 70} a34,70 0 0 1 0,140`, fill: 'none', stroke: C.cyan, 'stroke-width': 3 }, side);
      S('text', { x: cx + 205, y: cy + 140, 'text-anchor': 'middle', fill: C.cyan, 'font-size': 20, text: 'il tamburo ruota' }, side);
      S('text', { x: cx + 205, y: cy - 124, 'text-anchor': 'middle', fill: C.soft, 'font-size': 20, text: `corsa = 2R tan α` }, side);
    }
    function drawFront() {
      front.textContent = '';
      const cx = 800, cy = 160, R = 120, r = 82;
      S('text', { x: 680, y: 34, fill: C.soft, 'font-size': 21, text: 'vista dal collettore' }, front);
      S('path', { d: `M${cx},${cy - r} A${r},${r} 0 0 1 ${cx},${cy + r}`, fill: 'none', stroke: C.hp, 'stroke-width': 30, opacity: 0.5 }, front);
      S('path', { d: `M${cx},${cy + r} A${r},${r} 0 0 1 ${cx},${cy - r}`, fill: 'none', stroke: C.lp, 'stroke-width': 30, opacity: 0.5 }, front);
      S('circle', { cx, cy, r: R, fill: 'none', stroke: C.metal, 'stroke-width': 4 }, front);
      S('text', { x: cx + R + 14, y: cy + 8, fill: C.hp, 'font-size': 20, text: 'mandata' }, front);
      S('text', { x: cx - R - 14, y: cy + 8, 'text-anchor': 'end', fill: C.lp, 'font-size': 20, text: 'aspirazione' }, front);
      const a = +ia.value;
      for (let i = 0; i < N; i++) {
        const th = phi + 2 * Math.PI * i / N;
        const x = cx + r * Math.sin(th), y = cy - r * Math.cos(th);
        const delivering = Math.cos(th - Math.PI / 2) > 0 && a > 0;
        S('circle', { cx: x, cy: y, r: N === 1 ? 26 : 20, fill: delivering ? C.hp : a > 0 ? C.lp : C.dim, stroke: '#0c161d', 'stroke-width': 3 }, front);
      }
    }
    function drawChart() {
      chart.textContent = '';
      const a = +ia.value;
      const x0 = 80, x1 = 1040, y0 = 560, y1 = 350;
      S('path', { d: `M${x0},${y1 - 10} V${y0} H${x1}`, fill: 'none', stroke: C.metal, 'stroke-width': 2 }, chart);
      S('text', { x: x0, y: 332, fill: C.soft, 'font-size': 20, text: 'portata istantanea in un giro, in % della media' }, chart);
      if (a === 0) { S('text', { x: 560, y: 470, 'text-anchor': 'middle', fill: C.amber, 'font-size': 26, text: 'piattello dritto: corsa nulla, portata nulla' }, chart); cursor = null; return; }
      const lo = N === 1 ? 0 : rp.mn / rp.mean - 0.04, hi = rp.mx / rp.mean + (N === 1 ? 0.2 : 0.04);
      const Y = q => y0 - (q - lo) / (hi - lo) * (y0 - y1);
      const pts = [];
      for (let k = 0; k <= 480; k++) { const th = 2 * Math.PI * k / 480; pts.push(`${k ? 'L' : 'M'}${x0 + k / 480 * (x1 - x0)},${Y(flowAt(th, N) / rp.mean)}`); }
      S('path', { d: `M${x0},${Y(1)} H${x1}`, stroke: C.soft, 'stroke-width': 2, 'stroke-dasharray': '8 8' }, chart);
      S('text', { x: x1, y: Y(1) - 8, 'text-anchor': 'end', fill: C.soft, 'font-size': 18, text: 'media: 100 %' }, chart);
      S('path', { d: pts.join(' '), fill: 'none', stroke: C.hp, 'stroke-width': 3.5 }, chart);
      for (const q of [lo, hi]) S('text', { x: x0 - 8, y: Y(q) + 6, 'text-anchor': 'end', fill: C.soft, 'font-size': 16, text: `${fmt(q * 100, 0)}` }, chart);
      cursor = S('path', { d: '', stroke: C.cyan, 'stroke-width': 2 }, chart);
    }
    function draw() {
      const a = +ia.value * Math.PI / 180, n = +iN.value;
      out(el, 'a').textContent = `${ia.value}°`; out(el, 'n').textContent = `${n} rpm`;
      const V = VMAX * Math.tan(a) / Math.tan(AMAX);
      const Q = 0.95 * n * V / 1000; // L/min
      const Wh = Q / 60000 * 21e6;
      rp = ripple(N);
      out(el, 'V').textContent = `${fmt(V, 2)} cm³`;
      out(el, 'Q').textContent = `${fmt(Q, 1)} L/min`;
      out(el, 'W').textContent = `${fmt(Wh / 1000, 2)} kW`;
      out(el, 'rip').textContent = N === 1 ? 'si interrompe' : `${fmt((rp.mx - rp.mn) / rp.mean * 100, 1)} %`;
      drawSide(); drawFront(); drawChart();
    }
    nB.forEach(b => b.addEventListener('click', () => { N = +b.dataset.n; pressGroup(nB, b); draw(); }));
    draw();
    return { enter() { anim.start(); }, leave() { anim.stop(); } };
  };

  /* =========================================================== REGOLAZIONE */
  W.regolazione = el => {
    const svg = el.querySelector('.rg-svg');
    const iQ = bindRange(el, 'Q', draw);
    const mB = Array.from(el.querySelectorAll('[data-m]'));
    const bars = el.querySelector('.rg-bars');
    const aH = arrowHead(svg, C.amber);
    let mode = 'v', off = 0;
    const g = S('g', {}, svg);
    const QMAX = 25, KW = 21e6 / 60000 / 1000; // kW per L/min
    const anim = loop(dt => { off = (off + dt * 50) % 30; g.querySelectorAll('.fl').forEach(p => p.setAttribute('stroke-dashoffset', String(-off))); });
    function bar(label, val, color) {
      return `<div class="rg-bar"><span>${label}</span><i style="width:${(val / (QMAX * KW) * 100).toFixed(1)}%;background:${color}"></i><b style="color:${color}">${fmt(val, 2)} kW</b></div>`;
    }
    function draw() {
      const Q = +iQ.value;
      out(el, 'Q').textContent = `${Q} L/min`;
      const Qp = mode === 'v' ? QMAX : Q;
      const useful = Q * KW, heat = (Qp - Q) * KW, abs = Qp * KW;
      g.textContent = '';
      const wq = x => clamp(x / QMAX * 26, 0, 26);
      // pompa
      S('circle', { cx: 110, cy: 130, r: 48, fill: '#13212a', stroke: C.text, 'stroke-width': 4 }, g);
      S('path', { d: 'M110,96 L138,146 H82 Z', fill: C.text }, g);
      if (mode === 'p') S('path', { d: 'M62,180 L158,80', stroke: C.amber, 'stroke-width': 4, 'marker-end': aH }, g);
      S('text', { x: 110, y: 214, 'text-anchor': 'middle', fill: C.soft, 'font-size': 20, text: `pompa: ${fmt(Qp, 0)} L/min` }, g);
      // mandata
      if (Qp > 0) { S('path', { d: 'M158,130 H420', stroke: C.hp, 'stroke-width': wq(Qp) + 4 }, g); S('path', { class: 'fl', d: 'M158,130 H420', stroke: '#0c161d', 'stroke-width': 3, 'stroke-dasharray': '10 20' }, g); }
      if (Q > 0) { S('path', { d: 'M420,130 H790', stroke: C.hp, 'stroke-width': wq(Q) + 4 }, g); S('path', { class: 'fl', d: 'M420,130 H790', stroke: '#0c161d', 'stroke-width': 3, 'stroke-dasharray': '10 20' }, g); }
      S('rect', { x: 790, y: 80, width: 180, height: 100, rx: 8, fill: '#13212a', stroke: C.green, 'stroke-width': 3 }, g);
      S('text', { x: 880, y: 125, 'text-anchor': 'middle', fill: C.green, 'font-size': 24, 'font-weight': 700, text: 'utenze' }, g);
      S('text', { x: 880, y: 156, 'text-anchor': 'middle', fill: C.text, 'font-size': 21, text: `${Q} L/min` }, g);
      if (mode === 'v') {
        // ramo di scarico con la valvola
        S('path', { d: 'M420,130 V270 H560', stroke: Qp - Q > 0 ? C.amber : C.dim, 'stroke-width': wq(Qp - Q) + 4, fill: 'none' }, g);
        S('rect', { x: 395, y: 180, width: 50, height: 50, fill: '#13212a', stroke: C.text, 'stroke-width': 3 }, g);
        S('path', { d: 'M405,222 L436,188', stroke: C.text, 'stroke-width': 3 }, g);
        S('text', { x: 456, y: 214, fill: C.amber, 'font-size': 20, text: 'valvola: l\'eccesso torna al serbatoio e scalda' }, g);
        S('path', { d: 'M560,250 V290 H640 V250', fill: 'none', stroke: C.text, 'stroke-width': 3 }, g);
      } else {
        S('path', { d: 'M420,130 V250 H36 V130 H62', stroke: C.cyan, 'stroke-width': 3, 'stroke-dasharray': '8 8', fill: 'none' }, g);
        S('text', { x: 440, y: 280, fill: C.cyan, 'font-size': 20, text: `pressione pilota: piattello a ${fmt(18 * Q / QMAX, 0)}°` }, g);
      }
      bars.innerHTML = bar('Assorbita dalla pompa', abs, C.text) + bar('Utile alle utenze', useful, C.green) + bar('Dispersa in calore', heat, C.amber);
    }
    mB.forEach(b => b.addEventListener('click', () => { mode = b.dataset.m; pressGroup(mB, b); draw(); }));
    draw();
    return { enter() { anim.start(); }, leave() { anim.stop(); } };
  };

  /* =========================================================== VALVOLA DISTRIBUTRICE */
  W.distributore = el => {
    const svg = el.querySelector('.ds-svg');
    const pB = Array.from(el.querySelectorAll('[data-pos]'));
    const aS = arrowHead(svg, C.text);
    const lines = S('g', {}, svg), jack = S('g', {}, svg), valve = S('g', {}, svg), fixed = S('g', {}, svg);
    let pos = 'mid', x = 150, off = 0;
    const XL = 300, XR = 760, CY = 110, H = 110, SQ = 140, VY = 300, XM = 430;
    const PA = 465, PB = 535;
    // simbolo a tre posizioni: [estrai][neutro][rientra]
    const sym = S('g', { style: 'transition: transform .45s ease' }, valve);
    for (let k = 0; k < 3; k++) S('rect', { x: XM - SQ + k * SQ, y: VY, width: SQ, height: SQ, fill: '#13212a', stroke: C.text, 'stroke-width': 3 }, sym);
    // estrai: P→A, B→T (frecce parallele)
    const ox = XM - SQ;
    S('path', { d: `M${ox + 35},${VY + SQ - 8} V${VY + 14}`, stroke: C.text, 'stroke-width': 3, 'marker-end': aS }, sym);
    S('path', { d: `M${ox + 105},${VY + 8} V${VY + SQ - 14}`, stroke: C.text, 'stroke-width': 3, 'marker-end': aS }, sym);
    // neutro: tutte chiuse
    for (const [xx, top] of [[XM + 35, 1], [XM + 105, 1], [XM + 35, 0], [XM + 105, 0]]) {
      const y = top ? VY : VY + SQ, d = top ? 30 : -30;
      S('path', { d: `M${xx},${y} V${y + d} M${xx - 14},${y + d} H${xx + 14}`, stroke: C.text, 'stroke-width': 3 }, sym);
    }
    // rientra: P→B, A→T (frecce incrociate)
    const ix = XM + SQ;
    S('path', { d: `M${ix + 35},${VY + SQ - 8} L${ix + 102},${VY + 16}`, stroke: C.text, 'stroke-width': 3, 'marker-end': aS }, sym);
    S('path', { d: `M${ix + 35},${VY + 8} L${ix + 102},${VY + SQ - 16}`, stroke: C.text, 'stroke-width': 3, 'marker-end': aS }, sym);
    // pompa e serbatoio
    S('circle', { cx: 200, cy: 500, r: 36, fill: '#13212a', stroke: C.text, 'stroke-width': 3 }, fixed);
    S('path', { d: 'M200,474 L222,512 H178 Z', fill: C.text }, fixed);
    S('text', { x: 200, y: 556, 'text-anchor': 'middle', fill: C.soft, 'font-size': 20, text: 'pompa' }, fixed);
    S('path', { d: 'M770,478 V520 H850 V478', fill: 'none', stroke: C.text, 'stroke-width': 3 }, fixed);
    S('text', { x: 810, y: 556, 'text-anchor': 'middle', fill: C.soft, 'font-size': 20, text: 'serbatoio' }, fixed);
    for (const [t, xx, y] of [['A', PA, VY - 14], ['B', PB, VY - 14], ['P', PA, VY + SQ + 34], ['T', PB, VY + SQ + 34]]) S('text', { x: xx + (t === 'A' || t === 'P' ? -26 : 14), y, fill: C.cyan, 'font-size': 24, 'font-weight': 700, text: t }, fixed);
    const anim = loop(dt => {
      off = (off + dt * 40) % 24;
      lines.querySelectorAll('.fl').forEach(p => p.setAttribute('stroke-dashoffset', String(-off)));
      const target = pos === 'out' ? 380 : pos === 'in' ? 20 : x;
      if (Math.abs(target - x) > 0.5) { x += Math.sign(target - x) * Math.min(Math.abs(target - x), dt * 110); drawJack(); }
    });
    function drawJack() {
      jack.textContent = '';
      const cA = pos === 'out' ? C.hp : pos === 'in' ? C.lp : C.dim, cB = pos === 'in' ? C.hp : pos === 'out' ? C.lp : C.dim;
      const xp = XL + 8 + x * (XR - XL - 50) / 400;
      S('rect', { x: XL + 4, y: CY - H / 2 + 4, width: xp - XL - 4, height: H - 8, fill: cA, opacity: 0.45 }, jack);
      S('rect', { x: xp + 22, y: CY - H / 2 + 4, width: XR - xp - 26, height: H - 8, fill: cB, opacity: 0.45 }, jack);
      S('rect', { x: XL, y: CY - H / 2, width: XR - XL, height: H, rx: 6, fill: 'none', stroke: C.metal, 'stroke-width': 5 }, jack);
      S('rect', { x: xp + 10, y: CY - 14, width: 300, height: 28, fill: C.steel }, jack);
      S('rect', { x: xp, y: CY - H / 2 + 4, width: 22, height: H - 8, fill: C.text }, jack);
    }
    function draw() {
      const cA = pos === 'out' ? C.hp : pos === 'in' ? C.lp : C.dim, cB = pos === 'in' ? C.hp : pos === 'out' ? C.lp : C.dim;
      const cT = pos === 'mid' ? C.dim : C.lp;
      lines.textContent = '';
      const seg = (d, c, live) => { S('path', { d, stroke: c, 'stroke-width': 8, fill: 'none', 'stroke-linejoin': 'round' }, lines); if (live) S('path', { class: 'fl', d, stroke: '#0c161d', 'stroke-width': 3, fill: 'none', 'stroke-dasharray': '8 16' }, lines); };
      seg(`M${PA},${VY} V250 H${XL + 40} V${CY + H / 2}`, cA, pos !== 'mid');
      seg(`M${PB},${VY} V215 H${XR - 40} V${CY + H / 2}`, cB, pos !== 'mid');
      seg(`M236,500 H${PA} V${VY + SQ}`, C.hp, pos !== 'mid');
      seg(`M${PB},${VY + SQ} V470 H810 V490`, cT, pos !== 'mid');
      sym.style.transform = `translateX(${pos === 'out' ? SQ : pos === 'in' ? -SQ : 0}px)`;
      drawJack();
    }
    pB.forEach(b => b.addEventListener('click', () => { pos = b.dataset.pos; pressGroup(pB, b); draw(); }));
    draw();
    return { enter() { anim.start(); }, leave() { anim.stop(); } };
  };

  /* =========================================================== SERVOVALVOLA */
  W.servovalvola = el => {
    const svg = el.querySelector('.sv-svg');
    const ia = bindRange(el, 'a', draw);
    const aF = arrowHead(svg, C.green);
    const g = S('g', {}, svg);
    function draw() {
      const a = +ia.value, pS = 21;
      const pA = a / (1 + a) * pS, pBv = (1 - a) / (2 - a) * pS;
      out(el, 'a').textContent = fmt(a, 2);
      g.textContent = '';
      // alimentazione e strozzature fisse
      S('path', { d: 'M60,60 H940', stroke: C.hp, 'stroke-width': 6 }, g);
      T(g, { x: 500, y: 40, 'text-anchor': 'middle', fill: C.hp, 'font-size': 22 }, 'alimentazione p', 'S', ' = 21 MPa');
      for (const [x0, p, lab] of [[300, pA, 'A'], [700, pBv, 'B']]) {
        S('path', { d: `M${x0},60 V120`, stroke: C.hp, 'stroke-width': 6 }, g);
        S('path', { d: `M${x0 - 14},100 L${x0 + 14},112 M${x0 - 14},112 L${x0 + 14},100`, stroke: C.text, 'stroke-width': 3 }, g);
        S('rect', { x: x0 - 40, y: 120, width: 80, height: 100, fill: C.hp, opacity: 0.2 + 0.6 * p / pS, stroke: C.metal, 'stroke-width': 3 }, g);
        T(g, { x: x0, y: 178, 'text-anchor': 'middle', fill: C.text, 'font-size': 26, 'font-weight': 700 }, 'p', lab);
        S('text', { x: x0, y: 250, 'text-anchor': 'middle', fill: C.amber, 'font-size': 24, 'font-family': 'JetBrains Mono, monospace', 'font-weight': 600, text: `${fmt(p, 2)} MPa` }, g);
      }
      // ugelli e otturatore
      const tip = 500 - (a - 0.5) * 120;
      S('path', { d: 'M340,170 H440 M660,170 H560', stroke: C.metal, 'stroke-width': 14 }, g);
      S('path', { d: 'M340,170 H440 M660,170 H560', stroke: C.hp, 'stroke-width': 6 }, g);
      S('path', { d: `M500,70 L${tip},210`, stroke: C.text, 'stroke-width': 10, 'stroke-linecap': 'round' }, g);
      S('circle', { cx: 500, cy: 78, r: 9, fill: C.cyan }, g);
      S('text', { x: 520, y: 100, fill: C.cyan, 'font-size': 20, text: 'otturatore' }, g);
      // valvola principale
      const shift = clamp((pA - pBv) * 9, -110, 110);
      S('rect', { x: 200, y: 320, width: 600, height: 80, rx: 6, fill: '#13212a', stroke: C.metal, 'stroke-width': 4 }, g);
      S('rect', { x: 340 + shift, y: 330, width: 320, height: 60, rx: 4, fill: C.steel }, g);
      S('path', { d: `M300,220 V300 H210 V360 M700,220 V300 H790 V360`, fill: 'none', stroke: C.amber, 'stroke-width': 4, opacity: 0.8 }, g);
      S('text', { x: 500, y: 368, 'text-anchor': 'middle', fill: '#0c161d', 'font-size': 22, 'font-weight': 700, text: 'cassetto principale' }, g);
      if (Math.abs(shift) > 6) {
        const r = shift > 0;
        S('path', { d: r ? 'M400,424 H600' : 'M600,424 H400', stroke: C.green, 'stroke-width': 6, 'marker-end': aF }, g);
        S('text', { x: 500, y: 462, 'text-anchor': 'middle', fill: C.green, 'font-size': 22, text: r ? 'olio al martinetto: uscita' : 'olio al martinetto: rientro' }, g);
      } else {
        S('text', { x: 500, y: 450, 'text-anchor': 'middle', fill: C.soft, 'font-size': 22, text: 'pressioni uguali: cassetto al centro, martinetto fermo' }, g);
      }
    }
    draw();
    return {};
  };

  /* =========================================================== ACCUMULATORE */
  W.accumulatore = el => {
    const svg = el.querySelector('.acc-svg');
    const iP = bindRange(el, 'pP', draw), im = bindRange(el, 'pm', draw), iV = bindRange(el, 'VU', draw);
    const g = S('g', {}, svg);
    const PM = 21, GAM = 1.4;
    function cyl(x, gasFrac, label, p) {
      const y0 = 80, h = 260, w = 70;
      S('rect', { x, y: y0, width: w, height: h, rx: 14, fill: C.hp, opacity: 0.35 }, g);
      S('rect', { x, y: y0, width: w, height: h * gasFrac, rx: 14, fill: C.cyan, opacity: 0.3 }, g);
      S('rect', { x, y: y0 + h * gasFrac - 6, width: w, height: 12, fill: C.steel }, g);
      S('rect', { x, y: y0, width: w, height: h, rx: 14, fill: 'none', stroke: C.metal, 'stroke-width': 4 }, g);
      S('text', { x: x + w / 2, y: y0 + h + 34, 'text-anchor': 'middle', fill: C.soft, 'font-size': 19, text: label }, g);
      S('text', { x: x + w / 2, y: y0 + h + 60, 'text-anchor': 'middle', fill: C.text, 'font-size': 19, 'font-family': 'JetBrains Mono, monospace', text: `${fmt(p, 1)} MPa` }, g);
    }
    function draw() {
      const pP = +iP.value, pm = +im.value, VU = +iV.value;
      out(el, 'pP').textContent = `${fmt(pP, 1)} MPa`; out(el, 'pm').textContent = `${fmt(pm, 1)} MPa`; out(el, 'VU').textContent = `${fmt(VU, 1)} L`;
      const k = (pP / PM) * (Math.pow(PM / pm, 1 / GAM) - 1);
      const VT = VU / k, VM = VT * pP / PM, Vm = VM * Math.pow(PM / pm, 1 / GAM);
      const ok = Vm <= VT && pP < pm;
      out(el, 'VT').textContent = `${fmt(VT, 2)} L`;
      out(el, 'VP').textContent = `${fmt(VT * 1.3, 2)} L`;
      g.textContent = '';
      S('text', { x: 20, y: 40, fill: C.cyan, 'font-size': 20, text: 'azoto' }, g);
      S('text', { x: 20, y: 64, fill: C.hp, 'font-size': 20, text: 'olio' }, g);
      cyl(30, 1, 'precarica', pP);
      cyl(130, VM / VT, 'carico', PM);
      cyl(230, Math.min(1, Vm / VT), 'scarico', pm);
      // diagramma p-V
      const x0 = 400, x1 = 980, y0 = 400, y1 = 40, VX = VT * 1.08, PX = 24;
      const X = V => x0 + V / VX * (x1 - x0), Y = p => y0 - p / PX * (y0 - y1);
      S('path', { d: `M${x0},${y1} V${y0} H${x1}`, fill: 'none', stroke: C.metal, 'stroke-width': 2 }, g);
      S('text', { x: x1, y: y0 + 34, 'text-anchor': 'end', fill: C.soft, 'font-size': 19, text: 'volume del gas [L]' }, g);
      S('text', { x: x0 + 8, y: y1 + 4, fill: C.soft, 'font-size': 19, text: 'p [MPa]' }, g);
      for (const p of [pP, pm, PM]) {
        S('path', { d: `M${x0},${Y(p)} H${x1}`, stroke: C.grid, 'stroke-width': 1.5 }, g);
        S('text', { x: x0 - 8, y: Y(p) + 6, 'text-anchor': 'end', fill: C.soft, 'font-size': 17, text: fmt(p, 1) }, g);
      }
      S('rect', { x: X(VM), y: y0 - 14, width: X(Vm) - X(VM), height: 14, fill: C.green, opacity: 0.6 }, g);
      T(g, { x: (X(VM) + X(Vm)) / 2, y: y0 + 34, 'text-anchor': 'middle', fill: C.green, 'font-size': 21 }, 'V', 'U');
      const iso = [], adi = [];
      for (let i = 0; i <= 60; i++) { const V = VT + (VM - VT) * i / 60; iso.push(`${i ? 'L' : 'M'}${X(V)},${Y(pP * VT / V)}`); }
      for (let i = 0; i <= 60; i++) { const V = VM + (Vm - VM) * i / 60; adi.push(`${i ? 'L' : 'M'}${X(V)},${Y(PM * Math.pow(VM / V, GAM))}`); }
      S('path', { d: iso.join(' '), fill: 'none', stroke: C.cyan, 'stroke-width': 3.5 }, g);
      S('path', { d: adi.join(' '), fill: 'none', stroke: C.hp, 'stroke-width': 3.5 }, g);
      S('text', { x: X(VT), y: Y(pP) + 34, 'text-anchor': 'end', fill: C.cyan, 'font-size': 19, text: 'carica lenta, isoterma' }, g);
      S('text', { x: X(VM) + 16, y: Y(PM) - 4, fill: C.hp, 'font-size': 19, text: 'scarica rapida, adiabatica' }, g);
      for (const [V, p] of [[VT, pP], [VM, PM], [Vm, pm]]) S('circle', { cx: X(V), cy: Y(p), r: 7, fill: C.text }, g);
      if (!ok) T(g, { x: 690, y: 450, 'text-anchor': 'middle', fill: C.amber, 'font-size': 21 }, 'precarica troppo alta: si svuota prima di scendere a p', 'm');
    }
    draw();
    return {};
  };

  /* =========================================================== O-RING */
  W.oring = el => {
    const svg = el.querySelector('.or-svg');
    const sB = Array.from(el.querySelectorAll('[data-s]'));
    const bR = el.querySelector('[data-act="ring"]');
    const msg = el.querySelector('.or-msg');
    const aP = arrowHead(svg, C.hp);
    const g = S('g', {}, svg);
    let st = 0, ring = false;
    function draw() {
      g.textContent = '';
      const WALL = 150, GAP = 166, GX0 = 300, GX1 = 500, GB = 320;
      S('rect', { x: 40, y: 40, width: 720, height: WALL - 40, fill: C.metalFill, stroke: C.metal, 'stroke-width': 3 }, g);
      S('text', { x: 60, y: 84, fill: C.soft, 'font-size': 20, text: 'cilindro' }, g);
      S('path', { d: `M40,${GAP} H${GX0} V${GB} H${GX1} V${GAP} H760 V380 H40 Z`, fill: C.metalFill, stroke: C.metal, 'stroke-width': 3 }, g);
      S('text', { x: 60, y: 360, fill: C.soft, 'font-size': 20, text: 'pistone' }, g);
      if (st > 0) {
        S('rect', { x: 40, y: WALL, width: GX0 - 40 + 10, height: GAP - WALL, fill: C.hp, opacity: 0.6 }, g);
        S('path', { d: `M120,${WALL - 30} H${GX0 - 20}`, stroke: C.hp, 'stroke-width': 5, 'marker-end': aP }, g);
        S('text', { x: 120, y: WALL - 44, fill: C.hp, 'font-size': 20, text: 'pressione' }, g);
      }
      const rx = ring ? GX1 - 28 : GX1;
      if (ring) S('rect', { x: GX1 - 26, y: WALL, width: 24, height: GB - WALL, fill: C.text, opacity: 0.9 }, g);
      if (st === 0) S('ellipse', { cx: 400, cy: (WALL + GB) / 2, rx: 74, ry: (GB - WALL) / 2, fill: '#2b2f33', stroke: C.text, 'stroke-width': 2 }, g);
      else {
        const l = rx - 160;
        let d = `M${rx},${WALL} V${GB} H${l + 40} C${l},${GB} ${l - 6},${WALL + 60} ${l + 10},${WALL + 20} C${l + 20},${WALL} ${l + 40},${WALL} ${l + 60},${WALL} Z`;
        S('path', { d, fill: '#2b2f33', stroke: C.text, 'stroke-width': 2 }, g);
        if (st === 2 && !ring) {
          S('path', { d: `M${GX1},${WALL} H${GX1 + 70} L${GX1 + 84},${WALL + 8} L${GX1 + 70},${GAP} H${GX1} Z`, fill: '#2b2f33', stroke: C.red, 'stroke-width': 2 }, g);
          S('text', { x: GX1 + 100, y: WALL + 50, fill: C.red, 'font-size': 20, text: 'estrusione nel gioco' }, g);
        }
      }
      if (ring) S('text', { x: GX1 + 20, y: GB - 10, fill: C.text, 'font-size': 20, text: 'anello in teflon' }, g);
      const M = [
        'A riposo l\'anello ha sezione circolare e chiude il gioco con un leggero schiacciamento.',
        'La pressione spinge l\'anello contro il lato opposto della scanalatura: più pressione, più tenuta.',
        ring ? 'L\'anello antiestrusione in teflon chiude il gioco: la gomma non può infilarsi, la tenuta resta.' : 'Troppa pressione: la gomma si infila nel gioco fra le parti in moto e si consuma in fretta.'
      ];
      msg.textContent = M[st];
    }
    sB.forEach(b => b.addEventListener('click', () => { st = +b.dataset.s; pressGroup(sB, b); draw(); }));
    bR.addEventListener('click', () => { ring = !ring; bR.setAttribute('aria-pressed', String(ring)); draw(); });
    draw();
    return {};
  };
})();
