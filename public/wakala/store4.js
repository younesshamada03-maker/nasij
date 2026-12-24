// ستورات الوكالة، النسخة 4: الحركة. الصندوق 3D، الكتبة والكادرات، الشرائط المتحركة، الفئات، الصور ديال المنتوج.
(function () {
  'use strict';
  const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches, fine = matchMedia('(pointer: fine)').matches;

  // الظهور ملي كيبان العنصر
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px', threshold: .12 });
  $$('[data-rv],.split:not(.in)').forEach(el => io.observe(el));

  // الأرقام كيحسبو
  $$('[data-num]').forEach(el => {
    const t = Number(el.dataset.num); if (!t || reduce) return;
    const o = new IntersectionObserver(es => { if (!es[0].isIntersecting) return; o.disconnect(); const t0 = performance.now();
      (function f(n) { const k = Math.min(1, (n - t0) / 1400); el.textContent = Math.round(t * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(f); })(t0); });
    o.observe(el);
  });

  // الفيديوهات: كيتحملو وكيخدمو غير ملي كيبانو
  const vo = new IntersectionObserver(es => es.forEach(e => { const v = e.target;
    if (e.isIntersecting) { if (v.dataset.src && !v.src) v.src = v.dataset.src; const p = v.play(); if (p && p.catch) p.catch(() => {}); } else v.pause(); }), { rootMargin: '120px' });
  $$('video').forEach(v => vo.observe(v));

  // الهيدر والشريط ديال التقدم
  const hd = $('.hd'), pr = $('.prog');
  const onScroll = () => { const y = scrollY, h = document.documentElement.scrollHeight - innerHeight;
    if (hd) hd.classList.toggle('solid', y > 20); if (pr) pr.style.setProperty('--p', h > 0 ? (y / h).toFixed(4) : 0); };
  addEventListener('scroll', onScroll, { passive: true }); onScroll();

  // الصندوق ديال العرعار: كيتحل بوحدو، وكيدور مع الماوس ولا التليفون
  const sc = $('[data-scene]');
  if (sc) {
    const bx = $('.bx', sc);
    let t; const cycle = () => { sc.classList.add('open'); t = setTimeout(() => { sc.classList.remove('open'); t = setTimeout(cycle, 1600); }, 4800); };
    if (reduce) sc.classList.add('open'); else setTimeout(cycle, 900);
    const look = (x, y) => { sc.classList.add('ctl'); bx.style.setProperty('--ry', (-26 + x * 34).toFixed(1) + 'deg'); bx.style.setProperty('--rx', (-14 - y * 12).toFixed(1) + 'deg'); };
    if (fine && !reduce) {
      sc.addEventListener('pointermove', e => { const r = sc.getBoundingClientRect(); look((e.clientX - r.left) / r.width - .5, (e.clientY - r.top) / r.height - .5); });
      sc.addEventListener('pointerleave', () => { sc.classList.remove('ctl'); bx.style.removeProperty('--ry'); bx.style.removeProperty('--rx'); });
      sc.addEventListener('pointerenter', () => { clearTimeout(t); sc.classList.add('open'); });
    } else if (!reduce && window.DeviceOrientationEvent) {
      addEventListener('deviceorientation', e => { if (e.gamma == null) return; look(Math.max(-1, Math.min(1, e.gamma / 35)) / 2, Math.max(-1, Math.min(1, (e.beta - 45) / 40)) / 2); }, { passive: true });
    }
  }

  // الكارطات والكادرات كيتميلو مع الماوس
  if (fine && !reduce) $$('[data-tilt]').forEach(el => {
    el.addEventListener('pointermove', e => { const r = el.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
      el.style.setProperty('--ry', (x * 8).toFixed(2) + 'deg'); el.style.setProperty('--rx', (-y * 8).toFixed(2) + 'deg');
      el.style.setProperty('--mx', ((x + .5) * 100).toFixed(1) + '%'); el.style.setProperty('--my', ((y + .5) * 100).toFixed(1) + '%'); });
    el.addEventListener('pointerleave', () => { el.style.setProperty('--ry', '0deg'); el.style.setProperty('--rx', '0deg'); });
  });
  // البوطونات المغناطيسية
  if (fine && !reduce) $$('.mag').forEach(b => {
    b.addEventListener('pointermove', e => { const r = b.getBoundingClientRect(); b.style.transform = `translate(${((e.clientX - r.left) / r.width - .5) * 10}px,${((e.clientY - r.top) / r.height - .5) * 8}px)`; });
    b.addEventListener('pointerleave', () => { b.style.transform = ''; });
  });

  // الشرائط المتحركة: كيوقفو ملي كتحط صبعك، وكيرجعو يدورو من بعد شوية
  // نعمرو كل شريط حتى يغطي العرض كامل، باش ما يبانش فراغ، ونخليو السرعة ثابتة
  const fill = () => $$('[data-mq]').forEach(m => {
    const t = $('.strip-t', m); if (!t) return;
    const gs = $$('.strip-g', t); if (gs.length < 2) return;
    if (!m._base) m._base = [...gs[0].children].map(n => n.cloneNode(true));
    const need = Math.max(innerWidth, 900) * 1.15;
    let guard = 0;
    while (gs[0].scrollWidth < need && guard++ < 12) gs.forEach(g => m._base.forEach(n => g.appendChild(n.cloneNode(true))));
    $$('video', m).forEach(v => vo.observe(v));
    gs[1].querySelectorAll('a,button').forEach(n => n.setAttribute('tabindex', '-1'));
    const sp = m.classList.contains('rv-strip') ? 38 : m.classList.contains('reel-strip') ? 42 : 46;
    t.style.animationDuration = Math.max(18, gs[0].scrollWidth / sp) + 's';
  });
  fill(); addEventListener('load', fill); let rz; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(fill, 300); });
  $$('[data-mq]').forEach(m => {
    let tm;
    m.addEventListener('touchstart', () => { clearTimeout(tm); m.classList.add('hold'); }, { passive: true });
    m.addEventListener('touchend', () => { clearTimeout(tm); tm = setTimeout(() => m.classList.remove('hold'), 2600); }, { passive: true });
  });

  // الفئات: الزر كيتزلق، والمنتوجات كيتفلترو بلا ما الصفحة تتحمل
  const tabs = $('.tabs'), grid = $('[data-grid]');
  if (tabs && grid) {
    const ind = $('.tab-ind', tabs), note = $('[data-catnote]');
    const place = b => { if (!ind || !b) return; ind.style.left = b.offsetLeft + 'px'; ind.style.width = b.offsetWidth + 'px'; };
    const pick = (id, push) => {
      $$('button', tabs).forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === id)));
      const cur = $(`button[data-tab="${id}"]`, tabs); place(cur);
      let i = 0; $$('.pc', grid).forEach(c => { const on = !id || c.dataset.cat === id; c.hidden = !on; if (on) { c.style.setProperty('--i', i++ % 12); c.style.animation = 'none'; void c.offsetWidth; c.style.animation = ''; } });
      if (note) note.textContent = (cur && cur.dataset.note) || '';
      if (push) { const u = new URL(location.href); if (id) u.searchParams.set('c', id); else u.searchParams.delete('c'); history.replaceState(null, '', u); }
    };
    $$('button', tabs).forEach(b => b.addEventListener('click', () => pick(b.dataset.tab, true)));
    const notes = window.WKNOTES || {};
    $$('button', tabs).forEach(b => { b.dataset.note = notes[b.dataset.tab] || ''; });
    pick(grid.dataset.cur || '', false);
    addEventListener('resize', () => place($('button[aria-selected=true]', tabs)));
    document.fonts && document.fonts.ready.then(() => place($('button[aria-selected=true]', tabs)));
  }

  // الصور ديال المنتوج
  const gal = $('[data-gal]');
  if (gal) {
    const fs = $$('.gal-f', gal), ths = $$('[data-g]', gal); let cur = 0, auto;
    const show = i => { cur = (i + fs.length) % fs.length; fs.forEach((f, k) => f.classList.toggle('on', k === cur)); ths.forEach((b, k) => b.setAttribute('aria-selected', String(k === cur))); };
    ths.forEach(b => b.addEventListener('click', () => { clearInterval(auto); show(Number(b.dataset.g)); }));
    let x0 = null; const main = $('.gal-main', gal);
    main.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; }, { passive: true });
    main.addEventListener('touchend', e => { if (x0 == null) return; const dx = e.changedTouches[0].clientX - x0; if (Math.abs(dx) > 40) { clearInterval(auto); show(cur + (dx > 0 ? 1 : -1)); } x0 = null; }, { passive: true });
    if (fs.length > 1 && !reduce) auto = setInterval(() => show(cur + 1), 4200);
  }

  // السلة كتقفز ملي كتزيد منتوج
  document.addEventListener('click', e => { if (e.target.closest('[data-add],[data-addform]')) { const c = $('.cartbtn'); if (c) { c.classList.remove('bump'); void c.offsetWidth; c.classList.add('bump'); } } });
})();
