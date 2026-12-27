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
    const j = await r.json().catch(() => ({ ok: false, error: 'وقع مشكل (' + r.status + ')' }));
    if (!r.ok || !j.ok) throw new Error(j.error || 'وقع مشكل');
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
        const r = await act(b, () => api('/wakala/dash/api/order/' + id, { [k]: v }), 'تسجل');
        if (!r) return;
        $$('[data-set="confirm"]', card).forEach(x => { const on = x.dataset.v === r.confirm; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on); });
        $$('[data-set="ship"]', card).forEach(x => { const on = x.dataset.v === r.ship; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on); });
        const shipRow = $$('[data-set="ship"]', card)[0]; if (shipRow) shipRow.parentElement.hidden = r.confirm !== 'confirmed';
        return;
      }
      const sv = e.target.closest('[data-save-note]');
      if (sv) act(sv, () => api('/wakala/dash/api/order/' + id, { note: $('[data-note]', card).value }), 'تسجلات الملاحظة');
    });
  });

  // ═════════ السيت: المنتوجات ═════════
  $$('.prod').forEach(card => {
    const pid = card.dataset.pid;
    card.addEventListener('click', async e => {
      if (e.target.closest('[data-z-add]')) {
        const box = e.target.closest('.sizes'), row = document.createElement('div');
        row.className = 'szr';
        row.innerHTML = '<input aria-label="الحجم" data-z="l" maxlength="60"><input aria-label="الثمن" data-z="price" type="number" min="0" step="1" dir="ltr"><input aria-label="الثمن القديم" data-z="old" type="number" min="0" step="1" dir="ltr" placeholder="قديم"><button type="button" class="btn line sm" data-z-del aria-label="حيد هاد الحجم">×</button>';
        box.insertBefore(row, e.target.closest('[data-z-add]'));
        $('input', row).focus(); return;
      }
      if (e.target.closest('[data-z-del]')) { e.target.closest('.szr').remove(); return; }
      const save = e.target.closest('[data-save-prod]');
      if (save) {
        const body = { pid, L };
        $$('[data-k]', card).forEach(i => { body[i.dataset.k] = i.value; });
        body.sizes = $$('.szr', card).map(r => ({ l: $('[data-z="l"]', r).value, price: $('[data-z="price"]', r).value, old: $('[data-z="old"]', r).value }));
        return act(save, () => api('/wakala/dash/api/site/product', body), 'تسجل المنتوج');
      }
      const mv = e.target.closest('[data-move]');
      if (mv) { const r = await act(mv, () => api('/wakala/dash/api/site/product/move', { pid, dir: Number(mv.dataset.move) })); if (r) location.reload(); return; }
      const del = e.target.closest('[data-del-prod]');
      if (del) {
        if (!confirm('تحيد هاد المنتوج من السيت؟ تقدر ترجعو من «النسخ القديمة».')) return;
        const r = await act(del, () => api('/wakala/dash/api/site/product/delete', { pid }), 'تحيد');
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
        toast('تبدلات التصويرة');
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
      toast('تزاد المنتوج'); setTimeout(() => location.reload(), 600);
    });
  });
  // الكتبة
  $$('.tf').forEach(tf => {
    const b = $('[data-save-text]', tf);
    b.addEventListener('click', () => {
      const i = $('input,textarea', tf);
      act(b, () => api('/wakala/dash/api/site/text', { path: tf.dataset.path, L, value: i.value }), 'تسجلات');
    });
  });
  // تبديل تصويرة فالسيت
  $$('[data-replace-photo]').forEach(inp => inp.addEventListener('change', async () => {
    const f = inp.files[0]; if (!f) return;
    const fig = inp.closest('[data-key]'), lb = inp.closest('label'); lb.classList.add('busy');
    try { await upload(f, '?key=' + encodeURIComponent(fig.dataset.key), true); $('img', fig).src = URL.createObjectURL(f); toast('تبدلات التصويرة فالسيت'); }
    catch (e) { toast(e.message, true); }
    lb.classList.remove('busy'); inp.value = '';
  }));
  // الألوان
  const df = $('[data-design]');
  if (df) {
    df.addEventListener('submit', e => {
      e.preventDefault();
      const vars = {}; $$('input[type=color]', df).forEach(i => { vars[i.name] = i.value; });
      act($('button', df), () => api('/wakala/dash/api/site/design', { vars }), 'تسجلو الألوان. شوف السيت.');
    });
    const rs = $('[data-design-reset]', df);
    rs.addEventListener('click', () => {
      $$('input[type=color]', df).forEach(i => { i.value = i.dataset.def; });
      act(rs, () => api('/wakala/dash/api/site/design', { vars: {} }), 'رجعو الألوان الأصلية');
    });
  }
  // الرجوع لنسخة قديمة
  $$('[data-revert]').forEach(b => b.addEventListener('click', async () => {
    if (!confirm('ترجع السيت كيف كان قبل هاد التبديل؟')) return;
    const r = await act(b, () => api('/wakala/dash/api/site/revert', { rev: Number(b.dataset.revert) }), 'رجع السيت');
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
        const wait = add('a wait', 'كنخدم على الطلب ديالك…');
        for (let i = 0; i < 200; i++) {
          await new Promise(r => setTimeout(r, 2500));
          const r = await fetch(url('/wakala/dash/api/agent/' + j.job), { credentials: 'same-origin' }).then(x => x.json()).catch(() => null);
          if (!r || r.status === 'running') continue;
          wait.remove();
          if (r.status === 'done') {
            add('a', r.reply, { small: '−' + r.costTxt + (r.changes && r.changes.length ? ' · ' + r.changes.length + ' تبديلات' : '') });
            const w = $('.wal.mini b'); if (w && r.balance) w.textContent = r.balance;
          } else add('a err', r.error || 'ما قدرتش نكمل.');
          break;
        }
      } catch (e2) { toast(e2.message, true); }
      busy(send, false);
    });
    ta.addEventListener('keydown', e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) askf.requestSubmit(); });
    // الهضرة: التعرف على الصوت ديال المتصفح (Chrome / Safari)
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { mic.title = 'المتصفح ديالك ما كيدعمش الهضرة، كتب'; mic.addEventListener('click', () => toast('المتصفح ديالك ما كيدعمش الهضرة. جرب Chrome ولا كتب.', true)); }
    else {
      let rec = null, base = '';
      mic.addEventListener('click', () => {
        if (rec) { rec.stop(); return; }
        rec = new SR(); rec.lang = $('#micl').value; rec.interimResults = true; rec.continuous = true;
        base = ta.value ? ta.value.trim() + ' ' : '';
        rec.onresult = ev => { let t = ''; for (let i = 0; i < ev.results.length; i++) t += ev.results[i][0].transcript; ta.value = base + t; };
        rec.onerror = ev => { if (ev.error === 'not-allowed') toast('خاص تعطي الإذن للميكرو', true); };
        rec.onend = () => { rec = null; mic.classList.remove('on'); mic.setAttribute('aria-pressed', 'false'); mic.textContent = '🎙️ هضر'; };
        rec.start(); mic.classList.add('on'); mic.setAttribute('aria-pressed', 'true'); mic.textContent = '⏹ وقف';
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
      priceEl.innerHTML = ''; [['الثمن: ', r.priceTxt], [' · الرصيد ديالك: ', r.balance]].forEach(([a, b]) => { priceEl.append(a); const x = document.createElement('bdi'); x.dir = 'ltr'; x.textContent = b; priceEl.append(x); });
      go.hidden = !r.enough;
      if (!r.enough) toast('الرصيد ما كافيش لهاد الخدمة. شارجي الرصيد.', true);
    });
    gen.addEventListener('submit', async e => {
      e.preventDefault();
      if (!quoted) return est.click();
      const r = await act(go, () => api('/wakala/dash/api/media/run', { ...body(), price: quoted }));
      if (!r) return;
      toast('بدات الخدمة. تقدر تخرج وترجع، غادي تلقاها هنا.');
      go.hidden = true; priceEl.textContent = ''; quoted = 0;
      const list = $('[data-jobs]'); const em = list.querySelector('p.mute'); if (em) em.remove();
      const ph = document.createElement('figure'); ph.className = 'card pic job'; ph.dataset.job = r.job; ph.dataset.status = 'running';
      ph.innerHTML = '<div class="ph running"></div><figcaption><small class="mute">كيتصاوب…</small></figcaption>';
      list.prepend(ph); poll(ph);
    });
    const poll = async fig => {
      for (let i = 0; i < 360; i++) {
        await new Promise(r => setTimeout(r, 5000));
        const r = await fetch(url('/wakala/dash/api/media/job/' + fig.dataset.job), { credentials: 'same-origin' }).then(x => x.json()).catch(() => null);
        if (!r || r.status === 'running') continue;
        const t = document.createElement('div'); t.innerHTML = r.html; const n = t.firstElementChild;
        fig.replaceWith(n); bindJob(n);
        if (r.status === 'done') toast(kind === 'image' ? 'التصويرة واجدة' : 'الفيديو واجد'); else toast('ما خدماتش، الفلوس رجعو للرصيد', true);
        return;
      }
    };
    const bindJob = fig => {
      const s = $('[data-assign]', fig);
      if (s) s.addEventListener('change', async () => {
        if (!s.value) return;
        await act(s, () => api('/wakala/dash/api/media/assign', { job: Number(fig.dataset.job), pid: s.value }), 'ولات التصويرة ديال المنتوج فالسيت');
        s.value = '';
      });
    };
    $$('[data-job]').forEach(f => { bindJob(f); if (f.dataset.status === 'running') poll(f); });
  }

  // ═════════ الإعلانات ═════════
  $$('[data-ads-disconnect]').forEach(b => b.addEventListener('click', async () => {
    if (!confirm('تفصل هاد الكونط من الداشبورد؟')) return;
    const r = await act(b, () => api('/wakala/dash/api/ads/disconnect', { platform: b.dataset.adsDisconnect }), 'تفصل');
    if (r) setTimeout(() => location.reload(), 500);
  }));
  const adf = $('[data-ad-new]');
  if (adf) adf.addEventListener('submit', async e => {
    e.preventDefault();
    const fd = new FormData(adf), b = {};
    for (const [k, v] of fd.entries()) if (k !== 'media') b[k] = v;
    b.media = fd.getAll('media');
    const r = await act($('button:last-of-type', adf), () => api('/wakala/dash/api/ads/new', b), 'كتصاوب الحملة فـMeta…');
    if (r) setTimeout(() => location.reload(), 1500);
  });
  $$('[data-camp]').forEach(card => {
    card.addEventListener('click', async e => {
      const b = e.target.closest('[data-camp-set]'); if (!b) return;
      const on = b.dataset.campSet === 'ACTIVE';
      if (on && !confirm('تشغل الحملة؟ Meta غادي يبدا يصرف من الكارط ديالك على حساب الميزانية اللي حطيتي.')) return;
      const r = await act(b, () => api('/wakala/dash/api/ads/' + card.dataset.camp + '/status', { status: b.dataset.campSet }), on ? 'الحملة خدامة' : 'الحملة واقفة');
      if (r) setTimeout(() => location.reload(), 600);
    });
  });
  if ($('[data-camp] .st.mute') && /كتصاوب/.test(($('[data-camp] .st.mute') || {}).textContent || '')) setTimeout(() => location.reload(), 8000);
})();
