/* ============================================================================
   MOTORE DI SIMULAZIONE
   Possiede solutore, traccianti e campionamento; parla con l'interfaccia solo a messaggi,
   così può girare in un Web Worker (caso normale) o nel filo principale (ripiego).
   Messaggi in ingresso: build, run, pause, step, ack, live, frames, until.
   Messaggi in uscita:   ready, frame (campi e posizioni a un istante esatto di fotogramma).
   ============================================================================ */
'use strict';
/* funzione senza dipendenze esterne: il suo testo può essere passato a un processo di calcolo separato
   anche quando la pagina è aperta da disco */
function ENGINE_FACTORY() {
  function make(post) {
    var C = null, S = null, T = null, gen = 0, running = false, pending = 0, scheduled = false, frameDt = 1, nextFrame = 0, sampleEvery = 1;
    var rows = [], keys = [], bal = null, untilT = Infinity, ended = false, rate = 0, last = null;
    var now = (typeof performance !== 'undefined' && performance.now) ? function () { return performance.now(); } : Date.now;
    var chan = new MessageChannel(); chan.port1.onmessage = loop;
    function schedule() { if (!scheduled) { scheduled = true; chan.port2.postMessage(0); } }

    /* ---- traccianti passivi ---- */
    function inPoly(p, x, y) { var c = false, i, j, n = p.length; for (i = 0, j = n - 1; i < n; j = i++) { if ((p[i][1] > y) !== (p[j][1] > y) && x < (p[j][0] - p[i][0]) * (y - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; } return c; }
    function seed() {
      var cap = 9000, sp = C.cfg.L / 128; T = { x: new Float64Array(cap), y: new Float64Array(cap), c: new Uint8Array(cap), n: 0, cap: cap, acc: 0, sp: sp };
      (C.tracers || []).forEach(function (R) {
        var x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, x, y; R.poly.forEach(function (q) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); });
        for (y = y0 + sp / 2; y < y1; y += sp) for (x = x0 + sp / 2; x < x1; x += sp) if (T.n < cap - 1500 && inPoly(R.poly, x, y)) { T.x[T.n] = x; T.y[T.n] = y; T.c[T.n] = R.c; T.n++; }
      });
    }
    function advect() {
      var N = S.N, ih = 1 / S.h, dt = S.dt, u1 = S.u1, u2 = S.u2, ip = S.ip, m, pass, x, y, sx, sy, i, j, fx, fy, i1, j1, a, b, c, d, ux, uy, xm, ym;
      for (m = 0; m < T.n; m++) {
        x = T.x[m]; y = T.y[m]; xm = x; ym = y;
        for (pass = 0; pass < 2; pass++) {
          sx = xm * ih; sy = ym * ih; i = Math.floor(sx); j = Math.floor(sy); fx = sx - i; fy = sy - j; i = ((i % N) + N) % N; j = ((j % N) + N) % N; i1 = ip[i]; j1 = ip[j];
          a = (1 - fx) * (1 - fy); b = fx * (1 - fy); c = (1 - fx) * fy; d = fx * fy;
          ux = a * u1[j * N + i] + b * u1[j * N + i1] + c * u1[j1 * N + i] + d * u1[j1 * N + i1]; uy = a * u2[j * N + i] + b * u2[j * N + i1] + c * u2[j1 * N + i] + d * u2[j1 * N + i1];
          if (pass === 0) { xm = x + 0.5 * dt * ux; ym = y + 0.5 * dt * uy; } else { T.x[m] = x + dt * ux; T.y[m] = y + dt * uy; }
        }
      }
      if (C.inflow && S.Q[C.inflow.src] > 0) {
        var s = S.src[C.inflow.src]; T.acc += S.Q[C.inflow.src] * dt / (T.sp * T.sp);
        while (T.acc >= 1 && T.n < T.cap) { T.acc -= 1; var r = s.r * Math.sqrt(Math.random()), th = 6.2832 * Math.random(); T.x[T.n] = s.x + r * Math.cos(th); T.y[T.n] = s.y + r * Math.sin(th); T.c[T.n] = C.inflow.c; T.n++; }
        if (T.acc > 1) T.acc = 0;
      }
    }
    function cull() {
      var L = S.L, m, o = C.outflow ? S.src[C.outflow.src] : null, kill;
      for (m = T.n - 1; m >= 0; m--) {
        kill = T.x[m] < 0 || T.x[m] > L || T.y[m] < 0 || T.y[m] > L;
        if (!kill && o && S.Q[C.outflow.src] < 0) { var dx = T.x[m] - o.x, dy = T.y[m] - o.y; kill = dx * dx + dy * dy < 0.6 * o.r * o.r; }
        if (kill) { T.n--; T.x[m] = T.x[T.n]; T.y[m] = T.y[T.n]; T.c[m] = T.c[T.n]; }
      }
    }

    /* ---- campionamento delle grandezze sotto controllo ---- */
    function sample() {
      var m = C.measure(S), k, row;
      if (C.balance) {
        var A = m[C.balance.area], q = m[C.balance.qin] - m[C.balance.qout];
        if (bal.A0 === null) { bal.A0 = A; bal.I = 0; } else bal.I += 0.5 * (q + bal.lq) * (S.t - bal.lt);
        bal.lt = S.t; bal.lq = q; m.leak = A - bal.A0 - bal.I;
      }
      row = [S.t]; for (k = 0; k < keys.length; k++) row.push(m[keys[k]]); rows.push(row); last = m;
    }

    /* ---- fotogramma: copia dei campi e delle posizioni, ceduta all'interfaccia senza duplicazioni ---- */
    function emit(reason, loopFrame) {
      var N = S.N, NN = N * N, p = S.pressure(), ref = C.pref ? C.pref(S, p) : 0, sc = C.pscale || 1, k;
      var u1 = new Float32Array(S.u1), u2 = new Float32Array(S.u2), pp = new Float32Array(NN); for (k = 0; k < NN; k++) pp[k] = (p[k] - ref) / sc;
      cull();
      var X = new Float32Array(S.X), Y = new Float32Array(S.Y), tx = new Float32Array(T.n), ty = new Float32Array(T.n), tc = T.c.slice(0, T.n);
      for (k = 0; k < T.n; k++) { tx[k] = T.x[k]; ty[k] = T.y[k]; }
      var m = { type: 'frame', gen: gen, t: S.t, n: S.n, u1: u1, u2: u2, p: pp, X: X, Y: Y, tx: tx, ty: ty, tc: tc, rows: rows, last: last,
        umax: S.umax, cfl: S.umax * S.dt / S.h, mu: S.mu, rate: rate, Q: Array.prototype.slice.call(S.Q), Psrc: Array.prototype.slice.call(S.Psrc), act: C.act ? C.act(S.t) : 0, reason: reason || null, loop: !!loopFrame, ended: ended };
      rows = []; pending++;
      post(m, [u1.buffer, u2.buffer, pp.buffer, X.buffer, Y.buffer, tx.buffer, ty.buffer, tc.buffer]);
    }
    function stopReason() {
      if (S.blown || S.umax * S.dt / S.h > 1.2) return 'blown';
      if (C.tEnd && S.t >= C.tEnd - 1e-9) return 'end';
      if (S.t >= untilT - 1e-9) return 'until';
      return null;
    }
    var accSteps = 0, accMs = 0;
    function loop() {
      scheduled = false; if (!running || pending >= 2) return;
      var t0 = now(), n0 = S.n, r;
      while (now() - t0 < 30) {
        S.step(); advect(); if (S.n % sampleEvery === 0) sample();
        r = stopReason();
        if (r) { running = false; ended = r !== 'until'; if (r === 'until') untilT = Infinity; if (S.n % sampleEvery !== 0) sample(); tally(t0, n0); emit(r, S.t >= nextFrame - 1e-12); return; }
        if (S.t >= nextFrame - 1e-12) { nextFrame += frameDt; if (nextFrame <= S.t) nextFrame = (Math.floor(S.t / frameDt + 1e-9) + 1) * frameDt; tally(t0, n0); emit(null, true); t0 = -1; break; }
      }
      if (t0 >= 0) tally(t0, n0);
      schedule();
    }
    function tally(t0, n0) { accSteps += S.n - n0; accMs += now() - t0; if (accMs > 400) { var r = accSteps / accMs * 1000; rate = rate ? rate + 0.4 * (r - rate) : r; accSteps = 0; accMs = 0; } }

    function build(m) {
      gen = m.gen; running = false; pending = 0; ended = false; rate = 0; accSteps = accMs = 0; untilT = Infinity; rows = []; last = null;
      C = CASES[m.caseId](m.par); S = new IB.Solver(C.cfg, C.st, C.sources);
      keys = C.series.map(function (s) { return s.key; }); bal = { A0: null, I: 0, lt: 0, lq: 0 };
      var span = C.period || C.tEnd || 1; frameDt = span / m.frames; nextFrame = frameDt; sampleEvery = Math.max(1, Math.round((span / 800) / S.dt));
      seed(); sample();
      post({ type: 'ready', gen: gen, info: { N: S.N, L: S.L, h: S.h, dt: S.dt, M: S.M, rho: S.rho, mu: S.mu, kernel: S.kernelName, dfib: S.dfib, filt: S.filt > 0, keys: keys, src: S.src.map(function (s) { return { name: s.name, x: s.x, y: s.y, r: s.r }; }) } });
      emit('init', false);
    }
    return function handle(m) {
      if (m.type === 'build') { build(m); return; }
      if (!S || m.gen !== gen) return;
      if (m.type === 'ack') { if (pending > 0) pending--; if (running) schedule(); }
      else if (m.type === 'run') { if (!ended) { untilT = m.until != null ? m.until : Infinity; running = true; schedule(); } }
      else if (m.type === 'pause') { if (running) { running = false; emit('pause', false); } }
      else if (m.type === 'step') { if (!running && !ended) { S.step(); advect(); sample(); var r = stopReason(); if (r && r !== 'until') ended = true; emit(r && r !== 'until' ? r : 'step', false); } }
      else if (m.type === 'frames') { var span = C.period || C.tEnd || 1; frameDt = span / m.frames; nextFrame = (Math.floor(S.t / frameDt + 1e-9) + 1) * frameDt; }
      else if (m.type === 'live') { for (var k in m.par) { if (C.par) C.par[k] = m.par[k]; if (k === 'mu') S.mu = m.par[k]; } if (C.live) C.live(); }
    };
  }
  return { make: make };
}
var ENGINE = ENGINE_FACTORY();
