// الحركة ديال الواجهة العامة: ظهور، أرقام، كتابة، كلمة كتبدل، قصة بالسكرول، ديمو.
(function () {
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // الشريط العلوي يولي أبيض مع السكرول
  const nav = $('[data-nav]');
  const onScroll = () => nav && nav.classList.toggle('solid', scrollY > 40);
  addEventListener('scroll', onScroll, { passive: true }); onScroll();

  // ظهور العناصر + الأرقام
  const count = el => {
    if (el.dataset.done) return; el.dataset.done = 1;
    const to = Number(el.dataset.count) || 0; if (reduce || !to) { el.textContent = to; return; }
    const t0 = performance.now(), d = 1400;
    const step = t => { const p = Math.min(1, (t - t0) / d), e = 1 - Math.pow(1 - p, 3); el.textContent = Math.round(to * e).toLocaleString('en').replace(/,/g, ' '); if (p < 1) requestAnimationFrame(step); };
    el.textContent = 0; requestAnimationFrame(step);
  };
  const io = new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting) return;
    e.target.classList.add('in'); $$('[data-count]', e.target).forEach(count);
    if (e.target.matches('[data-count]')) count(e.target);
    io.unobserve(e.target);
  }), { threshold: .18, rootMargin: '0px 0px -6% 0px' });
  $$('.rv, .ai-card-m, .ai-step-m, [data-count]').forEach(el => io.observe(el));

  // الكلمة اللي كتبدل فالعنوان
  $$('[data-rot-words]').forEach(box => {
    let words; try { words = JSON.parse(box.dataset.rotWords); } catch { return; }
    if (!words.length || reduce) return; let i = 0;
    setInterval(() => { i = (i + 1) % words.length; box.innerHTML = `<span class="w">${words[i]}</span>`; }, 2400);
  });

  // الكتابة حرف بحرف
  const typeLoop = el => {
    const full = el.dataset.type || el.textContent; if (reduce) return;
    let i = 0, back = false; el.classList.add('typing');
    const tick = () => {
      if (!back) { i++; el.textContent = full.slice(0, i); if (i >= full.length) { back = true; return setTimeout(tick, 2600); } }
      else { i -= 2; el.textContent = full.slice(0, Math.max(0, i)); if (i <= 0) { back = false; return setTimeout(tick, 500); } }
      setTimeout(tick, back ? 18 : 48);
    };
    el.textContent = ''; setTimeout(tick, 700);
  };
  $$('[data-type]').forEach(typeLoop);

  // اللغات فالمزايا
  $$('[data-rot]').forEach(box => { const it = $$('.mk-lg', box); if (it.length < 2 || reduce) return; let i = 0; setInterval(() => { it[i].classList.remove('on'); i = (i + 1) % it.length; it[i].classList.add('on'); }, 2200); });

  // القصة: الخطوة اللي فالوسط هي اللي كتبان
  const story = $('[data-story]');
  if (story) {
    const steps = $$('.ai-step', story), vis = $$('.ai-sv', story), clock = $('[data-clock]', story);
    let cur = -1;
    const set = i => {
      if (i === cur) return; cur = i;
      steps.forEach((s, k) => s.classList.toggle('on', k === i));
      vis.forEach((v, k) => { v.classList.toggle('on', k === i); if (k === i) { const c = $('[data-chat]', v); if (c) { c.classList.remove('play'); void c.offsetWidth; c.classList.add('play'); } $$('[data-count]', v).forEach(el => { delete el.dataset.done; count(el); }); } });
      if (clock) { clock.style.opacity = 0; setTimeout(() => { clock.textContent = steps[i].dataset.t; clock.style.opacity = 1; }, 180); }
    };
    const sio = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) set(Number(e.target.dataset.i)); }), { rootMargin: '-45% 0px -45% 0px' });
    steps.forEach(s => sio.observe(s));
  }

  // الديمو: الخطوات كيتبدلو بوحدهم ولا بالضغط
  $$('[data-dsteps]').forEach(list => {
    const sec = list.closest('section'), panes = $$('.ai-ds', sec), items = $$('li', list);
    let i = 0, timer;
    const go = k => {
      i = k; items.forEach((li, n) => li.classList.toggle('on', n === k)); panes.forEach((p, n) => p.classList.toggle('on', n === k));
      const c = $('[data-chat]', panes[k]); if (c) { c.classList.remove('play'); void c.offsetWidth; c.classList.add('play'); }
      panes[k] && panes[k].querySelectorAll('.mk-chip,.mk-new,.mk-ads span').forEach(el => { el.style.animation = 'none'; void el.offsetWidth; el.style.animation = ''; });
    };
    const auto = () => { clearInterval(timer); if (!reduce) timer = setInterval(() => go((i + 1) % items.length), 3200); };
    items.forEach((li, k) => li.addEventListener('click', () => { go(k); auto(); }));
    const dio = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { go(0); auto(); } else clearInterval(timer); }), { threshold: .3 });
    dio.observe(sec);
  });

  // الفيديوهات: كتخدم غير ملي كتبان
  $$('video.ai-vid').forEach(v => { const vio = new IntersectionObserver(es => es.forEach(e => e.isIntersecting ? v.play().catch(() => {}) : v.pause()), { threshold: .1 }); vio.observe(v); });
})();
