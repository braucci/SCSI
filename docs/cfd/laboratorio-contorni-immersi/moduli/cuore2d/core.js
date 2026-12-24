/* ============================================================================
   NUCLEO NUMERICO — metodo dei contorni immersi, schema formalmente del second'ordine
   (McQueen & Peskin, ICTAM 2000), trasposto in due dimensioni su dominio periodico.
   Griglia collocata N×N, passo h = L/N.  Operatori: D (differenza centrale, eq. 10),
   L (laplaciano "stretto", eq. 11), avvezione antisimmetrica, delta di Peskin (eq. 14).
   Ogni passo: sottopasso preliminare (eq. 15–21) e sottopasso finale (eq. 22–24).
   ============================================================================ */
'use strict';
/* funzione senza dipendenze esterne: il suo testo può essere passato a un processo di calcolo separato
   anche quando la pagina è aperta da disco */
function IB_FACTORY() {

  /* ---------- FFT complessa 2D, radice 2 ---------- */
  function FFT(N) {
    var lg = Math.round(Math.log2(N)), rev = new Uint32Array(N), i, b, r;
    for (i = 0; i < N; i++) { r = 0; for (b = 0; b < lg; b++) if ((i >> b) & 1) r |= 1 << (lg - 1 - b); rev[i] = r; }
    var cs = new Float64Array(N / 2), sn = new Float64Array(N / 2);
    for (i = 0; i < N / 2; i++) { cs[i] = Math.cos(2 * Math.PI * i / N); sn[i] = Math.sin(2 * Math.PI * i / N); }
    var tr = new Float64Array(N), ti = new Float64Array(N);
    function f1(re, im, o, sgn) {
      var i, j, t, len, half, step, k, tt, a, b, wr, wi, xr, xi;
      for (i = 0; i < N; i++) { j = rev[i]; if (j > i) { t = re[o + i]; re[o + i] = re[o + j]; re[o + j] = t; t = im[o + i]; im[o + i] = im[o + j]; im[o + j] = t; } }
      for (len = 2, half = 1, step = N >> 1; len <= N; half = len, len <<= 1, step >>= 1) {
        for (i = 0; i < N; i += len) {
          for (k = 0, tt = 0; k < half; k++, tt += step) {
            wr = cs[tt]; wi = sgn * sn[tt]; a = o + i + k; b = a + half;
            xr = re[b] * wr - im[b] * wi; xi = re[b] * wi + im[b] * wr;
            re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi;
          }
        }
      }
    }
    /* sgn = -1 diretta, +1 inversa (non normalizzata). Le colonne sono trasformate tutte insieme,
       riga contro riga, così il ciclo interno scorre memoria contigua. */
    function f2(re, im, sgn) {
      var r, c, j, t, len, half, step, k, tt, wr, wi, a, b, xr, xi, i;
      for (r = 0; r < N; r++) f1(re, im, r * N, sgn);
      for (r = 0; r < N; r++) { j = rev[r]; if (j > r) { a = r * N; b = j * N; for (c = 0; c < N; c++) { t = re[a + c]; re[a + c] = re[b + c]; re[b + c] = t; t = im[a + c]; im[a + c] = im[b + c]; im[b + c] = t; } } }
      for (len = 2, half = 1, step = N >> 1; len <= N; half = len, len <<= 1, step >>= 1) {
        for (i = 0; i < N; i += len) {
          for (k = 0, tt = 0; k < half; k++, tt += step) {
            wr = cs[tt]; wi = sgn * sn[tt]; a = (i + k) * N; b = a + half * N;
            for (c = 0; c < N; c++, a++, b++) {
              xr = re[b] * wr - im[b] * wi; xi = re[b] * wi + im[b] * wr;
              re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi;
            }
          }
        }
      }
    }
    return { f2: f2 };
  }

  /* ---------- nuclei della delta regolarizzata ----------
     Ogni nucleo restituisce, per la posizione frazionaria r in [0,1) rispetto al nodo i0 = floor(X/h),
     i pesi W_j = phi(r - j) e le derivate dW_j/dr sui nodi i0 + j, j = off .. off+P-1.            */
  function phi4(a) { a = Math.abs(a); if (a >= 2) return 0; if (a <= 1) return (3 - 2 * a + Math.sqrt(1 + 4 * a - 4 * a * a)) / 8; return (5 - 2 * a - Math.sqrt(-7 + 12 * a - 4 * a * a)) / 8; }
  function dphi4(x) {
    var a = Math.abs(x), s = x < 0 ? -1 : 1; if (a >= 2) return 0;
    if (a <= 1) return s * (-2 + (4 - 8 * a) / (2 * Math.sqrt(1 + 4 * a - 4 * a * a))) / 8;
    return s * (-2 - (12 - 8 * a) / (2 * Math.sqrt(-7 + 12 * a - 4 * a * a))) / 8;
  }
  var K6 = 59 / 60 - Math.sqrt(29) / 20, SG6 = (1.5 - K6) > 0 ? 1 : -1;
  var KERNELS = {
    /* Peskin, 4 punti, C1 (eq. 14 dell'articolo) */
    p4: { P: 4, off: -1, cls: 'C¹', w: function (r, W, dW) { for (var j = 0; j < 4; j++) { W[j] = phi4(r - (j - 1)); dW[j] = dphi4(r - (j - 1)); } } },
    /* Bao–Kaye–Peskin, 6 punti, C3 (JCP 316, 2016) */
    k6: {
      P: 6, off: -2, cls: 'C³', w: function (r, W, dW) {
        var al = 28, r2 = r * r, r3 = r2 * r;
        var be = 9 / 4 - 1.5 * (K6 + r2) + (22 / 3 - 7 * K6) * r - 7 / 3 * r3;
        var dbe = -3 * r + (22 / 3 - 7 * K6) - 7 * r2;
        var A = (3 * K6 - 1) * r + r3, dA = (3 * K6 - 1) + 3 * r2, B = (4 - 3 * K6) * r - r3, dB = (4 - 3 * K6) - 3 * r2;
        var ga = -11 / 32 * r2 + 3 / 32 * (2 * K6 + r2) * r2 + A * A / 72 + B * B / 18;
        var dga = -11 / 16 * r + 3 / 32 * (4 * K6 * r + 4 * r3) + A * dA / 36 + B * dB / 9;
        var dis = be * be - 4 * al * ga, sq = Math.sqrt(Math.max(dis, 0)), ddis = 2 * be * dbe - 4 * al * dga;
        var m3 = (-be + SG6 * sq) / (2 * al), dm3 = (-dbe + SG6 * (sq > 1e-14 ? ddis / (2 * sq) : 0)) / (2 * al);
        /* nodi j = -2..3  ->  phi(r+2), phi(r+1), phi(r), phi(r-1), phi(r-2), phi(r-3) */
        W[5] = m3; dW[5] = dm3;
        W[4] = -3 * m3 - 1 / 16 + (K6 + r2) / 8 + (3 * K6 - 1) * r / 12 + r3 / 12; dW[4] = -3 * dm3 + r / 4 + (3 * K6 - 1) / 12 + r2 / 4;
        W[3] = 2 * m3 + 1 / 4 + (4 - 3 * K6) * r / 6 - r3 / 6; dW[3] = 2 * dm3 + (4 - 3 * K6) / 6 - r2 / 2;
        W[2] = 2 * m3 + 5 / 8 - (K6 + r2) / 4; dW[2] = 2 * dm3 - r / 2;
        W[1] = -3 * m3 + 1 / 4 - (4 - 3 * K6) * r / 6 + r3 / 6; dW[1] = -3 * dm3 - (4 - 3 * K6) / 6 + r2 / 2;
        W[0] = m3 - 1 / 16 + (K6 + r2) / 8 - (3 * K6 - 1) * r / 12 - r3 / 12; dW[0] = dm3 + r / 4 - (3 * K6 - 1) / 12 - r2 / 4;
      }
    }
  };

  /* ---------- struttura immersa ---------- */
  function Structure() {
    this.x = []; this.y = [];
    this.seg = [];   /* {i,j,L0,Ep,r0,Ea,la,g,tonly} : tensione T = Ep*gain_g(t)*(λ-r0) + Ea*act_g(t)*max(λ-la,0), λ=|ΔX|/L0 */
    this.bend = [];  /* {a,b,c,k} : forza di flessione k*(X_a - 2X_b + X_c) */
    this.teth = [];  /* {i,zx,zy,k} : richiamo elastico verso un punto fisso */
    this.groups = [{ gain: null, act: null, name: 'passivo' }];
    this.curves = []; /* {name, idx[], closed, style} : per disegno e misure */
  }
  Structure.prototype.addPoint = function (x, y) { this.x.push(x); this.y.push(y); return this.x.length - 1; };
  Structure.prototype.addGroup = function (name, gain, act) { this.groups.push({ name: name, gain: gain || null, act: act || null }); return this.groups.length - 1; };
  Structure.prototype.link = function (i, j, o) {
    o = o || {}; var dx = this.x[j] - this.x[i], dy = this.y[j] - this.y[i], d = Math.sqrt(dx * dx + dy * dy);
    var s = { i: i, j: j, L0: o.L0 != null ? o.L0 : d * (o.pre != null ? 1 / o.pre : 1), Ep: o.Ep || 0, r0: o.r0 != null ? o.r0 : 1, Ea: o.Ea || 0, la: o.la != null ? o.la : 1, rs: o.rs || 0, g: o.g || 0, tonly: !!o.tonly, kind: o.kind || 'fibra' };
    this.seg.push(s); return s;
  };
  /* catena di punti (fibra); o.closed chiude la curva; o.kb aggiunge rigidezza a flessione */
  Structure.prototype.fiber = function (pts, o) {
    o = o || {}; var idx = [], n = pts.length, k;
    for (k = 0; k < n; k++) idx.push(typeof pts[k] === 'number' ? pts[k] : this.addPoint(pts[k][0], pts[k][1]));
    for (k = 0; k < n - 1; k++) this.link(idx[k], idx[k + 1], o);
    if (o.closed) this.link(idx[n - 1], idx[0], o);
    if (o.kb) {
      for (k = 0; k < n; k++) {
        var a = k - 1, c = k + 1;
        if (o.closed) { a = (a + n) % n; c = c % n; } else if (a < 0 || c >= n) continue;
        /* uno spigolo della configurazione iniziale resta una cerniera: nessuna forza di flessione a riposo */
        var bx = this.x[idx[a]] - 2 * this.x[idx[k]] + this.x[idx[c]], by = this.y[idx[a]] - 2 * this.y[idx[k]] + this.y[idx[c]], sl = Math.hypot(this.x[idx[c]] - this.x[idx[k]], this.y[idx[c]] - this.y[idx[k]]);
        if (Math.hypot(bx, by) > 0.25 * sl) continue;
        this.bend.push({ a: idx[a], b: idx[k], c: idx[c], k: o.kb });
      }
    }
    if (o.name) this.curves.push({ name: o.name, idx: idx, closed: !!o.closed, style: o.style || 'wall' });
    return idx;
  };
  Structure.prototype.tether = function (i, k, zx, zy) { this.teth.push({ i: i, zx: zx != null ? zx : this.x[i], zy: zy != null ? zy : this.y[i], k: k }); };

  /* ---------- solutore ---------- */
  function Solver(cfg, st, sources) {
    var N = this.N = cfg.N, L = this.L = cfg.L, h = this.h = L / N, NN = N * N, i, j;
    this.rho = cfg.rho; this.mu = cfg.mu; this.dt = cfg.dt; this.t = 0; this.n = 0;
    this.filt = cfg.filter || 0; this.filtP = cfg.filterP || 6;
    this.kernelName = cfg.kernel || 'p4'; this.K = KERNELS[this.kernelName]; this.dfib = !!cfg.dfib;
    this.fft = FFT(N);
    var F = function () { return new Float64Array(NN); };
    this.u1 = F(); this.u2 = F(); this.v1 = F(); this.v2 = F(); this.f1 = F(); this.f2 = F();
    this.a1 = F(); this.a2 = F(); this.wr = F(); this.wi = F(); this.or = F(); this.oi = F();
    this.pr = F(); this.pi = F(); this.p = F(); this.pValid = false;
    this.psi = F(); this.g1 = F(); this.g2 = F(); this.sr = F(); this.si = F();
    this.c1r = F(); this.c1i = F(); this.c2r = F(); this.c2i = F(); this.gg = F(); this.zz = F();
    this.ip = new Int32Array(N); this.im = new Int32Array(N);
    for (i = 0; i < N; i++) { this.ip[i] = (i + 1) % N; this.im[i] = (i + N - 1) % N; }
    /* simboli di Fourier: D_j -> i*d[m], L -> lap[m1]+lap[m2] */
    this.d = new Float64Array(N); this.lp = new Float64Array(N);
    for (i = 0; i < N; i++) { var th = 2 * Math.PI * i / N; this.d[i] = Math.sin(th) / h; this.lp[i] = (2 * Math.cos(th) - 2) / (h * h); }
    this.d[0] = 0; if (N % 2 === 0) this.d[N / 2] = 0;
    /* filtro spettrale opzionale dei modi di griglia: sigma = exp(-filt*dt*(s1^p + s2^p)), s = sin^2(theta/2) */
    this.fs = new Float64Array(N); for (i = 0; i < N; i++) this.fs[i] = Math.pow(Math.pow(Math.sin(Math.PI * i / N), 2), this.filtP);
    /* struttura */
    this.st = st; var M = this.M = st.x.length;
    this.X = new Float64Array(M); this.Y = new Float64Array(M); this.Xh = new Float64Array(M); this.Yh = new Float64Array(M);
    for (i = 0; i < M; i++) { this.X[i] = st.x[i]; this.Y[i] = st.y[i]; }
    this.U = new Float64Array(M); this.V = new Float64Array(M); this.G1 = new Float64Array(M); this.G2 = new Float64Array(M);
    var P = 6; this.wx = new Float64Array(M * P); this.wy = new Float64Array(M * P); this.dwx = new Float64Array(M * P); this.dwy = new Float64Array(M * P);
    this.i0 = new Int32Array(M); this.j0 = new Int32Array(M); this._ix = new Int32Array(P); this._W = new Float64Array(P); this._dW = new Float64Array(P);
    this.segT = new Float64Array(st.seg.length); this.segLam = new Float64Array(st.seg.length);
    /* sorgenti e pozzi */
    this.src = sources || []; this.Q = new Float64Array(this.src.length); this.Psrc = new Float64Array(this.src.length);
    this.Qext = 0; if (this.src.length) this.setupSources();
    this.umax = 0; this.blown = false; this.iaCache = {}; this._P0 = new Float64Array(this.src.length);
  }

  /* pesi di interpolazione nei punti (X,Y) */
  Solver.prototype.weights = function (X, Y) {
    var K = this.K, P = K.P, off = K.off, h = this.h, M = this.M, W = this._W, dW = this._dW, m, a, s, fl;
    for (m = 0; m < M; m++) {
      s = X[m] / h; fl = Math.floor(s); this.i0[m] = fl + off; K.w(s - fl, W, dW); for (a = 0; a < P; a++) { this.wx[m * 6 + a] = W[a]; this.dwx[m * 6 + a] = dW[a]; }
      s = Y[m] / h; fl = Math.floor(s); this.j0[m] = fl + off; K.w(s - fl, W, dW); for (a = 0; a < P; a++) { this.wy[m * 6 + a] = W[a]; this.dwy[m * 6 + a] = dW[a]; }
    }
  };
  function wrap(i, N) { i %= N; return i < 0 ? i + N : i; }

  /* interpolazione della velocità (eq. 15 e 22); con dfib usa il potenziale ψ e la parte irrotazionale (g1,g2) */
  Solver.prototype.interp = function (q1, q2, U, V) {
    var N = this.N, P = this.K.P, M = this.M, ih = 1 / this.h, m, a, b, k, row, s1, s2, dfib = this.dfib, psi = this.psi, g1 = this.g1, g2 = this.g2, hasG = this.src.length > 0;
    var wx = this.wx, wy = this.wy, dwx = this.dwx, dwy = this.dwy, i0 = this.i0, j0 = this.j0, ix = this._ix, o, wyb, dwyb, wxa, ps, t1, t2;
    for (m = 0; m < M; m++) {
      s1 = 0; s2 = 0; o = m * 6;
      for (a = 0; a < P; a++) ix[a] = wrap(i0[m] + a, N);
      for (b = 0; b < P; b++) {
        row = wrap(j0[m] + b, N) * N; wyb = wy[o + b];
        if (dfib) {
          dwyb = dwy[o + b]; t1 = 0; t2 = 0;
          for (a = 0; a < P; a++) { ps = psi[row + ix[a]]; t1 += ps * wx[o + a]; t2 += ps * dwx[o + a]; }
          s1 += t1 * dwyb * ih; s2 -= t2 * wyb * ih;
          if (hasG) { t1 = 0; t2 = 0; for (a = 0; a < P; a++) { k = row + ix[a]; wxa = wx[o + a]; t1 += g1[k] * wxa; t2 += g2[k] * wxa; } s1 += t1 * wyb; s2 += t2 * wyb; }
        } else {
          t1 = 0; t2 = 0; for (a = 0; a < P; a++) { k = row + ix[a]; wxa = wx[o + a]; t1 += q1[k] * wxa; t2 += q2[k] * wxa; }
          s1 += t1 * wyb; s2 += t2 * wyb;
        }
      }
      if (dfib) { s1 += this.u0x; s2 += this.u0y; }
      U[m] = s1; V[m] = s2;
    }
  };

  /* forze elastiche nei punti (eq. 16–18), al tempo t */
  Solver.prototype.forces = function (X, Y, t) {
    var st = this.st, G1 = this.G1, G2 = this.G2, k, s, dx, dy, len, lam, T, gr = st.groups, ng = gr.length, gain = this._gain || (this._gain = new Float64Array(ng)), act = this._act || (this._act = new Float64Array(ng));
    for (k = 0; k < ng; k++) { gain[k] = gr[k].gain ? gr[k].gain(t) : 1; act[k] = gr[k].act ? gr[k].act(t) : 0; }
    G1.fill(0); G2.fill(0);
    var seg = st.seg;
    for (k = 0; k < seg.length; k++) {
      s = seg[k]; dx = X[s.j] - X[s.i]; dy = Y[s.j] - Y[s.i]; len = Math.sqrt(dx * dx + dy * dy); lam = len / s.L0;
      T = s.Ep * gain[s.g] * (lam - s.r0 + s.rs * act[s.g]); if (s.Ea) { var e = lam - s.la; if (e > 0) T += s.Ea * act[s.g] * e; }
      if (s.tonly && T < 0) T = 0;
      this.segT[k] = T; this.segLam[k] = lam;
      if (len > 1e-14) { dx *= T / len; dy *= T / len; G1[s.i] += dx; G2[s.i] += dy; G1[s.j] -= dx; G2[s.j] -= dy; }
    }
    var bd = st.bend;
    for (k = 0; k < bd.length; k++) {
      s = bd[k]; dx = (X[s.a] - 2 * X[s.b] + X[s.c]) * s.k; dy = (Y[s.a] - 2 * Y[s.b] + Y[s.c]) * s.k;
      G1[s.a] -= dx; G2[s.a] -= dy; G1[s.b] += 2 * dx; G2[s.b] += 2 * dy; G1[s.c] -= dx; G2[s.c] -= dy;
    }
    var te = st.teth;
    for (k = 0; k < te.length; k++) { s = te[k]; G1[s.i] -= s.k * (X[s.i] - s.zx); G2[s.i] -= s.k * (Y[s.i] - s.zy); }
  };

  /* distribuzione delle forze sulla griglia (eq. 19); con dfib calcola anche g = C^T G */
  Solver.prototype.spread = function () {
    var N = this.N, P = this.K.P, M = this.M, ih = 1 / this.h, ih2 = ih * ih, f1 = this.f1, f2 = this.f2, gg = this.gg, dfib = this.dfib, m, a, b, k, row, o, c;
    var wx = this.wx, wy = this.wy, dwx = this.dwx, dwy = this.dwy, i0 = this.i0, j0 = this.j0, ix = this._ix, G1, G2, wyb, c1, c2;
    f1.fill(0); f2.fill(0); if (dfib) gg.fill(0);
    for (m = 0; m < M; m++) {
      G1 = this.G1[m] * ih2; G2 = this.G2[m] * ih2; if (G1 === 0 && G2 === 0) continue; o = m * 6;
      for (a = 0; a < P; a++) ix[a] = wrap(i0[m] + a, N);
      for (b = 0; b < P; b++) {
        row = wrap(j0[m] + b, N) * N; wyb = wy[o + b];
        if (dfib) {
          c1 = dwy[o + b] * G1 * ih; c2 = wyb * G2 * ih;
          for (a = 0; a < P; a++) { k = row + ix[a]; c = wx[o + a] * wyb; f1[k] += G1 * c; f2[k] += G2 * c; gg[k] += wx[o + a] * c1 - dwx[o + a] * c2; }
        } else for (a = 0; a < P; a++) { k = row + ix[a]; c = wx[o + a] * wyb; f1[k] += G1 * c; f2[k] += G2 * c; }
      }
    }
    if (dfib) this.dfCorrection();
  };

  /* correzione a divergenza nulla della forza: f = f_IB + rot A^{-1}(g - rot f_IB), in Fourier */
  Solver.prototype.dfCorrection = function () {
    var N = this.N, NN = N * N, d = this.d, a = this.sr, b = this.si, gr = this.or, gi = this.oi, k, m1, m2, k2;
    for (k = 0; k < NN; k++) { a[k] = this.f1[k]; b[k] = this.f2[k]; gr[k] = this.gg[k]; gi[k] = 0; }
    this.fft.f2(a, b, -1); this.fft.f2(gr, gi, -1);
    for (m2 = 0; m2 < N; m2++) for (m1 = 0; m1 < N; m1++) {
      k = m2 * N + m1; k2 = wrap(-m2, N) * N + wrap(-m1, N);
      var d1 = d[m1], d2 = d[m2], dd = d1 * d1 + d2 * d2;
      if (dd === 0) { this.c1r[k] = this.c1i[k] = this.c2r[k] = this.c2i[k] = 0; continue; }
      var A = a[k], B = b[k], C = a[k2], D = b[k2];
      var f1r = (A + C) / 2, f1i = (B - D) / 2, f2r = (B + D) / 2, f2i = -(A - C) / 2;
      /* rot f = i d1 f2 - i d2 f1 */
      var cr = -(d1 * f2i - d2 * f1i), ci = d1 * f2r - d2 * f1r;
      var xr = (gr[k] - cr) / dd, xi = (gi[k] - ci) / dd;
      /* c1 = i d2 χ ; c2 = -i d1 χ */
      this.c1r[k] = -d2 * xi; this.c1i[k] = d2 * xr; this.c2r[k] = d1 * xi; this.c2i[k] = -d1 * xr;
    }
  };

  /* termine convettivo antisimmetrico: ½(u·D u_i + D·(u u_i)) */
  Solver.prototype.advect = function (q1, q2, a1, a2) {
    var N = this.N, ih = 1 / (2 * this.h), ip = this.ip, im = this.im, i, j, k, e, w, n, s, u, v;
    for (j = 0; j < N; j++) {
      var jn = ip[j] * N, js = im[j] * N, jr = j * N;
      for (i = 0; i < N; i++) {
        k = jr + i; e = jr + ip[i]; w = jr + im[i]; n = jn + i; s = js + i; u = q1[k]; v = q2[k];
        a1[k] = 0.5 * ih * (u * (q1[e] - q1[w]) + v * (q1[n] - q1[s]) + q1[e] * q1[e] - q1[w] * q1[w] + q2[n] * q1[n] - q2[s] * q1[s]);
        a2[k] = 0.5 * ih * (u * (q2[e] - q2[w]) + v * (q2[n] - q2[s]) + q1[e] * q2[e] - q1[w] * q2[w] + q2[n] * q2[n] - q2[s] * q2[s]);
      }
    }
  };

  /* ---- sorgenti e pozzi collegati a serbatoi a pressione costante tramite resistenze idrauliche ----
     ogni sorgente k ha una funzione di forma ψ_k (somma di delta regolarizzate, integrale 1);
     il pozzo esterno ψ_ext, distribuito sul bordo del dominio, compensa la portata netta.            */
  Solver.prototype.setupSources = function () {
    var N = this.N, NN = N * N, h = this.h, L = this.L, self = this, k, m;
    function shape(pts) {
      var f = new Float64Array(NN), W = new Float64Array(4), dW = new Float64Array(4), V = new Float64Array(4), dV = new Float64Array(4), q, a, b;
      for (q = 0; q < pts.length; q++) {
        var sx = pts[q][0] / h, sy = pts[q][1] / h, fx = Math.floor(sx), fy = Math.floor(sy);
        KERNELS.p4.w(sx - fx, W, dW); KERNELS.p4.w(sy - fy, V, dV);
        for (b = 0; b < 4; b++) for (a = 0; a < 4; a++) f[wrap(fy - 1 + b, N) * N + wrap(fx - 1 + a, N)] += W[a] * V[b] / (h * h * pts.length);
      }
      return f;
    }
    var ext = [], n = 2 * N; for (m = 0; m < n; m++) { ext.push([L * (m + 0.5) / n, 0.5 * h]); ext.push([0.5 * h, L * (m + 0.5) / n]); }
    this.psiExt = shape(ext);
    this.chi = []; this.chir = []; this.chii = [];
    for (k = 0; k < this.src.length; k++) {
      var s = this.src[k], pts = [], rr = s.r, st = h / 2, x, y;
      for (y = -rr; y <= rr + 1e-9; y += st) for (x = -rr; x <= rr + 1e-9; x += st) if (x * x + y * y <= rr * rr + 1e-9) pts.push([s.x + x, s.y + y]);
      var f = shape(pts), re = new Float64Array(NN), im = new Float64Array(NN);
      for (m = 0; m < NN; m++) { f[m] -= this.psiExt[m]; re[m] = f[m]; }
      this.fft.f2(re, im, -1); this.chi.push(f); this.chir.push(re); this.chii.push(im);
    }
    this.Mmat = {};
  };
  Solver.prototype.sourceMatrix = function (alpha, beta) {
    var key = alpha + '|' + beta; if (this.Mmat[key]) return this.Mmat[key];
    var N = this.N, NN = N * N, h = this.h, d = this.d, lp = this.lp, ns = this.src.length, Mm = [], a, b, m1, m2, k, c = h * h / NN;
    for (a = 0; a < ns; a++) { Mm.push(new Float64Array(ns)); }
    for (m2 = 0; m2 < N; m2++) for (m1 = 0; m1 < N; m1++) {
      var dd = d[m1] * d[m1] + d[m2] * d[m2]; if (dd === 0) continue; k = m2 * N + m1;
      var w = (alpha - beta * (lp[m1] + lp[m2])) / dd * c;
      for (a = 0; a < ns; a++) for (b = 0; b < ns; b++) Mm[a][b] += w * (this.chir[a][k] * this.chir[b][k] + this.chii[a][k] * this.chii[b][k]);
    }
    return (this.Mmat[key] = Mm);
  };
  function solveLin(A, b) {
    var n = b.length, i, j, k, p, t;
    for (i = 0; i < n; i++) {
      p = i; for (j = i + 1; j < n; j++) if (Math.abs(A[j][i]) > Math.abs(A[p][i])) p = j;
      t = A[i]; A[i] = A[p]; A[p] = t; t = b[i]; b[i] = b[p]; b[p] = t;
      for (j = i + 1; j < n; j++) { var f = A[j][i] / A[i][i]; for (k = i; k < n; k++) A[j][k] -= f * A[i][k]; b[j] -= f * b[i]; }
    }
    for (i = n - 1; i >= 0; i--) { for (k = i + 1; k < n; k++) b[i] -= A[i][k] * b[k]; b[i] /= A[i][i]; }
    return b;
  }

  /* risoluzione di (alpha - beta L) u + D p = w,  D·u = q  con trasformata di Fourier.
     w è in (wr,wi) come w1 + i w2; il risultato va in (o1,o2).                                   */
  Solver.prototype.solve = function (alpha, beta, o1, o2, tSrc) {
    var N = this.N, NN = N * N, d = this.d, lp = this.lp, wr = this.wr, wi = this.wi, or = this.or, oi = this.oi, pr = this.pr, pi = this.pi, sr = this.sr, si = this.si;
    var dfib = this.dfib, ns = this.src.length, m1, m2, k, k2, a, s, c = this.h * this.h / NN;
    this.fft.f2(wr, wi, -1);
    var P0 = this._P0, chir = this.chir, chii = this.chii, Qs = this.Q; if (ns) P0.fill(0);
    /* primo passaggio: pressione senza sorgenti */
    for (m2 = 0; m2 < N; m2++) {
      var mm2 = m2 === 0 ? 0 : N - m2;
      for (m1 = 0; m1 < N; m1++) {
        k = m2 * N + m1; k2 = mm2 * N + (m1 === 0 ? 0 : N - m1);
        var A = wr[k], B = wi[k], C = wr[k2], D = wi[k2];
        var w1r = (A + C) / 2, w1i = (B - D) / 2, w2r = (B + D) / 2, w2i = -(A - C) / 2;
        if (dfib) { w1r += this.c1r[k]; w1i += this.c1i[k]; w2r += this.c2r[k]; w2i += this.c2i[k]; }
        var d1 = d[m1], d2 = d[m2], dd = d1 * d1 + d2 * d2, pR = 0, pI = 0;
        if (dd > 0) { pR = (d1 * w1i + d2 * w2i) / dd; pI = -(d1 * w1r + d2 * w2r) / dd; }  /* p = -i d·w / dd */
        pr[k] = pR; pi[k] = pI;
        for (s = 0; s < ns; s++) P0[s] += c * (pR * chir[s][k] + pI * chii[s][k]);
        /* w_j memorizzati temporaneamente in (or,oi) e (sr,si) */
        or[k] = w1r; oi[k] = w1i; sr[k] = w2r; si[k] = w2i;
      }
    }
    if (ns) {
      var Mm = this.sourceMatrix(alpha, beta), Am = [], bv = new Float64Array(ns), fixed = [];
      for (a = 0; a < ns; a++) {
        var S = this.src[a], row = new Float64Array(ns);
        if (S.Qfix) { row[a] = 1; bv[a] = S.Qfix(tSrc); }
        else { for (s = 0; s < ns; s++) row[s] = Mm[a][s]; row[a] += S.R; bv[a] = (typeof S.P === 'function' ? S.P(tSrc) : S.P) - P0[a]; }
        Am.push(row);
      }
      solveLin(Am, bv);
      this.Qext = 0;
      for (a = 0; a < ns; a++) { this.Q[a] = bv[a]; this.Qext -= bv[a]; this.Psrc[a] = P0[a]; for (s = 0; s < ns; s++) this.Psrc[a] += Mm[a][s] * bv[s]; }
    }
    /* secondo passaggio: velocità (e potenziale ψ se richiesto) */
    var key = alpha + '|' + beta, ia = this.iaCache[key];
    if (!ia) {
      ia = this.iaCache[key] = new Float64Array(NN); var fdt = this.filt * (alpha > 1.5 * this.rho / this.dt ? 0.5 : 1) * this.dt, fs = this.fs;
      for (m2 = 0; m2 < N; m2++) for (m1 = 0; m1 < N; m1++) ia[m2 * N + m1] = 1 / ((alpha - beta * (lp[m1] + lp[m2])) * (this.filt > 0 ? Math.exp(fdt * (fs[m1] + fs[m2])) : 1));
    }
    for (m2 = 0; m2 < N; m2++) {
      var e2 = d[m2];
      for (m1 = 0; m1 < N; m1++) {
        k = m2 * N + m1;
        var e1 = d[m1], ee = e1 * e1 + e2 * e2, qR = pr[k], qI = pi[k], iv = ia[k];
        if (ns && ee > 0) { var fq = (alpha - beta * (lp[m1] + lp[m2])) / ee; for (s = 0; s < ns; s++) { qR += fq * Qs[s] * chir[s][k]; qI += fq * Qs[s] * chii[s][k]; } pr[k] = qR; pi[k] = qI; }
        /* u_j = (w_j - i d_j p)/a */
        var u1r = (or[k] + e1 * qI) * iv, u1i = (oi[k] - e1 * qR) * iv, u2r = (sr[k] + e2 * qI) * iv, u2i = (si[k] - e2 * qR) * iv;
        or[k] = u1r - u2i; oi[k] = u1i + u2r;
        if (dfib) {
          /* ψ = (i d1 u2 - i d2 u1)/dd */
          if (ee > 0) { sr[k] = -(e1 * u2i - e2 * u1i) / ee; si[k] = (e1 * u2r - e2 * u1r) / ee; } else { sr[k] = 0; si[k] = 0; }
        }
      }
    }
    if (dfib) { this.u0x = or[0] / NN; this.u0y = oi[0] / NN; }
    this.fft.f2(or, oi, 1);
    var inv = 1 / NN;
    for (k = 0; k < NN; k++) { o1[k] = or[k] * inv; o2[k] = oi[k] * inv; }
    if (dfib) {
      /* ψ + i p in un'unica antitrasformata */
      for (k = 0; k < NN; k++) { sr[k] -= pi[k]; si[k] += pr[k]; }
      this.fft.f2(sr, si, 1);
      var psi = this.psi, p = this.p; for (k = 0; k < NN; k++) { psi[k] = sr[k] * inv; p[k] = si[k] * inv; }
      this.pValid = true;
      if (ns) this.irrotPart(o1, o2);
    } else this.pValid = false;
  };
  /* parte del campo non rappresentata da ψ: u - u0 - rot_h ψ (non nulla solo con sorgenti) */
  Solver.prototype.irrotPart = function (q1, q2) {
    var N = this.N, ih = 1 / (2 * this.h), ip = this.ip, im = this.im, psi = this.psi, g1 = this.g1, g2 = this.g2, i, j, k;
    for (j = 0; j < N; j++) for (i = 0; i < N; i++) {
      k = j * N + i;
      g1[k] = q1[k] - this.u0x - (psi[ip[j] * N + i] - psi[im[j] * N + i]) * ih;
      g2[k] = q2[k] - this.u0y + (psi[j * N + ip[i]] - psi[j * N + im[i]]) * ih;
    }
  };

  /* campo di pressione nello spazio fisico (sottopasso finale) */
  Solver.prototype.pressure = function () {
    if (this.pValid) return this.p;
    var NN = this.N * this.N, a = this.sr, b = this.si, k; for (k = 0; k < NN; k++) { a[k] = this.pr[k]; b[k] = this.pi[k]; }
    this.fft.f2(a, b, 1); for (k = 0; k < NN; k++) this.p[k] = a[k] / NN; this.pValid = true; return this.p;
  };
  Solver.prototype.vorticity = function (out) {
    var N = this.N, ih = 1 / (2 * this.h), ip = this.ip, im = this.im, u1 = this.u1, u2 = this.u2, i, j;
    for (j = 0; j < N; j++) for (i = 0; i < N; i++) out[j * N + i] = ((u2[j * N + ip[i]] - u2[j * N + im[i]]) - (u1[ip[j] * N + i] - u1[im[j] * N + i])) * ih;
    return out;
  };
  Solver.prototype.divergence = function (out) {
    var N = this.N, ih = 1 / (2 * this.h), ip = this.ip, im = this.im, u1 = this.u1, u2 = this.u2, i, j;
    for (j = 0; j < N; j++) for (i = 0; i < N; i++) out[j * N + i] = ((u1[j * N + ip[i]] - u1[j * N + im[i]]) + (u2[ip[j] * N + i] - u2[im[j] * N + i])) * ih;
    return out;
  };
  /* interpolazione bilineare periodica di un campo di griglia */
  Solver.prototype.sample = function (q, x, y) {
    var N = this.N, h = this.h, sx = x / h, sy = y / h, i = Math.floor(sx), j = Math.floor(sy), fx = sx - i, fy = sy - j;
    i = wrap(i, N); j = wrap(j, N); var i1 = this.ip[i], j1 = this.ip[j];
    return (1 - fx) * (1 - fy) * q[j * N + i] + fx * (1 - fy) * q[j * N + i1] + (1 - fx) * fy * q[j1 * N + i] + fx * fy * q[j1 * N + i1];
  };

  /* un passo temporale completo */
  Solver.prototype.step = function () {
    var N = this.N, NN = N * N, dt = this.dt, rho = this.rho, mu = this.mu, M = this.M, X = this.X, Y = this.Y, Xh = this.Xh, Yh = this.Yh, U = this.U, V = this.V;
    var u1 = this.u1, u2 = this.u2, v1 = this.v1, v2 = this.v2, f1 = this.f1, f2 = this.f2, a1 = this.a1, a2 = this.a2, wr = this.wr, wi = this.wi, k, m, th = this.t + 0.5 * dt;
    if (this.dfib && this.n === 0) { this.psi.fill(0); this.g1.fill(0); this.g2.fill(0); this.u0x = this.u0y = 0; }
    /* --- sottopasso preliminare --- */
    if (M) {
      this.weights(X, Y); this.interp(u1, u2, U, V);                              /* eq. 15 */
      for (m = 0; m < M; m++) { Xh[m] = X[m] + 0.5 * dt * U[m]; Yh[m] = Y[m] + 0.5 * dt * V[m]; }
      this.forces(Xh, Yh, th);                                                    /* eq. 16–18 */
      this.weights(Xh, Yh); this.spread();                                        /* eq. 19 */
    }
    this.advect(u1, u2, a1, a2);
    var al = 2 * rho / dt;
    for (k = 0; k < NN; k++) { wr[k] = al * u1[k] - rho * a1[k] + f1[k]; wi[k] = al * u2[k] - rho * a2[k] + f2[k]; }
    this.solve(al, mu, v1, v2, th);                                               /* eq. 20–21 */
    /* --- sottopasso finale --- */
    if (M) {
      this.interp(v1, v2, U, V);                                                  /* eq. 22: regola del punto medio */
      for (m = 0; m < M; m++) { X[m] += dt * U[m]; Y[m] += dt * V[m]; }
    }
    this.advect(v1, v2, a1, a2);
    al = rho / dt; var ih2 = 0.5 * mu / (this.h * this.h), ip = this.ip, im = this.im, i, j;
    for (j = 0; j < N; j++) {
      var jn = ip[j] * N, js = im[j] * N, jr = j * N;
      for (i = 0; i < N; i++) {
        k = jr + i;
        wr[k] = al * u1[k] - rho * a1[k] + f1[k] + ih2 * (u1[jr + ip[i]] + u1[jr + im[i]] + u1[jn + i] + u1[js + i] - 4 * u1[k]);
        wi[k] = al * u2[k] - rho * a2[k] + f2[k] + ih2 * (u2[jr + ip[i]] + u2[jr + im[i]] + u2[jn + i] + u2[js + i] - 4 * u2[k]);
      }
    }
    this.solve(al, 0.5 * mu, u1, u2, th);                                         /* eq. 23–24 */
    for (k = 0; k < this.src.length; k++) if (this.src[k].update) this.src[k].update(dt, this.Q[k], this.t + dt);
    this.n++; this.t = this.n * dt;
    var um = 0; for (k = 0; k < NN; k += 3) { var q = u1[k] * u1[k] + u2[k] * u2[k]; if (q > um) um = q; }
    this.umax = Math.sqrt(um); if (!(um < 1e300)) this.blown = true;
  };

  /* area racchiusa da una curva chiusa di punti lagrangiani */
  Solver.prototype.area = function (idx) {
    var a = 0, n = idx.length, k, i, j; for (k = 0; k < n; k++) { i = idx[k]; j = idx[(k + 1) % n]; a += this.X[i] * this.Y[j] - this.X[j] * this.Y[i]; } return 0.5 * a;
  };

  return { FFT: FFT, KERNELS: KERNELS, Structure: Structure, Solver: Solver, phi4: phi4 };
}
var IB = IB_FACTORY();
if (typeof module !== 'undefined') module.exports = IB;
