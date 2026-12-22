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
    if ($('#vgrid').hasAttribute('data-matrix')) {
      const tot = Number(($('#vtotal') || {}).value) || 0, n = S.length * C.length, per = Math.floor(tot / n), rest = tot - per * n;
      let k = 0;
      $('#vgrid').innerHTML = `<div class="fac-mx"><table><thead><tr><th></th>${S.map(z => `<th dir="ltr">${esc(z || '—')}</th>`).join('')}</tr></thead><tbody>${C.map(c => `<tr><th>${esc(c || '—')}</th>${S.map(z => { const v = tot ? per + (k++ < rest ? 1 : 0) : 0; return `<td><input type="hidden" name="v_size" value="${esc(z)}"><input type="hidden" name="v_color" value="${esc(c)}"><input type="number" name="v_stock" min="0" value="${v}" inputmode="numeric" aria-label="${esc(c)} ${esc(z)}"></td>`; }).join('')}</tr>`).join('')}</tbody></table></div>
        <p class="fac-sum" data-vsum></p>`;
      const sum = () => { const t = $$('#vgrid [name=v_stock]').reduce((a, i) => a + (Number(i.value) || 0), 0); const o = $('[data-vsum]'); if (o) o.textContent = 'المجموع: ' + t + ' حبة · ' + C.filter(Boolean).length + ' ألوان × ' + S.filter(Boolean).length + ' مقاسات'; };
      $('#vgrid').oninput = sum; sum();
      $('#vgrid').classList.remove('pop'); void $('#vgrid').offsetWidth; $('#vgrid').classList.add('pop');
      return;
    }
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
  // الصفحات العامة: ظهور الأقسام مع النزول، والقصة، والكتابة التلقائية
  if ('IntersectionObserver' in window) {
    const rv = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); rv.unobserve(e.target); } }), { threshold: .12 });
    $$('.nx-rv').forEach(el => rv.observe(el));
    $$('[data-story]').forEach(box => {
      const st = $$('.nx-st', box), sm = $$('.nx-sm', box);
      const io = new IntersectionObserver(es => es.forEach(e => {
        if (!e.isIntersecting) return;
        const i = Number(e.target.getAttribute('data-i'));
        st.forEach((x, k) => x.classList.toggle('on', k === i)); sm.forEach((x, k) => x.classList.toggle('on', k === i));
      }), { rootMargin: '-45% 0px -45% 0px' });
      st.forEach(x => io.observe(x));
    });
    const ty = new IntersectionObserver(es => es.forEach(e => {
      if (!e.isIntersecting || reduce) return;
      const el = e.target, t = el.getAttribute('data-typeit'); let c = 0; el.textContent = '';
      const tick = setInterval(() => { el.textContent = t.slice(0, ++c); if (c >= t.length) clearInterval(tick); }, 55);
      ty.unobserve(el);
    }), { threshold: .6 });
    $$('[data-typeit]').forEach(el => ty.observe(el));
  } else $$('.nx-rv').forEach(el => el.classList.add('in'));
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

