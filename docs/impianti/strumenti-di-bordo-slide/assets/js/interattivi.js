/* ==========================================================================
   Interattivi delle slide sull'strumenti di bordo.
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


  const G0 = 9.81, KT = 0.514444, MONO = 'JetBrains Mono, monospace';
  const SKY = '#3b86d1', GND = '#8a5a2b', AMB = '#ffb224';
  const rad = d => d * Math.PI / 180, deg = r => r * 180 / Math.PI;
  const polar = (cx, cy, r, a) => [cx + r * Math.cos(rad(a)), cy + r * Math.sin(rad(a))];
  let clipN = 0;
  function clipCircle(svg, cx, cy, r) {
    const id = 'stc' + (++clipN), d = S('defs', {}, svg), c = S('clipPath', { id }, d);
    S('circle', { cx, cy, r }, c); return `url(#${id})`;
  }
  function clipRect(svg, x, y, w, h) {
    const id = 'stc' + (++clipN), d = S('defs', {}, svg), c = S('clipPath', { id }, d);
    S('rect', { x, y, width: w, height: h, rx: 10 }, c); return `url(#${id})`;
  }
  function bezel(g, cx, cy, r) {
    S('circle', { cx, cy, r: r + 10, fill: '#2c363d' }, g);
    S('circle', { cx, cy, r, fill: '#0f171c', stroke: '#4d5a63', 'stroke-width': 2 }, g);
  }
  function needle(g, cx, cy, len, a, w, col) {
    const p = polar(cx, cy, len, a), q = polar(cx, cy, -len * 0.18, a);
    S('path', { d: `M${q[0]},${q[1]} L${p[0]},${p[1]}`, stroke: col || '#fff', 'stroke-width': w, 'stroke-linecap': 'round' }, g);
  }
  const ISA = { T0: 288.15, a: 0.0065, n: 5.25588 };
  function isaSigma(hft) {
    const h = hft * 0.3048;
    if (h <= 11000) { const T = ISA.T0 - ISA.a * h; return { s: Math.pow(T / ISA.T0, ISA.n - 1), T }; }
    const T = 216.65, s11 = Math.pow(T / ISA.T0, ISA.n - 1);
    return { s: s11 * Math.exp(-G0 * (h - 11000) / (287.05 * T)), T };
  }

  /* =========================================================== T DI BASE */
  W.tcabina = el => {
    const svg = el.querySelector('.tc-svg');
    svg.setAttribute('viewBox', '60 -36 880 436');
    const gC = S('g', { class: 'tc-g' }, svg), gG = S('g', { class: 'tc-g' }, svg), gT = S('g', {}, svg);
    // T tratteggiata comune
    S('path', { d: 'M220,110 H780 M500,110 V320', stroke: AMB, 'stroke-width': 3, 'stroke-dasharray': '10 10', opacity: 0.45 }, gT);
    for (const [x, y, t] of [[220, -10, 'velocità'], [500, -10, 'assetto'], [780, -10, 'quota']]) S('text', { x, y, 'text-anchor': 'middle', fill: C.soft, 'font-size': 24, text: t }, gT);
    S('text', { x: 612, y: 330, fill: C.soft, 'font-size': 24, text: 'prua' }, gT);
    // --- classici
    bezel(gC, 220, 110, 96);
    for (let k = 0; k <= 36; k++) { const a = -225 + k * 270 / 36, p = polar(220, 110, 92, a), q = polar(220, 110, k % 4 ? 84 : 76, a); S('path', { d: `M${p[0]},${p[1]} L${q[0]},${q[1]}`, stroke: '#fff', 'stroke-width': k % 4 ? 2 : 3 }, gC); }
    S('path', { d: (() => { const a = polar(220, 110, 70, -180), b = polar(220, 110, 70, -30); return `M${a[0]},${a[1]} A70,70 0 0 1 ${b[0]},${b[1]}`; })(), fill: 'none', stroke: C.green, 'stroke-width': 7 }, gC);
    needle(gC, 220, 110, 78, -75, 5);
    S('text', { x: 220, y: 160, 'text-anchor': 'middle', fill: C.soft, 'font-size': 18, text: 'kt' }, gC);
    bezel(gC, 500, 110, 96);
    const ai = S('g', { 'clip-path': clipCircle(svg, 500, 110, 96) }, gC);
    const hz = S('g', { transform: 'rotate(-12 500 110) translate(0,8)' }, ai);
    S('rect', { x: 380, y: -20, width: 240, height: 130, fill: SKY }, hz); S('rect', { x: 380, y: 110, width: 240, height: 130, fill: GND }, hz);
    S('path', { d: 'M380,110 H620 M470,85 H530 M470,135 H530', stroke: '#fff', 'stroke-width': 3 }, hz);
    S('path', { d: 'M440,112 H478 L490,124 L500,114 L510,124 L522,112 H560', fill: 'none', stroke: AMB, 'stroke-width': 6, 'stroke-linejoin': 'round' }, gC);
    bezel(gC, 780, 110, 96);
    for (let k = 0; k < 10; k++) { const p = polar(780, 110, 70, -90 + k * 36); S('text', { x: p[0], y: p[1] + 9, 'text-anchor': 'middle', fill: '#fff', 'font-size': 26, 'font-family': MONO, text: k }, gC); }
    needle(gC, 780, 110, 82, -90 + 0.5 * 360, 5); needle(gC, 780, 110, 52, -90 + 0.45 * 360, 9);
    bezel(gC, 500, 320, 76);
    for (const [k, t] of [[0, 'N'], [90, 'E'], [180, 'S'], [270, 'W']]) { const p = polar(500, 320, 54, -90 + k); S('text', { x: p[0], y: p[1] + 9, 'text-anchor': 'middle', fill: '#fff', 'font-size': 26, 'font-weight': 700, text: t }, gC); }
    S('path', { d: 'M500,262 V280 M480,330 H520 M500,306 V350', stroke: AMB, 'stroke-width': 5 }, gC);
    // --- schermo
    S('rect', { x: 140, y: -26, width: 720, height: 424, rx: 16, fill: '#05090c', stroke: '#2c363d', 'stroke-width': 6 }, gG);
    const at = S('g', { 'clip-path': clipRect(svg, 340, 0, 320, 220) }, gG);
    const hz2 = S('g', { transform: 'rotate(-12 500 110) translate(0,8)' }, at);
    S('rect', { x: 250, y: -200, width: 500, height: 310, fill: SKY }, hz2); S('rect', { x: 250, y: 110, width: 500, height: 310, fill: GND }, hz2);
    S('path', { d: 'M250,110 H750 M470,80 H530 M470,140 H530 M480,50 H520 M480,170 H520', stroke: '#fff', 'stroke-width': 3 }, hz2);
    S('path', { d: 'M430,112 H476 L490,126 L500,114 L510,126 L524,112 H570', fill: 'none', stroke: AMB, 'stroke-width': 6, 'stroke-linejoin': 'round' }, gG);
    const tape = (x, cur, fmtv) => {
      S('rect', { x, y: 0, width: 110, height: 220, fill: '#1b2329' }, gG);
      for (let k = -3; k <= 3; k++) { const y = 110 + k * 32; S('path', { d: `M${x + (x < 500 ? 96 : 0)},${y} h14`, stroke: '#fff', 'stroke-width': 2 }, gG); if (k !== 0) S('text', { x: x + 55, y: y + 7, 'text-anchor': 'middle', fill: '#cfd8de', 'font-size': 19, 'font-family': MONO, text: fmtv(cur - k * (x < 500 ? 10 : 100)) }, gG); }
      S('rect', { x: x + 4, y: 92, width: 102, height: 36, fill: '#000', stroke: '#fff', 'stroke-width': 2 }, gG);
      S('text', { x: x + 55, y: 118, 'text-anchor': 'middle', fill: '#fff', 'font-size': 23, 'font-family': MONO, 'font-weight': 600, text: fmtv(cur) }, gG);
    };
    tape(165, 160, v => String(v));
    tape(725, 4500, v => fint(v));
    S('path', { d: 'M400,372 A100,100 0 0 1 600,372', fill: '#1b2329', stroke: '#4d5a63', 'stroke-width': 2 }, gG);
    for (let k = -4; k <= 4; k++) { const p = polar(500, 372, 100, -90 + k * 18), q = polar(500, 372, 88, -90 + k * 18); S('path', { d: `M${p[0]},${p[1]} L${q[0]},${q[1]}`, stroke: '#fff', 'stroke-width': 2 }, gG); }
    S('text', { x: 500, y: 330, 'text-anchor': 'middle', fill: '#fff', 'font-size': 26, 'font-family': MONO, 'font-weight': 600, text: '090' }, gG);
    S('path', { d: 'M500,262 V276', stroke: AMB, 'stroke-width': 5 }, gG);
    const btns = [...el.querySelectorAll('[data-v]')];
    function set(v) { gC.style.opacity = v === 'cl' ? 1 : 0; gG.style.opacity = v === 'gl' ? 1 : 0; pressGroup(btns, btns.find(b => b.dataset.v === v)); }
    btns.forEach(b => b.addEventListener('click', () => set(b.dataset.v)));
    set('cl');
    return {};
  };

  /* =========================================================== PRESE DI PRESSIONE */
  W.prese = el => {
    const svg = el.querySelector('.pr-svg');
    const g = S('g', {}, svg);
    const iA = bindRange(el, 'a', draw);
    const aW = arrowHead(svg, C.soft), aG = arrowHead(svg, C.green), aR = arrowHead(svg, C.red);
    function draw() {
      const a = +iA.value, ca = Math.cos(rad(a)), sa = Math.sin(rad(a));
      out(el, 'a').textContent = `${a}°`;
      g.textContent = '';
      // Pitot
      S('text', { x: 30, y: 36, fill: C.text, 'font-size': 27, 'font-weight': 700, text: 'Tubo di Pitot' }, g);
      S('rect', { x: 200, y: 150, width: 230, height: 26, rx: 6, fill: '#7d909d' }, g);
      S('path', { d: 'M400,176 V250 H460', fill: 'none', stroke: '#7d909d', 'stroke-width': 14 }, g);
      S('rect', { x: 196, y: 155, width: 8, height: 16, fill: '#0c161d' }, g);
      for (const dy of [-40, 0, 40]) {
        const x1 = 190, y1 = 163 + dy, L = 150;
        S('path', { d: `M${x1 - L * ca},${y1 + L * sa} L${x1 - 8 * ca},${y1 + 8 * sa}`, stroke: C.soft, 'stroke-width': 3, 'marker-end': aW }, g);
      }
      S('path', { d: `M40,290 h${150 * ca}`, stroke: C.green, 'stroke-width': 6, 'marker-end': aG }, g);
      S('text', { x: 40, y: 278, fill: C.green, 'font-size': 22, text: 'componente utile V cos α' }, g);
      const ep = (1 - ca) * 100;
      S('rect', { x: 40, y: 318, width: Math.max(2, ep * 9), height: 30, rx: 4, fill: C.green }, g);
      S('text', { x: 50 + Math.max(2, ep * 9), y: 341, fill: C.text, 'font-size': 24, 'font-family': MONO, text: `perde il ${fmt(ep, 1)} %` }, g);
      // Statica
      S('text', { x: 530, y: 36, fill: C.text, 'font-size': 27, 'font-weight': 700, text: 'Presa statica sul fianco' }, g);
      S('rect', { x: 530, y: 200, width: 440, height: 70, fill: '#1a2933' }, g);
      S('path', { d: 'M530,200 H970', stroke: '#7d909d', 'stroke-width': 4 }, g);
      S('circle', { cx: 760, cy: 200, r: 8, fill: '#0c161d', stroke: C.text, 'stroke-width': 2 }, g);
      for (const [tx, ty] of [[700, 130], [760, 192]]) {
        const L = 150;
        S('path', { d: `M${tx - L * ca},${ty - L * sa} L${tx - 8 * ca},${ty - 8 * sa}`, stroke: C.soft, 'stroke-width': 3, 'marker-end': aW }, g);
      }
      if (a > 0) S('path', { d: `M760,${196 - 150 * sa} V196`, stroke: C.red, 'stroke-width': 6, 'marker-end': aR }, g);
      S('text', { x: 545, y: 250, fill: C.red, 'font-size': 22, text: 'componente spuria V sin α' }, g);
      const es = sa * 100;
      S('rect', { x: 530, y: 318, width: Math.max(2, es * 9), height: 30, rx: 4, fill: C.red }, g);
      S('text', { x: 540 + Math.max(2, es * 9), y: 341, fill: C.text, 'font-size': 24, 'font-family': MONO, text: `${fmt(es, 1)} %` }, g);
      if (a > 0) S('text', { x: 530, y: 304, fill: C.soft, 'font-size': 21, text: `${fmt(es / Math.max(ep, 1e-9), 0)} volte l'errore del Pitot` }, g);
    }
    draw();
    return {};
  };

  /* =========================================================== ALTIMETRO */
  W.altimetro = el => {
    const svg = el.querySelector('.al-svg');
    const g = S('g', {}, svg);
    const iQ = bindRange(el, 'q', draw), iK = bindRange(el, 'k', draw), iZ = bindRange(el, 'z', draw);
    const aS = arrowHead(svg, C.red);
    function draw() {
      const q = +iQ.value, k = +iK.value, zft = +iZ.value, z = zft * 0.3048;
      const p = q * Math.pow(1 - ISA.a * z / ISA.T0, ISA.n);
      const zi = ISA.T0 / ISA.a * (1 - Math.pow(p / k, 1 / ISA.n)) / 0.3048;
      const e = zi - zft;
      out(el, 'q').textContent = `${q} mbar`; out(el, 'k').textContent = `${k} mbar`; out(el, 'z').textContent = `${fint(zft)} ft`;
      out(el, 'p').textContent = `${fmt(p, 1)} mbar`; out(el, 'zi').textContent = `${fint(zi)} ft`;
      out(el, 'e').textContent = Math.abs(e) < 5 ? 'nessuno' : `${fint(Math.abs(e))} ft ${e > 0 ? 'più in basso' : 'più in alto'} del previsto`;
      g.textContent = '';
      // quadrante
      const cx = 180, cy = 190, r = 150;
      bezel(g, cx, cy, r);
      for (let t = 0; t < 50; t++) { const a = -90 + t * 7.2, p1 = polar(cx, cy, r - 4, a), p2 = polar(cx, cy, t % 5 ? r - 16 : r - 26, a); S('path', { d: `M${p1[0]},${p1[1]} L${p2[0]},${p2[1]}`, stroke: '#fff', 'stroke-width': t % 5 ? 2 : 4 }, g); }
      for (let t = 0; t < 10; t++) { const pp = polar(cx, cy, r - 50, -90 + t * 36); S('text', { x: pp[0], y: pp[1] + 12, 'text-anchor': 'middle', fill: '#fff', 'font-size': 34, 'font-family': MONO, text: t }, g); }
      S('rect', { x: cx - 42, y: cy + 34, width: 84, height: 38, rx: 4, fill: '#000', stroke: '#7d909d', 'stroke-width': 2 }, g);
      S('text', { x: cx, y: cy + 62, 'text-anchor': 'middle', fill: C.cyan, 'font-size': 24, 'font-family': MONO, text: k }, g);
      const zz = Math.max(0, zi);
      needle(g, cx, cy, r - 20, -90 + (zz % 1000) / 1000 * 360, 6);
      needle(g, cx, cy, r - 70, -90 + (zz % 10000) / 10000 * 360, 11);
      S('circle', { cx, cy, r: 10, fill: '#2c363d' }, g);
      S('text', { x: cx, y: cy - 34, 'text-anchor': 'middle', fill: C.soft, 'font-size': 18, text: '×100 ft' }, g);
      // vista laterale
      const Y = f => 330 - clamp(f, -200, 3600) / 3600 * 290, XA = 620;
      S('path', { d: 'M440,330 H990', stroke: C.cyan, 'stroke-width': 4 }, g);
      S('text', { x: 980, y: 356, 'text-anchor': 'end', fill: C.cyan, 'font-size': 20, text: 'livello del mare' }, g);
      for (const f of [0, 1000, 2000, 3000]) { S('path', { d: `M440,${Y(f)} h10`, stroke: C.metal, 'stroke-width': 2 }, g); S('text', { x: 456, y: Y(f) + 7, fill: C.soft, 'font-size': 19, text: `${fint(f)} ft` }, g); }
      const plane = (y, ghost) => S('path', { d: `M${XA - 50},${y} L${XA + 40},${y} L${XA + 56},${y - 8} L${XA + 40},${y + 6} L${XA - 44},${y + 6} L${XA - 58},${y - 18} L${XA - 46},${y - 18} Z`, fill: ghost ? 'none' : C.text, stroke: ghost ? C.amber : 'none', 'stroke-width': 3, 'stroke-dasharray': ghost ? '6 5' : '' }, g);
      plane(Y(zi), true); plane(Y(zft), false);
      S('text', { x: XA + 70, y: Y(zi) + 6, fill: C.amber, 'font-size': 21, text: 'dove l’altimetro ti mette' }, g);
      S('text', { x: XA + 70, y: Y(zft) + 6, fill: C.text, 'font-size': 21, text: 'dove sei davvero' }, g);
      if (Math.abs(Y(zi) - Y(zft)) > 24) S('path', { d: `M${XA - 90},${Y(zi)} V${Y(zft)}`, stroke: C.red, 'stroke-width': 3, 'marker-end': aS }, g);
    }
    draw();
    return {};
  };

  /* =========================================================== VARIOMETRO */
  W.variometro = el => {
    const svg = el.querySelector('.vs-svg');
    const g = S('g', {}, svg);
    const tb = [...el.querySelectorAll('[data-t]')];
    let wc = 0, w = 0, ps = 0, pc = 0, wiv = 0, t = 0, type = 'vsi';
    const H = [];
    const RG = 1.225 * G0, TAU = 2.5, FPM = 196.85;
    function draw() {
      g.textContent = '';
      const ind = type === 'vsi' ? (pc - ps) / (RG * TAU) * FPM : wiv;
      const cx = 180, cy = 190, r = 150;
      bezel(g, cx, cy, r);
      const ang = v => 180 + clamp(v, -2000, 2000) / 2000 * 160;
      for (let v = -2000; v <= 2000; v += 250) { const a = ang(v), p1 = polar(cx, cy, r - 4, a), p2 = polar(cx, cy, v % 500 ? r - 16 : r - 28, a); S('path', { d: `M${p1[0]},${p1[1]} L${p2[0]},${p2[1]}`, stroke: '#fff', 'stroke-width': v % 500 ? 2 : 4 }, g); }
      for (const v of [0, 5, 10, 15, 20]) for (const s of (v ? [1, -1] : [1])) { const pp = polar(cx, cy, r - 50, ang(s * v * 100)); S('text', { x: pp[0], y: pp[1] + 10, 'text-anchor': 'middle', fill: '#fff', 'font-size': 28, 'font-family': MONO, text: v }, g); }
      S('text', { x: cx + 18, y: cy - 30, fill: C.soft, 'font-size': 18, text: 'su' }, g);
      S('text', { x: cx + 18, y: cy + 42, fill: C.soft, 'font-size': 18, text: 'giù' }, g);
      S('text', { x: cx + 30, y: cy + 6, fill: C.soft, 'font-size': 16, text: '×100 ft/min' }, g);
      needle(g, cx, cy, r - 20, ang(ind), 6);
      S('circle', { cx, cy, r: 10, fill: '#2c363d' }, g);
      // grafico
      const X0 = 400, X1 = 970, Yc = 185, K = 140 / 2000, TW = 30;
      S('path', { d: `M${X0},40 V330 M${X0},${Yc} H${X1}`, stroke: C.metal, 'stroke-width': 2, fill: 'none' }, g);
      for (const v of [-2000, -1000, 1000, 2000]) S('text', { x: X0 - 8, y: Yc - v * K + 6, 'text-anchor': 'end', fill: C.soft, 'font-size': 17, text: fint(v) }, g);
      S('text', { x: X0 + 8, y: 34, fill: C.soft, 'font-size': 19, text: 'ft/min, ultimi 30 s' }, g);
      const X = tt => X1 - (t - tt) / TW * (X1 - X0);
      const vis = H.filter(h => t - h[0] <= TW);
      if (vis.length > 1) {
        S('path', { d: vis.map((h, i) => `${i ? 'L' : 'M'}${X(h[0])},${Yc - h[1] * K}`).join(' '), fill: 'none', stroke: C.text, 'stroke-width': 3 }, g);
        S('path', { d: vis.map((h, i) => `${i ? 'L' : 'M'}${X(h[0])},${Yc - h[2] * K}`).join(' '), fill: 'none', stroke: C.cyan, 'stroke-width': 3 }, g);
      }
      S('text', { x: X1, y: 34, 'text-anchor': 'end', fill: C.text, 'font-size': 19, text: '— vera' }, g);
      S('text', { x: X1, y: 58, 'text-anchor': 'end', fill: C.cyan, 'font-size': 19, text: `— indicata (${type === 'vsi' ? 'VSI' : 'IVSI'})` }, g);
      S('text', { x: X0 + 10, y: 356, fill: C.soft, 'font-size': 20, text: `vera ${fint(w)} ft/min, indicata ${fint(ind)} ft/min` }, g);
    }
    const lp = loop(dt => {
      if (!dt) return;
      w += (wc - w) / 1.5 * dt;
      const wms = w / FPM;
      ps += -RG * wms * dt;
      pc += (ps - pc) / TAU * dt;
      wiv += (w - wiv) / 0.4 * dt;
      t += dt;
      const ind = type === 'vsi' ? (pc - ps) / (RG * TAU) * FPM : wiv;
      if (!H.length || t - H[H.length - 1][0] > 0.1) H.push([t, w, ind]);
      while (H.length && t - H[0][0] > 32) H.shift();
      draw();
    });
    el.querySelectorAll('[data-c]').forEach(b => b.addEventListener('click', () => { wc = +b.dataset.c; }));
    tb.forEach(b => b.addEventListener('click', () => { type = b.dataset.t; pressGroup(tb, b); }));
    draw();
    return { enter() { lp.start(); }, leave() { lp.stop(); } };
  };

  /* =========================================================== ANEMOMETRO */
  W.anemometro = el => {
    const svg = el.querySelector('.an-svg');
    const g = S('g', {}, svg);
    const iV = bindRange(el, 'v', draw), iE = bindRange(el, 'e', draw);
    function draw() {
      const v = +iV.value, e = +iE.value, q = 0.5 * 1.225 * v * v / 100;
      const eq = e / q, ev = eq < 1 ? 1 - Math.sqrt(1 - eq) : 1;
      out(el, 'v').textContent = `${v} m/s`; out(el, 'e').textContent = `${fmt(e, 1)} mbar`;
      out(el, 'q').textContent = `${fmt(q, 1)} mbar`;
      out(el, 'eq').textContent = `${fmt(eq * 100, 1)} %`; out(el, 'ev').textContent = eq < 1 ? `${fmt(ev * 100, 1)} %` : 'oltre il 100 %';
      out(el, 'ez').textContent = `${fint(e * 27.3)} ft`;
      g.textContent = '';
      const X0 = 40, W2 = 900, pt = 1013.25 + q;
      S('text', { x: X0, y: 36, fill: C.text, 'font-size': 25, 'font-weight': 700, text: 'Pressione totale = statica + dinamica' }, g);
      S('rect', { x: X0, y: 56, width: W2 * 1013.25 / pt, height: 50, fill: '#4d5a63' }, g);
      S('rect', { x: X0 + W2 * 1013.25 / pt, y: 56, width: W2 * q / pt, height: 50, fill: C.cyan }, g);
      S('text', { x: X0 + 16, y: 90, fill: C.text, 'font-size': 22, text: 'statica 1013 mbar' }, g);
      S('text', { x: X0 + W2, y: 132, 'text-anchor': 'end', fill: C.cyan, 'font-size': 21, text: `dinamica ${fmt(q, 1)} mbar: ${fmt(q / 1013.25 * 100, 1)} % del totale` }, g);
      // lente
      const M = Math.max(20, Math.ceil(q * 1.4 / 10) * 10), K = W2 / M;
      S('text', { x: X0, y: 190, fill: C.text, 'font-size': 25, 'font-weight': 700, text: 'Con la lente: solo la dinamica' }, g);
      S('rect', { x: X0, y: 210, width: q * K, height: 50, fill: C.cyan }, g);
      S('rect', { x: X0 + Math.max(0, q - e) * K, y: 210, width: Math.min(e, q) * K, height: 50, fill: C.red, opacity: 0.8 }, g);
      for (let m = 0; m <= M; m += M / 5) { S('path', { d: `M${X0 + m * K},262 v10`, stroke: C.metal, 'stroke-width': 2 }, g); S('text', { x: X0 + m * K, y: 296, 'text-anchor': 'middle', fill: C.soft, 'font-size': 18, text: fmt(m, 0) }, g); }
      S('text', { x: X0, y: 336, fill: C.red, 'font-size': 22, text: `in rosso l'errore della statica: ${fmt(e, 1)} mbar su ${fmt(q, 1)}` }, g);
    }
    draw();
    return {};
  };

  /* =========================================================== EAS, TAS, MACH */
  W.velocita = el => {
    const svg = el.querySelector('.ve-svg');
    const g = S('g', {}, svg);
    const iE = bindRange(el, 'e', draw), iH = bindRange(el, 'h', draw);
    function draw() {
      const eas = +iE.value, h = +iH.value, { s, T } = isaSigma(h);
      const tas = eas / Math.sqrt(s), rule = eas * (1 + 0.02 * h / 1000), c = Math.sqrt(1.4 * 287.05 * T), M = tas * KT / c;
      out(el, 'e').textContent = `${eas} kt`; out(el, 'h').textContent = `${fint(h)} ft`;
      out(el, 's').textContent = fmt(s, 3); out(el, 't').textContent = `${fint(tas)} kt`; out(el, 'r').textContent = `${fint(rule)} kt`;
      out(el, 'm').textContent = fmt(M, 2);
      g.textContent = '';
      const Y = f => 320 - f / 40000 * 280;
      S('path', { d: 'M90,40 V320', stroke: C.metal, 'stroke-width': 2 }, g);
      for (const f of [0, 10000, 20000, 30000, 40000]) { S('path', { d: `M84,${Y(f)} h12`, stroke: C.metal, 'stroke-width': 2 }, g); S('text', { x: 78, y: Y(f) + 6, 'text-anchor': 'end', fill: C.soft, 'font-size': 17, text: f / 1000 }, g); }
      S('text', { x: 30, y: 26, fill: C.soft, 'font-size': 18, text: 'quota, ×1000 ft' }, g);
      S('path', { d: `M100,${Y(h)} l26,-10 v20 z`, fill: C.amber }, g);
      // densità
      S('rect', { x: 160, y: 40, width: 40, height: 280, fill: '#13212a', stroke: C.metal, 'stroke-width': 2 }, g);
      S('rect', { x: 164, y: 320 - 276 * s, width: 32, height: 276 * s, fill: C.lp }, g);
      S('text', { x: 180, y: 346, 'text-anchor': 'middle', fill: C.lp, 'font-size': 20, text: 'ρ/ρ₀' }, g);
      // barre
      const BX = 260, K = 640 / 650;
      const bar = (y, lab, val, col) => {
        S('text', { x: BX, y: y - 12, fill: C.soft, 'font-size': 23, text: lab }, g);
        S('rect', { x: BX, y, width: val * K, height: 46, rx: 5, fill: col }, g);
        S('text', { x: BX + val * K + 12, y: y + 33, fill: C.text, 'font-size': 26, 'font-family': MONO, text: `${fint(val)} kt` }, g);
      };
      bar(80, 'EAS: ciò che sentono le ali', eas, C.cyan);
      bar(190, 'TAS: velocità vera rispetto all’aria', tas, C.amber);
      S('text', { x: BX, y: 300, fill: C.soft, 'font-size': 22, text: `stessa pressione dinamica: ${fmt(0.5 * 1.225 * Math.pow(eas * KT, 2) / 100, 1)} mbar` }, g);
      S('text', { x: BX, y: 334, fill: C.soft, 'font-size': 22, text: `velocità del suono a questa quota: ${fint(c / KT)} kt` }, g);
    }
    draw();
    return {};
  };

  /* =========================================================== GIROSCOPIO */
  W.giroscopio = el => {
    const svg = el.querySelector('.gy-svg');
    const gs = S('g', {}, svg), g = S('g', {}, svg);
    const pb = [...el.querySelectorAll('[data-p]')], rb = [...el.querySelectorAll('[data-r]')];
    const iN = bindRange(el, 'n', calc);
    let pt = 0, dir = 1, ang = 0;
    const cx = 250, cy = 190, R = 150, A = [-90, 0, 90, 180];
    const aR = arrowHead(svg, C.amber);
    function calc() {
      const n = +iN.value, w = n * 2 * Math.PI / 60, Hh = 8e-4 * w;
      out(el, 'n').textContent = `${fint(n)} giri/min`; out(el, 'H').textContent = `${fmt(Hh, 2)} N·m·s`; out(el, 'O').textContent = `${fmt(deg(0.01 / Hh), 2)} °/s`;
    }
    function spokes() {
      gs.textContent = '';
      S('circle', { cx, cy, r: R, fill: '#1a2933', stroke: C.steel, 'stroke-width': 10 }, gs);
      for (let k = 0; k < 6; k++) { const p = polar(cx, cy, R - 8, ang + k * 60); S('path', { d: `M${cx},${cy} L${p[0]},${p[1]}`, stroke: '#4d5a63', 'stroke-width': 6 }, gs); }
      S('circle', { cx, cy, r: 18, fill: C.steel }, gs);
    }
    function mark(a, col, lab, dy) {
      const p = polar(cx, cy, R, a);
      S('circle', { cx: p[0], cy: p[1], r: 20, fill: '#0c161d', stroke: col, 'stroke-width': 4 }, g);
      S('path', { d: `M${p[0] - 10},${p[1] - 10} L${p[0] + 10},${p[1] + 10} M${p[0] + 10},${p[1] - 10} L${p[0] - 10},${p[1] + 10}`, stroke: col, 'stroke-width': 4 }, g);
      const t = polar(cx, cy, R - 78, a);
      S('text', { x: t[0], y: t[1] + 8 + (dy || 0), 'text-anchor': 'middle', fill: col, 'font-size': 22, 'font-weight': 700, stroke: '#0c161d', 'stroke-width': 5, 'paint-order': 'stroke', text: lab }, g);
    }
    function draw() {
      g.textContent = '';
      const ap = A[pt], ae = ap + 90 * dir;
      const ax1 = polar(cx, cy, R + 30, ae + 90), ax2 = polar(cx, cy, R + 30, ae - 90);
      S('path', { d: `M${ax1[0]},${ax1[1]} L${ax2[0]},${ax2[1]}`, stroke: C.text, 'stroke-width': 3, 'stroke-dasharray': '10 8' }, g);
      const a1 = polar(cx, cy, R - 34, ap + 14 * dir), a2 = polar(cx, cy, R - 34, ae - 14 * dir);
      S('path', { d: `M${a1[0]},${a1[1]} A${R - 34},${R - 34} 0 0 ${dir > 0 ? 1 : 0} ${a2[0]},${a2[1]}`, fill: 'none', stroke: C.amber, 'stroke-width': 5, 'marker-end': aR }, g);
      mark(ap, C.red, 'spingi qui');
      mark(ae, C.green, 'si muove qui');
      S('text', { x: 470, y: 70, fill: C.text, 'font-size': 25, 'font-weight': 700, text: 'Disco visto di fronte' }, g);
      S('text', { x: 470, y: 110, fill: C.red, 'font-size': 22, text: '⊗ rosso: spinta verso lo schermo' }, g);
      S('text', { x: 470, y: 144, fill: C.green, 'font-size': 22, text: '⊗ verde: il bordo che si sposta davvero' }, g);
      S('text', { x: 470, y: 178, fill: C.text, 'font-size': 22, text: 'tratteggio: asse attorno a cui si inclina' }, g);
      S('text', { x: 470, y: 212, fill: C.amber, 'font-size': 22, text: `freccia: 90° avanti, nel verso ${dir > 0 ? 'orario' : 'antiorario'}` }, g);
      S('text', { x: 470, y: 290, fill: C.soft, 'font-size': 21, text: 'Nell’orizzonte e nel girodirezionale è un difetto:' }, g);
      S('text', { x: 470, y: 318, fill: C.soft, 'font-size': 21, text: 'gli attriti fanno derivare l’asse.' }, g);
      S('text', { x: 470, y: 346, fill: C.soft, 'font-size': 21, text: 'Nel virometro è la misura.' }, g);
    }
    const lp = loop(dt => { ang += dir * 260 * dt * (+iN.value / 20000); spokes(); });
    pb.forEach(b => b.addEventListener('click', () => { pt = +b.dataset.p; pressGroup(pb, b); draw(); }));
    rb.forEach(b => b.addEventListener('click', () => { dir = +b.dataset.r; pressGroup(rb, b); draw(); }));
    calc(); spokes(); draw();
    return { enter() { lp.start(); }, leave() { lp.stop(); } };
  };

  /* =========================================================== ORIZZONTE ARTIFICIALE */
  W.orizzonte = el => {
    const svg = el.querySelector('.oz-svg');
    const cA = clipCircle(svg, 190, 190, 150), cW = clipRect(svg, 420, 30, 560, 320);
    const g = S('g', {}, svg);
    const iR = bindRange(el, 'r', draw), iB = bindRange(el, 'b', draw);
    function draw() {
      const r = +iR.value, b = +iB.value;
      out(el, 'r').textContent = `${r}°`; out(el, 'b').textContent = `${b}°`;
      g.textContent = '';
      // strumento
      S('circle', { cx: 190, cy: 190, r: 168, fill: '#2c363d' }, g);
      const c = S('g', { 'clip-path': cA }, g);
      const h = S('g', { transform: `rotate(${-r} 190 190) translate(0 ${b * 5})` }, c);
      S('rect', { x: -110, y: -300, width: 600, height: 490, fill: SKY }, h);
      S('rect', { x: -110, y: 190, width: 600, height: 500, fill: GND }, h);
      S('path', { d: 'M-110,190 H490', stroke: '#fff', 'stroke-width': 4 }, h);
      for (const p of [-20, -15, -10, -5, 5, 10, 15, 20]) {
        const y = 190 - p * 5, w = p % 10 ? 26 : 50;
        S('path', { d: `M${190 - w},${y} H${190 + w}`, stroke: '#fff', 'stroke-width': 3 }, h);
        if (!(p % 10)) S('text', { x: 190 + w + 8, y: y + 7, fill: '#fff', 'font-size': 18, text: Math.abs(p) }, h);
      }
      S('path', { d: 'M190,52 l-12,22 h24 z', fill: '#fff' }, h);
      for (const a of [-60, -30, -20, -10, 0, 10, 20, 30, 60]) { const p1 = polar(190, 190, 150, -90 + a), p2 = polar(190, 190, a % 30 ? 134 : 124, -90 + a); S('path', { d: `M${p1[0]},${p1[1]} L${p2[0]},${p2[1]}`, stroke: '#fff', 'stroke-width': a % 30 ? 3 : 5 }, g); }
      S('path', { d: 'M100,192 H160 L178,212 L190,196 L202,212 L220,192 H280', fill: 'none', stroke: AMB, 'stroke-width': 9, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, g);
      S('text', { x: 190, y: 372, 'text-anchor': 'middle', fill: C.soft, 'font-size': 20, text: 'strumento' }, g);
      // finestrino
      const wv = S('g', { 'clip-path': cW }, g);
      const o = S('g', { transform: `rotate(${-r} 700 210) translate(0 ${b * 8})` }, wv);
      S('rect', { x: 200, y: -500, width: 1000, height: 710, fill: '#8cc4ef' }, o);
      S('rect', { x: 200, y: 210, width: 1000, height: 700, fill: '#6f8f4a' }, o);
      S('path', { d: 'M200,210 L420,210 L470,180 L520,205 L600,160 L690,210 L780,185 L850,210 H1200 V230 H200 Z', fill: '#5d6e7a' }, o);
      S('path', { d: 'M420,350 Q700,250 980,350 V360 H420 Z', fill: '#1b2329' }, wv);
      S('path', { d: 'M560,30 L590,350 M840,30 L810,350', stroke: '#1b2329', 'stroke-width': 16 }, wv);
      S('rect', { x: 420, y: 30, width: 560, height: 320, rx: 10, fill: 'none', stroke: '#2c363d', 'stroke-width': 6 }, g);
      S('text', { x: 700, y: 372, 'text-anchor': 'middle', fill: C.soft, 'font-size': 20, text: 'dal finestrino' }, g);
    }
    draw();
    return {};
  };

  /* =========================================================== ERETTORE */
  W.erettore = el => {
    const svg = el.querySelector('.er-svg');
    const cA = clipCircle(svg, 170, 170, 120);
    const g = S('g', {}, svg);
    const iR = bindRange(el, 'r', draw), iT = bindRange(el, 't', draw), iF = bindRange(el, 'f', draw);
    const curv = deg(450 * KT / 6.371e6) * 60;
    function draw() {
      const r = +iR.value, t = +iT.value, f = +iF.value, e = Math.min(f, r * t / 60);
      out(el, 'r').textContent = `${r} °/min`; out(el, 't').textContent = `${t} s`; out(el, 'f').textContent = `${f}°`;
      g.textContent = '';
      S('circle', { cx: 170, cy: 170, r: 136, fill: '#2c363d' }, g);
      const c = S('g', { 'clip-path': cA }, g);
      const h = S('g', { transform: `rotate(${-e} 170 170)` }, c);
      S('rect', { x: -100, y: -200, width: 540, height: 370, fill: SKY }, h); S('rect', { x: -100, y: 170, width: 540, height: 400, fill: GND }, h);
      S('path', { d: 'M-100,170 H440', stroke: '#fff', 'stroke-width': 4 }, h);
      S('path', { d: 'M90,172 H140 L156,190 L170,176 L184,190 L200,172 H250', fill: 'none', stroke: AMB, 'stroke-width': 8, 'stroke-linejoin': 'round' }, g);
      S('text', { x: 170, y: 336, 'text-anchor': 'middle', fill: e > 2 ? C.red : C.green, 'font-size': 22, 'font-weight': 700, text: `ali livellate, indica ${fmt(e, 1)}°` }, g);
      // scala dei tempi
      const X0 = 380, X1 = 970, L0 = Math.log10(1), L1 = Math.log10(3600);
      const X = s => X0 + (Math.log10(clamp(s, 1, 3600)) - L0) / (L1 - L0) * (X1 - X0);
      S('text', { x: X0, y: 40, fill: C.text, 'font-size': 25, 'font-weight': 700, text: 'Scale dei tempi (scala logaritmica)' }, g);
      S('path', { d: `M${X0},200 H${X1}`, stroke: C.metal, 'stroke-width': 3 }, g);
      for (const [s, lab] of [[1, '1 s'], [10, '10 s'], [60, '1 min'], [600, '10 min'], [3600, '1 h']]) { S('path', { d: `M${X(s)},192 v16`, stroke: C.metal, 'stroke-width': 2 }, g); S('text', { x: X(s), y: 234, 'text-anchor': 'middle', fill: C.soft, 'font-size': 19, text: lab }, g); }
      const mk = (s, y, col, l1) => { S('path', { d: `M${X(s)},${y + 8} V200`, stroke: col, 'stroke-width': 3 }, g); S('circle', { cx: X(s), cy: 200, r: 9, fill: col }, g); S('text', { x: Math.min(X(s), X1 - 10), y, 'text-anchor': X(s) > X1 - 200 ? 'end' : 'middle', fill: col, 'font-size': 21, text: l1 }, g); };
      mk(t, 90, C.amber, `virata: ${t} s`);
      mk(60 / r, 140, C.cyan, `erettore: 1° in ${fmt(60 / r, 0)} s`);
      mk(60 / curv, 290, C.green, `curvatura a 450 kt: 1° in ${fmt(1 / curv, 0)} min`);
      S('text', { x: X0, y: 340, fill: C.soft, 'font-size': 20, text: 'l’erettore deve stare fra la manovra e la curvatura' }, g);
    }
    draw();
    return {};
  };

  /* =========================================================== VIROSBANDOMETRO */
  W.viro = el => {
    const svg = el.querySelector('.vi-svg');
    const g = S('g', {}, svg);
    const iV = bindRange(el, 'v', draw), iF = bindRange(el, 'f', draw), iW = bindRange(el, 'w', draw);
    const aA = arrowHead(svg, C.amber), aC = arrowHead(svg, C.cyan), aG = arrowHead(svg, C.green);
    function draw() {
      const V = +iV.value, f = +iF.value, w = +iW.value, v = V * KT, om = rad(w), fr = deg(Math.atan(v * om / G0));
      const ay = v * om * Math.cos(rad(f)) - G0 * Math.sin(rad(f));
      out(el, 'v').textContent = `${V} kt`; out(el, 'f').textContent = `${f}°`; out(el, 'w').textContent = `${fmt(w, 1)} °/s`;
      out(el, 'fr').textContent = `${fmt(fr, 1)}°`; out(el, 'ru').textContent = `${fmt(V / 10 + 7, 1)}°`;
      const st = Math.abs(ay) < 0.2 ? 'centrata: virata corretta' : ay > 0 ? 'verso l’esterno: derapata' : 'verso l’interno: scivolata';
      out(el, 'b').textContent = st;
      g.textContent = '';
      const cx = 190, cy = 165, r = 140;
      bezel(g, cx, cy, r);
      for (const a of [0, 20]) for (const s of [1, -1]) { const p1 = polar(cx, cy, r - 6, 180 + s * a), p2 = polar(cx, cy, r - 30, 180 + s * a), q1 = polar(cx, cy, r - 6, s * a), q2 = polar(cx, cy, r - 30, s * a); S('path', { d: `M${p1[0]},${p1[1]} L${p2[0]},${p2[1]} M${q1[0]},${q1[1]} L${q2[0]},${q2[1]}`, stroke: '#fff', 'stroke-width': 5 }, g); }
      S('text', { x: cx, y: cy - 70, 'text-anchor': 'middle', fill: C.soft, 'font-size': 19, text: 'tacca: 3 °/s' }, g);
      const tilt = clamp(w / 3 * 20, -40, 40);
      const pl = S('g', { transform: `rotate(${tilt} ${cx} ${cy})` }, g);
      S('path', { d: `M${cx - 100},${cy} H${cx + 100} M${cx},${cy - 24} V${cy + 6} M${cx - 26},${cy + 26} H${cx + 26}`, stroke: '#fff', 'stroke-width': 8, 'stroke-linecap': 'round' }, pl);
      S('circle', { cx, cy, r: 12, fill: '#fff' }, pl);
      // pallina
      const by = cy + 80;
      S('path', { d: `M${cx - 80},${by - 12} Q${cx},${by + 22} ${cx + 80},${by - 12}`, fill: 'none', stroke: '#4d5a63', 'stroke-width': 30, 'stroke-linecap': 'round' }, g);
      S('path', { d: `M${cx - 16},${by - 14} V${by + 26} M${cx + 16},${by - 14} V${by + 26}`, stroke: C.soft, 'stroke-width': 2 }, g);
      const bx = clamp(-ay / G0 * 120, -70, 70), byy = by - 12 + 34 * (1 - Math.pow(bx / 80, 2)) * 0.5 + 0;
      S('circle', { cx: cx + bx, cy: byy, r: 13, fill: '#000', stroke: '#fff', 'stroke-width': 2 }, g);
      // vista da dietro con le forze
      const ox = 660, oy = 170, K = 110;
      const pv = S('g', { transform: `rotate(${f} ${ox} ${oy})` }, g);
      S('path', { d: `M${ox - 170},${oy} H${ox + 170}`, stroke: '#7d909d', 'stroke-width': 10, 'stroke-linecap': 'round' }, pv);
      S('circle', { cx: ox, cy: oy, r: 26, fill: '#7d909d' }, pv);
      S('path', { d: `M${ox},${oy - 26} V${oy - 70}`, stroke: '#7d909d', 'stroke-width': 8 }, pv);
      S('path', { d: `M${ox},${oy + 150} V${oy - 150}`, stroke: C.soft, 'stroke-width': 2, 'stroke-dasharray': '6 6' }, pv);
      const cf = v * om / G0 * K;
      S('path', { d: `M${ox},${oy} V${oy + K}`, stroke: C.amber, 'stroke-width': 5, 'marker-end': aA }, g);
      S('path', { d: `M${ox},${oy} H${ox - cf}`, stroke: C.cyan, 'stroke-width': 5, 'marker-end': aC }, g);
      S('path', { d: `M${ox},${oy} L${ox - cf},${oy + K}`, stroke: C.green, 'stroke-width': 4, 'marker-end': aG }, g);
      S('text', { x: ox + 12, y: oy + K + 6, fill: C.amber, 'font-size': 20, text: 'peso' }, g);
      S('text', { x: ox - cf - 10, y: oy - 14, 'text-anchor': 'end', fill: C.cyan, 'font-size': 20, text: 'centrifuga' }, g);
      S('text', { x: ox - cf, y: oy + K + 30, 'text-anchor': 'middle', fill: C.green, 'font-size': 20, text: 'risultante' }, g);
      S('text', { x: 860, y: 40, 'text-anchor': 'middle', fill: C.soft, 'font-size': 19, text: 'vista da dietro,' }, g);
      S('text', { x: 860, y: 64, 'text-anchor': 'middle', fill: C.soft, 'font-size': 19, text: 'virata a destra' }, g);
      S('text', { x: 40, y: 345, fill: Math.abs(ay) < 0.2 ? C.green : C.amber, 'font-size': 22, 'font-weight': 700, text: Math.abs(ay) < 0.2 ? 'pallina al centro: la risultante è lungo l’asse del velivolo' : 'pedale dalla parte della pallina' }, g);
    }
    el.querySelector('[data-act="coord"]').addEventListener('click', () => {
      const v = +iV.value * KT, om = rad(+iW.value);
      iF.value = Math.round(deg(Math.atan(v * om / G0))); draw();
    });
    draw();
    return {};
  };

  /* =========================================================== GIROBUSSOLA */
  W.girobussola = el => {
    const svg = el.querySelector('.gb-svg');
    const g = S('g', {}, svg);
    const iD = bindRange(el, 'd', draw);
    const DT = 2, N = 900;
    const turns = [[300, 90, 180], [1080, 180, 90]];
    function hTrue(t) {
      let h = 90;
      for (const [t0, a, b] of turns) { const T = Math.abs(b - a) / 3; if (t >= t0 + T) h = b; else if (t > t0) h = a + (b - a) * (t - t0) / T; }
      return h;
    }
    function compErr(t) {
      let e = 1.2 * Math.sin(0.9 * t) + 0.8 * Math.sin(0.37 * t + 1);
      for (const [t0, a, b] of turns) {
        const T = Math.abs(b - a) / 3, s = Math.sign(b - a);
        if (t > t0 && t < t0 + T) e += -16 * s * Math.sin(Math.PI * (t - t0) / T);
        if (t >= t0 + T) { const d = t - t0 - T; e += 12 * s * Math.exp(-d / 40) * Math.sin(2 * Math.PI * d / 25); }
      }
      return e;
    }
    function draw() {
      const dr = +iD.value;
      out(el, 'd').textContent = `${dr} °/h`;
      g.textContent = '';
      const X0 = 80, X1 = 960, Y = h => 320 - (h - 60) / 150 * 280, X = t => X0 + t / (N * DT) * (X1 - X0);
      S('path', { d: `M${X0},40 V320 H${X1}`, fill: 'none', stroke: C.metal, 'stroke-width': 2 }, g);
      for (const h of [90, 120, 150, 180]) { S('path', { d: `M${X0 - 6},${Y(h)} h6`, stroke: C.metal }, g); S('text', { x: X0 - 10, y: Y(h) + 6, 'text-anchor': 'end', fill: C.soft, 'font-size': 18, text: String(h).padStart(3, '0') }, g); }
      for (let m = 0; m <= 30; m += 5) S('text', { x: X(m * 60), y: 346, 'text-anchor': 'middle', fill: C.soft, 'font-size': 18, text: `${m} min` }, g);
      let pT = '', pC = '', pG = '', pB = '', gb = hTrue(0) + compErr(0), prev = hTrue(0);
      for (let i = 0; i <= N; i++) {
        const t = i * DT, h = hTrue(t), c = h + compErr(t), gy = h + dr * t / 3600;
        const rate = (h - prev) / DT + dr / 3600; prev = h;
        if (i) gb += (rate + (c - gb) / 180) * DT;
        const L = i ? 'L' : 'M';
        pT += `${L}${X(t)},${Y(h)} `; pC += `${L}${X(t)},${Y(c)} `; pG += `${L}${X(t)},${Y(gy)} `; pB += `${L}${X(t)},${Y(gb)} `;
      }
      S('path', { d: pC, fill: 'none', stroke: C.amber, 'stroke-width': 2 }, g);
      S('path', { d: pG, fill: 'none', stroke: C.cyan, 'stroke-width': 3 }, g);
      S('path', { d: pB, fill: 'none', stroke: C.green, 'stroke-width': 4 }, g);
      S('path', { d: pT, fill: 'none', stroke: C.text, 'stroke-width': 2, 'stroke-dasharray': '7 6' }, g);
      const lg = [['- - rotta vera', C.text], ['— bussola', C.amber], ['— girodirezionale', C.cyan], ['— girobussola', C.green]];
      lg.forEach(([t, c], i) => S('text', { x: 700, y: 150 + i * 28, fill: c, 'font-size': 21, text: t }, g));
      S('text', { x: X0 + 10, y: 30, fill: C.soft, 'font-size': 19, text: 'prua indicata [°]' }, g);
    }
    draw();
    return {};
  };
})();
