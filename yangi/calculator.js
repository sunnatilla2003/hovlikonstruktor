/* =====================================================================
   calculator.js — O'zbekiston qurilish amaliyotiga mos smeta va
   material kalkulyatori ("Qora suvoqqacha" — Korobka bosqichi).
   Global obyekt: window.HovliCalc
   ---------------------------------------------------------------------
   Asosiy me'yorlar (taxminiy, amaliy hisob uchun):
   - Pishgan g'isht 250x120x65 mm: 1 m³ terimga ~400 dona (chok bilan)
   - Tashqi devor 1.5 g'isht = 380 mm, ichki devor 1 g'isht = 250 mm
   - Shlakoblok 390x190x188 mm: 190 mm devorga 1 m² = 12.5 dona
   - Qorishma: 1 m³ g'isht terimiga 0.24 m³; 1 m³ qorishma (1:4) =
     6.5 qop sement M400 (50 kg) + 1.1 m³ qum
   - Beton M200: 1 m³ = 6 qop sement + 0.5 m³ qum + 0.85 m³ shag'al
   - Lentali poydevor: tashqi 0.5 x 1.2 m, ichki 0.4 x 1.0 m,
     4 ta armatura Ø12 + xomut/ustma-ust (25%)
   - Seysmik belbog' (armopoyas) har qavatda: 0.38 x 0.25 m, 4 x Ø12
   - Monolit qavatlararo plita 0.18 m, Ø12 to'r 2 qatlam (~20 m/m²)
   - Tom nishabi 25°, chiqib turishi 0.6 m
   - Yog'och: tom uchun 0.025 m³/m², shift to'sinlari 0.02 m³/m²
   - Brak/zaxira: g'isht va blok +5%, armatura +10%
   ===================================================================== */
