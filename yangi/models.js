/* =====================================================================
   models.js — Hovli joylashuvi (layout) va Three.js 3D modellar
   Tashqi .glb fayllarsiz: barcha binolar kod orqali yasaladi.
   Global obyektlar: window.HovliLayout, window.HovliModels
   ===================================================================== */
(function () {
  'use strict';

  /* ------------------------------------------------------------------
     Yordamchi funksiyalar
  ------------------------------------------------------------------ */
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function r1(v) { return Math.round(v * 10) / 10; }
  function lerp(a, b, t) { return a + (b - a) * t; }

  /* ==================================================================
     1. HOVLI JOYLASHUVI (LAYOUT)
     Koordinatalar: X — yer eni bo'ylab (chap -> o'ng),
                    Z — yer bo'yi bo'ylab. +Z = ko'cha tomoni (old),
                    -Z = hovlining orqa (xo'jalik) qismi.
     Barcha o'lchamlar metrda.
  ================================================================== */

  /* ------------------------------------------------------------------
     Uy dasturi (xonalar ro'yxati) — parametrlar bo'yicha avtomatik:
     qavatlar soni, yotoqxonalar soni, kabinet, garderob, o'lcham sinfi.
     Har bir xona: nominal eni (w, metrda), derazalar soni (win) va belgilar.
  ------------------------------------------------------------------ */
  var OUTER_T = 0.38;   // tashqi devor qalinligi (1.5 g'isht)
  var INNER_T = 0.25;   // ichki devor qalinligi (1 g'isht)
  var CORRIDOR = 1.5;   // koridor eni
  var SIZE_K = { compact: 0.88, standard: 1.0, spacious: 1.15 };
  var SIZE_NAMES = { compact: 'Ixcham', standard: 'O‘rtacha', spacious: 'Keng' };

  function R(name, w, opts) {
    var r = { name: name, w: w, win: 1 };
    Object.keys(opts || {}).forEach(function (k) { r[k] = opts[k]; });
    return r;
  }
  function sumW(row) { return row.reduce(function (s, r) { return s + r.w; }, 0); }

  /* Qatorlar uzunligini tenglash: uzun qatordan yotoqxonani qisqa qatorga ko'chiradi */
  function balanceRows(a, b) {
    for (var g = 0; g < 8; g++) {
      var sa = sumW(a), sb = sumW(b);
      var from = sa > sb ? a : b, to = sa > sb ? b : a;
      var diff = Math.abs(sa - sb);
      var idx = -1;
      for (var i = from.length - 1; i >= 0; i--) {
        var r0 = from[i];
        if (r0.fixed || r0.entry || /asosiy|Mehmonxona|Oshxona/.test(r0.name)) continue;
        if (r0.w * 1.05 < diff) { idx = i; break; }
      }
      if (idx < 0) break;
      to.push(from.splice(idx, 1)[0]);
    }
  }

  /**
   * Uy dasturini tuzadi.
   * @param {{houseType:string, bedrooms:number, kabinet:boolean, garderob:boolean}} p
   * @returns {Array<{street:Array, yard:Array}>} qavatlar
   */
  function houseProgram(p) {
    var bed = clamp(Math.round(p.bedrooms || 3), 1, 6);
    var two = p.houseType === '2floor';
    var floors = [];
    if (!two) {
      var street = [], yard = [];
      for (var i = 1; i <= bed; i++) {
        street.push(i === 1 && bed >= 3 ? R('Yotoqxona 1 (asosiy)', 4.6) : R('Yotoqxona ' + i, 3.8));
      }
      if (bed >= 3) street.push(R('Sanuzel 2', 2.2, { small: true }));
      if (p.garderob) street.push(R('Garderob', 2.0, { win: 0 }));
      yard.push(R('Mehmonxona', bed >= 4 ? 6.4 : 5.6, { win: 2 }));
      yard.push(R('Dahliz', 2.2, { win: 0, entry: true }));
      yard.push(R('Oshxona-yemakxona', bed >= 4 ? 5.2 : 4.6));
      yard.push(R('Sanuzel', 2.3, { small: true }));
      yard.push(R('Qozonxona', 2.0, { small: true }));
      if (p.kabinet) yard.push(R('Kabinet', 3.2));
      if (p.tight) {
        // juda tor yer: qozonxonasiz, oshxona va sanuzel ko'cha qatoriga o'tadi
        street = street.filter(function (r) { return !/Sanuzel 2|Garderob/.test(r.name); });
        yard = yard.filter(function (r) { return /Mehmonxona|Dahliz/.test(r.name); });
        street.push(R('Oshxona', 3.0), R('Sanuzel', 2.0, { small: true }));
      } else balanceRows(street, yard);
      floors.push({ street: street, yard: yard });
    } else {
      var guest = bed >= 4;
      var up = bed - (guest ? 1 : 0);
      var s1 = [R('Zina', 2.6, { stairs: true, fixed: true })];
      if (guest) s1.push(R('Yotoqxona (mehmon)', 3.8));
      if (p.kabinet && !guest) s1.push(R('Kabinet', 3.2));
      s1.push(R('Sanuzel', 2.3, { small: true }));
      if (!p.tight) s1.push(R('Qozonxona', 2.0, { small: true }));
      var y1 = [
        R('Mehmonxona', up >= 4 ? 6.6 : 5.8, { win: 2 }),
        R('Dahliz', 2.4, { win: 0, entry: true }),
        R('Oshxona-yemakxona', up >= 4 ? 5.4 : 5.0)
      ];
      if (p.kabinet && guest) y1.push(R('Kabinet', 3.2));
      var s2 = [R('Zina', 2.6, { stairs: true, fixed: true })], y2 = [];
      for (var j = 1; j <= up; j++) {
        var room = j === 1 ? R('Yotoqxona 1 (asosiy)', 4.6) : R('Yotoqxona ' + (j + (guest ? 1 : 0)), 3.8);
        (j % 2 ? s2 : y2).push(room);
      }
      s2.push(R('Sanuzel', 2.3, { small: true }));
      if (up >= 3) y2.push(R('Sanuzel 2', 2.2, { small: true }));
      if (p.garderob) y2.push(R('Garderob', 2.0, { win: 0 }));
      if (!y2.length) y2.push(R('Zal (hol)', 3.6));
      balanceRows(s2, y2);
      // zina har doim ko'cha qatorining boshida (ikkala qavatda bir joyda)
      s2.sort(function (a, b) { return (b.stairs ? 1 : 0) - (a.stairs ? 1 : 0); });
      if (!y2.length) y2.push(R('Zal (hol)', 3.6));
      y2[0].terrace = true;   // terrasa (ayvon usti)ga chiqish eshigi
      floors.push({ street: s1, yard: y1 }, { street: s2, yard: y2 });
    }
    return floors;
  }

  /**
   * Uy xonalarini hisoblaydi (uyning lokal koordinatalarida).
   * x: [-w/2, w/2], z: [-d/2 (hovli/ayvon tomoni), d/2 (ko'cha tomoni)]
   * @param {object} p        — uy parametrlari
   * @param {number} maxW     — uy uchun ruxsat etilgan maksimal eni (m)
   * @param {number} targetD  — (ixtiyoriy) zich yerda kichraytirilgan chuqurlik
   */
  /**
   * Milliy (bir qatorli) uy: xonalar yonma-yon, har biri ayvonga ochiladi, koridor yo'q.
   * Foydalanuvchi xonalar ro'yxatini (nomi, sof eni, sof chuqurligi) beradi.
   * Chuqurligi kichik xonalarning orqasida sanuzel / kladovka hosil bo'ladi.
   */
  var BACK_NAMES = ['Sanuzel', 'Kladovka', 'Qozonxona', 'Kladovka 2', 'Kladovka 3', 'Kladovka 4', 'Kladovka 5', 'Kladovka 6'];
  function defaultMilliyRooms() {
    return [
      { name: 'Kichik xona 1', w: 4, d: 4 },
      { name: 'Mehmonxona 1', w: 4, d: 6 },
      { name: 'Mehmonxona 2', w: 4, d: 6 },
      { name: 'Kichik xona 2', w: 4, d: 4 }
    ];
  }
  function computeRoomsMilliy(p) {
    var list = (p.milliyRooms && p.milliyRooms.length ? p.milliyRooms : defaultMilliyRooms()).map(function (r) {
      return { name: String(r.name || 'Xona').slice(0, 24), w: clamp(Number(r.w) || 4, 2.0, 9), d: clamp(Number(r.d) || 5, 2.5, 9) };
    });
    var n = list.length, IT = INNER_T;
    // Uy shakli: qator (to'g'ri), P (ikki chetida old qanot), G (bir chetida qanot)
    var shape = p.shape === 'P' && n >= 3 ? 'P' : (p.shape === 'G' && n >= 2 ? 'G' : 'qator');
    var A = clamp(Number(p.ayvonD) || 2.8, 1.5, 4);
    var isWing = function (i) { return shape === 'P' ? (i === 0 || i === n - 1) : (shape === 'G' ? i === 0 : false); };
    var dMax = list.reduce(function (m2, r, i) { return Math.max(m2, isWing(i) ? r.d - A : r.d); }, 3);
    var iw = list.reduce(function (t, r) { return t + r.w; }, 0) + (n - 1) * IT;
    var id = dMax;
    var ix0 = -iw / 2, ix1 = iw / 2, iz0 = -id / 2, iz1 = id / 2;
    var rooms = [], walls = [], backIdx = 0, totalArea = 0, interiorDoors = 0;
    var x = ix0;
    list.forEach(function (r, i) {
      var x0 = i === 0 ? ix0 : x;
      var x1 = i === n - 1 ? ix1 : x0 + r.w + (i === 0 ? IT / 2 : IT);
      var wing = isWing(i);
      var rz0 = wing ? iz0 - A : iz0;
      var hasBack = iz1 - (rz0 + r.d) >= 1.2;
      var zSplit = hasBack ? rz0 + r.d + IT / 2 : iz1;
      rooms.push({ name: r.name, x0: x0, x1: x1, z0: rz0, z1: zSplit, row: 'yard', side: 'yard', win: 2, door: !wing, wing: wing, wingSide: wing ? (i === 0 ? -1 : 1) : 0 });
      if (hasBack) {
        var bn = BACK_NAMES[backIdx++] || 'Kladovka';
        rooms.push({ name: bn, x0: x0, x1: x1, z0: zSplit, z1: iz1, row: 'street', side: 'street', win: 1, small: true });
        walls.push({ x0: x0, z0: zSplit, x1: x1, z1: zSplit, gaps: [{ c: (x0 + x1) / 2, w: 0.8 }] });
        interiorDoors++;
      }
      if (i > 0) walls.push({ x0: x0, z0: iz0, x1: x0, z1: iz1, gaps: [] });
      x = x1;
    });
    rooms.forEach(function (r) {
      var eps = 0.01;
      var nw = (r.x1 - r.x0) - (r.x0 > ix0 + eps ? IT / 2 : 0) - (r.x1 < ix1 - eps ? IT / 2 : 0);
      var nd = (r.z1 - r.z0) - (r.z0 > iz0 + eps ? IT / 2 : 0) - (r.z1 < iz1 - eps ? IT / 2 : 0);
      r.netW = r1(nw); r.netD = r1(nd); r.area = r1(nw * nd);
      totalArea += nw * nd;
    });
    var interiorLen = walls.reduce(function (s2, wl) { return s2 + Math.hypot(wl.x1 - wl.x0, wl.z1 - wl.z0); }, 0);
    var windows = rooms.reduce(function (s2, r) { return s2 + (r.win || 0); }, 0);
    var bedrooms = list.filter(function (r) { return !/Mehmon|Dahliz|Oshxona|Kladovka|Sanuzel/i.test(r.name); }).length;
    return {
      floors: [{ index: 0, rooms: rooms, walls: walls, interiorLen: interiorLen, doors: interiorDoors + n - 1, windows: windows }],
      inner: { x0: ix0, x1: ix1, z0: iz0, z1: iz1 },
      w: iw + 2 * OUTER_T,
      d: id + 2 * OUTER_T,
      squeezed: false,
      milliy: true,
      shape: shape,
      wingA: shape === 'qator' ? 0 : A,
      wings: rooms.filter(function (r) { return r.wing; }).map(function (r) { return { side: r.wingSide, x0: r.x0, x1: r.x1 }; }),
      totalArea: r1(totalArea),
      bedrooms: bedrooms,
      builtArea: 0, density: 0
    };
  }

  function computeRooms(p, maxW, targetD) {
    if (p.houseType === 'milliy') return computeRoomsMilliy(p);
    var k = SIZE_K[p.sizeClass] || 1;
    var prog = houseProgram(p);
    var rowStreet = 4.2 * k, rowYard = 5.0 * k;
    var maxRow = 0;
    prog.forEach(function (fl) {
      maxRow = Math.max(maxRow, sumW(fl.street) * k, sumW(fl.yard) * k);
    });
    var iw = maxRow, squeeze = 1;
    if (maxW && iw + 2 * OUTER_T > maxW) {
      squeeze = Math.max(0.3, (maxW - 2 * OUTER_T) / iw);
      iw = Math.max(4, maxW - 2 * OUTER_T);
    }
    var id = rowStreet + CORRIDOR + rowYard;
    if (targetD && targetD - 2 * OUTER_T < id - 0.01) {
      var fd = Math.max(0.5, (targetD - 2 * OUTER_T - CORRIDOR) / (rowStreet + rowYard));
      rowStreet *= fd; rowYard *= fd;
      id = rowStreet + CORRIDOR + rowYard;
    }
    var ix0 = -iw / 2, ix1 = iw / 2, iz0 = -id / 2, iz1 = id / 2;
    var zStreet0 = iz1 - rowStreet;
    var zCorr0 = zStreet0 - CORRIDOR;
    var floors = [];
    var totalArea = 0;

    prog.forEach(function (fl, fi) {
      var rooms = [], walls = [];
      function placeRow(list, z0, z1, rowName) {
        var fixedSum = 0, flexSum = 0;
        var fixedW = function (r) { return Math.max(2.0, r.w * k * Math.min(1, squeeze)); };   // zina 2 m dan toraymaydi
        list.forEach(function (r) { if (r.fixed) fixedSum += fixedW(r); else flexSum += r.w; });
        var rest = Math.max(iw - fixedSum, 1);
        // kichik xonalar (sanuzel, dahliz, qozonxona) me'yoriy minimal enidan torayib ketmasin
        var minOf = function (r) { return r.entry ? 1.9 : (r.small ? (/Qozonxona/.test(r.name) ? 1.6 : 1.8) : 0); };
        var widths = list.map(function (r) { return r.fixed ? fixedW(r) : rest * r.w / flexSum; });
        var lockSum = 0, freeFlex = 0;
        list.forEach(function (r, i2) {
          if (!r.fixed && minOf(r) && widths[i2] < minOf(r)) { widths[i2] = minOf(r); lockSum += widths[i2]; r._lock = true; }
          else if (!r.fixed) freeFlex += r.w;
        });
        if (lockSum > 0 && freeFlex > 0) {
          var rest2 = Math.max(rest - lockSum, 1);
          list.forEach(function (r, i2) { if (!r.fixed && !r._lock) widths[i2] = rest2 * r.w / freeFlex; });
        }
        list.forEach(function (r) { delete r._lock; });
        var x = ix0;
        list.forEach(function (r, idx) {
          var rw = widths[idx];
          var x1 = idx === list.length - 1 ? ix1 : x + rw;
          rooms.push({
            name: r.name, x0: x, x1: x1, z0: z0, z1: z1, row: rowName,
            win: r.win, side: rowName, entry: !!r.entry, stairs: !!r.stairs,
            small: !!r.small, terrace: !!r.terrace
          });
          if (idx > 0) walls.push({ x0: x, z0: z0, x1: x, z1: z1, gaps: [] });
          x = x1;
        });
      }
      placeRow(fl.street, zStreet0, iz1, 'street');
      placeRow(fl.yard, iz0, zCorr0, 'yard');
      rooms.push({ name: 'Koridor', x0: ix0, x1: ix1, z0: zCorr0, z1: zStreet0, row: 'corr', win: 0, side: null, corridor: true });

      function gapsFor(row) {
        return rooms.filter(function (r) { return r.row === row; }).map(function (r) {
          var gw = (r.entry || r.stairs) ? Math.min(r.x1 - r.x0 - 0.3, 1.6) : 0.9;
          return { c: (r.x0 + r.x1) / 2, w: gw };
        });
      }
      walls.push({ x0: ix0, z0: zStreet0, x1: ix1, z1: zStreet0, gaps: gapsFor('street') });
      walls.push({ x0: ix0, z0: zCorr0, x1: ix1, z1: zCorr0, gaps: gapsFor('yard') });

      rooms.forEach(function (r) {
        var eps = 0.01;
        var nw = (r.x1 - r.x0) - (r.x0 > ix0 + eps ? INNER_T / 2 : 0) - (r.x1 < ix1 - eps ? INNER_T / 2 : 0);
        var nd = (r.z1 - r.z0) - (r.z0 > iz0 + eps ? INNER_T / 2 : 0) - (r.z1 < iz1 - eps ? INNER_T / 2 : 0);
        r.netW = r1(nw); r.netD = r1(nd); r.area = r1(nw * nd);
        totalArea += nw * nd;
      });

      var interiorLen = walls.reduce(function (s, wl) { return s + Math.hypot(wl.x1 - wl.x0, wl.z1 - wl.z0); }, 0);
      var doors = rooms.filter(function (r) { return r.row !== 'corr' && !r.entry && !r.stairs; }).length;
      var windows = rooms.reduce(function (s, r) { return s + (r.win || 0); }, 0);
      floors.push({ index: fi, rooms: rooms, walls: walls, interiorLen: interiorLen, doors: doors, windows: windows });
    });
    var bedrooms = 0;
    floors.forEach(function (fl) { fl.rooms.forEach(function (r) { if (/Yotoqxona/.test(r.name)) bedrooms++; }); });
    return {
      floors: floors,
      inner: { x0: ix0, x1: ix1, z0: iz0, z1: iz1 },
      w: iw + 2 * OUTER_T,
      d: id + 2 * OUTER_T,
      squeezed: floors.some(function (fl) {
        return fl.rooms.some(function (r) {
          return (/Yotoqxona/.test(r.name) && r.netW < 2.75) || (/Mehmonxona/.test(r.name) && r.netW < 3.6);
        });
      }),
      totalArea: r1(totalArea),
      bedrooms: bedrooms,
      sizeName: SIZE_NAMES[p.sizeClass] || SIZE_NAMES.standard
    };
  }

  function houseParams(s) {
    return {
      houseType: s.houseType, bedrooms: s.bedrooms || 3, sizeClass: s.sizeClass || 'standard',
      kabinet: !!s.kabinet, garderob: !!s.garderob, milliyRooms: s.milliyRooms,
      shape: s.milliyShape || 'qator', tight: !!s.tight
    };
  }

  /* Bo'sh oraliqlar: [a,b] dan band oraliqlarni chiqarib tashlaydi */
  function freeIntervals(a, b, occ) {
    var list = occ.slice().sort(function (p, q) { return p[0] - q[0]; });
    var out = [], cur = a;
    list.forEach(function (o) {
      if (o[0] > cur) out.push([cur, Math.min(o[0], b)]);
      cur = Math.max(cur, o[1]);
    });
    if (cur < b) out.push([cur, b]);
    return out.filter(function (x) { return x[1] - x[0] > 0.2; });
  }

  /**
   * Butun hovli joylashuvini hisoblaydi.
   * @param {object} s — ilova holati (state)
   */
  function computeLayout(s) {
    var W = s.width, D = s.depth, b = s.buildings;
    var two = s.houseType === '2floor';   // 'milliy' — 1 qavatli bir qatorli uy
    var m = 1.0;                       // devordan (zabor) ichki chekinish
    var innerW = W - 2 * m;
    var res = {
      W: W, D: D, sotix: r1(W * D / 100), margin: m,
      items: {}, warnings: [], crowded: false, severe: false,
      builtArea: 0, density: 0
    };

    /* --- Naves (mashina turargohi) --- */
    var gar = null;
    if (b.garage) gar = { closed: s.garageClosed === true, w: clamp(innerW * 0.25, 3.2, 4.0), d: clamp(D * 0.2, 4.8, 6.0) };

    /* --- Darvoza --- */
    var gateW = clamp(innerW * 0.22, 3.0, 3.6);
    var kalitkaW = 1.0;

    /* --- Asosiy uy --- */
    var house = null;
    if (b.house) {
      var hp = houseParams(s);
      var availW = Math.max(6.0, innerW - (gar ? gar.w + 0.6 : 3.4));
      var nominal = computeRooms(hp, availW);
      house = { w: nominal.w, d: nominal.d, ayvon: two ? 2.4 : 2.8, hp: hp, maxW: availW, squeezed: nominal.squeezed };
      // Milliy uy ko'cha eniga sig'masa — hovlining chap yonida, ayvoni hovliga qaragan holda joylashadi
      house.rot = !!(nominal.milliy && nominal.w > availW);
    }

    var hasMid = !!(b.kitchen || b.bath);
    var dims = {
      setback: clamp(D * 0.08, 1.5, 6.0),
      hd: house ? (house.rot ? house.w : house.d) : 0,
      ay: house && !house.rot ? house.ayvon : 0,
      mid: hasMid ? 5.0 : 0,
      back: b.barn ? 5.0 : 0,
      garden: Math.max(b.garden && !(house && house.rot) ? 3.0 : 0, b.pool ? 5.2 : 0, b.besedka ? 4.8 : 0),
      gap: 1.5
    };
    function frontDepth(d) {
      if (house) return Math.max(d.setback + d.hd + d.ay, gar ? gar.d + 0.5 : 0);
      return gar ? gar.d + 0.5 : 0;
    }
    function total(d) {
      var t = frontDepth(d);
      if (d.garden > 0) t += d.gap + d.garden;
      if (d.mid > 0) t += d.gap + d.mid;
      if (d.back > 0) t += d.gap + d.back;
      return t + m;
    }

    var need = total(dims);
    if (need > D) {
      res.crowded = true;
      var mins = {
        setback: 1.0,
        hd: house ? (house.rot ? house.w : (house.hp.houseType === 'milliy' ? house.d : house.d * 0.82)) : 0,
        ay: house && !house.rot ? 1.8 : 0,
        mid: hasMid ? 3.5 : 0,
        back: b.barn ? 3.5 : 0,
        garden: 0,
        gap: 1.0
      };
      var tmin = total(mins);
      if (tmin <= D) {
        var t = (need - D) / (need - tmin);
        Object.keys(dims).forEach(function (k) { dims[k] = lerp(dims[k], mins[k], t); });
      } else {
        res.severe = true;
        var f = (D - m) / (tmin - m);
        Object.keys(mins).forEach(function (k) { dims[k] = mins[k] * f; });
        if (gar) gar.d = Math.min(gar.d, frontDepth(dims) - 0.3);
      }
    }
    if (house) {
      if (!house.rot) house.ayvon = dims.ay;
      if (!house.rot && house.hp.houseType !== 'milliy' && dims.hd < house.d - 0.01) {
        var shr = computeRooms(house.hp, house.maxW, dims.hd);
        house.w = shr.w; house.d = shr.d;
      }
    }
    if (gar) gar.d = Math.max(3.0, Math.min(gar.d, Math.max(frontDepth(dims) - 0.5, 3.0)));

    /* --- Joylashtirish --- */
    var zFront = D / 2;
    var gateX;
    if (gar) {
      gar.x0 = W / 2 - m - gar.w; gar.x1 = W / 2 - m;
      gar.z1 = zFront - 0.4; gar.z0 = gar.z1 - gar.d;
      gateX = (gar.x0 + gar.x1) / 2;
      res.items.garage = gar;
    } else {
      gateX = W / 2 - m - gateW / 2 - 0.3;
    }
    res.gate = { x: gateX, w: gateW, kalitkaX: gateX - gateW / 2 - 0.4 - kalitkaW / 2, kalitkaW: kalitkaW, darvozaxona: !!b.garage };

    var fd = frontDepth(dims);
    var zFrontBottom = zFront - fd;          // old qism tugaydigan chiziq

    if (house) {
      var regionX0 = -W / 2 + m;
      var regionX1 = gar ? gar.x0 - 0.6 : res.gate.kalitkaX - kalitkaW / 2 - 0.3;
      var cx = (regionX0 + regionX1) / 2;
      if (regionX1 - regionX0 < house.w) cx = regionX0 + house.w / 2;
      if (house.rot) {
        house.fx0 = -W / 2 + m;
        house.fx1 = house.fx0 + house.d;
        house.fz1 = zFront - dims.setback;
        house.fz0 = house.fz1 - house.w;
        house.x = (house.fx0 + house.fx1) / 2;
        house.z = (house.fz0 + house.fz1) / 2;
        house.z1 = house.fz1; house.z0 = house.fz0;
        house.ayvonZ0 = house.fz0;
        house.ax0 = house.fx1; house.ax1 = house.fx1 + house.ayvon; house.az0 = house.fz0; house.az1 = house.fz1;
      } else {
        house.x = cx;
        house.z1 = zFront - dims.setback;        // ko'cha tomondagi devor
        house.z0 = house.z1 - house.d;           // hovli tomondagi devor
        house.z = (house.z0 + house.z1) / 2;
        house.ayvonZ0 = house.z0 - house.ayvon;
        house.fx0 = house.x - house.w / 2; house.fx1 = house.x + house.w / 2; house.fz0 = house.z0; house.fz1 = house.z1;
        house.ax0 = house.fx0; house.ax1 = house.fx1; house.az0 = house.ayvonZ0; house.az1 = house.z0;
      }
      house.type = s.houseType;
      house.floorsCount = two ? 2 : 1;
      house.hp.ayvonD = house.ayvon;
      house.rooms = computeRooms(house.hp, house.maxW, house.d);
      house.area = house.rooms.totalArea;
      res.items.house = house;
    }

    var zBackEdge = -D / 2 + m;
    var cursor = zFrontBottom;

    /* Orqa qism: molxona + omborxona */
    if (b.barn) {
      var bw = clamp(innerW * 0.45, 4.0, 9.0);
      var ow = clamp(innerW * 0.25, 3.0, 5.0);
      if (bw + ow + 0.5 > innerW) { var k = (innerW - 0.5) / (bw + ow); bw *= k; ow *= k; }
      var barn = {
        x0: -W / 2 + m, x1: -W / 2 + m + bw, z0: zBackEdge, z1: zBackEdge + dims.back,
        omborX0: -W / 2 + m + bw, omborX1: -W / 2 + m + bw + ow, material: s.barnMaterial
      };
      barn.w = bw; barn.ow = ow; barn.d = dims.back;
      res.items.barn = barn;
    }
    var backTop = b.barn ? zBackEdge + dims.back : zBackEdge;

    /* O'rta qism: oshxona + tandir, hammom */
    var midZ1 = null, midZ0 = null;
    if (hasMid) {
      midZ1 = zFrontBottom - dims.gap - (dims.garden > 0 ? dims.garden + dims.gap : 0);
      // bog' bo'sh joyni egallasin: o'rta qatorni orqa qatorga yaqinlashtiramiz
      var freeBelow = (midZ1 - dims.mid) - (backTop + (b.barn ? dims.gap : 0));
      if (freeBelow > 0 && b.garden) midZ1 -= freeBelow * 0.5;
      midZ0 = midZ1 - dims.mid;
      if (b.kitchen) {
        var kw = clamp(innerW * 0.4, 5.0, 8.0);
        res.items.kitchen = { x0: -W / 2 + m, x1: -W / 2 + m + kw, z0: midZ0, z1: midZ1, w: kw, d: dims.mid };
      }
      if (b.bath) {
        var aw = 2.6, ad = Math.min(dims.mid, 2.8);
        res.items.bath = { x0: W / 2 - m - aw, x1: W / 2 - m, z0: midZ1 - ad, z1: midZ1, w: aw, d: ad };
      }
      cursor = midZ0;
    }

    /* Bog', basseyn, shiypon (besedka) va uzum ishkomi */
    if (b.garden || b.pool || b.besedka) {
      var gz1 = zFrontBottom - dims.gap * 0.6;
      var gz0 = hasMid ? midZ1 + dims.gap * 0.6 : backTop + (b.barn ? dims.gap : 0.5);
      var gx0 = -W / 2 + m + 0.3, gx1 = W / 2 - m - 0.3;
      var depthG = gz1 - gz0;
      var occ = [];
      if (b.pool) {
        if (depthG >= 4.4 && gx1 - gx0 >= 8) {
          var pl = clamp((gx1 - gx0) * 0.35, 5, 9), pd = clamp(depthG - 1.4, 3, 4.5);
          var pz = (gz0 + gz1) / 2;
          var pool = { x0: gx0 + 0.9, x1: gx0 + 0.9 + pl, z0: pz - pd / 2, z1: pz + pd / 2, w: pl, d: pd };
          res.items.pool = pool;
          occ.push([pool.x0 - 0.9, pool.x1 + 0.9]);
        } else {
          res.warnings.push({ level: 'info', text: 'Basseyn uchun joy yetmaydi: uy va orqa binolar orasida kamida 4,5 m bo\u2018sh joy kerak. Yer bo\u2018yini kattalashtiring yoki 2 qavatli uy tanlang.' });
        }
      }
      if (b.besedka) {
        var bsz = clamp(Math.min(depthG - 1.0, 4.5), 3, 4.5);
        var bes = { x0: gx1 - 0.6 - bsz, x1: gx1 - 0.6, z0: (gz0 + gz1) / 2 - bsz / 2, z1: (gz0 + gz1) / 2 + bsz / 2, w: bsz, d: bsz };
        if (depthG >= 3.6 && !(res.items.pool && bes.x0 < res.items.pool.x1 + 1.2)) {
          res.items.besedka = bes;
          occ.push([bes.x0 - 0.8, bes.x1 + 0.8]);
        } else {
          res.warnings.push({ level: 'info', text: 'Shiypon (besedka) uchun joy yetmaydi. Yer o\u2018lchamini kattalashtiring yoki boshqa binoni o\u2018chiring.' });
        }
      }
      if (b.garden) {
        var g = { x0: gx0, x1: gx1, z0: gz0, z1: gz1, trees: [] };
        var free = freeIntervals(gx0, gx1, occ).sort(function (p, q) { return (q[1] - q[0]) - (p[1] - p[0]); });
        var best = free[0];
        if (depthG >= 2.5 && best && best[1] - best[0] >= 3.5) {
          var iwid = Math.min(8.0, (best[1] - best[0]) - 1.0);
          var pref = house ? house.x : (best[0] + best[1]) / 2;
          var icx = clamp(pref, best[0] + iwid / 2 + 0.3, best[1] - iwid / 2 - 0.3);
          g.ishkom = { x0: icx - iwid / 2, x1: icx + iwid / 2, z0: gz0 + 0.3, z1: Math.min(gz1 - 0.3, gz0 + 0.3 + Math.min(depthG - 0.6, 6.0)) };
          occ.push([g.ishkom.x0 - 1.0, g.ishkom.x1 + 1.0]);
        } else if (hasMid) {
          var lx = res.items.kitchen ? res.items.kitchen.x1 + 0.6 : -W / 2 + m + 0.5;
          var rx = res.items.bath ? res.items.bath.x0 - 0.6 : W / 2 - m - 0.5;
          if (rx - lx >= 3) g.ishkom = { x0: lx, x1: Math.min(rx, lx + 8), z0: midZ0 + 0.3, z1: midZ1 - 0.3 };
        }
        var treeSpots = [];
        if (depthG >= 2.0) {
          var zc = (gz0 + gz1) / 2;
          freeIntervals(gx0, gx1, occ).forEach(function (iv) {
            for (var tx = iv[0] + 1.2; tx <= iv[1] - 1.0; tx += 3.2) treeSpots.push([tx, zc]);
          });
        }
        if (!b.barn) {
          var zb = -D / 2 + m + 1.6;
          if (!hasMid || zb < (midZ0 || 0) - 1.6) {
            for (var bx = -W / 2 + m + 1.5; bx < W / 2 - m - 1.0; bx += 3.5) treeSpots.push([bx, zb]);
          }
        } else {
          for (var bx2 = res.items.barn.omborX1 + 1.5; bx2 < W / 2 - m - 1.0; bx2 += 3.2) treeSpots.push([bx2, zBackEdge + 1.8]);
        }
        g.trees = treeSpots.slice(0, 18);
        res.items.garden = g;
      }
    }

    /* --- Zichlik va ogohlantirishlar --- */
    var built = 0;
    if (house) built += house.w * (house.d + house.ayvon);
    if (gar) built += gar.w * gar.d;
    if (res.items.kitchen) built += res.items.kitchen.w * res.items.kitchen.d;
    if (res.items.bath) built += res.items.bath.w * res.items.bath.d;
    if (res.items.barn) built += (res.items.barn.w + res.items.barn.ow) * res.items.barn.d;
    if (res.items.pool) built += res.items.pool.w * res.items.pool.d;
    if (res.items.besedka) built += res.items.besedka.w * res.items.besedka.d;
    res.builtArea = r1(built);
    res.density = built / (W * D);

    var cnt = ['house', 'kitchen', 'barn', 'garage', 'bath', 'garden'].filter(function (k) { return b[k]; }).length;
    var sotixTxt = String(res.sotix).replace('.', ',');
    if (res.crowded || res.density > 0.5 || (res.sotix <= 4.5 && cnt >= 5)) {
      if (!two && b.house) {
        res.warnings.push({ level: 'warn', text: sotixTxt + ' sotix yerga barcha binolar zich joylashadi, 2 qavatli uy qurish' + (b.barn ? ' yoki molxonani ixchamlashtirish' : ' yoki ba’zi binolardan voz kechish') + ' tavsiya etiladi.' });
      } else {
        res.warnings.push({ level: 'warn', text: sotixTxt + ' sotix yerga barcha binolar zich joylashadi, ' + (b.barn ? 'molxonani ixchamlashtirish yoki ' : '') + 'ba’zi binolardan voz kechish tavsiya etiladi.' });
      }
    }
    if (res.severe) {
      res.warnings.push({ level: 'danger', text: 'Yer bo‘yi tanlangan binolar uchun juda kichik: binolar me’yoriy minimal o‘lchamdan ham kichraytirildi. Bir nechta binoni o‘chirib qo‘ying yoki yer o‘lchamini kattalashtiring.' });
    }
    if (house && res.items.barn) {
      var dist = (house.ayvonZ0) - res.items.barn.z1;
      res.barnDistance = r1(dist);
      if (dist < 10) {
        res.warnings.push({ level: 'info', text: 'Molxona yashash uyidan atigi ' + String(r1(Math.max(dist, 0))).replace('.', ',') + ' m uzoqlikda. Sanitariya talablariga ko‘ra kamida 10–15 m masofa tavsiya etiladi.' });
      }
    }
    if (house && house.rooms.squeezed) {
      res.warnings.push({ level: 'warn', text: 'Tanlangan xonalar soni yer eniga sig\u2018maydi \u2014 xonalar torayib qoldi. 2 qavatli loyiha, kamroq xona yoki enliroq yer tavsiya etiladi.' });
    }
    if (W < 10) {
      res.warnings.push({ level: 'info', text: 'Yer eni ' + String(r1(W)).replace('.', ',') + ' m — juda tor. Uyni yer bo‘yi bo‘ylab cho‘zilgan (uzun) loyihada qurish maqsadga muvofiq.' });
    }
    return res;
  }

  /* ------------------------------------------------------------------
     Rejaning buzilmas qoidalari (invariantlar).
     computeLayout() joylashtiradi, findIssues() tekshiradi, fitLayout()
     esa sig'magan narsani rejadan olib tashlab, buni ochiq aytadi.
     Natijada chizma, smeta va 3D hech qachon quruvga yaroqsiz rejani ko'rsatmaydi.
  ------------------------------------------------------------------ */
  var MIN_ROOM = 1.2, MIN_BUILDING = 2.0, EPS_FIT = 0.05;
  var BUILDING_PRIORITY = ['kitchen', 'garage', 'barn', 'bath', 'garden', 'besedka', 'pool'];
  var BUILDING_LABEL = { kitchen: 'oshxona', garage: 'garaj', barn: 'molxona', bath: 'hammom', garden: 'bog‘', besedka: 'shiypon', pool: 'basseyn', house: 'uy' };

  function footprints(l) {
    var out = {}, it = l.items;
    ['kitchen', 'garage', 'bath', 'pool', 'besedka'].forEach(function (k) {
      if (it[k]) out[k] = [it[k].x0, it[k].x1, it[k].z0, it[k].z1];
    });
    if (it.barn) out.barn = [it.barn.x0, it.barn.omborX1, it.barn.z0, it.barn.z1];
    if (it.house) {
      var h = it.house;
      out.house = [Math.min(h.fx0, h.ax0), Math.max(h.fx1, h.ax1), Math.min(h.fz0, h.az0), Math.max(h.fz1, h.az1)];
    }
    return out;
  }
  function overlap(p, q) {
    return Math.min(p[1], q[1]) - Math.max(p[0], q[0]) > EPS_FIT && Math.min(p[3], q[3]) - Math.max(p[2], q[2]) > EPS_FIT;
  }
  function findIssues(l) {
    var out = [], f = footprints(l), keys = Object.keys(f);
    keys.forEach(function (k, i) {
      var r = f[k];
      if (r[0] < -l.W / 2 - EPS_FIT || r[1] > l.W / 2 + EPS_FIT || r[2] < -l.D / 2 - EPS_FIT || r[3] > l.D / 2 + EPS_FIT) out.push({ type: 'outside', a: k });
      if (r[1] - r[0] < MIN_BUILDING || r[3] - r[2] < MIN_BUILDING) out.push({ type: 'tiny', a: k });
      for (var j = i + 1; j < keys.length; j++) if (overlap(r, f[keys[j]])) out.push({ type: 'overlap', a: k, b: keys[j] });
    });
    if (l.items.house) l.items.house.rooms.floors.forEach(function (fl) {
      fl.rooms.forEach(function (r) {
        if (!(r.netW >= MIN_ROOM && r.netD >= MIN_ROOM)) out.push({ type: 'room', a: 'house', room: r.name });
      });
    });
    return out;
  }
  function withState(s, patch) {
    var o = {};
    Object.keys(s).forEach(function (k) { o[k] = s[k]; });
    Object.keys(patch).forEach(function (k) { o[k] = patch[k]; });
    return o;
  }
  /* Uy dasturini bir pog'ona ixchamlashtiradi; boshqa iloji qolmasa null */
  function shrinkHouse(s) {
    if (s.houseType === 'milliy') {
      var list = s.milliyRooms && s.milliyRooms.length ? s.milliyRooms : defaultMilliyRooms();
      return list.length > 1 ? withState(s, { milliyRooms: list.slice(0, -1) }) : null;
    }
    if (s.garderob) return withState(s, { garderob: false });
    if (s.kabinet) return withState(s, { kabinet: false });
    if ((s.bedrooms || 3) > 1) return withState(s, { bedrooms: (s.bedrooms || 3) - 1 });
    return s.tight ? null : withState(s, { tight: true });
  }
  function fitLayout(s) {
    var full = computeLayout(s);
    full.dropped = [];
    if (!findIssues(full).length) return clearObstacles(full);

    // 1) avval uyning o'zi yerga sig'ishi kerak
    var cur = withState(s, { buildings: { house: !!s.buildings.house } }), next, houseCut = false;
    while (cur.buildings.house && findIssues(computeLayout(cur)).length) {
      next = shrinkHouse(cur);
      if (!next) { cur = withState(s, { buildings: {} }); break; }
      cur = next; houseCut = true;
    }
    // 2) qolgan binolar muhimlik tartibida, faqat sig'sa qo'shiladi
    BUILDING_PRIORITY.forEach(function (k) {
      if (!s.buildings[k]) return;
      var b = withState(cur.buildings, {}); b[k] = true;
      var trial = withState(cur, { buildings: b });
      if (!findIssues(computeLayout(trial)).length) cur = trial;
    });
    var res = computeLayout(cur);
    res.dropped = Object.keys(s.buildings).filter(function (k) { return s.buildings[k] && !cur.buildings[k]; });
    var msgs = [];
    if (res.dropped.indexOf('house') >= 0) msgs.push('Bu o‘lchamdagi yerga tanlangan uy sig‘maydi, shuning uchun u rejaga kiritilmadi.');
    else if (houseCut) msgs.push('Tanlangan xonalarning hammasi bu yerga sig‘maydi: uy ixchamlashtirildi, ba’zi xonalar rejaga kirmadi.');
    var others = res.dropped.filter(function (k) { return k !== 'house'; }).map(function (k) { return BUILDING_LABEL[k]; });
    if (others.length) msgs.push('Joy yetmagani uchun rejaga kirmadi (smetaga ham qo‘shilmadi): ' + others.join(', ') + '.');
    if (msgs.length) res.warnings.unshift({ level: 'danger', text: msgs.join(' ') + ' Yer o‘lchamini kattalashtiring yoki kamroq xona va bino tanlang.' });
    return clearObstacles(res);
  }
  /* Daraxt va ishkom binolar ustiga tushmasin */
  function clearObstacles(l) {
    var g = l.items.garden;
    if (!g) return l;
    var f = footprints(l), keys = Object.keys(f);
    g.trees = g.trees.filter(function (t) {
      return keys.every(function (k) { var r = f[k]; return t[0] < r[0] - 0.6 || t[0] > r[1] + 0.6 || t[1] < r[2] - 0.6 || t[1] > r[3] + 0.6; });
    });
    if (g.ishkom) {
      var q = [g.ishkom.x0, g.ishkom.x1, g.ishkom.z0, g.ishkom.z1];
      if (q[1] - q[0] < 1.5 || q[3] - q[2] < 1.5 || keys.some(function (k) { return overlap(q, f[k]); })) delete g.ishkom;
    }
    return l;
  }

  window.HovliLayout = { compute: fitLayout, findIssues: findIssues, footprints: footprints, computeRooms: computeRooms, houseParams: houseParams, SIZE_NAMES: SIZE_NAMES, OUTER_T: OUTER_T, INNER_T: INNER_T, defaultMilliyRooms: defaultMilliyRooms };

  /* ==================================================================
     2. TEKSTURALAR (Canvas orqali, tashqi rasmlarsiz)
  ================================================================== */
  var TEX_CACHE = {};

  function makeCanvas(w, h) {
    var c = document.createElement('canvas');
    c.width = w; c.height = h;
    return c;
  }
  function noise(ctx, w, h, amount, alpha) {
    var img = ctx.getImageData(0, 0, w, h);
    var d = img.data;
    for (var i = 0; i < d.length; i += 4) {
      var n = (Math.random() - 0.5) * amount;
      d[i] = clamp(d[i] + n, 0, 255);
      d[i + 1] = clamp(d[i + 1] + n, 0, 255);
      d[i + 2] = clamp(d[i + 2] + n, 0, 255);
      d[i + 3] = alpha === undefined ? d[i + 3] : alpha;
    }
    ctx.putImageData(img, 0, 0);
  }
  function shade(hex, amt) {
    var c = new THREE.Color(hex);
    c.offsetHSL(0, 0, amt);
    return '#' + c.getHexString();
  }
  function finishTex(canvas, tileW, tileH) {
    var t = new THREE.CanvasTexture(canvas);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(1 / tileW, 1 / tileH);
    t.anisotropy = 4;
    return t;
  }

  /* G'isht teksturasi. Tekstura 1 plitkasi = tileW x tileH metr */
  function brickTexture(key, base, mortar) {
    if (TEX_CACHE[key]) return TEX_CACHE[key];
    var W = 256, H = 256, rows = 8, cols = 4;
    var c = makeCanvas(W, H), ctx = c.getContext('2d');
    ctx.fillStyle = mortar; ctx.fillRect(0, 0, W, H);
    var bh = H / rows, bw = W / cols;
    for (var r = 0; r < rows; r++) {
      var off = (r % 2) * bw / 2;
      for (var k = -1; k <= cols; k++) {
        var x = k * bw + off;
        ctx.fillStyle = shade(base, (Math.random() - 0.5) * 0.08);
        ctx.fillRect(x + 2, r * bh + 2, bw - 4, bh - 4);
      }
    }
    noise(ctx, W, H, 22);
    // 1 g'isht: 0.25 x 0.065 m (+ chok). 4 ustun x 8 qator -> 1.04 x 0.6 m
    return (TEX_CACHE[key] = finishTex(c, 1.04, 0.6));
  }
  function travertineTexture() {
    if (TEX_CACHE.trav) return TEX_CACHE.trav;
    var W = 256, H = 256;
    var c = makeCanvas(W, H), ctx = c.getContext('2d');
    ctx.fillStyle = '#efe8da'; ctx.fillRect(0, 0, W, H);
    for (var r = 0; r < 4; r++) {
      var off = (r % 2) * 64;
      for (var k = -1; k < 3; k++) {
        ctx.fillStyle = shade('#ece3d0', (Math.random() - 0.5) * 0.06);
        ctx.fillRect(k * 128 + off + 1.5, r * 64 + 1.5, 125, 61);
        ctx.strokeStyle = 'rgba(160,140,110,0.25)';
        for (var l = 0; l < 4; l++) {
          ctx.beginPath();
          var yy = r * 64 + 8 + Math.random() * 48;
          ctx.moveTo(k * 128 + off + 4, yy);
          ctx.bezierCurveTo(k * 128 + off + 40, yy + 6, k * 128 + off + 80, yy - 6, k * 128 + off + 122, yy + 2);
          ctx.stroke();
        }
      }
    }
    noise(ctx, W, H, 14);
    return (TEX_CACHE.trav = finishTex(c, 1.2, 1.2));
  }
  function plasterTexture() {
    if (TEX_CACHE.plaster) return TEX_CACHE.plaster;
    var c = makeCanvas(128, 128), ctx = c.getContext('2d');
    ctx.fillStyle = '#e3cfa8'; ctx.fillRect(0, 0, 128, 128);
    noise(ctx, 128, 128, 18);
    return (TEX_CACHE.plaster = finishTex(c, 1.5, 1.5));
  }
  function parquetTexture() {
    if (TEX_CACHE.parquet) return TEX_CACHE.parquet;
    var W = 128, H = 128, c = makeCanvas(W, H), ctx = c.getContext('2d');
    ctx.fillStyle = '#b98a57'; ctx.fillRect(0, 0, W, H);
    for (var r = 0; r < 8; r++) {
      var off = (r % 2) * 32;
      for (var k = -1; k < 3; k++) {
        ctx.fillStyle = shade('#b98a57', (Math.random() - 0.5) * 0.18);
        ctx.fillRect(k * 64 + off + 1, r * 16 + 1, 62, 14);
      }
    }
    noise(ctx, W, H, 10);
    return (TEX_CACHE.parquet = finishTex(c, 1.6, 1.6));
  }
  function carpetTexture() {
    if (TEX_CACHE.carpet) return TEX_CACHE.carpet;
    var W = 128, H = 128, c = makeCanvas(W, H), ctx = c.getContext('2d');
    ctx.fillStyle = '#8e2430'; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#d9a441'; ctx.lineWidth = 4; ctx.strokeRect(6, 6, W - 12, H - 12);
    ctx.strokeStyle = '#1f3e73'; ctx.lineWidth = 3; ctx.strokeRect(14, 14, W - 28, H - 28);
    ctx.fillStyle = '#d9a441';
    ctx.beginPath(); ctx.moveTo(W / 2, 30); ctx.lineTo(W - 34, H / 2); ctx.lineTo(W / 2, H - 30); ctx.lineTo(34, H / 2); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#1f3e73';
    ctx.beginPath(); ctx.moveTo(W / 2, 46); ctx.lineTo(W - 50, H / 2); ctx.lineTo(W / 2, H - 46); ctx.lineTo(50, H / 2); ctx.closePath(); ctx.fill();
    noise(ctx, W, H, 12);
    var t = new THREE.CanvasTexture(c);
    t.anisotropy = 4;
    return (TEX_CACHE.carpet = t);
  }
  function loyTexture() {
    if (window.HovliRural) return HovliRural.map('clay');
    if (TEX_CACHE.loy) return TEX_CACHE.loy;
    var c = makeCanvas(128, 128), ctx = c.getContext('2d');
    ctx.fillStyle = '#b8936a'; ctx.fillRect(0, 0, 128, 128);
    noise(ctx, 128, 128, 30);
    ctx.strokeStyle = 'rgba(232, 205, 140, 0.55)'; ctx.lineWidth = 1;
    for (var i = 0; i < 70; i++) {          // somon tolalari
      var x = Math.random() * 128, y = Math.random() * 128, a = Math.random() * Math.PI;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * 6, y + Math.sin(a) * 6); ctx.stroke();
    }
    return (TEX_CACHE.loy = finishTex(c, 1.2, 1.2));
  }
  function shiferTexture() {
    if (window.HovliRural) return HovliRural.map('roof');
    if (TEX_CACHE.shifer) return TEX_CACHE.shifer;
    var W = 128, H = 128;
    var c = makeCanvas(W, H), ctx = c.getContext('2d');
    var grd = ctx.createLinearGradient(0, 0, W, 0);
    for (var i = 0; i <= 4; i++) {          // to'lqinlar
      grd.addColorStop(i / 4, '#c9c9c9');
      if (i < 4) grd.addColorStop(i / 4 + 0.125, '#ffffff');
    }
    ctx.fillStyle = grd; ctx.fillRect(0, 0, W, H);
    noise(ctx, W, H, 14);
    ctx.fillStyle = 'rgba(0,0,0,0.12)'; ctx.fillRect(0, H - 4, W, 4);  // varaqlar ustma-ust chizig'i
    return (TEX_CACHE.shifer = finishTex(c, 0.6, 1.1));
  }
  function woodTexture() {
    if (TEX_CACHE.gateWood) return TEX_CACHE.gateWood;
    var W = 128, H = 128;
    var c = makeCanvas(W, H), ctx = c.getContext('2d');
    ctx.fillStyle = '#7a4a26'; ctx.fillRect(0, 0, W, H);
    for (var x = 0; x < W; x += 2) {
      ctx.fillStyle = 'rgba(40, 20, 5,' + (Math.random() * 0.25).toFixed(2) + ')';
      ctx.fillRect(x, 0, 1, H);
    }
    // o'ymakor naqsh panellari
    ctx.strokeStyle = 'rgba(30, 15, 5, 0.6)'; ctx.lineWidth = 3;
    ctx.strokeRect(10, 10, W - 20, H - 20);
    ctx.beginPath(); ctx.arc(W / 2, H / 2, 28, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(W / 2, H / 2, 14, 0, Math.PI * 2); ctx.stroke();
    for (var k = 0; k < 8; k++) {
      var a = k * Math.PI / 4;
      ctx.beginPath(); ctx.moveTo(W / 2 + Math.cos(a) * 14, H / 2 + Math.sin(a) * 14);
      ctx.lineTo(W / 2 + Math.cos(a) * 28, H / 2 + Math.sin(a) * 28); ctx.stroke();
    }
    return (TEX_CACHE.gateWood = finishTex(c, 0.9, 1.0));
  }
  function blockTexture() {
    if (TEX_CACHE.block) return TEX_CACHE.block;
    var W = 256, H = 256, rows = 4, cols = 2;
    var c = makeCanvas(W, H), ctx = c.getContext('2d');
    ctx.fillStyle = '#8d8d88'; ctx.fillRect(0, 0, W, H);
    var bh = H / rows, bw = W / cols;
    for (var r = 0; r < rows; r++) {
      var off = (r % 2) * bw / 2;
      for (var k = -1; k <= cols; k++) {
        ctx.fillStyle = shade('#a9a8a2', (Math.random() - 0.5) * 0.06);
        ctx.fillRect(k * bw + off + 2, r * bh + 2, bw - 4, bh - 4);
      }
    }
    noise(ctx, W, H, 40);
    // shlakoblok 0.39 x 0.188 m -> 2 ustun x 4 qator = 0.8 x 0.8 m
    return (TEX_CACHE.block = finishTex(c, 0.8, 0.8));
  }
  function roofTexture() {
    if (TEX_CACHE.roof) return TEX_CACHE.roof;
    var W = 128, H = 128;
    var c = makeCanvas(W, H), ctx = c.getContext('2d');
    var grd = ctx.createLinearGradient(0, 0, W, 0);
    grd.addColorStop(0, '#9a9a9a'); grd.addColorStop(0.18, '#ffffff');
    grd.addColorStop(0.35, '#d8d8d8'); grd.addColorStop(0.5, '#bdbdbd');
    grd.addColorStop(0.68, '#e8e8e8'); grd.addColorStop(0.85, '#c9c9c9'); grd.addColorStop(1, '#9a9a9a');
    ctx.fillStyle = grd; ctx.fillRect(0, 0, W, H);
    // metallocherepitsa pog'onalari
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.fillRect(0, H - 10, W, 10);
    return (TEX_CACHE.roof = finishTex(c, 0.35, 0.35));
  }
  function groundTexture(key, base, amount, tile) {
    if (TEX_CACHE[key]) return TEX_CACHE[key];
    var c = makeCanvas(128, 128), ctx = c.getContext('2d');
    ctx.fillStyle = base; ctx.fillRect(0, 0, 128, 128);
    noise(ctx, 128, 128, amount);
    return (TEX_CACHE[key] = finishTex(c, tile, tile));
  }
  function paverTexture() {
    if (TEX_CACHE.paver) return TEX_CACHE.paver;
    var c = makeCanvas(128, 128), ctx = c.getContext('2d');
    ctx.fillStyle = '#8f8a80'; ctx.fillRect(0, 0, 128, 128);
    for (var r = 0; r < 4; r++) for (var k = 0; k < 4; k++) {
      ctx.fillStyle = shade('#bdb5a6', (Math.random() - 0.5) * 0.08);
      ctx.fillRect(k * 32 + 1.5, r * 32 + 1.5, 29, 29);
    }
    noise(ctx, 128, 128, 16);
    return (TEX_CACHE.paver = finishTex(c, 1.2, 1.2));
  }

  /* Box geometriyasi UV-larini real metrlarga moslash (tekstura cho'zilmasligi uchun) */
  function worldBox(w, h, d) {
    var g = new THREE.BoxGeometry(w, h, d);
    var uv = g.attributes.uv;
    var faces = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
    for (var f = 0; f < 6; f++) {
      for (var v = 0; v < 4; v++) {
        var i = f * 4 + v;
        uv.setXY(i, uv.getX(i) * faces[f][0], uv.getY(i) * faces[f][1]);
      }
    }
    uv.needsUpdate = true;
    return g;
  }

  /* Matnli yorliq (Sprite) */
  function makeLabel(text, opts) {
    opts = opts || {};
    var fs = opts.fontSize || 44;
    var c = makeCanvas(16, 16), ctx = c.getContext('2d');
    ctx.font = '700 ' + fs + 'px "Segoe UI", Roboto, Arial, sans-serif';
    var tw = Math.ceil(ctx.measureText(text).width);
    var pad = 22;
    c.width = tw + pad * 2; c.height = fs + pad * 1.4;
    ctx = c.getContext('2d');
    ctx.font = '700 ' + fs + 'px "Segoe UI", Roboto, Arial, sans-serif';
    var bg = opts.bg || 'rgba(14,62,52,0.88)';
    var rr = c.height / 2;
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.moveTo(rr, 0); ctx.lineTo(c.width - rr, 0);
    ctx.arc(c.width - rr, rr, rr, -Math.PI / 2, Math.PI / 2);
    ctx.lineTo(rr, c.height);
    ctx.arc(rr, rr, rr, Math.PI / 2, Math.PI * 1.5);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = opts.color || '#ffffff';
    ctx.textBaseline = 'middle'; ctx.textAlign = 'center';
    ctx.fillText(text, c.width / 2, c.height / 2 + 2);
    var tex = new THREE.CanvasTexture(c);
    tex.minFilter = THREE.LinearFilter;
    var mat = new THREE.SpriteMaterial({ map: tex, depthTest: opts.depthTest !== false, transparent: true });
    var sp = new THREE.Sprite(mat);
    var scale = opts.scale || 0.9;
    sp.scale.set(scale * c.width / c.height, scale, 1);
    sp.renderOrder = 10;
    sp.userData.isLabel = true;
    return sp;
  }

  /* ==================================================================
     3. MATERIALLAR
  ================================================================== */
  var FACADES = {
    red: { name: 'Qizil pishgan g‘isht', color: '#ffffff', tex: function () { return brickTexture('brickRed', '#a8472c', '#d8cbb5'); } },
    yellow: { name: 'Sariq g‘isht', color: '#ffffff', tex: function () { return brickTexture('brickYellow', '#d9b061', '#efe6d2'); } },
    travertine: { name: 'Oq travertin', color: '#ffffff', tex: travertineTexture },
    beige: { name: 'Bej suvoq', color: '#ffffff', tex: plasterTexture },
    orange: { name: 'Och qizil pishgan g‘isht', color: '#ffffff', tex: function () { return brickTexture('brickOrange', '#c8703f', '#e2d6c2'); } },
    brown: { name: 'Jigarrang g‘isht', color: '#ffffff', tex: function () { return brickTexture('brickBrown', '#6f3c26', '#cbbca6'); } },
    white: { name: 'Oq (silikat) g‘isht', color: '#ffffff', tex: function () { return brickTexture('brickWhite', '#e7e1d3', '#b9b0a0'); } },
    loy: { name: 'Somonli loy suvoq', color: '#ffffff', tex: loyTexture }
  };
  var ROOFS = {
    bordo: { name: 'To‘q qizil (bordo)', color: '#7a1f22' },
    green: { name: 'Yashil', color: '#2f6b3a' },
    blue: { name: 'To‘q ko‘k', color: '#1f3e73' },
    brown: { name: 'Jigarrang', color: '#5b3a24' },
    shifer_kok: { name: 'Ko‘k shifer', color: '#8aa3b8', shifer: true },
    shifer_kul: { name: 'Kulrang shifer', color: '#a3a6a3', shifer: true }
  };
  var GATES = {
    metall: { name: 'Naqshli metall darvoza', color: '#2c4a3e', wood: false },
    yogoch: { name: 'O‘ymakor yog‘och darvoza', color: '#ffffff', wood: true },
    kovka: { name: 'Temir kovka darvoza', color: '#1f2124', wood: false }
  };
  function applyGate(M, key) {
    var g = GATES[key] || GATES.metall;
    M.gate.map = g.wood ? woodTexture() : null;
    M.gate.color.set(g.color);
    M.gate.metalness = g.wood ? 0 : 0.6;
    M.gate.roughness = g.wood ? 0.75 : 0.45;
    M.gate.needsUpdate = true;
  }

  function createMaterials() {
    var M = {};
    M.facade = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0 });
    M.fronton = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, transparent: true, opacity: 1 });
    M.roof = new THREE.MeshStandardMaterial({ color: 0x7a1f22, roughness: 0.55, metalness: 0.35, map: roofTexture() });
    M.roofHouse = new THREE.MeshStandardMaterial({ color: 0x7a1f22, roughness: 0.55, metalness: 0.35, map: roofTexture(), transparent: true, opacity: 1, side: THREE.DoubleSide });
    M.brickRed = new THREE.MeshStandardMaterial({ map: brickTexture('brickRed', '#a8472c', '#d8cbb5'), roughness: 0.95 });
    M.block = new THREE.MeshStandardMaterial({ map: blockTexture(), roughness: 1 });
    M.plinth = new THREE.MeshStandardMaterial({ color: 0x8a8580, roughness: 1 });
    M.concrete = new THREE.MeshStandardMaterial({ color: 0xbdb8ae, roughness: 1 });
    M.wood = new THREE.MeshStandardMaterial({ color: 0x8a5a2b, roughness: 0.8 });
    M.woodDark = new THREE.MeshStandardMaterial({ color: 0x5a3818, roughness: 0.8 });
    M.woodLight = new THREE.MeshStandardMaterial({ color: 0xc8a172, roughness: 0.8 });
    M.frame = new THREE.MeshStandardMaterial({ color: 0xf4f4f0, roughness: 0.5 });
    M.glass = new THREE.MeshStandardMaterial({ color: 0x7fb4d6, roughness: 0.1, metalness: 0.6, transparent: true, opacity: 0.85 });
    M.metal = new THREE.MeshStandardMaterial({ color: 0x55595e, roughness: 0.5, metalness: 0.7 });
    M.gate = new THREE.MeshStandardMaterial({ color: 0x2c4a3e, roughness: 0.45, metalness: 0.6 });
    M.gold = new THREE.MeshStandardMaterial({ color: 0xc99a3c, roughness: 0.35, metalness: 0.8 });
    M.ground = new THREE.MeshStandardMaterial({ map: groundTexture('grass', '#9aa66a', 40, 3), roughness: 1 });
    M.yard = new THREE.MeshStandardMaterial({ map: groundTexture('soil', '#cdb98f', 30, 2), roughness: 1 });
    M.grass = new THREE.MeshStandardMaterial({ map: groundTexture('lawn', '#6f9a45', 50, 1.5), roughness: 1 });
    M.paver = new THREE.MeshStandardMaterial({ map: paverTexture(), roughness: 0.95 });
    M.asphalt = window.HovliRural ? HovliRural.material('asphalt', 0xddd2c6, 3.2, .014) : new THREE.MeshStandardMaterial({ map: groundTexture('asphalt', '#4a4c50', 30, 2), roughness: 1 });
    M.sidewalk = new THREE.MeshStandardMaterial({ color: 0xa7a39a, roughness: 1 });
    M.water = new THREE.MeshStandardMaterial({ color: 0x4f8fb3, roughness: 0.15, metalness: 0.3 });
    M.pool = new THREE.MeshStandardMaterial({ color: 0x38b6dd, roughness: 0.08, metalness: 0.2, transparent: true, opacity: 0.9 });
    M.poolTile = new THREE.MeshStandardMaterial({ color: 0xe9f6fb, roughness: 0.5 });
    M.white = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 });
    M.leaf = new THREE.MeshStandardMaterial({ color: 0x4e8a34, roughness: 0.9, flatShading: true });
    M.leafDark = new THREE.MeshStandardMaterial({ color: 0x3b6e2a, roughness: 0.9, flatShading: true });
    M.vine = new THREE.MeshStandardMaterial({ color: 0x5c9a3a, roughness: 0.9, transparent: true, opacity: 0.88, flatShading: true });
    M.grape = new THREE.MeshStandardMaterial({ color: 0x5b2a6e, roughness: 0.4 });
    M.trunk = new THREE.MeshStandardMaterial({ color: 0x6b4a2f, roughness: 1 });
    M.clay = new THREE.MeshStandardMaterial({ color: 0xc89466, roughness: 1 });
    M.hay = new THREE.MeshStandardMaterial({ color: 0xd8b85a, roughness: 1 });
    M.carBody = new THREE.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 0.3, metalness: 0.6 });
    M.tire = new THREE.MeshStandardMaterial({ color: 0x1c1c1c, roughness: 0.9 });
    M.floor = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.75, map: parquetTexture() });
    M.ceramic = new THREE.MeshStandardMaterial({ color: 0xf6f6f3, roughness: 0.25 });
    M.water = new THREE.MeshStandardMaterial({ color: 0x8fcbe6, roughness: 0.1 });
    M.fabric = new THREE.MeshStandardMaterial({ color: 0x7c8692, roughness: 1 });
    M.linen = new THREE.MeshStandardMaterial({ color: 0xf5f2ea, roughness: 1 });
    M.blanket = new THREE.MeshStandardMaterial({ color: 0x5f7fa6, roughness: 1 });
    M.counter = new THREE.MeshStandardMaterial({ color: 0x33373c, roughness: 0.5 });
    M.carpet = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, map: carpetTexture() });
    M.kurpacha = new THREE.MeshStandardMaterial({ color: 0xb23a48, roughness: 1 });
    M.floorWet = new THREE.MeshStandardMaterial({ color: 0xb7cad3, roughness: 0.6 });
    M.innerWall = new THREE.MeshStandardMaterial({ color: 0xf3ede2, roughness: 0.9 });
    // ichki pardoz va maishiy texnika
    M.skirt = new THREE.MeshStandardMaterial({ color: 0xf2eee6, roughness: 0.6 });
    M.ceilWhite = new THREE.MeshStandardMaterial({ color: 0xfbfaf6, roughness: 0.95 });
    M.ceilWood = new THREE.MeshStandardMaterial({ map: ceilingTexture(), roughness: 0.85 });
    M.lampGlow = new THREE.MeshStandardMaterial({ color: 0xfff6e2, emissive: 0xffe6b0, emissiveIntensity: 0.9, roughness: 0.5 });
    M.screen = new THREE.MeshStandardMaterial({ color: 0x0b0d10, roughness: 0.25, metalness: 0.4 });
    M.tvImg = new THREE.MeshBasicMaterial({ map: tvTexture(), toneMapped: false });
    M.appliance = new THREE.MeshStandardMaterial({ color: 0xf4f5f6, roughness: 0.3, metalness: 0.1 });
    M.steel = new THREE.MeshStandardMaterial({ color: 0xc9ccd0, roughness: 0.3, metalness: 0.85 });
    M.mirror = new THREE.MeshStandardMaterial({ color: 0xcfe0ea, roughness: 0.08, metalness: 0.25, emissive: 0x2b3a44, emissiveIntensity: 0.5 });
    M.kitchenFront = new THREE.MeshStandardMaterial({ color: 0xe8dcc6, roughness: 0.45 });
    M.tileWall = new THREE.MeshStandardMaterial({ map: wallpaperTexture('#f4f1ea', 'tile'), roughness: 0.3 });
    M.ovenGlass = new THREE.MeshStandardMaterial({ color: 0x15181c, roughness: 0.1, metalness: 0.5 });
    M.ledBlue = new THREE.MeshBasicMaterial({ color: 0x4fc3ff });
    M.fruitR = new THREE.MeshStandardMaterial({ color: 0xc8352b, roughness: 0.5 });
    M.fruitG = new THREE.MeshStandardMaterial({ color: 0x7fae3a, roughness: 0.5 });
    M.coat = new THREE.MeshStandardMaterial({ color: 0x3e4b5e, roughness: 1 });
    M.coat2 = new THREE.MeshStandardMaterial({ color: 0x8a5a3a, roughness: 1 });
    M.box = new THREE.MeshStandardMaterial({ color: 0xc9a77a, roughness: 1 });
    M.tulle = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false });
    M.textile = new THREE.MeshStandardMaterial({ color: 0xb8322f, roughness: 0.9 });
    M.cow = new THREE.MeshStandardMaterial({ color: 0x7a4f2e, roughness: 1 });
    M.sheep = new THREE.MeshStandardMaterial({ color: 0xf0ece2, roughness: 1 });
    M.dark = new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 1 });
    M.polycarb = new THREE.MeshStandardMaterial({ color: 0x9bc2d6, roughness: 0.3, metalness: 0.1, transparent: true, opacity: 0.6, side: THREE.DoubleSide });
    return M;
  }

  function applyFacade(M, key) {
    var f = FACADES[key] || FACADES.red;
    var t = f.tex();
    M.facade.map = t; M.facade.color.set(f.color); M.facade.needsUpdate = true;
    M.fronton.map = t; M.fronton.color.set(f.color); M.fronton.needsUpdate = true;
  }
  function applyRoof(M, key) {
    var r = ROOFS[key] || ROOFS.bordo;
    var t = r.shifer ? shiferTexture() : roofTexture();
    [M.roof, M.roofHouse].forEach(function (m) {
      m.color.set(r.color);
      m.map = t;
      m.metalness = r.shifer ? 0.05 : 0.35;
      m.roughness = r.shifer ? 0.9 : 0.55;
      m.needsUpdate = true;
    });
  }

  /* ==================================================================
     4. QURILISH ELEMENTLARI (primitivlar)
  ================================================================== */
  function box(w, h, d, mat, x, y, z, opts) {
    var geometry = mat.userData.ruralPeriod && window.HovliRural ? HovliRural.boxUV(new THREE.BoxGeometry(w,h,d),mat.userData.ruralPeriod) : worldBox(w,h,d);
    var mesh = new THREE.Mesh(geometry, mat);
    mesh.position.set(x || 0, y || 0, z || 0);
    var o = opts || {};
    mesh.castShadow = o.cast !== false;
    mesh.receiveShadow = o.receive !== false;
    return mesh;
  }
  function cyl(rTop, rBot, h, mat, x, y, z, seg) {
    var mesh = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, h, seg || 12), mat);
    mesh.position.set(x || 0, y || 0, z || 0);
    mesh.castShadow = true; mesh.receiveShadow = true;
    return mesh;
  }

  /* Deraza: devor tekisligiga joylanadi. axis: 'x' — devor X bo'ylab, 'z' — Z bo'ylab */
  function windowMesh(M, wW, wH, thick, axis) {
    var g = new THREE.Group();
    var t = thick + 0.06;
    var fr = axis === 'x' ? box(wW + 0.12, wH + 0.12, t, M.frame) : box(t, wH + 0.12, wW + 0.12, M.frame);
    var gl = axis === 'x' ? box(wW - 0.06, wH - 0.06, t + 0.02, M.glass) : box(t + 0.02, wH - 0.06, wW - 0.06, M.glass);
    var mid = axis === 'x' ? box(0.05, wH - 0.06, t + 0.03, M.frame) : box(t + 0.03, wH - 0.06, 0.05, M.frame);
    var sill = axis === 'x' ? box(wW + 0.25, 0.05, t + 0.12, M.concrete) : box(t + 0.12, 0.05, wW + 0.25, M.concrete);
    sill.position.y = -wH / 2 - 0.08;
    g.add(fr, gl, mid, sill);
    return g;
  }
  function doorMesh(M, dW, dH, thick, axis, mat) {
    var g = new THREE.Group();
    var t = thick + 0.06;
    var fr = axis === 'x' ? box(dW + 0.12, dH + 0.08, t, M.frame) : box(t, dH + 0.08, dW + 0.12, M.frame);
    var leaf = axis === 'x' ? box(dW - 0.06, dH - 0.04, t + 0.02, mat || M.woodDark) : box(t + 0.02, dH - 0.04, dW - 0.06, mat || M.woodDark);
    g.add(fr, leaf);
    var knob = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), M.gold);
    if (axis === 'x') knob.position.set(dW / 2 - 0.15, 0, t / 2 + 0.03);
    else knob.position.set(t / 2 + 0.03, 0, dW / 2 - 0.15);
    g.add(knob);
    return g;
  }

  /* ---- Akfa (oq plastik profil) tashqi eshik ---- */
  var AKFA_M = null;
  function akfaMats() {
    if (AKFA_M) return AKFA_M;
    AKFA_M = {
      pvc: new THREE.MeshStandardMaterial({ color: 0xf7f8f6, roughness: 0.28, metalness: 0.02 }),
      gasket: new THREE.MeshStandardMaterial({ color: 0x2b2d2f, roughness: 0.8 }),
      glass: new THREE.MeshStandardMaterial({ color: 0xcfe3ec, roughness: 0.12, metalness: 0.3, transparent: true, opacity: 0.55 }),
      steel: new THREE.MeshStandardMaterial({ color: 0xd0d3d6, roughness: 0.25, metalness: 0.9 })
    };
    return AKFA_M;
  }
  function akfaDoorMesh(M, dW, dH, thick, axis) {
    var A = akfaMats(), g = new THREE.Group(), t = thick + 0.06, P = 0.075, lt = 0.07;
    function b(w, h, d, m, x, y, z) { var o = box(w, h, d, m, x, y, z); g.add(o); return o; }
    // rama (profil)
    b(dW + 0.14, P, t, A.pvc, 0, dH / 2 + 0.04 - P / 2 + 0.02, 0);
    b(P, dH + 0.08, t, A.pvc, -dW / 2 - 0.07 + P / 2, 0, 0);
    b(P, dH + 0.08, t, A.pvc, dW / 2 + 0.07 - P / 2, 0, 0);
    // tabaqa: pastki to'liq panel, o'rta ko'ndalang, tepada oyna
    var lw = dW - 0.04, lh = dH - 0.06, y0 = -lh / 2;
    var panelH = lh * 0.42, glassH = lh - panelH - 0.24;
    b(lw, 0.11, lt, A.pvc, 0, y0 + 0.055, 0);                              // pastki profil
    b(lw - 0.2, panelH - 0.11, lt - 0.02, A.pvc, 0, y0 + 0.11 + (panelH - 0.11) / 2, 0); // sendvich panel
    b(0.1, lh, lt, A.pvc, -lw / 2 + 0.05, 0, 0);
    b(0.1, lh, lt, A.pvc, lw / 2 - 0.05, 0, 0);
    b(lw, 0.12, lt, A.pvc, 0, y0 + panelH + 0.06, 0);                      // o'rta ko'ndalang
    b(lw, 0.1, lt, A.pvc, 0, lh / 2 - 0.05, 0);                            // yuqori profil
    b(lw - 0.2, glassH, 0.024, A.glass, 0, y0 + panelH + 0.12 + glassH / 2, 0);
    // rezina zichlagich chizig'i
    b(lw - 0.2, 0.012, lt + 0.004, A.gasket, 0, y0 + panelH + 0.12, 0);
    b(lw - 0.2, 0.012, lt + 0.004, A.gasket, 0, lh / 2 - 0.1, 0);
    // dastak va qulf plastinasi (ikki tomonda)
    [1, -1].forEach(function (sd) {
      b(0.035, 0.24, 0.012, A.steel, lw / 2 - 0.1, -0.02, sd * (lt / 2 + 0.006));
      var lever = b(0.15, 0.022, 0.03, A.steel, lw / 2 - 0.16, 0.05, sd * (lt / 2 + 0.03));
    });
    if (axis === 'z') g.rotation.y = Math.PI / 2;
    return g;
  }

  /* ---- O'zbekcha o'ymakor yog'och ichki eshik ---- */
  function carvedDoorTexture() {
    if (TEX_CACHE.carvedDoor) return TEX_CACHE.carvedDoor;
    var Wc = 256, Hc = 560, c = makeCanvas(Wc, Hc), x = c.getContext('2d');
    var base = '#6b4022', dark = '#3a2210', lite = '#a7703f';
    x.fillStyle = base; x.fillRect(0, 0, Wc, Hc);
    noise(x, Wc, Hc, 14);
    // yog'och tolasi
    x.globalAlpha = 0.18; x.strokeStyle = dark;
    for (var i = 0; i < 70; i++) { x.beginPath(); var xx = Math.random() * Wc; x.moveTo(xx, 0); x.bezierCurveTo(xx + 6, Hc / 3, xx - 6, Hc * 2 / 3, xx + 3, Hc); x.stroke(); }
    x.globalAlpha = 1;
    function relief(fn) {            // o'yma: soya + yorug' qirra
      x.save(); x.translate(2, 2); x.strokeStyle = dark; x.fillStyle = dark; fn(); x.restore();
      x.save(); x.translate(-1, -1); x.strokeStyle = lite; x.fillStyle = lite; fn(); x.restore();
    }
    function star(cx, cy, r) {        // 8 burchakli yulduz (girih)
      x.beginPath();
      for (var k = 0; k < 16; k++) { var a = k * Math.PI / 8 - Math.PI / 2, rr = k % 2 ? r * 0.55 : r; x.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); }
      x.closePath(); x.lineWidth = 3; x.stroke();
      x.beginPath(); x.arc(cx, cy, r * 0.28, 0, Math.PI * 2); x.stroke();
      for (var k2 = 0; k2 < 8; k2++) { var a2 = k2 * Math.PI / 4; x.beginPath(); x.moveTo(cx + Math.cos(a2) * r * 0.28, cy + Math.sin(a2) * r * 0.28); x.lineTo(cx + Math.cos(a2) * r * 0.55, cy + Math.sin(a2) * r * 0.55); x.stroke(); }
    }
    function islimi(x0, y0, w, h) {    // chekka bandidagi novda naqsh
      x.lineWidth = 2.5;
      for (var yy = y0; yy < y0 + h; yy += 22) {
        x.beginPath(); x.moveTo(x0 + w / 2, yy); x.quadraticCurveTo(x0 + w, yy + 11, x0 + w / 2, yy + 22); x.quadraticCurveTo(x0, yy + 11, x0 + w / 2, yy); x.stroke();
      }
    }
    // ikki tabaqa ko'rinishi
    var half = Wc / 2;
    [0, half].forEach(function (lx) {
      relief(function () {
        x.lineWidth = 4; x.strokeRect(lx + 10, 10, half - 20, Hc - 20);       // tabaqa ramkasi
        islimi(lx + 14, 18, 16, Hc - 36); islimi(lx + half - 30, 18, 16, Hc - 36);
        x.lineWidth = 3;
        x.strokeRect(lx + 36, 30, half - 72, 150); star(lx + half / 2, 105, 40);       // yuqori panel
        x.strokeRect(lx + 36, 200, half - 72, 160); star(lx + half / 2, 280, 44);      // o'rta panel
        x.strokeRect(lx + 36, 380, half - 72, 150);                                     // pastki panel
        star(lx + half / 2, 430, 22); star(lx + half / 2, 480, 22);
      });
    });
    // o'rtadagi tutashuv va halqa dastaklar joyi
    x.fillStyle = dark; x.fillRect(half - 2, 0, 4, Hc);
    var t = new THREE.CanvasTexture(c);
    t.anisotropy = 4;
    return (TEX_CACHE.carvedDoor = t);
  }
  var UZ_M = null;
  function uzDoorMats(M) {
    if (UZ_M) return UZ_M;
    var tx = carvedDoorTexture();
    UZ_M = {
      leaf: new THREE.MeshStandardMaterial({ map: tx, bumpMap: tx, bumpScale: 0.012, roughness: 0.62, color: 0xffffff }),
      frame: new THREE.MeshStandardMaterial({ color: 0x4e2e17, roughness: 0.6 }),
      ring: new THREE.MeshStandardMaterial({ color: 0xb08a3e, roughness: 0.35, metalness: 0.85 })
    };
    return UZ_M;
  }
  function uzbekDoorMesh(M, dW, dH, thick, axis) {
    var U = uzDoorMats(M), g = new THREE.Group(), t = thick + 0.06;
    var fr = 0.09;
    g.add(box(dW + 0.18, fr, t + 0.02, U.frame, 0, dH / 2 + fr / 2 - 0.02, 0));   // kesakisi (tepa)
    g.add(box(fr, dH + 0.06, t + 0.02, U.frame, -dW / 2 - fr / 2 + 0.03, 0, 0));
    g.add(box(fr, dH + 0.06, t + 0.02, U.frame, dW / 2 + fr / 2 - 0.03, 0, 0));
    // tepadagi o'ymakor peshtoq
    var pk = new THREE.Mesh(new THREE.BoxGeometry(dW + 0.3, 0.16, t + 0.04), U.leaf);
    pk.position.set(0, dH / 2 + 0.12, 0); g.add(pk);
    var leaf = new THREE.Mesh(new THREE.BoxGeometry(dW - 0.04, dH - 0.04, t - 0.06), U.leaf);
    leaf.castShadow = true; leaf.receiveShadow = true; g.add(leaf);
    // halqa dastaklar (ikki tomonda)
    [1, -1].forEach(function (sd) {
      [-0.07, 0.07].forEach(function (ox) {
        var r = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.008, 6, 16), U.ring);
        r.position.set(ox, 0.02, sd * ((t - 0.06) / 2 + 0.01)); g.add(r);
      });
    });
    if (axis === 'z') g.rotation.y = Math.PI / 2;
    return g;
  }

  /* Ikki qatlamli eshik: tashqarisi Akfa, xona ichi tomoni o'ymakor yog'och.
     inSign: xona ichi lokal +z (1) yoki -z (-1) tomonda. */
  function dualDoorMesh(M, dW, dH, thick, axis, inSign) {
    var g = new THREE.Group();
    var ak = akfaDoorMesh(M, dW, dH, 0.06, 'x');
    ak.position.z = -inSign * (thick / 2 - 0.07);
    var uz = uzbekDoorMesh(M, dW, dH, 0.04, 'x');
    uz.position.z = inSign * (thick / 2 - 0.02);
    g.add(ak, uz);
    if (axis === 'z') g.rotation.y = Math.PI / 2;
    return g;
  }

  /* To'g'ri chiziqli devor (eshik bo'shliqlari bilan) */
  function wallSegments(group, x0, z0, x1, z1, h, t, y0, mat, gaps) {
    var horiz = Math.abs(z1 - z0) < 1e-6;
    var a0 = horiz ? Math.min(x0, x1) : Math.min(z0, z1);
    var a1 = horiz ? Math.max(x0, x1) : Math.max(z0, z1);
    var segs = [];
    var cur = a0;
    (gaps || []).slice().sort(function (p, q) { return p.c - q.c; }).forEach(function (gp) {
      var g0 = gp.c - gp.w / 2, g1 = gp.c + gp.w / 2;
      if (g0 > cur) segs.push([cur, g0]);
      cur = Math.max(cur, g1);
    });
    if (cur < a1) segs.push([cur, a1]);
    segs.forEach(function (sg) {
      var len = sg[1] - sg[0];
      if (len < 0.05) return;
      var c = (sg[0] + sg[1]) / 2;
      var mesh = horiz ? box(len, h, t, mat, c, y0 + h / 2, z0) : box(t, h, len, mat, x0, y0 + h / 2, c);
      group.add(mesh);
    });
    // eshik ustidagi peremichka
    (gaps || []).forEach(function (gp) {
      var lintelH = Math.max(h - 2.1, 0);
      if (lintelH < 0.05) return;
      var mesh = horiz ? box(gp.w, lintelH, t, mat, gp.c, y0 + 2.1 + lintelH / 2, z0) : box(t, lintelH, gp.w, mat, x0, y0 + 2.1 + lintelH / 2, gp.c);
      group.add(mesh);
    });
  }

  /* Ikki nishabli tom (konyok X o'qi bo'ylab) */
  function gableRoof(M, w, d, baseY, pitchDeg, ov, roofMat, frontonMat) {
    var g = new THREE.Group();
    var p = pitchDeg * Math.PI / 180;
    var halfRun = d / 2 + ov;
    var rise = halfRun * Math.tan(p);
    var L = halfRun / Math.cos(p);
    var WW = w + 2 * ov;
    var th = 0.08;
    [1, -1].forEach(function (sgn) {
      var plank = new THREE.Mesh(worldBox(WW, th, L), roofMat);
      plank.position.set(0, baseY + rise / 2 + th / 2, sgn * halfRun / 2);
      plank.rotation.x = sgn * p;
      plank.castShadow = true; plank.receiveShadow = true;
      g.add(plank);
    });
    // konyok
    var ridge = box(WW, 0.12, 0.28, roofMat, 0, baseY + rise + 0.07, 0);
    g.add(ridge);
    // frontonlar (uchburchak devor)
    var hr = (d / 2) * Math.tan(p);
    var shape = new THREE.Shape();
    shape.moveTo(-d / 2, 0); shape.lineTo(d / 2, 0); shape.lineTo(0, hr); shape.lineTo(-d / 2, 0);
    var geo = new THREE.ExtrudeGeometry(shape, { depth: w, bevelEnabled: false });
    geo.translate(0, 0, -w / 2);
    var fr = new THREE.Mesh(geo, frontonMat);
    fr.rotation.y = Math.PI / 2;
    fr.position.y = baseY;
    fr.castShadow = true; fr.receiveShadow = true;
    // tekstura masshtabi (ExtrudeGeometry UV = koordinatalar, metrda)
    g.add(fr);
    // karniz (tom ostidagi taxta)
    var eave1 = box(WW, 0.18, 0.05, M.woodDark, 0, baseY - 0.02, halfRun - 0.02);
    var eave2 = box(WW, 0.18, 0.05, M.woodDark, 0, baseY - 0.02, -halfRun + 0.02);
    g.add(eave1, eave2);
    g.userData.rise = rise;
    return g;
  }

  /* To'rt nishabli (vaalma) tom: konyok uzun tomon bo'ylab */
  function hipRoof(M, w, d, baseY, pitchDeg, ov, roofMat) {
    var g = new THREE.Group();
    var along = w >= d;                       // konyok X bo'ylab
    var Lw = (along ? w : d) + 2 * ov, Ld = (along ? d : w) + 2 * ov;
    var tp = Math.tan(pitchDeg * Math.PI / 180);
    var hgt = (Ld / 2) * tp;
    var rh = Math.max(0, (Lw - Ld) / 2);      // konyokning yarim uzunligi
    var a = Lw / 2, b = Ld / 2, y0 = baseY, y1 = baseY + hgt;
    var slope = Math.hypot(b, hgt), slopeEnd = Math.hypot(a - rh, hgt);
    var pos = [], uv = [];
    function tri(p, q, r, up, uq, ur) { pos.push.apply(pos, p.concat(q, r)); uv.push.apply(uv, up.concat(uq, ur)); }
    // old va orqa trapetsiyalar (u = eave bo'ylab, v = nishab bo'ylab)
    [1, -1].forEach(function (sg) {
      var e0 = [-a, y0, sg * b], e1 = [a, y0, sg * b], r0 = [-rh, y1, 0], r1v = [rh, y1, 0];
      tri(e0, e1, r1v, [0, 0], [Lw, 0], [a + rh, slope]);
      tri(e0, r1v, r0, [0, 0], [a + rh, slope], [a - rh, slope]);
    });
    // yon uchburchaklar
    [1, -1].forEach(function (sg) {
      tri([sg * a, y0, -b], [sg * a, y0, b], [sg * rh, y1, 0], [0, 0], [Ld, 0], [b, slopeEnd]);
    });
    var geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.computeVertexNormals();
    var mesh = new THREE.Mesh(geo, roofMat);
    mesh.castShadow = true; mesh.receiveShadow = true;
    g.add(mesh);
    // konyok va qirralar
    if (rh > 0.05) g.add(box(rh * 2 + 0.1, 0.1, 0.22, roofMat, 0, y1 + 0.04, 0));
    // karniz taxtasi va ko'rinib turgan stropil uchlari (rasmdagidek)
    g.add(box(Lw, 0.16, 0.05, M.woodDark, 0, y0 - 0.06, b - 0.02));
    g.add(box(Lw, 0.16, 0.05, M.woodDark, 0, y0 - 0.06, -b + 0.02));
    g.add(box(0.05, 0.16, Ld, M.woodDark, a - 0.02, y0 - 0.06, 0));
    g.add(box(0.05, 0.16, Ld, M.woodDark, -a + 0.02, y0 - 0.06, 0));
    for (var x = -a + 0.5; x < a - 0.3; x += 0.6) {
      [1, -1].forEach(function (sg) { g.add(box(0.06, 0.1, ov, M.wood, x, y0 - 0.02, sg * (b - ov / 2))); });
    }
    if (!along) g.rotation.y = Math.PI / 2;
    g.userData.rise = hgt;
    return g;
  }

  /* Bir nishabli tom: past tomoni -Z da (lowSide = -1) yoki +Z da (lowSide = 1) */
  function shedRoof(w, d, yHigh, slope, mat, ov, lowSide) {
    ov = ov === undefined ? 0.4 : ov;
    lowSide = lowSide || -1;
    var run = d + 2 * ov;
    var drop = run * slope;
    var L = Math.hypot(run, drop);
    var plank = new THREE.Mesh(worldBox(w + 2 * ov, 0.08, L), mat);
    plank.rotation.x = Math.atan2(drop, run) * (lowSide === -1 ? -1 : 1);
    plank.position.set(0, yHigh - drop / 2, 0);
    plank.castShadow = true; plank.receiveShadow = true;
    return plank;
  }

  /* ==================================================================
     5. BINOLAR
  ================================================================== */

  /* -------- 5.1 ASOSIY YASHASH UYI -------- */
  /* ---------------- Ichki pardoz: oboy, kafel, shift ---------------- */
  var WP_THEMES = {
    krem: { main: '#e9dcc0', bed: '#efe4d2', curtain: 0x9c6b3e, sofa: 0x6e4b36, accent: 0xc9a25a },
    havorang: { main: '#cfdfe8', bed: '#dfe8ef', curtain: 0x3d5f7f, sofa: 0x34506b, accent: 0xd9c7a0 },
    yashil: { main: '#d6e2c6', bed: '#e6edd9', curtain: 0x5a7246, sofa: 0x4d6641, accent: 0xd8b26a },
    pushti: { main: '#efd8d3', bed: '#f4e4e2', curtain: 0x9a4f5c, sofa: 0x7d4652, accent: 0xd9b48a }
  };
  function wallpaperTexture(base, kind) {
    var key = 'wp_' + base + '_' + kind;
    if (TEX_CACHE[key]) return TEX_CACHE[key];
    var S = 128, c = makeCanvas(S, S), ctx = c.getContext('2d');
    ctx.fillStyle = base; ctx.fillRect(0, 0, S, S);
    var dark = shade(base, -0.13), light = shade(base, 0.08);
    if (kind === 'damask') {
      var motif = function (x, y, s) {
        ctx.save(); ctx.translate(x, y); ctx.fillStyle = dark; ctx.globalAlpha = 0.55;
        for (var k = 0; k < 4; k++) {
          ctx.rotate(Math.PI / 2);
          ctx.beginPath(); ctx.ellipse(0, -s * 0.42, s * 0.13, s * 0.36, 0, 0, Math.PI * 2); ctx.fill();
        }
        ctx.globalAlpha = 0.35;
        for (var k2 = 0; k2 < 4; k2++) {
          ctx.rotate(Math.PI / 2);
          ctx.beginPath(); ctx.arc(s * 0.36, s * 0.36, s * 0.07, 0, Math.PI * 2); ctx.fill();
        }
        ctx.globalAlpha = 0.85; ctx.fillStyle = light;
        ctx.beginPath(); ctx.arc(0, 0, s * 0.1, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      };
      motif(S / 2, S / 2, 46);
      [[0, 0], [S, 0], [0, S], [S, S]].forEach(function (p) { motif(p[0], p[1], 46); });
      noise(ctx, S, S, 5);
    } else if (kind === 'stripe') {
      ctx.fillStyle = dark; ctx.globalAlpha = 0.35;
      for (var i = 0; i < S; i += 32) { ctx.fillRect(i, 0, 10, S); ctx.fillRect(i + 14, 0, 2, S); }
      ctx.globalAlpha = 1; noise(ctx, S, S, 5);
    } else if (kind === 'tile') {
      noise(ctx, S, S, 4);
      ctx.strokeStyle = '#b9c4c9'; ctx.lineWidth = 2;
      for (var j = 0; j <= S; j += S / 2) {
        ctx.beginPath(); ctx.moveTo(j, 0); ctx.lineTo(j, S); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, j); ctx.lineTo(S, j); ctx.stroke();
      }
    } else noise(ctx, S, S, 6);
    var sz = kind === 'tile' ? 0.6 : 0.53;
    return (TEX_CACHE[key] = finishTex(c, sz, kind === 'tile' ? 0.6 : 0.53));
  }
  function wallMat(M, base, kind) {
    M._wp = M._wp || {};
    var key = base + kind;
    if (!M._wp[key]) M._wp[key] = new THREE.MeshStandardMaterial({ map: wallpaperTexture(base, kind), roughness: kind === 'tile' ? 0.3 : 0.92 });
    return M._wp[key];
  }
  function cmat(M, hex, rough, extra) {
    M._cm = M._cm || {};
    var key = hex + '_' + rough + (extra ? JSON.stringify(extra) : '');
    if (!M._cm[key]) {
      var o = { color: hex, roughness: rough === undefined ? 0.8 : rough };
      if (extra) for (var k in extra) o[k] = extra[k];
      M._cm[key] = new THREE.MeshStandardMaterial(o);
    }
    return M._cm[key];
  }
  function tvTexture() {
    if (TEX_CACHE.tv) return TEX_CACHE.tv;
    var c = makeCanvas(256, 144), ctx = c.getContext('2d');
    var g = ctx.createLinearGradient(0, 0, 0, 144);
    g.addColorStop(0, '#5fa8e0'); g.addColorStop(0.6, '#cfe6f4'); g.addColorStop(0.61, '#6e9c4a'); g.addColorStop(1, '#3f6e2c');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 256, 144);
    ctx.fillStyle = '#8a8fa6';
    ctx.beginPath(); ctx.moveTo(20, 88); ctx.lineTo(90, 30); ctx.lineTo(150, 88); ctx.fill();
    ctx.fillStyle = '#a9aec2';
    ctx.beginPath(); ctx.moveTo(110, 88); ctx.lineTo(180, 40); ctx.lineTo(250, 88); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(78, 40); ctx.lineTo(90, 30); ctx.lineTo(102, 40); ctx.fill();
    ctx.fillStyle = '#ffd860'; ctx.beginPath(); ctx.arc(215, 22, 10, 0, Math.PI * 2); ctx.fill();
    var t = new THREE.CanvasTexture(c);
    return (TEX_CACHE.tv = t);
  }
  function artTexture(i) {
    var key = 'art' + i;
    if (TEX_CACHE[key]) return TEX_CACHE[key];
    var c = makeCanvas(128, 96), ctx = c.getContext('2d');
    var pals = [['#e9c46a', '#2a9d8f', '#264653'], ['#f4a261', '#e76f51', '#3d405b'], ['#a8dadc', '#457b9d', '#1d3557']];
    var p = pals[i % pals.length];
    ctx.fillStyle = p[0]; ctx.fillRect(0, 0, 128, 96);
    ctx.fillStyle = p[1]; ctx.beginPath(); ctx.moveTo(0, 70); ctx.quadraticCurveTo(50, 30, 128, 60); ctx.lineTo(128, 96); ctx.lineTo(0, 96); ctx.fill();
    ctx.fillStyle = p[2]; ctx.beginPath(); ctx.moveTo(0, 86); ctx.quadraticCurveTo(70, 60, 128, 84); ctx.lineTo(128, 96); ctx.lineTo(0, 96); ctx.fill();
    ctx.fillStyle = '#fff6d8'; ctx.beginPath(); ctx.arc(96, 26, 11, 0, Math.PI * 2); ctx.fill();
    return (TEX_CACHE[key] = new THREE.CanvasTexture(c));
  }
  function ceilingTexture() {
    if (TEX_CACHE.ceilWood) return TEX_CACHE.ceilWood;
    var c = makeCanvas(64, 128), ctx = c.getContext('2d');
    ctx.fillStyle = '#b9895a'; ctx.fillRect(0, 0, 64, 128);
    ctx.fillStyle = '#9c6e43';
    for (var i = 0; i < 64; i += 16) ctx.fillRect(i, 0, 2, 128);
    noise(ctx, 64, 128, 18);
    return (TEX_CACHE.ceilWood = finishTex(c, 0.4, 0.8));
  }
  function roomWallMat(M, s, name) {
    var th = WP_THEMES[s.oboyTheme] || WP_THEMES.krem, pat = s.interior === 'boyoq' ? 'plain' : 'damask';
    if (/Sanuzel|Hammom|Qozonxona/.test(name)) return wallMat(M, '#eef2f3', 'tile');
    if (/Oshxona/.test(name)) return wallMat(M, '#f3ecdc', 'plain');
    if (/Kladovka|Garderob|Ombor/.test(name)) return wallMat(M, '#ece6da', 'plain');
    if (/Mehmon|Zal/.test(name)) return wallMat(M, th.main, pat);
    if (/Dahliz|Koridor|Zina/.test(name)) return wallMat(M, '#e7dcc9', pat === 'plain' ? 'plain' : 'stripe');
    return wallMat(M, th.bed, pat);
  }
  // xonaning ichki chegaralari (devor yuzalari)
  function roomBox(r, inner) {
    var eps = 0.01, IT = INNER_T;
    return {
      a0: r.x0 + (r.x0 > inner.x0 + eps ? IT / 2 : 0),
      a1: r.x1 - (r.x1 < inner.x1 - eps ? IT / 2 : 0),
      b0: r.z0 + (r.z0 > inner.z0 + eps ? IT / 2 : 0),
      b1: r.z1 - (r.z1 < inner.z1 - eps ? IT / 2 : 0)
    };
  }
  /* Xona devorlarini oboy/kafel bilan qoplash, plintus. doorList: [{h:true|false, at, c, w}] */
  function finishRoom(M, grp, r, inner, H, mat, doorList) {
    var rb = roomBox(r, inner), LT = 0.012, tol = OUTER_T / 2 + 0.07;
    var y0 = 0.04, hh = H - 0.05 - y0;
    var sides = [
      { h: true, f: rb.b0, sg: 1, s0: rb.a0, s1: rb.a1 },
      { h: true, f: rb.b1, sg: -1, s0: rb.a0, s1: rb.a1 },
      { h: false, f: rb.a0, sg: 1, s0: rb.b0, s1: rb.b1 },
      { h: false, f: rb.a1, sg: -1, s0: rb.b0, s1: rb.b1 }
    ];
    sides.forEach(function (sd) {
      var gaps = doorList.filter(function (dg) {
        return dg.h === sd.h && Math.abs(dg.at - sd.f) <= tol && dg.c > sd.s0 - 0.05 && dg.c < sd.s1 + 0.05;
      }).map(function (dg) { return { c: dg.c, w: dg.w }; });
      var p = sd.f + sd.sg * (LT / 2 + 0.004), q = sd.f + sd.sg * 0.016;
      if (sd.h) {
        wallSegments(grp, sd.s0, p, sd.s1, p, hh, LT, y0, mat, gaps);
        wallSegments(grp, sd.s0, q, sd.s1, q, 0.08, 0.024, y0, M.skirt, gaps);
      } else {
        wallSegments(grp, p, sd.s0, p, sd.s1, hh, LT, y0, mat, gaps);
        wallSegments(grp, q, sd.s0, q, sd.s1, 0.08, 0.024, y0, M.skirt, gaps);
      }
    });
  }
  /* Shift (faqat ichkaridan ko'rish rejimida) + chiroqlar */
  function ceilingRoom(M, grp, r, inner, H, s) {
    if (r.stairs) return;
    var rb = roomBox(r, inner), W = rb.a1 - rb.a0, D = rb.b1 - rb.b0;
    var cx = (rb.a0 + rb.a1) / 2, cz = (rb.b0 + rb.b1) / 2, yC = H - 0.06;
    var wood = s.ceiling !== 'gips';
    grp.add(box(W, 0.02, D, wood ? M.ceilWood : M.ceilWhite, cx, yC, cz, { cast: false }));
    if (wood) {
      // stropil to'sinlari (vasa ustida)
      for (var x = rb.a0 + 0.55; x < rb.a1 - 0.3; x += 0.75) grp.add(box(0.12, 0.14, D, M.woodDark, x, yC - 0.08, cz, { cast: false }));
    } else {
      // gips karniz
      [[W, 0.08, 0.08, cx, rb.b0 + 0.04], [W, 0.08, 0.08, cx, rb.b1 - 0.04]].forEach(function (k) { grp.add(box(k[0], k[1], k[2], M.ceilWhite, k[3], yC - 0.05, k[4], { cast: false })); });
      [[0.08, 0.08, D, rb.a0 + 0.04], [0.08, 0.08, D, rb.a1 - 0.04]].forEach(function (k) { grp.add(box(k[0], k[1], k[2], M.ceilWhite, k[3], yC - 0.05, cz, { cast: false })); });
    }
    if (r.corridor && W * D < 3) return;
    var lowY = wood ? yC - 0.16 : yC - 0.02;
    if (/Mehmon|Zal/.test(r.name)) {
      // qandil (lyustra)
      var ch = new THREE.Group(); ch.position.set(cx, lowY, cz);
      ch.add(cyl(0.012, 0.012, 0.45, M.gold, 0, -0.22, 0, 6));
      var ring = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.018, 6, 20), M.gold);
      ring.rotation.x = Math.PI / 2; ring.position.y = -0.48; ch.add(ring);
      for (var k = 0; k < 6; k++) {
        var a = k / 6 * Math.PI * 2;
        var bulb = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), M.lampGlow);
        bulb.position.set(Math.cos(a) * 0.32, -0.42, Math.sin(a) * 0.32); ch.add(bulb);
      }
      var mid = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), M.lampGlow); mid.position.y = -0.56; ch.add(mid);
      grp.add(ch);
    } else {
      var lp = cyl(0.22, 0.22, 0.05, M.lampGlow, cx, lowY - 0.025, cz, 20);
      lp.castShadow = false; grp.add(lp);
    }
  }

  /* ---------------- Mebel va maishiy texnika (Planirovka va ichki 360° rejimida) ---------------- */
  function furnishRoom(M, grp, r, inner, H, s) {
    if (r.stairs) return null;
    var th = WP_THEMES[s.oboyTheme] || WP_THEMES.krem;
    var rb = roomBox(r, inner);
    var a0 = rb.a0 + 0.04, a1 = rb.a1 - 0.04, b0 = rb.b0 + 0.04, b1 = rb.b1 - 0.04;
    var W = a1 - a0, Dd = b1 - b0, cx = (a0 + a1) / 2, cz = (b0 + b1) / 2;
    if (W < 0.8 || Dd < 0.8) return null;
    var doorZ0 = r.row === 'street' || !!r.door;
    var farZ = doorZ0 ? b1 : b0, fs = doorZ0 ? -1 : 1;
    var y0 = 0.04;
    var PI = Math.PI;
    var VIEW = [-1, 0];
    var sofaM = cmat(M, th.sofa, 1), cushM = cmat(M, th.accent, 1);
    // buyum: lokal koordinatada, old tomoni +z
    function item(x, z, rot, y) {
      var g = new THREE.Group();
      g.position.set(x, y0 + (y || 0), z); g.rotation.y = rot || 0;
      grp.add(g);
      g.b = function (w, h, d, mat, px, py, pz) {
        var m = new THREE.Mesh(worldBox(w, h, d), mat);
        m.position.set(px || 0, py || 0, pz || 0); m.receiveShadow = true;
        g.add(m); return m;
      };
      g.c = function (rt, rbm, h, mat, px, py, pz, seg) {
        var m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rbm, h, seg || 12), mat);
        m.position.set(px || 0, py || 0, pz || 0); g.add(m); return m;
      };
      return g;
    }
    function legs(g, w, d, h, mat, th2) {
      var t2 = th2 || 0.05;
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (q) { g.b(t2, h, t2, mat, q[0] * (w / 2 - t2), h / 2, q[1] * (d / 2 - t2)); });
    }
    function sofa(x, z, rot, L, mat) {
      var g = item(x, z, rot), n = L > 1.6 ? 3 : (L > 1.2 ? 2 : 1), cw = (L - 0.4) / n;
      g.b(L, 0.3, 0.9, mat, 0, 0.23, 0);
      for (var i = 0; i < n; i++) g.b(cw - 0.03, 0.14, 0.66, mat, -L / 2 + 0.2 + cw * (i + 0.5), 0.45, 0.1);
      g.b(L - 0.36, 0.48, 0.2, mat, 0, 0.62, -0.33);
      g.b(0.2, 0.62, 0.9, mat, -L / 2 + 0.1, 0.31, 0); g.b(0.2, 0.62, 0.9, mat, L / 2 - 0.1, 0.31, 0);
      for (var j = 0; j < Math.min(n, 2); j++) {
        var pl = g.b(0.42, 0.38, 0.12, cushM, (j ? 1 : -1) * (L / 2 - 0.45), 0.7, -0.17); pl.rotation.x = -0.25;
      }
      legs(g, L, 0.86, 0.08, M.woodDark, 0.06);
      return g;
    }
    function chair(x, z, rot, seatM) {
      var g = item(x, z, rot);
      g.b(0.44, 0.05, 0.44, M.woodDark, 0, 0.45, 0);
      g.b(0.42, 0.05, 0.42, seatM || cushM, 0, 0.5, 0.01);
      legs(g, 0.44, 0.44, 0.45, M.woodDark, 0.04);
      g.b(0.44, 0.52, 0.04, M.woodDark, 0, 0.74, -0.2);
      g.b(0.36, 0.36, 0.03, seatM || cushM, 0, 0.76, -0.175);
      return g;
    }
    function table(x, z, rot, L, Wt, cloth) {
      var g = item(x, z, rot);
      g.b(L, 0.05, Wt, M.wood, 0, 0.74, 0);
      legs(g, L - 0.1, Wt - 0.1, 0.72, M.woodDark, 0.07);
      if (cloth) {
        g.b(L * 0.8, 0.01, Wt * 0.5, M.textile, 0, 0.77, 0);
        g.c(0.16, 0.1, 0.08, M.ceramic, 0, 0.81, 0, 14);                     // meva idish
        [[-0.06, 0.03], [0.05, -0.02], [0.0, 0.07]].forEach(function (p, i) {
          var f = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), i === 1 ? M.fruitG : M.fruitR);
          f.position.set(p[0], 0.86, p[1]); g.add(f);
        });
        var nP = Math.max(1, Math.floor(L / 0.6));
        for (var i2 = 0; i2 < nP; i2++) {
          var px = -L / 2 + L / nP * (i2 + 0.5);
          g.c(0.12, 0.1, 0.015, M.ceramic, px, 0.775, Wt / 2 - 0.2, 14);
          g.c(0.12, 0.1, 0.015, M.ceramic, px, 0.775, -Wt / 2 + 0.2, 14);
        }
      }
      return g;
    }
    function tvUnit(x, z, rot, L) {
      var g = item(x, z, rot);
      g.b(L, 0.45, 0.42, M.woodDark, 0, 0.27, 0);
      g.b(L - 0.06, 0.01, 0.01, M.gold, 0, 0.3, 0.215);
      var tw = Math.min(1.4, L - 0.2), th3 = tw * 0.58;
      g.b(0.3, 0.04, 0.2, M.counter, 0, 0.52, 0);
      g.b(0.06, 0.12, 0.04, M.counter, 0, 0.6, -0.02);
      g.b(tw, th3, 0.05, M.screen, 0, 0.66 + th3 / 2, -0.02);
      var scr = new THREE.Mesh(new THREE.PlaneGeometry(tw - 0.04, th3 - 0.04), M.tvImg);
      scr.position.set(0, 0.66 + th3 / 2, 0.006); g.add(scr);
      g.b(0.7, 0.07, 0.09, M.counter, 0, 0.53, 0.12);                          // soundbar
      if (L > 1.9) { g.c(0.1, 0.13, 0.22, M.ceramic, -L / 2 + 0.22, 0.6, 0, 12); g.b(0.03, 0.35, 0.03, M.leafDark, -L / 2 + 0.22, 0.85, 0); }
      return g;
    }
    function ac(x, z, rot, y) {
      var g = item(x, z, rot, y);
      g.b(0.86, 0.28, 0.2, M.appliance, 0, 0, 0.1);
      g.b(0.78, 0.03, 0.01, M.counter, 0, -0.08, 0.205);
      var led = g.b(0.03, 0.015, 0.01, M.ledBlue, 0.3, 0.06, 0.205);
      led.castShadow = false;
      return g;
    }
    function picture(x, z, rot, y, w, h, i) {
      var g = item(x, z, rot, y);
      g.b(w + 0.08, h + 0.08, 0.03, M.gold, 0, 0, 0.015);
      var p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), cmat(M, 0xffffff, 0.9, { map: artTexture(i || 0) }));
      p.position.z = 0.032; g.add(p);
      return g;
    }
    function plant(x, z) {
      var g = item(x, z, 0);
      g.c(0.16, 0.12, 0.34, M.clay, 0, 0.17, 0, 12);
      [[0, 0.62, 0, 0.2], [0.1, 0.5, 0.06, 0.15], [-0.09, 0.55, -0.05, 0.16], [0.02, 0.8, -0.04, 0.13]].forEach(function (p) {
        var l = new THREE.Mesh(new THREE.IcosahedronGeometry(p[3], 0), M.leaf); l.position.set(p[0], p[1], p[2]); g.add(l);
      });
      return g;
    }
    function floorLamp(x, z) {
      var g = item(x, z, 0);
      g.c(0.14, 0.16, 0.03, M.counter, 0, 0.015, 0, 14);
      g.c(0.012, 0.012, 1.5, M.gold, 0, 0.77, 0, 6);
      g.c(0.13, 0.2, 0.26, M.lampGlow, 0, 1.55, 0, 14);
      return g;
    }
    function wardrobe(x, z, rot, L) {
      var g = item(x, z, rot);
      g.b(L, 2.15, 0.6, M.woodLight, 0, 1.075, 0);
      var n = Math.max(2, Math.round(L / 0.5));
      for (var i = 1; i < n; i++) g.b(0.012, 2.05, 0.01, M.woodDark, -L / 2 + L / n * i, 1.08, 0.302);
      for (var j = 0; j < n; j++) g.b(0.02, 0.25, 0.025, M.steel, -L / 2 + L / n * (j + 0.5) + (j % 2 ? -0.06 : 0.06) * (L / n > 0.4 ? 3 : 1), 1.05, 0.31);
      if (L >= 1.2) g.b(0.4, 1.4, 0.01, M.mirror, 0, 1.15, 0.305);
      return g;
    }
    function kitchenRun(x, z, rot, L, wantStove) {
      var g = item(x, z, rot);
      g.b(L, 0.82, 0.58, M.kitchenFront, 0, 0.45, 0);
      g.b(L, 0.08, 0.56, M.counter, 0, 0.04, -0.01);
      g.b(L + 0.02, 0.04, 0.62, M.counter, 0, 0.88, 0.01);
      var n = Math.max(2, Math.round(L / 0.6));
      for (var i = 1; i < n; i++) g.b(0.01, 0.76, 0.01, M.counter, -L / 2 + L / n * i, 0.46, 0.292);
      for (var j = 0; j < n; j++) g.b(0.3, 0.02, 0.025, M.steel, -L / 2 + L / n * (j + 0.5), 0.78, 0.3);
      // yuqori shkaflar va fartuk
      g.b(L, 0.7, 0.34, M.kitchenFront, 0, 1.92, -0.12);
      g.b(L, 0.6, 0.01, M.tileWall, 0, 1.2, -0.285);
      // rakovina
      var sx = -L / 2 + Math.min(0.5, L * 0.22);
      g.b(0.5, 0.02, 0.4, M.steel, sx, 0.905, 0.02);
      g.c(0.015, 0.015, 0.3, M.steel, sx, 1.05, -0.2, 6);
      g.b(0.02, 0.02, 0.16, M.steel, sx, 1.19, -0.13);
      if (wantStove && L >= 1.5) {
        var px = Math.min(L / 2 - 0.4, sx + 1.0);
        g.b(0.58, 0.02, 0.52, M.screen, px, 0.91, 0.02);
        [[-0.13, -0.11], [0.13, -0.11], [-0.13, 0.13], [0.13, 0.13]].forEach(function (q) { g.c(0.07, 0.07, 0.015, M.counter, px + q[0], 0.925, q[1] + 0.02, 12); });
        g.b(0.56, 0.42, 0.01, M.ovenGlass, px, 0.5, 0.295);
        g.b(0.6, 0.4, 0.45, M.steel, px, 1.75, -0.07);                     // vityajka
        g.b(0.5, 0.28, 0.36, M.appliance, L / 2 - 0.3, 1.05, -0.06);      // mikroto'lqinli pech
        g.b(0.33, 0.2, 0.01, M.screen, L / 2 - 0.34, 1.05, 0.125);
      }
      return g;
    }
    function fridge(x, z, rot) {
      var g = item(x, z, rot);
      g.b(0.62, 1.85, 0.62, M.appliance, 0, 0.925, 0);
      g.b(0.6, 0.01, 0.01, M.counter, 0, 1.2, 0.312);
      g.b(0.03, 0.5, 0.04, M.steel, 0.24, 1.5, 0.33);
      g.b(0.03, 0.35, 0.04, M.steel, 0.24, 0.9, 0.33);
      return g;
    }
    function washer(x, z, rot) {
      var g = item(x, z, rot);
      g.b(0.6, 0.85, 0.58, M.appliance, 0, 0.425, 0);
      var d1 = g.c(0.2, 0.2, 0.03, M.steel, 0, 0.42, 0.29, 20); d1.rotation.x = PI / 2;
      var d2 = g.c(0.15, 0.15, 0.035, M.ovenGlass, 0, 0.42, 0.29, 20); d2.rotation.x = PI / 2;
      g.b(0.52, 0.1, 0.01, M.counter, 0, 0.77, 0.291);
      return g;
    }
    function bed(x, z, rot, bw) {
      // bosh tomoni -z
      var L = 2.05, g = item(x, z, rot);
      g.b(bw, 0.3, L, M.woodDark, 0, 0.2, 0);
      g.b(bw - 0.06, 0.18, L - 0.1, M.linen, 0, 0.44, 0.03);
      g.b(bw + 0.02, 0.06, L * 0.6, M.blanket, 0, 0.55, L * 0.2);
      g.b(bw + 0.1, 1.0, 0.08, sofaM, 0, 0.55, -L / 2 + 0.04);
      if (bw > 1.2) { g.b(bw * 0.42, 0.13, 0.36, M.linen, -bw / 4, 0.59, -L / 2 + 0.3); g.b(bw * 0.42, 0.13, 0.36, M.linen, bw / 4, 0.59, -L / 2 + 0.3); }
      else g.b(bw * 0.8, 0.13, 0.36, M.linen, 0, 0.59, -L / 2 + 0.3);
      return g;
    }
    function nightstand(x, z, rot) {
      var g = item(x, z, rot);
      g.b(0.42, 0.5, 0.4, M.woodLight, 0, 0.25, 0);
      g.b(0.3, 0.015, 0.01, M.gold, 0, 0.36, 0.205);
      g.c(0.05, 0.07, 0.18, M.ceramic, 0, 0.59, 0, 10);
      g.c(0.1, 0.14, 0.16, M.lampGlow, 0, 0.75, 0, 12);
      return g;
    }
    function rug(x, z, w, d, mat) {
      var m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.012, d), mat || M.carpet);
      m.position.set(x, y0 + 0.006, z); m.receiveShadow = true; grp.add(m); return m;
    }
    var n = r.name;
    var tall = H >= 2.6;

    if (r.corridor) {
      if (W > 1.2 && Dd > 1.2) rug(cx, cz, Math.max(0.6, W - 0.6), Math.max(0.6, Dd - 0.6), M.carpet);
      else rug(cx, cz, W > Dd ? W - 0.6 : 0.7, W > Dd ? 0.7 : Dd - 0.6, M.carpet);
      return VIEW;
    }
    if (/Sanuzel|Hammom/.test(n)) {
      var tl = item(a0 + 0.36, cz, PI / 2);                                      // unitaz
      tl.c(0.17, 0.13, 0.4, M.ceramic, 0, 0.2, 0.05, 14);
      tl.b(0.4, 0.05, 0.44, M.ceramic, 0, 0.42, 0.05);
      tl.b(0.38, 0.36, 0.17, M.ceramic, 0, 0.62, -0.2);
      if (W > 1.3) {                                                           // rakovina + oyna
        var sk = item(a1 - 0.24, cz, -PI / 2);
        sk.b(0.55, 0.78, 0.45, M.woodLight, 0, 0.39, 0);
        sk.b(0.58, 0.1, 0.48, M.ceramic, 0, 0.84, 0);
        sk.c(0.015, 0.015, 0.2, M.steel, 0, 0.98, -0.16, 6);
        sk.b(0.55, 0.75, 0.02, M.mirror, 0, 1.55, -0.21);
      }
      if (Dd >= 2.4 && W >= 1.5) {                                              // vanna
        var bwd = Math.min(1.7, W - 0.1);
        var ba = item(cx, farZ + fs * 0.38, 0);
        ba.b(bwd, 0.55, 0.72, M.ceramic, 0, 0.28, 0);
        ba.b(bwd - 0.16, 0.02, 0.56, M.water, 0, 0.5, 0);
        ba.c(0.015, 0.015, 0.9, M.steel, bwd / 2 - 0.2, 1.1, fs < 0 ? 0.33 : -0.33, 6);
        ba.c(0.07, 0.07, 0.02, M.steel, bwd / 2 - 0.2, 1.55, fs < 0 ? 0.28 : -0.28, 10);
      } else if (Dd >= 1.8) {
        put0(0.85, 0.08, 0.85, M.ceramic, a1 - 0.45, 0.04, farZ + fs * 0.45);
      }
      VIEW = Dd >= 2.4 && W >= 1.5 ? [0, -fs] : [1, 0];
      if (W >= 1.5 && Dd >= 2.2) washer(a0 + 0.32, cz + (doorZ0 ? 0.75 : -0.75) * (Dd > 3 ? 1.3 : 1), PI / 2);
      if (tall) {                                                               // suv isitgich (boyler)
        var bo = item(a0 + 0.25, cz + (doorZ0 ? -1 : 1) * Math.max(0, Dd / 2 - 0.35), PI / 2, 1.75);
        bo.c(0.22, 0.22, 0.75, M.appliance, 0, 0, 0, 16);
      }
      return VIEW;
    }
    function put0(w, h, d, mat, x, y, z) {
      var m = new THREE.Mesh(worldBox(w, h, d), mat);
      m.position.set(x, y0 + y, z); m.receiveShadow = true; grp.add(m); return m;
    }
    if (/Oshxona/.test(n)) {
      var runL = Dd - 0.2, hasFr = runL > 2.3;
      var kL = hasFr ? runL - 0.7 : runL;
      kitchenRun(a0 + 0.3, cz + (hasFr ? (doorZ0 ? -0.35 : 0.35) : 0), PI / 2, kL, true);
      if (hasFr) fridge(a0 + 0.33, doorZ0 ? b1 - 0.36 : b0 + 0.36, PI / 2);
      if (W > 2.4) {
        var tx = Math.min(a1 - 0.8, cx + 0.45);
        table(tx, cz, 0, 0.8, 1.2, true);
        [[-0.55, -0.3, PI / 2], [-0.55, 0.3, PI / 2], [0.55, -0.3, -PI / 2], [0.55, 0.3, -PI / 2]].forEach(function (c) {
          if (tx + c[0] < a1 - 0.2) chair(tx + c[0], cz + c[1], c[2]);
        });
      }
      if (/yashash|yemak/.test(n) && W >= 4.2 && Dd >= 3) sofa(a1 - 0.48, cz, -PI / 2, Math.min(2.0, Dd - 1.4), sofaM);
      return VIEW;
    }
    if (/Mehmonxona|Zal/.test(n) && Dd > W + 0.4) {
      // uzun xona: televizor qisqa devorda, uzun dasturxon stoli o'rtada
      var tvL2 = Math.min(2.2, W - 0.8);
      tvUnit(cx, farZ + fs * 0.22, fs > 0 ? 0 : PI, tvL2);
      var sofaOk = W >= 3.55;
      var tcx2 = sofaOk ? (a0 + a1 - 0.95) / 2 : cx;
      var zA = farZ + fs * 1.6, zB = farZ + fs * (Dd - 0.9);
      var tl2 = Math.min(3.4, Math.abs(zB - zA)), tcz = (zA + zB) / 2;
      if (tl2 >= 1.2) {
        rug(tcx2, tcz, Math.min(W - 0.5, 2.9), Math.min(Dd - 0.8, tl2 + 1.4), M.carpet);
        table(tcx2, tcz, PI / 2, tl2, 0.95, true);
        var nc2 = Math.max(1, Math.floor(tl2 / 0.62));
        for (var cj = 0; cj < nc2; cj++) {
          var chz = tcz - tl2 / 2 + tl2 / nc2 * (cj + 0.5);
          chair(tcx2 - 0.475 - 0.28, chz, PI / 2);
          chair(tcx2 + 0.475 + 0.28, chz, -PI / 2);
        }
      }
      if (sofaOk) {
        var sL2 = Math.min(2.4, tl2 + 0.2);
        sofa(a1 - 0.48, tcz, -PI / 2, sL2, sofaM);
        picture(a1 - 0.01, tcz, -PI / 2, 1.6, Math.min(1.2, sL2 * 0.5), 0.7, 0);
      }
      plant(a0 + 0.3, farZ + fs * 0.3);
      if (W - tvL2 > 1.2) floorLamp(a1 - 0.3, farZ + fs * 0.3);
      if (tall) ac(a0 + 0.01, tcz, PI / 2, 2.28);
      VIEW = [0, -fs];
      return VIEW;
    }
    if (/Mehmonxona|Zal/.test(n)) {
      var tvL = Math.min(2.2, Dd - 0.8);
      tvUnit(a0 + 0.22, cz, PI / 2, tvL);
      var sL = Math.min(2.4, Dd - 1.0), hasSofa = W >= 3.2 && sL >= 1.2;
      if (hasSofa) sofa(a1 - 0.48, cz, -PI / 2, sL, sofaM);
      var m0 = a0 + 1.0, m1 = hasSofa ? a1 - 1.25 : a1 - 0.3;
      var tlen = Math.min(3.2, m1 - m0 - 0.6);
      if (tlen >= 1.2 && Dd >= 2.8) {
        var tcx = (m0 + m1) / 2, tWd = 0.95;
        rug(tcx, cz, Math.min(W - 0.6, tlen + 1.6), Math.min(Dd - 0.6, 2.9), M.carpet);
        table(tcx, cz, 0, tlen, tWd, true);
        var nc = Math.max(1, Math.floor(tlen / 0.62));
        for (var ci = 0; ci < nc; ci++) {
          var chx = tcx - tlen / 2 + tlen / nc * (ci + 0.5);
          chair(chx, cz + tWd / 2 + 0.28, PI);
          chair(chx, cz - tWd / 2 - 0.28, 0);
        }
      } else {
        rug(cx, cz, W * 0.62, Dd * 0.55, M.carpet);
        var ct = item(hasSofa ? a1 - 1.45 : cx, cz, PI / 2);
        ct.b(1.0, 0.04, 0.55, M.wood, 0, 0.42, 0); legs(ct, 0.95, 0.5, 0.4, M.woodDark, 0.05);
      }
      if (hasSofa) {
        picture(a1 - 0.01, cz, -PI / 2, 1.6, Math.min(1.2, sL * 0.5), 0.7, 0);
        if (Dd - sL > 1.0) floorLamp(a1 - 0.25, cz + sL / 2 + 0.3);
      }
      if (Dd - tvL > 1.0) plant(a0 + 0.3, cz - tvL / 2 - 0.3);
      if (tall) ac(a1 - 0.01, cz + Math.max(0.2, Dd / 2 - 0.7) * (doorZ0 ? 1 : -1), -PI / 2, 2.28);
      return VIEW;
    }
    if (/Kabinet/.test(n)) {
      var dk = item(cx, farZ + fs * 0.33, fs > 0 ? 0 : PI);
      dk.b(1.3, 0.05, 0.62, M.wood, 0, 0.74, 0); legs(dk, 1.3, 0.6, 0.72, M.woodDark, 0.05);
      dk.b(0.56, 0.33, 0.03, M.screen, 0, 1.05, -0.12);
      dk.b(0.4, 0.015, 0.14, M.counter, 0, 0.775, 0.1);
      chair(cx, farZ + fs * 0.95, fs > 0 ? PI : 0, sofaM);
      if (W >= 2.4) {
        var bc = item(a0 + 0.18, cz, PI / 2), bl = Math.min(1.6, Dd - 1.2);
        bc.b(bl, 2.0, 0.34, M.woodDark, 0, 1.0, 0);
        var bookCols = [M.textile, M.blanket, M.fruitG, M.gold, M.kurpacha];
        for (var sh = 0; sh < 4; sh++) for (var bk = 0; bk < 6; bk++) bc.b(bl / 7, 0.3, 0.05, bookCols[(sh + bk) % 5], -bl / 2 + bl / 6.5 * (bk + 0.6), 0.35 + sh * 0.45, 0.15);
      }
      return VIEW;
    }
    if (/Garderob|Kladovka|Ombor/.test(n)) {
      var shL = Dd - 0.2;
      [a0 + 0.22].concat(W > 1.7 ? [a1 - 0.22] : []).forEach(function (sxp, si) {
        var sh2 = item(sxp, cz, si ? -PI / 2 : PI / 2);
        for (var lv = 0; lv < 5; lv++) sh2.b(shL, 0.03, 0.4, M.woodLight, 0, 0.1 + lv * 0.45, 0);
        sh2.b(0.03, 2.0, 0.4, M.woodLight, -shL / 2, 1.0, 0); sh2.b(0.03, 2.0, 0.4, M.woodLight, shL / 2, 1.0, 0);
        for (var bx2 = 0; bx2 < Math.floor(shL / 0.45); bx2++) {
          if ((bx2 + si) % 3 === 2) sh2.c(0.08, 0.08, 0.22, M.glass, -shL / 2 + 0.3 + bx2 * 0.45, 0.68, 0, 10);
          else sh2.b(0.36, 0.28, 0.32, M.box, -shL / 2 + 0.3 + bx2 * 0.45, 0.26 + (bx2 % 2) * 0.9, 0);
        }
      });
      return VIEW;
    }
    if (/Qozonxona/.test(n)) {
      var qb = item(a0 + 0.25, cz - 0.3, PI / 2);
      qb.b(0.45, 0.75, 0.36, M.appliance, 0, 1.35, 0);
      qb.b(0.3, 0.1, 0.01, M.screen, 0, 1.45, 0.185);
      put0(0.5, 1.4, 0.5, M.appliance, a0 + 0.3, 0.7, cz + 0.4);
      return VIEW;
    }
    if (/Dahliz/.test(n)) {
      VIEW = Dd > W ? [0, 1] : [-1, 0];
      var shoeL = Math.min(1.2, Dd - 0.6);
      var sc = item(a0 + 0.18, cz, PI / 2);
      sc.b(shoeL, 0.9, 0.35, M.woodLight, 0, 0.45, 0);
      sc.b(0.012, 0.84, 0.01, M.woodDark, 0, 0.45, 0.176);
      sc.b(Math.min(0.7, shoeL), 1.0, 0.02, M.mirror, 0, 1.6, -0.15);
      if (W > 1.6) {
        var cr = item(a1 - 0.05, cz, -PI / 2);
        cr.b(0.9, 0.08, 0.04, M.woodDark, 0, 1.75, 0.02);
        for (var hk = 0; hk < 4; hk++) cr.b(0.02, 0.02, 0.1, M.gold, -0.33 + hk * 0.22, 1.7, 0.08);
        cr.b(0.42, 0.95, 0.14, M.coat, -0.22, 1.2, 0.14);
        cr.b(0.36, 0.8, 0.12, M.coat2, 0.25, 1.28, 0.13);
        cr.b(0.5, 0.42, 0.25, M.woodDark, 0, 0.21, 0.13);
      }
      rug(cx, cz, Math.min(1.6, W - 0.8), Math.min(1.0, Dd - 0.6), M.carpet);
      return VIEW;
    }
    if (/Zina/.test(n)) return VIEW;
    // qolgan xonalar — yotoqxona
    var bwid = (W >= 2.9 && Dd >= 2.6) ? 1.6 : 0.95;
    bwid = Math.min(bwid, Dd - 0.5);
    bed(a0 + 1.05, cz, PI / 2, bwid);
    if (Dd >= bwid + 1.2) {
      nightstand(a0 + 0.24, cz - bwid / 2 - 0.3, PI / 2);
      nightstand(a0 + 0.24, cz + bwid / 2 + 0.3, PI / 2);
    }
    if (W >= 2.05 + 1.25) wardrobe(a1 - 0.31, cz, -PI / 2, Math.min(1.8, Dd - 1.0));
    if (W >= 3.0) rug(a0 + 2.4, cz, 0.9, Math.min(1.8, Dd - 0.6), M.carpet);
    picture(a0 + 0.01, cz, PI / 2, 1.55, Math.min(1.0, bwid * 0.6), 0.6, 1 + (r.x0 > 0 ? 1 : 0));
    if (tall) ac(a0 + 0.01, cz + (doorZ0 ? 1 : -1) * Math.max(0.2, Dd / 2 - 0.6), PI / 2, 2.3);
    return VIEW;
  }

  /* Deraza pardalari (tyul + parda) */
  function addCurtains(M, grp, wins, H, s) {
    var th = WP_THEMES[s.oboyTheme] || WP_THEMES.krem;
    var cm = cmat(M, th.curtain, 1, { side: THREE.DoubleSide });
    wins.forEach(function (w) {
      if (w.h < 1.0) return;
      var top = Math.min(H - 0.12, w.y + w.h / 2 + 0.28), bot = 0.08, ch = top - bot, cy = (top + bot) / 2;
      var off = w.face + w.in * 0.1;
      var pw = Math.max(0.3, w.w * 0.32);
      function pane(along, depth, mat, y, hgt, len) {
        var m = w.axis === 'x' ? box(len, hgt, depth, mat, along, y, off, { cast: false }) : box(depth, hgt, len, mat, off, y, along, { cast: false });
        grp.add(m); return m;
      }
      var c0 = w.axis === 'x' ? w.x : w.z;
      pane(c0, 0.01, M.tulle, cy, ch, w.w + 0.2);
      pane(c0 - w.w / 2 - 0.12 + pw / 2 - 0.05, 0.05, cm, cy, ch, pw);
      pane(c0 + w.w / 2 + 0.12 - pw / 2 + 0.05, 0.05, cm, cy, ch, pw);
      var rod = w.axis === 'x' ? box(w.w + 0.7, 0.03, 0.03, M.gold, c0, top + 0.03, off, { cast: false }) : box(0.03, 0.03, w.w + 0.7, M.gold, off, top + 0.03, c0, { cast: false });
      grp.add(rod);
    });
  }

  function buildHouse(M, h, s) {
    var root = new THREE.Group();
    root.name = 'house';
    root.position.set(h.x, 0, h.z);
    if (h.rot) root.rotation.y = -Math.PI / 2;
    var w = h.w, d = h.d, H = s.wallHeight, nF = h.floorsCount;
    var plinthH = 0.45, slabH = 0.25;
    var t = OUTER_T;

    // Sokol (poydevor ustki qismi)
    root.add(box(w + 0.12, plinthH, d + 0.12, M.plinth, 0, plinthH / 2, 0));
    // Old qanotlar (P / G shaklli milliy uy)
    var A = h.rooms.wingA || 0;
    var wingsO = (h.rooms.wings || []).map(function (wg) {
      var ox0 = wg.side < 0 ? -w / 2 : wg.x0 - t / 2, ox1 = wg.side < 0 ? wg.x1 + t / 2 : w / 2;
      return { side: wg.side, ox0: ox0, ox1: ox1, wallX: wg.side < 0 ? ox1 - t / 2 : ox0 + t / 2 };
    });
    var wL = wingsO.filter(function (q) { return q.side < 0; })[0], wR = wingsO.filter(function (q) { return q.side > 0; })[0];
    var ayX0 = wL ? wL.ox1 : -w / 2, ayX1 = wR ? wR.ox0 : w / 2;
    wingsO.forEach(function (q) {
      root.add(box(q.ox1 - q.ox0 + 0.12, plinthH, A + 0.06, M.plinth, (q.ox0 + q.ox1) / 2, plinthH / 2, -d / 2 - A / 2 - 0.03));
    });

    var floorsGroup = [];
    for (var fi = 0; fi < nF; fi++) {
      var fg = new THREE.Group();
      fg.name = 'floor' + (fi + 1);
      var y0 = plinthH + fi * (H + slabH);
      fg.position.y = y0;
      var shell = new THREE.Group(); shell.name = 'shell';
      var interior = new THREE.Group(); interior.name = 'interior'; interior.visible = false;
      var labels = new THREE.Group(); labels.name = 'roomLabels'; labels.visible = false;
      var ceil = new THREE.Group(); ceil.name = 'ceiling'; ceil.visible = false;
      var flData = h.rooms.floors[fi];
      var wins = [];
      var regWin = function (axis, x, y, z, ww, wh) {
        var inn = axis === 'x' ? (z < 0 ? 1 : -1) : (x < 0 ? 1 : -1);
        wins.push({ axis: axis, x: x, y: y, z: z, w: ww, h: wh, in: inn, face: (axis === 'x' ? z : x) + inn * t / 2 });
      };

      // Tashqi eshik bo'shlig'i (Dahliz, hovli tomonda) yoki terrasa eshigi
      var yardGaps = [];
      flData.rooms.forEach(function (r) {
        if (r.entry || r.door || (fi === 1 && r.terrace)) yardGaps.push({ c: (r.x0 + r.x1) / 2, w: 1.1 });
      });
      // ichki pardoz uchun barcha eshik bo'shliqlari
      var doorList = yardGaps.map(function (g) { return { h: true, at: -d / 2 + t / 2, c: g.c, w: g.w }; });
      flData.walls.forEach(function (wl) {
        var hz = Math.abs(wl.z1 - wl.z0) < 1e-6;
        (wl.gaps || []).forEach(function (g) { doorList.push({ h: hz, at: hz ? wl.z0 : wl.x0, c: g.c, w: g.w }); });
      });
      // Tashqi devorlar
      wallSegments(shell, -w / 2, d / 2 - t / 2, w / 2, d / 2 - t / 2, H, t, 0, M.facade, []);
      wallSegments(shell, ayX0, -d / 2 + t / 2, ayX1, -d / 2 + t / 2, H, t, 0, M.facade, yardGaps);
      wallSegments(shell, -w / 2 + t / 2, (wL ? -d / 2 - A : -d / 2) + t, -w / 2 + t / 2, d / 2 - t, H, t, 0, M.facade, []);
      wallSegments(shell, w / 2 - t / 2, (wR ? -d / 2 - A : -d / 2) + t, w / 2 - t / 2, d / 2 - t, H, t, 0, M.facade, []);
      if (fi === 0) wingsO.forEach(function (q) {
        // qanotning old devori va ayvonga qaragan yon devori (eshigi bilan)
        wallSegments(shell, q.ox0, -d / 2 - A + t / 2, q.ox1, -d / 2 - A + t / 2, H, t, 0, M.facade, []);
        var dz = -d / 2 - A / 2 + t / 2;
        wallSegments(shell, q.wallX, -d / 2 - A + t, q.wallX, -d / 2 + t, H, t, 0, M.facade, A > 1.6 ? [{ c: dz, w: 1.0 }] : []);
        if (A > 1.6) {
          doorList.push({ h: false, at: q.wallX, c: dz, w: 1.0 });
          var wd = dualDoorMesh(M, 0.95, 2.1, t, 'z', q.side < 0 ? -1 : 1);
          wd.position.set(q.wallX, 1.05, dz);
          shell.add(wd);
        }
        var ww = q.ox1 - q.ox0;
        [0.28, 0.72].forEach(function (fx) {
          var wv3 = windowMesh(M, Math.min(1.2, ww * 0.26), 1.5, t, 'x');
          wv3.position.set(q.ox0 + ww * fx, 1.65, -d / 2 - A + t / 2);
          shell.add(wv3);
          regWin('x', q.ox0 + ww * fx, 1.65, -d / 2 - A + t / 2, Math.min(1.2, ww * 0.26), 1.5);
        });
      });

      // Derazalar va eshiklar
      flData.rooms.forEach(function (r) {
        if (r.wing) return;
        if (r.door) {
          // milliy uy: har bir xonaning ayvonga ochiladigan eshigi + ikki yonida deraza
          var dd = dualDoorMesh(M, 1.0, 2.1, t, 'x', 1);
          dd.position.set((r.x0 + r.x1) / 2, 1.05, -d / 2 + t / 2);
          shell.add(dd);
          var rw2 = r.x1 - r.x0;
          if (rw2 >= 3.0) [0.2, 0.8].forEach(function (fx) {
            var wv2 = windowMesh(M, Math.min(1.0, rw2 * 0.26), 1.5, t, 'x');
            wv2.position.set(r.x0 + rw2 * fx, 1.65, -d / 2 + t / 2);
            shell.add(wv2);
            regWin('x', r.x0 + rw2 * fx, 1.65, -d / 2 + t / 2, Math.min(1.0, rw2 * 0.26), 1.5);
          });
          return;
        }
        if (r.entry || (fi === 1 && r.terrace)) {
          var dm = dualDoorMesh(M, 1.0, 2.1, t, 'x', 1);
          dm.position.set((r.x0 + r.x1) / 2, 1.05, -d / 2 + t / 2);
          shell.add(dm);
          if (r.terrace) {
            // terrasa eshigi yonida deraza ham bo'lsin
            var wv = windowMesh(M, 1.2, 1.5, t, 'x');
            wv.position.set((r.x0 + r.x1) / 2 + Math.min(1.4, (r.x1 - r.x0) / 2 - 0.7), 1.65, -d / 2 + t / 2);
            shell.add(wv);
            regWin('x', wv.position.x, 1.65, -d / 2 + t / 2, 1.2, 1.5);
          }
        }
        if (!r.win || r.entry || (fi === 1 && r.terrace)) return;
        var n = r.win, rw = r.x1 - r.x0;
        var wW = r.small ? 0.7 : (r.stairs ? 0.8 : 1.3);
        var wH = r.small ? 0.7 : 1.5;
        var wy = r.small ? 1.95 : 1.65;
        for (var k = 0; k < n; k++) {
          var cx = r.x0 + rw * (k + 1) / (n + 1);
          var zw = r.side === 'street' ? d / 2 - t / 2 : -d / 2 + t / 2;
          var wm = windowMesh(M, wW, wH, t, 'x');
          wm.position.set(cx, wy, zw);
          shell.add(wm);
          regWin('x', cx, wy, zw, wW, wH);
        }
      });
      // Yon devorlardagi derazalar (chetki xonalar uchun)
      [-1, 1].forEach(function (sx) {
        var wm = windowMesh(M, 1.2, 1.5, t, 'z');
        var rr = flData.rooms.filter(function (r) { return r.row === 'street'; });
        var edge = sx < 0 ? rr[0] : rr[rr.length - 1];
        if (!edge || edge.small || edge.stairs) return;
        wm.position.set(sx * (w / 2 - t / 2), 1.65, (edge.z0 + edge.z1) / 2);
        shell.add(wm);
        regWin('z', sx * (w / 2 - t / 2), 1.65, (edge.z0 + edge.z1) / 2, 1.2, 1.5);
      });
      addCurtains(M, interior, wins, H, s);

      // Ichki devorlar (Planirovka rejimida ko'rinadi)
      flData.walls.forEach(function (wl) {
        wallSegments(interior, wl.x0, wl.z0, wl.x1, wl.z1, H - 0.05, INNER_T, 0, M.innerWall, wl.gaps);
      });
      // Ichki eshiklar
      flData.walls.forEach(function (wl) {
        var horiz = Math.abs(wl.z1 - wl.z0) < 1e-6;
        if (!horiz) return;
        wl.gaps.forEach(function (gp) {
          if (gp.w > 1.0) return;
          var dm = uzbekDoorMesh(M, gp.w - 0.05, 2.05, INNER_T - 0.04, 'x');
          dm.position.set(gp.c, 1.03, wl.z0);
          dm.rotation.y = 0;
          interior.add(dm);
        });
      });
      // Pol va xona yorliqlari
      var views = [];
      flData.rooms.forEach(function (r, ri) {
        var fm = /Sanuzel|Qozonxona|Oshxona/.test(r.name) ? M.floorWet : M.floor;
        views[ri] = furnishRoom(M, interior, r, h.rooms.inner, H, s);
        finishRoom(M, interior, r, h.rooms.inner, H, roomWallMat(M, s, r.name), doorList);
        ceilingRoom(M, ceil, r, h.rooms.inner, H, s);
        var fl = box(r.x1 - r.x0, 0.04, r.z1 - r.z0, fm, (r.x0 + r.x1) / 2, 0.02, (r.z0 + r.z1) / 2, { cast: false });
        interior.add(fl);
        if (r.stairs) {
          var steps = 10, sw = (r.x1 - r.x0) - 0.4, sd = (r.z1 - r.z0) - 0.3;
          for (var si = 0; si < steps; si++) {
            var st = box(sw * 0.45, (H / steps) * (si + 1), sd / steps, M.woodLight, r.x0 + 0.2 + sw * 0.225, (H / steps) * (si + 1) / 2, r.z1 - 0.15 - sd / steps * (si + 0.5));
            interior.add(st);
          }
        }
        var lb = makeLabel(r.name + (r.corridor ? '' : ' · ' + String(r.area).replace('.', ',') + ' m²'), { scale: 0.55, fontSize: 40, bg: 'rgba(255,255,255,0.92)', color: '#123b33' });
        lb.position.set((r.x0 + r.x1) / 2, H + 0.6, (r.z0 + r.z1) / 2);
        labels.add(lb);
      });

      // Devor, deraza, eshik va mebel qimirlamaydi: material bo'yicha birlashtirib,
      // yuzlab chizish buyrug'ini (draw call) o'nlabga tushiramiz
      if (window.HovliEnv && HovliEnv.mergeStatic) [shell, interior, ceil].forEach(function (g) {
        var one = HovliEnv.mergeStatic(g);
        g.clear();
        g.add.apply(g, one.children.slice());
      });
      fg.add(shell, interior, labels, ceil);
      fg.userData = { shell: shell, interior: interior, labels: labels, ceil: ceil, views: views };
      root.add(fg);
      floorsGroup.push(fg);

      // Qavatlararo plita va seysmik belbog'
      var beltY = y0 + H;
      var belt = box(w + 0.06, slabH, d + 0.06, M.concrete, 0, beltY + slabH / 2, 0);
      belt.name = 'slab' + (fi + 1);
      root.add(belt);
      if (fi === 0) wingsO.forEach(function (q) {
        fg.add(box(q.ox1 - q.ox0 + 0.06, slabH, A + 0.03, M.concrete, (q.ox0 + q.ox1) / 2, H + slabH / 2, -d / 2 - A / 2 - 0.015));
      });
      fg.userData.slab = belt;
    }

    // Tom
    var topY = plinthH + nF * (H + slabH);
    var hip = s.roofShape === 'hip';
    var roof = new THREE.Group();
    roof.add(hip ? hipRoof(M, w, d, topY, 25, 0.6, M.roofHouse) : gableRoof(M, w, d, topY, 25, 0.6, M.roofHouse, M.fronton));
    wingsO.forEach(function (q) {
      // qanot tomi: konyok ko'chaga perpendikulyar, old tomoni vaalma yoki fronton
      var ww = q.ox1 - q.ox0, wd2 = A + d;
      var wr = hip ? hipRoof(M, ww, wd2, topY, 25, 0.6, M.roofHouse) : gableRoof(M, wd2, ww, topY, 25, 0.6, M.roofHouse, M.fronton);
      if (!hip) wr.rotation.y = Math.PI / 2;
      wr.position.set((q.ox0 + q.ox1) / 2, 0.01, -A / 2);
      roof.add(wr);
    });
    roof.name = 'roof';
    root.add(roof);

    // Milliy ayvon (terrasa) — hovli tomonda (qanotlar orasida)
    var ay = buildAyvon(M, ayX1 - ayX0, h.ayvon, H, plinthH, nF, slabH);
    ay.position.set((ayX0 + ayX1) / 2, 0, -d / 2 - h.ayvon / 2);
    root.add(ay);

    root.userData = { floors: floorsGroup, roof: roof, topY: topY, ayvon: ay };
    return root;
  }

  function buildAyvon(M, w, ad, H, plinthH, nF, slabH) {
    var g = new THREE.Group();
    g.name = 'ayvon';
    // Supa (pol)
    g.add(box(w, plinthH - 0.05, ad, M.plinth, 0, (plinthH - 0.05) / 2, 0));
    g.add(box(w - 0.1, 0.05, ad - 0.1, M.paver, 0, plinthH - 0.025, 0, { cast: false }));
    // Zinapoya
    var stW = Math.min(2.4, w * 0.3);
    g.add(box(stW, 0.15, 0.35, M.plinth, 0, 0.075, -ad / 2 - 0.35));
    g.add(box(stW, 0.3, 0.3, M.plinth, 0, 0.15, -ad / 2 - 0.12));
    // Ustunlar (o'ymakor yog'och ustunlar)
    var n = Math.max(3, Math.round(w / 2.6) + 1);
    var colH = H;
    for (var i = 0; i < n; i++) {
      var x = -w / 2 + 0.25 + (w - 0.5) * i / (n - 1);
      var zc = -ad / 2 + 0.2;
      g.add(box(0.36, 0.25, 0.36, M.woodDark, x, plinthH + 0.125, zc));        // asos (bazasi)
      g.add(cyl(0.11, 0.13, colH - 0.6, M.wood, x, plinthH + 0.25 + (colH - 0.6) / 2, zc, 10)); // tana
      // o'ymakor halqalar
      g.add(cyl(0.15, 0.15, 0.06, M.woodDark, x, plinthH + 0.9, zc, 10));
      g.add(cyl(0.15, 0.15, 0.06, M.woodDark, x, plinthH + colH - 0.75, zc, 10));
      // kapitel ("sharafa")
      g.add(box(0.5, 0.12, 0.42, M.woodDark, x, plinthH + colH - 0.29, zc));
      g.add(box(0.7, 0.12, 0.3, M.wood, x, plinthH + colH - 0.17, zc));
    }
    // To'sin (balka)
    g.add(box(w, 0.22, 0.3, M.woodDark, 0, plinthH + H - 0.0, -ad / 2 + 0.2));
    // Naqshli karniz (milliy bezak)
    for (var k = 0; k < Math.floor(w / 0.5); k++) {
      var xx = -w / 2 + 0.25 + k * 0.5;
      g.add(box(0.18, 0.18, 0.06, k % 2 ? M.gold : M.woodDark, xx, plinthH + H - 0.24, -ad / 2 + 0.03));
    }
    if (nF === 1) {
      // Ayvon tomi (uy tomiga ulanuvchi qiya tom)
      var r = shedRoof(w + 0.2, ad, plinthH + H + 0.35, 0.12, M.roofHouse, 0.35, -1);
      r.name = 'ayvonRoof';
      g.add(r);
      g.userData.roof = r;
    } else {
      // 2 qavatli uy: ayvon ustida terrasa (balkon) va panjara
      var slab = box(w + 0.1, 0.2, ad + 0.1, M.concrete, 0, plinthH + H + 0.1, 0);
      g.add(slab);
      var railY = plinthH + H + 0.2;
      var rail = new THREE.Group();
      rail.add(box(w, 0.06, 0.06, M.metal, 0, railY + 1.0, -ad / 2 + 0.05));
      rail.add(box(0.06, 0.06, ad, M.metal, -w / 2 + 0.05, railY + 1.0, 0));
      rail.add(box(0.06, 0.06, ad, M.metal, w / 2 - 0.05, railY + 1.0, 0));
      for (var b = 0; b <= Math.floor(w / 0.15); b++) {
        rail.add(box(0.025, 1.0, 0.025, M.metal, -w / 2 + 0.05 + b * 0.15, railY + 0.5, -ad / 2 + 0.05));
      }
      for (var c = 0; c <= Math.floor(ad / 0.15); c++) {
        rail.add(box(0.025, 1.0, 0.025, M.metal, -w / 2 + 0.05, railY + 0.5, -ad / 2 + c * 0.15));
        rail.add(box(0.025, 1.0, 0.025, M.metal, w / 2 - 0.05, railY + 0.5, -ad / 2 + c * 0.15));
      }
      g.add(rail);
      // terrasa ustida soyabon (yengil tom)
      var r2 = shedRoof(w + 0.2, ad, plinthH + 2 * H + 0.25 + 0.3, 0.12, M.roofHouse, 0.3, -1);
      r2.name = 'ayvonRoof';
      g.add(r2);
      g.userData.roof = r2;
      [-1, 1].forEach(function (sx) {
        g.add(cyl(0.08, 0.08, H - 0.1, M.wood, sx * (w / 2 - 0.25), plinthH + H + 0.2 + (H - 0.1) / 2, -ad / 2 + 0.2, 8));
      });
    }
    return g;
  }

  /* -------- 5.2 OSHXONA (yozgi + qishki) + TANDIRXONA -------- */
  function buildKitchen(M, k, s) {
    var g = new THREE.Group();
    g.name = 'kitchen';
    g.position.set((k.x0 + k.x1) / 2, 0, (k.z0 + k.z1) / 2);
    var w = k.w, d = k.d, H = 2.8, t = 0.25;
    var closedW = w * 0.55, openW = w - closedW;
    var cx = -w / 2 + closedW / 2;
    // poydevor
    g.add(box(w, 0.3, d, M.plinth, 0, 0.15, 0));
    // Qishki oshxona (yopiq)
    var cg = new THREE.Group();
    cg.position.set(cx, 0.3, 0);
    wallSegments(cg, -closedW / 2, d / 2 - t / 2, closedW / 2, d / 2 - t / 2, H, t, 0, M.facade, []);
    wallSegments(cg, -closedW / 2, -d / 2 + t / 2, closedW / 2, -d / 2 + t / 2, H, t, 0, M.facade, []);
    wallSegments(cg, -closedW / 2 + t / 2, -d / 2 + t, -closedW / 2 + t / 2, d / 2 - t, H, t, 0, M.facade, []);
    wallSegments(cg, closedW / 2 - t / 2, -d / 2 + t, closedW / 2 - t / 2, d / 2 - t, H, t, 0, M.facade, [{ c: 0, w: 1.0 }]);
    var dm = akfaDoorMesh(M, 0.95, 2.05, t, 'z');
    dm.position.set(closedW / 2 - t / 2, 1.03, 0);
    cg.add(dm);
    var wn = windowMesh(M, 1.1, 1.2, t, 'x');
    wn.position.set(0, 1.6, d / 2 - t / 2);
    cg.add(wn);
    var wn2 = windowMesh(M, 1.0, 1.2, t, 'x');
    wn2.position.set(0, 1.6, -d / 2 + t / 2);
    cg.add(wn2);
    // tutun quvuri (mo'ri)
    cg.add(box(0.45, 1.6, 0.45, M.brickRed, -closedW / 2 + 0.6, H + 0.6, d / 2 - 0.6));
    g.add(cg);
    // Yozgi oshxona (ochiq, ustunli)
    var ox = -w / 2 + closedW + openW / 2;
    g.add(box(openW, 0.05, d, M.paver, ox, 0.325, 0, { cast: false }));
    [[-1, -1], [1, -1], [1, 1]].forEach(function (p) {
      g.add(cyl(0.1, 0.1, H, M.wood, ox + p[0] * (openW / 2 - 0.15), 0.3 + H / 2, p[1] * (d / 2 - 0.15), 8));
    });
    // past devorcha (parapet) ko'cha tomonida
    g.add(box(openW, 0.9, 0.2, M.facade, ox, 0.75, d / 2 - 0.1));
    // o'choq (plita) va stol
    g.add(box(1.2, 0.85, 0.6, M.brickRed, ox - openW / 2 + 0.8, 0.3 + 0.425, d / 2 - 0.55));
    g.add(cyl(0.3, 0.25, 0.25, M.metal, ox - openW / 2 + 0.8, 0.3 + 0.97, d / 2 - 0.55, 14)); // qozon
    g.add(box(1.4, 0.06, 0.8, M.woodLight, ox + 0.2, 1.05, -0.2));
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (p) {
      g.add(box(0.06, 0.72, 0.06, M.woodDark, ox + 0.2 + p[0] * 0.62, 0.3 + 0.36, -0.2 + p[1] * 0.32));
    });
    // Tandir (loydan, LatheGeometry)
    var pts = [];
    for (var i = 0; i <= 10; i++) {
      var tt = i / 10;
      pts.push(new THREE.Vector2(0.55 * Math.sin(Math.PI * (0.25 + 0.6 * tt)) + 0.05, tt * 1.0));
    }
    var tandir = new THREE.Mesh(new THREE.LatheGeometry(pts, 20), M.clay);
    tandir.castShadow = true; tandir.receiveShadow = true;
    var tx = ox + openW / 2 - 0.7, tz = -d / 2 + 0.75;
    tandir.position.set(tx, 0.3 + 0.35, tz);
    g.add(tandir);
    g.add(box(1.3, 0.35, 1.3, M.brickRed, tx, 0.3 + 0.175, tz)); // tandir supasi
    var hole = new THREE.Mesh(new THREE.CircleGeometry(0.22, 16), M.dark);
    hole.rotation.x = -Math.PI / 2;
    hole.position.set(tx, 0.3 + 0.35 + 1.0 + 0.005, tz);
    g.add(hole);
    // Umumiy tom
    var roof = shedRoof(w, d, 0.3 + H + 0.45, 0.14, M.roof, 0.45, -1);
    g.add(roof);
    return g;
  }

  /* -------- 5.3 MOLXONA / QO'YXONA + OMBORXONA -------- */
  function buildBarn(M, bn) {
    var g = new THREE.Group();
    g.name = 'barn';
    var wallMat = bn.material === 'gisht' ? M.brickRed : M.block;
    var H = 2.6, t = bn.material === 'gisht' ? 0.25 : 0.2, d = bn.d;
    // Molxona
    var mg = new THREE.Group();
    var mw = bn.w;
    mg.position.set((bn.x0 + bn.x1) / 2, 0, (bn.z0 + bn.z1) / 2);
    mg.add(box(mw, 0.25, d, M.plinth, 0, 0.125, 0));
    var y0 = 0.25;
    var doorW = Math.min(1.6, mw * 0.3);
    wallSegments(mg, -mw / 2, -d / 2 + t / 2, mw / 2, -d / 2 + t / 2, H, t, y0, wallMat, []);
    wallSegments(mg, -mw / 2, d / 2 - t / 2, mw / 2, d / 2 - t / 2, H, t, y0, wallMat, [{ c: -mw / 4, w: doorW }]);
    wallSegments(mg, -mw / 2 + t / 2, -d / 2 + t, -mw / 2 + t / 2, d / 2 - t, H, t, y0, wallMat, []);
    wallSegments(mg, mw / 2 - t / 2, -d / 2 + t, mw / 2 - t / 2, d / 2 - t, H, t, y0, wallMat, []);
    var dm = doorMesh(M, doorW, 2.05, t, 'x', M.woodDark);
    dm.position.set(-mw / 4, y0 + 1.03, d / 2 - t / 2);
    mg.add(dm);
    [mw / 6, mw / 3 + 0.3].forEach(function (x) {
      var wn = windowMesh(M, 0.6, 0.45, t, 'x');
      wn.position.set(Math.min(x, mw / 2 - 0.6), y0 + 2.0, d / 2 - t / 2);
      mg.add(wn);
    });
    mg.add(shedRoof(mw, d, y0 + H + 0.4, 0.12, M.roof, 0.35, -1));
    // pichan (somon) toylari
    mg.add(box(1.0, 0.5, 0.6, M.hay, mw / 2 - 0.7, 0.25, d / 2 + 0.6));
    mg.add(box(1.0, 0.5, 0.6, M.hay, mw / 2 - 0.7, 0.75, d / 2 + 0.6));
    mg.add(box(1.0, 0.5, 0.6, M.hay, mw / 2 - 1.8, 0.25, d / 2 + 0.6));
    // Sigir va qo'y (ramziy)
    if (window.HovliEnv && window.HovliEnv.makeAnimal) {
      // jonli hayvonlar: 2 sigir, 4 qo'y, tovuqlar — o'z joyida o'tlab yuradi
      [['cow', -mw / 4 + 1.3, 2.0, 0], ['cow', -mw / 4 + 2.6, 2.4, 1], ['sheep', -mw / 4 - 0.6, 1.6, 0], ['sheep', -mw / 4 - 1.2, 2.3, 1], ['sheep', -mw / 4, 2.8, 2], ['sheep', -mw / 4 - 1.8, 1.4, 3],
       ['hen', mw / 4, 2.0, 0], ['hen', mw / 4 + 0.6, 2.4, 1], ['hen', mw / 4 - 0.5, 2.6, 2]].forEach(function (a) {
        var an = window.HovliEnv.makeAnimal(a[0], a[3]);
        an.position.set(a[1], 0, d / 2 + a[2]);
        an.userData.yardR = a[0] === 'hen' ? 1.4 : 1.1;
        mg.add(an);
      });
    } else {
      mg.add(makeCow(M, -mw / 4 + 1.3, d / 2 + 1.1));
      mg.add(makeSheep(M, -mw / 4 - 0.6, d / 2 + 1.0));
    }
    g.add(mg);

    // Omborxona
    var og = new THREE.Group();
    var ow = bn.ow;
    og.position.set((bn.omborX0 + bn.omborX1) / 2 + 0.05, 0, (bn.z0 + bn.z1) / 2);
    og.add(box(ow, 0.25, d * 0.85, M.plinth, 0, 0.125, -d * 0.075));
    var od = d * 0.85, oz = -d * 0.075;
    wallSegments(og, -ow / 2, oz - od / 2 + t / 2, ow / 2, oz - od / 2 + t / 2, H - 0.2, t, y0, wallMat, []);
    wallSegments(og, -ow / 2, oz + od / 2 - t / 2, ow / 2, oz + od / 2 - t / 2, H - 0.2, t, y0, wallMat, [{ c: 0, w: 1.0 }]);
    wallSegments(og, -ow / 2 + t / 2, oz - od / 2 + t, -ow / 2 + t / 2, oz + od / 2 - t, H - 0.2, t, y0, wallMat, []);
    wallSegments(og, ow / 2 - t / 2, oz - od / 2 + t, ow / 2 - t / 2, oz + od / 2 - t, H - 0.2, t, y0, wallMat, []);
    var od2 = doorMesh(M, 0.95, 2.0, t, 'x', M.metal);
    od2.position.set(0, y0 + 1.0, oz + od / 2 - t / 2);
    og.add(od2);
    var rf = shedRoof(ow, od, y0 + H + 0.2, 0.12, M.roof, 0.3, -1);
    rf.position.z = oz;
    og.add(rf);
    g.add(og);
    return g;
  }
  function makeCow(M, x, z) {
    var g = new THREE.Group();
    g.add(box(1.4, 0.65, 0.55, M.cow, 0, 0.95, 0));
    g.add(box(0.45, 0.4, 0.38, M.cow, 0.85, 1.15, 0));
    g.add(box(0.2, 0.15, 0.3, M.white, 1.1, 1.05, 0));
    [[-0.5, -0.18], [0.5, -0.18], [-0.5, 0.18], [0.5, 0.18]].forEach(function (p) {
      g.add(box(0.13, 0.62, 0.13, M.cow, p[0], 0.31, p[1]));
    });
    g.add(box(0.5, 0.3, 0.02, M.white, -0.2, 1.0, 0.28));
    g.position.set(x, 0, z);
    g.rotation.y = 0.4;
    return g;
  }
  function makeSheep(M, x, z) {
    var g = new THREE.Group();
    g.add(box(0.8, 0.45, 0.45, M.sheep, 0, 0.6, 0));
    g.add(box(0.25, 0.25, 0.22, M.dark, 0.5, 0.75, 0));
    [[-0.28, -0.14], [0.28, -0.14], [-0.28, 0.14], [0.28, 0.14]].forEach(function (p) {
      g.add(box(0.08, 0.38, 0.08, M.dark, p[0], 0.19, p[1]));
    });
    g.position.set(x, 0, z);
    g.rotation.y = -0.6;
    return g;
  }

  /* -------- 5.4 NAVES (mashina turargohi) -------- */
  function buildGarage(M, gr) {
    var g = new THREE.Group();
    g.name = 'garage';
    g.position.set((gr.x0 + gr.x1) / 2, 0, (gr.z0 + gr.z1) / 2);
    var w = gr.w, d = gr.d, H = 2.7;
    g.add(box(w, 0.08, d, M.concrete, 0, 0.04, 0, { cast: false }));
    [[-1, -1], [1, -1], [-1, 1], [1, 1], [-1, 0], [1, 0]].forEach(function (p) {
      g.add(box(0.1, H, 0.1, M.metal, p[0] * (w / 2 - 0.1), H / 2, p[1] * (d / 2 - 0.1)));
    });
    if(gr.closed){
      g.add(box(.19,H,d,M.block,-w/2+.095,H/2,0));
      g.add(box(.19,H,d,M.block,w/2-.095,H/2,0));
      g.add(box(w-.38,H,.19,M.block,0,H/2,-d/2+.095));
      g.add(box(w-.38,.39,.19,M.block,0,H-.195,d/2-.095));
      g.add(box(w-.42,H-.42,.055,M.gate,0,(H-.42)/2,d/2-.055));
      for(var sl=.24;sl<H-.45;sl+=.22)g.add(box(w-.48,.023,.038,M.metal,0,sl,d/2-.015));
      var solidRoof=shedRoof(w,d,H+.24,.085,M.roof,.22,-1);
      solidRoof.castShadow=true;g.add(solidRoof);
      return g;
    }
    // fermalar
    [-1, 0, 1].forEach(function (k) {
      g.add(box(w, 0.08, 0.06, M.metal, 0, H + 0.05, k * (d / 2 - 0.1)));
    });
    g.add(box(0.06, 0.08, d, M.metal, -w / 2 + 0.1, H + 0.05, 0));
    g.add(box(0.06, 0.08, d, M.metal, w / 2 - 0.1, H + 0.05, 0));
    var roof = shedRoof(w, d, H + 0.35, 0.06, M.polycarb, 0.25, -1);
    roof.castShadow = false;
    g.add(roof);
    if (window.HovliEnv && HovliEnv.makeGentra) {
      var gentra = HovliEnv.makeGentra();
      gentra.rotation.y = -Math.PI / 2;
      g.add(gentra);
    } else {
      g.add(makeCar(M, 0, 0));
    }
    return g;
  }
  function makeCar(M, x, z) {
    var g = new THREE.Group();
    g.add(box(1.75, 0.6, 4.2, M.carBody, 0, 0.55, 0));
    g.add(box(1.55, 0.5, 2.2, M.carBody, 0, 1.1, -0.2));
    g.add(box(1.5, 0.42, 2.25, M.glass, 0, 1.12, -0.2));
    g.add(box(0.3, 0.12, 0.05, M.gold, -0.6, 0.6, 2.11));
    g.add(box(0.3, 0.12, 0.05, M.gold, 0.6, 0.6, 2.11));
    [[-0.85, 1.3], [0.85, 1.3], [-0.85, -1.3], [0.85, -1.3]].forEach(function (p) {
      var wh = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.33, 0.22, 16), M.tire);
      wh.rotation.z = Math.PI / 2;
      wh.position.set(p[0], 0.33, p[1]);
      wh.castShadow = true;
      g.add(wh);
    });
    g.position.set(x, 0, z);
    return g;
  }

  /* -------- 5.5 TASHQI SANUZEL / HAMMOM -------- */
  function buildBath(M, bt, demoWC) {
    var g = new THREE.Group();
    g.name = 'bath';
    g.position.set((bt.x0 + bt.x1) / 2, 0, (bt.z0 + bt.z1) / 2);
    var w = bt.w, d = bt.d, H = 2.5, t = 0.25;
    g.add(box(w, 0.25, d, M.plinth, 0, 0.125, 0));
    wallSegments(g, -w / 2, -d / 2 + t / 2, w / 2, -d / 2 + t / 2, H, t, 0.25, M.facade, []);
    wallSegments(g, -w / 2, d / 2 - t / 2, w / 2, d / 2 - t / 2, H, t, 0.25, M.facade, [{ c: 0, w: 0.85 }]);
    wallSegments(g, -w / 2 + t / 2, -d / 2 + t, -w / 2 + t / 2, d / 2 - t, H, t, 0.25, M.facade, []);
    wallSegments(g, w / 2 - t / 2, -d / 2 + t, w / 2 - t / 2, d / 2 - t, H, t, 0.25, M.facade, []);
    var dm = doorMesh(M, 0.8, 2.0, t, 'x', M.white);
    dm.position.set(0, 0.25 + 1.0, d / 2 - t / 2);
    g.add(dm);
    var wn = windowMesh(M, 0.5, 0.4, t, 'z');
    wn.position.set(w / 2 - t / 2, 0.25 + 2.0, 0);
    g.add(wn);
    g.add(shedRoof(w, d, 0.25 + H + 0.3, 0.1, M.roof, 0.3, -1));
    if (demoWC) {
      var tx=w/2-0.64, tz=-d/2+0.73;
      g.add(box(0.44,0.58,0.18,M.white,tx,0.69,tz-0.24));
      g.add(box(0.25,0.34,0.32,M.white,tx,0.43,tz+0.05));
      g.add(box(0.46,0.13,0.53,M.white,tx,0.64,tz+0.10));
    }
    // suv baki
    var tank = cyl(0.45, 0.45, 0.9, M.dark, -w / 4, 0.25 + H + 0.75, -d / 4, 16);
    g.add(tank);
    return g;
  }

  /* -------- 5.6 BOG' VA UZUM ISHKOMI -------- */
  function buildGarden(M, gd) {
    var g = new THREE.Group();
    g.name = 'garden';
    // maysazor
    var lawn = box(gd.x1 - gd.x0, 0.03, Math.max(gd.z1 - gd.z0, 0.2), M.grass, (gd.x0 + gd.x1) / 2, 0.015, (gd.z0 + gd.z1) / 2, { cast: false });
    g.add(lawn);
    if (gd.ishkom) {
      var ik = gd.ishkom, iw = ik.x1 - ik.x0, idp = ik.z1 - ik.z0, H = 2.6;
      var ig = new THREE.Group();
      ig.position.set((ik.x0 + ik.x1) / 2, 0, (ik.z0 + ik.z1) / 2);
      var nx = Math.max(2, Math.round(iw / 2.5) + 1), nz = Math.max(2, Math.round(idp / 2.5) + 1);
      for (var i = 0; i < nx; i++) for (var j = 0; j < nz; j++) {
        var px = -iw / 2 + iw * i / (nx - 1), pz = -idp / 2 + idp * j / (nz - 1);
        ig.add(box(0.08, H, 0.08, M.metal, px, H / 2, pz));
      }
      for (var j2 = 0; j2 < nz; j2++) ig.add(box(iw, 0.05, 0.05, M.metal, 0, H, -idp / 2 + idp * j2 / (nz - 1)));
      for (var i2 = 0; i2 < nx; i2++) ig.add(box(0.05, 0.05, idp, M.metal, -iw / 2 + iw * i2 / (nx - 1), H, 0));
      // tok (uzum) barglari
      var canopy = new THREE.Mesh(new THREE.BoxGeometry(iw + 0.4, 0.25, idp + 0.4, 6, 1, 6), M.vine);
      var pos = canopy.geometry.attributes.position;
      for (var v = 0; v < pos.count; v++) pos.setY(v, pos.getY(v) + (Math.random() - 0.5) * 0.18);
      canopy.geometry.computeVertexNormals();
      canopy.position.y = H + 0.12;
      canopy.castShadow = true;
      ig.add(canopy);
      // uzum boshlari
      for (var k = 0; k < Math.min(18, Math.floor(iw * idp / 2)); k++) {
        var bunch = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.3, 7), M.grape);
        bunch.rotation.x = Math.PI;
        bunch.position.set((Math.random() - 0.5) * (iw - 0.4), H - 0.15, (Math.random() - 0.5) * (idp - 0.4));
        ig.add(bunch);
      }
      // tok tanalari
      for (var i3 = 0; i3 < nx; i3++) {
        ig.add(cyl(0.05, 0.07, H, M.trunk, -iw / 2 + iw * i3 / (nx - 1) + 0.15, H / 2, -idp / 2 + 0.12, 6));
      }
      // So'ri (tapchan)
      if (iw > 3 && idp > 2.4) {
        var sw = Math.min(2.4, iw * 0.4), sd = Math.min(2.0, idp * 0.6);
        ig.add(box(sw, 0.45, sd, M.woodLight, 0, 0.3, 0));
        ig.add(box(sw - 0.2, 0.08, sd - 0.2, M.textile, 0, 0.57, 0));
        ig.add(box(sw, 0.35, 0.06, M.woodDark, 0, 0.75, -sd / 2));
        ig.add(box(0.06, 0.35, sd, M.woodDark, -sw / 2, 0.75, 0));
        ig.add(box(0.06, 0.35, sd, M.woodDark, sw / 2, 0.75, 0));
        ig.add(box(0.7, 0.3, 0.5, M.woodDark, 0, 0.75, 0)); // xontaxta
      }
      g.add(ig);
    }
    // Mevali daraxtlar
    gd.trees.forEach(function (p, idx) {
      g.add(makeTree(M, p[0], p[1], 0.85 + (idx % 3) * 0.15, idx % 2 ? M.leaf : M.leafDark));
    });
    return g;
  }
  function makeTree(M, x, z, s, leafMat) {
    var g = new THREE.Group();
    g.add(cyl(0.09 * s, 0.14 * s, 1.6 * s, M.trunk, 0, 0.8 * s, 0, 7));
    if (window.HovliRural) {
      var greens=[0x4b6336,0x668544,0x9abb60];
      var palette=M.ruralLeaves || (M.ruralLeaves=greens.map(function(c){return new THREE.MeshStandardMaterial({color:c,roughness:1});}));
      for(var j=0;j<6;j++){
        var ang=j*2.39996,rr=j<2?.12:.58;
        var f=new THREE.Mesh(new THREE.IcosahedronGeometry((1.0-j*.062)*s,2),palette[j%3]);
        f.position.set(Math.cos(ang)*rr*s,(1.95+.17*j)*s,Math.sin(ang)*rr*s);
        f.scale.set(1.0,.8+.041*j,.83+.03*j);
        f.castShadow=j<3;g.add(f);
      }
    } else {
      var f1 = new THREE.Mesh(new THREE.IcosahedronGeometry(1.1 * s, 0), leafMat);
      f1.position.y = 2.3 * s; f1.castShadow = true;
      var f2 = new THREE.Mesh(new THREE.IcosahedronGeometry(0.8 * s, 0), leafMat);
      f2.position.set(0.5 * s, 2.0 * s, 0.3 * s); f2.castShadow = true;
      g.add(f1, f2);
    }
    g.position.set(x, 0, z);
    return g;
  }

  /* -------- 5.6b BASSEYN -------- */
  function buildPool(M, p) {
    var g = new THREE.Group();
    g.name = 'pool';
    g.position.set((p.x0 + p.x1) / 2, 0, (p.z0 + p.z1) / 2);
    var w = p.w, d = p.d;
    g.add(box(w + 1.6, 0.08, d + 1.6, M.paver, 0, 0.04, 0, { cast: false }));   // atrofidagi maydoncha
    var rim = 0.25, rh = 0.18;                                                    // bortlar
    g.add(box(w + 0.5, rh, rim, M.poolTile, 0, 0.08 + rh / 2, d / 2 + rim / 2));
    g.add(box(w + 0.5, rh, rim, M.poolTile, 0, 0.08 + rh / 2, -d / 2 - rim / 2));
    g.add(box(rim, rh, d, M.poolTile, w / 2 + rim / 2, 0.08 + rh / 2, 0));
    g.add(box(rim, rh, d, M.poolTile, -w / 2 - rim / 2, 0.08 + rh / 2, 0));
    var water = new THREE.Mesh(new THREE.BoxGeometry(w, 0.06, d), M.pool);       // suv
    water.position.y = 0.12;
    water.receiveShadow = true;
    g.add(water);
    [-0.25, 0.25].forEach(function (dx) {                                         // narvoncha
      g.add(cyl(0.03, 0.03, 1.0, M.metal, w / 2 - 0.6 + dx, 0.55, d / 2 + 0.05, 8));
    });
    [-1, 1].forEach(function (k) {                                                // shezlonglar
      var lx = k * Math.min(w / 4, 1.6);
      g.add(box(0.7, 0.25, 1.8, M.white, lx, 0.2, -d / 2 - 1.35));
      g.add(box(0.7, 0.5, 0.12, M.white, lx, 0.45, -d / 2 - 2.15));
    });
    return g;
  }

  /* -------- 5.6c SHIYPON (BESEDKA) -------- */
  function buildBesedka(M, bs) {
    var g = new THREE.Group();
    g.name = 'besedka';
    g.position.set((bs.x0 + bs.x1) / 2, 0, (bs.z0 + bs.z1) / 2);
    var s = bs.w, H = 2.5;
    g.add(box(s, 0.3, s, M.plinth, 0, 0.15, 0));
    g.add(box(s - 0.1, 0.05, s - 0.1, M.woodLight, 0, 0.325, 0, { cast: false }));
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (p) {
      g.add(box(0.16, H, 0.16, M.wood, p[0] * (s / 2 - 0.15), 0.3 + H / 2, p[1] * (s / 2 - 0.15)));
    });
    g.add(box(s - 0.3, 0.08, 0.06, M.woodDark, 0, 1.15, -s / 2 + 0.15));        // panjara
    g.add(box(0.06, 0.08, s - 0.3, M.woodDark, -s / 2 + 0.15, 1.15, 0));
    g.add(box(0.06, 0.08, s - 0.3, M.woodDark, s / 2 - 0.15, 1.15, 0));
    g.add(box(s, 0.15, 0.15, M.woodDark, 0, 0.3 + H, s / 2 - 0.15));             // to'sinlar
    g.add(box(s, 0.15, 0.15, M.woodDark, 0, 0.3 + H, -s / 2 + 0.15));
    var roof = new THREE.Mesh(new THREE.ConeGeometry(s * 0.82, 1.4, 4, 1), M.roof); // piramida tom
    roof.rotation.y = Math.PI / 4;
    roof.position.y = 0.3 + H + 0.78;
    roof.castShadow = true; roof.receiveShadow = true;
    g.add(roof);
    g.add(cyl(0.6, 0.6, 0.06, M.woodLight, 0, 1.05, 0, 20));                    // stol
    g.add(cyl(0.08, 0.1, 0.72, M.woodDark, 0, 0.66, 0, 8));
    g.add(box(s * 0.6, 0.08, 0.4, M.textile, 0, 0.75, -s / 2 + 0.55));          // o'rindiqlar
    g.add(box(0.4, 0.08, s * 0.5, M.textile, -s / 2 + 0.55, 0.75, 0));
    return g;
  }

  /* -------- 5.7 HOVLI DEVORI (ZABOR), DARVOZA, KO'CHA -------- */
  function buildFence(M, L, s) {
    var g = new THREE.Group();
    g.name = 'fence';
    var W = L.W, D = L.D, H = 2.2, t = 0.2;
    var mat = s.fenceMaterial === 'gisht' ? M.brickRed : M.block;
    var gate = L.gate;
    var gx0 = gate.x - gate.w / 2, gx1 = gate.x + gate.w / 2;
    var kx0 = gate.kalitkaX - gate.kalitkaW / 2, kx1 = gate.kalitkaX + gate.kalitkaW / 2;
    // old devor (ko'cha tomoni) — darvoza va kalitka bo'shliqlari bilan
    wallSegments(g, -W / 2, D / 2, W / 2, D / 2, H, t, 0, mat, [
      { c: gate.x, w: gate.w + 0.0 },
      { c: gate.kalitkaX, w: gate.kalitkaW }
    ].map(function (gp) { return gp; }));
    // wallSegments peremichka qo'shadi — darvoza tepasini ochiq qoldiramiz:
    // (peremichka balandligi H-2.1=0.1 m — dekorativ chiziq sifatida qoladi)
    // orqa va yon devorlar
    wallSegments(g, -W / 2, -D / 2, W / 2, -D / 2, H, t, 0, mat, []);
    wallSegments(g, -W / 2, -D / 2, -W / 2, D / 2, H, t, 0, mat, []);
    wallSegments(g, W / 2, -D / 2, W / 2, D / 2, H, t, 0, mat, []);
    // ustunlar (har ~3 m da)
    function pillars(x0, z0, x1, z1) {
      var len = Math.hypot(x1 - x0, z1 - z0);
      var n = Math.max(1, Math.round(len / 3));
      for (var i = 0; i <= n; i++) {
        var x = x0 + (x1 - x0) * i / n, z = z0 + (z1 - z0) * i / n;
        if (Math.abs(z - D / 2) < 0.01 && ((x > gx0 - 0.3 && x < gx1 + 0.3) || (x > kx0 - 0.3 && x < kx1 + 0.3))) continue;
        g.add(box(0.4, H + 0.2, 0.4, mat, x, (H + 0.2) / 2, z));
        g.add(box(0.5, 0.08, 0.5, M.concrete, x, H + 0.24, z));
      }
    }
    pillars(-W / 2, -D / 2, W / 2, -D / 2);
    pillars(-W / 2, -D / 2, -W / 2, D / 2);
    pillars(W / 2, -D / 2, W / 2, D / 2);
    pillars(-W / 2, D / 2, W / 2, D / 2);
    // devor tepasidagi qopqoq
    [[0, -D / 2, W, 0], [-W / 2, 0, 0, D], [W / 2, 0, 0, D]].forEach(function (c) {
      var cap = c[2] ? box(c[2], 0.06, t + 0.1, M.concrete, c[0], H + 0.03, c[1]) : box(t + 0.1, 0.06, c[3], M.concrete, c[0], H + 0.03, c[1]);
      g.add(cap);
    });

    // Darvoza ustunlari
    var postH = gate.darvozaxona ? 3.2 : 2.6;
    [gx0 - 0.25, gx1 + 0.25, kx0 - 0.25].forEach(function (x) {
      g.add(box(0.5, postH, 0.5, mat, x, postH / 2, D / 2));
      g.add(box(0.6, 0.1, 0.6, M.concrete, x, postH + 0.05, D / 2));
    });
    // Darvoza tavaqalari (metall, naqshli)
    var leafW = gate.w / 2 - 0.03, leafH = 2.1;
    [-1, 1].forEach(function (sx) {
      var lx = gate.x + sx * (gate.w / 4);
      g.add(box(leafW, leafH, 0.08, M.gate, lx, 0.1 + leafH / 2, D / 2));
      // naqshlar
      for (var i = 0; i < 4; i++) {
        g.add(box(0.04, leafH - 0.4, 0.1, M.gold, lx - leafW / 2 + leafW * (i + 0.5) / 4, 0.1 + leafH / 2, D / 2));
      }
      g.add(box(leafW - 0.1, 0.06, 0.1, M.gold, lx, 0.1 + leafH - 0.25, D / 2));
      // tepa naqshi (yarim aylana)
      var arc = new THREE.Mesh(new THREE.TorusGeometry(leafW / 2 - 0.1, 0.03, 6, 20, Math.PI), M.gold);
      arc.position.set(lx, 0.1 + leafH - 0.25, D / 2 + 0.05);
      g.add(arc);
    });
    // Kalitka (piyodalar eshigi)
    g.add(box(gate.kalitkaW - 0.05, 2.0, 0.08, M.gate, gate.kalitkaX, 1.05, D / 2));
    g.add(box(0.05, 1.6, 0.1, M.gold, gate.kalitkaX, 1.05, D / 2));
    // Darvozaxona (darvoza usti tomchasi)
    if (gate.darvozaxona) {
      var span = (gx1 + 0.25) - (kx0 - 0.25) + 0.8;
      var cxg = ((gx1 + 0.25) + (kx0 - 0.25)) / 2;
      var gr = gableRoof(M, span, 1.6, postH + 0.1, 28, 0.25, M.roof, M.roof);
      gr.position.set(cxg, 0, D / 2);
      g.add(gr);
      g.add(box(span, 0.2, 0.7, M.woodDark, cxg, postH + 0.05, D / 2));
    }

    /* Ko'cha */
    var street = new THREE.Group();
    street.name = 'street';
    var SW = W + 60;
    var z = D / 2 + 0.1;
    street.add(box(SW, 0.12, 1.6, M.sidewalk, 0, 0.06, z + 0.8, { cast: false }));           // trotuar
    street.add(box(SW, 0.05, 0.6, M.concrete, 0, 0.02, z + 1.9, { cast: false }));            // ariq cheti
    street.add(box(SW, 0.03, 0.4, M.water, 0, 0.03, z + 1.9, { cast: false }));               // ariq suvi
    street.add(box(SW, 0.04, 7, M.asphalt, 0, 0.02, z + 5.7, { cast: false }));               // asfalt
    for (var x = -SW / 2 + 1; x < SW / 2; x += 4) {
      street.add(box(2, 0.01, 0.15, M.white, x, 0.045, z + 5.7, { cast: false }));
    }
    street.add(box(SW, 0.12, 1.6, M.sidewalk, 0, 0.06, z + 10.0, { cast: false }));
    // terak/tut daraxtlari ariq bo'yida
    for (var tx = -SW / 2 + 4; tx < SW / 2; tx += 7) {
      if (Math.abs(tx - gate.x) < 2.5 || (gate.kalitkaX != null && Math.abs(tx - gate.kalitkaX) < 4)) continue;
      street.add(makeTree(M, tx, z + 2.5, 1.1, M.leafDark));
    }
    // KO'CHA yozuvi
    if (!window.HovliRural) {
      var lb = makeLabel('KO‘CHA', { scale: 1.1, fontSize: 48, bg: 'rgba(30,30,30,0.75)' });
      lb.position.set(-W / 4, 1.2, z + 5.7);
      lb.userData.isStreetLabel = true;
      street.add(lb);
    }
    g.add(street);
    return g;
  }

  /* -------- 5.8 HOVLI YERI, YO'LAKLAR -------- */
  function buildGround(M, L) {
    var g = new THREE.Group();
    var big = new THREE.Mesh(new THREE.PlaneGeometry(2600, 2600), M.ground);
    big.rotation.x = -Math.PI / 2;
    big.position.y = -0.02;
    big.receiveShadow = true;
    g.add(big);
    var yard = box(L.W, 0.02, L.D, M.yard, 0, 0.0, 0, { cast: false });
    g.add(yard);
    // darvozadan uyga yo'lak
    var gate = L.gate;
    var h = L.items.house;
    var zTop = L.D / 2;
    var zBot = h ? (h.rot ? h.fz1 - 1.6 : h.ayvonZ0 - 1.2) : L.D / 2 - 6;
    var pw = gate.w + 0.6;
    g.add(box(pw, 0.03, zTop - zBot, M.paver, gate.x, 0.025, (zTop + zBot) / 2, { cast: false }));
    if (h && h.rot) {
      // ayvon oldidagi yo'lak va darvozagacha ko'ndalang yo'lak
      g.add(box(1.6, 0.03, h.az1 - h.az0, M.paver, h.ax1 + 0.8, 0.025, (h.az0 + h.az1) / 2, { cast: false }));
      var cx0 = h.ax1, cx1 = gate.x;
      if (cx1 > cx0) g.add(box(cx1 - cx0, 0.03, 1.6, M.paver, (cx0 + cx1) / 2, 0.025, zBot + 0.8, { cast: false }));
    } else if (h) {
      var x0 = Math.min(h.x - h.w / 2, gate.x - pw / 2), x1 = Math.max(h.x + h.w / 2, gate.x + pw / 2);
      g.add(box(x1 - x0, 0.03, 1.6, M.paver, (x0 + x1) / 2, 0.025, h.ayvonZ0 - 0.8, { cast: false }));
    }
    return g;
  }

  /* ==================================================================
     6. SAHNANI YIG'ISH
  ================================================================== */
  var BUILDING_NAMES = {
    house: '🏠 Asosiy uy',
    kitchen: '🍳 Oshxona + Tandir',
    barn: '🐄 Molxona + Ombor',
    garage: '🚗 Naves',
    bath: '🚿 Hammom',
    garden: '🍇 Ishkom',
    pool: '🏊 Basseyn',
    besedka: '⛱ Shiypon'
  };

  function buildAll(M, L, s) {
    var root = new THREE.Group();
    applyGate(M, s.gateType);
    root.name = 'hovli';
    var labels = new THREE.Group(); labels.name = 'buildingLabels';
    root.add(buildGround(M, L));
    root.add(buildFence(M, L, s));
    var it = L.items, refs = {};
    function label(key, x, y, z) {
      var demoLabels = {kitchen: 'Tandirxona + oshxona', barn: 'Molxona', bath: 'Hammom + hojatxona'};
      var lb = makeLabel((key==='garage' && it.garage.closed ? '🚗 Yopiq garaj' : '') || (s.demoWC && demoLabels[key]) || BUILDING_NAMES[key], { scale: 0.85 });
      lb.position.set(x, y, z);
      labels.add(lb);
    }
    if (it.house) {
      refs.house = buildHouse(M, it.house, s);
      root.add(refs.house);
      label('house', it.house.x, refs.house.userData.topY + 4.2, it.house.z);
    }
    if (it.kitchen) {
      refs.kitchen = buildKitchen(M, it.kitchen, s);
      root.add(refs.kitchen);
      label('kitchen', (it.kitchen.x0 + it.kitchen.x1) / 2, 5.0, (it.kitchen.z0 + it.kitchen.z1) / 2);
    }
    if (it.barn) {
      refs.barn = buildBarn(M, it.barn);
      root.add(refs.barn);
      label('barn', (it.barn.x0 + it.barn.omborX1) / 2, 4.6, (it.barn.z0 + it.barn.z1) / 2);
    }
    if (it.garage) {
      refs.garage = buildGarage(M, it.garage);
      root.add(refs.garage);
      label('garage', (it.garage.x0 + it.garage.x1) / 2, 4.4, (it.garage.z0 + it.garage.z1) / 2);
    }
    if (it.bath) {
      refs.bath = buildBath(M, it.bath, s.demoWC);
      root.add(refs.bath);
      label('bath', (it.bath.x0 + it.bath.x1) / 2, 4.4, (it.bath.z0 + it.bath.z1) / 2);
    }
    if (it.garden) {
      refs.garden = buildGarden(M, it.garden);
      root.add(refs.garden);
      if (it.garden.ishkom) {
        var ik = it.garden.ishkom;
        label('garden', (ik.x0 + ik.x1) / 2, 3.9, (ik.z0 + ik.z1) / 2);
      }
    }
    if (it.pool) {
      refs.pool = buildPool(M, it.pool);
      root.add(refs.pool);
      label('pool', (it.pool.x0 + it.pool.x1) / 2, 2.6, (it.pool.z0 + it.pool.z1) / 2);
    }
    if (it.besedka) {
      refs.besedka = buildBesedka(M, it.besedka);
      root.add(refs.besedka);
      label('besedka', (it.besedka.x0 + it.besedka.x1) / 2, 5.0, (it.besedka.z0 + it.besedka.z1) / 2);
    }
    root.add(labels);
    root.userData = { refs: refs, labels: labels };
    return root;
  }

  /* Plan (ichki xonalar) rejimi — har kadrda chaqiriladi (animatsiya t: 0..1) */
  function applyPlanMode(root, t, planFloor) {
    var house = root.userData.refs.house;
    if (!house) return;
    var ud = house.userData;
    var on = t > 0.001;
    // tomni ko'tarish va shaffof qilish
    ud.roof.position.y = t * 6;
    var op = 1 - 0.85 * t;
    ud.roof.traverse(function (o) {
      if (o.isMesh) { o.material.opacity = op; o.material.depthWrite = op > 0.95; o.castShadow = op > 0.95; }
    });
    if (ud.ayvon.userData.roof) {
      ud.ayvon.userData.roof.visible = t < 0.5;
    }
    var nF = ud.floors.length;
    var sel = Math.min(planFloor || 1, nF);
    ud.floors.forEach(function (fg, i) {
      var isSel = (i + 1) === sel;
      var above = (i + 1) > sel;
      fg.userData.interior.visible = on && isSel;
      fg.userData.labels.visible = on && t > 0.6 && isSel;
      fg.visible = !(on && above);
      if (fg.userData.slab) fg.userData.slab.visible = !(on && (i + 1) >= sel);
    });
    // 2-qavatni ko'rsatishda tomni ko'proq ko'taramiz
    if (on && sel < nF) ud.roof.visible = t < 0.3; else ud.roof.visible = true;
  }

  /* Ichki 360° rejimi: tanlangan qavat ichi + shift ko'rinadi (floor=0 — o'chirish) */
  function applyWalkMode(root, floor) {
    var house = root.userData.refs && root.userData.refs.house;
    if (!house) return;
    house.userData.floors.forEach(function (fg, i) {
      var on = !!floor && (i + 1) === floor;
      if (floor) { fg.visible = true; fg.userData.interior.visible = on; fg.userData.labels.visible = false; if (fg.userData.slab) fg.userData.slab.visible = true; }
      fg.userData.ceil.visible = on;
    });
  }

  window.HovliModels = {
    applyWalkMode: applyWalkMode,
    FACADES: FACADES,
    ROOFS: ROOFS,
    GATES: GATES,
    applyGate: applyGate,
    BUILDING_NAMES: BUILDING_NAMES,
    createMaterials: createMaterials,
    applyFacade: applyFacade,
    applyRoof: applyRoof,
    buildAll: buildAll,
    applyPlanMode: applyPlanMode,
    makeLabel: makeLabel
  };
})();
