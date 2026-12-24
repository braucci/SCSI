/* regressione: le cifre dei casi esistenti (sfera, ellissoide, solo ventricolo) dopo una modifica del nucleo.
   node prove/reg.js             stampa le somme di controllo
   node prove/reg.js confronta   le confronta con prove/reg-riferimento.txt
   Le cifre di riferimento sono state calcolate su x86-64. Su un'altra architettura (per esempio Apple Silicon) le ultime
   cifre cambiano per i diversi arrotondamenti: il confronto ammette perciò uno scarto di 1e-9 rispetto alla norma del campo. */
var IB3D = require('../moduli/cuore3d/js/core3d.js'), fs = require('fs'), path = require('path');
var src = fs.readFileSync(path.join(__dirname, '../moduli/cuore3d/js/cases3d.js'), 'utf8');
var CASES3D = new Function('IB3D', src + '\nreturn CASES3D_FACTORY(IB3D);')(IB3D);
function sum(a) { var s = 0, q = 0, k; for (k = 0; k < a.length; k++) { s += a[k]; q += a[k] * a[k] * ((k % 7) + 1); } return s.toPrecision(17) + ' ' + q.toPrecision(17); }
var lines = [];
[['sphere', { N: 16 }, 40], ['sphere', { N: 16, dfib: false, kernel: 'k6' }, 40], ['ellipsoid', { N: 16 }, 40], ['heart', {}, 120], ['heart', { dfib: false }, 40]].forEach(function (c) {
  var C = CASES3D.make(c[0], c[1]), S = new IB3D.Solver(C.cfg, C.st, C.sources), n, t0 = Date.now();
  for (n = 0; n < c[2]; n++) S.step();
  var p = S.pressure();
  var line = [c[0] + ' ' + JSON.stringify(c[1]) + ' M ' + S.M, 'X ' + sum(S.X), 'u ' + sum(S.u[0]) + ' ' + sum(S.u[2]), 'p ' + sum(p), 'Q ' + Array.from(S.Q).map(function (v) { return v.toPrecision(15); }).join(',')].join(' | ');
  lines.push(line); console.log(line + ' | ms/passo ' + ((Date.now() - t0) / c[2]).toFixed(1));
});
if (process.argv[2] === 'confronta') {
  /* ogni campo ha coppie (somma, somma dei quadrati pesata): lo scarto si misura rispetto alla norma, cioè alla radice della seconda */
  var ref = fs.readFileSync(path.join(__dirname, 'reg-riferimento.txt'), 'utf8').split('\n').filter(function (l) { return l.trim(); }), ok = true;
  function nums(l) { return l.split('|').slice(1).join(' ').replace(/,/g, ' ').split(/\s+/).filter(function (w) { return w !== '' && !isNaN(parseFloat(w)) && /^[-+0-9.eE]+$/.test(w); }).map(parseFloat); }
  lines.forEach(function (l, i) {
    var a = nums(l), b = nums(ref[i] || ''), worst = 0, k, scale = 1;
    if (a.length !== b.length || l.split('|')[0].trim() !== (ref[i] || '').split('|')[0].trim()) { ok = false; console.log('riga ' + (i + 1) + ': struttura diversa dal riferimento'); return; }
    for (k = 0; k < a.length; k++) { scale = Math.max(1, Math.abs(b[k]), k % 2 === 0 && k + 1 < b.length ? Math.sqrt(Math.abs(b[k + 1])) : 0); worst = Math.max(worst, Math.abs(a[k] - b[k]) / scale); }
    if (worst > 1e-9) ok = false;
    console.log('riga ' + (i + 1) + ' (' + l.split('|')[0].trim() + '): scarto massimo ' + worst.toExponential(1) + (worst > 1e-9 ? '  DIVERSO' : '  uguale'));
  });
  console.log(ok ? 'REGRESSIONE: nessuna differenza' : 'REGRESSIONE: differenze oltre la tolleranza'); process.exit(ok ? 0 : 1);
}
