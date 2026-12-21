/* ==========================================================================
   Interattivi delle slide sull'impianto ossigeno.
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

  const MM = 133.322, PSI = 6894.757;

  /* =========================================================== MENO DELTA P CON LA MASCHERA */
  W.arricchire = el => {
    const svg = el.querySelector('.ar-svg');
    const ih = bindRange(el, 'h', draw);
    const g = S('g', {}, svg);
    function draw() {
      const h = +ih.value; out(el, 'h').textContent = ftTxt(h);
      const pe = isaP(h * FT), p8 = isaP(8000 * FT), p20 = isaP(20000 * FT);
      const d8 = (p8 - pe) / PSI, d20 = (p20 - pe) / PSI;
      out(el, 'd8').textContent = `${fmt(d8, 2)} psi`; out(el, 'd20').textContent = `${fmt(d20, 2)} psi, ${fmt(d20 / d8 * 100, 0)} %`;
      g.textContent = '';
      const K = 22, base = 320;
      const bar = (x, label, p, c) => {
        S('rect', { x, y: base - p / PSI * K, width: 150, height: p / PSI * K, fill: c, opacity: 0.85, rx: 4 }, g);
        S('text', { x: x + 75, y: base + 32, 'text-anchor': 'middle', fill: C.soft, 'font-size': 21, text: label }, g);
        S('text', { x: x + 75, y: base - p / PSI * K - 12, 'text-anchor': 'middle', fill: C.text, 'font-size': 22, 'font-family': 'JetBrains Mono, monospace', text: `${fmt(p / PSI, 2)} psi` }, g);
      };
      S('path', { d: `M40,${base} H960`, stroke: C.metal, 'stroke-width': 2 }, g);
      bar(80, 'fuori', pe, C.dim);
      bar(330, 'cabina 20 000 ft', p20, C.amber);
      bar(580, 'cabina 8000 ft', p8, C.cyan);
      for (const [x, p, c] of [[405, p20, C.amber], [655, p8, C.cyan]]) {
        S('path', { d: `M${x + 100},${base - pe / PSI * K} V${base - p / PSI * K}`, stroke: c, 'stroke-width': 4 }, g);
        S('path', { d: `M${x + 88},${base - pe / PSI * K} H${x + 112}`, stroke: c, 'stroke-width': 3, 'stroke-dasharray': '4 4' }, g);
      }
      S('text', { x: 820, y: 120, fill: C.cyan, 'font-size': 22, 'font-weight': 700, text: `Δp ${fmt(d8, 1)} psi` }, g);
      S('text', { x: 820, y: 200, fill: C.amber, 'font-size': 22, 'font-weight': 700, text: `Δp ${fmt(d20, 1)} psi` }, g);
    }
    draw();
    return {};
  };

  /* =========================================================== OSSIGENO NEGLI ALVEOLI */
  W.alveolare = el => {
    const svg = el.querySelector('.al-svg');
    const ih = bindRange(el, 'h', draw);
    const g = S('g', {}, svg);
    const pA = (F, p) => F * (p - 47) - 40 / 0.8;
    const SL = pA(0.21, 760);
    const X0 = 100, X1 = 960, Y0 = 380, Y1 = 30, HM = 45000, PM = 700;
    const X = h => X0 + h / HM * (X1 - X0), Y = p => Y0 - clamp(p, 0, PM) / PM * (Y0 - Y1);
    const pAt = h => isaP(h * FT) / MM;
    function draw() {
      const h = +ih.value; out(el, 'h').textContent = ftTxt(h);
      const p = pAt(h), a = pA(0.21, p), o = pA(1, p), F = (SL + 50) / (p - 47);
      out(el, 'air').textContent = a > 0 ? `${fmt(a, 0)} mmHg` : 'nulla';
      out(el, 'o2').textContent = o > 0 ? `${fmt(o, 0)} mmHg` : 'nulla';
      out(el, 'F').textContent = F <= 1.005 ? `${fmt(Math.min(F, 1) * 100, 0)} %` : 'oltre il 100 %';
      g.textContent = '';
      S('path', { d: `M${X0},${Y1} V${Y0} H${X1}`, fill: 'none', stroke: C.metal, 'stroke-width': 2 }, g);
      for (const t of [0, 10000, 20000, 30000, 40000]) S('text', { x: X(t), y: Y0 + 28, 'text-anchor': 'middle', fill: C.soft, 'font-size': 18, text: t ? `${t / 1000}k ft` : '0' }, g);
      for (const t of [100, 300, 500, 700]) S('text', { x: X0 - 10, y: Y(t) + 6, 'text-anchor': 'end', fill: C.soft, 'font-size': 18, text: t }, g);
      S('text', { x: X0 + 8, y: Y1 + 4, fill: C.soft, 'font-size': 19, text: 'ossigeno negli alveoli [mmHg]' }, g);
      S('path', { d: `M${X0},${Y(SL)} H${X1}`, stroke: C.green, 'stroke-width': 2, 'stroke-dasharray': '10 8' }, g);
      S('text', { x: X1, y: Y(SL) - 10, 'text-anchor': 'end', fill: C.green, 'font-size': 19, text: `come a terra con l'aria: ${fmt(SL, 0)} mmHg` }, g);
      const ca = [], co = [];
      for (let i = 0; i <= 90; i++) { const hh = HM * i / 90, pp = pAt(hh); ca.push(`${i ? 'L' : 'M'}${X(hh)},${Y(pA(0.21, pp))}`); co.push(`${i ? 'L' : 'M'}${X(hh)},${Y(pA(1, pp))}`); }
      S('path', { d: ca.join(' '), fill: 'none', stroke: C.cyan, 'stroke-width': 4 }, g);
      S('path', { d: co.join(' '), fill: 'none', stroke: C.amber, 'stroke-width': 4 }, g);
      S('text', { x: X(1500), y: Y(pA(0.21, pAt(1500))) - 14, fill: C.cyan, 'font-size': 20, text: 'aria' }, g);
      S('text', { x: X(4000), y: Y(pA(1, pAt(4000))) + 30, fill: C.amber, 'font-size': 20, text: 'ossigeno puro' }, g);
      S('path', { d: `M${X(33000)},${Y0} V${Y1 + 30}`, stroke: C.red, 'stroke-width': 2, 'stroke-dasharray': '6 6' }, g);
      S('text', { x: X(33000) + 8, y: Y1 + 46, fill: C.red, 'font-size': 19, text: '33 000 ft' }, g);
      S('path', { d: `M${X(h)},${Y0} V${Y1 + 60}`, stroke: C.text, 'stroke-width': 2 }, g);
      S('circle', { cx: X(h), cy: Y(a), r: 8, fill: C.cyan }, g);
      S('circle', { cx: X(h), cy: Y(o), r: 8, fill: C.amber }, g);
    }
    draw();
    return {};
  };

  /* =========================================================== RISERVA IN BOMBOLE */
  W.riserva = el => {
    const svg = el.querySelector('.rs-svg');
    const iN = bindRange(el, 'n', draw), iq = bindRange(el, 'q', draw), it = bindRange(el, 't', draw), ip = bindRange(el, 'pb', draw);
    const g = S('g', {}, svg);
    function draw() {
      const n = +iN.value, q = +iq.value, t = +it.value, pb = +ip.value;
      out(el, 'n').textContent = String(n); out(el, 'q').textContent = `${fmt(q, q % 1 ? 1 : 0)} L/min`; out(el, 't').textContent = `${t} min`; out(el, 'pb').textContent = `${pb} atm`;
      const V = n * q * t, m = V / 1000 * 32 / 24.06, Vb = V / pb;
      out(el, 'V').textContent = `${fint(V)} L`; out(el, 'm').textContent = `${fmt(m, 1)} kg`; out(el, 'Vb').textContent = `${fmt(Vb, 1)} L`;
      g.textContent = '';
      // cubo del volume a pressione ambiente e bombole
      const side = Math.cbrt(V / 1000) * 120;
      S('rect', { x: 60, y: 260 - side, width: side, height: side, fill: C.cyan, opacity: 0.25, stroke: C.cyan, 'stroke-width': 3 }, g);
      S('text', { x: 60, y: 290, fill: C.cyan, 'font-size': 20, text: `${fmt(V / 1000, 1)} m³ a 1 atm` }, g);
      const nb = Math.ceil(Vb / 50);
      for (let i = 0; i < Math.min(nb, 10); i++) {
        const x = 460 + i * 50;
        S('rect', { x, y: 110, width: 38, height: 150, rx: 16, fill: C.green, opacity: 0.85 }, g);
        S('rect', { x: x + 13, y: 98, width: 12, height: 14, fill: C.metal }, g);
      }
      S('text', { x: 460, y: 290, fill: C.green, 'font-size': 20, text: `${nb} bombole da 50 L a ${pb} atm${nb > 10 ? ' (disegnate 10)' : ''}` }, g);
      S('text', { x: 460, y: 70, fill: C.soft, 'font-size': 19, text: 'bombole verdi, Aviator\'s Breathing Oxygen' }, g);
    }
    draw();
    return {};
  };

  /* =========================================================== GENERATORE CHIMICO */
  W.chimico = el => {
    const svg = el.querySelector('.ch-svg');
    const ik = bindRange(el, 'k', draw), it = bindRange(el, 't', draw), iq = bindRange(el, 'q', draw);
    const bP = el.querySelector('[data-act="pull"]');
    const g = S('g', {}, svg);
    let run = 0, on = false;
    const anim = loop(dt => { if (!on) return; run = Math.min(1, run + dt / 6); draw(); if (run >= 1) on = false; });
    function draw() {
      const k = +ik.value, t = +it.value, q = +iq.value;
      out(el, 'k').textContent = String(k); out(el, 't').textContent = `${t} min`; out(el, 'q').textContent = `${fmt(q, q % 1 ? 1 : 0)} L/min`;
      const V = k * q * t, nO = V / 24.06, nC = nO * 2 / 3, mg = nC * 106.44;
      out(el, 'V').textContent = `${fint(V)} L, ${fmt(nO, 2)} mol`; out(el, 'g').textContent = `${fmt(nC, 2)} mol, ${fint(mg)} g`;
      g.textContent = '';
      // candela
      S('rect', { x: 60, y: 60, width: 300, height: 90, rx: 20, fill: '#13212a', stroke: C.metal, 'stroke-width': 4 }, g);
      S('rect', { x: 64, y: 64, width: 292 * (1 - run), height: 82, rx: 16, fill: C.amber, opacity: 0.55 }, g);
      if (run > 0 && run < 1) S('rect', { x: 64 + 292 * (1 - run) - 10, y: 64, width: 14, height: 82, fill: C.red }, g);
      S('text', { x: 210, y: 118, 'text-anchor': 'middle', fill: C.text, 'font-size': 22, 'font-weight': 700, text: run >= 1 ? 'esaurita' : `NaClO₃ ${fint(mg)} g` }, g);
      S('text', { x: 60, y: 40, fill: C.soft, 'font-size': 19, text: run > 0 && run < 1 ? 'reazione in corso: non si spegne più' : 'candela al clorato di sodio' }, g);
      // maschere
      for (let i = 0; i < k; i++) {
        const x = 480 + i * 100;
        S('path', { d: `M360,105 C420,105 ${x - 20},120 ${x},200`, fill: 'none', stroke: C.soft, 'stroke-width': 3 }, g);
        S('path', { d: `M${x - 30},200 H${x + 30} L${x + 22},250 C${x + 16},266 ${x - 16},266 ${x - 22},250 Z`, fill: '#ffd84a', stroke: '#b8901a', 'stroke-width': 3 }, g);
        if (run > 0 && run < 1) S('circle', { cx: x, cy: 285 + 10 * Math.sin(run * 60 + i), r: 6, fill: C.green }, g);
      }
      S('text', { x: 480, y: 320, fill: C.green, 'font-size': 20, text: `${k} maschere da ${fmt(q, q % 1 ? 1 : 0)} L/min per ${t} minuti` }, g);
    }
    bP.addEventListener('click', () => { run = 0.001; on = true; });
    draw();
    return { enter() { anim.start(); }, leave() { anim.stop(); on = false; run = 0; draw(); } };
  };
})();
