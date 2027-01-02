/* LYNE MEDICAL: الحركة، الحاسبة، فورم الدراسة، والمستشار الذكي. بلا مكتبات. */
(function () {
  'use strict';
  var C = window.LYNE || {}, L = C.L || 'ar', RTL = document.documentElement.dir === 'rtl';
  var $ = function (s, r) { return (r || document).querySelector(s); }, $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var fmt = function (n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0'); };
  var px = function (ev, data) { try { if (window.fbq) fbq('track', ev, data || {}); if (window.ttq) ttq.track(ev === 'Lead' ? 'SubmitForm' : ev === 'Contact' ? 'Contact' : ev, data || {}); } catch (e) {} };

  // ── الهيدر: شريط التقدم، القائمة، الدرج ──
  var prog = $('.prog');
  function onScroll() { var h = document.documentElement, p = h.scrollTop / Math.max(1, h.scrollHeight - h.clientHeight); if (prog) prog.style.setProperty('--p', p.toFixed(4)); }
  addEventListener('scroll', onScroll, { passive: true }); onScroll();
  $$('.dd').forEach(function (dd) {
    var b = $('.dd-b', dd);
    b.addEventListener('click', function (e) { e.stopPropagation(); var o = dd.classList.toggle('open'); b.setAttribute('aria-expanded', o); });
    document.addEventListener('click', function () { dd.classList.remove('open'); b.setAttribute('aria-expanded', 'false'); });
  });
  var burger = $('.burger'), drawer = $('.drawer');
  if (burger && drawer) burger.addEventListener('click', function () {
    var o = burger.getAttribute('aria-expanded') !== 'true'; burger.setAttribute('aria-expanded', o); drawer.hidden = !o; document.body.style.overflow = o ? 'hidden' : '';
  });
  if (drawer) drawer.addEventListener('click', function (e) { if (e.target.closest('a')) { burger.setAttribute('aria-expanded', 'false'); drawer.hidden = true; document.body.style.overflow = ''; } });

  // ── الظهور مع السكرول والعدادات ──
  function count(el) {
    var n = +el.dataset.count, pre = el.dataset.pre || '', suf = el.dataset.suf || '', t0 = null, dur = 1400;
    if (reduce || !n) return;
    function f(t) { if (!t0) t0 = t; var k = Math.min(1, (t - t0) / dur), v = n * (1 - Math.pow(1 - k, 3)); el.textContent = pre + (el.dataset.sep ? fmt(v) : Math.round(v)) + suf; if (k < 1) requestAnimationFrame(f); }
    requestAnimationFrame(f);
  }
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); $$('[data-count]', e.target).forEach(count); if (e.target.matches('[data-count]')) count(e.target); io.unobserve(e.target); } }); }, { rootMargin: '0px 0px -8% 0px' });
    $$('.rv, .hero-stats').forEach(function (x) { io.observe(x); });
  } else $$('.rv').forEach(function (x) { x.classList.add('in'); });

  // الجملة كتضوي كلمة بكلمة
  var mani = $('[data-mani]');
  if (mani) { var ws = $$('span', mani); addEventListener('scroll', function () { var r = mani.getBoundingClientRect(), k = Math.min(1, Math.max(0, (innerHeight * .85 - r.top) / (r.height + innerHeight * .4))); ws.forEach(function (w, i) { w.classList.toggle('on', i / ws.length < k); }); }, { passive: true }); }

  // ── الهيرو: ميلان المخطط + الشبكة المتحركة ──
  var hv = $('.hero-v');
  if (hv) {
    setTimeout(function () { hv.classList.add('done'); }, reduce ? 0 : 6800);
    if (!reduce && matchMedia('(pointer:fine)').matches) {
      var bp = $('.bp', hv), ph = $('.bp-photo', hv);
      hv.addEventListener('pointermove', function (e) { var r = hv.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5; [bp, ph].forEach(function (el) { el.style.setProperty('--rx', (8 - y * 10).toFixed(2) + 'deg'); el.style.setProperty('--ry', (-6 + x * 14).toFixed(2) + 'deg'); }); });
      hv.addEventListener('pointerleave', function () { [bp, ph].forEach(function (el) { el.style.removeProperty('--rx'); el.style.removeProperty('--ry'); }); });
    }
  }
  var cv = $('.hero-cv');
  if (cv && !reduce) {
    var cx = cv.getContext('2d'), dots = [], W, H, dpr = Math.min(2, devicePixelRatio || 1), run = true;
    function rs() { W = cv.clientWidth; H = cv.clientHeight; cv.width = W * dpr; cv.height = H * dpr; cx.setTransform(dpr, 0, 0, dpr, 0, 0); var n = Math.min(70, Math.round(W * H / 22000)); dots = []; for (var i = 0; i < n; i++) dots.push({ x: Math.random() * W, y: Math.random() * H, vx: (Math.random() - .5) * .25, vy: (Math.random() - .5) * .25 }); }
    rs(); addEventListener('resize', rs);
    new IntersectionObserver(function (e) { run = e[0].isIntersecting; if (run) requestAnimationFrame(tick); }).observe(cv);
    var last = 0;
    function tick(t) {
      if (!run) return; requestAnimationFrame(tick); if (t - last < 40) return; last = t;
      cx.clearRect(0, 0, W, H);
      for (var i = 0; i < dots.length; i++) { var a = dots[i]; a.x += a.vx; a.y += a.vy; if (a.x < 0 || a.x > W) a.vx *= -1; if (a.y < 0 || a.y > H) a.vy *= -1;
        cx.fillStyle = 'rgba(90,209,255,.55)'; cx.beginPath(); cx.arc(a.x, a.y, 1.4, 0, 6.3); cx.fill();
        for (var j = i + 1; j < dots.length; j++) { var b = dots[j], d = Math.hypot(a.x - b.x, a.y - b.y); if (d < 120) { cx.strokeStyle = 'rgba(90,209,255,' + (.14 * (1 - d / 120)).toFixed(3) + ')'; cx.beginPath(); cx.moveTo(a.x, a.y); cx.lineTo(b.x, b.y); cx.stroke(); } } }
    }
  }

  // ── الأزرار: تموج + مغناطيس خفيف ──
  document.addEventListener('pointerdown', function (e) {
    var b = e.target.closest('.bt'); if (!b || reduce) return;
    var r = b.getBoundingClientRect(), s = Math.max(r.width, r.height), i = document.createElement('i');
    i.className = 'rip'; i.style.cssText = 'width:' + s + 'px;height:' + s + 'px;left:' + (e.clientX - r.left - s / 2) + 'px;top:' + (e.clientY - r.top - s / 2) + 'px';
    b.appendChild(i); setTimeout(function () { i.remove(); }, 650);
  });
  if (!reduce && matchMedia('(pointer:fine)').matches) $$('.bt.big, .hd .bt').forEach(function (b) {
    b.addEventListener('pointermove', function (e) { var r = b.getBoundingClientRect(); b.style.transform = 'translate(' + ((e.clientX - r.left - r.width / 2) * .12).toFixed(1) + 'px,' + ((e.clientY - r.top - r.height / 2) * .18).toFixed(1) + 'px)'; });
    b.addEventListener('pointerleave', function () { b.style.transform = ''; });
  });
  document.addEventListener('click', function (e) { var a = e.target.closest('[data-ev="Contact"]'); if (a) px('Contact'); });

  // ── المراحل التسعة ──
  $$('[data-jr]').forEach(function (jr) {
    var tr = $('.jr-track', jr), cards = $$('.jr-c', jr), rail = $('.jr-rail i', jr), cnt = $('.jr-count b', jr), cur = 0;
    function set(i) { cur = Math.max(0, Math.min(cards.length - 1, i)); cards.forEach(function (c, k) { c.classList.toggle('on', k === cur); }); if (rail) rail.style.setProperty('--p', ((cur + 1) / cards.length).toFixed(3)); if (cnt) cnt.textContent = String(cur + 1).padStart(2, '0'); }
    function op(c) { c.classList.add('open'); $('.jr-b', c).setAttribute('aria-expanded', 'true'); }
    function go(i) { set(i); var c = cards[cur]; op(c); tr.scrollTo({ left: c.offsetLeft - tr.offsetLeft - (RTL ? tr.clientWidth - c.clientWidth : 0), behavior: reduce ? 'auto' : 'smooth' }); }
    cards.forEach(function (c, k) { $('.jr-b', c).addEventListener('click', function () { var o = c.classList.toggle('open'); this.setAttribute('aria-expanded', o); set(k); }); });
    $('[data-jr-prev]', jr).addEventListener('click', function () { go(cur - 1); });
    $('[data-jr-next]', jr).addEventListener('click', function () { go(cur + 1); });
    tr.addEventListener('scroll', function () { var best = 0, bd = 1e9, mid = tr.getBoundingClientRect().left + (RTL ? tr.clientWidth - 40 : 40); cards.forEach(function (c, k) { var d = Math.abs(c.getBoundingClientRect()[RTL ? 'right' : 'left'] - mid); if (d < bd) { bd = d; best = k; } }); set(best); }, { passive: true });
    set(0); if (matchMedia('(min-width:900px)').matches) cards.forEach(op); else if (cards[0]) op(cards[0]);
  });

  // ── قبل / بعد ──
  $$('[data-ba]').forEach(function (b) {
    var r = $('.ba-r', b); function u() { b.style.setProperty('--x', r.value + '%'); }
    r.addEventListener('input', u); u();
    if (!reduce && 'IntersectionObserver' in window) { var seen = false; new IntersectionObserver(function (e) { if (e[0].isIntersecting && !seen) { seen = true; var t0 = null; (function f(t) { if (!t0) t0 = t; var k = Math.min(1, (t - t0) / 1600); r.value = 50 + Math.sin(k * Math.PI * 2) * 30; u(); if (k < 1) requestAnimationFrame(f); else { r.value = 50; u(); } })(performance.now()); } }, { threshold: .5 }).observe(b); }
  });

  // ── الحاسبة ──
  var S = C.sim, simText = '';
  $$('[data-sim]').forEach(function (f) {
    var out = f.closest('.simu').querySelector('.sim-o'), shown = [0, 0];
    function val(n) { var x = f.querySelector('[name="' + n + '"]:checked'); return x ? +x.value : 0; }
    function anim(el, from, to) { var id = (el._a = (el._a || 0) + 1); if (reduce) { el.textContent = fmt(to); return; } var t0 = null; (function s(t) { if (el._a !== id) return; if (t0 === null) t0 = t; var k = Math.max(0, Math.min(1, (t - t0) / 600)); el.textContent = fmt(from + (to - from) * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(s); })(performance.now()); }
    function calc() {
      var ty = S.types[val('type')], ch = S.chairs[val('chairs')], lv = S.levels[val('level')], fi = S.fins[val('fin')];
      var mult = 1 + (ch - 1) * S.next_chair, base = [lv.r[0] * mult * ty.m, lv.r[1] * mult * ty.m], tech = [0, 0], tl = [];
      $$('[name=tech]:checked', f).forEach(function (x) { var t = S.techs[+x.value]; tech[0] += t.r[0]; tech[1] += t.r[1]; tl.push(C.sims.techs[+x.value]); });
      var lo = Math.round((base[0] + tech[0]) / 1000) * 1000, hi = Math.round((base[1] + tech[1]) / 1000) * 1000;
      var loan = lo * (1 - S.apport), r = fi.rate / 1200, n = fi.years * 12, mo = r ? loan * r / (1 - Math.pow(1 + r, -n)) : loan / n;
      var eq = base[0] * .7, fit = base[0] * .3, parts = [eq, tech[0], fit], tot = parts[0] + parts[1] + parts[2];
      anim($('[data-lo]', out), shown[0], lo); anim($('[data-hi]', out), shown[1], hi); shown = [lo, hi];
      $('[data-mo]', out).textContent = fmt(Math.round(mo / 10) * 10); $('[data-ap]', out).textContent = fmt(lo * S.apport);
      var off = 25; $$('.sim-donut circle', out).forEach(function (c, i) { var p = parts[i] / tot * 100; c.style.strokeDasharray = p.toFixed(2) + ' ' + (100 - p).toFixed(2); c.style.strokeDashoffset = off.toFixed(2); off -= p; var b = out.querySelector('[data-sp="' + i + '"]'); if (b) b.textContent = Math.round(p) + '%'; });
      simText = [C.sims.types[val('type')], C.tx.chairs + ': ' + ch + (ch === 4 ? '+' : ''), C.sims.levels[val('level')], tl.join(' + '), fmt(lo) + '–' + fmt(hi) + ' ' + C.tx.mad, C.sims.fins[val('fin')] + ' ≈ ' + fmt(Math.round(mo / 10) * 10) + ' ' + C.tx.per_m].filter(Boolean).join(' · ');
    }
    f.addEventListener('change', calc); calc();
    var go = out.querySelector('[data-sim-go]');
    if (go) go.addEventListener('click', function (e) {
      try { sessionStorage.setItem('lyne_sim', simText); } catch (x) {}
      var lf = document.getElementById('lead'); if (lf) { e.preventDefault(); lf.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' }); showSim(); }
    });
  });
  function showSim() { var t = simText; try { t = t || sessionStorage.getItem('lyne_sim') || ''; } catch (x) {} var p = $('.lf-sim'); if (p && t) { p.hidden = false; $('span', p).textContent = C.lead.simq + ': ' + t; } return t; }

  // ── فورم الدراسة (3 خطوات) ──
  $$('[data-lead]').forEach(function (f) {
    var steps = $$('.lf-s', f), dots = $$('.lead-steps li', f.closest('.leadsec')), i = 0, err = $('.err', f);
    var prev = $('[data-prev]', f), next = $('[data-next]', f), send = $('[data-send]', f);
    function show(k) {
      i = k; steps.forEach(function (s, j) { s.hidden = j !== i; s.classList.toggle('on', j === i); });
      dots.forEach(function (d, j) { d.classList.toggle('on', j === i); d.classList.toggle('done', j < i); });
      prev.hidden = i === 0; next.hidden = i === steps.length - 1; send.hidden = i !== steps.length - 1; err.hidden = true;
      if (i === steps.length - 1) showSim();
    }
    function bad(m) { err.textContent = m; err.hidden = false; return false; }
    function ok() {
      if (i === 0 && !f.querySelector('[name=who]:checked')) return bad(C.lead.e_pick);
      if (i === 1 && !f.querySelector('[name=what]:checked')) return bad(C.lead.e_pick);
      if (i === 2) { if ((f.name.value || '').trim().length < 2) return bad(C.lead.e_name); if ((f.phone.value || '').replace(/\D/g, '').length < 8) return bad(C.lead.e_phone); }
      return true;
    }
    next.addEventListener('click', function () { if (ok()) { show(i + 1); var st = steps[i]; var inp = st.querySelector('input:not([type=radio])'); if (inp && matchMedia('(pointer:fine)').matches) inp.focus(); } });
    prev.addEventListener('click', function () { show(i - 1); });
    f.addEventListener('change', function (e) { err.hidden = true; if (e.target.name === 'who' && i === 0) setTimeout(function () { if (i === 0) show(1); }, 240); });
    f.addEventListener('input', function () { err.hidden = true; });
    f.addEventListener('submit', function (e) {
      e.preventDefault(); if (i !== steps.length - 1) { next.click(); return; } if (!ok()) return;
      send.disabled = true;
      var g = function (n) { var x = f.querySelector('[name="' + n + '"]:checked'); return x ? x.value : ''; };
      var body = { kind: 'lead', lang: L, who: g('who'), what: g('what'), when: g('when'), city: f.city.value, name: f.name.value, phone: f.phone.value, email: f.email.value, note: f.note.value, sim: showSim(), website: f.website.value };
      fetch('/wakala/s/' + C.slug + '/order', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
        .then(function (r) { return r.json(); }).then(function (j) { if (j && j.ok && j.url) { location.href = j.url + '?l=' + L; } else { send.disabled = false; bad((j && j.error) || C.lead.e_net); } })
        .catch(function () { send.disabled = false; bad(C.lead.e_net); });
    });
    show(0);
  });
  // الاختيار من الحاسبة كيتحط فالفورم
  if (location.hash === '#lead') setTimeout(showSim, 300);

  // ── المستشار الذكي ──
  var A = C.ai, panel = $('.aip'), log = panel && $('.aip-log', panel), form = panel && $('.aip-f', panel), hist = [], busy = false, started = false;
  function bub(text, who, html) { var d = document.createElement('div'); d.className = 'bub ' + (who === 'u' ? 'me' : 'bot'); if (html) d.appendChild(html); else d.textContent = String(text).replace(/(\d) (?=\d{3}\b)/g, '$1\u00a0'); log.appendChild(d); log.scrollTop = log.scrollHeight; return d; }
  function chips(list) { var c = $('.aip-chips', panel); c.innerHTML = ''; (list || []).forEach(function (q) { var b = document.createElement('button'); b.type = 'button'; b.className = 'chip'; b.textContent = q; b.addEventListener('click', function () { ask(q); }); c.appendChild(b); }); }
  function open(q) {
    if (!panel) return; panel.hidden = false; $('.fab-ai').hidden = true;
    if (!started) { started = true; bub(A.hello, 'b'); chips(A.chips); }
    if (q) ask(q); else if (matchMedia('(pointer:fine)').matches) form.q.focus();
  }
  function close() { panel.hidden = true; $('.fab-ai').hidden = false; }
  function local(q) {
    var s = q.toLowerCase(), best = null, bs = 0;
    A.kb.forEach(function (k) { var sc = 0; k.k.forEach(function (w) { if (s.indexOf(w.toLowerCase()) >= 0) sc++; }); if (sc > bs) { bs = sc; best = k; } });
    return best ? best.a : A.fallback;
  }
  function leadBox() {
    var w = document.createElement('div'); w.className = 'ai-lead';
    w.innerHTML = '<p></p><input name="n" autocomplete="name"><input name="p" type="tel" inputmode="tel" dir="ltr" autocomplete="tel"><button type="button" class="bt sm"><span></span></button>';
    $('p', w).textContent = A.handoff; $('[name=n]', w).placeholder = C.lead.name; $('[name=p]', w).placeholder = C.lead.phone;
    $('[name=n]', w).setAttribute('aria-label', C.lead.name); $('[name=p]', w).setAttribute('aria-label', C.lead.phone);
    $('button span', w).textContent = A.send;
    $('button', w).addEventListener('click', function () {
      var n = $('[name=n]', w).value.trim(), p = $('[name=p]', w).value.trim(); if (n.length < 2 || p.replace(/\D/g, '').length < 8) { $('[name=p]', w).focus(); return; }
      var summary = hist.filter(function (m) { return m.r === 'u'; }).map(function (m) { return m.t; }).join(' | ').slice(0, 500);
      fetch('/wakala/s/' + C.slug + '/order', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kind: 'lead', lang: L, name: n, phone: p, what: A.name, note: 'المصدر: المستشار الذكي. ' + summary, sim: showSim() }) })
        .then(function (r) { return r.json(); }).then(function (j) { if (j && j.ok) { w.remove(); bub(A.lead_ok, 'b'); px('Lead'); } });
    });
    return w;
  }
  var asked = 0;
  function ask(q) {
    q = String(q || '').trim(); if (!q || busy) return; busy = true; asked++;
    bub(q, 'u'); chips([]);
    var ty = document.createElement('span'); ty.className = 'typing'; ty.innerHTML = '<i></i><i></i><i></i>'; var tb = bub('', 'b', ty);
    fetch('/wakala/s/' + C.slug + '/ai', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ q: q, lang: L, hist: hist.slice(-10) }) })
      .then(function (r) { return r.json(); }).catch(function () { return { mode: 'local' }; })
      .then(function (j) {
        var a = j && j.mode === 'ai' && j.reply ? j.reply : local(q);
        setTimeout(function () {
          tb.remove(); bub(a, 'b'); hist.push({ r: 'u', t: q }, { r: 'b', t: a }); busy = false;
          if (j && j.lead) px('Lead');
          else if ((!j || j.mode !== 'ai') && (asked === 2 || a === A.fallback)) { var b = bub('', 'b', leadBox()); }
          chips(A.chips.filter(function (c) { return hist.every(function (m) { return m.t !== c; }); }).slice(0, 3));
        }, j && j.mode === 'ai' ? 0 : 650);
      });
  }
  if (panel) {
    $$('[data-ai-open]').forEach(function (b) { b.addEventListener('click', function () { open(); }); });
    $$('[data-ai-ask]').forEach(function (b) { b.addEventListener('click', function () { open(b.dataset.aiAsk); }); });
    $('[data-ai-close]', panel).addEventListener('click', close);
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !panel.hidden) close(); });
    form.addEventListener('submit', function (e) { e.preventDefault(); var q = form.q.value; form.q.value = ''; ask(q); });
  }

  // ── البيكسل: ViewContent فالصفحات، Lead مرة وحدة فصفحة الشكر ──
  if (window.WKVC) px('ViewContent', { content_name: WKVC.name, content_ids: [WKVC.id] });
  if (window.WKLEAD) { var k = 'lyne_lead_' + WKLEAD.id, done = false; try { done = !!sessionStorage.getItem(k); sessionStorage.setItem(k, '1'); } catch (e) {} if (!done) px('Lead'); try { sessionStorage.removeItem('lyne_sim'); } catch (e) {} }
})();
