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

  /* Uy ichidagi xonalar sxemasi (qatorlar bo'yicha ulushlar) */
  var ROOM_SCHEMES = {
    '1floor': [
      {
        street: [
          { name: 'Yotoqxona 1', f: 1, win: 1, side: 'street' },
          { name: 'Yotoqxona 2', f: 1, win: 1, side: 'street' },
          { name: 'Yotoqxona 3', f: 1, win: 1, side: 'street', minW: 10 }
        ],
        yard: [
          { name: 'Mehmonxona', f: 0.42, win: 2, side: 'yard' },
          { name: 'Dahliz', f: 0.16, win: 0, side: 'yard', entry: true },
          { name: 'Oshxona', f: 0.25, win: 1, side: 'yard' },
          { name: 'Sanuzel', f: 0.17, win: 1, side: 'yard', small: true }
        ]
      }
    ],
    '2floor': [
      {
        street: [
          { name: 'Yotoqxona', f: 0.42, win: 1, side: 'street' },
          { name: 'Zina', f: 0.22, win: 1, side: 'street', stairs: true },
          { name: 'Sanuzel', f: 0.36, win: 1, side: 'street', small: true }
        ],
        yard: [
          { name: 'Mehmonxona', f: 0.45, win: 2, side: 'yard' },
          { name: 'Dahliz', f: 0.2, win: 0, side: 'yard', entry: true },
          { name: 'Oshxona', f: 0.35, win: 1, side: 'yard' }
        ]
      },
      {
        street: [
          { name: 'Yotoqxona 1', f: 0.42, win: 1, side: 'street' },
          { name: 'Zina', f: 0.22, win: 1, side: 'street', stairs: true },
          { name: 'Sanuzel', f: 0.36, win: 1, side: 'street', small: true }
        ],
        yard: [
          { name: 'Yotoqxona 2', f: 0.5, win: 1, side: 'yard' },
          { name: 'Yotoqxona 3', f: 0.5, win: 1, side: 'yard', terrace: true }
        ]
      }
    ]
  };

  var OUTER_T = 0.38;   // tashqi devor qalinligi (1.5 g'isht)
  var INNER_T = 0.25;   // ichki devor qalinligi (1 g'isht)
  var CORRIDOR = 1.5;   // koridor eni

  /**
   * Uy xonalarini hisoblaydi (uyning lokal koordinatalarida).
   * x: [-w/2, w/2], z: [-d/2 (hovli/ayvon tomoni), d/2 (ko'cha tomoni)]
   */
  function computeRooms(w, d, houseType) {
    var scheme = ROOM_SCHEMES[houseType] || ROOM_SCHEMES['1floor'];
    var iw = w - 2 * OUTER_T, id = d - 2 * OUTER_T;
    var ix0 = -iw / 2, ix1 = iw / 2, iz0 = -id / 2, iz1 = id / 2;
    var rb = id * 0.45;                        // ko'cha tomondagi qator chuqurligi
    var zStreet0 = iz1 - rb;                   // ko'cha qatori boshlanishi
    var zCorr0 = zStreet0 - CORRIDOR;          // koridor boshlanishi
    var floors = [];

    scheme.forEach(function (fl, fi) {
      var rooms = [], walls = [];
      function placeRow(list, z0, z1, rowName) {
        var items = list.filter(function (r) { return !r.minW || iw >= r.minW; });
        var sum = items.reduce(function (s, r) { return s + r.f; }, 0);
        var x = ix0;
        items.forEach(function (r, idx) {
          var rw = iw * r.f / sum;
          var x1 = idx === items.length - 1 ? ix1 : x + rw;
          rooms.push({
            name: r.name, x0: x, x1: x1, z0: z0, z1: z1, row: rowName,
            win: r.win, side: r.side, entry: !!r.entry, stairs: !!r.stairs,
            small: !!r.small, terrace: !!r.terrace
          });
          if (idx > 0) walls.push({ x0: x, z0: z0, x1: x, z1: z1, gaps: [] });
          x = x1;
        });
      }
      placeRow(fl.street, zStreet0, iz1, 'street');
      placeRow(fl.yard, iz0, zCorr0, 'yard');
      rooms.push({ name: 'Koridor', x0: ix0, x1: ix1, z0: zCorr0, z1: zStreet0, row: 'corr', win: 0, side: null, corridor: true });

      // Koridor devorlari (eshik o'rinlari bilan)
      function gapsFor(row) {
        return rooms.filter(function (r) { return r.row === row; }).map(function (r) {
          var c = (r.x0 + r.x1) / 2;
          var gw = (r.entry || r.stairs) ? Math.min(r.x1 - r.x0 - 0.3, 1.6) : 0.9;
          return { c: c, w: gw };
        });
      }
      walls.push({ x0: ix0, z0: zStreet0, x1: ix1, z1: zStreet0, gaps: gapsFor('street') });
      walls.push({ x0: ix0, z0: zCorr0, x1: ix1, z1: zCorr0, gaps: gapsFor('yard') });

      // Xonalarning sof (devorsiz) o'lchamlari
      rooms.forEach(function (r) {
        var eps = 0.01;
        var nw = (r.x1 - r.x0) - (r.x0 > ix0 + eps ? INNER_T / 2 : 0) - (r.x1 < ix1 - eps ? INNER_T / 2 : 0);
        var nd = (r.z1 - r.z0) - (r.z0 > iz0 + eps ? INNER_T / 2 : 0) - (r.z1 < iz1 - eps ? INNER_T / 2 : 0);
        r.netW = r1(nw); r.netD = r1(nd); r.area = r1(nw * nd);
      });

      var interiorLen = walls.reduce(function (s, wl) {
        return s + Math.hypot(wl.x1 - wl.x0, wl.z1 - wl.z0);
      }, 0);
      var doors = rooms.filter(function (r) { return r.row !== 'corr' && !r.entry && !r.stairs; }).length;
      var windows = rooms.reduce(function (s, r) { return s + (r.win || 0); }, 0);
      floors.push({ index: fi, rooms: rooms, walls: walls, interiorLen: interiorLen, doors: doors, windows: windows });
    });
    return { floors: floors, inner: { x0: ix0, x1: ix1, z0: iz0, z1: iz1 } };
  }

  /**
   * Butun hovli joylashuvini hisoblaydi.
   * @param {object} s — ilova holati (state)
   */
  function computeLayout(s) {
    var W = s.width, D = s.depth, b = s.buildings;
    var two = s.houseType === '2floor';
    var m = 1.0;                       // devordan (zabor) ichki chekinish
    var innerW = W - 2 * m;
    var res = {
      W: W, D: D, sotix: r1(W * D / 100), margin: m,
      items: {}, warnings: [], crowded: false, severe: false,
      builtArea: 0, density: 0
    };

    /* --- Naves (mashina turargohi) --- */
    var gar = null;
    if (b.garage) gar = { w: clamp(innerW * 0.25, 3.2, 4.0), d: clamp(D * 0.2, 4.8, 6.0) };

    /* --- Darvoza --- */
    var gateW = clamp(innerW * 0.22, 3.0, 3.6);
    var kalitkaW = 1.0;

    /* --- Asosiy uy --- */
    var house = null;
    if (b.house) {
      var tW = two ? 10.5 : 13.0;
      var tD = two ? 9.0 : 10.0;
      var avail = innerW - (gar ? gar.w + 1.0 : 3.6);
      var hw = clamp(avail, 6.0, tW);
      if (avail < 6.0) hw = Math.max(4.8, avail);
      house = { w: hw, d: tD, ayvon: two ? 2.4 : 2.8 };
    }

    var hasMid = !!(b.kitchen || b.bath);
    var dims = {
      setback: clamp(D * 0.06, 1.5, 3.0),
      hd: house ? house.d : 0,
      ay: house ? house.ayvon : 0,
      mid: hasMid ? 5.0 : 0,
      back: b.barn ? 5.0 : 0,
      garden: b.garden ? 3.0 : 0,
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
        hd: house ? (two ? 7.0 : 7.5) : 0,
        ay: house ? 1.8 : 0,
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
    if (house) { house.d = dims.hd; house.ayvon = dims.ay; }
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
      var regionX1 = gar ? gar.x0 - 1.0 : res.gate.kalitkaX - kalitkaW / 2 - 0.3;
      var cx = (regionX0 + regionX1) / 2;
      if (regionX1 - regionX0 < house.w) cx = regionX0 + house.w / 2;
      house.x = cx;
      house.z1 = zFront - dims.setback;        // ko'cha tomondagi devor
      house.z0 = house.z1 - house.d;           // hovli tomondagi devor
      house.z = (house.z0 + house.z1) / 2;
      house.ayvonZ0 = house.z0 - house.ayvon;
      house.type = s.houseType;
      house.floorsCount = two ? 2 : 1;
      house.rooms = computeRooms(house.w, house.d, s.houseType);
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

    /* Bog' va uzum ishkomi */
    if (b.garden) {
      var gz1 = zFrontBottom - dims.gap * 0.6;
      var gz0 = hasMid ? midZ1 + dims.gap * 0.6 : backTop + (b.barn ? dims.gap : 0.5);
      var gx0 = -W / 2 + m + 0.3, gx1 = W / 2 - m - 0.3;
      var g = { x0: gx0, x1: gx1, z0: gz0, z1: gz1, trees: [] };
      var depthG = gz1 - gz0;
      // Ishkom
      if (depthG >= 2.5) {
        var iwid = Math.min(8.0, (gx1 - gx0) * 0.6);
        var icx = house ? clamp(house.x, gx0 + iwid / 2, gx1 - iwid / 2) : (gx0 + gx1) / 2;
        g.ishkom = { x0: icx - iwid / 2, x1: icx + iwid / 2, z0: gz0 + 0.3, z1: Math.min(gz1 - 0.3, gz0 + 0.3 + Math.min(depthG - 0.6, 6.0)) };
      } else if (hasMid) {
        var lx = res.items.kitchen ? res.items.kitchen.x1 + 0.6 : -W / 2 + m + 0.5;
        var rx = res.items.bath ? res.items.bath.x0 - 0.6 : W / 2 - m - 0.5;
        if (rx - lx >= 3) g.ishkom = { x0: lx, x1: Math.min(rx, lx + 8), z0: midZ0 + 0.3, z1: midZ1 - 0.3 };
      }
      // Mevali daraxtlar
      var treeSpots = [];
      if (depthG >= 2.0) {
        var ix0g = g.ishkom ? g.ishkom.x0 : (gx0 + gx1) / 2;
        var ix1g = g.ishkom ? g.ishkom.x1 : (gx0 + gx1) / 2;
        var zc = (gz0 + gz1) / 2;
        for (var tx = gx0 + 1.2; tx < ix0g - 1.0; tx += 3.2) treeSpots.push([tx, zc]);
        for (var tx2 = gx1 - 1.2; tx2 > ix1g + 1.0; tx2 -= 3.2) treeSpots.push([tx2, zc]);
      }
      // Orqa qismda bo'sh joy bo'lsa (molxona yo'q bo'lsa)
      if (!b.barn) {
        var zb = -D / 2 + m + 1.6;
        if (!hasMid || zb < (midZ0 || 0) - 1.6) {
          for (var bx = -W / 2 + m + 1.5; bx < W / 2 - m - 1.0; bx += 3.5) treeSpots.push([bx, zb]);
        }
      } else {
        var leftX = res.items.barn.omborX1 + 1.5;
        for (var bx2 = leftX; bx2 < W / 2 - m - 1.0; bx2 += 3.2) treeSpots.push([bx2, zBackEdge + 1.8]);
      }
      g.trees = treeSpots.slice(0, 14);
      res.items.garden = g;
    }

    /* --- Zichlik va ogohlantirishlar --- */
    var built = 0;
    if (house) built += house.w * (house.d + house.ayvon);
    if (gar) built += gar.w * gar.d;
    if (res.items.kitchen) built += res.items.kitchen.w * res.items.kitchen.d;
    if (res.items.bath) built += res.items.bath.w * res.items.bath.d;
    if (res.items.barn) built += (res.items.barn.w + res.items.barn.ow) * res.items.barn.d;
    res.builtArea = r1(built);
    res.density = built / (W * D);

    var cnt = ['house', 'kitchen', 'barn', 'garage', 'bath', 'garden'].filter(function (k) { return b[k]; }).length;
    var sotixTxt = String(res.sotix).replace('.', ',');
    if (res.crowded || res.density > 0.5 || (res.sotix <= 4.5 && cnt >= 5)) {
      if (!two && b.house) {
        res.warnings.push({ level: 'warn', text: sotixTxt + ' sotix yerga barcha binolar zich joylashadi, 2 qavatli uy qurish yoki molxonani ixchamlashtirish tavsiya etiladi.' });
      } else {
        res.warnings.push({ level: 'warn', text: sotixTxt + ' sotix yerga barcha binolar zich joylashadi, molxonani ixchamlashtirish yoki ba’zi binolardan voz kechish tavsiya etiladi.' });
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
    if (W < 10) {
      res.warnings.push({ level: 'info', text: 'Yer eni ' + String(r1(W)).replace('.', ',') + ' m — juda tor. Uyni yer bo‘yi bo‘ylab cho‘zilgan (uzun) loyihada qurish maqsadga muvofiq.' });
    }
    return res;
  }

  window.HovliLayout = { compute: computeLayout, computeRooms: computeRooms, OUTER_T: OUTER_T, INNER_T: INNER_T };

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
    beige: { name: 'Bej suvoq', color: '#ffffff', tex: plasterTexture }
  };
  var ROOFS = {
    bordo: { name: 'To‘q qizil (bordo)', color: '#7a1f22' },
    green: { name: 'Yashil', color: '#2f6b3a' },
    blue: { name: 'To‘q ko‘k', color: '#1f3e73' },
    brown: { name: 'Jigarrang', color: '#5b3a24' }
  };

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
    M.asphalt = new THREE.MeshStandardMaterial({ map: groundTexture('asphalt', '#4a4c50', 30, 2), roughness: 1 });
    M.sidewalk = new THREE.MeshStandardMaterial({ color: 0xa7a39a, roughness: 1 });
    M.water = new THREE.MeshStandardMaterial({ color: 0x4f8fb3, roughness: 0.15, metalness: 0.3 });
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
    M.floor = new THREE.MeshStandardMaterial({ color: 0xd9c3a0, roughness: 0.8 });
    M.floorWet = new THREE.MeshStandardMaterial({ color: 0xb7cad3, roughness: 0.6 });
    M.innerWall = new THREE.MeshStandardMaterial({ color: 0xf3ede2, roughness: 0.9 });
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
    M.roof.color.set(r.color);
    M.roofHouse.color.set(r.color);
  }

  /* ==================================================================
     4. QURILISH ELEMENTLARI (primitivlar)
  ================================================================== */
  function box(w, h, d, mat, x, y, z, opts) {
    var mesh = new THREE.Mesh(worldBox(w, h, d), mat);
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
  function buildHouse(M, h, s) {
    var root = new THREE.Group();
    root.name = 'house';
    root.position.set(h.x, 0, h.z);
    var w = h.w, d = h.d, H = s.wallHeight, nF = h.floorsCount;
    var plinthH = 0.45, slabH = 0.25;
    var t = OUTER_T;

    // Sokol (poydevor ustki qismi)
    root.add(box(w + 0.12, plinthH, d + 0.12, M.plinth, 0, plinthH / 2, 0));

    var floorsGroup = [];
    for (var fi = 0; fi < nF; fi++) {
      var fg = new THREE.Group();
      fg.name = 'floor' + (fi + 1);
      var y0 = plinthH + fi * (H + slabH);
      fg.position.y = y0;
      var shell = new THREE.Group(); shell.name = 'shell';
      var interior = new THREE.Group(); interior.name = 'interior'; interior.visible = false;
      var labels = new THREE.Group(); labels.name = 'roomLabels'; labels.visible = false;
      var flData = h.rooms.floors[fi];

      // Tashqi eshik bo'shlig'i (Dahliz, hovli tomonda) yoki terrasa eshigi
      var yardGaps = [];
      flData.rooms.forEach(function (r) {
        if (r.entry || (fi === 1 && r.terrace)) yardGaps.push({ c: (r.x0 + r.x1) / 2, w: 1.1 });
      });
      // Tashqi devorlar
      wallSegments(shell, -w / 2, d / 2 - t / 2, w / 2, d / 2 - t / 2, H, t, 0, M.facade, []);
      wallSegments(shell, -w / 2, -d / 2 + t / 2, w / 2, -d / 2 + t / 2, H, t, 0, M.facade, yardGaps);
      wallSegments(shell, -w / 2 + t / 2, -d / 2 + t, -w / 2 + t / 2, d / 2 - t, H, t, 0, M.facade, []);
      wallSegments(shell, w / 2 - t / 2, -d / 2 + t, w / 2 - t / 2, d / 2 - t, H, t, 0, M.facade, []);

      // Derazalar va eshiklar
      flData.rooms.forEach(function (r) {
        if (r.entry || (fi === 1 && r.terrace)) {
          var dm = doorMesh(M, 1.0, 2.1, t, 'x', M.wood);
          dm.position.set((r.x0 + r.x1) / 2, 1.05, -d / 2 + t / 2);
          shell.add(dm);
          if (r.terrace) {
            // terrasa eshigi yonida deraza ham bo'lsin
            var wv = windowMesh(M, 1.2, 1.5, t, 'x');
            wv.position.set((r.x0 + r.x1) / 2 + Math.min(1.4, (r.x1 - r.x0) / 2 - 0.7), 1.65, -d / 2 + t / 2);
            shell.add(wv);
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
      });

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
          var dm = doorMesh(M, gp.w - 0.05, 2.05, INNER_T - 0.04, 'x', M.woodLight);
          dm.position.set(gp.c, 1.03, wl.z0);
          dm.rotation.y = 0;
          interior.add(dm);
        });
      });
      // Pol va xona yorliqlari
      flData.rooms.forEach(function (r) {
        var fm = (r.name === 'Sanuzel') ? M.floorWet : M.floor;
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

      fg.add(shell, interior, labels);
      fg.userData = { shell: shell, interior: interior, labels: labels };
      root.add(fg);
      floorsGroup.push(fg);

      // Qavatlararo plita va seysmik belbog'
      var beltY = y0 + H;
      var belt = box(w + 0.06, slabH, d + 0.06, M.concrete, 0, beltY + slabH / 2, 0);
      belt.name = 'slab' + (fi + 1);
      root.add(belt);
      fg.userData.slab = belt;
    }

    // Tom
    var topY = plinthH + nF * (H + slabH);
    var roof = gableRoof(M, w, d, topY, 25, 0.6, M.roofHouse, M.fronton);
    roof.name = 'roof';
    root.add(roof);

    // Milliy ayvon (terrasa) — hovli tomonda
    var ay = buildAyvon(M, w, h.ayvon, H, plinthH, nF, slabH);
    ay.position.z = -d / 2 - h.ayvon / 2;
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
    var dm = doorMesh(M, 0.95, 2.05, t, 'z', M.wood);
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
    mg.add(makeCow(M, -mw / 4 + 1.3, d / 2 + 1.1));
    mg.add(makeSheep(M, -mw / 4 - 0.6, d / 2 + 1.0));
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
    // fermalar
    [-1, 0, 1].forEach(function (k) {
      g.add(box(w, 0.08, 0.06, M.metal, 0, H + 0.05, k * (d / 2 - 0.1)));
    });
    g.add(box(0.06, 0.08, d, M.metal, -w / 2 + 0.1, H + 0.05, 0));
    g.add(box(0.06, 0.08, d, M.metal, w / 2 - 0.1, H + 0.05, 0));
    var roof = shedRoof(w, d, H + 0.35, 0.06, M.polycarb, 0.25, -1);
    roof.castShadow = false;
    g.add(roof);
    g.add(makeCar(M, 0, 0));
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
  function buildBath(M, bt) {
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
    var f1 = new THREE.Mesh(new THREE.IcosahedronGeometry(1.1 * s, 0), leafMat);
    f1.position.y = 2.3 * s; f1.castShadow = true;
    var f2 = new THREE.Mesh(new THREE.IcosahedronGeometry(0.8 * s, 0), leafMat);
    f2.position.set(0.5 * s, 2.0 * s, 0.3 * s); f2.castShadow = true;
    g.add(f1, f2);
    g.position.set(x, 0, z);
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
      if (Math.abs(tx - gate.x) < 2.5) continue;
      street.add(makeTree(M, tx, z + 2.5, 1.1, M.leafDark));
    }
    // KO'CHA yozuvi
    var lb = makeLabel('KO‘CHA', { scale: 1.1, fontSize: 48, bg: 'rgba(30,30,30,0.75)' });
    lb.position.set(-W / 4, 1.2, z + 5.7);
    lb.userData.isStreetLabel = true;
    street.add(lb);
    g.add(street);
    return g;
  }

  /* -------- 5.8 HOVLI YERI, YO'LAKLAR -------- */
  function buildGround(M, L) {
    var g = new THREE.Group();
    var big = new THREE.Mesh(new THREE.PlaneGeometry(600, 600), M.ground);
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
    var zBot = h ? h.ayvonZ0 - 1.2 : L.D / 2 - 6;
    var pw = gate.w + 0.6;
    g.add(box(pw, 0.03, zTop - zBot, M.paver, gate.x, 0.025, (zTop + zBot) / 2, { cast: false }));
    if (h) {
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
    garden: '🍇 Ishkom'
  };

  function buildAll(M, L, s) {
    var root = new THREE.Group();
    root.name = 'hovli';
    var labels = new THREE.Group(); labels.name = 'buildingLabels';
    root.add(buildGround(M, L));
    root.add(buildFence(M, L, s));
    var it = L.items, refs = {};
    function label(key, x, y, z) {
      var lb = makeLabel(BUILDING_NAMES[key], { scale: 0.85 });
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
      refs.bath = buildBath(M, it.bath);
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

  window.HovliModels = {
    FACADES: FACADES,
    ROOFS: ROOFS,
    BUILDING_NAMES: BUILDING_NAMES,
    createMaterials: createMaterials,
    applyFacade: applyFacade,
    applyRoof: applyRoof,
    buildAll: buildAll,
    applyPlanMode: applyPlanMode,
    makeLabel: makeLabel
  };
})();
