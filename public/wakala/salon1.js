/* Glams by Meryama — salon v1 */
(() => {
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const S = window.SAL || {}, reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // 0) الفيديوهات: كتحمّل وكتخدم غير ملي كتبان (mp4، ولا webm للمتصفحات اللي ما كتقراش mp4)
  const mp4ok = !!document.createElement('video').canPlayType('video/mp4; codecs="avc1.4D401E"');
  const vo = new IntersectionObserver(es => es.forEach(e => {
    const v = e.target;
    if (e.isIntersecting) { if (!v.src && v.dataset.src) v.src = (!mp4ok && v.dataset.webm) ? v.dataset.webm : v.dataset.src; const p = v.play(); if (p && p.catch) p.catch(() => {}); }
    else if (!v.paused) v.pause();
  }), { rootMargin: '200px 0px' });
  $$('video[data-src]').forEach(v => vo.observe(v));
  // الهيرو: كيعاود قبل النهاية ديال الريل (بلا الكارطة ديال الاتصال اللي فالأخير)
  $$('video[data-max]').forEach(v => v.addEventListener('timeupdate', () => { if (v.currentTime > Number(v.dataset.max)) v.currentTime = 0; }));

  // 1) الظهور مع السكرول
  const ro = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); ro.unobserve(e.target); } }), { threshold: .15 });
  $$('[data-rv],[data-fan],[data-lcard]').forEach(x => ro.observe(x));

  // 2) مفتوح ولا مسدود دابا (توقيت المغرب)
  const live = $('[data-live]');
  if (live) {
    const now = new Date(new Date().toLocaleString('en-US', { timeZone: 'Africa/Casablanca' }));
    const m = now.getHours() * 60 + now.getMinutes(), [oh, om] = S.open.split(':').map(Number), [ch, cm] = S.close.split(':').map(Number);
    const open = m >= oh * 60 + om && m < ch * 60 + cm;
    live.textContent = open ? `مفتوح الآن حتى ${S.close}` : `مغلق الآن، نفتح على ${S.open}`;
    live.classList.toggle('off', !open);
  }

  // 3) المراية: كتميل مع الفأرة، وفالتليفون كتميل بوحدها
  const mw = $('[data-mirror]'), mi = mw && $('.mirror', mw);
  if (mi && !reduce) {
    let t;
    mw.addEventListener('pointermove', e => {
      if (e.pointerType !== 'mouse') return;
      const r = mw.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
      mi.classList.add('hand'); mi.style.setProperty('--ry', (x * 26).toFixed(2) + 'deg'); mi.style.setProperty('--rx', (-y * 18).toFixed(2) + 'deg');
      clearTimeout(t); t = setTimeout(() => mi.classList.remove('hand'), 1800);
    });
    mw.addEventListener('pointerleave', () => { clearTimeout(t); mi.classList.remove('hand'); });
  }

  // 4) أبواب الخدمات والنوافذ
  let lastFocus = null;
  const openSheet = el => { lastFocus = document.activeElement; el.hidden = false; document.body.style.overflow = 'hidden'; const x = $('.x', el); x && x.focus(); };
  const closeSheet = el => { el.hidden = true; document.body.style.overflow = ''; lastFocus && lastFocus.focus && lastFocus.focus(); };
  $$('[data-cat]').forEach(b => b.addEventListener('click', () => { const el = document.getElementById('cat-' + b.dataset.cat); el && openSheet(el); }));
  $$('.sheet').forEach(el => el.addEventListener('click', e => { if (e.target.closest('[data-close]')) closeSheet(el); }));
  addEventListener('keydown', e => { if (e.key === 'Escape') $$('.sheet').forEach(el => { if (!el.hidden) closeSheet(el); }); });

  // 5) الحجز
  const f = $('[data-bk]'), E = n => f.elements[n];
  const goBook = (svc, style) => {
    if (!f) return;
    $$('.sheet').forEach(el => { if (!el.hidden) closeSheet(el); });
    if (svc) E('svc').value = svc;
    if (style != null) E('look').value = style;
    step(svc ? 1 : 0);
    document.getElementById('book').scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
  };
  $$('[data-pick]').forEach(b => b.addEventListener('click', () => goBook(b.dataset.pick)));
  $$('[data-book]').forEach(a => a.addEventListener('click', e => { if (!f) return; e.preventDefault(); goBook(); }));

  let cur = 0, day = '', time = '';
  const err = f && $('[data-err]', f);
  const say = m => { if (!err) return; err.textContent = m || ''; err.hidden = !m; };
  function step(n) {
    if (!f) return;
    cur = n; say('');
    $$('.bk-s', f).forEach((s, i) => s.classList.toggle('on', i === n));
    $$('.bk-steps li', f).forEach((li, i) => { li.classList.toggle('on', i === n); li.classList.toggle('done', i < n); });
    if (n === 2) {
      const o = E('svc').selectedOptions[0], g = o && o.parentElement && o.parentElement.label;
      $('[data-sum]', f).textContent = `${g ? g + ' · ' : ''}${o ? o.textContent : ''}${E('look').value ? ' · ' + E('look').value : ''} — ${fmtDay(day)} على ${time}`;
    }
  }
  const DN = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
  const MN = ['يناير', 'فبراير', 'مارس', 'أبريل', 'ماي', 'يونيو', 'يوليوز', 'غشت', 'شتنبر', 'أكتوبر', 'نونبر', 'دجنبر'];
  const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const fmtDay = s => { if (!s) return ''; const [y, m, d] = s.split('-').map(Number), x = new Date(y, m - 1, d); return `${DN[x.getDay()]} ${d} ${MN[m - 1]}`; };
  if (f) {
    const ma = new Date(new Date().toLocaleString('en-US', { timeZone: 'Africa/Casablanca' }));
    const nowM = ma.getHours() * 60 + ma.getMinutes();
    const dd = $('[data-days]', f), tt = $('[data-times]', f);
    for (let i = 0; i < 14; i++) {
      const d = new Date(ma.getFullYear(), ma.getMonth(), ma.getDate() + i), v = iso(d);
      const b = document.createElement('button'); b.type = 'button'; b.className = 'day'; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', 'false'); b.dataset.v = v;
      b.innerHTML = `<small>${i === 0 ? 'اليوم' : i === 1 ? 'غدًا' : DN[d.getDay()]}</small><b>${d.getDate()}</b><small>${MN[d.getMonth()]}</small>`;
      dd.appendChild(b);
    }
    const drawTimes = () => {
      tt.innerHTML = '';
      const today = day === iso(ma);
      S.slots.forEach(s => {
        const [h, m] = s.split(':').map(Number); if (today && h * 60 + m < nowM + 60) return;
        const b = document.createElement('button'); b.type = 'button'; b.className = 'tm'; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(s === time)); b.textContent = s; b.dataset.v = s;
        tt.appendChild(b);
      });
      if (!tt.children.length) tt.innerHTML = '<p class="mute">لا توجد ساعات متاحة اليوم، اختاري يومًا آخر.</p>';
    };
    dd.addEventListener('click', e => { const b = e.target.closest('.day'); if (!b) return; day = b.dataset.v; time = ''; $$('.day', dd).forEach(x => x.setAttribute('aria-checked', String(x === b))); drawTimes(); });
    tt.addEventListener('click', e => { const b = e.target.closest('.tm'); if (!b) return; time = b.dataset.v; $$('.tm', tt).forEach(x => x.setAttribute('aria-checked', String(x === b))); });
    // اليوم الأول اللي فيه ساعات
    const first = $$('.day', dd).find(b => { day = b.dataset.v; drawTimes(); return $('.tm', tt); });
    if (first) first.setAttribute('aria-checked', 'true');
    f.addEventListener('click', e => {
      if (e.target.closest('[data-prev]')) step(Math.max(0, cur - 1));
      if (e.target.closest('[data-next]')) {
        if (cur === 0 && !E('svc').value) return say('اختاري الخدمة أولًا');
        if (cur === 1 && (!day || !time)) return say('اختاري اليوم والساعة');
        step(cur + 1);
      }
    });
    f.addEventListener('submit', async e => {
      e.preventDefault();
      if (cur !== 2) { if (cur === 0 && !E('svc').value) return say('اختاري الخدمة أولًا'); if (cur === 1 && (!day || !time)) return say('اختاري اليوم والساعة'); return step(cur + 1); }
      if (E('name').value.trim().length < 2) return say('اكتبي اسمكِ');
      if (E('phone').value.replace(/\D/g, '').length < 8) return say('اكتبي رقم هاتف صحيح');
      const btn = $('[type=submit]', f); btn.disabled = true; say('');
      try {
        const r = await fetch(`/wakala/s/${S.slug}/book`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ svc: E('svc').value, style: E('look').value, day, time, name: E('name').value, phone: E('phone').value, note: E('note').value, website: E('website').value }) });
        const j = await r.json().catch(() => ({}));
        if (j.ok && j.url) { try { window.fbq && fbq('track', 'Lead'); window.ttq && ttq.track('SubmitForm'); } catch {} location.href = j.url; return; }
        say(j.error || 'حدث خطأ، حاولي مرة أخرى');
      } catch { say('حدث خطأ في الاتصال، حاولي مرة أخرى'); }
      btn.disabled = false;
    });
    if (window.SALPRE) { E('svc').value = window.SALPRE; }
  }

  // 6) مختبر الأظافر: الستايل ← الكروت كيتفرقو، ونقرة على كارطة كتجيبها للقدام
  const lab = $('[data-lab]');
  if (lab) {
    let si = 0, auto;
    const tabs = $$('.lt'), stacks = $$('.stack', lab), descs = $$('.lab-d');
    const show = i => {
      si = i;
      tabs.forEach((t, k) => { t.classList.toggle('on', k === i); t.setAttribute('aria-selected', String(k === i)); });
      stacks.forEach((s, k) => s.classList.toggle('on', k === i));
      descs.forEach((s, k) => s.classList.toggle('on', k === i));
      $$('.card', lab).forEach(c => c.classList.remove('front'));
    };
    tabs.forEach((t, k) => t.addEventListener('click', () => { show(k); clearInterval(auto); }));
    lab.addEventListener('click', e => { const c = e.target.closest('.card'); if (!c) return; const on = c.classList.contains('front'); $$('.card', c.parentElement).forEach(x => x.classList.remove('front')); if (!on) c.classList.add('front'); clearInterval(auto); });
    const lb = $('[data-labbook]');
    lb && lb.addEventListener('click', () => { const nm = tabs[si] ? tabs[si].textContent.trim() : ''; const nail = f && $$('option', E('svc')).find(o => o.parentElement.label && o.parentElement.label.includes('الأظافر')); goBook(nail ? nail.value : '', nm); });
    if (!reduce) { const io = new IntersectionObserver(es => { if (es[0].isIntersecting) { clearInterval(auto); auto = setInterval(() => show((si + 1) % tabs.length), 5200); } else clearInterval(auto); }); io.observe(lab); }
  }

  // 7) بطاقة الوفاء كتقلب
  $$('[data-lcard]').forEach(c => c.addEventListener('click', () => c.classList.toggle('flip')));

  // 8) الشريط: كيدوز بلا توقف، اللي فالوسط كيكبر ويرجع، ونقرة كتحبسو وتكبرو
  $$('[data-flow]').forEach(fl => {
    const tr = $('.flow-t', fl); const base = $$('.fi', tr); if (!base.length) return;
    const sp0 = 42;
    let items = [], step_ = 0, W = 0, fw = 0, cw = 0, o = 0, v = sp0, vt = sp0, held = null, hover = false, drag = null, rel, last = performance.now(), on = true;
    const layout = () => {
      fw = base[0].offsetWidth || 240; const gap = innerWidth < 780 ? 16 : 26; step_ = fw + gap; cw = fl.clientWidth;
      items.forEach(x => { if (!base.includes(x.el)) x.el.remove(); });
      const els = base.slice();
      while (els.length * step_ < cw + step_ * 3 || els.length < base.length * 2) base.forEach(b => { const c = b.cloneNode(true); c.setAttribute('aria-hidden', 'true'); tr.appendChild(c); els.push(c); });
      W = els.length * step_; items = els.map((el, k) => ({ el, k, s: 1 }));
      $$('video[data-src]', tr).forEach(x => vo.observe(x));
    };
    layout(); let rz; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(layout, 250); });
    new IntersectionObserver(es => { on = es[0].isIntersecting; }).observe(fl);
    const pause = () => { vt = 0; }, resume = () => { if (!hover && !held && !drag) vt = sp0; };
    const release = () => { clearTimeout(rel); rel = setTimeout(() => { held = null; resume(); }, 2600); };
    fl.addEventListener('pointerover', e => { if (e.pointerType !== 'mouse') return; hover = true; pause(); held = e.target.closest('.fi') || null; });
    fl.addEventListener('pointerleave', e => { if (e.pointerType !== 'mouse') return; hover = false; held = null; resume(); });
    fl.addEventListener('pointerdown', e => { clearTimeout(rel); drag = { x: e.clientX, y: e.clientY, o, moved: false }; held = e.target.closest('.fi'); pause(); });
    addEventListener('pointermove', e => { if (!drag) return; const dx = e.clientX - drag.x; if (!drag.moved && Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(e.clientY - drag.y)) { drag.moved = true; fl.classList.add('drag'); held = null; } if (drag.moved) o = drag.o - dx; });
    addEventListener('pointerup', e => { if (!drag) return; drag = null; fl.classList.remove('drag'); if (e.pointerType !== 'mouse') release(); else if (!hover) resume(); });
    addEventListener('pointercancel', () => { if (drag) { drag = null; fl.classList.remove('drag'); release(); } });
    const tick = n => {
      requestAnimationFrame(tick);
      const dt = Math.min(.05, (n - last) / 1000); last = n;
      if (!on || document.hidden || !W) return;
      v += (vt - v) * .08; if (!reduce) o += v * dt;
      const mid = cw / 2;
      items.forEach(x => {
        const px = ((x.k * step_ - o) % W + W) % W - step_;
        const d = (px + fw / 2 - mid) / step_, isH = held === x.el;
        const target = isH ? 1.28 : 1 + .18 * Math.exp(-d * d * 2.2);
        x.s += (target - x.s) * .12;
        const ry = clamp(d * -14, -34, 34), tz = -Math.min(2.2, Math.abs(d)) * 46 + (isH ? 60 : 0);
        x.el.style.transform = `translate3d(${px.toFixed(1)}px,0,${tz.toFixed(1)}px) rotateY(${ry.toFixed(2)}deg) scale(${x.s.toFixed(3)})`;
        x.el.style.zIndex = String(isH ? 999 : Math.round(200 - Math.abs(d) * 20));
        x.el.classList.toggle('mid', Math.abs(d) < .5 && !held);
        x.el.classList.toggle('on', isH);
      });
    };
    requestAnimationFrame(tick);
  });

  // 9) صفحة الشكر: Purchase مرة وحدة لكل حجز
  if (window.SALBUY) {
    const k = 'salbuy_' + SALBUY.id;
    if (!sessionStorage.getItem(k)) { sessionStorage.setItem(k, '1'); try { window.fbq && fbq('track', 'Purchase', { value: 0, currency: 'MAD' }); window.ttq && ttq.track('CompletePayment', { value: 0, currency: 'MAD' }); } catch {} }
  }
})();
