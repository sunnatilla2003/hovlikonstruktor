/* ==================================================================
   drawings.js — "Loyiha taklifi" chizmalar to'plami (A4 albom, SVG)
   Varaqlar: muqova, poydevor rejasi, devor rejasi (+ eksplikatsiya),
   tashqi ko'rinish va kesim, yordamchi binolar, bosh reja, 3D, joylashuv.
   Har bir varaq — 297×210 mm o'lchamdagi SVG (birlik: mm).
   Muhr va imzo joylari BO'SH qoldiriladi (ularni loyihachi o'zi qo'yadi).
================================================================== */
(function () {
  'use strict';

  var PW = 297, PH = 210;
  var FONT = "'Arial Narrow', Arial, Helvetica, sans-serif";
  var SCALES = [50, 75, 100, 125, 150, 200, 250, 300, 400, 500, 750, 1000];

  /* ---------------- Lotin → Kirill (o'zbekcha) ---------------- */
  var ONE = { a: 'а', b: 'б', d: 'д', f: 'ф', g: 'г', h: 'ҳ', i: 'и', j: 'ж', k: 'к', l: 'л', m: 'м', n: 'н', o: 'о', p: 'п', q: 'қ', r: 'р', s: 'с', t: 'т', u: 'у', v: 'в', x: 'х', y: 'й', z: 'з', c: 'к', w: 'в' };
  var TWO = { sh: 'ш', ch: 'ч', yo: 'ё', yu: 'ю', ya: 'я', ye: 'е', 'o‘': 'ў', 'g‘': 'ғ' };
  var VOW = 'aeiouAEIOUаеиоуўэюяё';
  function toCyr(str) {
    var parts = String(str == null ? '' : str).split(/\{([^}]*)\}/);
    if (parts.length > 1) return parts.map(function (p, i) { return i % 2 ? p : toCyr1(p); }).join('');
    return toCyr1(parts[0]);
  }
  function toCyr1(str) {
    var s = String(str == null ? '' : str).replace(/[ʻ`'’]/g, '‘');
    var out = '', i = 0;
    while (i < s.length) {
      var ch = s[i], lo = ch.toLowerCase();
      var pair = (s[i] + (s[i + 1] || '')).toLowerCase();
      var up = ch !== lo;
      var allUp = up && s[i + 1] && s[i + 1] !== s[i + 1].toLowerCase();
      if (TWO[pair]) {
        var r = TWO[pair];
        out += up ? r.toUpperCase() : r;
        if (allUp && (pair === 'yo' || pair === 'yu' || pair === 'ya')) out = out; // bitta harf
        i += 2; continue;
      }
      if (lo === 'e') {
        var prev = i > 0 ? s[i - 1] : ' ';
        var start = !/[A-Za-zА-Яа-яЁёЎўҚқҒғҲҳ]/.test(prev) || VOW.indexOf(prev) >= 0;
        var e = start ? 'э' : 'е';
        out += up ? e.toUpperCase() : e; i++; continue;
      }
      if (ch === '‘') { out += 'ъ'; i++; continue; }
      if (ONE[lo]) { out += up ? ONE[lo].toUpperCase() : ONE[lo]; i++; continue; }
      out += ch; i++;
    }
    return out;
  }

  /* ---------------- SVG yordamchilari ---------------- */
  function esc(t) { return String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  function n2(v) { return Math.round(v * 100) / 100; }
  function mm(v) { return String(Math.round(v * 1000)); }          // metr → mm matni
  function m2(v) { return (Math.round(v * 10) / 10).toFixed(1); }

  function Ctx(script) {
    this.o = [];
    this.T = script === 'lat' ? function (t) { return String(t == null ? '' : t).replace(/[{}]/g, ''); } : toCyr;
  }
  Ctx.prototype.p = function (s) { this.o.push(s); return this; };
  Ctx.prototype.line = function (x1, y1, x2, y2, w, col, dash) {
    return this.p('<line x1="' + n2(x1) + '" y1="' + n2(y1) + '" x2="' + n2(x2) + '" y2="' + n2(y2) + '" stroke="' + (col || '#000') + '" stroke-width="' + (w || 0.25) + '"' + (dash ? ' stroke-dasharray="' + dash + '"' : '') + '/>');
  };
  Ctx.prototype.rect = function (x, y, w, h, fill, stroke, sw, extra) {
    if (w < 0) { x += w; w = -w; } if (h < 0) { y += h; h = -h; }
    return this.p('<rect x="' + n2(x) + '" y="' + n2(y) + '" width="' + n2(w) + '" height="' + n2(h) + '" fill="' + (fill || 'none') + '"' + (stroke ? ' stroke="' + stroke + '" stroke-width="' + (sw || 0.25) + '"' : '') + (extra || '') + '/>');
  };
  Ctx.prototype.poly = function (pts, fill, stroke, sw) {
    return this.p('<polygon points="' + pts.map(function (q) { return n2(q[0]) + ',' + n2(q[1]); }).join(' ') + '" fill="' + (fill || 'none') + '"' + (stroke ? ' stroke="' + stroke + '" stroke-width="' + (sw || 0.25) + '"' : '') + '/>');
  };
  Ctx.prototype.text = function (x, y, t, size, anchor, weight, col, rot, raw) {
    var tr = rot ? ' transform="rotate(' + rot + ' ' + n2(x) + ' ' + n2(y) + ')"' : '';
    return this.p('<text x="' + n2(x) + '" y="' + n2(y) + '" font-size="' + (size || 2.5) + '" text-anchor="' + (anchor || 'start') + '"' + (weight ? ' font-weight="' + weight + '"' : '') + ' fill="' + (col || '#000') + '"' + tr + '>' + esc(raw ? t : this.T(t)) + '</text>');
  };
  Ctx.prototype.circle = function (x, y, r, fill, stroke, sw) {
    return this.p('<circle cx="' + n2(x) + '" cy="' + n2(y) + '" r="' + n2(r) + '" fill="' + (fill || 'none') + '"' + (stroke ? ' stroke="' + stroke + '" stroke-width="' + (sw || 0.25) + '"' : '') + '/>');
  };
  Ctx.prototype.str = function () { return this.o.join(''); };

  var DEFS = '<defs>' +
    '<pattern id="dwHatch" width="1.4" height="1.4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="1.4" height="1.4" fill="#e9d6dc"/><line x1="0" y1="0" x2="0" y2="1.4" stroke="#7a3550" stroke-width="0.22"/></pattern>' +
    '<pattern id="dwConc" width="2.4" height="2.4" patternUnits="userSpaceOnUse"><rect width="2.4" height="2.4" fill="#eeeeee"/><circle cx="0.6" cy="0.7" r="0.18" fill="#777"/><circle cx="1.7" cy="1.6" r="0.14" fill="#777"/><path d="M1.5 0.3 l0.4 0.3 l-0.5 0.1z" fill="#999"/></pattern>' +
    '<pattern id="dwBrick" width="3" height="1.6" patternUnits="userSpaceOnUse"><rect width="3" height="1.6" fill="#f4e3c9"/><path d="M0 0.8 H3 M0 1.6 H3 M1.5 0 V0.8 M0 0.8 V1.6 M3 0.8 V1.6" stroke="#b89a76" stroke-width="0.12"/></pattern>' +
    '<pattern id="dwEarth" width="3" height="3" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="3" stroke="#8a6d4c" stroke-width="0.25"/></pattern>' +
    '<pattern id="dwRoof" width="1.2" height="10" patternUnits="userSpaceOnUse"><line x1="0.6" y1="0" x2="0.6" y2="10" stroke="rgba(0,0,0,0.35)" stroke-width="0.18"/></pattern>' +
    '</defs>';

  function svgOpen(px) {
    return '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ' + PW + ' ' + PH + '" width="' + (px || 1123) + '" height="' + Math.round((px || 1123) * PH / PW) + '" font-family="' + FONT + '">' + DEFS +
      '<rect width="' + PW + '" height="' + PH + '" fill="#fff"/>';
  }

  /* ---------------- Ramka va shtamp (GOST 21.101 soddalashtirilgan) ---------------- */
  function frame(c, meta, sheetName, no, total) {
    c.rect(20, 5, 272, 200, 'none', '#000', 0.6);
    var x0 = 107, y0 = 165, T = c.T;
    c.rect(x0, y0, 185, 40, '#fff', '#000', 0.5);
    // chap grafa
    var cols = [7, 10, 10, 10, 15, 13], cx = x0;
    cols.forEach(function (w, i) { cx += w; if (i < cols.length - 1) c.line(cx, y0, cx, y0 + 40, 0.2); });
    c.line(x0 + 65, y0, x0 + 65, y0 + 40, 0.5);
    for (var r = 1; r < 8; r++) c.line(x0, y0 + r * 5, x0 + 65, y0 + r * 5, r === 4 ? 0.4 : 0.15);
    var hd = ['Izm.', 'Kol.uch', 'List', '№ dok.', 'Imzo', 'Sana'];
    cx = x0;
    cols.forEach(function (w, i) { c.text(cx + w / 2, y0 + 19.0, hd[i], 2.0, 'middle'); cx += w; });
    c.text(x0 + 1, y0 + 24.0, 'GIP', 2.2);
    c.text(x0 + 18, y0 + 24.0, meta.gip || '', 2.1);
    c.text(x0 + 1, y0 + 29.0, 'Ishlab chiqdi', 1.5);
    c.text(x0 + 18, y0 + 29.0, meta.author || '', 2.1);
    c.text(x0 + 1, y0 + 34.0, 'N.nazorat', 1.5);
    // o'ng qism
    var rx = x0 + 65;
    c.line(rx, y0 + 15, x0 + 185, y0 + 15, 0.5);
    c.line(rx + 70, y0 + 15, rx + 70, y0 + 40, 0.5);
    c.line(rx, y0 + 28, rx + 70, y0 + 28, 0.5);
    c.line(rx + 70, y0 + 20, x0 + 185, y0 + 20, 0.3);
    c.line(rx + 70, y0 + 25, x0 + 185, y0 + 25, 0.5);
    c.line(rx + 85, y0 + 15, rx + 85, y0 + 25, 0.3);
    c.line(rx + 100, y0 + 15, rx + 100, y0 + 25, 0.3);
    wrapText(c, meta.title, rx + 60, rx + 60, y0 + 4.0, 2.2, 4, 'middle', 112);
    wrapText(c, meta.objName, rx + 35, rx + 35, y0 + 19.5, 2.1, 3, 'middle', 68);
    wrapText(c, sheetName, rx + 35, rx + 35, y0 + 32.5, 2.6, 3, 'middle', 68, 700);
    c.text(rx + 77.5, y0 + 18.6, 'Bosqich', 2.0, 'middle');
    c.text(rx + 92.5, y0 + 18.6, 'List', 2.0, 'middle');
    c.text(rx + 110, y0 + 18.6, 'Listlar', 2.0, 'middle');
    c.text(rx + 77.5, y0 + 23.6, meta.stage || 'LT', 2.4, 'middle', 700);
    c.text(rx + 92.5, y0 + 23.6, String(no), 2.4, 'middle', 700, null, 0, true);
    c.text(rx + 110, y0 + 23.6, String(total), 2.4, 'middle', 700, null, 0, true);
    wrapText(c, meta.org || 'Loyihachi: ____________________', rx + 95, rx + 95, y0 + 31, 2.3, 3, 'middle', 48, 700);
    c.text(287, 208.5, 'Format A4', 1.8, 'end');
  }

  /* Matnni satrlarga bo'lish (taxminiy kenglik bo'yicha) */
  function wrapText(c, text, x, _x2, y, size, maxLines, anchor, maxW, weight) {
    var words = c.T(text || '').split(/\s+/), lines = [], cur = '';
    var perChar = size * 0.56;
    words.forEach(function (w) {
      var t = cur ? cur + ' ' + w : w;
      if (t.length * perChar > maxW && cur) { lines.push(cur); cur = w; } else cur = t;
    });
    if (cur) lines.push(cur);
    if (lines.length > maxLines) { lines = lines.slice(0, maxLines); lines[maxLines - 1] += '…'; }
    lines.forEach(function (ln, i) { c.text(x, y + i * size * 1.25, ln, size, anchor, weight, null, 0, true); });
    return lines.length;
  }

  /* ---------------- O'lcham zanjirlari ---------------- */
  function dimH(c, X, xs, y, refY, size) {
    // xs — model koordinatalari (m); y — chiziq qog'ozda; refY — kengaytma chiziq boshlanishi
    xs = xs.slice().sort(function (a, b) { return a - b; });
    c.line(X(xs[0]) - 2, y, X(xs[xs.length - 1]) + 2, y, 0.2);
    xs.forEach(function (v) {
      var px = X(v);
      if (refY != null) c.line(px, refY, px, y + 1.5, 0.15);
      c.line(px - 0.9, y + 0.9, px + 0.9, y - 0.9, 0.4);
    });
    for (var i = 1; i < xs.length; i++) {
      var len = xs[i] - xs[i - 1];
      if (len < 0.05) continue;
      var pxl = X(xs[i]) - X(xs[i - 1]);
      var fs = Math.min(size || 2.2, Math.max(1.3, pxl / 3.2));
      c.text((X(xs[i]) + X(xs[i - 1])) / 2, y - 0.7, mm(len), fs, 'middle', null, null, 0, true);
    }
  }
  function dimV(c, Y, zs, x, refX, size) {
    zs = zs.slice().sort(function (a, b) { return a - b; });
    var ys = zs.map(Y);
    var y0 = Math.min.apply(null, ys), y1 = Math.max.apply(null, ys);
    c.line(x, y0 - 2, x, y1 + 2, 0.2);
    zs.forEach(function (v) {
      var py = Y(v);
      if (refX != null) c.line(refX, py, x + 1.5, py, 0.15);
      c.line(x - 0.9, py + 0.9, x + 0.9, py - 0.9, 0.4);
    });
    for (var i = 1; i < zs.length; i++) {
      var len = zs[i] - zs[i - 1];
      if (len < 0.05) continue;
      var pyl = Math.abs(Y(zs[i]) - Y(zs[i - 1]));
      var fs = Math.min(size || 2.2, Math.max(1.3, pyl / 3.2));
      var my = (Y(zs[i]) + Y(zs[i - 1])) / 2;
      c.text(x - 0.7, my, mm(len), fs, 'middle', null, null, -90, true);
    }
  }
  function axisBubble(c, x, y, label) {
    c.circle(x, y, 2.6, '#fff', '#a0007a', 0.3);
    c.text(x, y + 0.95, label, 2.6, 'middle', null, '#a0007a', 0, true);
  }
  function levelMark(c, x, y, val, left) {
    // ▽ belgisi va qiymati
    var s = left ? -1 : 1;
    c.poly([[x, y], [x - 1.2, y - 1.8], [x + 1.2, y - 1.8]], 'none', '#c00', 0.25);
    c.line(x, y - 1.8, x + s * 12, y - 1.8, 0.2, '#c00');
    var t = (val > 0.0005 ? '+' : (val < -0.0005 ? '−' : '±')) + Math.abs(val).toFixed(3).replace('.', ',');
    c.text(x + s * 1.5, y - 2.4, t, 2.0, left ? 'end' : 'start', null, '#c00', 0, true);
  }
  function pickScale(wM, hM, wMM, hMM) {
    for (var i = 0; i < SCALES.length; i++) {
      var k = 1000 / SCALES[i];
      if (wM * k <= wMM && hM * k <= hMM) return SCALES[i];
    }
    return SCALES[SCALES.length - 1];
  }
  function uniq(arr, tol) {
    var s = arr.slice().sort(function (a, b) { return a - b; }), out = [];
    s.forEach(function (v) { if (!out.length || v - out[out.length - 1] > (tol || 0.05)) out.push(v); });
    return out;
  }
  function axisLetters(lat) {
    return lat ? ['A', 'B', 'V', 'G', 'D', 'E', 'J', 'I', 'K', 'L', 'M', 'N'] : ['А', 'Б', 'В', 'Г', 'Д', 'Е', 'Ж', 'И', 'К', 'Л', 'М', 'Н'];
  }

  /* ==================================================================
     Uy geometriyasi (3D model bilan bir xil qoidalar)
  ================================================================== */
  function houseGeom(h, s, fi) {
    var OT = window.HovliLayout.OUTER_T, IT = window.HovliLayout.INNER_T;
    var w = h.w, d = h.d, t = OT, A = h.rooms.wingA || 0;
    var fl = h.rooms.floors[fi];
    var wings = (h.rooms.wings || []).map(function (wg) {
      var ox0 = wg.side < 0 ? -w / 2 : wg.x0 - t / 2, ox1 = wg.side < 0 ? wg.x1 + t / 2 : w / 2;
      return { side: wg.side, ox0: ox0, ox1: ox1, wallX: wg.side < 0 ? ox1 - t / 2 : ox0 + t / 2 };
    });
    var wL = wings.filter(function (q) { return q.side < 0; })[0], wR = wings.filter(function (q) { return q.side > 0; })[0];
    var ayX0 = wL ? wL.ox1 : -w / 2, ayX1 = wR ? wR.ox0 : w / 2;
    var walls = [];   // {dir:'x'|'z', c, a0, a1, t, ops:[{c,w,type}]}
    function W(dir, c0, a0, a1, th, ops, outer) { walls.push({ dir: dir, c: c0, a0: Math.min(a0, a1), a1: Math.max(a0, a1), t: th, ops: ops || [], outer: !!outer }); }
    var front = [], back = [], left = [], right = [];
    fl.rooms.forEach(function (r) {
      var rw = r.x1 - r.x0, cxr = (r.x0 + r.x1) / 2;
      if (r.wing) return;
      if (r.door) {
        front.push({ c: cxr, w: 1.0, type: 'door' });
        if (rw >= 3.0) [0.2, 0.8].forEach(function (fx) { front.push({ c: r.x0 + rw * fx, w: Math.min(1.0, rw * 0.26), type: 'win' }); });
        return;
      }
      var isEntry = r.entry || (fi === 1 && r.terrace);
      if (isEntry) {
        front.push({ c: cxr, w: 1.0, type: 'door' });
        if (r.terrace) front.push({ c: cxr + Math.min(1.4, rw / 2 - 0.7), w: 1.2, type: 'win' });
        return;
      }
      if (!r.win) return;
      var wW = r.small ? 0.7 : (r.stairs ? 0.8 : 1.3);
      for (var k = 0; k < r.win; k++) {
        var o = { c: r.x0 + rw * (k + 1) / (r.win + 1), w: wW, type: 'win' };
        (r.side === 'street' ? back : front).push(o);
      }
    });
    var streetRooms = fl.rooms.filter(function (r) { return r.row === 'street'; });
    var eL = streetRooms[0], eR = streetRooms[streetRooms.length - 1];
    if (eL && !eL.small && !eL.stairs) left.push({ c: (eL.z0 + eL.z1) / 2, w: 1.2, type: 'win' });
    if (eR && !eR.small && !eR.stairs) right.push({ c: (eR.z0 + eR.z1) / 2, w: 1.2, type: 'win' });
    W('x', d / 2 - t / 2, -w / 2, w / 2, t, back, true);
    W('x', -d / 2 + t / 2, ayX0, ayX1, t, front, true);
    W('z', -w / 2 + t / 2, (wL && fi === 0 ? -d / 2 - A : -d / 2), d / 2, t, left, true);
    W('z', w / 2 - t / 2, (wR && fi === 0 ? -d / 2 - A : -d / 2), d / 2, t, right, true);
    if (fi === 0) wings.forEach(function (q) {
      var ww = q.ox1 - q.ox0;
      W('x', -d / 2 - A + t / 2, q.ox0, q.ox1, t, [0.28, 0.72].map(function (fx) { return { c: q.ox0 + ww * fx, w: Math.min(1.2, ww * 0.26), type: 'win' }; }), true);
      W('z', q.wallX, -d / 2 - A, -d / 2 + t, t, A > 1.6 ? [{ c: -d / 2 - A / 2 + t / 2, w: 1.0, type: 'door' }] : [], true);
    });
    fl.walls.forEach(function (wl) {
      var horiz = Math.abs(wl.z1 - wl.z0) < 1e-6;
      var ops = (wl.gaps || []).map(function (g) { return { c: g.c, w: g.w, type: g.w > 1.0 ? 'open' : 'door' }; });
      if (horiz) W('x', wl.z0, wl.x0, wl.x1, IT, ops); else W('z', wl.x0, wl.z0, wl.z1, IT, ops);
    });
    // o'qlar
    var axX = uniq(walls.filter(function (q) { return q.dir === 'z'; }).map(function (q) { return q.c; }), 0.5);
    var axZ = uniq(walls.filter(function (q) { return q.dir === 'x' && (q.outer || q.a1 - q.a0 > w * 0.6); }).map(function (q) { return q.c; }), 0.5);
    var ay = h.ayvon;
    var nCol = Math.max(3, Math.round((ayX1 - ayX0) / 2.6) + 1);
    var cols = [];
    for (var i = 0; i < nCol; i++) cols.push(ayX0 + 0.25 + (ayX1 - ayX0 - 0.5) * i / (nCol - 1));
    return {
      w: w, d: d, t: t, A: A, wings: wings, ayX0: ayX0, ayX1: ayX1, ay: ay, walls: walls, axX: axX, axZ: axZ, cols: cols, colZ: -d / 2 - ay + 0.2,
      zMin: -d / 2 - Math.max(A, ay), zMax: d / 2, rooms: fl.rooms
    };
  }

  /* ---------------- Reja chizish (devor yoki poydevor) ---------------- */
  function drawPlan(c, g, X, Y, k, mode, fnd) {
    var hatch = 'url(#dwHatch)';
    if (mode === 'fnd') {
      // poydevor lentalari — devor o'qi bo'ylab
      var fW = fnd.w, fWi = Math.max(0.3, fnd.w * 0.8);
      g.walls.forEach(function (q) {
        var tw = q.outer ? fW : fWi;
        if (q.dir === 'x') c.rect(X(q.a0 - (q.outer ? (tw - q.t) / 2 : 0)), Y(q.c) - tw * k / 2, (q.a1 - q.a0 + (q.outer ? tw - q.t : 0)) * k, tw * k, 'url(#dwConc)', '#333', 0.3);
        else c.rect(X(q.c) - tw * k / 2, Y(q.a1), tw * k, (q.a1 - q.a0) * k, 'url(#dwConc)', '#333', 0.3);
      });
      // kolonna (armobeton) burchaklarda
      g.axX.forEach(function (ax) {
        g.axZ.forEach(function (az) {
          var hit = g.walls.some(function (q) { return q.outer && ((q.dir === 'x' && Math.abs(q.c - az) < 0.05 && ax >= q.a0 - 0.3 && ax <= q.a1 + 0.3)); });
          if (hit) c.rect(X(ax) - 0.2 * k, Y(az) - 0.2 * k, 0.4 * k, 0.4 * k, '#e0555b', '#900', 0.2);
        });
      });
      // ayvon ustunlari ostidagi stakan-poydevorlar
      g.cols.forEach(function (x) { c.rect(X(x) - 0.3 * k, Y(g.colZ) - 0.3 * k, 0.6 * k, 0.6 * k, 'url(#dwConc)', '#333', 0.3); });
      c.rect(X(g.ayX0), Y(-g.d / 2), (g.ayX1 - g.ayX0) * k, g.ay * k, 'none', '#555', 0.2, ' stroke-dasharray="1.5 1"');
      return;
    }
    // ayvon maydoni
    c.rect(X(g.ayX0), Y(-g.d / 2), (g.ayX1 - g.ayX0) * k, g.ay * k, '#faf3e6', '#8a6d4c', 0.2, ' stroke-dasharray="1.5 1"');
    g.cols.forEach(function (x) { c.rect(X(x) - 0.13 * k, Y(g.colZ) - 0.13 * k, 0.26 * k, 0.26 * k, '#6b4a2b'); });
    // devorlar (o'yiqlar bilan)
    g.walls.forEach(function (q) {
      var ops = q.ops.slice().sort(function (a, b) { return a.c - b.c; });
      var cur = q.a0, segs = [];
      ops.forEach(function (op) { var o0 = op.c - op.w / 2, o1 = op.c + op.w / 2; if (o0 > cur) segs.push([cur, o0]); cur = Math.max(cur, o1); });
      if (cur < q.a1) segs.push([cur, q.a1]);
      segs.forEach(function (sg) {
        if (sg[1] - sg[0] < 0.02) return;
        if (q.dir === 'x') c.rect(X(sg[0]), Y(q.c) - q.t * k / 2, (sg[1] - sg[0]) * k, q.t * k, hatch, '#3a1d2b', 0.3);
        else c.rect(X(q.c) - q.t * k / 2, Y(sg[1]), q.t * k, (sg[1] - sg[0]) * k, hatch, '#3a1d2b', 0.3);
      });
      ops.forEach(function (op) {
        var h = op.w * k, th = q.t * k;
        if (op.type === 'win') {
          if (q.dir === 'x') {
            var yx = Y(q.c) - th / 2;
            c.rect(X(op.c - op.w / 2), yx, h, th, '#fff', '#1a4fd0', 0.25);
            c.line(X(op.c - op.w / 2), yx + th / 2, X(op.c + op.w / 2), yx + th / 2, 0.35, '#1a4fd0');
          } else {
            var xz = X(q.c) - th / 2;
            c.rect(xz, Y(op.c + op.w / 2), th, h, '#fff', '#1a4fd0', 0.25);
            c.line(xz + th / 2, Y(op.c + op.w / 2), xz + th / 2, Y(op.c - op.w / 2), 0.35, '#1a4fd0');
          }
        } else if (op.type === 'door') {
          if (q.dir === 'x') {
            var x0 = X(op.c - op.w / 2), up = q.outer && q.c < 0;
            var face = up ? Y(q.c) - th / 2 : Y(q.c) + th / 2;
            var tip = up ? face - h : face + h;
            c.line(x0, face, x0, tip, 0.3, '#1a4fd0');
            c.p('<path d="M' + n2(x0) + ' ' + n2(tip) + ' A ' + n2(h) + ' ' + n2(h) + ' 0 0 ' + (up ? 1 : 0) + ' ' + n2(x0 + h) + ' ' + n2(face) + '" fill="none" stroke="#1a4fd0" stroke-width="0.2"/>');
          } else {
            var yd = Y(op.c + op.w / 2), xx = X(q.c) + th / 2;
            c.line(xx, yd, xx + h, yd, 0.3, '#1a4fd0');
            c.p('<path d="M' + n2(xx + h) + ' ' + n2(yd) + ' A ' + n2(h) + ' ' + n2(h) + ' 0 0 1 ' + n2(xx) + ' ' + n2(yd + h) + '" fill="none" stroke="#1a4fd0" stroke-width="0.2"/>');
          }
        }
      });
    });
  }

  function planFrameAxes(c, g, X, Y, lat) {
    var xs = g.axX, zs = g.axZ;
    var yTop = Y(g.zMax) - 14, yBot = Y(g.zMin) + 16;
    var xL = X(-g.w / 2) - 16, xR = X(g.w / 2) + 16;
    xs.forEach(function (x, i) {
      c.line(X(x), yTop + 2.6, X(x), yBot - 2.6, 0.15, '#a0007a', '3 1 0.6 1');
      axisBubble(c, X(x), yBot, String(i + 1));
    });
    var L = axisLetters(lat);
    zs.slice().sort(function (a, b) { return b - a; }).forEach(function (z, i) {
      c.line(xL + 2.6, Y(z), xR - 2.6, Y(z), 0.15, '#a0007a', '3 1 0.6 1');
      axisBubble(c, xR, Y(z), L[i] || String(i + 1));
    });
    // o'lchamlar: pastda o'qlar orasi + umumiy, o'ngda
    dimH(c, X, xs, yBot - 9, null);
    dimH(c, X, [-g.w / 2, g.w / 2], yBot - 4.5, null);
    dimV(c, Y, zs, xR - 9, null);
    var zAll = [g.zMax, Math.min(-g.d / 2, -g.d / 2 - g.A)];
    dimV(c, Y, zAll, xR - 4.8, null);
  }

  /* ==================================================================
     VARAQLAR
  ================================================================== */
  function sheetCover(meta, lat) {
    var c = new Ctx(lat ? 'lat' : 'cyr');
    c.p(svgOpen());
    c.rect(8, 8, 281, 194, 'none', '#1d6b3f', 2.2);
    c.rect(11, 11, 275, 188, 'none', '#1d6b3f', 0.4);
    c.text(60, 28, '“Kelishildi”', 5, 'middle');
    wrapText(c, (meta.district || '__________') + ' tuman qurilish bo‘limi boshlig‘i', 60, 60, 36, 4.2, 2, 'middle', 95);
    c.line(30, 56, 90, 56, 0.3);
    c.text(60, 62, '«___» __________ 20__ y.', 3.4, 'middle');
    if (meta.inn) c.text(275, 30, 'INN: ' + meta.inn, 4.2, 'end');
    if (meta.org) c.text(148.5, 86, meta.org, 4.6, 'middle');
    c.text(148.5, 104, 'LOYIHA TAKLIFI', 14, 'middle', 700);
    var desc = meta.title;
    wrapText(c, desc, 148.5, 148.5, 120, 5.2, 4, 'middle', 210);
    var by = 160;
    if (meta.org || meta.director) {
      c.text(30, by, (meta.org ? meta.org + ' ' : 'Loyiha tashkiloti ') + 'rahbari', 3.8);
      c.line(150, by + 0.6, 190, by + 0.6, 0.3); c.text(200, by, meta.director || '', 3.8);
    }
    c.text(30, by + 10, 'Loyiha bosh muhandisi', 3.8);
    c.line(150, by + 10.6, 190, by + 10.6, 0.3); c.text(200, by + 10, meta.gip || '', 3.8);
    c.circle(170, by - 6, 15, 'none', '#bbb', 0.3);
    c.text(170, by - 5, 'M.O.', 3.2, 'middle', null, '#aaa');
    c.text(148.5, 194, (meta.city || '') + ' ' + new Date().getFullYear() + ' y.', 3.4, 'middle');
    c.p('</svg>');
    return c.str();
  }

  function sheetFoundation(L, s, meta, no, total, lat) {
    var h = L.items.house, c = new Ctx(lat ? 'lat' : 'cyr');
    var g = houseGeom(h, s, 0);
    var fnd = { w: (s.foundation && s.foundation.w) || 0.5, h: (s.foundation && s.foundation.h) || 1.2, mat: (s.foundation && s.foundation.mat) || 'beton' };
    c.p(svgOpen());
    c.text(150, 15, 'Poydevor rejasi', 6, 'middle', null, '#d00000');
    var spanW = g.w + 2, spanH = g.zMax - g.zMin + 2;
    var sc = pickScale(spanW, spanH, 150, 108);
    var k = 1000 / sc;
    var cx = 28 + 18 + (150 - spanW * k) / 2 + spanW * k / 2;
    var cyz = 24 + 14 + spanH * k / 2;
    var zc = (g.zMax + g.zMin) / 2;
    var X = function (x) { return cx + x * k; }, Y = function (z) { return cyz - (z - zc) * k; };
    drawPlan(c, g, X, Y, k, 'fnd', fnd);
    planFrameAxes(c, g, X, Y, lat);
    c.text(X(0), 22.5, 'M 1:' + sc, 2.6, 'middle', null, null, 0, true);
    // Kesim 1-1 (poydevor)
    var bx = 238, by = 34, kk = 1000 / 40;
    c.text(bx + 12, by - 6, 'Kesim 1-1', 3.4, 'middle', 700);
    var fW = fnd.w, fH = fnd.h, plinth = 0.45;
    var Yl = function (lv) { return by + 6 + (plinth - lv) * kk; };   // lv: sath (m), 0 = pol
    var gX = bx + 12;
    // grunt
    c.rect(gX - 16, Yl(-plinth), 32, (fH - plinth + 0.2) * kk + 4, 'url(#dwEarth)');
    c.rect(gX - fW * kk / 2, Yl(0), fW * kk, fH * kk, '#fff');
    if (fnd.mat === 'gisht') {
      c.rect(gX - fW * kk / 2, Yl(0), fW * kk, (fH - 0.2) * kk, 'url(#dwBrick)', '#333', 0.3);
      c.rect(gX - (fW / 2 + 0.1) * kk, Yl(-(fH - 0.2)), (fW + 0.2) * kk, 0.2 * kk, 'url(#dwConc)', '#333', 0.3);
    } else {
      c.rect(gX - fW * kk / 2, Yl(0), fW * kk, fH * kk, 'url(#dwConc)', '#333', 0.3);
    }
    c.rect(gX - (fW / 2 + 0.1) * kk, Yl(-fH), (fW + 0.2) * kk, 0.1 * kk, '#ddd', '#555', 0.2);
    // devor (yuqorida)
    c.rect(gX - 0.19 * kk, Yl(0.9), 0.38 * kk, 0.9 * kk, 'url(#dwHatch)', '#333', 0.3);
    c.line(gX - 16, Yl(-plinth), gX + 16, Yl(-plinth), 0.4, '#5a3d1e');
    levelMark(c, gX + fW * kk / 2 + 2, Yl(0), 0, false);
    levelMark(c, gX + 16, Yl(-plinth), -plinth, false);
    levelMark(c, gX + fW * kk / 2 + 2, Yl(-fH - 0.1), -(fH + 0.1), false);
    dimH(c, function (x) { return gX + x * kk; }, [-fW / 2, fW / 2], Yl(-fH - 0.1) + 6, Yl(-fH - 0.1));
    dimV(c, function (z) { return Yl(z); }, [0, -fH], gX - fW * kk / 2 - 6, gX - fW * kk / 2);
    c.text(gX + 12, Yl(-fH - 0.1) + 6 + 4, 'Shag‘al tayyorlov 100 mm', 2.0, 'middle');
    // izohlar
    var ny = 108;
    c.text(222, ny, 'Izohlar:', 2.8, 'start', 700);
    var notes = [
      '1. Poydevor: ' + (fnd.mat === 'gisht' ? 'pishgan g‘isht (M-100), beton yostiqda' : 'monolit beton B15 (M200)') + ', eni ' + mm(fW) + ' mm, balandligi ' + mm(fH) + ' mm.',
      '2. Ichki devorlar ostida eni ' + mm(Math.max(0.3, fW * 0.8)) + ' mm.',
      '3. Poydevor ostiga 100 mm shag‘al zichlanib yotqiziladi.',
      '4. Sokol ustida gidroizolyatsiya (2 qavat ruberoid).',
      '5. Seysmik belbog‘: monolit beton, 4Ø12 {A-III}, xomut Ø6 har 200 mm.',
      '6. Qizil kvadratlar — armobeton ustunchalar (400×400).'
    ];
    notes.forEach(function (t, i) { wrapText(c, t, 222, 222, ny + 5 + i * 8.6, 2.2, 3, 'start', 66); });
    frame(c, meta, 'Poydevor rejasi', no, total);
    c.p('</svg>');
    return c.str();
  }

  function sheetWalls(L, s, meta, fi, no, total, lat) {
    var h = L.items.house, c = new Ctx(lat ? 'lat' : 'cyr');
    var g = houseGeom(h, s, fi);
    c.p(svgOpen());
    var nF = h.rooms.floors.length;
    c.text(120, 15, nF > 1 ? (fi + 1) + '-qavat devor rejasi' : 'Devor rejasi (1-qavat)', 6, 'middle', null, '#d00000');
    var spanW = g.w + 2, spanH = g.zMax - g.zMin + 2;
    var sc = pickScale(spanW, spanH, 150, 108);
    var k = 1000 / sc;
    var cx = 28 + 18 + (150 - spanW * k) / 2 + spanW * k / 2;
    var cyz = 24 + 14 + spanH * k / 2;
    var zc = (g.zMax + g.zMin) / 2;
    var X = function (x) { return cx + x * k; }, Y = function (z) { return cyz - (z - zc) * k; };
    drawPlan(c, g, X, Y, k, 'wall');
    planFrameAxes(c, g, X, Y, lat);
    c.text(X(0), 22.5, 'M 1:' + sc, 2.6, 'middle', null, null, 0, true);
    // xona raqamlari
    var startNo = 1;
    for (var f = 0; f < fi; f++) startNo += h.rooms.floors[f].rooms.length;
    var rows = [];
    g.rooms.forEach(function (r, i) {
      var num = startNo + i;
      var px = X((r.x0 + r.x1) / 2), py = Y((r.z0 + r.z1) / 2);
      c.circle(px, py, 2.3, '#fff', '#d00000', 0.3);
      c.text(px, py + 0.9, String(num), 2.4, 'middle', null, '#d00000', 0, true);
      if ((r.x1 - r.x0) * k > 14) c.text(px, py + 5.2, m2(r.area) + ' m²', 1.9, 'middle', null, '#444', 0, true);
      rows.push([num, r.name, r.area]);
    });
    // ayvon raqami
    var ayA = (g.ayX1 - g.ayX0) * g.ay;
    c.text(X((g.ayX0 + g.ayX1) / 2), Y(-g.d / 2 - g.ay / 2) + 1, fi === 0 ? 'Ayvon' : 'Terrasa', 2.4, 'middle', 700, '#8a6d4c');
    // Eksplikatsiya
    var tx = 207, ty = 10, cw = [10, 50, 20];
    c.rect(tx, ty, 80, 8, '#fff', '#000', 0.4);
    c.text(tx + 40, ty + 5.4, 'Xonalar eksplikatsiyasi', 3.0, 'middle');
    var y = ty + 8;
    c.rect(tx, y, 80, 10, '#fff', '#000', 0.3);
    c.line(tx + cw[0], y, tx + cw[0], y + 10, 0.3); c.line(tx + cw[0] + cw[1], y, tx + cw[0] + cw[1], y + 10, 0.3);
    c.text(tx + 5, y + 4.2, '№', 2.4, 'middle', null, null, 0, true);
    c.text(tx + cw[0] + cw[1] / 2, y + 6, 'Xona nomi', 2.4, 'middle');
    c.text(tx + 70, y + 4.4, 'Maydoni,', 2.1, 'middle'); c.text(tx + 70, y + 7.6, 'm²', 2.1, 'middle', null, null, 0, true);
    y += 10;
    var all = [];
    var allStart = 1;
    h.rooms.floors.forEach(function (fl2, fj) {
      fl2.rooms.forEach(function (r) { all.push([allStart++, r.name + (nF > 1 ? ' (' + (fj + 1) + '-q.)' : ''), r.area, fj === fi]); });
    });
    var rowH = Math.min(6.2, (150 - y - 14) / Math.max(1, all.length + 2));
    all.forEach(function (rw) {
      c.rect(tx, y, 80, rowH, rw[3] ? '#fff' : '#f6f6f6', '#000', 0.2);
      c.line(tx + cw[0], y, tx + cw[0], y + rowH, 0.2); c.line(tx + cw[0] + cw[1], y, tx + cw[0] + cw[1], y + rowH, 0.2);
      var ys = y + rowH / 2 + 0.85;
      c.text(tx + 5, ys, String(rw[0]), 2.2, 'middle', null, null, 0, true);
      c.text(tx + cw[0] + 1.5, ys, rw[1], 2.2);
      c.text(tx + 78, ys, m2(rw[2]), 2.2, 'end', null, null, 0, true);
      y += rowH;
    });
    var tot = all.reduce(function (a, r) { return a + r[2]; }, 0);
    c.rect(tx, y, 80, rowH, '#fff', '#000', 0.2);
    c.text(tx + cw[0] + 1.5, y + rowH / 2 + 0.85, 'Ayvon / terrasa', 2.2);
    c.text(tx + 78, y + rowH / 2 + 0.85, m2(ayA * nF), 2.2, 'end', null, null, 0, true);
    y += rowH;
    c.rect(tx, y, 80, rowH + 1, '#fff', '#000', 0.4);
    c.text(tx + cw[0] + 1.5, y + rowH / 2 + 1.3, 'JAMI (yashash):', 2.4, 'start', 700);
    c.text(tx + 78, y + rowH / 2 + 1.3, m2(tot), 2.4, 'end', 700, null, 0, true);
    c.text(150, 160, 'Umumiy maydon  ' + m2(tot) + ' m²', 6, 'middle', null, '#d00000');
    frame(c, meta, nF > 1 ? (fi + 1) + '-qavat rejasi' : 'Devor rejasi', no, total);
    c.p('</svg>');
    return c.str();
  }

  /* Tashqi ko'rinish (hovli tomondan) va kesim */
  function sheetFacade(L, s, meta, no, total, lat, colors) {
    var h = L.items.house, c = new Ctx(lat ? 'lat' : 'cyr');
    var g = houseGeom(h, s, 0);
    var H = s.wallHeight || 3, nF = h.floorsCount || 1, plinth = 0.45, slabH = 0.25;
    var topY = nF * (H + slabH);                     // poldan (±0.000) tom asosigacha
    var pitch = 25 * Math.PI / 180, tp = Math.tan(pitch), ov = 0.6;
    var hip = s.roofShape === 'hip';
    var rise = (g.d / 2 + ov) * tp;
    var wingRise = g.wings.length ? Math.max.apply(null, g.wings.map(function (q) { return ((q.ox1 - q.ox0) / 2 + ov) * tp; })) : 0;
    c.p(svgOpen());
    c.text(150, 15, 'Tashqi ko‘rinishi', 6, 'middle', null, '#d00000');
    var totalH = plinth + topY + Math.max(rise, wingRise) + 0.5;
    var sc = pickScale(g.w + 2 * ov + 1, totalH, 175, 62);
    var k = 1000 / sc;
    var cx = 30 + 18 + 175 / 2;
    var y0 = 22 + 62;                                // ±0.000 sathi qog'ozda
    var X = function (x) { return cx + x * k; }, Yv = function (lv) { return y0 - lv * k; };
    var facadeCol = colors.facade || '#e8d3a8', roofCol = colors.roof || '#7a8ea3';
    // grunt
    c.line(X(-g.w / 2) - 12, Yv(-plinth), X(g.w / 2) + 12, Yv(-plinth), 0.5, '#5a3d1e');
    // tom (orqada asosiy tom, oldida qanot tomlari)
    var ex0 = X(-g.w / 2 - ov), ex1 = X(g.w / 2 + ov), eY = Yv(topY), rY = Yv(topY + rise);
    if (hip) {
      var rh = Math.max(0, (g.w + 2 * ov - (g.d + 2 * ov)) / 2);
      c.poly([[ex0, eY], [ex1, eY], [X(rh), rY], [X(-rh), rY]], roofCol, '#222', 0.35);
      c.poly([[ex0, eY], [ex1, eY], [X(rh), rY], [X(-rh), rY]], 'url(#dwRoof)');
    } else {
      c.rect(ex0, rY, ex1 - ex0, eY - rY, roofCol, '#222', 0.35);
      c.rect(ex0, rY, ex1 - ex0, eY - rY, 'url(#dwRoof)');
    }
    // devorlar
    c.rect(X(-g.w / 2), Yv(topY), g.w * k, topY * k, facadeCol, '#222', 0.35);
    c.rect(X(-g.w / 2), Yv(topY), g.w * k, topY * k, 'url(#dwBrick)', null, 0, ' opacity="0.35"');
    // ayvon qismi (ichkarida, soyada)
    c.rect(X(g.ayX0), Yv(H), (g.ayX1 - g.ayX0) * k, H * k, 'rgba(0,0,0,0.12)');
    for (var fl = 0; fl < nF; fl++) {
      c.rect(X(-g.w / 2), Yv((fl + 1) * (H + slabH)), g.w * k, slabH * k, '#cfcfcf', '#555', 0.2);
    }
    c.rect(X(-g.w / 2) - 0.06 * k, Yv(0), g.w * k + 0.12 * k, plinth * k, '#9aa0a3', '#222', 0.35);
    // eshik va derazalar (old devorlar)
    function win(xc, wW, wH, sill, lv0) {
      var x = X(xc - wW / 2), y = Yv(lv0 + sill + wH);
      c.rect(x, y, wW * k, wH * k, '#bcd9ee', '#1f2d3a', 0.35);
      c.line(x + wW * k / 2, y, x + wW * k / 2, y + wH * k, 0.25, '#1f2d3a');
      c.line(x, y + wH * k * 0.35, x + wW * k, y + wH * k * 0.35, 0.25, '#1f2d3a');
      c.rect(x - 0.4, y + wH * k, wW * k + 0.8, 0.8, '#eee', '#555', 0.15);
    }
    function door(xc, wD, lv0) {
      var x = X(xc - wD / 2), y = Yv(lv0 + 2.1);
      c.rect(x, y, wD * k, 2.1 * k, '#8a5a2b', '#2a1a0a', 0.35);
      c.rect(x + 0.6, y + 0.6, wD * k - 1.2, 2.1 * k * 0.45, '#bcd9ee', '#2a1a0a', 0.2);
    }
    for (var f2 = 0; f2 < nF; f2++) {
      var lv = f2 * (H + slabH);
      g.walls.forEach(function (q) {
        if (!q.outer || q.dir !== 'x' || q.c > 0) return;
        if (f2 > 0 && q.c < -g.d / 2) return;
        q.ops.forEach(function (op) {
          if (op.type === 'win') win(op.c, op.w, 1.5, 0.9, lv);
          else if (op.type === 'door') door(op.c, op.w, lv);
        });
      });
      if (f2 > 0) {
        var g2 = houseGeom(h, s, f2);
        g2.walls.forEach(function (q) {
          if (!q.outer || q.dir !== 'x' || q.c > 0) return;
          q.ops.forEach(function (op) { if (op.type === 'win') win(op.c, op.w, 1.5, 0.9, lv); else if (op.type === 'door') door(op.c, op.w, lv); });
        });
      }
    }
    // ayvon ustunlari, to'sin
    g.cols.forEach(function (x) {
      c.rect(X(x) - 0.11 * k, Yv(H - 0.2), 0.22 * k, (H - 0.2) * k, '#a0703f', '#3a250f', 0.25);
      c.rect(X(x) - 0.25 * k, Yv(H - 0.05), 0.5 * k, 0.2 * k, '#6b4a2b');
    });
    c.rect(X(g.ayX0), Yv(H + 0.12), (g.ayX1 - g.ayX0) * k, 0.25 * k, '#6b4a2b', '#2a1a0a', 0.2);
    c.rect(X(g.ayX0), Yv(H + 0.4), (g.ayX1 - g.ayX0) * k, 0.28 * k, roofCol, '#222', 0.25);
    // zinapoya
    var stW = Math.min(2.4, (g.ayX1 - g.ayX0) * 0.3), sxc = (g.ayX0 + g.ayX1) / 2;
    c.rect(X(sxc - stW / 2), Yv(-0.15), stW * k, 0.3 * k, '#b0b0b0', '#444', 0.2);
    c.rect(X(sxc - stW / 2), Yv(-0.3), stW * k, 0.15 * k, '#b0b0b0', '#444', 0.2);
    // qanot tomlari (oldingi planda uchburchak)
    g.wings.forEach(function (q) {
      var ww = q.ox1 - q.ox0, xc = (q.ox0 + q.ox1) / 2, r2 = (ww / 2 + ov) * tp;
      var pts = [[X(q.ox0 - ov), eY], [X(q.ox1 + ov), eY], [X(xc), Yv(topY + r2)]];
      if (hip) { c.poly(pts, roofCol, '#222', 0.35); c.poly(pts, 'url(#dwRoof)'); }
      else {
        c.poly([[X(q.ox0), eY], [X(q.ox1), eY], [X(xc), Yv(topY + (ww / 2) * tp)]], facadeCol, '#222', 0.3);
        c.poly(pts, 'none', '#222', 0.9);
      }
    });
    // sath belgilari
    var lx = X(-g.w / 2 - ov) - 3;
    levelMark(c, lx, Yv(0), 0, true);
    levelMark(c, lx, Yv(-plinth), -plinth, true);
    if (nF > 1 || topY - H > 0.5) levelMark(c, lx, Yv(H), H, true);
    levelMark(c, lx, Yv(topY), topY, true);
    levelMark(c, lx, Yv(topY + Math.max(rise, wingRise)), topY + Math.max(rise, wingRise), true);
    // o'qlar va o'lchamlar
    var yb = Yv(-plinth) + 4;
    dimH(c, X, g.axX, yb + 4, Yv(-plinth) + 1);
    dimH(c, X, [-g.w / 2, g.w / 2], yb + 9, null);
    g.axX.forEach(function (x, i) { axisBubble(c, X(x), yb + 15, String(i + 1)); c.line(X(x), yb + 1, X(x), yb + 12.4, 0.15, '#a0007a'); });
    c.text(X(0), 22.5, 'M 1:' + sc + ' (hovli tomondan ko‘rinish)', 2.6, 'middle');

    // ----- Kesim 1-1 -----
    var dS = g.d, ayS = g.ay;
    var spanS = dS + ayS + 2 * ov + 1;
    var fHs = (s.foundation && s.foundation.h) || 1.2;
    var scS = pickScale(spanS + 1.5, totalH + fHs + 0.6, 112, 36);
    var kS = 1000 / scS;
    var sx0 = 168, sy0 = 117 + (plinth + topY + Math.max(rise, wingRise) + 0.4) * kS;   // ±0.000
    var XS = function (z) { return sx0 + 6 + (z + dS / 2 + ayS + ov) * kS; }; // hovli chapda, ko'cha o'ngda
    var YS = function (lv) { return sy0 - lv * kS; };
    c.text(XS(0), YS(topY + rise) - 5, '1-1 kesim  M 1:' + scS, 3, 'middle', 700);
    var fnd = s.foundation || { w: 0.5, h: 1.2 };
    var fW = fnd.w || 0.5, fH = fnd.h || 1.2, t = g.t;
    c.line(XS(-dS / 2 - ayS - ov) - 4, YS(-plinth), XS(dS / 2 + ov) + 4, YS(-plinth), 0.45, '#5a3d1e');
    [-dS / 2 + t / 2, dS / 2 - t / 2].forEach(function (z) {
      c.rect(XS(z) - fW * kS / 2, YS(0), fW * kS, fH * kS, 'url(#dwConc)', '#333', 0.3);
      for (var ff = 0; ff < nF; ff++) {
        var l0 = ff * (H + slabH);
        c.rect(XS(z) - t * kS / 2, YS(l0 + H), t * kS, H * kS, 'url(#dwHatch)', '#333', 0.3);
        c.rect(XS(z) - t * kS / 2, YS(l0 + H + slabH), t * kS, slabH * kS, '#bbb', '#333', 0.25);
      }
    });
    // pol va shift
    c.rect(XS(-dS / 2 + t), YS(0), (dS - 2 * t) * kS, 0.12 * kS + 0.4, 'url(#dwConc)', '#555', 0.2);
    for (var f3 = 0; f3 < nF; f3++) {
      var lc = f3 * (H + slabH) + H;
      c.rect(XS(-dS / 2 + t), YS(lc + (f3 < nF - 1 ? slabH : 0.08)), (dS - 2 * t) * kS, (f3 < nF - 1 ? slabH : 0.08) * kS + 0.3, f3 < nF - 1 ? '#bbb' : '#c8a26e', '#555', 0.2);
    }
    // tom fermasi (stropil)
    var rb0 = XS(-dS / 2 - ov), rb1 = XS(dS / 2 + ov), rbY = YS(topY), rTop = YS(topY + rise), rMid = XS(0);
    c.line(rb0, rbY, rMid, rTop, 0.6, '#c00');
    c.line(rMid, rTop, rb1, rbY, 0.6, '#c00');
    c.line(XS(-dS / 2), rbY, XS(dS / 2), rbY, 0.45, '#c00');
    c.line(rMid, rTop, rMid, rbY, 0.35, '#c00');
    [-0.25, 0.25].forEach(function (f) {
      c.line(rMid, rbY, XS(f * dS), YS(topY + rise * (1 - Math.abs(f) * 2 * dS / (dS + 2 * ov)) ), 0.3, '#c00');
      c.line(XS(f * dS), rbY, XS(f * dS), YS(topY + rise * (1 - Math.abs(f) * 2 * dS / (dS + 2 * ov))), 0.3, '#c00');
    });
    c.line(rb0, rbY - 0.8, rMid, rTop - 0.8, 0.5, '#333');
    c.line(rMid, rTop - 0.8, rb1, rbY - 0.8, 0.5, '#333');
    // ayvon (chapda)
    var aZ0 = -dS / 2 - ayS;
    c.rect(XS(aZ0), YS(0), ayS * kS, 0.45 * kS, 'url(#dwConc)', '#555', 0.2);
    c.rect(XS(aZ0 + 0.2) - 0.11 * kS, YS(H), 0.22 * kS, H * kS, '#a0703f', '#3a250f', 0.2);
    c.line(XS(aZ0 - 0.35), YS(H + 0.1), XS(-dS / 2), YS(H + 0.45), 0.6, '#333');
    // sath belgilari
    var lxS = XS(dS / 2 + ov) + 3;
    levelMark(c, lxS, YS(0), 0, false);
    levelMark(c, lxS, YS(-plinth), -plinth, false);
    levelMark(c, lxS, YS(H), H, false);
    levelMark(c, lxS, YS(topY + rise), topY + rise, false);
    levelMark(c, XS(-dS / 2) - 3, YS(-fH), -fH, true);
    dimH(c, XS, [-dS / 2 + t / 2, dS / 2 - t / 2], YS(-fH) + 6, YS(-fH) + 1);
    var L2 = axisLetters(lat);
    axisBubble(c, XS(-dS / 2 + t / 2), YS(-fH) + 11.5, L2[g.axZ.length - 1] || 'B');
    axisBubble(c, XS(dS / 2 - t / 2), YS(-fH) + 11.5, L2[0]);
    // izohlar
    var nx = 30, ny = 128;
    c.text(nx, ny, 'Asosiy ko‘rsatkichlar:', 2.8, 'start', 700);
    var wm = { pishgan: 'pishgan g‘isht', loy: 'xom (loy) g‘isht, sinchli', blok: 'shlakoblok' }[s.wallMat] || 'pishgan g‘isht';
    var info = [
      'Tashqi devor: ' + wm + ', ' + mm(t) + ' mm',
      'Devor balandligi: ' + mm(H) + ' mm, qavatlar: ' + nF,
      'Tom: ' + (hip ? 'to‘rt nishabli' : 'ikki nishabli') + ', qiyalik 25°, yog‘och stropil',
      'Tom yopmasi: ' + (colors.roofName || 'shifer'),
      'Fasad: ' + (colors.facadeName || ''),
      'Qurilish o‘lchami: ' + n2(g.w).toFixed(2).replace('.', ',') + ' × ' + n2(g.d + Math.max(g.A, g.ay)).toFixed(2).replace('.', ',') + ' m'
    ];
    info.forEach(function (t2, i) { c.text(nx, ny + 5 + i * 4.6, '• ' + t2, 2.3); });
    frame(c, meta, 'Tashqi ko‘rinish. Kesim', no, total);
    c.p('</svg>');
    return c.str();
  }

  /* Yordamchi binolar rejalari */
  function sheetAux(L, s, meta, no, total, lat) {
    var it = L.items, c = new Ctx(lat ? 'lat' : 'cyr');
    var list = [];
    if (it.kitchen) list.push({ name: 'Oshxona + tandirxona', w: it.kitchen.w, d: it.kitchen.d });
    if (it.barn) { list.push({ name: 'Molxona (og‘ilxona)', w: it.barn.w, d: it.barn.d }); if (it.barn.ow) list.push({ name: 'Omborxona', w: it.barn.ow, d: it.barn.d }); }
    if (it.bath) list.push({ name: 'Hammom / hojatxona', w: it.bath.w, d: it.bath.d });
    if (it.garage) list.push({ name: it.garage.closed ? 'Yopiq garaj' : 'Naves (darvozaxona)', w: it.garage.w, d: it.garage.d, open: !it.garage.closed });
    c.p(svgOpen());
    c.text(150, 15, 'Yordamchi binolar rejasi', 6, 'middle', null, '#d00000');
    var maxW = Math.max.apply(null, list.map(function (b) { return b.w; }).concat([4]));
    var maxD = Math.max.apply(null, list.map(function (b) { return b.d; }).concat([4]));
    var colsN = list.length > 2 ? 2 : list.length;
    var cellW = 250 / colsN, cellH = list.length > 2 ? 68 : 120;
    var sc = pickScale(maxW + 2, maxD + 2, cellW - 30, cellH - 26);
    var k = 1000 / sc;
    list.forEach(function (b, i) {
      var col = i % colsN, row = Math.floor(i / colsN);
      var ox = 30 + col * cellW + cellW / 2, oy = 30 + row * (cellH + 2) + (cellH - 20) / 2;
      var X = function (x) { return ox + x * k; }, Y = function (z) { return oy + z * k; };
      var t = 0.25;
      c.text(ox, Y(-b.d / 2) - 9, b.name + '  M 1:' + sc, 3, 'middle', 700, '#d00000');
      if (b.open) {
        [[-b.w / 2, -b.d / 2], [b.w / 2, -b.d / 2], [-b.w / 2, b.d / 2], [b.w / 2, b.d / 2]].forEach(function (p) { c.rect(X(p[0]) - 0.15 * k, Y(p[1]) - 0.15 * k, 0.3 * k, 0.3 * k, '#555'); });
        c.rect(X(-b.w / 2), Y(-b.d / 2), b.w * k, b.d * k, 'none', '#555', 0.2, ' stroke-dasharray="1.5 1"');
      } else {
        c.rect(X(-b.w / 2), Y(-b.d / 2), b.w * k, b.d * k, 'url(#dwHatch)', '#3a1d2b', 0.3);
        c.rect(X(-b.w / 2 + t), Y(-b.d / 2 + t), (b.w - 2 * t) * k, (b.d - 2 * t) * k, '#fff', '#3a1d2b', 0.3);
        // eshik
        c.rect(X(-0.45), Y(b.d / 2 - t) - 0.1, 0.9 * k, t * k + 0.2, '#fff');
        // deraza
        c.rect(X(b.w / 4 - 0.45), Y(-b.d / 2), 0.9 * k, t * k, '#fff', '#1a4fd0', 0.25);
      }
      c.text(ox, oy + 1, m2((b.w - 0.5) * (b.d - 0.5)) + ' m²', 2.4, 'middle', null, '#444', 0, true);
      dimH(c, X, [-b.w / 2, b.w / 2], Y(b.d / 2) + 6, Y(b.d / 2));
      dimV(c, Y, [-b.d / 2, b.d / 2], X(b.w / 2) + 6, X(b.w / 2));
    });
    frame(c, meta, 'Yordamchi binolar', no, total);
    c.p('</svg>');
    return c.str();
  }

  /* Bosh reja — sitePlanSVG ichiga joylanadi */
  function sheetSite(L, s, meta, no, total, lat, siteSvg, bList) {
    var c = new Ctx(lat ? 'lat' : 'cyr');
    c.p(svgOpen());
    c.text(60, 16, 'Bosh reja', 7, 'middle', null, '#d00000');
    if (siteSvg) {
      var inner = siteSvg.replace(/^<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');
      var vb = (siteSvg.match(/viewBox="([^"]+)"/) || [])[1] || '0 0 100 100';
      c.p('<svg x="26" y="22" width="170" height="140" viewBox="' + vb + '" preserveAspectRatio="xMidYMid meet">' + inner + '</svg>');
    }
    // shimol strelkasi
    c.p('<g transform="translate(270 30)"><circle r="7" fill="none" stroke="#000" stroke-width="0.3"/><polygon points="0,-7 2.4,4 0,2 -2.4,4" fill="#000"/><text y="-8.5" font-size="3" text-anchor="middle">' + (lat ? 'Sh' : 'Ш') + '</text></g>');
    // eksplikatsiya
    var tx = 202, ty = 44;
    c.text(tx, ty, 'Binolar eksplikatsiyasi', 3, 'start', 700);
    var y = ty + 3;
    (bList || []).forEach(function (b, i) {
      c.rect(tx, y, 84, 6, '#fff', '#000', 0.2);
      c.line(tx + 8, y, tx + 8, y + 6, 0.2); c.line(tx + 66, y, tx + 66, y + 6, 0.2);
      c.text(tx + 4, y + 4.1, String(i + 1), 2.2, 'middle', null, null, 0, true);
      c.text(tx + 9.5, y + 4.1, b[0], 2.1);
      c.text(tx + 83, y + 4.1, b[1], 2.1, 'end', null, null, 0, true);
      y += 6;
    });
    y += 6;
    c.text(tx, y, 'Uchastka: ' + L.W + ' × ' + L.D + ' m = ' + Math.round(L.W * L.D) + ' m² (' + String(L.sotix).replace('.', ',') + ' sotix)', 2.4);
    var built = (bList || []).reduce(function (a, b) { return a + (b[2] || 0); }, 0);
    c.text(tx, y + 5, 'Qurilish maydoni: ' + m2(built) + ' m² (' + Math.round(built / (L.W * L.D) * 100) + '%)', 2.4);
    c.line(tx, y + 12, tx + 12, y + 12, 0.8, '#d00000', '3 1.2');
    c.text(tx + 15, y + 13, '— uchastka chegarasi', 2.3);
    frame(c, meta, 'Bosh reja', no, total);
    c.p('</svg>');
    return c.str();
  }

  /* Rasmli varaq (3D yoki joylashuv) */
  function sheetImage(meta, title, img, sub, no, total, lat, ratio) {
    var c = new Ctx(lat ? 'lat' : 'cyr');
    c.p(svgOpen());
    c.text(150, 16, title, 6.5, 'middle', null, '#d00000');
    if (sub) c.text(150, 23, sub, 3.4, 'middle', null, null, 0, true);
    if (img) {
      var maxW = 255, maxH = 132, r = ratio || 0.6;
      var w = maxW, hh = w * r; if (hh > maxH) { hh = maxH; w = hh / r; }
      c.p('<image x="' + n2(150 - w / 2 + 8) + '" y="28" width="' + n2(w) + '" height="' + n2(hh) + '" preserveAspectRatio="xMidYMid meet" href="' + img + '" xlink:href="' + img + '"/>');
    }
    frame(c, meta, title, no, total);
    c.p('</svg>');
    return c.str();
  }

  /* ==================================================================
     Butun albom
  ================================================================== */
  function buildAlbum(L, s, opts) {
    var lat = opts.script === 'lat';
    var h = L.items.house;
    var meta = {
      title: (opts.address ? opts.address + ' hududida ' : '') + (opts.customer ? 'fuqaro ' + opts.customer + 'ga tegishli ' : '') + 'yakka tartibdagi turar joy binosining loyiha taklifi',
      objName: (opts.customer ? opts.customer + '. ' : '') + 'Yakka tartibdagi turar joy binosi',
      gip: opts.gip, author: opts.author, org: opts.org, stage: opts.stage || 'LT', director: opts.director,
      customer: opts.customer, address: opts.address, district: opts.district, inn: opts.inn, city: opts.city
    };
    var plan = [];
    plan.push(function () { return sheetCover(meta, lat); });
    if (h) {
      plan.push(function (n, t) { return sheetFoundation(L, s, meta, n, t, lat); });
      h.rooms.floors.forEach(function (fl, fi) { plan.push(function (n, t) { return sheetWalls(L, s, meta, fi, n, t, lat); }); });
      plan.push(function (n, t) { return sheetFacade(L, s, meta, n, t, lat, opts.colors || {}); });
    }
    if (L.items.kitchen || L.items.barn || L.items.bath || L.items.garage) plan.push(function (n, t) { return sheetAux(L, s, meta, n, t, lat); });
    plan.push(function (n, t) { return sheetSite(L, s, meta, n, t, lat, opts.siteSvg, opts.bList); });
    if (opts.shot) plan.push(function (n, t) { return sheetImage(meta, 'Umumiy ko‘rinish ({3D})', opts.shot, null, n, t, lat, opts.shotRatio); });
    if (opts.coords || opts.locImg) plan.push(function (n, t) { return sheetImage(meta, 'Joylashgan o‘rni', opts.locImg, opts.coords ? opts.coords : null, n, t, lat, opts.locRatio); });
    var total = plan.length - 1;   // muqova raqamlanmaydi
    return plan.map(function (fn, i) { return fn(i, total); });
  }

  window.HovliDrawings = { buildAlbum: buildAlbum, toCyr: toCyr };
})();
