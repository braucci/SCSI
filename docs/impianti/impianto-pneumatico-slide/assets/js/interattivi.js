/* ==========================================================================
   Interattivi delle slide sull'impianto pneumatico.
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

  /* =========================================================== SPILLAMENTO IP / HP */
  W.spillamento = el => {
    const svg = el.querySelector('.sp-svg');
    const ir = bindRange(el, 'r', draw);
    const bS = el.querySelector('[data-act="stuck"]'), bC = el.querySelector('[data-act="check"]');
    const msg = el.closest('.slide').querySelector('.sp-msg');
    const aB = arrowHead(svg, C.red), aF = arrowHead(svg, C.soft);
    let stuck = false, check = true, off = 0;
    const g = S('g', {}, svg);
    const anim = loop(dt => { off = (off + dt * 45) % 26; g.querySelectorAll('.fl').forEach(p => p.setAttribute('stroke-dashoffset', String(-off))); });
    const XI = 330, XH = 740, YJ = 390, XJ = 560;
    function draw() {
      const r = +ir.value / 100;
      out(el, 'r').textContent = `${ir.value} %, ${r < 0.36 ? 'minimo' : r < 0.86 ? 'crociera' : 'decollo'}`;
      const pI = 450 * r * r, pH = 1400 * r * r, TI = 15 + 230 * r, TH = 15 + 440 * r;
      const hpAuto = pI < 250 && r < 0.86;
      const hpOpen = hpAuto || stuck;
      const back = hpOpen && !check && pH > pI;
      g.textContent = '';
      // compressore
      S('path', { d: 'M60,70 L940,130 L940,250 L60,310 Z', fill: C.metalFill, stroke: C.metal, 'stroke-width': 3 }, g);
      for (let i = 0; i < 12; i++) { const x = 110 + i * 70, t = 70 + (x - 60) * 60 / 880; S('path', { d: `M${x},${t + 8} V${380 - t - 8}`, stroke: C.steel, 'stroke-width': 5 }, g); }
      S('path', { d: 'M80,190 H200', stroke: C.soft, 'stroke-width': 4, 'marker-end': aF }, g);
      S('text', { x: 80, y: 50, fill: C.soft, 'font-size': 21, text: 'compressore del motore: la pressione cresce stadio dopo stadio' }, g);
      // prese
      const cI = C.amber, cH = hpOpen ? C.hp : C.dim;
      flowPath(g, `M${XI},${300 - (XI - 60) * 60 / 880 + 8} V${YJ} H${XJ}`, back ? C.red : cI, 10, !back);
      flowPath(g, `M${XH},${380 - (70 + (XH - 60) * 60 / 880) - 4} V${YJ} H${XJ}`, cH, 10, hpOpen);
      flowPath(g, `M${XJ},${YJ} V440 H940`, C.green, 12, true);
      S('text', { x: 940, y: 424, 'text-anchor': 'end', fill: C.green, 'font-size': 21, text: 'alla regolazione e alle utenze' }, g);
      // valvola HP
      valve(g, XH, 360, hpOpen, true, stuck ? C.amber : hpOpen ? C.green : C.text);
      S('text', { x: XH + 30, y: 366, fill: stuck ? C.amber : C.soft, 'font-size': 20, text: stuck ? 'HP bloccata aperta' : hpOpen ? 'valvola HP aperta' : 'valvola HP chiusa' }, g);
      // non ritorno
      if (check) {
        const cx = 450;
        S('path', { d: `M${cx - 14},${YJ - 16} L${cx + 12},${YJ} L${cx - 14},${YJ + 16} Z`, fill: hpOpen && pH > pI ? C.amber : C.text }, g);
        S('path', { d: `M${cx + 16},${YJ - 18} V${YJ + 18}`, stroke: C.text, 'stroke-width': 4 }, g);
        S('text', { x: cx, y: YJ + 46, 'text-anchor': 'middle', fill: C.soft, 'font-size': 19, text: hpOpen ? 'non ritorno: chiusa' : 'non ritorno' }, g);
      } else S('text', { x: 450, y: YJ + 46, 'text-anchor': 'middle', fill: C.red, 'font-size': 19, text: 'non ritorno rimossa' }, g);
      if (back) S('path', { d: `M${XJ - 20},${YJ - 22} H${XI + 24} V${300 - (XI - 60) * 60 / 880 - 10}`, stroke: C.red, 'stroke-width': 5, fill: 'none', 'marker-end': aB }, g);
      // letture
      const lab = (x, name, p, T, c) => {
        S('text', { x: x - 34, y: 318, 'text-anchor': 'end', fill: c, 'font-size': 22, 'font-weight': 700, text: name }, g);
        S('text', { x: x - 34, y: 344, 'text-anchor': 'end', fill: C.text, 'font-size': 21, 'font-family': 'JetBrains Mono, monospace', text: `${fmt(p, 0)} kPa` }, g);
        S('text', { x: x - 34, y: 370, 'text-anchor': 'end', fill: C.text, 'font-size': 21, 'font-family': 'JetBrains Mono, monospace', text: `${fmt(T, 0)} °C` }, g);
      };
      lab(XI, 'presa IP', pI, TI, C.amber); lab(XH, 'presa HP', pH, TH, C.hp);
      let m;
      if (back) m = 'Senza valvola di non ritorno l\'aria HP, a pressione più alta, rientra nel compressore dalla presa IP: flusso irregolare, fino allo stallo.';
      else if (stuck && !hpAuto) m = 'La valvola HP è rimasta aperta ad alto regime: la valvola di non ritorno si chiude e protegge il compressore. Si spreca però aria più calda e preziosa.';
      else if (hpOpen) m = 'Motore al minimo: la presa IP non basta, si apre la valvola HP. La valvola di non ritorno impedisce all\'aria HP di tornare verso la presa IP.';
      else m = 'La presa IP basta: la valvola HP resta chiusa. Si spilla dagli stadi intermedi, togliendo meno energia al motore.';
      msg.textContent = m;
    }
    bS.addEventListener('click', () => { stuck = !stuck; bS.setAttribute('aria-pressed', String(stuck)); draw(); });
    bC.addEventListener('click', () => { check = !check; bC.setAttribute('aria-pressed', String(check)); draw(); });
    draw();
    return { enter() { anim.start(); }, leave() { anim.stop(); } };
  };

  /* =========================================================== POTENZA DELL'ARIA SPILLATA */
  W.potenza = el => {
    const im = bindRange(el, 'm', draw), iff = bindRange(el, 'f', draw), iT = bindRange(el, 'T', draw);
    const bars = el.querySelector('.po-bars');
    function draw() {
      const mc = +im.value, f = +iff.value, T = +iT.value;
      out(el, 'm').textContent = `${mc} kg/s`; out(el, 'f').textContent = `${fmt(f, f % 1 ? 1 : 0)} %`; out(el, 'T').textContent = `${T} °C`;
      const mb = mc * f / 100, Q = mb * 1005 * (T - 15) / 1000;
      const ma = 1.5 * 0.8, Qa = ma * 1005 * (T - 15) / 1000;
      out(el, 'mb').textContent = `${fmt(mb, 2)} kg/s`; out(el, 'Q').textContent = `${fmt(Q, 0)} kW`;
      const mx = Math.max(Q, Qa) * 1.1;
      const row = (lab, q, m, c) => `<div class="po-bar"><span>${lab}<br>${fmt(m, 2)} kg/s</span><i style="width:${(q / mx * 100).toFixed(1)}%;background:${c}"></i><b style="color:${c}">${fmt(q, 0)} kW</b></div>`;
      bars.innerHTML = row(`Motore, ${fmt(f, f % 1 ? 1 : 0)} %`, Q, mb, C.hp) + row('APU, 80 %', Qa, ma, C.cyan);
    }
    draw();
    return {};
  };

  /* =========================================================== REGOLAZIONE: PRV, OPV, PRECOOLER */
  W.regolazione = el => {
    const svg = el.querySelector('.rg-svg');
    const ip = bindRange(el, 'p', draw), iT = bindRange(el, 'T', draw);
    const bP = el.querySelector('[data-act="prv"]'), bF = el.querySelector('[data-act="fav"]');
    let prvF = false, favF = false, off = 0;
    const g = S('g', {}, svg);
    const anim = loop(dt => { off = (off + dt * 45) % 26; g.querySelectorAll('.fl').forEach(p => p.setAttribute('stroke-dashoffset', String(-off))); });
    const TF = 30, EPS = 0.75;
    function box(x, y, w, h, label, c) {
      S('rect', { x, y, width: w, height: h, rx: 8, fill: '#13212a', stroke: c, 'stroke-width': 3 }, g);
      S('text', { x: x + w / 2, y: y + h / 2 + 8, 'text-anchor': 'middle', fill: c, 'font-size': 22, 'font-weight': 700, text: label }, g);
    }
    function draw() {
      const pin = +ip.value, Tin = +iT.value;
      out(el, 'p').textContent = `${pin} psi`; out(el, 'T').textContent = `${Tin} °C`;
      let p1 = prvF ? pin : Math.min(pin, 44);
      const opv = p1 > 75;
      const p2 = opv ? 0 : p1;
      let x = favF ? 0 : clamp((Tin - 200) / (EPS * (Tin - TF)), 0, 1);
      let Tout = Tin - EPS * x * (Tin - TF);
      const ovht = p2 > 0 && Tout > 257;
      const pout = ovht ? 0 : p2;
      g.textContent = '';
      const live = pout > 0;
      flowPath(g, 'M30,200 H200', C.hp, 12, true);
      flowPath(g, 'M280,200 H370', opv ? C.amber : C.hp, 12, !opv);
      flowPath(g, 'M450,200 H520', p2 > 0 ? C.hp : C.dim, 12, p2 > 0);
      flowPath(g, 'M700,200 H980', live ? C.green : C.dim, 12, live);
      box(200, 160, 80, 80, 'PRV', prvF ? C.amber : C.green);
      box(370, 160, 80, 80, 'OPV', opv ? C.amber : C.green);
      S('rect', { x: 520, y: 120, width: 180, height: 160, rx: 10, fill: '#13212a', stroke: C.text, 'stroke-width': 3 }, g);
      for (let i = 0; i < 6; i++) S('path', { d: `M${540 + i * 28},130 V270`, stroke: C.lp, 'stroke-width': 2, opacity: 0.5 }, g);
      S('text', { x: 712, y: 300, fill: C.text, 'font-size': 21, 'font-weight': 700, text: 'precooler' }, g);
      // aria della ventola
      flowPath(g, 'M610,20 V120', x > 0 ? C.lp : C.dim, 10, x > 0 && p2 > 0);
      flowPath(g, 'M610,280 V320', x > 0 ? C.lp : C.dim, 10, x > 0 && p2 > 0);
      valve(g, 610, 70, x > 0.02, true, favF ? C.amber : C.cyan);
      S('text', { x: 640, y: 62, fill: favF ? C.amber : C.cyan, 'font-size': 20, text: `FAV ${favF ? 'bloccata' : fmt(x * 100, 0) + ' %'}` }, g);
      S('text', { x: 640, y: 90, fill: C.soft, 'font-size': 18, text: 'aria della ventola' }, g);
      // letture
      S('text', { x: 40, y: 150, fill: C.soft, 'font-size': 20, text: `${pin} psi, ${Tin} °C` }, g);
      const val = (y, t, c) => S('text', { x: 980, y, 'text-anchor': 'end', fill: c, 'font-size': 30, 'font-weight': 700, 'font-family': 'JetBrains Mono, monospace', text: t }, g);
      if (live) { val(150, `${fmt(pout, 0)} psi`, C.green); val(256, `${fmt(Tout, 0)} °C`, Tout > 210 ? C.amber : C.green); }
      else val(150, '0 psi', C.amber);
      let m = '';
      if (opv) m = 'La PRV non regola: sopra 75 psi la OPV si chiude e protegge i condotti.';
      else if (ovht) m = `A valle del precooler ${fmt(Tout, 0)} °C, oltre 257 °C: la presa si chiude.`;
      else if (pin < 44 && !prvF) m = 'Pressione a monte troppo bassa: la PRV è tutta aperta e non arriva a 44 psi.';
      else if (favF) m = 'Senza aria della ventola il precooler non raffredda.';
      else m = 'La PRV tiene circa 44 psi; la FAV dosa l\'aria della ventola per stare a circa 200 °C.';
      S('text', { x: 40, y: 380, fill: opv || ovht ? C.amber : C.soft, 'font-size': 22, text: m }, g);
    }
    bP.addEventListener('click', () => { prvF = !prvF; bP.setAttribute('aria-pressed', String(prvF)); draw(); });
    bF.addEventListener('click', () => { favF = !favF; bF.setAttribute('aria-pressed', String(favF)); draw(); });
    draw();
    return { enter() { anim.start(); }, leave() { anim.stop(); } };
  };

  /* =========================================================== CROSSBLEED */
  W.crossbleed = el => {
    const svg = el.querySelector('.xb-svg');
    const scB = Array.from(el.querySelectorAll('[data-sc]'));
    const msg = el.closest('.slide').querySelector('.xb-msg');
    let sc = 'ok', off = 0;
    const g = S('g', {}, svg);
    const anim = loop(dt => { off = (off + dt * 45) % 26; g.querySelectorAll('.fl').forEach(p => p.setAttribute('stroke-dashoffset', String(-off))); });
    const Y = 250, XX = 560, XAPU = 430;
    const SC = {
      ok: { e1: 1, e2: 1, b1: 1, b2: 1, apu: 0, x: 0, st: 0, packs: 1, m: 'Volo normale: ogni motore alimenta il suo lato, pacco e antighiaccio dell\'ala compresi. Il crossbleed è chiuso: i due lati restano separati.' },
      e2: { e1: 1, e2: 0, b1: 1, b2: 0, apu: 0, x: 1, st: 0, packs: 1, m: 'Motore 2 spento: la sua presa si chiude. Si apre il crossbleed e il motore 1 alimenta anche il lato destro, pacco 2 e ala destra.' },
      apu: { e1: 0, e2: 0, b1: 0, b2: 0, apu: 1, x: 1, st: 0, packs: 1, m: 'A terra con l\'APU: le prese dei motori sono chiuse, la valvola dell\'APU è aperta e il crossbleed porta l\'aria anche al lato destro. Funzionano entrambi i pacchi.' },
      start: { e1: 0, e2: 0, b1: 0, b2: 0, apu: 1, x: 1, st: 1, packs: 0, m: 'Avviamento del motore 2: l\'aria dell\'APU attraversa il crossbleed e fa girare l\'avviatore. Durante l\'avviamento i pacchi si chiudono e lasciano l\'aria all\'avviatore.' },
      leak: { e1: 1, e2: 1, b1: 0, b2: 1, apu: 0, x: 0, st: 0, packs: 1, leak: 1, m: 'Perdita nell\'ala sinistra: i cavi la rilevano, si chiudono la presa del motore 1 e il crossbleed. Il lato sinistro resta senz\'aria; il pacco 2 continua a funzionare.' }
    };
    function draw() {
      const s = SC[sc];
      g.textContent = '';
      const L = s.b1 || s.apu, R = s.b2 || (s.x && L);
      const Lp = L || (s.x && s.b2);
      const cL = Lp ? C.hp : C.dim, cR = R ? C.hp : C.dim;
      // condotto di crossbleed
      flowPath(g, `M60,${Y} H${XX - 22}`, cL, 12, Lp);
      flowPath(g, `M${XX + 22},${Y} H1040`, s.x ? cL : cR, 12, s.x ? Lp : R);
      valve(g, XX, Y, s.x, false, s.x ? C.green : C.text);
      S('text', { x: XX, y: Y - 36, 'text-anchor': 'middle', fill: C.soft, 'font-size': 20, text: 'crossbleed' }, g);
      // utenze
      const user = (x, y, t, on) => { S('rect', { x: x - 90, y, width: 180, height: 50, rx: 8, fill: '#13212a', stroke: on ? C.green : C.dim, 'stroke-width': 3 }, g); S('text', { x, y: y + 33, 'text-anchor': 'middle', fill: on ? C.green : C.dim, 'font-size': 21, 'font-weight': 700, text: t }, g); };
      const p1 = s.packs && Lp, p2 = s.packs && (s.x ? Lp : R);
      flowPath(g, `M330,${Y} V120`, p1 ? cL : C.dim, 8, p1);
      flowPath(g, `M790,${Y} V120`, p2 ? (s.x ? cL : cR) : C.dim, 8, p2);
      user(330, 70, 'PACCO 1', p1); user(790, 70, 'PACCO 2', p2);
      S('text', { x: 60, y: Y - 22, fill: Lp ? C.text : C.dim, 'font-size': 20, text: 'ala sinistra' }, g);
      S('text', { x: 1040, y: Y - 22, 'text-anchor': 'end', fill: (s.x ? Lp : R) ? C.text : C.dim, 'font-size': 20, text: 'ala destra' }, g);
      // motori, prese, APU
      const eng = (x, on, t) => { S('rect', { x: x - 90, y: 470, width: 180, height: 70, rx: 30, fill: '#13212a', stroke: on ? C.green : C.dim, 'stroke-width': 3 }, g); S('text', { x, y: 513, 'text-anchor': 'middle', fill: on ? C.text : C.dim, 'font-size': 22, 'font-weight': 700, text: t }, g); };
      eng(200, s.e1, 'MOTORE 1'); eng(900, s.e2, 'MOTORE 2');
      flowPath(g, `M160,470 V${Y}`, s.b1 ? C.hp : C.dim, 10, s.b1);
      valve(g, 160, 380, s.b1, true, s.leak ? C.amber : s.b1 ? C.green : C.text);
      flowPath(g, `M860,470 V${Y}`, s.b2 ? C.hp : C.dim, 10, s.b2);
      valve(g, 860, 380, s.b2, true, s.b2 ? C.green : C.text);
      S('rect', { x: XAPU - 60, y: 470, width: 120, height: 70, rx: 10, fill: '#13212a', stroke: s.apu ? C.green : C.dim, 'stroke-width': 3 }, g);
      S('text', { x: XAPU, y: 513, 'text-anchor': 'middle', fill: s.apu ? C.text : C.dim, 'font-size': 22, 'font-weight': 700, text: 'APU' }, g);
      flowPath(g, `M${XAPU},470 V${Y}`, s.apu ? C.hp : C.dim, 10, s.apu);
      valve(g, XAPU, 380, s.apu, true, s.apu ? C.green : C.text);
      // avviatore del motore 2
      const stOn = s.st && (s.x ? Lp : R);
      flowPath(g, `M960,${Y} V470`, stOn ? C.hp : C.dim, 8, stOn);
      valve(g, 960, 380, stOn, true, stOn ? C.green : C.text);
      S('text', { x: 990, y: 386, fill: stOn ? C.green : C.dim, 'font-size': 19, text: 'avviatore' }, g);
      if (s.leak) { S('circle', { cx: 100, cy: Y, r: 26, fill: C.red, opacity: 0.35, stroke: C.red, 'stroke-width': 3 }, g); S('text', { x: 100, y: Y + 54, 'text-anchor': 'middle', fill: C.red, 'font-size': 20, 'font-weight': 700, text: 'LEAK' }, g); }
      msg.textContent = s.m;
    }
    scB.forEach(b => b.addEventListener('click', () => { sc = b.dataset.sc; pressGroup(scB, b); draw(); }));
    draw();
    return { enter() { anim.start(); }, leave() { anim.stop(); } };
  };

  /* =========================================================== L'ARIA È UNA MOLLA */
  W.molla = el => {
    const svg = el.querySelector('.ml-svg');
    const iF = bindRange(el, 'F', draw);
    const g = S('g', {}, svg);
    const F0 = 120e3, L = 200, BETA = 1500e6;
    const Aa = F0 / 0.2e6, Ao = F0 / 21e6, P0 = 0.2e6 + 101.3e3;
    function cyl(x, w, drop, label, sub, c) {
      const top = 110, bot = 330;
      const py = top + 20 + drop;
      S('rect', { x, y: py, width: w, height: bot - py, fill: c, opacity: 0.35 }, g);
      S('path', { d: `M${x},${top} V${bot} H${x + w} V${top}`, fill: 'none', stroke: C.metal, 'stroke-width': 5 }, g);
      S('rect', { x: x + 3, y: py - 16, width: w - 6, height: 16, fill: C.steel }, g);
      S('rect', { x: x + w / 2 - 70, y: py - 70, width: 140, height: 54, rx: 4, fill: C.metal }, g);
      S('text', { x: x + w / 2, y: py - 36, 'text-anchor': 'middle', fill: C.text, 'font-size': 20, 'font-weight': 700, text: `${fmt((F0 + +iF.value * 1000) / 1000, 0)} kN` }, g);
      S('path', { d: `M${x + w + 16},${top + 20} H${x + w + 40} M${x + w + 16},${py} H${x + w + 40}`, stroke: C.amber, 'stroke-width': 3 }, g);
      S('text', { x: x + w / 2, y: 372, 'text-anchor': 'middle', fill: c, 'font-size': 23, 'font-weight': 700, text: label }, g);
      S('text', { x: x + w / 2, y: 400, 'text-anchor': 'middle', fill: C.soft, 'font-size': 19, text: sub }, g);
    }
    function draw() {
      const dF = +iF.value * 1000;
      out(el, 'F').textContent = `${iF.value} kN`;
      const dpa = dF / Aa, dpo = dF / Ao;
      const xa = L * (1 - P0 / (P0 + dpa)), xo = L * dpo / BETA;
      out(el, 'xa').textContent = `${fmt(xa, 1)} mm`;
      out(el, 'xo').textContent = `${fmt(xo, 2)} mm`;
      g.textContent = '';
      S('text', { x: 40, y: 40, fill: C.soft, 'font-size': 20, text: 'camere alte 200 mm; larghezze non in scala' }, g);
      cyl(120, 380, xa, 'aria, 0,2 MPa', `cede di ${fmt(xa, 1)} mm`, C.lp);
      cyl(700, 80, xo, 'olio, 21 MPa', `cede di ${fmt(xo, 2)} mm`, C.hp);
    }
    draw();
    return {};
  };

  /* =========================================================== TURBINETTA */
  W.turbina = el => {
    const svg = el.querySelector('.tb-svg');
    const ip = bindRange(el, 'p', draw), iT = bindRange(el, 'T', draw), im = bindRange(el, 'm', draw);
    const aI = arrowHead(svg, C.hp), aO = arrowHead(svg, C.lp);
    const g = S('g', {}, svg), rot = S('g', {}, svg);
    let ang = 0, spin = 1;
    const anim = loop(dt => { ang = (ang + dt * 360 * spin) % 360; rot.setAttribute('transform', `rotate(${ang} 500 180)`); });
    for (let i = 0; i < 10; i++) { const a = i * 36 * Math.PI / 180; S('path', { d: `M${500 + 30 * Math.cos(a)},${180 + 30 * Math.sin(a)} L${500 + 95 * Math.cos(a + 0.3)},${180 + 95 * Math.sin(a + 0.3)}`, stroke: C.steel, 'stroke-width': 8, 'stroke-linecap': 'round' }, rot); }
    function draw() {
      const p = +ip.value, Ti = +iT.value, m = +im.value;
      out(el, 'p').textContent = `${p} kPa`; out(el, 'T').textContent = `${Ti} °C`; out(el, 'm').textContent = `${fmt(m, 2)} kg/s`;
      const TiK = Ti + 273.15, TuK = TiK * Math.pow(101.3 / p, 0.4 / 1.4), Tu = TuK - 273.15;
      const P = m * 1005 * (TiK - TuK) * 0.75;
      out(el, 'Tu').textContent = `${fmt(Tu, 0)} °C`; out(el, 'P').textContent = `${fmt(P / 1000, 1)} kW`;
      spin = clamp(P / 60000, 0.15, 3);
      g.textContent = '';
      S('circle', { cx: 500, cy: 180, r: 110, fill: C.metalFill, stroke: C.metal, 'stroke-width': 5 }, g);
      S('path', { d: 'M60,180 H380', stroke: C.hp, 'stroke-width': 16, 'marker-end': aI }, g);
      S('path', { d: 'M620,180 H940', stroke: C.lp, 'stroke-width': 16, 'marker-end': aO }, g);
      S('text', { x: 60, y: 140, fill: C.hp, 'font-size': 26, 'font-weight': 700, text: `${Ti} °C, ${p} kPa` }, g);
      S('text', { x: 940, y: 140, 'text-anchor': 'end', fill: C.lp, 'font-size': 26, 'font-weight': 700, text: `${fmt(Tu, 0)} °C, 101 kPa` }, g);
      S('text', { x: 500, y: 330, 'text-anchor': 'middle', fill: C.green, 'font-size': 26, 'font-weight': 700, text: `all'albero ${fmt(P / 1000, 1)} kW` }, g);
      S('text', { x: 780, y: 230, 'text-anchor': 'middle', fill: C.soft, 'font-size': 20, text: `si raffredda di ${fmt(Ti - Tu, 0)} K` }, g);
      svg.appendChild(rot);
    }
    draw();
    return { enter() { anim.start(); }, leave() { anim.stop(); } };
  };
})();
