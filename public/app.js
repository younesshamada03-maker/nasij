'use strict';
(function () {
  const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const split = v => String(v || '').split(/[,،;\n]+/).map(x => x.trim()).filter(Boolean);

  // تأكيد قبل التنفيذ
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-confirm]');
    if (b && !confirm(b.getAttribute('data-confirm'))) { e.preventDefault(); e.stopPropagation(); }
  }, true);

  // نسخ
  document.addEventListener('click', async e => {
    const b = e.target.closest('[data-copy]'); if (!b) return;
    const t = b.getAttribute('data-copy');
    try { await navigator.clipboard.writeText(t); } catch { const i = document.createElement('textarea'); i.value = t; document.body.appendChild(i); i.select(); document.execCommand('copy'); i.remove(); }
    const old = b.textContent; b.textContent = 'تم النسخ ✓'; setTimeout(() => { b.textContent = old; }, 1500);
  });

  // تحديد الكل
  document.addEventListener('change', e => {
    const all = e.target.closest('[data-check-all]'); if (!all) return;
    $$(`[data-group="${all.getAttribute('data-check-all')}"]`).forEach(c => { c.checked = all.checked; });
  });

  // توليد جدول المقاسات والألوان
  const gen = $('[data-gen-variants]');
  if (gen) gen.addEventListener('click', () => {
    const sizes = split($('#vsizes').value), colors = split($('#vcolors').value);
    const S = sizes.length ? sizes : [''], C = colors.length ? colors : [''];
    const rows = [];
    for (const c of C) for (const s of S) rows.push(`<tr><td data-l="المقاس">${esc(s || '—')}<input type="hidden" name="v_size" value="${esc(s)}"></td><td data-l="اللون">${esc(c || '—')}<input type="hidden" name="v_color" value="${esc(c)}"></td><td data-l="الكمية"><input type="number" name="v_stock" min="0" value="0" class="w80" required></td></tr>`);
    $('#vgrid').innerHTML = `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>المقاس</th><th>اللون</th><th>الكمية المتوفرة</th></tr></thead><tbody>${rows.join('')}</tbody></table></div>
      <label class="check"><input type="number" class="w80" data-fill min="0" placeholder="الكمية"> <button type="button" class="btn ghost sm" data-fill-btn>نفس الكمية للكل</button></label>`;
  });
  document.addEventListener('click', e => {
    if (!e.target.closest('[data-fill-btn]')) return;
    const v = $('[data-fill]').value; if (v === '') return;
    $$('#vgrid input[name="v_stock"]').forEach(i => { i.value = v; });
  });

  // إضافة منتج آخر للطلبية
  const add = $('[data-add-item]');
  if (add) add.addEventListener('click', () => {
    const box = $('[data-items]'), first = $('.item', box);
    const c = first.cloneNode(true);
    $$('select,input', c).forEach(x => { if (x.tagName === 'SELECT') x.selectedIndex = 0; else x.value = 1; x.required = false; });
    const rm = document.createElement('button'); rm.type = 'button'; rm.className = 'btn ghost sm danger'; rm.textContent = 'حذف'; rm.onclick = () => c.remove();
    c.appendChild(rm); box.appendChild(c);
  });

  // حاسبة الربح
  $$('.calc[data-cost]').forEach(box => {
    const cost = Number(box.getAttribute('data-cost')) || 0;
    const price = $('[data-calc-price]', box), city = $('[data-calc-city]', box), out = $('[data-calc-out]', box);
    const run = () => {
      const p = Number(price.value) || 0, fee = Number(city && city.value) || 0;
      if (!p) { out.textContent = '—'; return; }
      const r = Math.round((p - cost - fee) * 100) / 100;
      out.textContent = r.toLocaleString('ar-MA') + ' درهم';
      out.className = r < 0 ? 'neg' : 'pos';
    };
    price.addEventListener('input', run); if (city) city.addEventListener('change', run); run();
  });

  // ── الصفحة الرئيسية ──
  const lpNav = $('[data-lp-nav]');
  if (lpNav) {
    const onS = () => lpNav.classList.toggle('scrolled', window.scrollY > 30);
    window.addEventListener('scroll', onS, { passive: true }); onS();
    $$('.lp-links a').forEach(a => a.addEventListener('click', () => { const t = $('#lpnav'); if (t) t.checked = false; }));
  }
  const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  // الكلمات المتغيرة
  $$('[data-rot]').forEach(el => {
    const words = el.getAttribute('data-rot').split('|'); let i = 0;
    if (reduce || words.length < 2) return;
    setInterval(() => {
      el.classList.add('out');
      setTimeout(() => { i = (i + 1) % words.length; el.textContent = words[i]; el.classList.remove('out'); }, 350);
    }, 2400);
  });
  // الخطوات
  $$('[data-steps]').forEach(box => {
    const st = $$('.lp-step', box), mi = $$('.lp-mini', box), dots = $$('[data-go]', box); let i = 0, timer;
    const go = n => {
      i = (n + st.length) % st.length;
      st.forEach((e, k) => e.classList.toggle('on', k === i)); mi.forEach((e, k) => e.classList.toggle('on', k === i)); dots.forEach((e, k) => e.classList.toggle('on', k === i));
    };
    const auto = () => { clearInterval(timer); if (!reduce) timer = setInterval(() => go(i + 1), 6000); };
    $('[data-next]', box).addEventListener('click', () => { go(i + 1); auto(); });
    $('[data-prev]', box).addEventListener('click', () => { go(i - 1); auto(); });
    dots.forEach(d => d.addEventListener('click', () => { go(Number(d.getAttribute('data-go'))); auto(); }));
    auto();
  });
  // كتابة الطلب للوكيل
  $$('[data-type]').forEach(el => {
    const lines = el.getAttribute('data-type').split('|');
    const resp = $('[data-resp]'), rt = $('[data-resp-t]');
    const answers = [
      'لديك 14 طلبية جديدة اليوم، 9 منها مؤكدة و5 في انتظار الاتصال. أرسلت لك القائمة.',
      'الطقم الرياضي الرجالي في المقدمة بـ 86 طلبية، يليه القفطان العصري بـ 64 طلبية.',
      'نفد المقاس XL باللون الأسود، وبقيت 3 قطع من المقاس L. أغلقت المقاس النافد تلقائياً.',
      'ربحت 2 340 درهم هذا الأسبوع، ويمكنك طلب السحب الآن إلى حسابك البنكي.',
    ];
    if (reduce) { el.textContent = lines[0]; if (resp) resp.classList.add('on'); return; }
    let li = 0;
    const run = () => {
      const t = lines[li]; let c = 0; el.textContent = ''; if (resp) resp.classList.remove('on');
      const tick = setInterval(() => {
        el.textContent = t.slice(0, ++c);
        if (c >= t.length) {
          clearInterval(tick);
          setTimeout(() => { if (rt) rt.textContent = answers[li % answers.length]; if (resp) resp.classList.add('on'); }, 400);
          setTimeout(() => { li = (li + 1) % lines.length; run(); }, 4200);
        }
      }, 45);
    };
    run();
  });
  // بدون / مع
  $$('[data-tog]').forEach(t => {
    const list = $('[data-tlist]'), bs = $$('button', t);
    bs.forEach(b => b.addEventListener('click', () => {
      bs.forEach(x => x.classList.toggle('on', x === b));
      if (list) list.classList.toggle('with', b.getAttribute('data-v') === '1');
    }));
  });
  // حاسبة الأرباح
  $$('[data-lpcalc]').forEach(box => {
    const fee = Number(box.getAttribute('data-fee')) || 0;
    const I = k => $(`[data-i="${k}"]`, box), O = k => $(`[data-o="${k}"]`, box);
    const fmt = v => String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' د.م';
    const run = () => {
      const p = +I('price').value, c = +I('cost').value, n = +I('n').value;
      const per = p - c - fee;
      O('price').textContent = fmt(p); O('cost').textContent = fmt(c); O('n').textContent = String(n);
      O('per').textContent = fmt(per); O('total').textContent = fmt(Math.max(0, per) * n);
    };
    $$('input', box).forEach(i => i.addEventListener('input', run)); run();
  });

  // إغلاق القائمة بعد اختيار رابط في الهاتف
  $$('.side .nav-a').forEach(a => a.addEventListener('click', () => { const t = $('#navtoggle'); if (t) t.checked = false; }));

  // تكلفة الإطلاق بزر واحد
  $$('form[data-quote]').forEach(f => {
    const out = $('[data-quote-out]', f); if (!out || f.dataset.free === '1') return;
    const img = Number(f.dataset.img) || 0, vid = Number(f.dataset.vid) || 0, txt = Number(f.dataset.txt) || 0;
    const run = () => {
      const p = Number((f.querySelector('input[name=photos]:checked') || {}).value) || 0;
      const v = Number((f.querySelector('input[name=videos]:checked') || {}).value) || 0;
      out.textContent = `${Math.round((txt + p * img + v * vid) * 100) / 100} ${f.dataset.cur}`;
    };
    f.addEventListener('change', run); run();
  });

  // الشات: إرسال بـ Enter، والنزول لآخر رسالة
  const log = $('.chat-log'); if (log) log.scrollTop = log.scrollHeight;
  const ta = $('.chat-in textarea');
  if (ta) ta.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && window.matchMedia('(min-width:700px)').matches) { e.preventDefault(); if (ta.value.trim()) ta.form.requestSubmit(); } });
})();
