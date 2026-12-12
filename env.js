/* =====================================================================
   env.js — 3D sahna atrofi: osmon, tog'lar, bulutlar, qo'shni uylar,
   ko'cha hayoti (mashina, odamlar, chiroq ustunlari) va kun vaqti.
   Bog'liqliklar: THREE. Global: window.HovliEnv
   ===================================================================== */
(function () {
  'use strict';

  function mat(color, opts) {
    var o = { color: color, roughness: 0.85 };
    if (opts) Object.keys(opts).forEach(function (k) { o[k] = opts[k]; });
    return new THREE.MeshStandardMaterial(o);
  }
  // Atrof uchun umumiy materiallar (bir marta yaratiladi)
  var E = null;
  function materials() {
    if (E) return E;
    E = {
      hill: mat(0x8fa56b, { flatShading: true, roughness: 1 }),
      hillFar: mat(0xa9b7a4, { flatShading: true, roughness: 1 }),
      snow: mat(0xf3f5f7, { flatShading: true, roughness: 1 }),
      cloud: mat(0xffffff, { roughness: 1, emissive: 0xffffff, emissiveIntensity: 0.15 }),
      wallA: mat(0xd8c3a0), wallB: mat(0xb9714f), wallC: mat(0xe7dcc8), wallD: mat(0xc9a46a),
      roofA: mat(0x7a1f22, { roughness: 0.6 }), roofB: mat(0x8aa3b8, { roughness: 0.8 }), roofC: mat(0x2f6b3a, { roughness: 0.6 }),
      fence: mat(0xa89c88, { roughness: 1 }),
      win: mat(0x6f9fc0, { roughness: 0.2, metalness: 0.4, emissive: 0x000000 }),
      carBody: [mat(0xf2f2f2, { roughness: 0.3, metalness: 0.5 }), mat(0x1f3e73, { roughness: 0.3, metalness: 0.5 }), mat(0x8a1c1c, { roughness: 0.3, metalness: 0.5 })],
      carGlass: mat(0x253540, { roughness: 0.1, metalness: 0.6 }),
      tyre: mat(0x1b1b1b, { roughness: 0.9 }),
      lamp: mat(0x3a3f44, { roughness: 0.5, metalness: 0.6 }),
      bulb: mat(0xfff3d0, { emissive: 0x000000, roughness: 0.3 }),
      skin: mat(0xd6a77a), shirt: [mat(0x2d6cb5), mat(0xb23a48), mat(0x3f8f5a), mat(0xe0b03a)], pants: mat(0x33384a),
      trunk: mat(0x6b4a2b), leaf: mat(0x4f8a3a, { flatShading: true }), leafB: mat(0x3d7a32, { flatShading: true }),
      bird: mat(0x2b2b2b)
    };
    return E;
  }

  function bx(w, h, d, m, x, y, z, cast) {
    var o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    o.position.set(x, y, z);
    o.castShadow = !!cast; o.receiveShadow = true;
    return o;
  }

  /* ---------------- Osmon (gradient gumbaz) ---------------- */
  var skyMat = null;
  function buildSky() {
    if (skyMat) skyMat.dispose();
    skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: new THREE.Color(0x5d9fd6) }, bottom: { value: new THREE.Color(0xdcecf3) } },
      vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 top; uniform vec3 bottom; varying vec3 vP; void main(){ float h = clamp(vP.y * 1.6 + 0.05, 0.0, 1.0); gl_FragColor = vec4(mix(bottom, top, pow(h, 0.75)), 1.0); }'
    });
    var sky = new THREE.Mesh(new THREE.SphereGeometry(900, 24, 12), skyMat);
    sky.name = 'sky';
    sky.renderOrder = -1;
    return sky;
  }

  /* ---------------- Tog'lar va tepaliklar ---------------- */
  function buildHills(R) {
    var e = materials(), g = new THREE.Group();
    var seed = 7;
    function rnd() { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; }
    for (var i = 0; i < 26; i++) {
      var a = (i / 26) * Math.PI * 2 + rnd() * 0.15;
      var far = i % 2 === 0;
      var r = R * (far ? 1.55 : 1.15) + rnd() * 30;
      var h = far ? 40 + rnd() * 60 : 10 + rnd() * 18;
      var rad = far ? 70 + rnd() * 40 : 35 + rnd() * 25;
      var m = new THREE.Mesh(new THREE.ConeGeometry(rad, h, 7, 1), far ? e.hillFar : e.hill);
      m.position.set(Math.cos(a) * r, h / 2 - 1, Math.sin(a) * r);
      m.rotation.y = rnd() * 3;
      g.add(m);
      if (far && h > 75) {
        var cap = new THREE.Mesh(new THREE.ConeGeometry(rad * 0.28, h * 0.28, 7, 1), e.snow);
        cap.position.set(m.position.x, h - 1 - h * 0.14 + 0.5, m.position.z);
        cap.rotation.y = m.rotation.y;
        g.add(cap);
      }
    }
    return g;
  }

  /* ---------------- Bulutlar va qushlar ---------------- */
  function buildClouds(R) {
    var e = materials(), g = new THREE.Group();
    g.name = 'clouds';
    var geo = new THREE.IcosahedronGeometry(1, 1);
    for (var i = 0; i < 9; i++) {
      var c = new THREE.Group();
      var n = 4 + (i % 3);
      for (var k = 0; k < n; k++) {
        var p = new THREE.Mesh(geo, e.cloud);
        var s = 5 + ((i * 7 + k * 3) % 5);
        p.scale.set(s * 1.4, s * 0.8, s);
        p.position.set(k * 6 - n * 3, (k % 2) * 2, ((k * 5) % 3) * 3);
        c.add(p);
      }
      var a = i / 9 * Math.PI * 2;
      c.position.set(Math.cos(a) * R * (0.5 + (i % 3) * 0.25), 70 + (i % 4) * 12, Math.sin(a) * R * (0.5 + (i % 2) * 0.3));
      c.userData.speed = 1.2 + (i % 3) * 0.6;
      g.add(c);
    }
    return g;
  }
  function buildBirds() {
    var e = materials(), g = new THREE.Group();
    g.name = 'birds';
    for (var i = 0; i < 5; i++) {
      var b = new THREE.Group();
      var wl = bx(0.9, 0.04, 0.25, e.bird, -0.45, 0, 0), wr = bx(0.9, 0.04, 0.25, e.bird, 0.45, 0, 0);
      b.add(wl, wr);
      b.userData = { wl: wl, wr: wr, phase: i * 1.3, r: 30 + i * 4, h: 22 + i * 2 };
      g.add(b);
    }
    return g;
  }

  /* ---------------- Qo'shni uylar ---------------- */
  function neighborHouse(e, x, z, w, d, facing, idx) {
    var g = new THREE.Group();
    var walls = [e.wallA, e.wallB, e.wallC, e.wallD][idx % 4];
    var roofM = [e.roofA, e.roofB, e.roofC][idx % 3];
    var H = 3.2;
    g.add(bx(w, H, d, walls, 0, H / 2, 0, true));
    var roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.74, 2.2, 4, 1), roofM);
    roof.rotation.y = Math.PI / 4;
    roof.scale.set(w / Math.max(w, d), 1, d / Math.max(w, d));
    roof.position.y = H + 1.1;
    roof.castShadow = true;
    g.add(roof);
    // derazalar (fasad tomonda)
    var nW = Math.max(2, Math.floor(w / 3));
    for (var i = 0; i < nW; i++) {
      var wx = -w / 2 + (w / (nW + 1)) * (i + 1);
      g.add(bx(1.1, 1.3, 0.08, e.win, wx, 1.7, d / 2 + 0.03));
    }
    g.position.set(x, 0, z);
    g.rotation.y = facing;
    return g;
  }
  function neighborFence(e, x0, z0, x1, z1) {
    var len = Math.hypot(x1 - x0, z1 - z0);
    var m = bx(len, 2.0, 0.25, e.fence, (x0 + x1) / 2, 1.0, (z0 + z1) / 2, false);
    m.rotation.y = -Math.atan2(z1 - z0, x1 - x0);
    return m;
  }
  function tree(e, x, z, s, alt) {
    var g = new THREE.Group();
    var t = new THREE.Mesh(new THREE.CylinderGeometry(0.12 * s, 0.18 * s, 1.8 * s, 6), e.trunk);
    t.position.y = 0.9 * s; g.add(t);
    var f = new THREE.Mesh(new THREE.IcosahedronGeometry(1.3 * s, 0), alt ? e.leafB : e.leaf);
    f.position.y = 2.6 * s; f.castShadow = true; g.add(f);
    g.position.set(x, 0, z);
    return g;
  }
  function buildNeighbors(L) {
    var e = materials(), g = new THREE.Group();
    g.name = 'neighbors';
    var W = L.W, D = L.D, zs = D / 2;
    // chap va o'ng qo'shnilar (bir xil chuqurlikdagi hovlilar)
    [-1, 1].forEach(function (side, si) {
      var nw = 18;
      var cx = side * (W / 2 + nw / 2);
      g.add(neighborFence(e, side * (W / 2 + nw), zs, side * (W / 2 + nw), -D / 2));
      g.add(neighborFence(e, side * (W / 2), -D / 2, side * (W / 2 + nw), -D / 2));
      g.add(neighborFence(e, side * (W / 2 + 0.3), zs, side * (W / 2 + nw * 0.62), zs));
      g.add(neighborHouse(e, cx, zs - 4.5 - 4, 13, 7.5, 0, si * 2 + 1));
      g.add(tree(e, cx + side * 3, -D / 4, 1.1, si));
      g.add(tree(e, cx - side * 4, -D / 2 + 4, 0.95, !si));
      // keyingi qator
      g.add(neighborHouse(e, side * (W / 2 + nw + 10), zs - 8, 12, 8, 0, si + 2));
    });
    // ko'chaning narigi tomoni
    var zf = zs + 12.5;
    var span = W + 70;
    for (var x = -span / 2 + 8, i = 0; x < span / 2; x += 17, i++) {
      g.add(neighborHouse(e, x, zf + 6.5, 12, 7, Math.PI, i));
      g.add(neighborFence(e, x - 8.5, zf, x + 8.5, zf));
      if (i % 2 === 0) g.add(tree(e, x + 7, zf + 1.5, 0.9, i % 3 === 0));
    }
    // orqa tomondagi qo'shnilar
    for (var xb = -W / 2 - 10, j = 0; xb < W / 2 + 12; xb += 16, j++) {
      g.add(neighborHouse(e, xb, -D / 2 - 9, 11, 7, Math.PI, j + 1));
    }
    return g;
  }

  /* ---------------- Ko'cha hayoti ---------------- */
  function car(e, x, z, rotY, ci) {
    var g = new THREE.Group();
    var body = e.carBody[ci % e.carBody.length];
    g.add(bx(4.2, 0.75, 1.8, body, 0, 0.65, 0, true));
    g.add(bx(2.3, 0.6, 1.62, e.carGlass, -0.2, 1.3, 0, true));
    g.add(bx(2.2, 0.08, 1.66, body, -0.2, 1.62, 0, false));
    [[-1.35, 0.9], [1.35, 0.9], [-1.35, -0.9], [1.35, -0.9]].forEach(function (p) {
      var w = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.26, 12), e.tyre);
      w.rotation.x = Math.PI / 2;
      w.position.set(p[0], 0.36, p[1]);
      g.add(w);
    });
    // faralar
    g.add(bx(0.06, 0.16, 0.4, e.bulb, 2.11, 0.75, 0.6), bx(0.06, 0.16, 0.4, e.bulb, 2.11, 0.75, -0.6));
    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    return g;
  }
  function person(e, x, z, rotY, si) {
    var g = new THREE.Group();
    var legs = bx(0.34, 0.85, 0.22, e.pants, 0, 0.43, 0, true);
    var body = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.72, 8), e.shirt[si % e.shirt.length]);
    body.position.y = 1.22; body.castShadow = true;
    var head = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), e.skin);
    head.position.y = 1.73; head.castShadow = true;
    g.add(legs, body, head);
    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    return g;
  }
  function lampPost(e, x, z) {
    var g = new THREE.Group();
    var pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 6, 8), e.lamp);
    pole.position.y = 3; g.add(pole);
    g.add(bx(1.2, 0.08, 0.12, e.lamp, -0.55, 5.95, 0));
    var bulb = bx(0.5, 0.12, 0.28, e.bulb, -1.05, 5.86, 0);
    g.add(bulb);
    g.position.set(x, 0, z);
    return g;
  }
  function buildStreetLife(L) {
    var e = materials(), g = new THREE.Group();
    g.name = 'streetLife';
    var W = L.W, D = L.D, z = D / 2 + 0.1;
    var gate = L.gate;
    // ko'chadagi mashinalar
    var cars = [];
    var c1 = car(e, -W / 2 - 6, z + 4.0, 0, 0); g.add(c1); cars.push(c1);
    var moving = car(e, 0, z + 7.3, Math.PI, 1); moving.userData.moving = true; g.add(moving); cars.push(moving);
    // darvoza oldida odamlar
    g.add(person(e, gate.x + 1.6, z + 1.0, -0.6, 0));
    g.add(person(e, gate.x + 2.3, z + 1.3, -2.4, 1));
    g.add(person(e, -W / 2 + 3, z + 10.2, 1.4, 2));
    // hovli ichida
    var h = L.items.house;
    if (h) {
      var px = h.rot ? h.ax1 + 1.2 : h.x - h.w * 0.2;
      var pz = h.rot ? h.z - 1 : h.ayvonZ0 - 1.3;
      g.add(person(e, px, pz, 0.3, 3));
    }
    // chiroq ustunlari
    var lamps = [];
    for (var lx = -W / 2 - 8; lx < W / 2 + 12; lx += 14) {
      if (Math.abs(lx - gate.x) < 2.5 || (gate.kalitkaX != null && Math.abs(lx - gate.kalitkaX) < 2)) continue;
      var lp = lampPost(e, lx, z + 2.0);
      g.add(lp); lamps.push(lp);
    }
    g.userData = { moving: moving, span: W + 60, z: z + 7.3 };
    return g;
  }

  /* ---------------- Kun vaqti ---------------- */
  var TIMES = [
    { key: 'kun', icon: '☀️', name: 'Kunduz', top: 0x4f95d3, bottom: 0xdcecf3, sun: 0xfff1d6, sunI: 0.95, hemi: 0.62, amb: 0.12, fog: 0xcfe6f2, el: 1.0, az: 0.6, night: 0 },
    { key: 'kech', icon: '🌇', name: 'Kechqurun', top: 0x3d5f9c, bottom: 0xf6b77a, sun: 0xffb36b, sunI: 0.75, hemi: 0.42, amb: 0.1, fog: 0xe8c2a0, el: 0.32, az: -0.9, night: 0.35 },
    { key: 'tun', icon: '🌙', name: 'Tun', top: 0x0b1530, bottom: 0x22345a, sun: 0x9fb4ff, sunI: 0.22, hemi: 0.16, amb: 0.08, fog: 0x1d2b4a, el: 0.9, az: 2.2, night: 1 },
    { key: 'tong', icon: '🌅', name: 'Tong', top: 0x6aa7d8, bottom: 0xf9d9b8, sun: 0xffd9a8, sunI: 0.8, hemi: 0.5, amb: 0.1, fog: 0xf0dcc8, el: 0.35, az: 2.4, night: 0.15 }
  ];

  /**
   * Kun vaqtini qo'llaydi.
   * ctx: { scene, sun, hemi, amb, M (uy materiallari), env (build natijasi), S (hovli o'lchami) }
   */
  function applyTime(ctx, idx) {
    var t = TIMES[idx % TIMES.length];
    if (skyMat) { skyMat.uniforms.top.value.setHex(t.top); skyMat.uniforms.bottom.value.setHex(t.bottom); }
    if (ctx.scene.fog) ctx.scene.fog.color.setHex(t.fog);
    ctx.scene.background = new THREE.Color(t.bottom);
    ctx.sun.color.setHex(t.sun); ctx.sun.intensity = t.sunI;
    ctx.hemi.intensity = t.hemi;
    if (ctx.amb) ctx.amb.intensity = t.amb;
    var S = ctx.S || 30;
    var r = S * 1.4 + 30;
    ctx.sun.position.set(Math.cos(t.az) * r * Math.cos(t.el * 0.9), Math.sin(t.el) * r + 8, Math.sin(t.az) * r * Math.cos(t.el * 0.9) + S * 0.3);
    // tungi chiroqlar: derazalar, chiroq ustunlari, mashina faralari
    var e = materials();
    var glow = t.night;
    e.bulb.emissive.setHex(glow > 0.3 ? 0xffd68a : 0x000000);
    e.bulb.emissiveIntensity = glow > 0.3 ? 1.6 : 0;
    e.win.emissive.setHex(glow > 0.3 ? 0xffc46b : 0x000000);
    e.win.emissiveIntensity = glow * 0.8;
    e.cloud.color.setHex(glow > 0.6 ? 0x5a6680 : (glow > 0.2 ? 0xffd2b0 : 0xffffff));
    e.cloud.emissiveIntensity = glow > 0.6 ? 0.02 : 0.15;
    if (ctx.M && ctx.M.glass) {
      ctx.M.glass.emissive.setHex(glow > 0.3 ? 0xffc46b : 0x000000);
      ctx.M.glass.emissiveIntensity = glow * 0.9;
    }
    if (ctx.env && ctx.env.lights) {
      ctx.env.lights.forEach(function (l) { l.visible = glow > 0.3; l.intensity = glow * 1.4; });
    }
    return t;
  }

  /* ---------------- Yig'ish ---------------- */
  function build(L) {
    var root = new THREE.Group();
    root.name = 'environment';
    var S = Math.max(L.W, L.D);
    var R = Math.max(220, S * 4);
    root.add(buildSky());
    root.add(buildHills(R));
    var clouds = buildClouds(R);
    root.add(clouds);
    var birds = buildBirds();
    root.add(birds);
    root.add(buildNeighbors(L));
    var life = buildStreetLife(L);
    root.add(life);
    // tungi yorug'lik: hovli ichida va ko'chada 2 ta nuqtali chiroq (mobil uchun cheklangan)
    var lights = [];
    var l1 = new THREE.PointLight(0xffc77a, 0, S * 1.2, 2); l1.position.set(0, 4.5, L.D / 2 - 6); l1.visible = false;
    var l2 = new THREE.PointLight(0xffd68a, 0, 26, 2); l2.position.set(L.gate.x, 5.5, L.D / 2 + 2); l2.visible = false;
    var h = L.items.house;
    if (h) {
      if (h.rot) l1.position.set(h.ax1 + 1, 3.2, h.z);
      else l1.position.set(h.x, 3.2, h.ayvonZ0 - 1);
    }
    root.add(l1, l2); lights.push(l1, l2);
    root.userData = { clouds: clouds, birds: birds, life: life, lights: lights, R: R };
    return root;
  }

  /** Jonli animatsiya (bulut, qushlar, harakatlanuvchi mashina). dt — soniya. */
  function animate(env, dt, time) {
    if (!env) return;
    var ud = env.userData;
    ud.clouds.children.forEach(function (c) {
      c.position.x += c.userData.speed * dt;
      if (c.position.x > ud.R) c.position.x = -ud.R;
    });
    ud.birds.children.forEach(function (b, i) {
      var p = b.userData, a = time * 0.25 + p.phase;
      b.position.set(Math.cos(a) * p.r, p.h + Math.sin(time * 0.7 + i) * 1.5, Math.sin(a) * p.r);
      b.rotation.y = -a;
      var flap = Math.sin(time * 9 + p.phase) * 0.5;
      p.wl.rotation.z = flap; p.wr.rotation.z = -flap;
    });
    var lu = ud.life.userData;
    if (lu.moving) {
      lu.moving.position.x -= 7 * dt;
      if (lu.moving.position.x < -lu.span / 2) lu.moving.position.x = lu.span / 2;
    }
  }

  window.HovliEnv = { build: build, animate: animate, applyTime: applyTime, TIMES: TIMES };
})();