// تعمير خانات الموديل بـ Claude من الكلام (مكتوب أو بالصوت) والتصاور
(() => {
  const box = document.querySelector('[data-aifill]'); if (!box) return;
  const form = box.closest('form'), ta = box.querySelector('[data-ai-text]'), mic = box.querySelector('[data-ai-mic]'), go = box.querySelector('[data-ai-go]'), msg = box.querySelector('[data-ai-msg]'), ph = box.querySelector('[data-ai-photos]');
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (SR && mic) {
    mic.hidden = false; let rec = null;
    mic.addEventListener('click', () => {
      if (rec) { rec.stop(); return; }
      rec = new SR(); rec.lang = 'ar-MA'; rec.continuous = true; rec.interimResults = false;
      rec.onresult = e => { for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) ta.value = (ta.value ? ta.value.trim() + ' ' : '') + e.results[i][0].transcript.trim(); };
      rec.onend = () => { rec = null; mic.classList.remove('on'); if (/كنسمع/.test(msg.textContent)) msg.textContent = ta.value.trim() ? 'تكتب الكلام ديالك. برك على «عمّر الخانات».' : ''; };
      rec.onerror = e => { msg.textContent = e.error === 'not-allowed' ? 'ما عطيتيش الإذن للميكرو، كتب الكلام.' : 'الميكرو ما خدمش، كتب الكلام.'; };
      try { rec.start(); mic.classList.add('on'); msg.textContent = '🎤 كنسمع ليك… هضر، ومن بعد برك على الميكرو باش توقف.'; } catch { rec = null; }
    });
  } else if (ta && msg && !msg.textContent) msg.textContent = '🎤 باش تهضر: برك على الميكرو اللي فالكلافيي ديال التيليفون وهضر، وغادي يتكتب هنا.';
  const th = box.querySelector('[data-thumbs]');
  if (ph && th) ph.addEventListener('change', () => {
    th.innerHTML = ''; [...ph.files].slice(0, 10).forEach((f, i) => { const im = document.createElement('img'); im.src = URL.createObjectURL(f); im.alt = ''; im.style.animationDelay = (i * 80) + 'ms'; th.appendChild(im); });
    const sp = ph.parentNode.querySelector('span'); if (sp) sp.textContent = ph.files.length ? '✓ ' + ph.files.length + ' تصاور مختارين' : '🖼️ ختار تصاور الموديل';
  });
  const set = (sel, v) => { const e = form.querySelector(sel); if (e && v !== null && v !== undefined && v !== '') { e.value = v; return true; } return false; };
  go && go.addEventListener('click', async () => {
    const fd = new FormData();
    fd.append('text', ta.value); fd.append('name', (form.querySelector('[name=name]') || {}).value || ''); fd.append('category', (form.querySelector('[name=category]') || {}).value || '');
    if (box.dataset.product) fd.append('product_id', box.dataset.product);
    if (ph) [...ph.files].slice(0, 4).forEach(f => fd.append('photos', f));
    const csrf = (form.querySelector('[name=_csrf]') || {}).value || '';
    go.disabled = true; msg.textContent = 'الذكاء الاصطناعي كيقرا الكلام والتصاور…'; box.classList.add('think');
    const st = document.querySelectorAll('.fac-steps li'); if (st[1]) st[1].classList.add('on');
    try {
      const r = await fetch('/ai/fill-product?_csrf=' + encodeURIComponent(csrf), { method: 'POST', body: fd, credentials: 'same-origin' });
      const v = await r.json();
      if (!r.ok) throw new Error(v.error || 'ما خدمش');
      const done = [];
      if (v.name && set('[name=name]', v.name)) done.push('السمية');
      if (set('[name=category]', v.category)) done.push('الصنف');
      const desc = [v.description, ...(v.features || []).map(f => '• ' + f)].filter(Boolean).join('\n');
      if (set('[name=description]', desc)) done.push('الوصف');
      if (v.factory_price && set('[name=factory_price]', v.factory_price)) done.push('الثمن');
      const vs = form.querySelector('#vsizes'), vc = form.querySelector('#vcolors'), gen = form.querySelector('[data-gen-variants]');
      const vt = form.querySelector('#vtotal');
      if (vs && gen && ((v.sizes || []).length || (v.colors || []).length)) {
        if ((v.sizes || []).length) vs.value = v.sizes.join(', ');
        if ((v.colors || []).length) vc.value = v.colors.join('، ');
        if (vt && v.stock_total) { vt.value = v.stock_total; v.stock_total = null; done.push('الكمية: ' + vt.value + ' حبة مقسومين بالتساوي'); }
        gen.click(); done.push('المقاسات والألوان');
        const cells = [...form.querySelectorAll('#vgrid input[name="v_stock"]')];
        if (v.stock_total && cells.length) {
          const per = Math.floor(v.stock_total / cells.length), rest = v.stock_total - per * cells.length;
          cells.forEach((i, k) => { i.value = per + (k < rest ? 1 : 0); });
          done.push('الكمية: ' + v.stock_total + ' حبة مقسومين بالتساوي (' + per + (rest ? '-' + (per + 1) : '') + ' فكل مقاس ولون)');
        } else if (v.stock) { cells.forEach(i => { i.value = v.stock; }); done.push('الكمية'); }
      } else if (!vs && ((v.sizes || []).length || (v.colors || []).length)) {
        done.push('(المقاسات: ' + (v.sizes || []).join('، ') + ' · الألوان: ' + (v.colors || []).join('، ') + '، زيدهم فجدول المقاسات لتحت)');
      }
      msg.textContent = done.length ? '✓ عمّر: ' + done.join('، ') + '. راجع وزيد غير الثمن ديالك.' : 'ما لقا حتى معلومة، زيد الكلام.';
      ['name', 'category', 'description', 'factory_price'].forEach(n => { const e = form.querySelector('[name=' + n + ']'); if (e && e.value) { e.classList.remove('ai-filled'); void e.offsetWidth; e.classList.add('ai-filled'); } });
      ['#vsizes', '#vcolors', '#vtotal'].forEach(q => { const e = form.querySelector(q); if (e && e.value) e.classList.add('ai-filled'); });
      if (st[2]) st[2].classList.add('on');
      const fp = form.querySelector('[name=factory_price]'); if (fp && !fp.value && box.closest('.fac')) setTimeout(() => { fp.focus({ preventScroll: true }); fp.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, 700);
    } catch (e) { msg.textContent = e.message; }
    box.classList.remove('think'); go.disabled = false;
  });
})();

