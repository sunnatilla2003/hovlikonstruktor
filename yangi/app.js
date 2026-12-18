/* =====================================================================
   app.js — 3D Hovli-Uy Konstruktori: asosiy ilova mantig'i
   (Telegram WebApp integratsiyasi, 3D sahna, UI, smeta, buyurtma, PDF)
   Bog'liqliklar: THREE, THREE.OrbitControls, html2pdf, HovliLayout,
                  HovliModels, HovliCalc, Telegram.WebApp
   ===================================================================== */
(function () {
  'use strict';

  /* ------------------------------------------------------------------
     0. Konstantalar va holat (state)
  ------------------------------------------------------------------ */
  var PHONE_DISPLAY = '70-018-80-20';
  var PHONE_TEL = '+998700188020';
  var STORAGE_KEY = 'hovli3d_state_v2';
  var tg = (window.Telegram && window.Telegram.WebApp) ? window.Telegram.WebApp : null;
  var inTelegram = !!(tg && tg.platform && tg.platform !== 'unknown');

  var DEFAULT_STATE_TPL = {
    width: 22,
    depth: 30,
    keepArea: false,
    buildings: { house: true, kitchen: true, barn: false, garage: true, bath: false, garden: true, pool: false, besedka: false },
    houseType: 'milliy',
    bedrooms: 3,
    sizeClass: 'standard',
    kabinet: false,
    garderob: false,
    categories: { korobka: true, finish: true, comm: true, yard: true },
    projectId: null,
    milliyRooms: HovliLayout.defaultMilliyRooms(),
    milliyShape: 'qator',
    roofShape: 'gable',
    timeIdx: 0,
    doc: { customer: '', address: '', district: '', org: '', director: '', gip: '', author: '', inn: '', coords: '', script: 'cyr' },
    foundation: { h: 1.2, w: 0.5, mat: 'beton' },
    wallMat: 'loy',
    ceiling: 'stropil',
    interior: 'oboy',
    oboyTheme: 'krem',
    gateType: 'metall',
    garageClosed: false,
    barnMaterial: 'blok',
    fenceMaterial: 'blok',
    facade: 'loy',
    roof: 'shifer_kul',
    wallHeight: 3.0,
    prices: JSON.parse(JSON.stringify(HovliCalc.DEFAULT_PRICES)),
    percents: JSON.parse(JSON.stringify(HovliCalc.DEFAULT_PERCENTS)),
    showLabels: false,
    planFloor: 1
  };

  /* ------------------------------------------------------------------
     Tayyor loyihalar katalogi
  ------------------------------------------------------------------ */
  var ALL_OFF = { house: true, kitchen: false, barn: false, garage: false, bath: false, garden: false, pool: false, besedka: false };
  function bld(extra) { var o = JSON.parse(JSON.stringify(ALL_OFF)); Object.keys(extra).forEach(function (k) { o[k] = extra[k]; }); return o; }
  // O'zbekona, ommabop va hamyonbop loyihalar (arzonidan qimmatiga qarab)
  var PRESETS = [
    { id: 'tejamkor', name: 'Tejamkor hovli', badge: 'Eng arzon', desc: 'Yosh oila uchun: 2 xona, mehmonxona, ayvon, oshxona va ishkom', width: 16, depth: 30,
      houseType: '1floor', bedrooms: 2, sizeClass: 'compact', kabinet: false, garderob: false,
      buildings: bld({ kitchen: true, garden: true }), facade: 'red', roof: 'shifer_kok', wallHeight: 2.8, wallMat: 'loy' },
    { id: 'milliy4', name: 'Milliy 4 xonali uy', badge: 'O‘zbekona', desc: '2 mehmonxona (4×6) va 2 kichik xona (4×4) bir qatorda, ustunli ayvon, darvozaxona, pishgan g‘isht poydevor 1 m', width: 20, depth: 30,
      houseType: 'milliy', bedrooms: 2, sizeClass: 'standard', kabinet: false, garderob: false,
      milliyRooms: [{ name: 'Kichik xona 1', w: 4, d: 4 }, { name: 'Mehmonxona 1', w: 4, d: 6 }, { name: 'Mehmonxona 2', w: 4, d: 6 }, { name: 'Kichik xona 2', w: 4, d: 4 }],
      foundation: { h: 1.0, w: 0.8, mat: 'gisht' },
      buildings: bld({ kitchen: true, garage: true, garden: true }), facade: 'yellow', roof: 'shifer_kok', wallHeight: 3.0, wallMat: 'pishgan' },
    { id: 'pshakl', name: 'П-shaklli uy (qanotli)', badge: 'Yangi', desc: 'Ikki chetida oldga chiqqan qanot xonalar, o‘rtada ustunli ayvon, to‘rt nishabli shifer tom — qishloqlarda eng ko‘p quriladigan uy', width: 24, depth: 35,
      houseType: 'milliy', bedrooms: 3, sizeClass: 'standard', kabinet: false, garderob: false, milliyShape: 'P', roofShape: 'hip',
      milliyRooms: [{ name: 'Yotoqxona 1', w: 4.5, d: 5 }, { name: 'Mehmonxona', w: 5, d: 6 }, { name: 'Dahliz', w: 2.5, d: 6 }, { name: 'Yotoqxona 2', w: 4, d: 6 }, { name: 'Yotoqxona 3', w: 4.5, d: 5 }],
      foundation: { h: 0.8, w: 0.5, mat: 'beton' },
      buildings: bld({ kitchen: true, garage: true, garden: true }), facade: 'loy', roof: 'shifer_kul', wallHeight: 3.0, wallMat: 'loy', interior: 'boyoq' },
    { id: 'gshakl', name: 'Г-shaklli uy', badge: 'Yangi', desc: 'Bir chetida oldga chiqqan katta xona, uzun ayvon va darvozaxona; to‘rt nishabli tom', width: 22, depth: 32,
      houseType: 'milliy', bedrooms: 3, sizeClass: 'standard', kabinet: false, garderob: false, milliyShape: 'G', roofShape: 'hip',
      milliyRooms: [{ name: 'Mehmonxona', w: 5, d: 6 }, { name: 'Yotoqxona 1', w: 4, d: 5 }, { name: 'Oshxona-yashash', w: 4.5, d: 5 }, { name: 'Yotoqxona 2', w: 4, d: 5 }],
      foundation: { h: 0.8, w: 0.5, mat: 'beton' },
      buildings: bld({ kitchen: true, garage: true, garden: true }), facade: 'loy', roof: 'shifer_kok', wallHeight: 3.0, wallMat: 'loy', interior: 'boyoq' },
    { id: 'kichikayvon', name: 'Kichik ayvonli uy', badge: 'Eng arzon', desc: '2 xona + uzun ustunli ayvon, sariq pishgan g‘isht, to‘rt nishabli shifer tom — boshlang‘ich uy', width: 15, depth: 25,
      houseType: 'milliy', bedrooms: 1, sizeClass: 'compact', kabinet: false, garderob: false, milliyShape: 'qator', roofShape: 'hip',
      milliyRooms: [{ name: 'Mehmonxona', w: 4.5, d: 5 }, { name: 'Yotoqxona', w: 4, d: 5 }],
      foundation: { h: 0.6, w: 0.5, mat: 'beton' },
      buildings: bld({ garden: true }), facade: 'yellow', roof: 'shifer_kul', wallHeight: 2.8, wallMat: 'pishgan', interior: 'boyoq' },
    { id: 'ommabop', name: 'Ommabop o‘zbek hovlisi', badge: 'Ommabop', desc: '3 yotoqxona, katta mehmonxona, ustunli ayvon, oshxona-tandirxona, naves', width: 22, depth: 30,
      houseType: '1floor', bedrooms: 3, sizeClass: 'standard', kabinet: false, garderob: false,
      buildings: bld({ kitchen: true, garage: true, garden: true }), facade: 'red', roof: 'bordo', wallHeight: 3.0 },
    { id: 'ikkiqavat', name: 'Kichik yerga 2 qavatli uy', badge: 'Hamyonbop', desc: '5–6 sotixga 4 yotoqxona: pastda mehmonxona va oshxona, tepada yotoqlar', width: 18, depth: 30,
      houseType: '2floor', bedrooms: 4, sizeClass: 'compact', kabinet: false, garderob: false,
      buildings: bld({ kitchen: true, garden: true }), facade: 'white', roof: 'bordo', wallHeight: 2.8, wallMat: 'blok' },
    { id: 'ayvonli', name: 'Ayvonli hovli — 4 xona', badge: 'Ommabop', desc: 'Klassik o‘zbek hovlisi: 4 yotoqxona, keng ayvon, hammom, ishkom va so‘ri', width: 25, depth: 35,
      houseType: '1floor', bedrooms: 4, sizeClass: 'standard', kabinet: false, garderob: false,
      buildings: bld({ kitchen: true, garage: true, bath: true, garden: true }), facade: 'brown', roof: 'green', wallHeight: 3.0, gateType: 'yogoch' },
    { id: 'qishloq', name: 'Qishloq hovlisi', badge: 'Hamyonbop', desc: '4 yotoqxona, molxona-qo‘yxona, ombor, tandirxona va katta tomorqa', width: 25, depth: 45,
      houseType: '1floor', bedrooms: 4, sizeClass: 'standard', kabinet: false, garderob: false,
      buildings: bld({ kitchen: true, barn: true, garage: true, bath: true, garden: true }), facade: 'orange', roof: 'shifer_kok', wallHeight: 3.0, wallMat: 'loy', interior: 'boyoq' },
    { id: 'kotej', name: 'Zamonaviy kotej', badge: '', desc: '2 qavatli, 3 yotoqxona, terrasa, travertin fasad va naves', width: 20, depth: 30,
      houseType: '2floor', bedrooms: 3, sizeClass: 'standard', kabinet: false, garderob: false,
      buildings: bld({ garage: true, garden: true }), facade: 'travertine', roof: 'brown', wallHeight: 3.0, ceiling: 'gips', interior: 'boyoq', gateType: 'kovka', wallMat: 'blok' },
    { id: 'katta', name: 'Katta o‘zbek hovlisi', badge: '', desc: '5 yotoqxona, keng xonalar, shiypon, hammom va mevali bog‘', width: 30, depth: 40,
      houseType: '1floor', bedrooms: 5, sizeClass: 'standard', kabinet: false, garderob: true,
      buildings: bld({ kitchen: true, garage: true, bath: true, garden: true, besedka: true }), facade: 'red', roof: 'bordo', wallHeight: 3.0, gateType: 'yogoch' },
    { id: 'kelin', name: 'Katta oila (kelin-kuyovli)', badge: '', desc: '2 qavat, 6 yotoqxona — o‘g‘il-kelinlar uchun alohida xonalar', width: 25, depth: 40,
      houseType: '2floor', bedrooms: 6, sizeClass: 'standard', kabinet: false, garderob: false,
      buildings: bld({ kitchen: true, garage: true, bath: true, garden: true }), facade: 'red', roof: 'bordo', wallHeight: 3.0 },
    { id: 'fermer', name: 'Fermer hovlisi', badge: '', desc: '4 yotoqxona, molxona-ombor, uzun tomorqa va bog‘', width: 25, depth: 80,
      houseType: '1floor', bedrooms: 4, sizeClass: 'standard', kabinet: false, garderob: false,
      buildings: bld({ kitchen: true, barn: true, garage: true, bath: true, garden: true }), facade: 'loy', roof: 'shifer_kul', wallHeight: 3.0, wallMat: 'loy', interior: 'boyoq' },
    { id: 'premium', name: 'Kotej Premium', badge: 'Premium', desc: '2 qavat, 4 yotoqxona, kabinet, basseyn va shiypon', width: 25, depth: 40,
      houseType: '2floor', bedrooms: 4, sizeClass: 'spacious', kabinet: true, garderob: false,
      buildings: bld({ kitchen: true, garage: true, garden: true, pool: true, besedka: true }), facade: 'travertine', roof: 'blue', wallHeight: 3.2, ceiling: 'gips', gateType: 'kovka' }
  ];
  // One-storey rural sketches for the private catalog; each uses the same layout engine.
  function ruralPreset(id, name, w, d, rooms, shape, note, facade, roof) {
    return { id:id, name:name, width:w, depth:d, rural:true, garageClosed:true,
      badge:'Qishloq eskizi', desc:note, houseType:'milliy', sizeClass:'standard',
      bedrooms:rooms.length-1, kabinet:false, garderob:false, milliyShape:shape,
      milliyRooms:rooms.map(function(r){return {name:r[0],w:r[1],d:r[2]};}),
      roofShape:shape==='qator'?'gable':'hip', wallHeight:2.8, wallMat:'loy',
      facade:facade, roof:roof, gateType:'metall', interior:'boyoq',
      buildings:bld({kitchen:true,barn:true,garage:true,bath:true,garden:true}) };
  }
  PRESETS.push(
    ruralPreset('qishloq-ixcham','Ixcham 3 xonali hovli',18,32,[
      ['Yotoqxona 1',3.3,4.4],['Mehmonxona',4.3,5.1],['Yotoqxona 2',3.4,4.4]
    ],'qator','Kichik oilaga: ikki yotoqxona va mehmonxona bir qatorda.','loy','shifer_kul'),
    ruralPreset('qishloq-uzun','Uzun 4 xonali hovli',20,35,[
      ['Yotoqxona 1',3.3,4.1],['Mehmonxona',4.3,5.0],['Yotoqxona 2',3.4,4.2],['Yotoqxona 3',3.4,4.1]
    ],'qator','Uch yotoqxona, uzun ayvon va orqada xo‘jalik qismi.','yellow','shifer_kok'),
    ruralPreset('qishloq-g','Г-shaklli 4 xonali hovli',22,38,[
      ['Mehmonxona',4.8,5.5],['Yotoqxona 1',3.4,4.2],['Yotoqxona 2',3.5,4.4],['Yotoqxona 3',3.5,4.4]
    ],'G','Mehmonxona oldinga chiqadi, ayvon ichki hovliga qaraydi.','loy','shifer_kok'),
    ruralPreset('qishloq-p','П-shaklli 5 xonali hovli',26,40,[
      ['Yotoqxona 1',3.6,4.5],['Yotoqxona 2',3.4,4.2],['Mehmonxona',4.5,5.2],['Yotoqxona 3',3.4,4.2],['Yotoqxona 4',3.6,4.5]
    ],'P','Ikki yon qanot orasida ayvon, oldinda ochiq hovli.','loy','shifer_kul'),
    ruralPreset('qishloq-bogli','Bog‘li 5 xonali hovli',24,44,[
      ['Yotoqxona 1',3.4,4.3],['Yotoqxona 2',3.4,4.3],['Mehmonxona',4.6,5.0],['Yotoqxona 3',3.4,4.3],['Yotoqxona 4',3.4,4.3]
    ],'qator','Uzun ayvon, ishkom va uy bilan xo‘jalik qismi orasida bog‘.','brown','shifer_kul'),
    ruralPreset('qishloq-tomorqa','Tomorqali 6 xonali hovli',28,48,[
      ['Yotoqxona 1',3.4,4.4],['Yotoqxona 2',3.4,4.4],['Mehmonxona',4.7,5.3],['Yotoqxona 3',3.4,4.5],['Yotoqxona 4',3.4,4.5],['Yotoqxona 5',3.4,4.5]
    ],'qator','Ko‘p kishilik oilaga: besh yotoqxona, tomorqa va ombor.','loy','shifer_kok')
  );
  var PRESET_BY_ID = {};
  PRESETS.forEach(function (pr) { PRESET_BY_ID[pr.id] = pr; });
  var PRESET_FIELDS = ['width', 'depth', 'houseType', 'bedrooms', 'sizeClass', 'kabinet', 'garderob', 'facade', 'roof', 'wallHeight', 'wallMat', 'ceiling', 'interior', 'gateType', 'foundation', 'milliyRooms', 'milliyShape', 'roofShape', 'garageClosed'];
  var PRESET_DEFAULTS = { garageClosed:false, wallMat: 'pishgan', ceiling: 'stropil', interior: 'oboy', gateType: 'metall', foundation: { h: 1.2, w: 0.5, mat: 'beton' }, milliyRooms: null, milliyShape: 'qator', roofShape: 'gable' };
  function pv(pr, f) {
    var v = pr[f] !== undefined ? pr[f] : PRESET_DEFAULTS[f];
    if (f === 'milliyRooms' && !v) v = HovliLayout.defaultMilliyRooms();
    return v && typeof v === 'object' ? JSON.parse(JSON.stringify(v)) : v;
  }
  function same(a, b) { return (a && typeof a === 'object') ? JSON.stringify(a) === JSON.stringify(b) : String(a) === String(b); }
  function presetModified(pr) {
    if (!pr) return false;
    for (var i = 0; i < PRESET_FIELDS.length; i++) {
      var f = PRESET_FIELDS[i];
      if ((f === 'milliyRooms' || f === 'milliyShape') && pv(pr, 'houseType') !== 'milliy') continue;
      if (!same(pv(pr, f), state[f])) return true;
    }
    return Object.keys(pr.buildings).some(function (k) { return !!pr.buildings[k] !== !!state.buildings[k]; });
  }
  function projectLabel() {
    var pr = PRESET_BY_ID[state.projectId];
    if (!pr) return 'Individual loyiha';
    return '«' + pr.name + '»' + (presetModified(pr) ? ' (mijozga moslangan)' : '');
  }

  var qs = new URLSearchParams(location.search);
  var cinemaId = qs.get('kino');
  var cinemaPreset = Object.prototype.hasOwnProperty.call(PRESET_BY_ID, cinemaId) ? PRESET_BY_ID[cinemaId] : null;
  var demoMode = !cinemaPreset && qs.get('demo') === '8';
  var state = loadState();
  var layout = null;      // HovliLayout natijasi
  var calc = null;        // HovliCalc natijasi
  var planMode = false;
  var autoPdf = false;

  /* ------------------------------------------------------------------
     1. Yordamchilar
  ------------------------------------------------------------------ */
  function $(id) { return document.getElementById(id); }
  function qsa(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function r1(v) { return Math.round(v * 10) / 10; }
  function num(v) { return HovliCalc.fmtNum(v); }
  function money(v) { return HovliCalc.fmtMoney(v); }
  function esc(s) {
    return String(s === undefined || s === null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function deepMerge(target, src) {
    Object.keys(src || {}).forEach(function (k) {
      var v = src[k];
      if (v && typeof v === 'object' && !Array.isArray(v) && target[k] && typeof target[k] === 'object') {
        deepMerge(target[k], v);
      } else if (v !== undefined) {
        target[k] = v;
      }
    });
    return target;
  }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function debounce(fn, ms) {
    var t = null;
    return function () {
      var args = arguments, self = this;
      clearTimeout(t);
      t = setTimeout(function () { fn.apply(self, args); }, ms);
    };
  }
  function haptic(type) {
    try {
      if (!tg || !tg.HapticFeedback) return;
      if (type === 'success' || type === 'error' || type === 'warning') tg.HapticFeedback.notificationOccurred(type);
      else if (type === 'impact') tg.HapticFeedback.impactOccurred('light');
      else tg.HapticFeedback.selectionChanged();
    } catch (e) { /* e'tiborsiz */ }
  }
  var toastTimer = null;
  function toast(msg, ms) {
    var el = $('toast');
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.add('hidden'); }, ms || 2600);
  }
  function sotixOf(w, d) { return r1(w * d / 100); }
  function fmtM(v) { return String(r1(v)).replace('.', ','); }

  /* ------------------------------------------------------------------
     2. Holatni saqlash / yuklash (localStorage + URL hash)
  ------------------------------------------------------------------ */
  function validateState(s) {
    s.width = clamp(Number(s.width) || 20, 8, 100);
    s.depth = clamp(Number(s.depth) || 30, 8, 150);
    if (['1floor', '2floor', 'milliy'].indexOf(s.houseType) < 0) s.houseType = '1floor';
    if (!Array.isArray(s.milliyRooms) || !s.milliyRooms.length) s.milliyRooms = HovliLayout.defaultMilliyRooms();
    s.milliyRooms = s.milliyRooms.slice(0, 8).map(function (r, i) {
      return { name: String((r && r.name) || ('Xona ' + (i + 1))).slice(0, 24), w: clamp(Number(r && r.w) || 4, 2, 9), d: clamp(Number(r && r.d) || 5, 2.5, 9) };
    });
    var fnd = s.foundation || {};
    s.foundation = { h: clamp(Number(fnd.h) || 1.2, 0.4, 2.5), w: clamp(Number(fnd.w) || 0.5, 0.3, 1.2), mat: fnd.mat === 'gisht' ? 'gisht' : 'beton' };
    if (['blok', 'gisht'].indexOf(s.barnMaterial) < 0) s.barnMaterial = 'blok';
    if (['blok', 'gisht'].indexOf(s.fenceMaterial) < 0) s.fenceMaterial = 'blok';
    if (!HovliModels.FACADES[s.facade]) s.facade = 'red';
    if (!HovliModels.ROOFS[s.roof]) s.roof = 'bordo';
    if ([2.8, 3.0, 3.2].indexOf(Number(s.wallHeight)) < 0) s.wallHeight = 3.0;
    s.wallHeight = Number(s.wallHeight);
    s.garageClosed = s.garageClosed === true;
    Object.keys(HovliCalc.DEFAULT_PRICES).forEach(function (k) {
      var p = Number(s.prices[k]);
      s.prices[k] = isFinite(p) && p >= 0 ? p : HovliCalc.DEFAULT_PRICES[k];
    });
    ['labor', 'extra'].forEach(function (k) {
      var p = Number(s.percents[k]);
      s.percents[k] = isFinite(p) && p >= 0 ? p : HovliCalc.DEFAULT_PERCENTS[k];
    });
    s.planFloor = s.planFloor === 2 ? 2 : 1;
    if (!s.doc || typeof s.doc !== 'object') s.doc = {};
    ['customer', 'address', 'district', 'org', 'director', 'gip', 'author', 'inn', 'coords'].forEach(function (k) { s.doc[k] = String(s.doc[k] || '').slice(0, 140); });
    s.doc.script = s.doc.script === 'lat' ? 'lat' : 'cyr';
    s.timeIdx = clamp(Math.round(Number(s.timeIdx) || 0), 0, 3);
    s.bedrooms = clamp(Math.round(Number(s.bedrooms) || 3), 1, 6);
    if (['compact', 'standard', 'spacious'].indexOf(s.sizeClass) < 0) s.sizeClass = 'standard';
    s.kabinet = !!s.kabinet; s.garderob = !!s.garderob;
    if (['pishgan', 'loy', 'blok'].indexOf(s.wallMat) < 0) s.wallMat = 'pishgan';
    if (['stropil', 'gips'].indexOf(s.ceiling) < 0) s.ceiling = 'stropil';
    if (['oboy', 'boyoq'].indexOf(s.interior) < 0) s.interior = 'oboy';
    if (['krem', 'havorang', 'yashil', 'pushti'].indexOf(s.oboyTheme) < 0) s.oboyTheme = 'krem';
    if (['qator', 'P', 'G'].indexOf(s.milliyShape) < 0) s.milliyShape = 'qator';
    if (['gable', 'hip'].indexOf(s.roofShape) < 0) s.roofShape = 'gable';
    if (!HovliModels.GATES[s.gateType]) s.gateType = 'metall';
    ['house', 'kitchen', 'barn', 'garage', 'bath', 'garden', 'pool', 'besedka'].forEach(function (k) { s.buildings[k] = !!s.buildings[k]; });
    ['korobka', 'finish', 'comm', 'yard'].forEach(function (k) { s.categories[k] = s.categories[k] !== false; });
    if (s.projectId && !PRESET_BY_ID[s.projectId]) s.projectId = null;
    return s;
  }
  function loadState() {
    var s = clone(DEFAULT_STATE_TPL);
    if (cinemaPreset) {
      PRESET_FIELDS.forEach(function(f){s[f]=pv(cinemaPreset,f);});
      s.buildings=clone(cinemaPreset.buildings);s.projectId=cinemaPreset.id;s.timeIdx=(window.KINO_TIME!=null?window.KINO_TIME:1);
      return validateState(s);
    }
    if (demoMode) { s.width = 20; s.depth = 40; s.buildings.barn = true; s.buildings.bath = true; s.demoWC = true; return validateState(s); }
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (raw) deepMerge(s, JSON.parse(raw));
    } catch (e) { /* localStorage mavjud emas */ }
    // URL (?s=... yoki #s=...) orqali kelgan holat: admin mijoz loyihasini ochadi yoki brauzerda PDF
    try {
      var h = [location.search.replace(/^\?/, ''), location.hash.replace(/^#/, '')].filter(Boolean).join('&');
      if (h) {
        var params = {};
        h.split('&').forEach(function (p) {
          var i = p.indexOf('=');
          if (i > 0) params[p.slice(0, i)] = p.slice(i + 1);
        });
        if (params.s) {
          var json = decodeURIComponent(escape(atob(params.s.replace(/-/g, '+').replace(/_/g, '/'))));
          deepMerge(s, JSON.parse(json));
        }
        if (params.pdf === '1') autoPdf = true;
      }
    } catch (e) { console.warn('Hash holatini o‘qib bo‘lmadi', e); }
    return validateState(s);
  }
  var saveState = debounce(function () {
    if (demoMode || cinemaPreset) return;
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) { /* e'tiborsiz */ }
  }, 300);
  /* Buyurtma bilan yuboriladigan ixcham holat (narxlarsiz) — admin shu loyihani ochadi */
  function encodeCompactState() {
    var sub = {
      width: state.width, depth: state.depth, buildings: state.buildings, houseType: state.houseType,
      bedrooms: state.bedrooms, sizeClass: state.sizeClass, kabinet: state.kabinet, garderob: state.garderob,
      milliyRooms: state.houseType === 'milliy' ? state.milliyRooms : undefined, foundation: state.foundation,
      milliyShape: state.milliyShape, roofShape: state.roofShape,
      barnMaterial: state.barnMaterial, fenceMaterial: state.fenceMaterial, facade: state.facade, roof: state.roof,
      wallHeight: state.wallHeight, wallMat: state.wallMat, ceiling: state.ceiling, interior: state.interior,
      gateType: state.gateType, categories: state.categories, projectId: state.projectId
    };
    return btoa(unescape(encodeURIComponent(JSON.stringify(sub)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function encodeStateForUrl() {
    var sub = {
      width: state.width, depth: state.depth, buildings: state.buildings, houseType: state.houseType,
      barnMaterial: state.barnMaterial, fenceMaterial: state.fenceMaterial, facade: state.facade,
      roof: state.roof, wallHeight: state.wallHeight, prices: state.prices, percents: state.percents,
      bedrooms: state.bedrooms, sizeClass: state.sizeClass, kabinet: state.kabinet, garderob: state.garderob,
      categories: state.categories, projectId: state.projectId,
      wallMat: state.wallMat, ceiling: state.ceiling, interior: state.interior, gateType: state.gateType,
      milliyRooms: state.milliyRooms, foundation: state.foundation, milliyShape: state.milliyShape, roofShape: state.roofShape
    };
    return btoa(unescape(encodeURIComponent(JSON.stringify(sub)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  /* ------------------------------------------------------------------
     3. Telegram WebApp sozlamalari
  ------------------------------------------------------------------ */
  function initTelegram() {
    if (!tg) return;
    try {
      tg.ready();
      tg.expand();
      if (tg.isVersionAtLeast && tg.isVersionAtLeast('6.1')) {
        tg.setBackgroundColor('#f7f1e6');
        if (tg.isVersionAtLeast('6.9')) tg.setHeaderColor('#0e3e34');
        else tg.setHeaderColor('secondary_bg_color');
      }
      if (tg.isVersionAtLeast && tg.isVersionAtLeast('7.7') && typeof tg.disableVerticalSwipes === 'function') {
        tg.disableVerticalSwipes(); // 3D aylantirganda ilova yopilib ketmasligi uchun
      }
      if (tg.isVersionAtLeast && tg.isVersionAtLeast('6.2') && typeof tg.enableClosingConfirmation === 'function') {
        tg.enableClosingConfirmation();
      }
      if (tg.BackButton) {
        tg.BackButton.onClick(function () {
          if (!$('orderModal').classList.contains('hidden')) closeOrder();
          else if (walk) exitWalk();
          else if (planMode) setPlanMode(false);
        });
      }
    } catch (e) { console.warn('Telegram WebApp xatosi', e); }
  }
  function updateBackButton() {
    if (!tg || !tg.BackButton || !(tg.isVersionAtLeast && tg.isVersionAtLeast('6.1'))) return;
    var need = !$('orderModal').classList.contains('hidden') || planMode || !!walk;
    try { if (need) tg.BackButton.show(); else tg.BackButton.hide(); } catch (e) { /* e'tiborsiz */ }
  }

  /* ------------------------------------------------------------------
     4. 3D SAHNA (Three.js)
  ------------------------------------------------------------------ */
  var renderer, scene, camera, controls, sun, hemi, amb, M, hovliGroup, envGroup;
  var autoRot = false, tour = null, lastEnvFrame = 0, envClock = 0;
  var villageMotion = !(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  var needsRender = true;
  var planT = 0, planTarget = 0;
  var camAnim = null;
  var lastTime = 0;
  var sceneReady = false;

  function initScene() {
    var el = $('scene');
    if (!window.THREE) {
      $('loader').innerHTML = '<p class="text-sm font-bold text-red-700 px-6 text-center">3D kutubxona yuklanmadi. Internet aloqasini tekshirib, sahifani yangilang.</p>';
      return false;
    }
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    try {
      renderer = new THREE.WebGLRenderer({ antialias: dpr < 2, alpha: false, powerPreference: 'high-performance' });
    } catch (e) {
      $('loader').innerHTML = '<p class="text-sm font-bold text-red-700 px-6 text-center">Qurilmangiz 3D (WebGL) ni qo‘llab-quvvatlamaydi. Smeta va chizmalar baribir ishlaydi.</p>';
      return false;
    }
    renderer.setPixelRatio(dpr);
    renderer.setSize(el.clientWidth, el.clientHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    // 'Blender' uslubidagi yumshoq kinematik rang (ACES tonemapping)
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.09;
    el.appendChild(renderer.domElement);

    scene = new THREE.Scene();
    scene.background = new THREE.Color(0xcfe6f2);
    scene.fog = new THREE.Fog(0xcfe6f2, 260, 1300);

    camera = new THREE.PerspectiveCamera(45, el.clientWidth / Math.max(el.clientHeight, 1), 0.3, 2200);

    controls = new THREE.OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.09;
    controls.rotateSpeed = 0.8;
    controls.zoomSpeed = 0.9;
    controls.panSpeed = 0.8;
    controls.minDistance = 5;
    controls.maxPolarAngle = Math.PI * 0.485;
    controls.screenSpacePanning = true;
    controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
    controls.addEventListener('change', function () { needsRender = true; });
    controls.addEventListener('start', function () {
      camAnim = null;
      if (tour) stopTour(false);
      $('sceneHint').classList.add('hide');
    });

    hemi = new THREE.HemisphereLight(0xeaf4ff, 0x8d7a5a, 0.62);
    scene.add(hemi);
    amb = new THREE.AmbientLight(0xffffff, 0.12);
    scene.add(amb);
    sun = new THREE.DirectionalLight(0xfff1d6, 0.95);
    sun.castShadow = true;
    var mobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
    sun.shadow.mapSize.set(mobile ? 1024 : 2048, mobile ? 1024 : 2048);
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.025;
    sun.shadow.radius = mobile ? 1.8 : 3;
    scene.add(sun);
    scene.add(sun.target);

    M = HovliModels.createMaterials();
    if (window.HovliFX) { try { HovliFX.init({ renderer: renderer, scene: scene, camera: camera, sun: sun, hemi: hemi, amb: amb, el: el, poke: function () { needsRender = true; } }); } catch (e) { console.warn('fx', e); } }
    HovliModels.applyFacade(M, state.facade);
    HovliModels.applyRoof(M, state.roof);

    var onResize = function () {
      var w = el.clientWidth, h = el.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      if (window.HovliFX && HovliFX.resize) HovliFX.resize(w, h);
      needsRender = true;
    };
    if (window.ResizeObserver) new ResizeObserver(onResize).observe(el);
    window.addEventListener('resize', onResize);
    if (tg && tg.onEvent) tg.onEvent('viewportChanged', onResize);

    // WebGL konteksti yo'qolsa (iOS fon rejimi)
    renderer.domElement.addEventListener('webglcontextlost', function (e) { e.preventDefault(); }, false);
    renderer.domElement.addEventListener('webglcontextrestored', function () { rebuildScene(); }, false);

    setTimeout(function () { $('sceneHint').classList.add('hide'); }, 6000);
    sceneReady = true;
    requestAnimationFrame(loop);
    return true;
  }

  function easeInOut(t) { return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; }

  function loop(now) {
    requestAnimationFrame(loop);
    var dt = Math.min(0.05, (now - (lastTime || now)) / 1000);
    lastTime = now;
    if (camAnim) {
      var p = clamp((now - camAnim.t0) / camAnim.dur, 0, 1);
      var e = easeInOut(p);
      camera.position.lerpVectors(camAnim.fromPos, camAnim.toPos, e);
      controls.target.lerpVectors(camAnim.fromTgt, camAnim.toTgt, e);
      needsRender = true;
      if (p >= 1) camAnim = null;
    }
    if (planT !== planTarget) {
      var step = dt / 0.65;
      planT = planTarget > planT ? Math.min(planTarget, planT + step) : Math.max(planTarget, planT - step);
      if (hovliGroup) HovliModels.applyPlanMode(hovliGroup, easeInOut(planT), state.planFloor);
      updateLabelVisibility();
      needsRender = true;
    }
    if (tour) stepTour(now);
    // jonli atrof (bulut, qushlar, mashina): harakatda to'liq tezlikda, tinch holatda ~20 kadr/s
    var live = autoRot || !!tour || !!camAnim;
    if (envGroup && villageMotion && !document.hidden && (live || now - lastEnvFrame > 50)) {
      var edt = Math.min(0.1, (now - (lastEnvFrame || now)) / 1000);
      lastEnvFrame = now; envClock += edt;
      HovliEnv.animate(envGroup, edt, envClock);
      needsRender = true;
    }
    var changed = tour ? false : controls.update();
    if (changed || needsRender) {
      if (window.HovliFX && HovliFX.on && !walk) HovliFX.render(); else renderer.render(scene, camera);
      needsRender = false;
    }
  }

  function disposeGroup(g) {
    g.traverse(function (o) {
      if (o.geometry) o.geometry.dispose();
      if (o.isSprite && o.material) {
        if (o.material.map) o.material.map.dispose();
        o.material.dispose();
      }
    });
  }

  function rebuildScene() {
    if (!sceneReady) return;
    if (hovliGroup) {
      scene.remove(hovliGroup);
      disposeGroup(hovliGroup);
    }
    hovliGroup = HovliModels.buildAll(M, layout, state);
    scene.add(hovliGroup);
    if (window.HovliEnv) {
      if (envGroup) { scene.remove(envGroup); disposeGroup(envGroup); }
      try { envGroup = HovliEnv.build(layout, hovliGroup, demoMode); scene.add(envGroup); } catch (e) { console.warn('env', e); envGroup = null; }
    }
    HovliModels.applyPlanMode(hovliGroup, easeInOut(planT), state.planFloor);
    updateLabelVisibility();
    updateSun();
    if (walk) { if (layout.items.house) enterWalk(walk.fi, walk.ri, true); else exitWalk(); }
    needsRender = true;
  }

  function updateLabelVisibility() {
    if (!hovliGroup) return;
    hovliGroup.userData.labels.visible = state.showLabels && planT < 0.3 && !tour && !walk;
  }

  function updateSun() {
    var S = Math.max(layout.W, layout.D);
    sun.position.set(S * 0.55 + 10, S * 1.1 + 25, S * 0.7 + 12);
    sun.target.position.set(0, 0, 0);
    var ext = S * 0.75 + 14;
    var cam = sun.shadow.camera;
    cam.left = -ext; cam.right = ext; cam.top = ext; cam.bottom = -ext;
    cam.near = 1; cam.far = S * 4 + 120;
    cam.updateProjectionMatrix();
    controls.maxDistance = S * 3.2 + 50;
    applyTimeOfDay();
  }
  function applyTimeOfDay() {
    if (!sceneReady || !window.HovliEnv) return;
    var t = HovliEnv.applyTime({ scene: scene, sun: sun, hemi: hemi, amb: amb, M: M, env: envGroup, S: Math.max(layout.W, layout.D) }, state.timeIdx || 0);
    sun.target.position.set(0, 0, 0);
    $('timeIcon').textContent = t.icon;
    var nightBtn=$('btnVillageNight'); if(nightBtn) {nightBtn.setAttribute('aria-pressed',String(t.key==='tun'));nightBtn.textContent=t.key==='tun'?'Kunduz':'Kechasi';}
    needsRender = true;
    return t;
  }

  /* ---------------- Sayr (avtomatik kamera yo'li) ---------------- */
  function tourKeyframes() {
    var L = layout, g = L.gate, h = L.items.house, W = L.W, D = L.D, S = Math.max(W, D);
    var V = function (x, y, z) { return new THREE.Vector3(x, y, z); };
    var pos = [], tgt = [];
    var kx = g.kalitkaX;
    pos.push(V(kx - 16, 4.5, D / 2 + 17)); tgt.push(V(kx, 2.0, D / 2));
    pos.push(V(kx - 0.6, 2.1, D / 2 + 5)); tgt.push(V(kx, 1.8, D / 2));
    // devor ustidan "dron" bo'lib hovliga o'tadi (devor/uyga kirib ketmaydi)
    var top = h ? 3.3 * (h.floorsCount || 1) + 4.5 : 6.5;
    var yard = h ? (h.rot ? V(h.ax1 + 7, 0.5, h.z) : V(h.x, 0.5, h.ayvonZ0 - 7)) : V(0, 0, 0);
    pos.push(V(kx, top + 7, D / 2 + 8)); tgt.push(h ? V(h.x, 2, h.z) : V(0, 0, 0));
    if (h) {
      pos.push(V(h.x, top + 9, h.z + 2)); tgt.push(yard.clone());
      var cx = function (x) { return clamp(x, -W / 2 + 1.5, W / 2 - 1.5); };
      var cz = function (z) { return clamp(z, -D / 2 + 1.5, D / 2 - 1.5); };
      var ac = h.rot ? V(h.ax1 - 0.5, 1.9, h.z) : V(h.x, 1.9, h.ayvonZ0 + 0.5);
      var front = h.rot ? V(cx(h.ax1 + 10), 4.6, cz(h.z + 2)) : V(cx(h.x + 2), 4.6, cz(h.ayvonZ0 - 10));
      pos.push(front); tgt.push(ac.clone());
      var side = h.rot ? V(cx(h.ax1 + 6), 4.2, cz(h.fz0 - 4)) : V(cx(h.fx0 - 3), 4.2, cz(h.ayvonZ0 - 6));
      pos.push(side); tgt.push(V(h.x, 2.2, h.z));
    }
    pos.push(V(-W * 0.7, S * 0.55 + 8, -D * 0.75)); tgt.push(V(0, 0, 0));
    pos.push(V(W * 0.55 + 4, S * 0.72 + 7, D * 0.5 + S * 0.62 + 8)); tgt.push(V(0, 0, 0));
    return { pos: new THREE.CatmullRomCurve3(pos), tgt: new THREE.CatmullRomCurve3(tgt), dur: 4200 * (pos.length - 1) };
  }
  function startTour(cinema) {
    if (!sceneReady) return;
    if (walk) exitWalk(true);
    if (planMode) setPlanMode(false);
    var k = tourKeyframes();
    if (cinema) {
      var W=layout.W,D=layout.D,S=Math.max(W,D);
      var V=function(x,y,z){return new THREE.Vector3(x,y,z);};
      var h=layout.items.house, focus=h?V(h.x,1.65,h.z):V(0,1.2,0);
      var positions=[V(-W*.83,S*.29+5,D*.62),V(-W*.76,S*.23+4,D*.22),V(-W*.71,S*.21+4,-D*.36),V(-W*.09,S*.21+4,-D*.68),V(W*.73,S*.36+3,-D*.56),V(W*.9,S*.66,D*.57)];
      var targets=[V(0,1,D*.14),focus.clone(),focus.clone(),focus.clone(),V(0,1,-D*.08),V(0,.5,0)];
      k={pos:new THREE.CatmullRomCurve3(positions),tgt:new THREE.CatmullRomCurve3(targets),dur:16000};
      if((state.timeIdx||0)!==2){state.timeIdx=(window.KINO_TIME!=null?window.KINO_TIME:1);applyTimeOfDay();}
    }
    tour = { pos: k.pos, tgt: k.tgt, dur: k.dur, t0: performance.now() };
    controls.enabled = false;
    camAnim = null;
    $('btnTour').classList.add('active');
    if(cinemaPreset)$('filmAction').textContent='Sayrni to‘xtatish';
    updateLabelVisibility(); needsRender = true;
    $('tourBadge').classList.remove('hidden');
    $('sceneHint').classList.add('hide');
    haptic('impact');
  }
  function stopTour(goHome) {
    if (!tour) return;
    tour = null;
    controls.enabled = true;
    $('btnTour').classList.remove('active');
    if(cinemaPreset)$('filmAction').textContent='Sayrni boshlash';
    updateLabelVisibility(); needsRender = true;
    $('tourBadge').classList.add('hidden');
    if (goHome) homeView(true);
  }
  function stepTour(now) {
    var p = clamp((now - tour.t0) / tour.dur, 0, 1);
    var e = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
    e = 0.15 * e + 0.85 * p;                  // deyarli bir tekis, uchlarida yumshoq
    camera.position.copy(tour.pos.getPointAt(e));
    controls.target.copy(tour.tgt.getPointAt(e));
    camera.lookAt(controls.target);
    needsRender = true;
    if (p >= 1) { stopTour(false); controls.update(); }
  }

  /* ---------------- Rasm va to'liq ekran ---------------- */
  function takeShot() {
    if (!sceneReady) return;
    try {
      renderer.render(scene, camera);
      var url = renderer.domElement.toDataURL('image/png');
      $('shotImg').src = url;
      $('shotDl').href = url;
      $('shotDl').setAttribute('download', 'hovli-3d-' + String(layout.sotix).replace('.', '_') + '-sotix.png');
      $('shotModal').classList.remove('hidden');
      haptic('success');
    } catch (e) { toast('Rasm olishda xatolik'); }
  }
  function toggleFull() {
    var v = $('viewer');
    var on = !v.classList.contains('viewer-full');
    v.classList.toggle('viewer-full', on);
    $('btnFull').classList.toggle('active', on);
    $('btnFull').textContent = on ? '✕' : '⛶';
    document.body.style.overflow = on ? 'hidden' : '';
    if (on && tg && tg.expand) { try { tg.expand(); } catch (e) { /* */ } }
    setTimeout(function () { window.dispatchEvent(new Event('resize')); }, 60);
    haptic();
  }

  function animateCamera(pos, tgt, dur) {
    if (!sceneReady) return;
    camAnim = {
      fromPos: camera.position.clone(), toPos: pos,
      fromTgt: controls.target.clone(), toTgt: tgt,
      t0: performance.now(), dur: dur || 750
    };
  }
  function homeView(animate) {
    if (!sceneReady) return;
    var W = layout.W, D = layout.D, S = Math.max(W, D);
    var tgt = new THREE.Vector3(0, 0, 0);
    var pos = new THREE.Vector3(W * 0.55 + 4, S * 0.72 + 7, D * 0.5 + S * 0.62 + 8);
    if (animate) animateCamera(pos, tgt);
    else { camera.position.copy(pos); controls.target.copy(tgt); controls.update(); needsRender = true; }
  }
  function topView() {
    var S = Math.max(layout.W, layout.D);
    animateCamera(new THREE.Vector3(0, S * 1.45 + 12, 0.5), new THREE.Vector3(0, 0, 0));
  }
  function planView() {
    if (!sceneReady) return;
    var h = layout.items.house;
    if (!h) return;
    var S = Math.max(h.w, h.d + h.ayvon);
    var up = S * 1.35 + 8 + (state.planFloor === 2 ? state.wallHeight : 0);
    if (h.rot) {
      animateCamera(new THREE.Vector3(h.x + h.ayvon * 0.3 + S * 0.55 + 3, up, h.z + S * 0.15), new THREE.Vector3(h.x + h.ayvon * 0.3, 0.5, h.z));
    } else {
      animateCamera(
        new THREE.Vector3(h.x + h.w * 0.15, up, h.z + S * 0.75 + 3),
        new THREE.Vector3(h.x, 0.5, h.z - h.ayvon * 0.3)
      );
    }
  }

  /* ------------------------------------------------------------------
     5. Qayta hisoblash va UI yangilash
  ------------------------------------------------------------------ */
  function recompute() {
    layout = HovliLayout.compute(state);
    calc = HovliCalc.compute(layout, state);
  }

  /**
   * kind: 'structure' — 3D sahnani qayta qurish; 'material' — faqat rang;
   *       'prices' — faqat smeta
   */
  function update(kind) {
    if (kind === 'material') {
      if (sceneReady) {
        HovliModels.applyFacade(M, state.facade);
        HovliModels.applyRoof(M, state.roof);
        needsRender = true;
      }
      syncUI();
      saveState();
      return;
    }
    recompute();
    if (kind === 'structure') {
      if (planMode && !layout.items.house) setPlanMode(false);
      rebuildScene();
    }
    renderAll();
    syncUI();
    saveState();
    var ap = $('albumPreview');
    if (ap && !ap.classList.contains('hidden')) albumPreviewDebounced();
  }
  var updateStructureDebounced = debounce(function () { update('structure'); }, 280);

  function renderAll() {
    renderInfo();
    renderWarnings();
    renderSitePlan();
    renderBuildingSizes();
    renderSmeta();
    if (planMode) renderPlanPanel();
  }

  function renderInfo() {
    var s = layout.sotix;
    $('infoSotix').textContent = fmtM(s) + ' sotix';
    $('infoSize').textContent = fmtM(layout.W) + ' × ' + fmtM(layout.D) + ' m';
    $('areaM2').textContent = num(layout.W * layout.D) + ' m²';
    $('areaSotix').textContent = fmtM(s);
    var dens = Math.round(layout.density * 100);
    $('areaDensity').textContent = dens + '%';
    $('densityText').textContent = dens + '% band';
    $('densityFill').style.width = clamp(dens * 1.6, 2, 100) + '%';
    $('bbTotal').textContent = HovliCalc.fmtShortMoney(calc.grand);
  }

  function renderWarnings() {
    var box = $('warnings');
    var icons = { warn: '⚠️', danger: '⛔', info: 'ℹ️' };
    box.innerHTML = layout.warnings.map(function (w) {
      return '<div class="alert alert-' + w.level + '"><span class="ico">' + icons[w.level] + '</span><span>' + esc(w.text) + '</span></div>';
    }).join('');
  }

  function renderBuildingSizes() {
    var it = layout.items, rows = [];
    if (it.house) rows.push('🏠 Asosiy uy: <b>' + fmtM(it.house.w) + ' × ' + fmtM(it.house.d) + ' m</b> + ayvon ' + fmtM(it.house.ayvon) + ' m' + (it.house.floorsCount === 2 ? ' (2 qavat)' : '') + ' · <b>' + fmtM(it.house.area) + ' m²</b>');
    if (it.kitchen) rows.push('🍳 Oshxona + tandir: <b>' + fmtM(it.kitchen.w) + ' × ' + fmtM(it.kitchen.d) + ' m</b>');
    if (it.barn) rows.push('🐄 Molxona: <b>' + fmtM(it.barn.w) + ' × ' + fmtM(it.barn.d) + ' m</b>, ombor: <b>' + fmtM(it.barn.ow) + ' × ' + fmtM(it.barn.d * 0.85) + ' m</b>' + (layout.barnDistance !== undefined ? ' · uydan ' + fmtM(Math.max(0, layout.barnDistance)) + ' m' : ''));
    if (it.garage) rows.push('🚗 ' + (it.garage.closed ? 'Garaj' : 'Naves') + ': <b>' + fmtM(it.garage.w) + ' × ' + fmtM(it.garage.d) + ' m</b>');
    if (it.bath) rows.push('🚿 Hammom: <b>' + fmtM(it.bath.w) + ' × ' + fmtM(it.bath.d) + ' m</b>');
    if (it.garden) rows.push('🍇 Bog‘: ' + (it.garden.ishkom ? 'ishkom <b>' + fmtM(it.garden.ishkom.x1 - it.garden.ishkom.x0) + ' × ' + fmtM(it.garden.ishkom.z1 - it.garden.ishkom.z0) + ' m</b>, ' : '') + it.garden.trees.length + ' ta daraxt');
    if (it.pool) rows.push('🏊 Basseyn: <b>' + fmtM(it.pool.w) + ' × ' + fmtM(it.pool.d) + ' m</b>');
    if (it.besedka) rows.push('⛱ Shiypon: <b>' + fmtM(it.besedka.w) + ' × ' + fmtM(it.besedka.d) + ' m</b>');
    rows.push('🧱 Zabor: <b>' + fmtM(2 * (layout.W + layout.D)) + ' m</b> perimetr, darvoza ' + fmtM(layout.gate.w) + ' m');
    $('buildingSizes').innerHTML = rows.map(function (r) { return '<li>' + r + '</li>'; }).join('');
  }

  /* ---------------- SMETA ---------------- */
  var MAT_BY_KEY = {};
  HovliCalc.MATERIALS.forEach(function (m) { MAT_BY_KEY[m.key] = m; });

  function catIcon(k) { return { korobka: '🧱', finish: '🎨', comm: '🔌', yard: '🌳' }[k] || ''; }
  var CAT_SHORT = { korobka: 'Korobka', finish: 'Pardozlash', comm: 'Kommunikatsiya', yard: 'Hovli obodon.' };

  function renderSmeta() {
    $('grandTotal').textContent = money(calc.grand);
    var on = calc.categories.filter(function (c) { return c.enabled; });
    var label = on.length === 4 ? 'Kalit topshirishgacha — umumiy xarajat'
      : (on.length === 1 && on[0].key === 'korobka' ? '“Qora suvoqqacha” (Korobka) — umumiy xarajat'
      : 'Tanlangan bo‘limlar — umumiy xarajat');
    $('grandLabel').textContent = label;
    $('perM2').textContent = calc.houseArea ? 'Uy maydoni ' + fmtM(calc.houseArea) + ' m² · 1 m² ≈ ' + HovliCalc.fmtShortMoney(calc.perM2) : '';
    $('catMinis').innerHTML = calc.categories.map(function (c) {
      return '<div class="cat-mini' + (c.enabled ? '' : ' off') + '"><span>' + catIcon(c.key) + ' ' + CAT_SHORT[c.key] + '</span><b>' + HovliCalc.fmtShortMoney(c.total) + '</b></div>';
    }).join('');

    var openCats = qsa('#catList details[open]').map(function (d) { return d.getAttribute('data-k'); });
    if (!$('catList').children.length) openCats = ['korobka'];
    $('catList').innerHTML = calc.categories.map(function (c) {
      var rows = c.items.map(function (x) {
        var qty = x.unit === 'komplekt' && x.qty === 1 ? '' : num(x.qty) + ' ' + x.unit + ' × ' + num(x.price);
        return '<tr><td>' + esc(x.name) + (qty ? '<small>' + qty + '</small>' : '') + '</td><td>' + num(x.sum) + '</td></tr>';
      }).join('') || '<tr><td colspan="2" class="text-slate-400">Bu bo‘lim uchun ish yo‘q</td></tr>';
      return '<details class="bld cat-block" data-k="' + c.key + '"' + (openCats.indexOf(c.key) >= 0 ? ' open' : '') + '><summary><span>' + catIcon(c.key) + ' ' + esc(c.name) + '</span><span class="cost' + (c.enabled ? '' : ' off') + '">' + HovliCalc.fmtShortMoney(c.total) + '</span></summary>' +
        '<table class="svc-table">' + rows + '<tr><td><b>Jami</b></td><td><b>' + num(c.total) + '</b></td></tr></table></details>';
    }).join('');

    // Binolar bo'yicha (korobka materiallari)
    var openKeys = qsa('#perBuilding details[open]').map(function (d) { return d.getAttribute('data-k'); });
    $('perBuilding').innerHTML = calc.buildings.map(function (b) {
      var rows = HovliCalc.MATERIALS.filter(function (m) { return b.items[m.key]; }).map(function (m) {
        var q = b.items[m.key];
        return '<tr><td>' + esc(m.name) + '</td><td>' + num(q) + ' ' + m.unit + '</td><td>' + money(q * (state.prices[m.key] || 0)) + '</td></tr>';
      }).join('');
      var info = b.info && b.info.area ? ' <span class="text-[11px] text-slate-500 font-semibold">(' + fmtM(b.info.area) + ' m²)</span>' : (b.info && b.info.length ? ' <span class="text-[11px] text-slate-500 font-semibold">(' + fmtM(b.info.length) + ' m)</span>' : '');
      return '<details class="bld" data-k="' + b.key + '"' + (openKeys.indexOf(b.key) >= 0 ? ' open' : '') + '><summary><span>' + esc(b.name) + info + '</span><span class="cost">' + HovliCalc.fmtShortMoney(b.cost) + '</span></summary><table>' + rows + '</table></details>';
    }).join('');

    // Umumiy materiallar jadvali
    var tbody = $('matTable').querySelector('tbody');
    tbody.innerHTML = HovliCalc.MATERIALS.filter(function (m) { return calc.totals[m.key]; }).map(function (m) {
      var q = calc.totals[m.key];
      return '<tr><td>' + esc(m.name) + '</td><td>' + num(q) + ' ' + m.unit + '</td><td>' + num(state.prices[m.key]) + '</td><td>' + num(q * state.prices[m.key]) + '</td></tr>';
    }).join('');
    $('matTable').querySelector('tfoot').innerHTML =
      '<tr><td colspan="2">Materiallar jami</td><td class="pc"></td><td>' + num(calc.materialsCost) + '</td></tr>';
  }

  function buildPriceEditor() {
    var box = $('priceEditor');
    function row(key, name, unit) {
      return '<div class="price-row"><label for="pr_' + key + '">' + esc(name) + '<small>1 ' + unit + ' uchun</small></label>' +
        '<input id="pr_' + key + '" data-price="' + key + '" type="text" inputmode="numeric" value="' + num(state.prices[key]) + '"></div>';
    }
    var html = '<div class="price-group">🧱 Qurilish materiallari</div>' + HovliCalc.MATERIALS.map(function (m) { return row(m.key, m.name, m.unit); }).join('');
    [['finish', '🎨 Pardozlash (material + ish)'], ['comm', '🔌 Kommunikatsiya (material + ish)'], ['yard', '🌳 Hovli obodonlashtirish']].forEach(function (g) {
      html += '<div class="price-group">' + g[1] + '</div>' + HovliCalc.SERVICES.filter(function (sv) { return sv.cat === g[0]; }).map(function (sv) { return row(sv.key, sv.name, sv.unit); }).join('');
    });
    box.innerHTML = html;
    qsa('[data-price]', box).forEach(function (inp) {
      inp.addEventListener('focus', function () { inp.value = String(state.prices[inp.getAttribute('data-price')]); setTimeout(function () { inp.select(); }, 0); });
      inp.addEventListener('input', function () {
        var v = Number(inp.value.replace(/[^\d]/g, ''));
        if (!isFinite(v)) return;
        state.prices[inp.getAttribute('data-price')] = v;
        update('prices');
      });
      inp.addEventListener('blur', function () { inp.value = num(state.prices[inp.getAttribute('data-price')]); });
    });
    $('laborPct').value = state.percents.labor;
    $('extraPct').value = state.percents.extra;
  }

  /* ------------------------------------------------------------------
     6. SVG CHIZMALAR (2D)
  ------------------------------------------------------------------ */
  var COLORS = {
    house: '#f3d9c2', houseStroke: '#a8471f', ayvon: '#f8eadb',
    kitchen: '#fbe3a8', barn: '#d9d3c4', ombor: '#cfd6dc', garage: '#d6e4ee',
    bath: '#cde8f0', garden: '#d4ecc4', ishkom: '#a9d48e', tree: '#5f9a3e',
    yard: '#f6efe0', street: '#6b6e73', fence: '#7a6a55', paver: '#e3dccd'
  };

  function sitePlanSVG(L) {
    var pad = 3.2, streetH = 7.5;
    var W = L.W, D = L.D;
    var vbW = W + pad * 2, vbH = D + pad * 2 + streetH;
    var fs = Math.max(0.55, Math.min(W, D) / 26);
    function X(x) { return r1((x + W / 2 + pad) * 100) / 100; }
    function Y(z) { return r1((z + D / 2 + pad) * 100) / 100; }
    var o = [];
    var px = Math.round(vbW * 22), py = Math.round(vbH * 22);
    o.push('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + vbW + ' ' + vbH + '" width="' + px + '" height="' + py + '" font-family="Manrope, Arial, sans-serif">');
    o.push('<defs><pattern id="hatch" width="0.6" height="0.6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="0.6" stroke="#6aa54b" stroke-width="0.12"/></pattern></defs>');
    o.push('<rect x="0" y="0" width="' + vbW + '" height="' + vbH + '" fill="#fffdf8"/>');
    // ko'cha
    var sy = Y(D / 2) + 1.2;
    o.push('<rect x="0" y="' + sy + '" width="' + vbW + '" height="' + (streetH - 1.6) + '" fill="' + COLORS.street + '"/>');
    o.push('<line x1="0" y1="' + (sy + (streetH - 1.6) / 2) + '" x2="' + vbW + '" y2="' + (sy + (streetH - 1.6) / 2) + '" stroke="#fff" stroke-width="0.12" stroke-dasharray="1.2 1"/>');
    o.push('<text x="' + (vbW / 2) + '" y="' + (sy + (streetH - 1.6) / 2 - 0.5) + '" fill="#fff" font-size="' + (fs * 1.1) + '" font-weight="800" text-anchor="middle" letter-spacing="0.08">KO‘CHA</text>');
    o.push('<rect x="0" y="' + (Y(D / 2) + 0.3) + '" width="' + vbW + '" height="0.5" fill="#7fb3d1"/>');
    // hovli maydoni
    o.push('<rect x="' + X(-W / 2) + '" y="' + Y(-D / 2) + '" width="' + W + '" height="' + D + '" fill="' + COLORS.yard + '"/>');
    // yo'lak
    var h = L.items.house, g = L.gate;
    var zBot = h ? (h.rot ? h.fz1 - 1.6 : h.ayvonZ0 - 1.2) : D / 2 - 6;
    o.push('<rect x="' + X(g.x - (g.w + 0.6) / 2) + '" y="' + Y(zBot) + '" width="' + (g.w + 0.6) + '" height="' + (D / 2 - zBot) + '" fill="' + COLORS.paver + '"/>');
    if (h && h.rot) {
      o.push('<rect x="' + X(h.ax1) + '" y="' + Y(h.az0) + '" width="1.6" height="' + r1((h.az1 - h.az0) * 100) / 100 + '" fill="' + COLORS.paver + '"/>');
      if (g.x > h.ax1) o.push('<rect x="' + X(h.ax1) + '" y="' + Y(zBot) + '" width="' + r1((g.x - h.ax1) * 100) / 100 + '" height="1.6" fill="' + COLORS.paver + '"/>');
    } else if (h) {
      var x0 = Math.min(h.x - h.w / 2, g.x - (g.w + 0.6) / 2), x1 = Math.max(h.x + h.w / 2, g.x + (g.w + 0.6) / 2);
      o.push('<rect x="' + X(x0) + '" y="' + Y(h.ayvonZ0 - 1.6) + '" width="' + (x1 - x0) + '" height="1.6" fill="' + COLORS.paver + '"/>');
    }
    function rect(x0, z0, x1, z1, fill, stroke, label, sub, dash, spot) {
      o.push('<rect x="' + X(x0) + '" y="' + Y(z0) + '" width="' + r1((x1 - x0) * 100) / 100 + '" height="' + r1((z1 - z0) * 100) / 100 + '" fill="' + fill + '" stroke="' + (stroke || '#6b5b45') + '" stroke-width="0.12"' + (dash ? ' stroke-dasharray="0.4 0.25"' : '') + (spot ? ' data-plan-spot="' + spot + '"' : '') + ' rx="0.15"/>');
      if (label) {
        var cx = X((x0 + x1) / 2), cy = Y((z0 + z1) / 2);
        var maxFs = Math.min(fs, (x1 - x0) / (label.length * 0.55));
        var f = Math.max(0.32, maxFs);
        o.push('<text x="' + cx + '" y="' + (cy + (sub ? -f * 0.15 : f * 0.35)) + '" font-size="' + f + '" font-weight="800" text-anchor="middle" fill="#2b2b2b">' + esc(label) + '</text>');
        if (sub) o.push('<text x="' + cx + '" y="' + (cy + f * 0.95) + '" font-size="' + (f * 0.8) + '" font-weight="600" text-anchor="middle" fill="#555">' + esc(sub) + '</text>');
      }
    }
    var it = L.items;
    if (it.garden) {
      var gd = it.garden;
      if (gd.z1 - gd.z0 > 0.2) rect(gd.x0, gd.z0, gd.x1, gd.z1, COLORS.garden, '#9cc987', null, null, true);
      if (gd.ishkom) {
        rect(gd.ishkom.x0, gd.ishkom.z0, gd.ishkom.x1, gd.ishkom.z1, 'url(#hatch)', '#5f9a3e', 'Ishkom', fmtM(gd.ishkom.x1 - gd.ishkom.x0) + '×' + fmtM(gd.ishkom.z1 - gd.ishkom.z0));
      }
      gd.trees.forEach(function (t) {
        o.push('<circle cx="' + X(t[0]) + '" cy="' + Y(t[1]) + '" r="1.0" fill="' + COLORS.tree + '" fill-opacity="0.75" stroke="#3f6e27" stroke-width="0.08"/>');
      });
    }
    if (h) {
      rect(h.ax0, h.az0, h.ax1, h.az1, COLORS.ayvon, '#b98d5e', 'Ayvon', null, true);
      rect(h.fx0, h.fz0, h.fx1, h.fz1, COLORS.house, COLORS.houseStroke, 'Asosiy uy' + (h.floorsCount === 2 ? ' (2 qavat)' : ''), h.rot ? fmtM(h.d) + ' × ' + fmtM(h.w) + ' m' : fmtM(h.w) + ' × ' + fmtM(h.d) + ' m');
    }
    if (it.kitchen) rect(it.kitchen.x0, it.kitchen.z0, it.kitchen.x1, it.kitchen.z1, COLORS.kitchen, '#b58a2c', 'Oshxona+Tandir', fmtM(it.kitchen.w) + '×' + fmtM(it.kitchen.d), false, 'kitchen');
    if (it.bath) rect(it.bath.x0, it.bath.z0, it.bath.x1, it.bath.z1, COLORS.bath, '#4f8fb3', demoMode ? 'Hammom/WC' : 'Hammom', null, false, 'bath');
    if (it.barn) {
      rect(it.barn.x0, it.barn.z0, it.barn.x1, it.barn.z1, COLORS.barn, '#7a6a55', 'Molxona', fmtM(it.barn.w) + '×' + fmtM(it.barn.d), false, 'barn');
      rect(it.barn.omborX0 + 0.05, it.barn.z0, it.barn.omborX1, it.barn.z0 + it.barn.d * 0.85, COLORS.ombor, '#6b7c8a', 'Ombor', null);
    }
    if (it.garage) rect(it.garage.x0, it.garage.z0, it.garage.x1, it.garage.z1, COLORS.garage, '#55595e', it.garage.closed ? 'Yopiq garaj' : 'Naves', fmtM(it.garage.w) + '×' + fmtM(it.garage.d), !it.garage.closed);
    // zabor (darvoza bo'shlig'i bilan)
    var fw = 0.25;
    var gx0 = g.x - g.w / 2, gx1 = g.x + g.w / 2, kx0 = g.kalitkaX - g.kalitkaW / 2, kx1 = g.kalitkaX + g.kalitkaW / 2;
    o.push('<path d="M' + X(-W / 2) + ' ' + Y(D / 2) + ' L' + X(-W / 2) + ' ' + Y(-D / 2) + ' L' + X(W / 2) + ' ' + Y(-D / 2) + ' L' + X(W / 2) + ' ' + Y(D / 2) + '" fill="none" stroke="' + COLORS.fence + '" stroke-width="' + fw + '"/>');
    var segs = [[-W / 2, kx0], [kx1, gx0], [gx1, W / 2]];
    segs.forEach(function (s2) {
      if (s2[1] - s2[0] > 0.05) o.push('<line x1="' + X(s2[0]) + '" y1="' + Y(D / 2) + '" x2="' + X(s2[1]) + '" y2="' + Y(D / 2) + '" stroke="' + COLORS.fence + '" stroke-width="' + fw + '"/>');
    });
    // darvoza belgisi
    o.push('<path d="M' + X(gx0) + ' ' + Y(D / 2) + ' A ' + (g.w / 2) + ' ' + (g.w / 2) + ' 0 0 1 ' + X(g.x) + ' ' + Y(D / 2 - g.w / 2) + '" fill="none" stroke="#2c4a3e" stroke-width="0.08"/>');
    o.push('<path d="M' + X(gx1) + ' ' + Y(D / 2) + ' A ' + (g.w / 2) + ' ' + (g.w / 2) + ' 0 0 0 ' + X(g.x) + ' ' + Y(D / 2 - g.w / 2) + '" fill="none" stroke="#2c4a3e" stroke-width="0.08"/>');
    o.push('<text x="' + X(g.x) + '" y="' + (Y(D / 2) + fs * 1.15) + '" font-size="' + (fs * 0.75) + '" font-weight="800" text-anchor="middle" fill="#2c4a3e">DARVOZA</text>');
    // o'lcham chiziqlari
    var dy = Y(-D / 2) - 1.6;
    o.push('<line x1="' + X(-W / 2) + '" y1="' + dy + '" x2="' + X(W / 2) + '" y2="' + dy + '" stroke="#a8471f" stroke-width="0.07" marker-start="url(#a)"/>');
    o.push('<line x1="' + X(-W / 2) + '" y1="' + (dy - 0.5) + '" x2="' + X(-W / 2) + '" y2="' + (dy + 0.9) + '" stroke="#a8471f" stroke-width="0.07"/>');
    o.push('<line x1="' + X(W / 2) + '" y1="' + (dy - 0.5) + '" x2="' + X(W / 2) + '" y2="' + (dy + 0.9) + '" stroke="#a8471f" stroke-width="0.07"/>');
    o.push('<text x="' + X(0) + '" y="' + (dy - 0.35) + '" font-size="' + fs + '" font-weight="800" text-anchor="middle" fill="#a8471f">' + fmtM(W) + ' m</text>');
    var dx = X(-W / 2) - 1.6;
    o.push('<line x1="' + dx + '" y1="' + Y(-D / 2) + '" x2="' + dx + '" y2="' + Y(D / 2) + '" stroke="#a8471f" stroke-width="0.07"/>');
    o.push('<line x1="' + (dx - 0.5) + '" y1="' + Y(-D / 2) + '" x2="' + (dx + 0.9) + '" y2="' + Y(-D / 2) + '" stroke="#a8471f" stroke-width="0.07"/>');
    o.push('<line x1="' + (dx - 0.5) + '" y1="' + Y(D / 2) + '" x2="' + (dx + 0.9) + '" y2="' + Y(D / 2) + '" stroke="#a8471f" stroke-width="0.07"/>');
    o.push('<text x="' + (dx - 0.35) + '" y="' + Y(0) + '" font-size="' + fs + '" font-weight="800" text-anchor="middle" fill="#a8471f" transform="rotate(-90 ' + (dx - 0.35) + ' ' + Y(0) + ')">' + fmtM(D) + ' m</text>');
    // sarlavha
    o.push('<text x="' + (vbW - 0.6) + '" y="' + (Y(-D / 2) - 0.5) + '" font-size="' + (fs * 0.75) + '" font-weight="700" text-anchor="end" fill="#64748b">' + fmtM(L.sotix) + ' sotix · ' + num(W * D) + ' m²</text>');
    o.push('</svg>');
    return o.join('');
  }

  function housePlanSVG(L, floorIndex) {
    var h = L.items.house;
    if (!h) return '';
    var fl = h.rooms.floors[floorIndex];
    if (!fl) return '';
    var w = h.w, d = h.d, ay = h.ayvon;
    var OT = HovliLayout.OUTER_T, IT = HovliLayout.INNER_T;
    var pad = 2.2;
    var vbW = w + pad * 2, vbH = d + ay + pad * 2 + 0.6;
    var oy = pad + ay + 0.6;   // uy boshlanadigan y (tepada ayvon)
    function X(x) { return Math.round((x + w / 2 + pad) * 1000) / 1000; }
    function Y(z) { return Math.round((z + d / 2 + oy) * 1000) / 1000; }
    var o = [];
    o.push('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + vbW + ' ' + vbH + '" width="' + Math.round(vbW * 60) + '" height="' + Math.round(vbH * 60) + '" font-family="Manrope, Arial, sans-serif">');
    o.push('<rect x="0" y="0" width="' + vbW + '" height="' + vbH + '" fill="#fffdf8"/>');
    // sarlavha
    o.push('<text x="' + (vbW / 2) + '" y="0.75" font-size="0.48" font-weight="800" text-anchor="middle" fill="#0e3e34">' + (h.floorsCount === 2 ? (floorIndex + 1) + '-qavat rejasi' : 'Uy rejasi (1 qavat)') + '</text>');
    // P/G shakl: old qanotlar
    var WA = h.rooms.wingA || 0;
    var wingsO = (h.rooms.wings || []).map(function (wg) {
      return wg.side < 0 ? { side: -1, ox0: -w / 2, ox1: wg.x1 + OT / 2 } : { side: 1, ox0: wg.x0 - OT / 2, ox1: w / 2 };
    });
    var ayX0 = -w / 2, ayX1 = w / 2;
    wingsO.forEach(function (q) { if (q.side < 0) ayX0 = q.ox1; else ayX1 = q.ox0; });
    var ayW = ayX1 - ayX0, ayC = (ayX0 + ayX1) / 2;
    // ayvon / terrasa
    o.push('<rect x="' + X(ayX0) + '" y="' + Y(-d / 2 - ay) + '" width="' + ayW + '" height="' + ay + '" fill="#f8eadb" stroke="#b98d5e" stroke-width="0.05" stroke-dasharray="0.25 0.15"/>');
    o.push('<text x="' + X(ayC) + '" y="' + (Y(-d / 2 - ay / 2) + 0.15) + '" font-size="' + (ayW < 8 ? 0.3 : 0.4) + '" font-weight="700" text-anchor="middle" fill="#8a5a2b">' + (floorIndex === 0 ? (ayW < 8 ? 'AYVON' : 'AYVON (milliy ustunli terrasa)') : 'TERRASA (balkon)') + '</text>');
    wingsO.forEach(function (q) {
      o.push('<rect x="' + X(q.ox0) + '" y="' + Y(-d / 2 - WA) + '" width="' + Math.round((q.ox1 - q.ox0) * 1000) / 1000 + '" height="' + (WA + OT) + '" fill="#3d3a36"/>');
    });
    if (floorIndex === 0) {
      var n = Math.max(3, Math.round(ayW / 2.6) + 1);
      for (var i = 0; i < n; i++) {
        var cx = ayX0 + 0.25 + (ayW - 0.5) * i / (n - 1);
        o.push('<circle cx="' + X(cx) + '" cy="' + Y(-d / 2 - ay + 0.2) + '" r="0.14" fill="#8a5a2b"/>');
      }
    }
    // tashqi devor (to'q) + ichki maydon
    o.push('<rect x="' + X(-w / 2) + '" y="' + Y(-d / 2) + '" width="' + w + '" height="' + d + '" fill="#3d3a36"/>');
    var roomFill = function (r) {
      if (/Sanuzel/.test(r.name)) return '#d6ecf3';
      if (/Oshxona/.test(r.name)) return '#fbe8c0';
      if (/Mehmonxona/.test(r.name)) return '#f6dccb';
      if (/Koridor|Dahliz|Zina/.test(r.name)) return '#eeeae2';
      return '#fdf3e4';
    };
    fl.rooms.forEach(function (r) {
      o.push('<rect x="' + X(r.x0) + '" y="' + Y(r.z0) + '" width="' + Math.round((r.x1 - r.x0) * 1000) / 1000 + '" height="' + Math.round((r.z1 - r.z0) * 1000) / 1000 + '" fill="' + roomFill(r) + '"/>');
      if (r.stairs) {
        var steps = 9, sw = (r.x1 - r.x0) * 0.45;
        for (var s = 0; s <= steps; s++) {
          var zz = r.z0 + 0.2 + ((r.z1 - r.z0) - 0.4) * s / steps;
          o.push('<line x1="' + X(r.x0 + 0.15) + '" y1="' + Y(zz) + '" x2="' + X(r.x0 + 0.15 + sw) + '" y2="' + Y(zz) + '" stroke="#9a8f80" stroke-width="0.04"/>');
        }
      }
    });
    // ichki devorlar (eshik bo'shliqlari bilan)
    fl.walls.forEach(function (wl) {
      var horiz = Math.abs(wl.z1 - wl.z0) < 1e-6;
      var a0 = horiz ? Math.min(wl.x0, wl.x1) : Math.min(wl.z0, wl.z1);
      var a1 = horiz ? Math.max(wl.x0, wl.x1) : Math.max(wl.z0, wl.z1);
      var cur = a0, segs = [];
      wl.gaps.slice().sort(function (p, q) { return p.c - q.c; }).forEach(function (gp) {
        if (gp.c - gp.w / 2 > cur) segs.push([cur, gp.c - gp.w / 2]);
        cur = Math.max(cur, gp.c + gp.w / 2);
      });
      if (cur < a1) segs.push([cur, a1]);
      segs.forEach(function (sg) {
        if (horiz) o.push('<rect x="' + X(sg[0]) + '" y="' + (Y(wl.z0) - IT / 2) + '" width="' + Math.round((sg[1] - sg[0]) * 1000) / 1000 + '" height="' + IT + '" fill="#3d3a36"/>');
        else o.push('<rect x="' + (X(wl.x0) - IT / 2) + '" y="' + Y(sg[0]) + '" width="' + IT + '" height="' + Math.round((sg[1] - sg[0]) * 1000) / 1000 + '" fill="#3d3a36"/>');
      });
      // eshik yoylari
      if (horiz) {
        wl.gaps.forEach(function (gp) {
          if (gp.w > 1.0) return;
          var gx0 = gp.c - gp.w / 2;
          var yy = Y(wl.z0);
          o.push('<path d="M' + X(gx0) + ' ' + yy + ' L' + X(gx0) + ' ' + (yy - gp.w) + ' A ' + gp.w + ' ' + gp.w + ' 0 0 1 ' + X(gx0 + gp.w) + ' ' + yy + '" fill="none" stroke="#8a7a66" stroke-width="0.03"/>');
        });
      }
    });
    // milliy uy: ayvonga ochiladigan eshiklar va ikki yonidagi derazalar
    fl.rooms.forEach(function (r) {
      if (!r.door) return;
      var cx = (r.x0 + r.x1) / 2, rw = r.x1 - r.x0;
      o.push('<rect x="' + X(cx - 0.55) + '" y="' + Y(-d / 2) + '" width="1.1" height="' + OT + '" fill="#fdf3e4"/>');
      o.push('<path d="M' + X(cx - 0.5) + ' ' + Y(-d / 2 + OT) + ' L' + X(cx - 0.5) + ' ' + Y(-d / 2 + OT + 1.0) + ' A 1 1 0 0 0 ' + X(cx + 0.5) + ' ' + Y(-d / 2 + OT) + '" fill="none" stroke="#a8471f" stroke-width="0.04"/>');
      if (rw >= 3.0) [0.2, 0.8].forEach(function (fx) {
        var ww = Math.min(1.0, rw * 0.26), wx = r.x0 + rw * fx;
        o.push('<rect x="' + X(wx - ww / 2) + '" y="' + Y(-d / 2) + '" width="' + ww + '" height="' + OT + '" fill="#bfe1f3" stroke="#4f8fb3" stroke-width="0.03"/>');
      });
    });
    // derazalar
    fl.rooms.forEach(function (r) {
      if (!r.win || r.entry || r.door || (floorIndex === 1 && r.terrace)) return;
      var wW = r.small ? 0.7 : (r.stairs ? 0.8 : 1.3);
      if (r.wing) {
        // qanot xonasi: eshik ayvon tomondagi yon devorda
        var dxw = r.wingSide < 0 ? r.x1 - OT / 2 : r.x0 - OT / 2;
        if (WA > 1.6) o.push('<rect x="' + X(dxw) + '" y="' + Y(-d / 2 - WA / 2 - 0.5 + OT / 2) + '" width="' + OT + '" height="1" fill="#fdf3e4" stroke="#a8471f" stroke-width="0.03"/>');
      }
      for (var k = 0; k < r.win; k++) {
        var cx = r.x0 + (r.x1 - r.x0) * (k + 1) / (r.win + 1);
        var zw = r.side === 'street' ? d / 2 - OT : (r.wing ? -d / 2 - WA : -d / 2);
        o.push('<rect x="' + X(cx - wW / 2) + '" y="' + Y(zw) + '" width="' + wW + '" height="' + OT + '" fill="#bfe1f3" stroke="#4f8fb3" stroke-width="0.03"/>');
        o.push('<line x1="' + X(cx - wW / 2) + '" y1="' + (Y(zw) + OT / 2) + '" x2="' + X(cx + wW / 2) + '" y2="' + (Y(zw) + OT / 2) + '" stroke="#4f8fb3" stroke-width="0.03"/>');
      }
    });
    // yon derazalar
    var streetRooms = fl.rooms.filter(function (r) { return r.row === 'street'; });
    [streetRooms[0], streetRooms[streetRooms.length - 1]].forEach(function (r, idx) {
      if (!r || r.small || r.stairs) return;
      var xw = idx === 0 ? -w / 2 : w / 2 - OT;
      var zc = (r.z0 + r.z1) / 2;
      o.push('<rect x="' + X(xw) + '" y="' + Y(zc - 0.6) + '" width="' + OT + '" height="1.2" fill="#bfe1f3" stroke="#4f8fb3" stroke-width="0.03"/>');
    });
    // kirish eshigi
    fl.rooms.forEach(function (r) {
      if (!(r.entry || (floorIndex === 1 && r.terrace))) return;
      var cx = (r.x0 + r.x1) / 2;
      o.push('<rect x="' + X(cx - 0.55) + '" y="' + Y(-d / 2) + '" width="1.1" height="' + OT + '" fill="#fdf3e4"/>');
      o.push('<path d="M' + X(cx - 0.55) + ' ' + Y(-d / 2 + OT) + ' L' + X(cx - 0.55) + ' ' + Y(-d / 2 + OT + 1.0) + ' A 1 1 0 0 0 ' + X(cx + 0.45) + ' ' + Y(-d / 2 + OT) + '" fill="none" stroke="#a8471f" stroke-width="0.04"/>');
    });
    // xona yozuvlari
    fl.rooms.forEach(function (r) {
      var cx = X((r.x0 + r.x1) / 2), cy = Y((r.z0 + r.z1) / 2);
      var rw = r.x1 - r.x0;
      var f = Math.max(0.22, Math.min(0.42, rw / (r.name.length * 0.62)));
      if (r.corridor) {
        o.push('<text x="' + cx + '" y="' + (cy + f * 0.35) + '" font-size="' + f + '" font-weight="700" text-anchor="middle" fill="#6b625a">Koridor · ' + fmtM(r.netW) + '×' + fmtM(r.netD) + ' m</text>');
        return;
      }
      o.push('<text x="' + cx + '" y="' + (cy - f * 0.3) + '" font-size="' + f + '" font-weight="800" text-anchor="middle" fill="#1e293b">' + esc(r.name) + '</text>');
      o.push('<text x="' + cx + '" y="' + (cy + f * 0.75) + '" font-size="' + (f * 0.82) + '" font-weight="600" text-anchor="middle" fill="#475569">' + fmtM(r.netW) + ' × ' + fmtM(r.netD) + ' m</text>');
      o.push('<text x="' + cx + '" y="' + (cy + f * 1.65) + '" font-size="' + (f * 0.78) + '" font-weight="700" text-anchor="middle" fill="#a8471f">' + fmtM(r.area) + ' m²</text>');
    });
    // umumiy o'lchamlar
    var by = Y(d / 2) + 0.9;
    o.push('<line x1="' + X(-w / 2) + '" y1="' + by + '" x2="' + X(w / 2) + '" y2="' + by + '" stroke="#a8471f" stroke-width="0.04"/>');
    o.push('<line x1="' + X(-w / 2) + '" y1="' + (by - 0.3) + '" x2="' + X(-w / 2) + '" y2="' + (by + 0.3) + '" stroke="#a8471f" stroke-width="0.04"/>');
    o.push('<line x1="' + X(w / 2) + '" y1="' + (by - 0.3) + '" x2="' + X(w / 2) + '" y2="' + (by + 0.3) + '" stroke="#a8471f" stroke-width="0.04"/>');
    o.push('<text x="' + X(0) + '" y="' + (by + 0.62) + '" font-size="0.42" font-weight="800" text-anchor="middle" fill="#a8471f">' + fmtM(w) + ' m</text>');
    var bx = X(w / 2) + 0.9;
    o.push('<line x1="' + bx + '" y1="' + Y(-d / 2) + '" x2="' + bx + '" y2="' + Y(d / 2) + '" stroke="#a8471f" stroke-width="0.04"/>');
    o.push('<line x1="' + (bx - 0.3) + '" y1="' + Y(-d / 2) + '" x2="' + (bx + 0.3) + '" y2="' + Y(-d / 2) + '" stroke="#a8471f" stroke-width="0.04"/>');
    o.push('<line x1="' + (bx - 0.3) + '" y1="' + Y(d / 2) + '" x2="' + (bx + 0.3) + '" y2="' + Y(d / 2) + '" stroke="#a8471f" stroke-width="0.04"/>');
    o.push('<text x="' + (bx + 0.55) + '" y="' + Y(0) + '" font-size="0.42" font-weight="800" text-anchor="middle" fill="#a8471f" transform="rotate(90 ' + (bx + 0.55) + ' ' + Y(0) + ')">' + fmtM(d) + ' m</text>');
    o.push('<text x="' + X(0) + '" y="' + (vbH - 0.15) + '" font-size="0.3" font-weight="700" text-anchor="middle" fill="#64748b">' + (h.rot ? '↓ Yon (qo‘shni) devor tomoni · ayvon hovliga qaragan' : '↓ Ko‘cha tomoni') + '</text>');
    o.push('</svg>');
    return o.join('');
  }

  function renderSitePlan() { $('sitePlan').innerHTML = sitePlanSVG(layout); }

  function wallMaterialName() {
    return { pishgan: 'Pishgan g‘isht', loy: 'Loy (xom) g‘isht', blok: 'Shlakoblok' }[state.wallMat];
  }
  function planWallNote() {
    return 'Smetada tanlangan devor materiali: ' + wallMaterialName() +
      '. Xona o‘lchamlari taxminiy, devor qalinligi bu chizmada belgilanmagan.';
  }
  function renderPlanPanel() {
    var h = layout.items.house;
    if (!h) { $('planPanel').classList.add('hidden'); return; }
    var fi = Math.min(state.planFloor, h.floorsCount) - 1;
    $('planSvg').innerHTML = housePlanSVG(layout, fi);
    $('planWallNote').textContent = planWallNote();
    var fl = h.rooms.floors[fi];
    var living = fl.rooms.filter(function (r) { return !r.corridor; }).reduce(function (s, r) { return s + r.area; }, 0);
    $('planMeta').textContent = (h.floorsCount === 2 ? (fi + 1) + '-qavat · ' : '') + fmtM(h.w) + '×' + fmtM(h.d) + ' m · ' + fmtM(living) + ' m²';
  }

  /* ------------------------------------------------------------------
     7. Planirovka rejimi
  ------------------------------------------------------------------ */
  function setPlanMode(on) {
    if (on && walk) exitWalk(true);
    if (on && !layout.items.house) {
      toast('Avval “Asosiy yashash uyi”ni yoqing');
      haptic('warning');
      return;
    }
    planMode = on;
    planTarget = on ? 1 : 0;
    var btn = $('btnPlan');
    btn.classList.toggle('active', on);
    btn.querySelector('span:last-child').textContent = on ? 'Tashqi ko‘rinishga qaytish' : 'Ichki xonalar (Planirovka)';
    $('planPanel').classList.toggle('hidden', !on);
    $('btnPlanFallback').setAttribute('aria-expanded', String(on));
    $('btnPlanFallback').textContent = on ? '2D rejani yopish' : '📐 Uy xonalarining 2D rejasini ochish';
    var two = layout.items.house && layout.items.house.floorsCount === 2;
    $('floorSwitch').classList.toggle('hidden', !(on && two));
    if (on) {
      if (!two) state.planFloor = 1;
      syncFloorSwitch();
      renderPlanPanel();
      planView();
    } else {
      homeView(true);
    }
    updateBackButton();
    haptic('impact');
  }
  function syncFloorSwitch() {
    qsa('#floorSwitch button').forEach(function (b) {
      b.classList.toggle('active', Number(b.getAttribute('data-floor')) === state.planFloor);
    });
  }

  /* ------------------------------------------------------------------
     7b. Ichki 360° rejimi — xonalar ichida turib atrofga qarash
  ------------------------------------------------------------------ */
  var walk = null, walkLight = null;
  function walkRoomList() {
    var h = layout.items.house, out = [];
    if (!h) return out;
    h.rooms.floors.forEach(function (fl, fi) {
      fl.rooms.forEach(function (r, ri) {
        if (r.stairs || /Qozonxona/.test(r.name) || (r.corridor && (r.x1 - r.x0) * (r.z1 - r.z0) < 4)) return;
        out.push({ fi: fi, ri: ri, r: r, name: (h.floorsCount === 2 ? (fi + 1) + '-q · ' : '') + r.name });
      });
    });
    return out;
  }
  function walkIcon(n) {
    if (/Mehmon|Zal/.test(n)) return '🛋';
    if (/Oshxona/.test(n)) return '🍳';
    if (/Sanuzel|Hammom/.test(n)) return '🛁';
    if (/Dahliz|Koridor/.test(n)) return '🚪';
    if (/Kladovka|Garderob|Ombor/.test(n)) return '📦';
    if (/Kabinet/.test(n)) return '💻';
    if (/Qozonxona/.test(n)) return '🔥';
    return '🛏';
  }
  function enterWalk(fi, ri, silent) {
    if (!sceneReady) return;
    var h = layout.items.house;
    if (!h) { toast('Avval “Asosiy yashash uyi”ni yoqing'); haptic('warning'); return; }
    var list = walkRoomList();
    if (!list.length) return;
    var pick = null;
    list.forEach(function (e) { if (e.fi === fi && e.ri === ri) pick = e; });
    if (!pick) {
      // birinchi marta: mehmonxonadan boshlaymiz
      list.forEach(function (e) { if (!pick && e.fi === (fi || 0) && /Mehmon|Zal/.test(e.r.name)) pick = e; });
      pick = pick || list[0];
    }
    if (tour) stopTour(false);
    if (planMode) {
      planMode = false; $('btnPlan').classList.remove('active');
      $('btnPlan').querySelector('span:last-child').textContent = 'Ichki xonalar (Planirovka)';
      $('planPanel').classList.add('hidden'); $('floorSwitch').classList.add('hidden');
    }
    planT = planTarget = 0;
    HovliModels.applyPlanMode(hovliGroup, 0, state.planFloor);
    walk = { fi: pick.fi, ri: pick.ri };
    HovliModels.applyWalkMode(hovliGroup, pick.fi + 1);
    var house = hovliGroup.userData.refs.house, fg = house.userData.floors[pick.fi];
    house.updateMatrixWorld(true);
    var r = pick.r, cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2;
    var dir = (fg.userData.views && fg.userData.views[pick.ri]) || [-1, 0];
    // asosiy devorga qarab, xonaning qarama-qarshi tomonida turamiz
    var ext = dir[0] ? (r.x1 - r.x0) / 2 : (r.z1 - r.z0) / 2;
    var back = ext > 1.3 ? ext * 0.45 : 0;
    var ex = cx - dir[0] * back, ez = cz - dir[1] * back;
    var eye = fg.localToWorld(new THREE.Vector3(ex, 1.55, ez));
    var look = fg.localToWorld(new THREE.Vector3(ex + dir[0] * 0.08, 1.535, ez + dir[1] * 0.08));
    camAnim = null;
    controls.enablePan = false; controls.enableZoom = false;
    controls.minDistance = 0.01; controls.maxDistance = 0.3;
    controls.minPolarAngle = Math.PI * 0.12; controls.maxPolarAngle = Math.PI * 0.88;
    controls.rotateSpeed = -0.45;
    camera.fov = 72; camera.near = 0.05; camera.updateProjectionMatrix();
    camera.position.copy(eye); controls.target.copy(look); controls.update();
    if (!walkLight) { walkLight = new THREE.PointLight(0xfff0d8, 1.0, 11, 1.2); scene.add(walkLight); }
    walkLight.visible = true;
    walkLight.position.copy(fg.localToWorld(new THREE.Vector3(cx, state.wallHeight - 0.5, cz)));
    $('viewer').classList.add('walking');
    $('btnWalk').classList.add('active');
    $('walkBar').classList.remove('hidden');
    renderWalkBar(list);
    updateLabelVisibility();
    updateBackButton();
    $('sceneHint').classList.add('hide');
    needsRender = true;
    if (!silent) { haptic('impact'); toast(walkIcon(r.name) + ' ' + pick.name + ' — barmoq bilan suring', 1500); }
  }
  function exitWalk(noHome) {
    if (!walk) return;
    walk = null;
    if (walkLight) walkLight.visible = false;
    if (hovliGroup) { HovliModels.applyWalkMode(hovliGroup, 0); HovliModels.applyPlanMode(hovliGroup, 0, state.planFloor); }
    controls.enablePan = true; controls.enableZoom = true;
    controls.minDistance = 5; controls.minPolarAngle = 0; controls.maxPolarAngle = Math.PI * 0.485;
    controls.rotateSpeed = 0.8;
    camera.fov = 45; camera.near = 0.3; camera.updateProjectionMatrix();
    updateSun();
    $('viewer').classList.remove('walking');
    $('btnWalk').classList.remove('active');
    $('walkBar').classList.add('hidden');
    updateLabelVisibility();
    updateBackButton();
    if (!noHome) {
      var h = layout.items.house;
      if (h) {
        // uydan chiqib, hovli tomondan qaraymiz
        var hp = new THREE.Vector3(h.x, 0, h.z);
        camera.position.set(h.x + 9, 7, h.z + 14);
        controls.target.copy(hp); controls.update();
      }
      homeView(true);
    }
    needsRender = true;
  }
  function renderWalkBar(list) {
    var box = $('walkRooms');
    box.innerHTML = list.map(function (e) {
      var on = walk && e.fi === walk.fi && e.ri === walk.ri;
      return '<button type="button" class="walk-chip' + (on ? ' active' : '') + '" data-wf="' + e.fi + '" data-wr="' + e.ri + '">' + walkIcon(e.r.name) + ' ' + esc(e.name) + '</button>';
    }).join('');
    qsa('#walkRooms .walk-chip').forEach(function (b) {
      b.addEventListener('click', function () { enterWalk(Number(b.getAttribute('data-wf')), Number(b.getAttribute('data-wr'))); });
    });
    var act = box.querySelector('.active');
    if (act && act.scrollIntoView) try { act.scrollIntoView({ block: 'nearest', inline: 'center' }); } catch (e) { /* */ }
    setActive('[data-oboy]', 'data-oboy', state.oboyTheme);
  }

  /* ------------------------------------------------------------------
     8. UI hodisalari
  ------------------------------------------------------------------ */
  function setActive(selector, attr, value) {
    qsa(selector).forEach(function (el) {
      el.classList.toggle('active', String(el.getAttribute(attr)) === String(value));
    });
  }

  function syncUI() {
    // sotix presetlari
    qsa('#sotixPresets .preset').forEach(function (b) {
      b.classList.toggle('active', Number(b.getAttribute('data-w')) === state.width && Number(b.getAttribute('data-d')) === state.depth);
    });
    if (document.activeElement !== $('widthInput')) $('widthInput').value = state.width;
    if (document.activeElement !== $('depthInput')) $('depthInput').value = state.depth;
    $('keepArea').checked = !!state.keepArea;
    // binolar
    qsa('[data-b]').forEach(function (inp) {
      var k = inp.getAttribute('data-b');
      inp.checked = !!state.buildings[k];
      var card = document.querySelector('[data-card="' + k + '"]');
      if (card) card.classList.toggle('on', !!state.buildings[k]);
    });
    $('houseOptions').classList.toggle('hidden', !state.buildings.house);
    $('bedroomsVal').textContent = state.bedrooms;
    var isM = state.houseType === 'milliy';
    $('milliyOptions').classList.toggle('hidden', !isM);
    $('genOptions').classList.toggle('hidden', isM);
    if (isM && !$('roomEditor').contains(document.activeElement)) renderRoomEditor();
    if (document.activeElement !== $('fndH')) $('fndH').value = state.foundation.h;
    if (document.activeElement !== $('fndW')) $('fndW').value = state.foundation.w;
    setActive('[data-fnd]', 'data-fnd', state.foundation.mat);
    setActive('[data-size]', 'data-size', state.sizeClass);
    qsa('[data-hopt]').forEach(function (inp) { inp.checked = !!state[inp.getAttribute('data-hopt')]; });
    qsa('[data-cat]').forEach(function (inp) { inp.checked = state.categories[inp.getAttribute('data-cat')] !== false; });
    if (layout && layout.items.house) {
      var hr = layout.items.house.rooms;
      $('houseAreaInfo').textContent = 'Uy: ' + fmtM(layout.items.house.w) + ' × ' + fmtM(layout.items.house.d) + ' m (devorlar bilan), umumiy ' + fmtM(layout.items.house.area) + ' m², ' + (hr.milliy ? hr.floors[0].rooms.length + ' xona' : hr.bedrooms + ' yotoqxona') + (layout.items.house.rot ? ' · hovlining yonida, ayvoni hovliga qaragan' : '') + (hr.squeezed ? ' · ⚠ yerga sig‘ishi uchun kichraytirildi' : '');
    } else $('houseAreaInfo').textContent = '';
    qsa('#catalog .proj-card, #ruralCatalog .proj-card').forEach(function (c) {
      c.classList.toggle('active', c.getAttribute('data-proj') === state.projectId && !presetModified(PRESET_BY_ID[state.projectId]));
    });
    $('barnOptions').classList.toggle('hidden', !state.buildings.barn);
    setActive('[data-house]', 'data-house', state.houseType);
    setActive('[data-barnmat]', 'data-barnmat', state.barnMaterial);
    setActive('[data-fencemat]', 'data-fencemat', state.fenceMaterial);
    setActive('[data-facade]', 'data-facade', state.facade);
    setActive('[data-roof]', 'data-roof', state.roof);
    setActive('[data-wallmat]', 'data-wallmat', state.wallMat);
    setActive('[data-ceil]', 'data-ceil', state.ceiling);
    setActive('[data-interior]', 'data-interior', state.interior);
    setActive('[data-oboy]', 'data-oboy', state.oboyTheme);
    setActive('[data-gatetype]', 'data-gatetype', state.gateType);
    setActive('[data-mshape]', 'data-mshape', state.milliyShape);
    setActive('[data-roofshape]', 'data-roofshape', state.roofShape);
    qsa('[data-h]').forEach(function (b) {
      b.classList.toggle('active', Number(b.getAttribute('data-h')) === state.wallHeight);
    });
    $('btnLabels').classList.toggle('off', !state.showLabels);
  }

  function setSize(w, d, opts) {
    w = clamp(r1(w * 2) / 2 || 8, 8, 100);
    d = clamp(Math.round(d * 10) / 10 || 8, 8, 150);
    var changed = w !== state.width || d !== state.depth;
    state.width = w;
    state.depth = d;
    if (opts && opts.debounce) { syncUI(); updateStructureDebounced(); }
    else update('structure');
    if (changed && !(opts && opts.keepCamera)) {
      setTimeout(function () { homeView(true); }, opts && opts.debounce ? 320 : 0);
    }
  }

  function applySotix(v) {
    v = Number(String(v).replace(',', '.'));
    if (!isFinite(v) || v < 1.5 || v > 100) {
      toast('Sotix 1,5 dan 100 gacha bo‘lishi kerak');
      $('sotixInput').classList.add('invalid');
      haptic('error');
      return;
    }
    $('sotixInput').classList.remove('invalid');
    var area = v * 100;
    var w = Math.max(8, Math.round(Math.sqrt(area / 1.5) * 2) / 2);
    var d = area / w;
    if (d < 8) { d = 8; w = area / 8; }
    if (d > 150) { d = 150; w = area / 150; }
    setSize(w, Math.round(d * 10) / 10);
    haptic();
    toast(fmtM(v) + ' sotix: ' + fmtM(state.width) + ' × ' + fmtM(state.depth) + ' m');
  }

  function renderRoomEditor() {
    var box = $('roomEditor');
    box.innerHTML = '<div class="room-row room-head"><span>Xona nomi</span><span>Eni, m</span><span>Chuq., m</span><span></span></div>' +
      state.milliyRooms.map(function (r, i) {
        return '<div class="room-row" data-i="' + i + '"><input type="text" maxlength="24" data-rf="name" value="' + esc(r.name) + '">' +
          '<input type="number" inputmode="decimal" step="0.1" min="2" max="9" data-rf="w" value="' + r.w + '">' +
          '<input type="number" inputmode="decimal" step="0.1" min="2.5" max="9" data-rf="d" value="' + r.d + '">' +
          '<button type="button" data-rdel="' + i + '" aria-label="O‘chirish">✕</button></div>';
      }).join('');
  }
  var roomStructDebounced = debounce(function () { update('structure'); }, 450);
  function bindRoomEditor() {
    var box = $('roomEditor');
    box.addEventListener('input', function (e) {
      var inp = e.target, row = inp.closest('.room-row');
      if (!row || !inp.getAttribute('data-rf')) return;
      var r = state.milliyRooms[Number(row.getAttribute('data-i'))], f = inp.getAttribute('data-rf');
      if (!r) return;
      if (f === 'name') r.name = inp.value.slice(0, 24) || 'Xona';
      else {
        var v = Number(String(inp.value).replace(',', '.'));
        if (!isFinite(v) || v <= 0) return;
        r[f] = clamp(v, f === 'w' ? 2 : 2.5, 9);
      }
      roomStructDebounced();
    });
    box.addEventListener('click', function (e) {
      var b = e.target.closest('[data-rdel]');
      if (!b) return;
      if (state.milliyRooms.length <= 1) { toast('Kamida 1 ta xona bo‘lishi kerak'); return; }
      state.milliyRooms.splice(Number(b.getAttribute('data-rdel')), 1);
      haptic(); renderRoomEditor(); update('structure');
    });
    $('addRoom').addEventListener('click', function () {
      if (state.milliyRooms.length >= 8) { toast('Ko‘pi bilan 8 ta xona'); return; }
      state.milliyRooms.push({ name: 'Xona ' + (state.milliyRooms.length + 1), w: 4, d: 5 });
      haptic(); renderRoomEditor(); update('structure');
    });
    function onFnd() {
      var h = Number(String($('fndH').value).replace(',', '.')), w = Number(String($('fndW').value).replace(',', '.'));
      if (isFinite(h) && h > 0) state.foundation.h = clamp(h, 0.4, 2.5);
      if (isFinite(w) && w > 0) state.foundation.w = clamp(w, 0.3, 1.2);
      update('prices');
    }
    $('fndH').addEventListener('change', onFnd);
    $('fndW').addEventListener('change', onFnd);
    qsa('[data-fnd]').forEach(function (b) {
      b.addEventListener('click', function () { state.foundation.mat = b.getAttribute('data-fnd'); haptic(); update('prices'); });
    });
  }

  function switchTab(name) {
    setActive('#tabs .tab', 'data-tab', name);
    qsa('.pane').forEach(function (p) { p.classList.toggle('active', p.getAttribute('data-pane') === name); });
    haptic();
  }

  /* ---------------- KATALOG ---------------- */
  function presetState(pr) {
    var st = clone(state);
    PRESET_FIELDS.forEach(function (f) { st[f] = pv(pr, f); });
    st.buildings = clone(pr.buildings);
    return st;
  }
  function renderCatalog() {
    function cardHTML(pr) {
      var st = presetState(pr);
      var L = HovliLayout.compute(st);
      st.categories = { korobka: true, finish: true, comm: true, yard: true };
      var c = HovliCalc.compute(L, st);
      var area = L.items.house ? L.items.house.area : 0;
      var tags = [pr.houseType === '2floor' ? '2 qavat' : '1 qavat', pr.bedrooms + ' yotoq', fmtM(area) + ' m²'];
      if (pr.buildings.pool) tags.push('basseyn');
      if (pr.buildings.barn) tags.push('molxona');
      if(pr.rural)tags.push('oshxona','garaj','darvoza');
      var thumb=pr.rural?'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(sitePlanSVG(L)):'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';
      return '<article class="proj-tile"><button type="button" class="proj-card" data-proj="' + pr.id + '">' +
        (pr.badge ? '<span class="proj-badge' + (pr.badge === 'Premium' ? ' prem' : '') + '">' + pr.badge + '</span>' : '') +
        '<img class="proj-thumb" alt="" loading="lazy" ' + (pr.rural?'':'data-thumb="' + pr.id + '" ') + 'src="'+esc(thumb)+'">' +
        '<div class="proj-body"><div class="proj-name">' + esc(pr.name) + '</div>' +
        '<div class="proj-meta">' + fmtM(pr.width * pr.depth / 100) + ' sotix (' + pr.width + '×' + pr.depth + ' m) · ' + esc(pr.desc) + '</div>' +
        '<div class="proj-tags">' + tags.map(function (t) { return '<span>' + t + '</span>'; }).join('') + '</div>' +
        '<div class="proj-price"><span>Korobka ≈ ' + HovliCalc.fmtShortMoney(c.categories[0].total) + '</span><span>Kalit topshirish ≈ ' + HovliCalc.fmtShortMoney(c.grand) + '</span></div></div></button>' +
        '<div class="proj-route-actions">'+(pr.rural?'<a class="proj-film" href="?kino='+pr.id+'&amp;view=plan" aria-label="'+esc(pr.name)+': 2D reja">2D reja</a>':'')+
        '<a class="proj-film" href="?kino=' + pr.id + '" aria-label="' + esc(pr.name) + ': kino sayri">▷ Kino sayri</a></div></article>';
    }
    $('catalog').innerHTML=PRESETS.filter(function(p){return !p.rural;}).map(cardHTML).join('');
    $('ruralCatalog').innerHTML=PRESETS.filter(function(p){return p.rural;}).map(cardHTML).join('');
    qsa('#catalog .proj-card, #ruralCatalog .proj-card').forEach(function (card) {
      card.addEventListener('click', function () { applyPreset(card.getAttribute('data-proj')); });
    });
  }
  function applyPreset(id) {
    var pr = PRESET_BY_ID[id];
    if (!pr) return;
    PRESET_FIELDS.forEach(function (f) { state[f] = pv(pr, f); });
    state.buildings = clone(pr.buildings);
    state.projectId = id;
    state.planFloor = 1;
    if (planMode) setPlanMode(false);
    update('structure');
    update('material');
    homeView(true);
    haptic('success');
    toast('🏡 «' + pr.name + '» yuklandi. Yer o‘lchamini o‘zgartirsangiz, loyiha moslashadi.', 3200);
    var v = document.querySelector('.viewer') || $('scene');
    if (v && v.scrollIntoView) v.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  function renderThumbnails() {
    if (!sceneReady || !window.THREE) return;
    var tr;
    try {
      tr = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    } catch (e) { return; }
    tr.setPixelRatio(1);
    tr.setSize(360, 270);
    tr.shadowMap.enabled = true;
    var ts = new THREE.Scene();
    ts.background = new THREE.Color(0xcfe6f2);
    ts.add(new THREE.HemisphereLight(0xeaf4ff, 0x8d7a5a, 0.7));
    ts.add(new THREE.AmbientLight(0xffffff, 0.12));
    var ls = new THREE.DirectionalLight(0xfff1d6, 0.95);
    ls.castShadow = true; ls.shadow.mapSize.set(1024, 1024); ls.shadow.bias = -0.0006;
    ts.add(ls); ts.add(ls.target);
    var cam = new THREE.PerspectiveCamera(40, 360 / 270, 0.5, 1500);
    var queue = PRESETS.slice();
    function next() {
      var pr = queue.shift();
      if (!pr) {
        HovliModels.applyFacade(M, state.facade); HovliModels.applyRoof(M, state.roof);
        needsRender = true;
        tr.dispose();
        return;
      }
      try {
        var st = presetState(pr);
        var L = HovliLayout.compute(st);
        HovliModels.applyFacade(M, pr.facade); HovliModels.applyRoof(M, pr.roof);
        var g = HovliModels.buildAll(M, L, st);
        g.traverse(function (o) { if (o.name === 'buildingLabels') o.visible = false; });
        ts.add(g);
        var span = Math.max(L.W, L.D);
        ls.position.set(span * 0.6, span * 1.1, span * 0.9);
        var sc = ls.shadow.camera; sc.left = sc.bottom = -span * 0.8; sc.right = sc.top = span * 0.8; sc.far = span * 4; sc.updateProjectionMatrix();
        var dist = span * 0.85 + 6;
        cam.position.set(L.W * 0.55, dist * 0.62, L.D / 2 + dist * 0.55);
        cam.lookAt(0, 0, L.D * 0.08);
        tr.render(ts, cam);
        var url = tr.domElement.toDataURL('image/jpeg', 0.82);
        ts.remove(g);
        disposeGroup(g);
        var img = document.querySelector('[data-thumb="' + pr.id + '"]');
        if (img) img.src = url;
      } catch (e) { console.warn('thumb', pr.id, e); }
      HovliModels.applyFacade(M, state.facade); HovliModels.applyRoof(M, state.roof);
      setTimeout(next, 30);
    }
    setTimeout(next, 50);
  }

  function showVillageSpot(key) {
    var it = layout.items[key], note = $('villageSpotNote');
    if (!it) { note.textContent = 'Bu bino hozirgi rejada yo‘q. Uni «Binolar» bo‘limida yoqish mumkin.'; return; }
    note.textContent = ({bath: 'Hammom-hojatxona darvozadan kirganda o‘ng tomonda.', kitchen: 'Tandirxona chap tomonda, yozgi oshxona bilan birga.', barn: 'Molxona hovlining orqa chap tomonida, ombor yonida.'})[key];
    qsa('[data-village-spot]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-village-spot') === key)); });
    var target;
    if (sceneReady) {
      if (tour) stopTour(false);
      if (walk) exitWalk(true);
      if (planMode) setPlanMode(false);
      autoRot=false; controls.autoRotate=false; $('btnRotate').classList.remove('active');
      state.showLabels=true; updateLabelVisibility(); syncUI(); needsRender=true;
      var x=(it.x0+it.x1)/2, z=(it.z0+it.z1)/2, span=Math.max(it.w,it.d,5.5);
      var V=THREE.Vector3;
      animateCamera(new V(x+span*0.58,span*1.56+3,z+span*1.3+5),new V(x,1.7,z),900);
      target=$('viewer');
    } else {
      switchTab('yer');
      qsa('#sitePlan [data-plan-spot]').forEach(function (el) { el.classList.toggle('village-highlight',el.getAttribute('data-plan-spot') === key); });
      target=$('sitePlan');
    }
    target.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
  }
  function showDistrict(index) {
    var notes=['Ko‘chaning narigi tomonida oziq-ovqat do‘koni va nonvoyxona bor.',
      'Do‘konlardan o‘ngda, to‘siq va yoritgichlari bor mini futbol maydoni.',
      'Ko‘cha chetidagi kuzatuv kamerasi faqat 3D model, yozib olmaydi.',
      'Mini-stadion yonidagi masjidda namoz zali va Ka’ba tasvirlari bor.'];
    $('mosqueArt').hidden=index!==3;
    $('districtNote').textContent=notes[index];
    var u=envGroup && envGroup.userData && envGroup.userData.mahalla;
    var at=u && u.userData.destinations && u.userData.destinations[index];
    if (!sceneReady || !at) {
      $('districtMap').hidden=false;
      qsa('[data-district-map]').forEach(function(el){el.classList.toggle('is-spot',Number(el.getAttribute('data-district-map'))===index);});
      return;
    }
    if(tour) stopTour(false);
    if(walk) exitWalk(true);
    if(planMode) setPlanMode(false);
    autoRot=false; controls.autoRotate=false; $('btnRotate').classList.remove('active');
    var V=THREE.Vector3, offsets=[[0,9,-19],[-7,17,-24],[1.3,5.1,-6.2],[0,2.3,-3.5]][index];
    animateCamera(new V(at.x+offsets[0],offsets[1],at.z+offsets[2]),new V(at.x,index===2?3.5:index===3?2.69:1.55,at.z+(index===3?4.35:0)),1050);
    $('viewer').scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
  }
  function bindVillage() {
    $('villageExtras').hidden = false;
    qsa('[data-village-spot]').forEach(function(b) {
      b.setAttribute('aria-pressed','false');
      b.addEventListener('click',function(){showVillageSpot(b.getAttribute('data-village-spot'));});
    });
    qsa('[data-district]').forEach(function(b){b.addEventListener('click',function(){showDistrict(Number(b.getAttribute('data-district')));});});
    var motionBtn=$('btnVillageMotion');
    function paintMotion(){motionBtn.setAttribute('aria-pressed',String(villageMotion));motionBtn.textContent=villageMotion?'Harakat: yoqilgan':'Harakat: o‘chiq';}
    paintMotion();
    motionBtn.addEventListener('click',function(){
      if(!sceneReady){var v=$('mobileMotionVideo');if(v.paused){v.play().then(function(){villageMotion=true;paintMotion();}).catch(function(){});}else{v.pause();villageMotion=false;paintMotion();}return;}
      villageMotion=!villageMotion;lastEnvFrame=performance.now();paintMotion();
    });
    $('btnVillageNight').addEventListener('click',function(){
      if(!sceneReady){$('districtNote').textContent='Kechasi ko‘rinishi uchun qurilmada 3D ochilishi kerak.';return;}
      state.timeIdx=state.timeIdx===2?0:2;
      applyTimeOfDay();
      $('districtNote').textContent=state.timeIdx===2?'Ko‘cha va stadion yoritgichlari yondi.':'Kunduzgi ko‘rinish.';
      if(state.timeIdx===2){
        var z=layout.D/2;
        animateCamera(new THREE.Vector3(10,11,z+5),new THREE.Vector3(-12,2,z+11),1000);
        $('viewer').scrollIntoView({block:'start',behavior:'smooth'});
      }
    });
    var control=$('btnVillageSound'), note=$('villageSoundNote');
    var audio=$('villageAudio'), video=$('mobileMotionVideo');
    function off() {
      audio.pause();
      control.setAttribute('aria-pressed','false'); control.textContent='🔊 Mahalla ovozini yoqish';
    }
    control.addEventListener('click',async function() {
      if(!audio.paused) { off(); note.textContent='Ovoz o‘chirildi.'; return; }
      if(!video.paused)video.pause();
      control.disabled=true;
      try {
        audio.currentTime=0;
        await audio.play();
        control.setAttribute('aria-pressed','true'); control.textContent='🔇 Mahalla ovozini o‘chirish';
        note.textContent='Ovoz yoqildi. Eshitilmasa, telefonning media ovozini tekshiring.';
      } catch(e) { note.textContent='Ovoz ochilmadi. Qayta bosing yoki pastdagi videoni ijro eting.'; }
      finally {control.disabled=false;}
    });
    video.addEventListener('play',function(){if(!audio.paused){off();note.textContent='Ovoz hozir videodan chiqadi.';}});
    document.addEventListener('visibilitychange',function(){if(document.hidden&&!audio.paused){off();note.textContent='Ovoz pauzada.';}});
    window.addEventListener('pagehide',off);
  }

  function bindDemo() {
    if (!demoMode) return;
    document.body.classList.add('is-demo');
    $('demoInvite').hidden = true;
    $('demoGuide').hidden = false;
    bindVillage();
    qsa('[data-demo-view]').forEach(function (b) {
      b.addEventListener('click', function () {
        var view = b.getAttribute('data-demo-view');
        var target;
        if (view === 'plan') {
          setPlanMode(true);
          target = $('planPanel');
        } else if (view === 'estimate') {
          switchTab('smeta');
          target = $('grandTotal').parentElement;
        } else {
          if (planMode) setPlanMode(false);
          if (sceneReady) $('btnMahalla').click();
          target = sceneReady ? $('viewer') : $('mobileMotion');
        }
        target.setAttribute('tabindex', '-1');
        target.focus({ preventScroll: true });
        target.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      });
    });
  }

  function bindUI() {
    // Tablar
    qsa('#tabs .tab').forEach(function (t) {
      t.addEventListener('click', function () { switchTab(t.getAttribute('data-tab')); });
    });

    // Sotix presetlari
    qsa('#sotixPresets .preset').forEach(function (b) {
      b.addEventListener('click', function () {
        setSize(Number(b.getAttribute('data-w')), Number(b.getAttribute('data-d')));
        $('sotixInput').value = '';
        haptic();
      });
    });
    $('sotixApply').addEventListener('click', function () { applySotix($('sotixInput').value); });
    $('sotixInput').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); applySotix($('sotixInput').value); $('sotixInput').blur(); } });

    // Eni / bo'yi
    function onDim(which, value, debounced) {
      var v = Number(String(value).replace(',', '.'));
      if (!isFinite(v) || v <= 0) return;
      var w = state.width, d = state.depth;
      var area = w * d;
      if (which === 'width') { w = v; if (state.keepArea) d = area / clamp(v, 8, 100); }
      else { d = v; if (state.keepArea) w = area / clamp(v, 8, 150); }
      setSize(w, d, { debounce: debounced });
    }
    $('widthInput').addEventListener('change', function () { onDim('width', this.value, false); });
    $('depthInput').addEventListener('change', function () { onDim('depth', this.value, false); });
    $('widthInput').addEventListener('input', function () { if (Number(this.value) >= 8) onDim('width', this.value, true); });
    $('depthInput').addEventListener('input', function () { if (Number(this.value) >= 8) onDim('depth', this.value, true); });
    qsa('[data-step]').forEach(function (b) {
      b.addEventListener('click', function () {
        var which = b.getAttribute('data-step');
        var delta = Number(b.getAttribute('data-delta'));
        onDim(which, state[which] + delta, true);
        haptic();
      });
    });
    $('keepArea').addEventListener('change', function () { state.keepArea = this.checked; saveState(); });

    // Binolar
    qsa('[data-b]').forEach(function (inp) {
      inp.addEventListener('change', function () {
        state.buildings[inp.getAttribute('data-b')] = inp.checked;
        haptic();
        update('structure');
        var name = inp.closest('.toggle-card').querySelector('.toggle-title').textContent;
        toast((inp.checked ? '✅ Qo‘shildi: ' : '❌ O‘chirildi: ') + name, 1600);
      });
    });
    qsa('[data-house]').forEach(function (b) {
      b.addEventListener('click', function () {
        state.houseType = b.getAttribute('data-house');
        state.planFloor = 1;
        haptic();
        update('structure');
        if (planMode) setPlanMode(true);
      });
    });
    bindRoomEditor();
    qsa('[data-bed]').forEach(function (b) {
      b.addEventListener('click', function () {
        var v = clamp(state.bedrooms + Number(b.getAttribute('data-bed')), 1, 6);
        if (v === state.bedrooms) { toast('Yotoqxonalar soni 1 dan 6 gacha'); haptic('warning'); return; }
        state.bedrooms = v; haptic(); update('structure');
        if (planMode) setPlanMode(true);
      });
    });
    qsa('[data-size]').forEach(function (b) {
      b.addEventListener('click', function () { state.sizeClass = b.getAttribute('data-size'); haptic(); update('structure'); if (planMode) setPlanMode(true); });
    });
    qsa('[data-hopt]').forEach(function (inp) {
      inp.addEventListener('change', function () { state[inp.getAttribute('data-hopt')] = inp.checked; haptic(); update('structure'); if (planMode) setPlanMode(true); });
    });
    qsa('[data-cat]').forEach(function (inp) {
      inp.addEventListener('change', function () { state.categories[inp.getAttribute('data-cat')] = inp.checked; haptic(); update('prices'); });
    });
    qsa('[data-goto]').forEach(function (b) {
      b.addEventListener('click', function () { switchTab(b.getAttribute('data-goto')); });
    });
    qsa('[data-barnmat]').forEach(function (b) {
      b.addEventListener('click', function () { state.barnMaterial = b.getAttribute('data-barnmat'); haptic(); update('structure'); });
    });
    qsa('[data-fencemat]').forEach(function (b) {
      b.addEventListener('click', function () { state.fenceMaterial = b.getAttribute('data-fencemat'); haptic(); update('structure'); });
    });

    // Dizayn
    qsa('[data-facade]').forEach(function (b) {
      b.addEventListener('click', function () { state.facade = b.getAttribute('data-facade'); haptic(); update('material'); });
    });
    qsa('[data-roof]').forEach(function (b) {
      b.addEventListener('click', function () { state.roof = b.getAttribute('data-roof'); haptic(); update('material'); });
    });
    qsa('[data-wallmat]').forEach(function (b) {
      b.addEventListener('click', function () { state.wallMat = b.getAttribute('data-wallmat'); haptic(); update('prices'); });
    });
    qsa('[data-ceil]').forEach(function (b) {
      b.addEventListener('click', function () { state.ceiling = b.getAttribute('data-ceil'); haptic(); update('structure'); });
    });
    qsa('[data-interior]').forEach(function (b) {
      b.addEventListener('click', function () { state.interior = b.getAttribute('data-interior'); haptic(); update('structure'); });
    });
    qsa('[data-oboy]').forEach(function (b) {
      b.addEventListener('click', function () { state.oboyTheme = b.getAttribute('data-oboy'); haptic(); update('structure'); });
    });
    $('btnWalk').addEventListener('click', function () { if (walk) exitWalk(); else enterWalk(state.planFloor === 2 ? 1 : 0, -1); });
    $('walkExit').addEventListener('click', function () { exitWalk(); });
    qsa('[data-mshape]').forEach(function (b) {
      b.addEventListener('click', function () { state.milliyShape = b.getAttribute('data-mshape'); haptic(); update('structure'); });
    });
    qsa('[data-roofshape]').forEach(function (b) {
      b.addEventListener('click', function () { state.roofShape = b.getAttribute('data-roofshape'); haptic(); update('structure'); });
    });
    qsa('[data-gatetype]').forEach(function (b) {
      b.addEventListener('click', function () { state.gateType = b.getAttribute('data-gatetype'); haptic(); update('structure'); });
    });
    qsa('[data-h]').forEach(function (b) {
      b.addEventListener('click', function () { state.wallHeight = Number(b.getAttribute('data-h')); haptic(); update('structure'); });
    });

    // Narxlar
    $('laborPct').addEventListener('input', function () {
      var v = Number(this.value);
      if (isFinite(v) && v >= 0) { state.percents.labor = v; update('prices'); }
    });
    $('extraPct').addEventListener('input', function () {
      var v = Number(this.value);
      if (isFinite(v) && v >= 0) { state.percents.extra = v; update('prices'); }
    });
    $('resetPrices').addEventListener('click', function () {
      state.prices = clone(HovliCalc.DEFAULT_PRICES);
      state.percents = clone(HovliCalc.DEFAULT_PERCENTS);
      buildPriceEditor();
      update('prices');
      toast('Standart narxlar tiklandi');
      haptic('success');
    });

    // Sahna tugmalari
    $('btnPlan').addEventListener('click', function () { setPlanMode(!planMode); });
    $('btnPlanFallback').addEventListener('click', function () { setPlanMode(!planMode); });
    $('btnLabels').addEventListener('click', function () {
      state.showLabels = !state.showLabels;
      updateLabelVisibility();
      needsRender = true;
      syncUI(); saveState(); haptic();
    });
    $('btnTop').addEventListener('click', function () { topView(); haptic(); });
    $('btnTime').addEventListener('click', function () {
      state.timeIdx = ((state.timeIdx || 0) + 1) % HovliEnv.TIMES.length;
      var t = applyTimeOfDay();
      if (t) toast(t.icon + ' ' + t.name, 1200);
      saveState(); haptic();
    });
    $('btnRotate').addEventListener('click', function () {
      autoRot = !autoRot;
      if (autoRot && tour) stopTour(false);
      controls.autoRotate = autoRot;
      controls.autoRotateSpeed = 1.4;
      $('btnRotate').classList.toggle('active', autoRot);
      needsRender = true; haptic();
    });
    $('btnMahalla').addEventListener('click', function () {
      if (!sceneReady) return;
      if (tour) stopTour(false);
      if (walk) exitWalk(true);
      if (planMode) setPlanMode(false);
      autoRot = false; controls.autoRotate = false; $('btnRotate').classList.remove('active');
      var z = layout.D / 2;
      var compact = camera.aspect < 1;
      animateCamera(new THREE.Vector3(compact ? 21 : 15, compact ? 12 : 8.7, z + (compact ? 24 : 18)), new THREE.Vector3(-2.0, 2.1, z + 1.1), 1000);
      toast('🏘 Mahalla: Damas, Gentra va piyodalar', 1900);
    });
    $('btnStreetView').addEventListener('click', function () {$('btnMahalla').click();});
    $('btnFieldView').addEventListener('click', function () {
      if (!sceneReady) return;
      if (tour) stopTour(false);
      if (walk) exitWalk(true);
      if (planMode) setPlanMode(false);
      autoRot = false; controls.autoRotate = false; $('btnRotate').classList.remove('active');
      var edge=-layout.D/2-Math.min(32,Math.max(24,layout.D*.9))-39.2;
      animateCamera(new THREE.Vector3(36, 28, edge+15), new THREE.Vector3(-6, 0, edge-39), 1450);
    });
    $('btnTour').addEventListener('click', function () { if (tour) stopTour(true); else startTour(true); });
    $('tourBadge').addEventListener('click', function () { stopTour(true); });
    $('scene').addEventListener('pointerdown', function () { if (tour) stopTour(false); });
    $('btnShot').addEventListener('click', takeShot);
    $('btnFull').addEventListener('click', toggleFull);
    qsa('[data-shotclose]').forEach(function (el) { el.addEventListener('click', function () { $('shotModal').classList.add('hidden'); }); });
    $('btnReset').addEventListener('click', function () { if (walk) enterWalk(walk.fi, walk.ri, true); else if (planMode) planView(); else homeView(true); haptic(); });
    qsa('#floorSwitch button').forEach(function (b) {
      b.addEventListener('click', function () {
        state.planFloor = Number(b.getAttribute('data-floor'));
        syncFloorSwitch();
        if (hovliGroup) HovliModels.applyPlanMode(hovliGroup, easeInOut(planT), state.planFloor);
        needsRender = true;
        renderPlanPanel();
        planView();
        haptic();
      });
    });

    // Buyurtma, kadastr, PDF
    $('btnOrder').addEventListener('click', function () { openOrder('order'); });
    $('bbOrder').addEventListener('click', function () { openOrder('order'); });
    $('btnKadastr').addEventListener('click', function () { openOrder('kadastr'); });
    $('btnPdf').addEventListener('click', onPdfClick);
    $('btnPdf2').addEventListener('click', onPdfClick);
    qsa('#orderModal [data-close]').forEach(function (el) { el.addEventListener('click', closeOrder); });
    $('orderForm').addEventListener('submit', function (e) { e.preventDefault(); submitOrder(); });
    $('custPhone').addEventListener('input', function () {
      var digits = this.value.replace(/\D/g, '');
      if (digits.indexOf('998') === 0 && digits.length > 9) digits = digits.slice(3);
      digits = digits.slice(0, 9);
      var f = digits;
      if (digits.length > 2) f = digits.slice(0, 2) + ' ' + digits.slice(2);
      if (digits.length > 5) f = digits.slice(0, 2) + ' ' + digits.slice(2, 5) + ' ' + digits.slice(5);
      if (digits.length > 7) f = digits.slice(0, 2) + ' ' + digits.slice(2, 5) + ' ' + digits.slice(5, 7) + ' ' + digits.slice(7);
      this.value = f;
      this.parentNode.classList.remove('invalid');
      $('errPhone').classList.add('hidden');
    });
    $('custName').addEventListener('input', function () {
      this.classList.remove('invalid');
      $('errName').classList.add('hidden');
    });
  }

  /* ------------------------------------------------------------------
     9. BUYURTMA (Telegram botga sendData)
  ------------------------------------------------------------------ */
  var orderType = 'order';

  function variantText() {
    return 'Devor: ' + { pishgan: 'pishgan g‘isht', loy: 'loy (xom) g‘isht', blok: 'shlakoblok' }[state.wallMat] +
      '; shift: ' + (state.ceiling === 'gips' ? 'natyajnoy/gipsokarton' : 'o‘zbekcha stropil + vasa') +
      '; ichki: ' + (state.interior === 'oboy' ? 'oboy' : 'bo‘yoq') +
      '; tom: ' + (state.roofShape === 'hip' ? 'to‘rt nishabli (vaalma)' : 'ikki nishabli') +
      '; darvoza: ' + HovliModels.GATES[state.gateType].name.toLowerCase() +
      '; poydevor: ' + fmtM(state.foundation.h) + ' m × ' + fmtM(state.foundation.w) + ' m (' + (state.foundation.mat === 'gisht' ? 'pishgan g‘isht' : 'beton') + ')';
  }

  function buildingNames() {
    var b = state.buildings, out = [];
    if (b.house && state.houseType === 'milliy') out.push('Milliy uy (' + ({ qator: 'bir qator', P: 'П-shakl, 2 qanot', G: 'Г-shakl, 1 qanot' }[state.milliyShape]) + ' + ayvon): ' + state.milliyRooms.map(function (r) { return r.name + ' ' + fmtM(r.w) + '×' + fmtM(r.d); }).join(', ') + (layout && layout.items.house ? ', jami ' + fmtM(layout.items.house.area) + ' m²' : ''));
    else if (b.house) out.push('Asosiy uy (' + (state.houseType === '2floor' ? '2 qavatli' : '1 qavatli') + ', ' + state.bedrooms + ' yotoqxona' + (state.kabinet ? ', kabinet' : '') + (state.garderob ? ', garderob' : '') + (layout && layout.items.house ? ', ' + fmtM(layout.items.house.area) + ' m²' : '') + ')');
    if (b.kitchen) out.push('Yozgi/qishki oshxona + Tandirxona');
    if (b.barn) out.push('Molxona/Qo‘yxona + Omborxona (' + (state.barnMaterial === 'gisht' ? 'g‘isht' : 'shlakoblok') + ')');
    if (b.garage) out.push(state.garageClosed ? 'Darvozaxona + yopiq garaj' : 'Darvozaxona + Naves');
    if (b.bath) out.push('Tashqi sanuzel/Hammom');
    if (b.garden) out.push('Bog‘ / Uzum ishkomi');
    if (b.pool) out.push('Basseyn');
    if (b.besedka) out.push('Shiypon (besedka)');
    out.push('Zabor (' + (state.fenceMaterial === 'gisht' ? 'g‘isht' : 'shlakoblok') + ')');
    return out;
  }

  function canSendOrderToBot() {
    return inTelegram && !(tg.initDataUnsafe && tg.initDataUnsafe.query_id) && typeof tg.sendData === 'function';
  }

  function openOrder(type) {
    orderType = type;
    var isK = type === 'kadastr';
    $('orderTitle').textContent = isK ? '🏛 Loyiha va kadastr bo‘yicha maslahat' : '📝 Loyihaga buyurtma berish';
    var sendsToBot = canSendOrderToBot();
    $('orderSub').textContent = !sendsToBot
      ? 'Bu saytda buyurtma avtomatik yuborilmaydi. Ma’lumotlarni nusxalab oling yoki qo‘ng‘iroq qiling.'
      : isK
        ? 'APZ, ruxsatnoma va kadastr pasporti uchun rasmiy muhrli loyiha tayyorlab beramiz.'
        : 'Mutaxassisimiz siz bilan tez orada bog‘lanadi.';
    $('orderSubmit').textContent = sendsToBot ? '✅ Yuborish' : '📋 Buyurtma ma’lumotlarini nusxalash';
    $('orderSummary').innerHTML =
      '📏 <b>' + fmtM(layout.sotix) + ' sotix</b> (' + fmtM(layout.W) + ' × ' + fmtM(layout.D) + ' m)<br>' +
      '🏗 ' + esc(buildingNames().join(', ')) + '<br>' +
      '🎨 ' + esc(HovliModels.FACADES[state.facade].name) + ', tom: ' + esc(HovliModels.ROOFS[state.roof].name) + ', ' + fmtM(state.wallHeight) + ' m<br>' +
      '🧱 ' + esc(variantText()) + '<br>' +
      '📁 ' + esc(projectLabel()) + '<br>' +
      '💰 Smeta (' + calc.categories.filter(function (c) { return c.enabled; }).map(function (c) { return CAT_SHORT[c.key]; }).join(', ') + '): <b>' + money(calc.grand) + '</b>';
    if (!$('custName').value && tg && tg.initDataUnsafe && tg.initDataUnsafe.user) {
      var u = tg.initDataUnsafe.user;
      $('custName').value = [u.first_name, u.last_name].filter(Boolean).join(' ').slice(0, 60);
    }
    $('orderModal').classList.remove('hidden');
    updateBackButton();
    haptic('impact');
  }
  function closeOrder() {
    $('orderModal').classList.add('hidden');
    updateBackButton();
  }

  function buildPayload(name, phone, comment) {
    var mats = {};
    Object.keys(calc.totals).forEach(function (k) { mats[k] = [calc.totals[k], MAT_BY_KEY[k].unit]; });
    return {
      type: orderType,
      name: name,
      phone: phone,
      comment: comment,
      sotix: layout.sotix,
      width: layout.W,
      depth: layout.D,
      house_type: state.buildings.house ? (state.houseType === '2floor' ? '2 qavatli' : (state.houseType === 'milliy' ? '1 qavatli milliy (bir qatorli, ayvonli)' : '1 qavatli')) : null,
      buildings: buildingNames(),
      facade: HovliModels.FACADES[state.facade].name,
      roof: HovliModels.ROOFS[state.roof].name,
      wall_height: state.wallHeight,
      variants: variantText(),
      materials_total: calc.materialsCost,
      labor_total: calc.labor,
      extra_total: calc.extra,
      total: calc.grand,
      project: projectLabel(),
      st: encodeCompactState(),
      house_area: layout.items.house ? layout.items.house.area : 0,
      bedrooms: state.buildings.house ? (state.houseType === 'milliy' ? 0 : state.bedrooms) : 0,
      categories: calc.categories.filter(function (c) { return c.enabled; }).map(function (c) { return [c.name, c.total]; }),
      materials: mats
    };
  }
  function orderText(p) {
    return (p.type === 'kadastr' ? 'KADASTR LOYIHA ARIZASI' : 'LOYIHA BUYURTMASI') + '\n' +
      'Ism: ' + p.name + '\nTelefon: ' + p.phone + '\n' +
      'Yer: ' + p.sotix + ' sotix (' + p.width + 'x' + p.depth + ' m)\n' +
      'Loyiha: ' + p.project + '\n' +
      'Binolar: ' + p.buildings.join(', ') + '\n' +
      'Smeta: ' + money(p.total) + (p.comment ? '\nIzoh: ' + p.comment : '');
  }
  function utf8Len(str) { return unescape(encodeURIComponent(str)).length; }

  function submitOrder() {
    var name = $('custName').value.trim();
    var digits = $('custPhone').value.replace(/\D/g, '');
    var comment = $('custComment').value.trim();
    var ok = true;
    if (name.length < 2) { $('custName').classList.add('invalid'); $('errName').classList.remove('hidden'); ok = false; }
    if (digits.length !== 9) { $('custPhone').parentNode.classList.add('invalid'); $('errPhone').classList.remove('hidden'); ok = false; }
    if (!ok) { haptic('error'); return; }
    var phone = '+998' + digits;
    var payload = buildPayload(name, phone, comment);
    var data = JSON.stringify(payload);
    // Telegram sendData chegarasi — 4096 bayt
    while (utf8Len(data) > 4000 && payload.comment.length > 0) {
      payload.comment = payload.comment.slice(0, Math.max(0, payload.comment.length - 40));
      data = JSON.stringify(payload);
    }
    if (utf8Len(data) > 4000) { delete payload.materials; data = JSON.stringify(payload); }
    if (utf8Len(data) > 4000) { delete payload.st; data = JSON.stringify(payload); }

    if (canSendOrderToBot()) {
      try {
        if (!demoMode && !cinemaPreset) { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) { /* e'tiborsiz */ } }
        haptic('success');
        if (tg.disableClosingConfirmation) { try { tg.disableClosingConfirmation(); } catch (e) { /* */ } }
        tg.sendData(data); // ma'lumot botga yuboriladi va Mini App yopiladi
        return;
      } catch (err) {
        console.error(err);
      }
    }
    // Zaxira yo'l: Mini App inline/menu tugmasi orqali yoki brauzerda ochilgan
    var text = orderText(payload);
    copyText(text);
    var msg = 'Ma’lumotlar yuborilmadi. Murojaat uchun ' + PHONE_DISPLAY + ' raqamiga qo‘ng‘iroq qiling.';
    if (inTelegram && tg.showPopup && tg.isVersionAtLeast && tg.isVersionAtLeast('6.2')) {
      tg.showPopup({
        title: 'Buyurtma',
        message: msg.slice(0, 250),
        buttons: [{ id: 'call', type: 'default', text: '📞 Qo‘ng‘iroq' }, { id: 'close', type: 'close' }]
      }, function (id) { if (id === 'call') window.location.href = 'tel:' + PHONE_TEL; });
    } else {
      if (window.confirm(msg + '\n\nHozir qo‘ng‘iroq qilasizmi?')) window.location.href = 'tel:' + PHONE_TEL;
    }
    haptic('warning');
    closeOrder();
  }
  function copyText(text) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(text).catch(function () { fallbackCopy(text); }); return; }
    } catch (e) { /* */ }
    fallbackCopy(text);
  }
  function fallbackCopy(text) {
    var ta = document.createElement('textarea');
    ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); } catch (e) { /* */ }
    document.body.removeChild(ta);
  }

  /* ------------------------------------------------------------------
     10. PDF (html2pdf.js) — A4 chizma va smeta
  ------------------------------------------------------------------ */
  function svgToPng(svg, maxW) {
    return new Promise(function (resolve) {
      if (!svg) { resolve(null); return; }
      var img = new Image();
      img.onload = function () {
        try {
          var ratio = img.height / img.width;
          var w = Math.min(maxW || 1400, img.width || maxW || 1400);
          var c = document.createElement('canvas');
          c.width = w; c.height = Math.round(w * ratio);
          var ctx = c.getContext('2d');
          ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, c.width, c.height);
          ctx.drawImage(img, 0, 0, c.width, c.height);
          resolve(c.toDataURL('image/png'));
        } catch (e) { resolve(null); }
      };
      img.onerror = function () { resolve(null); };
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    });
  }
  function snapshot3D() {
    if (!sceneReady) return null;
    try {
      renderer.render(scene, camera);
      return renderer.domElement.toDataURL('image/jpeg', 0.9);
    } catch (e) { return null; }
  }

  function buildPdfHtml(imgs) {
    var it = layout.items;
    var date = new Date();
    var dstr = ('0' + date.getDate()).slice(-2) + '.' + ('0' + (date.getMonth() + 1)).slice(-2) + '.' + date.getFullYear();
    var rowsB = calc.buildings.map(function (b, i) {
      var size = '';
      if (b.key === 'house') size = fmtM(it.house.w) + '×' + fmtM(it.house.d) + ' m + ayvon ' + fmtM(it.house.ayvon) + ' m';
      else if (b.key === 'kitchen') size = fmtM(it.kitchen.w) + '×' + fmtM(it.kitchen.d) + ' m';
      else if (b.key === 'barn') size = fmtM(it.barn.w + it.barn.ow) + '×' + fmtM(it.barn.d) + ' m';
      else if (b.key === 'garage') size = fmtM(it.garage.w) + '×' + fmtM(it.garage.d) + ' m';
      else if (b.key === 'bath') size = fmtM(it.bath.w) + '×' + fmtM(it.bath.d) + ' m';
      else if (b.key === 'garden') size = it.garden.ishkom ? 'ishkom ' + fmtM(it.garden.ishkom.x1 - it.garden.ishkom.x0) + '×' + fmtM(it.garden.ishkom.z1 - it.garden.ishkom.z0) + ' m' : '—';
      else if (b.key === 'fence') size = fmtM(b.info.length) + ' m, h=2,2 m';
      return '<tr><td>' + (i + 1) + '</td><td>' + esc(b.name) + '</td><td>' + size + '</td><td class="r">' + num(b.cost) + '</td></tr>';
    }).join('');
    var rowsM = HovliCalc.MATERIALS.filter(function (m) { return calc.totals[m.key]; }).map(function (m) {
      var q = calc.totals[m.key];
      return '<tr><td>' + esc(m.name) + '</td><td class="r">' + num(q) + ' ' + m.unit + '</td><td class="r">' + num(state.prices[m.key]) + '</td><td class="r">' + num(q * state.prices[m.key]) + '</td></tr>';
    }).join('');
    var roomsRows = '';
    if (it.house) {
      it.house.rooms.floors.forEach(function (fl, fi) {
        fl.rooms.forEach(function (r) {
          roomsRows += '<tr><td>' + (it.house.floorsCount === 2 ? (fi + 1) + '-qavat' : '1-qavat') + '</td><td>' + esc(r.name) + '</td><td class="r">' + fmtM(r.netW) + ' × ' + fmtM(r.netD) + ' m</td><td class="r">' + fmtM(r.area) + ' m²</td></tr>';
        });
      });
    }
    var head = function (title) {
      return '<div class="pdf-head"><div><h1>' + title + '</h1><p>3D Hovli-Uy Konstruktori · Sana: ' + dstr + '</p></div>' +
        '<div class="pdf-phone"><span>Katta va individual loyihalar uchun</span><b>📞 ' + PHONE_DISPLAY + '</b><span>' + PHONE_TEL + '</span></div></div>';
    };
    var html = '';
    // 1-sahifa
    html += '<div class="pdf-page">';
    html += head('Hovli loyihasi va smeta');
    html += '<div class="pdf-h2">Loyiha parametrlari</div>';
    html += '<div class="pdf-grid"><div><table class="pdf-kv">' +
      '<tr><td>Yer maydoni</td><td>' + fmtM(layout.sotix) + ' sotix (' + num(layout.W * layout.D) + ' m²)</td></tr>' +
      '<tr><td>Eni × bo‘yi</td><td>' + fmtM(layout.W) + ' × ' + fmtM(layout.D) + ' m</td></tr>' +
      '<tr><td>Asosiy uy</td><td>' + (it.house ? (it.house.floorsCount === 2 ? '2 qavatli' : '1 qavatli') + ', ' + fmtM(it.house.w) + '×' + fmtM(it.house.d) + ' m' : 'yo‘q') + '</td></tr>' +
      '<tr><td>Fasad</td><td>' + esc(HovliModels.FACADES[state.facade].name) + '</td></tr>' +
      '<tr><td>Tom rangi</td><td>' + esc(HovliModels.ROOFS[state.roof].name) + '</td></tr>' +
      '<tr><td>Devor balandligi</td><td>' + fmtM(state.wallHeight) + ' m</td></tr>' +
      '<tr><td>Uy devori</td><td>' + wallMaterialName() + '</td></tr>' +
      '<tr><td>Shift / ichki devor</td><td>' + (state.ceiling === 'gips' ? 'Natyajnoy' : 'O‘zbekcha stropil + vasa') + ' / ' + (state.interior === 'oboy' ? 'Oboy' : 'Bo‘yoq') + '</td></tr>' +
      '<tr><td>Darvoza</td><td>' + esc(HovliModels.GATES[state.gateType].name) + '</td></tr>' +
      '<tr><td>Poydevor</td><td>' + fmtM(state.foundation.h) + ' m × ' + fmtM(state.foundation.w) + ' m, ' + (state.foundation.mat === 'gisht' ? 'pishgan g‘isht' : 'beton') + '</td></tr>' +
      '<tr><td>Qurilish zichligi</td><td>' + Math.round(layout.density * 100) + '%</td></tr>' +
      '<tr><td>Zabor / molxona materiali</td><td>' + (state.fenceMaterial === 'gisht' ? 'G‘isht' : 'Shlakoblok') + ' / ' + (state.barnMaterial === 'gisht' ? 'G‘isht' : 'Shlakoblok') + '</td></tr>' +
      '</table></div>' +
      '<div class="pdf-box">' + (imgs.shot ? '<img src="' + imgs.shot + '" alt="3D">' : '<p style="font-size:11px;color:#94a3b8;text-align:center;padding:40px 0">3D ko‘rinish mavjud emas</p>') + '</div></div>';
    html += '<div class="pdf-h2">2D hovli bosh rejasi</div>';
    html += '<div class="pdf-box" style="text-align:center">' + (imgs.site ? '<img src="' + imgs.site + '" alt="Bosh reja" style="width:auto;max-width:100%;max-height:470px;margin:0 auto;display:inline-block">' : '') + '</div>';
    if (layout.warnings.length) {
      html += '<div style="margin-top:10px;font-size:10.5px;color:#7a4b00;background:#fff4dc;border:1px solid #f3d491;border-radius:8px;padding:8px 10px">' +
        layout.warnings.map(function (w) { return '⚠ ' + esc(w.text); }).join('<br>') + '</div>';
    }
    html += '</div>';

    // 2-sahifa: uy planirovkasi
    if (it.house) {
      html += '<div class="pdf-page">';
      html += head('Uy planirovkasi (2D chizma)');
      html += '<div class="pdf-grid" style="grid-template-columns:' + (imgs.plans.length > 1 ? '1fr 1fr' : '1fr') + '">';
      imgs.plans.forEach(function (p) {
        if (p) html += '<div class="pdf-box" style="text-align:center"><img src="' + p + '" alt="Plan" style="width:auto;max-width:100%;max-height:' + (imgs.plans.length === 1 ? '560' : '520') + 'px;display:inline-block"></div>';
      });
      html += '</div>';
      html += '<div class="pdf-h2">Xonalar eksplikatsiyasi</div>';
      html += '<table class="pdf-table"><thead><tr><th>Qavat</th><th>Xona</th><th class="r">O‘lcham (sof)</th><th class="r">Maydon</th></tr></thead><tbody>' + roomsRows + '</tbody></table>';
      html += '<p class="pdf-foot">' + esc(planWallNote()) + '</p>';
      html += '</div>';
    }

    // 3-sahifa: to'liq smeta bo'limlar bo'yicha
    html += '<div class="pdf-page">';
    html += head('To‘liq smeta (bo‘limlar bo‘yicha)');
    html += '<table class="pdf-kv" style="margin-bottom:6px"><tr><td>Loyiha</td><td>' + esc(projectLabel()) + '</td></tr>' +
      (it.house ? '<tr><td>Uy</td><td>' + (it.house.floorsCount === 2 ? '2 qavatli' : '1 qavatli') + ', ' + (it.house.rooms.milliy ? 'milliy, ' + state.milliyRooms.length + ' xona' : state.bedrooms + ' yotoqxona') + ', umumiy ' + fmtM(it.house.area) + ' m²</td></tr>' : '') +
      '</table>';
    calc.categories.forEach(function (c) {
      html += '<div class="pdf-h2">' + esc(c.name) + (c.enabled ? '' : ' <span style="color:#94a3b8;font-weight:600">(smetaga kiritilmagan)</span>') + '</div>';
      html += '<table class="pdf-table"><thead><tr><th>Ish / material</th><th class="r">Miqdor</th><th class="r">Narx</th><th class="r">Summa (so‘m)</th></tr></thead><tbody>' +
        c.items.map(function (x) {
          var isK = x.unit === 'komplekt' && x.qty === 1;
          return '<tr><td>' + esc(x.name) + '</td><td class="r">' + (isK ? '—' : num(x.qty) + ' ' + x.unit) + '</td><td class="r">' + (isK ? '—' : num(x.price)) + '</td><td class="r">' + num(x.sum) + '</td></tr>';
        }).join('') +
        '<tr><td colspan="3"><b>Bo‘lim jami</b></td><td class="r"><b>' + num(c.total) + '</b></td></tr></tbody></table>';
    });
    html += '<div class="pdf-total"><span>UMUMIY XARAJAT (' + esc(calc.categories.filter(function (c) { return c.enabled; }).map(function (c) { return CAT_SHORT[c.key]; }).join(' + ')) + '):</span><b>' + money(calc.grand) + '</b></div>';
    if (calc.houseArea) html += '<p class="pdf-foot" style="margin-top:4px">Uy maydonining 1 m² uchun o‘rtacha: ' + money(calc.perM2) + '</p>';
    html += '</div>';

    // 4-sahifa: materiallar
    html += '<div class="pdf-page">';
    html += head('Korobka: binolar va materiallar');
    html += '<div class="pdf-h2">Binolar ro‘yxati (materiallar narxi)</div>';
    html += '<table class="pdf-table"><thead><tr><th>#</th><th>Bino</th><th>O‘lchami</th><th class="r">Narxi (so‘m)</th></tr></thead><tbody>' + rowsB + '</tbody></table>';
    html += '<div class="pdf-h2">Umumiy qurilish materiallari jadvali</div>';
    html += '<table class="pdf-table"><thead><tr><th>Material</th><th class="r">Miqdor</th><th class="r">Narx (so‘m)</th><th class="r">Summa (so‘m)</th></tr></thead><tbody>' + rowsM +
      '<tr><td colspan="3"><b>Materiallar jami</b></td><td class="r"><b>' + num(calc.materialsCost) + '</b></td></tr>' +
      '</tbody></table>';
    html += '<div class="pdf-h2">Kadastr va rasmiy hujjatlar</div>';
    html += '<p style="font-size:10.5px;line-height:1.55;color:#334155;margin:0">1) Qurilishdan oldin tuman qurilish va arxitektura bo‘limidan <b>APZ</b> va qurilishga ruxsatnoma oling (my.gov.uz). ' +
      '2) Uy, molxona, oshxona uchun muhrli loyiha tayyorlating. 3) Qurilish tugagach, <b>DXM</b> yoki <b>my.gov.uz</b> orqali binolarni kadastrga kiritib, <b>kadastr pasporti</b>ni rasmiylashtiring.</p>';
    html += '<div class="pdf-contact"><div><div style="font-size:12px;font-weight:800;color:#0e3e34">Uy va kotej loyihalari, individual 3D dizayn va to‘liq chizmalar bo‘yicha bizga murojaat qiling!</div>' +
      '<div style="font-size:10px;color:#64748b;margin-top:3px">Kadastrga o‘tadigan rasmiy muhrli loyiha · Individual 3D dizayn · To‘liq ishchi chizmalar</div></div>' +
      '<div style="text-align:right"><b>📞 ' + PHONE_DISPLAY + '</b><div style="font-size:10px;color:#64748b">' + PHONE_TEL + '</div></div></div>';
    html += '<p class="pdf-foot">* Hisob-kitoblar O‘zbekiston qurilish amaliyotidagi o‘rtacha me’yorlar va bozor narxlari asosida taxminiy tuzilgan. ' +
      'Aniq smeta uchun loyiha va joy sharoitini o‘rganish talab etiladi.</p>';
    html += '</div>';
    return html;
  }

  var pdfBusy = false;
  var restoreScroll = null;
  function onPdfClick() {
    if (inTelegram && (tg.platform === 'ios' || tg.platform === 'android') && tg.showPopup && tg.isVersionAtLeast && tg.isVersionAtLeast('6.2')) {
      tg.showPopup({
        title: 'PDF yuklab olish',
        message: 'Ba’zi telefonlarda Telegram ichida fayl saqlash cheklangan. Agar PDF saqlanmasa, «Brauzerda ochish» ni tanlang.',
        buttons: [
          { id: 'here', type: 'default', text: '📄 Shu yerda' },
          { id: 'browser', type: 'default', text: '🌐 Brauzerda ochish' },
          { id: 'cancel', type: 'cancel' }
        ]
      }, function (id) {
        if (id === 'here') generatePDF();
        else if (id === 'browser') {
          var base = location.href.split('#')[0];
          tg.openLink(base + '#s=' + encodeStateForUrl() + '&pdf=1');
        }
      });
      return;
    }
    generatePDF();
  }

  function generatePDF() {
    if (pdfBusy) return;
    if (!window.html2pdf) { toast('PDF kutubxonasi yuklanmadi. Internetni tekshiring.'); return; }
    pdfBusy = true;
    var btns = [$('btnPdf'), $('btnPdf2')];
    btns.forEach(function (b) { b.disabled = true; });
    toast('⏳ PDF tayyorlanmoqda…', 6000);
    var imgs = { shot: null, site: null, plans: [] };
    // 3D rasm: yorliqlarni vaqtincha ko'rsatib olamiz
    imgs.shot = snapshot3D();
    var tasks = [svgToPng(sitePlanSVG(layout), 1500).then(function (d) { imgs.site = d; })];
    if (layout.items.house) {
      layout.items.house.rooms.floors.forEach(function (fl, i) {
        tasks.push(svgToPng(housePlanSVG(layout, i), 1300).then(function (d) { imgs.plans[i] = d; }));
      });
    }
    Promise.all(tasks).then(function () {
      var html = '<div id="pdfRoot" style="width:794px;background:#fff">' + buildPdfHtml(imgs) + '</div>';
      // html2canvas sahifa skroli tufayli siljimasligi uchun vaqtincha tepaga chiqamiz
      var prevScroll = window.pageYOffset || document.documentElement.scrollTop || 0;
      window.scrollTo(0, 0);
      restoreScroll = function () { window.scrollTo(0, prevScroll); };
      var opt = {
        margin: [0, 0, 0, 0],
        filename: 'hovli-loyiha-' + String(layout.sotix).replace('.', '_') + '-sotix.pdf',
        image: { type: 'jpeg', quality: 0.95 },
        html2canvas: { scale: 2, useCORS: true, backgroundColor: '#ffffff', windowWidth: 794, scrollX: 0, scrollY: 0, logging: false },
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
        pagebreak: { mode: ['css'] }
      };
      var worker = window.html2pdf().set(opt).from(html, 'string').toContainer();
      return worker.get('container', function (container) {
        // A4 nusxasini chapga mahkamlaymiz: keng ekrandagi markazlash
        // 794 px lik html2canvas oynasiga o'tganda PDF chapdan kesilmasin.
        container.style.margin = '0';
        container.style.right = 'auto';
      }).save();
    }).then(function () {
      toast('✅ PDF yuklab olindi');
      haptic('success');
    }).catch(function (err) {
      console.error(err);
      toast('PDF yaratishda xatolik. Qayta urinib ko‘ring.');
      haptic('error');
    }).then(function () {
      pdfBusy = false;
      btns.forEach(function (b) { b.disabled = false; });
      if (restoreScroll) { restoreScroll(); restoreScroll = null; }
    });
  }

  /* ------------------------------------------------------------------
     10b. LOYIHA TAKLIFI ALBOMI (drawings.js)
  ------------------------------------------------------------------ */
  var FACADE_COL = { red: '#b5573b', yellow: '#e3c47e', travertine: '#ece3cf', beige: '#e8d6b4', orange: '#d28a52', brown: '#8a5a3a', white: '#efeee8', loy: '#c8ad84' };
  var docLocImg = null, docLocRatio = 0.6, albumBusy = false;
  function albumOpts(withShot) {
    var it = layout.items, bl = [];
    if (it.house) {
      var h = it.house;
      bl.push(['Turar joy uyi (' + (h.floorsCount === 2 ? '2 qavatli' : '1 qavatli') + ')', fmtM(h.w * h.d + (h.rooms.wingA || 0) * (h.rooms.wings || []).reduce(function (t, w) { return t + w.x1 - w.x0 + 0.38; }, 0)) + ' m²', h.w * h.d]);
    }
    if (it.kitchen) bl.push(['Oshxona + tandirxona', fmtM(it.kitchen.w * it.kitchen.d) + ' m²', it.kitchen.w * it.kitchen.d]);
    if (it.barn) bl.push(['Molxona va omborxona', fmtM((it.barn.w + (it.barn.ow || 0)) * it.barn.d) + ' m²', (it.barn.w + (it.barn.ow || 0)) * it.barn.d]);
    if (it.bath) bl.push(['Hammom', fmtM(it.bath.w * it.bath.d) + ' m²', it.bath.w * it.bath.d]);
    if (it.garage) bl.push([it.garage.closed ? 'Yopiq garaj' : 'Naves (darvozaxona)', fmtM(it.garage.w * it.garage.d) + ' m²', it.garage.w * it.garage.d]);
    if (it.besedka) bl.push(['Shiypon', '', 0]);
    if (it.pool) bl.push(['Basseyn', '', 0]);
    var shot = null, ratio = 0.6;
    if (withShot && sceneReady) {
      // keng formatdagi 3D rasm (A4 albom uchun), yorliqlarsiz
      try {
        var cv = renderer.domElement, pw = cv.width, ph = cv.height, pr = renderer.getPixelRatio();
        var asp = camera.aspect, lv = hovliGroup.userData.labels.visible;
        hovliGroup.userData.labels.visible = false;
        renderer.setPixelRatio(1);
        renderer.setSize(1800, 1050, false);
        camera.aspect = 1800 / 1050; camera.updateProjectionMatrix();
        renderer.render(scene, camera);
        shot = cv.toDataURL('image/jpeg', 0.9); ratio = 1050 / 1800;
        renderer.setPixelRatio(pr);
        renderer.setSize(pw / pr, ph / pr, false);
        camera.aspect = asp; camera.updateProjectionMatrix();
        hovliGroup.userData.labels.visible = lv;
        needsRender = true;
      } catch (e) { shot = snapshot3D(); ratio = renderer.domElement.height / renderer.domElement.width; }
    }
    var d = state.doc;
    return {
      script: d.script, customer: d.customer, address: d.address, district: d.district, org: d.org, director: d.director,
      gip: d.gip, author: d.author, inn: d.inn, coords: d.coords, stage: 'LT',
      colors: {
        facade: FACADE_COL[state.facade] || '#e3c47e', roof: (HovliModels.ROOFS[state.roof] || {}).color,
        facadeName: (HovliModels.FACADES[state.facade] || {}).name, roofName: (HovliModels.ROOFS[state.roof] || {}).name
      },
      siteSvg: sitePlanSVG(layout), bList: bl, shot: shot, shotRatio: ratio, locImg: docLocImg, locRatio: docLocRatio
    };
  }
  function renderAlbumPreview() {
    var box = $('albumPreview');
    try {
      var sheets = HovliDrawings.buildAlbum(layout, state, albumOpts(false));
      box.innerHTML = sheets.map(function (s) { return '<div class="sheet">' + s + '</div>'; }).join('');
      box.classList.remove('hidden');
    } catch (e) {
      console.error(e);
      toast('Chizmani yaratishda xatolik');
    }
  }
  function generateAlbum() {
    if (albumBusy) return;
    if (!window.html2pdf) { toast('PDF kutubxonasi yuklanmadi. Internetni tekshiring.'); return; }
    albumBusy = true;
    $('btnAlbum').disabled = true;
    toast('⏳ Chizmalar tayyorlanmoqda…', 8000);
    var sheets;
    try { sheets = HovliDrawings.buildAlbum(layout, state, albumOpts(true)); }
    catch (e) { console.error(e); toast('Chizmani yaratishda xatolik'); albumBusy = false; $('btnAlbum').disabled = false; return; }
    var pngs = [];
    var chain = Promise.resolve();
    sheets.forEach(function (svg, i) {
      chain = chain.then(function () { return svgToPng(svg, 2200).then(function (d) { pngs[i] = d; }); });
    });
    chain.then(function () {
      var worker = window.html2pdf().set({
        margin: 0, filename: 'loyiha-taklifi.pdf',
        image: { type: 'jpeg', quality: 0.92 },
        html2canvas: { scale: 1, backgroundColor: '#ffffff', logging: false },
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'landscape', compress: true }
      }).from('<div style="width:10px;height:10px;background:#fff"></div>', 'string').toPdf();
      return worker.get('pdf').then(function (pdf) {
        pngs.forEach(function (d, i) {
          if (i > 0) pdf.addPage('a4', 'landscape');
          if (d) pdf.addImage(d, 'PNG', 0, 0, 297, 210, undefined, 'FAST');
        });
        var name = 'loyiha-taklifi' + (state.doc.customer ? '-' + state.doc.customer.replace(/[^\wА-Яа-яЁёЎўҚқҒғҲҳ‘'-]+/g, '_') : '') + '.pdf';
        pdf.save(name);
      });
    }).then(function () {
      toast('✅ Loyiha taklifi PDF yuklab olindi');
      haptic('success');
    }).catch(function (err) {
      console.error(err);
      toast('PDF yaratishda xatolik. Qayta urinib ko‘ring.');
      haptic('error');
    }).then(function () { albumBusy = false; $('btnAlbum').disabled = false; });
  }
  function bindAlbum() {
    qsa('[data-doc]').forEach(function (inp) {
      var k = inp.getAttribute('data-doc');
      inp.value = state.doc[k] || '';
      inp.addEventListener('input', function () {
        state.doc[k] = inp.value.slice(0, 140);
        saveState();
        if (!$('albumPreview').classList.contains('hidden')) albumPreviewDebounced();
      });
    });
    setActive('[data-docscript]', 'data-docscript', state.doc.script);
    qsa('[data-docscript]').forEach(function (b) {
      b.addEventListener('click', function () {
        state.doc.script = b.getAttribute('data-docscript');
        setActive('[data-docscript]', 'data-docscript', state.doc.script);
        saveState(); haptic();
        if (!$('albumPreview').classList.contains('hidden')) renderAlbumPreview();
      });
    });
    $('docLocImg').addEventListener('change', function (e) {
      var f = e.target.files && e.target.files[0];
      if (!f) { docLocImg = null; return; }
      var rd = new FileReader();
      rd.onload = function () {
        var img = new Image();
        img.onload = function () {
          // hajmni kichraytirish (telefon xotirasi uchun)
          var sc = Math.min(1, 1600 / img.width), cv = document.createElement('canvas');
          cv.width = Math.round(img.width * sc); cv.height = Math.round(img.height * sc);
          cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
          docLocImg = cv.toDataURL('image/jpeg', 0.85);
          docLocRatio = cv.height / cv.width;
          toast('🗺 Joylashuv rasmi qo‘shildi');
          if (!$('albumPreview').classList.contains('hidden')) renderAlbumPreview();
        };
        img.src = rd.result;
      };
      rd.readAsDataURL(f);
    });
    $('btnAlbumPreview').addEventListener('click', function () { haptic(); renderAlbumPreview(); });
    $('btnAlbum').addEventListener('click', function () { haptic('impact'); generateAlbum(); });
  }
  var albumPreviewDebounced = debounce(function () { renderAlbumPreview(); }, 600);

  /* ------------------------------------------------------------------
     11. Ishga tushirish
  ------------------------------------------------------------------ */
  function start() {
    initTelegram();
    recompute();
    renderCatalog();
    bindUI();
    bindDemo();
    bindAlbum();
    buildPriceEditor();
    renderAll();
    syncUI();
    var ok = initScene();
    if (ok) {
      rebuildScene();
      homeView(false);
      setTimeout(function () { $('loader').classList.add('done'); }, 250);
      setTimeout(renderThumbnails, 700);
      $('villageViews').classList.remove('hidden');
      if (!autoPdf) $('btnMahalla').click();
    } else {
      $('mobileMotion').classList.remove('hidden');
      $('planFallback').classList.remove('hidden');
      var floors = $('floorSwitch');
      floors.classList.add('floor-switch-inline');
      $('planPanel').insertBefore(floors, $('planSvg'));
    }
    if(!cinemaPreset && (location.hash==='#catalog'||location.hash==='#qishloq-uylar')){switchTab('loyihalar');requestAnimationFrame(function(){$(location.hash.slice(1)).scrollIntoView({block:'start'});});}
    if (cinemaPreset) {
      $('catalogFilmInfo').hidden=false;
      $('catalogFilmTitle').textContent=cinemaPreset.name;
      $('catalogFilmMeta').textContent=fmtM(layout.W)+' × '+fmtM(layout.D)+' m · '+fmtM(layout.sotix)+' sotix';
      document.title=cinemaPreset.name+' | Kino sayri';
      var planFirst=cinemaPreset.rural&&qs.get('view')==='plan';
      var noAuto=planFirst||(window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches);
      if(sceneReady){
        $('filmAction').addEventListener('click',function(){
          if(tour){stopTour(false);return;}
          $('viewer').scrollIntoView({block:'start',behavior:'smooth'});startTour(true);
        });
        if(!noAuto)startTour(true);
      }else if(window.HovliCinema){
        $('viewer').classList.add('hidden');
        $('mobileMotion').classList.add('hidden');
        $('filmFallback').hidden=false;
        HovliCinema.mount($('filmCanvas'),$('filmAction'),layout,state,!noAuto);
      }
      if(cinemaPreset.rural){
        $('catalogFilmBack').href='./#qishloq-uylar';
        $('ruralPlanActions').hidden=false;
        function showRuralDrawing(kind,doScroll){
          if(tour)stopTour(false);
          if(!sceneReady&&$('filmAction').getAttribute('aria-pressed')==='true')$('filmAction').click();
          $('ruralPlanPanel').hidden=false;
          $('ruralPlanTitle').textContent=kind==='yard'?'Hovlining bosh rejasi':'Uyning xonalar rejasi';
          $('ruralPlanDrawing').innerHTML=kind==='yard'?sitePlanSVG(layout):housePlanSVG(layout,0);
          $('ruralYardBtn').setAttribute('aria-pressed',String(kind==='yard'));
          $('ruralRoomsBtn').setAttribute('aria-pressed',String(kind==='rooms'));
          if(doScroll)$('ruralPlanPanel').scrollIntoView({block:'start',behavior:'smooth'});
        }
        $('ruralYardBtn').onclick=function(){showRuralDrawing('yard',true);};
        $('ruralRoomsBtn').onclick=function(){showRuralDrawing('rooms',true);};
        if(planFirst){showRuralDrawing('yard',false);requestAnimationFrame(function(){$('ruralPlanPanel').scrollIntoView({block:'start'});});}
      }
    }
    if (/[?&]s=/.test(location.search) && !autoPdf) {
      try { history.replaceState(null, '', location.pathname + location.hash); } catch (e) { /* */ }
      toast('📂 Mijoz loyihasi ochildi', 2600);
    }
    if (autoPdf) {
      setTimeout(function () {
        try { history.replaceState(null, '', location.pathname); } catch (e) { /* */ }
        generatePDF();
      }, 1200);
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();

  // Diagnostika uchun (brauzer konsolida)
  window.HovliApp = {
    getState: function () { return clone(state); },
    getLayout: function () { return layout; },
    getCalc: function () { return calc; },
    setPlanMode: function (on) { setPlanMode(on); },
    payload: function () { return buildPayload('Test', '+998900000000', ''); },
    rinfo: function () { return { calls: renderer.info.render.calls, tris: renderer.info.render.triangles, geos: renderer.info.memory.geometries }; },
    walk: function (fi, ri) { enterWalk(fi, ri); },
    unwalk: function () { exitWalk(); },
    setCam: function (p, t) { camera.position.set(p[0], p[1], p[2]); controls.target.set(t[0], t[1], t[2]); controls.update(); needsRender = true; },
    camPos: function () { return camera.position.toArray().map(function (v) { return Math.round(v * 10) / 10; }); },
    tourAt: function (p) { if (!tour) startTour(); if (tour) tour.t0 = performance.now() - p * tour.dur; }
  };
})();
