/* Mijoz sahifasi: namuna tanlash, Blender rasmlari galereyasi, bot orqali buyurtma */
(function () {
  var q = new URLSearchParams(location.search), cur = q.get('kino');
  document.querySelectorAll('[data-mj]').forEach(function (b) {
    var id = b.getAttribute('data-mj');
    if (id === cur) { b.classList.add('on'); document.getElementById('mjTitle').textContent = b.textContent + ' · 3D'; }
    b.addEventListener('click', function () { if (id !== cur) location.href = location.pathname + '?kino=' + id; });
  });
  // Blender renderlari galereyasi
  var SHOTS = { 'qishloq-uzun': ['E', 'B', 'D', 'A'], 'qishloq-p': ['E', 'B', 'A', 'C'] };
  var CAP = { E: 'Ko‘chadan ko‘rinish', B: 'Hovlidan ayvonga', D: 'Ayvon ostida', A: 'Yuqoridan', C: 'Orqa tomondan' };
  var imgs = (SHOTS[cur] || []).map(function (k) { return { src: 'render/' + cur + '_' + k + '.jpg', cap: CAP[k] }; });
  if (imgs.length) {
    var strip = document.getElementById('mjStrip');
    imgs.forEach(function (im, i) {
      var el = document.createElement('img'); el.src = im.src; el.alt = im.cap; el.loading = i ? 'lazy' : 'eager';
      el.addEventListener('click', function () { openLb(i); });
      el.addEventListener('error', function () { el.remove(); if (!strip.children.length) document.getElementById('mjGal').hidden = true; });
      strip.appendChild(el);
    });
    document.getElementById('mjGal').hidden = false;
  }
  function openLb(i) {
    var lb = document.createElement('div'); lb.className = 'mj-lb';
    lb.innerHTML = '<img alt=""><p></p><button class="x" aria-label="Yopish">✕</button><button class="pv" aria-label="Oldingi">‹</button><button class="nx" aria-label="Keyingi">›</button>';
    var im = lb.querySelector('img'), cap = lb.querySelector('p');
    function show(k) { i = (k + imgs.length) % imgs.length; im.src = imgs[i].src; cap.textContent = imgs[i].cap + ' · ' + (i + 1) + '/' + imgs.length; }
    lb.querySelector('.x').onclick = function () { lb.remove(); };
    lb.querySelector('.pv').onclick = function (e) { e.stopPropagation(); show(i - 1); };
    lb.querySelector('.nx').onclick = function (e) { e.stopPropagation(); show(i + 1); };
    var sx = null;
    lb.addEventListener('touchstart', function (e) { sx = e.touches[0].clientX; }, { passive: true });
    lb.addEventListener('touchend', function (e) { if (sx == null) return; var dx = e.changedTouches[0].clientX - sx; if (Math.abs(dx) > 40) show(i + (dx < 0 ? 1 : -1)); sx = null; });
    document.body.appendChild(lb); show(i);
  }
  var BOT = 'https://t.me/HovliUy3D_bot?start=zakaz_' + encodeURIComponent(cur);
  document.querySelectorAll('[data-order]').forEach(function (b) {
    b.addEventListener('click', function () {
      var tg = window.Telegram && window.Telegram.WebApp;
      if (tg && tg.initData) {
        try { tg.disableClosingConfirmation && tg.disableClosingConfirmation(); } catch (e) {}
        tg.openTelegramLink(BOT);
        setTimeout(function () { try { tg.close(); } catch (e) {} }, 300);
      } else {
        location.href = BOT;
      }
    });
  });
  window.addEventListener('load', function () {
    var tg = window.Telegram && window.Telegram.WebApp;
    setTimeout(function () { try { tg && tg.disableClosingConfirmation && tg.disableClosingConfirmation(); } catch (e) {} }, 500);
  });
})();