// حاسبة الربح ونقطة التعادل (لكل موديل)
(() => {
  const fmt = v => (Math.round(v * 10) / 10).toLocaleString('fr-MA') + ' درهم';
  document.querySelectorAll('[data-pcalc]').forEach(box => {
    const out = box.querySelector('[data-pcalc-out]');
    const g = k => Number((box.querySelector(`[data-k=${k}]`) || {}).value) || 0;
    const run = () => {
      const margin = g('price') - g('cost') - g('del'), c = g('conf') / 100, d = g('deliv') / 100, cpa = g('cpa');
      const be = c * d * margin, per = be - cpa;
      const ok = per > 0;
      out.innerHTML = `<div class="pverdict ${margin <= 0 || !ok ? 'bad' : 'good'}">${margin <= 0 ? 'الثمن ما كيغطيش الجملة والتوصيل' : ok ? `ربحك ${fmt(per)} فكل طلب، يعني ${fmt(per * 100)} فكل 100 طلب` : `خسارة ${fmt(-per)} فكل طلب بهاد ثمن الإعلان`}</div>
        <div class="pkvs"><div><small>الربح فالطلبية المسلّمة</small><b>${fmt(margin)}</b></div><div><small>أقصى ثمن إعلان لكل طلب</small><b>${fmt(Math.max(0, be))}</b></div>
        <div><small>أقصى ثمن للطلبية المؤكدة</small><b>${fmt(Math.max(0, c ? be / c : 0))}</b></div><div><small>أقصى ثمن للطلبية المسلّمة</small><b>${fmt(Math.max(0, margin))}</b></div></div>
        <div class="pflow"><span>100 طلب</span><i></i><span>${Math.round(100 * c)} مؤكدة</span><i></i><span>${Math.round(100 * c * d)} مسلّمة</span><i></i><span>الإعلان ${fmt(cpa * 100)}</span></div>
        <small class="muted">قاعدة الإعلان: إلا فات ثمن الطلب ${fmt(Math.max(0, be))}، النظام كيقترح عليك توقفو.</small>`;
    };
    box.addEventListener('input', run);
    const form = box.closest('form'), src = form && form.querySelector('[name=price]');
    if (src) src.addEventListener('input', () => { const t = box.querySelector('[data-k=price]'); if (t && src.value) { t.value = src.value; run(); } });
    run();
  });
})();

// لمسات: إمالة 3D لبطاقات المنتجات، وعدّاد الأرقام
(() => {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (matchMedia('(hover: hover)').matches) document.querySelectorAll('.pcard').forEach(c => {
    c.addEventListener('pointermove', e => { const r = c.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5; c.style.transform = `rotateY(${x * 8}deg) rotateX(${-y * 8}deg) translateY(-4px)`; });
    c.addEventListener('pointerleave', () => { c.style.transform = ''; });
  });
  document.querySelectorAll('.stat strong').forEach(el => {
    const t = el.textContent.trim(), m = t.match(/^([\d\s.,]+)(.*)$/); if (!m) return;
    const raw = m[1].replace(/[\s.]/g, '').replace(',', '.'), end = Number(raw); if (!isFinite(end) || end <= 0 || end > 1e7) return;
    const dec = (m[1].split(',')[1] || '').length, t0 = performance.now(), dur = 900;
    const f = n => n.toLocaleString('fr-MA', { minimumFractionDigits: dec, maximumFractionDigits: dec }) + m[2];
    const step = now => { const k = Math.max(0, Math.min(1, (now - t0) / dur)), e = 1 - Math.pow(1 - k, 3); el.textContent = f(end * e); if (k < 1) requestAnimationFrame(step); else el.textContent = t; };
    requestAnimationFrame(step);
  });
})();

