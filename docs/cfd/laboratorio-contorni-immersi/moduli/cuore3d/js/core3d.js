/* ============================================================================
   NUCLEO NUMERICO 3D — metodo dei contorni immersi in tre dimensioni
   Estensione alla terza dimensione dello schema usato nel modulo «Cuore 2D»:
   schema formalmente del second'ordine di McQueen e Peskin (ICTAM 2000) su dominio periodico,
   griglia collocata N×Ny×Nz di passo h = L/N (cubica se Ny e Nz non sono assegnati): lati del dominio L, Ny·h, Nz·h.
   Operatori: D (differenza centrale), L (laplaciano a sette punti), avvezione antisimmetrica.
   Interazione: delta di Peskin a 4 punti oppure nucleo a 6 punti di Bao, Kaye e Peskin;
   interpolazione e distribuzione a divergenza nulla (Bao, Donev, Griffith, McQueen, Peskin, 2017)
   tramite il potenziale vettore discreto A, con u = u0 + D × A.
   Il file definisce una sola funzione senza dipendenze esterne, così che il suo testo possa essere
   passato a un processo di calcolo separato (Web Worker) anche quando la pagina è aperta da disco.
   ============================================================================ */
function IB3D_FACTORY() {
  'use strict';

  /* ---------- FFT complessa 3D, radice 2; griglia N × Ny × Nz (Ny, Nz = N se non assegnati) ---------- */
  function FFT3(N, Ny, Nz) {
    Ny = Ny || N; Nz = Nz || N;
    function plan(n) {
      var lg = Math.round(Math.log2(n)), rev = new Uint32Array(n), i, b, r;
      if ((1 << lg) !== n) throw new Error('il numero di nodi per lato deve essere una potenza di 2');
      for (i = 0; i < n; i++) { r = 0; for (b = 0; b < lg; b++) if ((i >> b) & 1) r |= 1 << (lg - 1 - b); rev[i] = r; }
      var cs = new Float64Array(n / 2), sn = new Float64Array(n / 2);
      for (i = 0; i < n / 2; i++) { cs[i] = Math.cos(2 * Math.PI * i / n); sn[i] = Math.sin(2 * Math.PI * i / n); }
      return { n: n, rev: rev, cs: cs, sn: sn };
    }
    var px = plan(N), py = Ny === N ? px : plan(Ny), pz = Nz === N ? px : Nz === Ny ? py : plan(Nz);
    /* trasformata di una riga contigua di lunghezza n che parte da o */
    function f1(pl, re, im, o, sgn) {
      var n = pl.n, rev = pl.rev, cs = pl.cs, sn = pl.sn, i, j, t, len, half, step, k, tt, a, b, wr, wi, xr, xi;
      for (i = 0; i < n; i++) { j = rev[i]; if (j > i) { t = re[o + i]; re[o + i] = re[o + j]; re[o + j] = t; t = im[o + i]; im[o + i] = im[o + j]; im[o + j] = t; } }
      for (len = 2, half = 1, step = n >> 1; len <= n; half = len, len <<= 1, step >>= 1) {
        for (i = 0; i < n; i += len) {
          for (k = 0, tt = 0; k < half; k++, tt += step) {
            wr = cs[tt]; wi = sgn * sn[tt]; a = o + i + k; b = a + half;
            xr = re[b] * wr - im[b] * wi; xi = re[b] * wi + im[b] * wr;
            re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi;
          }
        }
      }
    }
    /* trasformata lungo un asse «lento»: n blocchi contigui di lunghezza S a partire da base;
       ogni farfalla lavora su due blocchi interi, così il ciclo interno scorre memoria contigua */
    function fs(pl, re, im, base, S, sgn) {
      var n = pl.n, rev = pl.rev, cs = pl.cs, sn = pl.sn, r, j, a, b, c, t, len, half, step, k, tt, wr, wi, xr, xi, i;
      for (r = 0; r < n; r++) { j = rev[r]; if (j > r) { a = base + r * S; b = base + j * S; for (c = 0; c < S; c++, a++, b++) { t = re[a]; re[a] = re[b]; re[b] = t; t = im[a]; im[a] = im[b]; im[b] = t; } } }
      for (len = 2, half = 1, step = n >> 1; len <= n; half = len, len <<= 1, step >>= 1) {
        for (i = 0; i < n; i += len) {
          for (k = 0, tt = 0; k < half; k++, tt += step) {
            wr = cs[tt]; wi = sgn * sn[tt]; a = base + (i + k) * S; b = a + half * S;
            for (c = 0; c < S; c++, a++, b++) {
              xr = re[b] * wr - im[b] * wi; xi = re[b] * wi + im[b] * wr;
              re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi;
            }
          }
        }
      }
    }
    /* sgn = -1 diretta, +1 inversa (non normalizzata); indice k = (z*N + y)*N + x */
    function f3(re, im, sgn) {
      var N2 = N * Ny, NR = Ny * Nz, r;
      for (r = 0; r < NR; r++) f1(px, re, im, r * N, sgn);
      for (r = 0; r < Nz; r++) fs(py, re, im, r * N2, N, sgn);
      fs(pz, re, im, 0, N2, sgn);
    }
    return { f3: f3 };
  }

  /* ---------- nuclei della delta regolarizzata ----------
     Per la posizione frazionaria r in [0,1) rispetto al nodo i0 = floor(X/h) ogni nucleo restituisce
     i pesi W_j = phi(r - j) e le derivate dW_j/dr sui nodi i0 + j, j = off .. off+P-1.            */
  function phi4(a) { a = Math.abs(a); if (a >= 2) return 0; if (a <= 1) return (3 - 2 * a + Math.sqrt(1 + 4 * a - 4 * a * a)) / 8; return (5 - 2 * a - Math.sqrt(-7 + 12 * a - 4 * a * a)) / 8; }
  function dphi4(x) {
    var a = Math.abs(x), s = x < 0 ? -1 : 1; if (a >= 2) return 0;
    if (a <= 1) return s * (-2 + (4 - 8 * a) / (2 * Math.sqrt(1 + 4 * a - 4 * a * a))) / 8;
    return s * (-2 - (12 - 8 * a) / (2 * Math.sqrt(Math.max(-7 + 12 * a - 4 * a * a, 1e-300)))) / 8;
  }
  var K6 = 59 / 60 - Math.sqrt(29) / 20, SG6 = (1.5 - K6) > 0 ? 1 : -1;
  var KERNELS = {
    /* Peskin, 4 punti, C1 */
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
        W[5] = m3; dW[5] = dm3;
        W[4] = -3 * m3 - 1 / 16 + (K6 + r2) / 8 + (3 * K6 - 1) * r / 12 + r3 / 12; dW[4] = -3 * dm3 + r / 4 + (3 * K6 - 1) / 12 + r2 / 4;
        W[3] = 2 * m3 + 1 / 4 + (4 - 3 * K6) * r / 6 - r3 / 6; dW[3] = 2 * dm3 + (4 - 3 * K6) / 6 - r2 / 2;
        W[2] = 2 * m3 + 5 / 8 - (K6 + r2) / 4; dW[2] = 2 * dm3 - r / 2;
        W[1] = -3 * m3 + 1 / 4 - (4 - 3 * K6) * r / 6 + r3 / 6; dW[1] = -3 * dm3 - (4 - 3 * K6) / 6 + r2 / 2;
        W[0] = m3 - 1 / 16 + (K6 + r2) / 8 - (3 * K6 - 1) * r / 12 - r3 / 12; dW[0] = dm3 + r / 4 - (3 * K6 - 1) / 12 - r2 / 4;
      }
    }
  };

  /* ---------- struttura immersa ----------
     Tre specie di elementi:
     seg  legame fra due punti, tensione T = Ep*gain(t)*(λ - r0) + Ea*act(t)*max(λ - la, 0), λ = |ΔX|/L0;
     fib  fibra continua su un triangolo: dato il versore e della fibra nella configurazione di riferimento,
          l'allungamento è λ = |Σ c_a X_a| con c_a = grad N_a · e, e la forza sul nodo a è -A0 T(λ) c_a v/λ
          (T in forza per unità di larghezza); permette fibre con angolo d'elica qualsiasi su una maglia qualsiasi;
     teth richiamo elastico verso un punto fisso;
     tens triangolo con tensione superficiale uniforme γ: energia γ·area, forza sul nodo a pari a -γ ∂A/∂X_a
          = -(γ/2) n × (lato opposto), con n la normale unitaria (membrana senza rigidezza tangenziale).  */
  function Structure() {
    this.x = []; this.y = []; this.z = [];
    this.seg = []; this.fib = []; this.teth = []; this.tens = [];
    this.groups = [{ gain: null, act: null, name: 'passivo' }];
    this.surfaces = [];  /* {name, tri[], style, layer} : per disegno e misure */
    this.sets = {};
    this.slipFix = []; this.slipSurf = [];   /* superfici impermeabili con scorrimento: vedi Solver.slipSetup */
    this.hat = {};                           /* punto -> maschera delle direzioni con delta lineare a due nodi: vedi Solver.weights */
    this.guide = []; this.valves = [];       /* lembi a cinematica guidata e stato delle valvole: vedi Solver.updateValves */
  }
  /* punto di una parete rigida con scorrimento: si muove (e scambia forza) solo lungo la normale fissa n */
  Structure.prototype.slip = function (i, nx, ny, nz) { var l = Math.sqrt(nx * nx + ny * ny + nz * nz); if (l > 1e-12) this.slipFix.push({ i: i, n: [nx / l, ny / l, nz / l] }); };
  /* membrana flessibile con scorrimento: la normale si ricalcola a ogni passo dai triangoli; mob è il coefficiente
     adimensionale del rilassamento tangenziale (0 = i punti si muovono solo lungo la normale) */
  Structure.prototype.slipSurface = function (tri, mob) { this.slipSurf.push({ tri: tri, mob: mob || 0 }); };
  Structure.prototype.addPoint = function (x, y, z) { this.x.push(x); this.y.push(y); this.z.push(z); return this.x.length - 1; };
  Structure.prototype.addGroup = function (name, gain, act) { this.groups.push({ name: name, gain: gain || null, act: act || null }); return this.groups.length - 1; };
  Structure.prototype.dist = function (i, j) { return Math.hypot(this.x[j] - this.x[i], this.y[j] - this.y[i], this.z[j] - this.z[i]); };
  Structure.prototype.link = function (i, j, o) {
    o = o || {}; var d = this.dist(i, j);
    var s = { i: i, j: j, L0: o.L0 != null ? o.L0 : d * (o.pre != null ? 1 / o.pre : 1), Ep: o.Ep || 0, r0: o.r0 != null ? o.r0 : 1, Ea: o.Ea || 0, la: o.la != null ? o.la : 1, g: o.g || 0, tonly: !!o.tonly, kind: o.kind || 'legame' };
    this.seg.push(s); return s;
  };
  /* fibra sul triangolo (i,j,k) con direzione e = [ex,ey,ez] (proiettata sul piano del triangolo e normalizzata) */
  Structure.prototype.fiber = function (i, j, k, e, o) {
    o = o || {};
    var ax = this.x[j] - this.x[i], ay = this.y[j] - this.y[i], az = this.z[j] - this.z[i];
    var bx = this.x[k] - this.x[i], by = this.y[k] - this.y[i], bz = this.z[k] - this.z[i];
    var nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx, n2 = Math.sqrt(nx * nx + ny * ny + nz * nz), A0 = 0.5 * n2;
    if (!(A0 > 1e-14)) return null;
    nx /= n2; ny /= n2; nz /= n2;
    var en = e[0] * nx + e[1] * ny + e[2] * nz, ex = e[0] - en * nx, ey = e[1] - en * ny, ez = e[2] - en * nz, el = Math.sqrt(ex * ex + ey * ey + ez * ez);
    if (!(el > 1e-12)) return null; ex /= el; ey /= el; ez /= el;
    /* gradienti delle funzioni di forma: g_i = n × (x_k - x_j)/(2A), ciclicamente */
    function grad(px, py, pz) { return ((ny * pz - nz * py) * ex + (nz * px - nx * pz) * ey + (nx * py - ny * px) * ez) / n2; }
    var c0 = grad(bx - ax, by - ay, bz - az), c1 = grad(-bx, -by, -bz), c2 = grad(ax, ay, az);
    var f = { i: i, j: j, k: k, c0: c0, c1: c1, c2: c2, A0: A0, Ep: o.Ep || 0, r0: o.r0 != null ? o.r0 : 1, Ea: o.Ea || 0, la: o.la != null ? o.la : 1, g: o.g || 0, e: [ex, ey, ez] };
    this.fib.push(f); return f;
  };
  Structure.prototype.tension = function (i, j, k, gamma) { this.tens.push({ i: i, j: j, k: k, g: gamma }); };
  /* punto guidato: richiamo elastico verso un bersaglio che si sposta fra la posizione «chiusa» c e quella «aperta» a
     secondo il grado di apertura ζ della valvola v: bersaglio = c + ζ (a - c) */
  Structure.prototype.guideTo = function (i, k, c, a, v) { this.guide.push({ i: i, k: k, c: c, d: [a[0] - c[0], a[1] - c[1], a[2] - c[2]], v: v }); };
  /* valvola: up e dn sono i punti in cui si legge la pressione a monte e a valle; Kvo, Kvc i coefficienti di apertura e chiusura */
  Structure.prototype.addValve = function (o) { o.zeta = o.zeta || 0; o.dp = 0; this.valves.push(o); return this.valves.length - 1; };
  Structure.prototype.tether = function (i, k) { this.teth.push({ i: i, zx: this.x[i], zy: this.y[i], zz: this.z[i], k: k }); };

  function wrap(i, N) { i %= N; return i < 0 ? i + N : i; }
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

  /* ---------- solutore ---------- */
  function Solver(cfg, st, sources) {
    var N = this.N = cfg.N, Ny = this.Ny = cfg.Ny || cfg.N, Nz = this.Nz = cfg.Nz || cfg.N, L = this.L = cfg.L, h = this.h = L / N, N2 = this.N2 = N * Ny, N3 = this.N3 = N2 * Nz, i;
    this.Ly = Ny * h; this.Lz = Nz * h;   /* lati del dominio: L (lungo x), Ly, Lz */
    this.rho = cfg.rho; this.mu = cfg.mu; this.dt = cfg.dt; this.t = 0; this.n = 0;
    this.filt = cfg.filter || 0; this.filtP = cfg.filterP || 6;
    this.kc = cfg.kc != null ? cfg.kc : 1;   /* fattore di riduzione della rigidezza passiva in compressione (λ < r0) */
    this.kernelName = cfg.kernel || 'p4'; this.K = KERNELS[this.kernelName]; this.dfib = !!cfg.dfib;
    this.fft = FFT3(N, Ny, Nz);
    var F = function () { return new Float64Array(N3); }, F3 = function () { return [F(), F(), F()]; };
    this.u = F3(); this.v = F3(); this.f = F3(); this.a = F3(); this.p = F(); this.pValid = false;
    this.Wr = F3(); this.Wi = F3(); this.Fr = F3(); this.Fi = F3(); this.pr = F(); this.pi = F(); this.zr = F(); this.zi = F();
    if (this.dfib) { this.c = F3(); this.A = F3(); this.g = F3(); this.Cr = F3(); this.Ci = F3(); this.Sr = F3(); this.Si = F3(); }
    this.u0 = [0, 0, 0]; this.hasForce = false;
    this.ip = new Int32Array(N); this.im = new Int32Array(N); this.neg = new Int32Array(N);
    for (i = 0; i < N; i++) { this.ip[i] = (i + 1) % N; this.im[i] = (i + N - 1) % N; this.neg[i] = (N - i) % N; }
    /* simboli di Fourier: D_j -> i*d[m_j], L -> lp[m1]+lpy[m2]+lpz[m3] */
    this.d = new Float64Array(N); this.lp = new Float64Array(N);
    for (i = 0; i < N; i++) { var th = 2 * Math.PI * i / N; this.d[i] = Math.sin(th) / h; this.lp[i] = (2 * Math.cos(th) - 2) / (h * h); }
    this.d[0] = 0; this.d[N / 2] = 0;
    /* le stesse tabelle per gli assi y e z, che possono avere un numero diverso di nodi */
    this.ipy = new Int32Array(Ny); this.imy = new Int32Array(Ny); this.negy = new Int32Array(Ny); this.dy = new Float64Array(Ny); this.lpy = new Float64Array(Ny); this.fsy = new Float64Array(Ny);
    for (i = 0; i < Ny; i++) { this.ipy[i] = (i + 1) % Ny; this.imy[i] = (i + Ny - 1) % Ny; this.negy[i] = (Ny - i) % Ny; var thy = 2 * Math.PI * i / Ny; this.dy[i] = Math.sin(thy) / h; this.lpy[i] = (2 * Math.cos(thy) - 2) / (h * h); this.fsy[i] = Math.pow(Math.pow(Math.sin(Math.PI * i / Ny), 2), this.filtP); }
    this.dy[0] = 0; this.dy[Ny / 2] = 0;
    this.ipz = new Int32Array(Nz); this.imz = new Int32Array(Nz); this.negz = new Int32Array(Nz); this.dz = new Float64Array(Nz); this.lpz = new Float64Array(Nz); this.fsz = new Float64Array(Nz);
    for (i = 0; i < Nz; i++) { this.ipz[i] = (i + 1) % Nz; this.imz[i] = (i + Nz - 1) % Nz; this.negz[i] = (Nz - i) % Nz; var thz = 2 * Math.PI * i / Nz; this.dz[i] = Math.sin(thz) / h; this.lpz[i] = (2 * Math.cos(thz) - 2) / (h * h); this.fsz[i] = Math.pow(Math.pow(Math.sin(Math.PI * i / Nz), 2), this.filtP); }
    this.dz[0] = 0; this.dz[Nz / 2] = 0;
    /* filtro spettrale opzionale dei modi di griglia: sigma = exp(-filt*dt*Σ s_j^p), s = sin²(θ/2) */
    this.fs = new Float64Array(N); for (i = 0; i < N; i++) this.fs[i] = Math.pow(Math.pow(Math.sin(Math.PI * i / N), 2), this.filtP);
    /* struttura */
    this.st = st; var M = this.M = st.x.length;
    this.X = new Float64Array(3 * M); this.Xh = new Float64Array(3 * M); this.U = new Float64Array(3 * M); this.G = new Float64Array(3 * M);
    for (i = 0; i < M; i++) { this.X[3 * i] = st.x[i]; this.X[3 * i + 1] = st.y[i]; this.X[3 * i + 2] = st.z[i]; }
    var P = 6; this.wx = new Float64Array(M * P); this.wy = new Float64Array(M * P); this.wz = new Float64Array(M * P);
    this.dwx = new Float64Array(M * P); this.dwy = new Float64Array(M * P); this.dwz = new Float64Array(M * P);
    this.i0 = new Int32Array(M); this.j0 = new Int32Array(M); this.k0 = new Int32Array(M);
    this._ix = new Int32Array(P); this._jy = new Int32Array(P); this._W = new Float64Array(P); this._dW = new Float64Array(P);
    this.loadElements(); this.slipSetup();
    /* sorgenti e pozzi */
    this.src = sources || []; var ns = this.src.length;
    this.Q = new Float64Array(ns); this.Vsrc = new Float64Array(ns); this.Psrc = new Float64Array(ns); this._P0 = new Float64Array(ns); this.open = new Uint8Array(ns).fill(1);
    this.Qext = 0; if (ns) this.setupSources();
    this.umax = 0; this.blown = false; this.iaCache = {};
  }

  /* copia gli elementi della struttura in vettori tipizzati (da richiamare se i parametri cambiano) */
  Solver.prototype.loadElements = function () {
    var st = this.st, ns = st.seg.length, nf = st.fib.length, nt = st.teth.length, k, s;
    this.sI = new Int32Array(2 * ns); this.sP = new Float64Array(5 * ns); this.sG = new Int32Array(ns); this.sTon = new Uint8Array(ns);
    for (k = 0; k < ns; k++) { s = st.seg[k]; this.sI[2 * k] = s.i; this.sI[2 * k + 1] = s.j; this.sP[5 * k] = s.L0; this.sP[5 * k + 1] = s.Ep; this.sP[5 * k + 2] = s.r0; this.sP[5 * k + 3] = s.Ea; this.sP[5 * k + 4] = s.la; this.sG[k] = s.g; this.sTon[k] = s.tonly ? 1 : 0; }
    this.fI = new Int32Array(3 * nf); this.fC = new Float64Array(3 * nf); this.fP = new Float64Array(5 * nf); this.fG = new Int32Array(nf);
    for (k = 0; k < nf; k++) { s = st.fib[k]; this.fI[3 * k] = s.i; this.fI[3 * k + 1] = s.j; this.fI[3 * k + 2] = s.k; this.fC[3 * k] = s.c0; this.fC[3 * k + 1] = s.c1; this.fC[3 * k + 2] = s.c2; this.fP[5 * k] = s.A0; this.fP[5 * k + 1] = s.Ep; this.fP[5 * k + 2] = s.r0; this.fP[5 * k + 3] = s.Ea; this.fP[5 * k + 4] = s.la; this.fG[k] = s.g; }
    this.tI = new Int32Array(nt); this.tP = new Float64Array(4 * nt);
    for (k = 0; k < nt; k++) { s = st.teth[k]; this.tI[k] = s.i; this.tP[4 * k] = s.zx; this.tP[4 * k + 1] = s.zy; this.tP[4 * k + 2] = s.zz; this.tP[4 * k + 3] = s.k; }
    var ng = (st.guide || []).length; this.gI = new Int32Array(ng); this.gV = new Int32Array(ng); this.gP = new Float64Array(7 * ng);
    for (k = 0; k < ng; k++) { s = st.guide[k]; this.gI[k] = s.i; this.gV[k] = s.v; this.gP[7 * k] = s.k; this.gP[7 * k + 1] = s.c[0]; this.gP[7 * k + 2] = s.c[1]; this.gP[7 * k + 3] = s.c[2]; this.gP[7 * k + 4] = s.d[0]; this.gP[7 * k + 5] = s.d[1]; this.gP[7 * k + 6] = s.d[2]; }
    var nn = (st.tens || []).length; this.nI = new Int32Array(3 * nn); this.nG = new Float64Array(nn);
    for (k = 0; k < nn; k++) { s = st.tens[k]; this.nI[3 * k] = s.i; this.nI[3 * k + 1] = s.j; this.nI[3 * k + 2] = s.k; this.nG[k] = s.g; }
    if (!this.fLam || this.fLam.length !== nf) { this.fLam = new Float64Array(nf); this.fT = new Float64Array(nf); this.sLam = new Float64Array(ns); this.sT = new Float64Array(ns); }
  };

  /* ---- superfici impermeabili con scorrimento ----
     Con la condizione di aderenza la delta regolarizzata azzera la velocità del fluido per circa due passi di
     griglia attorno a ogni parete: un orifizio largo pochi nodi ne esce strozzato. Dove lo strato limite reale è
     molto più sottile del passo di griglia (pareti rigide e lembi delle valvole, a numeri di Reynolds delle migliaia)
     si impone allora la sola condizione cinematica u·n = V·n: il punto si muove con la componente normale della
     velocità interpolata e cede al fluido la sola componente normale della forza. Sui lembi la parte tangenziale
     della forza elastica non agisce sul fluido: fa scorrere il punto nella superficie con una legge di rilassamento
     (velocità = mobilità × forza tangenziale), così il tessuto resta in equilibrio nel proprio piano.             */
  Solver.prototype.slipSetup = function () {
    var st = this.st, M = this.M, k, q, any = false;
    this.slFlag = new Uint8Array(M); this.slN = new Float64Array(3 * M); this.slFt = new Float64Array(3 * M); this.slMob = new Float64Array(M);
    var kn = new Float64Array(M), tris = [];
    (st.slipSurf || []).forEach(function (sf) { for (q = 0; q < sf.tri.length; q++) { tris.push(sf.tri[q]); this.slFlag[sf.tri[q]] = 2; this.slMob[sf.tri[q]] = sf.mob; } }, this);
    var fixed = new Uint8Array(M); for (k = 0; k < st.teth.length; k++) fixed[st.teth[k].i] = 1;   /* i punti cuciti a un vincolo non scorrono nel piano */
    (st.slipFix || []).forEach(function (f) { this.slFlag[f.i] = 1; this.slN[3 * f.i] = f.n[0]; this.slN[3 * f.i + 1] = f.n[1]; this.slN[3 * f.i + 2] = f.n[2]; }, this);
    for (k = 0; k < st.seg.length; k++) { q = st.seg[k].Ep / st.seg[k].L0; kn[st.seg[k].i] += q; kn[st.seg[k].j] += q; }
    for (k = 0; k < (st.guide || []).length; k++) kn[st.guide[k].i] += st.guide[k].k;
    for (k = 0; k < M; k++) { if (this.slFlag[k]) any = true; this.slMob[k] = this.slFlag[k] === 2 && kn[k] > 0 && !fixed[k] ? this.slMob[k] / (kn[k] * this.dt) : 0; }
    this.slTri = new Int32Array(tris); this.slAny = any;
    this.hatFlag = null; for (k in (st.hat || {})) { if (!this.hatFlag) this.hatFlag = new Uint8Array(M); this.hatFlag[+k] = st.hat[k]; }
    /* i punti con delta lineare usano interpolazione e distribuzione convenzionali anche quando il resto della struttura
       usa quelle a divergenza nulla (che per loro, pareti ferme, non servono e con la delta lineare sono instabili):
       la loro forza si accumula a parte e si somma tale e quale al termine noto */
    this.cvFlag = this.dfib && this.hatFlag ? this.hatFlag : null; this.hasForceC = false;
    if (this.cvFlag) { var N3 = this.N3, F = function () { return new Float64Array(N3); }; this.fc = [F(), F(), F()]; this.FCr = [F(), F(), F()]; this.FCi = [F(), F(), F()]; }
  };
  /* normali ai vertici delle membrane con scorrimento, nella configurazione X */
  Solver.prototype.slipNormals = function (X) {
    var T = this.slTri, N = this.slN, F = this.slFlag, M = this.M, k, a, b, c, ux, uy, uz, vx, vy, vz, nx, ny, nz, l;
    if (!T.length) return;
    for (k = 0; k < M; k++) if (F[k] === 2) { N[3 * k] = 0; N[3 * k + 1] = 0; N[3 * k + 2] = 0; }
    for (k = 0; k < T.length; k += 3) {
      a = 3 * T[k]; b = 3 * T[k + 1]; c = 3 * T[k + 2];
      ux = X[b] - X[a]; uy = X[b + 1] - X[a + 1]; uz = X[b + 2] - X[a + 2]; vx = X[c] - X[a]; vy = X[c + 1] - X[a + 1]; vz = X[c + 2] - X[a + 2];
      nx = uy * vz - uz * vy; ny = uz * vx - ux * vz; nz = ux * vy - uy * vx;
      if (F[T[k]] === 2) { N[a] += nx; N[a + 1] += ny; N[a + 2] += nz; } if (F[T[k + 1]] === 2) { N[b] += nx; N[b + 1] += ny; N[b + 2] += nz; } if (F[T[k + 2]] === 2) { N[c] += nx; N[c + 1] += ny; N[c + 2] += nz; }
    }
    for (k = 0; k < M; k++) if (F[k] === 2) { l = Math.sqrt(N[3 * k] * N[3 * k] + N[3 * k + 1] * N[3 * k + 1] + N[3 * k + 2] * N[3 * k + 2]); if (l > 1e-300) { N[3 * k] /= l; N[3 * k + 1] /= l; N[3 * k + 2] /= l; } }
  };
  /* velocità dei punti con scorrimento: componente normale di quella interpolata, più lo scorrimento tangenziale */
  Solver.prototype.slipVelocity = function (U) {
    var N = this.slN, F = this.slFlag, Ft = this.slFt, mob = this.slMob, M = this.M, k, o, un;
    for (k = 0; k < M; k++) { if (!F[k]) continue; o = 3 * k; un = U[o] * N[o] + U[o + 1] * N[o + 1] + U[o + 2] * N[o + 2]; U[o] = un * N[o] + mob[k] * Ft[o]; U[o + 1] = un * N[o + 1] + mob[k] * Ft[o + 1]; U[o + 2] = un * N[o + 2] + mob[k] * Ft[o + 2]; }
  };
  /* forza dei punti con scorrimento: al fluido va la parte normale, quella tangenziale resta per lo scorrimento */
  Solver.prototype.slipForce = function () {
    var N = this.slN, F = this.slFlag, Ft = this.slFt, G = this.G, M = this.M, k, o, gn;
    for (k = 0; k < M; k++) { if (!F[k]) continue; o = 3 * k; gn = G[o] * N[o] + G[o + 1] * N[o + 1] + G[o + 2] * N[o + 2]; Ft[o] = G[o] - gn * N[o]; Ft[o + 1] = G[o + 1] - gn * N[o + 1]; Ft[o + 2] = G[o + 2] - gn * N[o + 2]; G[o] = gn * N[o]; G[o + 1] = gn * N[o + 1]; G[o + 2] = gn * N[o + 2]; }
  };

  /* pesi di interpolazione nei punti X (terne x,y,z) */
  Solver.prototype.weights = function (X) {
    var K = this.K, P = K.P, off = K.off, ih = 1 / this.h, M = this.M, W = this._W, dW = this._dW, m, a, s, fl, o;
    var wx = this.wx, wy = this.wy, wz = this.wz, dwx = this.dwx, dwy = this.dwy, dwz = this.dwz;
    var hat = this.hatFlag, a0 = -off, r, hm;
    for (m = 0; m < M; m++) {
      o = m * 6; hm = hat ? hat[m] : 0;
      /* delta lineare (funzione «a tetto», due nodi) nelle direzioni indicate dalla maschera hm (1 = x, 2 = y, 4 = z):
         serve alle piastre rigide, che così non allargano il proprio ingombro nel loro piano e non strozzano gli orifizi;
         lungo la normale resta la delta regolare, da cui dipende la stabilità del richiamo elastico */
      s = X[3 * m] * ih; fl = Math.floor(s); this.i0[m] = fl + off;
      if (hm & 1) { r = s - fl; for (a = 0; a < P; a++) { wx[o + a] = 0; dwx[o + a] = 0; } wx[o + a0] = 1 - r; wx[o + a0 + 1] = r; dwx[o + a0] = -1; dwx[o + a0 + 1] = 1; }
      else { K.w(s - fl, W, dW); for (a = 0; a < P; a++) { wx[o + a] = W[a]; dwx[o + a] = dW[a]; } }
      s = X[3 * m + 1] * ih; fl = Math.floor(s); this.j0[m] = fl + off;
      if (hm & 2) { r = s - fl; for (a = 0; a < P; a++) { wy[o + a] = 0; dwy[o + a] = 0; } wy[o + a0] = 1 - r; wy[o + a0 + 1] = r; dwy[o + a0] = -1; dwy[o + a0 + 1] = 1; }
      else { K.w(s - fl, W, dW); for (a = 0; a < P; a++) { wy[o + a] = W[a]; dwy[o + a] = dW[a]; } }
      s = X[3 * m + 2] * ih; fl = Math.floor(s); this.k0[m] = fl + off;
      if (hm & 4) { r = s - fl; for (a = 0; a < P; a++) { wz[o + a] = 0; dwz[o + a] = 0; } wz[o + a0] = 1 - r; wz[o + a0 + 1] = r; dwz[o + a0] = -1; dwz[o + a0 + 1] = 1; }
      else { K.w(s - fl, W, dW); for (a = 0; a < P; a++) { wz[o + a] = W[a]; dwz[o + a] = dW[a]; } }
    }
  };

  /* interpolazione della velocità nei punti; con dfib: U = u0 + rot(𝒜) + parte irrotazionale,
     dove 𝒜(X) = Σ A(x) δ_h(x - X) h³ è il potenziale vettore interpolato                              */
  Solver.prototype.interp = function (q, U) {
    var N = this.N, Nz = this.Nz, N2 = this.N2, P = this.K.P, M = this.M, ih = 1 / this.h, dfib = this.dfib, hasG = dfib && this.src.length > 0;
    var wx = this.wx, wy = this.wy, wz = this.wz, dwx = this.dwx, dwy = this.dwy, dwz = this.dwz, i0 = this.i0, j0 = this.j0, k0 = this.k0, ix = this._ix, jy = this._jy;
    var q1 = q[0], q2 = q[1], q3 = q[2], A1, A2, A3, g1, g2, g3, m, a, b, c, o, row, idx, s1, s2, s3, e1, e2, e3;
    var wyb, dwyb, wzc, dwzc, wxa, dwxa, t1, t2, t3, t2d, t3d, v;
    if (dfib) { A1 = this.A[0]; A2 = this.A[1]; A3 = this.A[2]; g1 = this.g[0]; g2 = this.g[1]; g3 = this.g[2]; }
    var cv = this.cvFlag, df;
    for (m = 0; m < M; m++) {
      o = m * 6; s1 = 0; s2 = 0; s3 = 0; e1 = 0; e2 = 0; e3 = 0; df = dfib && !(cv && cv[m]);
      for (a = 0; a < P; a++) { ix[a] = wrap(i0[m] + a, N); jy[a] = wrap(j0[m] + a, this.Ny) * N; }
      for (c = 0; c < P; c++) {
        var pl = wrap(k0[m] + c, Nz) * N2; wzc = wz[o + c]; dwzc = dwz[o + c];
        for (b = 0; b < P; b++) {
          row = pl + jy[b]; wyb = wy[o + b];
          if (df) {
            dwyb = dwy[o + b]; t1 = 0; t2 = 0; t3 = 0; t2d = 0; t3d = 0;
            for (a = 0; a < P; a++) { idx = row + ix[a]; wxa = wx[o + a]; dwxa = dwx[o + a]; t1 += A1[idx] * wxa; v = A2[idx]; t2 += v * wxa; t2d += v * dwxa; v = A3[idx]; t3 += v * wxa; t3d += v * dwxa; }
            s1 += t3 * dwyb * wzc - t2 * wyb * dwzc;
            s2 += t1 * wyb * dwzc - t3d * wyb * wzc;
            s3 += t2d * wyb * wzc - t1 * dwyb * wzc;
            if (hasG) { t1 = 0; t2 = 0; t3 = 0; for (a = 0; a < P; a++) { idx = row + ix[a]; wxa = wx[o + a]; t1 += g1[idx] * wxa; t2 += g2[idx] * wxa; t3 += g3[idx] * wxa; } v = wyb * wzc; e1 += t1 * v; e2 += t2 * v; e3 += t3 * v; }
          } else {
            t1 = 0; t2 = 0; t3 = 0; for (a = 0; a < P; a++) { idx = row + ix[a]; wxa = wx[o + a]; t1 += q1[idx] * wxa; t2 += q2[idx] * wxa; t3 += q3[idx] * wxa; }
            v = wyb * wzc; s1 += t1 * v; s2 += t2 * v; s3 += t3 * v;
          }
        }
      }
      if (df) { U[3 * m] = s1 * ih + e1 + this.u0[0]; U[3 * m + 1] = s2 * ih + e2 + this.u0[1]; U[3 * m + 2] = s3 * ih + e3 + this.u0[2]; }
      else { U[3 * m] = s1; U[3 * m + 1] = s2; U[3 * m + 2] = s3; }
    }
  };

  /* forze elastiche nei punti X al tempo t */
  Solver.prototype.forces = function (X, t) {
    var st = this.st, G = this.G, gr = st.groups, ng = gr.length, k, i, j, l, dx, dy, dz, len, lam, T, e, o, kc = this.kc;
    var gain = this._gain || (this._gain = new Float64Array(ng)), act = this._act || (this._act = new Float64Array(ng));
    for (k = 0; k < ng; k++) { gain[k] = gr[k].gain ? gr[k].gain(t) : 1; act[k] = gr[k].act ? gr[k].act(t) : 0; }
    G.fill(0);
    var sI = this.sI, sP = this.sP, sG = this.sG, sTon = this.sTon, ns = sG.length;
    for (k = 0; k < ns; k++) {
      i = 3 * sI[2 * k]; j = 3 * sI[2 * k + 1]; o = 5 * k;
      dx = X[j] - X[i]; dy = X[j + 1] - X[i + 1]; dz = X[j + 2] - X[i + 2]; len = Math.sqrt(dx * dx + dy * dy + dz * dz); lam = len / sP[o];
      T = sP[o + 1] * gain[sG[k]] * (lam - sP[o + 2]); if (T < 0) T *= kc; if (sP[o + 3] !== 0) { e = lam - sP[o + 4]; if (e > 0) T += sP[o + 3] * act[sG[k]] * e; }
      if (sTon[k] && T < 0) T = 0;
      this.sT[k] = T; this.sLam[k] = lam;
      if (len > 1e-14) { T /= len; dx *= T; dy *= T; dz *= T; G[i] += dx; G[i + 1] += dy; G[i + 2] += dz; G[j] -= dx; G[j + 1] -= dy; G[j + 2] -= dz; }
    }
    var fI = this.fI, fC = this.fC, fP = this.fP, fG = this.fG, nf = fG.length, c0, c1, c2, vx, vy, vz;
    for (k = 0; k < nf; k++) {
      i = 3 * fI[3 * k]; j = 3 * fI[3 * k + 1]; l = 3 * fI[3 * k + 2]; o = 5 * k; c0 = fC[3 * k]; c1 = fC[3 * k + 1]; c2 = fC[3 * k + 2];
      vx = c0 * X[i] + c1 * X[j] + c2 * X[l]; vy = c0 * X[i + 1] + c1 * X[j + 1] + c2 * X[l + 1]; vz = c0 * X[i + 2] + c1 * X[j + 2] + c2 * X[l + 2];
      lam = Math.sqrt(vx * vx + vy * vy + vz * vz);
      T = fP[o + 1] * gain[fG[k]] * (lam - fP[o + 2]); if (T < 0) T *= kc; if (fP[o + 3] !== 0) { e = lam - fP[o + 4]; if (e > 0) T += fP[o + 3] * act[fG[k]] * e; }
      this.fT[k] = T; this.fLam[k] = lam;
      if (lam > 1e-14) { T *= -fP[o] / lam; vx *= T; vy *= T; vz *= T; G[i] += c0 * vx; G[i + 1] += c0 * vy; G[i + 2] += c0 * vz; G[j] += c1 * vx; G[j + 1] += c1 * vy; G[j + 2] += c1 * vz; G[l] += c2 * vx; G[l + 1] += c2 * vy; G[l + 2] += c2 * vz; }
    }
    var tI = this.tI, tP = this.tP, nt = tI.length;
    for (k = 0; k < nt; k++) { i = 3 * tI[k]; o = 4 * k; T = tP[o + 3]; G[i] -= T * (X[i] - tP[o]); G[i + 1] -= T * (X[i + 1] - tP[o + 1]); G[i + 2] -= T * (X[i + 2] - tP[o + 2]); }
    /* punti guidati: richiamo verso il bersaglio mobile della valvola */
    var gI = this.gI, gP = this.gP, gV = this.gV, ngd = gI.length, vl = st.valves, zt;
    for (k = 0; k < ngd; k++) { i = 3 * gI[k]; o = 7 * k; T = gP[o]; zt = vl[gV[k]].zeta; G[i] -= T * (X[i] - gP[o + 1] - zt * gP[o + 4]); G[i + 1] -= T * (X[i + 1] - gP[o + 2] - zt * gP[o + 5]); G[i + 2] -= T * (X[i + 2] - gP[o + 3] - zt * gP[o + 6]); }
    /* tensione superficiale: per il triangolo (i,j,l) con normale n, F_i = -(γ/2) n × (X_l - X_j), e cicliche */
    var nI = this.nI, nG = this.nG, nn = nG.length, ax, ay, az, bx, by, bz, nx, ny, nz, n2, q;
    for (k = 0; k < nn; k++) {
      i = 3 * nI[3 * k]; j = 3 * nI[3 * k + 1]; l = 3 * nI[3 * k + 2];
      ax = X[j] - X[i]; ay = X[j + 1] - X[i + 1]; az = X[j + 2] - X[i + 2]; bx = X[l] - X[i]; by = X[l + 1] - X[i + 1]; bz = X[l + 2] - X[i + 2];
      nx = ay * bz - az * by; ny = az * bx - ax * bz; nz = ax * by - ay * bx; n2 = Math.sqrt(nx * nx + ny * ny + nz * nz); if (!(n2 > 1e-300)) continue;
      q = -0.5 * nG[k] / n2; nx *= q; ny *= q; nz *= q;
      dx = bx - ax; dy = by - ay; dz = bz - az;                       /* lato opposto a i: X_l - X_j */
      G[i] += ny * dz - nz * dy; G[i + 1] += nz * dx - nx * dz; G[i + 2] += nx * dy - ny * dx;
      G[j] += -(ny * bz - nz * by); G[j + 1] += -(nz * bx - nx * bz); G[j + 2] += -(nx * by - ny * bx);   /* lato opposto a j: X_i - X_l = -b */
      G[l] += ny * az - nz * ay; G[l + 1] += nz * ax - nx * az; G[l + 2] += nx * ay - ny * ax;            /* lato opposto a l: X_j - X_i = a */
    }
  };

  /* distribuzione delle forze sulla griglia; con dfib accumula anche c = Σ G × grad_X δ_h */
  Solver.prototype.spread = function () {
    var N = this.N, Nz = this.Nz, N2 = this.N2, P = this.K.P, M = this.M, ih = 1 / this.h, ih3 = ih * ih * ih, ih4 = ih3 * ih, dfib = this.dfib, G = this.G;
    var f1 = this.f[0], f2 = this.f[1], f3 = this.f[2], c1, c2, c3, m, a, b, c, o, row, idx, w, G1, G2, G3, H1, H2, H3;
    var wx = this.wx, wy = this.wy, wz = this.wz, dwx = this.dwx, dwy = this.dwy, dwz = this.dwz, i0 = this.i0, j0 = this.j0, k0 = this.k0, ix = this._ix, jy = this._jy;
    var wyb, dwyb, wzc, dwzc, wxa, D1, D2, D3, yz, any = false;
    f1.fill(0); f2.fill(0); f3.fill(0);
    if (dfib) { c1 = this.c[0]; c2 = this.c[1]; c3 = this.c[2]; c1.fill(0); c2.fill(0); c3.fill(0); }
    var cv = this.cvFlag, anyC = false, q1, q2, q3, df; if (cv) { q1 = this.fc[0]; q2 = this.fc[1]; q3 = this.fc[2]; q1.fill(0); q2.fill(0); q3.fill(0); }
    for (m = 0; m < M; m++) {
      G1 = G[3 * m]; G2 = G[3 * m + 1]; G3 = G[3 * m + 2]; if (G1 === 0 && G2 === 0 && G3 === 0) continue;
      if (cv && cv[m]) {
        anyC = true; G1 *= ih3; G2 *= ih3; G3 *= ih3; o = m * 6;
        for (a = 0; a < P; a++) { ix[a] = wrap(i0[m] + a, N); jy[a] = wrap(j0[m] + a, this.Ny) * N; }
        for (c = 0; c < P; c++) { wzc = wz[o + c]; if (wzc === 0) continue; var plc = wrap(k0[m] + c, Nz) * N2; for (b = 0; b < P; b++) { yz = wy[o + b] * wzc; if (yz === 0) continue; row = plc + jy[b]; for (a = 0; a < P; a++) { idx = row + ix[a]; w = wx[o + a] * yz; q1[idx] += G1 * w; q2[idx] += G2 * w; q3[idx] += G3 * w; } } }
        continue;
      }
      any = true;
      H1 = G1 * ih4; H2 = G2 * ih4; H3 = G3 * ih4; G1 *= ih3; G2 *= ih3; G3 *= ih3; o = m * 6;
      for (a = 0; a < P; a++) { ix[a] = wrap(i0[m] + a, N); jy[a] = wrap(j0[m] + a, this.Ny) * N; }
      for (c = 0; c < P; c++) {
        var pl = wrap(k0[m] + c, Nz) * N2; wzc = wz[o + c]; dwzc = dwz[o + c];
        for (b = 0; b < P; b++) {
          row = pl + jy[b]; wyb = wy[o + b]; yz = wyb * wzc;
          if (dfib) {
            dwyb = dwy[o + b]; var yd = dwyb * wzc, zd = wyb * dwzc;
            for (a = 0; a < P; a++) {
              idx = row + ix[a]; wxa = wx[o + a]; w = wxa * yz; f1[idx] += G1 * w; f2[idx] += G2 * w; f3[idx] += G3 * w;
              D1 = dwx[o + a] * yz; D2 = wxa * yd; D3 = wxa * zd;
              c1[idx] += H2 * D3 - H3 * D2; c2[idx] += H3 * D1 - H1 * D3; c3[idx] += H1 * D2 - H2 * D1;
            }
          } else for (a = 0; a < P; a++) { idx = row + ix[a]; w = wx[o + a] * yz; f1[idx] += G1 * w; f2[idx] += G2 * w; f3[idx] += G3 * w; }
        }
      }
    }
    this.hasForce = any; this.hasForceC = anyC;
  };

  /* coppia di campi reali -> due trasformate con una sola FFT complessa (a + i b) */
  Solver.prototype.fwdPair = function (a, b, Ar, Ai, Br, Bi) {
    var N = this.N, Ny = this.Ny, Nz = this.Nz, N2 = this.N2, neg = this.neg, negy = this.negy, negz = this.negz, zr = this.zr, zi = this.zi, m1, m2, m3, k, k2, A, B, C, D;
    zr.set(a); if (b) zi.set(b); else zi.fill(0);
    this.fft.f3(zr, zi, -1);
    for (m3 = 0; m3 < Nz; m3++) for (m2 = 0; m2 < Ny; m2++) {
      var r1 = (m3 * Ny + m2) * N, r2 = (negz[m3] * Ny + negy[m2]) * N;
      for (m1 = 0; m1 < N; m1++) {
        k = r1 + m1; k2 = r2 + neg[m1]; A = zr[k]; B = zi[k]; C = zr[k2]; D = zi[k2];
        Ar[k] = 0.5 * (A + C); Ai[k] = 0.5 * (B - D);
        if (Br) { Br[k] = 0.5 * (B + D); Bi[k] = -0.5 * (A - C); }
      }
    }
  };
  /* due campi reali da una sola antitrasformata */
  Solver.prototype.invPair = function (Ar, Ai, Br, Bi, oa, ob) {
    var N3 = this.N3, zr = this.zr, zi = this.zi, k, inv = 1 / N3;
    if (Br) for (k = 0; k < N3; k++) { zr[k] = Ar[k] - Bi[k]; zi[k] = Ai[k] + Br[k]; }
    else { zr.set(Ar); zi.set(Ai); }
    this.fft.f3(zr, zi, 1);
    for (k = 0; k < N3; k++) oa[k] = zr[k] * inv;
    if (ob) for (k = 0; k < N3; k++) ob[k] = zi[k] * inv;
  };

  /* correzione a divergenza nulla della forza, in Fourier: C = i d × (ĉ - i d × f̂)/|d|²,
     cioè f = f_IB - P f_IB + f_df: la parte solenoidale è quella aggiunta dell'interpolazione,
     la parte di gradiente resta quella convenzionale, così la pressione conserva il salto corretto */
  Solver.prototype.dfCorrection = function () {
    var N = this.N, Ny = this.Ny, Nz = this.Nz, d = this.d, dy = this.dy, dz = this.dz, m1, m2, m3, k, d1, d2, d3, dd, x1r, x1i, x2r, x2i, x3r, x3i;
    var F1r = this.Fr[0], F2r = this.Fr[1], F3r = this.Fr[2], F1i = this.Fi[0], F2i = this.Fi[1], F3i = this.Fi[2];
    var C1r = this.Cr[0], C2r = this.Cr[1], C3r = this.Cr[2], C1i = this.Ci[0], C2i = this.Ci[1], C3i = this.Ci[2];
    for (m3 = 0; m3 < Nz; m3++) for (m2 = 0; m2 < Ny; m2++) for (m1 = 0; m1 < N; m1++) {
      k = (m3 * Ny + m2) * N + m1; d1 = d[m1]; d2 = dy[m2]; d3 = dz[m3]; dd = d1 * d1 + d2 * d2 + d3 * d3;
      if (dd === 0) { C1r[k] = C1i[k] = C2r[k] = C2i[k] = C3r[k] = C3i[k] = 0; continue; }
      /* χ = (ĉ - i d × f̂)/dd ;  (i d × f)_1 = i (d2 f3 - d3 f2) */
      x1r = (C1r[k] + (d2 * F3i[k] - d3 * F2i[k])) / dd; x1i = (C1i[k] - (d2 * F3r[k] - d3 * F2r[k])) / dd;
      x2r = (C2r[k] + (d3 * F1i[k] - d1 * F3i[k])) / dd; x2i = (C2i[k] - (d3 * F1r[k] - d1 * F3r[k])) / dd;
      x3r = (C3r[k] + (d1 * F2i[k] - d2 * F1i[k])) / dd; x3i = (C3i[k] - (d1 * F2r[k] - d2 * F1r[k])) / dd;
      C1r[k] = -(d2 * x3i - d3 * x2i); C1i[k] = d2 * x3r - d3 * x2r;
      C2r[k] = -(d3 * x1i - d1 * x3i); C2i[k] = d3 * x1r - d1 * x3r;
      C3r[k] = -(d1 * x2i - d2 * x1i); C3i[k] = d1 * x2r - d2 * x1r;
    }
  };

  /* termine convettivo antisimmetrico: ½(u·D u_i + D·(u u_i)) */
  Solver.prototype.advect = function (q, out) {
    var N = this.N, Nz = this.Nz, N2 = this.N2, ih = 0.25 / this.h, ip = this.ip, im = this.im, ipy = this.ipy, imy = this.imy, Ny = this.Ny, ipz = this.ipz, imz = this.imz, q1 = q[0], q2 = q[1], q3 = q[2], o1 = out[0], o2 = out[1], o3 = out[2];
    var i, j, l, k, e, w, n, s, t, b, u, v, ww;
    for (l = 0; l < Nz; l++) {
      var lt = ipz[l] * N2, lb = imz[l] * N2, lr = l * N2;
      for (j = 0; j < Ny; j++) {
        var jn = ipy[j] * N, js = imy[j] * N, jr = j * N;
        for (i = 0; i < N; i++) {
          k = lr + jr + i; e = lr + jr + ip[i]; w = lr + jr + im[i]; n = lr + jn + i; s = lr + js + i; t = lt + jr + i; b = lb + jr + i;
          u = q1[k]; v = q2[k]; ww = q3[k];
          o1[k] = ih * (u * (q1[e] - q1[w]) + v * (q1[n] - q1[s]) + ww * (q1[t] - q1[b]) + q1[e] * q1[e] - q1[w] * q1[w] + q2[n] * q1[n] - q2[s] * q1[s] + q3[t] * q1[t] - q3[b] * q1[b]);
          o2[k] = ih * (u * (q2[e] - q2[w]) + v * (q2[n] - q2[s]) + ww * (q2[t] - q2[b]) + q1[e] * q2[e] - q1[w] * q2[w] + q2[n] * q2[n] - q2[s] * q2[s] + q3[t] * q2[t] - q3[b] * q2[b]);
          o3[k] = ih * (u * (q3[e] - q3[w]) + v * (q3[n] - q3[s]) + ww * (q3[t] - q3[b]) + q1[e] * q3[e] - q1[w] * q3[w] + q2[n] * q3[n] - q2[s] * q3[s] + q3[t] * q3[t] - q3[b] * q3[b]);
        }
      }
    }
  };

  /* ---- sorgenti e pozzi collegati a serbatoi tramite resistenze idrauliche ----
     ogni sorgente k ha una funzione di forma (somma di delta regolarizzate, integrale 1) alla quale è
     sottratta quella del pozzo esterno, distribuito su due facce del dominio, che compensa la portata netta.
     Una sorgente può essere una «valvola ideale»: diode = +1 lascia passare solo portate entranti,
     diode = -1 solo uscenti; Rback (se finita) è la resistenza al flusso inverso (insufficienza).        */
  Solver.prototype.setupSources = function () {
    var N = this.N, Ny = this.Ny, Nz = this.Nz, N2 = this.N2, N3 = this.N3, h = this.h, L = this.L, k, m, i, j, l;
    /* w, se assegnata e maggiore di h, è la lunghezza di regolarizzazione della sorgente: la funzione di forma è la
       delta a quattro punti di larghezza fisica w campionata sui nodi, quindi non cambia raffinando la griglia.
       Senza w (o con w = h) la larghezza è quella della griglia, come per i marcatori. */
    function shape(pts, w) {
      var f = new Float64Array(N3), W = new Float64Array(4), dW = new Float64Array(4), V = new Float64Array(4), Z = new Float64Array(4), q, a, b, c, sc = 1 / (h * h * h * pts.length);
      if (w > h * (1 + 1e-9)) {
        var R = Math.ceil(2 * w / h) + 1, n1 = 2 * R + 1, wx = new Float64Array(n1), wy = new Float64Array(n1), wz = new Float64Array(n1), tot = 0, m0;
        for (q = 0; q < pts.length; q++) {
          var ix = Math.round(pts[q][0] / h), iy = Math.round(pts[q][1] / h), iz = Math.round(pts[q][2] / h);
          for (a = 0; a < n1; a++) { wx[a] = phi4(((ix + a - R) * h - pts[q][0]) / w); wy[a] = phi4(((iy + a - R) * h - pts[q][1]) / w); wz[a] = phi4(((iz + a - R) * h - pts[q][2]) / w); }
          for (c = 0; c < n1; c++) { if (!wz[c]) continue; for (b = 0; b < n1; b++) { if (!wy[b]) continue; var row = (wrap(iz + c - R, Nz) * Ny + wrap(iy + b - R, Ny)) * N, wyz = wy[b] * wz[c]; for (a = 0; a < n1; a++) if (wx[a]) f[row + wrap(ix + a - R, N)] += wx[a] * wyz; } }
        }
        for (m0 = 0; m0 < N3; m0++) tot += f[m0]; tot *= h * h * h; for (m0 = 0; m0 < N3; m0++) f[m0] /= tot;
        return f;
      }
      for (q = 0; q < pts.length; q++) {
        var sx = pts[q][0] / h, sy = pts[q][1] / h, sz = pts[q][2] / h, fx = Math.floor(sx), fy = Math.floor(sy), fz = Math.floor(sz);
        KERNELS.p4.w(sx - fx, W, dW); KERNELS.p4.w(sy - fy, V, dW); KERNELS.p4.w(sz - fz, Z, dW);
        for (c = 0; c < 4; c++) for (b = 0; b < 4; b++) for (a = 0; a < 4; a++) f[(wrap(fz - 1 + c, Nz) * Ny + wrap(fy - 1 + b, Ny)) * N + wrap(fx - 1 + a, N)] += W[a] * V[b] * Z[c] * sc;
      }
      return f;
    }
    var ext = []; for (l = 0; l < Nz; l++) { for (j = 0; j < Ny; j++) ext.push([0.5 * h, (j + 0.5) * h, (l + 0.5) * h]); for (j = 0; j < N; j++) ext.push([(j + 0.5) * h, 0.5 * h, (l + 0.5) * h]); }
    this.psiExt = shape(ext);
    var eI = [], eW = []; for (m = 0; m < N3; m++) if (this.psiExt[m] !== 0) { eI.push(m); eW.push(this.psiExt[m] * h * h * h); }
    this.extI = new Int32Array(eI); this.extW = new Float64Array(eW);
    this.chir = []; this.chii = []; this.srcPts = [];
    for (k = 0; k < this.src.length; k++) {
      var s = this.src[k], pts = s.points;
      if (!pts) { pts = []; var rr = s.r, sp = h / 2, x, y, z; for (z = -rr; z <= rr + 1e-9; z += sp) for (y = -rr; y <= rr + 1e-9; y += sp) for (x = -rr; x <= rr + 1e-9; x += sp) if (x * x + y * y + z * z <= rr * rr + 1e-9) pts.push([s.x + x, s.y + y, s.z + z]); }
      var f = shape(pts, s.w), re = new Float64Array(N3), im = new Float64Array(N3);
      for (m = 0; m < N3; m++) f[m] -= this.psiExt[m];
      this.fwdPair(f, null, re, im, null, null); this.chir.push(re); this.chii.push(im); this.srcPts.push(pts);
    }
    this.Mmat = {};
  };
  Solver.prototype.sourceMatrix = function (alpha, beta) {
    var key = alpha + '|' + beta; if (this.Mmat[key]) return this.Mmat[key];
    var N = this.N, Ny = this.Ny, Nz = this.Nz, d = this.d, lp = this.lp, dy = this.dy, lpy = this.lpy, dz = this.dz, lpz = this.lpz, ns = this.src.length, Mm = [], a, b, m1, m2, m3, k, c = this.h * this.h * this.h / this.N3;
    for (a = 0; a < ns; a++) Mm.push(new Float64Array(ns));
    for (m3 = 0; m3 < Nz; m3++) for (m2 = 0; m2 < Ny; m2++) for (m1 = 0; m1 < N; m1++) {
      var dd = d[m1] * d[m1] + dy[m2] * dy[m2] + dz[m3] * dz[m3]; if (dd === 0) continue; k = (m3 * Ny + m2) * N + m1;
      var w = (alpha - beta * (lp[m1] + lpy[m2] + lpz[m3])) / dd * c;
      for (a = 0; a < ns; a++) for (b = 0; b < ns; b++) Mm[a][b] += w * (this.chir[a][k] * this.chir[b][k] + this.chii[a][k] * this.chii[b][k]);
    }
    return (this.Mmat[key] = Mm);
  };
  /* portate delle sorgenti: sistema lineare con vincoli di valvola ideale (insieme attivo) */
  Solver.prototype.solveSources = function (alpha, beta, tSrc) {
    var ns = this.src.length, Mm = this.sourceMatrix(alpha, beta), P0 = this._P0, open = this.open, it, a, s, S, Q = null, Pres = new Float64Array(ns), changed;
    for (a = 0; a < ns; a++) { S = this.src[a]; Pres[a] = typeof S.P === 'function' ? S.P(tSrc) : (S.P || 0); }
    for (it = 0; it < 8; it++) {
      var Am = [], bv = new Float64Array(ns);
      for (a = 0; a < ns; a++) {
        S = this.src[a]; var row = new Float64Array(ns), closed = S.diode && !open[a];
        if (S.Qfix) { row[a] = 1; bv[a] = S.Qfix(tSrc); }
        else if (closed && !(S.Rback < Infinity)) { row[a] = 1; bv[a] = 0; }
        else { for (s = 0; s < ns; s++) row[s] = Mm[a][s]; row[a] += closed ? S.Rback : S.R; bv[a] = Pres[a] - P0[a]; }
        Am.push(row);
      }
      Q = solveLin(Am, bv); changed = false;
      for (a = 0; a < ns; a++) {
        S = this.src[a]; if (!S.diode || S.Qfix) continue;
        if (open[a]) { if (S.diode * Q[a] < 0) { open[a] = 0; changed = true; } }
        else if (S.Rback < Infinity) { if (S.diode * Q[a] > 0) { open[a] = 1; changed = true; } }
        else { var Pa = P0[a]; for (s = 0; s < ns; s++) Pa += Mm[a][s] * Q[s]; if (S.diode * (Pres[a] - Pa) > 0) { open[a] = 1; changed = true; } }
      }
      if (!changed) break;
    }
    this.Qext = 0;
    for (a = 0; a < ns; a++) { this.Q[a] = Q[a]; this.Qext -= Q[a]; this.Psrc[a] = P0[a]; for (s = 0; s < ns; s++) this.Psrc[a] += Mm[a][s] * Q[s]; }
  };

  /* risoluzione di (alpha - beta L) u + D p = w,  D·u = q  in Fourier.
     In ingresso Wr,Wi contengono la trasformata della parte fluida del termine noto; vi si sommano
     la forza convenzionale (Fr,Fi) e la correzione (Cr,Ci). Il risultato va nei tre campi di o.        */
  Solver.prototype.solve = function (alpha, beta, o, tSrc) {
    var N = this.N, Ny = this.Ny, Nz = this.Nz, N3 = this.N3, d = this.d, lp = this.lp, dy = this.dy, lpy = this.lpy, fsy = this.fsy, dz = this.dz, lpz = this.lpz, fsz = this.fsz, dfib = this.dfib, ns = this.src.length, hf = this.hasForce, m1, m2, m3, k, s;
    var W1r = this.Wr[0], W2r = this.Wr[1], W3r = this.Wr[2], W1i = this.Wi[0], W2i = this.Wi[1], W3i = this.Wi[2], pr = this.pr, pi = this.pi;
    var F1r = this.Fr[0], F2r = this.Fr[1], F3r = this.Fr[2], F1i = this.Fi[0], F2i = this.Fi[1], F3i = this.Fi[2], C1r, C2r, C3r, C1i, C2i, C3i;
    if (dfib) { C1r = this.Cr[0]; C2r = this.Cr[1]; C3r = this.Cr[2]; C1i = this.Ci[0]; C2i = this.Ci[1]; C3i = this.Ci[2]; }
    var c = this.h * this.h * this.h / N3, P0 = this._P0, chir = this.chir, chii = this.chii, Qs = this.Q, d1, d2, d3, dd, pR, pI;
    var hc = this.hasForceC, Q1r, Q2r, Q3r, Q1i, Q2i, Q3i; if (hc) { Q1r = this.FCr[0]; Q2r = this.FCr[1]; Q3r = this.FCr[2]; Q1i = this.FCi[0]; Q2i = this.FCi[1]; Q3i = this.FCi[2]; }
    if (ns) P0.fill(0);
    /* primo passaggio: termine noto completo e pressione senza sorgenti */
    for (m3 = 0; m3 < Nz; m3++) for (m2 = 0; m2 < Ny; m2++) for (m1 = 0; m1 < N; m1++) {
      k = (m3 * Ny + m2) * N + m1;
      if (hc) { W1r[k] += Q1r[k]; W1i[k] += Q1i[k]; W2r[k] += Q2r[k]; W2i[k] += Q2i[k]; W3r[k] += Q3r[k]; W3i[k] += Q3i[k]; }
      if (hf) {
        W1r[k] += F1r[k]; W1i[k] += F1i[k]; W2r[k] += F2r[k]; W2i[k] += F2i[k]; W3r[k] += F3r[k]; W3i[k] += F3i[k];
        if (dfib) { W1r[k] += C1r[k]; W1i[k] += C1i[k]; W2r[k] += C2r[k]; W2i[k] += C2i[k]; W3r[k] += C3r[k]; W3i[k] += C3i[k]; }
      }
      d1 = d[m1]; d2 = dy[m2]; d3 = dz[m3]; dd = d1 * d1 + d2 * d2 + d3 * d3; pR = 0; pI = 0;
      if (dd > 0) { pR = (d1 * W1i[k] + d2 * W2i[k] + d3 * W3i[k]) / dd; pI = -(d1 * W1r[k] + d2 * W2r[k] + d3 * W3r[k]) / dd; }  /* p = -i d·w / dd */
      pr[k] = pR; pi[k] = pI;
      for (s = 0; s < ns; s++) P0[s] += c * (pR * chir[s][k] + pI * chii[s][k]);
    }
    if (ns) this.solveSources(alpha, beta, tSrc);
    /* secondo passaggio: velocità e potenziale vettore */
    var key = alpha + '|' + beta, ia = this.iaCache[key];
    if (!ia) {
      ia = this.iaCache[key] = new Float64Array(N3); var fdt = this.filt * (alpha > 1.5 * this.rho / this.dt ? 0.5 : 1) * this.dt, fs = this.fs;
      for (m3 = 0; m3 < Nz; m3++) for (m2 = 0; m2 < Ny; m2++) for (m1 = 0; m1 < N; m1++) ia[(m3 * Ny + m2) * N + m1] = 1 / ((alpha - beta * (lp[m1] + lpy[m2] + lpz[m3])) * (this.filt > 0 ? Math.exp(fdt * (fs[m1] + fsy[m2] + fsz[m3])) : 1));
    }
    var S1r, S2r, S3r, S1i, S2i, S3i; if (dfib) { S1r = this.Sr[0]; S2r = this.Sr[1]; S3r = this.Sr[2]; S1i = this.Si[0]; S2i = this.Si[1]; S3i = this.Si[2]; }
    var iv, u1r, u1i, u2r, u2i, u3r, u3i, fq, id;
    for (m3 = 0; m3 < Nz; m3++) for (m2 = 0; m2 < Ny; m2++) for (m1 = 0; m1 < N; m1++) {
      k = (m3 * Ny + m2) * N + m1; d1 = d[m1]; d2 = dy[m2]; d3 = dz[m3]; dd = d1 * d1 + d2 * d2 + d3 * d3; pR = pr[k]; pI = pi[k]; iv = ia[k];
      if (ns && dd > 0) { fq = (alpha - beta * (lp[m1] + lpy[m2] + lpz[m3])) / dd; for (s = 0; s < ns; s++) { pR += fq * Qs[s] * chir[s][k]; pI += fq * Qs[s] * chii[s][k]; } pr[k] = pR; pi[k] = pI; }
      /* u_j = (w_j - i d_j p)/a */
      u1r = (W1r[k] + d1 * pI) * iv; u1i = (W1i[k] - d1 * pR) * iv; u2r = (W2r[k] + d2 * pI) * iv; u2i = (W2i[k] - d2 * pR) * iv; u3r = (W3r[k] + d3 * pI) * iv; u3i = (W3i[k] - d3 * pR) * iv;
      W1r[k] = u1r; W1i[k] = u1i; W2r[k] = u2r; W2i[k] = u2i; W3r[k] = u3r; W3i[k] = u3i;
      if (dfib) {
        /* A = i d × u / dd */
        if (dd > 0) {
          id = 1 / dd;
          S1r[k] = -(d2 * u3i - d3 * u2i) * id; S1i[k] = (d2 * u3r - d3 * u2r) * id;
          S2r[k] = -(d3 * u1i - d1 * u3i) * id; S2i[k] = (d3 * u1r - d1 * u3r) * id;
          S3r[k] = -(d1 * u2i - d2 * u1i) * id; S3i[k] = (d1 * u2r - d2 * u1r) * id;
        } else { S1r[k] = S1i[k] = S2r[k] = S2i[k] = S3r[k] = S3i[k] = 0; }
      }
    }
    this.u0[0] = W1r[0] / N3; this.u0[1] = W2r[0] / N3; this.u0[2] = W3r[0] / N3;
    this.invPair(W1r, W1i, W2r, W2i, o[0], o[1]);
    if (dfib) {
      this.invPair(W3r, W3i, S3r, S3i, o[2], this.A[2]);
      this.invPair(S1r, S1i, S2r, S2i, this.A[0], this.A[1]);
      if (ns) this.irrotPart(o);
    } else this.invPair(W3r, W3i, null, null, o[2], null);
    this.pValid = false;
  };
  /* parte del campo non rappresentata dal potenziale vettore: u - u0 - D × A (non nulla solo con sorgenti) */
  Solver.prototype.irrotPart = function (q) {
    var N = this.N, Nz = this.Nz, N2 = this.N2, ih = 1 / (2 * this.h), ip = this.ip, im = this.im, ipy = this.ipy, imy = this.imy, Ny = this.Ny, ipz = this.ipz, imz = this.imz, A1 = this.A[0], A2 = this.A[1], A3 = this.A[2], g1 = this.g[0], g2 = this.g[1], g3 = this.g[2];
    var i, j, l, k, u0 = this.u0;
    for (l = 0; l < Nz; l++) for (j = 0; j < Ny; j++) for (i = 0; i < N; i++) {
      k = (l * Ny + j) * N + i;
      var e = (l * Ny + j) * N + ip[i], w = (l * Ny + j) * N + im[i], n = (l * Ny + ipy[j]) * N + i, s = (l * Ny + imy[j]) * N + i, t = (ipz[l] * Ny + j) * N + i, b = (imz[l] * Ny + j) * N + i;
      g1[k] = q[0][k] - u0[0] - ((A3[n] - A3[s]) - (A2[t] - A2[b])) * ih;
      g2[k] = q[1][k] - u0[1] - ((A1[t] - A1[b]) - (A3[e] - A3[w])) * ih;
      g3[k] = q[2][k] - u0[2] - ((A2[e] - A2[w]) - (A1[n] - A1[s])) * ih;
    }
  };

  /* campo di pressione nello spazio fisico (dall'ultimo sottopasso), riferito al serbatoio esterno */
  Solver.prototype.pressure = function () {
    if (this.pValid) return this.p;
    this.invPair(this.pr, this.pi, null, null, this.p, null); this.pValid = true;
    if (this.extI) { var s = 0, k, p = this.p, I = this.extI, W = this.extW; for (k = 0; k < I.length; k++) s += p[I[k]] * W[k]; for (k = 0; k < this.N3; k++) p[k] -= s; }
    return this.p;
  };
  Solver.prototype.divergence = function (out) {
    var N = this.N, Ny = this.Ny, Nz = this.Nz, ih = 1 / (2 * this.h), ip = this.ip, im = this.im, ipy = this.ipy, imy = this.imy, ipz = this.ipz, imz = this.imz, u = this.u, i, j, l;
    for (l = 0; l < Nz; l++) for (j = 0; j < Ny; j++) for (i = 0; i < N; i++)
      out[(l * Ny + j) * N + i] = ((u[0][(l * Ny + j) * N + ip[i]] - u[0][(l * Ny + j) * N + im[i]]) + (u[1][(l * Ny + ipy[j]) * N + i] - u[1][(l * Ny + imy[j]) * N + i]) + (u[2][(ipz[l] * Ny + j) * N + i] - u[2][(imz[l] * Ny + j) * N + i])) * ih;
    return out;
  };
  /* interpolazione trilineare periodica di un campo di griglia */
  Solver.prototype.sample = function (q, x, y, z) {
    var N = this.N, ih = 1 / this.h, sx = x * ih, sy = y * ih, sz = z * ih, i = Math.floor(sx), j = Math.floor(sy), l = Math.floor(sz), fx = sx - i, fy = sy - j, fz = sz - l;
    var Ny = this.Ny; i = wrap(i, N); j = wrap(j, Ny); l = wrap(l, this.Nz); var i1 = this.ip[i], j1 = this.ipy[j], l1 = this.ipz[l], a = (l * Ny + j) * N, b = (l * Ny + j1) * N, c = (l1 * Ny + j) * N, d = (l1 * Ny + j1) * N;
    return (1 - fz) * ((1 - fy) * ((1 - fx) * q[a + i] + fx * q[a + i1]) + fy * ((1 - fx) * q[b + i] + fx * q[b + i1])) + fz * ((1 - fy) * ((1 - fx) * q[c + i] + fx * q[c + i1]) + fy * ((1 - fx) * q[d + i] + fx * q[d + i1]));
  };

  /* un passo temporale completo */
  Solver.prototype.step = function () {
    var N = this.N, N2 = this.N2, N3 = this.N3, dt = this.dt, rho = this.rho, mu = this.mu, M = this.M, X = this.X, Xh = this.Xh, U = this.U, dfib = this.dfib;
    var u = this.u, v = this.v, a = this.a, f = this.f, k, m, c, th = this.t + 0.5 * dt, Wr = this.Wr, Wi = this.Wi, Fr = this.Fr, Fi = this.Fi;
    if (dfib && this.n === 0) { for (c = 0; c < 3; c++) { this.A[c].fill(0); this.g[c].fill(0); } this.u0[0] = this.u0[1] = this.u0[2] = 0; }
    /* --- sottopasso preliminare: punti a metà passo, forze, velocità a metà passo --- */
    if (M) {
      this.weights(X); this.interp(u, U);
      if (this.slAny) { this.slipNormals(X); this.slipVelocity(U); }
      for (m = 0; m < 3 * M; m++) Xh[m] = X[m] + 0.5 * dt * U[m];
      this.forces(Xh, th);
      if (this.slAny) { this.slipNormals(Xh); this.slipForce(); }
      this.weights(Xh); this.spread();
    }
    this.advect(u, a);
    var al = 2 * rho / dt;
    for (c = 0; c < 3; c++) { var uc = u[c], ac = a[c], vc = v[c]; for (k = 0; k < N3; k++) vc[k] = al * uc[k] - rho * ac[k]; }
    this.fwdPair(v[0], v[1], Wr[0], Wi[0], Wr[1], Wi[1]);
    if (this.hasForce) {
      this.fwdPair(v[2], f[0], Wr[2], Wi[2], Fr[0], Fi[0]); this.fwdPair(f[1], f[2], Fr[1], Fi[1], Fr[2], Fi[2]);
      if (dfib) { this.fwdPair(this.c[0], this.c[1], this.Cr[0], this.Ci[0], this.Cr[1], this.Ci[1]); this.fwdPair(this.c[2], null, this.Cr[2], this.Ci[2], null, null); this.dfCorrection(); }
    } else this.fwdPair(v[2], null, Wr[2], Wi[2], null, null);
    if (this.hasForceC) { var fc = this.fc, FCr = this.FCr, FCi = this.FCi; this.fwdPair(fc[0], fc[1], FCr[0], FCi[0], FCr[1], FCi[1]); this.fwdPair(fc[2], null, FCr[2], FCi[2], null, null); }
    this.solve(al, mu, v, th);
    /* volume immesso da ciascuna sorgente: i marcatori avanzano con la velocità di punto medio v, quindi il volume
       che la parete vede entrare nel passo è dt per la portata risolta insieme a v (bilancio esatto, senza quadrature) */
    for (k = 0; k < this.src.length; k++) this.Vsrc[k] += dt * this.Q[k];
    /* --- sottopasso finale: regola del punto medio --- */
    if (M) { this.interp(v, U); if (this.slAny) this.slipVelocity(U); for (m = 0; m < 3 * M; m++) X[m] += dt * U[m]; }
    this.advect(v, a);
    al = rho / dt; var ih2 = 0.5 * mu / (this.h * this.h), ip = this.ip, im = this.im, ipy = this.ipy, imy = this.imy, Ny = this.Ny, ipz = this.ipz, imz = this.imz, Nz = this.Nz, i, j, l;
    for (c = 0; c < 3; c++) {
      var q = u[c], ao = a[c], w = v[c];
      for (l = 0; l < Nz; l++) {
        var lt = ipz[l] * N2, lb = imz[l] * N2, lr = l * N2;
        for (j = 0; j < Ny; j++) {
          var jn = ipy[j] * N, js = imy[j] * N, jr = j * N;
          for (i = 0; i < N; i++) { k = lr + jr + i; w[k] = al * q[k] - rho * ao[k] + ih2 * (q[lr + jr + ip[i]] + q[lr + jr + im[i]] + q[lr + jn + i] + q[lr + js + i] + q[lt + jr + i] + q[lb + jr + i] - 6 * q[k]); }
        }
      }
    }
    this.fwdPair(v[0], v[1], Wr[0], Wi[0], Wr[1], Wi[1]); this.fwdPair(v[2], null, Wr[2], Wi[2], null, null);
    this.solve(al, 0.5 * mu, u, th);
    for (k = 0; k < this.src.length; k++) if (this.src[k].update) this.src[k].update(dt, this.Q[k], this.t + dt);
    this.n++; this.t = this.n * dt;
    if (this.st.valves.length && this.n % 4 === 0) this.updateValves(4 * dt);
    var um = 0, u1 = u[0], u2 = u[1], u3 = u[2], qq; for (k = 0; k < N3; k += 3) { qq = u1[k] * u1[k] + u2[k] * u2[k] + u3[k] * u3[k]; if (qq > um) um = qq; }
    this.umax = Math.sqrt(um); if (!(um < 1e300)) this.blown = true;
  };

  /* ---- valvole a cinematica guidata ----
     Con un passo di griglia di qualche millimetro un lembo libero occupa pochi nodi: se aderisce al fluido strozza
     l'orifizio, se scorre non si richiude. I lembi sono allora superfici immerse impermeabili (con scorrimento) che
     passano dalla forma chiusa a quella aperta secondo il grado di apertura ζ in [0,1], e ζ segue la differenza di
     pressione Δp fra monte e valle letta nel campo calcolato, con la legge di Mynard, Davidson, Penny e Smolich (2012):
        dζ/dt = Kvo (1 - ζ) Δp   se Δp > 0,        dζ/dt = Kvc ζ Δp   se Δp < 0,
     con in più la chiusura immediata quando il flusso attraverso la valvola si inverte.
     La velocità di apertura è limitata a rmax (1/s): 25 1/s vuol dire almeno 40 ms per aprire o chiudere del tutto.   */
  Solver.prototype.updateValves = function (dtv) {
    var V = this.st.valves, p = this.pressure(), k, q, a, b, v, dp, r;
    for (k = 0; k < V.length; k++) {
      v = V[k]; a = 0; b = 0;
      for (q = 0; q < v.up.length; q++) a += this.sample(p, v.up[q][0], v.up[q][1], v.up[q][2]);
      for (q = 0; q < v.dn.length; q++) b += this.sample(p, v.dn[q][0], v.dn[q][1], v.dn[q][2]);
      dp = a / v.up.length - b / v.dn.length; v.dpRaw = dp;
      /* la differenza di pressione è filtrata (costante di tempo tau) per non inseguire le onde che il lembo stesso solleva muovendosi */
      q = dtv / (v.tau || 0.008); if (q > 1) q = 1; v.dp += q * (dp - v.dp); dp = v.dp;
      r = dp > 0 ? v.Kvo * (1 - v.zeta) * dp : v.Kvc * v.zeta * dp; q = v.rmax != null ? v.rmax : 25;
      /* riflusso: se il fluido attraversa la valvola al contrario (velocità media lungo l'asse, nei punti di lettura,
         sotto -vrev) la valvola si chiude alla velocità massima, senza aspettare che si formi un salto di pressione:
         a valvola aperta il riflusso passa quasi senza perdita di carico e la sola legge in Δp chiuderebbe in ritardo */
      if (v.dir && v.zeta > 0) {
        var ua = 0, np = v.up.length + v.dn.length, u = this.u, pt;
        for (a = 0; a < np; a++) { pt = a < v.up.length ? v.up[a] : v.dn[a - v.up.length]; ua += v.dir[0] * this.sample(u[0], pt[0], pt[1], pt[2]) + v.dir[1] * this.sample(u[1], pt[0], pt[1], pt[2]) + v.dir[2] * this.sample(u[2], pt[0], pt[1], pt[2]); }
        v.ua = ua / np; if (v.ua < -(v.vrev != null ? v.vrev : 8)) r = -q;
      }
      if (r > q) r = q; else if (r < -q) r = -q;
      v.zeta = Math.min(1, Math.max(0, v.zeta + dtv * r));
    }
  };

  /* volume racchiuso da una superficie chiusa di triangoli orientati verso l'esterno */
  Solver.prototype.volume = function (tri) {
    var X = this.X, V = 0, k, a, b, c;
    for (k = 0; k < tri.length; k += 3) {
      a = 3 * tri[k]; b = 3 * tri[k + 1]; c = 3 * tri[k + 2];
      V += X[a] * (X[b + 1] * X[c + 2] - X[b + 2] * X[c + 1]) + X[a + 1] * (X[b + 2] * X[c] - X[b] * X[c + 2]) + X[a + 2] * (X[b] * X[c + 1] - X[b + 1] * X[c]);
    }
    return V / 6;
  };

  return { FFT3: FFT3, KERNELS: KERNELS, Structure: Structure, Solver: Solver, phi4: phi4, wrap: wrap };
}
var IB3D = IB3D_FACTORY();
if (typeof module !== 'undefined') module.exports = IB3D;
