/* ============================================================================
   MOTORE DI SIMULAZIONE 3D
   Possiede solutore, traccianti e campionamento; parla con l'interfaccia solo a messaggi, così può
   girare in un processo separato (Web Worker, caso normale) o nel filo principale (ripiego).
   Messaggi in ingresso: build, run, pause, step, ack, view, live, refresh, until, frameDt.
   Messaggi in uscita:   ready (dati statici del caso), frame (stato a un istante di fotogramma), error.
   ============================================================================ */
function ENGINE3D_FACTORY(IB3D, CASES3D) {
  'use strict';
  function make(post) {
    var C = null, S = null, T = null, gen = 0, running = false, pending = 0, scheduled = false, frameDt = 1, nextFrame = 0, sampleEvery = 4, stepsLeft = 0;
    var rows = [], keys = [], untilT = Infinity, rate = 0, slices = [], lamV = null, lamW = null, fibMain = null, stepMs = 0;
    var now = (typeof performance !== 'undefined' && performance.now) ? function () { return performance.now(); } : Date.now;
    var chan = (typeof MessageChannel !== 'undefined') ? new MessageChannel() : null;
    if (chan) chan.port1.onmessage = loop;
    function schedule() { if (scheduled) return; scheduled = true; if (chan) chan.port2.postMessage(0); else setTimeout(loop, 0); }

    /* ---- traccianti passivi ---- */
    function seed() {
      var tr = C.tracers, cap = 9000; T = { p: new Float32Array(3 * cap), c: new Uint8Array(cap), n: 0, cap: cap, acc: 0, sp: 1 };
      if (!tr || !tr.inside) return;
      var h = S.h, sp = T.sp = (tr.spacing || 0.75) * h, L = S.L, x, y, z;
      for (z = sp / 2; z < S.Lz; z += sp) for (y = sp / 2; y < S.Ly; y += sp) for (x = sp / 2; x < L; x += sp) if (T.n < cap - 3000 && tr.inside(x, y, z)) { T.p[3 * T.n] = x; T.p[3 * T.n + 1] = y; T.p[3 * T.n + 2] = z; T.c[T.n] = 0; T.n++; }
    }
    function advect() {
      if (!T || !T.n) { inject(); return; }
      var dt = S.dt, u = S.u, m, pass, x, y, z, xm, ym, zm, ux, uy, uz, p = T.p;
      for (m = 0; m < T.n; m++) {
        x = p[3 * m]; y = p[3 * m + 1]; z = p[3 * m + 2]; xm = x; ym = y; zm = z;
        for (pass = 0; pass < 2; pass++) {
          ux = S.sample(u[0], xm, ym, zm); uy = S.sample(u[1], xm, ym, zm); uz = S.sample(u[2], xm, ym, zm);
          if (pass === 0) { xm = x + 0.5 * dt * ux; ym = y + 0.5 * dt * uy; zm = z + 0.5 * dt * uz; } else { p[3 * m] = x + dt * ux; p[3 * m + 1] = y + dt * uy; p[3 * m + 2] = z + dt * uz; }
        }
      }
      inject();
    }
    /* immissione dalla porta d'ingresso in proporzione alla portata; rimozione presso la porta d'uscita */
    function inject() {
      var tr = C.tracers; if (!tr || tr.inflow == null || !S.src.length) return;
      var ins = [].concat(tr.inflow), outs = tr.outflow == null ? [] : [].concat(tr.outflow), k, m, a;
      if (!T.accs) T.accs = ins.map(function () { return 0; });
      for (a = 0; a < ins.length; a++) {
        var qi = S.Q[ins[a]], pts = S.srcPts[ins[a]];
        if (!(qi > 0)) continue;
        T.accs[a] += qi * S.dt / (T.sp * T.sp * T.sp);
        while (T.accs[a] >= 1) {
          T.accs[a] -= 1; if (T.n >= T.cap) recycle();
          var q = pts[(Math.random() * pts.length) | 0], j = S.h * 0.5;
          T.p[3 * T.n] = q[0] + (Math.random() - 0.5) * j; T.p[3 * T.n + 1] = q[1] + (Math.random() - 0.5) * j; T.p[3 * T.n + 2] = q[2] + (Math.random() - 0.5) * j; T.c[T.n] = 1 + a; T.n++;
        }
      }
      for (a = 0; a < outs.length; a++) {
        if (!(S.Q[outs[a]] < 0)) continue;
        var so = S.src[outs[a]], rr = tr.ball ? Math.max(so.r, 0.5) : 0.9 * so.r, r2 = rr * rr, hz = tr.ball ? rr : 0.75 * S.h;
        for (m = T.n - 1; m >= 0; m--) {
          var dx = T.p[3 * m] - so.x, dy = T.p[3 * m + 1] - so.y, dz = T.p[3 * m + 2] - so.z;
          if (dx * dx + dy * dy < r2 && Math.abs(dz) < hz) { k = T.n - 1; T.p[3 * m] = T.p[3 * k]; T.p[3 * m + 1] = T.p[3 * k + 1]; T.p[3 * m + 2] = T.p[3 * k + 2]; T.c[m] = T.c[k]; T.n--; }
        }
      }
    }
    function recycle() { /* a serbatoio pieno si elimina un tracciante su otto, a caso */
      var m, k = 0; for (m = 0; m < T.n; m++) if (Math.random() > 0.125) { T.p[3 * k] = T.p[3 * m]; T.p[3 * k + 1] = T.p[3 * m + 1]; T.p[3 * k + 2] = T.p[3 * m + 2]; T.c[k] = T.c[m]; k++; } T.n = k;
    }

    function sample() { var r = C.measure(S), row = new Float64Array(keys.length + 1), k; row[0] = S.t; for (k = 0; k < keys.length; k++) row[k + 1] = r[keys[k]]; rows.push(row); }

    /* allungamento delle fibre riportato ai vertici (media sui triangoli adiacenti) */
    function vertexStretch() {
      if (!fibMain || !fibMain.length) return null;
      var M = S.M, out = new Float32Array(M), k, f, lam, st = C.st.fib; lamV.fill(0);
      for (k = 0; k < fibMain.length; k++) { f = st[fibMain[k]]; lam = S.fLam[fibMain[k]] || 1; lamV[f.i] += lam; lamV[f.j] += lam; lamV[f.k] += lam; }
      for (k = 0; k < M; k++) out[k] = lamW[k] > 0 ? lamV[k] / lamW[k] : 1;
      return out;
    }
    function sliceData(sl) {
      /* piano normale all'asse a alla quota pos; coordinate nel piano (q,r) = (y,z) | (x,z) | (x,y), con n1 × n2 nodi */
      var N = S.N, Ny = S.Ny, Nz = S.Nz, a = sl.axis, nA = a === 0 ? N : a === 1 ? Ny : Nz, n1 = a === 0 ? Ny : N, n2 = a === 2 ? Ny : Nz, M2 = n1 * n2, i0 = IB3D.wrap(Math.round(sl.pos / S.h), nA), u = S.u, p = S.pressure();
      var out = { axis: a, pos: i0 * S.h, n: n1, n1: n1, n2: n2, u: new Float32Array(M2), v: new Float32Array(M2), w: new Float32Array(M2), p: new Float32Array(M2) }, q, r, k;
      for (r = 0; r < n2; r++) for (q = 0; q < n1; q++) {
        k = a === 0 ? (r * Ny + q) * N + i0 : a === 1 ? (r * Ny + i0) * N + q : (i0 * Ny + r) * N + q;
        out.u[r * n1 + q] = u[0][k]; out.v[r * n1 + q] = u[1][k]; out.w[r * n1 + q] = u[2][k]; out.p[r * n1 + q] = p[k];
      }
      return out;
    }
    function frame(extra) {
      var M = S.M, pos = new Float32Array(3 * M), k; for (k = 0; k < 3 * M; k++) pos[k] = S.X[k];
      var msg = { type: 'frame', gen: gen, t: S.t, n: S.n, pos: pos, lam: vertexStretch(), slices: slices.map(sliceData), rows: rows, rate: rate, stepMs: stepMs, umax: S.umax, blown: S.blown, running: running,
        Q: Array.prototype.slice.call(S.Q), open: Array.prototype.slice.call(S.open), zeta: C.st.valves.map(function (v) { return v.zeta; }), act: C.act ? C.act(S.t) : 0, ended: S.t >= untilT - 1e-12 };
      var tr = [pos.buffer]; if (msg.lam) tr.push(msg.lam.buffer);
      msg.slices.forEach(function (s) { tr.push(s.u.buffer, s.v.buffer, s.w.buffer, s.p.buffer); });
      if (T) { msg.trp = T.p.slice(0, 3 * T.n); msg.trc = T.c.slice(0, T.n); tr.push(msg.trp.buffer, msg.trc.buffer); }
      if (extra) for (k in extra) msg[k] = extra[k];
      rows = []; pending++; post(msg, tr);
    }

    function loop() {
      scheduled = false; if (!S || (!running && stepsLeft <= 0)) return;
      if (pending >= 2) return;                       /* l'interfaccia è indietro: si aspetta la conferma */
      var t0 = now(), n = 0, due = false;
      while (now() - t0 < 30) {
        S.step(); advect(); n++;
        if (S.n % sampleEvery === 0) sample();
        if (stepsLeft > 0) { stepsLeft--; if (stepsLeft === 0) { due = true; break; } }
        if (S.blown || S.t >= untilT - 1e-12) { running = false; stepsLeft = 0; due = true; break; }
        if (S.t >= nextFrame - 1e-12) { due = true; while (nextFrame <= S.t + 1e-12) nextFrame += frameDt; break; }
      }
      var el = now() - t0; if (n) { stepMs = stepMs ? 0.9 * stepMs + 0.1 * el / n : el / n; rate = 1000 / stepMs; }
      if (due) frame();
      if (running || stepsLeft > 0) schedule();
    }

    function build(m) {
      gen = m.gen || gen + 1; running = false; stepsLeft = 0; pending = 0; rows = []; untilT = Infinity;
      C = CASES3D.make(m.id, m.par || {}); S = new IB3D.Solver(C.cfg, C.st, C.sources);
      keys = C.series.map(function (s) { return s.key; });
      var period = C.period || C.tEnd || 1; frameDt = m.frameDt || period / 160; nextFrame = frameDt; sampleEvery = m.sampleEvery || Math.max(1, Math.round(frameDt / C.cfg.dt / 3));
      slices = m.slices || (C.slice ? [C.slice] : []);
      seed();
      /* fibre principali (non trasversali) e pesi per la media ai vertici */
      fibMain = []; lamV = new Float64Array(S.M); lamW = new Float64Array(S.M);
      C.st.fib.forEach(function (f, n) { if (!f.cross) { fibMain.push(n); lamW[f.i]++; lamW[f.j]++; lamW[f.k]++; } });
      S.forces(S.X, 0); sample();
      var fi = new Uint32Array(3 * fibMain.length), fc = new Float32Array(3 * fibMain.length), fl = new Uint8Array(fibMain.length), k, f, layerOf = {};
      C.st.surfaces.forEach(function (s) { if (s.layer != null) for (k = 0; k < s.tri.length; k++) layerOf[s.tri[k]] = s.layer; });
      for (k = 0; k < fibMain.length; k++) { f = C.st.fib[fibMain[k]]; fi[3 * k] = f.i; fi[3 * k + 1] = f.j; fi[3 * k + 2] = f.k; fc[3 * k] = f.c0; fc[3 * k + 1] = f.c1; fc[3 * k + 2] = f.c2; fl[k] = layerOf[f.i] || 0; }
      var info = {
        id: C.id, name: C.name, group: C.group, descr: C.descr, units: C.units, cardiac: !!(C.cardiac || C.id === 'heart'), whole: !!C.whole, N: S.N, Ny: S.Ny, Nz: S.Nz, L: S.L, Ly: S.Ly, Lz: S.Lz, h: S.h, dt: S.dt, M: S.M, rho: S.rho, mu: S.mu, kernel: S.kernelName, dfib: S.dfib, filter: S.filt,
        nSeg: C.st.seg.length, nFib: C.st.fib.length, nTeth: C.st.teth.length, period: C.period || 0, tEnd: C.tEnd || 0, frameDt: frameDt, sampleEvery: sampleEvery,
        surfaces: C.st.surfaces.map(function (s) { return { name: s.name, style: s.style, layer: s.layer, nLayers: s.nLayers, part: s.part || '', tri: new Uint32Array(s.tri) }; }),
        lines: (C.lines || []).map(function (q) { return { name: q.name, idx: new Uint32Array(q.idx) }; }), valves: C.valves || [], nGuide: C.st.guide.length,
        fibers: { idx: fi, c: fc, layer: fl }, sources: S.src.map(function (s) { return { name: s.name, x: s.x, y: s.y, z: s.z, r: s.r, diode: s.diode || 0, ball: !s.points && !s.diode }; }),
        series: C.series, panels: C.panels, camera: C.camera, geom: C.geom || null, vscale: C.vscale || 1, pscale: C.pscale || 1, punit: C.punit || '', par: JSON.parse(JSON.stringify(C.par, function (k, v) { return v === Infinity ? 'inf' : v; }))
      };
      post({ type: 'ready', gen: gen, info: info });
      frame();
    }

    return function handle(m) {
      try {
        if (m.type === 'build') build(m);
        else if (!S) return;
        else if (m.type === 'run') { running = true; stepsLeft = 0; if (m.until != null) untilT = m.until; schedule(); }
        else if (m.type === 'pause') { running = false; stepsLeft = 0; frame(); }
        else if (m.type === 'step') { running = false; stepsLeft = Math.max(1, m.n | 0); schedule(); }
        else if (m.type === 'until') { untilT = m.t == null ? Infinity : m.t; }
        else if (m.type === 'ack') { pending = Math.max(0, pending - 1); if (running || stepsLeft > 0) schedule(); }
        else if (m.type === 'view') { if (m.slices) slices = m.slices; if (!running) frame(); }
        else if (m.type === 'refresh') frame();
        else if (m.type === 'frameDt') { frameDt = m.value; nextFrame = S.t + frameDt; }
        else if (m.type === 'live') { var k; for (k in m.par) C.par[k] = m.par[k] === 'inf' ? Infinity : m.par[k]; if (C.live) C.live(S); }
      } catch (e) { running = false; post({ type: 'error', gen: gen, message: String(e && e.message || e), stack: String(e && e.stack || '') }); }
    };
  }
  return { make: make };
}
var ENGINE3D = (typeof IB3D !== 'undefined' && typeof CASES3D !== 'undefined' && CASES3D) ? ENGINE3D_FACTORY(IB3D, CASES3D) : null;
if (typeof module !== 'undefined') module.exports = ENGINE3D_FACTORY;
