// سيت العيادة: سلايدر قبل/بعد، السنة 3D مع السكرول، الريلز كيخدمو ملي يبانو، والحجز فـ 3 خطوات.
(function () {
  'use strict';
  const $ = (q, el) => (el || document).querySelector(q), $$ = (q, el) => Array.from((el || document).querySelectorAll(q));
  const C = window.WKC || {}, reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ev = (name, data) => { try { if (window.fbq) fbq('track', name, data || {}); } catch (e) {} try { if (window.ttq) ttq.track(name, data || {}); } catch (e) {} };
  document.addEventListener('click', e => { const a = e.target.closest('[data-ev]'); if (a) ev(a.dataset.ev); });

  // 1) قبل/بعد: input range فوق التصويرة (كيخدم بالصبع، بالفأرة وبالكلافيي)
  $$('[data-ba]').forEach(f => {
    const r = $('.ba-r', f), set = v => f.style.setProperty('--p', v + '%');
    r.addEventListener('input', () => set(r.value)); set(r.value);
    // حركة صغيرة مرة وحدة باش الكليان يفهم بلي كيتجر
    if (!reduce) new IntersectionObserver((es, o) => { if (es[0].isIntersecting) { o.disconnect(); let t0 = 0; const go = n => { t0 = t0 || n; const k = Math.min(1, (n - t0) / 1600), v = 50 + Math.sin(k * Math.PI * 2) * 18 * (1 - k); set(v); if (k < 1) requestAnimationFrame(go); else set(r.value); }; setTimeout(() => requestAnimationFrame(go), 500); } }, { threshold: .6 }).observe(f);
  });

  // 2) السنة 3D: كتتحمّل غير ملي يقرب القسم، والسكرول كيبدل الحالة (0..3)
  const sec = $('[data-t3]');
  if (sec) {
    const cv = $('.t3', sec), steps = $$('.cs', sec), dots = $$('.t3-dots li', sec);
    let api = null, cur = -1;
    const show = i => { if (i === cur) return; cur = i; steps.forEach((s, k) => s.classList.toggle('on', k === i)); dots.forEach((d, k) => d.classList.toggle('on', k === i)); };
    const upd = () => {
      const b = sec.getBoundingClientRect(), tot = b.height - innerHeight, f = Math.min(1, Math.max(0, -b.top / Math.max(1, tot)));
      const v = f * steps.length; show(Math.min(steps.length - 1, Math.floor(v)));
      if (api) api.set(Math.min(steps.length - .001, v));
    };
    let tk = false; addEventListener('scroll', () => { if (!tk) { tk = true; requestAnimationFrame(() => { tk = false; upd(); }); } }, { passive: true }); addEventListener('resize', upd); upd();
    new IntersectionObserver((es, o) => {
      if (!es[0].isIntersecting) return; o.disconnect();
      const sc = document.createElement('script'); sc.src = '/static/wakala/clinic3d.js?v=2'; sc.async = true;
      sc.onload = () => { try { api = window.ClinicTooth.mount(cv); upd(); } catch (e) { sec.classList.add('no3d'); } };
      document.head.appendChild(sc);
    }, { rootMargin: '600px 0px' }).observe(sec);
  }

  // 3) الفيديوهات: كيتحمّلو ويخدمو غير ملي يبانو
  const vo = new IntersectionObserver(es => es.forEach(e => { const v = e.target; if (e.isIntersecting) { if (!v.src && v.dataset.src) v.src = v.dataset.src; if (!reduce) v.play().catch(() => {}); } else v.pause(); }), { threshold: .35 });
  $$('video[data-src]').forEach(v => vo.observe(v));

  // 4) الحجز: العلاج → اليوم والساعة → البيانات
  const f = $('[data-bk]');
  if (f) {
    const panes = $$('.bk-p', f), pills = $$('.bk-steps li'), err = $('[data-err]', f), days = $('[data-days]', f), slots = $('[data-slots]', f);
    const AR_D = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'], AR_M = ['يناير', 'فبراير', 'مارس', 'أبريل', 'ماي', 'يونيو', 'يوليوز', 'غشت', 'شتنبر', 'أكتوبر', 'نونبر', 'دجنبر'];
    let step = 0, day = '', slot = '';
    const pad = n => String(n).padStart(2, '0'), iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    const pick = (box, btn) => { $$('[role=radio]', box).forEach(b => b.setAttribute('aria-checked', b === btn ? 'true' : 'false')); };
    const now = new Date();
    for (let i = 1, n = 0; n < 14 && i < 30; i++) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i), off = (C.closed || [0]).includes(d.getDay());
      const b = document.createElement('button'); b.type = 'button'; b.className = 'day'; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', 'false');
      b.dataset.v = iso(d); b.dataset.l = `${AR_D[d.getDay()]} ${d.getDate()} ${AR_M[d.getMonth()]}`; b.disabled = off; b.innerHTML = `<small>${AR_D[d.getDay()]}</small><b>${d.getDate()}</b><small>${AR_M[d.getMonth()]}</small>`;
      b.addEventListener('click', () => { day = b.dataset.v; pick(days, b); }); days.appendChild(b); if (!off) n++;
    }
    (C.slots || []).forEach(t => { const b = document.createElement('button'); b.type = 'button'; b.className = 'slot'; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', 'false'); b.textContent = t; b.dir = 'ltr'; b.addEventListener('click', () => { slot = t; pick(slots, b); }); slots.appendChild(b); });
    const svc = () => { const r = $('input[name=service]:checked', f); return r ? r.value : ''; };
    const svcName = id => ((C.svcs || []).find(x => x.id === id) || {}).name || '';
    const say = m => { err.textContent = m; err.hidden = !m; };
    const go = i => {
      step = i; panes.forEach((p, k) => { p.hidden = k !== i; p.classList.toggle('on', k === i); }); pills.forEach((p, k) => p.classList.toggle('on', k <= i)); say('');
      if (i === 2) { const dd = days.querySelector(`[data-v="${day}"]`); $('[data-sum]', f).textContent = `${svcName(svc())} · ${dd ? dd.dataset.l : day} · الساعة ${slot}`; }
      const fs = panes[i].querySelector('input:not([type=radio]),button,input'); if (fs && i) fs.focus({ preventScroll: true });
    };
    f.addEventListener('click', e => {
      if (e.target.closest('[data-prev]')) return go(Math.max(0, step - 1));
      if (!e.target.closest('[data-next]')) return;
      if (step === 0 && !svc()) return say('اختر العلاج أولًا.');
      if (step === 1 && (!day || !slot)) return say('اختر اليوم والساعة.');
      if (step === 0) ev('ViewContent', { content_name: svcName(svc()) });
      go(step + 1);
    });
    // زر «احجز لهذا العلاج» كيختار العلاج ويمشي للحجز
    document.addEventListener('click', e => { const a = e.target.closest('[data-svc]'); if (!a) return; const r = f.querySelector(`input[name=service][value="${a.dataset.svc}"]`); if (r) { r.checked = true; go(0); } });
    f.addEventListener('submit', async e => {
      e.preventDefault(); if (step !== 2) return;
      const name = f.name.value.trim(), phone = f.phone.value.trim();
      if (name.length < 2) return say('اكتب اسمك الكامل.');
      if (phone.replace(/\D/g, '').length < 8) return say('اكتب رقم هاتف صحيح.');
      const bt = f.querySelector('[type=submit]'); bt.disabled = true; say('');
      try {
        const r = await fetch(`/wakala/s/${C.slug}/order`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kind: 'booking', service: svc(), day, slot, name, phone, note: f.note.value.trim(), website: f.website.value, lang: 'ar' }) });
        const j = await r.json().catch(() => ({}));
        if (!r.ok || !j.ok) throw new Error(j.error || 'تعذّر إرسال الطلب، حاول مرة أخرى.');
        location.href = j.url;
      } catch (x) { say(x.message); bt.disabled = false; }
    });
  }

  // 5) صفحة الشكر: Lead و Schedule غير هنا، مرة وحدة لكل طلب
  if (window.WKBUY) { const k = 'wk-lead-' + WKBUY.id; try { if (!sessionStorage.getItem(k)) { ev('Lead', { content_name: 'booking' }); ev('Schedule'); sessionStorage.setItem(k, '1'); } } catch (e) { ev('Lead'); } }
})();
