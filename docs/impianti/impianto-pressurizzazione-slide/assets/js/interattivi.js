/* ==========================================================================
   Interattivi delle slide su pressurizzazione e condizionamento.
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

  /* =========================================================== OSSIGENO E QUOTA */
  W.ossigeno = el => {
    const svg = el.querySelector('.ox-svg');
    const ih = bindRange(el, 'h', draw);
    const g = S('g', {}, svg);
    const X0 = 100, X1 = 960, Y0 = 380, Y1 = 40, HM = 45000, PM = 170;
    const X = h => X0 + h / HM * (X1 - X0), Y = p => Y0 - p / PM * (Y0 - Y1);
    const pO2 = hft => 0.2 * isaP(hft * FT) / 133.322;
    function draw() {
      const h = +ih.value, p = isaP(h * FT), po = pO2(h);
      out(el, 'h').textContent = ftTxt(h);
      out(el, 'p').textContent = `${fmt(p / 100, 0)} hPa, ${fmt(p / 133.322, 0)} mmHg`;
      out(el, 'po').textContent = `${fmt(po, 0)} mmHg`;
      g.textContent = '';
      // zone
      S('rect', { x: X(10000), y: Y1, width: X(15000) - X(10000), height: Y0 - Y1, fill: C.amber, opacity: 0.08 }, g);
      S('rect', { x: X(15000), y: Y1, width: X(20000) - X(15000), height: Y0 - Y1, fill: C.red, opacity: 0.1 }, g);
      S('rect', { x: X(20000), y: Y1, width: X1 - X(20000), height: Y0 - Y1, fill: C.red, opacity: 0.2 }, g);
      S('path', { d: `M${X0},${Y1} V${Y0} H${X1}`, fill: 'none', stroke: C.metal, 'stroke-width': 2 }, g);
      for (const t of [0, 10000, 20000, 30000, 40000]) S('text', { x: X(t), y: Y0 + 28, 'text-anchor': 'middle', fill: C.soft, 'font-size': 18, text: t ? `${t / 1000}k ft` : '0' }, g);
      for (const t of [40, 80, 120, 160]) S('text', { x: X0 - 10, y: Y(t) + 6, 'text-anchor': 'end', fill: C.soft, 'font-size': 18, text: t }, g);
      S('text', { x: X0 + 8, y: Y1 - 10, fill: C.soft, 'font-size': 19, text: 'ossigeno [mmHg]' }, g);
      S('path', { d: `M${X0},${Y(80)} H${X1}`, stroke: C.amber, 'stroke-width': 2.5, 'stroke-dasharray': '10 8' }, g);
      S('text', { x: X1, y: Y(80) - 10, 'text-anchor': 'end', fill: C.amber, 'font-size': 19, text: 'soglia di circa 80 mmHg' }, g);
      const pts = []; for (let i = 0; i <= 90; i++) { const hh = HM * i / 90; pts.push(`${i ? 'L' : 'M'}${X(hh)},${Y(pO2(hh))}`); }
      S('path', { d: pts.join(' '), fill: 'none', stroke: C.cyan, 'stroke-width': 4 }, g);
      S('path', { d: `M${X(8000)},${Y0} V${Y0 - 14}`, stroke: C.green, 'stroke-width': 4 }, g);
      S('text', { x: X(8000), y: Y0 - 22, 'text-anchor': 'middle', fill: C.green, 'font-size': 18, text: 'cabina' }, g);
      S('text', { x: X(12500), y: Y1 + 26, 'text-anchor': 'middle', fill: C.amber, 'font-size': 18, text: 'attenzione' }, g);
      S('text', { x: X(17500), y: Y1 + 26, 'text-anchor': 'middle', fill: C.red, 'font-size': 18, text: 'ipossia' }, g);
      S('text', { x: X(32000), y: Y1 + 26, 'text-anchor': 'middle', fill: C.red, 'font-size': 18, text: 'perdita di conoscenza' }, g);
      S('path', { d: `M${X(h)},${Y0} V${Y(po)}`, stroke: C.text, 'stroke-width': 2, 'stroke-dasharray': '4 6' }, g);
      S('circle', { cx: X(h), cy: Y(po), r: 10, fill: po >= 80 ? C.green : C.red, stroke: '#0c161d', 'stroke-width': 3 }, g);
      S('text', { x: clamp(X(h) + 16, X0, X1 - 120), y: Y(po) - 16, fill: C.text, 'font-size': 22, 'font-weight': 700, text: `${fmt(po, 0)} mmHg` }, g);
    }
    draw();
    return {};
  };

  /* =========================================================== VALVOLE DELLA CABINA */
  W.valvole = el => {
    const svg = el.querySelector('.vc-svg');
    const scB = Array.from(el.querySelectorAll('[data-sc]'));
    const msg = el.closest('.slide').querySelector('.vc-msg');
    const aH = arrowHead(svg, C.hp), aL = arrowHead(svg, C.lp);
    const g = S('g', {}, svg);
    let sc = 'ok', off = 0, cab = 8000;
    const anim = loop(dt => {
      off = (off + dt * 45) % 26; g.querySelectorAll('.fl').forEach(p => p.setAttribute('stroke-dashoffset', String(-off)));
      if (sc === 'fail' && cab < 14000) { cab += dt * 600; draw(); }
    });
    const M = {
      ok: 'Crociera: l\'aria entra dal condizionamento, la valvola di efflusso è socchiusa e regola lo scarico. Le valvole di sicurezza restano chiuse.',
      fail: 'Avaria dell\'alimentazione: la valvola di non ritorno impedisce alla cabina di sfogarsi dal condotto d\'ingresso, la valvola di efflusso si chiude del tutto. La cabina diventa un recipiente che perde lentamente: il tempo guadagnato è quello della discesa d\'emergenza.',
      over: 'La valvola di efflusso resta chiusa e Δp cresce oltre il massimo: la valvola di sicurezza si apre e scarica, prima che la struttura si sovraccarichi.',
      neg: 'Una discesa mal regolata porta la pressione esterna sopra quella interna: si apre la valvola anti-vuoto e l\'aria entra. La fusoliera è fatta per essere gonfiata, non schiacciata.'
    };
    function draw() {
      g.textContent = '';
      const inflow = sc !== 'fail', outflow = sc === 'ok', safety = sc === 'over', neg = sc === 'neg';
      S('rect', { x: 80, y: 120, width: 840, height: 220, rx: 110, fill: '#13212a', stroke: C.metal, 'stroke-width': 5 }, g);
      // ingresso con non ritorno
      flowPath(g, 'M40,40 H240 V120', inflow ? C.hp : C.dim, 10, inflow);
      S('path', { d: 'M226,70 L240,90 L254,70 Z M226,94 H254', fill: inflow ? C.green : C.amber, stroke: inflow ? C.green : C.amber, 'stroke-width': 3 }, g);
      S('text', { x: 270, y: 84, fill: inflow ? C.soft : C.amber, 'font-size': 19, text: inflow ? 'non ritorno: aperta' : 'non ritorno: chiusa' }, g);
      S('text', { x: 40, y: 26, fill: C.soft, 'font-size': 19, text: 'dal condizionamento' }, g);
      // efflusso
      valve(g, 760, 340, outflow, true, outflow ? C.green : C.amber);
      if (outflow) { S('path', { class: 'fl', d: 'M760,362 V430 H900', stroke: C.lp, 'stroke-width': 8, fill: 'none', 'stroke-dasharray': '10 14' }, g); }
      S('text', { x: 790, y: 330, fill: C.soft, 'font-size': 19, text: outflow ? 'efflusso: socchiusa' : 'efflusso: chiusa' }, g);
      // sicurezza
      valve(g, 640, 120, safety, true, safety ? C.amber : C.text);
      S('text', { x: 666, y: 100, fill: safety ? C.amber : C.soft, 'font-size': 19, text: 'sicurezza' }, g);
      if (safety) S('path', { d: 'M640,96 V40', stroke: C.hp, 'stroke-width': 6, 'marker-end': aH }, g);
      // anti-vuoto
      valve(g, 330, 340, neg, true, neg ? C.amber : C.text);
      S('text', { x: 356, y: 380, fill: neg ? C.amber : C.soft, 'font-size': 19, text: 'anti-vuoto' }, g);
      if (neg) S('path', { d: 'M330,430 V366', stroke: C.lp, 'stroke-width': 6, 'marker-end': aL }, g);
      // letture
      const dp = sc === 'ok' ? '7,7 psi' : sc === 'over' ? 'oltre il massimo' : sc === 'neg' ? 'negativa' : '7,7 psi in calo';
      const hc = sc === 'fail' ? cab : 8000;
      S('text', { x: 500, y: 214, 'text-anchor': 'middle', fill: C.soft, 'font-size': 22, text: 'Δp' }, g);
      S('text', { x: 500, y: 250, 'text-anchor': 'middle', fill: sc === 'ok' ? C.green : C.amber, 'font-size': 32, 'font-weight': 700, text: dp }, g);
      S('text', { x: 500, y: 300, 'text-anchor': 'middle', fill: C.soft, 'font-size': 22, text: `quota cabina ${ftTxt(Math.round(hc / 100) * 100)}` }, g);
      const warn = hc > 10000;
      S('rect', { x: 840, y: 20, width: 140, height: 44, rx: 6, fill: warn ? '#d62f22' : '#24161a', stroke: warn ? C.red : '#3a2226', 'stroke-width': 3 }, g);
      S('text', { x: 910, y: 50, 'text-anchor': 'middle', fill: warn ? '#fff' : '#5a2a2a', 'font-size': 20, 'font-weight': 700, 'font-family': 'JetBrains Mono, monospace', text: 'CAB ALT' }, g);
      msg.textContent = M[sc];
    }
    scB.forEach(b => b.addEventListener('click', () => { sc = b.dataset.sc; cab = 8000; pressGroup(scB, b); draw(); }));
    draw();
    return { enter() { anim.start(); }, leave() { anim.stop(); } };
  };

  /* =========================================================== DIAGRAMMA DI PRESSURIZZAZIONE */
  W.diagramma = el => {
    const svg = el.querySelector('.dg-svg');
    const idp = bindRange(el, 'dp', draw), ih = bindRange(el, 'h', draw);
    const g = S('g', {}, svg);
    const X0 = 100, X1 = 960, Y0 = 410, Y1 = 30, HM = 45000, PMX = 110;
    const X = h => X0 + h / HM * (X1 - X0), Y = p => Y0 - p / PMX * (Y0 - Y1);
    const P8 = isaP(8000 * FT), P0 = 101325;
    function draw() {
      const dp = +idp.value * 6894.757, h = +ih.value;
      out(el, 'dp').textContent = `${fmt(+idp.value, 1)} psi`; out(el, 'h').textContent = ftTxt(h);
      const pc = hh => { const pe = isaP(hh * FT); return Math.min(pe + dp, Math.max(pe, P8)); };
      const pe = isaP(h * FT), pcab = pc(h), hc = isaH(pcab) / FT;
      out(el, 'hc').textContent = ftTxt(Math.round(hc / 100) * 100);
      out(el, 'hm').textContent = ftTxt(Math.round(isaH(P8 - dp) / FT / 100) * 100);
      g.textContent = '';
      const c1 = [], c2 = [], band = [];
      for (let i = 0; i <= 90; i++) { const hh = HM * i / 90, p1 = isaP(hh * FT); c1.push(`${i ? 'L' : 'M'}${X(hh)},${Y(p1 / 1000)}`); c2.push(`${i ? 'L' : 'M'}${X(hh)},${Y(Math.min(p1 + dp, PMX * 1000) / 1000)}`); }
      let bd = ''; for (let i = 0; i <= 90; i++) { const hh = HM * i / 90; bd += `${i ? 'L' : 'M'}${X(hh)},${Y(Math.min(isaP(hh * FT) + dp, P0) / 1000)} `; }
      for (let i = 90; i >= 0; i--) { const hh = HM * i / 90; bd += `L${X(hh)},${Y(isaP(hh * FT) / 1000)} `; }
      S('path', { d: bd + 'Z', fill: C.green, opacity: 0.12 }, g);
      S('path', { d: `M${X0},${Y1} V${Y0} H${X1}`, fill: 'none', stroke: C.metal, 'stroke-width': 2 }, g);
      for (const t of [0, 10000, 20000, 30000, 40000]) S('text', { x: X(t), y: Y0 + 28, 'text-anchor': 'middle', fill: C.soft, 'font-size': 18, text: t ? `${t / 1000}k ft` : '0' }, g);
      for (const t of [20, 40, 60, 80, 100]) S('text', { x: X0 - 10, y: Y(t) + 6, 'text-anchor': 'end', fill: C.soft, 'font-size': 18, text: t }, g);
      S('text', { x: X0 + 8, y: Y1 + 4, fill: C.soft, 'font-size': 19, text: 'pressione [kPa]' }, g);
      S('path', { d: c1.join(' '), fill: 'none', stroke: C.cyan, 'stroke-width': 3.5 }, g);
      S('path', { d: c2.join(' '), fill: 'none', stroke: C.amber, 'stroke-width': 3.5 }, g);
      S('text', { x: X(20000), y: Y(isaP(20000 * FT) / 1000) + 36, fill: C.cyan, 'font-size': 20, text: 'curva 1: esterna' }, g);
      S('text', { x: X(25000), y: Y((isaP(25000 * FT) + dp) / 1000) - 16, 'text-anchor': 'middle', fill: C.amber, 'font-size': 20, text: 'curva 2' }, g);
      // programma di cabina
      const cp = []; for (let i = 0; i <= 90; i++) { const hh = HM * i / 90; cp.push(`${i ? 'L' : 'M'}${X(hh)},${Y(pc(hh) / 1000)}`); }
      S('path', { d: cp.join(' '), fill: 'none', stroke: C.green, 'stroke-width': 3, 'stroke-dasharray': '10 8' }, g);
      S('path', { d: `M${X(h)},${Y(pe / 1000)} V${Y(pcab / 1000)}`, stroke: C.text, 'stroke-width': 3 }, g);
      S('circle', { cx: X(h), cy: Y(pe / 1000), r: 8, fill: C.cyan }, g);
      S('circle', { cx: X(h), cy: Y(pcab / 1000), r: 9, fill: C.green, stroke: '#0c161d', 'stroke-width': 3 }, g);
      const lx = clamp(X(h) + 14, X0, X1 - 230);
      S('text', { x: lx, y: Y(pcab / 1000) - 12, fill: C.green, 'font-size': 21, 'font-weight': 700, text: `cabina ${fmt(pcab / 1000, 1)} kPa` }, g);
      S('text', { x: lx, y: Y(pe / 1000) + 30, fill: C.cyan, 'font-size': 21, text: `fuori ${fmt(pe / 1000, 1)} kPa` }, g);
    }
    draw();
    return {};
  };

  /* =========================================================== TENSIONI NELLA FUSOLIERA */
  W.fusoliera = el => {
    const svg = el.querySelector('.fu-svg');
    const ir = bindRange(el, 'r', draw), it = bindRange(el, 't', draw), idp = bindRange(el, 'dp', draw);
    const aP = arrowHead(svg, C.hp), aS = arrowHead(svg, C.amber);
    const g = S('g', {}, svg);
    function draw() {
      const r = +ir.value, t = +it.value, dp = +idp.value;
      out(el, 'r').textContent = `${fmt(r, 2)} m`; out(el, 't').textContent = `${fmt(t, 1)} mm`; out(el, 'dp').textContent = `${dp} kPa`;
      const sc = dp * 1e3 * r / (t * 1e-3) / 1e6, sl = sc / 2;
      out(el, 'sc').textContent = `${fmt(sc, 1)} MPa`; out(el, 'sl').textContent = `${fmt(sl, 1)} MPa`;
      g.textContent = '';
      const R = 60 + r * 30, cx = 220, cy = 200;
      S('circle', { cx, cy, r: R, fill: C.hp, opacity: 0.12, stroke: C.metal, 'stroke-width': 3 + t * 2 }, g);
      for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; S('path', { d: `M${cx + 0.45 * R * Math.cos(a)},${cy + 0.45 * R * Math.sin(a)} L${cx + 0.85 * R * Math.cos(a)},${cy + 0.85 * R * Math.sin(a)}`, stroke: C.hp, 'stroke-width': 4, 'marker-end': aP }, g); }
      S('path', { d: `M${cx - 50},${cy - R - 12} L${cx + 50},${cy - R - 12}`, stroke: C.amber, 'stroke-width': 6, 'marker-end': aS, 'marker-start': aS }, g);
      S('text', { x: cx, y: cy - R - 26, 'text-anchor': 'middle', fill: C.amber, 'font-size': 22, 'font-weight': 700, text: `σc = ${fmt(sc, 1)} MPa` }, g);
      S('text', { x: cx, y: 392, 'text-anchor': 'middle', fill: C.soft, 'font-size': 19, text: 'sezione' }, g);
      // vista laterale
      const x0 = 480, x1 = 960, h2 = clamp(R, 60, 165);
      S('rect', { x: x0, y: cy - h2, width: x1 - x0, height: 2 * h2, rx: 12, fill: C.hp, opacity: 0.12, stroke: C.metal, 'stroke-width': 3 + t * 2 }, g);
      S('path', { d: `M${x0 + 140},${cy} H${x0 + 340}`, stroke: C.amber, 'stroke-width': 6, 'marker-end': aS, 'marker-start': aS }, g);
      S('text', { x: (x0 + x1) / 2, y: cy - 16, 'text-anchor': 'middle', fill: C.amber, 'font-size': 22, 'font-weight': 700, text: `σl = ${fmt(sl, 1)} MPa` }, g);
      S('text', { x: (x0 + x1) / 2, y: 392, 'text-anchor': 'middle', fill: C.soft, 'font-size': 19, text: `vista laterale, r/t = ${fint(r / (t / 1000))}` }, g);
    }
    draw();
    return {};
  };

  /* =========================================================== MISSIONE */
  W.missione = el => {
    const svg = el.querySelector('.mi-svg');
    const ih = bindRange(el, 'h', draw), ic = bindRange(el, 'c', draw), iv = bindRange(el, 'v', draw);
    const msg = el.closest('.slide').querySelector('.mi-msg');
    const g = S('g', {}, svg);
    function draw() {
      const h = +ih.value, c = +ic.value, v = +iv.value;
      out(el, 'h').textContent = ftTxt(h); out(el, 'c').textContent = ftTxt(c); out(el, 'v').textContent = `${fint(v)} ft/min`;
      const ta = h / v, tc = c / 250, td = Math.max(ta, tc);
      out(el, 'ta').textContent = `${fmt(ta, 1)} min`; out(el, 'tc').textContent = `${fmt(tc, 1)} min`;
      const tcl = h / 2500, tcr = 30, T = tcl + tcr + td;
      const X0 = 90, X1 = 960, Y0 = 380, Y1 = 40;
      const X = t => X0 + t / (T * 1.04) * (X1 - X0), Y = a => Y0 - a / 46000 * (Y0 - Y1);
      g.textContent = '';
      S('path', { d: `M${X0},${Y1} V${Y0} H${X1}`, fill: 'none', stroke: C.metal, 'stroke-width': 2 }, g);
      for (const a of [0, 10000, 20000, 30000, 40000]) S('text', { x: X0 - 10, y: Y(a) + 6, 'text-anchor': 'end', fill: C.soft, 'font-size': 17, text: a ? `${a / 1000}k` : '0' }, g);
      S('text', { x: X1, y: Y0 + 28, 'text-anchor': 'end', fill: C.soft, 'font-size': 18, text: 'tempo [min]' }, g);
      const tEnd = T, tA = tEnd - ta, tC = tEnd - tc;
      S('path', { d: `M${X(0)},${Y(0)} L${X(tcl)},${Y(h)} H${X(tA)} L${X(tEnd)},${Y(0)}`, fill: 'none', stroke: C.cyan, 'stroke-width': 4 }, g);
      S('path', { d: `M${X(0)},${Y(0)} L${X(tcl)},${Y(c)} H${X(tC)} L${X(tEnd)},${Y(0)}`, fill: 'none', stroke: C.green, 'stroke-width': 4 }, g);
      S('text', { x: X(tcl) + 10, y: Y(h) - 12, fill: C.cyan, 'font-size': 20, text: 'velivolo' }, g);
      S('text', { x: X(tcl) + 10, y: Y(c) - 12, fill: C.green, 'font-size': 20, text: 'cabina' }, g);
      // inizio delle discese
      S('path', { d: `M${X(tA)},${Y(h)} V${Y0}`, stroke: C.cyan, 'stroke-width': 1.5, 'stroke-dasharray': '5 6' }, g);
      S('path', { d: `M${X(tC)},${Y(c)} V${Y0}`, stroke: C.green, 'stroke-width': 1.5, 'stroke-dasharray': '5 6' }, g);
      S('text', { x: X(tC) - 6, y: Y0 - 8, 'text-anchor': 'end', fill: C.green, 'font-size': 17, text: `${fmt(tc, 0)} min` }, g);
      S('text', { x: X(tA) + 6, y: Y0 - 8, fill: C.cyan, 'font-size': 17, text: `${fmt(ta, 0)} min` }, g);
      msg.innerHTML = tc > ta
        ? `<b>La cabina detta i tempi</b>: servono almeno ${fmt(tc, 0)} minuti. La cabina deve cominciare a scendere ${fmt(tc - ta, 0)} minuti prima del velivolo, oppure il velivolo deve scendere a non più di ${fint(h / tc)} ft/min.`
        : `<b>Il velivolo detta i tempi</b>: la sua discesa dura ${fmt(ta, 0)} minuti, abbastanza perché la cabina scenda entro i 250 ft/min.`;
    }
    draw();
    return {};
  };

  /* =========================================================== BILANCIO TERMICO */
  W.bilancio = el => {
    const svg = el.querySelector('.bt-svg');
    const iN = bindRange(el, 'n', draw);
    const cB = Array.from(el.querySelectorAll('[data-c]'));
    let cond = 'cr';
    const g = S('g', {}, svg);
    function draw() {
      const n = +iN.value; out(el, 'n').textContent = String(n);
      const Te = cond === 'cr' ? -56.5 : 45;
      const items = [['Passeggeri', n * 0.12], ['Apparati', 8], ['Pareti', 0.3 * (Te - 22)], ['Sole', cond === 'eq' ? 15 : 0]];
      const net = items.reduce((s, a) => s + a[1], 0);
      g.textContent = '';
      const CX = 560, K = 7, y0 = 30, H = 46;
      S('path', { d: `M${CX},10 V300`, stroke: C.metal, 'stroke-width': 2 }, g);
      S('text', { x: CX - 10, y: 322, 'text-anchor': 'end', fill: C.soft, 'font-size': 18, text: '← esce dalla cabina' }, g);
      S('text', { x: CX + 10, y: 322, fill: C.soft, 'font-size': 18, text: 'entra in cabina →' }, g);
      items.concat([['Bilancio', net]]).forEach(([lab, q], i) => {
        const y = y0 + i * (H + 10), w = Math.abs(q) * K, last = i === 4;
        S('text', { x: 20, y: y + 31, fill: last ? C.text : C.soft, 'font-size': 23, 'font-weight': last ? 700 : 400, text: lab }, g);
        S('rect', { x: q >= 0 ? CX : CX - w, y, width: Math.max(w, 1), height: H, rx: 3, fill: last ? (q >= 0 ? C.hp : C.lp) : q >= 0 ? C.amber : C.cyan, opacity: last ? 1 : 0.8 }, g);
        S('text', { x: q >= 0 ? CX + w + 10 : CX - w - 10, y: y + 31, 'text-anchor': q >= 0 ? 'start' : 'end', fill: C.text, 'font-size': 22, 'font-family': 'JetBrains Mono, monospace', text: `${fmt(q, 1)} kW` }, g);
      });
      S('text', { x: 20, y: 314, fill: net >= 0 ? C.hp : C.lp, 'font-size': 22, 'font-weight': 700, text: net >= 0 ? `da togliere: ${fmt(net, 1)} kW` : `da fornire: ${fmt(-net, 1)} kW` }, g);
    }
    cB.forEach(b => b.addEventListener('click', () => { cond = b.dataset.c; pressGroup(cB, b); draw(); }));
    draw();
    return {};
  };

  /* =========================================================== CICLI AD ARIA */
  W.cicloaria = el => {
    const svg = el.querySelector('.ca-svg');
    const i3 = bindRange(el, 'T3', draw), i2 = bindRange(el, 'p2', draw);
    const mB = Array.from(el.querySelectorAll('[data-m]'));
    const aA = arrowHead(svg, C.soft);
    let mode = 'j';
    const g = S('g', {}, svg);
    const K = 0.4 / 1.4, PC = 75.6, T2 = 200;
    const col = T => (T > 100 ? C.hp : T > 30 ? C.amber : T > 0 ? C.green : C.cyan);
    function draw() {
      const T3 = +i3.value, p2 = +i2.value;
      out(el, 'T3').textContent = `${T3} °C`; out(el, 'p2').textContent = `${p2} kPa`;
      const T3K = T3 + 273.15;
      let st, Wt, Wc = 0;
      if (mode === 'j') {
        const T4 = T3K * Math.pow(PC / p2, K) - 273.15;
        Wt = 1.005 * (T3 - T4);
        st = [['spillata', T2, p2], ['scambiatore', T3, p2], ['turbina', T4, PC]];
      } else {
        const T4 = T3K * Math.pow(2, K) - 273.15, T6 = T3K * Math.pow(PC / (2 * p2), K) - 273.15;
        Wc = 1.005 * (T4 - T3); Wt = 1.005 * (T3 - T6);
        st = [['spillata', T2, p2], ['scambiatore 1', T3, p2], ['compressore', T4, 2 * p2], ['scambiatore 2', T3, 2 * p2], ['turbina', T6, PC]];
      }
      const Tu = st[st.length - 1][1];
      out(el, 'Tu').textContent = `${fmt(Tu, 1)} °C`;
      out(el, 'Wt').textContent = `${fmt(Wt, 0)} kW`;
      out(el, 'Wc').textContent = mode === 'j' ? 'nessun compressore' : `${fmt(Wc, 0)} kW, ne avanzano ${fmt(Wt - Wc, 0)} per la ventola`;
      g.textContent = '';
      const n = st.length, w = 150, gap = (1000 - 40 - n * w) / (n - 1);
      st.forEach(([lab, T, p], i) => {
        const x = 20 + i * (w + gap);
        S('rect', { x, y: 30, width: w, height: 70, rx: 8, fill: '#13212a', stroke: col(T), 'stroke-width': 3 }, g);
        S('text', { x: x + w / 2, y: 72, 'text-anchor': 'middle', fill: C.text, 'font-size': 20, 'font-weight': 600, text: lab }, g);
        if (i < n - 1) S('path', { d: `M${x + w + 4},65 H${x + w + gap - 6}`, stroke: C.soft, 'stroke-width': 3, 'marker-end': aA }, g);
        S('text', { x: x + w / 2, y: 128, 'text-anchor': 'middle', fill: col(T), 'font-size': 24, 'font-weight': 700, 'font-family': 'JetBrains Mono, monospace', text: `${fmt(T, 0)} °C` }, g);
        S('text', { x: x + w / 2, y: 154, 'text-anchor': 'middle', fill: C.soft, 'font-size': 18, text: `${fint(p)} kPa` }, g);
      });
      // profilo di temperatura
      const Y0 = 350, Y1 = 180, TMIN = -100, TMAX = 220;
      const Y = T => Y0 - (T - TMIN) / (TMAX - TMIN) * (Y0 - Y1);
      S('path', { d: `M20,${Y(0)} H980`, stroke: C.metal, 'stroke-width': 1.5, 'stroke-dasharray': '6 6' }, g);
      S('text', { x: 976, y: Y(0) - 6, 'text-anchor': 'end', fill: C.soft, 'font-size': 16, text: '0 °C' }, g);
      const pts = st.map(([, T], i) => `${i ? 'L' : 'M'}${20 + i * (w + gap) + w / 2},${Y(T)}`).join(' ');
      S('path', { d: pts, fill: 'none', stroke: C.text, 'stroke-width': 3 }, g);
      st.forEach(([, T], i) => S('circle', { cx: 20 + i * (w + gap) + w / 2, cy: Y(T), r: 8, fill: col(T) }, g));
    }
    mB.forEach(b => b.addEventListener('click', () => { mode = b.dataset.m; pressGroup(mB, b); draw(); }));
    draw();
    return {};
  };

  /* =========================================================== MISCELAZIONE */
  W.miscela = el => {
    const svg = el.querySelector('.mx-svg');
    const iF = bindRange(el, 'Tf', draw), iT = bindRange(el, 'T', draw);
    const g = S('g', {}, svg);
    const TC = 200;
    function draw() {
      const Tf = +iF.value, T = +iT.value;
      out(el, 'Tf').textContent = `${fmt(Tf, 0)} °C`; out(el, 'T').textContent = `${T} °C`;
      const x = (TC - T) / (TC - Tf);
      out(el, 'x').textContent = `${fmt(x * 100, 1)} %`; out(el, 'y').textContent = `${fmt((1 - x) * 100, 1)} %`;
      g.textContent = '';
      const wf = 6 + 40 * x, wc = 6 + 40 * (1 - x);
      S('path', { d: 'M40,80 H360 L520,170', fill: 'none', stroke: C.cyan, 'stroke-width': wf, 'stroke-linejoin': 'round' }, g);
      S('path', { d: 'M40,260 H360 L520,170', fill: 'none', stroke: C.hp, 'stroke-width': wc, 'stroke-linejoin': 'round' }, g);
      S('path', { d: 'M520,170 H960', fill: 'none', stroke: C.green, 'stroke-width': 46 }, g);
      S('circle', { cx: 520, cy: 170, r: 40, fill: '#13212a', stroke: C.text, 'stroke-width': 3 }, g);
      S('text', { x: 40, y: 50, fill: C.cyan, 'font-size': 24, 'font-weight': 700, text: `fredda ${fmt(Tf, 0)} °C, ${fmt(x * 100, 0)} %` }, g);
      S('text', { x: 40, y: 310, fill: C.hp, 'font-size': 24, 'font-weight': 700, text: `calda 200 °C, ${fmt((1 - x) * 100, 0)} %` }, g);
      S('text', { x: 960, y: 130, 'text-anchor': 'end', fill: C.green, 'font-size': 26, 'font-weight': 700, text: `in cabina ${T} °C` }, g);
    }
    draw();
    return {};
  };

  /* =========================================================== DISTRIBUZIONE */
  W.distribuzione = el => {
    const svg = el.querySelector('.di-svg');
    const bC = el.querySelector('[data-act="cal"]');
    const aQ = arrowHead(svg, C.cyan);
    const g = S('g', {}, svg);
    let cal = false;
    const N = 8, F = 0.035, G = 0.5;
    function solve() {
      const run = p1 => { let p = p1, Q = 1; const q = [], ps = []; for (let i = 0; i < N; i++) { const qi = Math.sqrt(Math.max(p, 0)); q.push(qi); ps.push(p); const Qn = Q - qi; p = p - F * Q * Q * 8 + G * (Q * Q - Qn * Qn); Q = Qn; } return { Q, q, ps }; };
      let lo = 1e-6, hi = 10;
      for (let k = 0; k < 80; k++) { const m = (lo + hi) / 2; if (run(m).Q > 0) lo = m; else hi = m; }
      return run((lo + hi) / 2);
    }
    function solveCal() {
      const qi = 1 / N, ps = []; let p = 0, Q = 1;
      for (let i = 0; i < N; i++) { ps.push(p); const Qn = Q - qi; p = p - F * Q * Q * 8 + G * (Q * Q - Qn * Qn); Q = Qn; }
      const shift = qi * qi - Math.min(...ps);
      return { q: Array(N).fill(qi), ps: ps.map(x => x + shift), extra: ps.map(x => x + shift - qi * qi) };
    }
    function draw() {
      const r = cal ? solveCal() : solve();
      g.textContent = '';
      S('rect', { x: 40, y: 60, width: 920, height: 50, rx: 8, fill: C.hp, opacity: 0.18, stroke: C.metal, 'stroke-width': 3 }, g);
      S('text', { x: 40, y: 40, fill: C.soft, 'font-size': 20, text: 'dal gruppo di condizionamento →' }, g);
      const maxq = Math.max(...r.q);
      r.q.forEach((q, i) => {
        const x = 110 + i * 112;
        S('path', { d: `M${x},110 V${130 + q / 0.3 * 170}`, stroke: C.cyan, 'stroke-width': 8, 'marker-end': aQ }, g);
        S('text', { x, y: 350, 'text-anchor': 'middle', fill: q === Math.min(...r.q) && !cal ? C.amber : C.text, 'font-size': 20, 'font-family': 'JetBrains Mono, monospace', text: `${fmt(q * N * 100, 0)} %` }, g);
        if (cal && r.extra[i] > 1e-4) S('rect', { x: x - 14, y: 112, width: 28, height: 6 + Math.min(30, r.extra[i] * 200), fill: C.amber }, g);
        S('text', { x, y: 380, 'text-anchor': 'middle', fill: C.soft, 'font-size': 17, text: `${i + 1}` }, g);
      });
      S('text', { x: 40, y: 414, fill: C.soft, 'font-size': 19, text: cal ? 'portate tutte uguali; in ambra le strozzature aggiunte' : 'portata di ogni bocchetta, in % del valore ideale; il minimo in ambra' }, g);
    }
    bC.addEventListener('click', () => { cal = !cal; bC.setAttribute('aria-pressed', String(cal)); draw(); });
    draw();
    return {};
  };
})();
