// النسخة 2: فلترة الفئات، والفيديوهات اللي كتخدم غير ملي كتبان فالشاشة.
(function () {
  'use strict';
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const calm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const d = window.WK;

  // الفئات
  const grid = document.querySelector('[data-grid]'), note = document.querySelector('[data-catnote]');
  const cats = {}; (window.WKCATS || []).forEach(c => { cats[c.id] = c.short; });
  function show(id, push) {
    if (!grid) return;
    $$('[data-tab]').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === id ? 'true' : 'false'));
    let i = 0;
    $$('.pc', grid).forEach(c => { const on = id === 'all' || c.dataset.cat === id; c.hidden = !on; if (on) c.style.setProperty('--i', i++ % 12); });
    if (note) note.textContent = id === 'all' ? '' : (cats[id] || '');
    grid.classList.remove('anim'); void grid.offsetWidth; if (!calm) grid.classList.add('anim');
    if (push) { const u = new URL(location.href); if (id === 'all') u.searchParams.delete('c'); else u.searchParams.set('c', id); history.replaceState(null, '', u.pathname + u.search + '#shop'); }
  }
  $$('[data-tab]').forEach(b => b.addEventListener('click', () => show(b.dataset.tab, true)));
  if (grid && grid.dataset.cur) show(grid.dataset.cur, false);

  // الفيديوهات: كتتحمّل وتخدم ملي تبان، وكتوقف ملي تخرج
  const vids = $$('video[data-src]'), hero = document.querySelector('video.hv');
  if (calm && hero) { hero.removeAttribute('autoplay'); hero.pause(); }
  if (!calm && 'IntersectionObserver' in window) {
    const io = new IntersectionObserver(es => es.forEach(e => {
      const v = e.target;
      if (e.isIntersecting) { if (!v.src) v.src = v.dataset.src; const p = v.play(); if (p && p.catch) p.catch(() => {}); }
      else if (!v.paused) v.pause();
    }), { rootMargin: '120px 0px', threshold: 0.15 });
    vids.forEach(v => io.observe(v));
  }
})();
