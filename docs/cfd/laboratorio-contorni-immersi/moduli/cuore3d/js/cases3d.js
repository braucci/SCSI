/* ============================================================================
   CASI DI CALCOLO 3D
   - ventricolo sinistro idealizzato: parete a strati con fibre a elica, valvole ideali,
     ritorno venoso e carico arterioso a parametri concentrati (Windkessel a tre elementi)
   - casi di validazione: membrana sferica in pressione, membrana ellissoidale in rilassamento
   Unità del modello cardiaco: cm, g, s (pressioni in dyn/cm², mostrate in mmHg).
   Per aggiungere un caso: scrivere una funzione che restituisce l'oggetto descritto in fondo
   al file e registrarla nell'elenco `list`.
   ============================================================================ */
function CASES3D_FACTORY(IB3D) {
  'use strict';
  var MMHG = 1333.22;
  function smooth01(x) { return x <= 0 ? 0 : x >= 1 ? 1 : 0.5 - 0.5 * Math.cos(Math.PI * x); }
  function merge(def, par) { var P = {}, k; for (k in def) P[k] = def[k]; for (k in (par || {})) P[k] = par[k]; return P; }

  /* ---------- geometria: maglie di triangoli ---------- */
  /* icosfera di raggio 1: n suddivisioni dell'icosaedro */
  function icosphere(n) {
    var t = (1 + Math.sqrt(5)) / 2, v = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]];
    var f = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
    function norm(p) { var l = Math.hypot(p[0], p[1], p[2]); return [p[0] / l, p[1] / l, p[2] / l]; }
    v = v.map(norm);
    for (var s = 0; s < n; s++) {
      var cache = {}, nf = [];
      var mid = function (a, b) { var key = a < b ? a + '_' + b : b + '_' + a; if (cache[key] != null) return cache[key]; v.push(norm([(v[a][0] + v[b][0]) / 2, (v[a][1] + v[b][1]) / 2, (v[a][2] + v[b][2]) / 2])); return (cache[key] = v.length - 1); };
      f.forEach(function (q) { var a = mid(q[0], q[1]), b = mid(q[1], q[2]), c = mid(q[2], q[0]); nf.push([q[0], a, c], [q[1], b, a], [q[2], c, b], [a, b, c]); });
      f = nf;
    }
    var tri = []; f.forEach(function (q) { tri.push(q[0], q[1], q[2]); });
    return { v: v, tri: tri };
  }
  /* lati di una maglia con i triangoli adiacenti; per ogni lato: somma delle cotangenti opposte e delle aree */
  function edges(pts, tri) {
    var map = {}, list = [], k, a, b, c;
    function sub(p, q) { return [p[0] - q[0], p[1] - q[1], p[2] - q[2]]; }
    function dot(p, q) { return p[0] * q[0] + p[1] * q[1] + p[2] * q[2]; }
    function cr(p, q) { return [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]]; }
    function add(i, j, o) {
      var key = i < j ? i + '_' + j : j + '_' + i, e = map[key]; if (!e) { e = map[key] = { i: Math.min(i, j), j: Math.max(i, j), cot: 0, area: 0, n: 0 }; list.push(e); }
      var u = sub(pts[i], pts[o]), w = sub(pts[j], pts[o]), x = cr(u, w), ar = Math.hypot(x[0], x[1], x[2]);
      e.cot += dot(u, w) / ar; e.area += 0.5 * ar; e.n++;
    }
    for (k = 0; k < tri.length; k += 3) { a = tri[k]; b = tri[k + 1]; c = tri[k + 2]; add(a, b, c); add(b, c, a); add(c, a, b); }
    return list;
  }
  function meshArea(pts, tri) { var s = 0, k; for (k = 0; k < tri.length; k += 3) { var p = pts[tri[k]], q = pts[tri[k + 1]], r = pts[tri[k + 2]], ax = q[0] - p[0], ay = q[1] - p[1], az = q[2] - p[2], bx = r[0] - p[0], by = r[1] - p[1], bz = r[2] - p[2]; s += 0.5 * Math.hypot(ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx); } return s; }

  /* ---------- casi di validazione (grandezze adimensionali) ----------
     Membrana con energia (κ/2)∫|grad_s X|² dA0 sulla sfera di riferimento di raggio R0: la forza è κ Δ_s X,
     lineare, e si discretizza con molle di lunghezza a riposo nulla pesate con le cotangenti.
     Sulla sfera di raggio R il salto di pressione è 2κR/R0²; all'equilibrio R = R0 vale 2κ/R0.          */
  function membrane(o) {
    var st = new IB3D.Structure(), n = o.sub, ico = icosphere(n), R0 = o.R0, c = o.L / 2, k, g = 0;
    var ref = ico.v.map(function (p) { return [R0 * p[0], R0 * p[1], R0 * p[2]]; });
    if (o.gain) g = st.addGroup('rigidezza periodica', o.gain);
    ico.v.forEach(function (p) { var q = o.shape(p); st.addPoint(c + q[0], c + q[1], c + q[2]); });
    edges(ref, ico.tri).forEach(function (e) { var L0 = Math.hypot(ref[e.i][0] - ref[e.j][0], ref[e.i][1] - ref[e.j][1], ref[e.i][2] - ref[e.j][2]); st.link(e.i, e.j, { L0: L0, Ep: o.kappa * 0.5 * e.cot * L0, r0: 0, g: g }); });
    st.surfaces.push({ name: 'membrana', tri: ico.tri, style: 'membrane', closed: true });
    return { st: st, tri: ico.tri, M: ico.v.length, hs: Math.sqrt(4 * Math.PI * R0 * R0 / ico.v.length * 2 / Math.sqrt(3)) };
  }
  function subFor(N, R0, L, hs) { var h = L / N, target = hs * h, s; for (s = 1; s < 7; s++) { var nv = 10 * Math.pow(4, s) + 2, sp = Math.sqrt(4 * Math.PI * R0 * R0 / nv * 2 / Math.sqrt(3)); if (sp <= target * 1.15) return s; } return 6; }

  function sphere(par) {
    var P = merge({ N: 32, kernel: 'p4', dfib: true, hs: 1, dtScale: 1, filter: false }, par);
    var L = 1, R = 0.25, kappa = 1, mb = membrane({ sub: subFor(P.N, R, L, P.hs), R0: R, L: L, kappa: kappa, shape: function (p) { return [R * p[0], R * p[1], R * p[2]]; } }), V0 = null;
    var dt = P.dtScale * (L / P.N) / 8;
    return {
      id: 'sphere', name: 'Membrana sferica in pressione', group: 'Validazione', units: 'adim', par: P, st: mb.st, sources: [],
      descr: 'Membrana elastica sferica in equilibrio: la soluzione esatta è fluido in quiete con salto di pressione Δp = 2κ/R = 8. Ogni velocità e ogni variazione del volume racchiuso sono errore numerico. È il corrispondente in tre dimensioni della membrana circolare del modulo 2D.',
      cfg: { N: P.N, L: L, rho: 1, mu: 0.1, dt: dt, kernel: P.kernel, dfib: P.dfib, filter: P.filter ? 0.05 / dt : 0 }, tEnd: 1,
      camera: { target: [0.5, 0.5, 0.5], dist: 2.9 }, slice: { axis: 1, pos: 0.5 }, tracers: { inside: function (x, y, z) { return Math.hypot(x - 0.5, y - 0.5, z - 0.5) < 0.86 * R; }, spacing: 0.6 }, vscale: 0.05, pscale: 1, punit: '',
      series: [{ key: 'dV', label: 'Errore relativo di volume |ΔV|/V₀', unit: '', panel: 'l', log: true }, { key: 'umax', label: 'Velocità spuria massima', unit: '', panel: 'u', log: true }, { key: 'dp', label: 'Salto di pressione (esatto: 8)', unit: '', panel: 'p' }],
      panels: { l: 'Errore di volume', u: 'Velocità spuria', p: 'Salto di pressione' },
      measure: function (S) { var V = S.volume(mb.tri); if (V0 === null) V0 = V; var p = S.pressure(); return { dV: Math.abs(V - V0) / V0 + 1e-16, umax: S.umax + 1e-16, dp: S.sample(p, 0.5, 0.5, 0.5) - S.sample(p, 0.03, 0.03, 0.03) }; }
    };
  }
  function ellipsoid(par) {
    var P = merge({ N: 32, kernel: 'p4', dfib: true, hs: 1, dtScale: 1, filter: false }, par);
    var L = 1, a = 0.34, b = 0.20, R = Math.pow(a * b * b, 1 / 3), kappa = 1, V0 = null;
    var mb = membrane({ sub: subFor(P.N, R, L, P.hs), R0: R, L: L, kappa: kappa, shape: function (p) { return [b * p[0], b * p[1], a * p[2]]; } });
    var dt = P.dtScale * (L / P.N) / 8;
    return {
      id: 'ellipsoid', name: 'Membrana ellissoidale in rilassamento', group: 'Validazione', units: 'adim', par: P, st: mb.st, sources: [],
      descr: 'Membrana elastica deformata in ellissoide allungato (semiassi 0,34 e 0,20): oscilla e si smorza verso la sfera di pari volume (R ≈ 0,2387). Il volume racchiuso deve restare costante per tutto il transitorio. È il corrispondente in tre dimensioni del caso 1 della monografia.',
      cfg: { N: P.N, L: L, rho: 1, mu: 0.05, dt: dt, kernel: P.kernel, dfib: P.dfib, filter: P.filter ? 0.05 / dt : 0 }, tEnd: 3,
      camera: { target: [0.5, 0.5, 0.5], dist: 2.9 }, slice: { axis: 1, pos: 0.5 }, tracers: { inside: function (x, y, z) { return ((x - 0.5) * (x - 0.5) + (y - 0.5) * (y - 0.5)) / (b * b) + (z - 0.5) * (z - 0.5) / (a * a) < 0.72; }, spacing: 0.6 }, vscale: 0.6, pscale: 1, punit: '',
      series: [{ key: 'rz', label: 'Semiasse lungo l\'asse z', unit: '', panel: 'r' }, { key: 'rx', label: 'Semiasse trasversale', unit: '', panel: 'r' }, { key: 'dV', label: 'Errore relativo di volume |ΔV|/V₀', unit: '', panel: 'l', log: true }],
      panels: { r: 'Semiassi', l: 'Errore di volume' },
      measure: function (S) { var V = S.volume(mb.tri), m, xm = 0, zm = 0; if (V0 === null) V0 = V; for (m = 0; m < S.M; m++) { xm = Math.max(xm, Math.abs(S.X[3 * m] - 0.5)); zm = Math.max(zm, Math.abs(S.X[3 * m + 2] - 0.5)); } return { rx: xm, rz: zm, dV: Math.abs(V - V0) / V0 + 1e-16 }; }
    };
  }


  /* ---------- ventricolo sinistro idealizzato ----------
     Cavità: ellissoide allungato (semiassi 2,5 e 5 cm) troncato dal piano valvolare; parete a strati.
     Ogni strato è una superficie triangolata con fibre contrattili ad angolo d'elica assegnato
     (da +β all'endocardio a -β all'epicardio; con tre strati, β = 40° è la media sul terzo di parete
     di una distribuzione lineare da +60° a -60°), una tensione attiva trasversale pari alla frazione kx, una matrice passiva di legami lungo i lati della maglia
     e un traliccio di legami fra strati. Il piano valvolare è una piastra fissa.
     Le valvole sono ideali: due porte nella cavità, sotto il piano valvolare, collegate al serbatoio
     venoso (mitrale, solo ingresso) e al carico arterioso a tre elementi (aortica, solo uscita).        */
  var HEART_DEFAULTS = {
    N: 32, hs: 1.0, mu: 0.04, rho: 1.0, hr: 75, tOn: 0.30, tRise: 0.30, tHold: 0.0, tFall: 0.20,
    Ea: 5.0e5, la: 0.55, kx: 0.4, EpF: 1.0e5, Epm: 1.5e5, Etr: 0.6e5, kc: 0.3, beta: 40, layers: 0,
    Pven: 11, Rven: 40, Cla: 6.0e-3, dPatr: 6, Rmv: 25, Part: 80, Rc: 70, Rp: 1400, Cwk: 1.5e-3, RbackMv: Infinity, RbackAo: Infinity,
    kernel: 'p4', dfib: true, dtScale: 1.0, filter: true
  };
  function heart(par) {
    var P = merge(HEART_DEFAULTS, par), N = P.N, L = P.L > 0 ? P.L : 9.6, h = L / N, ds = P.hs * h, st = new IB3D.Structure(), Tc = 60 / P.hr;
    var cx = P.cx != null ? P.cx : L / 2, cy = P.cy != null ? P.cy : L / 2, zc = P.zc != null ? P.zc : 6.5 + (L - 9.6) / 2, a0 = 5.0, b0 = 2.5, zt = 2.0, zb = zc + zt, nl = P.layers > 0 ? (P.layers | 0) : Math.max(3, 1 + Math.ceil(0.9 / (1.5 * h) - 1e-9)), dl = nl > 1 ? 0.9 / (nl - 1) : 0, l, j, i, k;
    /* STRATI E GRIGLIA. Un guscio isolato di marcatori lascia filtrare fluido sotto carico; la parete tiene perché le
       delta regolarizzate di gusci vicini si sovrappongono. Perciò la distanza fra i gusci non deve superare 1,5 h:
       con layers = 0 il numero di strati è scelto di conseguenza (3 a h = 3 mm, 4 a 2 mm, 5 a 1,5 mm).
       La parete continua di riferimento ha rigidezza complessiva 3·Ea e angolo d'elica lineare da +1,5β a −1,5β:
       ogni strato ne rappresenta una fetta di spessore 1/nl, con rigidezza 3/nl e l'angolo medio della fetta.
       Con tre strati si ritrovano rigidezza Ea per strato e angoli +β, 0, −β. */
    var sc = 3 / nl;
    /* la durata della sistole si accorcia con la radice del periodo, come l'intervallo QT */
    var scT = Math.sqrt(Tc / 0.8), tR = P.tRise * scT, tH = P.tHold * scT, tF = P.tFall * scT;
    function act(t) { var s = t - P.tOn; if (s < 0) return 0; s -= Math.floor(s / Tc) * Tc; if (s < tR) return smooth01(s / tR); s -= tR; if (s < tH) return 1; s -= tH; if (s < tF) return 1 - smooth01(s / tF); return 0; }
    function actA(t) { var s = t - (P.tOn - 0.16); if (s < 0) return 0; s -= Math.floor(s / Tc) * Tc; if (s < 0.07) return smooth01(s / 0.07); s -= 0.07; if (s < 0.08) return 1 - smooth01(s / 0.08); return 0; }
    var gV = st.addGroup('miocardio ventricolare', null, act);

    /* --- anelli: parametro meridiano uniforme in lunghezza d'arco sulla superficie media --- */
    var am = a0 + 0.45, bm = b0 + 0.45, psiT = Math.acos(-zt / am), nq = 400, arc = [0], q;
    for (q = 1; q <= nq; q++) { var p0 = psiT * (q - 1) / nq, p1 = psiT * q / nq; arc.push(arc[q - 1] + Math.hypot(bm * (Math.sin(p1) - Math.sin(p0)), am * (Math.cos(p1) - Math.cos(p0)))); }
    var J = Math.max(4, Math.round(arc[nq] / ds)), sPsi = [0], nRing = [1], off = [0];
    for (j = 1; j <= J; j++) { var target = arc[nq] * j / J; q = 1; while (q < nq && arc[q] < target) q++; var fr = (target - arc[q - 1]) / (arc[q] - arc[q - 1]); sPsi.push((q - 1 + fr) / nq); nRing.push(Math.max(6, Math.round(2 * Math.PI * bm * Math.sin(psiT * sPsi[j]) / ds))); off.push((j % 2) * 0.5 / nRing[j]); }
    var first = [0]; for (j = 1; j <= J; j++) first.push(first[j - 1] + nRing[j - 1]); var perLayer = first[J] + nRing[J];
    function node(l, j, i) { return l * perLayer + first[j] + (j === 0 ? 0 : ((i % nRing[j]) + nRing[j]) % nRing[j]); }
    for (l = 0; l < nl; l++) {
      var al = a0 + l * dl, bl = b0 + l * dl, pt = Math.acos(-zt / al);
      for (j = 0; j <= J; j++) { var ps = pt * sPsi[j], rho = bl * Math.sin(ps), z = zc - al * Math.cos(ps); for (i = 0; i < nRing[j]; i++) { var ph = 2 * Math.PI * (i / nRing[j] + off[j]); st.addPoint(cx + rho * Math.cos(ph), cy + rho * Math.sin(ph), z); } }
    }
    /* --- triangoli di uno strato, orientati verso l'esterno --- */
    function zipper(A, offA, B, offB, out) {
      var nA = A.length, nB = B.length, ia = 0, ib = 0;
      while (ia < nA || ib < nB) {
        var an = (ia + 1) / nA + offA, bn = (ib + 1) / nB + offB;
        if (ib >= nB || (ia < nA && an <= bn)) { out.push(A[ia % nA], A[(ia + 1) % nA], B[ib % nB]); ia++; }
        else { out.push(A[ia % nA], B[(ib + 1) % nB], B[ib % nB]); ib++; }
      }
    }
    function ringIdx(l, j) { var r = []; for (var i = 0; i < nRing[j]; i++) r.push(node(l, j, i)); return r; }
    var layerTri = [], names = nl === 1 ? ['endocardio'] : nl === 2 ? ['endocardio', 'epicardio'] : null;
    for (l = 0; l < nl; l++) {
      var tri = [], r1 = ringIdx(l, 1), ap = node(l, 0, 0);
      for (i = 0; i < r1.length; i++) tri.push(ap, r1[(i + 1) % r1.length], r1[i]);
      for (j = 1; j < J; j++) zipper(ringIdx(l, j), off[j], ringIdx(l, j + 1), off[j + 1], tri);
      layerTri.push(tri);
      st.surfaces.push({ name: names ? names[l] : (l === 0 ? 'endocardio' : l === nl - 1 ? 'epicardio' : 'miocardio' + (nl > 3 ? ' ' + l : '')), tri: tri, style: 'muscle', layer: l, nLayers: nl });
    }
    /* --- fibre contrattili e matrice passiva --- */
    var pts = []; for (k = 0; k < st.x.length; k++) pts.push([st.x[k], st.y[k], st.z[k]]);
    var nodeArea = new Float64Array(st.x.length), b0r = P.beta * Math.PI / 180, layerEdges = [];
    for (l = 0; l < nl; l++) {
      var T = layerTri[l], beta = nl === 1 ? 0 : 1.5 * b0r * (1 - (2 * l + 1) / nl);
      for (k = 0; k < T.length; k += 3) {
        var A = pts[T[k]], B = pts[T[k + 1]], C = pts[T[k + 2]], gx = (A[0] + B[0] + C[0]) / 3 - cx, gy = (A[1] + B[1] + C[1]) / 3 - cy, gr = Math.hypot(gx, gy);
        var ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], vx = C[0] - A[0], vy = C[1] - A[1], vz = C[2] - A[2], nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, nn = Math.hypot(nx, ny, nz);
        nodeArea[T[k]] += nn / 6; nodeArea[T[k + 1]] += nn / 6; nodeArea[T[k + 2]] += nn / 6;
        if (gr < 1e-6) continue; nx /= nn; ny /= nn; nz /= nn;
        var ex = -gy / gr, ey = gx / gr, ez = 0;                                   /* circonferenziale, antiorario visto dalla base */
        var mx = ny * ez - nz * ey, my = nz * ex - nx * ez, mz = nx * ey - ny * ex; /* meridiano, verso la base */
        var cb = Math.cos(beta), sb = Math.sin(beta);
        st.fiber(T[k], T[k + 1], T[k + 2], [cb * ex + sb * mx, cb * ey + sb * my, cb * ez + sb * mz], { Ea: sc * P.Ea, la: P.la, Ep: sc * P.EpF, r0: 1, g: gV });
        /* tensione attiva trasversale alle fibre (frazione kx di quella lungo le fibre) */
        if (P.kx > 0) st.fiber(T[k], T[k + 1], T[k + 2], [-sb * ex + cb * mx, -sb * ey + cb * my, -sb * ez + cb * mz], { Ea: sc * P.kx * P.Ea, la: P.la, g: gV }).cross = true;
      }
      var E = edges(pts, T); layerEdges.push(E);
      E.forEach(function (e) { var L0 = st.dist(e.i, e.j); st.link(e.i, e.j, { Ep: sc * P.Epm * e.area / L0, kind: 'matrice' }); });
    }
    /* traliccio fra strati: legami radiali e incrociati */
    for (l = 0; l + 1 < nl; l++) {
      for (k = 0; k < perLayer; k++) st.link(l * perLayer + k, (l + 1) * perLayer + k, { Ep: P.Etr * 0.5 * (nodeArea[l * perLayer + k] + nodeArea[(l + 1) * perLayer + k]), kind: 'radiale' });
      layerEdges[l].forEach(function (e) { var w = P.Etr * e.area / 6; st.link(e.i, e.j + perLayer, { Ep: w, kind: 'traliccio' }); st.link(e.j, e.i + perLayer, { Ep: w, kind: 'traliccio' }); });
    }
    if (P.whole) return wholeHeart(P, { st: st, h: h, ds: ds, cx: cx, cy: cy, zc: zc, zb: zb, a0: a0, b0: b0, zt: zt, nl: nl, J: J, perLayer: perLayer, ringIdx: ringIdx, layerTri: layerTri, sc: sc, act: act, actA: actA, gV: gV, Tc: Tc });
    /* --- piano valvolare: piastra fissa che chiude la cavità e lo spessore della parete --- */
    var rimE = ringIdx(0, J), rhoE = b0 * Math.sqrt(1 - zt * zt / (a0 * a0)), plateIn = [], prev = rimE, prevOff = off[J], nr = Math.max(1, Math.round(rhoE / ds)), plateNodes = [];
    for (q = 1; q <= nr; q++) {
      var rr = rhoE * (1 - q / nr), ring = [], nn2 = q === nr ? 1 : Math.max(6, Math.round(2 * Math.PI * rr / ds)), of2 = (q % 2) * 0.5 / nn2;
      for (i = 0; i < nn2; i++) { var an2 = 2 * Math.PI * (i / nn2 + of2); ring.push(st.addPoint(cx + rr * Math.cos(an2), cy + rr * Math.sin(an2), zb)); plateNodes.push(ring[i]); }
      if (nn2 === 1) { for (i = 0; i < prev.length; i++) plateIn.push(prev[i], prev[(i + 1) % prev.length], ring[0]); }
      else zipper(prev, prevOff, ring, of2, plateIn);
      prev = ring; prevOff = of2;
    }
    var plateOut = [];
    for (l = 0; l + 1 < nl; l++) { var ra = ringIdx(l + 1, J), rb = ringIdx(l, J); zipper(ra, off[J], rb, off[J], plateOut); }
    st.surfaces.push({ name: 'piano valvolare', tri: plateIn.concat(plateOut), style: 'plate' });
    var Kt = 6.0e6 * ds * ds;   /* rigidezza per unità d'area della fondazione, per l'area di un nodo */
    plateNodes.forEach(function (n) { st.tether(n, Kt); });
    /* gli orli degli strati portano un carico di linea (la tensione della parete): la rigidezza è per unità di
       lunghezza, ripartita fra gli strati, così lo spostamento dell'orlo non dipende dalla griglia né dal numero
       di strati. Con h = 3 mm e tre strati coincide con il valore della piastra (1,8e6 · 0,3 = 6e6 · 0,09). */
    var KtRim = 1.8e6 * ds * sc;
    for (l = 0; l < nl; l++) ringIdx(l, J).forEach(function (n) { st.tether(n, KtRim); });
    var cavity = layerTri[0].concat(plateIn);
    var fibMain = []; st.fib.forEach(function (f, n) { if (!f.cross) fibMain.push(n); });

    /* --- porte: valvole ideali e serbatoi --- */
    /* le porte stanno a più di quattro passi di griglia da ogni parete: così il supporto della sorgente,
       anche dopo l'interpolazione, resta interno alla cavità e il volume immesso è quello visto dalla parete.
       Il margine è una lunghezza fissa (1,25 cm, pari a 4h + 0,05 sulla griglia 32³): posizione e raggio delle
       porte non cambiano raffinando la griglia, condizione necessaria per uno studio di convergenza */
    var m4 = Math.max(4 * h + 0.05, 1.25), zp = zb - m4, avail = b0 * Math.sqrt(1 - Math.pow((zp - zc) / a0, 2)) - m4;
    var rm = 0.51 * avail, xm = avail - rm, ra2 = 0.43 * avail, xa = -(avail - ra2);
    /* le porte sono sorgenti regolarizzate di estensione fisica fissa: lunghezza di regolarizzazione wP = 3 mm, il
       passo della griglia di default. Se la larghezza seguisse la griglia, raffinando la porta si restringerebbe fino
       al disco nudo (0,9 cm² quella aortica) e comparirebbe una caduta di pressione convettiva che cresce come h⁻⁴:
       la resistenza della valvola deve restare quella assegnata (Rc, Rmv), non dipendere dalla griglia. */
    var wP = 0.3;
    function disk(x0, r) { var p = [], sp = h / 2, x, y; for (y = -r; y <= r + 1e-9; y += sp) for (x = -r; x <= r + 1e-9; x += sp) if (x * x + y * y <= r * r + 1e-9) p.push([cx + x0 + x, cy + y, zp]); return p; }
    /* atrio sinistro a parametri concentrati: cedevolezza Cla alimentata dalle vene polmonari (pressione Pven,
       resistenza Rven); la contrazione atriale aggiunge dPatr alla pressione che spinge il sangue nel ventricolo */
    var tRamp = 0.08, wk = { P: P.Part * MMHG }, la = { P: (P.Pven - 2.5) * MMHG };
    var sources = [
      { name: 'valvola mitrale', x: cx + xm, y: cy, z: zp, r: rm, w: wP, points: disk(xm, rm), R: P.Rmv, Rback: P.RbackMv, diode: 1, P: function (t) { return (la.P + P.dPatr * MMHG * actA(t)) * smooth01(t / tRamp); },
        update: function (dt, Q) { la.P += dt * ((P.Pven * MMHG - la.P) / P.Rven - Q) / P.Cla; } },
      { name: 'valvola aortica', x: cx + xa, y: cy, z: zp, r: ra2, w: wP, points: disk(xa, ra2), R: P.Rc, Rback: P.RbackAo, diode: -1, P: function () { return wk.P; },
        update: function (dt, Q) { wk.P += dt * (-Q - wk.P / P.Rp) / P.Cwk; } }
    ];
    /* passo temporale: limite di stabilità dell'accoppiamento elastico esplicito */
    var Emax = P.Ea + P.EpF + 2 * P.Epm, dt = P.dtScale * 2.0 * Math.sqrt(P.rho * h * h * h / Emax);
    var probe = [cx, cy, zc + 0.3], ringA = ringIdx(nl - 1, Math.max(1, Math.round(0.25 * J))), ringEq = ringIdx(0, Math.round(J * 0.62)), th0 = null, V0 = null;
    /* accorciamento longitudinale: spostamento assiale medio dell'anello dell'endocardio a un decimo del meridiano
       dall'apice, interpolato fra i due anelli contigui, rapportato alla lunghezza della cavità. Il polo della
       triangolazione, punto singolare del campo di fibre, dà invece un valore che non converge raffinando la griglia. */
    var sA = 0.1 * J, jA = Math.min(J - 1, Math.floor(sA)), fA = sA - jA, ringLo = ringIdx(0, jA), ringHi = ringIdx(0, jA + 1), zA0 = null;
    function zRing(X, ring) { var q = 0, m; for (m = 0; m < ring.length; m++) q += X[3 * ring[m] + 2]; return q / ring.length; }
    function inside(x, y, z) { var dx = x - cx, dy = y - cy, dz = z - zc; return z < zb - 1.2 * h && (dx * dx + dy * dy) / ((b0 - 0.8 * h) * (b0 - 0.8 * h)) + dz * dz / ((a0 - 0.8 * h) * (a0 - 0.8 * h)) < 1; }
    return {
      id: 'heart', name: 'Ventricolo sinistro', group: 'Modello cardiaco', units: 'cgs', par: P, st: st, sources: sources, period: Tc, act: act,
      descr: 'Ventricolo sinistro idealizzato in tre dimensioni: parete a strati con fibre contrattili a elica (destrorsa all\'endocardio, sinistrorsa all\'epicardio), piano valvolare fisso, valvole mitrale e aortica ideali, ritorno venoso e carico arterioso a parametri concentrati.',
      cfg: { N: N, L: L, rho: P.rho, mu: P.mu, dt: dt, kernel: P.kernel, dfib: P.dfib, filter: P.filter ? 400 : 0, kc: P.kc },
      camera: { target: [cx, cy, 0.5 * (zb + zc - a0) - 0.2], dist: 25 }, slice: { axis: 1, pos: cy }, vscale: 60, pscale: MMHG, punit: 'mmHg',
      tracers: { inside: inside, spacing: 0.75, inflow: 0, outflow: 1 }, cavity: cavity, geom: { cx: cx, cy: cy, zb: zb, zApex: zc - a0, a: a0, b: b0, wall: 0.9 },
      panels: { p: 'Pressioni (mmHg)', v: 'Volume ventricolare (mL)', q: 'Portate valvolari (mL/s)', w: 'Torsione (gradi) e accorciamento (%)', l: 'Difetto di bilancio di volume (mL)' },
      series: [
        { key: 'Plv', label: 'Pressione ventricolare', unit: 'mmHg', panel: 'p' }, { key: 'Pao', label: 'Pressione aortica', unit: 'mmHg', panel: 'p' }, { key: 'Pla', label: 'Pressione atriale', unit: 'mmHg', panel: 'p' },
        { key: 'Vlv', label: 'Volume ventricolare', unit: 'mL', panel: 'v' },
        { key: 'Qmi', label: 'Portata mitralica', unit: 'mL/s', panel: 'q' }, { key: 'Qao', label: 'Portata aortica', unit: 'mL/s', panel: 'q' },
        { key: 'twist', label: 'Rotazione dell\'apice', unit: '°', panel: 'w' }, { key: 'short', label: 'Accorciamento longitudinale', unit: '%', panel: 'w' },
        { key: 'act', label: 'Attivazione', unit: '', panel: null }, { key: 'Pwk', label: 'Pressione del serbatoio arterioso', unit: 'mmHg', panel: null }, { key: 'leak', label: 'Volume meno portate integrate', unit: 'mL', panel: 'l' }, { key: 'lam', label: 'Allungamento medio delle fibre', unit: '', panel: null }
      ],
      /* struttura della triangolazione, per le misure su anelli di punti: per ogni strato l, l'anello j (0 = polo
         all'apice, J = orlo alla base) occupa i nodi l*perLayer + first[j] ... + nRing[j] - 1; s[j] è la frazione di
         lunghezza del meridiano, misurata dall'apice sulla superficie media */
      mesh: { nl: nl, J: J, nRing: nRing, first: first, perLayer: perLayer, s: sPsi.map(function (v, j) { return j / J; }), cx: cx, cy: cy, zb: zb, zApex: zc - a0 },
      live: function (S) { var f = st.fib, s; for (s = 0; s < f.length; s++) f[s].Ea = sc * (f[s].cross ? P.kx * P.Ea : P.Ea); sources[0].R = P.Rmv; sources[1].R = P.Rc; sources[0].Rback = P.RbackMv; sources[1].Rback = P.RbackAo; if (S) S.loadElements(); },
      measure: function (S) {
        var p = S.pressure(), V = S.volume(cavity), X = S.X, m, s = 0, c = 0, lam = 0;
        var zA = (1 - fA) * zRing(X, ringLo) + fA * zRing(X, ringHi);
        if (V0 === null) { V0 = V; zA0 = zA; th0 = ringA.map(function (n) { return Math.atan2(X[3 * n + 1] - cy, X[3 * n] - cx); }); }
        for (m = 0; m < ringA.length; m++) { var d = Math.atan2(X[3 * ringA[m] + 1] - cy, X[3 * ringA[m]] - cx) - th0[m]; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; s += d; }
        for (m = 0; m < fibMain.length; m++) lam += S.fLam[fibMain[m]];
        var req = 0; for (m = 0; m < ringEq.length; m++) req += Math.hypot(X[3 * ringEq[m]] - cx, X[3 * ringEq[m] + 1] - cy);
        return { Plv: S.sample(p, probe[0], probe[1], probe[2]) / MMHG, Pao: (wk.P - P.Rc * Math.min(S.Q[1], 0)) / MMHG, Pwk: wk.P / MMHG, Pla: sources[0].P(S.t) / MMHG, Vlv: V, Qmi: S.Q[0], Qao: -S.Q[1],
          twist: s / ringA.length * 180 / Math.PI, short: 100 * (zA - zA0) / (zb - (zc - a0)), act: act(S.t), leak: V - V0 - (S.Vsrc[0] + S.Vsrc[1]), lam: fibMain.length ? lam / fibMain.length : 1, req: req / ringEq.length, mvOpen: S.open[0], aoOpen: S.open[1] };
      }
    };
  }

