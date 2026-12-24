/* Membrana sferica in pressione: storie temporali per i tre schemi (figura e tabella dell'articolo).
   Uso: node prove/t8_sfera_serie.js <cartella di uscita> */
const fs = require('fs');
const IB = require('../moduli/cuore3d/js/core3d.js'); const C = require('../moduli/cuore3d/js/cases3d.js')(IB);
const out = process.argv[2] || '.';
[['p4', false, 'p4_std'], ['p4', true, 'p4_df'], ['k6', false, 'k6_std'], ['k6', true, 'k6_df']].forEach(([kernel, dfib, name]) => {
  const c = C.make('sphere', { N: 32, kernel, dfib, filter: false }), S = new IB.Solver(c.cfg, c.st, c.sources), n = Math.round(1 / c.cfg.dt); let s = 't dV umax dp\n', r = c.measure(S);
  for (let i = 1; i <= n; i++) { S.step(); r = c.measure(S); s += S.t.toFixed(6) + ' ' + r.dV.toExponential(5) + ' ' + r.umax.toExponential(5) + ' ' + r.dp.toFixed(5) + '\n'; }
  fs.writeFileSync(out + '/sfera_' + name + '.dat', s); console.log(name, 'M', S.M, 'dt', c.cfg.dt, 'dV', r.dV.toExponential(3), 'umax', r.umax.toExponential(3), 'dp', r.dp.toFixed(4));
});
