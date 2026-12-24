/* cuore a quattro camere: node prove/t18_cuore4.js '<json par>' <T> <out.dat> [ogni_ms] */
var IB3D = require('../moduli/cuore3d/js/core3d.js'), fs = require('fs'), path = require('path');
var src = fs.readFileSync(path.join(__dirname, '../moduli/cuore3d/js/cases3d.js'), 'utf8');
var CASES3D = new Function('IB3D', src + '\nreturn CASES3D_FACTORY(IB3D);')(IB3D);
var par = JSON.parse(process.argv[2] || '{}'), T = parseFloat(process.argv[3] || '1.1'), out = process.argv[4] || '/tmp/c4.dat', every = Math.max(1, Math.round((parseFloat(process.argv[5] || '5') / 1000) / 3.464e-4));
var C = CASES3D.make(process.argv[6] || 'cuore4', par), S = new IB3D.Solver(C.cfg, C.st, C.sources), keys = C.series.map(function (s) { return s.key; }), t0 = Date.now(), n = 0;
fs.writeFileSync(out, 't ' + keys.join(' ') + ' umax Q0 Q1 Q2 Q3\n');
while (S.t < T - 1e-12 && !S.blown) {
  S.step(); n++;
  if (n % every === 0) { var r = C.measure(S); fs.appendFileSync(out, [S.t].concat(keys.map(function (k) { return r[k]; })).concat([S.umax], Array.from(S.Q)).map(function (v) { return (+v).toPrecision(6); }).join(' ') + '\n'); }
}
fs.appendFileSync(out, '# ' + (S.blown ? 'DIVERGE al passo ' + n : 'fine') + ' ms/passo ' + ((Date.now() - t0) / n).toFixed(0) + '\n');
