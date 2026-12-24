/* ============================================================================
   SCENA 3D — visualizzazione con three.js
   Costruisce la scena a partire dai dati statici del caso (superfici, fibre, porte) e la aggiorna a ogni
   fotogramma (posizioni dei punti lagrangiani, allungamento delle fibre, sezioni del campo, traccianti).
   Asse z verso l'alto (dall'apice alla base del ventricolo).
   ============================================================================ */
var SCENA3D = (function () {
  'use strict';

  /* ---- scale di colore: sequenziale a una tinta per i moduli, divergente con centro neutro per i segni ---- */
  function ramp(stops) {
    var n = 256, lut = new Uint8Array(3 * n), i, k, f, a, b, s;
    for (i = 0; i < n; i++) { s = i / (n - 1) * (stops.length - 1); k = Math.min(stops.length - 2, Math.floor(s)); f = s - k; a = stops[k]; b = stops[k + 1]; lut[3 * i] = a[0] + (b[0] - a[0]) * f; lut[3 * i + 1] = a[1] + (b[1] - a[1]) * f; lut[3 * i + 2] = a[2] + (b[2] - a[2]) * f; }
    return lut;
  }
  var LUT = {
    seq: ramp([[9, 14, 30], [20, 44, 92], [28, 92, 150], [52, 150, 186], [140, 205, 206], [244, 240, 214]]),
    div: ramp([[38, 110, 200], [30, 70, 130], [34, 40, 52], [150, 62, 28], [240, 106, 43]]),
    wall: ramp([[240, 106, 43], [226, 140, 104], [206, 172, 164], [120, 160, 214], [52, 110, 200]])   /* fibre accorciate → arancio, a riposo → grigio, allungate → blu */
  };
  function css(lut) { var s = [], i; for (i = 0; i < 256; i += 15) s.push('rgb(' + lut[3 * i] + ',' + lut[3 * i + 1] + ',' + lut[3 * i + 2] + ')'); return 'linear-gradient(90deg,' + s.join(',') + ')'; }

  function create(canvas, opts) {
    var T = window.THREE, renderer = new T.WebGLRenderer({ canvas: canvas, antialias: true, preserveDrawingBuffer: true, alpha: false });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2)); renderer.setClearColor(0x070b13, 1); renderer.localClippingEnabled = true;
    var scene = new T.Scene(), camera = new T.PerspectiveCamera(32, 1, 0.05, 500); camera.up.set(0, 0, 1);
    var controls = new T.OrbitControls(camera, canvas); controls.enableDamping = true; controls.dampingFactor = 0.12; controls.rotateSpeed = 0.8; controls.zoomSpeed = 0.9;
    scene.add(new T.HemisphereLight(0xdfe8f5, 0x1a2233, 1.15));
    var key = new T.DirectionalLight(0xffffff, 1.6); camera.add(key); key.position.set(-0.4, 0.6, 1); scene.add(camera);
    var root = new T.Group(); scene.add(root);
    var info = null, pos = null, col = null, surf = [], fibObj = [], slices = [], arrows = null, tracers = null, ports = [], box = null, lineObj = [], plateMesh = null, clip = new T.Plane(new T.Vector3(0, 1, 0), 0), lastFrame = null, needs = true, auto = 0, disposed = false, fixed = null;
    var O = { wall: 'lam', field: 'speed', cut: true, follow: false, glass: false, layers: 'all', fibers: 'none', slice0: true, slice1: false, arrows: true, tracers: true, ports: true, box: true, veil: false, opacity: 1, vmax: 0, pmax: 0, arrowStep: 0 };
    /* tinte delle superfici senza colore ai vertici */
    var TINT = { plate: 0x8f9db3, valve: 0xf4ead6, atrium: 0xcf8f8a, septum: 0xb0708c, aorta: 0xd9564c, pulmonary: 0x4f86c6, vessel: 0x9aa7b8 };
    var legendCb = opts && opts.legend;

    function clear() { while (root.children.length) { var o = root.children.pop(); if (o.geometry) o.geometry.dispose(); if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); } } surf = []; fibObj = []; slices = []; arrows = null; tracers = null; ports = []; box = null; lineObj = []; plateMesh = null; }

    function mkTex(n1, n2) { var tex = new T.DataTexture(new Uint8Array(4 * n1 * n2), n1, n2, T.RGBAFormat); tex.magFilter = T.LinearFilter; tex.minFilter = T.LinearFilter; tex.wrapS = tex.wrapT = T.RepeatWrapping; tex.offset.set(0.5 / n1, 0.5 / n2); tex.colorSpace = T.SRGBColorSpace; tex.needsUpdate = true; return tex; }
    function setCase(inf, keepView) {
      lastFrame = null; /* il fotogramma del caso precedente ha un altro numero di punti: non va ridisegnato */
      info = inf; clear(); var M = inf.M, L = inf.L, k;
      pos = new Float32Array(3 * M); col = new Float32Array(3 * M).fill(0.7);
      var Ly = inf.Ly || L, Lz = inf.Lz || L, cy = inf.geom ? inf.geom.cy : Ly / 2; clip.normal.set(0, 1, 0); clip.constant = -(cy - 0.002 * L);
      /* superfici: muscolo e membrane di validazione colorati ai vertici, le altre a tinta unita secondo lo stile */
      inf.surfaces.forEach(function (s, n) {
        var g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('color', new T.BufferAttribute(col, 3)); g.setIndex(new T.BufferAttribute(s.tri, 1));
        var vc = s.style === 'muscle' || s.style === 'membrane', valve = s.style === 'valve';
        var mat = new T.MeshStandardMaterial({ color: vc ? 0xffffff : (TINT[s.style] || 0x9aa7b8), vertexColors: vc, roughness: valve ? 0.45 : 0.62, metalness: 0.02, side: T.DoubleSide, transparent: true, opacity: 1, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
        var m = new T.Mesh(g, mat); m.userData = { s: s, plate: s.style === 'plate', memb: s.style === 'membrane' }; m.frustumCulled = false; root.add(m); surf.push(m);
      });
      /* piano valvolare: è rigido, quindi si disegna una volta sola dal contorno e dagli orifizi */
      if (inf.geom && inf.geom.plate) {
        var pl = inf.geom.plate, gs = [];
        function inside(poly, x, y) { var c = false, i, j; for (i = 0, j = poly.length - 1; i < poly.length; j = i++) if ((poly[i][1] > y) !== (poly[j][1] > y) && x < (poly[j][0] - poly[i][0]) * (y - poly[i][1]) / (poly[j][1] - poly[i][1]) + poly[i][0]) c = !c; return c; }
        function cen(poly) { var x = 0, y = 0; poly.forEach(function (q) { x += q[0]; y += q[1]; }); return [x / poly.length, y / poly.length]; }
        pl.outer.forEach(function (o) {
          var sh = new T.Shape(o.map(function (q) { return new T.Vector2(q[0], q[1]); }));
          pl.holes.forEach(function (hl) { var c = cen(hl); if (inside(o, c[0], c[1])) sh.holes.push(new T.Path(hl.map(function (q) { return new T.Vector2(q[0], q[1]); }))); });
          gs.push(new T.ShapeGeometry(sh, 8));
        });
        var np = 0, ni = 0; gs.forEach(function (q) { np += q.attributes.position.count; ni += q.index.count; });
        var P3 = new Float32Array(3 * np), I3 = new Uint32Array(ni), po = 0, io = 0;
        gs.forEach(function (q) { var a = q.attributes.position.array, ix = q.index.array, c0 = po / 3, i; for (i = 0; i < a.length; i += 3) { P3[po++] = a[i]; P3[po++] = a[i + 1]; P3[po++] = pl.z; } for (i = 0; i < ix.length; i++) I3[io++] = ix[i] + c0; q.dispose(); });
        var gpl = new T.BufferGeometry(); gpl.setAttribute('position', new T.BufferAttribute(P3, 3)); gpl.setIndex(new T.BufferAttribute(I3, 1)); gpl.computeVertexNormals();
        plateMesh = new T.Mesh(gpl, new T.MeshStandardMaterial({ color: TINT.plate, roughness: 0.7, metalness: 0.02, side: T.DoubleSide, transparent: true, opacity: 0.45, depthWrite: false })); plateMesh.frustumCulled = false; plateMesh.renderOrder = 2; root.add(plateMesh);
      }
      /* linee della struttura (corde tendinee) */
      (inf.lines || []).forEach(function (q) {
        var gl = new T.BufferGeometry(); gl.setAttribute('position', new T.BufferAttribute(pos, 3)); gl.setIndex(new T.BufferAttribute(q.idx, 1));
        var ln = new T.LineSegments(gl, new T.LineBasicMaterial({ color: 0xf4ead6, transparent: true, opacity: 0.8 })); ln.frustumCulled = false; root.add(ln); lineObj.push(ln);
      });
      /* fibre: un trattino per triangolo, lungo la direzione corrente della fibra */
      var F = inf.fibers, nf = F.layer.length, nl = 0; for (k = 0; k < nf; k++) nl = Math.max(nl, F.layer[k] + 1);
      var colors = [0xff8a4a, 0xd9dee6, 0x5f9df0, 0xb9a0e8, 0x7fd3a8];
      for (var l = 0; l < nl; l++) {
        var ids = []; for (k = 0; k < nf; k++) if (F.layer[k] === l) ids.push(k);
        var g2 = new T.BufferGeometry(); g2.setAttribute('position', new T.BufferAttribute(new Float32Array(6 * ids.length), 3));
        var ls = new T.LineSegments(g2, new T.LineBasicMaterial({ color: nl === 1 ? colors[0] : l === 0 ? colors[0] : l === nl - 1 ? colors[2] : colors[1], transparent: true, opacity: 0.95 }));
        ls.userData = { ids: ids, layer: l, half: null }; ls.frustumCulled = false; root.add(ls); fibObj.push(ls);
      }
      /* sezioni del campo: due piani con tessitura N×N */
      for (k = 0; k < 2; k++) {
        var tex = mkTex(inf.N, inf.N);
        var gp = new T.BufferGeometry(); gp.setAttribute('position', new T.BufferAttribute(new Float32Array(12), 3)); gp.setAttribute('uv', new T.BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2)); gp.setIndex([0, 1, 2, 0, 2, 3]);
        var mp = new T.Mesh(gp, new T.MeshBasicMaterial({ map: tex, side: T.DoubleSide, transparent: true, opacity: 0.96, depthWrite: false })); mp.frustumCulled = false; mp.visible = false; mp.renderOrder = 3; root.add(mp); slices.push(mp);
      }
      /* vettori sulla prima sezione */
      var ga = new T.BufferGeometry(); ga.setAttribute('position', new T.BufferAttribute(new Float32Array(18 * inf.N * Math.max(inf.N, inf.Nz || inf.N)), 3)); ga.setDrawRange(0, 0);
      arrows = new T.LineSegments(ga, new T.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthTest: false })); arrows.frustumCulled = false; arrows.renderOrder = 5; root.add(arrows);
      /* traccianti */
      var gt = new T.BufferGeometry(); gt.setAttribute('position', new T.BufferAttribute(new Float32Array(3 * 9000), 3)); gt.setAttribute('color', new T.BufferAttribute(new Float32Array(3 * 9000), 3)); gt.setDrawRange(0, 0);
      tracers = new T.Points(gt, new T.PointsMaterial({ size: 0.0125 * L, vertexColors: true, sizeAttenuation: true, transparent: true, opacity: 0.95 })); tracers.frustumCulled = false; root.add(tracers);
      /* porte */
      inf.sources.forEach(function (s, n) {
        var m = new T.Mesh(s.ball ? new T.SphereGeometry(Math.max(s.r, 0.3), 16, 12) : new T.CircleGeometry(s.r, 40), new T.MeshBasicMaterial({ color: 0x3a4658, side: T.DoubleSide, transparent: true, opacity: 0.55, depthWrite: false })); m.position.set(s.x, s.y, s.z); m.userData = { n: n, diode: s.diode, ball: s.ball }; root.add(m); ports.push(m);
        var ring = new T.LineLoop(new T.BufferGeometry().setFromPoints(new T.Path().absarc(0, 0, s.r, 0, 2 * Math.PI).getPoints(48)), new T.LineBasicMaterial({ color: 0xe2e9f2 })); ring.position.copy(m.position); ring.userData = { ring: true }; m.userData.ring = ring; root.add(ring);
      });
      /* dominio periodico */
      box = new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry(L, Ly, Lz)), new T.LineBasicMaterial({ color: 0x2e4160 })); box.position.set(L / 2, Ly / 2, Lz / 2); root.add(box);
      if (!keepView) setView('fronte');
      applyOptions(); needs = true;
    }

    function setView(name) {
      if (!info) return; var c = info.camera || { target: [info.L / 2, info.L / 2, info.L / 2], dist: 2 * info.L }, t = c.target, d = c.dist;
      controls.target.set(t[0], t[1], t[2]);
      if (name === 'fronte') camera.position.set(t[0] + 0.28 * d, t[1] - 0.93 * d, t[2] + 0.22 * d);
      else if (name === 'lato') camera.position.set(t[0] + 0.96 * d, t[1] - 0.25 * d, t[2] + 0.12 * d);
      else if (name === 'base') camera.position.set(t[0] + 0.02 * d, t[1] - 0.12 * d, t[2] + 0.99 * d);
      else if (name === 'apice') camera.position.set(t[0] + 0.02 * d, t[1] - 0.12 * d, t[2] - 0.99 * d);
      camera.near = d / 200; camera.far = d * 20; camera.updateProjectionMatrix(); controls.update(); needs = true;
    }

    function applyOptions() {
      if (!info) return; var planes = O.cut ? [clip] : [], none = [];
      surf.forEach(function (m) {
        var s = m.userData.s, st = s.style, nl = s.nLayers || 1, show = true, op = O.opacity, cl = O.cut;
        if (st === 'valve') { op = 1; cl = false; }                                   /* le valvole si vedono sempre intere */
        else if (st === 'muscle') {
          show = O.layers === 'all' || (O.layers === 'endo' && s.layer === 0) || (O.layers === 'epi' && s.layer === nl - 1);
          if (O.glass) { show = O.layers !== 'none' && s.layer === nl - 1; op = 0.3; cl = false; }
          else if (O.layers === 'all' && !O.cut && s.layer > 0) op = Math.min(op, 0.35);
        }
        else if (st === 'plate') { show = O.layers !== 'none'; op = O.glass ? 0.2 : 0.4; if (O.glass) cl = false; }
        else if (st === 'membrane') { show = O.layers !== 'none'; op = Math.min(op, O.cut ? 1 : 0.55); }
        else { show = O.layers !== 'none'; if (O.glass) { op = st === 'septum' ? 0.6 : 0.26; cl = false; } }
        m.visible = show; m.material.opacity = op; m.material.depthWrite = op > 0.98; m.renderOrder = op > 0.98 ? 0 : 2; m.material.clippingPlanes = cl ? planes : none; m.material.needsUpdate = true;
      });
      if (plateMesh) { plateMesh.visible = O.layers !== 'none'; plateMesh.material.opacity = O.glass ? 0.2 : 0.42; plateMesh.material.clippingPlanes = O.glass ? none : planes; plateMesh.material.needsUpdate = true; }
      lineObj.forEach(function (l) { l.material.clippingPlanes = none; });
      fibObj.forEach(function (f) { var nl = fibObj.length, l = f.userData.layer; f.visible = O.fibers === 'all' || (O.fibers === 'endo' && l === 0) || (O.fibers === 'epi' && l === nl - 1) || (O.fibers === 'mid' && l > 0 && l < nl - 1); f.material.clippingPlanes = planes; f.material.needsUpdate = true; });
      if (tracers) { tracers.visible = O.tracers; tracers.material.clippingPlanes = O.glass ? none : planes; tracers.material.needsUpdate = true; }
      ports.forEach(function (p) { p.visible = O.ports; p.userData.ring.visible = O.ports && !p.userData.ball; });
      if (box) box.visible = O.box;
      if (lastFrame) setFrame(lastFrame); needs = true;
    }
    /* spaccato che segue la vista: il piano di taglio passa per il centro e guarda sempre verso l'osservatore */
    function followClip() {
      if (!info) return; var t = controls.target, dx = t.x - camera.position.x, dy = t.y - camera.position.y, l = Math.hypot(dx, dy);
      if (O.follow && l > 1e-9) { clip.normal.set(dx / l, dy / l, 0); clip.constant = -(dx / l * t.x + dy / l * t.y); }
      else { var cy = info.geom ? info.geom.cy : (info.Ly || info.L) / 2; clip.normal.set(0, 1, 0); clip.constant = -(cy - 0.002 * info.L); }
    }
    function setOption(k, v) { O[k] = v; applyOptions(); }

    function colorWall(fr) {
      var M = info.M, lam = fr.lam, lut = LUT.wall, m, s, i, mode = O.wall;
      if (mode === 'lam' && lam) { for (m = 0; m < M; m++) { s = (lam[m] - 0.7) / 0.6; i = 3 * Math.max(0, Math.min(255, Math.round(s * 255))); col[3 * m] = lut[i] / 255; col[3 * m + 1] = lut[i + 1] / 255; col[3 * m + 2] = lut[i + 2] / 255; } }
      else if (mode === 'act') { var a = fr.act || 0; for (m = 0; m < M; m++) { col[3 * m] = 0.62 + 0.36 * a; col[3 * m + 1] = 0.66 - 0.24 * a; col[3 * m + 2] = 0.72 - 0.5 * a; } }
      else { for (m = 0; m < M; m++) { col[3 * m] = 0.80; col[3 * m + 1] = 0.47; col[3 * m + 2] = 0.42; } }
      surf.forEach(function (ms) { ms.geometry.attributes.color.needsUpdate = true; });
    }
    function scalarOf(sl, mode, k) { var u = sl.u[k], v = sl.v[k], w = sl.w[k]; return mode === 'speed' ? Math.sqrt(u * u + v * v + w * w) : mode === 'pres' ? sl.p[k] : mode === 'w' ? w : mode === 'u' ? u : v; }
    function updateSlice(mesh, sl, on) {
      mesh.visible = !!(on && sl); if (!mesh.visible) return null;
      var n1 = sl.n1 || sl.n, n2 = sl.n2 || sl.n, NN = n1 * n2, L = info.L, Ly = info.Ly || L, Lz = info.Lz || L, P = mesh.geometry.attributes.position.array, a = sl.axis, p = sl.pos, tex = mesh.material.map, mode = O.field, k, s, i, lut, div = mode !== 'speed';
      if (tex.image.width !== n1 || tex.image.height !== n2) { tex.dispose(); tex = mesh.material.map = mkTex(n1, n2); mesh.material.needsUpdate = true; }
      var D = tex.image.data;
      if (a === 0) P.set([p, 0, 0, p, Ly, 0, p, Ly, Lz, p, 0, Lz]); else if (a === 1) P.set([0, p, 0, L, p, 0, L, p, Lz, 0, p, Lz]); else P.set([0, 0, p, L, 0, p, L, Ly, p, 0, Ly, p]);
      mesh.geometry.attributes.position.needsUpdate = true;
      var mx = mode === 'pres' ? O.pmax : O.vmax;
      if (!(mx > 0)) { mx = 1e-12; for (k = 0; k < NN; k++) { s = Math.abs(scalarOf(sl, mode, k)); if (s > mx) mx = s; } }
      lut = div ? LUT.div : LUT.seq;
      /* l'opacità cresce con il valore: dove il fluido è fermo la sezione è trasparente e lascia vedere la parete */
      var al;
      for (k = 0; k < NN; k++) { s = scalarOf(sl, mode, k) / mx; al = Math.abs(s); s = div ? 0.5 + 0.5 * s : s; i = 3 * Math.max(0, Math.min(255, Math.round(s * 255))); D[4 * k] = lut[i]; D[4 * k + 1] = lut[i + 1]; D[4 * k + 2] = lut[i + 2]; D[4 * k + 3] = O.veil ? 255 : Math.max(0, Math.min(255, Math.round((al - 0.015) / 0.22 * 255))); }
      tex.needsUpdate = true; return { max: mx, div: div };
    }
    function updateArrows(sl) {
      if (!O.arrows || !sl || !O.slice0) { arrows.geometry.setDrawRange(0, 0); return; }
      var N = sl.n1 || sl.n, N2a = sl.n2 || sl.n, h = info.h, a = sl.axis, p = sl.pos, P = arrows.geometry.attributes.position.array, st = O.arrowStep || (N > 40 ? 2 : 1), vref = O.vmax || info.vscale || 1, sc = 1.1 * h * st / vref, n = 0, q, r, k, x, y, z, a1, a2, len, mxl = 1.6 * h * st, thr = 0.07 * vref;
      for (r = 0; r < N2a; r += st) for (q = 0; q < N; q += st) {
        k = r * N + q; if (a === 0) { a1 = sl.v[k]; a2 = sl.w[k]; x = p; y = q * h; z = r * h; } else if (a === 1) { a1 = sl.u[k]; a2 = sl.w[k]; x = q * h; y = p; z = r * h; } else { a1 = sl.u[k]; a2 = sl.v[k]; x = q * h; y = r * h; z = p; }
        len = Math.sqrt(a1 * a1 + a2 * a2); if (len < thr) continue;
        var f = sc; if (len * sc > mxl) f = mxl / len; var d1 = a1 * f, d2 = a2 * f, hx = 0.28, bx = -d1 * hx - d2 * hx * 0.6, by = -d2 * hx + d1 * hx * 0.6, cx2 = -d1 * hx + d2 * hx * 0.6, cy2 = -d2 * hx - d1 * hx * 0.6;
        function put(e1, e2, f1, f2) { if (a === 0) { P[n++] = x; P[n++] = y + e1; P[n++] = z + e2; P[n++] = x; P[n++] = y + f1; P[n++] = z + f2; } else if (a === 1) { P[n++] = x + e1; P[n++] = y; P[n++] = z + e2; P[n++] = x + f1; P[n++] = y; P[n++] = z + f2; } else { P[n++] = x + e1; P[n++] = y + e2; P[n++] = z; P[n++] = x + f1; P[n++] = y + f2; P[n++] = z; } }
        put(0, 0, d1, d2); put(d1, d2, d1 + bx, d2 + by); put(d1, d2, d1 + cx2, d2 + cy2);
      }
      arrows.geometry.setDrawRange(0, n / 3); arrows.geometry.attributes.position.needsUpdate = true;
    }
    function updateFibers() {
      var F = info.fibers, idx = F.idx, c = F.c;
      fibObj.forEach(function (f) {
        if (!f.visible) return; var ids = f.userData.ids, P = f.geometry.attributes.position.array, half = f.userData.half, n, k, i, j, l, gx, gy, gz, vx, vy, vz, s;
        if (!half) { half = f.userData.half = new Float32Array(ids.length); for (n = 0; n < ids.length; n++) { k = ids[n]; i = 3 * idx[3 * k]; j = 3 * idx[3 * k + 1]; l = 3 * idx[3 * k + 2]; var ax = pos[j] - pos[i], ay = pos[j + 1] - pos[i + 1], az = pos[j + 2] - pos[i + 2], bx = pos[l] - pos[i], by = pos[l + 1] - pos[i + 1], bz = pos[l + 2] - pos[i + 2]; half[n] = 0.36 * Math.sqrt(Math.hypot(ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx) * 1.1547); } }
        for (n = 0; n < ids.length; n++) {
          k = ids[n]; i = 3 * idx[3 * k]; j = 3 * idx[3 * k + 1]; l = 3 * idx[3 * k + 2]; var c0 = c[3 * k], c1 = c[3 * k + 1], c2 = c[3 * k + 2];
          gx = (pos[i] + pos[j] + pos[l]) / 3; gy = (pos[i + 1] + pos[j + 1] + pos[l + 1]) / 3; gz = (pos[i + 2] + pos[j + 2] + pos[l + 2]) / 3;
          vx = c0 * pos[i] + c1 * pos[j] + c2 * pos[l]; vy = c0 * pos[i + 1] + c1 * pos[j + 1] + c2 * pos[l + 1]; vz = c0 * pos[i + 2] + c1 * pos[j + 2] + c2 * pos[l + 2]; s = half[n];
          P[6 * n] = gx - s * vx; P[6 * n + 1] = gy - s * vy; P[6 * n + 2] = gz - s * vz; P[6 * n + 3] = gx + s * vx; P[6 * n + 4] = gy + s * vy; P[6 * n + 5] = gz + s * vz;
        }
        f.geometry.attributes.position.needsUpdate = true;
      });
    }

    function setFrame(fr) {
      if (!info || !fr) return; lastFrame = fr; pos.set(fr.pos);
      surf.forEach(function (m) { if (!m.visible) return; m.geometry.attributes.position.needsUpdate = true; m.geometry.computeVertexNormals(); });
      lineObj.forEach(function (l) { l.geometry.attributes.position.needsUpdate = true; });
      colorWall(fr); updateFibers();
      var s0 = fr.slices && fr.slices[0], s1 = fr.slices && fr.slices[1], r0 = updateSlice(slices[0], s0, O.slice0), r1 = updateSlice(slices[1], s1, O.slice1);
      updateArrows(s0);
      if (tracers && fr.trp) {
        var n = fr.trc.length, P = tracers.geometry.attributes.position.array, C = tracers.geometry.attributes.color.array, k; P.set(fr.trp.subarray(0, 3 * n));
        for (k = 0; k < n; k++) { if (fr.trc[k] === 1) { C[3 * k] = 1.0; C[3 * k + 1] = 0.50; C[3 * k + 2] = 0.22; } else if (fr.trc[k] === 2) { C[3 * k] = 0.35; C[3 * k + 1] = 0.62; C[3 * k + 2] = 1.0; } else { C[3 * k] = 0.70; C[3 * k + 1] = 0.76; C[3 * k + 2] = 0.84; } }
        tracers.geometry.setDrawRange(0, n); tracers.geometry.attributes.position.needsUpdate = true; tracers.geometry.attributes.color.needsUpdate = true;
      } else if (tracers) tracers.geometry.setDrawRange(0, 0);
      ports.forEach(function (p) { var q = fr.Q ? fr.Q[p.userData.n] : 0, open = fr.open && fr.open[p.userData.n] && Math.abs(q) > 1e-9; p.material.color.setHex(p.userData.ball ? (q > 1 ? 0x5fd39a : q < -1 ? 0xff6b81 : 0x3a4658) : open ? (p.userData.diode > 0 ? 0x5fd39a : 0xff6b81) : 0x3a4658); p.material.opacity = open ? 0.8 : 0.5; });
      if (legendCb) legendCb({ field: O.field, slice: r0 || r1, wall: O.wall, lutSeq: css(LUT.seq), lutDiv: css(LUT.div), lutWall: css(LUT.wall) });
      needs = true;
    }

    function resize() { var w = fixed ? fixed[0] : canvas.clientWidth, h = fixed ? fixed[1] : canvas.clientHeight; if (!w || !h) return; if (fixed) renderer.setPixelRatio(1); else renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2)); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); needs = true; }
    /* ruota il punto di vista attorno all'asse verticale passante per il bersaglio */
    function orbit(a) { var t = controls.target, dx = camera.position.x - t.x, dy = camera.position.y - t.y, c = Math.cos(a), s = Math.sin(a); camera.position.x = t.x + c * dx - s * dy; camera.position.y = t.y + s * dx + c * dy; camera.lookAt(t); needs = true; }
    function draw() { followClip(); renderer.render(scene, camera); needs = false; }
    function tick() {
      if (disposed) return; requestAnimationFrame(tick);
      if (auto) orbit(auto);
      if (controls.update() || needs) draw();
    }
    controls.addEventListener('change', function () { needs = true; });
    resize(); tick();
    return { luts: LUT, setCase: setCase, setFrame: setFrame, setOption: setOption, options: O, setView: setView, resize: resize, setAuto: function (v) { auto = v === true ? 0.004 : (v || 0); }, orbit: orbit,
      /* misura fissa della tela (per le riprese): null per tornare a quella dello schermo */
      setFixedSize: function (w, h) { fixed = w ? [w, h] : null; resize(); draw(); },
      render: draw, snapshot: function () { draw(); return canvas.toDataURL('image/png'); }, canvas: canvas,
      dispose: function () { disposed = true; clear(); renderer.dispose(); } };
  }
  return { create: create, LUT: LUT, css: css };
})();
