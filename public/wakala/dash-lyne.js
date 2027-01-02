// داشبورد LYNE MEDICAL: العملاء المحتملون، المشاريع، عروض الأسعار، وبريفيو Instagram
(function () {
  'use strict';
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  const P = document.body.dataset.p;
  const CSRF = (document.querySelector('meta[name="csrf"]') || {}).content || '';
  const url = u => u + (u.includes('?') ? '&' : '?') + 'p=' + encodeURIComponent(P);
  const BASE = document.body.dataset.base || '/wakala/dashboard';
  const go = u => { location.href = url(u.replace(/^\/wakala\/dashboard/, BASE)); };
  let tt;
  function toast(msg, bad) { const t = $('#toast'); if (!t) return; t.textContent = msg; t.className = 'toast on' + (bad ? ' bad' : ''); clearTimeout(tt); tt = setTimeout(() => { t.className = 'toast'; }, bad ? 5000 : 2400); }
  async function api(u, body) {
    const r = await fetch(url(u), { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'x-csrf-token': CSRF }, body: JSON.stringify(body || {}) });
    const j = await r.json().catch(() => ({ ok: false, error: 'حدث خطأ (' + r.status + ')' }));
    if (!r.ok || !j.ok) throw new Error(j.error || 'حدث خطأ');
    return j;
  }
  async function act(btn, fn, ok) { if (btn) { btn.disabled = true; btn.classList.add('busy'); } try { const r = await fn(); if (ok) toast(ok); return r; } catch (e) { toast(e.message, true); } finally { if (btn) { btn.disabled = false; btn.classList.remove('busy'); } } }
  const fmt = n => Math.round(n).toLocaleString('fr-FR').replace(/\u202f/g, '\u00a0');

  // القائمة فالتيليفون
  const more = $('#lxmore');
  $$('[data-lx-menu]').forEach(b => b.addEventListener('click', () => {
    const open = more.hidden; more.hidden = !open;
    $$('[data-lx-menu]').forEach(x => x.setAttribute('aria-expanded', String(open)));
    document.body.style.overflow = open ? 'hidden' : '';
  }));

  // الأرقام كتطلع بالحركة
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  $$('[data-count]').forEach(el => {
    const to = Number(el.dataset.count) || 0; if (reduce || !to) return;
    const t0 = performance.now(), d = 900;
    const step = t => { const k = Math.min(1, (t - t0) / d), e = 1 - Math.pow(1 - k, 3); el.textContent = fmt(to * e); if (k < 1) requestAnimationFrame(step); };
    el.textContent = '0'; requestAnimationFrame(step);
  });

  // ── العملاء: تغيير المرحلة (القائمة + السحب فالبيسي)
  async function setStage(id, stage, el) { return act(el, () => api('/wakala/dash/api/lyne/lead/' + id + '/stage', { stage }), 'تم تحديث المرحلة'); }
  $$('.lx-lead [data-stage]').forEach(s => s.addEventListener('change', async () => {
    const card = s.closest('[data-lead]');
    if (await setStage(card.dataset.lead, s.value, s)) setTimeout(() => location.reload(), 450);
  }));
  const board = $('[data-board]');
  if (board) {
    let drag = null;
    $$('.lx-lead', board).forEach(c => {
      c.addEventListener('dragstart', e => { drag = c; c.classList.add('drag'); e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setData('text/plain', c.dataset.lead); } catch (x) {} });
      c.addEventListener('dragend', () => { c.classList.remove('drag'); $$('.lx-col', board).forEach(x => x.classList.remove('over')); });
    });
    $$('.lx-col', board).forEach(col => {
      col.addEventListener('dragover', e => { if (!drag) return; e.preventDefault(); col.classList.add('over'); });
      col.addEventListener('dragleave', () => col.classList.remove('over'));
      col.addEventListener('drop', async e => {
        e.preventDefault(); col.classList.remove('over'); if (!drag) return;
        const from = drag.closest('.lx-col'); if (from === col) return;
        const zone = $('.lx-drop', col), empty = $('.lx-empty', zone); if (empty) empty.remove();
        zone.prepend(drag); const sel = $('[data-stage]', drag); if (sel) sel.value = col.dataset.col;
        const card = drag; drag = null;
        if (!(await setStage(card.dataset.lead, col.dataset.col))) location.reload();
        else $$('.lx-col', board).forEach(x => { const n = $$('.lx-lead', x).length; const sp = $('h3 span', x); if (sp) sp.textContent = n; });
      });
    });
  }

  // ── صفحة العميل
  const lp = $('[data-lead-page]');
  if (lp) {
    const id = lp.dataset.leadPage;
    $$('[data-set-stage]', lp).forEach(b => b.addEventListener('click', async () => {
      if (await setStage(id, b.dataset.setStage, b)) { $$('[data-set-stage]', lp).forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', String(x === b)); }); setTimeout(() => location.reload(), 500); }
    }));
    const lf = $('[data-lead-form]');
    if (lf) lf.addEventListener('submit', async e => { e.preventDefault(); const f = new FormData(lf); if (await act($('button', lf), () => api('/wakala/dash/api/lyne/lead/' + id, Object.fromEntries(f)), 'تم الحفظ')) setTimeout(() => location.reload(), 500); });
    const nf = $('[data-note]');
    if (nf) nf.addEventListener('submit', async e => { e.preventDefault(); if (await act($('button', nf), () => api('/wakala/dash/api/lyne/lead/' + id + '/note', { text: nf.text.value }), 'تمت إضافة الملاحظة')) setTimeout(() => location.reload(), 400); });
    const tp = $('[data-to-project]');
    if (tp) tp.addEventListener('click', async () => { const r = await act(tp, () => api('/wakala/dash/api/lyne/lead/' + id + '/project', {}), 'تم إنشاء مشروع العيادة'); if (r) setTimeout(() => go('/wakala/dashboard/projects/' + r.id + '/edit'), 600); });
  }

  // ── المشاريع
  const pf = $('[data-proj-form]');
  if (pf) pf.addEventListener('submit', async e => {
    e.preventDefault(); const b = Object.fromEntries(new FormData(pf)); if (pf.dataset.projForm) b.id = pf.dataset.projForm;
    const r = await act($('button:last-of-type', pf), () => api('/wakala/dash/api/lyne/project', b), 'تم الحفظ'); if (r) setTimeout(() => go('/wakala/dashboard/projects/' + r.id), 500);
  });
  const dp = $('[data-del-proj]');
  if (dp && pf) dp.addEventListener('click', async () => { if (!confirm('هل تريد حذف هذا المشروع نهائيًا؟')) return; if (await act(dp, () => api('/wakala/dash/api/lyne/project/' + pf.dataset.projForm + '/delete', {}), 'تم الحذف')) setTimeout(() => go('/wakala/dashboard/projects'), 400); });
  const pj = $('[data-proj]');
  if (pj) {
    const id = pj.dataset.proj;
    $$('[data-phase]').forEach(li => {
      const i = Number(li.dataset.phase), b = $('[data-toggle]', li), n = $('[data-pnote]', li);
      b.addEventListener('click', async () => {
        const on = !li.classList.contains('done');
        const r = await act(b, () => api('/wakala/dash/api/lyne/project/' + id + '/phase', { i, done: on }), on ? 'أُنجزت المرحلة' : 'أُعيد فتح المرحلة');
        if (r) setTimeout(() => location.reload(), 350);
      });
      let last = n.value;
      n.addEventListener('change', async () => { if (n.value === last) return; last = n.value; await act(null, () => api('/wakala/dash/api/lyne/project/' + id + '/phase', { i, note: n.value }), 'حُفظت الملاحظة'); });
    });
    const an = $('[data-pnote-add]');
    if (an) an.addEventListener('submit', async e => { e.preventDefault(); if (await act($('button', an), () => api('/wakala/dash/api/lyne/project/' + id + '/note', { text: an.text.value }), 'تمت الإضافة')) setTimeout(() => location.reload(), 400); });
  }

  // ── عروض الأسعار: حساب مباشر
  const qf = $('[data-quote-form]');
  if (qf) {
    const box = $('[data-lines]', qf);
    const money = n => fmt(n) + ' درهم';
    const calc = () => {
      let ht = 0;
      $$('.lx-line', box).forEach(l => { const t = (Number($('[name=qty]', l).value) || 0) * (Number($('[name=unit]', l).value) || 0); ht += t; $('[data-lt]', l).textContent = money(t); });
      const disc = ht * Math.min(100, Number(qf.discount.value) || 0) / 100, base = ht - disc, tva = base * (Number(qf.tva.value) || 0) / 100;
      const T = { ht, disc, tva, ttc: base + tva };
      Object.entries(T).forEach(([k, v]) => { const el = $(`[data-t=${k}]`, qf); if (el) el.textContent = (k === 'disc' && v ? '− ' : '') + money(v); });
    };
    qf.addEventListener('input', calc);
    box.addEventListener('click', e => { const d = e.target.closest('[data-del-line]'); if (!d) return; if ($$('.lx-line', box).length > 1) d.closest('.lx-line').remove(); calc(); });
    $('[data-add-line]', qf).addEventListener('click', () => {
      const n = $('.lx-line', box).cloneNode(true); $$('input', n).forEach(i => { i.value = i.name === 'qty' ? 1 : i.name === 'unit' ? 0 : ''; });
      box.append(n); $('[name=label]', n).focus(); calc();
    });
    qf.addEventListener('submit', async e => {
      e.preventDefault();
      const b = { client: qf.client.value, client_phone: qf.client_phone.value, client_city: qf.client_city.value, valid_days: qf.valid_days.value, discount: qf.discount.value, tva: qf.tva.value, notes: qf.notes.value, order_id: qf.order_id.value, cproject_id: qf.cproject_id.value };
      b.lines = $$('.lx-line', box).map(l => ({ label: $('[name=label]', l).value, qty: $('[name=qty]', l).value, unit: $('[name=unit]', l).value }));
      if (qf.dataset.quoteForm) b.id = qf.dataset.quoteForm;
      const r = await act($('button:last-of-type', qf), () => api('/wakala/dash/api/lyne/quote', b), 'تم حفظ عرض السعر'); if (r) setTimeout(() => go('/wakala/dashboard/quotes/' + r.id), 500);
    });
    calc();
  }
  const qd = $('[data-quote]');
  const dq = $('[data-del-quote]');
  if (qd && dq) dq.addEventListener('click', async () => { if (!confirm('هل تريد حذف عرض السعر هذا نهائيًا؟')) return; if (await act(dq, () => api('/wakala/dash/api/lyne/quote/' + qd.dataset.quote + '/delete', {}), 'تم الحذف')) setTimeout(() => go('/wakala/dashboard/quotes'), 400); });
  if (qd) $$('[data-qstatus]', qd).forEach(b => b.addEventListener('click', async () => {
    if (await act(b, () => api('/wakala/dash/api/lyne/quote/' + qd.dataset.quote + '/status', { status: b.dataset.qstatus }), 'تم تحديث الحالة')) $$('[data-qstatus]', qd).forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', String(x === b)); });
  }));

  // ── Instagram: البريفيو كيتبدل مع الاختيار والنص
  const igf = $('[data-ig-new]'), pv = $('.igprev');
  if (igf && pv) {
    const im = $('.im', pv), cap = $('.cap', pv);
    const upd = () => {
      const r = $('input[name=media]:checked', igf);
      if (r) { const m = r.closest('.src').querySelector('img,video'); if (m) { const c = m.cloneNode(); if (c.tagName === 'VIDEO') { c.autoplay = true; c.loop = true; c.muted = true; c.playsInline = true; } im.replaceChildren(c); } }
      cap.textContent = igf.caption.value || 'نص المنشور يظهر هنا…';
    };
    igf.addEventListener('change', upd); igf.addEventListener('input', upd);
  }

  // ── وكيل واتساب: التجربة
  const sim = $('[data-wa-sim]');
  if (sim) {
    const box = $('[data-wa-sim-msgs]'); let sid = sessionStorage.getItem('wa-sid') || '', busy = false;
    const tm = () => { const d = new Date(); return ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2); };
    const add = (t, cls) => { const m = document.createElement('div'); m.className = 'wab ' + cls; const p = document.createElement('p'); p.dir = 'auto'; p.textContent = t; p.style.whiteSpace = 'pre-wrap'; const sm = document.createElement('small'); sm.textContent = tm(); m.append(p, sm); box.appendChild(m); box.scrollTop = box.scrollHeight; };
    const typing = on => { let t = $('.wa-typing', box); if (on && !t) { t = document.createElement('div'); t.className = 'wa-typing'; t.innerHTML = '<i></i><i></i><i></i>'; box.appendChild(t); box.scrollTop = box.scrollHeight; } else if (!on && t) t.remove(); };
    sim.addEventListener('submit', async e => {
      e.preventDefault(); const t = sim.t.value.trim(); if (!t || busy) return; busy = true; add(t, 'out'); sim.t.value = '';
      try {
        const r = await api('/wakala/dash/api/wa/sim', { t, sid }); sid = r.sid; sessionStorage.setItem('wa-sid', sid);
        for (const x of r.replies) { typing(true); await new Promise(z => setTimeout(z, 700 + Math.min(1400, x.length * 6))); typing(false); add(x, 'in'); }
      } catch (err) { typing(false); toast(err.message, true); }
      busy = false; sim.t.focus();
    });
    const rs = $('[data-wa-reset]'); if (rs) rs.addEventListener('click', () => { sid = ''; sessionStorage.removeItem('wa-sid'); $$('.wab,.wa-typing', box).forEach(x => x.remove()); sim.t.focus(); });
  }
  document.addEventListener('click', async e => {
    const m = e.target.closest('[data-wa-mode]');
    if (m) { const r = await act(m, () => api('/wakala/dash/api/wa/' + m.dataset.waMode + '/mode', { to: m.dataset.to }), 'تم'); if (r) setTimeout(() => location.reload(), 500); return; }
    const del = e.target.closest('[data-watch-del]');
    if (del) { if (!confirm('هل تريد حذف هذا المنافس من المتابعة؟')) return; const r = await act(del, () => api('/wakala/dash/api/watch/' + del.closest('[data-watch]').dataset.watch + '/delete', {}), 'تم الحذف'); if (r) del.closest('[data-watch]').remove(); return; }
    const run = e.target.closest('[data-watch-run]');
    if (run) {
      const est = await act(run, () => api('/wakala/dash/api/watch/run', {}));
      if (!est) return;
      if (est.demo) { toast('تم تحديث المنشورات'); return setTimeout(() => location.reload(), 900); }
      if (!est.enough) return toast('رصيدك غير كافٍ (' + est.priceTxt + ')', true);
      if (!confirm('ستُخصم ' + est.priceTxt + ' من رصيدك لجلب آخر منشورات المنافسين. هل تريد المتابعة؟')) return;
      const r = await act(run, () => api('/wakala/dash/api/watch/run', { confirm: 1 }), 'تم جلب المنشورات');
      if (r) setTimeout(() => location.reload(), 900);
    }
  });
  document.querySelectorAll('.wa-thread').forEach(t => { t.scrollTop = t.scrollHeight; });
  const rep = $('[data-wa-reply]');
  if (rep) rep.addEventListener('submit', async e => {
    e.preventDefault(); const t = rep.t.value.trim(); if (!t) return;
    if (!confirm('demo' in rep.dataset ? 'نسخة العرض: يُضاف الرد إلى المحادثة ولا يُرسل أي شيء فعليًا. متابعة؟' : 'سيُرسل هذا الرد الآن من رقم واتساب LYNE. هل تريد الإرسال؟')) return;
    const r = await act($('button', rep), () => api('/wakala/dash/api/wa/' + rep.dataset.waReply + '/reply', { t }), 'تم الإرسال');
    if (r) setTimeout(() => location.reload(), 600);
  });
  const cf = $('[data-wa-cfg]');
  if (cf) cf.addEventListener('submit', async e => {
    e.preventDefault(); const fd = new FormData(cf), b = Object.fromEntries(fd.entries());
    b.report_on = !!fd.get('report_on'); b.agent_on = !!fd.get('agent_on');
    const r = await act(e.submitter, () => api('/wakala/dash/api/wa/cfg', b), 'تم الحفظ');
    if (r) setTimeout(() => location.reload(), 600);
  });
  $$('[data-rdv-st]').forEach(sel => sel.addEventListener('change', async () => {
    const li = sel.closest('[data-rdv]'); const r = await act(sel, () => api('/wakala/dash/api/rdv/' + li.dataset.rdv, { status: sel.value }), 'تم تحديث الموعد');
    if (r) setTimeout(() => location.reload(), 500);
  }));
  const wa = $('[data-watch-add]');
  if (wa) wa.addEventListener('submit', async e => {
    e.preventDefault(); const b = Object.fromEntries(new FormData(wa).entries());
    const r = await act($('button', wa), () => api('/wakala/dash/api/watch/add', b), 'تمت الإضافة');
    if (r) setTimeout(() => location.reload(), 500);
  });
  const dr = $('[data-demo-reset]');
  if (dr) dr.addEventListener('click', async () => { if (!confirm('إعادة إنشاء بيانات العرض؟')) return; const r = await act(dr, () => api('/wakala/dash/api/demo/reset', {}), 'تمت الإعادة'); if (r) setTimeout(() => location.reload(), 600); });
  const ld = $('[data-lead-del]');
  if (ld) ld.addEventListener('click', async () => { if (!confirm('هل تريد حذف هذا الطلب نهائيًا؟')) return; const r = await act(ld, () => api('/wakala/dash/api/lyne/lead/' + ld.dataset.leadDel + '/delete', {}), 'تم حذف الطلب'); if (r) setTimeout(() => go('/wakala/dashboard/leads'), 600); });
})();
