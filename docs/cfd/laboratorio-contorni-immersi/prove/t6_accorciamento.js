/* Accorciamento longitudinale del ventricolo 3D: misure su anelli di punti a varie distanze dall'apice.
   Uso:  node prove/t6_accorciamento.js '<parametri JSON>' <tempo finale> <file di uscita> [istanti per le istantanee, separati da virgola]
   Per ogni strato scelto (endocardio, strato medio, epicardio) e a ogni campione scrive:
     gls   deformazione longitudinale globale (%): variazione della lunghezza del meridiano medio, dal polo all'orlo;
     gcs   deformazione circonferenziale (%) dell'anello a s = 0,6;
     w(s)  spostamento assiale medio (cm) dell'anello alla frazione di meridiano s = 0 (polo), 0,02 0,05 0,1 0,2 0,3 0,5 0,8.
   Le grandezze sono medie sull'anello e interpolate in s fra anelli contigui: non dipendono dal singolo nodo. */
const fs = require('fs');
const IB = require('../moduli/cuore3d/js/core3d.js'); const C = require('../moduli/cuore3d/js/cases3d.js')(IB);
const par = JSON.parse(process.argv[2] || '{}'), T = +(process.argv[3] || 0.8), outf = process.argv[4] || 'accorciamento.dat', snapT = (process.argv[5] || '').split(',').filter(x => x).map(Number);
const c = C.make('heart', par), S = new IB.Solver(c.cfg, c.st, c.sources), dt = c.cfg.dt, n = Math.round(T / dt), every = Math.max(1, Math.round(0.002 / dt)), m = c.mesh;
const SS = [0, 0.02, 0.05, 0.1, 0.2, 0.3, 0.5, 0.8], layers = [0, (m.nl - 1) >> 1, m.nl - 1], names = ['endo', 'medio', 'epi'];
function rings(l) { const X = S.X, r = [], z = []; for (let j = 0; j <= m.J; j++) { let sr = 0, sz = 0; for (let i = 0; i < m.nRing[j]; i++) { const k = 3 * (l * m.perLayer + m.first[j] + i); sr += Math.hypot(X[k] - m.cx, X[k + 1] - m.cy); sz += X[k + 2]; } r.push(sr / m.nRing[j]); z.push(sz / m.nRing[j]); } return { r, z }; }
function at(a, s) { const x = s * m.J, j = Math.min(m.J - 1, Math.floor(x)), f = x - j; return a[j] * (1 - f) + a[j + 1] * f; }
function meridian(R) { let L = 0; for (let j = 0; j < m.J; j++) L += Math.hypot(R.r[j + 1] - R.r[j], R.z[j + 1] - R.z[j]); return L; }
const ref = layers.map(l => { const R = rings(l); return { L: meridian(R), r6: at(R.r, 0.6), z: SS.map(s => at(R.z, s)) }; });
function diag() { const o = []; layers.forEach((l, q) => { const R = rings(l); o.push(100 * (meridian(R) / ref[q].L - 1), 100 * (at(R.r, 0.6) / ref[q].r6 - 1)); SS.forEach((s, k) => o.push(at(R.z, s) - ref[q].z[k])); }); return o; }
const keys = ['Plv', 'Pao', 'Pla', 'Vlv', 'Qao', 'Qmi', 'twist', 'short', 'act', 'leak'];
let head = 't ' + keys.join(' '); names.forEach(nm => { head += ' gls_' + nm + ' gcs_' + nm; SS.forEach(s => head += ' w' + nm + '_' + s); });
console.log('N', c.cfg.N, 'h', (c.cfg.L / c.cfg.N).toFixed(3), 'strati', m.nl, 'anelli', m.J, 'M', S.M, 'dt', dt.toExponential(3), 'passi', n, 'meridiano endo', ref[0].L.toFixed(4));
fs.writeFileSync(outf, head + '\n'); let buf = '', r = c.measure(S), t0 = Date.now(), ks = 0;
function snap() { const b = Buffer.from(new Float32Array(S.X).buffer); fs.writeFileSync(outf.replace(/\.dat$/, '') + '_t' + S.t.toFixed(3) + '.f32', b); }
if (snapT.length) { fs.writeFileSync(outf.replace(/\.dat$/, '') + '_mesh.json', JSON.stringify({ mesh: m, surfaces: c.st.surfaces.map(s => ({ name: s.name, layer: s.layer, style: s.style, tri: Array.from(s.tri) })), cfg: { N: c.cfg.N, L: c.cfg.L }, sources: c.sources.map(s => ({ x: s.x, y: s.y, z: s.z, r: s.r })) })); }
for (let i = 1; i <= n; i++) {
  S.step(); if (S.blown) { console.log('INSTABILE al passo', i); break; }
  while (ks < snapT.length && S.t >= snapT[ks] - 1e-9) { snap(); ks++; }
  if (i % every === 0 || i === n) { r = c.measure(S); buf += S.t.toFixed(6) + ' ' + keys.map(k => r[k].toPrecision(7)).join(' ') + ' ' + diag().map(v => v.toPrecision(6)).join(' ') + '\n'; }
  if (i % (50 * every) === 0 || i === n) { fs.appendFileSync(outf, buf); buf = ''; const d = diag(); console.log('t', S.t.toFixed(3), 'P', r.Plv.toFixed(1), 'V', r.Vlv.toFixed(1), 'accorciamento', r.short.toFixed(2), 'gls endo', d[0].toFixed(2), 'min', ((Date.now() - t0) / 60000).toFixed(1)); }
}
fs.appendFileSync(outf, buf);