// الواجهة الجديدة: مراحل الهاتف فالصفحة الرئيسية كيتبدلو وحدهم
(function () {
  document.querySelectorAll('[data-cycle]').forEach(function (box) {
    var st = box.querySelectorAll('.tx-stage'), i = 0;
    if (st.length < 2 || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    setInterval(function () { st[i].classList.remove('on'); i = (i + 1) % st.length; st[i].classList.add('on'); }, 2800);
  });
})();

// التقدم الحي ديال الوكيل (بث مباشر من السيرفر)
(function () {
  document.querySelectorAll('[data-run]').forEach(function (box) {
    if (!window.EventSource) return;
    var id = box.getAttribute('data-run'), feed = box.querySelector('.rfeed'), list = box.querySelector('.rsteps');
    var bar = box.querySelector('.rbar i'), cnt = box.querySelector('.rcount');
    var after = box.getAttribute('data-after') || 0, startStatus = null, startAsk = null;
    var ICON = { done: '✓', skipped: '–', waiting: '?', failed: '!', cancelled: '–' };
    var ST = { done: 'سالات', skipped: 'ما محتاجينهاش', running: 'جاري…', pending: 'كتسنى دورها', waiting: 'كتسنى الجواب ديالك', failed: 'وقفات', cancelled: 'توقفات' };
    var esc = function (s) { var d = document.createElement('div'); d.textContent = s == null ? '' : String(s); return d.innerHTML; };
    var es = new EventSource('/runs/' + id + '/stream?after=' + after);
    es.addEventListener('ev', function (m) {
      var e = JSON.parse(m.data), li = document.createElement('li');
      li.className = 'ev ' + e.kind + ' new';
      li.innerHTML = '<time>' + esc(String(e.at).slice(11, 16)) + '</time><span>' + esc(e.text) + '</span>';
      feed.appendChild(li); feed.scrollTop = feed.scrollHeight;
      while (feed.children.length > 30) feed.removeChild(feed.firstChild);
    });
    es.addEventListener('state', function (m) {
      var v = JSON.parse(m.data);
      if (startStatus === null) { startStatus = v.status; startAsk = !!v.ask; }
      box.className = box.className.replace(/\b(queued|running|waiting_input|done|failed|cancelled)\b/g, '').trim() + ' ' + v.status;
      list.innerHTML = v.steps.map(function (s) {
        return '<li class="rs ' + s.status + '"><i>' + (ICON[s.status] || '') + '</i><div><b>' + esc(s.label) + '</b><small>' + esc(s.status === 'failed' && s.error ? s.error : (s.detail || ST[s.status] || '')) + '</small></div></li>';
      }).join('');
      var pct = v.total ? Math.round(100 * v.done / v.total) : 0;
      if (bar) bar.style.width = pct + '%'; if (cnt) cnt.textContent = v.done + '/' + v.total;
      // سؤال جديد ولا سالات الخدمة: نجددو الصفحة باش يبانو الأزرار والنتيجة
      if (v.status !== startStatus && (['done', 'failed', 'cancelled', 'waiting_input'].indexOf(v.status) >= 0)) { es.close(); setTimeout(function () { location.reload(); }, 900); }
      else if (['done', 'failed', 'cancelled'].indexOf(v.status) >= 0) es.close();
    });
  });
  // ضغطة وحدة: الزر كيتسد حتى يرجع الجواب، باش ما يتخلصش جوج مرات
  document.querySelectorAll('form[data-once]').forEach(function (f) {
    f.addEventListener('submit', function () { var b = f.querySelector('button[type=submit],button:not([type])'); if (b) { b.disabled = true; b.dataset.label = b.textContent; b.textContent = f.dataset.busy || 'جاري البدا…'; } setTimeout(function () { if (!b) return; var n = f.querySelector('.lf-wait') || document.createElement('p'); n.className = 'lf-wait'; n.textContent = 'مازال كنتسناو الجواب ديال السيرفر… ما تسدش الصفحة.'; if (!n.parentNode) b.parentNode.insertBefore(n, b); }, 12000); });
    var le = document.getElementById('lf-err'); if (le) le.scrollIntoView({ block: 'center' });
  });
})();

// شاشة الإطلاق: الربح تحت الثمن + نسخ نص من خانة
(function () {
  document.querySelectorAll('[data-profit]').forEach(function (f) {
    var inp = f.querySelector('[data-price]'), out = f.querySelector('[data-profit-out] b');
    var cost = Number(f.getAttribute('data-cost')) || 0, fee = Number(f.getAttribute('data-fee')) || 0;
    if (!inp || !out) return;
    var cur = out.textContent.replace(/[\d\s.,\-−]+/, '').trim();
    inp.addEventListener('input', function () { var v = Math.round((Number(inp.value) || 0) - cost - fee); out.textContent = v + ' ' + cur; out.classList.toggle('neg', v <= 0); });
  });
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-copy-from]'); if (!b) return;
    var el = document.querySelector(b.getAttribute('data-copy-from')); if (!el) return;
    var t = el.value || el.textContent;
    (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).catch(function () { el.select && el.select(); document.execCommand('copy'); });
    var o = b.textContent; b.textContent = 'تنسخ ✓'; setTimeout(function () { b.textContent = o; }, 1500);
  });
})();

