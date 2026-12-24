/* Canale di Poiseuille fra pareti immerse (modulo «Casi 2D», caso «Canale di Poiseuille»).
   Usa lo stesso codice della pagina: estrae da moduli/casi2d/index.html il nucleo numerico e la definizione dei casi.

     node prove/t11_canale.js                         tabella di controllo (tre orientazioni, con e senza arretramento, h = 0,025 m)
     node prove/t11_canale.js '{"p":1,"q":1,"N":128,"off":0.42}' 16     un caso: parametri del canale e durata in secondi

   Parametri: p, q (asse lungo (q, p): 0,1 allineato; 1,1 a 45 gradi; 1,2 ad arctan 1/2), N, L, H, shift (traslazione verticale, in celle),
   off (arretramento dei marcatori, in celle), kernel, U, mu, rho, eps, leak (tempo di memoria), fs (distanza delle file del solido, in celle). */
var fs = require('fs'), path = require('path');
var html = fs.readFileSync(path.join(__dirname, '../moduli/casi2d/index.html'), 'utf8'), blocks = [], re = /<script>([\s\S]*?)<\/script>/g, m;
while ((m = re.exec(html))) blocks.push(m[1]);
function load(code, req) { var mod = { exports: {} }; new Function('module', 'exports', 'require', code)(mod, mod.exports, req); return mod.exports; }
var IBM = load(blocks[0]), C = load(blocks[1], function () { return IBM; });

function run(o, T) {
  var S = C.channel(o), I = S.info, t0 = Date.now(), n = 0;
  while (S.time < T - 1e-12) { S.step(); n++; }
  var q = C.channelMeasure(S);
  return { S: S, I: I, q: q, n: n, sec: (Date.now() - t0) / 1000 };
}
function riga(lab, r) {
  var I = r.I, q = r.q;
  console.log(lab + ' | H/h ' + (I.H / I.h).toFixed(1) + ' | G/Ga ' + (q.G / I.Ga).toFixed(5) + ' | |G-Ga| ' + Math.abs(q.G - I.Ga).toPrecision(3) + ' Pa/m | errore nel fluido ' + q.eFl.toExponential(2) +
    ' m/s | velocita\' max nel solido ' + q.eSol.toExponential(2) + ' | parete idrodinamica ' + (q.fit ? q.fit.alo.toFixed(3) + ' / ' + q.fit.ahi.toFixed(3) : '-') + ' | ' + r.n + ' passi, ' + r.sec.toFixed(0) + ' s');
}
if (process.argv[2]) { var o = JSON.parse(process.argv[2]); riga(JSON.stringify(o), run(o, parseFloat(process.argv[3] || '16'))); }
else {
  var H45 = 0.6 * Math.cos(Math.PI / 4), H26 = 0.6 * Math.cos(Math.atan(0.5));
  [['allineato   ', { p: 0, q: 1, H: 0.5, L: 1.6, N: 64, nu0: 0.75 }, 10], ['45 gradi    ', { p: 1, q: 1, H: H45, L: 1.6, N: 64 }, 16], ['arctan 1/2  ', { p: 1, q: 2, H: H26, L: 3.2, N: 128 }, 16]].forEach(function (c) {
    [0, 0.42].forEach(function (off) { riga(c[0] + (off ? ' compensato' : ' di base   '), run(Object.assign({}, c[1], { off: off }), c[2])); });
  });
}
