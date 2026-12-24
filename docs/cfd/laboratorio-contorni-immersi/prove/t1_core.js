/* controlli del nucleo 3D: FFT, coppie di trasformate, vortici di Taylor, dualità interpolazione/distribuzione */
const IB = require('../moduli/cuore3d/js/core3d.js');
function rnd(seed) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647 - 0.5; }

// 1. FFT: andata e ritorno, confronto con DFT diretta su un modo
(function () {
  const N = 16, N3 = N * N * N, f = IB.FFT3(N), re = new Float64Array(N3), im = new Float64Array(N3), r = rnd(7);
  for (let k = 0; k < N3; k++) { re[k] = r(); im[k] = r(); }
  const a = re.slice(), b = im.slice(); f.f3(re, im, -1);
  // DFT diretta nel modo (3,5,2)
  let sr = 0, si = 0; const m = [3, 5, 2];
  for (let z = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const ph = -2 * Math.PI * (m[0] * x + m[1] * y + m[2] * z) / N, k = (z * N + y) * N + x; sr += a[k] * Math.cos(ph) - b[k] * Math.sin(ph); si += a[k] * Math.sin(ph) + b[k] * Math.cos(ph); }
  const kk = (m[2] * N + m[1]) * N + m[0];
  f.f3(re, im, 1); let e = 0; for (let k = 0; k < N3; k++) e = Math.max(e, Math.abs(re[k] / N3 - a[k]), Math.abs(im[k] / N3 - b[k]));
  console.log('FFT andata/ritorno err', e.toExponential(2));
  const re2 = a.slice(), im2 = b.slice(); f.f3(re2, im2, -1);
  console.log('FFT modo (3,5,2) err', Math.hypot(re2[kk] - sr, im2[kk] - si).toExponential(2));
})();

// 2. vortici di Taylor (soluzione esatta 2D estesa in z e ruotata sugli assi), ordine di convergenza
function taylor(N, perm) {
  const L = 2 * Math.PI, nu = 0.1, T = 0.5, dt = 0.25 * (L / N) / 1, st = new IB.Structure();
  const S = new IB.Solver({ N, L, rho: 1, mu: nu, dt: T / Math.round(T / dt), kernel: 'p4', dfib: false }, st, []);
  const h = L / N;
  function ex(x, y, t) { const e = Math.exp(-2 * nu * t); return [-Math.cos(x) * Math.sin(y) * e, Math.sin(x) * Math.cos(y) * e]; }
  for (let l = 0; l < N; l++) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const c = [i * h, j * h, l * h], q = ex(c[perm[0]], c[perm[1]], 0), k = (l * N + j) * N + i;
    S.u[perm[0]][k] = q[0]; S.u[perm[1]][k] = q[1];
  }
  const ns = Math.round(T / S.dt); for (let n = 0; n < ns; n++) S.step();
  let e = 0, ew = 0;
  for (let l = 0; l < N; l++) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const c = [i * h, j * h, l * h], q = ex(c[perm[0]], c[perm[1]], S.t), k = (l * N + j) * N + i;
    e = Math.max(e, Math.abs(S.u[perm[0]][k] - q[0]), Math.abs(S.u[perm[1]][k] - q[1])); ew = Math.max(ew, Math.abs(S.u[perm[2]][k]));
  }
  // pressione
  const p = S.pressure(); let ep = 0; const e2 = Math.exp(-4 * nu * (S.t - 0.5 * S.dt));
  for (let l = 0; l < N; l++) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const c = [i * h, j * h, l * h], k = (l * N + j) * N + i; ep = Math.max(ep, Math.abs(p[k] + 0.25 * (Math.cos(2 * c[perm[0]]) + Math.cos(2 * c[perm[1]])) * e2)); }
  return [e, ew, ep];
}
for (const perm of [[0, 1, 2], [1, 2, 0], [2, 0, 1]]) {
  let prev = null;
  for (const N of [16, 32]) {
    const t0 = Date.now(), r = taylor(N, perm);
    console.log('Taylor assi', perm.join(''), 'N', N, 'err u', r[0].toExponential(3), 'terza comp', r[1].toExponential(1), 'err p', r[2].toExponential(3), prev ? 'ordine u ' + Math.log2(prev[0] / r[0]).toFixed(2) + ' p ' + Math.log2(prev[2] / r[2]).toFixed(2) : '', (Date.now() - t0) + ' ms');
    prev = r;
  }
}

