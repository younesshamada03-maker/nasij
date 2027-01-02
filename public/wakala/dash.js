// الداشبورد ديال الكليان: كل التفاعل (الطلبات، السيت، المساعد، التصاور، الفيديوهات، الإعلانات)
(function () {
  'use strict';
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  const P = document.body.dataset.p;
  const CSRF = (document.querySelector('meta[name="csrf"]') || {}).content || '';
  const url = u => u + (u.includes('?') ? '&' : '?') + 'p=' + encodeURIComponent(P);
  const L = new URLSearchParams(location.search).get('L') || '';
  let tt;
  function toast(msg, bad) {
    const t = $('#toast'); if (!t) return;
    t.textContent = msg; t.className = 'toast on' + (bad ? ' bad' : '');
    clearTimeout(tt); tt = setTimeout(() => { t.className = 'toast'; }, bad ? 5000 : 2600);
  }
  async function api(u, body, raw) {
    const r = await fetch(url(u), {
      method: 'POST', credentials: 'same-origin',
      headers: raw ? { 'Content-Type': raw.type || 'application/octet-stream', 'x-csrf-token': CSRF } : { 'Content-Type': 'application/json', 'x-csrf-token': CSRF },
      body: raw ? raw : JSON.stringify(body || {}),
    });
    const j = await r.json().catch(() => ({ ok: false, error: 'حدث خطأ (' + r.status + ')' }));
    if (!r.ok || !j.ok) throw new Error(j.error || 'حدث خطأ');
    return j;
  }
  const busy = (b, on) => { if (!b) return; b.disabled = on; b.classList.toggle('busy', on); };
  async function act(btn, fn, okMsg) {
    busy(btn, true);
    try { const r = await fn(); if (okMsg) toast(okMsg); return r; }
    catch (e) { toast(e.message, true); }
    finally { busy(btn, false); }
  }
  // تصغير التصويرة قبل الرفع (حتى 2000px، JPEG) باش يطلع بسرعة من التليفون
  function shrink(file, keepWebp) {
    return new Promise(res => {
      if (keepWebp && file.type === 'image/webp') return res(file);
      if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return res(file);
      const img = new Image(), u = URL.createObjectURL(file);
      img.onload = () => {
        const s = Math.min(1, 2000 / Math.max(img.width, img.height));
        if (s === 1 && file.type === 'image/jpeg' && file.size < 2.5e6) { URL.revokeObjectURL(u); return res(file); }
        const cv = document.createElement('canvas'); cv.width = Math.round(img.width * s); cv.height = Math.round(img.height * s);
        const cx = cv.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, cv.width, cv.height); cx.drawImage(img, 0, 0, cv.width, cv.height);
        cv.toBlob(b => { URL.revokeObjectURL(u); res(b || file); }, 'image/jpeg', 0.9);
      };
      img.onerror = () => { URL.revokeObjectURL(u); res(file); };
      img.src = u;
    });
  }
  const upload = async (file, q, keepWebp) => { const b = await shrink(file, keepWebp); return api('/wakala/dash/api/site/photo' + (q || ''), null, b); };

  // ═════════ الطلبات ═════════
  $$('.ord').forEach(card => {
    const id = card.dataset.id;
    card.addEventListener('click', async e => {
      const b = e.target.closest('[data-set]');
      if (b) {
        const k = b.dataset.set, v = b.dataset.v;
        const r = await act(b, () => api('/wakala/dash/api/order/' + id, { [k]: v }), 'تم الحفظ');
        if (!r) return;
        $$('[data-set="confirm"]', card).forEach(x => { const on = x.dataset.v === r.confirm; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on); });
        $$('[data-set="ship"]', card).forEach(x => { const on = x.dataset.v === r.ship; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on); });
        const shipRow = $$('[data-set="ship"]', card)[0]; if (shipRow) shipRow.parentElement.hidden = r.confirm !== 'confirmed';
        return;
      }
      const sv = e.target.closest('[data-save-note]');
      if (sv) act(sv, () => api('/wakala/dash/api/order/' + id, { note: $('[data-note]', card).value }), 'تم حفظ الملاحظة');
    });
  });

  // ═════════ السيت: المنتوجات ═════════
  $$('.prod').forEach(card => {
    const pid = card.dataset.pid;
    card.addEventListener('click', async e => {
      if (e.target.closest('[data-z-add]')) {
        const box = e.target.closest('.sizes'), row = document.createElement('div');
        row.className = 'szr';
        row.innerHTML = '<input aria-label="الحجم" data-z="l" dir="auto" maxlength="60"><input aria-label="السعر" data-z="price" type="number" min="0" step="1" dir="ltr"><input aria-label="السعر قبل التخفيض" data-z="old" type="number" min="0" step="1" dir="ltr" placeholder="—"><button type="button" class="btn line sm" data-z-del aria-label="حذف هذا الحجم">×</button>';
        box.insertBefore(row, e.target.closest('[data-z-add]'));
        $('input', row).focus(); return;
      }
      if (e.target.closest('[data-z-del]')) { e.target.closest('.szr').remove(); return; }
      const save = e.target.closest('[data-save-prod]');
      if (save) {
        const body = { pid, L };
        $$('[data-k]', card).forEach(i => { body[i.dataset.k] = i.value; });
        body.sizes = $$('.szr:not(.szh)', card).map(r => ({ l: $('[data-z="l"]', r).value, price: $('[data-z="price"]', r).value, old: $('[data-z="old"]', r).value }));
        return act(save, () => api('/wakala/dash/api/site/product', body), 'تم حفظ المنتج');
      }
      const mv = e.target.closest('[data-move]');
      if (mv) { const r = await act(mv, () => api('/wakala/dash/api/site/product/move', { pid, dir: Number(mv.dataset.move) })); if (r) location.reload(); return; }
      const del = e.target.closest('[data-del-prod]');
      if (del) {
        if (!confirm('هل تريد حذف هذا المنتج من الموقع؟ يمكنك استعادته من «سجل التعديلات».')) return;
        const r = await act(del, () => api('/wakala/dash/api/site/product/delete', { pid }), 'تم الحذف');
        if (r) card.remove();
      }
    });
    const ph = $('[data-prod-photo]', card);
    if (ph) ph.addEventListener('change', async () => {
      const f = ph.files[0]; if (!f) return;
      const lb = ph.closest('label'); lb.classList.add('busy');
      try {
        await upload(f, '?pid=' + encodeURIComponent(pid));
        const im = $('.pimg img', card) || document.createElement('img');
        im.src = URL.createObjectURL(f); if (!im.parentNode) $('.pimg', card).prepend(im);
        const s = $('.pimg .ph', card); if (s) s.remove();
        toast('تم تغيير الصورة');
      } catch (e) { toast(e.message, true); }
      lb.classList.remove('busy'); ph.value = '';
    });
  });
  const addf = $('[data-add-prod]');
  if (addf) addf.addEventListener('submit', async e => {
    e.preventDefault();
    const b = $('button', addf), fd = new FormData(addf);
    await act(b, async () => {
      let photo_key = '';
      const f = fd.get('photo');
      if (f && f.size) photo_key = (await upload(f)).key;
      await api('/wakala/dash/api/site/product/add', { name: fd.get('name'), price: fd.get('price'), size: fd.get('size'), cat: fd.get('cat'), L, photo_key });
      toast('تمت إضافة المنتج'); setTimeout(() => location.reload(), 600);
    });
  });
  // الكتبة
  $$('.tf').forEach(tf => {
    const b = $('[data-save-text]', tf);
    b.addEventListener('click', () => {
      const i = $('input,textarea', tf);
      act(b, () => api('/wakala/dash/api/site/text', { path: tf.dataset.path, L, value: i.value }), 'تم الحفظ');
    });
  });
  // تبديل تصويرة فالسيت
  $$('[data-replace-photo]').forEach(inp => inp.addEventListener('change', async () => {
    const f = inp.files[0]; if (!f) return;
    const fig = inp.closest('[data-key]'), lb = inp.closest('label'); lb.classList.add('busy');
    try { await upload(f, '?key=' + encodeURIComponent(fig.dataset.key), true); $('img', fig).src = URL.createObjectURL(f); toast('تم تغيير الصورة في الموقع'); }
    catch (e) { toast(e.message, true); }
    lb.classList.remove('busy'); inp.value = '';
  }));
  // الألوان
  const df = $('[data-design]');
  if (df) {
    df.addEventListener('submit', e => {
      e.preventDefault();
      const vars = {}; $$('input[type=color]', df).forEach(i => { vars[i.name] = i.value; });
      act($('button', df), () => api('/wakala/dash/api/site/design', { vars }), 'تم حفظ الألوان. يمكنك معاينة الموقع.');
    });
    const rs = $('[data-design-reset]', df);
    rs.addEventListener('click', () => {
      $$('input[type=color]', df).forEach(i => { i.value = i.dataset.def; });
      act(rs, () => api('/wakala/dash/api/site/design', { vars: {} }), 'تمت استعادة الألوان الأصلية');
    });
  }
  // الرجوع لنسخة قديمة
  $$('[data-revert]').forEach(b => b.addEventListener('click', async () => {
    if (!confirm('هل تريد إرجاع الموقع إلى حالته قبل هذا التعديل؟')) return;
    const r = await act(b, () => api('/wakala/dash/api/site/revert', { rev: Number(b.dataset.revert) }), 'تمت استعادة الموقع');
    if (r) setTimeout(() => location.reload(), 700);
  }));

  // ═════════ المساعد Claude ═════════
  const askf = $('#askf');
  if (askf) {
    const msgs = $('#msgs'), ta = $('#askt'), mic = $('#mic'), pinp = $('#askp'), pv = $('#pv'), send = $('#asks');
    let photoKey = '', photoUrl = '';
    msgs.scrollTop = msgs.scrollHeight;
    const add = (cls, text, extra) => {
      const e = msgs.querySelector('.empty'); if (e) e.remove();
      const d = document.createElement('div'); d.className = 'm ' + cls;
      if (extra && extra.img) { const i = document.createElement('img'); i.src = extra.img; i.alt = ''; d.appendChild(i); }
      const p = document.createElement('p'); p.textContent = text; d.appendChild(p);
      if (extra && extra.small) { const s = document.createElement('small'); s.dir = 'ltr'; s.textContent = extra.small; d.appendChild(s); }
      msgs.appendChild(d); msgs.scrollTop = msgs.scrollHeight; return d;
    };
    pinp.addEventListener('change', async () => {
      const f = pinp.files[0]; if (!f) return;
      const lb = pinp.closest('label'); lb.classList.add('busy');
      try { photoKey = (await upload(f)).key; photoUrl = URL.createObjectURL(f); $('img', pv).src = photoUrl; pv.hidden = false; }
      catch (e) { toast(e.message, true); }
      lb.classList.remove('busy'); pinp.value = '';
    });
    $('[data-pv-del]', pv).addEventListener('click', () => { photoKey = ''; pv.hidden = true; });
    askf.addEventListener('submit', async e => {
      e.preventDefault();
      if (askf.getAttribute('aria-disabled') === 'true') return;
      const text = ta.value.trim(); if (!text) { ta.focus(); return; }
      busy(send, true);
      try {
        const j = await api('/wakala/dash/api/agent', { text, photo: photoKey });
        add('u', text, photoKey ? { img: photoUrl } : null);
        ta.value = ''; photoKey = ''; pv.hidden = true;
        const wait = add('a wait', 'جارٍ تنفيذ طلبك…');
        for (let i = 0; i < 200; i++) {
          await new Promise(r => setTimeout(r, 2500));
          const r = await fetch(url('/wakala/dash/api/agent/' + j.job), { credentials: 'same-origin' }).then(x => x.json()).catch(() => null);
          if (!r || r.status === 'running') continue;
          wait.remove();
          if (r.status === 'done') {
            add('a', r.reply, { small: '−' + r.costTxt + (r.changes && r.changes.length ? ' · ' + r.changes.length + ' تعديلات' : '') });
            const w = $('.wal.mini b'); if (w && r.balance) w.textContent = r.balance;
          } else add('a err', r.error || 'تعذّر إكمال الطلب.');
          break;
        }
      } catch (e2) { toast(e2.message, true); }
      busy(send, false);
    });
    ta.addEventListener('keydown', e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) askf.requestSubmit(); });
    // الهضرة: التعرف على الصوت ديال المتصفح (Chrome / Safari)
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { mic.title = 'متصفحك لا يدعم الإدخال الصوتي، يُرجى الكتابة'; mic.addEventListener('click', () => toast('متصفحك لا يدعم الإدخال الصوتي. جرّب Chrome أو اكتب طلبك.', true)); }
    else {
      let rec = null, base = '';
      mic.addEventListener('click', () => {
        if (rec) { rec.stop(); return; }
        rec = new SR(); rec.lang = $('#micl').value; rec.interimResults = true; rec.continuous = true;
        base = ta.value ? ta.value.trim() + ' ' : '';
        rec.onresult = ev => { let t = ''; for (let i = 0; i < ev.results.length; i++) t += ev.results[i][0].transcript; ta.value = base + t; };
        rec.onerror = ev => { if (ev.error === 'not-allowed') toast('يُرجى السماح باستخدام الميكروفون', true); };
        rec.onend = () => { rec = null; mic.classList.remove('on'); mic.setAttribute('aria-pressed', 'false'); mic.textContent = '🎙️ تحدّث'; };
        rec.start(); mic.classList.add('on'); mic.setAttribute('aria-pressed', 'true'); mic.textContent = '⏹ إيقاف';
      });
    }
  }

  // ═════════ التصاور والفيديوهات ═════════
  const gen = $('[data-gen]');
  if (gen) {
    const kind = gen.dataset.gen, priceEl = $('[data-price]', gen), go = $('[data-go]', gen), est = $('[data-est]', gen);
    let quoted = 0;
    const body = () => { const fd = new FormData(gen); return { kind, prompt: fd.get('prompt'), src: fd.get('src') || '', ar: fd.get('ar'), duration: fd.get('duration'), sound: fd.get('sound'), quality: fd.get('quality') }; };
    gen.addEventListener('input', () => { go.hidden = true; priceEl.textContent = ''; quoted = 0; });
    $('[data-gen-up]', gen).addEventListener('change', async e => {
      const inp = e.target, f = inp.files[0]; if (!f) return;
      const lb = inp.closest('label'); lb.classList.add('busy');
      try {
        const k = (await upload(f)).key;
        const l = document.createElement('label'); l.className = 'src';
        l.innerHTML = '<input type="radio" name="src"><img alt="">';
        $('input', l).value = k; $('input', l).checked = true; $('img', l).src = URL.createObjectURL(f);
        $('.srcs', gen).prepend(l); go.hidden = true; priceEl.textContent = '';
      } catch (er) { toast(er.message, true); }
      lb.classList.remove('busy'); inp.value = '';
    });
    est.addEventListener('click', async () => {
      if (!gen.reportValidity()) return;
      const r = await act(est, () => api('/wakala/dash/api/media/estimate', body()));
      if (!r) return;
      quoted = r.price;
      priceEl.innerHTML = ''; [['التكلفة: ', r.priceTxt], [' · رصيدك: ', r.balance]].forEach(([a, b]) => { priceEl.append(a); const x = document.createElement('bdi'); x.dir = 'ltr'; x.textContent = b; priceEl.append(x); });
      go.hidden = !r.enough;
      if (!r.enough) toast('رصيدك غير كافٍ لهذه الخدمة. يُرجى شحن الرصيد.', true);
    });
    gen.addEventListener('submit', async e => {
      e.preventDefault();
      if (!quoted) return est.click();
      const r = await act(go, () => api('/wakala/dash/api/media/run', { ...body(), price: quoted }));
      if (!r) return;
      toast('بدأ الإنشاء. يمكنك مغادرة الصفحة، وستجد النتيجة هنا.');
      go.hidden = true; priceEl.textContent = ''; quoted = 0;
      const list = $('[data-jobs]'); const em = list.querySelector('p.mute'); if (em) em.remove();
      const ph = document.createElement('figure'); ph.className = 'card pic job'; ph.dataset.job = r.job; ph.dataset.status = 'running';
      ph.innerHTML = '<div class="ph running"></div><figcaption><small class="mute">جارٍ الإنشاء…</small></figcaption>';
      list.prepend(ph); poll(ph);
    });
    const poll = async fig => {
      for (let i = 0; i < 360; i++) {
        await new Promise(r => setTimeout(r, 5000));
        const r = await fetch(url('/wakala/dash/api/media/job/' + fig.dataset.job), { credentials: 'same-origin' }).then(x => x.json()).catch(() => null);
        if (!r || r.status === 'running') continue;
        const t = document.createElement('div'); t.innerHTML = r.html; const n = t.firstElementChild;
        fig.replaceWith(n); bindJob(n);
        if (r.status === 'done') toast(kind === 'image' ? 'الصورة جاهزة' : 'الفيديو جاهز'); else toast('لم تكتمل الخدمة، وأُعيد المبلغ إلى رصيدك', true);
        return;
      }
    };
    const bindJob = fig => {
      const s = $('[data-assign]', fig);
      if (s) s.addEventListener('change', async () => {
        if (!s.value) return;
        await act(s, () => api('/wakala/dash/api/media/assign', { job: Number(fig.dataset.job), pid: s.value }), 'أصبحت الصورة صورةً للمنتج في الموقع');
        s.value = '';
      });
    };
    $$('[data-job]').forEach(f => { bindJob(f); if (f.dataset.status === 'running') poll(f); });
  }

  // ═════════ الإعلانات ═════════
  $$('[data-ads-disconnect]').forEach(b => b.addEventListener('click', async () => {
    if (!confirm('هل تريد إلغاء ربط هذا الحساب بلوحة التحكم؟')) return;
    const r = await act(b, () => api('/wakala/dash/api/ads/disconnect', { platform: b.dataset.adsDisconnect }), 'تم إلغاء الربط');
    if (r) setTimeout(() => location.reload(), 500);
  }));
  const adf = $('[data-ad-new]');
  if (adf) adf.addEventListener('submit', async e => {
    e.preventDefault();
    const fd = new FormData(adf), b = {};
    for (const [k, v] of fd.entries()) if (k !== 'media') b[k] = v;
    b.media = fd.getAll('media');
    const r = await act($('button:last-of-type', adf), () => api('/wakala/dash/api/ads/new', b), 'جارٍ إنشاء الحملة على Meta…');
    if (r) setTimeout(() => location.reload(), 1500);
  });
  $$('[data-camp]').forEach(card => {
    card.addEventListener('click', async e => {
      const b = e.target.closest('[data-camp-set]'); if (!b) return;
      const on = b.dataset.campSet === 'ACTIVE';
      if (on && !confirm('هل تريد تشغيل الحملة؟ ستبدأ Meta بالخصم من بطاقتك وفق الميزانية التي حددتها.')) return;
      const r = await act(b, () => api('/wakala/dash/api/ads/' + card.dataset.camp + '/status', { status: b.dataset.campSet }), on ? 'الحملة نشطة' : 'الحملة متوقفة');
      if (r) setTimeout(() => location.reload(), 600);
    });
  });
  if ($('[data-camp] .st.mute') && /جارٍ الإنشاء/.test(($('[data-camp] .st.mute') || {}).textContent || '')) setTimeout(() => location.reload(), 8000);
  // Instagram: مسودات + النشر غير بتأكيد الكليان
  $$('[data-ig-disconnect]').forEach(b => b.addEventListener('click', async () => {
    if (!confirm('هل تريد إلغاء ربط حساب Instagram بلوحة التحكم؟')) return;
    const r = await act(b, () => api('/wakala/dash/api/ig/disconnect', {}), 'تم إلغاء الربط');
    if (r) setTimeout(() => location.reload(), 500);
  }));
  const igf = $('[data-ig-new]');
  if (igf) igf.addEventListener('submit', async e => {
    e.preventDefault();
    const fd = new FormData(igf);
    if (!fd.get('media')) return toast('اختر صورة أو فيديو أولًا', true);
    const r = await act($('button:last-of-type', igf), () => api('/wakala/dash/api/ig/new', { media: fd.get('media'), caption: fd.get('caption') || '' }), 'تم حفظ المسودة');
    if (r) setTimeout(() => location.reload(), 600);
  });
  $$('[data-igp]').forEach(card => card.addEventListener('click', async e => {
    const pub = e.target.closest('[data-ig-pub]'), del = e.target.closest('[data-ig-del]');
    if (pub) {
      if (!confirm('هل تريد نشر هذا المنشور الآن على حسابك في Instagram؟ سيظهر لمتابعيك فورًا.')) return;
      const r = await act(pub, () => api('/wakala/dash/api/ig/' + card.dataset.igp + '/publish', {}), 'جارٍ النشر على Instagram…');
      if (r) setTimeout(() => location.reload(), 2500);
    } else if (del) {
      if (!confirm('هل تريد حذف هذه المسودة؟')) return;
      const r = await act(del, () => api('/wakala/dash/api/ig/' + card.dataset.igp + '/delete', {}), 'تم الحذف');
      if (r) setTimeout(() => location.reload(), 500);
    }
  }));
  if (/جارٍ النشر/.test(($('.igp .st.mute') || {}).textContent || '')) setTimeout(() => location.reload(), 8000);
  // المونتاج: الاختيار بالترتيب، رفع فيديو، النص كيترسم فالمتصفح (PNG شفاف)
  const mtf = $('[data-mt-new]');
  if (mtf) {
    const FMT = { reel: [720, 1280], square: [1080, 1080], wide: [1280, 720] };
    let order = [];
    const box = $('[data-mt-srcs]', mtf);
    const paint = () => {
      $$('input[type=checkbox]', box).forEach(i => { const n = order.indexOf(i); const b = i.parentElement.querySelector('.ord'); if (b) b.textContent = n >= 0 ? n + 1 : ''; });
      const im = order.filter(i => i.dataset.kind === 'image').length, vd = order.length - im;
      $('[data-mt-sum]', mtf).textContent = order.length ? `${order.length} عناصر: ${im} صور و${vd} فيديوهات، بالترتيب الظاهر على كل عنصر.` : 'لم تختر أي عنصر بعد.';
    };
    box.addEventListener('change', e => {
      const i = e.target.closest('input[type=checkbox]'); if (!i) return;
      if (i.checked) { if (order.length >= 12) { i.checked = false; return toast('الحد الأقصى 12 عنصرًا', true); } order.push(i); } else order = order.filter(x => x !== i);
      paint();
    });
    const up = $('[data-mt-up]', mtf);
    if (up) up.addEventListener('change', async () => {
      const f = up.files[0]; if (!f) return;
      if (f.size > 60 * 1024 * 1024) { up.value = ''; return toast('حجم الفيديو أكبر من 60 ميغابايت', true); }
      const lab = up.closest('label'); lab.classList.add('busy');
      try {
        const r = await api('/wakala/dash/api/montage/upload', null, f);
        const l = document.createElement('label'); l.className = 'src';
        l.innerHTML = '<video muted playsinline preload="metadata"></video><i>فيديو</i><input type="checkbox" data-kind="video"><b class="ord" aria-hidden="true"></b>';
        l.querySelector('video').src = r.url; const inp = l.querySelector('input'); inp.value = r.file; inp.checked = true;
        box.prepend(l); order.push(inp); paint(); toast('تم رفع الفيديو');
      } catch (e) { toast(e.message, true); }
      finally { lab.classList.remove('busy'); up.value = ''; }
    });
    async function overlay(text, fmt, pos) {
      const [W, H] = FMT[fmt] || FMT.reel, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
      const x = cv.getContext('2d'), fs = Math.round(Math.min(W, H) * 0.07), font = `700 ${fs}px "IBM Plex Sans Arabic", "DM Sans", sans-serif`;
      try { await document.fonts.load(font, text); } catch {}
      x.font = font; x.direction = /[\u0600-\u06FF]/.test(text) ? 'rtl' : 'ltr'; x.textAlign = 'center'; x.textBaseline = 'middle';
      const maxW = W * 0.84, words = text.split(/\s+/), lines = [];
      let cur = '';
      for (const w of words) { const t = cur ? cur + ' ' + w : w; if (x.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; } else cur = t; }
      if (cur) lines.push(cur);
      const lh = fs * 1.35, bh = lines.length * lh + fs * 0.9, bw = Math.min(W * 0.92, Math.max(...lines.map(l => x.measureText(l).width)) + fs * 1.4);
      const cy = pos === 'bottom' ? H - H * 0.14 - bh / 2 : pos === 'center' ? H / 2 : H * 0.12 + bh / 2;
      x.fillStyle = 'rgba(8,14,28,.62)';
      const rx = (W - bw) / 2, ry = cy - bh / 2, rr = fs * 0.5;
      x.beginPath(); x.moveTo(rx + rr, ry); x.arcTo(rx + bw, ry, rx + bw, ry + bh, rr); x.arcTo(rx + bw, ry + bh, rx, ry + bh, rr); x.arcTo(rx, ry + bh, rx, ry, rr); x.arcTo(rx, ry, rx + bw, ry, rr); x.closePath(); x.fill();
      x.fillStyle = '#fff';
      lines.forEach((l, i) => x.fillText(l, W / 2, cy - (lines.length - 1) * lh / 2 + i * lh));
      return cv.toDataURL('image/png');
    }
    mtf.addEventListener('submit', async e => {
      e.preventDefault();
      if (!order.length) return toast('اختر صورة أو فيديو أولًا', true);
      const fd = new FormData(mtf), is = Number(fd.get('img_sec')) || 3, vs = Number(fd.get('vid_sec')) || 8, title = String(fd.get('title') || '').trim();
      const body = { format: fd.get('format'), audio: !!fd.get('audio'), title, items: order.map(i => ({ kind: i.dataset.kind, file: i.value, seconds: i.dataset.kind === 'image' ? is : vs })) };
      if (title) body.overlay = await overlay(title, body.format, fd.get('pos'));
      const r = await act($('button:last-of-type', mtf), () => api('/wakala/dash/api/montage/new', body), 'بدأ تركيب الفيديو، يستغرق دقيقة تقريبًا');
      if (r) setTimeout(() => location.reload(), 1200);
    });
  }
  document.addEventListener('click', async e => {
    const cd = e.target.closest('[data-clipdel]');
    if (cd) {
      e.preventDefault(); e.stopPropagation();
      if (!confirm('هل تريد حذف هذا الفيديو المرفوع من المكتبة؟')) return;
      const r = await act(cd, () => api('/wakala/dash/api/montage/clip/delete', { file: cd.dataset.clipdel }), 'تم حذف الفيديو');
      if (r) cd.closest('.src').remove();
      return;
    }
    const md = e.target.closest('[data-mtdel]');
    if (md) {
      if (!confirm('هل تريد حذف هذا الفيديو المركّب نهائيًا؟')) return;
      const r = await act(md, () => api('/wakala/dash/api/montage/' + md.closest('[data-mt]').dataset.mt + '/delete', {}), 'تم الحذف');
      if (r) md.closest('[data-mt]').remove();
    }
  });
  if ($$('[data-mt] .st.mute').some(x => /في الانتظار|جارٍ التركيب/.test(x.textContent))) setTimeout(() => location.reload(), 6000);
})();
