/* Glams by Meryama — salon v2: الكروت اللي كتقلب، التبويبات، والمسرح 3D (الباقي فـ salon1.js) */
(() => {
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // 1) مشكلتكِ ← الحل: البطاقة كتقلب، و«رجوع» كيرجعها
  $$('[data-flip]').forEach(c => {
    const turn = $('.fl-turn', c), back = $('.fl-back', c);
    const set = on => {
      c.classList.toggle('on', on);
      turn && turn.setAttribute('aria-expanded', String(on));
      if (on) $$('video[data-src]', c).forEach(v => { if (!v.src) { v.src = v.dataset.src; } const p = v.play(); p && p.catch && p.catch(() => {}); });
    };
    turn && turn.addEventListener('click', () => { set(true); setTimeout(() => back && back.focus({ preventScroll: true }), 500); });
    back && back.addEventListener('click', () => { set(false); turn && turn.focus({ preventScroll: true }); });
  });

  // 2) تبويبات الخدمات
  const tabs = $$('.tab'), panels = $$('.panel');
  tabs.forEach((t, i) => t.addEventListener('click', () => {
    tabs.forEach((x, k) => { x.classList.toggle('on', k === i); x.setAttribute('aria-selected', String(k === i)); });
    panels.forEach((p, k) => p.classList.toggle('on', k === i));
    $$('video', panels[i]).forEach(v => { if (!v.src && v.dataset.src) v.src = v.dataset.src; const p = v.play(); p && p.catch && p.catch(() => {}); });
    t.scrollIntoView({ block: 'nearest', inline: 'center', behavior: reduce ? 'auto' : 'smooth' });
  }));
  // ملي كتختار خدمة من رابط ?svc= كيتفتح التبويب ديالها
  if (window.SALPRE) panels.forEach((p, i) => { if ($(`[data-pick="${CSS.escape(window.SALPRE)}"]`, p)) tabs[i] && tabs[i].click(); });

  // 3) المسرح: القوس والبولارويدات كيتحركو مع الفأرة ومع السكرول (بشوية)
  const st = $('[data-stage]');
  if (st && !reduce) {
    const arch = $('.arch-big', st);
    let tx = 0, ty = 0, x = 0, y = 0, sy = 0, raf = 0;
    const loop = () => {
      x += (tx - x) * .06; y += (ty - y) * .06;
      st.style.setProperty('--mx', x.toFixed(3)); st.style.setProperty('--my', (y + sy).toFixed(3));
      arch.style.setProperty('--ry', (x * 14).toFixed(2) + 'deg'); arch.style.setProperty('--rx', (-y * 10).toFixed(2) + 'deg');
      raf = (Math.abs(tx - x) > .001 || Math.abs(ty - y) > .001) ? requestAnimationFrame(loop) : 0;
    };
    const kick = () => { if (!raf) raf = requestAnimationFrame(loop); };
    addEventListener('pointermove', e => { if (e.pointerType !== 'mouse') return; tx = e.clientX / innerWidth - .5; ty = e.clientY / innerHeight - .5; kick(); }, { passive: true });
    addEventListener('scroll', () => { const r = st.getBoundingClientRect(); sy = Math.max(-1, Math.min(1, (r.top + r.height / 2 - innerHeight / 2) / innerHeight)) * .6; kick(); }, { passive: true });
    // فالتليفون: ميلان خفيف بوحدو
    if (matchMedia('(hover: none)').matches) { let t0 = performance.now(); const idle = n => { const k = (n - t0) / 1000; tx = Math.sin(k * .5) * .35; ty = Math.cos(k * .4) * .2; kick(); if (st.isConnected) setTimeout(() => requestAnimationFrame(idle), 60); }; requestAnimationFrame(idle); }
  }
})();