// شاشة الانتظار ديال الإطلاق: كنقراو live.json كل 2 ثواني
(function () {
  var box = document.querySelector('[data-live]'); if (!box) return;
  var url = box.getAttribute('data-live'), start = box.getAttribute('data-status');
  var END = ['done', 'failed', 'cancelled', 'waiting_input'];
  if (END.indexOf(start) >= 0) return;
  var NOW = { images: ['الصور', 'كنصاوبو تصاور جداد ديال الموديل'], copy: ['صفحة البيع', 'كنكتبو النص وكنبنيو الصفحة'], videos: ['فيديو الإعلان', 'كنحركو التصويرة لفيديو عمودي'], publish: ['النشر والبيكسل', 'كننشرو الصفحة وكنربطو البيكسل'] };
  var WAIT = { pending: 'كتسنى دورها', running: 'خدامين عليها', waiting: 'كتسنى الجواب ديالك', done: 'سالات', skipped: 'ما محتاجينهاش', failed: 'وقفات', cancelled: 'توقفات' };
  function esc(s) { var d = document.createElement('div'); d.textContent = s == null ? '' : String(s); return d.innerHTML; }
  function apply(d) {
    d.steps.forEach(function (s) {
      var cls = s.status + (d.current === s.key ? ' now' : '');
      var li = box.querySelector('.lv-bar [data-k="' + s.key + '"]'); if (li) li.className = cls;
      var card = box.querySelector('[data-card="' + s.key + '"]');
      if (card) { card.className = 'lv-card ' + cls; var det = card.querySelector('[data-det]'); if (det && !(s.key === 'videos' && !d.videos_total)) det.textContent = s.detail || WAIT[s.status] || ''; }
    });
    var n = NOW[d.current];
    if (n) { box.querySelector('[data-now-t]').textContent = n[0]; box.querySelector('[data-now-d]').textContent = n[1]; }
    // التصاور: كل وحدة كتبان فالإطار ديالها ملي توجد
    var fr = box.querySelectorAll('[data-frames] .lv-fr');
    d.images.forEach(function (src, i) {
      var f = fr[i];
      if (!f) { f = document.createElement('div'); f.className = 'lv-fr'; box.querySelector('[data-frames]').appendChild(f); }
      if (f.classList.contains('in')) return;
      var img = new Image(); img.alt = ''; img.onload = function () { f.innerHTML = ''; f.appendChild(img); requestAnimationFrame(function () { f.classList.add('in'); }); }; img.src = src;
    });
    // الصفحة: ملي يسالي النص كنبينوها فالتلفون، وكنحدثوها ملي تزاد تصويرة
    if (d.lp && d.lp.ready) {
      var ifr = box.querySelector('.lv-scr iframe'), sk = box.querySelector('.lv-sk');
      if (ifr && ifr.getAttribute('data-v') !== d.lp.v) { ifr.setAttribute('data-v', d.lp.v); ifr.src = d.lp.preview + '?v=' + encodeURIComponent(d.lp.v); ifr.hidden = false; if (sk) sk.hidden = true; }
    }
    if (d.video) { var vb = box.querySelector('[data-vid]'); if (vb && !vb.classList.contains('in')) { vb.innerHTML = '<video src="' + esc(d.video) + '#t=0.1" controls muted playsinline loop autoplay preload="metadata"></video>'; vb.classList.add('in'); } }
    var feed = box.querySelector('[data-feed]');
    if (feed) feed.innerHTML = d.feed.map(function (e) { return '<li><time>' + esc(e.at) + '</time><span>' + esc(e.text) + '</span></li>'; }).join('');
    if (d.status !== start && END.indexOf(d.status) >= 0) { stop = true; setTimeout(function () { location.reload(); }, 1200); }
  }
  var stop = false, fails = 0, timer = null, busy = false;
  function poll() {
    if (stop || busy) return;
    clearTimeout(timer); busy = true;
    fetch(url, { credentials: 'same-origin', cache: 'no-store' }).then(function (r) { return r.json(); })
      .then(function (d) { fails = 0; apply(d); }).catch(function () { fails++; })
      .then(function () { busy = false; if (!stop) timer = setTimeout(poll, document.hidden ? 6000 : (fails > 3 ? 8000 : 2000)); });
  }
  timer = setTimeout(poll, 1500);
  document.addEventListener('visibilitychange', function () { if (!document.hidden && !stop) poll(); });
})();
