/* Jonli tabiat: shamolda tebranuvchi daraxtlar, maysa, gullar, oqar ariq, kapalaklar.
   env.js dan keyin, app.js dan oldin yuklanadi. */
(function () {
  'use strict';
  var Env = window.HovliEnv;
  if (!Env || !window.THREE) return;
  var WIND = { value: 0 };
  var LOWP = (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) || (navigator.hardwareConcurrency || 8) <= 4;

  // ---------- Shamol: vertex shaderga yengil tebranish ----------
  function addWind(mat, amp, mode) {
    if (!mat || !mat.isMaterial || mat.userData.windOn) return;
    mat.userData.windOn = true;
    var uAmp = { value: amp };
    mat.onBeforeCompile = function (sh) {
      sh.uniforms.uWind = WIND;
      sh.uniforms.uAmp = uAmp;
      sh.vertexShader = 'uniform float uWind;\nuniform float uAmp;\n' + sh.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n' +
        'vec4 wW = vec4(transformed, 1.0);\n' +
        '#ifdef USE_INSTANCING\n wW = instanceMatrix * wW;\n#endif\n' +
        'wW = modelMatrix * wW;\n' +
        (mode === 'grass'
          ? 'float hW = max(transformed.y, 0.0);\n'
          : 'float hW = clamp(wW.y - 0.9, 0.0, 9.0);\n') +
        'float sW = sin(uWind * 1.55 + wW.x * 0.21 + wW.z * 0.17) * 0.7 + sin(uWind * 3.4 + wW.x * 0.9 + wW.y * 0.7) * 0.3;\n' +
        'transformed.x += sW * uAmp * hW;\n' +
        'transformed.z += cos(uWind * 1.2 + wW.z * 0.29 + wW.x * 0.13) * uAmp * 0.55 * hW;\n');
    };
    mat.customProgramCacheKey = function () { return 'wind-' + (mode || 'tree'); };
    mat.needsUpdate = true;
  }
  var LEAF_HEX = [0x4e8a34, 0x3b6e2a, 0x5c9a3a];   // models.js daraxt va ishkom barglari

  function windAll(root, envMats) {
    var set = [];
    if (envMats) ['leaf', 'leafB', 'leafC', 'vine'].forEach(function (k) { if (envMats[k]) set.push(envMats[k]); });
    root.traverse(function (o) {
      if (!o.isMesh || !o.material) return;
      (Array.isArray(o.material) ? o.material : [o.material]).forEach(function (m) {
        if (m && m.color && LEAF_HEX.indexOf(m.color.getHex()) >= 0 && set.indexOf(m) < 0) set.push(m);
      });
    });
    set.forEach(function (m) { addWind(m, 0.010); });
  }

  // ---------- Maysa va gullar ----------
  var rnd = (function () { var s = 7; return function () { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; })();
  function tuftGeometry() {
    var pos = [], col = [], n = 5;
    for (var i = 0; i < n; i++) {
      var a = (i / n) * Math.PI * 2 + rnd() * 0.6, r = 0.03 + rnd() * 0.04;
      var cx = Math.cos(a) * r, cz = Math.sin(a) * r, h = 0.22 + rnd() * 0.22, w = 0.035;
      var lean = 0.05 + rnd() * 0.08, dx = Math.cos(a) * lean, dz = Math.sin(a) * lean;
      var px = -Math.sin(a) * w, pz = Math.cos(a) * w;
      pos.push(cx - px, 0, cz - pz, cx + px, 0, cz + pz, cx + dx, h, cz + dz);
      col.push(0.22, 0.36, 0.12, 0.22, 0.36, 0.12, 0.62, 0.78, 0.32);
    }
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.computeVertexNormals();
    return g;
  }
  var grassMat = null, flowerMat = null, stemMat = null;
  function mats() {
    if (grassMat) return;
    grassMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide });
    addWind(grassMat, 0.35, 'grass');
    flowerMat = new THREE.MeshStandardMaterial({ roughness: 0.6, flatShading: true });
    addWind(flowerMat, 0.25, 'grass');
  }

  function blocked(rects, x, z) {
    for (var i = 0; i < rects.length; i++) {
      var r = rects[i];
      if (x > r[0] && x < r[1] && z > r[2] && z < r[3]) return true;
    }
    return false;
  }
  function itemRects(L) {
    var out = [], it = L.items || {};
    Object.keys(it).forEach(function (k) {
      var o = it[k];
      if (!o || typeof o !== 'object') return;
      if (k === 'house') {
        if (o.fx0 != null) out.push([o.fx0 - 0.4, o.fx1 + 0.4, o.fz0 - 0.4, o.fz1 + 0.4]);
        if (o.ax0 != null) out.push([o.ax0 - 0.2, o.ax1 + 0.2, o.az0 - 0.2, o.az1 + 0.2]);
        return;
      }
      if (k === 'garden') return;
      if (o.x0 != null && o.z0 != null) out.push([Math.min(o.x0, o.x1, o.omborX0 != null ? o.omborX0 : o.x0, o.omborX1 != null ? o.omborX1 : o.x1) - 0.3,
        Math.max(o.x1, o.x0, o.omborX1 != null ? o.omborX1 : o.x1) + 0.3, o.z0 - 0.3, o.z1 + 0.3]);
    });
    if (L.gate) out.push([L.gate.x - L.gate.w / 2 - 1, L.gate.x + L.gate.w / 2 + 1, L.D / 2 - 6, L.D / 2 + 0.5]);
    if (L.gate && L.gate.kalitkaX != null) out.push([L.gate.kalitkaX - 1, L.gate.kalitkaX + 1, L.D / 2 - 4, L.D / 2 + 0.5]);
    return out;
  }

  function buildNature(L) {
    mats();
    var W = L.W, D = L.D, root = new THREE.Group(); root.name = 'tabiat';
    var rects = itemRects(L), spots = [], flowers = [];
    var k = LOWP ? 0.5 : 1;
    function band(x0, x1, z0, z1, n, fl) {
      n = Math.round(n * k);
      for (var i = 0; i < n; i++) {
        var x = x0 + rnd() * (x1 - x0), z = z0 + rnd() * (z1 - z0);
        if (blocked(rects, x, z)) continue;
        spots.push([x, z, 0.7 + rnd() * 0.8]);
        if (fl && rnd() < fl) flowers.push([x + (rnd() - 0.5) * 0.2, z + (rnd() - 0.5) * 0.2]);
      }
    }
    // hovli devorlari bo'ylab (yon va orqa)
    band(-W / 2 + 0.15, -W / 2 + 0.8, -D / 2 + 0.2, D / 2 - 0.3, D * 9, 0.12);
    band(W / 2 - 0.8, W / 2 - 0.15, -D / 2 + 0.2, D / 2 - 0.3, D * 9, 0.12);
    band(-W / 2 + 0.2, W / 2 - 0.2, -D / 2 + 0.15, -D / 2 + 0.8, W * 9, 0.12);
    // bog' (ishkom, daraxtlar) maydoni
    var gd = L.items && L.items.garden;
    if (gd && gd.x0 != null) band(gd.x0 + 0.1, gd.x1 - 0.1, gd.z0 + 0.1, gd.z1 - 0.1, (gd.x1 - gd.x0) * (gd.z1 - gd.z0) * 5, 0.25);
    // ariq bo'yi (ko'cha tomonda)
    var za = D / 2 + 0.1 + 1.9, X = W / 2 + 30;
    band(-X, X, za - 0.3, za - 0.22, X * 5, 0.18);
    band(-X, X, za + 0.22, za + 0.3, X * 5, 0.18);
    // hovli ichida tasodifiy o'tlar
    band(-W / 2 + 1, W / 2 - 1, -D / 2 + 1, D / 2 - 2, W * D * 0.25, 0.05);

    var geo = tuftGeometry(), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s = new THREE.Vector3();
    var grass = new THREE.InstancedMesh(geo, grassMat, Math.max(1, spots.length));
    spots.forEach(function (p, i) {
      e.set(0, rnd() * 6.28, 0); q.setFromEuler(e);
      var y = Math.abs(p[1] - za) < 0.4 ? 0.045 : 0.03;
      v.set(p[0], y, p[1]); s.set(p[2], p[2] * (0.8 + rnd() * 0.5), p[2]);
      grass.setMatrixAt(i, m4.compose(v, q, s));
    });
    grass.count = spots.length; grass.receiveShadow = true; grass.frustumCulled = false;
    root.add(grass);

    var cols = [0xe53935, 0xfdd835, 0xffffff, 0xab47bc, 0xff7043, 0x42a5f5];
    var fgeo = new THREE.OctahedronGeometry(0.045, 0); fgeo.translate(0, 0.3, 0);
    var fl = new THREE.InstancedMesh(fgeo, flowerMat, Math.max(1, flowers.length));
    var c = new THREE.Color();
    flowers.forEach(function (p, i) {
      v.set(p[0], 0.03, p[1]); q.identity(); var sc = 0.8 + rnd() * 0.7; s.set(sc, 0.7 + rnd() * 0.6, sc);
      fl.setMatrixAt(i, m4.compose(v, q, s));
      fl.setColorAt(i, c.setHex(cols[Math.floor(rnd() * cols.length)]));
    });
    fl.count = flowers.length; fl.frustumCulled = false;
    root.add(fl);

    // kapalaklar
    var flyers = [], bcols = [0xffffff, 0xffeb3b, 0xff9800, 0x90caf9];
    var nB = LOWP ? 4 : 8;
    for (var b = 0; b < nB; b++) {
      var bm = new THREE.MeshStandardMaterial({ color: bcols[b % bcols.length], side: THREE.DoubleSide, roughness: 0.8 });
      var g = new THREE.Group();
      var wg = new THREE.PlaneGeometry(0.09, 0.07); wg.translate(0.045, 0, 0);
      var wl = new THREE.Mesh(wg, bm), wr = new THREE.Mesh(wg, bm);
      wl.rotation.x = wr.rotation.x = -Math.PI / 2; wr.scale.x = -1;
      var pl = new THREE.Group(), pr = new THREE.Group(); pl.add(wl); pr.add(wr);
      g.add(pl, pr);
      var home = gd && gd.x0 != null && b % 2 === 0
        ? new THREE.Vector3((gd.x0 + gd.x1) / 2, 0, (gd.z0 + gd.z1) / 2)
        : new THREE.Vector3((rnd() - 0.5) * W * 1.4, 0, za + (rnd() - 0.5) * 1.5);
      g.userData = { home: home, ph: rnd() * 6.28, sp: 0.5 + rnd() * 0.5, r: 1.2 + rnd() * 2.2, pl: pl, pr: pr };
      flyers.push(g); root.add(g);
    }
    root.userData.flyers = flyers;
    return root;
  }

  // ---------- Oqar ariq suvi ----------
  function waterTexture() {
    var c = document.createElement('canvas'); c.width = 128; c.height = 32;
    var x = c.getContext('2d');
    x.fillStyle = '#4f8fb3'; x.fillRect(0, 0, 128, 32);
    for (var i = 0; i < 40; i++) {
      x.strokeStyle = 'rgba(255,255,255,' + (0.15 + Math.random() * 0.35) + ')';
      x.lineWidth = 1 + Math.random() * 1.5;
      var y = Math.random() * 32, x0 = Math.random() * 128, l = 6 + Math.random() * 22;
      x.beginPath(); x.moveTo(x0, y); x.quadraticCurveTo(x0 + l / 2, y + (Math.random() - 0.5) * 3, x0 + l, y); x.stroke();
    }
    var t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  }
  function flowingAriq(hovli, L) {
    var za = L.D / 2 + 0.1 + 1.9, found = null;
    hovli.traverse(function (o) {
      if (found || !o.isMesh || !o.geometry || !o.geometry.parameters) return;
      var p = o.geometry.parameters;
      if (Math.abs(o.position.z - za) < 0.05 && Math.abs(p.depth - 0.4) < 0.01 && p.height < 0.05) found = o;
    });
    if (!found) return null;
    var tex = waterTexture();
    tex.repeat.set(found.geometry.parameters.width / 2.5, 1);
    found.material = new THREE.MeshStandardMaterial({ color: 0xffffff, map: tex, roughness: 0.15, metalness: 0.2, emissive: 0x0d2a3a, emissiveIntensity: 0.4 });
    found.position.y += 0.005;
    return tex;
  }

  // ---------- Ulanish ----------
  var oldBuild = Env.build, oldAnim = Env.animate;
  Env.build = function (L, hovli) {
    var root = oldBuild.apply(this, arguments);
    try {
      windAll(root, Env.mats && Env.mats());
      if (hovli) windAll(hovli, null);
      var nat = buildNature(L);
      root.add(nat);
      root.userData.nature = nat;
      root.userData.ariqTex = hovli ? flowingAriq(hovli, L) : null;
    } catch (err) { console.warn('tabiat', err); }
    return root;
  };
  Env.animate = function (env, dt, time) {
    oldAnim.apply(this, arguments);
    if (!env) return;
    WIND.value = time;
    var u = env.userData;
    if (u.ariqTex) u.ariqTex.offset.x -= dt * 0.35;
    if (u.nature) u.nature.userData.flyers.forEach(function (f) {
      var d = f.userData, a = time * d.sp + d.ph;
      f.position.set(d.home.x + Math.cos(a) * d.r + Math.sin(a * 2.3) * 0.4, 0.5 + Math.abs(Math.sin(a * 1.7)) * 0.9, d.home.z + Math.sin(a * 1.3) * d.r);
      f.rotation.y = -a;
      var fl = Math.sin(time * 18 + d.ph) * 0.9;
      d.pl.rotation.z = fl; d.pr.rotation.z = -fl;
    });
  };
})();
