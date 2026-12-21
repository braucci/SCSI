/* ==========================================================================
   Interattivi delle slide sull'impianto antighiaccio.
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
  const fmt = (x, d = 1) => Number(x).toFixed(d).replace('.', ',').replace('-', '\u2212');
  const fint = x => String(Math.round(x)).replace(/\B(?=(\d{3})+(?!\d))/g, '\u202F');
  const tex = (s, d) => (window.Deck && window.Deck.tex ? window.Deck.tex(s, d) : s);
  const texNum = (x, d) => Number(x).toFixed(d).replace('.', '{,}');
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const C = {
    cyan: '#43cdf5', amber: '#ffb224', green: '#3be081', red: '#ff5a4e', violet: '#b48cff',
    text: '#e6eef3', soft: '#9fb3c1', dim: '#50626f', line: '#243540', grid: '#1c2c37',
    ice: '#e9f6ff', iceEdge: '#8fc9ec', glaze: 'rgba(170,220,250,.62)', skin: '#5d7180', skinFill: '#1a2933'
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
  // profilo del bordo d'attacco: muso in (nx, ny), semispessore h a x = 1000
  const nosePath = (nx, ny, h, xe = 1000) =>
    `M${xe},${ny - h} C${nx + 0.45 * (xe - nx)},${ny - h + 2} ${nx + 0.1 * (xe - nx)},${ny - h * 0.82} ${nx},${ny} ` +
    `C${nx + 0.1 * (xe - nx)},${ny + h * 0.82} ${nx + 0.45 * (xe - nx)},${ny + h - 2} ${xe},${ny + h} Z`;

  /* =========================================================== ZONE (punti sul velivolo) */
  W.hotspot = el => {
    const dots = Array.from(el.querySelectorAll('.hs'));
    const cards = Array.from(el.querySelectorAll('.hs-card'));
    function show(id) {
      cards.forEach(c => { c.hidden = c.dataset.id !== id; });
      dots.forEach(d => d.classList.toggle('sel', d.dataset.id === id));
    }
    dots.forEach(d => {
      d.addEventListener('click', () => show(d.dataset.id));
      d.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); show(d.dataset.id); } });
    });
    return { enter() { show('0'); } };
  };

  /* =========================================================== TIPI DI GHIACCIO */
  W.tipi = el => {
    const svg = el.querySelector('.ty-svg');
    const inT = bindRange(el, 'T', update);
    const dB = Array.from(el.querySelectorAll('[data-d]'));
    const nameEl = el.querySelector('.ty-name'), descEl = el.querySelector('.ty-desc');
    let dsz = 'm';
    const NX = 360, NY = 200;
    const drops = S('g', {}, svg);
    S('path', { d: nosePath(NX, NY, 92), fill: C.skinFill, stroke: C.skin, 'stroke-width': 4 }, svg);
    const iceG = S('g', {}, svg);
    const prot = S('g', {}, svg);
    S('path', { d: 'M372,96 H560', stroke: C.green, 'stroke-width': 3, 'stroke-dasharray': '8 6' }, prot);
    S('text', { x: 466, y: 84, 'text-anchor': 'middle', fill: C.green, 'font-size': 20, text: 'zona protetta' }, prot);
    const SHAPES = {
      rime: 'M396,146 C340,158 298,184 280,200 C298,216 340,242 396,254 C376,232 368,216 368,200 C368,184 376,168 396,146 Z',
      mixed: 'M408,138 L336,112 L328,130 C320,156 312,178 298,200 C312,222 320,244 328,270 L336,288 L408,262 C380,244 370,222 368,200 C370,178 380,156 408,138 Z',
      glaze: 'M418,132 L344,78 L326,96 C328,132 340,168 324,200 C340,232 328,268 326,304 L344,322 L418,268 C384,246 372,222 370,200 C372,178 384,154 418,132 Z',
      sld: 'M392,146 C360,156 346,178 342,200 C346,222 360,244 392,254 C380,234 374,218 372,200 C374,182 380,166 392,146 Z'
    };
    function classify(T) {
      if (T < -40) return 'cryst';
      if (dsz === 'l') return 'sld';
      const f = (-T) / 20 + (dsz === 's' ? 0.25 : 0);
      return f < 0.45 ? 'glaze' : f < 0.8 ? 'mixed' : 'rime';
    }
    const TEXT = {
      rime: ['Ghiaccio bianco (rime)', 'Le gocce piccole congelano appena toccano la superficie e intrappolano aria: ghiaccio opaco, ruvido e fragile, a cuneo verso il vento. Si stacca abbastanza facilmente.'],
      mixed: ['Ghiaccio misto', 'Una parte delle gocce congela subito, un\'altra scorre prima di congelare: strati di ghiaccio bianco e trasparente, ruvido, con piccole corna.'],
      glaze: ['Ghiaccio vetroso (clear)', 'Vicino a 0 °C le gocce non congelano subito: scorrono e congelano poco più indietro. Ghiaccio trasparente, compatto e pesante, che forma corna: il più dannoso per l\'aerodinamica e il più difficile da staccare.'],
      sld: ['Gocce sopraffuse grandi (SLD)', 'Pioviggine o pioggia che gela: le gocce, pesanti, colpiscono più indietro e scorrono, formando creste di ghiaccio oltre la zona protetta.'],
      cryst: ['Solo cristalli di ghiaccio', 'Sotto circa −40 °C non c\'è più acqua liquida: i cristalli rimbalzano sulle superfici fredde senza attaccarsi.']
    };
    function update() {
      const T = +inT.value;
      out(el, 'T').textContent = `${fmt(T, 0)} °C`;
      const k = classify(T);
      iceG.textContent = ''; drops.textContent = '';
      // gocce in arrivo
      const r = k === 'cryst' ? 0 : dsz === 's' ? 3 : dsz === 'm' ? 5 : 9;
      for (let i = 0; i < 9; i++) {
        const y = 110 + i * 22.5, x0 = 40 + (i % 3) * 60;
        if (k === 'cryst') {
          S('path', { d: `M${x0},${y} h14 m-7,-7 v14 m-5,-10 l10,10 m0,-10 l-10,10`, stroke: C.cyan, 'stroke-width': 2 }, drops);
          S('path', { d: `M${x0 + 30},${y} L${NX - 20},${y}`, stroke: C.dim, 'stroke-width': 1.5, 'stroke-dasharray': '4 8' }, drops);
        } else {
          S('circle', { cx: x0, cy: y, r, fill: C.cyan }, drops);
          S('path', { d: `M${x0 + 12},${y} L${NX - 30},${y}`, stroke: C.dim, 'stroke-width': 1.5, 'stroke-dasharray': '4 8' }, drops);
        }
      }
      if (k === 'rime') S('path', { d: SHAPES.rime, fill: C.ice, stroke: '#ffffff', 'stroke-width': 2, 'stroke-dasharray': '3 3' }, iceG);
      if (k === 'mixed') {
        S('path', { d: SHAPES.mixed, fill: C.glaze, stroke: C.iceEdge, 'stroke-width': 2 }, iceG);
        S('path', { d: SHAPES.rime, fill: C.ice, opacity: 0.75, stroke: '#ffffff', 'stroke-width': 1.5, 'stroke-dasharray': '3 3', transform: 'translate(10,0) scale(0.97,0.8)', 'transform-origin': '360 200' }, iceG);
      }
      if (k === 'glaze') S('path', { d: SHAPES.glaze, fill: C.glaze, stroke: C.iceEdge, 'stroke-width': 2.5 }, iceG);
      if (k === 'sld') {
        S('path', { d: SHAPES.sld, fill: C.glaze, stroke: C.iceEdge, 'stroke-width': 2 }, iceG);
        S('path', { d: 'M566,102 L582,70 L600,100 Z', fill: C.glaze, stroke: C.iceEdge, 'stroke-width': 2 }, iceG);
        S('path', { d: 'M566,298 L582,326 L600,300 Z', fill: C.glaze, stroke: C.iceEdge, 'stroke-width': 2 }, iceG);
        S('text', { x: 612, y: 72, fill: C.amber, 'font-size': 22, 'font-weight': 700, text: 'cresta oltre la zona protetta' }, iceG);
      }
      if (k !== 'cryst' && k !== 'sld') S('text', { x: 300, y: 380, 'text-anchor': 'middle', fill: C.soft, 'font-size': 20, text: 'ghiaccio sul bordo d\'attacco' }, iceG);
      nameEl.textContent = TEXT[k][0]; descEl.textContent = TEXT[k][1];
    }
    dB.forEach(b => b.addEventListener('click', () => { dsz = b.dataset.d; pressGroup(dB, b); update(); }));
    update();
    return {};
  };

  /* =========================================================== TRAIETTORIE DELLE GOCCE */
  W.gocce = el => {
    const svg = el.querySelector('.gc-svg');
    const inD = bindRange(el, 'd', schedule), inV = bindRange(el, 'V', schedule);
    const RHO_W = 1000, MU = 1.7e-5, RHO_A = 1.225, R = 0.05;
    const CX = 700, CY = 260, RP = 110;
    const X = x => CX + x * RP, Y = y => CY + y * RP;
    const air = (x, y) => { const r2 = x * x + y * y, r4 = r2 * r2; return [1 - (x * x - y * y) / r4, -2 * x * y / r4]; };
    // linee di corrente (fisse)
    const sl = S('g', {}, svg);
    for (let y0 = -2.1; y0 <= 2.11; y0 += 0.3) {
      if (Math.abs(y0) < 0.05) continue;
      let x = -6.2, y = y0, d = `M${X(x).toFixed(1)},${Y(y).toFixed(1)}`;
      for (let i = 0; i < 1400 && x < 3.8; i++) { const [u, v] = air(x, y); const n = Math.hypot(u, v) || 1; x += 0.01 * u / n; y += 0.01 * v / n; if (i % 4 === 0) d += `L${X(x).toFixed(1)},${Y(y).toFixed(1)}`; }
      S('path', { d, fill: 'none', stroke: '#2a3f4d', 'stroke-width': 1.5 }, sl);
    }
    S('circle', { cx: CX, cy: CY, r: RP, fill: C.skinFill, stroke: C.skin, 'stroke-width': 4 }, svg);
    S('text', { x: CX, y: CY + 8, 'text-anchor': 'middle', fill: C.soft, 'font-size': 20, text: 'R = 5 cm' }, svg);
    const arc = S('path', { fill: 'none', stroke: C.amber, 'stroke-width': 10, 'stroke-linecap': 'round' }, svg);
    const trG = S('g', {}, svg), dotG = S('g', {}, svg);
    S('text', { x: 24, y: 34, fill: C.soft, 'font-size': 20, text: 'flusso d\'aria →' }, svg);
    const lgHit = S('text', { x: 24, y: 500, fill: C.amber, 'font-size': 20, text: '— gocce che colpiscono' }, svg);
    S('text', { x: 300, y: 500, fill: C.cyan, 'font-size': 20, text: '— gocce che passano oltre' }, svg);
    void lgHit;

    function traj(y0, K, Kre) {
      let x = -5.5, y = y0, [vx, vy] = air(x, y);
      const pts = [[x, y]];
      const dt = Math.min(0.004, 0.25 * K);
      for (let i = 0; i < 40000; i++) {
        const acc = (px, py, qx, qy) => {
          const [u, v] = air(px, py), wx = u - qx, wy = v - qy;
          const f = 1 + 0.15 * Math.pow(Kre * Math.hypot(wx, wy), 0.687);
          return [f / K * wx, f / K * wy];
        };
        const [ax, ay] = acc(x, y, vx, vy);
        const mx = x + 0.5 * dt * vx, my = y + 0.5 * dt * vy, mvx = vx + 0.5 * dt * ax, mvy = vy + 0.5 * dt * ay;
        const [bx, by] = acc(mx, my, mvx, mvy);
        x += dt * mvx; y += dt * mvy; vx += dt * bx; vy += dt * by;
        if ((i & 7) === 0) pts.push([x, y]);
        if (x * x + y * y <= 1) { const n = Math.hypot(x, y); pts.push([x / n, y / n]); return { hit: true, pts, th: Math.atan2(Math.abs(y), -x) }; }
        if (x > 3.6 || Math.abs(y) > 2.6) return { hit: false, pts };
      }
      return { hit: false, pts };
    }
    let raf = null, dots = [];
    function compute() {
      raf = null;
      const s = +inD.value, d = 5e-6 * Math.pow(10, 2 * s / 100), V = +inV.value;
      out(el, 'd').textContent = `${fint(d * 1e6)} µm`;
      out(el, 'V').textContent = `${V} m/s`;
      const K = RHO_W * d * d * V / (18 * MU * R);
      const Kre = RHO_A * V * d / MU;               // Re della goccia per velocità relativa unitaria
      // efficienza di raccolta: bisezione sulla goccia tangente
      let lo = 0, hi = 1.0, best = null;
      if (!traj(0.0005, K, Kre).hit) { lo = 0; hi = 0; }
      else {
        for (let it = 0; it < 16; it++) { const m = (lo + hi) / 2, t = traj(m, K, Kre); if (t.hit) { lo = m; best = t; } else hi = m; }
      }
      const E = lo, thMax = best ? best.th : 0;
      out(el, 'K').textContent = K < 10 ? fmt(K, 2) : fmt(K, 0);
      out(el, 'E').textContent = `${fmt(E * 100, 0)} %`;
      out(el, 'th').textContent = E > 0.001 ? `±${fmt(thMax * 180 / Math.PI, 0)}° dal ristagno` : 'nessun impatto';
      const a0 = Math.PI - thMax, a1 = Math.PI + thMax;
      arc.setAttribute('d', E > 0.001 ? `M${X(Math.cos(a0) * 1.04)},${Y(Math.sin(a0) * 1.04)} A${RP * 1.04},${RP * 1.04} 0 0 1 ${X(Math.cos(a1) * 1.04)},${Y(Math.sin(a1) * 1.04)}` : '');
      // traiettorie disegnate
      trG.textContent = ''; dots = [];
      for (let k = -10; k <= 10; k++) {
        const y0 = k * 0.15 + (k === 0 ? 0.0005 : 0), t = traj(y0, K, Kre);
        const pts = t.pts.map(([x, y]) => [X(x), Y(y)]);
        const dd = 'M' + pts.map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join('L');
        S('path', { d: dd, fill: 'none', stroke: t.hit ? C.amber : C.cyan, 'stroke-width': 2.5, opacity: 0.85 }, trG);
        const cum = [0];
        for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
        dots.push({ pts, cum, L: cum[cum.length - 1], ph: ((k + 10) * 0.37) % 1, el: S('circle', { r: 6, fill: t.hit ? C.amber : C.cyan }, dotG) });
      }
    }
    function schedule() { if (raf === null) raf = requestAnimationFrame(compute); }
    let tt = 0;
    const L = loop(dt => {
      tt += dt * 0.35;
      dots.forEach(o => {
        const s = ((tt + o.ph) % 1) * o.L;
        let i = 1; while (i < o.cum.length - 1 && o.cum[i] < s) i++;
        const f = (s - o.cum[i - 1]) / ((o.cum[i] - o.cum[i - 1]) || 1);
        o.el.setAttribute('cx', (o.pts[i - 1][0] + f * (o.pts[i][0] - o.pts[i - 1][0])).toFixed(1));
        o.el.setAttribute('cy', (o.pts[i - 1][1] + f * (o.pts[i][1] - o.pts[i - 1][1])).toFixed(1));
      });
    });
    compute();
    return { enter() { L.start(); }, leave() { L.stop(); } };
  };

  /* =========================================================== RISCALDAMENTO CINETICO */
  W.cinetico = el => {
    const svg = el.querySelector('.kn-svg');
    const inV = bindRange(el, 'V', update), inT = bindRange(el, 'T', update);
    const res = el.querySelector('.kn-out');
    const CP = 1005, Y = t => 250 - (t + 40) * 2.6;  // −40…+40 °C
    const th = (x, label) => {
      S('rect', { x: x - 22, y: Y(40) - 10, width: 44, height: Y(-40) - Y(40) + 20, rx: 22, fill: '#101b22', stroke: '#627684', 'stroke-width': 3 }, svg);
      const f = S('rect', { x: x - 12, width: 24, rx: 12 }, svg);
      S('text', { x, y: 292, 'text-anchor': 'middle', fill: C.soft, 'font-size': 20, text: label }, svg);
      const v = S('text', { x: x + 40, 'font-size': 26, 'font-weight': 700, fill: C.text }, svg);
      return { f, v };
    };
    [-40, -20, 0, 20, 40].forEach(t => S('text', { x: 64, y: Y(t) + 7, 'text-anchor': 'end', fill: C.soft, 'font-size': 18, 'font-family': 'JetBrains Mono, monospace', text: fmt(t, 0) }, svg));
    S('path', { d: `M80,${Y(0)} H660`, stroke: C.cyan, 'stroke-width': 2, 'stroke-dasharray': '8 6' }, svg);
    S('text', { x: 80, y: 18, fill: C.cyan, 'font-size': 18, text: 'tratteggio: 0 °C, congelamento' }, svg);
    const a = th(180, 'aria'), b = th(470, 'bordo d\'attacco');
    const arr = S('path', { fill: 'none', stroke: C.amber, 'stroke-width': 3 }, svg);
    const dLab = S('text', { 'text-anchor': 'end', fill: C.amber, 'font-size': 22, 'font-weight': 700 }, svg);
    function set(o, t, x) {
      const y = Y(clamp(t, -40, 40));
      o.f.setAttribute('y', y); o.f.setAttribute('height', Y(-40) + 10 - y);
      o.f.setAttribute('fill', t >= 0 ? C.amber : C.cyan);
      o.v.setAttribute('x', x + 34); o.v.setAttribute('y', y + 9); o.v.textContent = `${fmt(t, 1)} °C`;
    }
    function update() {
      const V = +inV.value, T = +inT.value, dT = V * V / (2 * CP), Ts = T + dT;
      out(el, 'V').textContent = `${V} m/s`; out(el, 'T').textContent = `${fmt(T, 0)} °C`;
      set(a, T, 180); set(b, Ts, 470);
      const y1 = Y(clamp(T, -40, 40)), y2 = Y(clamp(Ts, -40, 40));
      arr.setAttribute('d', `M428,${y1} H436 V${y2} H428`);
      dLab.setAttribute('x', 420); dLab.setAttribute('y', (y1 + y2) / 2 + 8); dLab.textContent = `+${fmt(dT, 1)} K`;
      res.innerHTML = tex(`\\Delta T = \\dfrac{${V}^2}{2\\cdot 1005} = ${texNum(dT, 1)}\\ \\mathrm{K}`) +
        (Ts >= 0 ? `<br>Al ristagno la parete è sopra 0 °C: lì non gela, ma l'acqua scorre e può gelare più indietro.`
                 : `<br>Anche al ristagno la parete resta sotto 0 °C: il ghiaccio si forma.`);
    }
    update();
    return {};
  };

  /* =========================================================== CURVA DI PORTANZA */
  W.portanza = el => {
    const svg = el.querySelector('.pt-svg');
    const inR = bindRange(el, 'r', update);
    const X0 = 90, X1 = 960, Y0 = 30, Y1 = 410, AMIN = -4, AMAX = 24, CMIN = 0, CMAX = 1.8;
    const px = a => X0 + (a - AMIN) / (AMAX - AMIN) * (X1 - X0);
    const py = c => Y1 - (c - CMIN) / (CMAX - CMIN) * (Y1 - Y0);
    for (let a = 0; a <= 24; a += 4) {
      S('line', { x1: px(a), y1: Y0, x2: px(a), y2: Y1, stroke: C.grid, 'stroke-width': 1.5 }, svg);
      S('text', { x: px(a), y: Y1 + 28, 'text-anchor': 'middle', fill: C.soft, 'font-size': 19, 'font-family': 'JetBrains Mono, monospace', text: String(a) }, svg);
    }
    for (let c = 0; c <= 1.8; c += 0.4) {
      S('line', { x1: X0, y1: py(c), x2: X1, y2: py(c), stroke: C.grid, 'stroke-width': 1.5 }, svg);
      S('text', { x: X0 - 12, y: py(c) + 6, 'text-anchor': 'end', fill: C.soft, 'font-size': 19, 'font-family': 'JetBrains Mono, monospace', text: fmt(c, 1) }, svg);
    }
    S('text', { x: X1, y: Y1 + 56, 'text-anchor': 'end', fill: C.soft, 'font-size': 20, text: 'angolo d\'attacco α [°]' }, svg);
    S('text', { x: 14, y: 22, fill: C.soft, 'font-size': 20, text: 'C', 'font-style': 'italic' }, svg);
    S('text', { x: 28, y: 28, fill: C.soft, 'font-size': 14, text: 'L' }, svg);
    const curve = (a, a0, CLmax) => {
      const alin = CLmax / a + a0, as = alin + 1, Dl = as - alin, ak = as - 2 * Dl, c = a / (4 * Dl);
      return al => al <= ak ? a * (al - a0) : al <= as ? CLmax - c * (as - al) * (as - al) : Math.max(0.55 * CLmax, CLmax - 0.012 * CLmax * (al - as) * (al - as) * 1.4);
    };
    const path = f => { let d = ''; for (let i = 0; i <= 280; i++) { const al = AMIN + (AMAX - AMIN) * i / 280, cl = clamp(f(al), CMIN, CMAX); d += (i ? 'L' : 'M') + px(al).toFixed(1) + ',' + py(cl).toFixed(1); } return d; };
    const clean = curve(0.1, -2, 1.6);
    S('path', { d: path(clean), fill: 'none', stroke: C.cyan, 'stroke-width': 4.5 }, svg);
    S('circle', { cx: px(15), cy: py(1.6), r: 8, fill: C.cyan }, svg);
    S('text', { x: px(15) + 14, y: py(1.6) - 12, fill: C.cyan, 'font-size': 21, 'font-weight': 700, text: 'ala pulita' }, svg);
    const iced = S('path', { fill: 'none', stroke: C.amber, 'stroke-width': 4.5, 'stroke-dasharray': '12 7' }, svg);
    const idot = S('circle', { r: 8, fill: C.amber }, svg);
    const ilab = S('text', { fill: C.amber, 'font-size': 21, 'font-weight': 700, text: 'con ghiaccio' }, svg);
    const hline = S('line', { stroke: C.amber, 'stroke-width': 1.5, 'stroke-dasharray': '4 6', x1: X0 }, svg);
    function update() {
      const r = +inR.value / 100;
      out(el, 'r').textContent = `${+inR.value} %`;
      const a = 0.1 * (1 - 0.25 * r), CLm = 1.6 * (1 - r), f = curve(a, -2, CLm);
      iced.setAttribute('d', path(f));
      const as = CLm / a - 2 + 1;
      idot.setAttribute('cx', px(as)); idot.setAttribute('cy', py(CLm));
      ilab.setAttribute('x', px(as) + 14); ilab.setAttribute('y', py(CLm) + 30);
      hline.setAttribute('y1', py(CLm)); hline.setAttribute('y2', py(CLm)); hline.setAttribute('x2', px(as));
      const Vs = Math.sqrt(2 * 200000 / (1.225 * 61 * CLm));
      out(el, 'cl').textContent = fmt(CLm, 2);
      out(el, 'vs').textContent = `${fmt(Vs, 1)} m/s (+${fmt((Vs / 57.84 - 1) * 100, 1)} %)`;
    }
    update();
    return {};
  };

  /* =========================================================== ARIA CALDA */
  W.ariacalda = el => {
    const svg = el.querySelector('.ac-svg');
    const inQ = bindRange(el, 'Q', update), inTi = bindRange(el, 'Ti', update), inTo = bindRange(el, 'To', update);
    const resEl = el.querySelector('.ac-out');
    // catena di alimentazione
    const box = (x, y, w, h, t1, t2) => {
      S('rect', { x, y, width: w, height: h, rx: 8, fill: '#101b22', stroke: '#627684', 'stroke-width': 3 }, svg);
      S('text', { x: x + w / 2, y: y + 30, 'text-anchor': 'middle', fill: C.text, 'font-size': 21, 'font-weight': 700, text: t1 }, svg);
      if (t2) S('text', { x: x + w / 2, y: y + 56, 'text-anchor': 'middle', fill: C.soft, 'font-size': 17, text: t2 }, svg);
    };
    box(10, 40, 200, 72, 'Compressore HP', 'aria spillata');
    box(10, 170, 200, 72, 'Valvola', 'di miscelazione');
    S('path', { d: 'M110,112 V170', stroke: C.amber, 'stroke-width': 6, fill: 'none' }, svg);
    S('path', { d: 'M10,300 H60 V242', stroke: C.cyan, 'stroke-width': 4, fill: 'none', 'marker-end': 'url(#arr-ac)' }, svg);
    S('text', { x: 14, y: 330, fill: C.cyan, 'font-size': 17, text: 'aria esterna' }, svg);
    const duct = S('path', { d: 'M210,206 H330 C380,206 400,200 446,200', stroke: C.amber, 'stroke-width': 8, fill: 'none' }, svg);
    const ductFlow = S('path', { d: 'M210,206 H330 C380,206 400,200 446,200', stroke: '#0c161d', 'stroke-width': 3, fill: 'none', 'stroke-dasharray': '6 14', class: 'ac-flow' }, svg);
    // bordo d'attacco
    const NX = 380, NY = 200;
    S('path', { d: nosePath(NX, NY, 150, 1000), fill: '#13222c', stroke: '#9fb3c1', 'stroke-width': 6 }, svg);
    S('path', { d: 'M560,86 L560,314', stroke: '#627684', 'stroke-width': 4 }, svg);       // longherone anteriore
    S('text', { x: 572, y: 300, fill: C.soft, 'font-size': 16, text: 'longherone' }, svg);
    const jets = S('g', {}, svg);
    [180, 150, -150, 120, -120, 95, -95].forEach(ang => {
      const a = ang * Math.PI / 180, cx = 460, cy = 200;
      const x1 = cx + 22 * Math.cos(a), y1 = cy - 22 * Math.sin(a), x2 = cx + 62 * Math.cos(a), y2 = cy - 62 * Math.sin(a);
      S('path', { d: `M${x1.toFixed(1)},${y1.toFixed(1)} L${x2.toFixed(1)},${y2.toFixed(1)}`, class: 'ac-jet', 'stroke-width': 5, 'stroke-linecap': 'round', fill: 'none' }, jets);
    });
    S('circle', { cx: 460, cy: 200, r: 18, fill: '#101b22', stroke: C.amber, 'stroke-width': 5 }, svg);
    S('text', { x: 470, y: 296, 'text-anchor': 'middle', fill: C.soft, 'font-size': 17, text: 'tubo piccolo' }, svg);
    S('path', { d: 'M466,280 L462,222', stroke: C.soft, 'stroke-width': 1.5 }, svg);
    // flusso verso lo scarico
    S('path', { d: 'M480,120 C510,110 535,104 552,100', class: 'ac-back', fill: 'none', 'stroke-width': 4, 'marker-end': 'url(#arr-hl)' }, svg);
    S('path', { d: 'M480,280 C510,290 535,296 552,300', class: 'ac-back', fill: 'none', 'stroke-width': 4, 'marker-end': 'url(#arr-hl)' }, svg);
    S('path', { d: 'M560,330 L600,372', stroke: C.soft, 'stroke-width': 4, 'marker-end': 'url(#arr-ink)' }, svg);
    S('text', { x: 612, y: 382, fill: C.soft, 'font-size': 17, text: 'scarico dalle feritoie' }, svg);
    const tIn = S('text', { x: 230, y: 190, fill: C.amber, 'font-size': 22, 'font-weight': 700 }, svg);
    const tOut = S('text', { x: 640, y: 352, fill: C.soft, 'font-size': 20, 'font-weight': 700 }, svg);
    const mOut = S('text', { x: 690, y: 210, fill: C.green, 'font-size': 30, 'font-weight': 700, 'text-anchor': 'middle' }, svg);
    S('text', { x: 690, y: 240, fill: C.soft, 'font-size': 17, 'text-anchor': 'middle', text: 'portata d\'aria calda' }, svg);
    function update() {
      const Q = +inQ.value * 1000, Ti = +inTi.value, To = +inTo.value;
      out(el, 'Q').textContent = `${+inQ.value} kW`; out(el, 'Ti').textContent = `${Ti} °C`; out(el, 'To').textContent = `${To} °C`;
      tIn.textContent = `${Ti} °C`; tOut.textContent = `${To} °C`;
      const col = Ti > 150 ? C.red : Ti > 90 ? C.amber : '#ffd27a';
      duct.setAttribute('stroke', col); jets.querySelectorAll('path').forEach(p => p.setAttribute('stroke', col));
      if (Ti - To < 10) { mOut.textContent = '—'; resEl.textContent = 'Serve una differenza di temperatura tra ingresso e scarico.'; return; }
      const m = Q / (1005 * (Ti - To));
      mOut.textContent = `${fmt(m, 3)} kg/s`;
      const m90 = To < 80 ? Q / (1005 * (90 - To)) : null;
      resEl.innerHTML = tex(`\\dot m_a = \\dfrac{${fint(Q).replace('\u202F', '\\,')}}{1005\\cdot(${Ti}-${To})} = ${texNum(m, 3)}\\ \\mathrm{kg/s}`) +
        `<br>circa ${fint(m * 3600)} kg/h.` + (m90 && Ti > 90 ? ` Con aria limitata a 90 °C servirebbero ${fmt(m90, 3)} kg/s.` : '');
    }
    update();
    return {};
  };

  /* =========================================================== ELETTROTERMICO A ZONE */
  W.elettrotermico = el => {
    const svg = el.querySelector('.et-svg');
    const inN = bindRange(el, 'N', build), inT = bindRange(el, 't', calc), inC = bindRange(el, 'T', calc);
    const bars = el.querySelector('.et-bars');
    const PS = 2, PZ = 12;
    let zones = [], ice = [], N = 6, t = 0;
    const X0 = 40, X1 = 960, YU = 70, YL = 190, HZ = 84;
    const strip = S('rect', { x: X0, y: YU + HZ, width: X1 - X0, height: YL - YU - HZ, fill: C.red }, svg);
    S('text', { x: X0, y: 40, fill: C.soft, 'font-size': 19, text: 'bordo d\'attacco visto di fronte, lungo l\'apertura' }, svg);
    S('text', { x: X1, y: YL + HZ + 40, 'text-anchor': 'end', fill: C.red, 'font-size': 18, text: 'striscia di separazione: sempre accesa' }, svg);
    const zg = S('g', {}, svg);
    const clock = S('text', { x: X0, y: YL + HZ + 40, fill: C.text, 'font-size': 19, 'font-family': 'JetBrains Mono, monospace' }, svg);
    void strip;
    function build() {
      N = +inN.value; out(el, 'N').textContent = String(N);
      zg.textContent = ''; zones = []; ice = [];
      const w = (X1 - X0) / N;
      for (let i = 0; i < N; i++) {
        const x = X0 + i * w;
        const up = S('rect', { x: x + 3, y: YU, width: w - 6, height: HZ, rx: 4, class: 'et-z' }, zg);
        const lo = S('rect', { x: x + 3, y: YL, width: w - 6, height: HZ, rx: 4, class: 'et-z' }, zg);
        const iu = S('rect', { x: x + 3, y: YU, width: w - 6, height: 0, fill: C.ice, opacity: 0.85 }, zg);
        const il = S('rect', { x: x + 3, y: YL + HZ, width: w - 6, height: 0, fill: C.ice, opacity: 0.85 }, zg);
        S('text', { x: x + w / 2, y: YU + HZ / 2 + 8, 'text-anchor': 'middle', fill: C.text, 'font-size': 20, 'font-weight': 700, text: String(i + 1) }, zg);
        zones.push([up, lo]); ice.push({ iu, il, h: 0 });
      }
      calc();
    }
    function calc() {
      const ton = +inT.value; let T = +inC.value;
      if (T < N * ton) { T = N * ton; inC.value = String(Math.ceil(T / 10) * 10); T = +inC.value; }
      out(el, 't').textContent = `${ton} s`; out(el, 'T').textContent = `${T} s`;
      const Pm = PS + PZ * N * ton / T, Pall = PS + PZ * N;
      bars.innerHTML = '';
      [['A cicli (de-ice)', Pm, C.green], ['Tutte accese (anti-ice)', Pall, C.amber]].forEach(([lab, v, c]) => {
        const r = document.createElement('div'); r.className = 'et-bar';
        r.innerHTML = `<span>${lab}</span><i style="width:${(v / Pall * 62).toFixed(1)}%;background:${c}"></i><b>${fmt(v, 1)} kW</b>`;
        bars.appendChild(r);
      });
      const r = document.createElement('p'); r.className = 'et-f';
      r.innerHTML = tex(`P_m = 2 + 12\\cdot\\dfrac{${N}\\cdot ${ton}}{${T}} = ${texNum(Pm, 1)}\\ \\mathrm{kW}`);
      bars.appendChild(r);
    }
    const L = loop(dt => {
      const ton = +inT.value, T = +inC.value, speed = T / 8;   // un ciclo dura circa 8 s
      t = (t + dt * speed) % T;
      const k = Math.floor(t / ton);
      zones.forEach((z, i) => z.forEach(r => r.classList.toggle('on', i === k)));
      ice.forEach((o, i) => {
        o.h = i === k ? Math.max(0, o.h - dt * speed * 3) : Math.min(22, o.h + dt * speed * 0.18);
        o.iu.setAttribute('y', 70 - o.h); o.iu.setAttribute('height', o.h);
        o.il.setAttribute('height', o.h);
      });
      clock.textContent = `t = ${fint(t)} s di ${T} s`;
    });
    build();
    return { enter() { L.start(); }, leave() { L.stop(); } };
  };

  /* =========================================================== BOOTS */
  W.boots = el => {
    const svg = el.querySelector('.bo-svg');
    const mB = Array.from(el.querySelectorAll('[data-m]'));
    const sldB = el.querySelector('[data-act="sld"]');
    let mode = 'fast', sld = false, ts = 0, sinceCycle = 0, inflate = 0, ridge = 0;
    const NX = 250, NY = 210;
    const iceP = S('path', { fill: 'none', stroke: C.ice, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'stroke-width': 18 }, svg);
    const wing = S('path', { d: nosePath(NX, NY, 118, 1000), fill: C.skinFill, stroke: C.skin, 'stroke-width': 4 }, svg);
    const cpts = [], WL = wing.getTotalLength();
    for (let i = 0; i <= 400; i++) { const p = wing.getPointAtLength(WL * i / 400); if (p.x <= 560 && p.x < 999) cpts.push([p.x, p.y]); }
    const BOOT = 'M' + cpts.map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join('L');
    const TOPY = cpts.length ? cpts[0][1] : 98, BOTY = cpts.length ? cpts[cpts.length - 1][1] : 322;
    iceP.setAttribute('d', BOOT);
    const boot = S('path', { d: BOOT, fill: 'none', stroke: '#2b2f33', 'stroke-width': 16, 'stroke-linecap': 'butt', 'stroke-linejoin': 'round' }, svg);
    const tubes = S('g', { opacity: 0 }, svg);
    [[300, 132], [380, 110], [470, 102], [300, 288], [380, 310], [470, 318], [256, 210]].forEach(([x, y]) => S('ellipse', { cx: x, cy: y, rx: 30, ry: 15, fill: '#3a4047', stroke: '#1d2024', 'stroke-width': 3, transform: `rotate(${y < 200 ? -10 : y > 220 ? 10 : 90} ${x} ${y})` }, tubes));
    const ridgeU = S('path', { fill: C.glaze, stroke: C.iceEdge, 'stroke-width': 2 }, svg);
    const ridgeL = S('path', { fill: C.glaze, stroke: C.iceEdge, 'stroke-width': 2 }, svg);
    const sep = S('path', { d: 'M600,80 C700,40 820,50 980,70', fill: 'none', stroke: C.amber, 'stroke-width': 3, 'stroke-dasharray': '10 8', opacity: 0 }, svg);
    const frags = S('g', {}, svg);
    S('text', { x: 300, y: 380, fill: C.soft, 'font-size': 19, text: 'boot in gomma' }, svg);
    S('path', { d: 'M360,365 L380,328', stroke: C.soft, 'stroke-width': 2 }, svg);
    const tLab = S('text', { x: 980, y: 380, 'text-anchor': 'end', fill: C.text, 'font-size': 20, 'font-family': 'JetBrains Mono, monospace' }, svg);
    const iLab = S('text', { x: 980, y: 30, 'text-anchor': 'end', fill: C.amber, 'font-size': 20, 'font-weight': 700 }, svg);
    let flying = [];
    function burst() {
      frags.textContent = ''; flying = [];
      const th = Math.max(4, 3 + sinceCycle * 0.25);
      for (let i = 0; i < 16; i++) {
        const u = i / 15, ang = Math.PI * (0.55 + 0.9 * u);
        const x = 300 + 260 * Math.max(0, Math.cos(ang) + 1) * 0.5, y = 210 + 115 * Math.sin(ang) * -1;
        const p = S('path', { d: `M0,0 l${th * 2},-${th} l${th},${th * 1.5} l-${th * 2.2},${th * 0.8} Z`, fill: C.ice, stroke: C.iceEdge, 'stroke-width': 1.5 }, frags);
        flying.push({ p, x: x + (Math.random() - 0.5) * 20, y, vx: 220 + Math.random() * 260, vy: (y < 210 ? -1 : 1) * (40 + Math.random() * 90), r: 0, vr: (Math.random() - 0.5) * 400 });
      }
    }
    function reset() { ts = 0; sinceCycle = 0; inflate = 0; ridge = 0; frags.textContent = ''; flying = []; }
    const L = loop(dt => {
      const period = mode === 'fast' ? 60 : 180, simDt = dt * 15;   // 1 min = 4 s
      ts += simDt; sinceCycle += simDt;
      if (sinceCycle >= period) { sinceCycle = 0; inflate = 1; burst(); }
      inflate = Math.max(0, inflate - dt * 1.4);
      const thick = 18 + Math.min(40, sinceCycle * 0.22) * (inflate > 0 ? 0 : 1);
      iceP.setAttribute('stroke-width', inflate > 0.6 ? 16 : thick);
      tubes.setAttribute('opacity', inflate > 0 ? Math.min(1, inflate * 1.6) : 0);
      boot.setAttribute('stroke-width', 16 + 10 * inflate);
      if (sld) ridge = Math.min(46, ridge + simDt * 0.12);
      const r = ridge;
      ridgeU.setAttribute('d', r > 0 ? `M568,${TOPY - 2} L584,${TOPY - r} L604,${TOPY - 1} Z` : '');
      ridgeL.setAttribute('d', r > 0 ? `M568,${BOTY + 2} L584,${BOTY + r * 0.7} L604,${BOTY + 1} Z` : '');
      sep.setAttribute('opacity', r > 18 ? Math.min(1, (r - 18) / 20) : 0);
      iLab.textContent = r > 18 ? 'flusso separato davanti agli alettoni' : '';
      flying.forEach(o => { o.x += o.vx * dt; o.y += o.vy * dt; o.vy += 120 * dt; o.r += o.vr * dt; o.p.setAttribute('transform', `translate(${o.x.toFixed(1)},${o.y.toFixed(1)}) rotate(${o.r.toFixed(0)})`); });
      flying = flying.filter(o => o.x < 1100);
      tLab.textContent = `ultimo ciclo: ${fint(sinceCycle)} s fa`;
    });
    mB.forEach(b => b.addEventListener('click', () => { mode = b.dataset.m; pressGroup(mB, b); sinceCycle = 0; }));
    sldB.addEventListener('click', () => { sld = !sld; sldB.setAttribute('aria-pressed', String(sld)); if (!sld) ridge = 0; });
    el.querySelector('[data-act="reset"]').addEventListener('click', reset);
    return { enter() { reset(); L.start(); }, leave() { L.stop(); } };
  };

  /* =========================================================== RILEVATORE */
  W.rilevatore = el => {
    const svg = el.querySelector('.rv-svg');
    const iB = Array.from(el.querySelectorAll('[data-i]')).filter(b => b.tagName === 'BUTTON');
    const light = el.querySelector('.rv-light');
    const X0 = 110, X1 = 980, Y0 = 50, Y1 = 330, TMAX = 120;
    const YN = 70, YS = 290;   // frequenza nominale e soglia
    const px = t => X0 + t / TMAX * (X1 - X0);
    S('line', { x1: X0, y1: YN, x2: X1, y2: YN, stroke: C.dim, 'stroke-width': 1.5, 'stroke-dasharray': '6 6' }, svg);
    S('line', { x1: X0, y1: YS, x2: X1, y2: YS, stroke: C.amber, 'stroke-width': 2, 'stroke-dasharray': '10 6' }, svg);
    S('text', { x: X0 - 10, y: YN + 6, 'text-anchor': 'end', fill: C.soft, 'font-size': 18, text: '40 kHz' }, svg);
    S('text', { x: X0 - 10, y: YN + 28, 'text-anchor': 'end', fill: C.soft, 'font-size': 15, text: 'sonda pulita' }, svg);
    S('text', { x: X0 - 10, y: YS + 6, 'text-anchor': 'end', fill: C.amber, 'font-size': 18, text: 'soglia' }, svg);
    S('line', { x1: X0, y1: Y0 - 10, x2: X0, y2: Y1 + 10, stroke: C.line, 'stroke-width': 2 }, svg);
    S('line', { x1: X0, y1: Y1 + 10, x2: X1, y2: Y1 + 10, stroke: C.line, 'stroke-width': 2 }, svg);
    [0, 30, 60, 90, 120].forEach(t => S('text', { x: px(t), y: Y1 + 36, 'text-anchor': 'middle', fill: C.soft, 'font-size': 17, 'font-family': 'JetBrains Mono, monospace', text: `${t} s` }, svg));
    S('text', { x: 20, y: 30, fill: C.soft, 'font-size': 18, text: 'frequenza di risonanza della sonda' }, svg);
    const trace = S('path', { fill: 'none', stroke: C.green, 'stroke-width': 4, 'stroke-linejoin': 'round' }, svg);
    const heat = S('g', {}, svg);
    const cursor = S('line', { y1: Y0 - 10, y2: Y1 + 10, stroke: C.soft, 'stroke-width': 1.5 }, svg);
    const cnt = S('text', { x: X1, y: 404, 'text-anchor': 'end', fill: C.text, 'font-size': 20 }, svg);
    let level = 1, t = 0, d = '', state = 'acc', y = YN, timer = 0, lastTrip = -999, trips = [];
    const RATE = [0, (YS - YN) / 40, (YS - YN) / 12];
    function reset() { t = 0; d = `M${px(0)},${YN}`; state = 'acc'; y = YN; timer = 0; lastTrip = -999; trips = []; heat.textContent = ''; }
    const L = loop(dt => {
      const sdt = dt * 6;   // 120 s simulati in 20 s
      t += sdt;
      if (t > TMAX) { reset(); }
      if (state === 'acc') { y = Math.min(YS, y + RATE[level] * sdt); if (y >= YS - 0.01 && RATE[level] > 0) { state = 'heat'; timer = 5; lastTrip = t; trips.push(t); S('rect', { x: px(t), y: Y0 - 10, width: px(5) - px(0), height: Y1 - Y0 + 20, fill: 'rgba(255,90,78,.16)' }, heat); } }
      else if (state === 'heat') { y = Math.max(YN, y - (YS - YN) / 1.5 * sdt); timer -= sdt; if (timer <= 0) { state = 'cool'; timer = 7; } }
      else { timer -= sdt; if (timer <= 0) state = 'acc'; }
      d += `L${px(t).toFixed(1)},${y.toFixed(1)}`;
      trace.setAttribute('d', d);
      cursor.setAttribute('x1', px(t)); cursor.setAttribute('x2', px(t));
      const on = t - lastTrip < 40 && lastTrip > 0;
      light.classList.toggle('on', on);
      const recent = trips.filter(x => t - x <= 60).length;
      cnt.textContent = level === 0 ? 'nessun ghiaccio: la frequenza resta a 40 kHz' : `cicli nell'ultimo minuto: ${recent}` + (state === 'heat' ? '   resistenza accesa' : '');
    });
    iB.forEach(b => b.addEventListener('click', () => { level = +b.dataset.i; pressGroup(iB, b); reset(); }));
    reset();
    return { enter() { reset(); L.start(); }, leave() { L.stop(); light.classList.remove('on'); } };
  };

  /* =========================================================== QUIZ */
  W.quiz = el => {
    const Q = [
      { q: 'Che cosa sono le gocce sopraffuse?', o: ['Acqua ancora liquida sotto 0 °C', 'Cristalli di ghiaccio molto piccoli', 'Chicchi di grandine in formazione', 'Vapore acqueo invisibile'], a: 0,
        e: 'Nelle nubi l\'acqua può restare liquida fino a circa −40 °C: congela quando urta il velivolo.' },
      { q: 'Il ghiaccio vetroso (clear) si forma soprattutto…', o: ['vicino a 0 °C, con gocce che scorrono prima di gelare', 'sotto −40 °C, con soli cristalli', 'solo a terra, con la brina notturna', 'con gocce piccolissime a −30 °C'], a: 0,
        e: 'Vicino a 0 °C la goccia non congela subito: scorre, gela più indietro e forma corna trasparenti e pesanti.' },
      { q: 'Qual è la differenza tra anti-ice e de-ice?', o: ['L\'anti-ice impedisce che il ghiaccio si formi, il de-ice lo rimuove a cicli', 'L\'anti-ice usa sempre fluidi, il de-ice sempre resistenze', 'Sono due nomi dello stesso sistema', 'Il de-ice si usa solo a terra'], a: 0,
        e: 'L\'anti-ice è acceso in continuo e non lascia formare ghiaccio; il de-ice tollera uno strato sottile e poi lo stacca.' },
      { q: 'Le gocce più grandi colpiscono il profilo…', o: ['più indietro, anche oltre la zona protetta', 'solo nel punto di ristagno', 'mai: sono deviate dal flusso', 'solo sul ventre del profilo'], a: 0,
        e: 'Per inerzia le gocce pesanti non seguono le linee di corrente: l\'area d\'impatto si allarga verso valle.' },
      { q: 'Con il ghiaccio sul bordo d\'attacco la velocità di stallo…', o: ['aumenta, perché C_L,max diminuisce', 'diminuisce, perché il profilo è più spesso', 'resta uguale', 'dipende solo dal peso'], a: 0,
        e: 'V_s è proporzionale a 1/√C_L,max: con il 30 % in meno di C_L,max cresce di circa il 19,5 %.' },
      { q: 'Il rilevatore magnetostrittivo segnala il ghiaccio perché…', o: ['la massa del ghiaccio abbassa la frequenza di risonanza dello stelo', 'il ghiaccio interrompe un raggio di luce', 'aumenta la resistenza elettrica dello stelo', 'il pilota vede lo stelo bianco'], a: 0,
        e: 'Lo stelo vibra a circa 40 kHz; il ghiaccio aggiunge massa e la frequenza scende fino alla soglia d\'allarme.' },
      { q: 'Il fluido di sghiacciamento di tipo IV…', o: ['è ispessito, verde, e dà la protezione più lunga', 'è arancione e si spruzza caldo', 'si usa solo sui velivoli sotto i 100 nodi', 'non contiene glicole'], a: 0,
        e: 'Il tipo I (arancione, caldo) sghiaccia; i tipi II e IV, ispessiti, proteggono; il IV più a lungo.' },
      { q: 'Nell\'A320 che cosa protegge l\'aria calda sulle ali?', o: ['Le tre alette esterne di ogni semiala', 'Tutto il bordo d\'attacco e i flap', 'Solo le estremità alari', 'Le cerniere degli alettoni'], a: 0,
        e: 'L\'impianto pneumatico riscalda gli slat 3, 4 e 5; le prese d\'aria dei motori hanno un impianto proprio.' },
      { q: 'Perché nel Piaggio P.180 l\'aria calda è limitata a 90 °C?', o: ['Per ridurre la fatica termica del bordo d\'attacco in lega 2024', 'Perché sopra 90 °C l\'acqua bolle', 'Per non surriscaldare la cabina', 'Perché il compressore non scalda di più'], a: 0,
        e: 'L\'aria spillata a circa 300 °C è miscelata con aria esterna: cicli termici troppo ampi affaticano la lega.' }
    ];
    const ORDER = [[2, 0, 3, 1], [1, 3, 0, 2], [3, 1, 2, 0], [0, 2, 1, 3], [1, 0, 2, 3], [2, 3, 0, 1], [3, 0, 1, 2], [1, 2, 3, 0], [0, 3, 2, 1]];
    const cnt = el.querySelector('.qz-count'), qEl = el.querySelector('.qz-q'), opts = el.querySelector('.qz-opts'), fb = el.querySelector('.qz-fb');
    const nextB = el.querySelector('[data-act="next"]'), restartB = el.querySelector('[data-act="restart"]');
    let i = 0, score = 0, answered = false;
    function show() {
      answered = false; fb.innerHTML = ''; opts.innerHTML = ''; opts.style.display = '';
      if (i >= Q.length) return final();
      const q = Q[i];
      cnt.textContent = `Domanda ${i + 1} di ${Q.length}`;
      qEl.textContent = q.q;
      ORDER[i].forEach((oi, pos) => {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'qz-opt'; b.dataset.k = 'ABCD'[pos];
        b.textContent = q.o[oi];
        b.addEventListener('click', () => answer(b, oi === q.a));
        opts.appendChild(b);
      });
      nextB.disabled = true; nextB.hidden = false;
      nextB.textContent = i === Q.length - 1 ? 'Vedi il risultato' : 'Domanda successiva';
    }
    function answer(b, ok) {
      if (answered) return;
      answered = true; if (ok) score++;
      Array.from(opts.children).forEach(x => { x.disabled = true; });
      Array.from(opts.children).find(x => x.textContent === Q[i].o[Q[i].a]).classList.add('right');
      if (!ok) b.classList.add('wrong');
      fb.innerHTML = `<b class="${ok ? 'ok' : 'no'}">${ok ? 'Esatto.' : 'Non è questa.'}</b> `;
      fb.appendChild(document.createTextNode(Q[i].e));
      nextB.disabled = false; nextB.focus({ preventScroll: true });
    }
    function final() {
      cnt.textContent = 'Risultato';
      qEl.textContent = `Hai risposto correttamente a ${score} domande su ${Q.length}.`;
      opts.style.display = 'none';
      const p = document.createElement('p'); p.className = 'qz-final'; p.textContent = `${score} / ${Q.length}`;
      fb.innerHTML = ''; fb.appendChild(p);
      const m = document.createElement('p');
      m.textContent = score >= 8 ? 'Ottimo lavoro: sul ghiaccio sei preparato.' : score >= 6 ? 'Buona preparazione: ripassa gli argomenti delle domande sbagliate.' : 'Rivediamo insieme le slide: l\'indice in basso porta a ogni argomento.';
      fb.appendChild(m); nextB.hidden = true;
    }
    nextB.addEventListener('click', () => { if (!answered) return; i++; show(); });
    restartB.addEventListener('click', () => { i = 0; score = 0; show(); });
    show();
    return {};
  };
})();
