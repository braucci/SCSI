/* ============================================================================
   INTERFACCIA
   Riceve dal motore fotogrammi completi (campi, posizioni, grandezze) e si occupa di
   disegno, grafici, comandi, registrazione ed esportazioni. Non tocca mai il solutore.
   ============================================================================ */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var app = {
    caseId: 'heart', preset: 'norm', par: {}, num: {}, C: null, info: null, F: null, hist: null, keys: [], beats: [], gen: 0,
    field: 'speed', cscale: 1, res: 1080, fps: 30, secs: 8, frames: 240, bitrate: 10e6, layout: 'field', running: false, ended: false, worker: false,
    base: null, view: null, zoom: 1, cx: 0, cy: 0, rec: null, recStarting: false, takes: [], sig: 'Prof. Biagio Raucci',
    ov: { strut: true, trac: true, stream: false, vec: false, grid: false, probe: false }
  };
  var cv = $('cv'), ctx = cv.getContext('2d'), off = document.createElement('canvas'), octx = off.getContext('2d'), film = document.createElement('canvas'), img = null, scr = null, dl = null, send = null;
  var SIGKEY = 'cuore-ib-firma'; try { var sv = localStorage.getItem(SIGKEY); if (sv !== null) app.sig = sv; } catch (e) { }
  if (window.claude && window.claude.use) window.claude.use('downloads').then(function (d) { dl = d; }, function () { });

  /* ---------- collegamento con il motore di simulazione ---------- */
  function fallback() { var h = ENGINE.make(function (m) { setTimeout(function () { onMsg(m); }, 0); }); send = function (m) { h(m); }; app.worker = false; }
  function connect() {
    try {
      var w;
      try { /* processo costruito dal testo delle funzioni: funziona anche con la pagina aperta da disco */
        var src = "'use strict';\nvar IB = (" + IB_FACTORY.toString() + ")();\nvar CASES = (" + CASES_FACTORY.toString() + ")();\nvar ENGINE = (" + ENGINE_FACTORY.toString() + ")();\nvar handle = ENGINE.make(function (m, tr) { self.postMessage(m, tr || []); });\nself.onmessage = function (e) { handle(e.data); };";
        w = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
      } catch (e0) { w = new Worker('worker.js'); }
      w.onmessage = function (e) { onMsg(e.data); };
      w.onerror = function (e) { if (e && e.preventDefault) e.preventDefault(); if (app.worker) { try { w.terminate(); } catch (x) { } fallback(); build(); } };
      send = function (m) { w.postMessage(m); }; app.worker = true;
    } catch (e) { fallback(); }
  }

  /* ---------- tavolozze ---------- */
  function lut(stops) { var L = new Uint8Array(768), n = stops.length - 1, i, k; for (i = 0; i < 256; i++) { var f = i / 255 * n, a = Math.min(n - 1, Math.floor(f)), t = f - a; for (k = 0; k < 3; k++) L[i * 3 + k] = Math.round(stops[a][k] + (stops[a + 1][k] - stops[a][k]) * t); } return L; }
  var LUTS = {
    vort: lut([[110, 214, 255], [36, 120, 235], [14, 44, 104], [7, 11, 19], [112, 36, 16], [240, 98, 32], [255, 216, 124]]),
    speed: lut([[7, 11, 19], [40, 24, 96], [128, 36, 110], [214, 72, 62], [250, 152, 44], [252, 240, 172]]),
    pres: lut([[16, 26, 80], [30, 94, 176], [50, 168, 160], [236, 214, 98], [232, 112, 48], [150, 24, 44]])
  };
  var FIELD_NAME = { vort: 'vorticità', pres: 'pressione', speed: 'velocità', none: '' }, TRC = ['#7fd4ff', '#ffc061', '#f4f6fa'];
  var LIGHT = { sheet: '#ffffff', line: '#c5cdd8', ink: '#0f1c2e', mute: '#516074', s: ['#d9430a', '#1d5fbf', '#1f8a5f', '#8a4fb8', '#a87400'], band: '#eef1f5' };
  var DARK = { sheet: '#0d1522', line: '#27384d', ink: '#e2e9f2', mute: '#93a2b8', s: ['#ff7a3d', '#6aa8ff', '#5fd39a', '#c79bf0', '#f0c040'], band: '#18243a' };
  function fmt(v, d) { if (v == null || !isFinite(v)) return '–'; var a = Math.abs(v); if (a !== 0 && (a < 1e-3 || a >= 1e5)) return v.toExponential(2).replace('.', ','); return v.toFixed(d == null ? 2 : d).replace('.', ','); }
  function cgs() { return app.C.units === 'cgs'; }

  /* ---------- costruzione del caso ---------- */
  function params() { var par = {}, k; for (k in app.par) par[k] = app.par[k]; for (k in app.num) par[k] = app.num[k]; return par; }
  function build() {
    finishRec();
    var par = params(), C = app.C = CASES[app.caseId](par);
    app.gen++; app.F = null; app.info = null; app.running = false; app.ended = false;
    app.keys = C.series.map(function (s) { return s.key; }); app.hist = { t: [] }; app.keys.forEach(function (k) { app.hist[k] = []; }); app.beats = [];
    app.span = C.period || C.tEnd || 1; app.frames = app.fps * app.secs; app.frameDt = app.span / app.frames; app.vs = { vort: 0, speed: 0, lo: 0, hi: 0 };
    var sel = $('qView'); sel.textContent = ''; C.views.forEach(function (v, i) { var o = document.createElement('option'); o.value = i; o.textContent = v.name; sel.appendChild(o); });
    setBase(0);
    $('caseGroup').textContent = C.group; $('caseName').textContent = C.name; $('caseDescr').textContent = C.descr;
    $('beatBox').hidden = !C.period; $('presetBox').hidden = app.caseId !== 'heart'; $('qStop').hidden = !C.period; $('qStop').value = '0';
    $('plotCap').textContent = 'Grandezze sotto controllo · ascissa: tempo' + (C.period ? ' in secondi · fasce grigie: sistole' : '');
    $('beatRows').innerHTML = '<tr><td colspan="9" style="text-align:left;font-family:var(--body)">Nessun battito completo: il riepilogo compare alla fine del primo ciclo.</td></tr>';
    buildPlots(); buildModel(); syncNum(); syncVideo(); setRun(false); status('Costruzione del modello…');
    send({ type: 'build', gen: app.gen, caseId: app.caseId, par: par, frames: app.frames });
  }
  function setBase(i) {
    var v = app.C.views[i].v; app.base = v; app.zoom = 1; app.cx = 0.5 * (v[0] + v[2]); app.cy = 0.5 * (v[1] + v[3]); sizeCanvas(); setView();
  }
  function sizeCanvas() {
    var v = app.base, ar = (v[2] - v[0]) / (v[3] - v[1]);
    $('sheetf').style.setProperty('--ar', ar.toFixed(4)); $('stage').style.setProperty('--ar', ar.toFixed(4));
    if (ar >= 1) { cv.width = app.res; cv.height = 2 * Math.round(app.res / ar / 2); } else { cv.height = app.res; cv.width = 2 * Math.round(app.res * ar / 2); }
  }
  function setView() {
    var b = app.base, L = app.C.cfg.L, w = (b[2] - b[0]) / app.zoom, h = (b[3] - b[1]) / app.zoom, lx = Math.min(b[0], 0), ly = Math.min(b[1], 0), hx = Math.max(b[2], L), hy = Math.max(b[3], L);
    app.cx = Math.min(Math.max(app.cx, lx + w / 2), hx - w / 2); app.cy = Math.min(Math.max(app.cy, ly + h / 2), hy - h / 2);
    app.view = [app.cx - w / 2, app.cy - h / 2, app.cx + w / 2, app.cy + h / 2];
    $('zLab').textContent = fmt(app.zoom, app.zoom < 10 && app.zoom % 1 ? 1 : 0) + '×'; cv.classList.toggle('pan', app.zoom > 1);
  }

  /* ---------- messaggi dal motore ---------- */
  var lastPlot = 0;
  function onMsg(m) {
    if (m.gen !== app.gen) return;
    if (m.type === 'ready') { app.info = m.info; scr = new Float32Array(m.info.N * m.info.N); off.width = off.height = m.info.N; img = octx.createImageData(m.info.N, m.info.N); return; }
    if (m.type !== 'frame') return;
    var H = app.hist, i, k, r, gen = app.gen;
    app.F = m; app.ended = m.ended;
    for (i = 0; i < m.rows.length; i++) { r = m.rows[i]; H.t.push(r[0]); for (k = 0; k < app.keys.length; k++) H[app.keys[k]].push(r[k + 1]); }
    if (H.t.length > 60000) for (k in H) H[k].splice(0, 15000);
    if (app.C.period) { var cyc = Math.floor((m.t + 1e-9) / app.C.period); while (app.beats.length < cyc) beatStats(app.beats.length); }
    render();
    var wait = (app.rec && m.loop) ? recFrame(m) : null, now = performance.now();
    if (m.reason) {
      if (m.reason === 'init') status('Pronto. ' + app.info.M + ' punti lagrangiani, Δt = ' + fmt(app.info.dt, 6) + (cgs() ? ' s' : '') + '. Premi Avvia.');
      else if (m.reason === 'blown') { setRun(false); status('Calcolo arrestato: numero di Courant ' + fmt(m.cfl, 2) + '. Riduci il passo temporale nella scheda Numerica e ricostruisci.', true); finishRec(); }
      else if (m.reason === 'end') { setRun(false); status('Prova conclusa a t = ' + fmt(m.t, 2) + '. Azzera per ripeterla.'); finishRec(); }
      else if (m.reason === 'until') { setRun(false); $('qStop').value = '0'; liveStatus('Fermato a fine battito. '); }
      else if (m.reason === 'pause') { setRun(false); liveStatus('In pausa. '); }
      else liveStatus('');
      drawPlots(); block(); lastPlot = now; if (app.rec) recLine();
    } else if (now - lastPlot > 300) { lastPlot = now; drawPlots(); block(); liveStatus(''); }
    var ack = function () { if (gen === app.gen) send({ type: 'ack', gen: gen }); };
    if (wait) wait.then(ack, ack); else ack();
  }
  function beatStats(kb) {
    var H = app.hist, T = app.C.period, t0 = kb * T, t1 = t0 + T, i, n = H.t.length, o = { n: kb + 1, EDA: -1e9, ESA: 1e9, Pmax: -1e9, Amax: -1e9, Amin: 1e9, Qmax: -1e9, reg: 0 }, prev = -1;
    for (i = 0; i < n; i++) {
      var t = H.t[i]; if (t < t0 || t >= t1) continue;
      o.EDA = Math.max(o.EDA, H.Alv[i]); o.ESA = Math.min(o.ESA, H.Alv[i]); o.Pmax = Math.max(o.Pmax, H.Plv[i]); o.Qmax = Math.max(o.Qmax, H.Qao[i]);
      if (t > 0.12) { o.Amax = Math.max(o.Amax, H.Pao[i]); o.Amin = Math.min(o.Amin, H.Pao[i]); }
      if (prev >= 0 && H.act[i] > 0.02) o.reg -= H.Qmi[i] * (t - H.t[prev]);
      prev = i;
    }
    app.beats.push(o);
    var tb = $('beatRows'); if (app.beats.length === 1) tb.textContent = '';
    var tr = document.createElement('tr'), cells = [o.n, fmt(o.EDA), fmt(o.ESA), fmt(o.EDA - o.ESA), fmt(100 * (o.EDA - o.ESA) / o.EDA, 1) + ' %', fmt(o.Pmax, 0), fmt(o.Amax, 0) + ' / ' + fmt(o.Amin, 0), fmt(o.Qmax, 1), fmt(o.reg)];
    cells.forEach(function (c) { var td = document.createElement('td'); td.textContent = c; tr.appendChild(td); }); tb.appendChild(tr);
  }

  /* ---------- disegno del campo ---------- */
  function samp(q, x, y) {
    var N = app.info.N, h = app.info.h, sx = x / h, sy = y / h, i = Math.floor(sx), j = Math.floor(sy), fx = sx - i, fy = sy - j;
    i = ((i % N) + N) % N; j = ((j % N) + N) % N; var i1 = (i + 1) % N, j1 = (j + 1) % N;
    return (1 - fx) * (1 - fy) * q[j * N + i] + fx * (1 - fy) * q[j * N + i1] + (1 - fx) * fy * q[j1 * N + i] + fx * fy * q[j1 * N + i1];
  }
  function vorticity() {
    var F = app.F, N = app.info.N, ih = 1 / (2 * app.info.h), u1 = F.u1, u2 = F.u2, i, j, ip, im, jp, jm;
    for (j = 0; j < N; j++) { jp = ((j + 1) % N) * N; jm = ((j + N - 1) % N) * N; for (i = 0; i < N; i++) { ip = (i + 1) % N; im = (i + N - 1) % N; scr[j * N + i] = ((u2[j * N + ip] - u2[j * N + im]) - (u1[jp + i] - u1[jm + i])) * ih; } }
    return scr;
  }
  function render() {
    var F = app.F, I = app.info; if (!F || !I) return;
    var C = app.C, N = I.N, h = I.h, W = cv.width, H = cv.height, v = app.view, sx = W / (v[2] - v[0]), sy = H / (v[3] - v[1]), px = Math.max(W, H) / 1080;
    function X(x) { return (x - v[0]) * sx; } function Y(y) { return H - (y - v[1]) * sy; }
    var f = app.field, lo = 0, hi = 1, q = null, k, i, j, unit = '', VS = app.vs, u1 = F.u1, u2 = F.u2, NN = N * N;
    VS.speed = VS.speed ? VS.speed + 0.15 * (F.umax - VS.speed) : F.umax;
    if (f === 'vort') {
      q = vorticity(); var r = 0; for (k = 0; k < NN; k++) r += q[k] * q[k]; r = 3.5 * Math.sqrt(r / NN) + 1e-30;
      VS.vort = VS.vort ? VS.vort + 0.1 * (r - VS.vort) : r; hi = VS.vort / app.cscale; lo = -hi; unit = cgs() ? '1/s' : '';
    } else if (f === 'pres') {
      q = F.p; var a = 1e300, b = -1e300; for (k = 0; k < NN; k++) { if (q[k] < a) a = q[k]; if (q[k] > b) b = q[k]; }
      if (b - a < 1e-12) b = a + 1e-12;
      if (VS.hi === VS.lo) { VS.lo = a; VS.hi = b; } else { VS.lo += 0.15 * (a - VS.lo); VS.hi += 0.15 * (b - VS.hi); }
      var mid = 0.5 * (VS.lo + VS.hi), half = 0.5 * (VS.hi - VS.lo) / app.cscale; lo = mid - half; hi = mid + half;
      if (cgs()) { lo = Math.max(lo, -15); if (app.cscale === 1) hi = Math.min(Math.max(hi, 20), 170); } unit = C.punit || '';
    } else if (f === 'speed') {
      q = scr; for (k = 0; k < NN; k++) q[k] = Math.sqrt(u1[k] * u1[k] + u2[k] * u2[k]); lo = 0; hi = 0.8 * VS.speed / app.cscale + 1e-30; unit = cgs() ? 'cm/s' : '';
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.fillStyle = '#070b13'; ctx.fillRect(0, 0, W, H);
    if (q) {
      var L3 = LUTS[f], d = img.data, sca = 255 / (hi - lo), o, c;
      for (j = 0; j < N; j++) { var rr = (N - 1 - j) * N * 4, row = j * N; for (i = 0; i < N; i++) { c = (q[row + i] - lo) * sca; c = c < 0 ? 0 : c > 255 ? 255 : c | 0; o = rr + i * 4; d[o] = L3[c * 3]; d[o + 1] = L3[c * 3 + 1]; d[o + 2] = L3[c * 3 + 2]; d[o + 3] = 255; } }
      octx.putImageData(img, 0, 0); ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(off, v[0] / h + 0.5, N - (v[3] / h + 0.5), (v[2] - v[0]) / h, (v[3] - v[1]) / h, 0, 0, W, H);
    }
    if (app.ov.grid && h * sx >= 5) {
      ctx.strokeStyle = 'rgba(190,205,225,0.16)'; ctx.lineWidth = 1; ctx.beginPath();
      for (i = Math.ceil(v[0] / h); i * h <= v[2]; i++) { ctx.moveTo(Math.round(X(i * h)) + 0.5, 0); ctx.lineTo(Math.round(X(i * h)) + 0.5, H); }
      for (j = Math.ceil(v[1] / h); j * h <= v[3]; j++) { ctx.moveTo(0, Math.round(Y(j * h)) + 0.5); ctx.lineTo(W, Math.round(Y(j * h)) + 0.5); }
      ctx.stroke();
    }
    var um = Math.max(VS.speed, 1e-30);
    if (app.ov.stream) {
      var ns = 17, dx = (v[2] - v[0]) / ns, ny = Math.round((v[3] - v[1]) / dx), dir, st;
      ctx.lineWidth = 1.1 * px; ctx.strokeStyle = 'rgba(232,240,255,0.38)'; ctx.beginPath();
      for (j = 0; j < ny; j++) for (i = 0; i < ns; i++) {
        var x0 = v[0] + (i + 0.5) * dx, y0 = v[1] + (j + 0.5) * dx;
        for (dir = -1; dir <= 1; dir += 2) {
          var x = x0, y = y0; ctx.moveTo(X(x), Y(y));
          for (st = 0; st < 30; st++) {
            var ux = samp(u1, x, y), uy = samp(u2, x, y), s = Math.sqrt(ux * ux + uy * uy); if (s < 0.05 * um) break;
            var e = 0.6 * h / s, xm = x + 0.5 * dir * e * ux, ym = y + 0.5 * dir * e * uy; ux = samp(u1, xm, ym); uy = samp(u2, xm, ym); s = Math.sqrt(ux * ux + uy * uy); if (s < 1e-30) break;
            e = 0.6 * h / s; x += dir * e * ux; y += dir * e * uy; ctx.lineTo(X(x), Y(y));
          }
        }
      }
      ctx.stroke();
    }
    if (app.ov.trac) {
      var rad = Math.max(2, 2.8 * px) * Math.min(1.6, Math.sqrt(app.zoom)), m, col, tn = F.tx.length;
      for (col = 0; col < 3; col++) { ctx.fillStyle = TRC[col]; ctx.globalAlpha = 0.8; for (m = 0; m < tn; m++) if (F.tc[m] === col) { var tx = X(F.tx[m]), ty = Y(F.ty[m]); if (tx > -2 && tx < W + 2 && ty > -2 && ty < H + 2) ctx.fillRect(tx - rad / 2, ty - rad / 2, rad, rad); } }
      ctx.globalAlpha = 1;
    }
    if (app.ov.vec) {
      var nv = 30, dv = (v[2] - v[0]) / nv, nyv = Math.round((v[3] - v[1]) / dv);
      ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 1.2 * px; ctx.beginPath();
      for (j = 0; j < nyv; j++) for (i = 0; i < nv; i++) {
        var xa = v[0] + (i + 0.5) * dv, ya = v[1] + (j + 0.5) * dv, ua = samp(u1, xa, ya), va = samp(u2, xa, ya), sa = Math.sqrt(ua * ua + va * va); if (sa < 0.02 * um) continue;
        var len = Math.min(1, sa / (0.8 * um)) * dv * 0.95, ex = ua / sa, ey = va / sa, xb = xa + len * ex, yb2 = ya + len * ey, hl = 0.3 * len;
        ctx.moveTo(X(xa), Y(ya)); ctx.lineTo(X(xb), Y(yb2));
        ctx.lineTo(X(xb - hl * (ex + 0.5 * ey)), Y(yb2 - hl * (ey - 0.5 * ex))); ctx.moveTo(X(xb), Y(yb2)); ctx.lineTo(X(xb - hl * (ex - 0.5 * ey)), Y(yb2 - hl * (ey + 0.5 * ex)));
      }
      ctx.stroke();
    }
    if (app.ov.strut) {
      var sg = C.st.seg, act = F.act, PX = F.X, PY = F.Y;
      ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.lineWidth = 1 * px; ctx.beginPath(); ctx.strokeStyle = 'rgba(255,255,255,0.4)';
      for (k = 0; k < sg.length; k++) if (sg[k].kind === 'corda') { ctx.moveTo(X(PX[sg[k].i]), Y(PY[sg[k].i])); ctx.lineTo(X(PX[sg[k].j]), Y(PY[sg[k].j])); }
      ctx.stroke();
      C.st.curves.forEach(function (cu) {
        ctx.beginPath(); for (var a2 = 0; a2 < cu.idx.length; a2++) { var pi = cu.idx[a2]; if (a2) ctx.lineTo(X(PX[pi]), Y(PY[pi])); else ctx.moveTo(X(PX[pi]), Y(PY[pi])); } if (cu.closed) ctx.closePath();
        if (cu.style === 'muscle') { ctx.strokeStyle = 'rgb(' + Math.round(196 + 59 * act) + ',' + Math.round(74 + 110 * act) + ',' + Math.round(104 - 30 * act) + ')'; ctx.lineWidth = 2.6 * px; }
        else if (cu.style === 'vessel') { ctx.strokeStyle = '#a9bde0'; ctx.lineWidth = 2.4 * px; }
        else if (cu.style === 'wall') { ctx.strokeStyle = '#cfa2e0'; ctx.lineWidth = 2.4 * px; }
        else { ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.2 * px; }
        ctx.stroke();
      });
    }
    if (app.ov.probe) {
      ctx.strokeStyle = '#ffe27a'; ctx.fillStyle = '#ffe27a'; ctx.lineWidth = 1.4 * px; ctx.font = '500 ' + Math.round(15 * px) + 'px "JetBrains Mono",monospace'; ctx.textBaseline = 'alphabetic';
      if (C.probes) for (k in C.probes) { var pp = C.probes[k]; ctx.beginPath(); ctx.arc(X(pp[0]), Y(pp[1]), 5 * px, 0, 6.2832); ctx.stroke(); ctx.fillText('p ' + k, X(pp[0]) + 8 * px, Y(pp[1]) - 6 * px); }
      if (C.lines) for (k in C.lines) { var ln = C.lines[k]; ctx.setLineDash([6 * px, 5 * px]); ctx.beginPath(); ctx.moveTo(X(ln[0]), Y(ln[1])); ctx.lineTo(X(ln[2]), Y(ln[3])); ctx.stroke(); ctx.setLineDash([]); }
      I.src.forEach(function (s2) { ctx.setLineDash([3 * px, 4 * px]); ctx.beginPath(); ctx.arc(X(s2.x), Y(s2.y), s2.r * sx, 0, 6.2832); ctx.stroke(); ctx.setLineDash([]); ctx.fillText(s2.name, X(s2.x) - s2.r * sx, Y(s2.y) - s2.r * sy - 6 * px); });
    }
    /* intestazione e legenda sul disegno: entrano nel video */
    var fs = Math.round(19 * px); ctx.font = '500 ' + fs + 'px "JetBrains Mono",monospace'; ctx.textBaseline = 'top'; ctx.textAlign = 'left';
    var lab = 't = ' + fmt(F.t, cgs() ? 3 : 2) + (cgs() ? ' s' : '');
    if (C.period) lab += '  ·  battito ' + (Math.floor(F.t / C.period + 1e-9) + 1) + '  ·  ' + (F.act > 0.02 ? 'sistole' : 'diastole');
    ctx.fillStyle = 'rgba(7,11,19,0.6)'; ctx.fillRect(0, 0, ctx.measureText(lab).width + 24 * px, fs + 16 * px); ctx.fillStyle = '#e8eef8'; ctx.fillText(lab, 12 * px, 8 * px);
    if (q) {
      var bw = 230 * px, bh = 11 * px, bx = W - bw - 16 * px, by = H - bh - 34 * px, g = ctx.createLinearGradient(bx, 0, bx + bw, 0), L4 = LUTS[f];
      for (k = 0; k <= 8; k++) { var ci = Math.round(k * 255 / 8); g.addColorStop(k / 8, 'rgb(' + L4[ci * 3] + ',' + L4[ci * 3 + 1] + ',' + L4[ci * 3 + 2] + ')'); }
      ctx.fillStyle = 'rgba(7,11,19,0.6)'; ctx.fillRect(bx - 9 * px, by - 28 * px, bw + 18 * px, bh + 56 * px);
      ctx.fillStyle = g; ctx.fillRect(bx, by, bw, bh); ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 1; ctx.strokeRect(bx + 0.5, by + 0.5, bw, bh);
      ctx.fillStyle = '#e8eef8'; ctx.font = '500 ' + Math.round(15 * px) + 'px "JetBrains Mono",monospace';
      ctx.fillText(fmt(lo, 1), bx, by + bh + 4 * px); ctx.textAlign = 'right'; ctx.fillText(fmt(hi, 1), bx + bw, by + bh + 4 * px);
      ctx.textAlign = 'left'; ctx.fillText(FIELD_NAME[f] + (unit ? ' (' + unit + ')' : ''), bx, by - 22 * px);
    }
    ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
  }

  /* ---------- grafici ---------- */
  function pal() { var cs = getComputedStyle(document.documentElement), g = function (n) { return cs.getPropertyValue(n).trim(); }; return { sheet: g('--sheet'), line: g('--line'), ink: g('--ink'), mute: g('--mute'), s: [g('--s1'), g('--s2'), g('--s3'), g('--s4'), g('--s5')], band: g('--paper') }; }
  function nice(span, n) { var raw = span / n, p = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / p; return (f < 1.5 ? 1 : f < 3.5 ? 2 : f < 7.5 ? 5 : 10) * p; }
  function paint(c, w, h, spec, P) {
    var ml = 54, mr = 12, mt = 30, mb = 24, pw = w - ml - mr, ph = h - mt - mb, i, k, s, n, x0 = spec.x0, x1 = spec.x1, y0 = 1e300, y1 = -1e300;
    c.fillStyle = P.sheet; c.fillRect(0, 0, w, h);
    var tf = function (y) { return spec.log ? Math.log10(Math.max(y, 1e-17)) : y; };
    if (spec.xy) { x0 = 1e300; x1 = -1e300; }
    spec.series.forEach(function (se) { n = se.x.length; for (i = se.i0 || 0; i < n; i++) { if (spec.xy) { if (se.x[i] < x0) x0 = se.x[i]; if (se.x[i] > x1) x1 = se.x[i]; } else if (se.x[i] < x0) continue; var y = tf(se.y[i]); if (y < y0) y0 = y; if (y > y1) y1 = y; } });
    if (!(y1 > -1e299)) { y0 = 0; y1 = 1; } if (!(x1 > x0)) { x1 = x0 + 1; }
    if (spec.log) { y0 = Math.floor(y0); y1 = Math.max(Math.ceil(y1), y0 + 1); } else { var pd = (y1 - y0) * 0.07 || Math.abs(y1) * 0.1 || 1; y0 -= pd; y1 += pd; }
    if (spec.xy) { var pdx = (x1 - x0) * 0.06 || 1; x0 -= pdx; x1 += pdx; }
    var X = function (x) { return ml + (x - x0) / (x1 - x0) * pw; }, Y = function (y) { return mt + ph - (tf(y) - y0) / (y1 - y0) * ph; };
    if (spec.bands) { c.fillStyle = P.band; spec.bands.forEach(function (b) { var a = Math.max(b[0], x0), e = Math.min(b[1], x1); if (e > a) c.fillRect(X(a), mt, X(e) - X(a), ph); }); }
    c.font = '11px "JetBrains Mono",monospace'; c.fillStyle = P.mute; c.strokeStyle = P.line; c.lineWidth = 1; c.textBaseline = 'middle'; c.textAlign = 'right';
    var st = spec.log ? Math.max(1, Math.ceil((y1 - y0) / 5)) : nice(y1 - y0, 4), v;
    c.beginPath(); for (v = Math.ceil(y0 / st) * st; v <= y1 + 1e-9 * st; v += st) { var yy = Math.round(mt + ph - (v - y0) / (y1 - y0) * ph) + 0.5; c.moveTo(ml, yy); c.lineTo(ml + pw, yy); c.fillText(spec.log ? '1e' + Math.round(v) : fmt(Math.abs(v) < 1e-12 * st ? 0 : v, st >= 1 ? 0 : st >= 0.1 ? 1 : st >= 0.01 ? 2 : 3), ml - 6, yy); }
    c.stroke();
    c.textAlign = 'center'; c.textBaseline = 'top'; var sx = nice(x1 - x0, 5);
    for (v = Math.ceil(x0 / sx) * sx; v <= x1 + 1e-9 * sx; v += sx) { var xx = Math.round(X(v)) + 0.5; c.beginPath(); c.moveTo(xx, mt + ph); c.lineTo(xx, mt + ph + 4); c.stroke(); c.fillText(fmt(Math.abs(v) < 1e-12 * sx ? 0 : v, sx >= 1 ? 0 : sx >= 0.1 ? 1 : 2), xx, mt + ph + 6); }
    c.strokeStyle = P.mute; c.strokeRect(ml + 0.5, mt + 0.5, pw, ph);
    c.save(); c.beginPath(); c.rect(ml, mt, pw, ph); c.clip();
    spec.series.forEach(function (se, q) {
      n = se.x.length; var i0 = se.i0 || 0, stp = Math.max(1, Math.ceil((n - i0) / 2500)), first = true; c.strokeStyle = P.s[(se.c != null ? se.c : q) % 5]; c.lineWidth = 1.7; c.beginPath();
      for (i = i0; i < n; i += stp) { if (!spec.xy && se.x[i] < x0) continue; if (first) { c.moveTo(X(se.x[i]), Y(se.y[i])); first = false; } else c.lineTo(X(se.x[i]), Y(se.y[i])); }
      if (!first && n) { c.lineTo(X(se.x[n - 1]), Y(se.y[n - 1])); c.stroke(); c.fillStyle = c.strokeStyle; c.beginPath(); c.arc(X(se.x[n - 1]), Y(se.y[n - 1]), 3, 0, 6.2832); c.fill(); }
    });
    c.restore();
    c.textAlign = 'left'; c.textBaseline = 'middle'; c.font = '600 12px "Barlow Condensed","Arial Narrow",sans-serif'; var lx;
    c.fillStyle = P.mute; c.fillText(spec.title.toUpperCase(), ml, 9); lx = w - mr; c.textAlign = 'right'; c.font = '11.5px "Barlow",sans-serif';
    for (k = spec.series.length - 1; k >= 0; k--) { s = spec.series[k]; if (!s.label) continue; var tw = c.measureText(s.label).width; c.fillStyle = P.ink; c.fillText(s.label, lx, 21); c.fillStyle = P.s[(s.c != null ? s.c : k) % 5]; c.fillRect(lx - tw - 16, 20, 12, 3); lx -= tw + 26; }
  }
  function specs() {
    var C = app.C, H = app.hist, t = app.F ? app.F.t : 0, out = [], seen = {}, x1 = Math.max(t, app.span * 0.25), x0 = 0, bands = null, i;
    if (C.period) { x0 = Math.max(0, t - 3 * C.period); x1 = Math.max(t, C.period); bands = []; var on = -1; for (i = 0; i < H.t.length; i++) { var a = H.act[i] > 0.02; if (a && on < 0) on = H.t[i]; if (!a && on >= 0) { bands.push([on, H.t[i]]); on = -1; } } if (on >= 0) bands.push([on, t]); }
    C.series.forEach(function (s) {
      if (!s.panel || seen[s.panel]) return; seen[s.panel] = 1; var grp = C.series.filter(function (q) { return q.panel === s.panel; });
      out.push({ key: s.panel, title: (C.panels && C.panels[s.panel]) || s.label, x0: x0, x1: x1, log: !!s.log, bands: bands, series: grp.map(function (q) { return { x: H.t, y: H[q.key], label: grp.length > 1 ? q.label.replace('Pressione ', '').replace('Portata ', '') : '' }; }) });
    });
    if (C.period) {
      var n = H.t.length, T = C.period, tl = Math.floor(t / T) * T, i1 = n; for (i = n - 1; i >= 0; i--) { if (H.t[i] < tl - T) break; i1 = i; }
      out.push({ key: 'pv', title: 'Ciclo pressione–area (ascissa cm², ordinata mmHg)', xy: true, series: [{ x: H.Alv, y: H.Plv, i0: i1, label: 'ultimi due battiti', c: 0 }] });
    }
    return out;
  }
  function buildPlots() { var box = $('plots'); box.textContent = ''; specs().forEach(function (sp, i) { var d = document.createElement('div'); d.className = 'plot'; var c = document.createElement('canvas'); c.id = 'pl' + i; c.setAttribute('role', 'img'); c.setAttribute('aria-label', sp.title); d.appendChild(c); box.appendChild(d); }); }
  function drawPlots() {
    var P = pal(), dpr = Math.min(2, window.devicePixelRatio || 1);
    specs().forEach(function (sp, i) { var c = $('pl' + i); if (!c) return; var w = c.clientWidth || 400, h = c.clientHeight || 230; if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); } var g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); paint(g, w, h, sp, P); });
  }

  /* ---------- cartiglio e stato ---------- */
  function block() {
    var I = app.info, F = app.F, C = app.C; if (!I || !F) return; var u = cgs(), cells = [
      ['Caso', C.name], ['Griglia', I.N + ' × ' + I.N + ', h = ' + fmt(I.h, 4) + (u ? ' cm' : '')], ['Passo temporale', fmt(I.dt, 6) + (u ? ' s' : '')], ['Punti lagrangiani', String(I.M)],
      ['Delta regolarizzata', I.kernel === 'k6' ? '6 punti, C³' : 'Peskin 4 punti, C¹'], ['Accoppiamento', I.dfib ? 'a divergenza nulla' : 'convenzionale'], ['Filtro di griglia', I.filt ? 'attivo' : 'spento'],
      ['Densità · viscosità', fmt(I.rho, 2) + ' · ' + fmt(F.mu, 3) + (u ? ' g/cm³ · poise' : '')], ['Tempo', fmt(F.t, 4) + (u ? ' s' : '')], ['Passi', String(F.n)],
      ['Velocità massima', fmt(F.umax, u ? 1 : 5) + (u ? ' cm/s' : '')], ['Numero di Courant', fmt(F.cfl, 3)], ['Velocità di calcolo', F.rate ? Math.round(F.rate) + ' passi/s' : '–'], ['Esecuzione', app.worker ? 'processo separato' : 'nel filo dell\'interfaccia']
    ];
    I.src.forEach(function (s, i) { cells.push([s.name, fmt(F.Q[i], 1) + ' cm²/s, ' + fmt(F.Psrc[i] / CASES.MMHG, 1) + ' mmHg']); });
    var b = $('block'); b.textContent = ''; cells.forEach(function (c) { var d = document.createElement('div'), s = document.createElement('span'), v = document.createElement('b'); s.textContent = c[0]; v.textContent = c[1]; d.appendChild(s); d.appendChild(v); b.appendChild(d); });
  }
  function status(msg, bad) { var s = $('status'); s.textContent = msg; s.className = bad ? 'bad' : ''; }
  function liveStatus(pre) {
    var F = app.F, C = app.C, m = F.last || {}, t = pre + 't = ' + fmt(F.t, cgs() ? 3 : 2) + (cgs() ? ' s' : '');
    if (C.period) t += ' · P ventr. ' + fmt(m.Plv, 0) + ' mmHg · P aortica ' + fmt(m.Pao, 0) + ' mmHg · area ' + fmt(m.Alv, 1) + ' cm²';
    else if (m.dA != null) t += ' · |ΔA|/A₀ = ' + fmt(m.dA, 6);
    status(t + (F.rate ? ' · ' + Math.round(F.rate) + ' passi/s' : ''));
  }

  /* ---------- comandi del calcolo ---------- */
  function setRun(on) { app.running = on; $('run').textContent = on ? 'Pausa' : (app.F && app.F.n ? 'Riprendi' : 'Avvia'); $('step').disabled = on; }
  function run() {
    if (app.ended || !app.F) return false;
    var T = app.C.period, sv = $('qStop').value, until = null, t = app.F.t;
    if (T && sv !== '0') until = (Math.floor(t / T + 1e-6) + (sv === 'b' ? 1 : parseInt(sv, 10))) * T;
    send({ type: 'run', gen: app.gen, until: until }); setRun(true); if (app.rec) recLine(); return true;
  }
  function pause() { send({ type: 'pause', gen: app.gen }); }

  /* ---------- salvataggi ---------- */
  function save(name, data, done) {
    var p;
    if (dl) p = dl.save({ filename: name, data: data });
    else p = new Promise(function (res, rej) { try { var b = data instanceof Blob ? data : new Blob([data]), a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = name; document.body.appendChild(a); a.click(); a.remove(); res({ status: 'tentato' }); } catch (e) { rej({ code: 'unavailable' }); } });
    p.then(function (r) { done(r.status === 'tentato' ? 'Download avviato: ' + name + '. Se non parte, controlla che il browser consenta i download da questa pagina.' : 'Salvato: ' + name + '.'); },
      function (e) { var c = e && e.code; done(c === 'declined' ? 'Salvataggio annullato.' : c === 'rate_limited' ? 'Un altro salvataggio è in corso: riprova fra un momento.' : c === 'host_unavailable' ? 'Questa app non può salvare file: apri la pagina in un browser.' : 'Il salvataggio non è disponibile in questa vista.', true); });
  }
  function expMsg(m, bad) { var e = $('expMsg'); e.textContent = m; e.className = 'small' + (bad ? ' bad' : ''); }
  function stamp() { return app.caseId + '-t' + fmt(app.F ? app.F.t : 0, 3).replace(',', '_'); }
  function csv() {
    var H = app.hist, C = app.C, keys = app.keys, lab = {}, rows, i;
    C.series.forEach(function (s) { lab[s.key] = s.label + (s.unit ? ' [' + s.unit + ']' : ''); });
    rows = ['t' + (cgs() ? ' [s]' : '') + ';' + keys.map(function (k) { return lab[k] || k; }).join(';')];
    for (i = 0; i < H.t.length; i++) rows.push(String(H.t[i]).replace('.', ',') + ';' + keys.map(function (k) { return String(H[k][i]).replace('.', ','); }).join(';'));
    return '﻿' + rows.join('\r\n');
  }
  function pdf() {
    if (!window.jspdf || !app.F) { expMsg('La libreria per il PDF non è disponibile: ricarica la pagina.', true); return; }
    var doc = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4', compress: true }), I = app.info, F = app.F, C = app.C, y = 16, u = cgs(), i;
    doc.setFont('helvetica', 'bold'); doc.setFontSize(15); doc.text('Cuore a contorni immersi - relazione di calcolo', 14, y); y += 6;
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5); doc.setTextColor(80);
    doc.text('Schema formalmente del second\'ordine di McQueen e Peskin (2000), dominio periodico bidimensionale. ' + new Date().toLocaleString('it-IT'), 14, y); y += 7; doc.setTextColor(0);
    var lines = ['Caso: ' + C.name, 'Griglia ' + I.N + ' x ' + I.N + ', h = ' + fmt(I.h, 4) + (u ? ' cm' : '') + ', passo temporale ' + fmt(I.dt, 6) + (u ? ' s' : '') + ', ' + I.M + ' punti lagrangiani',
      'Delta regolarizzata: ' + (I.kernel === 'k6' ? '6 punti C3 (Bao-Kaye-Peskin)' : 'Peskin 4 punti C1') + '; accoppiamento ' + (I.dfib ? 'a divergenza nulla (Bao et al. 2017, adattato a griglia collocata)' : 'convenzionale') + '; filtro di griglia ' + (I.filt ? 'attivo' : 'spento'),
      'Densita ' + fmt(I.rho, 2) + ', viscosita ' + fmt(F.mu, 3) + (u ? ' (g/cm3, poise)' : '') + '; tempo simulato ' + fmt(F.t, 4) + (u ? ' s' : '') + ', ' + F.n + ' passi'];
    if (app.caseId === 'heart') { var P = C.par; lines.push('Frequenza ' + P.hr + ' battiti/min; contrattilita Ea = ' + fmt(P.Ea / 1e5, 1) + 'e5 dyn/cm, Ep = ' + fmt(P.Ep / 1e5, 1) + 'e5 dyn/cm, lambda_a = ' + fmt(P.la, 2)); lines.push('Ritorno venoso: ' + P.Pven + ' mmHg, R = ' + P.Rven + '; Windkessel: Rc = ' + P.Rc + ', Rp = ' + fmt(P.Rp, 0) + ', C = ' + P.Cwk.toExponential(1) + ' (unita cgs bidimensionali)'); }
    lines.forEach(function (l) { doc.splitTextToSize(l, 182).forEach(function (q) { doc.text(q, 14, y); y += 4.6; }); }); y += 2;
    var ar = cv.width / cv.height, iw = Math.min(100, 110 * ar), ih = iw / ar; doc.addImage(cv.toDataURL('image/jpeg', 0.92), 'JPEG', 14, y, iw, ih);
    var bx = 14 + iw + 6, by = y + 4; doc.setFontSize(9);
    if (app.beats.length) { doc.setFont('helvetica', 'bold'); doc.text('Riepilogo per battito', bx, by); by += 5; doc.setFont('helvetica', 'normal'); app.beats.slice(-8).forEach(function (o) { doc.splitTextToSize(o.n + ': area ' + fmt(o.EDA, 1) + ' / ' + fmt(o.ESA, 1) + ' cm2, FE ' + fmt(100 * (o.EDA - o.ESA) / o.EDA, 0) + '%, P max ' + fmt(o.Pmax, 0) + ', aorta ' + fmt(o.Amax, 0) + '/' + fmt(o.Amin, 0) + ' mmHg, riflusso ' + fmt(o.reg, 2) + ' cm2', 196 - bx).forEach(function (q) { doc.text(q, bx, by); by += 4.2; }); by += 1; }); }
    else if (F.last) { for (var k in F.last) { doc.text(k + ' = ' + fmt(F.last[k], 6), bx, by); by += 4.4; } }
    y += ih + 6;
    var sp = specs(), cw = 88, ch = 50, col = 0, oc = document.createElement('canvas'); oc.width = 1056; oc.height = 600; var g = oc.getContext('2d'); g.setTransform(2.4, 0, 0, 2.4, 0, 0);
    for (i = 0; i < sp.length; i++) { if (col === 0 && y + ch > 285) { doc.addPage(); y = 16; } paint(g, 440, 250, sp[i], LIGHT); doc.addImage(oc.toDataURL('image/jpeg', 0.92), 'JPEG', 14 + col * (cw + 6), y, cw, ch); col++; if (col === 2) { col = 0; y += ch + 4; } }
    save('relazione-' + stamp() + '.pdf', doc.output('blob'), expMsg);
  }

  /* ---------- video ---------- */
  var VLOCK = ['qView', 'vLay', 'vRes', 'vFps', 'vSec', 'vBit', 'vStart', 'vLen', 'vSig'];
  function recState(msg, kind) {
    $('recLine').hidden = false; $('recTxt').textContent = msg; $('vState').textContent = msg; $('vState').className = 'small' + (kind === 'bad' ? ' bad' : '');
    $('recDot').className = 'dot' + (kind === 'on' ? ' on' : kind === 'wait' ? ' wait' : kind === 'ok' ? ' ok' : '');
  }
  function recButtons(on) { ['rec', 'rec2'].forEach(function (id) { $(id).textContent = on ? 'Ferma video' : 'Registra video'; $(id).classList.toggle('rec', on); }); VLOCK.forEach(function (id) { $(id).disabled = on; }); }
  function prepFilm() { var pw = app.layout === 'plots' ? 2 * Math.round(cv.height * 0.56 / 2) : 0; film.width = cv.width + pw; film.height = cv.height; return film; }
  /* firma in basso a sinistra sul campo: riquadro con le iniziali, nome in maiuscoletto stretto, titolo dello strumento */
  function initials(s) { var w = s.split(/\s+/).filter(function (x) { return x && !/\.$/.test(x) && /^[A-ZÀ-Ý]/.test(x); }); return w.length ? (w[0].charAt(0) + (w.length > 1 ? w[w.length - 1].charAt(0) : '')).toUpperCase() : ''; }
  function signature(g, W, H) {
    var s = (app.sig || '').trim(); if (!s) return;
    var px = Math.max(W, H) / 1080, ini = initials(s), m = Math.round(38 * px), pad = Math.round(10 * px), gap = Math.round(12 * px), name = s.toUpperCase(), sub = 'Cuore a contorni immersi', ls = 'letterSpacing' in g;
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    var fN = '600 ' + Math.round(25 * px) + 'px "Barlow Condensed","Arial Narrow",sans-serif', fS = '500 ' + Math.round(13.5 * px) + 'px "JetBrains Mono",monospace';
    g.font = fN; if (ls) g.letterSpacing = (1.5 * px).toFixed(1) + 'px'; var nw = g.measureText(name).width; if (ls) g.letterSpacing = '0px';
    g.font = fS; var sw = g.measureText(sub).width, tw = Math.max(nw, sw), bh = m + 2 * pad, bw = pad + (ini ? m + gap : 0) + tw + pad + 2 * px, bx = Math.round(12 * px), by = H - bh - Math.round(12 * px);
    g.fillStyle = 'rgba(7,11,19,0.62)'; g.fillRect(bx, by, bw, bh);
    var tx = bx + pad;
    if (ini) {
      g.fillStyle = '#ff6a2b'; g.fillRect(tx, by + pad, m, m); g.fillStyle = '#1a0b03'; g.font = '700 ' + Math.round(19 * px) + 'px "Barlow Condensed","Arial Narrow",sans-serif';
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(ini, tx + m / 2, by + pad + m / 2 + px); g.textAlign = 'left'; g.textBaseline = 'alphabetic'; tx += m + gap;
    }
    g.fillStyle = '#f2f5fa'; g.font = fN; if (ls) g.letterSpacing = (1.5 * px).toFixed(1) + 'px'; g.fillText(name, tx, by + pad + Math.round(0.56 * m)); if (ls) g.letterSpacing = '0px';
    g.fillStyle = '#a9b6c9'; g.font = fS; g.fillText(sub, tx, by + pad + m - px);
    g.restore();
  }
  function drawFilm() {
    var g = film.getContext('2d'), W = cv.width, H = cv.height, pw = film.width - W, sp = specs().filter(function (s) { return s.key !== 'l'; }).slice(0, 4), sc = H / 1080 * 1.26, lw = pw / sc, head = 58, lh = (H / sc - head) / sp.length, C = app.C, I = app.info, i;
    g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = DARK.sheet; g.fillRect(0, 0, film.width, H); g.drawImage(cv, 0, 0); signature(g, W, H); if (pw <= 0) return;
    g.setTransform(sc, 0, 0, sc, W, 0); g.textBaseline = 'middle'; g.textAlign = 'left';
    g.fillStyle = DARK.ink; g.font = '600 19px "Barlow Condensed","Arial Narrow",sans-serif'; g.fillText(C.name.toUpperCase(), 16, 20);
    g.fillStyle = DARK.mute; g.font = '11.5px "JetBrains Mono",monospace'; g.fillText('contorni immersi · griglia ' + I.N + '×' + I.N + ' · ' + (I.dfib ? 'divergenza nulla' : 'schema convenzionale'), 16, 42);
    for (i = 0; i < sp.length; i++) { g.setTransform(sc, 0, 0, sc, W, (head + i * lh) * sc); paint(g, lw, lh, sp[i], DARK); }
    g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = DARK.line; g.fillRect(W, 0, 1, H);
  }
  function startRec() {
    if (app.rec || app.recStarting) return;
    if (!RECORDER.available()) { recState('Questo browser non offre la registrazione video.', 'bad'); return; }
    if (app.ended || !app.F) { recState('Il calcolo è concluso: azzera, poi registra.', 'bad'); return; }
    var canvas = prepFilm(); app.recStarting = true;
    RECORDER.start({ canvas: canvas, fps: app.fps, bitrate: app.bitrate, onError: function (e) { var R = app.rec; app.rec = null; if (R) R.enc.cancel(); recButtons(false); recState('Codifica interrotta: ' + (e && e.message ? e.message : 'errore del codificatore') + '.', 'bad'); } }).then(function (enc) {
      app.recStarting = false; var T = app.C.period, len = parseInt($('vLen').value, 10) || 0;
      app.rec = { enc: enc, canvas: canvas, armed: !!T && $('vStart').value === 'beat', limit: T && len ? len * app.frames : 0, t0: null, t1: null };
      recButtons(true); if (!app.running) run(); recLine();
    }, function (e) { app.recStarting = false; recState('La registrazione non è partita: ' + e.message + '.', 'bad'); });
  }
  function recFrame(m) {
    var R = app.rec;
    if (R.armed) { if (Math.floor(m.t / app.frameDt + 1e-6) % app.frames !== 0) { recLine(); return null; } R.armed = false; }
    if (R.t0 === null) R.t0 = m.t; R.t1 = m.t;
    drawFilm();
    R.enc.add(R.canvas); recLine();
    if (R.limit && R.enc.count() >= R.limit) { finishRec(); return null; }
    return R.enc.wait();
  }
  function recLine() {
    var R = app.rec; if (!R) return; var n = R.enc.count(), s = n / app.fps;
    if (R.armed) recState('In attesa dell\'inizio del prossimo battito: la ripresa parte da sola.', 'wait');
    else if (!app.running && n) recState('Ripresa sospesa a ' + fmt(s, 1) + ' s di video: riprendi il calcolo per continuare, oppure ferma il video.', 'wait');
    else recState('In registrazione · ' + fmt(s, 1) + ' s di video · ' + n + ' fotogrammi' + (R.limit ? ' di ' + R.limit : '') + (R.enc.exact ? '' : ' · cadenza in tempo reale'), 'on');
  }
  function finishRec() {
    var R = app.rec; if (!R) return; app.rec = null; recButtons(false);
    if (R.enc.count() === 0) { R.enc.cancel(); recState('Ripresa annullata: nessun fotogramma registrato.'); return; }
    recState('Chiusura del file video…', 'wait');
    var C = app.C, cid = app.caseId;
    R.enc.finish().then(function (tk) {
      tk.url = URL.createObjectURL(tk.blob); tk.name = 'campo-' + cid + '-' + fmt(R.t0, 2).replace(',', '_') + '-' + fmt(R.t1, 2).replace(',', '_') + '.' + tk.ext;
      tk.label = C.name + ', t da ' + fmt(R.t0, 3) + ' a ' + fmt(R.t1, 3) + (C.units === 'cgs' ? ' s' : '');
      app.takes.unshift(tk); while (app.takes.length > 3) URL.revokeObjectURL(app.takes.pop().url); drawTakes();
      recState('Ripresa pronta: ' + fmt(tk.seconds, 1) + ' s, ' + tk.frames + ' fotogrammi, ' + fmt(tk.blob.size / 1048576, 1) + ' MB. La trovi nella scheda Video.', 'ok'); $('recSaveLast').hidden = false;
    }, function (e) { recState('Il file video non è stato chiuso: ' + (e && e.message ? e.message : 'errore') + '.', 'bad'); });
  }
  function drawTakes() {
    var box = $('takes'); box.textContent = ''; $('noTakes').hidden = app.takes.length > 0; $('recSaveLast').hidden = !app.takes.length;
    app.takes.forEach(function (tk) {
      var d = document.createElement('div'), v = document.createElement('video'), r = document.createElement('div'), p = document.createElement('p'), b = document.createElement('b'), row = document.createElement('div'), s = document.createElement('button'), x = document.createElement('button');
      d.className = 'take'; v.src = tk.url; v.controls = true; v.muted = true; v.loop = true; v.playsInline = true; v.preload = 'metadata';
      b.textContent = tk.label; p.appendChild(b); p.appendChild(document.createTextNode(fmt(tk.seconds, 1) + ' s · ' + tk.frames + ' fotogrammi · ' + tk.width + ' × ' + tk.height + ' · ' + tk.fps + ' fps · ' + tk.codec + ' · ' + fmt(tk.blob.size / 1048576, 1) + ' MB' + (tk.exact ? '' : ' · cadenza in tempo reale')));
      row.className = 'btnrow'; s.className = 'btn'; s.type = 'button'; s.textContent = 'Salva'; x.className = 'btn'; x.type = 'button'; x.textContent = 'Scarta';
      s.addEventListener('click', function () { save(tk.name, tk.blob, function (m, bad) { recState(m, bad ? 'bad' : 'ok'); }); });
      x.addEventListener('click', function () { var i = app.takes.indexOf(tk); if (i >= 0) { app.takes.splice(i, 1); URL.revokeObjectURL(tk.url); drawTakes(); recState('Ripresa scartata.'); } });
      row.appendChild(s); row.appendChild(x); r.appendChild(p); r.appendChild(row); d.appendChild(v); d.appendChild(r); box.appendChild(d);
    });
  }
  function syncVideo() {
    var C = app.C, T = C.period, w = cv.width + (app.layout === 'plots' ? 2 * Math.round(cv.height * 0.56 / 2) : 0), txt;
    $('vBeatBox').hidden = !T; $('vSecLab').textContent = T ? 'Durata di un battito nel video' : 'Durata della prova nel video';
    txt = app.frames + ' fotogrammi per ' + (T ? 'battito' : 'prova') + '; quadro di ' + w + ' × ' + cv.height + ' punti.';
    if (T) txt += ' Un battito di ' + fmt(T, 2) + ' s dura ' + app.secs + ' s: rallentatore ' + fmt(app.secs / T, 1) + '×.';
    if ((app.sig || '').trim()) txt += ' In ogni fotogramma compare la firma in basso a sinistra.';
    txt += RECORDER.exact() ? ' Ogni fotogramma ha il suo istante: la cadenza del video non dipende dalla velocità del calcolo.' : (RECORDER.available() ? ' Questo browser registra solo in tempo reale: la cadenza del video segue la velocità del calcolo.' : ' Questo browser non offre la registrazione video.');
    $('vInfo').textContent = txt;
  }
  function setFrames() { app.frames = app.fps * app.secs; app.frameDt = app.span / app.frames; send({ type: 'frames', gen: app.gen, frames: app.frames }); syncVideo(); }

  /* ---------- scheda Modello ---------- */
  var HEART_CTL = [
    ['Ciclo', [['hr', 'Frequenza cardiaca', 50, 110, 5, 1, 'battiti/min', false]]],
    ['Miocardio', [['Ea', 'Contrattilità Eₐ', 2e5, 12e5, 0.5e5, 1e-5, '×10⁵ dyn/cm', true], ['Ep', 'Rigidezza passiva Eₚ', 1e5, 4e5, 0.25e5, 1e-5, '×10⁵ dyn/cm', false], ['la', 'Allungamento di riposo attivo λₐ', 0.5, 0.8, 0.02, 1, '', false]]],
    ['Ritorno venoso', [['Pven', 'Pressione venosa polmonare', 4, 20, 1, 1, 'mmHg', true], ['Rven', 'Resistenza venosa', 150, 800, 25, 1, 'dyn·s/cm³', true]]],
    ['Carico arterioso', [['Rp', 'Resistenza periferica', 0.8e4, 4e4, 0.1e4, 1e-4, '×10⁴', true], ['Cwk', 'Cedevolezza arteriosa', 0.4e-4, 2e-4, 0.1e-4, 1e4, '×10⁻⁴', true], ['Rc', 'Resistenza caratteristica', 200, 1500, 50, 1, '', true]]],
    ['Fluido', [['mu', 'Viscosità (sangue: 0,04 poise)', 0.02, 0.4, 0.01, 1, 'poise', true]]]
  ];
  function buildModel() {
    var box = $('modBody'); box.textContent = ''; var C = app.C;
    if (app.caseId === 'heart') {
      var P = C.par;
      HEART_CTL.forEach(function (grp) {
        var fs = document.createElement('fieldset'), lg = document.createElement('legend'); lg.textContent = grp[0]; fs.appendChild(lg);
        grp[1].forEach(function (c) {
          var d = document.createElement('div'), l = document.createElement('label'), o = document.createElement('output'), r = document.createElement('input'), sp = document.createElement('span'); d.className = 'fld';
          r.type = 'range'; r.id = 'm_' + c[0]; r.min = c[2]; r.max = c[3]; r.step = c[4]; r.value = P[c[0]]; l.htmlFor = r.id; sp.textContent = c[1] + (c[7] ? '' : ' *');
          var show = function () { o.textContent = fmt(parseFloat(r.value) * c[5], c[4] * c[5] < 0.1 ? 2 : c[4] * c[5] < 1 ? 1 : 0) + (c[6] ? ' ' + c[6] : ''); }; show();
          r.addEventListener('input', function () { show(); var v = parseFloat(r.value), o2 = {}; app.par[c[0]] = v; if (c[7]) { P[c[0]] = v; o2[c[0]] = v; send({ type: 'live', gen: app.gen, par: o2 }); } else $('modNote').hidden = false; });
          l.appendChild(sp); l.appendChild(o); d.appendChild(l); d.appendChild(r); fs.appendChild(d);
        });
        box.appendChild(fs);
      });
      var n = document.createElement('p'); n.className = 'small'; n.textContent = 'Le grandezze senza asterisco agiscono subito, anche a calcolo avviato. Quelle con asterisco richiedono di ricostruire il modello.'; box.appendChild(n);
      var w = document.createElement('p'); w.className = 'small bad'; w.id = 'modNote'; w.hidden = true; w.textContent = 'Hai cambiato una grandezza con asterisco: premi Ricostruisci per applicarla.'; box.appendChild(w);
      var br = document.createElement('div'); br.className = 'btnrow'; var b = document.createElement('button'); b.className = 'btn go'; b.type = 'button'; b.textContent = 'Ricostruisci'; b.addEventListener('click', build); br.appendChild(b); box.appendChild(br);
    } else {
      var fs2 = document.createElement('fieldset'), lg2 = document.createElement('legend'); lg2.textContent = 'Parametri della prova'; fs2.appendChild(lg2);
      var p2 = document.createElement('p'); p2.className = 'small'; p2.style.marginTop = '4px';
      p2.textContent = C.cfg.L === 1 ? 'Dominio unitario, ρ = 1, μ = ' + fmt(C.cfg.mu, 2) + ', rigidezza κ = 1, forza F = κ ∂²X/∂s².' : 'Dominio di lato 5, ρ = 1, μ = 0,15, raggio 1, K = 10, ω₀ = 10, modo p = 2, perturbazione iniziale 0,05.'; fs2.appendChild(p2);
      if (app.caseId === 'param') {
        var d2 = document.createElement('div'), l2 = document.createElement('label'), s2 = document.createElement('select'); d2.className = 'fld'; l2.textContent = 'Ampiezza della modulazione τ'; l2.htmlFor = 'm_tau'; s2.id = 'm_tau';
        [['0.4', 'τ = 0,4 — oscillazione smorzata'], ['0.5', 'τ = 0,5 — oscillazione crescente']].forEach(function (q) { var o2 = document.createElement('option'); o2.value = q[0]; o2.textContent = q[1]; s2.appendChild(o2); });
        s2.value = String(C.par.tau); s2.addEventListener('change', function () { app.par.tau = parseFloat(s2.value); build(); }); d2.appendChild(l2); d2.appendChild(s2); fs2.appendChild(d2);
      }
      var p3 = document.createElement('p'); p3.className = 'small'; p3.textContent = 'Griglia, passo lagrangiano, delta regolarizzata e tipo di accoppiamento si scelgono nella scheda Numerica: è lì che si riproduce il confronto fra schema convenzionale e schema a divergenza nulla.'; fs2.appendChild(p3);
      box.appendChild(fs2);
    }
  }
  function syncNum() {
    var C = app.C; $('nN').value = String(C.cfg.N); $('nK').value = C.cfg.kernel || 'p4'; $('nDf').checked = !!C.cfg.dfib; $('nFi').checked = C.cfg.filter > 0; $('nDt').value = String(app.num.dtScale || 1);
    $('hsBox').hidden = app.caseId === 'heart'; $('nHs').value = String(C.par.hs || 0.5);
    $('numNote').textContent = app.caseId === 'heart' ? 'Per il cuore lo schema predefinito è a divergenza nulla con delta a 6 punti: con pareti sottili e salti di 100 mmHg lo schema convenzionale lascia filtrare fluido. A 128 × 128 un battito richiede alcuni minuti.' : 'Nelle prove di validazione il filtro è spento e lo schema predefinito è quello convenzionale dell\'articolo: attiva la divergenza nulla con la delta a 6 punti e confronta l\'errore d\'area.';
  }

  /* ---------- eventi ---------- */
  function initUI() {
    function marks() { Array.prototype.forEach.call(document.querySelectorAll('.case'), function (b) { b.setAttribute('aria-pressed', String(b.dataset.id ? b.dataset.id === app.caseId : b.dataset.pid === app.preset)); }); }
    var cl = $('caseList'); CASES.list.forEach(function (c) { var b = document.createElement('button'), s = document.createElement('small'); b.type = 'button'; b.className = 'case'; b.dataset.id = c.id; s.textContent = c.group; b.appendChild(s); b.appendChild(document.createTextNode(c.name)); b.addEventListener('click', function () { app.caseId = c.id; app.par = {}; app.num = {}; app.preset = 'norm'; marks(); build(); }); cl.appendChild(b); });
    var pl = $('presetList'); CASES.presets.forEach(function (p) { var b = document.createElement('button'), s = document.createElement('small'); b.type = 'button'; b.className = 'case'; b.dataset.pid = p.id; s.textContent = p.note; b.appendChild(document.createTextNode(p.name)); b.appendChild(s); b.addEventListener('click', function () { var N = app.num.N; app.preset = p.id; app.par = {}; app.num = {}; if (N) app.num.N = N; for (var k in p.par) app.par[k] = p.par[k]; marks(); build(); }); pl.appendChild(b); });
    marks();
    var ch = $('chips'), names = { strut: 'Strutture', trac: 'Traccianti', stream: 'Linee di corrente', vec: 'Vettori', grid: 'Griglia', probe: 'Sonde' };
    Object.keys(names).forEach(function (k) { var b = document.createElement('button'); b.type = 'button'; b.className = 'chip'; b.textContent = names[k]; b.setAttribute('aria-pressed', String(app.ov[k])); b.addEventListener('click', function () { app.ov[k] = !app.ov[k]; b.setAttribute('aria-pressed', String(app.ov[k])); render(); }); ch.appendChild(b); });
    $('run').addEventListener('click', function () { if (app.running) pause(); else if (app.ended) status('Il calcolo è concluso: premi Azzera per ripartire.', true); else run(); });
    $('step').addEventListener('click', function () { if (!app.ended && !app.running) send({ type: 'step', gen: app.gen }); });
    $('reset').addEventListener('click', build);
    function toggleRec() { if (app.rec) finishRec(); else startRec(); }
    $('rec').addEventListener('click', toggleRec); $('rec2').addEventListener('click', toggleRec);
    $('recSaveLast').addEventListener('click', function () { var tk = app.takes[0]; if (tk) save(tk.name, tk.blob, function (m, bad) { recState(m, bad ? 'bad' : 'ok'); }); });
    $('qField').addEventListener('change', function () { app.field = this.value; app.vs.lo = app.vs.hi = 0; render(); });
    $('qScale').addEventListener('change', function () { app.cscale = parseFloat(this.value); render(); });
    $('qView').addEventListener('change', function () { setBase(parseInt(this.value, 10)); syncVideo(); render(); });
    $('vRes').addEventListener('change', function () { app.res = parseInt(this.value, 10); sizeCanvas(); syncVideo(); render(); });
    $('vLay').addEventListener('change', function () { app.layout = this.value; syncVideo(); });
    $('vFps').addEventListener('change', function () { app.fps = parseInt(this.value, 10); setFrames(); });
    $('vSec').addEventListener('change', function () { app.secs = parseInt(this.value, 10); setFrames(); });
    $('vBit').addEventListener('change', function () { app.bitrate = parseFloat(this.value); });
    $('vSig').value = app.sig; $('vSig').addEventListener('input', function () { app.sig = this.value; try { localStorage.setItem(SIGKEY, this.value); } catch (e) { } });
    function zoomBy(f, x, y) { var z = Math.min(12, Math.max(1, app.zoom * f)); if (x != null) { var k = 1 - app.zoom / z; app.cx += (x - app.cx) * k; app.cy += (y - app.cy) * k; } app.zoom = Math.abs(z - 1) < 0.02 ? 1 : z; setView(); render(); }
    $('zIn').addEventListener('click', function () { zoomBy(1.5); }); $('zOut').addEventListener('click', function () { zoomBy(1 / 1.5); });
    $('zFit').addEventListener('click', function () { app.zoom = 1; app.cx = 0.5 * (app.base[0] + app.base[2]); app.cy = 0.5 * (app.base[1] + app.base[3]); setView(); render(); });
    function world(e) { var r = cv.getBoundingClientRect(), v = app.view; return [v[0] + (e.clientX - r.left) / r.width * (v[2] - v[0]), v[3] - (e.clientY - r.top) / r.height * (v[3] - v[1])]; }
    cv.addEventListener('wheel', function (e) { if (!(e.ctrlKey || e.metaKey || app.zoom > 1)) return; e.preventDefault(); var p = world(e); zoomBy(e.deltaY < 0 ? 1.2 : 1 / 1.2, p[0], p[1]); }, { passive: false });
    var drag = null;
    cv.addEventListener('pointerdown', function (e) { if (app.zoom <= 1) return; drag = { x: e.clientX, y: e.clientY, cx: app.cx, cy: app.cy }; try { cv.setPointerCapture(e.pointerId); } catch (x) { } });
    cv.addEventListener('pointerup', function () { drag = null; }); cv.addEventListener('pointercancel', function () { drag = null; });
    cv.addEventListener('pointermove', function (e) {
      if (!app.F || !app.info) return;
      if (drag) { var r0 = cv.getBoundingClientRect(), v0 = app.view; app.cx = drag.cx - (e.clientX - drag.x) / r0.width * (v0[2] - v0[0]); app.cy = drag.cy + (e.clientY - drag.y) / r0.height * (v0[3] - v0[1]); setView(); render(); return; }
      var p = world(e), F = app.F, u = cgs(), w = vorticity(), wv = samp(w, p[0], p[1]);
      $('curs').textContent = 'x = ' + fmt(p[0], 3) + ', y = ' + fmt(p[1], 3) + (u ? ' cm' : '') + '   u = (' + fmt(samp(F.u1, p[0], p[1]), 3) + '; ' + fmt(samp(F.u2, p[0], p[1]), 3) + ')' + (u ? ' cm/s' : '') + '   p = ' + fmt(samp(F.p, p[0], p[1]), u ? 1 : 4) + (u ? ' mmHg' : '') + '   ω = ' + fmt(wv, 2) + (u ? ' 1/s' : '');
    });
    $('applyNum').addEventListener('click', function () {
      app.num = { N: parseInt($('nN').value, 10), kernel: $('nK').value, dfib: $('nDf').checked, dtScale: parseFloat($('nDt').value), filter: $('nFi').checked };
      if (app.caseId !== 'heart') app.num.hs = parseFloat($('nHs').value);
      build();
    });
    $('expPng').addEventListener('click', function () { cv.toBlob(function (b) { if (b) save('campo-' + stamp() + '.png', b, expMsg); }, 'image/png'); });
    $('expCsv').addEventListener('click', function () { save('grandezze-' + stamp() + '.csv', csv(), expMsg); });
    $('expPdf').addEventListener('click', pdf);
    var tabs = ['caso', 'mod', 'num', 'vid', 'exp']; tabs.forEach(function (t) { $('tb-' + t).addEventListener('click', function () { tabs.forEach(function (q) { $('tb-' + q).setAttribute('aria-selected', String(q === t)); $('tp-' + q).hidden = q !== t; }); }); });
    window.addEventListener('resize', drawPlots);
    if (window.matchMedia) { var mq = window.matchMedia('(prefers-color-scheme: dark)'); if (mq.addEventListener) mq.addEventListener('change', drawPlots); }
    new MutationObserver(drawPlots).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  }
  connect(); initUI(); build();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { render(); drawPlots(); });
})();
