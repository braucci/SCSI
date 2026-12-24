/* banco prova delle valvole: node prove/t10_banco.js <id> '<json par>' <T> [out.dat] */
var IB3D = require('../moduli/cuore3d/js/core3d.js'), fs = require('fs'), path = require('path');
var src = fs.readFileSync(path.join(__dirname, '../moduli/cuore3d/js/cases3d.js'), 'utf8');
var CASES3D = new Function('IB3D', src + '\nreturn CASES3D_FACTORY(IB3D);')(IB3D);
var id = process.argv[2] || 'bancoSL', par = JSON.parse(process.argv[3] || '{}'), T = parseFloat(process.argv[4] || '0.6'), out = process.argv[5];
var C = CASES3D.make(id, par), S = new IB3D.Solver(C.cfg, C.st, C.sources), t0 = Date.now(), rows = [], n = 0, every = Math.max(1, Math.round(0.005 / C.cfg.dt));
if (C.valve) console.log('M', S.M, 'dt', C.cfg.dt.toExponential(3), 'lembi: nT', C.valve.nT, 'nJ', C.valve.nJ, 'margine libero', C.valve.freeEdge.toFixed(3), 'linea media', C.valve.midLine.toFixed(3), 'chiude', C.valve.closes, C.valve.zCoapt.map(function (v) { return v.toFixed(2); }).join('..'));
var keys = C.series.map(function (s) { return s.key; });
console.log('t ' + keys.join(' '));
while (S.t < T - 1e-12 && !S.blown) {
  S.step(); n++;
  if (n % every === 0) { var r = C.measure(S), row = [S.t].concat(keys.map(function (k) { return r[k]; })); rows.push(row); if (n % (every * 4) === 0) console.log(row.map(function (v) { return (+v).toPrecision(4); }).join(' ')); }
}
console.log(S.blown ? 'DIVERGE al passo ' + n : 'fine', 'ms/passo', ((Date.now() - t0) / n).toFixed(1), 'umax', S.umax.toFixed(1));
if (out) fs.writeFileSync(out, 't ' + keys.join(' ') + '\n' + rows.map(function (r) { return r.map(function (v) { return (+v).toPrecision(7); }).join(' '); }).join('\n') + '\n');
