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
    { key: 'blok', name: 'Shlakoblok (390×190×188)', unit: 'dona', price: 4500 },
    { key: 'sement', name: 'Sement M400 (50 kg qop)', unit: 'qop', price: 60000 },
    { key: 'qum', name: 'Qum', unit: 'm³', price: 170000 },
    { key: 'shagal', name: 'Shag‘al', unit: 'm³', price: 190000 },
    { key: 'armatura', name: 'Armatura Ø12 mm', unit: 'metr', price: 8500 },
    { key: 'tom', name: 'Tom yopish (Profnastil / Metallocherepitsa)', unit: 'm²', price: 95000 },
    { key: 'yogoch', name: 'Yog‘och / Taxta (stropila, to‘sin)', unit: 'm³', price: 4500000 },
    { key: 'deraza', name: 'Deraza (plastik, 1.3×1.5)', unit: 'dona', price: 1800000 },
    { key: 'eshik', name: 'Eshik', unit: 'dona', price: 1500000 },
    { key: 'metall', name: 'Metall profil / truba (naves, ishkom)', unit: 'metr', price: 45000 },
    { key: 'darvoza', name: 'Darvoza + kalitka (metall)', unit: 'komplekt', price: 7000000 },
    { key: 'tandir', name: 'Tandir (tayyor, o‘rnatish bilan)', unit: 'dona', price: 1200000 },
    { key: 'kochat', name: 'Ko‘chat (uzum, mevali daraxt)', unit: 'dona', price: 60000 }
  ];

  var DEFAULT_PRICES = {};
  MATERIALS.forEach(function (m) { DEFAULT_PRICES[m.key] = m.price; });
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
  /* Devor materiali bo'yicha terim */
  function wall(items, material, area, thickness) {
    if (area <= 0) return;
    if (material === 'blok') {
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
    var info = { area: 0, rooms: 0 };
    var floorsInnerLen = 0;
    h.rooms.floors.forEach(function (fl, i) {
      var winCount = fl.windows + 2; // + yon devor derazalari
      var extDoors = i === 0 ? 1 : (s.houseType === '2floor' ? 1 : 0);
      var openingsOuter = winCount * N.windowArea + extDoors * N.doorArea;
      var outerArea = perim * H - openingsOuter;
      var innerArea = fl.interiorLen * H - fl.doors * 1.9;
      wall(items, 'gisht', outerArea, 0.38);
      wall(items, 'gisht', innerArea, 0.25);
      add(items, 'deraza', winCount);
      add(items, 'eshik', fl.doors + extDoors);
      // seysmik belbog' (armopoyas)
      var beltLen = perim + fl.interiorLen;
      concrete(items, beltLen * 0.38 * 0.25);
      add(items, 'armatura', beltLen * 4 * N.rebarWaste);
      if (i === 0) floorsInnerLen = fl.interiorLen;
      info.area += (h.w - 0.76) * (h.d - 0.76);
      info.rooms += fl.rooms.filter(function (r) { return /Yotoqxona|Mehmonxona|Oshxona/.test(r.name); }).length;
    });
    // Frontonlar (tom uchburchak devorlari)
    var hr = (h.d / 2) * Math.tan(25 * Math.PI / 180);
    wall(items, 'gisht', 2 * (h.d * hr / 2), 0.25);
    // Poydevor
    stripFoundation(items, perim, 0.5, 1.2, 4);
    stripFoundation(items, floorsInnerLen, 0.4, 1.0, 4);
    // Pol tayyorlash (qum yostiq 0.1 m + beton 0.08 m)
    var floorArea = (h.w - 0.76) * (h.d - 0.76);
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
    var roofArea = roofTimberGable(h.w, h.d, 25, 0.6);
    var ayvonRoof = (h.w + 0.9) * (h.ayvon + 0.7);
    add(items, 'tom', (roofArea + ayvonRoof) * 1.05);
    add(items, 'yogoch', (roofArea + ayvonRoof) * 0.025 + h.w * h.d * 0.02 * (nF === 1 ? 1 : 1));
    // Ayvon: supa (beton), ustunlar (yog'och)
    concrete(items, h.w * h.ayvon * 0.12);
    stripFoundation(items, h.w + 2 * h.ayvon, 0.4, 0.8, 4);
    var cols = Math.max(3, Math.round(h.w / 2.6) + 1);
    add(items, 'yogoch', cols * 0.2 * 0.2 * H + h.w * 0.3 * 0.22);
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
    add(items, 'darvoza', 1);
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

  /**
   * Asosiy hisob funksiyasi
   * @returns {{buildings: Array, totals: Object, materialsCost: number, labor: number, extra: number, grand: number}}
   */
  function compute(L, s) {
    var prices = s.prices || DEFAULT_PRICES;
    var perc = s.percents || DEFAULT_PERCENTS;
    var list = [];
    var it = L.items;
    if (it.house) list.push({ key: 'house', name: 'Asosiy yashash uyi (' + (s.houseType === '2floor' ? '2 qavatli' : '1 qavatli') + ')', r: calcHouse(it.house, s) });
    if (it.kitchen) list.push({ key: 'kitchen', name: 'Yozgi va qishki oshxona + Tandirxona', r: calcKitchen(it.kitchen) });
    if (it.barn) list.push({ key: 'barn', name: 'Molxona / Qo‘yxona va Omborxona', r: calcBarn(it.barn) });
    if (it.garage) list.push({ key: 'garage', name: 'Darvozaxona va Naves (mashina turargohi)', r: calcGarage(it.garage) });
    if (it.bath) list.push({ key: 'bath', name: 'Tashqi sanuzel / Hammom', r: calcBath(it.bath) });
    if (it.garden) list.push({ key: 'garden', name: 'Yashil bog‘ / Uzum ishkomi', r: calcGarden(it.garden) });
    list.push({ key: 'fence', name: 'Hovli devori (zabor) + Darvoza', r: calcFence(L, s) });

    var totalsRaw = {};
    var buildings = list.map(function (b) {
      var items = {};
      var cost = 0;
      Object.keys(b.r.items).forEach(function (k) {
        var q = roundQty(k, b.r.items[k]);
        items[k] = q;
        totalsRaw[k] = (totalsRaw[k] || 0) + b.r.items[k];
        cost += q * (prices[k] || 0);
      });
      return { key: b.key, name: b.name, items: items, cost: Math.round(cost), info: b.r.info };
    });

    var totals = {};
    var materialsCost = 0;
    MATERIALS.forEach(function (m) {
      if (!totalsRaw[m.key]) return;
      var q = roundQty(m.key, totalsRaw[m.key]);
      totals[m.key] = q;
      materialsCost += q * (prices[m.key] || 0);
    });
    materialsCost = Math.round(materialsCost);
    var labor = Math.round(materialsCost * (Number(perc.labor) || 0) / 100);
    var extra = Math.round(materialsCost * (Number(perc.extra) || 0) / 100);
    return {
      buildings: buildings,
      totals: totals,
      materialsCost: materialsCost,
      labor: labor,
      extra: extra,
      grand: materialsCost + labor + extra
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
    DEFAULT_PRICES: DEFAULT_PRICES,
    DEFAULT_PERCENTS: DEFAULT_PERCENTS,
    compute: compute,
    fmtMoney: fmtMoney,
    fmtNum: fmtNum,
    fmtShortMoney: fmtShortMoney
  };
})();
