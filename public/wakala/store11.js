// النسخة 11 (آيت بوولي، نسخة 2): الحركة ديال الصفحة والفيديو ديال الخلفية. السلة والطلب فـ store.js.
(function () {
  'use strict';
  const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const W = window.WK || {};

  // الظهور مع السكرول
  const io = 'IntersectionObserver' in window ? new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px' }) : null;
  $$('[data-rv]').forEach(el => io ? io.observe(el) : el.classList.add('in'));

  // الفيديوهات: كتخدم غير ملي كتبان، وwebm إلا المتصفح ما كيقراش mp4
  const probe = document.createElement('video');
  const h264 = !!(probe.canPlayType && probe.canPlayType('video/mp4; codecs="avc1.42E01E"'));
  const vio = 'IntersectionObserver' in window ? new IntersectionObserver(es => es.forEach(e => {
    const v = e.target;
    if (e.isIntersecting) {
      if (!v.src) v.src = (!h264 && v.dataset.webm) ? v.dataset.webm : v.dataset.src;
      if (!RM) { const p = v.play(); if (p && p.catch) p.catch(() => {}); }
    } else if (v.src) v.pause();
  }), { rootMargin: '120px' }) : null;
  $$('video[data-src]').forEach(v => vio ? vio.observe(v) : (v.src = v.dataset.src));

  // اللغات
  const lang = $('[data-lang]');
  if (lang) {
    const b = $('.lang-b', lang);
    b.addEventListener('click', e => { e.stopPropagation(); const o = lang.classList.toggle('open'); b.setAttribute('aria-expanded', o); });
    document.addEventListener('click', e => { if (!lang.contains(e.target)) { lang.classList.remove('open'); b.setAttribute('aria-expanded', 'false'); } });
  }

  // الباب: المنتوجات كيدورو
  const pt = $('[data-portal]');
  if (pt) {
    const its = $$('.pt-it', pt), caps = $$('.pt-cap', pt), dots = $$('[data-pt-go]', pt), n = its.length;
    let i = 0, timer = null;
    const show = k => {
      i = (k + n) % n;
      its.forEach((el, j) => { const d = (j - i + n) % n; el.className = 'pt-it ' + (d === 0 ? 'c' : d === 1 ? (document.dir === 'rtl' ? 'l' : 'r') : d === n - 1 ? (document.dir === 'rtl' ? 'r' : 'l') : 'h'); });
      caps.forEach((c, j) => c.classList.toggle('on', j === i));
      dots.forEach((d, j) => j === i ? d.setAttribute('aria-current', 'true') : d.removeAttribute('aria-current'));
    };
    const play = () => { clearInterval(timer); if (!RM && n > 1) timer = setInterval(() => show(i + 1), 3600); };
    show(0); play();
    dots.forEach(d => d.addEventListener('click', () => { show(Number(d.dataset.ptGo)); play(); }));
    its.forEach((el, j) => el.addEventListener('click', e => { if (j !== i) { e.preventDefault(); show(j); play(); } }));
    let x0 = null;
    pt.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; }, { passive: true });
    pt.addEventListener('touchend', e => { if (x0 == null) return; const dx = e.changedTouches[0].clientX - x0; if (Math.abs(dx) > 40) { show(i + ((dx < 0) !== (document.dir === 'rtl') ? 1 : -1)); play(); } x0 = null; });
  }

  // الشريط ديال المنتوجات: ما كيوقفش، اللي فالوسط كيكبر، كيوقف ملي تلمسو
  $$('[data-flow]').forEach(fl => {
    const tr = $('.flow-t', fl); if (!tr) return;
    const items = Array.from(tr.children);
    if (items.length < 2) return;
    while (tr.scrollWidth < fl.clientWidth * 2.2) items.forEach(n => tr.appendChild(n.cloneNode(true)));
    const half = () => tr.scrollWidth / 2;
    Array.from(tr.children).forEach(n => tr.appendChild(n.cloneNode(true)));
    let x = 0, last = 0, paused = false, drag = null;
    const sign = document.dir === 'rtl' ? 1 : -1, speed = 32;
    const all = () => Array.from(tr.children);
    const mid = () => { const r = fl.getBoundingClientRect(), c = r.left + r.width / 2; let best = null, bd = 1e9; all().forEach(el => { const b = el.getBoundingClientRect(), d = Math.abs(b.left + b.width / 2 - c); if (d < bd) { bd = d; best = el; } }); all().forEach(el => el.classList.toggle('mid', el === best)); };
    const step = ts => {
      const dt = last ? Math.min(64, ts - last) : 16; last = ts;
      if (!paused && !drag && !RM) x += sign * speed * dt / 1000;
      const h = half(); if (x <= -h) x += h; if (x >= h) x -= h; if (sign > 0 && x < 0) x += h;
      tr.style.transform = `translate3d(${x}px,0,0)`;
      mid();
      requestAnimationFrame(step);
    };
    if (sign > 0) x = 0;
    requestAnimationFrame(step);
    fl.addEventListener('mouseenter', () => { paused = true; });
    fl.addEventListener('mouseleave', () => { paused = false; });
    fl.addEventListener('touchstart', e => { paused = true; drag = { x: e.touches[0].clientX, o: x }; }, { passive: true });
    fl.addEventListener('touchmove', e => { if (drag) x = drag.o + (e.touches[0].clientX - drag.x); }, { passive: true });
    fl.addEventListener('touchend', () => { drag = null; setTimeout(() => { paused = false; }, 1600); });
  });

  // تبويبات المتجر
  const grid = $('[data-grid]');
  if (grid) {
    const tabs = $$('[data-tab]');
    const apply = c => { tabs.forEach(b => b.setAttribute('aria-selected', b.dataset.tab === c ? 'true' : 'false')); $$('.pc', grid).forEach(p => p.classList.toggle('hide', !!c && p.dataset.cat !== c)); };
    tabs.forEach(b => b.addEventListener('click', () => apply(b.dataset.tab)));
    apply(grid.dataset.cur || '');
  }
  // حسب الحاجة
  const nts = $$('[data-need]');
  nts.forEach(b => b.addEventListener('click', () => { nts.forEach(x => x.setAttribute('aria-selected', x === b ? 'true' : 'false')); $$('[data-pane]').forEach(p => p.classList.toggle('on', p.dataset.pane === b.dataset.need)); }));

  // الجاليري ديال صفحة المنتوج
  const gal = $('[data-gal]');
  if (gal) {
    const fr = $$('.gal-f', gal), th = $$('[data-g]', gal);
    th.forEach(b => b.addEventListener('click', () => { const k = Number(b.dataset.g); fr.forEach((f, j) => f.classList.toggle('on', j === k)); th.forEach(x => x.setAttribute('aria-selected', x === b ? 'true' : 'false')); }));
  }

  // أزرار الأحجام ديال العسل: علامة صغيرة ملي تزاد
  document.addEventListener('click', e => { const c = e.target.closest('.chip[data-add]'); if (c) { c.classList.add('done'); setTimeout(() => c.classList.remove('done'), 1300); } });

  // التوصيل: المغرب (30 درهم) ولا خارج المغرب (الثمن من بعد عبر واتساب)
  const cod = $('[data-cod]');
  if (cod && cod.dest) {
    const cty = $('.cty', cod), note = $('[data-codnote]', cod), u = W.ui || {};
    const set = () => {
      const ab = cod.querySelector('[name=dest]:checked').value === 'abroad';
      cty.hidden = !ab; cty.querySelector('input').required = ab;
      W.fee = ab ? 0 : W.feeMa; W.feeNote = ab ? W.abroadNote : '';
      if (note) note.textContent = ab ? W.abroadNote : u.cod;
      if (W.repaint) W.repaint();
    };
    $$('[name=dest]', cod).forEach(r => r.addEventListener('change', set));
    cod.addEventListener('submit', e => {
      const ab = cod.querySelector('[name=dest]:checked').value === 'abroad';
      if (ab && !cod.country.value.trim()) { e.preventDefault(); e.stopImmediatePropagation(); const er = $('[data-err]', cod); er.textContent = u.country; er.hidden = false; cod.country.focus(); }
    }, true);
  }

  // الفيديو ديال الخلفية: كل قسم عندو مشهد (data-bg)، كيتبدل بشوية ملي كتوصل للقسم
  const bgv = $('[data-bgv]');
  if (bgv) {
    const sc = {}; $$('.bgv-s', bgv).forEach(el => { sc[el.dataset.k] = el; });
    const mob = matchMedia('(max-width:760px)').matches;
    const cn = navigator.connection || {};
    const lite = RM || cn.saveData || /(^|-)2g$/.test(cn.effectiveType || '');
    let cur = null, tmo = null;
    const load = el => {
      if (!el || el.dataset.ready) return;
      el.dataset.ready = '1';
      const v = $('video', el), p = mob ? v.dataset.posterM : v.dataset.poster;
      if (p) el.style.backgroundImage = `url("${p}")`;
      if (!lite) { const wb = !h264 && v.dataset.webm; v.src = wb ? ((mob ? v.dataset.webmM : v.dataset.webm) || v.dataset.webm) : ((mob ? v.dataset.srcM : v.dataset.src) || v.dataset.src); v.load(); }
    };
    const on = k => {
      const el = sc[k]; if (!el || k === cur) return;
      load(el);
      Object.values(sc).forEach(x => x.classList.toggle('on', x === el));
      const v = $('video', el);
      if (!lite && v.src) { const pr = v.play(); if (pr && pr.catch) pr.catch(() => {}); }
      clearTimeout(tmo);
      tmo = setTimeout(() => Object.values(sc).forEach(x => { if (x !== el) { const o = $('video', x); if (o && !o.paused) o.pause(); } }), 1800);
      cur = k;
    };
    const parts = $$('[data-bg]');
    const first = parts[0] ? parts[0].dataset.bg : Object.keys(sc)[0];
    on(sc[first] ? first : Object.keys(sc)[0]);
    if ('IntersectionObserver' in window) {
      const bio = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) on(e.target.dataset.bg); }), { rootMargin: '-48% 0px -48% 0px' });
      parts.forEach(p => bio.observe(p));
    }
    // المشهد الجاي كيتحمّل من قبل باش ما يبانش فراغ
    if (!lite) setTimeout(() => { const ks = [...new Set(parts.map(p => p.dataset.bg))]; ks.slice(0, 3).forEach(k => load(sc[k])); }, 2500);
    document.addEventListener('visibilitychange', () => { const el = sc[cur]; const v = el && $('video', el); if (!v || lite) return; if (document.hidden) v.pause(); else { const pr = v.play(); if (pr && pr.catch) pr.catch(() => {}); } });
  }
})();
