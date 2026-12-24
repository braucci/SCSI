/* ============================================================================
   CASI DI CALCOLO
   - cuore sinistro bidimensionale (ventricolo, atrio, aorta, valvole mitrale e aortica)
   - casi di validazione tratti da Bao, Donev, Griffith, McQueen, Peskin (JCP 347, 2017)
   Unità del modello cardiaco: cm, g, s (pressioni in dyn/cm², mostrate in mmHg).
   ============================================================================ */
'use strict';
/* funzione senza dipendenze esterne: il suo testo può essere passato a un processo di calcolo separato
   anche quando la pagina è aperta da disco */
function CASES_FACTORY() {
  var MMHG = 1333.22;
  function smooth01(x) { return x <= 0 ? 0 : x >= 1 ? 1 : 0.5 - 0.5 * Math.cos(Math.PI * x); }

  /* parametri predefiniti del cuore */
  var HEART_DEFAULTS = {
    N: 64, mu: 0.04, rho: 1.0, hr: 75, tOn: 0.30, tRise: 0.14, tHold: 0.08, tFall: 0.14,
    Ea: 7.0e5, Ep: 2.0e5, la: 0.60, layers: 3,
    Pven: 10, Rven: 350, Part: 80, Rc: 600, Rp: 2.0e4, Cwk: 1.0e-4, EaAtr: 2.5e5,
    kernel: 'k6', dfib: true, dtScale: 1.0, filter: true
  };

  function heart(par) {
    var P = {}, k; for (k in HEART_DEFAULTS) P[k] = HEART_DEFAULTS[k]; for (k in (par || {})) P[k] = par[k];
    var N = P.N, L = 12.8, h = L / N, ds = h / 2, st = new IB.Structure(), Tc = 60 / P.hr;
    function act(t) { var s = t - P.tOn; if (s < 0) return 0; s -= Math.floor(s / Tc) * Tc; if (s < P.tRise) return smooth01(s / P.tRise); s -= P.tRise; if (s < P.tHold) return 1; s -= P.tHold; if (s < P.tFall) return 1 - smooth01(s / P.tFall); return 0; }
    function actA(t) { var s = t - (P.tOn - 0.15); if (s < 0) return 0; s -= Math.floor(s / Tc) * Tc; if (s < 0.07) return smooth01(s / 0.07); s -= 0.07; if (s < 0.08) return 1 - smooth01(s / 0.08); return 0; }
    var gV = st.addGroup('miocardio ventricolare', null, act), gP = st.addGroup('muscoli papillari', null, act), gA = st.addGroup('miocardio atriale', null, actA);
    var yb = 7.2, xL = 3.6, xR = 8.7, cx = 0.5 * (xL + xR), Rv = 2.9, hw = 0.5 * (xR - xL), dc = Math.sqrt(Rv * Rv - hw * hw), cy = yb - dc;
    var kBase = 2.0e6, kAo = 6.0e5 * ds;
    function arc(xc, yc, R, th0, th1) { var n = Math.max(4, Math.round(Math.abs(th1 - th0) * R / ds)), p = [], q; for (q = 0; q <= n; q++) { var th = th0 + (th1 - th0) * q / n; p.push([xc + R * Math.cos(th), yc + R * Math.sin(th)]); } return p; }
    function line(x0, y0, x1, y1, skipFirst) { var d = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, Math.round(d / ds)), p = [], q; for (q = skipFirst ? 1 : 0; q <= n; q++) p.push([x0 + (x1 - x0) * q / n, y0 + (y1 - y0) * q / n]); return p; }

    /* --- ventricolo sinistro: strati di fibre contrattili, appesi al piano valvolare --- */
    var layers = [], l, dl = Math.max(0.2, h);
    for (l = 0; l < P.layers; l++) {
      var R = Rv + l * dl, a0 = Math.asin(dc / R), idx = st.fiber(arc(cx, cy, R, Math.PI - a0, 2 * Math.PI + a0), { Ep: P.Ep, Ea: P.Ea, la: P.la, g: gV, name: l === 0 ? 'endocardio' : 'miocardio ' + l, style: 'muscle' });
      for (k = 0; k < 3; k++) { st.tether(idx[k], kBase); st.tether(idx[idx.length - 1 - k], kBase); }
      layers.push(idx);
    }
    for (l = 0; l + 1 < layers.length; l++) { var A = layers[l], B = layers[l + 1]; for (k = 0; k < A.length; k += 2) st.link(A[k], B[Math.round(k * (B.length - 1) / (A.length - 1))], { Ep: 1.5e5, kind: 'legame' }); }
    /* chiusura dello spessore parietale alle due estremità (il fluido intramurale non deve sfuggire dal piano valvolare) */
    for (var e = 0; e < 2; e++) for (l = 0; l + 1 < layers.length; l++) {
      var p0 = e ? layers[l][layers[l].length - 1] : layers[l][0], p1 = e ? layers[l + 1][layers[l + 1].length - 1] : layers[l + 1][0];
      var mid = line(st.x[p0], st.y[p0], st.x[p1], st.y[p1], true); mid.pop();
      var chain = [p0].concat(mid.map(function (q) { return st.addPoint(q[0], q[1]); })).concat([p1]);
      st.fiber(chain, { Ep: 1.0e6 }); for (k = 1; k < chain.length - 1; k++) st.tether(chain[k], kBase);
    }
    var endo = layers[0];

    /* --- aorta: parete sinistra, cupola, parete destra; seni di Valsalva; fondazione elastica --- */
    function sinus(y) { var s = (y - yb - 0.1) / 1.5; return s > 0 && s < 1 ? 0.3 * Math.pow(Math.sin(Math.PI * s), 2) : 0; }
    var yTop = 10.2, xAr = 5.8, xc = 0.5 * (xL + xAr), ra = 0.5 * (xAr - xL), ao = [], q, n;
    n = Math.round((yTop - yb) / ds); for (q = 0; q <= n; q++) { var y = yb + (yTop - yb) * q / n; ao.push([xL - sinus(y), y]); }
    var cap = arc(xc, yTop, ra, Math.PI, 0); for (q = 1; q < cap.length; q++) ao.push(cap[q]);
    for (q = n - 1; q >= 0; q--) { y = yb + (yTop - yb) * q / n; ao.push([xAr + sinus(y), y]); }
    var aoIdx = st.fiber(ao, { Ep: 1.0e6, name: 'aorta', style: 'vessel' });
    for (k = 0; k < aoIdx.length; k++) st.tether(aoIdx[k], (k < 3 || k > aoIdx.length - 4) ? kBase : kAo);
    function nearest(list, x, y) { var b = -1, bd = 1e9, i; for (i = 0; i < list.length; i++) { var d = Math.hypot(st.x[list[i]] - x, st.y[list[i]] - y); if (d < bd) { bd = d; b = list[i]; } } return b; }

    /* --- setto fibroso tra aorta e mitrale --- */
    var xM0 = 6.1, cur = st.fiber(line(xAr, yb, xM0, yb, true), { Ep: 1.0e6, name: 'trigono', style: 'vessel' });
    st.link(aoIdx[aoIdx.length - 1], cur[0], { Ep: 1.0e6 });
    for (k = 0; k < cur.length; k++) st.tether(cur[k], kBase);
    var annL = cur[cur.length - 1];

    /* --- atrio sinistro: parete elastica passiva --- */
    var ax = 7.45, ay = 8.6, Ra = Math.hypot(xR - ax, yb - ay), thA = Math.acos((xAr - ax) / Ra), thB = Math.atan2(yb - ay, xR - ax);
    var atr = arc(ax, ay, Ra, thA, thB); atr[0][0] = xAr + sinus(atr[0][1]);
    var atIdx = st.fiber(atr, { Ep: 4.0e5, Ea: P.EaAtr, la: 0.8, g: gA, name: 'atrio', style: 'wall' });
    for (k = 0; k < 3; k++) { st.tether(atIdx[k], kBase); st.tether(atIdx[atIdx.length - 1 - k], kBase); }
    var annR = atIdx[atIdx.length - 1];

    /* --- valvola mitrale: due lembi con corde tendinee e muscoli papillari --- */
    var El = 1.5e6, EIl = P.EI != null ? P.EI : 300, kb = EIl / (ds * ds * ds);
    function leaflet(root, pts, name) { var arr = [root]; for (var i = 0; i < pts.length; i++) arr.push(pts[i]); return st.fiber(arr, { Ep: El, kb: kb, name: name, style: 'leaflet' }); }
    var mA = leaflet(annL, line(xM0, yb, xM0 + 0.55, yb - 1.92, true), 'lembo mitralico anteriore');
    var mP = leaflet(annR, line(xR, yb, xR - 0.95, yb - 1.40, true), 'lembo mitralico posteriore');
    var papA = nearest(endo, cx - Rv * Math.sin(0.6), cy - Rv * Math.cos(0.6)), papB = nearest(endo, cx + Rv * Math.sin(0.6), cy - Rv * Math.cos(0.6));
    var tipTarget = [7.35, yb - 0.95];
    function chord(tip, pap) { st.link(tip, pap, { Ep: 4.0e5, tonly: true, rs: P.papShort != null ? P.papShort : 0.30, g: gP, L0: Math.max(Math.hypot(st.x[pap] - tipTarget[0], st.y[pap] - tipTarget[1]), 1.005 * Math.hypot(st.x[pap] - st.x[tip], st.y[pap] - st.y[tip])), kind: 'corda' }); }
    chord(mA[mA.length - 1], papA); chord(mA[mA.length - 1], papB); chord(mP[mP.length - 1], papA); chord(mP[mP.length - 1], papB);

    /* --- valvola aortica: due cuspidi con sospensione alle commissure --- */
    var gap = Math.max(0.16, 1.2 * h), yr = yb + 0.15, yc0 = yb + (P.cuspLow != null ? P.cuspLow : 0.45), yc1 = yb + (P.cuspTop != null ? P.cuspTop : 1.10), yCom = yb + (P.comY != null ? P.comY : 2.8);
    var comL = nearest(aoIdx, xL, yCom), comR = nearest(aoIdx, xAr, yCom);
    function cusp(side, name) {
      var wallX = side < 0 ? xL - sinus(yr) : xAr + sinus(yr), root = nearest(aoIdx, wallX, yr), xt = xc + side * gap / 2;
      var pts = line(st.x[root], st.y[root], xt, yc0, true), up = line(xt, yc0, xt, yc1, true), i; for (i = 0; i < up.length; i++) pts.push(up[i]);
      var c = leaflet(root, pts, name), tip = c[c.length - 1];
      st.link(tip, comL, { Ep: 6.0e5, tonly: true, kind: 'corda' }); st.link(tip, comR, { Ep: 6.0e5, tonly: true, kind: 'corda' });
      return c;
    }
    var cL = cusp(-1, 'cuspide aortica sinistra'), cR = cusp(1, 'cuspide aortica destra');

    /* --- serbatoi: ritorno venoso polmonare (atrio) e carico arterioso (Windkessel a tre elementi) --- */
    var tRamp = 0.08, wk = { P: 0 };
    var sources = [
      { name: 'vene polmonari', x: 7.65, y: 9.15, r: 0.45, R: P.Rven, P: function (t) { return P.Pven * MMHG * smooth01(t / tRamp); } },
      { name: 'carico arterioso', x: xc, y: yTop + 0.1, r: 0.55, R: P.Rc, P: function (t) { return t < tRamp ? (wk.P = P.Part * MMHG * smooth01(t / tRamp)) : wk.P; },
        update: function (dt, Q, t) { if (t >= tRamp) wk.P += dt * (-Q - wk.P / P.Rp) / P.Cwk; } }
    ];

    /* stima del passo temporale: limite di stabilità dell'accoppiamento elastico esplicito */
    var Emax = Math.max(El, P.Ea + P.Ep, 1.0e6), dt = P.dtScale * 3.2 * Math.sqrt(P.rho * h * h * ds / Emax);
    var probes = { lv: [cx, cy + 0.3], la: [7.3, 8.5], ao: [xc, yb + 2.2] };
    var mitLine = [xM0, yb, xR, yb], aoLine = [xL, yb + 0.02, xAr, yb + 0.02];
    function flux(S, ln) { var m = 24, s = 0, i; for (i = 0; i < m; i++) { var x = ln[0] + (ln[2] - ln[0]) * (i + 0.5) / m; s += S.sample(S.u2, x, ln[1]); } return s * (ln[2] - ln[0]) / m; }
    function pext(S, p) { var s = 0, i; for (i = 0; i < 8; i++) s += S.sample(p, L * (i + 0.5) / 8, 0.5 * S.h) + S.sample(p, 0.5 * S.h, L * (i + 0.5) / 8); return s / 16; }
    return {
      id: 'heart', name: 'Cuore sinistro', group: 'Modello cardiaco', units: 'cgs',
      descr: 'Sezione bidimensionale del cuore sinistro: miocardio a strati di fibre contrattili, atrio, aorta con seni di Valsalva, valvola mitrale con corde tendinee e valvola aortica. Ritorno venoso e carico arterioso sono serbatoi collegati tramite resistenze idrauliche.',
      cfg: { N: N, L: L, rho: P.rho, mu: P.mu, dt: dt, kernel: P.kernel, dfib: P.dfib, filter: P.filter ? 400 : 0 }, st: st, sources: sources, par: P, period: Tc, act: act,
      probes: probes, lines: { mitrale: mitLine, aortica: aoLine }, pscale: MMHG, punit: 'mmHg', pref: pext,
      views: [{ name: 'Inquadratura: cuore', v: [2.3, 1.9, 10.3, 11.9] }, { name: 'Inquadratura: valvola aortica', v: [2.8, 6.4, 6.8, 10.6] }, { name: 'Inquadratura: valvola mitrale', v: [5.2, 4.4, 9.8, 9.0] }, { name: 'Inquadratura: dominio intero', v: [0, 0, L, L] }],
      tracers: [
        { c: 0, poly: atr.concat([[xR - 0.05, yb + 0.05], [xM0 + 0.15, yb + 0.05], [xM0 + 0.15, yb + 1.7]]) },
        { c: 1, poly: endo.map(function (i) { return [st.x[i], st.y[i]]; }) },
        { c: 2, poly: ao }
      ],
      inflow: { src: 0, c: 0 }, outflow: { src: 1 }, balance: { area: 'Alv', qin: 'Qmi', qout: 'Qao' },
      panels: { p: 'Pressioni (mmHg)', a: 'Area ventricolare (cm²)', q: 'Portate valvolari (cm²/s)', l: 'Difetto di bilancio d\'area (cm²)' },
      live: function () { var i, sg = st.seg; for (i = 0; i < sg.length; i++) if (sg[i].g === gV && sg[i].Ea) sg[i].Ea = P.Ea; sources[0].R = P.Rven; sources[1].R = P.Rc; },
      series: [
        { key: 'Plv', label: 'Pressione ventricolare', unit: 'mmHg', panel: 'p' }, { key: 'Pao', label: 'Pressione aortica', unit: 'mmHg', panel: 'p' }, { key: 'Pla', label: 'Pressione atriale', unit: 'mmHg', panel: 'p' },
        { key: 'Alv', label: 'Area ventricolare', unit: 'cm²', panel: 'a' },
        { key: 'Qmi', label: 'Portata mitralica', unit: 'cm²/s', panel: 'q' }, { key: 'Qao', label: 'Portata aortica', unit: 'cm²/s', panel: 'q' },
        { key: 'act', label: 'Attivazione ventricolare', unit: '', panel: null }, { key: 'Pwk', label: 'Pressione del serbatoio arterioso', unit: 'mmHg', panel: null }, { key: 'Qven', label: 'Portata venosa', unit: 'cm²/s', panel: null }, { key: 'leak', label: 'Area ventricolare meno portate integrate', unit: 'cm²', panel: 'l' }
      ],
      measure: function (S) {
        var p = S.pressure(), pe = pext(S, p), n = endo.length, a = 0, i, X = S.X, Y = S.Y;
        for (i = 0; i < n; i++) { var i0 = endo[i], i1 = endo[(i + 1) % n]; a += X[i0] * Y[i1] - X[i1] * Y[i0]; }
        var Qm = -flux(S, mitLine), Qa = flux(S, aoLine);
        return { Plv: (S.sample(p, probes.lv[0], probes.lv[1]) - pe) / MMHG, Pao: (S.sample(p, probes.ao[0], probes.ao[1]) - pe) / MMHG, Pla: (S.sample(p, probes.la[0], probes.la[1]) - pe) / MMHG,
          Alv: Math.abs(0.5 * a), Qmi: Qm, Qao: Qa, act: act(S.t), actA: actA(S.t), Qven: S.Q[0], Qart: -S.Q[1], Pwk: wk.P / MMHG };
      }
    };
  }

  /* ---------- casi di validazione (grandezze adimensionali, come nell'articolo) ---------- */
  function membrane(o) {
    var N = o.N, L = o.L, h = L / N, M = Math.round(2 * Math.PI * o.R / (o.hs * h)), dsig = 2 * Math.PI / M, st = new IB.Structure(), pts = [], m, g = 0;
    if (o.gain) g = st.addGroup('rigidezza periodica', o.gain);
    for (m = 0; m < M; m++) { var s = m * dsig, r = o.shape(s); pts.push([L / 2 + r[0], L / 2 + r[1]]); }
    var idx = st.fiber(pts, { closed: true, L0: dsig, Ep: o.kappa, r0: 0, g: g, name: 'membrana', style: 'leaflet' });
    return { st: st, idx: idx, M: M, dsig: dsig, poly: pts };
  }
  function staticCircle(par) {
    var P = { N: 128, kernel: 'p4', dfib: false, hs: 0.5 }, k; for (k in (par || {})) P[k] = par[k];
    var L = 1, R = 0.25, mb = membrane({ N: P.N, L: L, R: R, hs: P.hs, kappa: 1, shape: function (s) { return [R * Math.cos(s), R * Math.sin(s)]; } }), A0 = null;
    return {
      id: 'circle', name: 'Membrana circolare pressurizzata', group: 'Validazione', units: 'adim', par: P,
      descr: 'Membrana elastica in equilibrio (Bao et al. 2017, §5.2): la soluzione esatta è fluido in quiete con salto di pressione Δp = κ = 1. Ogni velocità e ogni variazione dell\'area racchiusa sono errore numerico.',
      cfg: { N: P.N, L: L, rho: 1, mu: 0.1, dt: (P.dtScale || 1) * (L / P.N) / 4, kernel: P.kernel, dfib: P.dfib, filter: P.filter ? 0.05 / ((P.dtScale || 1) * (L / P.N) / 4) : 0 }, st: mb.st, sources: [], tEnd: 1, views: [{ name: 'Inquadratura: dominio intero', v: [0, 0, 1, 1] }, { name: 'Inquadratura: membrana', v: [0.2, 0.2, 0.8, 0.8] }], tracers: [{ c: 1, poly: mb.poly }],
      series: [{ key: 'dA', label: 'Errore relativo d\'area |ΔA|/A₀', unit: '', panel: 'l', log: true }, { key: 'umax', label: 'Velocità spuria massima', unit: '', panel: 'u', log: true }, { key: 'dp', label: 'Salto di pressione (esatto: 1)', unit: '', panel: 'p' }],
      measure: function (S) { var a = S.area(mb.idx); if (A0 === null) A0 = Math.PI * R * R * Math.sin(mb.dsig) / mb.dsig; var p = S.pressure(); return { dA: Math.abs(a - A0) / A0 + 1e-16, umax: S.umax + 1e-16, dp: S.sample(p, 0.5, 0.5) - S.sample(p, 0.04, 0.04) }; }
    };
  }
  function ellipse(par) {
    var P = { N: 128, kernel: 'p4', dfib: false, hs: 0.5 }, k; for (k in (par || {})) P[k] = par[k];
    var L = 1, a = 0.35, b = 0.2, mb = membrane({ N: P.N, L: L, R: Math.sqrt(a * b), hs: P.hs, kappa: 1, shape: function (s) { return [a * Math.cos(s), b * Math.sin(s)]; } }), A0 = null;
    return {
      id: 'ellipse', name: 'Membrana ellittica in rilassamento', group: 'Validazione', units: 'adim', par: P,
      descr: 'Membrana elastica deformata in ellisse: oscilla e si smorza verso il cerchio di pari area (r = √(ab) ≈ 0,2646). L\'area racchiusa deve restare costante durante tutto il transitorio.',
      cfg: { N: P.N, L: L, rho: 1, mu: 0.05, dt: (P.dtScale || 1) * (L / P.N) / 4, kernel: P.kernel, dfib: P.dfib, filter: P.filter ? 0.05 / ((P.dtScale || 1) * (L / P.N) / 4) : 0 }, st: mb.st, sources: [], tEnd: 3, views: [{ name: 'Inquadratura: dominio intero', v: [0, 0, 1, 1] }, { name: 'Inquadratura: membrana', v: [0.1, 0.1, 0.9, 0.9] }], tracers: [{ c: 1, poly: mb.poly }],
      series: [{ key: 'rx', label: 'Semiasse orizzontale', unit: '', panel: 'r' }, { key: 'ry', label: 'Semiasse verticale', unit: '', panel: 'r' }, { key: 'dA', label: 'Errore relativo d\'area |ΔA|/A₀', unit: '', panel: 'l', log: true }],
      measure: function (S) { var A = S.area(mb.idx), i, xm = 0, ym = 0; if (A0 === null) A0 = A; for (i = 0; i < mb.idx.length; i++) { xm = Math.max(xm, Math.abs(S.X[mb.idx[i]] - 0.5)); ym = Math.max(ym, Math.abs(S.Y[mb.idx[i]] - 0.5)); } return { rx: xm, ry: ym, dA: Math.abs(A - A0) / A0 + 1e-16 }; }
    };
  }
  function parametric(par) {
    var P = { N: 128, kernel: 'p4', dfib: false, hs: 0.5, tau: 0.5 }, k; for (k in (par || {})) P[k] = par[k];
    var L = 5, R = 1, Kc = 10, w0 = 10, pm = 2, e0 = 0.05, tau = P.tau, A0 = null;
    var mb = membrane({ N: P.N, L: L, R: R, hs: P.hs, kappa: Kc, gain: function (t) { return 1 + 2 * tau * Math.sin(w0 * t); }, shape: function (s) { var r = R * (1 + e0 * Math.cos(pm * s)); return [r * Math.cos(s), r * Math.sin(s)]; } });
    return {
      id: 'param', name: 'Risonanza parametrica', group: 'Validazione', units: 'adim', par: P,
      descr: 'Membrana con rigidezza pulsante κ(t) = K(1 + 2τ sin ω₀t) (Bao et al. 2017, §5.3; Cortez et al. 2004). Con τ = 0,4 il modo perturbato si smorza; con τ = 0,5 cresce fino a un\'ampiezza di circa 0,3 e poi satura.',
      cfg: { N: P.N, L: L, rho: 1, mu: 0.15, dt: (P.dtScale || 1) * (L / P.N) / 10, kernel: P.kernel, dfib: P.dfib, filter: P.filter ? 0.05 / ((P.dtScale || 1) * (L / P.N) / 10) : 0 }, st: mb.st, sources: [], tEnd: 25, views: [{ name: 'Inquadratura: membrana', v: [0.7, 0.7, 4.3, 4.3] }, { name: 'Inquadratura: dominio intero', v: [0, 0, 5, 5] }], tracers: [{ c: 1, poly: mb.poly }],
      series: [{ key: 'eps', label: 'Ampiezza del modo p = 2', unit: '', panel: 'e' }, { key: 'dA', label: 'Errore relativo d\'area |ΔA|/A₀', unit: '', panel: 'l', log: true }],
      measure: function (S) {
        var A = S.area(mb.idx), M = mb.idx.length, c = 0, s = 0, m; if (A0 === null) A0 = A;
        for (m = 0; m < M; m++) { var r = Math.hypot(S.X[mb.idx[m]] - L / 2, S.Y[mb.idx[m]] - L / 2); c += r * Math.cos(pm * m * mb.dsig); s += r * Math.sin(pm * m * mb.dsig); }
        return { eps: 2 * Math.hypot(c, s) / M / R, dA: Math.abs(A - A0) / A0 + 1e-16 };
      }
    };
  }
  return { heart: heart, circle: staticCircle, ellipse: ellipse, param: parametric, HEART_DEFAULTS: HEART_DEFAULTS, MMHG: MMHG,
    list: [{ id: 'heart', name: 'Cuore sinistro', group: 'Modello cardiaco' }, { id: 'circle', name: 'Membrana circolare pressurizzata', group: 'Validazione · Bao et al. §5.2' }, { id: 'ellipse', name: 'Membrana ellittica in rilassamento', group: 'Validazione' }, { id: 'param', name: 'Risonanza parametrica', group: 'Validazione · Bao et al. §5.3' }],
    presets: [
      { id: 'norm', name: 'Riposo', note: '75 battiti al minuto', par: {} },
      { id: 'hypo', name: 'Ipocontrattilità', note: 'contrattilità dimezzata', par: { Ea: 3.5e5 } },
      { id: 'htn', name: 'Postcarico elevato', note: 'resistenza periferica +75%', par: { Rp: 3.5e4, Part: 105 } },
      { id: 'tachy', name: 'Frequenza elevata', note: '100 battiti al minuto', par: { hr: 100, tOn: 0.25 } },
      { id: 'std', name: 'Schema convenzionale', note: 'delta a 4 punti, senza divergenza nulla: si vede la perdita', par: { kernel: 'p4', dfib: false } }
    ] };
}
var CASES = CASES_FACTORY();
if (typeof module !== 'undefined') module.exports = CASES;
