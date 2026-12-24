/* Studio di convergenza del ventricolo 3D al raffinamento della griglia.
   Uso:  node prove/t5_convergenza.js '<parametri JSON>' <tempo finale> <file di uscita>
   Serie definitiva (primo ciclo cardiaco, t = 0,8 s; cinque strati su tutte le griglie):
     node prove/t5_convergenza.js '{"N":32,"layers":5}'            0.8 prove/convergenza/A_h30_5strati.dat     h = 3,0 mm
     node prove/t5_convergenza.js '{"N":64,"L":12.8,"layers":5}'   0.8 prove/convergenza/S3_h20_5strati.dat    h = 2,0 mm (dominio 12,8 cm)
     node prove/t5_convergenza.js '{"N":64,"layers":5}'            0.8 prove/convergenza/S3_h15_5strati.dat    h = 1,5 mm
   Altri casi:
     '{"N":32}'             griglia di default (h = 3,0 mm, 3 strati)
     '{"N":64,"L":19.2}'    stessa griglia in un dominio di lato doppio (effetto del dominio periodico)
     '{"N":32,"layers":7}'  numero di strati a griglia fissa
   Il modello matematico è lo stesso in tutti i casi: cambiano il passo di griglia h, il passo dei marcatori (pari ad h)
   e il passo temporale (proporzionale a h^1,5). Tempi indicativi: 2 minuti a 32³, 25-40 minuti a 64³.
   Le righe sono scritte man mano: un calcolo interrotto lascia comunque i dati fino a quel momento.
   Le tabelle e la figura si ottengono con  python3 prove/convergenza/analisi.py */
const fs = require('fs');
const IB = require('../moduli/cuore3d/js/core3d.js'); const C = require('../moduli/cuore3d/js/cases3d.js')(IB);
const par = JSON.parse(process.argv[2] || '{}'), T = +(process.argv[3] || 0.95), outf = process.argv[4] || 'convergenza.dat', probeSteps = +(process.argv[5] || 0);
const c = C.make('heart', par), S = new IB.Solver(c.cfg, c.st, c.sources), dt = c.cfg.dt, n = Math.round(T / dt), every = Math.max(1, Math.round(0.002 / dt));
const keys = ['Plv', 'Pao', 'Pla', 'Vlv', 'Qmi', 'Qao', 'twist', 'short', 'act', 'leak', 'lam'];
console.log('N', c.cfg.N, 'L', c.cfg.L, 'h', (c.cfg.L / c.cfg.N).toFixed(4), 'M', S.M, 'fibre', c.st.fib.length, 'legami', c.st.seg.length, 'dt', dt.toExponential(4), 'passi', n,
  'porte r', c.sources.map(s => s.r.toFixed(3)).join('/'), 'z', c.sources[0].z.toFixed(3), 'punti', c.sources.map(s => s.points.length).join('/'));
let r = c.measure(S); const V0 = r.Vlv; console.log('V0', V0.toFixed(3));
if (probeSteps) { const t0 = Date.now(); for (let i = 0; i < probeSteps; i++) S.step(); console.log('ms per passo', ((Date.now() - t0) / probeSteps).toFixed(1), 'stima minuti', (n * (Date.now() - t0) / probeSteps / 60000).toFixed(1), 'umax', S.umax.toFixed(2)); process.exit(0); }
fs.writeFileSync(outf, 't ' + keys.join(' ') + ' umax\n');
let buf = '', t0 = Date.now();
for (let i = 1; i <= n; i++) {
  S.step();
  if (S.blown) { console.log('INSTABILE al passo', i, 't', S.t); break; }
  if (i % every === 0 || i === n) { r = c.measure(S); buf += S.t.toFixed(6) + ' ' + keys.map(k => r[k].toPrecision(7)).join(' ') + ' ' + S.umax.toPrecision(5) + '\n'; }
  if (i % (50 * every) === 0 || i === n) { fs.appendFileSync(outf, buf); buf = ''; console.log('t', S.t.toFixed(4), 'P', r.Plv.toFixed(1), 'V', r.Vlv.toFixed(2), 'Qao', r.Qao.toFixed(0), 'perdita', r.leak.toFixed(3), 'min', ((Date.now() - t0) / 60000).toFixed(1)); }
}
fs.appendFileSync(outf, buf);