// 3. dualità: Σ G·U = Σ h³ f·u, con e senza divergenza nulla, per un campo solenoidale casuale
function duality(kernel, dfib) {
  const N = 16, L = 1, st = new IB.Structure(), r = rnd(11);
  for (let m = 0; m < 40; m++) st.addPoint(0.2 + 0.6 * (r() + 0.5), 0.2 + 0.6 * (r() + 0.5), 0.2 + 0.6 * (r() + 0.5));
  const S = new IB.Solver({ N, L, rho: 1, mu: 0.01, dt: 1e-3, kernel, dfib }, st, []), N3 = N * N * N, h = L / N;
  // campo casuale reso solenoidale (rispetto a D) con una risoluzione a forza nulla: u = P w
  const w = [0, 1, 2].map(() => { const a = new Float64Array(N3); for (let k = 0; k < N3; k++) a[k] = r(); return a; });
  S.fwdPair(w[0], w[1], S.Wr[0], S.Wi[0], S.Wr[1], S.Wi[1]); S.fwdPair(w[2], null, S.Wr[2], S.Wi[2], null, null);
  S.hasForce = false; S.solve(1, 0, S.u, 0);                 // u = P w (alpha=1, beta=0), e A = rot^-1 u
  const div = S.divergence(new Float64Array(N3)); let dm = 0; for (let k = 0; k < N3; k++) dm = Math.max(dm, Math.abs(div[k]));
  S.weights(S.X); S.interp(S.u, S.U);
  for (let m = 0; m < 3 * S.M; m++) S.G[m] = r();
  let lhs = 0; for (let m = 0; m < 3 * S.M; m++) lhs += S.G[m] * S.U[m];
  S.spread();
  // forza totale in Fourier (convenzionale + correzione), poi prodotto con u tramite Parseval
  S.fwdPair(S.f[0], S.f[1], S.Fr[0], S.Fi[0], S.Fr[1], S.Fi[1]); S.fwdPair(S.f[2], null, S.Fr[2], S.Fi[2], null, null);
  if (dfib) { S.fwdPair(S.c[0], S.c[1], S.Cr[0], S.Ci[0], S.Cr[1], S.Ci[1]); S.fwdPair(S.c[2], null, S.Cr[2], S.Ci[2], null, null); S.dfCorrection(); }
  const ur = [0, 1, 2].map(() => new Float64Array(N3)), ui = [0, 1, 2].map(() => new Float64Array(N3));
  S.fwdPair(S.u[0], S.u[1], ur[0], ui[0], ur[1], ui[1]); S.fwdPair(S.u[2], null, ur[2], ui[2], null, null);
  let rhs = 0, rstd = 0;
  for (let c = 0; c < 3; c++) for (let k = 0; k < N3; k++) {
    const fr = S.Fr[c][k] + (dfib ? S.Cr[c][k] : 0), fi = S.Fi[c][k] + (dfib ? S.Ci[c][k] : 0);
    rhs += fr * ur[c][k] + fi * ui[c][k]; rstd += S.Fr[c][k] * ur[c][k] + S.Fi[c][k] * ui[c][k];
  }
  rhs *= h * h * h / N3; rstd *= h * h * h / N3;
  // confronto fra la velocità interpolata a divergenza nulla e quella convenzionale
  let dU = 0, Um = 0; if (dfib) { const U2 = new Float64Array(3 * S.M); S.dfib = false; S.interp(S.u, U2); S.dfib = true; for (let m = 0; m < 3 * S.M; m++) { dU = Math.max(dU, Math.abs(U2[m] - S.U[m])); Um = Math.max(Um, Math.abs(U2[m])); } }
  console.log('dualità', kernel, dfib ? 'div. nulla' : 'convenz. ', 'max|D·u|', dm.toExponential(1), 'ΣG·U', lhs.toFixed(10), 'Σf·u h³', rhs.toFixed(10), 'diff', Math.abs(lhs - rhs).toExponential(2), dfib ? '| max|U_df − U_conv| ' + dU.toExponential(2) + ' su ' + Um.toFixed(3) : '');
}
duality('p4', false); duality('k6', false); duality('p4', true); duality('k6', true);

// 4. tempi: un passo a 32³ e 64³ senza struttura
for (const N of [32, 64]) {
  const S = new IB.Solver({ N, L: 1, rho: 1, mu: 0.01, dt: 1e-3, kernel: 'p4', dfib: true }, new IB.Structure(), []);
  for (let k = 0; k < S.N3; k++) { S.u[0][k] = Math.sin(k); }
  const t0 = Date.now(), n = N === 32 ? 10 : 2; for (let i = 0; i < n; i++) S.step();
  console.log('tempo per passo, solo fluido, N =', N, ((Date.now() - t0) / n).toFixed(1), 'ms');
}
