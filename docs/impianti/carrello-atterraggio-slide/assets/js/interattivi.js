/* ==========================================================================
   Interattivi delle slide sull'carrello d'atterraggio.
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


  const G0 = 9.81, MASS = 78000;
  const MONO = 'JetBrains Mono, monospace';
  function axes(g, X0, X1, Y0, Y1) { S('path', { d: `M${X0},${Y1} V${Y0} H${X1}`, fill: 'none', stroke: C.metal, 'stroke-width': 2 }, g); }

  /* =========================================================== BARICENTRO */
  W.baricentro = el => {
    const svg = el.querySelector('.bc-svg');
    const g = S('g', {}, svg);
    const iP = bindRange(el, 'p', draw), iS = bindRange(el, 's', draw);
    const aC = arrowHead(svg, C.cyan), aA = arrowHead(svg, C.amber), aS = arrowHead(svg, C.soft);
    function draw() {
      const p = +iP.value, sh = +iS.value / 100;
      const a = (1 - sh) * p, b = sh * p, Rm = sh * MASS * G0 / 1000, Rn = (1 - sh) * MASS * G0 / 1000;
      out(el, 'p').textContent = `${fmt(p, p % 1 ? 1 : 0)} m`; out(el, 's').textContent = `${fmt(sh * 100, 0)} %`;
      out(el, 'a').textContent = `${fmt(a, 2)} m`; out(el, 'b').textContent = `${fmt(b, 2)} m`;
      out(el, 'Rm').textContent = `${fint(Rm)} kN`; out(el, 'Rn').textContent = `${fmt(Rn, 1)} kN`;
      g.textContent = '';
      const XM = 640, SC = 33, GY = 292, XN = XM - p * SC, XG = XM - a * SC;
      S('path', { d: 'M40,150 Q40,104 120,100 H860 L940,46 H975 L960,150 Q945,192 880,192 H120 Q40,192 40,150 Z', fill: '#1a2933', stroke: C.metal, 'stroke-width': 3 }, g);
      S('path', { d: 'M560,160 L700,150 L720,170 L580,176 Z', fill: '#24384a', stroke: C.metal, 'stroke-width': 2 }, g);
      const leg = (x, r) => {
        S('path', { d: `M${x},188 V${GY - r}`, stroke: C.steel, 'stroke-width': 9 }, g);
        S('circle', { cx: x, cy: GY - r, r, fill: '#22282c', stroke: C.metal, 'stroke-width': 3 }, g);
      };
      leg(XN, 16); leg(XM, 24);
      S('path', { d: `M20,${GY} H980`, stroke: C.soft, 'stroke-width': 3 }, g);
      // peso e reazioni
      S('path', { d: `M${XG},150 V${150 + 105}`, stroke: C.amber, 'stroke-width': 5, 'marker-end': aA }, g);
      S('text', { x: XG - 14, y: 236, 'text-anchor': 'end', fill: C.amber, 'font-size': 24, 'font-weight': 700, text: 'W' }, g);
      S('circle', { cx: XG, cy: 146, r: 15, fill: '#0c161d', stroke: C.amber, 'stroke-width': 3 }, g);
      S('path', { d: `M${XG},131 V161 M${XG - 15},146 H${XG + 15}`, stroke: C.amber, 'stroke-width': 2 }, g);
      const reac = (x, f, lab) => {
        const L = 30 + 150 * f;
        S('path', { d: `M${x + 40},${GY} V${GY - L}`, stroke: C.cyan, 'stroke-width': 5, 'marker-end': aC }, g);
        S('text', { x: x + 52, y: GY - L + 18, fill: C.cyan, 'font-size': 23, 'font-family': MONO, text: lab }, g);
      };
      reac(XM, sh, `${fint(Rm)} kN`); reac(XN, 1 - sh, `${fmt(Rn, 1)} kN`);
      // quote
      const dim = (xa, xb, y, lab) => {
        S('path', { d: `M${xa},${y} H${xb}`, stroke: C.soft, 'stroke-width': 2, 'marker-start': aS, 'marker-end': aS }, g);
        S('path', { d: `M${xa},${y - 14} V${y + 8} M${xb},${y - 14} V${y + 8}`, stroke: C.dim, 'stroke-width': 2 }, g);
        S('text', { x: (xa + xb) / 2, y: y + 34, 'text-anchor': 'middle', fill: C.text, 'font-size': 23, text: lab }, g);
      };
      dim(XN, XG, 318, `b = ${fmt(b, 1)} m`);
      dim(XG, XM, 318, '');
      S('text', { x: XM + 10, y: 352, fill: C.text, 'font-size': 23, text: `a = ${fmt(a, 2)} m` }, g);
    }
    draw();
    return {};
  };

  /* =========================================================== GROUND LOOP */
  W.groundloop = el => {
    const svg = el.querySelector('.gl-svg');
    const bg = S('g', {}, svg), g = S('g', {}, svg);
    S('rect', { x: 0, y: 70, width: 1000, height: 240, fill: '#16222b' }, bg);
    S('path', { d: 'M0,72 H1000 M0,308 H1000', stroke: C.text, 'stroke-width': 3 }, bg);
    S('path', { d: 'M0,190 H1000', stroke: C.text, 'stroke-width': 3, 'stroke-dasharray': '30 26', opacity: 0.6 }, bg);
    let cfg = 'tri', st = null, run = false;
    const btns = [...el.querySelectorAll('[data-c]')];
    function reset() { st = { x: 90, y: 190, th: 0, om: 0, tr: [[90, 190]], end: '' }; }
    function plane(x, y, th) {
      const p = S('g', { transform: `translate(${x},${y}) rotate(${th * 180 / Math.PI})` }, g);
      S('path', { d: 'M-62,0 H58', stroke: C.steel, 'stroke-width': 12, 'stroke-linecap': 'round' }, p);
      const wx = cfg === 'tri' ? 4 : 12;
      S('path', { d: `M${wx},-78 L${wx + 16},-78 L${wx + 22},78 L${wx + 6},78 Z`, fill: '#5d7180' }, p);
      S('path', { d: 'M-60,-26 L-50,-26 L-46,26 L-56,26 Z', fill: '#5d7180' }, p);
      const wh = cfg === 'tri' ? [[46, 0], [-14, -24], [-14, 24]] : [[-54, 0], [14, -24], [14, 24]];
      wh.forEach((w, i) => S('rect', { x: w[0] - 8, y: w[1] - 4, width: 16, height: 8, rx: 2, fill: i ? C.cyan : C.green }, p));
      S('circle', { cx: 0, cy: 0, r: 7, fill: C.amber }, p);
    }
    function draw() {
      g.textContent = '';
      if (st.tr.length > 1) S('path', { d: 'M' + st.tr.map(q => q.join(',')).join(' L'), fill: 'none', stroke: C.amber, 'stroke-width': 3, opacity: 0.7 }, g);
      plane(st.x, st.y, st.th);
      const msg = st.end || (run ? 'disturbo laterale: guarda la traiettoria' : 'premi «Disturbo laterale»');
      S('text', { x: 20, y: 42, fill: st.end ? (cfg === 'tri' ? C.green : C.red) : C.soft, 'font-size': 26, 'font-weight': 700, text: msg }, g);
      S('text', { x: 20, y: 352, fill: C.soft, 'font-size': 21, text: '● baricentro' }, g);
      S('text', { x: 200, y: 352, fill: C.cyan, 'font-size': 21, text: '■ ruote principali' }, g);
      S('text', { x: 420, y: 352, fill: C.green, 'font-size': 21, text: cfg === 'tri' ? '■ ruotino anteriore' : '■ ruotino posteriore' }, g);
    }
    const lp = loop(dt => {
      if (!run) return;
      const sg = cfg === 'tri' ? -1 : 1, k = 3.5, c = 1.2;
      for (let i = 0; i < 4; i++) {
        const h = dt / 4;
        st.om += (sg * k * st.th - c * st.om) * h;
        st.th += st.om * h;
        const V = 125 * Math.max(0.1, 1 - Math.abs(st.th) / 1.6);
        st.x += V * Math.cos(st.th) * h; st.y += V * Math.sin(st.th) * h;
      }
      st.tr.push([+st.x.toFixed(1), +st.y.toFixed(1)]);
      if (Math.abs(st.th) > 1.5) { run = false; st.end = 'ground loop: il velivolo si è girato su sé stesso'; }
      else if (st.y < 80 || st.y > 300) { run = false; st.end = 'uscita di pista'; }
      else if (st.x > 930) { run = false; st.end = cfg === 'tri' ? 'la coppia ha raddrizzato il velivolo' : 'arrivato in fondo'; }
      draw();
    });
    btns.forEach(b => b.addEventListener('click', () => { cfg = b.dataset.c; pressGroup(btns, b); run = false; reset(); draw(); }));
    el.querySelector('[data-act="go"]').addEventListener('click', () => { reset(); st.th = 0.06; st.om = 0.35; run = true; draw(); });
    reset(); draw();
    return { enter() { lp.start(); }, leave() { lp.stop(); } };
  };

  /* =========================================================== CINEMATISMO */
  W.cinematismo = el => {
    const svg = el.querySelector('.rt-svg');
    const g = S('g', {}, svg);
    const P = [520, 100], L = 215, RW = 42, D = 115, B = [344, 55], L1 = 120, Q = [650, 50], DM = 65;
    const L2 = Math.hypot(P[0] - B[0], P[1] + D - B[1]) - L1;
    const GY = P[1] + L + RW;
    let phi = 0, target = 0, emer = false, om = 0, wow = 'gnd', msg = '';
    const wbtn = [...el.querySelectorAll('[data-w]')];
    const pt = (r) => [P[0] - r * Math.sin(phi), P[1] + r * Math.cos(phi)];
    function knee(Sp) {
      const dx = Sp[0] - B[0], dy = Sp[1] - B[1], d = Math.hypot(dx, dy);
      const a = (L1 * L1 - L2 * L2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, L1 * L1 - a * a));
      const mx = B[0] + a * dx / d, my = B[1] + a * dy / d;
      const k1 = [mx + h * dy / d, my - h * dx / d], k2 = [mx - h * dy / d, my + h * dx / d];
      return k1[1] < k2[1] ? k1 : k2;
    }
    function draw() {
      g.textContent = '';
      S('rect', { x: 0, y: 0, width: 1000, height: P[1], fill: '#1a2933' }, g);
      S('path', { d: `M0,${P[1]} H1000`, stroke: C.metal, 'stroke-width': 3 }, g);
      S('rect', { x: 236, y: 26, width: 320, height: P[1] - 26, fill: '#0b141a', stroke: C.dim, 'stroke-width': 2, 'stroke-dasharray': '8 6' }, g);
      S('text', { x: 30, y: 40, fill: C.soft, 'font-size': 22, text: '← verso il muso' }, g);
      S('text', { x: 250, y: 92, fill: C.dim, 'font-size': 20, text: 'vano carrello' }, g);
      if (wow === 'gnd' && phi === 0) {
        S('path', { d: `M300,${GY} H760`, stroke: C.soft, 'stroke-width': 4 }, g);
        for (let x = 310; x < 760; x += 24) S('path', { d: `M${x},${GY} l-14,14`, stroke: C.dim, 'stroke-width': 2 }, g);
      }
      const Sp = pt(D), K = knee(Sp), A = pt(L), M = pt(DM);
      const locked = phi < 1e-4, up = phi > Math.PI / 2 - 1e-3;
      // martinetto
      const ux = (M[0] - Q[0]), uy = (M[1] - Q[1]), ul = Math.hypot(ux, uy);
      S('path', { d: `M${Q[0]},${Q[1]} L${Q[0] + ux / ul * 90},${Q[1] + uy / ul * 90}`, stroke: C.amber, 'stroke-width': 18, 'stroke-linecap': 'round' }, g);
      S('path', { d: `M${Q[0]},${Q[1]} L${M[0]},${M[1]}`, stroke: C.amber, 'stroke-width': 7 }, g);
      // gamba
      S('path', { d: `M${P[0]},${P[1]} L${pt(L - 60)[0]},${pt(L - 60)[1]}`, stroke: '#7d909d', 'stroke-width': 24, 'stroke-linecap': 'round' }, g);
      S('path', { d: `M${pt(L - 70)[0]},${pt(L - 70)[1]} L${A[0]},${A[1]}`, stroke: '#dfe8ee', 'stroke-width': 13 }, g);
      S('circle', { cx: A[0], cy: A[1], r: RW, fill: '#22282c', stroke: C.metal, 'stroke-width': 4 }, g);
      S('circle', { cx: A[0], cy: A[1], r: 12, fill: C.metal }, g);
      // controvento
      const bc = locked || up ? C.green : C.cyan;
      S('path', { d: `M${B[0]},${B[1]} L${K[0]},${K[1]} L${Sp[0]},${Sp[1]}`, fill: 'none', stroke: bc, 'stroke-width': 10, 'stroke-linejoin': 'round' }, g);
      for (const c of [P, B, Q, K, Sp, M]) S('circle', { cx: c[0], cy: c[1], r: 7, fill: '#0c161d', stroke: C.text, 'stroke-width': 3 }, g);
      // stato
      const state = locked ? 'giù e bloccato' : up ? 'su e bloccato' : 'in movimento';
      S('text', { x: 610, y: 180, fill: locked || up ? C.green : C.amber, 'font-size': 28, 'font-weight': 700, text: state }, g);
      if (locked) S('text', { x: 610, y: 214, fill: C.soft, 'font-size': 22, text: 'controvento allineato' }, g);
      S('text', { x: 610, y: 214 + (locked ? 34 : 0), fill: C.soft, 'font-size': 22, text: `sensore: ${wow === 'gnd' ? 'a terra' : 'in volo'}` }, g);
      if (msg) { const ws = msg.split(': '); ws.forEach((w, i) => S('text', { x: 610, y: 300 + i * 30, fill: C.red, 'font-size': 22, 'font-weight': 600, text: w + (i < ws.length - 1 ? ':' : '') }, g)); }
      S('text', { x: 700, y: 34, fill: C.amber, 'font-size': 20, text: 'martinetto' }, g);
      S('text', { x: 180, y: 140, fill: bc, 'font-size': 20, text: 'controvento' }, g);
    }
    const lp = loop(dt => {
      let moved = false;
      if (emer) {
        om += (-(6 * Math.sin(phi) + 1.5) - 0.8 * om) * dt; phi += om * dt; moved = true;
        if (phi <= 0) { phi = 0; om = 0; emer = false; target = 0; msg = 'agganciato: gravità e vento relativo'; }
      } else if (Math.abs(phi - target) > 1e-4) {
        const step = 0.75 * dt; phi = Math.abs(target - phi) < step ? target : phi + Math.sign(target - phi) * step; moved = true;
      }
      if (moved) draw();
    });
    el.querySelector('[data-act="up"]').addEventListener('click', () => {
      if (wow === 'gnd') { msg = 'consenso negato: il sensore dice «a terra»'; draw(); return; }
      emer = false; target = Math.PI / 2; msg = ''; draw();
    });
    el.querySelector('[data-act="down"]').addEventListener('click', () => { emer = false; target = 0; msg = ''; draw(); });
    el.querySelector('[data-act="emer"]').addEventListener('click', () => {
      if (phi === 0) { msg = 'il carrello è già giù'; draw(); return; }
      msg = 'impianto in avaria: blocco «su» sganciato'; emer = true; om = 0; draw();
    });
    wbtn.forEach(b => b.addEventListener('click', () => {
      if (b.dataset.w === 'gnd' && phi !== 0) { msg = 'col carrello retratto non si atterra: estrai prima'; draw(); return; }
      wow = b.dataset.w; pressGroup(wbtn, b); msg = ''; draw();
    }));
    draw();
    return { enter() { lp.start(); }, leave() { lp.stop(); } };
  };

  /* =========================================================== REAZIONE DELL'AMMORTIZZATORE */
  const AMM = { A: 78.5e-4, p0: 2e6, V0: 2.5e-3, gam: 1.4, KA3: 8721 };
  const Rstat = d => AMM.A * AMM.p0 * Math.pow(AMM.V0 / (AMM.V0 - AMM.A * d), AMM.gam);
  const DMAX = AMM.V0 / AMM.A;
  W.reazione = el => {
    const svg = el.querySelector('.re-svg');
    const g = S('g', {}, svg);
    const iD = bindRange(el, 'd', draw), iV = bindRange(el, 'v', draw);
    out(el, 'dm').textContent = `${fmt(DMAX * 100, 1)} cm`;
    function draw() {
      const d = +iD.value / 100, v = +iV.value;
      const Rs = Rstat(d), Rv = AMM.KA3 * v * v;
      out(el, 'd').textContent = `${fmt(d * 100, d * 100 % 1 ? 1 : 0)} cm`; out(el, 'v').textContent = `${fmt(v, 1)} m/s`;
      out(el, 'Rs').textContent = `${fmt(Rs / 1000, 1)} kN`; out(el, 'Rv').textContent = `${fmt(Rv / 1000, 1)} kN`; out(el, 'R').textContent = `${fmt((Rs + Rv) / 1000, 1)} kN`;
      g.textContent = '';
      const X0 = 100, X1 = 960, Y0 = 320, Y1 = 30, DX = 0.33, RY = 400e3;
      const X = x => X0 + x / DX * (X1 - X0), Y = r => Y0 - clamp(r, 0, RY) / RY * (Y0 - Y1);
      axes(g, X0, X1, Y0, Y1);
      for (const r of [0, 100, 200, 300, 400]) S('text', { x: X0 - 12, y: Y(r * 1e3) + 7, 'text-anchor': 'end', fill: C.soft, 'font-size': 20, text: r }, g);
      for (const x of [0, 10, 20, 30]) S('text', { x: X(x / 100), y: Y0 + 30, 'text-anchor': 'middle', fill: C.soft, 'font-size': 20, text: x }, g);
      S('text', { x: X0 + 10, y: Y1 + 6, fill: C.soft, 'font-size': 21, text: 'R [kN]' }, g);
      S('text', { x: X1, y: Y0 - 12, 'text-anchor': 'end', fill: C.soft, 'font-size': 21, text: 'δ [cm]' }, g);
      S('path', { d: `M${X(DMAX)},${Y1} V${Y0}`, stroke: C.red, 'stroke-width': 2, 'stroke-dasharray': '8 6' }, g);
      S('text', { x: X(DMAX) - 8, y: Y1 + 26, 'text-anchor': 'end', fill: C.red, 'font-size': 20, text: 'asintoto V₀/A' }, g);
      let ps = '', pt = '';
      for (let i = 0; i <= 200; i++) {
        const x = Math.min(DMAX * 0.999, i / 200 * DX);
        const rs = Rstat(x);
        if (rs > RY * 1.02 && i > 0) break;
        ps += `${i ? 'L' : 'M'}${X(x)},${Y(rs)} `; pt += `${i ? 'L' : 'M'}${X(x)},${Y(rs + Rv)} `;
      }
      S('path', { d: pt, fill: 'none', stroke: C.amber, 'stroke-width': 4 }, g);
      S('path', { d: ps, fill: 'none', stroke: C.cyan, 'stroke-width': 4 }, g);
      // punto
      const xp = X(d), ys = Y(Rs), yt = Y(Rs + Rv);
      S('path', { d: `M${xp},${Y0} V${ys}`, stroke: C.cyan, 'stroke-width': 10, opacity: 0.55 }, g);
      S('path', { d: `M${xp},${ys} V${yt}`, stroke: C.amber, 'stroke-width': 10, opacity: 0.55 }, g);
      S('circle', { cx: xp, cy: yt, r: 9, fill: C.amber }, g);
      S('circle', { cx: xp, cy: ys, r: 8, fill: C.cyan }, g);
      S('text', { x: X0 + 24, y: 70, fill: C.cyan, 'font-size': 22, 'font-weight': 600, text: 'statica (gas)' }, g);
      S('text', { x: X0 + 24, y: 100, fill: C.amber, 'font-size': 22, 'font-weight': 600, text: `statica + viscosa a ${fmt(v, 1)} m/s` }, g);
    }
    draw();
    return {};
  };

  /* =========================================================== RENDIMENTO */
  W.rendimento = el => {
    const svg = el.querySelector('.rn-svg');
    const g = S('g', {}, svg);
    const iK = bindRange(el, 'K', draw);
    const MLEG = 4000, VZ = 3.0;
    function sim(KA3) {
      let d = 0, v = VZ, W2 = 0, Rm = 0; const dt = 2e-5, pts = [[0, Rstat(0) + KA3 * v * v]];
      let n = 0;
      while (v > 0 && n < 200000) {
        const R = Rstat(d) + KA3 * v * v;
        W2 += R * v * dt; Rm = Math.max(Rm, R);
        v -= R / MLEG * dt; d += Math.max(0, v) * dt; n++;
        if (n % 40 === 0) pts.push([d, R]);
      }
      return { D: d, Rm, eta: W2 / (Rm * d), pts };
    }
    function draw() {
      const K = +iK.value, r = sim(K);
      out(el, 'K').textContent = fint(K);
      out(el, 'eta').textContent = fmt(r.eta, 2); out(el, 'D').textContent = `${fmt(r.D * 100, 1)} cm`; out(el, 'Rm').textContent = `${fmt(r.Rm / 1000, 0)} kN`;
      g.textContent = '';
      const X0 = 100, X1 = 960, Y0 = 320, Y1 = 30, DX = 0.32, RY = [150e3, 200e3, 300e3, 400e3, 500e3].find(q => q >= r.Rm * 1.33) || 500e3;
      const X = x => X0 + x / DX * (X1 - X0), Y = q => Y0 - clamp(q, 0, RY) / RY * (Y0 - Y1);
      axes(g, X0, X1, Y0, Y1);
      for (const q of [0, 0.25, 0.5, 0.75, 1].map(f => f * RY / 1e3)) S('text', { x: X0 - 12, y: Y(q * 1e3) + 7, 'text-anchor': 'end', fill: C.soft, 'font-size': 20, text: fmt(q, q % 1 ? 1 : 0) }, g);
      for (const x of [0, 10, 20, 30]) S('text', { x: X(x / 100), y: Y0 + 30, 'text-anchor': 'middle', fill: C.soft, 'font-size': 20, text: x }, g);
      S('text', { x: X0 + 10, y: Y1 + 6, fill: C.soft, 'font-size': 21, text: 'R [kN]' }, g);
      S('text', { x: X1, y: Y0 - 12, 'text-anchor': 'end', fill: C.soft, 'font-size': 21, text: 'δ [cm]' }, g);
      // rettangolo e triangolo
      S('rect', { x: X0, y: Y(r.Rm), width: X(r.D) - X0, height: Y0 - Y(r.Rm), fill: 'none', stroke: C.amber, 'stroke-width': 3, 'stroke-dasharray': '10 7' }, g);
      S('path', { d: `M${X0},${Y0} L${X(r.D)},${Y(r.Rm)}`, stroke: C.green, 'stroke-width': 2, 'stroke-dasharray': '6 6' }, g);
      // area e curva
      const line = r.pts.map((q, i) => `${i ? 'L' : 'M'}${X(q[0])},${Y(q[1])}`).join(' ');
      S('path', { d: `M${X0},${Y0} ` + line.replace(/^M/, 'L') + ` L${X(r.D)},${Y0} Z`, fill: C.cyan, opacity: 0.22 }, g);
      S('path', { d: line, fill: 'none', stroke: C.cyan, 'stroke-width': 4 }, g);
      let ps = '';
      for (let i = 0; i <= 60; i++) { const x = i / 60 * r.D; ps += `${i ? 'L' : 'M'}${X(x)},${Y(Rstat(x))} `; }
      S('path', { d: ps, fill: 'none', stroke: C.soft, 'stroke-width': 2, 'stroke-dasharray': '4 5' }, g);
      S('text', { x: X(r.D) + 10, y: Y(r.Rm) + 26, fill: C.amber, 'font-size': 22, text: 'R  × Δ' }, g);
      S('text', { x: X(r.D) + 22, y: Y(r.Rm) + 32, fill: C.amber, 'font-size': 15, text: 'MAX' }, g);
      S('text', { x: X0 + 20, y: 62, fill: C.text, 'font-size': 32, 'font-weight': 700, text: `η = ${fmt(r.eta, 2)}` }, g);
    }
    draw();
    return {};
  };

  /* =========================================================== CORSA E CARICO MASSIMO */
  W.corsa = el => {
    const svg = el.querySelector('.cs-svg');
    const g = S('g', {}, svg);
    const iV = bindRange(el, 'vz', draw), iE = bindRange(el, 'eta', draw), iN = bindRange(el, 'n', draw);
    function draw() {
      const vz = +iV.value, eta = +iE.value, n = +iN.value;
      const den = eta * (n - 1) - 1 / 3, ok = den > 0.005, D = ok ? vz * vz / (2 * G0 * den) : Infinity, R = (n - 1) * MASS * G0;
      out(el, 'vz').textContent = `${fmt(vz, 2)} m/s`; out(el, 'eta').textContent = fmt(eta, 2); out(el, 'n').textContent = fmt(n, 1);
      out(el, 'den').textContent = fmt(den, 3);
      out(el, 'D').textContent = ok ? (D > 99 ? 'oltre 99 m' : `${fmt(D, D < 1 ? 3 : 2)} m`) : 'impossibile';
      out(el, 'R').textContent = `${fint(R / 1000)} kN`;
      g.textContent = '';
      // corsa
      const Y0 = 330, PX = 176, X0 = 70;
      S('text', { x: X0, y: 26, fill: C.text, 'font-size': 24, 'font-weight': 700, text: 'Corsa' }, g);
      S('path', { d: `M${X0 + 120},${Y0} V${Y0 - 1.5 * PX}`, stroke: C.metal, 'stroke-width': 2 }, g);
      for (const m of [0, 0.5, 1, 1.5]) {
        S('path', { d: `M${X0 + 114},${Y0 - m * PX} H${X0 + 126}`, stroke: C.metal, 'stroke-width': 2 }, g);
        S('text', { x: X0 + 136, y: Y0 - m * PX + 7, fill: C.soft, 'font-size': 20, text: `${fmt(m, 1)} m` }, g);
      }
      const h = Math.min(D, 1.5) * PX, over = !ok || D > 1.5;
      S('rect', { x: X0, y: Y0 - h, width: 100, height: h, rx: 4, fill: over ? C.red : C.amber, opacity: 0.9 }, g);
      S('text', { x: X0 + 50, y: Y0 - h - 12, 'text-anchor': 'middle', fill: over ? C.red : C.text, 'font-size': 24, 'font-family': MONO, text: ok ? (D > 1.5 ? '> 1,5 m' : `${fmt(D, 2)} m`) : '∞' }, g);
      // reazione massima in pesi
      const RX0 = 330, RX1 = 960, PW = (RX1 - RX0) / 5.2;
      S('text', { x: RX0, y: 26, fill: C.text, 'font-size': 24, 'font-weight': 700, text: 'Reazione massima, in pesi del velivolo' }, g);
      S('rect', { x: RX0, y: 56, width: (n - 1) * PW, height: 48, rx: 4, fill: C.cyan }, g);
      for (let k = 0; k <= 5; k++) {
        S('path', { d: `M${RX0 + k * PW},50 V112`, stroke: C.metal, 'stroke-width': 2 }, g);
        S('text', { x: RX0 + k * PW, y: 136, 'text-anchor': 'middle', fill: C.soft, 'font-size': 20, text: `${k} W` }, g);
      }
      S('text', { x: RX0, y: 172, fill: C.cyan, 'font-size': 22, 'font-family': MONO, text: `(n − 1) mg = ${fmt(n - 1, 1)} W = ${fint(R / 1000)} kN` }, g);
      // ammissibilità
      const LX0 = RX0, LX1 = RX1, lo = -0.5, hi = 4.5, LX = q => LX0 + (clamp(q, lo, hi) - lo) / (hi - lo) * (LX1 - LX0), LY = 262;
      S('text', { x: LX0, y: 222, fill: C.text, 'font-size': 24, 'font-weight': 700, text: 'Ammissibilità: η(n − 1) − 1/3' }, g);
      S('rect', { x: LX0, y: LY - 12, width: LX(0) - LX0, height: 24, fill: C.red, opacity: 0.45 }, g);
      S('rect', { x: LX(0), y: LY - 12, width: LX1 - LX(0), height: 24, fill: C.green, opacity: 0.25 }, g);
      for (const q of [0, 1, 2, 3, 4]) S('text', { x: LX(q), y: LY + 44, 'text-anchor': 'middle', fill: C.soft, 'font-size': 20, text: q }, g);
      S('path', { d: `M${LX(den)},${LY - 24} V${LY + 24}`, stroke: ok ? C.text : C.red, 'stroke-width': 5 }, g);
      S('text', { x: LX0, y: 352, fill: ok ? (D > 1.5 ? C.amber : C.green) : C.red, 'font-size': 22, 'font-weight': 600, text: ok ? (D > 1.5 ? 'ammissibile, ma la gamba sarebbe enorme' : 'coppia (η, n) ammissibile') : 'η(n − 1) ≤ 1/3: nessuna corsa basta' }, g);
    }
    draw();
    return {};
  };

  /* =========================================================== FRENATA E ADERENZA */
  W.frenata = el => {
    const svg = el.querySelector('.fa-svg');
    const g = S('g', {}, svg);
    const iP = bindRange(el, 'p', draw);
    const mbtn = [...el.querySelectorAll('[data-mu]')];
    let mu = 0.8;
    const aR = arrowHead(svg, C.red), aA = arrowHead(svg, C.amber);
    function draw() {
      const p = +iP.value;
      const Cp = 0.35 * 60e-4 * p * 1e6 * 0.17, CF = Cp * 40, FF = CF / 0.55, N = 0.9 * MASS * G0 / 4, Fa = mu * N;
      const lock = FF > Fa, F = Math.min(FF, Fa), a = 4 * F / MASS;
      out(el, 'p').textContent = `${fmt(p, 1)} MPa`;
      out(el, 'CF').textContent = `${fmt(CF / 1000, 1)} kN·m`; out(el, 'FF').textContent = `${fint(FF / 1000)} kN`;
      out(el, 'Fa').textContent = `${fint(Fa / 1000)} kN`; out(el, 'a').textContent = `${fmt(a, 1)} m/s², ${fmt(a / G0, 2)} g`;
      g.textContent = '';
      // ruota
      const cx = 200, cy = 190, GY = 320;
      S('path', { d: `M20,${GY} H400`, stroke: C.soft, 'stroke-width': 4 }, g);
      S('circle', { cx, cy, r: 128, fill: '#22282c', stroke: C.metal, 'stroke-width': 4 }, g);
      S('circle', { cx, cy, r: 74, fill: '#1a2933', stroke: C.metal, 'stroke-width': 3 }, g);
      S('circle', { cx, cy, r: 52, fill: 'none', stroke: lock ? C.red : C.hp, 'stroke-width': 14, opacity: 0.9 }, g);
      S('path', { d: `M${cx + 92},${cy - 40} A100,100 0 0 0 ${cx + 40},${cy - 92}`, fill: 'none', stroke: C.amber, 'stroke-width': 5, 'marker-end': aA }, g);
      S('text', { x: cx + 96, y: cy - 96, fill: C.amber, 'font-size': 22, text: 'coppia frenante' }, g);
      S('path', { d: `M${cx + 20},${GY - 8} H${cx - 120}`, stroke: C.red, 'stroke-width': 6, 'marker-end': aR }, g);
      S('text', { x: 24, y: GY + 40, fill: C.red, 'font-size': 22, text: 'forza a terra' }, g);
      S('text', { x: 24, y: 40, fill: C.soft, 'font-size': 22, text: 'avanzamento →' }, g);
      // barre
      const BX = 460, K = 440 / 260e3;
      const bar = (y, lab, val, col) => {
        S('text', { x: BX, y: y - 12, fill: C.soft, 'font-size': 23, text: lab }, g);
        S('rect', { x: BX, y, width: val * K, height: 46, rx: 5, fill: col }, g);
        S('text', { x: BX + val * K + 12, y: y + 33, fill: C.text, 'font-size': 25, 'font-family': MONO, text: `${fint(val / 1000)} kN` }, g);
      };
      bar(80, 'forza frenante del freno', FF, C.amber);
      bar(190, `aderenza disponibile, μ = ${fmt(mu, 2).replace(/0$/, '')}`, Fa, C.cyan);
      const marg = (Fa - FF) / FF * 100;
      S('text', { x: BX, y: 300, fill: lock ? C.red : C.green, 'font-size': 25, 'font-weight': 700, text: lock ? 'il freno supera l’aderenza: la ruota si blocca' : `margine sull’aderenza: ${fmt(marg, 0)} %` }, g);
      if (lock) S('text', { x: BX, y: 336, fill: C.soft, 'font-size': 22, text: 'serve l’antiskid' }, g);
    }
    mbtn.forEach(b => b.addEventListener('click', () => { mu = +b.dataset.mu; pressGroup(mbtn, b); draw(); }));
    draw();
    return {};
  };

  /* =========================================================== DIMENSIONAMENTO TERMICO */
  W.termico = el => {
    const svg = el.querySelector('.te-svg');
    const g = S('g', {}, svg);
    const iV = bindRange(el, 'v', draw), iM = bindRange(el, 'm', draw);
    function draw() {
      const v = +iV.value, m = +iM.value;
      const E = 0.5 * MASS * v * v, ED = 0.8 * E / 4;
      const Ts = 20 + ED / (m * 500), Tc = 20 + ED / (m * 1200);
      out(el, 'v').textContent = `${fmt(v, 0)} m/s`; out(el, 'm').textContent = `${fmt(m, 0)} kg`;
      out(el, 'E').textContent = `${fmt(E / 1e6, 0)} MJ`; out(el, 'ED').textContent = `${fmt(ED / 1e6, 1)} MJ`;
      g.textContent = '';
      const Y0 = 320, Y1 = 40, TM = 1500, Y = t => Y0 - clamp(t, 0, TM) / TM * (Y0 - Y1);
      for (const [t, lab] of [[500, 'frenata normale, fino a 500 °C'], [1000, 'decollo abortito, oltre 1000 °C']]) {
        S('path', { d: `M30,${Y(t)} H960`, stroke: t === 500 ? C.amber : C.red, 'stroke-width': 2, 'stroke-dasharray': '8 6' }, g);
        S('text', { x: 30, y: Y(t) - 10, fill: t === 500 ? C.amber : C.red, 'font-size': 21, text: lab }, g);
      }
      const therm = (x, T, lab) => {
        S('rect', { x: x - 22, y: Y1 - 10, width: 44, height: Y0 - Y1 + 20, rx: 22, fill: '#13212a', stroke: C.metal, 'stroke-width': 3 }, g);
        const hot = T > 1000 ? C.red : T > 500 ? C.hp : C.amber;
        S('rect', { x: x - 12, y: Y(T), width: 24, height: Y0 + 10 - Y(T), rx: 12, fill: hot }, g);
        S('circle', { cx: x, cy: Y0 + 26, r: 30, fill: hot }, g);
        S('text', { x: x + 46, y: Y(T) + 8, fill: C.text, 'font-size': 26, 'font-family': MONO, text: T > TM ? `> ${fint(TM)} °C` : `${fint(T)} °C` }, g);
        S('text', { x: x + 46, y: Y0 + 36, fill: C.soft, 'font-size': 23, text: lab }, g);
      };
      therm(560, Ts, 'acciaio');
      therm(800, Tc, 'carbonio');
    }
    draw();
    return {};
  };

  /* =========================================================== ANTISKID */
  const muS = (s, k) => k * 0.9 * Math.sin(1.65 * Math.atan(12 * s));
  function brakeSim(mode, surf) {
    const mw = 19500, N = 172e3, R = 0.55, I = 80, kT = 14.28e3, pmax = 8, tau = 0.03, dt = 2e-4;
    let v = 70, w = v / R, x = 0, t = 0, p = 0, pc = 0, st = 0, psig = 0, h = 0, integ = 0, lk = 0, next = 0;
    const H = [];
    while (v > 0.5 && t < 70) {
      const s = Math.max(0, (v - w * R) / v), f = muS(s, surf) * N;
      let wd = (f * R - kT * p) / I;
      if (w <= 0 && wd < 0) wd = 0;
      if (mode === 'none') pc = pmax;
      else if (mode === 'old') {
        if (st === 0) { pc = Math.min(pmax, pc + 6 * dt); if (-wd > (G0 / R) * 1.5) { psig = p; pc = 0.8 * psig; st = 1; h = 0; } }
        else { h += dt; if (s < 0.08 || h > 0.3) st = 0; }
      } else {
        const e = (0.12 - s) * v / 70; integ += e * dt; pc = Math.min(pmax, Math.max(0, 20 * e + 300 * integ));
      }
      p += (pc - p) / tau * dt; w = Math.max(0, w + wd * dt); v -= f / mw * dt; x += v * dt; t += dt;
      if (s > 0.9) lk += dt;
      if (t >= next) { H.push([t, v, w * R, p, s > 0.9]); next += 0.02; }
    }
    H.push([t, 0, 0, p, false]);
    return { H, x, t, lk };
  }
  W.antiskid = el => {
    const svg = el.querySelector('.as-svg');
    const g = S('g', {}, svg);
    const mb = [...el.querySelectorAll('[data-m]')], sb = [...el.querySelectorAll('[data-s]')];
    let mode = 'none', surf = 1, res = null, shown = 0;
    const X0 = 80, X1 = 960, VY0 = 250, VY1 = 40, PY0 = 345, PY1 = 285;
    function draw() {
      g.textContent = '';
      const tm = res ? Math.max(10, Math.ceil(res.t / 10) * 10) : 20;
      const X = t => X0 + t / tm * (X1 - X0), VY = v => VY0 - v / 70 * (VY0 - VY1), PY = p => PY0 - p / 8 * (PY0 - PY1);
      axes(g, X0, X1, VY0, VY1);
      S('path', { d: `M${X0},${PY1} V${PY0} H${X1}`, fill: 'none', stroke: C.metal, 'stroke-width': 2 }, g);
      for (const v of [0, 35, 70]) S('text', { x: X0 - 10, y: VY(v) + 7, 'text-anchor': 'end', fill: C.soft, 'font-size': 19, text: v }, g);
      for (let t = 0; t < tm - 1e-6; t += tm / 5) S('text', { x: X(t), y: PY0 + 26, 'text-anchor': 'middle', fill: C.soft, 'font-size': 19, text: fmt(t, 0) }, g);
      S('text', { x: X0 + 10, y: VY1 - 12, fill: C.soft, 'font-size': 20, text: 'velocità [m/s]' }, g);
      S('text', { x: X1, y: PY0 + 26, 'text-anchor': 'end', fill: C.soft, 'font-size': 19, text: 't [s]' }, g);
      S('text', { x: X0 + 10, y: PY1 - 8, fill: C.amber, 'font-size': 19, text: 'pressione ai freni' }, g);
      S('text', { x: X1 - 10, y: VY1 + 10, 'text-anchor': 'end', fill: C.text, 'font-size': 20, text: '— velivolo' }, g);
      S('text', { x: X1 - 10, y: VY1 + 36, 'text-anchor': 'end', fill: C.cyan, 'font-size': 20, text: '— ruota' }, g);
      S('text', { x: X1 - 10, y: VY1 + 62, 'text-anchor': 'end', fill: C.red, 'font-size': 20, text: '— ruota bloccata' }, g);
      if (!res) { S('text', { x: 300, y: 160, fill: C.soft, 'font-size': 26, text: 'scegli sistema e pista, poi «Frena»' }, g); return; }
      const H = res.H.slice(0, shown);
      if (H.length < 2) return;
      S('path', { d: H.map((q, i) => `${i ? 'L' : 'M'}${X(q[0])},${VY(q[1])}`).join(' '), fill: 'none', stroke: C.text, 'stroke-width': 3 }, g);
      S('path', { d: H.map((q, i) => `${i ? 'L' : 'M'}${X(q[0])},${VY(q[2])}`).join(' '), fill: 'none', stroke: C.cyan, 'stroke-width': 2 }, g);
      let seg = '';
      H.forEach((q, i) => { if (q[4]) seg += `${seg && H[i - 1] && H[i - 1][4] ? 'L' : 'M'}${X(q[0])},${VY(q[2])} `; });
      if (seg) S('path', { d: seg, fill: 'none', stroke: C.red, 'stroke-width': 6 }, g);
      S('path', { d: H.map((q, i) => `${i ? 'L' : 'M'}${X(q[0])},${PY(q[3])}`).join(' '), fill: 'none', stroke: C.amber, 'stroke-width': 2 }, g);
    }
    const lp = loop(dt => {
      if (!res || shown >= res.H.length) return;
      shown = Math.min(res.H.length, shown + Math.ceil(res.H.length * dt / 4));
      draw();
      if (shown >= res.H.length) {
        out(el, 'x').textContent = res.t >= 69.9 ? 'oltre la simulazione' : `${fint(res.x)} m`;
        out(el, 'lk').textContent = `${fmt(res.lk, 1)} s su ${fmt(res.t, 1)} s`;
      }
    });
    function clear() { res = null; shown = 0; out(el, 'x').textContent = '—'; out(el, 'lk').textContent = '—'; draw(); }
    mb.forEach(b => b.addEventListener('click', () => { mode = b.dataset.m; pressGroup(mb, b); clear(); }));
    sb.forEach(b => b.addEventListener('click', () => { surf = +b.dataset.s; pressGroup(sb, b); clear(); }));
    el.querySelector('[data-act="go"]').addEventListener('click', () => { res = brakeSim(mode, surf); shown = 1; out(el, 'x').textContent = '…'; out(el, 'lk').textContent = '…'; draw(); });
    clear();
    return { enter() { lp.start(); }, leave() { lp.stop(); } };
  };

  /* =========================================================== SPAZIO DI ARRESTO */
  W.arresto = el => {
    const svg = el.querySelector('.ar-svg');
    const g = S('g', {}, svg);
    const iV = bindRange(el, 'v', draw);
    function draw() {
      const v = +iV.value;
      out(el, 'v').textContent = `${fmt(v, 0)} m/s`;
      g.textContent = '';
      const BX = 300, K = 560 / 2800;
      S('path', { d: `M${BX},20 V320`, stroke: C.metal, 'stroke-width': 2 }, g);
      for (const m of [0, 1000, 2000]) {
        S('path', { d: `M${BX + m * K},300 V312`, stroke: C.metal, 'stroke-width': 2 }, g);
        S('text', { x: BX + m * K, y: 334, 'text-anchor': 'middle', fill: C.soft, 'font-size': 19, text: `${fint(m)} m` }, g);
      }
      [[0.9, 'asciutta, μ = 0,9', C.green], [0.7, 'bagnata, μ = 0,7', C.cyan], [0.15, 'ghiaccio, μ = 0,15', C.red]].forEach(([mu, lab, col], i) => {
        const y = 40 + i * 90, s = v * v / (2 * mu * G0), w = Math.min(s, 2800) * K;
        S('text', { x: BX - 16, y: y + 22, 'text-anchor': 'end', fill: C.text, 'font-size': 23, text: lab }, g);
        S('text', { x: BX - 16, y: y + 50, 'text-anchor': 'end', fill: C.soft, 'font-size': 20, text: `a = ${fmt(mu * G0, 1)} m/s²` }, g);
        S('rect', { x: BX, y, width: w, height: 52, rx: 5, fill: col, opacity: 0.85 }, g);
        S('text', { x: BX + w + 12, y: y + 36, fill: C.text, 'font-size': 26, 'font-family': MONO, text: s > 2800 ? `${fint(s)} m →` : `${fint(s)} m` }, g);
      });
    }
    draw();
    return {};
  };
})();
