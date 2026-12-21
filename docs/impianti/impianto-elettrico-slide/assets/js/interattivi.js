/* ==========================================================================
   Interattivi delle slide: ogni widget si attiva quando la sua slide entra
   in scena (enter) e si ferma quando esce (leave).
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
  const fmt = (x, d = 1) => Number(x).toFixed(d).replace('.', ',');
  const fint = x => String(Math.round(x)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  const sig = x => (x >= 100 ? fmt(x, 0) : x >= 10 ? fmt(x, 1) : x >= 1 ? fmt(x, 2) : fmt(x, 3));
  const tex = (s, d) => (window.Deck && window.Deck.tex ? window.Deck.tex(s, d) : s);
  const texNum = (x, d) => fmt(x, d).replace(',', '{,}');
  const C = {
    cyan: '#43cdf5', amber: '#ffb224', green: '#3be081', magenta: '#ff74d9', violet: '#b48cff',
    text: '#e6eef3', soft: '#9fb3c1', dim: '#50626f', line: '#243540', grid: '#1c2c37'
  };
  function loop(fn) {
    let id = null, last = 0;
    const tick = now => { const dt = last ? Math.min(0.05, (now - last) / 1000) : 0; last = now; fn(dt); id = requestAnimationFrame(tick); };
    return {
      start() { if (id === null) { last = 0; id = requestAnimationFrame(tick); } },
      stop() { if (id !== null) { cancelAnimationFrame(id); id = null; } }
    };
  }
  function bindRange(el, name, cb) {
    const input = el.querySelector(`[data-i="${name}"]`);
    input.addEventListener('input', cb);
    return input;
  }
  function pressGroup(buttons, active) { buttons.forEach(b => b.setAttribute('aria-pressed', String(b === active))); }

  /* =========================================================== UTENZE */
  W.hotspot = el => {
    const dots = Array.from(el.querySelectorAll('.hs'));
    const cards = Array.from(el.querySelectorAll('.hs-card'));
    function show(id) {
      cards.forEach(c => { c.hidden = c.dataset.id !== id; });
      dots.forEach(d => d.classList.toggle('sel', d.dataset.id === id));
    }
    dots.forEach(d => {
      d.addEventListener('click', () => show(d.dataset.id));
      d.addEventListener('keydown', e => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); show(d.dataset.id); }
      });
    });
    return { enter() { show('0'); } };
  };

  /* ===================================================== ARCHITETTURA */
  W.architettura = el => {
    const btns = Array.from(el.querySelectorAll('.seg-b'));
    const modes = el.querySelectorAll('.arch-mode');
    const caps = el.querySelectorAll('.arch-cap');
    function set(m) {
      btns.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mode === m)));
      modes.forEach(g => g.classList.toggle('on', g.dataset.mode === m));
      caps.forEach(c => { c.hidden = c.dataset.mode !== m; });
    }
    btns.forEach(b => b.addEventListener('click', () => set(b.dataset.mode)));
    set('ac');
    return { enter() { set('ac'); } };
  };

  /* ================================================ MASSA DEI CAVI */
  W.cavimassa = el => {
    const RHO = 0.0172, GAMMA = 8960, VS = [28, 115, 270, 540];
    const rows = el.querySelector('.cm-rows');
    const out = n => el.querySelector(`[data-o="${n}"]`);
    const inP = bindRange(el, 'P', update), inL = bindRange(el, 'L', update), inK = bindRange(el, 'k', update);
    const R = VS.map(V => {
      const r = document.createElement('div');
      r.className = 'cm-row';
      r.innerHTML = `<span class="v">${V} V</span><span class="i"></span><span class="s"></span><div class="cm-bar"><i></i><b></b></div>`;
      rows.appendChild(r);
      return { V, r, i: r.querySelector('.i'), s: r.querySelector('.s'), bar: r.querySelector('.cm-bar i'), lab: r.querySelector('.cm-bar b') };
    });
    function update() {
      const P = +inP.value * 1000, L = +inL.value, k = +inK.value / 100;
      out('P').textContent = `${inP.value} kW`;
      out('L').textContent = `${L} m`;
      out('k').textContent = `${fmt(+inK.value, +inK.value % 1 ? 1 : 0)} %`;
      const res = R.map(o => {
        const I = P / o.V, S2 = RHO * L * P / (k * o.V * o.V), m = GAMMA * S2 * 1e-6 * L;
        return { o, I, S2, m };
      });
      const mMax = res[0].m;
      res.forEach(({ o, I, S2, m }) => {
        o.i.textContent = `${I >= 100 ? fmt(I, 0) : fmt(I, 1)} A`;
        o.s.textContent = `${sig(S2)} mm²`;
        const w = Math.max(0.4, (m / mMax) * 70);
        o.bar.style.width = w + '%';
        o.lab.style.left = `calc(${w}% + 14px)`;
        const ratio = mMax / m;
        o.lab.innerHTML = `${sig(m)} kg` + (o.V === 28 ? '' : `<span class="ratio">${fmt(ratio, ratio < 100 ? 1 : 0)} volte meno</span>`);
      });
    }
    update();
    return {};
  };

  /* ======================================================== 400 Hz */
  W.f400 = el => {
    const RHO = 1.72e-8, MU0 = 4e-7 * Math.PI;
    const input = bindRange(el, 'f', update);
    const out = n => el.querySelector(`[data-o="${n}"]`);
    const verdict = el.querySelector('.f4-verdict');
    const core = el.querySelector('.core'), skin = el.querySelector('.skin'), rpm = el.querySelector('.rpm');
    el.querySelectorAll('.f4-ticks button').forEach(b => b.addEventListener('click', () => { input.value = b.dataset.f; update(); }));

    // nucleo
    const coreOuter = S('path', { fill: '#7d8e9a', 'fill-rule': 'evenodd' }, core);
    const coilL = S('rect', { fill: '#c97b2e', rx: 4 }, core);
    const coilR = S('rect', { fill: '#c97b2e', rx: 4 }, core);
    // effetto pelle: conduttore di raggio 10 mm
    const RP = 95, PXMM = RP / 10;
    S('circle', { cx: 150, cy: 120, r: RP, fill: '#1d2f3a' }, skin);
    const ring = S('circle', { cx: 150, cy: 120, fill: 'none', stroke: '#c97b2e' }, skin);
    S('circle', { cx: 150, cy: 120, r: RP, fill: 'none', stroke: '#9fb3c1', 'stroke-width': 2 }, skin);
    S('text', { x: 150, y: 234, 'text-anchor': 'middle', fill: C.soft, 'font-size': 20, text: 'conduttore Ø 20 mm' }, skin);
    // giri: barra 0–25 000
    S('rect', { x: 30, y: 150, width: 240, height: 22, rx: 3, fill: '#1d2f3a' }, rpm);
    const rpmBar = S('rect', { x: 30, y: 150, height: 22, rx: 3, fill: C.green }, rpm);
    [0, 12000, 24000].forEach(v => {
      const x = 30 + 240 * v / 25000;
      S('line', { x1: x, y1: 178, x2: x, y2: 188, stroke: C.soft, 'stroke-width': 2 }, rpm);
      S('text', { x, y: 212, 'text-anchor': 'middle', fill: C.soft, 'font-size': 20, text: fint(v) }, rpm);
    });
    const rotor = S('g', {}, rpm);
    S('circle', { cx: 150, cy: 72, r: 52, fill: '#1d2f3a', stroke: C.soft, 'stroke-width': 2 }, rotor);
    ['N', 'S', 'N', 'S'].forEach((p, i) => {
      const a = i * Math.PI / 2 - Math.PI / 2;
      S('text', { x: 150 + 32 * Math.cos(a), y: 72 + 32 * Math.sin(a) + 7, 'text-anchor': 'middle', fill: p === 'N' ? C.amber : C.cyan, 'font-size': 20, 'font-weight': 700, text: p }, rotor);
    });
    let ang = 0, f = 400;
    const L = loop(dt => {
      ang = (ang + dt * 360 * (f / 400) * 0.6) % 360;
      rotor.setAttribute('transform', `rotate(${ang.toFixed(2)} 150 72)`);
    });

    function update() {
      f = +input.value;
      out('f').textContent = `${f} Hz`;
      // nucleo: area ∝ 1/f, spessore ∝ 1/√f
      const t = 60 * Math.sqrt(50 / f);
      const wx0 = 110, wx1 = 190, wy0 = 65, wy1 = 175;
      coreOuter.setAttribute('d', `M${wx0 - t},${wy0 - t} H${wx1 + t} V${wy1 + t} H${wx0 - t} Z M${wx0},${wy0} V${wy1} H${wx1} V${wy0} Z`);
      coilL.setAttribute('x', wx0 - t - 10); coilL.setAttribute('width', t + 20); coilL.setAttribute('y', 88); coilL.setAttribute('height', 64);
      coilR.setAttribute('x', wx1 - 10); coilR.setAttribute('width', t + 20); coilR.setAttribute('y', 88); coilR.setAttribute('height', 64);
      out('A').textContent = `${fmt(5000 / f, 1)} % di quella a 50 Hz`;
      // effetto pelle
      const d = Math.sqrt(RHO / (Math.PI * f * MU0)) * 1000;
      const w = Math.min(RP, d * PXMM);
      ring.setAttribute('r', RP - w / 2); ring.setAttribute('stroke-width', w);
      out('d').textContent = `${fmt(d, 1)} mm`;
      // giri del generatore, 2 paia di poli
      const n = 60 * f / 2;
      rpmBar.setAttribute('width', 240 * Math.min(n, 25000) / 25000);
      rpmBar.setAttribute('fill', n > 16000 ? C.amber : C.green);
      out('n').textContent = `${fint(n)} giri/min`;
      let v;
      if (f < 150) v = 'Trasformatori e generatori pesanti: va bene per la rete di terra, dove il peso non conta.';
      else if (f < 350) v = 'Le macchine si alleggeriscono, ma si può ancora guadagnare.';
      else if (f <= 450) v = 'Il compromesso dell\'aeronautica: macchine leggere, con effetto pelle, reattanza delle linee e giri del generatore ancora accettabili.';
      else v = 'Macchine ancora più leggere, ma crescono effetto pelle, reattanza delle linee (X = 2πfL) e sollecitazioni sul rotore.';
      verdict.textContent = v;
    }
    update();
    return { enter() { L.start(); }, leave() { L.stop(); } };
  };

  /* ======================================================== TRIFASE */
  W.trifase = (el, api) => {
    const svg = el.querySelector('.tf-svg');
    const cx = 190, cy = 210, A = 100, X0 = 420, X1 = 1050, WD = X1 - X0, PB = 505, KP = 60;
    const PH = [0, 2 * Math.PI / 3, 4 * Math.PI / 3];
    const COL = [C.cyan, C.amber, C.violet];
    const NAME = ['A', 'B', 'C'];
    let playing = true, showConc = false, showPow = false, t = 0;

    // assi
    S('circle', { cx, cy, r: A, fill: 'none', stroke: C.dim, 'stroke-width': 2, 'stroke-dasharray': '4 6' }, svg);
    S('line', { x1: cx - 180, y1: cy, x2: cx + 180, y2: cy, stroke: C.line, 'stroke-width': 2 }, svg);
    S('line', { x1: cx, y1: cy - 190, x2: cx, y2: cy + 190, stroke: C.line, 'stroke-width': 2 }, svg);
    S('line', { x1: X0, y1: cy, x2: X1, y2: cy, stroke: C.line, 'stroke-width': 2 }, svg);
    S('text', { x: X1, y: cy + 28, 'text-anchor': 'end', fill: C.soft, 'font-size': 18, text: 'un periodo' }, svg);
    S('text', { x: 20, y: 30, fill: C.soft, 'font-size': 19, text: 'fasori rotanti' }, svg);
    S('text', { x: X0, y: 30, fill: C.soft, 'font-size': 19, text: 'tensioni nel tempo' }, svg);

    const wavePath = fn => { let d = ''; for (let i = 0; i <= 240; i++) { const u = i / 240; d += (i ? 'L' : 'M') + (X0 + u * WD).toFixed(1) + ',' + fn(2 * Math.PI * u).toFixed(1); } return d; };
    PH.forEach((p, k) => S('path', { d: wavePath(th => cy - A * Math.sin(th - p)), fill: 'none', stroke: COL[k], 'stroke-width': 3.5, opacity: .9 }, svg));
    const concWave = S('path', { d: wavePath(th => cy - Math.sqrt(3) * A * Math.sin(th + Math.PI / 6)), fill: 'none', stroke: C.magenta, 'stroke-width': 3, 'stroke-dasharray': '10 6' }, svg);

    // potenza
    const powG = S('g', {}, svg);
    S('line', { x1: X0, y1: PB, x2: X1, y2: PB, stroke: C.line, 'stroke-width': 2 }, powG);
    PH.forEach((p, k) => S('path', { d: wavePath(th => PB - KP * Math.pow(Math.sin(th - p), 2)), fill: 'none', stroke: COL[k], 'stroke-width': 2, opacity: .7 }, powG));
    S('line', { x1: X0, y1: PB - 1.5 * KP, x2: X1, y2: PB - 1.5 * KP, stroke: C.text, 'stroke-width': 4 }, powG);
    S('text', { x: X1, y: PB - 1.5 * KP - 10, 'text-anchor': 'end', fill: C.text, 'font-size': 19, text: 'potenza totale: costante' }, powG);
    S('text', { x: 20, y: 432, fill: C.soft, 'font-size': 19, text: 'potenza istantanea' }, powG);
    S('text', { x: 20, y: 456, fill: C.soft, 'font-size': 19, text: 'delle tre fasi (carico resistivo)' }, powG);

    // cursore e fasori
    const cursor = S('line', { y1: cy - 190, y2: PB, stroke: C.soft, 'stroke-width': 2 }, svg);
    const proj = PH.map((_, k) => S('line', { stroke: COL[k], 'stroke-width': 1.5, 'stroke-dasharray': '3 5', opacity: .8 }, svg));
    const ph = PH.map((_, k) => ({
      line: S('line', { x1: cx, y1: cy, stroke: COL[k], 'stroke-width': 5, 'stroke-linecap': 'round' }, svg),
      head: S('polygon', { fill: COL[k] }, svg),
      dot: S('circle', { r: 7, fill: COL[k] }, svg),
      lab: S('text', { fill: COL[k], 'font-size': 24, 'font-weight': 700, 'text-anchor': 'middle', text: NAME[k] }, svg)
    }));
    const conc = {
      line: S('line', { x1: cx, y1: cy, stroke: C.magenta, 'stroke-width': 4, 'stroke-dasharray': '10 6' }, svg),
      head: S('polygon', { fill: C.magenta }, svg),
      lab: S('text', { fill: C.magenta, 'font-size': 22, 'font-weight': 700, 'text-anchor': 'middle', text: 'AB' }, svg),
      dot: S('circle', { r: 7, fill: C.magenta }, svg)
    };
    const readout = S('text', { x: 20, y: 506, fill: C.text, 'font-size': 21 }, svg);

    function arrow(o, x2, y2) {
      o.line.setAttribute('x2', x2); o.line.setAttribute('y2', y2);
      const dx = x2 - cx, dy = y2 - cy, l = Math.hypot(dx, dy) || 1, ux = dx / l, uy = dy / l;
      const bx = x2 - 18 * ux, by = y2 - 18 * uy;
      o.head.setAttribute('points', `${x2},${y2} ${bx - 8 * uy},${by + 8 * ux} ${bx + 8 * uy},${by - 8 * ux}`);
      o.lab.setAttribute('x', x2 + 24 * ux); o.lab.setAttribute('y', y2 + 24 * uy + 8);
    }
    function draw() {
      const th = (2 * Math.PI * t / 4) % (2 * Math.PI);
      const u = th / (2 * Math.PI), xc = X0 + u * WD;
      cursor.setAttribute('x1', xc); cursor.setAttribute('x2', xc);
      PH.forEach((p, k) => {
        const x2 = cx + A * Math.cos(th - p), y2 = cy - A * Math.sin(th - p);
        arrow(ph[k], x2, y2);
        ph[k].dot.setAttribute('cx', xc); ph[k].dot.setAttribute('cy', y2);
        proj[k].setAttribute('x1', x2); proj[k].setAttribute('y1', y2); proj[k].setAttribute('x2', xc); proj[k].setAttribute('y2', y2);
      });
      const r3 = Math.sqrt(3) * A, xa = cx + r3 * Math.cos(th + Math.PI / 6), ya = cy - r3 * Math.sin(th + Math.PI / 6);
      arrow(conc, xa, ya);
      conc.dot.setAttribute('cx', xc); conc.dot.setAttribute('cy', ya);
    }
    function vis() {
      [concWave, conc.line, conc.head, conc.lab, conc.dot].forEach(e => e.style.display = showConc ? '' : 'none');
      powG.style.display = showPow ? '' : 'none';
      readout.textContent = showConc ? 'Vf = 115 V    Vc = √3 · 115 ≈ 199,2 V' : 'Vf = 115 V efficaci, 400 Hz, sfasamento 120°';
    }
    const L = loop(dt => { if (playing) t += dt; draw(); });
    el.querySelectorAll('[data-act]').forEach(b => b.addEventListener('click', () => {
      const a = b.dataset.act;
      if (a === 'play') { playing = !playing; b.textContent = playing ? 'Pausa' : 'Avvia'; b.setAttribute('aria-pressed', String(playing)); }
      if (a === 'conc') { showConc = !showConc; b.setAttribute('aria-pressed', String(showConc)); vis(); }
      if (a === 'pow') { showPow = !showPow; b.setAttribute('aria-pressed', String(showPow)); vis(); }
    }));
    vis(); draw();
    return { enter() { L.start(); }, leave() { L.stop(); } };
  };

  /* ============================================================ CSD */
  W.csd = el => {
    const svg = el.querySelector('.csd-svg');
    const input = bindRange(el, 'N', update);
    const out = el.querySelector('[data-o="N"]');
    const modeB = Array.from(el.querySelectorAll('[data-mode]')).filter(b => b.tagName === 'BUTTON');
    const pB = Array.from(el.querySelectorAll('[data-p]'));
    const texts = el.querySelectorAll('.csd-text');
    let mode = 'idg', p = 2, nIn = 12000, nGen = 12000, f = 400;

    const box = (x, y, w, h, cls) => S('rect', { x, y, width: w, height: h, rx: 8, fill: '#101b22', stroke: '#627684', 'stroke-width': 3, class: cls || '' }, svg);
    const txt = (x, y, s, size, fill, weight, anchor) => S('text', { x, y, 'font-size': size, fill: fill || C.text, 'font-weight': weight || 500, 'text-anchor': anchor || 'middle', text: s }, svg);

    box(0, 80, 170, 120); txt(85, 130, 'Motore', 28, C.text, 700); txt(85, 162, 'scatola accessori', 19, C.soft);
    S('line', { x1: 170, y1: 140, x2: 290, y2: 140, stroke: '#8fa2af', 'stroke-width': 10 }, svg);
    const csdBox = box(290, 60, 230, 160);
    const csdT1 = txt(405, 112, 'CSD', 32, C.text, 700);
    const csdT2 = txt(405, 142, 'differenziale + idraulico', 19, C.soft);
    const csdT3 = txt(405, 196, '', 24, C.green, 700);
    const shaftThrough = S('line', { x1: 290, y1: 140, x2: 520, y2: 140, stroke: '#8fa2af', 'stroke-width': 10 }, svg);
    S('line', { x1: 520, y1: 140, x2: 620, y2: 140, stroke: '#8fa2af', 'stroke-width': 10 }, svg);
    box(620, 80, 170, 120); txt(705, 130, 'Generatore', 28, C.text, 700);
    const genP = txt(705, 162, '', 19, C.soft);
    S('line', { x1: 790, y1: 140, x2: 830, y2: 140, stroke: C.green, 'stroke-width': 5 }, svg);
    box(830, 20, 210, 240);
    const fTxt = txt(935, 82, '', 50, C.green, 700);
    const fSub = txt(935, 116, '', 18, C.soft);
    S('rect', { x: 845, y: 136, width: 180, height: 90, rx: 4, fill: '#0f1c25' }, svg);
    const wave = S('path', { fill: 'none', stroke: C.green, 'stroke-width': 3 }, svg);
    txt(935, 250, 'finestra di 10 ms', 16, C.soft);
    const spin = [230, 570].map(x => {
      S('circle', { cx: x, cy: 140, r: 26, fill: '#1d2f3a', stroke: '#8fa2af', 'stroke-width': 3 }, svg);
      return S('line', { x1: x, y1: 118, x2: x, y2: 162, stroke: C.amber, 'stroke-width': 5, 'stroke-linecap': 'round' }, svg);
    });
    const rIn = txt(230, 266, '', 25, C.text, 600);
    const rOut = txt(570, 266, '', 25, C.text, 600);
    txt(230, 294, 'in ingresso', 19, C.soft); txt(570, 294, 'al generatore', 19, C.soft);
    const formula = txt(0, 360, '', 28, C.text, 500, 'start');
    txt(1040, 404, 'rotazione rallentata 400 volte', 16, C.soft, 400, 'end');

    let a1 = 0, a2 = 0;
    const L = loop(dt => {
      a1 = (a1 + dt * nIn / 60 * 360 / 400) % 360;
      a2 = (a2 + dt * nGen / 60 * 360 / 400) % 360;
      spin[0].setAttribute('transform', `rotate(${a1.toFixed(1)} 230 140)`);
      spin[1].setAttribute('transform', `rotate(${a2.toFixed(1)} 570 140)`);
    });

    function update() {
      const N = +input.value;
      out.textContent = `${N} %`;
      nIn = 16000 * N / 100;
      if (mode === 'idg') { nGen = 60 * 400 / p; } else { nGen = nIn; }
      f = p * nGen / 60;
      rIn.textContent = `${fint(nIn)} giri/min`;
      rOut.textContent = `${fint(nGen)} giri/min`;
      genP.textContent = `${p} paia di poli`;
      const idg = mode === 'idg';
      csdBox.setAttribute('stroke-dasharray', idg ? '' : '8 8');
      csdBox.setAttribute('stroke', idg ? '#627684' : '#3b4b56');
      csdT1.textContent = idg ? 'CSD' : 'nessun CSD';
      csdT1.setAttribute('fill', idg ? C.text : C.dim);
      csdT2.style.display = idg ? '' : 'none';
      shaftThrough.style.display = idg ? 'none' : '';
      const dn = nGen - nIn;
      csdT3.textContent = idg ? (Math.abs(dn) < 1 ? 'correzione: 0' : `${dn > 0 ? '+' : '\u2212'}${fint(Math.abs(dn))} giri/min`) : '';
      csdT3.setAttribute('fill', dn >= 0 ? C.green : C.amber);
      const inBand = f >= 380 && f <= 420;
      fTxt.textContent = `${fint(f)} Hz`;
      fTxt.setAttribute('fill', inBand ? C.green : C.amber);
      fSub.textContent = inBand ? 'costante (400 Hz ± 5 %)' : 'frequenza variabile';
      wave.setAttribute('stroke', inBand ? C.green : C.amber);
      const cyc = f * 0.01; let d = '';
      for (let i = 0; i <= 200; i++) { const u = i / 200; d += (i ? 'L' : 'M') + (855 + 160 * u).toFixed(1) + ',' + (181 - 34 * Math.sin(2 * Math.PI * cyc * u)).toFixed(1); }
      wave.setAttribute('d', d);
      formula.textContent = `f = p · n / 60 = ${p} · ${fint(nGen)} / 60 = ${fint(f)} Hz`;
      texts.forEach(t => { t.hidden = t.dataset.mode !== mode; });
    }
    modeB.forEach(b => b.addEventListener('click', () => { mode = b.dataset.mode; pressGroup(modeB, b); update(); }));
    pB.forEach(b => b.addEventListener('click', () => { p = +b.dataset.p; pressGroup(pB, b); update(); }));
    update();
    return { enter() { L.start(); }, leave() { L.stop(); } };
  };

  /* ============================================================ TRU */
  W.tru = el => {
    const svg = el.querySelector('.tru-svg');
    const cap = el.querySelector('.tru-cap');
    const btns = Array.from(el.querySelectorAll('.tru-chain button'));
    const PX0 = 90, PX1 = 1040, PY0 = 20, PY1 = 380;
    const VP = 115 * Math.SQRT2;                      // picco di fase in ingresso
    const VLL2 = 28 / (3 * Math.SQRT2 / Math.PI);     // concatenata al secondario (efficace)
    const VP2 = VLL2 / Math.sqrt(3) * Math.SQRT2;     // picco di fase al secondario
    const VLP2 = VLL2 * Math.SQRT2;                   // picco concatenata al secondario
    const STAGES = [
      { y0: -200, y1: 200, ticks: [-200, -100, 0, 100, 200],
        cap: 'Ingresso: tre tensioni di fase da 115 V efficaci (162,6 V di picco), 400 Hz, sfasate di 120°.' },
      { y0: -40, y1: 40, ticks: [-40, -20, 0, 20, 40],
        cap: 'Il trasformatore abbassa la tensione: tra due fasi restano circa 20,7 V efficaci. La scala verticale è cambiata. Gli avvolgimenti separano anche la rete CA da quella CC.' },
      { y0: 0, y1: 40, ticks: [0, 10, 20, 30, 40],
        cap: 'Il ponte a 6 diodi lascia passare, istante per istante, la tensione concatenata più alta: 6 impulsi per periodo, tra 25,4 V e 29,3 V, con valor medio 28 V.' },
      { y0: 0, y1: 40, ticks: [0, 10, 20, 30, 40],
        cap: 'Il filtro LC livella l\'ondulazione: in uscita 28 V continui, pronti per la barra CC.' }
    ];
    const grid = S('g', {}, svg), plot = S('g', {}, svg);
    S('text', { x: PX1, y: 420, 'text-anchor': 'end', fill: C.soft, 'font-size': 18, text: 'tempo: 2 periodi a 400 Hz (5 ms)' }, svg);
    S('text', { x: 20, y: 14, fill: C.soft, 'font-size': 17, text: 'V' }, svg);
    let stage = 0;
    function draw() {
      const st = STAGES[stage];
      grid.textContent = ''; plot.textContent = '';
      const Y = v => PY1 - (v - st.y0) / (st.y1 - st.y0) * (PY1 - PY0);
      st.ticks.forEach(v => {
        S('line', { x1: PX0, y1: Y(v), x2: PX1, y2: Y(v), stroke: v === 0 ? C.dim : C.grid, 'stroke-width': v === 0 ? 2 : 1.5 }, grid);
        S('text', { x: PX0 - 12, y: Y(v) + 6, 'text-anchor': 'end', fill: C.soft, 'font-size': 18, 'font-family': 'JetBrains Mono, monospace', text: String(v) }, grid);
      });
      const curve = (fn, attrs, n = 600) => {
        let d = '';
        for (let i = 0; i <= n; i++) { const u = i / n, th = 2 * Math.PI * 2 * u; d += (i ? 'L' : 'M') + (PX0 + u * (PX1 - PX0)).toFixed(1) + ',' + Y(fn(th)).toFixed(1); }
        const p = S('path', Object.assign({ d, fill: 'none', pathLength: 1, class: 'tru-curve' }, attrs), plot);
        return p;
      };
      const ph = [0, 2 * Math.PI / 3, 4 * Math.PI / 3], col = [C.cyan, C.amber, C.violet];
      if (stage === 0 || stage === 1) {
        const A = stage === 0 ? VP : VP2;
        ph.forEach((p, k) => curve(th => A * Math.sin(th - p), { stroke: col[k], 'stroke-width': 3.5 }));
      } else if (stage === 2) {
        const ll = [Math.PI / 6, Math.PI / 6 - 2 * Math.PI / 3, Math.PI / 6 - 4 * Math.PI / 3];
        ll.forEach(p => {
          curve(th => Math.max(0, VLP2 * Math.sin(th + p)), { stroke: C.dim, 'stroke-width': 2, 'stroke-dasharray': '6 6', class: '' }, 300);
          curve(th => Math.max(0, -VLP2 * Math.sin(th + p)), { stroke: C.dim, 'stroke-width': 2, 'stroke-dasharray': '6 6', class: '' }, 300);
        });
        curve(th => Math.max(...ll.map(p => Math.abs(VLP2 * Math.sin(th + p)))), { stroke: C.green, 'stroke-width': 4.5 }, 900);
        S('line', { x1: PX0, y1: Y(28), x2: PX1, y2: Y(28), stroke: C.text, 'stroke-width': 2, 'stroke-dasharray': '10 8' }, plot);
        S('text', { x: PX1 - 6, y: Y(35), 'text-anchor': 'end', fill: C.text, 'font-size': 21, text: 'valor medio 28 V (tratteggio)' }, plot);
      } else {
        curve(th => 28 + 0.25 * Math.sin(6 * th), { stroke: C.green, 'stroke-width': 5 });
        S('text', { x: PX1 - 6, y: Y(28) - 16, 'text-anchor': 'end', fill: C.green, 'font-size': 24, 'font-weight': 700, text: '28 V CC' }, plot);
      }
      cap.textContent = st.cap;
      btns.forEach((b, i) => b.setAttribute('aria-pressed', String(i === stage)));
      // animazione di tracciamento
      plot.querySelectorAll('.tru-curve').forEach(p => {
        p.style.strokeDasharray = '1'; p.style.strokeDashoffset = '1';
        p.style.animation = 'none'; void p.getBoundingClientRect();
        p.style.animation = 'draw .9s ease-out forwards';
      });
    }
    btns.forEach((b, i) => b.addEventListener('click', () => { stage = i; draw(); }));
    return { enter() { stage = 0; draw(); } };
  };

  /* ================================================ AUTONOMIA BATTERIA */
  W.batteria = el => {
    const CAP = 23, ETA = 0.8;
    const LOADS = [
      ['Display di volo primari', 6, true], ['Radio VHF 1', 4, true], ['Transponder', 2, true],
      ['Strumenti di riserva', 2, true], ['Luci di navigazione', 3, true], ['Riscaldamento sonde Pitot', 8, true],
      ['Illuminazione cabina', 10, false], ['Faro di atterraggio', 9, false], ['Pompa combustibile ausiliaria', 6, false],
      ['Ventilazione cabina', 12, false], ['Intrattenimento di bordo', 25, false]
    ];
    const list = el.querySelector('.bt-list');
    const items = LOADS.map(([name, I, ess]) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'bt-item' + (ess ? ' ess' : '');
      b.innerHTML = `<span></span><b>${I} A</b>`;
      b.querySelector('span').textContent = name;
      b.setAttribute('aria-pressed', 'true');
      b.addEventListener('click', () => { b.setAttribute('aria-pressed', String(b.getAttribute('aria-pressed') !== 'true')); update(); });
      list.appendChild(b);
      return { b, I, ess };
    });
    const svg = el.querySelector('.bt-svg');
    svg.setAttribute('viewBox', '0 0 300 420');
    S('rect', { x: 95, y: 14, width: 60, height: 26, rx: 5, fill: '#8fa2af' }, svg);
    S('rect', { x: 20, y: 40, width: 210, height: 370, rx: 18, fill: '#101b22', stroke: '#8fa2af', 'stroke-width': 5 }, svg);
    const lvl = S('rect', { x: 32, width: 186, rx: 8, fill: C.green }, svg);
    const yAt = m => 398 - Math.min(m, 60) / 60 * 346;
    S('line', { x1: 24, y1: yAt(30), x2: 236, y2: yAt(30), stroke: C.text, 'stroke-width': 3, 'stroke-dasharray': '10 7' }, svg);
    S('text', { x: 244, y: yAt(30) + 7, fill: C.text, 'font-size': 22, text: '30′' }, svg);
    S('text', { x: 244, y: yAt(60) + 7, fill: C.soft, 'font-size': 22, text: '60′' }, svg);
    S('text', { x: 244, y: yAt(0) + 7, fill: C.soft, 'font-size': 22, text: '0′' }, svg);
    const fEl = el.querySelector('.bt-formula'), tEl = el.querySelector('.bt-time'), vEl = el.querySelector('.bt-verdict');
    function update() {
      const I = items.reduce((s, o) => s + (o.b.getAttribute('aria-pressed') === 'true' ? o.I : 0), 0);
      if (I === 0) {
        fEl.innerHTML = tex('I = 0\\ \\mathrm{A}');
        tEl.textContent = '—'; tEl.classList.remove('low');
        vEl.textContent = 'Nessuna utenza accesa: accendi almeno le utenze essenziali.';
        lvl.setAttribute('y', yAt(60)); lvl.setAttribute('height', 398 - yAt(60) + 2); lvl.setAttribute('fill', C.dim);
        return;
      }
      const h = ETA * CAP / I, m = h * 60;
      fEl.innerHTML = tex(`t = \\dfrac{\\eta\\,C}{I} = \\dfrac{0{,}8 \\cdot 23}{${I}} = ${texNum(h, 3)}\\ \\mathrm{h}`);
      tEl.textContent = `${fmt(m, 1)} min`;
      const ok = m >= 30;
      tEl.classList.toggle('low', !ok);
      vEl.textContent = ok
        ? `Obiettivo raggiunto con ${I} A. Le utenze rimaste sono quelle che servono a volare e comunicare.`
        : `Con ${I} A la batteria dura troppo poco: spegni le utenze non essenziali.`;
      const y = yAt(m);
      lvl.setAttribute('y', y); lvl.setAttribute('height', Math.max(4, 398 - y + 2));
      lvl.setAttribute('fill', ok ? C.green : C.amber);
    }
    el.querySelector('[data-act="all"]').addEventListener('click', () => { items.forEach(o => o.b.setAttribute('aria-pressed', 'true')); update(); });
    el.querySelector('[data-act="shed"]').addEventListener('click', () => { items.forEach(o => o.b.setAttribute('aria-pressed', String(o.ess))); update(); });
    update();
    return { enter() { items.forEach(o => o.b.setAttribute('aria-pressed', 'true')); update(); } };
  };

  /* ===================================================== SIMULATORE */
  W.simulatore = el => {
    const svg = el.querySelector('.sim-svg');
    const msg = el.querySelector('.sim-msg');
    const g = S('g', { class: 'ec' }, svg);
    const wires = {}, conts = {}, buses = {}, srcs = {}, convs = {};

    function wire(id, d) { wires[id] = { w: S('path', { d, class: 'ec-wire' }, g), f: S('path', { d, class: 'ec-flow' }, g) }; }
    function kV(id, x, y1, y2, label) {
      const k = S('g', { class: 'ec-k' }, g);
      S('circle', { cx: x, cy: y1, r: 5, class: 't' }, k); S('circle', { cx: x, cy: y2, r: 5, class: 't' }, k);
      const b = S('line', { x1: x, y1: y2, x2: x, y2: y1, class: 'blade' }, k);
      b.style.transformOrigin = `${x}px ${y2}px`;
      if (label) S('text', { x: x + 14, y: (y1 + y2) / 2 + 6, text: label }, k);
      conts[id] = { k, b };
    }
    function kH(id, xp, xe, y, label) {
      const k = S('g', { class: 'ec-k' }, g);
      S('circle', { cx: xp, cy: y, r: 5, class: 't' }, k); S('circle', { cx: xe, cy: y, r: 5, class: 't' }, k);
      const b = S('line', { x1: xp, y1: y, x2: xe, y2: y, class: 'blade' }, k);
      b.style.transformOrigin = `${xp}px ${y}px`;
      if (label) S('text', { x: (xp + xe) / 2, y: y - 14, 'text-anchor': 'middle', text: label }, k);
      conts[id] = { k, b };
    }
    function bus(id, x, y, w, h, label) {
      const gg = S('g', { class: 'ec-bus' }, g);
      S('rect', { x, y, width: w, height: h, rx: 4 }, gg);
      S('text', { x: x + w / 2, y: y + h / 2 + 8, text: label }, gg);
      buses[id] = gg;
    }
    function src(id, x, y, w, h, name) {
      const gg = S('g', { class: 'ec-src' }, g);
      S('rect', { x, y, width: w, height: h, rx: 6 }, gg);
      S('text', { x: x + w / 2, y: y + 26, class: 'n', text: name }, gg);
      const v = S('text', { x: x + w / 2, y: y + 50, class: 'v', text: '' }, gg);
      srcs[id] = { gg, v };
    }
    function conv(id, x, y, w, h, label) {
      const gg = S('g', { class: 'ec-conv' }, g);
      S('rect', { x, y, width: w, height: h, rx: 6 }, gg);
      S('text', { x: x + w / 2, y: y + h / 2 + 8, text: label }, gg);
      convs[id] = gg;
    }

    // --- fili (disegnati nel verso normale del flusso)
    wire('g1a', 'M110,90 V108'); wire('g1b', 'M110,142 V215');
    wire('g2a', 'M1070,90 V108'); wire('g2b', 'M1070,142 V215');
    wire('exa', 'M450,90 V108'); wire('exb', 'M450,142 V165');
    wire('apa', 'M730,90 V108'); wire('apb', 'M730,142 V165');
    wire('t1', 'M240,165 H450'); wire('t2', 'M450,165 H730'); wire('t3', 'M730,165 H940');
    wire('b1a', 'M240,165 V175'); wire('b1b', 'M240,205 V215');
    wire('b2a', 'M940,165 V175'); wire('b2b', 'M940,205 V215');
    wire('e1a', 'M280,255 V320 H350'); wire('e1b', 'M390,320 H470');
    wire('e2a', 'M900,255 V320 H830'); wire('e2b', 'M790,320 H710');
    wire('gal', 'M980,255 V280');
    wire('tr1a', 'M130,255 V470'); wire('tr1b', 'M130,520 V580');
    wire('tr2a', 'M1050,255 V470'); wire('tr2b', 'M1050,520 V580');
    wire('iva', 'M400,385 V365 H440'); wire('ivb', 'M480,365 H530 V340');
    wire('ema', 'M840,385 V365 H760'); wire('emb', 'M720,365 H650 V340');
    wire('tea', 'M590,340 V470'); wire('teb', 'M590,520 V535'); wire('tec', 'M590,565 V580');
    wire('ivin', 'M500,580 V555 H400 V435');
    wire('d1a', 'M320,600 H360'); wire('d1b', 'M400,600 H470');
    wire('d2a', 'M860,600 H820'); wire('d2b', 'M780,600 H710');
    wire('ba1a', 'M520,670 V656'); wire('ba1b', 'M520,626 V620');
    wire('ba2a', 'M660,670 V656'); wire('ba2b', 'M660,626 V620');
    S('path', { d: 'M940,410 H910', class: 'ec-wire', 'stroke-dasharray': '6 6' }, g);

    // --- contattori
    kV('glc1', 110, 108, 142, 'GLC 1'); kV('glc2', 1070, 108, 142, 'GLC 2');
    kV('epc', 450, 108, 142, 'EPC'); kV('agc', 730, 108, 142, 'AGC');
    kV('btc1', 240, 175, 205, 'BTC 1'); kV('btc2', 940, 175, 205, 'BTC 2');
    kH('ess1', 350, 390, 320); kH('ess2', 830, 790, 320);
    kH('kinv', 440, 480, 365); kH('kemer', 760, 720, 365);
    kV('ktr', 590, 535, 565);
    kH('kd1', 360, 400, 600); kH('kd2', 820, 780, 600);
    kV('kb1', 520, 626, 656); kV('kb2', 660, 626, 656);

    // --- barre, sorgenti, convertitori
    bus('ac1', 40, 215, 280, 40, 'AC 1'); bus('ac2', 860, 215, 280, 40, 'AC 2');
    bus('acess', 470, 300, 240, 40, 'AC ESS');
    bus('dc1', 40, 580, 280, 40, 'DC 1'); bus('dc2', 860, 580, 280, 40, 'DC 2');
    bus('dcess', 470, 580, 240, 40, 'DC ESS');
    src('gen1', 30, 30, 160, 60, 'GEN 1'); src('ext', 370, 30, 160, 60, 'EXT PWR');
    src('apu', 650, 30, 160, 60, 'APU GEN'); src('gen2', 990, 30, 160, 60, 'GEN 2');
    conv('tr1', 60, 470, 140, 50, 'TR 1'); conv('tr2', 980, 470, 140, 50, 'TR 2');
    conv('esstr', 530, 470, 120, 50, 'ESS TR'); conv('inv', 330, 385, 140, 50, 'STAT INV');
    conv('emer', 770, 385, 140, 50, 'EMER GEN'); conv('galley', 940, 280, 90, 36, 'GALLEY');
    conv('bat1', 470, 670, 100, 40, 'BAT 1'); conv('bat2', 610, 670, 100, 40, 'BAT 2');
    S('text', { x: 590, y: 156, 'text-anchor': 'middle', class: 'ec-label', text: 'barra di collegamento' }, g);
    const shed = S('g', { class: 'ec-shed' }, g); S('text', { x: 985, y: 336, text: 'DISTACCATA' }, shed);
    const arr1 = S('polygon', { class: 'ec-arrow' }, g), arr2 = S('polygon', { class: 'ec-arrow' }, g);
    // RAT
    const rat = S('g', { class: 'ec-rat' }, g);
    const blades = S('g', { class: 'blades' }, rat);
    S('line', { x1: 975, y1: 376, x2: 975, y2: 444, stroke: '#cfd9e0', 'stroke-width': 7, 'stroke-linecap': 'round' }, blades);
    S('line', { x1: 943, y1: 410, x2: 1007, y2: 410, stroke: '#cfd9e0', 'stroke-width': 7, 'stroke-linecap': 'round' }, blades);
    S('circle', { cx: 975, cy: 410, r: 10, fill: '#e6eef3' }, rat);
    const ratLab = S('text', { x: 975, y: 470, 'text-anchor': 'middle', class: 'ec-label' }, rat);

    // --- stato
    const st = { phase: 'volo', gen1: true, gen2: true, apu: false, ext: false, bat: true, rat: false, emerReady: false };
    let ratTimer = null;

    const pbs = {};
    el.querySelectorAll('.pb').forEach(b => { pbs[b.dataset.src] = b; });
    const phaseB = Array.from(el.querySelectorAll('[data-phase]'));

    function setWire(id, live, rev) {
      const o = wires[id];
      o.w.classList.toggle('live', !!live);
      o.f.classList.toggle('live', !!live);
      o.f.classList.toggle('rev', !!rev);
    }
    function setK(id, closed) {
      const c = conts[id];
      c.k.classList.toggle('closed', !!closed);
      c.b.style.transform = closed ? 'rotate(0deg)' : 'rotate(-35deg)';
    }
    function setBus(id, live, part) { buses[id].classList.toggle('live', !!live && !part); buses[id].classList.toggle('part', !!part); }

    function compute() {
      const inFlight = st.phase === 'volo';
      const EXT = st.ext && !inFlight;
      const G1 = st.gen1, G2 = st.gen2, APU = st.apu;
      const s1 = G1 ? 'G1' : EXT ? 'EXT' : APU ? 'APU' : G2 ? 'G2' : null;
      const s2 = G2 ? 'G2' : EXT ? 'EXT' : APU ? 'APU' : G1 ? 'G1' : null;
      const via1 = s1 && s1 !== 'G1', via2 = s2 && s2 !== 'G2';
      const tieSrc = via1 ? s1 : via2 ? s2 : null;
      const inj = { EXT: 450, APU: 730, G2: 940, G1: 240 }[tieSrc];
      const cons = []; if (via1) cons.push(240); if (via2) cons.push(940);
      const ac1 = !!s1, ac2 = !!s2;
      const shedGalley = inFlight && ac1 && ac2 && s1 === s2 && (s1 === 'G1' || s1 === 'G2');
      // RAT: si estende da sola se in volo si perdono entrambe le barre AC
      if (inFlight && !ac1 && !ac2 && !st.rat) {
        st.rat = true; st.emerReady = false;
        clearTimeout(ratTimer);
        ratTimer = setTimeout(() => { st.emerReady = true; render(); }, 3000);
      }
      const emer = inFlight && st.rat && st.emerReady;
      const essSrc = ac1 ? 'AC1' : ac2 ? 'AC2' : emer ? 'EMER' : st.bat ? 'INV' : null;
      const essTr = essSrc === 'EMER';
      const dc1 = ac1, dc2 = ac2;
      const dcEss = dc1 ? 'DC1' : dc2 ? 'DC2' : essTr ? 'TR' : st.bat ? 'BAT' : null;
      return { inFlight, EXT, G1, G2, APU, s1, s2, via1, via2, tieSrc, inj, cons, ac1, ac2, shedGalley, emer, essSrc, essTr, dc1, dc2, dcEss };
    }

    function render() {
      const r = compute();
      // sorgenti
      const sv = (id, ok, txtOk, txtNo) => { srcs[id].gg.classList.toggle('ok', ok); srcs[id].gg.classList.toggle('fault', !ok && txtNo === 'FAULT'); srcs[id].v.textContent = ok ? txtOk : txtNo; };
      sv('gen1', r.G1, '115 V 400 Hz', r.inFlight ? 'FAULT' : 'OFF');
      sv('gen2', r.G2, '115 V 400 Hz', r.inFlight ? 'FAULT' : 'OFF');
      sv('apu', r.APU, '115 V 400 Hz', 'OFF');
      sv('ext', r.EXT, '115 V 400 Hz', r.inFlight ? '—' : 'OFF');
      // contattori dei generatori
      setK('glc1', r.G1); setWire('g1a', r.G1); setWire('g1b', r.G1);
      setK('glc2', r.G2); setWire('g2a', r.G2); setWire('g2b', r.G2);
      const extUsed = r.s1 === 'EXT' || r.s2 === 'EXT', apuUsed = r.s1 === 'APU' || r.s2 === 'APU';
      setK('epc', extUsed); setWire('exa', r.EXT); setWire('exb', extUsed);
      setK('agc', apuUsed); setWire('apa', r.APU); setWire('apb', apuUsed);
      // barra di collegamento
      const btc1 = r.via1 || r.tieSrc === 'G1', btc2 = r.via2 || r.tieSrc === 'G2';
      setK('btc1', btc1); setK('btc2', btc2);
      setWire('b1a', btc1, r.tieSrc === 'G1'); setWire('b1b', btc1, r.tieSrc === 'G1');
      setWire('b2a', btc2, r.tieSrc === 'G2'); setWire('b2b', btc2, r.tieSrc === 'G2');
      [['t1', 240, 450], ['t2', 450, 730], ['t3', 730, 940]].forEach(([id, a, b]) => {
        let live = false, rev = false;
        if (r.tieSrc) r.cons.forEach(c => { if (Math.min(r.inj, c) <= a && b <= Math.max(r.inj, c)) { live = true; rev = c < r.inj; } });
        setWire(id, live, rev);
      });
      // barre AC
      setBus('ac1', r.ac1); setBus('ac2', r.ac2);
      const galley = r.ac2 && !r.shedGalley;
      setWire('gal', galley); convs.galley.classList.toggle('live', galley);
      shed.style.display = r.shedGalley ? '' : 'none';
      // AC ESS
      setK('ess1', r.essSrc === 'AC1'); setWire('e1a', r.essSrc === 'AC1'); setWire('e1b', r.essSrc === 'AC1');
      setK('ess2', r.essSrc === 'AC2'); setWire('e2a', r.essSrc === 'AC2'); setWire('e2b', r.essSrc === 'AC2');
      setK('kemer', r.essSrc === 'EMER'); setWire('ema', r.emer); setWire('emb', r.essSrc === 'EMER');
      convs.emer.classList.toggle('live', r.emer);
      setK('kinv', r.essSrc === 'INV'); setWire('iva', r.essSrc === 'INV'); setWire('ivb', r.essSrc === 'INV'); setWire('ivin', r.essSrc === 'INV');
      convs.inv.classList.toggle('live', r.essSrc === 'INV');
      setBus('acess', !!r.essSrc, r.essSrc === 'INV');
      // RAT
      rat.style.opacity = r.inFlight && st.rat ? 1 : 0.3;
      rat.classList.toggle('spin', r.inFlight && st.rat);
      ratLab.textContent = r.inFlight && st.rat ? (r.emer ? 'RAT in funzione' : 'RAT in estensione…') : 'RAT retratta';
      // CC
      setWire('tr1a', r.ac1); setWire('tr1b', r.dc1); convs.tr1.classList.toggle('live', r.ac1);
      setWire('tr2a', r.ac2); setWire('tr2b', r.dc2); convs.tr2.classList.toggle('live', r.ac2);
      setBus('dc1', r.dc1); setBus('dc2', r.dc2);
      setWire('tea', r.essTr); setWire('teb', r.essTr); setK('ktr', r.essTr); setWire('tec', r.essTr);
      convs.esstr.classList.toggle('live', r.essTr);
      setK('kd1', r.dcEss === 'DC1'); setWire('d1a', r.dcEss === 'DC1'); setWire('d1b', r.dcEss === 'DC1');
      setK('kd2', r.dcEss === 'DC2'); setWire('d2a', r.dcEss === 'DC2'); setWire('d2b', r.dcEss === 'DC2');
      setBus('dcess', !!r.dcEss);
      // batterie: in carica (verso il basso) o in scarica (verso l'alto)
      const charging = st.bat && (r.dcEss === 'DC1' || r.dcEss === 'DC2');
      const discharging = st.bat && r.dcEss === 'BAT';
      ['1', '2'].forEach((n, i) => {
        setK('kb' + n, st.bat);
        setWire(`ba${n}a`, st.bat && (charging || discharging), charging);
        setWire(`ba${n}b`, st.bat && (charging || discharging), charging);
        convs['bat' + n].classList.toggle('live', st.bat);
        const x = i ? 686 : 546, a = i ? arr2 : arr1;
        if (charging) a.setAttribute('points', `${x - 9},${636} ${x + 9},${636} ${x},${652}`);
        else if (discharging) a.setAttribute('points', `${x - 9},${652} ${x + 9},${652} ${x},${636}`);
        else a.setAttribute('points', '');
        a.classList.toggle('dis', !!discharging);
      });
      // pulsanti
      const pb = (id, cls) => { const b = pbs[id]; b.classList.remove('fault', 'avail', 'on', 'off'); cls.forEach(c => b.classList.add(c)); };
      pb('gen1', r.G1 ? ['on'] : r.inFlight ? ['fault'] : ['off']);
      pb('gen2', r.G2 ? ['on'] : r.inFlight ? ['fault'] : ['off']);
      pb('apu', r.APU ? ['avail'] : ['off']);
      pb('ext', r.EXT ? ['avail', 'on'] : ['off']);
      pb('bat', st.bat ? ['on'] : ['off']);
      pbs.ext.disabled = r.inFlight;
      Object.keys(pbs).forEach(k => pbs[k].setAttribute('aria-pressed', String(k === 'ext' ? r.EXT : k === 'bat' ? st.bat : k === 'apu' ? r.APU : st[k])));
      phaseB.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.phase === st.phase)));
      msg.textContent = message(r);
    }

    function message(r) {
      const name = { G1: 'GEN 1', G2: 'GEN 2', EXT: 'il gruppo esterno', APU: 'l\'APU' };
      if (!r.ac1 && !r.ac2) {
        if (r.emer) return 'Configurazione d\'emergenza: la RAT muove il generatore d\'emergenza (5 kVA), che alimenta AC ESS e, tramite ESS TR, DC ESS. Tutte le altre barre sono distaccate.';
        if (r.inFlight && st.rat && st.bat) return 'Persi entrambi i generatori: per qualche secondo le batterie alimentano DC ESS e, con l\'inverter statico, una parte di AC ESS. Intanto la RAT si estende nel vento relativo…';
        if (r.inFlight && st.rat) return 'Senza generatori e con le batterie scollegate, le barre restano senza energia finché il generatore d\'emergenza non entra in linea.';
        if (st.bat) return 'Solo batterie: si alimentano soltanto le barre essenziali, DC ESS direttamente e una parte di AC ESS con l\'inverter statico. È la situazione prima dell\'avviamento dell\'APU.';
        return 'Nessuna sorgente disponibile: l\'impianto è spento.';
      }
      if (r.s1 === 'G1' && r.s2 === 'G2') return 'GEN 1 alimenta AC 1 e GEN 2 alimenta AC 2: i generatori non lavorano mai in parallelo (barre separate). I TR forniscono la CC e le batterie sono in carica.';
      if (r.s1 === r.s2) {
        if (r.s1 === 'G1' || r.s1 === 'G2') {
          const lost = r.s1 === 'G1' ? 'GEN 2' : 'GEN 1';
          return `${lost} fuori servizio: si chiudono i contattori BTC 1 e BTC 2 e ${name[r.s1]} alimenta entrambe le barre. La galley è distaccata per non sovraccaricare l'unico generatore.`;
        }
        return `${name[r.s1].charAt(0).toUpperCase() + name[r.s1].slice(1)} alimenta entrambe le barre AC attraverso la barra di collegamento (contattori ${r.s1 === 'EXT' ? 'EPC' : 'AGC'}, BTC 1 e BTC 2 chiusi).`;
      }
      const lostBus = r.s1 !== 'G1' ? 'AC 1' : 'AC 2', who = r.s1 !== 'G1' ? r.s1 : r.s2;
      const da = { G1: 'da GEN 1', G2: 'da GEN 2', EXT: 'dal gruppo esterno', APU: 'dall\'APU' };
      return `${lostBus} è alimentata ${da[who]} attraverso la barra di collegamento. Priorità di ogni barra: proprio generatore, gruppo esterno, APU, generatore opposto.`;
    }

    function resetRat() { clearTimeout(ratTimer); st.rat = false; st.emerReady = false; }
    function scenario(s) {
      resetRat();
      const P = {
        normale: { phase: 'volo', gen1: true, gen2: true, apu: false, ext: false, bat: true },
        gen1: { phase: 'volo', gen1: false, gen2: true, apu: false, ext: false, bat: true },
        apu: { phase: 'volo', gen1: false, gen2: true, apu: true, ext: false, bat: true },
        emer: { phase: 'volo', gen1: false, gen2: false, apu: false, ext: false, bat: true },
        terra: { phase: 'terra', gen1: false, gen2: false, apu: false, ext: true, bat: true },
        bat: { phase: 'terra', gen1: false, gen2: false, apu: false, ext: false, bat: true }
      }[s];
      Object.assign(st, P);
      render();
    }
    Object.keys(pbs).forEach(k => pbs[k].addEventListener('click', () => {
      if (k === 'ext') { if (st.phase === 'terra') st.ext = !st.ext; }
      else st[k] = !st[k];
      render();
    }));
    phaseB.forEach(b => b.addEventListener('click', () => {
      st.phase = b.dataset.phase;
      if (st.phase === 'volo') st.ext = false; else resetRat();
      render();
    }));
    el.querySelectorAll('[data-scen]').forEach(b => b.addEventListener('click', () => scenario(b.dataset.scen)));
    scenario('normale');
    return { enter() { scenario('normale'); }, leave() { clearTimeout(ratTimer); } };
  };

  /* ===================================================== INTERRUTTORE */
  W.cb = el => {
    const svg = el.querySelector('.cb-svg');
    const input = bindRange(el, 'x', update);
    const outX = el.querySelector('[data-o="x"]');
    const outT = el.querySelector('.cb-out');
    const knob = el.querySelector('.cbk');
    const TAU = 60, XT = 1.15, XM = 8, TM = 0.02;
    const X0 = 100, X1 = 770, Y0 = 56, Y1 = 390;
    const px = x => X0 + (X1 - X0) * Math.log10(x) / Math.log10(20);
    const py = t => Y1 - (Y1 - Y0) * (Math.log10(t) + 2) / 5;
    const trip = x => (x <= XT ? Infinity : x >= XM ? TM : TAU * Math.log(x * x / (x * x - XT * XT)));
    // griglia
    [1, 2, 5, 10, 20].forEach(x => {
      S('line', { x1: px(x), y1: Y0, x2: px(x), y2: Y1, stroke: C.grid, 'stroke-width': 1.5 }, svg);
      S('text', { x: px(x), y: Y1 + 28, 'text-anchor': 'middle', fill: C.soft, 'font-size': 18, 'font-family': 'JetBrains Mono, monospace', text: String(x) }, svg);
    });
    [0.01, 0.1, 1, 10, 100, 1000].forEach(t => {
      S('line', { x1: X0, y1: py(t), x2: X1, y2: py(t), stroke: C.grid, 'stroke-width': 1.5 }, svg);
      S('text', { x: X0 - 10, y: py(t) + 6, 'text-anchor': 'end', fill: C.soft, 'font-size': 17, 'font-family': 'JetBrains Mono, monospace', text: String(t).replace('.', ',') }, svg);
    });
    S('text', { x: X1, y: Y1 + 58, 'text-anchor': 'end', fill: C.soft, 'font-size': 19, text: 'corrente / corrente nominale (scala logaritmica)' }, svg);
    S('text', { x: 18, y: 22, fill: C.soft, 'font-size': 19, text: 'tempo d\'intervento [s]' }, svg);
    S('line', { x1: px(XT), y1: Y0, x2: px(XT), y2: Y1, stroke: C.dim, 'stroke-width': 2, 'stroke-dasharray': '6 6' }, svg);
    // curva
    let d = `M${px(1.1502).toFixed(1)},${Y0}`;
    for (let i = 0; i <= 260; i++) {
      const x = 1.1502 * Math.pow(7.999 / 1.1502, i / 260), t = Math.min(1000, trip(x));
      d += `L${px(x).toFixed(1)},${py(t).toFixed(1)}`;
    }
    d += `L${px(XM).toFixed(1)},${py(TM).toFixed(1)}L${px(20).toFixed(1)},${py(TM).toFixed(1)}`;
    S('path', { d, fill: 'none', stroke: C.cyan, 'stroke-width': 5, 'stroke-linejoin': 'round' }, svg);
    S('text', { x: px(2.4), y: py(80), fill: C.cyan, 'font-size': 20, text: 'zona termica: sovraccarico' }, svg);
    S('text', { x: px(8.8), y: py(3), fill: C.cyan, 'font-size': 20, text: 'zona magnetica:' }, svg);
    S('text', { x: px(8.8), y: py(3) + 24, fill: C.cyan, 'font-size': 20, text: 'cortocircuito' }, svg);
    S('text', { x: px(XT) + 8, y: Y1 - 12, fill: C.soft, 'font-size': 17, text: 'soglia 1,15' }, svg);
    const vline = S('line', { y1: Y0, y2: Y1, stroke: C.amber, 'stroke-width': 2, 'stroke-dasharray': '4 6' }, svg);
    const dot = S('circle', { r: 11, fill: C.amber, stroke: '#0c161d', 'stroke-width': 3 }, svg);
    let timer = null, running = false;
    const ft = t => (t >= 10 ? fmt(t, 0) : t >= 1 ? fmt(t, 1) : fmt(t, 2));
    function update() {
      const x = +input.value;
      outX.textContent = fmt(x, 1);
      const xc = Math.min(20, Math.max(1, x));
      vline.setAttribute('x1', px(xc)); vline.setAttribute('x2', px(xc));
      const t = trip(x);
      if (!isFinite(t)) { dot.setAttribute('cx', px(xc)); dot.setAttribute('cy', Y0); outT.textContent = `I = ${fmt(x, 1)} · In: sotto la soglia, l'interruttore non interviene.`; }
      else {
        dot.setAttribute('cx', px(xc)); dot.setAttribute('cy', py(Math.min(1000, t)));
        outT.textContent = x >= XM
          ? `I = ${fmt(x, 1)} · In: interviene lo sganciatore magnetico in circa ${ft(t)} s (cortocircuito).`
          : `I = ${fmt(x, 1)} · In: interviene il bimetallo dopo circa ${ft(t)} s (sovraccarico).`;
      }
    }
    function stop() { if (timer) cancelAnimationFrame(timer); timer = null; running = false; }
    function test() {
      stop(); knob.classList.remove('trip');
      const x = +input.value, t = trip(x);
      if (!isFinite(t)) { outT.textContent = 'Il bimetallo si scalda appena: con questa corrente l\'interruttore resta chiuso.'; return; }
      const real = Math.min(t, 4), k = t / real, t0 = performance.now();
      running = true;
      const tick = now => {
        const el2 = (now - t0) / 1000 * k;
        if (el2 >= t) { knob.classList.add('trip'); outT.textContent = `Scattato dopo ${ft(t)} s: il collare bianco segnala l'intervento.${k > 1.05 ? ` (Animazione accelerata ${fmt(k, 0)} volte.)` : ''}`; running = false; return; }
        outT.textContent = `Corrente ${fmt(x, 1)} volte la nominale: trascorsi ${ft(el2)} s…`;
        timer = requestAnimationFrame(tick);
      };
      timer = requestAnimationFrame(tick);
    }
    el.querySelector('[data-act="test"]').addEventListener('click', test);
    el.querySelector('[data-act="reset"]').addEventListener('click', () => { stop(); knob.classList.remove('trip'); update(); });
    input.addEventListener('input', () => { if (running) stop(); knob.classList.remove('trip'); });
    update();
    return { leave() { stop(); }, enter() { knob.classList.remove('trip'); update(); } };
  };

  /* =================================================== CADUTA DI TENSIONE */
  W.caduta = el => {
    const RHO = 0.0172;
    const AWG = [22, 20, 18, 16, 14, 12, 10, 8, 6];
    const area = n => Math.PI / 4 * Math.pow(0.127 * Math.pow(92, (36 - n) / 39), 2);
    const LIM = { 14: [0.5, 1], 28: [1, 2], 115: [4, 8], 200: [7, 14] };
    const st = { V: 28, fus: 'met', srv: 'cont', awg: 14 };
    const awgG = el.querySelector('.awg');
    AWG.forEach(n => {
      const b = document.createElement('button');
      b.type = 'button'; b.dataset.awg = n; b.textContent = `AWG ${n}`;
      b.title = `${fmt(area(n), 2)} mm²`;
      awgG.appendChild(b);
    });
    const groups = [['V', 'v'], ['fus', 'fus'], ['srv', 'srv'], ['awg', 'awg']];
    groups.forEach(([key, attr]) => {
      const bs = Array.from(el.querySelectorAll(`[data-${attr}]`)).filter(b => b.tagName === 'BUTTON');
      bs.forEach(b => b.addEventListener('click', () => {
        st[key] = isNaN(+b.dataset[attr]) ? b.dataset[attr] : +b.dataset[attr];
        pressGroup(bs, b); update();
      }));
      const init = bs.find(b => String(b.dataset[attr]) === String(st[key]));
      if (init) pressGroup(bs, init);
    });
    const inI = bindRange(el, 'I', update), inL = bindRange(el, 'L', update);
    const fEl = el.querySelector('.cv-formula'), bar = el.querySelector('.cv-bar'), fill = bar.querySelector('i'), lim = bar.querySelector('.cv-lim'), vEl = el.querySelector('.cv-verdict');
    function update() {
      const I = +inI.value, L = +inL.value, Sx = area(st.awg);
      el.querySelector('[data-o="I"]').textContent = `${fmt(I, I % 1 ? 1 : 0)} A`;
      el.querySelector('[data-o="L"]').textContent = `${fmt(L, L % 1 ? 1 : 0)} m`;
      const Leff = st.fus === 'met' ? L : 2 * L;
      const dV = RHO * Leff * I / Sx;
      const lmt = LIM[st.V][st.srv === 'cont' ? 0 : 1];
      fEl.innerHTML = tex(`\\Delta V = \\rho\\,\\dfrac{L_{eff}}{S}\\,I = 0{,}0172 \\cdot \\dfrac{${texNum(Leff, Leff % 1 ? 1 : 0)}}{${texNum(Sx, 2)}} \\cdot ${texNum(I, I % 1 ? 1 : 0)} = ${texNum(dV, 2)}\\ \\mathrm{V}`);
      const w = Math.min(100, dV / (2 * lmt) * 100);
      fill.style.width = w + '%';
      lim.style.left = 'calc(50% - 2px)';
      const ok = dV <= lmt;
      bar.classList.toggle('bad', !ok);
      const pct = dV / st.V * 100;
      vEl.textContent = ok
        ? `Entro il limite di ${fmt(lmt, lmt % 1 ? 1 : 0)} V (${fmt(pct, 1)} % di ${st.V} V): sezione adatta.${st.fus === 'comp' ? ' Il ritorno con cavo raddoppia la lunghezza.' : ''}`
        : `Oltre il limite di ${fmt(lmt, lmt % 1 ? 1 : 0)} V (${fmt(pct, 1)} % di ${st.V} V): scegli una sezione maggiore o accorcia il percorso.`;
    }
    update();
    return {};
  };

  /* ============================================================ RAT */
  W.rat = el => {
    const svg = el.querySelector('.rat-svg');
    const lis = Array.from(el.querySelectorAll('.rat-time li'));
    S('path', { d: 'M0,40 H1000 V170 Q1000,200 970,200 H30 Q0,200 0,170 Z', fill: '#1a2933', stroke: '#8fa2af', 'stroke-width': 3 }, svg);
    S('text', { x: 24, y: 76, fill: C.soft, 'font-size': 20, text: '← verso di volo' }, svg);
    S('text', { x: 976, y: 76, 'text-anchor': 'end', fill: C.soft, 'font-size': 20, text: 'ventre della fusoliera' }, svg);
    const air = S('g', { class: 'rat-air' }, svg);
    [260, 320, 380, 440].forEach((y, i) => S('line', { x1: 440, y1: y, x2: 1000, y2: y, stroke: '#2b4150', 'stroke-width': 3, 'stroke-dasharray': '40 30', 'stroke-dashoffset': i * 17 }, air));
    S('line', { x1: 520, y1: 200, x2: 650, y2: 200, stroke: '#0c161d', 'stroke-width': 6 }, svg);
    const door = S('line', { x1: 520, y1: 200, x2: 650, y2: 200, stroke: '#cfd9e0', 'stroke-width': 6, 'stroke-linecap': 'round', class: 'rat-door' }, svg);
    door.style.transformOrigin = '650px 200px';
    const strut = S('g', { class: 'rat-strut' }, svg);
    strut.style.transformOrigin = '540px 150px';
    S('line', { x1: 540, y1: 150, x2: 540, y2: 330, stroke: '#cfd9e0', 'stroke-width': 12, 'stroke-linecap': 'round' }, strut);
    S('circle', { cx: 540, cy: 150, r: 12, fill: '#8fa2af' }, svg);
    S('rect', { x: 516, y: 318, width: 48, height: 40, rx: 10, fill: '#8fa2af' }, strut);
    const bl = S('g', { class: 'rat-blades' }, strut);
    S('ellipse', { cx: 540, cy: 338, rx: 9, ry: 58, fill: '#e6eef3' }, bl);
    S('ellipse', { cx: 540, cy: 338, rx: 58, ry: 9, fill: '#e6eef3' }, bl);
    S('circle', { cx: 540, cy: 338, r: 12, fill: '#43cdf5' }, strut);
    const r1 = S('text', { x: 24, y: 262, fill: C.soft, 'font-size': 24, text: 'Barre essenziali alimentate da' }, svg);
    const r2 = S('text', { x: 24, y: 302, fill: C.green, 'font-size': 32, 'font-weight': 700 }, svg);
    const r3 = S('text', { x: 24, y: 356, fill: C.soft, 'font-size': 24, text: 'Generatore d\'emergenza' }, svg);
    const r4 = S('text', { x: 24, y: 396, fill: C.dim, 'font-size': 32, 'font-weight': 700 }, svg);
    void r1; void r3;
    let timers = [];
    function reset() {
      timers.forEach(clearTimeout); timers = [];
      svg.classList.remove('dep', 'spin');
      lis.forEach(l => l.classList.remove('on'));
      r2.textContent = 'GEN 1 e GEN 2'; r2.setAttribute('fill', C.green);
      r4.textContent = 'non in linea'; r4.setAttribute('fill', C.dim);
    }
    function go() {
      reset();
      lis[0].classList.add('on');
      r2.textContent = 'batterie e inverter statico'; r2.setAttribute('fill', C.amber);
      timers.push(setTimeout(() => { svg.classList.add('dep'); lis[1].classList.add('on'); r4.textContent = 'RAT in estensione…'; r4.setAttribute('fill', C.amber); }, 1200));
      timers.push(setTimeout(() => { svg.classList.add('spin'); lis[2].classList.add('on'); r2.textContent = 'generatore d\'emergenza'; r2.setAttribute('fill', C.green); r4.textContent = '5 kVA in linea'; r4.setAttribute('fill', C.green); }, 2900));
      timers.push(setTimeout(() => { lis[3].classList.add('on'); }, 4300));
    }
    el.querySelector('[data-act="go"]').addEventListener('click', go);
    el.querySelector('[data-act="reset"]').addEventListener('click', reset);
    reset();
    return { enter() { reset(); }, leave() { reset(); } };
  };

  /* ============================================================ QUIZ */
  W.quiz = el => {
    const Q = [
      { q: 'Perché in aeronautica la corrente alternata è a 400 Hz e non a 50 Hz?',
        o: ['Trasformatori e generatori risultano molto più leggeri', 'I motori elettrici girano più lentamente', 'Si riduce l\'effetto pelle nei cavi', 'Le batterie si ricaricano più in fretta'], a: 0,
        e: 'A parità di tensione la sezione del nucleo è proporzionale a 1/f: a 400 Hz è un ottavo di quella a 50 Hz. L\'effetto pelle, invece, cresce con la frequenza.' },
      { q: 'In un sistema trifase 115/200 V, che cosa sono i 200 V?',
        o: ['La tensione tra due fasi, pari a √3 · 115 V', 'La tensione di picco di una fase', 'La somma delle tre tensioni di fase', 'La tensione della barra CC'], a: 0,
        e: '√3 · 115 ≈ 199 V è la tensione concatenata. Il picco di una fase vale 115 · √2 ≈ 163 V.' },
      { q: 'A parità di potenza e di perdita percentuale, se raddoppi la tensione la massa del cavo…',
        o: ['si riduce a un quarto', 'si dimezza', 'resta uguale', 'raddoppia'], a: 0,
        e: 'La massa è proporzionale a 1/V²: con tensione doppia diventa (1/2)² = 1/4.' },
      { q: 'Che cosa fa il TRU?',
        o: ['Converte la CA trifase in CC a 28 V', 'Converte la CC della batteria in CA a 115 V', 'Mantiene costante la velocità del generatore', 'Protegge i cavi dai cortocircuiti'], a: 0,
        e: 'Transformer Rectifier Unit: trasformatore più ponte raddrizzatore. La conversione opposta è compito dell\'inverter statico.' },
      { q: 'Con un generatore a 2 paia di poli, quanti giri servono per ottenere 400 Hz?',
        o: ['12 000 giri/min', '6 000 giri/min', '24 000 giri/min', '400 giri/min'], a: 0,
        e: 'n = 60 f / p = 60 · 400 / 2 = 12 000 giri/min.' },
      { q: 'Un interruttore automatico (CB) protegge soprattutto…',
        o: ['il cavo, dal surriscaldamento', 'l\'utenza, dalle tensioni troppo basse', 'il generatore, dalla sovrafrequenza', 'la batteria, dalla scarica completa'], a: 0,
        e: 'La taratura del CB si sceglie in base al cavo: il cavo deve reggere in continuo una corrente superiore alla taratura.' },
      { q: 'Persi entrambi i generatori in volo, che cosa alimenta il generatore mosso dalla RAT?',
        o: ['Le barre essenziali', 'Tutte le barre, galley compresa', 'Solo il caricabatterie', 'Il motorino d\'avviamento dell\'APU'], a: 0,
        e: 'Il generatore d\'emergenza (5 kVA nell\'A320) basta solo per le utenze essenziali: tutto il resto viene distaccato.' },
      { q: 'In una fusoliera in composito, come si chiude il circuito di ritorno?',
        o: ['Con un conduttore di ritorno dedicato', 'Attraverso la struttura, come nell\'alluminio', 'In corrente continua il ritorno non serve', 'Attraverso le tubazioni del combustibile'], a: 0,
        e: 'Il composito conduce poco: serve un cavo di ritorno, che raddoppia la lunghezza del circuito e aumenta peso e caduta di tensione.' },
      { q: 'Nel Boeing 787 la pressurizzazione della cabina…',
        o: ['usa compressori elettrici, senza aria spillata dai motori', 'usa aria spillata dai motori', 'usa l\'APU per tutto il volo', 'non è necessaria'], a: 0,
        e: 'Il 787 non spilla aria dai motori: anche per questo la potenza elettrica installata arriva a circa 1,45 MW.' }
    ];
    // ordine delle risposte rimescolato in modo fisso, così la corretta non è sempre la prima
    const ORDER = [[2, 0, 3, 1], [1, 3, 0, 2], [3, 1, 2, 0], [0, 2, 1, 3], [1, 0, 2, 3], [2, 3, 0, 1], [3, 0, 1, 2], [1, 2, 3, 0], [0, 3, 2, 1]];
    const cnt = el.querySelector('.qz-count'), qEl = el.querySelector('.qz-q'), opts = el.querySelector('.qz-opts'), fb = el.querySelector('.qz-fb');
    const nextB = el.querySelector('[data-act="next"]'), restartB = el.querySelector('[data-act="restart"]');
    let i = 0, score = 0, answered = false;
    function show() {
      answered = false; fb.innerHTML = ''; opts.innerHTML = '';
      opts.style.display = '';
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
      answered = true;
      if (ok) score++;
      Array.from(opts.children).forEach(x => { x.disabled = true; });
      const right = Array.from(opts.children).find(x => x.textContent === Q[i].o[Q[i].a]);
      right.classList.add('right');
      if (!ok) b.classList.add('wrong');
      fb.innerHTML = `<b class="${ok ? 'ok' : 'no'}">${ok ? 'Esatto.' : 'Non è questa.'}</b> `;
      fb.appendChild(document.createTextNode(Q[i].e));
      nextB.disabled = false;
      nextB.focus({ preventScroll: true });
    }
    function final() {
      cnt.textContent = 'Risultato';
      qEl.textContent = `Hai risposto correttamente a ${score} domande su ${Q.length}.`;
      opts.style.display = 'none';
      const p = document.createElement('p'); p.className = 'qz-final'; p.textContent = `${score} / ${Q.length}`;
      fb.innerHTML = ''; fb.appendChild(p);
      const m = document.createElement('p');
      m.textContent = score >= 8 ? 'Ottimo lavoro: l\'impianto elettrico non ha segreti.'
        : score >= 6 ? 'Buona preparazione: ripassa gli argomenti delle domande sbagliate.'
        : 'Rivediamo insieme le slide: l\'indice in basso porta a ogni argomento.';
      fb.appendChild(m);
      nextB.hidden = true;
    }
    nextB.addEventListener('click', () => { if (!answered) return; i++; show(); });
    restartB.addEventListener('click', () => { i = 0; score = 0; show(); });
    show();
    return {};
  };
})();
