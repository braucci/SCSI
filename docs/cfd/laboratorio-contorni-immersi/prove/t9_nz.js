/* controlli del nucleo su griglia non cubica N × N × Nz: FFT, vortici di Taylor, dualità, membrana sferica con e senza sorgenti */
const IB = require('../moduli/cuore3d/js/core3d.js');
function rnd(seed) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647 - 0.5; }
(function () {
  const N = 8, Nz = 16, N3 = N * N * Nz, f = IB.FFT3(N, N, Nz), re = new Float64Array(N3), im = new Float64Array(N3), r = rnd(7);
  for (let k = 0; k < N3; k++) { re[k] = r(); im[k] = r(); }
  const a = re.slice(), b = im.slice(); f.f3(re, im, -1);
  let sr = 0, si = 0; const m = [3, 5, 11];
  for (let z = 0; z < Nz; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const ph = -2 * Math.PI * (m[0] * x / N + m[1] * y / N + m[2] * z / Nz), k = (z * N + y) * N + x; sr += a[k] * Math.cos(ph) - b[k] * Math.sin(ph); si += a[k] * Math.sin(ph) + b[k] * Math.cos(ph); }
  const kk = (m[2] * N + m[1]) * N + m[0];
  console.log('FFT 8x8x16 modo (3,5,11) err', Math.hypot(re[kk] - sr, im[kk] - si).toExponential(2));
  f.f3(re, im, 1); let e = 0; for (let k = 0; k < N3; k++) e = Math.max(e, Math.abs(re[k] / N3 - a[k]), Math.abs(im[k] / N3 - b[k]));
  console.log('FFT andata/ritorno err', e.toExponential(2));
})();
function taylor(N, perm) {
  const Nz = 2 * N, L = 2 * Math.PI, nu = 0.1, T = 0.5, dt = 0.25 * (L / N), st = new IB.Structure();
  const S = new IB.Solver({ N, Nz, L, rho: 1, mu: nu, dt: T / Math.round(T / dt), kernel: 'p4', dfib: false }, st, []), h = L / N;
  function ex(x, y, t) { const e = Math.exp(-2 * nu * t); return [-Math.cos(x) * Math.sin(y) * e, Math.sin(x) * Math.cos(y) * e]; }
  for (let l = 0; l < Nz; l++) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const c = [i * h, j * h, l * h], q = ex(c[perm[0]], c[perm[1]], 0), k = (l * N + j) * N + i; S.u[perm[0]][k] = q[0]; S.u[perm[1]][k] = q[1]; }
  const ns = Math.round(T / S.dt); for (let n = 0; n < ns; n++) S.step();
  let e = 0, ew = 0, ep = 0; const p = S.pressure(), e2 = Math.exp(-4 * nu * (S.t - 0.5 * S.dt));
  for (let l = 0; l < Nz; l++) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const c = [i * h, j * h, l * h], q = ex(c[perm[0]], c[perm[1]], S.t), k = (l * N + j) * N + i;
    e = Math.max(e, Math.abs(S.u[perm[0]][k] - q[0]), Math.abs(S.u[perm[1]][k] - q[1])); ew = Math.max(ew, Math.abs(S.u[perm[2]][k]));
    ep = Math.max(ep, Math.abs(p[k] + 0.25 * (Math.cos(2 * c[perm[0]]) + Math.cos(2 * c[perm[1]])) * e2));
  }
  return [e, ew, ep];
}
for (const perm of [[0, 1, 2], [1, 2, 0], [2, 0, 1]]) { let prev = null; for (const N of [16, 32]) { const r = taylor(N, perm); console.log('Taylor N x N x 2N, assi', perm.join(''), 'N', N, 'err u', r[0].toExponential(3), 'terza comp', r[1].toExponential(1), 'err p', r[2].toExponential(3), prev ? 'ordine u ' + Math.log2(prev[0] / r[0]).toFixed(2) + ' p ' + Math.log2(prev[2] / r[2]).toFixed(2) : ''); prev = r; } }
function duality(kernel, dfib) {
  const N = 16, Nz = 32, L = 1, st = new IB.Structure(), r = rnd(11);
  for (let m = 0; m < 40; m++) st.addPoint(0.2 + 0.6 * (r() + 0.5), 0.2 + 0.6 * (r() + 0.5), 0.1 + 1.8 * (r() + 0.5));
  const S = new IB.Solver({ N, Nz, L, rho: 1, mu: 0.01, dt: 1e-3, kernel, dfib }, st, []), N3 = N * N * Nz, h = L / N;
  const w = [0, 1, 2].map(() => { const a = new Float64Array(N3); for (let k = 0; k < N3; k++) a[k] = r(); return a; });
  S.fwdPair(w[0], w[1], S.Wr[0], S.Wi[0], S.Wr[1], S.Wi[1]); S.fwdPair(w[2], null, S.Wr[2], S.Wi[2], null, null);
  S.hasForce = false; S.solve(1, 0, S.u, 0);
  const div = S.divergence(new Float64Array(N3)); let dm = 0; for (let k = 0; k < N3; k++) dm = Math.max(dm, Math.abs(div[k]));
  S.weights(S.X); S.interp(S.u, S.U);
  for (let m = 0; m < 3 * S.M; m++) S.G[m] = r();
  let lhs = 0; for (let m = 0; m < 3 * S.M; m++) lhs += S.G[m] * S.U[m];
  const G0 = S.G.slice(); S.forces = function () { this.G.set(G0); }; S.forces(); S.spread();
  let rhs = 0;
  if (dfib) {
    S.fwdPair(S.f[0], S.f[1], S.Fr[0], S.Fi[0], S.Fr[1], S.Fi[1]); S.fwdPair(S.f[2], null, S.Fr[2], S.Fi[2], null, null);
    S.fwdPair(S.c[0], S.c[1], S.Cr[0], S.Ci[0], S.Cr[1], S.Ci[1]); S.fwdPair(S.c[2], null, S.Cr[2], S.Ci[2], null, null); S.dfCorrection();
    const g = [0, 1, 2].map(() => new Float64Array(N3)), z = new Float64Array(N3);
    for (let c = 0; c < 3; c++) { for (let k = 0; k < N3; k++) { S.zr[k] = S.Cr[c][k]; S.zi[k] = S.Ci[c][k]; } S.invPair(S.zr.slice(), S.zi.slice(), null, null, g[c], null); }
    /* forza a divergenza nulla = P f + correzione: per u solenoidale conta solo la parte solenoidale */
    for (let c = 0; c < 3; c++) for (let k = 0; k < N3; k++) rhs += (g[c][k] + S.f[c][k]) * S.u[c][k] * h * h * h;
    // la parte P f - f è un gradiente e non lavora su u solenoidale; g contiene già (correzione - P f) + ...; si confronta quindi con Σ G·U a meno del gradiente
  } else for (let c = 0; c < 3; c++) for (let k = 0; k < N3; k++) rhs += S.f[c][k] * S.u[c][k] * h * h * h;
  return [dm, lhs, rhs];
}
for (const [k, d] of [['p4', false], ['k6', false]]) { const r = duality(k, d); console.log('dualità', k, d ? 'div. nulla' : 'convenzionale', '| max div', r[0].toExponential(1), '| ΣG·U', r[1].toFixed(12), '| Σh³f·u', r[2].toFixed(12), '| diff', Math.abs(r[1] - r[2]).toExponential(1)); }
/* membrana sferica in pressione nel dominio alto il doppio: stessa prova del caso di validazione */
function sphere(dfib, kernel) {
  const N = 32, Nz = 64, L = 1, st = new IB.Structure(), R = 0.25, kappa = 1;
  const fsrc = require('fs').readFileSync(require('path').join(__dirname, '../moduli/cuore3d/js/cases3d.js'), 'utf8');
  const C3 = new Function('IB3D', fsrc + '\nreturn CASES3D_FACTORY(IB3D);')(IB);
  const C = C3.make('sphere', { N, dfib, kernel });
  for (let m = 0; m < C.st.z.length; m++) C.st.z[m] += 0.37;          /* fuori dal centro, a cavallo della metà cubica */
  const S = new IB.Solver(Object.assign({}, C.cfg, { Nz }), C.st, []), tri = C.st.surfaces[0].tri, V0 = S.volume(tri);
  const ns = Math.round(1 / S.dt); for (let n = 0; n < ns; n++) S.step();
  const p = S.pressure(); return [Math.abs(S.volume(tri) - V0) / V0, S.umax, S.sample(p, 0.5, 0.5, 0.87) - S.sample(p, 0.03, 0.03, 1.6)];
}
for (const [d, k] of [[true, 'p4'], [false, 'p4']]) { const r = sphere(d, k); console.log('sfera 32x32x64', k, d ? 'div. nulla' : 'convenzionale', '| dV/V', r[0].toExponential(2), '| umax', r[1].toExponential(2), '| Δp', r[2].toFixed(3), '(esatto 8)'); }
/* tre lati diversi: N × 2N × 4N per i vortici di Taylor, 64 × 32 × 64 per la membrana sferica */
function taylor3(N, perm) {
  const Ny = 2 * N, Nz = 4 * N, L = 2 * Math.PI, nu = 0.1, T = 0.5, dt = 0.25 * (L / N), st = new IB.Structure();
  const S = new IB.Solver({ N, Ny, Nz, L, rho: 1, mu: nu, dt: T / Math.round(T / dt), kernel: 'p4', dfib: false }, st, []), h = L / N;
  function ex(x, y, t) { const e = Math.exp(-2 * nu * t); return [-Math.cos(x) * Math.sin(y) * e, Math.sin(x) * Math.cos(y) * e]; }
  for (let l = 0; l < Nz; l++) for (let j = 0; j < Ny; j++) for (let i = 0; i < N; i++) { const c = [i * h, j * h, l * h], q = ex(c[perm[0]], c[perm[1]], 0), k = (l * Ny + j) * N + i; S.u[perm[0]][k] = q[0]; S.u[perm[1]][k] = q[1]; }
  const ns = Math.round(T / S.dt); for (let n = 0; n < ns; n++) S.step();
  let e = 0, ew = 0, ep = 0; const p = S.pressure(), e2 = Math.exp(-4 * nu * (S.t - 0.5 * S.dt));
  for (let l = 0; l < Nz; l++) for (let j = 0; j < Ny; j++) for (let i = 0; i < N; i++) {
    const c = [i * h, j * h, l * h], q = ex(c[perm[0]], c[perm[1]], S.t), k = (l * Ny + j) * N + i;
    e = Math.max(e, Math.abs(S.u[perm[0]][k] - q[0]), Math.abs(S.u[perm[1]][k] - q[1])); ew = Math.max(ew, Math.abs(S.u[perm[2]][k]));
    ep = Math.max(ep, Math.abs(p[k] + 0.25 * (Math.cos(2 * c[perm[0]]) + Math.cos(2 * c[perm[1]])) * e2));
  }
  return [e, ew, ep];
}
for (const perm of [[0, 1, 2], [1, 2, 0], [2, 0, 1]]) { let prev = null; for (const N of [8, 16]) { const r = taylor3(N, perm); console.log('Taylor N x 2N x 4N, assi', perm.join(''), 'N', N, 'err u', r[0].toExponential(3), 'terza comp', r[1].toExponential(1), 'err p', r[2].toExponential(3), prev ? 'ordine u ' + Math.log2(prev[0] / r[0]).toFixed(2) + ' p ' + Math.log2(prev[2] / r[2]).toFixed(2) : ''); prev = r; } }
(function () {
  const fsrc = require('fs').readFileSync(require('path').join(__dirname, '../moduli/cuore3d/js/cases3d.js'), 'utf8');
  const C3 = new Function('IB3D', fsrc + '\nreturn CASES3D_FACTORY(IB3D);')(IB);
  for (const dfib of [true, false]) {
    const C = C3.make('sphere', { N: 32, dfib });
    for (let m = 0; m < C.st.z.length; m++) { C.st.z[m] += 0.61; C.st.x[m] += 0.52; }
    /* sorgente dentro la sfera e pozzo fuori, a portata nulla: verifica solo la coerenza delle tabelle delle sorgenti */
    const S = new IB.Solver(Object.assign({}, C.cfg, { N: 64, Ny: 32, Nz: 64, L: 2 }), C.st, []), tri = C.st.surfaces[0].tri, V0 = S.volume(tri);
    const ns = Math.round(1 / S.dt); for (let n = 0; n < ns; n++) S.step();
    const p = S.pressure(); console.log('sfera 64x32x64', dfib ? 'div. nulla' : 'convenzionale', '| dV/V', (Math.abs(S.volume(tri) - V0) / V0).toExponential(2), '| umax', S.umax.toExponential(2), '| Δp', (S.sample(p, 1.02, 0.5, 1.11) - S.sample(p, 0.05, 0.05, 0.1)).toFixed(3), '(esatto 8)');
  }
})();
