/* =====================================================================
   presets.js — tayyor loyihalar katalogi (faqat ma'lumot, DOM va 3D yo'q).
   Global obyekt: window.HovliPresets. Testlar ham shu faylni o'qiydi.
   ===================================================================== */
(function () {
  'use strict';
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

  window.HovliPresets = { list: PRESETS, byId: PRESET_BY_ID, fields: PRESET_FIELDS, defaults: PRESET_DEFAULTS };
})();
