/* ============================================================================
   INTERFACCIA DEL MODULO 3D
   Collega il motore di calcolo (in un processo separato quando possibile) alla scena, alla linea del tempo,
   ai grafici e alle schede dei parametri. I fotogrammi calcolati restano in memoria e si rivedono senza
   ricalcolare: uno alla volta, con le frecce, o in sequenza.
   ============================================================================ */
(function () {
  'use strict';
  function $(id) { return document.getElementById(id); }
  function el(tag, attrs, text) { var e = document.createElement(tag), k; for (k in (attrs || {})) e.setAttribute(k, attrs[k]); if (text != null) e.textContent = text; return e; }
  /* notazione scientifica con esponente a apice: 3,464·10⁻⁴ */
  function sci(x) { if (!(x > 0)) return '0'; var e = Math.floor(Math.log10(x)), m = x / Math.pow(10, e), sup = { '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' }; return num(m, 3) + '·10' + String(e).split('').map(function (c) { return sup[c]; }).join(''); }
  function num(x, d) { return (isFinite(x) ? x : 0).toLocaleString('it-IT', { minimumFractionDigits: d, maximumFractionDigits: d }); }
  function cssVar(n) { return getComputedStyle(document.documentElement).getPropertyValue(n).trim(); }
  var MMHG = 1333.22;

  /* ---------- stato ---------- */
  var eng = null, gen = 0, info = null, running = false, caseId = 'cuore4', presetId = 'norm', userPar = {}, numPar = { N: 32, hs: 1, dtScale: 1, kernel: 'p4', dfib: true, filter: true };
  var frames = [], cur = -1, live = true, replayT = null, maxFrames = 320, rate = 0, stepMs = 0, blown = false, lastMsg = null;
  var cols = null, keys = [], beats = [], plotsDirty = false, plotDefs = [], stopT = Infinity, recording = null;
  var scene = SCENA3D.create($('gl'), { legend: drawLegend }), REC = null;
  var NOTE1 = $('noteModel').innerHTML, NOTE4 = '<b>Che cosa calcola questo modulo.</b> Il fluido occupa tutto il dominio periodico (64 × 32 × 64 nodi, passo di 3 mm) ed è risolto con lo stesso schema del modulo 2D. Sono contorni immersi le pareti dei due ventricoli (fibre contrattili: tre strati a sinistra, due a destra, con il setto interventricolare in comune), la cupola degli atri con il setto interatriale (membrana elastica passiva), lo scheletro fibroso e le radici arteriose (rigidi) e i lembi delle quattro valvole. <b>Che cosa è semplificato.</b> Le valvole sono a cinematica guidata: i lembi sono superfici impermeabili che passano dalla forma chiusa a quella aperta secondo la differenza di pressione calcolata fra monte e valle (legge di Mynard e coautori, 2012) e si richiudono quando il flusso si inverte; non sono lembi liberi, perché a 3 mm un lembo libero o strozza l\'orifizio o non si richiude (vedi il banco delle valvole nel LEGGIMI). Per lo stesso motivo le pareti rigide e i lembi vincolano solo la velocità normale (scorrimento), gli orifizi sono un poco più larghi del vero e sopra la base c\'è un vestibolo rigido alto 1,05 cm che ospita il piano valvolare. Le corde tendinee sono disegnate e non portano carico; gli atri non si contraggono (la spinta atriale è nel serbatoio venoso); vene e arterie sono modelli a parametri concentrati. Le grandezze globali (pressioni, volumi, portate) sono significative; il dettaglio del moto attorno ai lembi no.';

  var PRESETS = [
    { id: 'norm', name: 'Riposo', note: '75 battiti al minuto', par: {} },
    { id: 'hypo', name: 'Ipocontrattilità', note: 'rigidezza attiva delle fibre dimezzata', par: { Ea: 2.5e5 } },
    { id: 'htn', name: 'Postcarico elevato', note: 'resistenza periferica +75%', par: { Rp: 2450, Part: 105 } },
    { id: 'tachy', name: 'Frequenza elevata', note: '100 battiti al minuto', par: { hr: 100 } },
    { id: 'as', name: 'Stenosi aortica', note: 'resistenza della valvola aortica ×6', par: { Rc: 420 }, only: 'heart' },
    { id: 'mr', name: 'Insufficienza mitralica', note: 'la porta mitralica lascia rifluire il sangue', par: { RbackMv: 80 }, only: 'heart' },
    { id: 'std', name: 'Schema convenzionale', note: 'senza divergenza nulla: si vede la perdita di volume', par: { dfib: false } }
  ];
  /* sl: etichetta breve, usata nella colonna dei parametri del video; lab4/sl4: varianti per il cuore a quattro camere */
  var MODEL = [
    { k: 'Ea', lab: 'Contrattilità (rigidezza attiva delle fibre)', lab4: 'Contrattilità del ventricolo sinistro (rigidezza attiva delle fibre)', sl: 'Contrattilità', sl4: 'Contrattilità VS', min: 2.0e5, max: 1.2e6, step: 2.5e4, f: function (v) { return num(v / 1e5, 2) + ' ·10⁵ dyn/cm'; }, live: true },
    { k: 'EaR', lab: 'Contrattilità del ventricolo destro (rigidezza attiva delle fibre)', sl: 'Contrattilità VD', min: 1.0e5, max: 4.5e5, step: 1e4, f: function (v) { return num(v / 1e5, 2) + ' ·10⁵ dyn/cm'; }, live: true, only: 'cuore4' },
    { k: 'Rp', lab: 'Resistenza periferica', lab4: 'Resistenza periferica sistemica', sl: 'Resistenza periferica', sl4: 'Resistenza sistemica', min: 600, max: 3000, step: 25, f: function (v) { return num(v / MMHG, 2) + ' mmHg·s/mL'; }, live: true },
    { k: 'Cwk', lab: 'Cedevolezza arteriosa', lab4: 'Cedevolezza arteriosa sistemica', sl: 'Cedevolezza arteriosa', sl4: 'Cedevolezza sistemica', min: 3e-4, max: 2.5e-3, step: 5e-5, f: function (v) { return num(v * MMHG, 2) + ' mL/mmHg'; }, live: true },
    { k: 'Rc', lab: 'Resistenza della valvola aortica e dell\'aorta prossimale', sl: 'Resistenza aortica', min: 30, max: 600, step: 10, f: function (v) { return num(v / MMHG, 3) + ' mmHg·s/mL'; }, live: true },
    { k: 'RpP', lab: 'Resistenza periferica polmonare', sl: 'Resistenza polmonare', min: 20, max: 300, step: 5, f: function (v) { return num(v / MMHG, 3) + ' mmHg·s/mL'; }, live: true, only: 'cuore4' },
    { k: 'Pven', lab: 'Pressione venosa polmonare', sl: 'Pressione venosa polm.', min: 5, max: 22, step: 0.5, f: function (v) { return num(v, 1) + ' mmHg'; }, live: true },
    { k: 'PvenR', lab: 'Pressione venosa sistemica (riempimento dell\'atrio destro)', sl: 'Pressione venosa sist.', min: 1, max: 15, step: 0.5, f: function (v) { return num(v, 1) + ' mmHg'; }, live: true, only: 'cuore4' },
    { k: 'Rmv', lab: 'Resistenza della valvola mitrale', sl: 'Resistenza mitralica', min: 8, max: 300, step: 1, f: function (v) { return num(v / MMHG, 3) + ' mmHg·s/mL'; }, live: true, only: 'heart' },
    { k: 'hr', lab: 'Frequenza cardiaca', sl: 'Frequenza cardiaca', min: 50, max: 120, step: 5, f: function (v) { return num(v, 0) + ' battiti/min'; }, live: false },
    { k: 'beta', lab: 'Angolo d\'elica delle fibre (endocardio +β, epicardio −β)', sl: 'Elica delle fibre', min: 0, max: 75, step: 5, f: function (v) { return '±' + num(v, 0) + '°'; }, live: false }
  ];

  /* ---------- motore: processo separato, con ripiego nel filo principale ---------- */
  function startEngine() {
    function fallback() { var h = ENGINE3D.make(function (m) { setTimeout(function () { onMsg(m); }, 0); }); eng = { kind: 'principale', send: function (m) { setTimeout(function () { h(m); }, 0); } }; }
    try {
      var src = ['var IB3D = (' + IB3D_FACTORY.toString() + ')();', 'var CASES3D = (' + CASES3D_FACTORY.toString() + ')(IB3D);', 'var ENGINE3D = (' + ENGINE3D_FACTORY.toString() + ')(IB3D, CASES3D);',
        'var handle = ENGINE3D.make(function (m, tr) { self.postMessage(m, tr || []); });', 'self.onmessage = function (e) { handle(e.data); };'].join('\n');
      var w = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' }))), ok = false;
      w.onmessage = function (e) { ok = true; onMsg(e.data); };
      w.onerror = function (e) { if (!ok) { try { w.terminate(); } catch (x) { /* già chiuso */ } fallback(); build(); } else status('Errore nel processo di calcolo: ' + (e.message || 'sconosciuto'), true); };
      eng = { kind: 'separato', send: function (m) { w.postMessage(m); } };
    } catch (e) { fallback(); }
  }

  function cardiacId() { return caseId === 'heart' || caseId === 'cuore4'; }
  function presetPar() { var p = {}; PRESETS.forEach(function (q) { if (q.id === presetId && (!q.only || q.only === caseId)) p = q.par; }); return cardiacId() ? p : {}; }
  function fullPar() { var p = {}, k, a = [numPar, presetPar(), cardiacId() ? userPar : {}]; a.forEach(function (o) { for (k in o) p[k] = o[k]; }); if (p.dfib === false) p.dfib = false; return p; }
  function build() {
    gen++; stopReplay(); running = false; frames = []; cur = -1; live = true; cols = null; beats = []; info = null; blown = false; stopT = Infinity;
    status('Preparazione del modello…'); $('run').textContent = 'Avvia';
    eng.send({ type: 'build', gen: gen, id: caseId, par: fullPar() });
  }

  function onMsg(m) {
    if (m.gen !== gen) { if (m.type === 'frame') eng.send({ type: 'ack' }); return; }
    if (m.type === 'ready') onReady(m.info);
    else if (m.type === 'frame') onFrame(m);
    else if (m.type === 'error') { running = false; $('run').textContent = 'Avvia'; status('Errore: ' + m.message, true); }
  }

  /* ---------- caso pronto ---------- */
  function onReady(inf) {
    info = inf; keys = inf.series.map(function (s) { return s.key; }); cols = { t: [] }; keys.forEach(function (k) { cols[k] = []; });
    $('caseGroup').textContent = inf.group; $('caseName').textContent = inf.name; $('caseDescr').textContent = inf.descr;
    scene.setCase(inf); var heart = inf.cardiac, L = inf.L;
    /* sezioni: longitudinale per il centro, trasversale a metà cavità */
    var s0 = $('vS0'), s1 = $('vS1'); s0.max = inf.Ly || L; s1.max = inf.Lz || L; s0.step = s1.step = inf.h; s0.value = inf.geom ? inf.geom.cy : L / 2; s1.value = inf.geom ? Math.round((inf.geom.zb - 2.7) / inf.h) * inf.h : L / 2;
    sendView(); syncSliceLabels();
    var fb = inf.M * 16 + 2 * 4 * inf.N * Math.max(inf.N, inf.Nz || inf.N) * 4 + 9000 * 13; /* in memoria devono stare almeno due battiti (320 fotogrammi) anche nel modello più grande; su una macchina con poca memoria il limite scende */
    var budget = (navigator.deviceMemory && navigator.deviceMemory < 4) ? 72e6 : 180e6; maxFrames = Math.max(60, Math.min(480, Math.floor(budget / fb)));
    $('presetBox').hidden = !heart; $('beatBox').hidden = !heart; $('noteModel').hidden = !heart;
    $('qStop').innerHTML = heart ? '<option value="0">Senza arresto</option><option value="1" selected>Ferma a fine battito</option><option value="2">Ferma dopo 2 battiti</option><option value="4">Ferma dopo 4 battiti</option>' : '<option value="0">Senza arresto</option><option value="1" selected>Ferma al tempo finale del caso</option>';
    $('qLayers').hidden = $('qFib').hidden = $('qWall').hidden = !heart;
    $('nN').disabled = $('nHs').disabled = !!inf.whole; $('noteModel').innerHTML = inf.whole ? NOTE4 : NOTE1; $('beatCap').textContent = inf.whole ? 'Riepilogo per battito · ventricolo sinistro' : 'Riepilogo per battito';
    scene.setOption('wall', heart ? $('qWall').value : 'flat'); scene.setOption('vmax', vmaxOpt()); scene.setOption('pmax', 0);
    buildChips(); buildModel(); buildPlots(); buildBlock(); buildKeys(); buildVideoUI();
    $('numNote').textContent = 'Passo di griglia h = ' + num(inf.h, heart ? 2 : 4) + (heart ? ' cm' : '') + ', passo temporale Δt = ' + sci(inf.dt) + (heart ? ' s' : '') + ', ' + num(inf.M, 0) + ' punti lagrangiani.' + (inf.N >= 64 && !inf.whole ? ' A questa risoluzione ogni passo richiede alcuni decimi di secondo.' : '') + (inf.whole ? ' Il cuore intero ha griglia fissa: 64 × 32 × 64 nodi, passo 3 mm.' : '');
    status('Pronto. Premi Avvia per far partire il calcolo' + (eng.kind === 'principale' ? ' (il calcolo gira nel filo principale: la pagina risponde più lentamente).' : '.'));
  }
  function vmaxOpt() { var f = parseFloat($('vVm').value); return f > 0 && info ? f * info.vscale : 0; }
  function sendView() { if (!info) return; eng.send({ type: 'view', slices: [{ axis: 1, pos: parseFloat($('vS0').value) }, { axis: 2, pos: parseFloat($('vS1').value) }] }); }
  function syncSliceLabels() { var u = info && info.units === 'cgs' ? ' cm' : ''; $('vS0o').textContent = '= ' + num(parseFloat($('vS0').value), 2) + u; $('vS1o').textContent = '= ' + num(parseFloat($('vS1').value), 2) + u; }

  /* ---------- fotogrammi ---------- */
  function onFrame(m) {
    eng.send({ type: 'ack' }); lastMsg = m; var k, r, j;
    for (k = 0; k < m.rows.length; k++) { r = m.rows[k]; if (cols.t.length && r[0] <= cols.t[cols.t.length - 1]) continue; cols.t.push(r[0]); for (j = 0; j < keys.length; j++) cols[keys[j]].push(r[j + 1]); }
    var fr = { t: m.t, n: m.n, pos: m.pos, lam: m.lam, slices: m.slices, trp: m.trp, trc: m.trc, Q: m.Q, open: m.open, zeta: m.zeta, act: m.act };
    if (frames.length && Math.abs(frames[frames.length - 1].t - fr.t) < 1e-12) frames[frames.length - 1] = fr; else frames.push(fr);
    while (frames.length > maxFrames) { frames.shift(); if (cur > 0) cur--; }
    running = m.running; rate = m.rate; stepMs = m.stepMs; blown = m.blown;
    if (live || cur < 0) show(frames.length - 1); else updateTimeline();
    if (REC && !REC.mem) { recPush(fr); recLine(); if (m.blown || (m.ended && !m.running)) finishRec(); }
    if (m.blown) { running = false; status('Il calcolo è divergito al passo ' + m.n + ': ridurre il passo temporale nella scheda Numerica e ricostruire.', true); }
    else if (m.ended && !running) status('Calcolo fermo a t = ' + num(m.t, 4) + tUnit() + '. ' + frames.length + ' fotogrammi in memoria: si rivedono con «Rivedi» o con le frecce.');
    else updateStatus();
    $('run').textContent = running ? 'Pausa' : 'Avvia';
    updateBeats(); plotsDirty = true; vInfo();
  }
  function tUnit() { return info && info.units === 'cgs' ? ' s' : ''; }
  function show(k) {
    if (!frames.length) return; cur = Math.max(0, Math.min(frames.length - 1, k)); var fr = frames[cur];
    scene.setFrame(fr); updateTimeline(); updateHud(fr); plotsDirty = true;
  }
  function updateTimeline() { var s = $('fSlider'); s.max = Math.max(0, frames.length - 1); s.value = Math.max(0, cur); $('fLab').textContent = frames.length ? 'fotogramma ' + (cur + 1) + ' di ' + frames.length + (live && cur === frames.length - 1 ? ' · dal vivo' : '') : 'nessun fotogramma'; }
  function phase(fr) {
    if (!info || !info.cardiac) return '';
    var mi = fr.open[0] && fr.Q[0] > 1e-6, ao = fr.open[1] && fr.Q[1] < -1e-6;
    /* nel cuore completo la fase viene dal grado di apertura delle valvole di sinistra: [0] mitrale, [1] aortica */
    if (info.whole && fr.zeta && fr.zeta.length > 1) { mi = fr.zeta[0] > 0.05; ao = fr.zeta[1] > 0.05; }
    if (ao) return 'eiezione'; if (mi) return 'riempimento';
    if (fr.act > 1e-4) { var k = frames.indexOf(fr), prev = fr.actPrev != null ? fr.actPrev : k > 0 ? frames[k - 1].act : 0; return fr.act >= prev ? 'contrazione isovolumetrica' : 'rilasciamento isovolumetrico'; }
    return 'diastasi';
  }
  function updateHud(fr) {
    var h = $('hud'), s = '<span>t = ' + num(fr.t, 4) + tUnit() + '</span>';
    if (info.cardiac) { var T = info.period, b = fr.t < info.par.tOn ? 0 : Math.floor((fr.t - info.par.tOn) / T) + 1; s += '<span>' + (b ? 'battito ' + b : 'avvio') + '</span><span><b>' + phase(fr) + '</b></span>'; var row = rowAt(fr.t); if (row) s += '<span>P = ' + num(row.Plv, 0) + ' mmHg</span><span>V = ' + num(row.Vlv, 0) + ' mL</span>'; }
    s += '<span>passo ' + fr.n + '</span>'; h.innerHTML = s;
  }
  function rowAt(t) { if (!cols || !cols.t.length) return null; var a = cols.t, lo = 0, hi = a.length - 1, mid, o = {}; while (lo < hi) { mid = (lo + hi) >> 1; if (a[mid] < t) lo = mid + 1; else hi = mid; } keys.forEach(function (k) { o[k] = cols[k][lo]; }); return o; }
  function updateStatus() {
    if (!info || !lastMsg) return; var s = running ? 'In calcolo' : 'In pausa', t = lastMsg.t;
    s += ' · t = ' + num(t, 4) + tUnit(); if (rate > 0) { s += ' · ' + num(rate, 0) + ' passi/s'; var per = info.period || info.tEnd; if (per) { var sec = per / info.dt * stepMs / 1000; s += ' · ' + (info.period ? 'un battito' : 'il caso') + ' ≈ ' + (sec >= 90 ? num(sec / 60, 1) + ' min' : num(sec, 0) + ' s') + ' di calcolo'; } }
    status(s);
  }
  function status(s, bad) { var e = $('status'); e.textContent = s; e.className = 'status' + (bad ? ' bad' : ''); }

  /* ---------- comandi ---------- */
  function computeStop() {
    var v = parseInt($('qStop').value, 10), t = lastMsg ? lastMsg.t : 0; if (!v || !info) return Infinity;
    if (info.cardiac) { var T = info.period, t0 = info.par.tOn, k = Math.floor((t - t0) / T + 1e-9) + v; if (t < t0 - 1e-9) k = v; return t0 + k * T; }
    return t < info.tEnd - 1e-9 ? info.tEnd : Infinity;
  }
  $('run').addEventListener('click', function () {
    if (!info || blown) return; stopReplay();
    if (running) { eng.send({ type: 'pause' }); running = false; $('run').textContent = 'Avvia'; return; }
    live = true; stopT = computeStop(); eng.send({ type: 'run', until: stopT === Infinity ? null : stopT }); if (stopT === Infinity) eng.send({ type: 'until', t: null }); running = true; $('run').textContent = 'Pausa'; status('In calcolo…');
  });
  $('step').addEventListener('click', function () { if (!info || blown) return; stopReplay(); live = true; eng.send({ type: 'until', t: null }); eng.send({ type: 'step', n: Math.max(1, Math.round(info.frameDt / info.dt)) }); });
  $('reset').addEventListener('click', function () { if (REC) finishRec(); build(); });
  function stopReplay() { if (replayT) { clearInterval(replayT); replayT = null; $('replay').textContent = 'Rivedi'; } }
  $('replay').addEventListener('click', function () {
    if (replayT) { stopReplay(); return; } if (frames.length < 2) { status('Non ci sono ancora fotogrammi da rivedere: avviare prima il calcolo.'); return; }
    if (running) { eng.send({ type: 'pause' }); running = false; $('run').textContent = 'Avvia'; }
    live = false; if (cur >= frames.length - 1) cur = -1; $('replay').textContent = 'Ferma';
    replayT = setInterval(function () { show(cur + 1 >= frames.length ? 0 : cur + 1); }, 45);
  });
  $('fSlider').addEventListener('input', function () { stopReplay(); var k = parseInt(this.value, 10); live = k >= frames.length - 1; show(k); });
  $('fFirst').addEventListener('click', function () { stopReplay(); live = false; show(0); });
  $('fPrev').addEventListener('click', function () { stopReplay(); live = false; show(cur - 1); });
  $('fNext').addEventListener('click', function () { stopReplay(); show(cur + 1); live = cur >= frames.length - 1; updateTimeline(); });
  $('fLast').addEventListener('click', function () { stopReplay(); live = true; show(frames.length - 1); });
  $('qWall').addEventListener('change', function () { scene.setOption('wall', this.value); });
  $('qLayers').addEventListener('change', function () { scene.setOption('layers', this.value); });
  $('qFib').addEventListener('change', function () { scene.setOption('fibers', this.value); });
  $('qField').addEventListener('change', function () { scene.setOption('field', this.value); });
  $('vS0').addEventListener('input', function () { syncSliceLabels(); sendView(); });
  $('vS1').addEventListener('input', function () { syncSliceLabels(); sendView(); });
  $('vVm').addEventListener('change', function () { scene.setOption('vmax', vmaxOpt()); });
  $('vAr').addEventListener('change', function () { scene.setOption('arrowStep', parseInt(this.value, 10)); });
  $('vOp').addEventListener('input', function () { $('vOpo').textContent = Math.round(this.value * 100) + '%'; scene.setOption('opacity', parseFloat(this.value)); });
  $('vAuto').addEventListener('change', function () { scene.setAuto(this.checked); });
  Array.prototype.forEach.call(document.querySelectorAll('[data-view]'), function (b) { b.addEventListener('click', function () { scene.setView(b.getAttribute('data-view')); }); });
  window.addEventListener('resize', function () { scene.resize(); plotsDirty = true; });
  window.addEventListener('ibm-tema', function () { plotsDirty = true; });

  /* schede */
  Array.prototype.forEach.call(document.querySelectorAll('.tabs [role="tab"]'), function (tb) {
    tb.addEventListener('click', function () {
      Array.prototype.forEach.call(document.querySelectorAll('.tabs [role="tab"]'), function (o) { o.setAttribute('aria-selected', o === tb ? 'true' : 'false'); $(o.getAttribute('aria-controls')).hidden = o !== tb; });
    });
  });

  /* interruttori della scena */
  var CHIPS = [['cut', 'Spaccato', true], ['follow', 'Lo spaccato segue la vista', false], ['glass', 'Parete trasparente', false], ['slice0', 'Sezione longitudinale', true], ['slice1', 'Sezione trasversale', false], ['arrows', 'Vettori', true], ['tracers', 'Traccianti', true], ['ports', 'Porte', true], ['box', 'Dominio', true]];
  function buildChips() {
    var c = $('chips'); c.innerHTML = '';
    CHIPS.forEach(function (d) {
      if (d[0] === 'ports' && !info.sources.length) return; if ((d[0] === 'glass' || d[0] === 'follow') && !info.cardiac) return;
      var b = el('button', { 'class': 'chip', type: 'button', 'aria-pressed': scene.options[d[0]] ? 'true' : 'false' }, d[1]);
      b.addEventListener('click', function () { var v = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', v ? 'true' : 'false'); scene.setOption(d[0], v); });
      c.appendChild(b);
    });
  }
  var KEYS = { whole: [['#ff8038', 'sangue dalle vene polmonari'], ['#599eff', 'sangue dalle vene cave'], ['#f4ead6', 'valvole'], ['#d9564c', 'aorta'], ['#4f86c6', 'arteria polmonare'], ['#cf8f8a', 'atri']],
    lv: [['#ff8038', 'sangue entrato dalla mitrale'], ['#a8c2e6', 'sangue già nel ventricolo'], ['#5fd39a', 'porta mitralica aperta'], ['#ff6b81', 'porta aortica aperta']], gen: [['#a8c2e6', 'traccianti interni alla membrana']] };
  function keyList() { if (!info) return []; if (!info.cardiac) return info.sources.length ? [] : KEYS.gen; return info.whole ? KEYS.whole : KEYS.lv; }
  function buildKeys() { $('keys').innerHTML = keyList().map(function (q) { return '<span><i style="background:' + q[0] + '"></i>' + q[1] + '</span>'; }).join(''); }
  function drawLegend(L) {
    lastLegend = L; var box = $('legends'), u = info ? (L.field === 'pres' ? (info.punit ? ' ' + info.punit : '') : (info.units === 'cgs' ? ' cm/s' : '')) : '', sc = info && L.field === 'pres' ? info.pscale : 1, s = '';
    if (L.slice) { var mx = L.slice.max / sc, d = mx >= 100 ? 0 : mx >= 10 ? 1 : mx >= 1 ? 2 : 3; s += '<div class="lg"><span class="ttl">' + (L.field === 'speed' ? 'Velocità' : L.field === 'pres' ? 'Pressione' : 'Velocità assiale') + '</span><div class="bar2" style="background:' + (L.slice.div ? L.lutDiv : L.lutSeq) + '"></div><div class="ends"><span>' + (L.slice.div ? '−' + num(mx, d) : '0') + '</span><span>' + (L.slice.div ? '+' : '') + num(mx, d) + u + '</span></div></div>'; }
    if (info && info.cardiac && L.wall === 'lam') s += '<div class="lg"><span class="ttl">Allungamento delle fibre</span><div class="bar2" style="background:' + L.lutWall + '"></div><div class="ends"><span>0,70</span><span>1,00</span><span>1,30</span></div></div>';
    box.innerHTML = s;
  }

  /* elenco dei casi e delle condizioni */
  function buildLists() {
    var c = $('caseList'); c.innerHTML = '';
    CASES3D.list.forEach(function (q) {
      var b = el('button', { 'class': 'case', type: 'button', 'aria-pressed': q.id === caseId ? 'true' : 'false' }); b.appendChild(el('b', null, q.name)); b.appendChild(el('span', null, q.group));
      b.addEventListener('click', function () { if (REC) return; caseId = q.id; userPar = {}; PRESETS.forEach(function (z) { if (z.id === presetId && z.only && z.only !== caseId) presetId = 'norm'; }); buildLists(); build(); }); c.appendChild(b);
    });
    var p = $('presetList'); p.innerHTML = '';
    PRESETS.forEach(function (q) {
      if (q.only && q.only !== caseId) return;
      var b = el('button', { 'class': 'case', type: 'button', 'aria-pressed': q.id === presetId ? 'true' : 'false' }); b.appendChild(el('b', null, q.name)); b.appendChild(el('span', null, q.note));
      b.addEventListener('click', function () { presetId = q.id; userPar = {}; buildLists(); build(); }); p.appendChild(b);
    });
  }

  /* scheda Modello */
  function buildModel() {
    var box = $('modBody'); box.innerHTML = '';
    if (!info.cardiac) { box.appendChild(el('p', { 'class': 'small' }, 'I casi di validazione hanno parametri fissati, per poter confrontare i risultati con i valori attesi. Si possono cambiare la griglia, il nucleo della delta e lo schema nella scheda Numerica.')); return; }
    var fsL = el('fieldset'), fsR = el('fieldset'), needRebuild = false; fsL.appendChild(el('legend', null, 'Parametri che agiscono subito')); fsR.appendChild(el('legend', null, 'Parametri che richiedono di ricostruire'));
    MODEL.forEach(function (d) {
      if (d.only && d.only !== info.id) return;
      if (info.par[d.k] == null) return; var id = 'm-' + d.k, v = info.par[d.k], f = el('div', { 'class': 'fld' }), lab = el('label', { 'for': id }, ((info.whole && d.lab4) || d.lab) + ' '), out = el('output', null, d.f(v)), inp = el('input', { type: 'range', id: id, min: d.min, max: d.max, step: d.step, value: v });
      lab.appendChild(out); f.appendChild(lab); f.appendChild(inp);
      inp.addEventListener('input', function () { var x = parseFloat(inp.value); out.textContent = d.f(x); userPar[d.k] = x; if (d.live) { var p = {}; p[d.k] = x; eng.send({ type: 'live', par: p }); info.par[d.k] = x; } else { needRebuild = true; rb.disabled = false; } });
      (d.live ? fsL : fsR).appendChild(f);
    });
    (info.whole ? [] : [['RbackMv', 'Insufficienza mitralica (la porta lascia rifluire il sangue verso l\'atrio)', 80], ['RbackAo', 'Insufficienza aortica (la porta lascia rifluire il sangue nel ventricolo)', 400]]).forEach(function (d) {
      var lab = el('label', { 'class': 'chk' }), inp = el('input', { type: 'checkbox' }); inp.checked = info.par[d[0]] !== 'inf' && isFinite(info.par[d[0]]); lab.appendChild(inp); lab.appendChild(document.createTextNode(' ' + d[1]));
      inp.addEventListener('change', function () { var p = {}; p[d[0]] = inp.checked ? d[2] : 'inf'; userPar[d[0]] = inp.checked ? d[2] : Infinity; eng.send({ type: 'live', par: p }); }); fsL.appendChild(lab);
    });
    var rb = el('button', { 'class': 'btn go', type: 'button' }, 'Applica e ricostruisci'); rb.disabled = true; rb.addEventListener('click', function () { build(); });
    var row = el('div', { 'class': 'btnrow' }); row.appendChild(rb); fsR.appendChild(row);
    fsL.appendChild(el('p', { 'class': 'small' }, 'L\'effetto di una modifica si legge dopo due o tre battiti, quando il serbatoio arterioso si è adattato.'));
    box.appendChild(fsL); box.appendChild(el('div', { style: 'height:6px' })); box.appendChild(fsR);
  }
  $('applyNum').addEventListener('click', function () {
    numPar = { N: parseInt($('nN').value, 10), hs: parseFloat($('nHs').value), dtScale: parseFloat($('nDt').value), kernel: $('nK').value, dfib: $('nDf').checked, filter: $('nFi').checked };
    if (presetId === 'std') { presetId = 'norm'; buildLists(); }
    build();
  });

  /* ---------- grafici ---------- */
  function buildPlots() {
    var box = $('plots'), pal = ['--s1', '--s2', '--s3', '--s4', '--s5']; box.innerHTML = ''; plotDefs = [];
    Object.keys(info.panels).forEach(function (pk) {
      var ser = info.series.filter(function (s) { return s.panel === pk; }); if (!ser.length) return;
      var d = el('div', { 'class': 'plot' }), cv = el('canvas'), lg = el('ul', { 'class': 'leg' }); d.appendChild(el('h3', null, info.panels[pk])); d.appendChild(cv); d.appendChild(lg);
      var def = { cv: cv, ser: ser.map(function (s, i) { var li = el('li'), sw = el('i'), val = el('b', null, '—'); sw.style.background = 'var(' + pal[i % 5] + ')'; li.appendChild(sw); li.appendChild(document.createTextNode(s.label)); li.appendChild(val); lg.appendChild(li); return { key: s.key, col: pal[i % 5], val: val, unit: s.unit }; }), log: ser.some(function (s) { return s.log; }) };
      box.appendChild(d); plotDefs.push(def);
    });
    if (info.cardiac) { var d2 = el('div', { 'class': 'plot pv' }), cv2 = el('canvas'); d2.appendChild(el('h3', null, 'Diagramma pressione–volume')); d2.appendChild(cv2); var lg2 = el('ul', { 'class': 'leg' }); lg2.innerHTML = '<li><i style="background:var(--s1)"></i>ultimo battito</li><li><i style="background:var(--mute)"></i>battiti precedenti</li>'; d2.appendChild(lg2); box.appendChild(d2); plotDefs.push({ cv: cv2, pv: true }); }
    plotsDirty = true;
  }
  function nice(lo, hi, n) { var sp = (hi - lo) / Math.max(1, n), p = Math.pow(10, Math.floor(Math.log10(sp))), f = sp / p, st = (f < 1.5 ? 1 : f < 3.5 ? 2 : f < 7.5 ? 5 : 10) * p, a = [], v; for (v = Math.ceil(lo / st) * st; v <= hi + 1e-9 * st; v += st) a.push(Math.abs(v) < 1e-12 * st ? 0 : v); return a; }
  function prep(cv) { var dpr = Math.min(window.devicePixelRatio || 1, 2), w = cv.clientWidth, h = cv.clientHeight; if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); } var g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h); return { g: g, w: w, h: h }; }
  function tickLabel(v, span) { var st = span / 4, d = st >= 1 ? 0 : Math.min(4, Math.ceil(-Math.log10(st))); return num(Math.abs(v) < 1e-9 ? 0 : v, d); }
  function drawPlot(def) {
    var c = prep(def.cv), g = c.g, W = c.w, H = c.h, ml = 46, mr = 8, mt = 6, mb = 20, t = cols.t, n = t.length; if (!W || n < 2) return;
    var per = info.period, t1 = Math.max(t[n - 1], per ? 2 * per : (info.tEnd || t[n - 1])), t0 = per ? Math.max(0, t1 - 3 * per) : 0, i0 = 0, i, k; while (i0 < n - 1 && t[i0] < t0) i0++;
    var lo = Infinity, hi = -Infinity, st = Math.max(1, Math.floor((n - i0) / 1500)), y;
    def.ser.forEach(function (s) { var a = cols[s.key]; for (i = i0; i < n; i += st) { y = a[i]; if (def.log) { if (!(y > 0)) continue; y = Math.log10(y); } if (y < lo) lo = y; if (y > hi) hi = y; } });
    if (!(hi > lo)) { hi = lo + 1; lo -= 1; } var pad = 0.06 * (hi - lo); lo -= pad; hi += pad; if (def.log) { lo = Math.floor(lo); hi = Math.ceil(hi); }
    var X = function (v) { return ml + (v - t0) / (t1 - t0) * (W - ml - mr); }, Y = function (v) { return mt + (hi - v) / (hi - lo) * (H - mt - mb); };
    g.font = '11px ' + cssVar('--mono'); g.fillStyle = cssVar('--mute'); g.strokeStyle = cssVar('--line'); g.lineWidth = 1; g.textBaseline = 'middle'; g.textAlign = 'right';
    (def.log ? nice(lo, hi, 4).filter(function (v) { return Math.abs(v - Math.round(v)) < 1e-9; }) : nice(lo, hi, 4)).forEach(function (v) { g.beginPath(); g.moveTo(ml, Y(v) + 0.5); g.lineTo(W - mr, Y(v) + 0.5); g.stroke(); g.fillText(def.log ? '10' + sup(v) : tickLabel(v, hi - lo), ml - 6, Y(v)); });
    g.textAlign = 'center'; g.textBaseline = 'top'; nice(t0, t1, 6).forEach(function (v) { g.fillText(tickLabel(v, t1 - t0), X(v), H - mb + 5); });
    if (per) { g.save(); g.setLineDash([2, 3]); for (k = Math.ceil((t0 - info.par.tOn) / per); info.par.tOn + k * per <= t1; k++) { var xb = X(info.par.tOn + k * per); if (xb < ml) continue; g.beginPath(); g.moveTo(xb + 0.5, mt); g.lineTo(xb + 0.5, H - mb); g.stroke(); } g.restore(); }
    g.lineWidth = 1.8; g.lineJoin = 'round';
    def.ser.forEach(function (s) { var a = cols[s.key], on = false; g.strokeStyle = cssVar(s.col); g.beginPath(); for (i = i0; i < n; i += st) { y = a[i]; if (def.log) { if (!(y > 0)) continue; y = Math.log10(y); } if (!on) { g.moveTo(X(t[i]), Y(y)); on = true; } else g.lineTo(X(t[i]), Y(y)); } g.stroke(); });
    var fr = frames[cur]; if (fr && fr.t >= t0 && fr.t <= t1) { g.strokeStyle = cssVar('--ink'); g.lineWidth = 1; g.beginPath(); g.moveTo(X(fr.t) + 0.5, mt); g.lineTo(X(fr.t) + 0.5, H - mb); g.stroke(); var row = rowAt(fr.t); def.ser.forEach(function (s) { var v = row[s.key], a = Math.abs(v); if (a < 5e-4 && !def.log) v = 0; s.val.textContent = (def.log ? v.toExponential(1).replace('.', ',') : num(v, a >= 100 ? 0 : a >= 10 ? 1 : a >= 1 || v === 0 ? 2 : 3)) + (s.unit ? ' ' + s.unit : ''); }); }
  }
  function sup(v) { var m = { '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' }; return String(Math.round(v)).split('').map(function (c) { return m[c] || c; }).join(''); }
  function drawPV(def) {
    var c = prep(def.cv), g = c.g, W = c.w, H = c.h, ml = 46, mr = 10, mt = 6, mb = 30, t = cols.t, n = t.length, V = cols.Vlv, P = cols.Plv, per = info.period, i; if (!W || n < 2) return;
    var t1 = t[n - 1], tA = Math.max(0, t1 - 3 * per), tB = Math.max(0, t1 - per), i0 = 0; while (i0 < n - 1 && t[i0] < tA) i0++;
    var x0 = 30, x1 = 140, y0 = -15, y1 = 160; for (i = i0; i < n; i++) { if (V[i] < x0) x0 = V[i] - 5; if (V[i] > x1) x1 = V[i] + 5; if (P[i] > y1) y1 = P[i] + 10; if (P[i] < y0) y0 = P[i] - 5; }
    var X = function (v) { return ml + (v - x0) / (x1 - x0) * (W - ml - mr); }, Y = function (v) { return mt + (y1 - v) / (y1 - y0) * (H - mt - mb); };
    g.font = '11px ' + cssVar('--mono'); g.fillStyle = cssVar('--mute'); g.strokeStyle = cssVar('--line'); g.lineWidth = 1; g.textBaseline = 'middle'; g.textAlign = 'right';
    nice(y0, y1, 5).forEach(function (v) { g.beginPath(); g.moveTo(ml, Y(v) + 0.5); g.lineTo(W - mr, Y(v) + 0.5); g.stroke(); g.fillText(num(v, 0), ml - 6, Y(v)); });
    g.textAlign = 'center'; g.textBaseline = 'top'; nice(x0, x1, 6).forEach(function (v) { g.beginPath(); g.moveTo(X(v) + 0.5, mt); g.lineTo(X(v) + 0.5, H - mb); g.stroke(); g.fillText(num(v, 0), X(v), H - mb + 5); });
    g.fillText('volume (mL)', ml + (W - ml - mr) / 2, H - 13); g.save(); g.translate(11, mt + (H - mt - mb) / 2); g.rotate(-Math.PI / 2); g.fillText('pressione (mmHg)', 0, -5); g.restore();
    g.lineJoin = 'round'; g.lineWidth = 1.2; g.strokeStyle = cssVar('--mute'); g.beginPath(); var on = false; for (i = i0; i < n && t[i] <= tB; i++) { if (!on) { g.moveTo(X(V[i]), Y(P[i])); on = true; } else g.lineTo(X(V[i]), Y(P[i])); } g.stroke();
    g.lineWidth = 2; g.strokeStyle = cssVar('--s1'); g.beginPath(); on = false; for (; i < n; i++) { if (!on) { g.moveTo(X(V[Math.max(0, i - 1)]), Y(P[Math.max(0, i - 1)])); on = true; } g.lineTo(X(V[i]), Y(P[i])); } g.stroke();
    var fr = frames[cur], row = fr && rowAt(fr.t); if (row) { g.fillStyle = cssVar('--ink'); g.beginPath(); g.arc(X(row.Vlv), Y(row.Plv), 4, 0, 6.2832); g.fill(); }
  }
  setInterval(function () { if (!plotsDirty || !info || !cols) return; plotsDirty = false; plotDefs.forEach(function (d) { if (d.pv) drawPV(d); else drawPlot(d); }); if (running) updateStatus(); }, 220);

  /* ---------- riepilogo per battito ---------- */
  function updateBeats() {
    if (!info || !info.cardiac) return; var t = cols.t, n = t.length, T = info.period, t0 = info.par.tOn, done = Math.floor((t[n - 1] - t0 + 1.01 * (info.sampleEvery || 1) * info.dt) / T + 1e-9), b, i; /* l'ultimo campione può precedere la fine del battito di un intervallo di campionamento */
    if (done <= beats.length) return;
    for (b = beats.length; b < done; b++) {
      var a = t0 + b * T, e = a + T, r = { edv: -1e9, esv: 1e9, pm: -1e9, as: -1e9, ad: 1e9, tw: 0, qo: 0, lk0: null, lk1: 0 }, last = null;
      for (i = 0; i < n; i++) { if (t[i] < a - 1e-9) continue; if (t[i] > e + 1e-9) break; if (last !== null) r.qo += 0.5 * (cols.Qao[i] + cols.Qao[last]) * (t[i] - t[last]); last = i;
        if (t[i] < a + 0.08 * T && cols.Vlv[i] > r.edv) r.edv = cols.Vlv[i]; if (cols.Vlv[i] < r.esv) r.esv = cols.Vlv[i]; if (cols.Plv[i] > r.pm) r.pm = cols.Plv[i]; if (cols.Pao[i] > r.as) r.as = cols.Pao[i]; if (cols.Pao[i] < r.ad) r.ad = cols.Pao[i]; if (Math.abs(cols.twist[i]) > Math.abs(r.tw)) r.tw = cols.twist[i]; if (r.lk0 === null) r.lk0 = cols.leak[i]; r.lk1 = cols.leak[i]; }
      beats.push(r);
    }
    var tb = $('beats'); tb.innerHTML = '';
    beats.forEach(function (r, k) { var tr = el('tr'); [k + 1, num(r.edv, 1), num(r.esv, 1), num(r.edv - r.esv, 1), num(100 * (1 - r.esv / r.edv), 0) + '%', num(r.pm, 0), num(r.as, 0) + ' / ' + num(r.ad, 0), num(r.qo / T * 60 / 1000, 2), num(r.tw, 1), num(r.lk1 - r.lk0, 2)].forEach(function (v) { tr.appendChild(el('td', null, String(v))); }); tb.appendChild(tr); });
  }

  /* ---------- cartiglio ---------- */
  function buildBlock() {
    var b = $('block'), h = info.cardiac, u = h ? ' cm' : ''; b.innerHTML = '';
    [['Caso', info.name], ['Griglia euleriana', info.N + ' × ' + (info.Ny || info.N) + ' × ' + (info.Nz || info.N) + ', h = ' + num(info.h, h ? 2 : 4) + u], ['Dominio periodico', info.whole ? num(info.L, 1) + ' × ' + num(info.Ly, 1) + ' × ' + num(info.Lz, 1) + u : 'lato ' + num(info.L, 1) + u],
      ['Punti lagrangiani', num(info.M, 0)]].concat(h ? [['Strati della parete', info.whole ? '3 nel ventricolo sinistro, 2 nel destro' : String(info.surfaces.filter(function (q) { return q.layer != null; }).length)]] : []).concat(info.valves && info.valves.length ? [['Valvole', info.valves.length + ' a cinematica guidata (' + num(info.nGuide, 0) + ' punti)']] : []).concat([['Elementi', num(info.nFib, 0) + ' fibre, ' + num(info.nSeg, 0) + ' legami, ' + num(info.nTeth, 0) + ' vincoli'], ['Passo temporale', sci(info.dt) + (h ? ' s' : '') + (info.period ? ' (' + num(info.period / info.dt, 0) + ' passi per battito)' : '')],
      ['Delta regolarizzata', info.kernel === 'k6' ? 'Bao–Kaye–Peskin, 6 punti' : 'Peskin, 4 punti'], ['Schema', 'punto medio, formalmente del 2° ordine' + (info.dfib ? '; divergenza nulla' : '; interpolazione convenzionale')],
      ['Fluido', 'ρ = ' + num(info.rho, 2) + ', μ = ' + num(info.mu, 3) + (h ? ' (g, cm, s)' : '') + (info.filter ? '; filtro dei modi di griglia' : '')], ['Calcolo', 'processo ' + eng.kind], ['Autore', window.IBM_APP ? window.IBM_APP.autore : '']
    ]).forEach(function (r) { var d = el('div'); d.appendChild(el('span', { 'class': 'k' }, r[0])); d.appendChild(el('div', { 'class': 'v' }, r[1])); b.appendChild(d); });
  }

  /* ---------- esportazione ---------- */
  function download(name, href) { var a = el('a', { href: href, download: name }); document.body.appendChild(a); a.click(); setTimeout(function () { a.remove(); }, 100); }
  function stamp() { return (info ? info.id : 'caso') + '-t' + (lastMsg ? lastMsg.t.toFixed(3).replace('.', '_') : '0'); }
  $('expPng').addEventListener('click', function () { if (!info) return; download('contorni-immersi-3d-' + stamp() + '.png', scene.snapshot()); $('expMsg').textContent = 'Immagine salvata.'; });
  $('expCsv').addEventListener('click', function () {
    if (!cols || !cols.t.length) return; var L = ['t' + (info.units === 'cgs' ? ' [s]' : '') + ';' + info.series.map(function (s) { return s.label + (s.unit ? ' [' + s.unit + ']' : ''); }).join(';')], i;
    for (i = 0; i < cols.t.length; i++) L.push([cols.t[i]].concat(keys.map(function (k) { return cols[k][i]; })).map(function (v) { return String(+(+v).toPrecision(7)).replace('.', ','); }).join(';'));
    download('contorni-immersi-3d-' + stamp() + '.csv', URL.createObjectURL(new Blob(['﻿' + L.join('\r\n')], { type: 'text/csv;charset=utf-8' }))); $('expMsg').textContent = 'Dati salvati: ' + cols.t.length + ' righe, separatore punto e virgola, virgola decimale.';
  });

  /* ---------- registrazione video ----------
     Il video è composto fotogramma per fotogramma (WebCodecs + MP4, con ripiego sulla ripresa in tempo reale). Per ogni
     fotogramma del video: la vista ruota del passo scelto, la scena è disegnata alla definizione del video e copiata su una
     tela di composizione, che aggiunge didascalia, firma, scale di colore e, se richiesto, la colonna con i grafici e i
     parametri. Il rallentamento inserisce fra due fotogrammi calcolati dei fotogrammi intermedi interpolati linearmente
     (posizioni della struttura, sezioni del campo, traccianti): il moto resta continuo anche quando un battito dura
     decine di secondi di video. */
  var VP = { sel: {} }, lastLegend = null, IF = null;
  var VC = { bg: '#070b13', box: '#0c121d', edge: '#1f2b3d', ink: '#e6edf5', soft: '#b9c6d8', mute: '#8e9cb1', grid: 'rgba(150,172,204,0.16)', cur: '#f2f5fa', s: ['#ff7a3d', '#5aa2ff', '#3fcf8e', '#b58cff', '#f2c14e'] };
  var FS = '"Barlow Condensed", "Barlow", system-ui, sans-serif', FM = '"JetBrains Mono", ui-monospace, monospace';
  function recState(msg, kind) { var l = $('recLine'); l.hidden = !msg; $('recTxt').textContent = msg || ''; $('recDot').className = 'dot' + (kind ? ' ' + kind : ''); $('vState').textContent = msg || recNote(); }
  function recNote() { if (typeof RECORDER === 'undefined' || !RECORDER.available()) return 'Questo browser non offre la registrazione video.'; return RECORDER.exact() ? 'Ogni fotogramma del video ha il suo istante: la cadenza non dipende dalla velocità del calcolo.' : 'Questo browser registra solo in tempo reale: la cadenza del video segue quella del calcolo.'; }
  var VCTRL = ['vLay', 'vMot', 'vSpd', 'vAmp', 'vRev', 'vFol', 'vSlow', 'vSrc', 'vRep', 'vRes', 'vFps', 'vBit', 'vSig'];
  function recButtons(on) {
    ['rec', 'rec2'].forEach(function (id) { $(id).textContent = on ? 'Ferma e salva' : 'Registra video'; $(id).classList.toggle('rec', on); });
    VCTRL.forEach(function (id) { $(id).disabled = on; }); Array.prototype.forEach.call(document.querySelectorAll('#vPick input'), function (x) { x.disabled = on; }); if (!on) syncPick();
  }
  function initials(s) { var w = s.replace(/^(prof|dott|ing)\.?\s+/i, '').split(/\s+/).filter(Boolean); return ((w[0] || '')[0] || '').toUpperCase() + ((w[w.length - 1] || '')[0] || '').toUpperCase(); }

  /* --- scheda Video: riquadri della colonna, durata del battito, definizioni, velocità --- */
  function timePanels() { return Object.keys(info.panels).filter(function (k) { return info.series.some(function (s) { return s.panel === k; }); }); }
  function vSel() {
    if (!VP.sel[info.id]) { var pk = timePanels(), def = info.whole ? ['p', 'pr', 'v'] : info.cardiac ? ['p', 'v', 'q'] : pk.slice(0, 3); VP.sel[info.id] = { t: def.filter(function (k) { return pk.indexOf(k) >= 0; }), pv: !!info.cardiac, beat: !!info.cardiac, par: true }; }
    return VP.sel[info.id];
  }
  function buildVideoUI() {
    var box = $('vPick'), sel = vSel(), pk = timePanels(); box.innerHTML = '';
    function chk(label, on, cb) { var l = el('label', { 'class': 'chk' }), x = el('input', { type: 'checkbox' }); x.checked = on; l.appendChild(x); l.appendChild(document.createTextNode(' ' + label)); x.addEventListener('change', function () { cb(x.checked); syncPick(); }); box.appendChild(l); return x; }
    pk.forEach(function (k) { var x = chk(info.panels[k], sel.t.indexOf(k) >= 0, function (on) { var now = pk.filter(function (q) { return q === k ? on : sel.t.indexOf(q) >= 0; }); sel.t = now; }); x.setAttribute('data-k', k); });
    box.appendChild(el('div', { 'class': 'sep' }));
    if (info.cardiac) { chk('Diagramma pressione–volume', sel.pv, function (on) { sel.pv = on; }); chk('Riepilogo del battito', sel.beat, function (on) { sel.beat = on; }); }
    chk(info.cardiac ? 'Parametri del modello' : 'Impostazioni del calcolo', sel.par, function (on) { sel.par = on; });
    syncPick(); syncVideo();
  }
  /* al massimo quattro grafici nel tempo: raggiunto il limite, gli altri si spengono */
  function syncPick() {
    if (!info) return; var sel = vSel(), full = sel.t.length >= 4;
    Array.prototype.forEach.call(document.querySelectorAll('#vPick input[data-k]'), function (x) { var on = sel.t.indexOf(x.getAttribute('data-k')) >= 0; x.checked = on; x.disabled = !!REC || (full && !on); x.parentNode.classList.toggle('off', full && !on); });
  }
  function framesPerBeat() { return info && info.frameDt ? (info.period || info.tEnd || 1) / info.frameDt : 160; }
  function syncVideo() {
    if (!info) return;
    var fps = parseInt($('vFps').value, 10), fpb = framesPerBeat(), lay = $('vLay').value, hv = $('vSlow').value || '2', rv = $('vRes').value || '1920x1080';
    $('vSlowLab').textContent = info.period ? 'Durata di un battito nel video' : 'Rallentamento del moto';
    $('vSlow').innerHTML = [1, 2, 3, 4, 6].map(function (k) { return '<option value="' + k + '">' + (info.period ? num(fpb * k / fps, 1) + ' s · ' : '') + (k === 1 ? 'fotogrammi calcolati, senza rallentamento' : 'rallentato ' + k + '×, con fotogrammi intermedi') + '</option>'; }).join(''); $('vSlow').value = hv;
    var res = [['1280x720', '1280 × 720'], ['1920x1080', '1920 × 1080'], ['2560x1440', '2560 × 1440']].concat(lay === 'plots' ? [] : [['1080x1080', '1080 × 1080 (quadrato)']]);
    $('vRes').innerHTML = res.map(function (r) { return '<option value="' + r[0] + '">' + r[1] + '</option>'; }).join(''); $('vRes').value = res.some(function (r) { return r[0] === rv; }) ? rv : '1920x1080';
    $('vPanBox').hidden = lay !== 'plots';
    var mot = $('vMot').value, v = parseFloat($('vSpd').value), A = parseFloat($('vAmp').value);
    $('vSpdBox').hidden = mot === 'fixed'; $('vAmpBox').hidden = mot !== 'swing'; $('vRevBox').hidden = mot === 'fixed'; $('vPrevBox').hidden = mot === 'fixed'; $('vFolBox').hidden = mot === 'fixed';
    $('vSpdO').textContent = num(v, 0) + '°/s · ' + (mot === 'swing' ? 'un\'andata e ritorno ogni ' + num(2 * Math.PI * A / v, 0) + ' s' : 'un giro ogni ' + num(360 / v, 0) + ' s') + ' di video';
    preview(); vInfo();
  }
  /* durata prevista della ripresa e angolo complessivo della rotazione */
  function vInfo() {
    if (!info) return; var fps = parseInt($('vFps').value, 10), hold = parseInt($('vSlow').value, 10) || 1, mot = $('vMot').value, v = parseFloat($('vSpd').value), src = $('vSrc').value, N = frames.length;
    var mem = src === 'mem' || (src === 'auto' && !running && N >= 20), sec, txt;
    if (mem && N >= 2) { var reps = parseInt($('vRep').value, 10); sec = reps * (1 + (N - 1) * hold) / fps; txt = 'Dai ' + N + ' fotogrammi in memoria (t da ' + num(frames[0].t, 2) + ' a ' + num(frames[N - 1].t, 2) + tUnit() + ') si ottengono ' + num(sec, 1) + ' s di video'; }
    else { sec = framesPerBeat() * hold / fps; txt = 'Riprendendo il calcolo, ' + (info.period ? 'ogni battito dura ' : 'il caso dura ') + num(sec, 1) + ' s di video; il file si chiude quando il calcolo si ferma'; }
    txt += mot === 'fixed' ? '. La vista resta ferma.' : mot === 'swing' ? '. La vista oscilla di ±' + $('vAmp').value + '°.' : '. In ' + num(sec, 1) + ' s la vista ruota di ' + num(v * sec, 0) + '°.';
    $('vInfo').textContent = txt;
  }
  /* anteprima della rotazione sullo schermo: il disegno della scena va a circa 60 immagini al secondo */
  function preview() { var on = $('vPrev').checked && $('vMot').value !== 'fixed' && !REC; scene.setAuto(on ? ($('vRev').checked ? -1 : 1) * parseFloat($('vSpd').value) * Math.PI / 180 / 60 : ($('vAuto').checked ? true : 0)); }
  ['vLay', 'vFps', 'vSlow', 'vSpd', 'vMot', 'vAmp', 'vRev', 'vPrev'].forEach(function (id) { $(id).addEventListener(id === 'vSpd' ? 'input' : 'change', syncVideo); });
  ['vSrc', 'vRep'].forEach(function (id) { $(id).addEventListener('change', vInfo); });

  /* --- fotogrammi intermedi --- */
  function lerpInto(d, a, b, s) { for (var i = 0; i < d.length; i++) d[i] = a[i] + s * (b[i] - a[i]); return d; }
  function buf(o, k, n, T) { if (!o[k] || o[k].length !== n) o[k] = new (T || Float32Array)(n); return o[k]; }
  function interp(a, b, s) {
    if (!a || s >= 1) return b; if (s <= 0) return a; if (a.pos.length !== b.pos.length) return s < 0.5 ? a : b;
    var f = IF || (IF = { sl: [] }), near = s < 0.5 ? a : b, k;
    f.t = a.t + s * (b.t - a.t); f.n = Math.round(a.n + s * (b.n - a.n)); f.act = a.act + s * (b.act - a.act); f.actPrev = a.act; f.open = near.open;
    f.pos = lerpInto(buf(f, 'pos', a.pos.length), a.pos, b.pos, s);
    f.lam = a.lam && b.lam && a.lam.length === b.lam.length ? lerpInto(buf(f, 'lam', a.lam.length), a.lam, b.lam, s) : near.lam;
    f.Q = a.Q && b.Q && a.Q.length === b.Q.length ? a.Q.map(function (q, i) { return q + s * (b.Q[i] - q); }) : near.Q;
    f.zeta = a.zeta && b.zeta && a.zeta.length === b.zeta.length ? a.zeta.map(function (z, i) { return z + s * (b.zeta[i] - z); }) : near.zeta;
    f.slices = (b.slices || []).map(function (sb, i) {
      var sa = a.slices && a.slices[i]; if (!sa || sa.axis !== sb.axis || sa.pos !== sb.pos || sa.u.length !== sb.u.length) return sb;
      var o = f.sl[i] || (f.sl[i] = {}); o.axis = sb.axis; o.pos = sb.pos; o.n = sb.n; o.n1 = sb.n1; o.n2 = sb.n2;
      ['u', 'v', 'w', 'p'].forEach(function (c) { o[c] = lerpInto(buf(o, c, sb[c].length), sa[c], sb[c], s); }); return o;
    });
    /* traccianti: interpolati se sono gli stessi; uno che ha attraversato il bordo periodico (salto grande) prende la posizione nuova */
    if (a.trp && b.trp && a.trc && b.trc && a.trc.length === b.trc.length) {
      var n = b.trc.length, P = buf(f, 'trp', 3 * n), A = a.trp, B = b.trp, jump = 0.08 * info.L;
      for (k = 0; k < n; k++) { var i3 = 3 * k, dx = B[i3] - A[i3], dy = B[i3 + 1] - A[i3 + 1], dz = B[i3 + 2] - A[i3 + 2]; if (Math.abs(dx) > jump || Math.abs(dy) > jump || Math.abs(dz) > jump) { P[i3] = B[i3]; P[i3 + 1] = B[i3 + 1]; P[i3 + 2] = B[i3 + 2]; } else { P[i3] = A[i3] + s * dx; P[i3 + 1] = A[i3 + 1] + s * dy; P[i3 + 2] = A[i3 + 2] + s * dz; } }
      f.trc = b.trc;
    } else { f.trp = near.trp; f.trc = near.trc; }
    return f;
  }

  /* --- composizione del fotogramma del video --- */
  function lb(t) { var a = cols.t, lo = 0, hi = a.length; while (lo < hi) { var m = (lo + hi) >> 1; if (a[m] < t) lo = m + 1; else hi = m; } return lo; }
  function fmtv(v, unit) { var a = Math.abs(v); if (a < 5e-4) v = 0; return num(v, a >= 100 ? 0 : a >= 10 ? 1 : a >= 1 || v === 0 ? 2 : 3) + (unit ? ' ' + unit : ''); }
  function spaced(g, px) { if ('letterSpacing' in g) g.letterSpacing = px; }
  function vbox(g, x, y, w, h, u) { g.fillStyle = VC.box; g.fillRect(x, y, w, h); g.strokeStyle = VC.edge; g.lineWidth = Math.max(1, u); g.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1); }
  function vtitle(g, txt, x, y, u) { g.font = '600 ' + Math.round(15 * u) + 'px ' + FS; g.fillStyle = VC.ink; g.textAlign = 'left'; g.textBaseline = 'top'; spaced(g, (0.6 * u).toFixed(1) + 'px'); g.fillText(txt.toUpperCase(), x, y); spaced(g, '0px'); }
  /* finestra temporale dei grafici: tutti i fotogrammi in memoria; nella ripresa del calcolo, il battito in corso e
     quello prima (anche se la ripresa è cominciata dopo: le serie registrate partono dall'inizio del calcolo) */
  function recWin(t) {
    var R = REC, T = info.period;
    if (R.mem) return [frames[0].t, Math.max(frames[frames.length - 1].t, frames[0].t + 1e-6)];
    if (!T) return [0, Math.max(t, info.tEnd || 0, 1e-6)];
    var e = t < info.par.tOn ? info.par.tOn : info.par.tOn + (Math.floor((t - info.par.tOn) / T + 1e-9) + 1) * T, t1 = Math.max(T, e);
    return [Math.max(0, t1 - 2 * T), t1];
  }
  /* intervallo minimo dell'asse: il 10 % del valore, perché una grandezza quasi costante non sembri oscillare */
  function span(lo, hi) { if (!isFinite(lo) || !isFinite(hi)) return [0, 1]; var m = Math.max(1e-9, 0.1 * Math.max(Math.abs(lo), Math.abs(hi))); if (hi - lo < m) { var c = 0.5 * (lo + hi); lo = c - m / 2; hi = c + m / 2; } return [lo, hi]; }
  function vPlot(g, x, y, W, H, pk, win, tc, u) {
    vbox(g, x, y, W, H, u); vtitle(g, info.panels[pk], x + 10 * u, y + 8 * u, u);
    var ser = info.series.filter(function (s) { return s.panel === pk; }), lg = ser.some(function (s) { return s.log; }), t = cols.t, row = rowAt(tc), lx = x + 10 * u, ly = y + 30 * u, i;
    /* legenda con i valori all'istante del fotogramma */
    g.font = '500 ' + Math.round(12.5 * u) + 'px ' + FM; g.textBaseline = 'middle';
    ser.forEach(function (s, k) {
      var v = row ? row[s.key] : NaN, txt = s.label + ' ' + (isFinite(v) ? (lg ? v.toExponential(1).replace('.', ',') : fmtv(v, s.unit)) : '—'), wdt = 14 * u + g.measureText(txt).width + 16 * u;
      if (lx + wdt > x + W - 8 * u && lx > x + 10 * u) { lx = x + 10 * u; ly += 18 * u; }
      g.fillStyle = VC.s[k % 5]; g.fillRect(lx, ly - 2 * u, 10 * u, 4 * u); g.fillStyle = VC.soft; g.fillText(txt, lx + 14 * u, ly); lx += wdt;
    });
    var ml = 50 * u, X0 = x + ml, X1 = x + W - 12 * u, Y0 = ly + 14 * u, Y1 = y + H - 22 * u; if (Y1 - Y0 < 20 * u) return;
    var i0 = lb(win[0]), i1 = Math.min(t.length, lb(win[1] + 1e-9) + 1), st = Math.max(1, Math.floor((i1 - i0) / 900)), lo = Infinity, hi = -Infinity, yv;
    ser.forEach(function (s) { var a = cols[s.key]; for (i = i0; i < i1; i += st) { yv = a[i]; if (lg) { if (!(yv > 0)) continue; yv = Math.log10(yv); } if (yv < lo) lo = yv; if (yv > hi) hi = yv; } });
    if (lg) { if (!(hi > lo)) { hi = (isFinite(lo) ? lo : 0) + 1; lo = hi - 2; } } else { var sp = span(lo, hi); lo = sp[0]; hi = sp[1]; } var pad = 0.07 * (hi - lo); lo -= pad; hi += pad; if (lg) { lo = Math.floor(lo); hi = Math.ceil(hi); }
    var X = function (v) { return X0 + (v - win[0]) / (win[1] - win[0]) * (X1 - X0); }, Y = function (v) { return Y0 + (hi - v) / (hi - lo) * (Y1 - Y0); };
    g.font = Math.round(11.5 * u) + 'px ' + FM; g.fillStyle = VC.mute; g.strokeStyle = VC.grid; g.lineWidth = Math.max(1, u); g.textAlign = 'right'; g.textBaseline = 'middle';
    (lg ? nice(lo, hi, 4).filter(function (v) { return Math.abs(v - Math.round(v)) < 1e-9; }) : nice(lo, hi, 4)).forEach(function (v) { var yy = Math.round(Y(v)) + 0.5; g.beginPath(); g.moveTo(X0, yy); g.lineTo(X1, yy); g.stroke(); g.fillText(lg ? '10' + sup(v) : tickLabel(v, hi - lo), X0 - 6 * u, yy); });
    g.textAlign = 'center'; g.textBaseline = 'top'; nice(win[0], win[1], 5).forEach(function (v) { g.fillText(tickLabel(v, win[1] - win[0]), X(v), Y1 + 5 * u); });
    var T = info.period, k; if (T) { g.save(); g.setLineDash([3 * u, 4 * u]); for (k = Math.ceil((win[0] - info.par.tOn) / T - 1e-9); info.par.tOn + k * T <= win[1] + 1e-9; k++) { var xb = Math.round(X(info.par.tOn + k * T)) + 0.5; if (xb < X0) continue; g.beginPath(); g.moveTo(xb, Y0); g.lineTo(xb, Y1); g.stroke(); } g.restore(); }
    /* curve: piene fino al cursore, attenuate dopo */
    g.lineJoin = 'round'; g.save(); g.beginPath(); g.rect(X0, Y0 - 2 * u, X1 - X0, Y1 - Y0 + 4 * u); g.clip();
    ser.forEach(function (s, k) {
      var a = cols[s.key]; [[true, 1], [false, 0.28]].forEach(function (ph) {
        g.globalAlpha = ph[1]; g.strokeStyle = VC.s[k % 5]; g.lineWidth = (ph[0] ? 2.2 : 1.6) * u; g.beginPath(); var on = false;
        for (i = i0; i < i1; i += st) { if (ph[0] ? t[i] > tc + 1e-9 : t[i] < tc - 1e-9) continue; yv = a[i]; if (lg) { if (!(yv > 0)) continue; yv = Math.log10(yv); } if (!on) { g.moveTo(X(t[i]), Y(yv)); on = true; } else g.lineTo(X(t[i]), Y(yv)); }
        g.stroke();
      });
    });
    g.globalAlpha = 1; g.restore();
    if (tc >= win[0] && tc <= win[1]) { var xc = Math.round(X(tc)) + 0.5; g.strokeStyle = VC.cur; g.globalAlpha = 0.85; g.lineWidth = Math.max(1, u); g.beginPath(); g.moveTo(xc, Y0); g.lineTo(xc, Y1); g.stroke(); g.globalAlpha = 1;
      if (row) ser.forEach(function (s, k) { var v = row[s.key]; if (lg) { if (!(v > 0)) return; v = Math.log10(v); } if (v < lo || v > hi) return; g.fillStyle = VC.s[k % 5]; g.beginPath(); g.arc(xc, Y(v), 3.4 * u, 0, 6.2832); g.fill(); }); }
  }
  /* diagramma pressione–volume: il battito in corso pieno, il resto della finestra attenuato */
  function vPV(g, x, y, W, H, win, tc, u) {
    vbox(g, x, y, W, H, u); vtitle(g, 'Diagramma pressione–volume', x + 10 * u, y + 8 * u, u);
    var loops = [['Vlv', 'Plv', 'VS']].concat(info.whole ? [['Vrv', 'Prv', 'VD']] : []), t = cols.t, i0 = lb(win[0]), i1 = Math.min(t.length, lb(win[1] + 1e-9) + 1), i, row = rowAt(tc), lx = x + 10 * u;
    g.font = '500 ' + Math.round(12.5 * u) + 'px ' + FM; g.textBaseline = 'middle';
    loops.forEach(function (L, k) { var txt = L[2] + (row ? ' ' + num(row[L[0]], 0) + ' mL · ' + num(row[L[1]], 0) + ' mmHg' : ''); g.fillStyle = VC.s[k]; g.fillRect(lx, 30 * u + y - 2 * u, 10 * u, 4 * u); g.fillStyle = VC.soft; g.fillText(txt, lx + 14 * u, y + 30 * u); lx += 30 * u + g.measureText(txt).width; });
    var X0 = x + 50 * u, X1 = x + W - 12 * u, Y0 = y + 46 * u, Y1 = y + H - 38 * u; if (Y1 - Y0 < 30 * u || i1 - i0 < 2) return;
    var x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    loops.forEach(function (L) { for (i = i0; i < i1; i++) { var v = cols[L[0]][i], p = cols[L[1]][i]; if (v < x0) x0 = v; if (v > x1) x1 = v; if (p < y0) y0 = p; if (p > y1) y1 = p; } });
    var sx = span(x0, x1), sy = span(y0, y1); x0 = sx[0]; x1 = sx[1]; y0 = sy[0]; y1 = sy[1]; var px = 0.06 * (x1 - x0), py = 0.06 * (y1 - y0); x0 -= px; x1 += px; y0 -= py; y1 += py;
    var X = function (v) { return X0 + (v - x0) / (x1 - x0) * (X1 - X0); }, Y = function (v) { return Y0 + (y1 - v) / (y1 - y0) * (Y1 - Y0); };
    g.font = Math.round(11.5 * u) + 'px ' + FM; g.fillStyle = VC.mute; g.strokeStyle = VC.grid; g.lineWidth = Math.max(1, u); g.textAlign = 'right'; g.textBaseline = 'middle';
    nice(y0, y1, 4).forEach(function (v) { var yy = Math.round(Y(v)) + 0.5; g.beginPath(); g.moveTo(X0, yy); g.lineTo(X1, yy); g.stroke(); g.fillText(num(v, 0), X0 - 6 * u, yy); });
    g.textAlign = 'center'; g.textBaseline = 'top'; nice(x0, x1, 5).forEach(function (v) { var xx = Math.round(X(v)) + 0.5; g.beginPath(); g.moveTo(xx, Y0); g.lineTo(xx, Y1); g.stroke(); g.fillText(num(v, 0), xx, Y1 + 5 * u); });
    g.fillText('volume (mL)', (X0 + X1) / 2, Y1 + 20 * u); g.save(); g.translate(x + 12 * u, (Y0 + Y1) / 2); g.rotate(-Math.PI / 2); g.textBaseline = 'middle'; g.fillText('pressione (mmHg)', 0, 0); g.restore();
    var T = info.period, bs = tc < info.par.tOn ? win[0] : info.par.tOn + Math.floor((tc - info.par.tOn) / T + 1e-9) * T;
    g.lineJoin = 'round';
    loops.forEach(function (L, k) {
      var V = cols[L[0]], P = cols[L[1]], on;
      g.globalAlpha = 0.25; g.strokeStyle = VC.s[k]; g.lineWidth = 1.4 * u; g.beginPath(); on = false; for (i = i0; i < i1; i++) { if (!on) { g.moveTo(X(V[i]), Y(P[i])); on = true; } else g.lineTo(X(V[i]), Y(P[i])); } g.stroke();
      g.globalAlpha = 1; g.lineWidth = 2.2 * u; g.beginPath(); on = false; for (i = Math.max(i0, lb(bs)); i < i1 && t[i] <= tc + 1e-9; i++) { if (!on) { g.moveTo(X(V[i]), Y(P[i])); on = true; } else g.lineTo(X(V[i]), Y(P[i])); } g.stroke();
      if (row) { g.fillStyle = VC.cur; g.beginPath(); g.arc(X(row[L[0]]), Y(row[L[1]]), 4.5 * u, 0, 6.2832); g.fill(); g.fillStyle = VC.s[k]; g.beginPath(); g.arc(X(row[L[0]]), Y(row[L[1]]), 3 * u, 0, 6.2832); g.fill(); }
    });
  }
  /* riepilogo di un battito completo, letto dalle serie registrate (come nella tabella sotto i grafici) */
  function beatStat(b) {
    var R = REC; if (R && R.bc[b]) return R.bc[b];
    var T = info.period, a = info.par.tOn + (b - 1) * T, e = a + T, t = cols.t, n = t.length, i = lb(a), w = info.whole, o = { edv: -1e9, esv: 1e9, pm: -1e9, as: -1e9, ad: 1e9, redv: -1e9, resv: 1e9, rpm: -1e9 };
    for (; i < n && t[i] <= e + 1e-9; i++) {
      var early = t[i] < a + 0.08 * T; if (early && cols.Vlv[i] > o.edv) o.edv = cols.Vlv[i]; if (cols.Vlv[i] < o.esv) o.esv = cols.Vlv[i]; if (cols.Plv[i] > o.pm) o.pm = cols.Plv[i]; if (cols.Pao[i] > o.as) o.as = cols.Pao[i]; if (cols.Pao[i] < o.ad) o.ad = cols.Pao[i];
      if (w) { if (early && cols.Vrv[i] > o.redv) o.redv = cols.Vrv[i]; if (cols.Vrv[i] < o.resv) o.resv = cols.Vrv[i]; if (cols.Prv[i] > o.rpm) o.rpm = cols.Prv[i]; }
    }
    if (R && t[n - 1] >= e - 1.01 * (info.sampleEvery || 1) * info.dt) R.bc[b] = o; return o;
  }
  function beatRows(tc) {
    var T = info.period, nb = tc < info.par.tOn ? 0 : Math.floor((tc - info.par.tOn) / T + 1e-6), rows = [];
    /* l'ultimo campione può precedere la fine del battito di un intervallo di campionamento */
    if (nb < 1 || cols.t[cols.t.length - 1] < info.par.tOn + nb * T - 1.01 * (info.sampleEvery || 1) * info.dt) return [['h', nb < 1 ? 'Primo battito in corso' : 'Battito ' + (nb + 1) + ' in corso'], ['Riepilogo', 'al termine del battito']];
    var o = beatStat(nb); rows.push(['h', 'Battito ' + nb + ' · ultimo completo']);
    rows.push(['VS telediastolico', num(o.edv, 1) + ' mL'], ['VS gittata · FE', num(o.edv - o.esv, 1) + ' mL · ' + num(100 * (1 - o.esv / o.edv), 0) + ' %'], ['VS pressione massima', num(o.pm, 0) + ' mmHg'], ['Aorta sist. / diast.', num(o.as, 0) + ' / ' + num(o.ad, 0) + ' mmHg']);
    if (info.whole) rows.push(['VD telediastolico', num(o.redv, 1) + ' mL'], ['VD gittata · FE', num(o.redv - o.resv, 1) + ' mL · ' + num(100 * (1 - o.resv / o.redv), 0) + ' %'], ['VD pressione massima', num(o.rpm, 0) + ' mmHg']);
    return rows;
  }
  function parRows() {
    if (info.cardiac) return MODEL.filter(function (d) { return (!d.only || d.only === info.id) && info.par[d.k] != null; }).map(function (d) { return [(info.whole && d.sl4) || d.sl, d.f(info.par[d.k])]; });
    return [['Griglia', info.N + ' × ' + (info.Ny || info.N) + ' × ' + (info.Nz || info.N)], ['Punti lagrangiani', num(info.M, 0)], ['Delta', info.kernel === 'k6' ? '6 punti, C³' : '4 punti, C¹'], ['Interpolazione', info.dfib ? 'a divergenza nulla' : 'convenzionale'], ['Passo temporale', sci(info.dt)], ['Fluido', 'ρ = ' + num(info.rho, 2) + ', μ = ' + num(info.mu, 3)]];
  }
  /* elenco etichetta–valore su una o due colonne; 'h' introduce un titoletto */
  function rowsHeight(rows, ncol, u) { var n = rows.filter(function (r) { return r[0] !== 'h'; }).length, nh = rows.length - n; return 34 * u + nh * 24 * u + Math.ceil(n / ncol) * 21 * u + 8 * u; }
  function vRows(g, x, y, W, H, title, rows, ncol, u) {
    vbox(g, x, y, W, H, u); vtitle(g, title, x + 10 * u, y + 8 * u, u);
    var cw = (W - 20 * u) / ncol, yy = y + 34 * u, c = 0, i, per = Math.ceil(rows.filter(function (r) { return r[0] !== 'h'; }).length / ncol), k = 0, top = yy;
    for (i = 0; i < rows.length; i++) {
      var r = rows[i];
      if (r[0] === 'h') { g.font = '600 ' + Math.round(12 * u) + 'px ' + FM; g.fillStyle = '#ff8a52'; g.textAlign = 'left'; g.textBaseline = 'middle'; spaced(g, (0.8 * u).toFixed(1) + 'px'); g.fillText(r[1].toUpperCase(), x + 10 * u, yy + 10 * u); spaced(g, '0px'); yy += 24 * u; top = yy; c = 0; k = 0; continue; }
      if (ncol > 1 && k === per) { c++; yy = top; }
      var cx = x + 10 * u + c * cw;
      g.textBaseline = 'middle'; g.textAlign = 'left'; g.font = '500 ' + Math.round(15 * u) + 'px ' + FS; g.fillStyle = VC.soft; g.fillText(r[0], cx, yy + 10 * u);
      g.textAlign = 'right'; g.font = '500 ' + Math.round(12.5 * u) + 'px ' + FM; g.fillStyle = VC.ink; g.fillText(r[1], cx + cw - 12 * u, yy + 10 * u);
      yy += 21 * u; k++;
    }
  }
  /* colonna accanto alla scena */
  function panel(g, x0, W, H, u, fr) {
    g.fillStyle = VC.bg; g.fillRect(x0, 0, W, H); g.fillStyle = VC.edge; g.fillRect(x0, 0, Math.max(1, Math.round(u)), H);
    var pad = 16 * u, x = x0 + pad, iw = W - 2 * pad, y = 16 * u, gap = 10 * u, sel = vSel();
    g.textAlign = 'left'; g.textBaseline = 'top'; g.fillStyle = VC.ink; g.font = '600 ' + Math.round(28 * u) + 'px ' + FS; spaced(g, (0.8 * u).toFixed(1) + 'px'); g.fillText(info.name.toUpperCase(), x, y); spaced(g, '0px');
    g.fillStyle = VC.mute; g.font = Math.round(12.5 * u) + 'px ' + FM; g.fillText('contorni immersi · griglia ' + info.N + '×' + (info.Ny || info.N) + '×' + (info.Nz || info.N) + ' · h = ' + num(info.h, info.cardiac ? 2 : 4) + (info.cardiac ? ' cm' : '') + ' · ' + (info.dfib ? 'divergenza nulla' : 'schema convenzionale'), x, y + 36 * u);
    y += 62 * u;
    var win = recWin(fr.t), tl = sel.t.filter(function (k) { return info.panels[k]; }), pv = info.cardiac && sel.pv, bt = info.cardiac && sel.beat, pr = sel.par;
    var bRows = bt ? beatRows(fr.t) : [], pRows = pr ? parRows() : [], pCols = iw > 560 * u ? 2 : 1, pH = pr ? rowsHeight(pRows, pCols, u) : 0, bH = 0, bW = 0, vW = 0;
    if (pv || bt) { bW = pv && bt ? Math.round(iw * 0.46) : bt ? iw : 0; vW = pv ? iw - bW - (bt ? gap : 0) : 0; bH = Math.max(pv ? 290 * u : 0, bt ? (66 + (info.whole ? 7 : 4) * 21) * u : 0); } /* altezza fissa: la colonna non salta quando il primo battito si completa */
    var foot = H - 14 * u, plotsH = foot - y - (bH ? bH + gap : 0) - (pH ? pH + gap : 0);
    if (!tl.length) { if (bH) bH += Math.max(0, plotsH); plotsH = 0; }
    var each = tl.length ? (plotsH - gap * (tl.length - 1)) / tl.length : 0;
    tl.forEach(function (k, i) { vPlot(g, x, y + i * (each + gap), iw, each, k, win, fr.t, u); });
    y += tl.length ? plotsH + gap : 0;
    if (bH) { if (pv) vPV(g, x, y, vW, bH, win, fr.t, u); if (bt) vRows(g, x + (pv ? vW + gap : 0), y, bW, bH, 'Riepilogo del battito', bRows, 1, u); y += bH + gap; }
    if (pH) vRows(g, x, y, iw, pH, info.cardiac ? 'Parametri del modello' : 'Impostazioni del calcolo', [].concat(pRows), pCols, u);
  }
  /* scale di colore e legenda dei traccianti, in basso a destra sulla scena */
  function sceneKeys(g, W, H, u) {
    var L = lastLegend, lut = scene.luts, bars = [], ks = keyList();
    if (L && L.slice && lut) { var sc = L.field === 'pres' ? info.pscale : 1, mx = L.slice.max / sc, d = mx >= 100 ? 0 : mx >= 10 ? 1 : mx >= 1 ? 2 : 3, un = L.field === 'pres' ? (info.punit ? ' ' + info.punit : '') : (info.units === 'cgs' ? ' cm/s' : ''); bars.push([L.field === 'speed' ? 'Velocità' : L.field === 'pres' ? 'Pressione' : 'Velocità assiale', L.slice.div ? lut.div : lut.seq, L.slice.div ? ['−' + num(mx, d), '0', '+' + num(mx, d) + un] : ['0', num(mx, d) + un]]); }
    if (L && info.cardiac && L.wall === 'lam' && lut) bars.push(['Allungamento delle fibre', lut.wall, ['0,70', '1,00', '1,30']]);
    if (!bars.length && !ks.length) return;
    var bw = 290 * u, rowsK = ks.length, bh = 12 * u + rowsK * 20 * u + bars.length * 50 * u + 6 * u, x = W - bw - 20 * u, y = H - bh - 20 * u, i;
    g.fillStyle = 'rgba(7,11,19,0.66)'; g.fillRect(x, y, bw, bh);
    var yy = y + 12 * u; g.textAlign = 'left'; g.textBaseline = 'middle'; g.font = '500 ' + Math.round(14 * u) + 'px ' + FS;
    ks.forEach(function (q, k) { var cx = x + 12 * u, cy = yy + k * 20 * u + 8 * u; g.fillStyle = q[0]; g.beginPath(); g.arc(cx + 5 * u, cy, 5 * u, 0, 6.2832); g.fill(); g.fillStyle = VC.soft; g.fillText(q[1], cx + 15 * u, cy); });
    yy += rowsK * 20 * u + (ks.length ? 4 * u : 0);
    bars.forEach(function (b) {
      g.font = '600 ' + Math.round(11 * u) + 'px ' + FM; g.fillStyle = VC.mute; g.textAlign = 'left'; spaced(g, (0.8 * u).toFixed(1) + 'px'); g.fillText(b[0].toUpperCase(), x + 12 * u, yy + 7 * u); spaced(g, '0px');
      var gr = g.createLinearGradient(x + 12 * u, 0, x + bw - 12 * u, 0); for (i = 0; i < 256; i += 15) gr.addColorStop(i / 255, 'rgb(' + b[1][3 * i] + ',' + b[1][3 * i + 1] + ',' + b[1][3 * i + 2] + ')');
      g.fillStyle = gr; g.fillRect(x + 12 * u, yy + 16 * u, bw - 24 * u, 9 * u);
      g.font = Math.round(11.5 * u) + 'px ' + FM; g.fillStyle = VC.soft; b[2].forEach(function (s, k) { var n = b[2].length; g.textAlign = k === 0 ? 'left' : k === n - 1 ? 'right' : 'center'; g.fillText(s, x + 12 * u + (bw - 24 * u) * k / (n - 1), yy + 36 * u); });
      yy += 50 * u;
    });
  }
  function compose(fr) {
    var R = REC, g = R.g, w = R.w, h = R.h, sw = R.sw, u = h / 1080;
    scene.render(); g.fillStyle = VC.bg; g.fillRect(0, 0, w, h); g.drawImage(scene.canvas, 0, 0, sw, h);
    /* didascalia in alto a sinistra: con la colonna dei grafici le pressioni sono già nei grafici */
    var line = 't = ' + num(fr.t, 3) + tUnit();
    if (info.cardiac) { var b = fr.t < info.par.tOn ? 0 : Math.floor((fr.t - info.par.tOn) / info.period) + 1; line += '   ' + (b ? 'battito ' + b : 'avvio') + '   ' + phase(fr); var row = rowAt(fr.t); if (row && !R.pw) line += '   P vs ' + num(row.Plv, 0) + ' mmHg' + (row.Prv != null ? '   P vd ' + num(row.Prv, 0) + ' mmHg' : ''); }
    g.font = '500 ' + Math.round(26 * u) + 'px ' + FM; g.textBaseline = 'top'; g.textAlign = 'left';
    var tw = g.measureText(line).width; g.fillStyle = 'rgba(7,11,19,0.72)'; g.fillRect(24 * u, 22 * u, tw + 28 * u, 44 * u); g.fillStyle = '#e2e9f2'; g.fillText(line, 38 * u, 31 * u);
    /* titolo e firma in basso a sinistra */
    var y0 = h - 86 * u, x0 = 24 * u, sq = 62 * u;
    if (R.sig) { g.fillStyle = '#d9430a'; g.fillRect(x0, y0, sq, sq); g.fillStyle = '#ffffff'; g.font = '700 ' + Math.round(30 * u) + 'px ' + FS; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(initials(R.sig), x0 + sq / 2, y0 + sq / 2 + 1 * u); x0 += sq + 16 * u; }
    g.textAlign = 'left'; g.textBaseline = 'top'; g.fillStyle = 'rgba(7,11,19,0.6)'; g.font = '600 ' + Math.round(27 * u) + 'px ' + FS; var t1 = (R.sig ? R.sig.toUpperCase() : info.name.toUpperCase()), t2 = (R.sig ? info.name + ' · ' : '') + 'metodo dei contorni immersi'; var w1 = g.measureText(t1).width; g.font = '400 ' + Math.round(21 * u) + 'px ' + FS; var w2 = g.measureText(t2).width;
    g.fillRect(x0 - 8 * u, y0 - 4 * u, Math.max(w1, w2) + 22 * u, sq + 8 * u);
    g.fillStyle = '#ffffff'; g.font = '600 ' + Math.round(27 * u) + 'px ' + FS; g.fillText(t1, x0, y0 + 2 * u); g.fillStyle = '#b9c6d8'; g.font = '400 ' + Math.round(21 * u) + 'px ' + FS; g.fillText(t2, x0, y0 + 35 * u);
    sceneKeys(g, sw, h, u);
    if (R.pw) panel(g, sw, R.pw, h, u, fr);
  }
  /* rotazione: l'angolo dipende soltanto dall'istante del video, quindi la velocità sul video finito è quella scelta */
  function recRot() {
    var R = REC; if (R.mot === 'fixed') return;
    var tau = R.enc.count() / R.fps, th = R.dir * (R.mot === 'swing' ? R.amp * Math.sin(R.spd * tau / R.amp) : R.spd * tau);
    scene.orbit(th - R.th); R.th = th;
  }
  function recEmit(f) { var R = REC; recRot(); scene.setFrame(f); compose(f); R.enc.add(R.cv); }
  /* ripresa del calcolo: a ogni fotogramma calcolato, i fotogrammi intermedi a partire dal precedente */
  function recPush(fr) {
    var R = REC, a, j; if (!R) return; a = R.prev;
    if (!a) recEmit(fr); else if (fr.t > a.t + 1e-12) for (j = 1; j <= R.hold; j++) recEmit(j === R.hold ? fr : interp(a, fr, j / R.hold));
    R.prev = fr;
  }
  function recLine() { var R = REC; if (!R) return; var n = R.enc.count(); recState((R.mem ? 'Ripresa dai fotogrammi in memoria' : 'Ripresa del calcolo') + ' · ' + num(n / R.fps, 1) + ' s di video · ' + n + ' fotogrammi' + (R.vtotal ? ' di ' + R.vtotal : '') + ' · ' + R.enc.codec + ' ' + R.w + ' × ' + R.h + (R.enc.exact ? '' : ' · cadenza in tempo reale'), 'on'); }
  /* fine della ripresa: prima il riquadro torna alle sue proporzioni, poi la scena ne rilegge la misura */
  function recRestore(R) { if (R) { if (R.th) scene.orbit(-R.th); if (R.fol0 != null) scene.setOption('follow', R.fol0); } $('stage').style.aspectRatio = ''; scene.setFixedSize(0); if (frames.length && cur >= 0) show(cur); plotsDirty = true; preview(); vInfo(); }
  function startRec() {
    if (REC || !info) return;
    if (typeof RECORDER === 'undefined' || !RECORDER.available()) { recState('Questo browser non offre la registrazione video.', ''); return; }
    var src = $('vSrc').value, mem = src === 'mem' || (src === 'auto' && !running && frames.length >= 20);
    if (mem && frames.length < 2) { recState('Non ci sono fotogrammi in memoria: avviare prima il calcolo, oppure scegliere la ripresa del calcolo mentre avanza.', ''); return; }
    if (!mem && blown) { recState('Il calcolo è divergito: azzerare prima di registrare.', ''); return; }
    var res = $('vRes').value.split('x'), w = parseInt(res[0], 10), h = parseInt(res[1], 10), fps = parseInt($('vFps').value, 10), reps = mem ? parseInt($('vRep').value, 10) : 1, hold = parseInt($('vSlow').value, 10) || 1;
    var pw = $('vLay').value === 'plots' ? 2 * Math.round(0.35 * h) : 0, sw = w - pw;
    var cv = document.createElement('canvas'); cv.width = w; cv.height = h; stopReplay();
    $('stage').style.aspectRatio = sw + ' / ' + h; scene.setAuto(0); $('vAuto').checked = false; scene.setFixedSize(sw, h);
    var R = { cv: cv, g: cv.getContext('2d'), w: w, h: h, sw: sw, pw: pw, fps: fps, mem: mem, reps: reps, hold: hold, mot: $('vMot').value, spd: parseFloat($('vSpd').value) * Math.PI / 180, amp: parseFloat($('vAmp').value) * Math.PI / 180, dir: $('vRev').checked ? -1 : 1, th: 0,
      fol0: null, sig: $('vSig').value.trim(), total: mem ? reps * frames.length : 0, vtotal: mem ? reps * (1 + (frames.length - 1) * hold) : 0, enc: null, stop: false, prev: null, bc: {} };
    if ($('vFol').checked && R.mot !== 'fixed' && scene.options.cut && !scene.options.follow) { R.fol0 = false; scene.setOption('follow', true); }
    recState('Preparazione della ripresa…', 'on');
    RECORDER.start({ canvas: cv, fps: fps, bitrate: parseFloat($('vBit').value), onError: function (e) { endRec('Codifica interrotta: ' + (e && e.message ? e.message : 'errore del codificatore') + '.'); } }).then(function (enc) {
      R.enc = enc; REC = R; recButtons(true); recLine();
      if (mem) { if (running) { eng.send({ type: 'pause' }); running = false; $('run').textContent = 'Avvia'; } live = false; recMem(0, 0); }
      else { live = true; if (frames.length) recPush(frames[frames.length - 1]); if (!running) $('run').click(); }
    }, function (e) { recRestore(R); recState('La registrazione non è partita: ' + e.message + '.', ''); });
  }
  /* ripresa dai fotogrammi in memoria: un fotogramma del video alla volta, aspettando il codificatore;
     a ogni ripetizione si riparte dal primo fotogramma senza interpolare il salto */
  function recMem(k, j) {
    var R = REC; if (!R || !R.mem) return; if (R.stop || k >= R.total) { finishRec(); return; }
    var L = frames.length, i = k % L, sub = i === 0 ? 1 : R.hold, f = j < sub - 1 ? interp(frames[i - 1], frames[i], (j + 1) / sub) : frames[i];
    cur = i; recEmit(f); if (R.enc.count() % 6 === 0) { updateTimeline(); recLine(); }
    var last = j + 1 >= sub; R.enc.wait().then(function () { setTimeout(function () { recMem(last ? k + 1 : k, last ? 0 : j + 1); }, 0); });
  }
  function finishRec() {
    var R = REC; if (!R) return; REC = null; recButtons(false);
    if (!R.enc || R.enc.count() === 0) { if (R.enc) R.enc.cancel(); recRestore(R); recState('Ripresa annullata: nessun fotogramma registrato.', ''); return; }
    recState('Chiusura del file video…', 'on');
    R.enc.finish().then(function (tk) {
      recRestore(R); var name = 'contorni-immersi-3d-' + info.id + '.' + tk.ext; download(name, URL.createObjectURL(tk.blob));
      recState('Video salvato: ' + name + ' · ' + num(tk.seconds, 1) + ' s, ' + tk.frames + ' fotogrammi, ' + num(tk.blob.size / 1048576, 1) + ' MB.', 'ok');
    }, function (e) { recRestore(R); recState('Il file video non è stato chiuso: ' + (e && e.message ? e.message : 'errore') + '.', ''); });
  }
  function endRec(msg) { var R = REC; REC = null; recButtons(false); if (R && R.enc) R.enc.cancel(); recRestore(R); recState(msg, ''); }
  function toggleRec() { if (REC) { if (REC.mem) REC.stop = true; else finishRec(); } else startRec(); }
  $('rec').addEventListener('click', toggleRec); $('rec2').addEventListener('click', toggleRec); $('vState').textContent = recNote();

  /* ---------- avvio ---------- */
  buildLists(); startEngine(); build();
  window.__ibm3d = { state: function () { return { info: info, frames: frames.length, cur: cur, running: running, rate: rate, t: lastMsg ? lastMsg.t : 0, rows: cols ? cols.t.length : 0, engine: eng.kind, beats: beats.length, blown: blown }; } };
})();
