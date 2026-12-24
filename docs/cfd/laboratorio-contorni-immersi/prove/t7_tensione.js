/* Caso di prova della letteratura: membrana sferica con tensione superficiale (Bao, Donev, Griffith, McQueen e Peskin,
   J. Comput. Phys. 347 (2017), par. 5.4). Dominio periodico [0,1]^3, sfera di raggio R = 0,1 triangolata per suddivisione
   dell'icosaedro, energia γ·area con γ = 1, ρ = 1, μ = 0,05, Δt = h/4, fluido inizialmente in quiete (caso quasi statico)
   oppure u = (0, sin 4πx, 0) (caso dinamico). Soluzione di equilibrio: fluido in quiete, Δp = 2γ/R = 20.
   Uso:  node prove/t7_tensione.js <N> <suddivisioni> <df|std> <p4|k6> <tempo finale> <file di uscita> [din]
   Il passo dei marcatori è circa h con 4 suddivisioni a N = 128 (M = 2562), h/2 con 5 (M = 10242), h/4 con 6 (M = 40962). */
const fs = require('fs');
const IB = require('../moduli/cuore3d/js/core3d.js'); const C = require('../moduli/cuore3d/js/cases3d.js')(IB);
const N = +(process.argv[2] || 64), sub = +(process.argv[3] || 4), dfib = (process.argv[4] || 'df') === 'df', kernel = process.argv[5] || 'k6', T = +(process.argv[6] || 0.5), outf = process.argv[7] || 'tensione.dat', dyn = process.argv[8] === 'din';
const L = 1, R = 0.1, gamma = 1, h = L / N, dt = h / 4, ico = C.icosphere(sub), st = new IB.Structure();
ico.v.forEach(p => st.addPoint(0.5 + R * p[0], 0.5 + R * p[1], 0.5 + R * p[2]));
const tri = ico.tri; for (let k = 0; k < tri.length; k += 3) st.tension(tri[k], tri[k + 1], tri[k + 2], gamma);
const S = new IB.Solver({ N, L, rho: 1, mu: 0.05, dt, kernel, dfib, filter: 0 }, st, []);
if (dyn) { const u = S.u[1]; for (let l = 0; l < N; l++) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) u[(l * N + j) * N + i] = Math.sin(4 * Math.PI * i * h); }
const hs = Math.sqrt(4 * Math.PI * R * R / ico.v.length * 2 / Math.sqrt(3)), n = Math.round(T / dt), V0 = S.volume(tri), Vex = 4 / 3 * Math.PI * R * R * R;
console.log('N', N, 'h', h.toFixed(5), 'M', ico.v.length, 'hs/h', (hs / h).toFixed(2), dfib ? 'divergenza nulla' : 'convenzionale', kernel, 'dt', dt.toExponential(3), 'passi', n, 'V0/Vsfera', (V0 / Vex).toFixed(5));
fs.writeFileSync(outf, 't dV umax dp\n'); let t0 = Date.now(), buf = '';
for (let i = 1; i <= n; i++) {
  S.step(); if (S.blown) { console.log('INSTABILE', i); break; }
  const V = S.volume(tri), dV = Math.abs(V - V0) / V0; let dp = NaN;
  if (i % 8 === 0 || i === n) { const p = S.pressure(); dp = S.sample(p, 0.5, 0.5, 0.5) - S.sample(p, 0.05, 0.05, 0.05); }
  buf += S.t.toFixed(6) + ' ' + dV.toExponential(5) + ' ' + S.umax.toExponential(5) + ' ' + (isNaN(dp) ? 'nan' : dp.toFixed(5)) + '\n';
  if (i % 32 === 0 || i === n) { fs.appendFileSync(outf, buf); buf = ''; console.log('t', S.t.toFixed(4), 'dV', dV.toExponential(3), 'umax', S.umax.toExponential(3), 'dp', dp.toFixed(4), 'ms/passo', ((Date.now() - t0) / i).toFixed(0)); }
}
