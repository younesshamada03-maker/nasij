// Faouzi Cars (theme c1): الشوروم 3D، الحجز، الفلاتر، الريلز، والظهور مع السكرول
(function () {
  'use strict';
  var FC = window.FC || {}, $ = function (s, r) { return (r || document).querySelector(s); }, $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  document.documentElement.classList.add('js'); document.body.classList.add('js');
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // الهيدر
  var hd = $('#hd'); addEventListener('scroll', function () { hd && hd.classList.toggle('sc', scrollY > 30); }, { passive: true });

  // الظهور
  var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }); }, { rootMargin: '0px 0px -8% 0px' });
  $$('.rv, .map').forEach(function (el) { io.observe(el); });

  // الشوروم
  var st = $('[data-stage]'), stage = null;
  function setInfo(i) {
    $$('[data-hi]').forEach(function (el) { el.classList.toggle('on', +el.dataset.hi === i); });
    $$('.dk').forEach(function (el) { var on = +el.dataset.go === i; el.classList.toggle('on', on); el.setAttribute('aria-selected', on); if (on && st && st.dataset.ready) { var dk = el.parentNode; dk.scrollTo({ left: el.offsetLeft - (dk.clientWidth - el.clientWidth) / 2, behavior: 'smooth' }); } });
  }
  var fbCars = st ? JSON.parse(st.dataset.stage || '[]') : [], fbI = 0, fbF = 0, fbN = 0, touched = false;
  var tmpOn = function (i, k) { var c = fbCars[i]; st.classList.toggle('tf', !!(c && c.tmp && c.tmp[k])); };
  function fbShow(i, k, anim) { // بلا WebGL: التصويرة العادية كتبدل (الطوموبيل والزاوية)
    var c = fbCars[i], fr = (c && c.frames && c.frames.length) ? c.frames : [c && c.img];
    k = ((k % fr.length) + fr.length) % fr.length; fbI = i; fbF = k;
    var im = $('.fb-i', st); if (im && fr[k]) { im.classList.remove('sw'); void im.offsetWidth; im.src = fr[k]; im.alt = c.name; if (anim !== false) im.classList.add('sw'); }
    tmpOn(i, k);
  }
  function fbGo(i) { i = (i + fbCars.length) % fbCars.length; fbShow(i, 0); setInfo(i); }
  function noGl() { stage = null; st.classList.remove('gl'); st.dataset.ready = 1; }
  function startStage() {
    if (!st || !window.CarsStage) return noGl();
    var ok = false;
    try { stage = window.CarsStage.mount($('canvas', st), { cars: fbCars, tint: '#4f9dff', onChange: setInfo, onFrame: tmpOn,
      onLoop: function (i) { if (!touched && !document.hidden && stage) stage.go(i + 1, 1); },
      onReady: function () { ok = true; st.classList.add('gl'); st.dataset.ready = 1; },
      onFail: function () { noGl(); fbGo(fbI); } }); } catch (e) { stage = null; }
    if (!stage) return noGl();
    setTimeout(function () { if (!ok) noGl(); }, 6000);
  }
  if (st) {
    tmpOn(0, 0);
    if (window.CarsStage) startStage(); else addEventListener('load', startStage);
    $$('.dk').forEach(function (b) { b.addEventListener('click', function () { touched = true; var i = +b.dataset.go; if (stage && st.classList.contains('gl')) stage.go(i); else fbGo(i); }); });
    // سحب على التصويرة العادية (بلا WebGL): كيبدل الزاوية
    var sx = null; st.addEventListener('pointerdown', function (e) { sx = e.clientX; touched = true; }); addEventListener('pointerup', function (e) { if (sx == null) return; var dx = e.clientX - sx; sx = null; if (!st.classList.contains('gl') && Math.abs(dx) > 50) fbShow(fbI, fbF + (dx < 0 ? 1 : -1)); });
    // بلا WebGL: الزوايا كيدورو بوحدهم، و من بعد الطوموبيل اللي جاية
    if (!reduce) setInterval(function () {
      if (document.hidden || st.classList.contains('gl') || !st.dataset.ready) return; if (st.getBoundingClientRect().bottom < 0) return;
      var c = fbCars[fbI], n = (c && c.frames && c.frames.length) || 1;
      if (fbF + 1 < n) fbShow(fbI, fbF + 1); else if (n > 1) { if (!touched) fbGo(fbI + 1); else fbShow(fbI, 0); } else if (!touched && ++fbN % 3 === 0) fbGo(fbI + 1);
    }, 2600);
  }

  // تيلت ديال الكروت
  if (matchMedia('(hover: hover)').matches && !reduce) $$('[data-tilt]').forEach(function (c) {
    c.addEventListener('pointermove', function (e) { var r = c.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5; c.style.setProperty('--ry', (x * 8).toFixed(2) + 'deg'); c.style.setProperty('--rx', (-y * 6).toFixed(2) + 'deg'); });
    c.addEventListener('pointerleave', function () { c.style.setProperty('--ry', '0deg'); c.style.setProperty('--rx', '0deg'); });
  });

  // فلاتر الأسطول
  $$('.tabs button').forEach(function (b) {
    b.addEventListener('click', function () {
      $$('.tabs button').forEach(function (x) { x.removeAttribute('aria-selected'); }); b.setAttribute('aria-selected', 'true');
      var c = b.dataset.cat; $$('.fleet .cc').forEach(function (cc) { cc.classList.toggle('hide', c !== 'all' && cc.dataset.cat !== c); });
    });
  });

  // الريلز: كيخدمو غير ملي كيبانو، وحدة فالتيليفون (جوج فالـ PC)، والكونيكسيون الضعيفة كتبقى غير التصويرة
  var canMp4 = (function () { var v = document.createElement('video'); return !!(v.canPlayType && v.canPlayType('video/mp4; codecs="avc1.4D401E"')); })();
  var cn = navigator.connection || {}, slow = !!(cn.saveData || /2g|3g/.test(cn.effectiveType || ''));
  var seen = new Map();
  var pick = function () {
    var max = innerWidth < 760 ? 1 : 2;
    var on = Array.from(seen.entries()).filter(function (x) { return x[1] > .5; }).sort(function (a, b) { return b[1] - a[1]; }).slice(0, max).map(function (x) { return x[0]; });
    seen.forEach(function (r, v) {
      if (on.indexOf(v) > -1) { if (!v.src) v.src = (!canMp4 && v.dataset.webm) ? v.dataset.webm : v.dataset.src; if (v.paused) { var p = v.play(); if (p && p.catch) p.catch(function () {}); } }
      else if (!v.paused) v.pause();
    });
  };
  var vio = new IntersectionObserver(function (es) { es.forEach(function (e) { seen.set(e.target, e.isIntersecting ? e.intersectionRatio : 0); }); pick(); }, { threshold: [0, .25, .5, .75, 1] });
  if (!reduce && !slow) $$('video[data-src]').forEach(function (v) { vio.observe(v); });

  // الحجز
  var pad = function (n) { return (n < 10 ? '0' : '') + n; };
  var ymd = function (d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
  var fmt = function (n) { return Number(n).toLocaleString(FC.L === 'en' ? 'en-US' : 'fr-MA') + ' ' + (FC.ui.cur || ''); };
  $$('[data-bk]').forEach(function (f) {
    var el = function (n) { return f.elements[n]; };
    var now = new Date(), d1 = new Date(now.getTime() + 864e5), d2 = new Date(now.getTime() + 4 * 864e5);
    el('d1').value = ymd(d1); el('d2').value = ymd(d2); el('d1').min = ymd(now); el('d2').min = ymd(now);
    var est = $('[data-est]', f), err = $('[data-err]', f), sum = $('[data-sum]', f);
    function calc() {
      var c = (FC.cars || []).filter(function (x) { return x.id === el('car').value; })[0];
      var a = Date.parse(el('d1').value + 'T' + el('t1').value + ':00Z'), b = Date.parse(el('d2').value + 'T' + el('t2').value + ':00Z');
      if (!c || !(b > a)) { est.textContent = '—'; return null; }
      var days = Math.max(1, Math.ceil((b - a) / 864e5));
      est.textContent = days + ' ' + FC.ui.days + ' · ' + fmt(days * c.price);
      return { c: c, days: days };
    }
    function addr() { var v = el('pick').value, w = el('drop').value; $('[data-addr]', f).hidden = !(v === 'city' || w === 'city'); }
    ['car', 'd1', 't1', 'd2', 't2'].forEach(function (n) { el(n).addEventListener('change', calc); });
    ['pick', 'drop'].forEach(function (n) { el(n).addEventListener('change', addr); });
    el('d1').addEventListener('change', function () { if (el('d2').value <= el('d1').value) { var x = new Date(el('d1').value + 'T00:00:00'); x.setDate(x.getDate() + 3); el('d2').value = ymd(x); } el('d2').min = el('d1').value; calc(); });
    calc();
    var s1 = $('.bk-1', f), s2 = $('.bk-2', f);
    $('[data-next]', f).addEventListener('click', function () {
      var r = calc(); if (!r) { est.textContent = FC.ui.dates; return; }
      var opt = function (n) { var o = el(n).options[el(n).selectedIndex]; return o ? o.text : ''; };
      sum.textContent = r.c.name + ' · ' + est.textContent + ' · ' + opt('pick') + ' · ' + el('d1').value + ' ' + el('t1').value + ' → ' + el('d2').value + ' ' + el('t2').value;
      s1.hidden = true; s2.hidden = false; el('name').focus({ preventScroll: true });
      f.scrollIntoView({ block: 'start', behavior: 'smooth' });
    });
    $('[data-prev]', f).addEventListener('click', function () { s2.hidden = true; s1.hidden = false; });
    f.addEventListener('submit', function (e) {
      e.preventDefault(); err.textContent = '';
      if (el('name').value.trim().length < 2 || el('phone').value.replace(/\D/g, '').length < 8) { err.textContent = FC.ui.need; return; }
      var btn = $('button[type=submit]', f); btn.disabled = true;
      fetch('/wakala/s/' + FC.slug + '/rent', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({
        car: el('car').value, pick: el('pick').value, drop: el('drop').value, from: el('d1').value + 'T' + el('t1').value, to: el('d2').value + 'T' + el('t2').value,
        name: el('name').value, phone: el('phone').value, flight: el('flight').value, addr: el('addr').value, note: el('note').value, website: el('website').value, l: FC.L }) })
        .then(function (r) { return r.json(); })
        .then(function (j) { if (j && j.ok) location.href = j.url; else { err.textContent = (j && j.error) || FC.ui.err; btn.disabled = false; } })
        .catch(function () { err.textContent = FC.ui.err; btn.disabled = false; });
    });
  });
  // أزرار «احجز» فالكروت كتختار الطوموبيل فالفورم
  $$('[data-pick]').forEach(function (a) {
    a.addEventListener('click', function () { var f = $('[data-bk]'); if (!f) return; f.elements.car.value = a.dataset.pick; f.elements.car.dispatchEvent(new Event('change')); });
  });
})();
