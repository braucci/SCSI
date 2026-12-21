/* ==========================================================================
   Interattivi delle slide sull'impianto antincendio.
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


  C.fire = '#ff6a3d'; C.flame = '#ffc23d'; C.fuel = '#ffb224';
  const SUP = { '-': '⁻', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' };
  function sci(x) {
    let e = Math.floor(Math.log10(x)), m = x / Math.pow(10, e);
    if (m >= 9.95) { m /= 10; e += 1; }
    return `${fmt(m, 1)}·10${String(e).split('').map(ch => SUP[ch]).join('')}`;
  }
  function flame(g, x, y, s, op) {
    const f = S('g', { transform: `translate(${x},${y}) scale(${s})`, opacity: op === undefined ? 1 : op }, g);
    S('path', { d: 'M0,-110 C34,-76 46,-40 30,-12 C18,8 -18,8 -30,-12 C-46,-40 -28,-66 -12,-84 C-12,-60 0,-54 6,-66 C14,-84 6,-98 0,-110 Z', fill: C.fire }, f);
    S('path', { d: 'M0,-58 C14,-40 18,-24 10,-12 C4,-4 -4,-4 -10,-12 C-16,-24 -12,-40 0,-58 Z', fill: C.flame }, f);
    return f;
  }

  /* =========================================================== PANNELLO ALLARMI */
  W.allarmi = el => {
    const DEF = {
      fire: { lv: 'w', t: 'ENG 1 FIRE', d: 'incendio motore 1' },
      smoke: { lv: 'w', t: 'CARGO SMOKE', d: 'fumo nel vano bagagli' },
      hyd: { lv: 'c', t: 'HYD G LO PR', d: 'pressione idraulica verde bassa' },
      ai: { lv: 'a', t: 'ENG ANTI ICE', d: 'antighiaccio motori inserito' }
    };
    const order = { w: 0, c: 1, a: 2 };
    let list = [];
    const ul = el.querySelector('.aw-list'), snd = el.querySelector('.aw-snd');
    const lw = el.querySelector('.aw-lamp.w'), lc = el.querySelector('.aw-lamp.c');
    function render() {
      list.sort((a, b) => order[a.lv] - order[b.lv]);
      ul.textContent = '';
      if (!list.length) { const li = document.createElement('li'); li.className = 'none'; li.textContent = 'nessuna anomalia'; ul.appendChild(li); }
      for (const a of list) {
        const li = document.createElement('li');
        li.className = a.lv + (a.ack ? '' : ' flash');
        li.textContent = a.t;
        const sp = document.createElement('span'); sp.textContent = a.d; li.appendChild(sp);
        ul.appendChild(li);
      }
      for (const [lamp, lv] of [[lw, 'w'], [lc, 'c']]) {
        const mine = list.filter(a => a.lv === lv);
        lamp.classList.toggle('on', mine.length > 0);
        lamp.classList.toggle('flash', mine.some(a => !a.ack));
      }
      const loud = list.some(a => a.lv !== 'a' && !a.ack);
      const any = list.some(a => a.lv !== 'a');
      snd.classList.toggle('on', loud);
      snd.textContent = loud ? '♪ SEGNALE ACUSTICO' : (any ? 'segnale tacitato' : '');
    }
    el.querySelectorAll('[data-add]').forEach(b => b.addEventListener('click', () => {
      const k = b.dataset.add;
      if (k === 'reset') list = [];
      else if (!list.some(a => a.k === k)) list.push({ k, ...DEF[k], ack: DEF[k].lv === 'a' });
      render();
    }));
    lw.addEventListener('click', () => { list.forEach(a => { if (a.lv === 'w') a.ack = true; }); render(); });
    lc.addEventListener('click', () => { list.forEach(a => { if (a.lv === 'c') a.ack = true; }); render(); });
    render();
    return {};
  };

  /* =========================================================== LOGICA A DUE SENSORI */
  W.logica = el => {
    const svg = el.querySelector('.lg-svg');
    const g = S('g', {}, svg);
    const hot = { A: false, B: false };
    const bA = el.querySelector('[data-s="A"]'), bB = el.querySelector('[data-s="B"]');
    const ipf = bindRange(el, 'pf', calc), ipm = bindRange(el, 'pm', calc);
    function calc() {
      const pf = Math.pow(10, +ipf.value), pm = Math.pow(10, +ipm.value);
      out(el, 'pf').textContent = sci(pf); out(el, 'pm').textContent = sci(pm);
      const v = { f1: pf, m1: pm, fa: pf * pf, ma: 1 - (1 - pm) * (1 - pm), fo: 1 - (1 - pf) * (1 - pf), mo: pm * pm };
      for (const k in v) { const c = out(el, k); c.textContent = sci(v[k]); c.classList.remove('best'); }
      out(el, 'fa').classList.add('best'); out(el, 'mo').classList.add('best');
    }
    function draw() {
      g.textContent = '';
      S('rect', { x: 20, y: 30, width: 500, height: 190, rx: 90, fill: '#13212a', stroke: C.metal, 'stroke-width': 3 }, g);
      S('text', { x: 270, y: 132, 'text-anchor': 'middle', fill: C.dim, 'font-size': 25, text: 'vano motore' }, g);
      const line = (k, y) => {
        const c = hot[k] ? C.fire : C.cyan;
        S('path', { d: `M80,${y} H460`, stroke: c, 'stroke-width': 6 }, g);
        if (hot[k]) flame(g, 270, y + 12, 0.42);
        S('path', { d: `M460,${y} H600`, stroke: c, 'stroke-width': 3, 'stroke-dasharray': hot[k] ? '' : '6 6' }, g);
        S('text', { x: 50, y: y + 8, 'text-anchor': 'middle', fill: c, 'font-size': 32, 'font-weight': 700, text: k }, g);
      };
      line('A', 82); line('B', 168);
      S('rect', { x: 600, y: 60, width: 160, height: 130, rx: 8, fill: '#0c161d', stroke: C.soft, 'stroke-width': 3 }, g);
      S('text', { x: 680, y: 118, 'text-anchor': 'middle', fill: C.text, 'font-size': 24, text: 'unità di' }, g);
      S('text', { x: 680, y: 144, 'text-anchor': 'middle', fill: C.text, 'font-size': 24, text: 'controllo' }, g);
      const n = (hot.A ? 1 : 0) + (hot.B ? 1 : 0);
      const st = n === 2 ? { c: C.red, t: 'FIRE', s: 'allarme incendio' } : n === 1 ? { c: C.amber, t: 'DET FAULT', s: 'un solo sensore: avviso' } : { c: C.green, t: 'NORMALE', s: 'nessun segnale' };
      S('path', { d: 'M760,125 H800', stroke: st.c, 'stroke-width': 4 }, g);
      S('rect', { x: 800, y: 70, width: 180, height: 110, rx: 10, fill: n === 2 ? '#4a1410' : '#0c161d', stroke: st.c, 'stroke-width': 4 }, g);
      S('text', { x: 890, y: 132, 'text-anchor': 'middle', fill: st.c, 'font-size': n === 1 ? 28 : 36, 'font-weight': 700, text: st.t }, g);
      S('text', { x: 890, y: 214, 'text-anchor': 'middle', fill: st.c, 'font-size': 22, text: st.s }, g);
      bA.setAttribute('aria-pressed', String(hot.A)); bB.setAttribute('aria-pressed', String(hot.B));
    }
    [bA, bB].forEach(b => b.addEventListener('click', () => { hot[b.dataset.s] = !hot[b.dataset.s]; draw(); }));
    calc(); draw();
    return {};
  };

  /* =========================================================== VALVOLA TAGLIAFUOCO */
  W.tagliafuoco = el => {
    const svg = el.querySelector('.tf-svg');
    const g = S('g', {}, svg);
    const iL = bindRange(el, 'L', upd), iM = bindRange(el, 'm', upd);
    const SPEED = 4, X0 = 260, X1 = 790, Y = 185;
    let closed = false, t = 0, kg = 0, tE = 1;
    function upd() {
      const L = +iL.value, mm = +iM.value;
      const V = Math.PI * 0.04 * 0.04 / 4 * L;
      kg = V * 800; tE = kg / mm;
      out(el, 'L').textContent = `${fmt(L, 0)} m`; out(el, 'm').textContent = `${fmt(mm, 1)} kg/s`;
      out(el, 'vol').textContent = `${fmt(V * 1000, 1)} L`;
      out(el, 'kg').textContent = `${fmt(kg, 1)} kg`;
      out(el, 't').textContent = `${fmt(tE, 0)} s`;
      draw();
    }
    function draw() {
      g.textContent = '';
      const frac = closed ? clamp(1 - t / tE, 0, 1) : 1;
      // serbatoio
      S('rect', { x: 20, y: 80, width: 160, height: 210, rx: 12, fill: '#13212a', stroke: C.metal, 'stroke-width': 3 }, g);
      S('rect', { x: 27, y: 140, width: 146, height: 143, rx: 8, fill: C.fuel, opacity: 0.75 }, g);
      S('text', { x: 100, y: 118, 'text-anchor': 'middle', fill: C.soft, 'font-size': 23, text: 'serbatoio' }, g);
      S('path', { d: `M180,${Y} H${X0 - 30}`, stroke: '#2a3a45', 'stroke-width': 34 }, g);
      S('path', { d: `M180,${Y} H${X0 - 30}`, stroke: C.fuel, 'stroke-width': 20 }, g);
      // linea
      S('path', { d: `M${X0},${Y} H${X1}`, stroke: '#2a3a45', 'stroke-width': 34 }, g);
      if (frac > 0) {
        const xs = X1 - frac * (X1 - X0);
        S('path', { d: `M${xs},${Y} H${X1}`, stroke: C.fuel, 'stroke-width': 20 }, g);
        S('path', { class: 'fl', d: `M${xs},${Y} H${X1}`, stroke: '#0c161d', 'stroke-width': 3, fill: 'none', 'stroke-dasharray': '10 16' }, g);
      }
      valve(g, X0 - 20, Y, !closed, false, closed ? C.red : C.green);
      S('text', { x: X0 - 20, y: Y - 34, 'text-anchor': 'middle', fill: closed ? C.red : C.green, 'font-size': 24, 'font-weight': 600, text: closed ? 'chiusa' : 'aperta' }, g);
      S('text', { x: X0 - 20, y: Y + 56, 'text-anchor': 'middle', fill: C.soft, 'font-size': 22, text: 'valvola' }, g);
      S('text', { x: X0 - 20, y: Y + 82, 'text-anchor': 'middle', fill: C.soft, 'font-size': 22, text: 'tagliafuoco' }, g);
      // quota L
      const ah = arrowHead(svg, C.soft);
      S('path', { d: `M${X0},${Y + 118} H${X1}`, stroke: C.soft, 'stroke-width': 2, 'marker-start': ah, 'marker-end': ah }, g);
      S('path', { d: `M${X0},${Y + 30} V${Y + 130} M${X1},${Y + 30} V${Y + 130}`, stroke: C.dim, 'stroke-width': 2 }, g);
      S('text', { x: (X0 + X1) / 2 + 40, y: Y + 152, 'text-anchor': 'middle', fill: C.soft, 'font-size': 24, text: `L = ${fmt(+iL.value, 0)} m, diametro 40 mm` }, g);
      // motore
      S('path', { d: `M${X1},${Y - 75} H930 Q980,${Y} 930,${Y + 75} H${X1} Z`, fill: '#13212a', stroke: C.metal, 'stroke-width': 3 }, g);
      S('text', { x: 865, y: Y + 108, 'text-anchor': 'middle', fill: C.soft, 'font-size': 23, text: 'motore' }, g);
      flame(g, 865, Y + 52, frac > 0 ? 1 : 0.36, frac > 0 ? 1 : 0.7);
      // stato
      let msg, mc;
      if (!closed) { msg = 'incendio nel vano motore: la linea è piena'; mc = C.amber; }
      else if (frac > 0) { msg = `valvola chiusa da ${fmt(t, 0)} s: il motore brucia ancora la linea`; mc = C.amber; }
      else { msg = `linea vuota dopo ${fmt(tE, 0)} s: ora l'estinguente funziona`; mc = C.green; }
      S('text', { x: 20, y: 40, fill: mc, 'font-size': 27, 'font-weight': 700, text: msg }, g);
    }
    const lp = loop(dt => {
      if (!closed) return;
      if (t < tE) { t = Math.min(tE, t + dt * SPEED); draw(); }
    });
    el.querySelector('[data-act="close"]').addEventListener('click', () => { if (!closed) { closed = true; t = 0; draw(); } });
    el.querySelector('[data-act="reset"]').addEventListener('click', () => { closed = false; t = 0; draw(); });
    upd();
    return { enter() { lp.start(); }, leave() { lp.stop(); } };
  };

  /* =========================================================== TRIANGOLO DEL FUOCO */
  W.triangolo = el => {
    const svg = el.querySelector('.tr-svg');
    const g = S('g', {}, svg);
    const AG = {
      alo: { n: 'Idrocarburi alogenati', d: 'Interferiscono chimicamente con la reazione a catena della combustione. Bastano concentrazioni intorno al 6 %, e l’aria resta respirabile.', u: 'Impiego: vani motore e cabina.', hit: ['chain'] },
      gas: { n: 'Gas inerti freddi', d: 'CO₂ o azoto: evaporando assorbono calore e, espandendosi, diluiscono l’ossigeno. Due lati in un colpo solo.', u: 'Impiego: vani chiusi e non presidiati, perché l’atmosfera che lasciano non è respirabile.', hit: ['temp', 'oss'] },
      sch: { n: 'Schiumogeni', d: 'La schiuma copre il combustibile e lo separa dall’ossigeno; l’acqua che rilascia raffredda.', u: 'Impiego: all’esterno, dai mezzi di soccorso a terra. L’acqua non va d’accordo con i circuiti elettrici di bordo.', hit: ['comb', 'temp'] },
      sho: { n: 'Valvola tagliafuoco', d: 'Non è un estinguente: chiudendo la linea toglie il combustibile alla fiamma.', u: 'Si chiude sempre per prima, prima di scaricare le bombole.', hit: ['comb'] }
    };
    const P = { t: [400, 70], l: [120, 450], r: [680, 450] };
    const SIDES = {
      comb: { a: P.t, b: P.l, lab: 'COMBUSTIBILE', x: 214, y: 232, rot: -53.6 },
      oss: { a: P.t, b: P.r, lab: 'OSSIGENO', x: 586, y: 232, rot: 53.6 },
      temp: { a: P.l, b: P.r, lab: 'TEMPERATURA', x: 400, y: 500, rot: 0 }
    };
    const btns = [...el.querySelectorAll('[data-a]')];
    function show(k) {
      const a = AG[k];
      el.querySelector('.tr-name').textContent = a.n;
      el.querySelector('.tr-desc').textContent = a.d;
      el.querySelector('.tr-use').textContent = a.u;
      pressGroup(btns, btns.find(b => b.dataset.a === k));
      g.textContent = '';
      for (const s in SIDES) {
        const sd = SIDES[s], hit = a.hit.includes(s);
        S('path', { d: `M${sd.a[0]},${sd.a[1]} L${sd.b[0]},${sd.b[1]}`, stroke: hit ? C.cyan : C.fire, 'stroke-width': hit ? 6 : 12, 'stroke-dasharray': hit ? '14 12' : '', 'stroke-linecap': 'round', opacity: hit ? 0.7 : 1 }, g);
        S('text', { transform: `translate(${sd.x},${sd.y}) rotate(${sd.rot})`, 'text-anchor': 'middle', fill: hit ? C.cyan : C.text, 'font-size': 28, 'font-weight': 700, text: sd.lab }, g);
        if (hit) {
          const mx = (sd.a[0] + sd.b[0]) / 2, my = (sd.a[1] + sd.b[1]) / 2;
          S('circle', { cx: mx, cy: my, r: 22, fill: '#0c161d', stroke: C.cyan, 'stroke-width': 3 }, g);
          S('path', { d: `M${mx - 10},${my - 10} L${mx + 10},${my + 10} M${mx + 10},${my - 10} L${mx - 10},${my + 10}`, stroke: C.cyan, 'stroke-width': 4 }, g);
        }
      }
      const chain = a.hit.includes('chain');
      S('circle', { cx: 400, cy: 330, r: 74, fill: chain ? '#0d2a36' : 'none', stroke: chain ? C.cyan : C.soft, 'stroke-width': 3, 'stroke-dasharray': '8 7' }, g);
      S('text', { x: 400, y: 324, 'text-anchor': 'middle', fill: chain ? C.cyan : C.soft, 'font-size': 20, text: 'reazione' }, g);
      S('text', { x: 400, y: 350, 'text-anchor': 'middle', fill: chain ? C.cyan : C.soft, 'font-size': 20, text: 'a catena' }, g);
      flame(g, 400, 300, 0.55, 0.3);
      S('text', { x: 400, y: 30, 'text-anchor': 'middle', fill: C.cyan, 'font-size': 24, 'font-weight': 700, text: chain ? 'reazione a catena interrotta: la fiamma si spegne' : 'manca un lato: la fiamma non si sostiene' }, g);
    }
    btns.forEach(b => b.addEventListener('click', () => show(b.dataset.a)));
    show('alo');
    return {};
  };

  /* =========================================================== MASSA DI ALOGENATO */
  W.alogenati = el => {
    const svg = el.querySelector('.ag-svg');
    const g = S('g', {}, svg);
    const iV = bindRange(el, 'V', draw), iC = bindRange(el, 'c', draw);
    const RHO = 101325 * 0.1489 / (8.314 * 288.15);
    let seed;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    function draw() {
      const V = +iV.value, c = +iC.value / 100;
      const m = c * V * RHO, mt = 4 * m;
      out(el, 'V').textContent = `${fmt(V, 1)} m³`; out(el, 'c').textContent = `${fmt(c * 100, 1).replace(',0', '')} %`;
      out(el, 'r').textContent = `${fmt(RHO, 2)} kg/m³`; out(el, 'm').textContent = `${fmt(m, 2)} kg`; out(el, 'mt').textContent = `${fmt(mt, 1)} kg`;
      g.textContent = '';
      // vano
      const w = 150 + V * 55, h = 270, x0 = 30, y0 = 76;
      S('rect', { x: x0, y: y0, width: w, height: h, rx: 14, fill: '#13212a', stroke: C.metal, 'stroke-width': 3 }, g);
      S('text', { x: x0, y: 50, fill: C.soft, 'font-size': 25, text: `vano motore, ${fmt(V, 1)} m³` }, g);
      seed = 12345;
      const N = Math.round(c * w * h / 110);
      for (let i = 0; i < N; i++) S('circle', { cx: x0 + 10 + rnd() * (w - 20), cy: y0 + 10 + rnd() * (h - 20), r: 5, fill: C.cyan, opacity: 0.85 }, g);
      // barre
      const BX = 560, K = 300 / 15.5;
      const bar = (y, lab, val, col) => {
        S('text', { x: BX, y: y - 12, fill: C.soft, 'font-size': 24, text: lab }, g);
        S('rect', { x: BX, y, width: Math.max(3, val * K), height: 46, rx: 5, fill: col }, g);
        S('text', { x: BX + Math.max(3, val * K) + 12, y: y + 33, fill: C.text, 'font-size': 27, 'font-family': 'JetBrains Mono, monospace', text: `${fmt(val, val < 10 ? 2 : 1)} kg` }, g);
      };
      bar(90, 'una scarica', m, C.cyan);
      bar(200, 'con margine ×2', 2 * m, '#2c8fb5');
      bar(310, 'due scariche: imbarcato', mt, C.amber);
    }
    draw();
    return {};
  };

  /* =========================================================== CO2: RAFFREDDAMENTO E DILUIZIONE */
  W.co2 = el => {
    const svg = el.querySelector('.co-svg');
    const g = S('g', {}, svg);
    const iM = bindRange(el, 'm', draw), iV = bindRange(el, 'V', draw);
    function draw() {
      const m = +iM.value, V = +iV.value;
      const Q = m * 574, Vc = m * 8.314 * 288.15 / (101325 * 0.044), x = 0.21 * V / (V + Vc);
      const Qa = V * 1.2 * 1.005 * 380;
      out(el, 'm').textContent = `${fmt(m, 1)} kg`; out(el, 'V').textContent = `${fmt(V, 1)} m³`;
      out(el, 'Q').textContent = `${fint(Q)} kJ`; out(el, 'Vc').textContent = `${fmt(Vc, 2)} m³`; out(el, 'x').textContent = `${fmt(x * 100, 1)} %`;
      g.textContent = '';
      // raffreddamento
      S('text', { x: 20, y: 40, fill: C.text, 'font-size': 29, 'font-weight': 700, text: 'Raffreddamento' }, g);
      const K = 330 / 3700;
      const bar = (y, lab1, lab2, val, col) => {
        S('text', { x: 20, y: y - 40, fill: C.soft, 'font-size': 22, text: lab1 }, g);
        S('text', { x: 20, y: y - 12, fill: C.soft, 'font-size': 22, text: lab2 }, g);
        S('rect', { x: 20, y, width: val * K, height: 44, rx: 5, fill: col }, g);
        S('text', { x: 32 + val * K, y: y + 32, fill: C.text, 'font-size': 25, 'font-family': 'JetBrains Mono, monospace', text: `${fint(val)} kJ` }, g);
      };
      bar(125, 'assorbito dalla CO₂', 'che evapora', Q, C.cyan);
      bar(258, 'per scaldare l’aria del vano', 'da 20 a 400 °C', Qa, C.hp);
      S('text', { x: 20, y: 350, fill: Q >= Qa ? C.green : C.amber, 'font-size': 23, 'font-weight': 600, text: Q >= Qa ? 'la CO₂ raffredda tutto il vano' : `la CO₂ copre il ${fmt(Q / Qa * 100, 0)} % di quel calore` }, g);
      // diluizione
      const X0 = 580, X1 = 975, Y = 120;
      S('path', { d: 'M545,20 V360', stroke: C.line, 'stroke-width': 2 }, g);
      S('text', { x: X0, y: 40, fill: C.text, 'font-size': 29, 'font-weight': 700, text: 'Diluizione' }, g);
      const px = p => X0 + p / 21 * (X1 - X0);
      S('rect', { x: X0, y: Y, width: X1 - X0, height: 58, rx: 6, fill: '#13212a', stroke: C.metal, 'stroke-width': 2 }, g);
      S('rect', { x: X0, y: Y, width: px(x * 100) - X0, height: 58, rx: 6, fill: x < 0.15 ? C.green : C.fire, opacity: 0.85 }, g);
      S('path', { d: `M${px(15)},${Y - 16} V${Y + 74}`, stroke: C.amber, 'stroke-width': 3, 'stroke-dasharray': '6 5' }, g);
      S('text', { x: px(15), y: Y - 24, 'text-anchor': 'middle', fill: C.amber, 'font-size': 22, text: '15 %' }, g);
      for (const p of [0, 21]) S('text', { x: px(p), y: Y + 100, 'text-anchor': p ? 'end' : 'start', fill: C.soft, 'font-size': 21, text: `${p} %` }, g);
      S('text', { x: X0, y: 290, fill: C.soft, 'font-size': 23, text: `ossigeno nel vano: ${fmt(x * 100, 1)} %` }, g);
      S('text', { x: X0, y: 350, fill: x < 0.15 ? C.green : C.amber, 'font-size': 23, 'font-weight': 600, text: x < 0.15 ? 'sotto soglia: niente fiamma' : 'sopra soglia: non soffoca' }, g);
    }
    draw();
    return {};
  };

  /* =========================================================== INERTIZZAZIONE CON AZOTO */
  W.inerte = el => {
    const svg = el.querySelector('.ie-svg');
    const g = S('g', {}, svg);
    const iV = bindRange(el, 'V', draw), iX = bindRange(el, 'x', draw);
    const RN = 101325 * 0.028 / (8.314 * 288.15);
    function draw() {
      const V = +iV.value, x = +iX.value;
      const f = 1 - x / 20.9, Vn = f * V, mn = Vn * RN;
      out(el, 'V').textContent = `${fmt(V, 1)} m³`; out(el, 'x').textContent = `${fmt(x, 1).replace(',0', '')} %`;
      out(el, 'f').textContent = `${fmt(f * 100, 1)} %`; out(el, 'n').textContent = `${fmt(Vn, 2)} m³, ${fmt(mn, 1)} kg`;
      g.textContent = '';
      // serbatoio
      const TX = 30, TY = 30, TW = 460, TH = 330;
      const uh = 50 + V / 30 * (TH - 100);
      S('rect', { x: TX, y: TY, width: TW, height: TH, rx: 18, fill: '#13212a', stroke: C.metal, 'stroke-width': 3 }, g);
      S('rect', { x: TX + 5, y: TY + uh, width: TW - 10, height: TH - uh - 5, rx: 14, fill: C.fuel, opacity: 0.75 }, g);
      S('rect', { x: TX + 5, y: TY + 5, width: (TW - 10) * f, height: uh - 5, fill: C.cyan, opacity: 0.35 }, g);
      S('text', { x: TX + 22, y: TY + Math.min(uh - 12, 38), fill: C.text, 'font-size': 24, text: 'cielo: vapori e gas' }, g);
      S('text', { x: TX + 22, y: TY + TH - 22, fill: '#1b1200', 'font-size': 24, 'font-weight': 600, text: 'combustibile' }, g);
      // barra della composizione
      const BX = 550, BW = 425, BY = 100;
      S('text', { x: BX, y: 60, fill: C.text, 'font-size': 28, 'font-weight': 700, text: 'Gas del cielo' }, g);
      S('rect', { x: BX, y: BY, width: BW * f, height: 62, fill: C.cyan }, g);
      S('rect', { x: BX + BW * f, y: BY, width: BW * (1 - f), height: 62, fill: '#3a4a55' }, g);
      S('text', { x: BX + 12, y: BY + 40, fill: '#04121a', 'font-size': 23, 'font-weight': 700, text: `azoto ${fmt(f * 100, 0)} %` }, g);
      S('text', { x: BX + BW - 12, y: BY + 40, 'text-anchor': 'end', fill: C.text, 'font-size': 23, text: 'aria' }, g);
      S('text', { x: BX, y: 240, fill: C.soft, 'font-size': 23, text: 'ossigeno rimasto' }, g);
      S('text', { x: BX, y: 278, fill: C.text, 'font-size': 26, 'font-family': 'JetBrains Mono, monospace', text: `20,9 % × ${fmt(1 - f, 3)} = ${fmt(x, 1)} %` }, g);
      S('text', { x: BX, y: 340, fill: C.green, 'font-size': 23, 'font-weight': 600, text: 'il cielo non può più esplodere' }, g);
    }
    draw();
    return {};
  };
})();
