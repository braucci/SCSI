const IB = require('../moduli/cuore3d/js/core3d.js'); const C = require('../moduli/cuore3d/js/cases3d.js')(IB);
function run(id, par, T, every) {
  const c = C.make(id, par), S = new IB.Solver(c.cfg, c.st, c.sources), n = Math.round(T / c.cfg.dt), t0 = Date.now(); let r = c.measure(S), out = [];
  for (let i = 1; i <= n; i++) { S.step(); if (S.blown) { console.log('ESPLOSO a', i); break; } if (i % every === 0 || i === n) { r = c.measure(S); out.push([S.t, r]); } }
  return { c, S, r, out, ms: (Date.now() - t0) / n };
}
for (const N of [32]) for (const [kernel, dfib] of [['p4', false], ['p4', true], ['k6', true]]) {
  const q = run('sphere', { N, kernel, dfib }, 1.0, 64);
  console.log('sfera N', N, kernel, dfib ? 'df ' : 'std', 'M', q.S.M, 'dt', q.c.cfg.dt.toExponential(2), '| dV', q.r.dV.toExponential(2), 'umax', q.r.umax.toExponential(2), 'dp', q.r.dp.toFixed(4), '|', q.ms.toFixed(0), 'ms/passo');
}