(function () {
  'use strict';

  /* Materiallar ro'yxati va standart bozor narxlari (so'm) */
  var MATERIALS = [
    { key: 'gisht', name: 'Pishgan g‘isht (250×120×65)', unit: 'dona', price: 1300 },
    { key: 'loy_gisht', name: 'Xom (loy) g‘isht (300×150×80)', unit: 'dona', price: 650 },
    { key: 'blok', name: 'Shlakoblok (390×190×188)', unit: 'dona', price: 4500 },
    { key: 'sement', name: 'Sement M400 (50 kg qop)', unit: 'qop', price: 60000 },
    { key: 'qum', name: 'Qum', unit: 'm³', price: 170000 },
    { key: 'shagal', name: 'Shag‘al', unit: 'm³', price: 190000 },
    { key: 'armatura', name: 'Armatura Ø12 mm', unit: 'metr', price: 8500 },
    { key: 'tom', name: 'Tom yopish (Profnastil / Metallocherepitsa)', unit: 'm²', price: 95000 },
    { key: 'shifer', name: 'Shifer (to‘lqinli, 1750×1130)', unit: 'm²', price: 48000 },
    { key: 'yogoch', name: 'Yog‘och / Taxta (stropila, to‘sin)', unit: 'm³', price: 4500000 },
    { key: 'deraza', name: 'Deraza (plastik, 1.3×1.5)', unit: 'dona', price: 1800000 },
    { key: 'eshik', name: 'Eshik', unit: 'dona', price: 1500000 },
    { key: 'metall', name: 'Metall profil / truba (naves, ishkom)', unit: 'metr', price: 45000 },
    { key: 'darvoza', name: 'Darvoza + kalitka (naqshli metall)', unit: 'komplekt', price: 7000000 },
    { key: 'darvoza_yogoch', name: 'Darvoza + kalitka (o‘ymakor yog‘och)', unit: 'komplekt', price: 18000000 },
    { key: 'darvoza_kovka', name: 'Darvoza + kalitka (temir kovka)', unit: 'komplekt', price: 12000000 },
    { key: 'tandir', name: 'Tandir (tayyor, o‘rnatish bilan)', unit: 'dona', price: 1200000 },
    { key: 'kochat', name: 'Ko‘chat (uzum, mevali daraxt)', unit: 'dona', price: 60000 }
  ];

  /* Pardozlash, kommunikatsiya va hovli ishlari (material + ish, so'm) */
  var SERVICES = [
    { key: 'r_suvoq', cat: 'finish', name: 'Ichki suvoq (devor va shift)', unit: 'm\u00b2', price: 75000 },
    { key: 'r_boyoq', cat: 'finish', name: 'Shpaklyovka + bo\u2018yoq', unit: 'm\u00b2', price: 65000 },
    { key: 'r_kafel', cat: 'finish', name: 'Kafel (sanuzel, oshxona fartugi)', unit: 'm\u00b2', price: 230000 },
    { key: 'r_pol', cat: 'finish', name: 'Pol: styajka + laminat/parket', unit: 'm\u00b2', price: 190000 },
    { key: 'r_shift', cat: 'finish', name: 'Shift (natyajnoy / gipsokarton)', unit: 'm\u00b2', price: 120000 },
    { key: 'r_shift_vasa', cat: 'finish', name: 'O‘zbekcha shift: yog‘och to‘sin (stropil) + vasa, laklangan', unit: 'm\u00b2', price: 165000 },
    { key: 'r_oboy', cat: 'finish', name: 'Shpaklyovka + oboy (gulqog‘oz) yopishtirish', unit: 'm\u00b2', price: 72000 },
    { key: 'r_fasad_gisht', cat: 'finish', name: 'Fasad: pardoz g\u2018isht bilan qoplash', unit: 'm\u00b2', price: 160000 },
    { key: 'r_fasad_trav', cat: 'finish', name: 'Fasad: travertin bilan qoplash', unit: 'm\u00b2', price: 380000 },
    { key: 'r_fasad_suvoq', cat: 'finish', name: 'Fasad: dekorativ suvoq', unit: 'm\u00b2', price: 130000 },
    { key: 'r_fasad_loy', cat: 'finish', name: 'Fasad: somonli loy suvoq (an’anaviy)', unit: 'm\u00b2', price: 55000 },
    { key: 'r_ayvon', cat: 'finish', name: 'Ayvon/terrasa pardozi (pol, shift, ustun)', unit: 'm\u00b2', price: 250000 },
    { key: 'r_zina', cat: 'finish', name: 'Ichki zina pardozi (yog\u2018och/marmar)', unit: 'komplekt', price: 18000000 },
    { key: 'r_elektr', cat: 'comm', name: 'Elektr montaj (kabel, rozetka, yoritish)', unit: 'm\u00b2', price: 95000 },
    { key: 'r_suv', cat: 'comm', name: 'Suv va kanalizatsiya (har bir nuqta)', unit: 'nuqta', price: 4500000 },
    { key: 'r_septik', cat: 'comm', name: 'Septik / kanalizatsiya chuquri', unit: 'komplekt', price: 9000000 },
    { key: 'r_kotyol', cat: 'comm', name: 'Isitish qozoni (kotyol) + o\u2018rnatish', unit: 'komplekt', price: 12000000 },
    { key: 'r_radiator', cat: 'comm', name: 'Isitish tizimi (radiator / issiq pol)', unit: 'm\u00b2', price: 120000 },
    { key: 'r_gaz', cat: 'comm', name: 'Gaz ulanishi va ichki quvurlar', unit: 'komplekt', price: 7000000 },
    { key: 'r_yolak', cat: 'yard', name: 'Yo\u2018lak va maydoncha (bruschatka)', unit: 'm\u00b2', price: 170000 },
    { key: 'r_gazon', cat: 'yard', name: 'Maysazor (gazon)', unit: 'm\u00b2', price: 35000 },
    { key: 'r_basseyn', cat: 'yard', name: 'Basseyn (beton, gidroizolyatsiya, filtr)', unit: 'm\u00b2', price: 4000000 },
    { key: 'r_besedka', cat: 'yard', name: 'Shiypon (besedka) \u2014 tayyor', unit: 'komplekt', price: 28000000 },
    { key: 'r_yoritish', cat: 'yard', name: 'Hovli yoritish (chiroq nuqtalari)', unit: 'nuqta', price: 450000 }
  ];
  var SERVICE_BY_KEY = {};
  SERVICES.forEach(function (sv) { SERVICE_BY_KEY[sv.key] = sv; });

  var DEFAULT_PRICES = {};
  MATERIALS.forEach(function (m) { DEFAULT_PRICES[m.key] = m.price; });
  SERVICES.forEach(function (sv) { DEFAULT_PRICES[sv.key] = sv.price; });
  var DEFAULT_PERCENTS = { labor: 30, extra: 5 };

  /* Me'yoriy koeffitsientlar */
  var N = {
    brickPerM3: 400,
    blockPerM2: 12.5,
    mortarPerBrickM3: 0.24,
    mortarPerBlockM3: 0.12,
    cementPerMortarM3: 6.5,
    sandPerMortarM3: 1.1,
    cementPerConcreteM3: 6,
    sandPerConcreteM3: 0.5,
    gravelPerConcreteM3: 0.85,
    waste: 1.05,
    rebarWaste: 1.1,
    windowArea: 1.95,
    doorArea: 2.1
  };

  function add(items, key, qty) {
    if (!qty || qty <= 0 || !isFinite(qty)) return;
    items[key] = (items[key] || 0) + qty;
  }
  /* G'isht terimi (hajm, m³) */
  function brickMasonry(items, volume) {
    add(items, 'gisht', volume * N.brickPerM3 * N.waste);
    var mortar = volume * N.mortarPerBrickM3;
    add(items, 'sement', mortar * N.cementPerMortarM3);
    add(items, 'qum', mortar * N.sandPerMortarM3);
  }
  /* Shlakoblok terimi (190 mm devor maydoni, m²) */
  /* Xom (loy) g'isht terimi: loy qorishmada, sementsiz */
  function loyMasonry(items, volume) {
    add(items, 'loy_gisht', volume * 225 * N.waste);
    add(items, 'qum', volume * 0.05);
  }
  function blockMasonry(items, area) {
    add(items, 'blok', area * N.blockPerM2 * N.waste);
    var mortar = area * 0.19 * N.mortarPerBlockM3;
    add(items, 'sement', mortar * N.cementPerMortarM3);
    add(items, 'qum', mortar * N.sandPerMortarM3);
  }
  /* Beton (hajm, m³) */
  function concrete(items, volume) {
    add(items, 'sement', volume * N.cementPerConcreteM3);
    add(items, 'qum', volume * N.sandPerConcreteM3);
    add(items, 'shagal', volume * N.gravelPerConcreteM3);
  }
  /* Lentali poydevor */
  function stripFoundation(items, length, width, height, rods) {
    if (length <= 0) return;
    concrete(items, length * width * height);
    add(items, 'armatura', length * (rods || 4) * 1.25 * N.rebarWaste);
  }
  function clampN(v, a, b, def) { v = Number(v); return isFinite(v) && v > 0 ? Math.max(a, Math.min(b, v)) : def; }
  /* Uy poydevori: beton lenta yoki pishgan g'isht (beton yostiq ustida) */
  function houseFoundation(items, length, width, height, mat) {
    if (length <= 0) return;
    if (mat === 'gisht') {
      concrete(items, length * (width + 0.2) * 0.2);           // beton yostiq (podushka) 20 sm
      add(items, 'armatura', length * 4 * N.rebarWaste);
      brickMasonry(items, length * width * Math.max(0, height - 0.2));
    } else {
      stripFoundation(items, length, width, height, 4);
    }
  }
  /* Devor materiali bo'yicha terim */
  function wall(items, material, area, thickness) {
    if (area <= 0) return;
    if (material === 'loy') {
      loyMasonry(items, area * thickness);
    } else if (material === 'blok') {
      // 190 mm blok devor; qalinroq bo'lsa proporsional
      blockMasonry(items, area * Math.max(1, thickness / 0.19));
    } else {
      brickMasonry(items, area * thickness);
    }
  }
  function roofTimberGable(w, d, pitchDeg, ov) {
    var p = pitchDeg * Math.PI / 180;
    return (w + 2 * ov) * (d + 2 * ov) / Math.cos(p);
  }

  /* ---------------- Binolar bo'yicha hisob ---------------- */

  function calcHouse(h, s) {
    var items = {};
    var H = s.wallHeight, nF = h.floorsCount;
    var perim = 2 * (h.w + h.d);
    // P/G shaklli uy: old qanotlar
    var wings = (h.rooms && h.rooms.wings) || [], A = (h.rooms && h.rooms.wingA) || 0;
    var wingWs = wings.map(function (wg) { return wg.x1 - wg.x0 + 0.38; });
    var wingSum = wingWs.reduce(function (a, b) { return a + b; }, 0);
    var wingArea = wingWs.reduce(function (a, ww) { return a + Math.max(0, ww - 0.76) * A; }, 0);
    perim += 2 * A * wings.length;
    var ayW = Math.max(1, h.w - wingSum);
    var hip = s.roofShape === 'hip';
    var info = { area: 0, rooms: 0 };
    var floorsInnerLen = 0;
    h.rooms.floors.forEach(function (fl, i) {
      var winCount = fl.windows + 2; // + yon devor derazalari
      var extDoors = i === 0 ? 1 : (s.houseType === '2floor' ? 1 : 0);
      var openingsOuter = winCount * N.windowArea + extDoors * N.doorArea;
      var outerArea = perim * H - openingsOuter;
      var innerArea = fl.interiorLen * H - fl.doors * 1.9;
      var wm = s.wallMat === 'loy' ? 'loy' : (s.wallMat === 'blok' ? 'blok' : 'gisht');
      wall(items, wm, outerArea, wm === 'loy' ? 0.5 : 0.38);
      wall(items, wm, innerArea, wm === 'loy' ? 0.3 : 0.25);
      add(items, 'deraza', winCount);
      add(items, 'eshik', fl.doors + extDoors);
      // seysmik belbog' (armopoyas)
      var beltLen = perim + fl.interiorLen;
      concrete(items, beltLen * 0.38 * 0.25);
      add(items, 'armatura', beltLen * 4 * N.rebarWaste);
      if (i === 0) floorsInnerLen = fl.interiorLen;
      info.area += (h.w - 0.76) * (h.d - 0.76) + (i === 0 ? wingArea : 0);
      info.rooms += fl.rooms.filter(function (r) { return /Yotoqxona|Mehmonxona|Oshxona/.test(r.name); }).length;
    });
    // Frontonlar (tom uchburchak devorlari)
    var tg = Math.tan(25 * Math.PI / 180);
    if (!hip) {
      var hr = (h.d / 2) * tg;
      wall(items, 'gisht', 2 * (h.d * hr / 2), 0.25);
      wingWs.forEach(function (ww) { wall(items, 'gisht', ww * (ww / 2) * tg / 2, 0.25); });
    }
    // Poydevor
    var fnd = s.foundation || {};
    var fW = clampN(fnd.w, 0.3, 1.2, 0.5), fH = clampN(fnd.h, 0.4, 2.5, 1.2);
    houseFoundation(items, perim, fW, fH, fnd.mat);
    houseFoundation(items, floorsInnerLen, Math.max(0.3, fW * 0.8), fH * 0.85, fnd.mat);
    // Pol tayyorlash (qum yostiq 0.1 m + beton 0.08 m)
    var floorArea = (h.w - 0.76) * (h.d - 0.76) + wingArea;
    add(items, 'qum', floorArea * 0.1);
    concrete(items, floorArea * 0.08);
    // Qavatlararo monolit plita
    if (nF === 2) {
      var slabArea = h.w * h.d;
      concrete(items, slabArea * 0.18);
      add(items, 'armatura', slabArea * 20 * N.rebarWaste);
      // ayvon ustidagi terrasa plitasi
      var tArea = h.w * h.ayvon;
      concrete(items, tArea * 0.18);
      add(items, 'armatura', tArea * 20 * N.rebarWaste);
      add(items, 'metall', 2 * h.ayvon + h.w); // terrasa panjarasi
    }
    // Tom
    var roofArea = roofTimberGable(h.w, h.d, 25, 0.6) * (hip ? 1.04 : 1);
    wingWs.forEach(function (ww) { roofArea += (ww + 1.2) * (A + 0.6) / Math.cos(25 * Math.PI / 180) + (ww + 1.2) * 1.5; });
    var ayvonRoof = (ayW + 0.9) * (h.ayvon + 0.7);
    add(items, 'tom', (roofArea + ayvonRoof) * 1.05);
    add(items, 'yogoch', (roofArea + ayvonRoof) * 0.025 + h.w * h.d * 0.02 * (nF === 1 ? 1 : 1));
    // Ayvon: supa (beton), ustunlar (yog'och)
    concrete(items, ayW * h.ayvon * 0.12);
    stripFoundation(items, ayW + 2 * h.ayvon, 0.4, 0.8, 4);
    var cols = Math.max(3, Math.round(ayW / 2.6) + 1);
    add(items, 'yogoch', cols * 0.2 * 0.2 * H + ayW * 0.3 * 0.22);
    info.area = Math.round(info.area * 10) / 10;
    return { items: items, info: info };
  }

  function calcKitchen(k) {
    var items = {};
    var H = 2.8, closedW = k.w * 0.55;
    var perim = 2 * (closedW + k.d);
    wall(items, 'gisht', perim * H - 2 * N.windowArea * 0.7 - N.doorArea, 0.25);
    wall(items, 'gisht', (k.w - closedW) * 0.9, 0.12);   // parapet
    stripFoundation(items, perim + (k.w - closedW) * 2, 0.4, 0.9, 4);
    concrete(items, k.w * k.d * 0.1);                    // pol
    concrete(items, perim * 0.25 * 0.2);                 // armopoyas
    add(items, 'armatura', perim * 4 * N.rebarWaste);
    var roof = (k.w + 0.9) * (k.d + 0.9) * 1.01;
    add(items, 'tom', roof * 1.05);
    add(items, 'yogoch', roof * 0.025 + 3 * 0.15 * 0.15 * H);
    add(items, 'deraza', 2);
    add(items, 'eshik', 1);
    add(items, 'tandir', 1);
    brickMasonry(items, 1.3 * 1.3 * 0.35 + 1.2 * 0.6 * 0.85 + 0.45 * 0.45 * 1.6); // tandir supasi, o'choq, mo'ri
    return { items: items, info: { area: Math.round(closedW * k.d * 10) / 10 } };
  }

  function calcBarn(bn) {
    var items = {};
    var mat = bn.material === 'gisht' ? 'gisht' : 'blok';
    var t = mat === 'gisht' ? 0.25 : 0.19;
    var H = 2.6;
    var p1 = 2 * (bn.w + bn.d), p2 = 2 * (bn.ow + bn.d * 0.85);
    var area = (p1 * H - 1.6 * 2.1 - 2 * 0.3) + (p2 * (H - 0.2) - N.doorArea);
    wall(items, mat, area, t);
    stripFoundation(items, p1 + p2, 0.4, 0.8, 4);
    concrete(items, (bn.w + bn.ow) * bn.d * 0.1);
    concrete(items, (p1 + p2) * t * 0.2);
    add(items, 'armatura', (p1 + p2) * 4 * N.rebarWaste);
    var roof = (bn.w + 0.7) * (bn.d + 0.7) + (bn.ow + 0.6) * (bn.d * 0.85 + 0.6);
    add(items, 'tom', roof * 1.05);
    add(items, 'yogoch', roof * 0.025);
    add(items, 'deraza', 2);
    add(items, 'eshik', 2);
    return { items: items, info: { area: Math.round((bn.w + bn.ow) * bn.d * 10) / 10 } };
  }

  function calcGarage(g) {
    var items = {};
    var H = 2.7;
    concrete(items, g.w * g.d * 0.1 + 6 * 0.3 * 0.3 * 0.8); // maydoncha + ustun tagliklari
    add(items, 'armatura', g.w * g.d * 5 * N.rebarWaste);   // maydoncha to'ri
    add(items, 'metall', 6 * (H + 0.6) + 3 * g.w + 2 * g.d + Math.ceil(g.d / 0.6) * g.w);
    add(items, 'tom', (g.w + 0.5) * (g.d + 0.5) * 1.05);
    if(g.closed)wall(items, 'blok', (g.w+2*g.d)*H+(g.w-.38)*.39, .19);
    return { items: items, info: { area: Math.round(g.w * g.d * 10) / 10 } };
  }

  function calcBath(bt) {
    var items = {};
    var H = 2.5;
    var perim = 2 * (bt.w + bt.d);
    wall(items, 'gisht', perim * H - N.doorArea * 0.85 - 0.2, 0.25);
    stripFoundation(items, perim, 0.4, 0.8, 4);
    concrete(items, bt.w * bt.d * 0.1);
    add(items, 'armatura', perim * 2 * N.rebarWaste);
    var roof = (bt.w + 0.6) * (bt.d + 0.6);
    add(items, 'tom', roof * 1.05);
    add(items, 'yogoch', roof * 0.025);
    add(items, 'deraza', 1);
    add(items, 'eshik', 1);
    return { items: items, info: { area: Math.round(bt.w * bt.d * 10) / 10 } };
  }

  function calcGarden(gd) {
    var items = {};
    if (gd.ishkom) {
      var ik = gd.ishkom, iw = ik.x1 - ik.x0, idp = ik.z1 - ik.z0;
      var nx = Math.max(2, Math.round(iw / 2.5) + 1), nz = Math.max(2, Math.round(idp / 2.5) + 1);
      add(items, 'metall', nx * nz * 3.1 + nz * iw + nx * idp);
      concrete(items, nx * nz * 0.3 * 0.3 * 0.6);
      add(items, 'kochat', nx * 2);
      add(items, 'yogoch', 0.25); // so'ri (tapchan)
    }
    add(items, 'kochat', gd.trees.length);
    return { items: items, info: { area: Math.round((gd.x1 - gd.x0) * Math.max(gd.z1 - gd.z0, 0) * 10) / 10 } };
  }

  function calcFence(L, s) {
    var items = {};
    var mat = s.fenceMaterial === 'gisht' ? 'gisht' : 'blok';
    var H = 2.2;
    var openings = L.gate.w + L.gate.kalitkaW + 1.5;
    var len = 2 * (L.W + L.D) - openings;
    var t = mat === 'gisht' ? 0.25 : 0.19;
    wall(items, mat, len * H, t);
    // ustunlar (g'ishtdan, har 3 m)
    var nP = Math.round(2 * (L.W + L.D) / 3) + 4;
    brickMasonry(items, nP * 0.4 * 0.4 * 2.4 * (mat === 'gisht' ? 0.4 : 1));
    stripFoundation(items, len, 0.4, 0.7, 4);
    concrete(items, len * 0.25 * 0.06); // devor qopqog'i
    add(items, s.gateType === 'yogoch' ? 'darvoza_yogoch' : (s.gateType === 'kovka' ? 'darvoza_kovka' : 'darvoza'), 1);
    return { items: items, info: { length: Math.round(len * 10) / 10 } };
  }

  /* Miqdorlarni yaxlitlash */
  function roundQty(key, q) {
    switch (key) {
      case 'gisht': return Math.ceil(q / 50) * 50;
      case 'blok': return Math.ceil(q / 10) * 10;
      case 'sement': return Math.ceil(q);
      case 'qum': case 'shagal': return Math.ceil(q * 2) / 2;
      case 'armatura': case 'metall': return Math.ceil(q / 10) * 10;
      case 'tom': return Math.ceil(q);
      case 'yogoch': return Math.ceil(q * 10) / 10;
      default: return Math.ceil(q - 1e-9);
    }
  }

  /* ------------------------------------------------------------------
     Pardozlash, kommunikatsiya va hovli uchun miqdorlar
  ------------------------------------------------------------------ */
  function houseFinishQuantities(L, s) {
    var q = { floor: 0, wall: 0, tile: 0, tileFloor: 0, wet: 0, facade: 0, houseFloor: 0, ayvon: 0, stairs: 0 };
    var H = s.wallHeight;
    var h = L.items.house;
    if (h) {
      h.rooms.floors.forEach(function (fl) {
        fl.rooms.forEach(function (r) {
          var a = r.netW * r.netD;
          var per = 2 * (r.netW + r.netD);
          var wallR = per * H;
          q.floor += a;
          q.houseFloor += a;
          if (/Sanuzel/.test(r.name)) {
            q.tile += a + per * 2.4; q.tileFloor += a; wallR -= per * 2.4; q.wet += 1;
          } else if (/Oshxona/.test(r.name)) {
            q.tile += 4; wallR -= 4; q.wet += 1;
          }
          if (r.stairs && fl.index === 0) q.stairs += 1;
          q.wall += wallR;
        });
        q.wall -= (fl.windows + 2) * N.windowArea + fl.doors * 1.9 * 2;
      });
      var nF = h.floorsCount;
      var wgs = h.rooms.wings || [], wA = h.rooms.wingA || 0;
      var wSum = wgs.reduce(function (t, wg) { return t + wg.x1 - wg.x0 + 0.38; }, 0);
      var perim = 2 * (h.w + h.d) + 2 * wA * wgs.length;
      var hr = s.roofShape === 'hip' ? 0 : (h.d / 2) * Math.tan(25 * Math.PI / 180);
      var winTotal = h.rooms.floors.reduce(function (t, fl) { return t + fl.windows + 2; }, 0);
      q.facade += perim * (H * nF + 0.45 + (nF - 1) * 0.25) - winTotal * N.windowArea - N.doorArea + h.d * hr;
      q.ayvon = Math.max(1, h.w - wSum) * h.ayvon;
    }
    var k = L.items.kitchen;
    if (k) {
      var cw = k.w * 0.55;
      q.floor += cw * k.d * 0.85;
      q.wall += 2 * (cw + k.d) * 2.6;
      q.tile += 4; q.wet += 1;
      q.facade += 2 * (k.w + k.d) * 2.8 * 0.7;
    }
    var bt = L.items.bath;
    if (bt) {
      var ba = (bt.w - 0.5) * (bt.d - 0.5), bp = 2 * (bt.w + bt.d - 1);
      q.floor += ba; q.tile += ba + bp * 2.2; q.tileFloor += ba; q.wet += 1;
      q.facade += 2 * (bt.w + bt.d) * 2.5;
    }
    q.wall = Math.max(0, q.wall);
    return q;
  }

  function facadeKey(facade) {
    if (facade === 'travertine') return 'r_fasad_trav';
    if (facade === 'beige') return 'r_fasad_suvoq';
    if (facade === 'loy') return 'r_fasad_loy';
    return 'r_fasad_gisht';
  }

  function line(prices, key, qty, name, unit) {
    var svc = SERVICE_BY_KEY[key];
    var price = prices[key] !== undefined ? prices[key] : (svc ? svc.price : 0);
    var qq = Math.ceil(qty * 10 - 1e-9) / 10;
    if (!svc || (svc.unit !== 'm²' && svc.unit !== 'm')) qq = Math.ceil(qty - 1e-9);
    return { key: key, name: name || (svc && svc.name), qty: qq, unit: unit || (svc && svc.unit), price: price, sum: Math.round(qq * price) };
  }

  /**
   * Asosiy hisob funksiyasi.
   * Natija: korobka binolari, umumiy materiallar, 4 ta smeta bo'limi va jami summa.
   */
  function compute(L, s) {
    var prices = s.prices || DEFAULT_PRICES;
    var perc = s.percents || DEFAULT_PERCENTS;
    var cats = s.categories || { korobka: true, finish: true, comm: true, yard: true };
    var laborK = (Number(perc.labor) || 0) / 100, extraK = (Number(perc.extra) || 0) / 100;
    var it = L.items;

    var list = [];
    if (it.house) list.push({ key: 'house', cat: 'korobka', name: 'Asosiy yashash uyi (' + (s.houseType === '2floor' ? '2 qavatli' : '1 qavatli') + ', ' + it.house.area + ' m²)', r: calcHouse(it.house, s) });
    if (it.kitchen) list.push({ key: 'kitchen', cat: 'korobka', name: 'Yozgi va qishki oshxona + Tandirxona', r: calcKitchen(it.kitchen) });
    if (it.barn) list.push({ key: 'barn', cat: 'korobka', name: 'Molxona / Qo‘yxona va Omborxona', r: calcBarn(it.barn) });
    if (it.garage) list.push({ key: 'garage', cat: 'korobka', name: it.garage.closed ? 'Yopiq garaj (eshik alohida hisoblanadi)' : 'Darvozaxona va Naves (mashina turargohi)', r: calcGarage(it.garage) });
    if (it.bath) list.push({ key: 'bath', cat: 'korobka', name: 'Tashqi sanuzel / Hammom', r: calcBath(it.bath) });
    if (it.garden) list.push({ key: 'garden', cat: 'yard', name: 'Uzum ishkomi va ko‘chatlar', r: calcGarden(it.garden) });
    list.push({ key: 'fence', cat: 'yard', name: 'Hovli devori (zabor) + Darvoza', r: calcFence(L, s) });

    var shifer = /^shifer/.test(s.roof || '');
    if (shifer) list.forEach(function (b) {
      if (b.r.items.tom) { b.r.items.shifer = (b.r.items.shifer || 0) + b.r.items.tom * 1.12; delete b.r.items.tom; }
    });
    var totalsRaw = {};
    var buildings = list.map(function (b) {
      var items = {}, cost = 0;
      Object.keys(b.r.items).forEach(function (k) {
        var q = roundQty(k, b.r.items[k]);
        items[k] = q;
        totalsRaw[k] = (totalsRaw[k] || 0) + b.r.items[k];
        cost += q * (prices[k] || 0);
      });
      return { key: b.key, cat: b.cat, name: b.name, items: items, cost: Math.round(cost), info: b.r.info };
    });

    var totals = {}, materialsCost = 0;
    MATERIALS.forEach(function (m) {
      if (!totalsRaw[m.key]) return;
      var q = roundQty(m.key, totalsRaw[m.key]);
      totals[m.key] = q;
      materialsCost += q * (prices[m.key] || 0);
    });
    materialsCost = Math.round(materialsCost);

    /* 1) KOROBKA */
    var korBuild = buildings.filter(function (b) { return b.cat === 'korobka'; });
    var korMat = korBuild.reduce(function (t, b) { return t + b.cost; }, 0);
    var korItems = korBuild.map(function (b) {
      return { key: b.key, name: b.name + ' — materiallar', qty: 1, unit: 'komplekt', price: b.cost, sum: b.cost };
    });
    var korLabor = Math.round(korMat * laborK), korExtra = Math.round(korMat * extraK);
    korItems.push({ key: 'labor', name: 'Ish haqi (ustalar) — ' + (perc.labor || 0) + '%', qty: 1, unit: 'komplekt', price: korLabor, sum: korLabor });
    korItems.push({ key: 'extra', name: 'Transport / kutilmagan xarajatlar — ' + (perc.extra || 0) + '%', qty: 1, unit: 'komplekt', price: korExtra, sum: korExtra });

    /* 2) PARDOZLASH, 3) KOMMUNIKATSIYA */
    var fq = houseFinishQuantities(L, s);
    var finItems = [], comItems = [];
    if (fq.floor > 0) {
      var vasa = s.ceiling !== 'gips';
      finItems.push(line(prices, 'r_suvoq', fq.wall + (vasa ? 0 : fq.floor)));
      if (s.interior === 'oboy') {
        finItems.push(line(prices, 'r_oboy', fq.wall));
        if (!vasa) finItems.push(line(prices, 'r_boyoq', fq.floor, 'Shiftga shpaklyovka + bo‘yoq'));
      } else {
        finItems.push(line(prices, 'r_boyoq', fq.wall + (vasa ? 0 : fq.floor)));
      }
      finItems.push(line(prices, 'r_kafel', fq.tile));
      finItems.push(line(prices, 'r_pol', fq.floor - fq.tileFloor));
      finItems.push(line(prices, vasa ? 'r_shift_vasa' : 'r_shift', fq.floor));
      var fk = facadeKey(s.facade);
      finItems.push(line(prices, fk, fq.facade));
      if (fq.ayvon > 0) finItems.push(line(prices, 'r_ayvon', fq.ayvon));
      if (fq.stairs > 0) finItems.push(line(prices, 'r_zina', fq.stairs));
      comItems.push(line(prices, 'r_elektr', fq.floor));
      comItems.push(line(prices, 'r_suv', fq.wet));
      comItems.push(line(prices, 'r_septik', 1));
      if (fq.houseFloor > 0) {
        comItems.push(line(prices, 'r_kotyol', 1));
        comItems.push(line(prices, 'r_radiator', fq.houseFloor));
        comItems.push(line(prices, 'r_gaz', 1));
      }
    }

    /* 4) HOVLI OBODONLASHTIRISH */
    var yardItems = [];
    buildings.filter(function (b) { return b.cat === 'yard'; }).forEach(function (b) {
      var sum = Math.round(b.cost * (1 + laborK));
      yardItems.push({ key: b.key, name: b.name + ' (material + ish)', qty: 1, unit: 'komplekt', price: sum, sum: sum });
    });
    var g = L.gate, h = it.house;
    var zBot = h ? h.ayvonZ0 - 1.2 : L.D / 2 - 6;
    var paving = (g.w + 0.6) * Math.max(0, L.D / 2 - zBot);
    if (h) paving += Math.max(h.w, 4) * 1.6;
    if (it.pool) paving += (it.pool.w + 1.6) * (it.pool.d + 1.6) - it.pool.w * it.pool.d;
    if (it.garage) paving += it.garage.w * it.garage.d * 0.3;
    yardItems.push(line(prices, 'r_yolak', paving));
    if (it.garden) {
      var lawn = Math.max(0, (it.garden.x1 - it.garden.x0) * Math.max(0, it.garden.z1 - it.garden.z0) * 0.6);
      if (lawn > 0) yardItems.push(line(prices, 'r_gazon', lawn));
    }
    if (it.pool) yardItems.push(line(prices, 'r_basseyn', it.pool.w * it.pool.d));
    if (it.besedka) yardItems.push(line(prices, 'r_besedka', 1));
    yardItems.push(line(prices, 'r_yoritish', Math.round(2 * (L.W + L.D) / 8) + 4));

    function catTotal(items) { return items.reduce(function (t, x) { return t + (x.sum || 0); }, 0); }
    var categories = [
      { key: 'korobka', icon: '🧱', name: 'Korobka (qora suvoqqacha)', items: korItems, total: catTotal(korItems) },
      { key: 'finish', icon: '🎨', name: 'Pardozlash (to‘liq bitirish)', items: finItems, total: catTotal(finItems) },
      { key: 'comm', icon: '🔌', name: 'Kommunikatsiya (elektr, suv, isitish, gaz)', items: comItems, total: catTotal(comItems) },
      { key: 'yard', icon: '🌳', name: 'Hovli obodonlashtirish', items: yardItems, total: catTotal(yardItems) }
    ];
    var grand = 0;
    categories.forEach(function (c) { c.enabled = cats[c.key] !== false; if (c.enabled) grand += c.total; });

    var builtArea = (h ? h.area : 0);
    return {
      buildings: buildings,
      korobkaBuildings: korBuild,
      totals: totals,
      materialsCost: materialsCost,
      labor: korLabor,
      extra: korExtra,
      categories: categories,
      houseArea: builtArea,
      perM2: builtArea > 0 ? Math.round(grand / builtArea) : 0,
      grand: grand
    };
  }

  function fmtMoney(n) {
    return Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' so‘m';
  }
  function fmtNum(n) {
    if (n === undefined || n === null) return '0';
    var neg = n < 0;
    var s = Math.abs(n);
    var str = (Math.round(s * 10) / 10).toString();
    var parts = str.split('.');
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
    return (neg ? '-' : '') + parts.join(',');
  }
  function fmtShortMoney(n) {
    if (n >= 1e9) return (Math.round(n / 1e8) / 10).toString().replace('.', ',') + ' mlrd so‘m';
    if (n >= 1e6) return (Math.round(n / 1e5) / 10).toString().replace('.', ',') + ' mln so‘m';
    return fmtMoney(n);
  }

  window.HovliCalc = {
    MATERIALS: MATERIALS,
    SERVICES: SERVICES,
    DEFAULT_PRICES: DEFAULT_PRICES,
    DEFAULT_PERCENTS: DEFAULT_PERCENTS,
    compute: compute,
    fmtMoney: fmtMoney,
    fmtNum: fmtNum,
    fmtShortMoney: fmtShortMoney
  };
})();
