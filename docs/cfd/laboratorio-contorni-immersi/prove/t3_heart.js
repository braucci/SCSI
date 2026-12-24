const IB = require('../moduli/cuore3d/js/core3d.js'); const C = require('../moduli/cuore3d/js/cases3d.js')(IB);
const par = JSON.parse(process.argv[2] || '{}'), T = +(process.argv[3] || 0.3), every = +(process.argv[4] || 50), outf = process.argv[5];
const c = C.make('heart', par), S = new IB.Solver(c.cfg, c.st, c.sources), n = Math.round(T / c.cfg.dt), t0 = Date.now();
console.log('M', S.M, 'legami', c.st.seg.length, 'fibre', c.st.fib.length, 'richiami', c.st.teth.length, 'dt', c.cfg.dt.toExponential(3), 'passi', n, 'V0', S.volume(c.cavity).toFixed(2), 'sorgenti r', c.sources.map(s => s.r.toFixed(2) + '/' + s.points.length).join(' '));
const rows = []; let r = c.measure(S);
const f = x => (x >= 0 ? ' ' : '') + x.toFixed(2);
for (let i = 1; i <= n; i++) {
  S.step(); if (S.blown) { console.log('ESPLOSO al passo', i, 't', S.t); break; }
  if (i % 5 === 0) { r = c.measure(S); rows.push([S.t, r.Plv, r.Pao, r.Pla, r.Vlv, r.Qmi, r.Qao, r.twist, r.short, r.act, r.leak, r.lam, r.req, S.umax]); }
  if (i % every === 0) console.log('t', S.t.toFixed(4), 'act', r.act.toFixed(2), 'Plv', f(r.Plv), 'Pao', f(r.Pao), 'V', f(r.Vlv), 'Qmi', f(r.Qmi), 'Qao', f(r.Qao), 'tors', f(r.twist), 'acc', f(r.short), 'λ', r.lam.toFixed(3), 'req', r.req.toFixed(3), 'leak', r.leak.toFixed(3), 'umax', S.umax.toFixed(1), ((Date.now() - t0) / i).toFixed(0) + 'ms');
}
if (outf) require('fs').writeFileSync(outf, 't Plv Pao Pla Vlv Qmi Qao twist short act leak lam req umax\n' + rows.map(q => q.map(x => x.toFixed(5)).join(' ')).join('\n'));