/*<PARTI>*/
  /* =====================================================================================
     PARTI ANATOMICHE per il cuore a quattro camere e per i banchi prova delle valvole
     Tutte le parti sono contorni immersi: pareti rigide = punti richiamati alla posizione iniziale
     (rigidezza di fondazione Kf per unità d'area), lembi = tessuto di legami che lavorano solo in trazione.
     ===================================================================================== */
  /* n punti equispaziati in lunghezza d'arco su una curva piana chiusa c(θ), θ in [0, 2π); phase in frazioni di passo */
  function arcRing(fn, n, phase) {
    var m = 720, P = [], s = [0], k, q, out = [];
    for (k = 0; k <= m; k++) P.push(fn(2 * Math.PI * k / m));
    for (k = 1; k <= m; k++) s.push(s[k - 1] + Math.hypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1]));
    for (k = 0; k < n; k++) {
      var t = ((k + (phase || 0)) / n) * s[m]; q = 1; while (q < m && s[q] < t) q++;
      var f = (t - s[q - 1]) / Math.max(s[q] - s[q - 1], 1e-300); out.push([P[q - 1][0] + f * (P[q][0] - P[q - 1][0]), P[q - 1][1] + f * (P[q][1] - P[q - 1][1])]);
    }
    out.len = s[m]; return out;
  }
  function arcLen(fn) { var m = 720, s = 0, k, a = fn(0), b; for (k = 1; k <= m; k++) { b = fn(2 * Math.PI * k / m); s += Math.hypot(b[0] - a[0], b[1] - a[1]); a = b; } return s; }
  /* cucitura di due anelli chiusi di punti (indici A e B, sfasamenti in frazioni di giro) in una striscia di triangoli */
  function zip(A, offA, B, offB, out) {
    var nA = A.length, nB = B.length, ia = 0, ib = 0;
    while (ia < nA || ib < nB) {
      var an = (ia + 1) / nA + offA, bn = (ib + 1) / nB + offB;
      if (ib >= nB || (ia < nA && an <= bn)) { out.push(A[ia % nA], A[(ia + 1) % nA], B[ib % nB]); ia++; }
      else { out.push(A[ia % nA], B[(ib + 1) % nB], B[ib % nB]); ib++; }
    }
  }
  /* anello di punti della struttura su una curva chiusa alla quota z; restituisce indici e sfasamento */
  var rigidHat = 0;   /* maschera delle direzioni con delta lineare per i punti rigidi creati da ringOn (0 = nessuna) */
  function ringOn(st, fn, z, sp, odd, Kf) {
    var n = Math.max(6, Math.round(arcLen(fn) / sp)), ph = odd ? 0.5 : 0, P = arcRing(fn, n, ph), idx = [], k;
    for (k = 0; k < n; k++) { idx.push(st.addPoint(P[k][0], P[k][1], z)); if (Kf) { st.tether(idx[k], Kf * sp * sp); if (rigidHat) st.hat[idx[k]] = rigidHat; } }
    idx.off = ph / n; return idx;
  }
  /* disco di anelli concentrici (omotetici alla curva fn rispetto al centro c) che chiude un orlo: da scala s0 a 0 */
  function capRings(st, fn, c, z, sp, rim, Kf, tri, flip) {
    var size = arcLen(fn) / (2 * Math.PI), nr = Math.max(1, Math.round(size / sp)), prev = rim, q, T = [];
    for (q = 1; q <= nr; q++) {
      var sc = 1 - q / nr, ring;
      if (q === nr) { ring = [st.addPoint(c[0], c[1], z)]; if (Kf) { st.tether(ring[0], Kf * sp * sp); if (rigidHat) st.hat[ring[0]] = rigidHat; } for (var i = 0; i < prev.length; i++) T.push(prev[i], prev[(i + 1) % prev.length], ring[0]); }
      else { ring = ringOn(st, (function (s) { return function (th) { var p = fn(th); return [c[0] + s * (p[0] - c[0]), c[1] + s * (p[1] - c[1])]; }; })(sc), z, sp, q % 2, Kf); zip(prev, prev.off || 0, ring, ring.off, T); }
      prev = ring;
    }
    for (q = 0; q < T.length; q += 3) { if (flip) tri.push(T[q], T[q + 2], T[q + 1]); else tri.push(T[q], T[q + 1], T[q + 2]); }
  }

  /* dichiara con scorrimento i punti di una parete rigida triangolata: normale = media pesata dei triangoli adiacenti;
     i punti elencati in skip (orli, giunzioni fra superfici diverse) restano aderenti */
  function slipRigid(st, tri, skip) {
    var nrm = {}, no = {}, k, a, b, c;
    (skip || []).forEach(function (r) { r.forEach(function (i) { no[i] = 1; }); });
    for (k = 0; k < tri.length; k += 3) {
      a = tri[k]; b = tri[k + 1]; c = tri[k + 2];
      var ux = st.x[b] - st.x[a], uy = st.y[b] - st.y[a], uz = st.z[b] - st.z[a], vx = st.x[c] - st.x[a], vy = st.y[c] - st.y[a], vz = st.z[c] - st.z[a], n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
      [a, b, c].forEach(function (i) { if (!nrm[i]) nrm[i] = [0, 0, 0]; nrm[i][0] += n[0]; nrm[i][1] += n[1]; nrm[i][2] += n[2]; });
    }
    for (k in nrm) if (!no[k]) st.slip(+k, nrm[k][0], nrm[k][1], nrm[k][2]);
  }

  /* ---------- valvola semilunare (aortica, polmonare) con la sua radice ----------
     Radice: tubo rigido di raggio Ra che sopra l'anello si allarga in tre seni (rigonfiamento Bs a metà lobo,
     nullo alle commessure) e torna al raggio Ra alla giunzione sinotubulare (quota Hs); è chiuso in alto.
     Lembi: un manicotto di tessuto alto Hv, cucito all'anello e a tre montanti verticali sulle commessure;
     ogni terzo del manicotto è un lembo, già rigonfio verso il proprio seno (freccia «bulge» sul margine libero)
     perché il margine libero sia abbastanza lungo da arrivare al centro. Fra lembo aperto e parete del seno
     resta una tasca larga almeno due passi di griglia: è da lì che il riflusso chiude la valvola.            */
  function semilunar(st, o) {
    var sp = o.ds, dv = o.dv, Ra = o.Ra, th0 = o.th0 || 0, k, i, j;
    function lobe(th) { var s = Math.sin(1.5 * (th - th0)); return s * s; }
    function wallAt(zr) { var B = zr < o.Hs ? o.Bs * Math.pow(Math.sin(Math.PI * zr / o.Hs), 2) : 0, R1 = Ra + (o.flare || 0) * smooth01((zr - o.Hs) / Math.max(o.Hr - o.Hs, 1e-9)); return function (th) { var r = R1 + B * lobe(th); return [o.x + r * Math.cos(th), o.y + r * Math.sin(th)]; }; }
    var nK = Math.max(2, Math.round(o.Hr / sp)), dz = o.Hr / nK, rings = [], wallTri = [], capTri = [];
    for (k = 0; k <= nK; k++) { rigidHat = k === 0 && o.hat ? 3 : 0; rings.push(ringOn(st, wallAt(k * dz), o.z + k * dz, sp, k % 2, o.Kf)); }
    rigidHat = 0;
    for (k = 0; k < nK; k++) zip(rings[k], rings[k].off, rings[k + 1], rings[k + 1].off, wallTri);
    capRings(st, wallAt(o.Hr), [o.x, o.y], o.z + o.Hr, sp, rings[nK], o.Kf, capTri, false);
    /* scorrono i punti interni di ogni superficie; gli anelli in cui due superfici si incontrano restano vincoli completi,
       altrimenti lo spigolo, vincolato in una sola direzione, lascia filtrare il fluido */
    if (o.slipWall) { slipRigid(st, capTri, [rings[nK]]); slipRigid(st, wallTri, [rings[0], rings[nK]]); }
    if (o.noLeaf) return { rings: rings, wallTri: wallTri, capTri: capTri, node: [[]], leafTri: [], free: [], nT: 0, nJ: 0, per: 0, freeEdge: 0, midLine: 0, closes: false, zCoapt: [0, 0], top: rings[nK] };
    /* lembi */
    if (o.fabric) return semilunarFabric(st, o, rings, wallTri, capTri, nK, lobe);
    /* tre lembi a cinematica guidata. Coordinate di un lembo: a in [0,1] da una commessura alla successiva, b in [0,1]
       dall'anello al margine libero. Aperto: sul cilindro di raggio Ra, appena rigonfio verso il seno.
       Chiuso: superficie rigata fra l'arco dell'anello e il margine libero, che va dalla commessura al centro O
       (più basso delle commessure) e dal centro alla commessura successiva: i tre lembi chiudono l'orifizio senza fessure. */
    var zO = (o.zO != null ? o.zO : 0.5) * o.Hv, O = [o.x, o.y, o.z + zO], vi = st.addValve({ name: o.name || 'valvola', up: o.up, dn: o.dn, Kvo: o.Kvo, Kvc: o.Kvc, rmax: o.rmax, dir: [0, 0, 1], zeta: o.zeta0 || 0 }), leafTri = [], free = [], l;
    function com(q) { var t = th0 + 2 * Math.PI * q / 3; return [o.x + Ra * Math.cos(t), o.y + Ra * Math.sin(t), o.z + o.Hv]; }
    var nA = Math.max(4, Math.ceil(Math.max(2 * Math.PI * Ra / 3, 2 * Math.hypot(Ra, o.Hv - zO)) / dv)), nB = Math.max(3, Math.ceil(Math.max(o.Hv, Math.hypot(Ra, zO)) / dv));
    for (l = 0; l < 3; l++) {
      var C0 = com(l), C1 = com(l + 1), g = [];
      for (j = 0; j <= nB; j++) {
        g.push([]);
        for (i = 0; i <= nA; i++) {
          var a = i / nA, bb = j / nB, th = th0 + 2 * Math.PI * (l + a) / 3, A = [o.x + Ra * Math.cos(th), o.y + Ra * Math.sin(th), o.z];
          var F = a < 0.5 ? [C0[0] + 2 * a * (O[0] - C0[0]), C0[1] + 2 * a * (O[1] - C0[1]), C0[2] + 2 * a * (O[2] - C0[2])] : [O[0] + (2 * a - 1) * (C1[0] - O[0]), O[1] + (2 * a - 1) * (C1[1] - O[1]), O[2] + (2 * a - 1) * (C1[2] - O[2])];
          var Xc = [(1 - bb) * A[0] + bb * F[0], (1 - bb) * A[1] + bb * F[1], (1 - bb) * A[2] + bb * F[2]], ro = Ra + (o.bulge || 0) * bb * lobe(th), Xo = [o.x + ro * Math.cos(th), o.y + ro * Math.sin(th), o.z + bb * o.Hv];
          var n = st.addPoint(Xc[0], Xc[1], Xc[2]); g[j].push(n); st.guideTo(n, o.Kf * dv * dv, Xc, Xo, vi);
        }
      }
      for (j = 0; j < nB; j++) for (i = 0; i < nA; i++) leafTri.push(g[j][i], g[j][i + 1], g[j + 1][i + 1], g[j][i], g[j + 1][i + 1], g[j + 1][i]);
      free.push(g[nB]);
    }
    st.slipSurface(leafTri, o.mob != null ? o.mob : 0.2);
    return { rings: rings, wallTri: wallTri, capTri: capTri, leafTri: leafTri, free: free, valve: vi, top: rings[nK], nT: 3 * nA, nJ: nB, freeEdge: 0, midLine: 0, closes: true, zCoapt: [zO, zO] };
  }
  /* variante di prova: lembi liberi, manicotto di tessuto cucito all'anello e a tre montanti (vedi LEGGIMI, banco delle valvole) */
  function semilunarFabric(st, o, rings, wallTri, capTri, nK, lobe) {
    var dv = o.dv, Ra = o.Ra, th0 = o.th0 || 0, i, j;
    var nT = 3 * Math.max(3, Math.round(2 * Math.PI * Ra / (3 * dv))), nJ = Math.max(3, Math.round(o.Hv / dv)), node = [], leafTri = [], per = nT / 3;
    for (j = 0; j <= nJ; j++) {
      node.push([]);
      for (i = 0; i < nT; i++) {
        var th = th0 + 2 * Math.PI * i / nT, r = Ra + o.bulge * (j / nJ) * lobe(th), n = st.addPoint(o.x + r * Math.cos(th), o.y + r * Math.sin(th), o.z + j * o.Hv / nJ);
        node[j].push(n); if (j === 0 || i % per === 0) st.tether(n, o.Kf * dv * dv);
      }
    }
    var Ep = o.Kv * dv;
    for (j = 0; j <= nJ; j++) for (i = 0; i < nT; i++) {
      var a = node[j][i], b = node[j][(i + 1) % nT];
      if (j > 0) st.link(a, b, { Ep: Ep, tonly: true, kind: 'lembo' });
      if (j < nJ) {
        var c = node[j + 1][i], d = node[j + 1][(i + 1) % nT];
        st.link(a, c, { Ep: Ep, tonly: true, kind: 'lembo' });
        st.link(a, d, { Ep: 0.35 * Ep, tonly: true, kind: 'lembo' }); st.link(b, c, { Ep: 0.35 * Ep, tonly: true, kind: 'lembo' });
        leafTri.push(a, b, d, a, d, c);
      }
    }
    if (o.slipLeaf) st.slipSurface(leafTri, o.mob);
    /* lunghezze utili a verificare che la chiusura sia geometricamente possibile */
    var fe = 0, mid = 0, im = Math.round(per / 2);
    for (i = 0; i < per; i++) fe += st.dist(node[nJ][i], node[nJ][i + 1]);
    for (j = 0; j < nJ; j++) mid += st.dist(node[j][im], node[j + 1][im]);
    var zmin = o.Hv - Math.sqrt(Math.max(fe * fe / 4 - Ra * Ra, 0)), zmax = Math.sqrt(Math.max(mid * mid - Ra * Ra, 0));
    return { rings: rings, wallTri: wallTri, capTri: capTri, node: node, leafTri: leafTri, free: [node[nJ]], nT: nT, nJ: nJ, per: per, freeEdge: fe, midLine: mid, closes: zmin <= zmax, zCoapt: [zmin, zmax], top: rings[nK] };
  }

  /* ---------- forme piane: superellisse |X/a|^m + |Y/b|^m = 1 (m = 2: ellisse), centro c ---------- */
  function shp(cx, cy, a, b, m) { return { cx: cx, cy: cy, a: a, b: b, m: m || 2 }; }
  function shpFn(s, k) { k = k == null ? 1 : k; var e = 2 / s.m; return function (th) { var c = Math.cos(th), q = Math.sin(th); return [s.cx + k * s.a * (c < 0 ? -1 : 1) * Math.pow(Math.abs(c), e), s.cy + k * s.b * (q < 0 ? -1 : 1) * Math.pow(Math.abs(q), e)]; }; }
  function shpVal(s, x, y, grow) { var g = grow || 0; return Math.pow(Math.abs(x - s.cx) / (s.a + g), s.m) + Math.pow(Math.abs(y - s.cy) / (s.b + g), s.m); }
  function shpPoly(s, n) { var f = shpFn(s), P = arcRing(f, n || 72, 0), o = [], k; for (k = 0; k < P.length; k++) o.push([P[k][0], P[k][1]]); return o; }
  /* cucitura di due catene aperte di punti, ordinate, con parametri crescenti tA e tB in [0,1] */
  function zipOpen(A, tA, B, tB, out) {
    var ia = 0, ib = 0, nA = A.length, nB = B.length;
    while (ia < nA - 1 || ib < nB - 1) {
      if (ib >= nB - 1 || (ia < nA - 1 && tA[ia + 1] <= tB[ib + 1])) { out.push(A[ia], A[ia + 1], B[ib]); ia++; }
      else { out.push(A[ia], B[ib + 1], B[ib]); ib++; }
    }
  }
  /* legami di matrice lungo i lati di una maglia (rigidezza di membrana E, in dyn/cm) */
  function matrixLinks(st, tri, E, kind) {
    var pts = [], k; for (k = 0; k < st.x.length; k++) pts.push([st.x[k], st.y[k], st.z[k]]);
    var ed = edges(pts, tri); ed.forEach(function (e) { var L0 = st.dist(e.i, e.j); if (L0 > 1e-9) st.link(e.i, e.j, { Ep: E * e.area / L0, kind: kind || 'matrice' }); }); return ed;
  }
  /* cuce ogni punto dell'elenco ai nq punti più vicini di un altro elenco, con legami rigidi */
  function tie(st, list, targets, Ep, nq) {
    list.forEach(function (i) {
      var best = [], k, d;
      for (k = 0; k < targets.length; k++) { d = st.dist(i, targets[k]); best.push([d, targets[k]]); }
      best.sort(function (a, b) { return a[0] - b[0]; });
      for (k = 0; k < Math.min(nq || 2, best.length); k++) if (best[k][1] !== i) st.link(i, best[k][1], { Ep: Ep, L0: Math.max(best[k][0], 0.02), kind: 'sutura' });
    });
  }

  /* ---------- valvola atrioventricolare (mitrale, tricuspide) a due lembi, a cinematica guidata ----------
     Anello ellittico nel piano valvolare; i due lembi sono le due metà divise dall'asse maggiore.
     Aperta: un imbuto che scende nel ventricolo fino al margine libero (ellisse più piccola, alla profondità Lm).
     Chiusa: i due lembi si incontrano lungo l'asse maggiore, più in basso al centro (profondità dc) che ai lati.
     Le corde tendinee vanno dal margine libero a due capi fissi nel ventricolo: sono legami veri ma deboli,
     che in questo modello non portano carico (la tenuta è data dalla cinematica guidata dei lembi).              */
  function avValve(st, o) {
    var dv = o.dv, an = o.an, fe = o.fe, mx = o.major === 'y' ? 1 : 0, s, i, j, leafTri = [], free = [], cords = [];
    rigidHat = o.hat ? 3 : 0; var ring = ringOn(st, shpFn(an), o.z, o.dr, 0, o.Kf); rigidHat = 0;
    var z0v = o.zeta0 == null ? 1 : o.zeta0, vi = st.addValve({ name: o.name, up: o.up, dn: o.dn, Kvo: o.Kvo, Kvc: o.Kvc, rmax: o.rmax, dir: [0, 0, -1], zeta: z0v });   /* il calcolo parte in diastole: valvola aperta */
    function ell(sh, th) { return [sh.cx + sh.a * Math.cos(th), sh.cy + sh.b * Math.sin(th)]; }
    var per = arcLen(shpFn(an)), nA = Math.max(6, Math.ceil(0.5 * per / dv)), nB = Math.max(4, Math.ceil(Math.max(o.Lm, Math.hypot(mx ? an.a : an.b, o.dc)) * 1.05 / dv));
    /* capi delle corde: due punti fissi sotto il margine libero, verso le estremità dell'asse maggiore */
    var tips = [-1, 1].map(function (q) { var p = st.addPoint(fe.cx + (mx ? 0 : q * 0.55 * fe.a) + (o.tipShift ? o.tipShift[0] : 0), fe.cy + (mx ? q * 0.55 * fe.b : 0) + (o.tipShift ? o.tipShift[1] : 0), o.z - o.Lm - o.Lc); st.tether(p, o.Kf * dv * dv); return p; });
    for (s = 0; s < 2; s++) {
      var g = [], sg = s ? -1 : 1;
      for (j = 0; j <= nB; j++) {
        g.push([]);
        for (i = 0; i <= nA; i++) {
          var a = i / nA, b = j / nB, th = (mx ? Math.PI / 2 : 0) + sg * Math.PI * a, A = ell(an, th), E = ell(fe, th), w = (1 - b) * (1 - b);
          var Xo = [E[0] + (A[0] - E[0]) * w, E[1] + (A[1] - E[1]) * w, o.z - b * o.Lm];
          var u = Math.cos(Math.PI * a), F = mx ? [an.cx, an.cy + 0.92 * an.b * u, o.z - o.dc * Math.sin(Math.PI * a)] : [an.cx + 0.92 * an.a * u, an.cy, o.z - o.dc * Math.sin(Math.PI * a)];
          var Xc = [(1 - b) * A[0] + b * F[0], (1 - b) * A[1] + b * F[1], (1 - b) * o.z + b * F[2]];
          var n = st.addPoint(Xc[0] + z0v * (Xo[0] - Xc[0]), Xc[1] + z0v * (Xo[1] - Xc[1]), Xc[2] + z0v * (Xo[2] - Xc[2])); g[j].push(n); st.guideTo(n, o.Kf * dv * dv, Xc, Xo, vi);
        }
      }
      for (j = 0; j < nB; j++) for (i = 0; i < nA; i++) leafTri.push(g[j][i], g[j][i + 1], g[j + 1][i + 1], g[j][i], g[j + 1][i + 1], g[j + 1][i]);
      free.push(g[nB]);
      /* corde: una ogni due punti del margine libero, verso il capo dal proprio lato; la lunghezza a riposo è la maggiore
         fra quella a valvola aperta e quella a valvola chiusa, così la corda non tira mai (è disegnata, non porta carico) */
      for (i = 1; i < nA; i += 2) {
        var tp = tips[i < nA / 2 ? 1 : 0], n1 = g[nB][i], thc = (mx ? Math.PI / 2 : 0) + sg * Math.PI * i / nA, Eo = ell(fe, thc);
        var Fc = mx ? [an.cx, an.cy + 0.92 * an.b * Math.cos(Math.PI * i / nA), o.z - o.dc * Math.sin(Math.PI * i / nA)] : [an.cx + 0.92 * an.a * Math.cos(Math.PI * i / nA), an.cy, o.z - o.dc * Math.sin(Math.PI * i / nA)];
        var dO = Math.hypot(Eo[0] - st.x[tp], Eo[1] - st.y[tp], o.z - o.Lm - st.z[tp]), dC = Math.hypot(Fc[0] - st.x[tp], Fc[1] - st.y[tp], Fc[2] - st.z[tp]);
        st.link(n1, tp, { Ep: o.Ec || 50, tonly: true, kind: 'corda', L0: 1.03 * Math.max(dO, dC) }); cords.push(n1, tp);
      }
    }
    st.slipSurface(leafTri, 0.2);
    return { ring: ring, leafTri: leafTri, free: free, valve: vi, tips: tips, cords: cords };
  }

  /* ---------- cuore a quattro camere ----------
     Il ventricolo sinistro è quello del caso «Ventricolo sinistro» (stessa maglia, stesse fibre). Attorno:
     - ventricolo destro: due gusci di fibre contrattili, porzione di un superellissoide esterna al ventricolo
       sinistro e cucita al suo epicardio; la parete del sinistro compresa fra le due cavità è il setto interventricolare;
     - scheletro fibroso (rigido): sopra la base i due vestiboli, alti Hc, e il piano valvolare con i quattro orifizi;
     - atri: una cupola elastica sul lato posteriore del piano valvolare, divisa in due dal setto interatriale;
     - radici aortica e polmonare (rigide) sul lato anteriore, con le valvole a tre lembi; mitrale e tricuspide a due lembi;
     - ritorni venosi e carichi arteriosi a parametri concentrati, uno per lato.
     Assi: x da sinistra a destra del cuore (ventricolo sinistro a x minori), y da anteriore a posteriore, z dall'apice alla base. */
  var WHOLE_EXTRA = { whole: true, N: 64, L: 19.2, cx: 7.9, cy: 4.8, zc: 7.4, Hc: 1.05, Rc: 55,
    EaR: 2.3e5, EpFR: 0.45e5, EpmR: 0.7e5, EtrR: 0.6e5, betaR: 30, Eatr: 2.5e5, Kf: 6.0e6, Kvo: 0.012, Kvc: 0.012, rmax: 25, rmaxAV: 25, avZeta0: 1,
    Rpv: 10, PvenR: 5, RvenR: 20, Cra: 8.0e-3, dPatrR: 4, Ppa: 14, RcP: 20, RpP: 80, CwkP: 3.5e-3 };
  function pts5(x, y, z, r) { return [[x, y, z], [x + r, y, z], [x - r, y, z], [x, y + r, z], [x, y - r, z]]; }
  function orient(st, tri, c) {   /* gira i triangoli in modo che la normale si allontani dal punto c */
    for (var k = 0; k < tri.length; k += 3) {
      var a = tri[k], b = tri[k + 1], d = tri[k + 2], ux = st.x[b] - st.x[a], uy = st.y[b] - st.y[a], uz = st.z[b] - st.z[a], vx = st.x[d] - st.x[a], vy = st.y[d] - st.y[a], vz = st.z[d] - st.z[a];
      var nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, gx = (st.x[a] + st.x[b] + st.x[d]) / 3 - c[0], gy = (st.y[a] + st.y[b] + st.y[d]) / 3 - c[1], gz = (st.z[a] + st.z[b] + st.z[d]) / 3 - c[2];
      if (nx * gx + ny * gy + nz * gz < 0) { tri[k + 1] = d; tri[k + 2] = b; }
    }
    return tri;
  }
  /* volume compreso fra una superficie (normali uscenti) e il piano z = z0 che la chiude */
  function volCap(X, tri, z0) {
    var V = 0, k, a, b, c;
    for (k = 0; k < tri.length; k += 3) { a = 3 * tri[k]; b = 3 * tri[k + 1]; c = 3 * tri[k + 2]; V += ((X[a + 2] + X[b + 2] + X[c + 2]) / 3 - z0) * 0.5 * ((X[b] - X[a]) * (X[c + 1] - X[a + 1]) - (X[b + 1] - X[a + 1]) * (X[c] - X[a])); }
    return V;
  }
  function wholeHeart(P, c) {
    var st = c.st, h = c.h, ds = c.ds, dr = 0.5 * h, dv = 0.5 * h, xL = c.cx, yL = c.cy, zc = c.zc, zb = c.zb, nl = c.nl, sc = c.sc, gV = c.gV, k, i, j, l, g;
    var Hc = P.Hc, zv = zb + Hc, wall = 0.9, aE = c.a0 + wall, bE = c.b0 + wall, Rv = bE * Math.sqrt(1 - c.zt * c.zt / (aE * aE)), rhoE = c.b0 * Math.sqrt(1 - c.zt * c.zt / (c.a0 * c.a0)), Kf = P.Kf;
    function rhoEpi(z) { var q = 1 - Math.pow((z - zc) / aE, 2); return q > 0 ? bE * Math.sqrt(q) : 0; }
    function circ(x0, y0, R) { return function (th) { return [x0 + R * Math.cos(th), y0 + R * Math.sin(th)]; }; }
    /* punti equispaziati in lunghezza d'arco su un tratto di curva fra due angoli, estremi inclusi */
    function arcPts(fn, t0, t1, n) {
      var m = 240, Pq = [], s = [0], q, out = [];
      for (q = 0; q <= m; q++) Pq.push(fn(t0 + (t1 - t0) * q / m));
      for (q = 1; q <= m; q++) s.push(s[q - 1] + Math.hypot(Pq[q][0] - Pq[q - 1][0], Pq[q][1] - Pq[q - 1][1]));
      if (n == null) return s[m];
      for (var a = 0; a < n; a++) { var t = s[m] * a / (n - 1); q = 1; while (q < m && s[q] < t) q++; var f = (t - s[q - 1]) / Math.max(s[q] - s[q - 1], 1e-300); out.push([Pq[q - 1][0] + f * (Pq[q][0] - Pq[q - 1][0]), Pq[q - 1][1] + f * (Pq[q][1] - Pq[q - 1][1])]); }
      return out;
    }
    function rigid(x, y, z, sp, mask, nrm) { var n = st.addPoint(x, y, z); st.tether(n, Kf * sp * sp); if (mask) st.hat[n] = mask; if (nrm) st.slip(n, nrm[0], nrm[1], nrm[2]); return n; }

    /* --- orli del ventricolo sinistro alla base --- */
    var KtRim = 1.8e6 * ds * sc;
    for (l = 0; l < nl; l++) c.ringIdx(l, c.J).forEach(function (n) { st.tether(n, KtRim); });
    var epi = []; for (k = (nl - 1) * c.perLayer; k < nl * c.perLayer; k++) epi.push(k);

    /* --- ventricolo destro --- */
    var RV = { x: xL + 2.4, p: 3.9, q: 3.4, r: 4.6, zc: zc + 0.9, m: 3, w: 0.45 }, rvRows = [[], []], rvTri = [[], []], seam = [], rvN = [];
    function rvShape(z, gr) { var q = 1 - Math.pow((z - RV.zc) / (RV.r + gr), 2), f = q > 0 ? Math.sqrt(q) : 0; return shp(RV.x, yL, (RV.p + gr) * f, (RV.q + gr) * f, RV.m); }
    function rvArc(z, gr) {   /* tratto dell'anello esterno all'epicardio del ventricolo sinistro: angoli estremi */
      var fn = shpFn(rvShape(z, gr)), re = rhoEpi(z), out = function (t) { var p = fn(t); return Math.hypot(p[0] - xL, p[1] - yL) - re; };
      if (!(out(0) > 0.05)) return null;
      function cross(sg) { var t = 0, st2 = 0.01 * sg, a, b, q; while (Math.abs(t) < Math.PI && out(t + st2) > 0) t += st2; if (Math.abs(t) >= Math.PI) return sg * Math.PI; a = t; b = t + st2; for (q = 0; q < 40; q++) { var mm = 0.5 * (a + b); if (out(mm) > 0) a = mm; else b = mm; } return a; }
      return { fn: fn, t0: cross(-1), t1: cross(1) };
    }
    var psiT = Math.acos(-(zb - RV.zc) / RV.r), mer = function (ps) { return [RV.p * Math.sin(ps), -RV.r * Math.cos(ps)]; }, merLen = arcPts(function (t) { return mer(t); }, 0, psiT), JR = Math.max(4, Math.round(merLen / ds));
    var psis = arcPts(function (t) { return [t, 0]; }, 0, psiT, JR + 1).map(function (q, n) { return n / JR; });   /* frazioni uniformi */
    /* frazioni di ψ a passi uniformi di lunghezza d'arco sul meridiano */
    (function () { var m = 400, s = [0], q; for (q = 1; q <= m; q++) { var a = mer(psiT * (q - 1) / m), b = mer(psiT * q / m); s.push(s[q - 1] + Math.hypot(b[0] - a[0], b[1] - a[1])); } for (j = 0; j <= JR; j++) { var t = s[m] * j / JR; q = 1; while (q < m && s[q] < t) q++; psis[j] = (q - 1 + (t - s[q - 1]) / Math.max(s[q] - s[q - 1], 1e-300)) / m; } })();
    for (j = 0; j <= JR; j++) {
      var ok = true, rowsJ = [];
      for (g = 0; g < 2; g++) { var gr = g * RV.w, pT = Math.acos(-(zb - RV.zc) / (RV.r + gr)), z = j === JR ? zb : RV.zc - (RV.r + gr) * Math.cos(pT * psis[j]), arc = rvArc(z, gr); if (!arc) { ok = false; break; } rowsJ.push({ z: z, arc: arc }); }
      if (!ok) continue;
      var nn = Math.max(2, Math.round(arcPts(rowsJ[0].arc.fn, rowsJ[0].arc.t0, rowsJ[0].arc.t1) / ds) + 1);
      for (g = 0; g < 2; g++) {
        var pp = arcPts(rowsJ[g].arc.fn, rowsJ[g].arc.t0, rowsJ[g].arc.t1, nn), row = { idx: [], t: [], z: rowsJ[g].z, arc: rowsJ[g].arc };
        for (i = 0; i < nn; i++) { row.idx.push(st.addPoint(pp[i][0], pp[i][1], rowsJ[g].z)); row.t.push(i / (nn - 1)); }
        rvRows[g].push(row); rvN[g] = (rvN[g] || 0) + nn;
      }
    }
    var rvCen = [xL + 4.6, yL, zc + 1.0];
    for (g = 0; g < 2; g++) {
      var R = rvRows[g];
      for (j = 0; j + 1 < R.length; j++) zipOpen(R[j].idx, R[j].t, R[j + 1].idx, R[j + 1].t, rvTri[g]);
      orient(st, rvTri[g], rvCen);
      R.forEach(function (row, q) { if (q === 0) row.idx.forEach(function (n) { seam.push(n); }); else { seam.push(row.idx[0], row.idx[row.idx.length - 1]); } });
      R[R.length - 1].idx.forEach(function (n) { st.tether(n, 1.8e6 * ds * 0.5); });
      /* fibre: direzione circonferenziale = tangente orizzontale alla superficie; elica +βR all'interno, -βR all'esterno */
      var be = (g === 0 ? 1 : -1) * P.betaR * Math.PI / 180, cb = Math.cos(be), sb = Math.sin(be), T = rvTri[g];
      for (k = 0; k < T.length; k += 3) {
        var A = T[k], B = T[k + 1], C = T[k + 2], ux = st.x[B] - st.x[A], uy = st.y[B] - st.y[A], uz = st.z[B] - st.z[A], vx = st.x[C] - st.x[A], vy = st.y[C] - st.y[A], vz = st.z[C] - st.z[A];
        var nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, n2 = Math.hypot(nx, ny, nz); if (!(n2 > 1e-12)) continue; nx /= n2; ny /= n2; nz /= n2;
        var ex = -ny, ey = nx, el = Math.hypot(ex, ey); if (el < 1e-6) { ex = 0; ey = 1; el = 1; } ex /= el; ey /= el;
        var mx = ny * 0 - nz * ey, my = nz * ex - nx * 0, mz = nx * ey - ny * ex;
        var fm = st.fiber(A, B, C, [cb * ex + sb * mx, cb * ey + sb * my, sb * mz], { Ea: P.EaR, la: P.la, Ep: P.EpFR, r0: 1, g: gV }); if (fm) fm.rv = true;
        if (P.kx > 0) { var fx = st.fiber(A, B, C, [-sb * ex + cb * mx, -sb * ey + cb * my, cb * mz], { Ea: P.kx * P.EaR, la: P.la, g: gV }); if (fx) { fx.cross = true; fx.rv = true; } }
      }
      matrixLinks(st, T, P.EpmR, 'matrice');
    }
    /* traliccio fra i due gusci (stessa numerazione dei punti) e sutura all'epicardio del ventricolo sinistro */
    (function () {
      var a = [], b = []; rvRows[0].forEach(function (r) { r.idx.forEach(function (n) { a.push(n); }); }); rvRows[1].forEach(function (r) { r.idx.forEach(function (n) { b.push(n); }); });
      var map = {}; for (k = 0; k < a.length; k++) { map[a[k]] = b[k]; st.link(a[k], b[k], { Ep: P.EtrR * 0.866 * ds * ds, kind: 'radiale' }); }
      var pts = []; for (k = 0; k < st.x.length; k++) pts.push([st.x[k], st.y[k], st.z[k]]);
      edges(pts, rvTri[0]).forEach(function (e) { var w = P.EtrR * e.area / 6; st.link(e.i, map[e.j], { Ep: w, kind: 'traliccio' }); st.link(e.j, map[e.i], { Ep: w, kind: 'traliccio' }); });
      seam.forEach(function (i) { var best = [], d; for (k = 0; k < epi.length; k++) { d = st.dist(i, epi[k]); best.push([d, epi[k]]); } best.sort(function (p, q) { return p[0] - q[0]; }); for (k = 0; k < 2; k++) { var L0 = Math.max(best[k][0], 0.03); st.link(i, best[k][1], { Ep: 4.0e5 * L0, L0: L0, kind: 'sutura' }); } });
    })();
    st.surfaces.push({ name: 'ventricolo destro, endocardio', tri: rvTri[0], style: 'muscle', layer: 0, nLayers: 2, part: 'rv' }, { name: 'ventricolo destro, epicardio', tri: rvTri[1], style: 'muscle', layer: 1, nLayers: 2, part: 'rv' });

    /* --- scheletro fibroso: vestiboli e piano valvolare --- */
    var nC = Math.max(2, Math.round(Hc / dr)), planeNodes = [], colTri = [], rig = [];
    /* vestibolo sinistro: cilindro di raggio pari all'epicardio alla base; ripiano sopra lo spessore della parete */
    var cyl = []; for (k = 0; k <= nC; k++) cyl.push(ringOn(st, circ(xL, yL, Rv), zb + k * Hc / nC, dr, k % 2, Kf));
    for (k = 0; k < nC; k++) zip(cyl[k], cyl[k].off, cyl[k + 1], cyl[k + 1].off, colTri);
    slipRigid(st, colTri, [cyl[0], cyl[nC]]); cyl[nC].forEach(function (n) { planeNodes.push(n); });
    var nLd = Math.max(1, Math.round((Rv - rhoE) / dr)); for (k = 0; k < nLd; k++) ringOn(st, circ(xL, yL, rhoE + k * (Rv - rhoE) / nLd), zb, dr, k % 2, Kf);
    /* vestibolo destro: parete verticale sul contorno interno del ventricolo destro, fra le due linee di sutura */
    var topArc = rvRows[0][rvRows[0].length - 1].arc, nRc = Math.max(3, Math.round(arcPts(topArc.fn, topArc.t0, topArc.t1) / dr) + 1), rcRows = [], rcTri = [], tU = [];
    for (i = 0; i < nRc; i++) tU.push(i / (nRc - 1));
    var pc = arcPts(topArc.fn, topArc.t0, topArc.t1, nRc);
    for (k = 0; k <= nC; k++) { var rw = []; for (i = 0; i < nRc; i++) rw.push(rigid(pc[i][0], pc[i][1], zb + k * Hc / nC, dr, 0, null)); rcRows.push(rw); }
    for (k = 0; k < nC; k++) zipOpen(rcRows[k], tU, rcRows[k + 1], tU, rcTri);
    slipRigid(st, rcTri, [rcRows[0], rcRows[nC], rcRows.map(function (r) { return r[0]; }), rcRows.map(function (r) { return r[nRc - 1]; })]);
    rcRows[nC].forEach(function (n) { planeNodes.push(n); });
    st.surfaces.push({ name: 'vestiboli', tri: colTri.concat(rcTri), style: 'plate' });

    /* --- valvole e radici --- */
    var AO = { x: xL + 0.9, y: yL - 1.5, Ra: 1.35, Hv: 1.7, Hs: 2.9, Hr: 3.4 }, PU = { x: xL + 4.45, y: yL - 1.6, Ra: 1.3, Hv: 1.65, Hs: 2.8, Hr: 3.3 };
    var MI = { an: shp(xL - 0.2, yL + 1.45, 1.9, 1.25), fe: shp(xL - 0.15, yL + 0.65, 1.6, 0.8), major: 'x', Lm: 1.7, dc: 0.8, Lc: 1.5 }, TR = { an: shp(xL + 4.6, yL + 1.5, 1.25, 1.3), fe: shp(xL + 4.6, yL + 1.2, 0.95, 1.0), major: 'y', Lm: 1.5, dc: 0.7, Lc: 1.4 };
    function sl(o, name) { return semilunar(st, { x: o.x, y: o.y, z: zv, Ra: o.Ra, Hv: o.Hv, bulge: 0.2, Bs: 0.45, Hs: o.Hs, Hr: o.Hr, th0: Math.PI / 2, ds: dr, dv: dv, Kf: Kf, slipWall: true, hat: true, Kvo: P.Kvo, Kvc: P.Kvc, rmax: P.rmax, name: name, up: pts5(o.x, o.y, zv - 0.45, 0.5), dn: pts5(o.x, o.y, zv + o.Hv + 0.5, 0.5) }); }
    function av(o, name) { return avValve(st, { an: o.an, fe: o.fe, major: o.major, z: zv, Lm: o.Lm, dc: o.dc, Lc: o.Lc, dv: dv, dr: dr, Kf: Kf, hat: true, Kvo: P.Kvo, Kvc: P.Kvc, rmax: P.rmaxAV, zeta0: P.avZeta0, name: name, up: pts5(o.an.cx, o.an.cy, zv + 0.6, 0.5), dn: pts5(o.fe.cx, o.fe.cy, zv - o.Lm - 0.4, 0.4) }); }
    var vMi = av(MI, 'valvola mitrale'), vAo = sl(AO, 'valvola aortica'), vTr = av(TR, 'valvola tricuspide'), vPu = sl(PU, 'valvola polmonare');
    [vMi.ring, vAo.rings[0], vTr.ring, vPu.rings[0]].forEach(function (r) { r.forEach(function (n) { planeNodes.push(n); }); });
    st.surfaces.push({ name: 'radice aortica', tri: vAo.wallTri.concat(vAo.capTri), style: 'aorta' }, { name: 'tronco polmonare', tri: vPu.wallTri.concat(vPu.capTri), style: 'pulmonary' },
      { name: 'valvola mitrale', tri: vMi.leafTri, style: 'valve' }, { name: 'valvola aortica', tri: vAo.leafTri, style: 'valve' }, { name: 'valvola tricuspide', tri: vTr.leafTri, style: 'valve' }, { name: 'valvola polmonare', tri: vPu.leafTri, style: 'valve' });

    /* --- atri: cupola elastica sul lato posteriore, divisa dal setto interatriale --- */
    var foot = shp(xL + 1.85, yL + 1.6, 4.3, 1.6, 3), s0 = 0.9, cA = 2.4, e0 = cA * Math.sqrt(1 - s0 * s0), zcA = zv + e0, Ah = foot.a / s0, Bh = foot.b / s0, pAT = Math.acos(-e0 / cA);
    function domeShape(ps) { var f = Math.sin(ps); return shp(foot.cx, foot.cy, Ah * f, Bh * f, foot.m); }
    var dPs = [], dRings = [], domeTri = [];
    (function () { var m = 400, s = [0], q, mA = function (t) { return [Ah * Math.sin(t), cA * Math.cos(t)]; }; for (q = 1; q <= m; q++) { var a = mA(pAT * (q - 1) / m), b = mA(pAT * q / m); s.push(s[q - 1] + Math.hypot(b[0] - a[0], b[1] - a[1])); } var JA = Math.max(4, Math.round(s[m] / ds)); for (j = 0; j <= JA; j++) { var t = s[m] * j / JA; q = 1; while (q < m && s[q] < t) q++; dPs.push(pAT * (q - 1 + (t - s[q - 1]) / Math.max(s[q] - s[q - 1], 1e-300)) / m); } })();
    var pole = st.addPoint(foot.cx, foot.cy, zcA + cA);
    for (j = 1; j < dPs.length; j++) { var last = j === dPs.length - 1, rg = ringOn(st, shpFn(domeShape(dPs[j])), last ? zv : zcA + cA * Math.cos(dPs[j]), ds, j % 2, 0); dRings.push(rg); if (last) rg.forEach(function (n) { st.tether(n, Kf * ds * ds); planeNodes.push(n); }); }
    for (i = 0; i < dRings[0].length; i++) domeTri.push(pole, dRings[0][i], dRings[0][(i + 1) % dRings[0].length]);
    for (j = 0; j + 1 < dRings.length; j++) zip(dRings[j], dRings[j].off, dRings[j + 1], dRings[j + 1].off, domeTri);
    orient(st, domeTri, [foot.cx, foot.cy, zv + 1.0]); matrixLinks(st, domeTri, P.Eatr, 'atrio');
    var domeNodes = [pole]; dRings.forEach(function (r) { r.forEach(function (n) { domeNodes.push(n); }); });
    var xs = xL + 2.5, sRows = [], septTri = [], sEdge = [];
    for (k = 0; ; k++) {
      var zz = zv + k * ds; if (zz >= zcA + cA) break; var sn = Math.sqrt(Math.max(0, 1 - Math.pow((zz - zcA) / cA, 2))), ax = Ah * sn, by = Bh * sn, qx = Math.abs(xs - foot.cx) / ax; if (!(qx < 1)) break;
      var Y = by * Math.pow(1 - Math.pow(qx, foot.m), 1 / foot.m); if (Y < 0.5 * ds) break;
      var ns = Math.max(2, Math.round(2 * Y / ds) + 1), rw2 = { idx: [], t: [] };
      for (i = 0; i < ns; i++) { rw2.idx.push(st.addPoint(xs, foot.cy - Y + 2 * Y * i / (ns - 1), zz)); rw2.t.push(i / (ns - 1)); }
      if (k === 0) rw2.idx.forEach(function (n) { st.tether(n, Kf * ds * ds); planeNodes.push(n); });
      sRows.push(rw2);
    }
    for (k = 0; k + 1 < sRows.length; k++) zipOpen(sRows[k].idx, sRows[k].t, sRows[k + 1].idx, sRows[k + 1].t, septTri);
    sRows.forEach(function (r, q) { if (q === sRows.length - 1) r.idx.forEach(function (n) { sEdge.push(n); }); else if (q > 0) sEdge.push(r.idx[0], r.idx[r.idx.length - 1]); });
    matrixLinks(st, septTri, P.Eatr, 'setto');
    sEdge.forEach(function (n) { var best = [], d; for (k = 0; k < domeNodes.length; k++) { d = st.dist(n, domeNodes[k]); best.push([d, domeNodes[k]]); } best.sort(function (p, q) { return p[0] - q[0]; }); for (k = 0; k < 2; k++) { var L0 = Math.max(best[k][0], 0.03); st.link(n, best[k][1], { Ep: 2.0e5 * L0, L0: L0, kind: 'sutura' }); } });
    st.surfaces.push({ name: 'atri', tri: domeTri, style: 'atrium' }, { name: 'setto interatriale', tri: septTri, style: 'septum' });

    /* --- piano valvolare: reticolo esagonale di punti rigidi, con delta stretta nel piano; vincola solo la velocità verticale --- */
    var rvBase = rvShape(zb, 0), nPlate = 0, yy, xx, row2 = 0, areaRV = 0;
    function inRV(x, y) { return shpVal(rvBase, x, y) < 1 && Math.hypot(x - xL, y - yL) > Rv; }
    function inPlate(x, y) { return Math.hypot(x - xL, y - yL) < Rv || inRV(x, y) || shpVal(foot, x, y) < 1; }
    function inHole(x, y) { return Math.hypot(x - AO.x, y - AO.y) < AO.Ra + 0.45 * dr || Math.hypot(x - PU.x, y - PU.y) < PU.Ra + 0.45 * dr || shpVal(MI.an, x, y, 0.45 * dr) < 1 || shpVal(TR.an, x, y, 0.45 * dr) < 1; }
    for (yy = yL - 4.2; yy < yL + 4.2; yy += dr * 0.8660254, row2++) for (xx = xL - 3.6 + (row2 % 2) * 0.5 * dr; xx < xL + 7.2; xx += dr) {
      if (inRV(xx, yy)) areaRV += 0.8660254 * dr * dr;
      if (!inPlate(xx, yy) || inHole(xx, yy)) continue;
      var near = false; for (k = 0; k < planeNodes.length && !near; k++) { var pn = planeNodes[k]; if (Math.abs(st.x[pn] - xx) < 0.6 * dr && Math.abs(st.y[pn] - yy) < 0.6 * dr && Math.hypot(st.x[pn] - xx, st.y[pn] - yy) < 0.6 * dr) near = true; }
      if (near) continue;
      rigid(xx, yy, zv, dr * 0.9306, 3, [0, 0, 1]); nPlate++;
    }

    /* --- serbatoi --- */
    var tRamp = 0.08, wk = { P: P.Part * MMHG }, wkP = { P: P.Ppa * MMHG }, la = { P: (P.Pven - 2.5) * MMHG }, ra = { P: (P.PvenR - 1.5) * MMHG }, act = c.act, actA = c.actA;
    var sources = [
      { name: 'vene polmonari', x: MI.an.cx, y: MI.an.cy, z: zv + 1.75, r: 0.45, w: 0.3, R: P.Rpv, diode: 0, P: function (t) { return (la.P + P.dPatr * MMHG * actA(t)) * smooth01(t / tRamp); }, update: function (dt, Q) { la.P += dt * ((P.Pven * MMHG - la.P) / P.Rven - Q) / P.Cla; } },
      { name: 'aorta', x: AO.x, y: AO.y, z: zv + AO.Hr - 0.7, r: 0.25, w: 0.3, R: P.Rc, diode: 0, P: function (t) { return wk.P * smooth01(t / tRamp); }, update: function (dt, Q) { wk.P += dt * (-Q - wk.P / P.Rp) / P.Cwk; } },
      { name: 'vene cave', x: TR.an.cx, y: TR.an.cy, z: zv + 1.75, r: 0.45, w: 0.3, R: P.Rpv, diode: 0, P: function (t) { return (ra.P + P.dPatrR * MMHG * actA(t)) * smooth01(t / tRamp); }, update: function (dt, Q) { ra.P += dt * ((P.PvenR * MMHG - ra.P) / P.RvenR - Q) / P.Cra; } },
      { name: 'arteria polmonare', x: PU.x, y: PU.y, z: zv + PU.Hr - 0.7, r: 0.25, w: 0.3, R: P.RcP, diode: 0, P: function (t) { return wkP.P * smooth01(t / tRamp); }, update: function (dt, Q) { wkP.P += dt * (-Q - (wkP.P - P.Pven * MMHG) / P.RpP) / P.CwkP; } }
    ];

    /* --- misure --- */
    var Emax = P.Ea + P.EpF + 2 * P.Epm, dt = P.dtScale * 2.0 * Math.sqrt(P.rho * h * h * h / Emax), endo = c.layerTri[0];
    var septal = []; (function () { var T = c.layerTri[nl - 1], q; for (q = 0; q < T.length; q += 3) { var gx = (st.x[T[q]] + st.x[T[q + 1]] + st.x[T[q + 2]]) / 3, gy = (st.y[T[q]] + st.y[T[q + 1]] + st.y[T[q + 2]]) / 3, gz = (st.z[T[q]] + st.z[T[q + 1]] + st.z[T[q + 2]]) / 3; if (shpVal(rvShape(gz, 0), gx, gy) < 1) septal.push(T[q], T[q + 1], T[q + 2]); } orient(st, septal, rvCen); })();
    var rvSurf = rvTri[0].concat(septal), VvesL = Math.PI * Rv * Rv * Hc, VvesR = areaRV * Hc, sgL = null, sgR = null, sgA = null, V0 = null;
    function quad(fnIn, x0, y0, R) { var p = [], sp = h / 2, x, y; for (y = y0 - R; y <= y0 + R; y += sp) for (x = x0 - R; x <= x0 + R; x += sp) if (fnIn(x, y)) p.push([x, y]); return p; }
    var qAo = quad(function (x, y) { return Math.hypot(x - AO.x, y - AO.y) < AO.Ra; }, AO.x, AO.y, AO.Ra), qPu = quad(function (x, y) { return Math.hypot(x - PU.x, y - PU.y) < PU.Ra; }, PU.x, PU.y, PU.Ra);
    var qMi = quad(function (x, y) { return shpVal(MI.an, x, y) < 1; }, MI.an.cx, MI.an.cy, 2.0), qTr = quad(function (x, y) { return shpVal(TR.an, x, y) < 1; }, TR.an.cx, TR.an.cy, 1.6);
    function flux(S, pts) { var q = 0, w = S.u[2], k; for (k = 0; k < pts.length; k++) q += S.sample(w, pts[k][0], pts[k][1], zv); return q * h * h / 4; }
    var ringA = c.ringIdx(nl - 1, Math.max(1, Math.round(0.25 * c.J))), sA = 0.1 * c.J, jA = Math.min(c.J - 1, Math.floor(sA)), fA = sA - jA, ringLo = c.ringIdx(0, jA), ringHi = c.ringIdx(0, jA + 1), zA0 = null, th0 = null;
    function zRing(X, ring) { var q = 0, m; for (m = 0; m < ring.length; m++) q += X[3 * ring[m] + 2]; return q / ring.length; }
    var fibMain = []; st.fib.forEach(function (f, n) { if (!f.cross) fibMain.push(n); });
    var cords = vMi.cords.concat(vTr.cords);
    return {
      id: 'cuore4', name: 'Cuore a quattro camere', group: 'Modello cardiaco', units: 'cgs', cardiac: true, whole: true, par: P, st: st, sources: sources, period: c.Tc, act: act,
      descr: 'Cuore intero idealizzato: ventricolo sinistro e destro con il setto interventricolare, due atri con il setto interatriale, valvole mitrale, tricuspide, aortica e polmonare, radice aortica e tronco polmonare. Pareti a fibre contrattili, scheletro fibroso rigido, valvole a cinematica guidata dalla pressione calcolata; circolazione sistemica e polmonare a parametri concentrati.',
      cfg: { N: P.N, Ny: P.N / 2, Nz: P.N, L: P.L, rho: P.rho, mu: P.mu, dt: dt, kernel: P.kernel, dfib: P.dfib, filter: P.filter ? 400 : 0, kc: P.kc },
      camera: { target: [xL + 1.5, yL, zb - 1.6], dist: 33 }, slice: { axis: 1, pos: yL + 1.5 }, vscale: 60, pscale: MMHG, punit: 'mmHg',
      tracers: { inside: function (x, y, z) { if (z > zb - 0.4) return false; var dx = x - xL, dy = y - yL, dz = z - zc, a1 = c.a0 - 0.8 * h, b1 = c.b0 - 0.8 * h; if ((dx * dx + dy * dy) / (b1 * b1) + dz * dz / (a1 * a1) < 1) return true; return shpVal(rvShape(z, -0.8 * h), x, y) < 1 && Math.hypot(dx, dy) > rhoEpi(z) + 0.8 * h; }, spacing: 1.0, inflow: [0, 2], outflow: [1, 3], ball: true },
      geom: { cx: xL, cy: yL + 1.5, zb: zb, zv: zv, zApex: zc - c.a0, a: c.a0, b: c.b0, wall: wall, plate: { z: zv, outer: [shpPoly(shp(xL, yL, Rv, Rv, 2), 96), shpPoly(rvBase, 96), shpPoly(foot, 96)], holes: [shpPoly(shp(AO.x, AO.y, AO.Ra, AO.Ra), 48), shpPoly(shp(PU.x, PU.y, PU.Ra, PU.Ra), 48), shpPoly(MI.an, 64), shpPoly(TR.an, 64)] } },
      lines: [{ name: 'corde tendinee', idx: cords }], valves: st.valves.map(function (v) { return v.name; }),
      panels: { p: 'Cuore sinistro: pressioni (mmHg)', pr: 'Cuore destro: pressioni (mmHg)', v: 'Volumi ventricolari (mL)', q: 'Portate attraverso le valvole (mL/s)', z: 'Apertura delle valvole', w: 'Torsione (gradi) e accorciamento (%)', l: 'Difetto di bilancio di volume (mL)' },
      series: [
        { key: 'Plv', label: 'Ventricolo sinistro', unit: 'mmHg', panel: 'p' }, { key: 'Pao', label: 'Aorta', unit: 'mmHg', panel: 'p' }, { key: 'Pla', label: 'Atrio sinistro', unit: 'mmHg', panel: 'p' },
        { key: 'Prv', label: 'Ventricolo destro', unit: 'mmHg', panel: 'pr' }, { key: 'Ppa', label: 'Arteria polmonare', unit: 'mmHg', panel: 'pr' }, { key: 'Pra', label: 'Atrio destro', unit: 'mmHg', panel: 'pr' },
        { key: 'Vlv', label: 'Ventricolo sinistro', unit: 'mL', panel: 'v' }, { key: 'Vrv', label: 'Ventricolo destro', unit: 'mL', panel: 'v' },
        { key: 'Qmi', label: 'Mitrale', unit: 'mL/s', panel: 'q' }, { key: 'Qao', label: 'Aortica', unit: 'mL/s', panel: 'q' }, { key: 'Qtr', label: 'Tricuspide', unit: 'mL/s', panel: 'q' }, { key: 'Qpu', label: 'Polmonare', unit: 'mL/s', panel: 'q' },
        { key: 'zMi', label: 'Mitrale', unit: '', panel: 'z' }, { key: 'zAo', label: 'Aortica', unit: '', panel: 'z' }, { key: 'zTr', label: 'Tricuspide', unit: '', panel: 'z' }, { key: 'zPu', label: 'Polmonare', unit: '', panel: 'z' },
        { key: 'twist', label: 'Rotazione dell\'apice', unit: '°', panel: 'w' }, { key: 'short', label: 'Accorciamento longitudinale', unit: '%', panel: 'w' },
        { key: 'leak', label: 'Volume delle camere meno portate integrate', unit: 'mL', panel: 'l' }, { key: 'Vat', label: 'Volume degli atri', unit: 'mL', panel: null }, { key: 'act', label: 'Attivazione', unit: '', panel: null }, { key: 'Pwk', label: 'Serbatoio arterioso sistemico', unit: 'mmHg', panel: null }, { key: 'PwkP', label: 'Serbatoio arterioso polmonare', unit: 'mmHg', panel: null }, { key: 'lam', label: 'Allungamento medio delle fibre', unit: '', panel: null }
      ],
      info: { nRV: rvN[0] + rvN[1], nPlate: nPlate, nDome: domeNodes.length, VvesL: VvesL, VvesR: VvesR, Rv: Rv },
      live: function (S) { var f = st.fib, s; for (s = 0; s < f.length; s++) f[s].Ea = f[s].rv ? (f[s].cross ? P.kx * P.EaR : P.EaR) : sc * (f[s].cross ? P.kx * P.Ea : P.Ea); sources[1].R = P.Rc; sources[3].R = P.RcP; if (S) S.loadElements(); },
      measure: function (S) {
        var p = S.pressure(), X = S.X, m, s = 0, lam = 0, vL = volCap(X, endo, zb), vR = volCap(X, rvSurf, zb), vA = volCap(X, domeTri, zv);
        if (sgL === null) { sgL = vL < 0 ? -1 : 1; sgR = vR < 0 ? -1 : 1; sgA = vA < 0 ? -1 : 1; }
        vL = sgL * vL + VvesL; vR = sgR * vR + VvesR; vA *= sgA;
        var zA = (1 - fA) * zRing(X, ringLo) + fA * zRing(X, ringHi);
        if (V0 === null) { V0 = vL + vR + vA; zA0 = zA; th0 = ringA.map(function (n) { return Math.atan2(X[3 * n + 1] - yL, X[3 * n] - xL); }); }
        for (m = 0; m < ringA.length; m++) { var d = Math.atan2(X[3 * ringA[m] + 1] - yL, X[3 * ringA[m]] - xL) - th0[m]; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; s += d; }
        for (m = 0; m < fibMain.length; m++) lam += S.fLam[fibMain[m]];
        var V = st.valves;
        return { Plv: S.sample(p, xL, yL, zc + 0.3) / MMHG, Pao: S.sample(p, AO.x, AO.y, zv + AO.Hv + 0.6) / MMHG, Pla: S.sample(p, MI.an.cx, MI.an.cy, zv + 1.2) / MMHG,
          Prv: S.sample(p, xL + 4.5, yL, zc + 1.2) / MMHG, Ppa: S.sample(p, PU.x, PU.y, zv + PU.Hv + 0.6) / MMHG, Pra: S.sample(p, TR.an.cx, TR.an.cy, zv + 1.2) / MMHG,
          Vlv: vL, Vrv: vR, Vat: vA, Qmi: -flux(S, qMi), Qao: flux(S, qAo), Qtr: -flux(S, qTr), Qpu: flux(S, qPu), zMi: V[0].zeta, zAo: V[1].zeta, zTr: V[2].zeta, zPu: V[3].zeta,
          twist: s / ringA.length * 180 / Math.PI, short: 100 * (zA - zA0) / (zb - (zc - c.a0)), act: act(S.t), leak: vL + vR + vA - V0 - (S.Vsrc[0] + S.Vsrc[1] + S.Vsrc[2] + S.Vsrc[3]), Pwk: wk.P / MMHG, PwkP: wkP.P / MMHG, lam: fibMain.length ? lam / fibMain.length : 1 };
      }
    };
  }
  /* il cuore intero ha passo di griglia fisso (3 mm): 64 × 32 × 64 nodi su un dominio di 19,2 × 9,6 × 19,2 cm */
  function whole(par) { var q = merge(WHOLE_EXTRA, par); q.N = 64; q.L = 19.2; q.hs = 1; q.layers = 0; return heart(q); }

  /* ---------- banco prova della valvola semilunare ----------
     Camera rigida a monte e radice a valle, separate da una piastra con l'orifizio; due serbatoi impongono le
     pressioni: quella a monte fa un'onda sistolica, quella a valle resta a 80 mmHg. Si misurano la portata che
     attraversa la valvola, il salto di pressione ad apertura completa, il volume di chiusura e la perdita a valvola chiusa. */
  var BENCH_SL = { N: 32, hr: 0.5, hv: 0.5, Ra: 1.4, Hv: 1.75, bulge: 0.2, Bs: 0.45, Hs: 2.98, Hr: 4.0, Kv: 1.0e6, Kf: 6.0e6, mu: 0.04, rho: 1.0, Pao: 80, Ppk: 125, Rup: 15, Rdn: 70, wave: 'pulse', dP: 20, leaf: true, slipWall: true, slipLeaf: true, mob: 0.2, hat: true, fabric: false, Kvo: 0.012, Kvc: 0.012, rmax: 25, kernel: 'p4', dfib: true, dtScale: 1.0, filter: true, Edt: 9.0e5 };
  function benchSL(par) {
    var P = merge(BENCH_SL, par), N = P.N, L = 9.6, h = L / N, ds = P.hr * h, dv = P.hv * h, st = new IB3D.Structure(), cx = L / 2, cy = L / 2, zb = 9.0, Rc = Math.max(2.1, P.Ra + 0.95), Hc = 4.2, k;
    function circle(R) { return function (th) { return [cx + R * Math.cos(th), cy + R * Math.sin(th)]; }; }
    /* camera a monte: fondo, parete, piastra con l'orifizio */
    var nW = Math.round(Hc / ds), dzw = Hc / nW, wr = [], chTri = [], plTri = [];
    for (k = 0; k <= nW; k++) wr.push(ringOn(st, circle(Rc), zb - Hc + k * dzw, ds, k % 2, P.Kf));
    var chCap = [];
    for (k = 0; k < nW; k++) zip(wr[k], wr[k].off, wr[k + 1], wr[k + 1].off, chTri);
    capRings(st, circle(Rc), [cx, cy], zb - Hc, ds, wr[0], P.Kf, chCap, true);
    var v = semilunar(st, { x: cx, y: cy, z: zb, Ra: P.Ra, Hv: P.Hv, bulge: P.bulge, Bs: P.Bs, Hs: P.Hs, Hr: P.Hr, th0: 0, ds: ds, dv: dv, Kf: P.Kf, Kv: P.Kv, noLeaf: P.leaf === false, slipWall: P.slipWall, slipLeaf: P.slipLeaf, mob: P.mob, hat: P.hat, fabric: P.fabric, Kvo: P.Kvo, Kvc: P.Kvc, rmax: P.rmax, name: 'valvola',
      up: [[cx, cy, zb - 0.9], [cx + 0.5, cy, zb - 0.9], [cx - 0.5, cy, zb - 0.9], [cx, cy + 0.5, zb - 0.9], [cx, cy - 0.5, zb - 0.9]], dn: [[cx, cy, zb + P.Hv + 0.6], [cx + 0.5, cy, zb + P.Hv + 0.6], [cx - 0.5, cy, zb + P.Hv + 0.6], [cx, cy + 0.5, zb + P.Hv + 0.6], [cx, cy - 0.5, zb + P.Hv + 0.6]] });
    var nP = Math.max(1, Math.round((Rc - P.Ra) / ds)), prev = wr[nW];
    rigidHat = P.hat ? 3 : 0;
    for (k = 1; k < nP; k++) { var rg = ringOn(st, circle(Rc - k * (Rc - P.Ra) / nP), zb, ds, k % 2, P.Kf); zip(prev, prev.off, rg, rg.off, plTri); prev = rg; }
    rigidHat = 0;
    zip(prev, prev.off, v.rings[0], v.rings[0].off, plTri);
    /* pareti con scorrimento: la piastra vincola solo la velocità normale a sé; gli anelli di giunzione prendono la normale del tubo */
    if (P.slipWall) { slipRigid(st, plTri, [wr[nW], v.rings[0]]); slipRigid(st, chTri, [wr[0], wr[nW]]); slipRigid(st, chCap, [wr[0]]); }
    st.surfaces.push({ name: 'camera a monte', tri: chTri.concat(chCap), style: 'vessel' }, { name: 'piastra', tri: plTri, style: 'plate' }, { name: 'radice', tri: v.wallTri.concat(v.capTri), style: 'vessel' }, { name: 'lembi', tri: v.leafTri, style: 'valve' });
    var up = function (t) { var s = (t - 0.15) / 0.30; if (P.wave === 'steady') return (P.Pao + P.dP) * MMHG * smooth01(t / 0.06); return (5 * smooth01(t / 0.06) + (s > 0 && s < 1 ? P.Ppk * Math.pow(Math.sin(Math.PI * s), 2) : 0)) * MMHG; }, dn = function (t) { return P.Pao * MMHG * smooth01(t / 0.06); };
    var sources = [
      { name: 'serbatoio a monte', x: cx, y: cy, z: zb - 2.4, r: 0.6, w: 0.3, R: P.Rup, diode: 0, P: up },
      { name: 'serbatoio a valle', x: cx, y: cy, z: zb + P.Hr - 0.8, r: 0.25, w: 0.3, R: P.Rdn, diode: 0, P: dn }
    ];
    var dt = P.dtScale * 2.0 * Math.sqrt(P.rho * h * h * h / P.Edt);
    return {
      id: 'bancoSL', name: 'Valvola semilunare al banco', group: 'Validazione', units: 'cgs', par: P, st: st, sources: sources, tEnd: 0.6, valve: v,
      descr: 'Valvola a tre lembi nella sua radice con i seni, fra due serbatoi a pressione assegnata: a valle 80 mmHg, a monte un\'onda sistolica. Si leggono la portata, il salto di pressione a valvola aperta, il volume di chiusura e la perdita a valvola chiusa.',
      cfg: { N: N, Ny: N, Nz: 2 * N, L: L, rho: P.rho, mu: P.mu, dt: dt, kernel: P.kernel, dfib: P.dfib, filter: P.filter ? 400 : 0 },
      camera: { target: [cx, cy, zb], dist: 30 }, slice: { axis: 1, pos: cy }, vscale: 150, pscale: MMHG, punit: 'mmHg',
      panels: { p: 'Pressioni (mmHg)', q: 'Portata attraverso la valvola (mL/s)', a: 'Apertura (frazione dell\'area dell\'anello)', l: 'Bilancio di volume (mL)' },
      series: [{ key: 'Pup', label: 'Pressione a monte', unit: 'mmHg', panel: 'p' }, { key: 'Pdn', label: 'Pressione a valle', unit: 'mmHg', panel: 'p' }, { key: 'Q', label: 'Portata', unit: 'mL/s', panel: 'q' }, { key: 'open', label: 'Area fra i margini liberi', unit: '', panel: 'a' }, { key: 'zeta', label: 'Grado di apertura ζ', unit: '', panel: 'a' }, { key: 'leak', label: 'Volume immesso meno volume uscito', unit: 'mL', panel: 'l' }],
      measure: function (S) {
        var p = S.pressure(), X = S.X, A = 0, i, a, b, q;
        for (q = 0; q < v.free.length; q++) { var edge = v.free[q], ne = edge.length, cl = v.free.length === 1 ? ne : ne - 1; for (i = 0; i < cl; i++) { a = 3 * edge[i]; b = 3 * edge[(i + 1) % ne]; A += 0.5 * ((X[a] - cx) * (X[b + 1] - cy) - (X[b] - cx) * (X[a + 1] - cy)); } }
        return { Pup: S.sample(p, cx, cy, zb - 1.5) / MMHG, Pdn: S.sample(p, cx, cy, zb + P.Hs + 0.3) / MMHG, Q: S.Q[0], Qdn: -S.Q[1], open: A / (Math.PI * P.Ra * P.Ra), leak: S.Vsrc[0] + S.Vsrc[1], zeta: st.valves.length ? st.valves[0].zeta : 0 };
      }
    };
  }

/*</PARTI>*/
  var list = [
    { id: 'cuore4', name: 'Cuore a quattro camere', group: 'Modello cardiaco', make: whole },
    { id: 'heart', name: 'Ventricolo sinistro', group: 'Modello cardiaco', make: heart },
    { id: 'sphere', name: 'Membrana sferica in pressione', group: 'Validazione', make: sphere },
    { id: 'ellipsoid', name: 'Membrana ellissoidale in rilassamento', group: 'Validazione', make: ellipsoid },
    { id: 'bancoSL', name: 'Valvola semilunare al banco', group: 'Validazione', make: benchSL }
  ];
  function make(id, par) { for (var k = 0; k < list.length; k++) if (list[k].id === id) return list[k].make(par); throw new Error('caso sconosciuto: ' + id); }
  return { list: list, make: make, MMHG: MMHG, icosphere: icosphere, edges: edges, meshArea: meshArea, smooth01: smooth01, merge: merge, HEART_DEFAULTS: HEART_DEFAULTS, presets: [] };
}
var CASES3D = (typeof IB3D !== 'undefined') ? CASES3D_FACTORY(IB3D) : null;
if (typeof module !== 'undefined') module.exports = CASES3D_FACTORY;
