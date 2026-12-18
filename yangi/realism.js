/* Realistik ko'rinish: atmosfera osmoni, osmondan yorug'lik (IBL), bo'rtiq teksturalar,
   nature.js dan keyin, app.js dan oldin yuklanadi. */
(function () {
  'use strict';
  if (!window.THREE) return;
  var FX = window.HovliFX = { on: false };
  var R, S, C, sun, hemi, amb, poke, sky, skyScene, skyProbe, pmrem, envRT, lastT = null;

  function skyParams(sk) {
    var u = sk.material.uniforms;
    u.turbidity.value = 3.2; u.rayleigh.value = 1.1; u.mieCoefficient.value = 0.004; u.mieDirectionalG.value = 0.82;
  }
  function sunDir() {
    var d = new THREE.Vector3().copy(sun.position).sub(sun.target.position);
    return d.lengthSq() ? d.normalize() : new THREE.Vector3(0.5, 0.7, 0.3).normalize();
  }

  FX.init = function (o) {
    R = o.renderer; S = o.scene; C = o.camera; sun = o.sun; hemi = o.hemi; amb = o.amb; poke = o.poke || function () {};
    if (!THREE.Sky) return;
    pmrem = new THREE.PMREMGenerator(R);
    sky = new THREE.Sky(); sky.name = 'atmosfera'; sky.scale.setScalar(1500); skyParams(sky);
    sky.frustumCulled = false;
    S.add(sky);
    skyScene = new THREE.Scene();
    skyProbe = new THREE.Sky(); skyProbe.scale.setScalar(50); skyParams(skyProbe); skyScene.add(skyProbe);
    // pastki yarim sfera — yer rangidagi aks
    var groundProbe = new THREE.Mesh(new THREE.SphereGeometry(40, 16, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x6f6650, side: THREE.BackSide }));
    skyScene.add(groundProbe);
  };
  // Eslatma: EffectComposer (SAO/bloom) sinab ko'rildi — bu sahnada osmonni qoraytirdi
  // va rasmni xiralashtirdi, shuning uchun ishlatilmaydi. FX.on doim false.
  FX.render = function () { R.render(S, C); };
  FX.resize = function () {};

  // ---- osmon va IBL ni kun vaqtiga moslash ----
  function updateSky(t) {
    if (!sky) return;
    var night = t && t.night > 0.6;
    var d = sunDir();
    sky.material.uniforms.sunPosition.value.copy(d);
    skyProbe.material.uniforms.sunPosition.value.copy(d);
    sky.visible = !night;
    var dome = S.getObjectByName('sky'); if (dome) dome.visible = night;
    if (envRT) envRT.dispose();
    envRT = pmrem.fromScene(skyScene, 0.02);
    S.environment = night ? null : envRT.texture;
    // osmondan keladigan yorug'lik bor — gemisfera va ambientni kamaytiramiz
    if (!night && t) { hemi.intensity = t.hemi * 0.45; if (amb) amb.intensity = t.amb * 0.5; }
    poke();
  }
  // ---- bo'rtiq teksturalar va aks darajasi ----
  var tuned = new WeakSet();
  function tuneMaterials(root) {
    root.traverse(function (o) {
      if (!o.isMesh || !o.material) return;
      (Array.isArray(o.material) ? o.material : [o.material]).forEach(function (m) {
        if (!m || !m.isMeshStandardMaterial || tuned.has(m)) return;
        tuned.add(m);
        if (m.map && !m.bumpMap && !m.transparent) { m.bumpMap = m.map; m.bumpScale = 0.012; m.needsUpdate = true; }
        m.envMapIntensity = m.metalness > 0.5 ? 0.9 : (m.roughness < 0.35 ? 0.7 : 0.45);
      });
    });
  }

  if (window.HovliEnv) {
    var Env = window.HovliEnv, oldApply = Env.applyTime, oldBuild = Env.build;
    Env.applyTime = function (ctx, idx) {
      var t = oldApply.apply(this, arguments);
      lastT = t;
      try { updateSky(t); } catch (e) { console.warn('osmon', e); }
      return t;
    };
    Env.build = function (L, hovli) {
      var root = oldBuild.apply(this, arguments);
      try {
        tuneMaterials(root); if (hovli) tuneMaterials(hovli);
        if (sky) { var dome = root.getObjectByName('sky'); if (dome) dome.visible = !!(lastT && lastT.night > 0.6); }
      } catch (e) { console.warn('realizm', e); }
      return root;
    };
  }
})();
