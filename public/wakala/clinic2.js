/* عيادة الأسنان، النسخة 2: المقدّمة، السنّة 3D مع السكرول، الجملة، الأعراض، العلاجات، السلايدرات، الريلز، والحجز فـ 3 خطوات. */
(function () {
  var C = window.WKC2 || {}, T = C.t || {}, doc = document.documentElement, $ = function (s, r) { return (r || document).querySelector(s); }, $$ = function (s, r) { return [].slice.call((r || document).querySelectorAll(s)); };
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // المقدّمة: مرة وحدة فكل زيارة
  var seen = false; try { seen = sessionStorage.getItem('c2pre') === '1'; sessionStorage.setItem('c2pre', '1'); } catch (e) {}
  if (seen || reduce) { doc.classList.add('seen'); requestAnimationFrame(function () { doc.classList.add('ready'); }); }
  else setTimeout(function () { doc.classList.add('ready'); }, 1150);
  var hd = $('.hd'), onScroll = [];
  addEventListener('scroll', function () { for (var i = 0; i < onScroll.length; i++) onScroll[i](); }, { passive: true });
  onScroll.push(function () { hd && hd.classList.toggle('solid', scrollY > 40); });

  // المسرح: السنّة كتتفرق لطبقات مع السكرول
  var st = $('[data-stage]'), cv = $('[data-t3]'), api = null, dots = $$('.st-dots li');
  function stageV() { if (!st) return 0; var r = st.getBoundingClientRect(); return Math.max(0, Math.min(4, -r.top / innerHeight)); }
  if (st) {
    onScroll.push(function () { var v = stageV(), k = Math.round(v); if (api) api.set(v); dots.forEach(function (d, i) { d.classList.toggle('on', i === k); }); });
    var s = document.createElement('script'); s.src = '/static/wakala/clinic3d2.js?v=1'; s.async = true;
    s.onload = function () { try { api = window.ClinicTooth2.mount(cv); api.set(stageV()); } catch (e) { console.warn(e); } };
    document.head.appendChild(s);
  }

  // الجملة: الكلمات كيضويو وحدة بوحدة مع السكرول
  var mani = $('[data-mani]'), words = mani ? $$('.mani-t span', mani) : [];
  if (mani) onScroll.push(function () {
    var r = mani.getBoundingClientRect(), p = (innerHeight * .85 - r.top) / (r.height * .9), n = Math.round(Math.max(0, Math.min(1, p)) * words.length);
    for (var i = 0; i < words.length; i++) words[i].classList.toggle('on', i < n);
  });

  // شنو كتلاحظ؟
  var syOut = $('.sy-out');
  $$('[data-sy]').forEach(function (b) {
    b.addEventListener('click', function () {
      $$('[data-sy]').forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
      $$('.sy-card').forEach(function (c) { c.hidden = c.getAttribute('data-for') !== b.getAttribute('data-sy'); });
      syOut.classList.add('has-pick');
    });
  });

  // العلاجات: كيتحلو، ومع الماوس كتبان التصويرة ديال العلاج حدا الماوس
  $$('.tr-i').forEach(function (li) {
    var h = $('.tr-h', li), b = $('.tr-b', li);
    h.addEventListener('click', function () { var o = !li.classList.contains('open'); li.classList.toggle('open', o); b.hidden = !o; h.setAttribute('aria-expanded', o); });
  });
  var pv = $('.tr-pv');
  if (pv && matchMedia('(hover: hover)').matches) {
    var imgs = $$('img', pv), x = 0, y = 0, tx = 0, ty = 0, raf = 0;
    var loop = function () { x += (tx - x) * .18; y += (ty - y) * .18; pv.style.left = x + 'px'; pv.style.top = y + 'px'; raf = Math.abs(tx - x) + Math.abs(ty - y) > .5 ? requestAnimationFrame(loop) : 0; };
    $$('.tr-h').forEach(function (h) {
      var k = h.parentNode.getAttribute('data-img');
      h.addEventListener('mouseenter', function () { if (h.parentNode.classList.contains('open')) return; imgs.forEach(function (i) { i.classList.toggle('on', i.getAttribute('data-k') === k); }); pv.classList.add('on'); });
      h.addEventListener('mouseleave', function () { pv.classList.remove('on'); });
      h.addEventListener('mousemove', function (e) { tx = e.clientX + (document.dir === 'rtl' ? -170 : 170); ty = e.clientY; if (!raf) raf = requestAnimationFrame(loop); });
      h.addEventListener('click', function () { pv.classList.remove('on'); });
    });
  }

  // التقنيات: الأزرار ديال الشريط
  var rail = $('[data-railbox]');
  $$('[data-rail]').forEach(function (b) {
    b.addEventListener('click', function () { var d = +b.getAttribute('data-rail') * (document.dir === 'rtl' ? -1 : 1); rail.scrollBy({ left: d * rail.clientWidth * .8, behavior: reduce ? 'auto' : 'smooth' }); });
  });

  // قبل / بعد
  $$('[data-ba]').forEach(function (f) {
    var r = $('.ba-r', f), set = function () { f.style.setProperty('--p', r.value + '%'); };
    r.addEventListener('input', set); set();
  });

  // الريلز: كيخدمو غير ملي كيبانو
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { var v = e.target; if (e.isIntersecting) { if (!v.src) v.src = v.getAttribute('data-src'); var p = v.play(); if (p && p.catch) p.catch(function () {}); } else v.pause(); });
    }, { threshold: .4 });
    $$('video[data-src]').forEach(function (v) { io.observe(v); });
  }

  // الحجز
  var f = $('[data-book]');
  if (f) {
    var step = 1, day = '', slot = '', err = $('[data-err]', f), prog = $$('.bk-prog li');
    var DN = T.days || [], MN = T.months || [];
    var svcName = function (id) { for (var i = 0; i < (C.svcs || []).length; i++) if (C.svcs[i].id === id) return C.svcs[i].name; return ''; };
    var picked = function () { var r = $('input[name=service]:checked', f); return r ? r.value : ''; };
    var show = function (n) {
      step = n; $$('fieldset', f).forEach(function (fs) { fs.hidden = +fs.getAttribute('data-s') !== n; });
      prog.forEach(function (li, i) { li.classList.toggle('on', i === n - 1); li.classList.toggle('done', i < n - 1); });
      err.textContent = '';
      if (n === 3) { var dd = $('.day[aria-pressed=true]', f); $('[data-sum]', f).textContent = svcName(picked()) + ' · ' + (dd ? dd.getAttribute('data-l') : '') + ' ' + (T.at || '') + ' ' + slot; }
    };
    var dbox = $('[data-days]', f), sbox = $('[data-slots]', f), now = new Date(), added = 0;
    for (var i = 1; added < 14 && i < 40; i++) {
      var dt = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
      if ((C.closed || []).indexOf(dt.getDay()) >= 0) continue;
      added++;
      var iso = dt.getFullYear() + '-' + ('0' + (dt.getMonth() + 1)).slice(-2) + '-' + ('0' + dt.getDate()).slice(-2);
      var b = document.createElement('button'); b.type = 'button'; b.className = 'day'; b.setAttribute('aria-pressed', 'false'); b.setAttribute('data-d', iso);
      b.setAttribute('data-l', (DN[dt.getDay()] || '') + ' ' + dt.getDate() + ' ' + (MN[dt.getMonth()] || ''));
      b.innerHTML = '<small></small><b></b><small></small>'; b.children[0].textContent = DN[dt.getDay()] || ''; b.children[1].textContent = dt.getDate(); b.children[2].textContent = MN[dt.getMonth()] || '';
      dbox.appendChild(b);
    }
    (C.slots || []).forEach(function (t) { var b = document.createElement('button'); b.type = 'button'; b.className = 'slot'; b.setAttribute('aria-pressed', 'false'); b.textContent = t; b.setAttribute('dir', 'ltr'); sbox.appendChild(b); });
    dbox.addEventListener('click', function (e) { var b = e.target.closest('.day'); if (!b) return; $$('.day', dbox).forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); }); day = b.getAttribute('data-d'); });
    sbox.addEventListener('click', function (e) { var b = e.target.closest('.slot'); if (!b) return; $$('.slot', sbox).forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); }); slot = b.textContent; });
    $$('[data-next]', f).forEach(function (b) { b.addEventListener('click', function () {
      if (step === 1 && !picked()) { err.textContent = T.e_svc; return; }
      if (step === 2 && !(day && slot)) { err.textContent = T.e_when; return; }
      show(step + 1);
    }); });
    $$('[data-prev]', f).forEach(function (b) { b.addEventListener('click', function () { show(step - 1); }); });
    // «احجز لهذا العلاج»: كنختارو العلاج وكندوزو للنهار
    $$('[data-pick]').forEach(function (a) { a.addEventListener('click', function () { var r = $('input[name=service][value="' + a.getAttribute('data-pick') + '"]', f); if (r) { r.checked = true; show(2); } }); });
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var name = f.name.value.trim(), phone = f.phone.value.trim();
      if (name.length < 2) { err.textContent = T.e_name; return; }
      if (phone.replace(/\D/g, '').length < 8) { err.textContent = T.e_phone; return; }
      var btn = $('button[type=submit]', f); btn.disabled = true;
      fetch('/wakala/s/' + C.slug + '/order', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind: 'booking', service: picked(), day: day, slot: slot, name: name, phone: phone, note: f.note.value, website: f.website.value, lang: C.L }) })
        .then(function (r) { return r.json(); })
        .then(function (j) { if (j && j.ok) location.href = j.url; else { err.textContent = (j && j.error) || T.e_net; btn.disabled = false; } })
        .catch(function () { err.textContent = T.e_net; btn.disabled = false; });
    });
  }

  // صفحة الشكر: Lead + Schedule مرة وحدة لكل طلب
  var B = window.WKBUY;
  if (B && B.id) { var k = 'c2ev' + B.id, done = false; try { done = sessionStorage.getItem(k) === '1'; sessionStorage.setItem(k, '1'); } catch (e) {}
    if (!done) { try { window.fbq && fbq('track', 'Lead'); window.fbq && fbq('track', 'Schedule'); window.ttq && ttq.track('SubmitForm'); } catch (e) {} } }
  for (var j = 0; j < onScroll.length; j++) onScroll[j]();
})();
