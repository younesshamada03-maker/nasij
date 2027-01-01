'use strict';
// الجزء 2: الطلبات (ولا المواعيد) بالحالات ديالهم، التوصيل، الملاحظات، والحساب.
const express = require('express');
const { q } = require('../db');
const { h } = require('../ui');
const C = require('./dash-core');

const CONF = { pending: 'جديد', progress: 'قيد المعالجة', confirmed: 'مؤكَّد', cancelled: 'ملغى' };
const SHIP = { ongoing: 'قيد التوصيل', delivered: 'تم التسليم', returned: 'مرتجع' };
const KIND = { order: 'طلب', wholesale: 'بيع بالجملة', subscription: 'اشتراك', booking: 'موعد', lead: 'طلب دراسة' };
// الحالة القديمة اللي كتبان فلوحة الإدارة
const legacy = (c, s) => s === 'delivered' ? 'delivered' : s === 'returned' ? 'returned' : s === 'ongoing' ? 'shipped' : c === 'cancelled' ? 'cancelled' : c === 'confirmed' ? 'confirmed' : c === 'progress' ? 'progress' : 'new';
const fromLegacy = o => {
  // الطلبات القديمة اللي تبدلات من لوحة الإدارة قبل الداشبورد
  if (o.confirm !== 'pending' || o.ship) return o;
  if (o.status === 'confirmed') o.confirm = 'confirmed';
  else if (o.status === 'cancelled') o.confirm = 'cancelled';
  else if (o.status === 'shipped') { o.confirm = 'confirmed'; o.ship = 'ongoing'; }
  else if (o.status === 'delivered') { o.confirm = 'confirmed'; o.ship = 'delivered'; }
  return o;
};
const FILTERS = [['all', 'الكل'], ['pending', 'جديد'], ['progress', 'قيد المعالجة'], ['confirmed', 'مؤكَّد'], ['cancelled', 'ملغى'], ['ongoing', 'قيد التوصيل'], ['delivered', 'تم التسليم'], ['returned', 'مرتجع']];
const PERIODS = { '7': 7, '30': 30, all: 0 };

function stats(st, days) {
  const rows = q.all(`SELECT * FROM wakala_orders WHERE store_id = ?${days ? " AND created_at >= datetime('now', ?)" : ''}`, ...(days ? [st.id, `-${days} days`] : [st.id])).map(fromLegacy);
  const n = rows.length, by = k => rows.filter(k);
  const conf = by(o => o.confirm === 'confirmed').length, canc = by(o => o.confirm === 'cancelled').length;
  const del = by(o => o.ship === 'delivered'), ret = by(o => o.ship === 'returned').length, ong = by(o => o.ship === 'ongoing').length;
  const decided = conf + canc, shipped = del.length + ret;
  return { n, pending: by(o => o.confirm === 'pending').length, progress: by(o => o.confirm === 'progress').length, conf, canc, ong, delivered: del.length, ret,
    revenue: del.reduce((a, o) => a + (o.total || 0), 0), waiting: by(o => o.ship === 'ongoing').reduce((a, o) => a + (o.total || 0), 0),
    confRate: decided ? Math.round(conf * 100 / decided) : null, delRate: shipped ? Math.round(del.length * 100 / shipped) : null };
}
const pct = v => (v == null ? '—' : v + '%');
const money = n => `${Number(n || 0).toLocaleString('fr-MA')} درهم`;

module.exports = function (r) {
  r.get('/wakala/dashboard/orders', (req, res) => {
    const c = C.ctxFor(req);
    if (!c) return res.redirect(req.user ? '/wakala/dashboard' : '/wakala/login');
    C.noStore(res);
    if (!c.st) return res.send(C.page(req, c, 'orders', 'الطلبات', '<section class="card"><h1>الطلبات</h1><p class="mute">لم يُنشأ موقعك بعد. ستظهر الطلبات هنا فور إطلاق الموقع.</p></section>'));
    const booking = c.d.theme === 'clinic' || c.d.theme === 'clinic2' || c.d.kind === 'salon' || c.d.kind === 'cars';
    const word = c.d.theme === 'lyne' ? 'طلبات الدراسة' : booking ? 'المواعيد' : 'الطلبات';
    const per = PERIODS[req.query.t] != null ? req.query.t : '30';
    const s = stats(c.st, PERIODS[per]);
    const f = FILTERS.find(x => x[0] === req.query.f) ? req.query.f : 'all';
    let list = q.all('SELECT * FROM wakala_orders WHERE store_id = ? ORDER BY id DESC LIMIT 300', c.st.id).map(fromLegacy);
    if (f !== 'all') list = list.filter(o => (CONF[f] ? o.confirm === f && (f !== 'confirmed' || !o.ship) : o.ship === f));
    const qs = (k, v) => { const u = new URLSearchParams({ p: c.p.id, t: per, f }); u.set(k, v); return '?' + u.toString(); };
    const card = o => {
      const items = C.json(o.items, []);
      return `<article class="card ord" data-id="${o.id}">
  <div class="oh"><b>#${o.id}</b><span class="k">${h(KIND[o.kind] || o.kind)}</span><small>${h(String(o.created_at).slice(0, 16))}</small><b class="tot">${o.total ? money(o.total) : ''}</b></div>
  <p class="who"><b>${h(o.name || '')}</b> · <a dir="ltr" href="tel:${h(String(o.phone || '').replace(/[^\d+]/g, ''))}">${h(o.phone || '')}</a>${o.phone ? ` · <a href="https://wa.me/${h(String(o.phone).replace(/\D/g, '').replace(/^0/, '212'))}" target="_blank" rel="noopener">واتساب</a>` : ''}</p>
  ${o.city || o.address || o.country ? `<p class="mute">${h([o.city, o.address, o.country].filter(Boolean).join(' · '))}</p>` : ''}
  <ul class="its">${items.map(i => `<li>${h(i.name)}${i.size ? ' · <bdi dir="ltr">' + h(i.size) + '</bdi>' : ''}${i.qty > 1 ? ' × ' + i.qty : ''}${i.price ? ` — <span>${money(i.price * (i.qty || 1))}</span>` : ''}</li>`).join('')}</ul>
  ${o.note ? `<p class="mute">ملاحظة الزبون: ${h(o.note)}</p>` : ''}
  <div class="row st" role="group" aria-label="حالة التأكيد">${Object.entries(CONF).map(([k, v]) => `<button type="button" class="chipb${o.confirm === k ? ' on' : ''}" data-set="confirm" data-v="${k}" aria-pressed="${o.confirm === k}">${v}</button>`).join('')}</div>
  <div class="row st" role="group" aria-label="حالة التوصيل"${o.confirm === 'confirmed' ? '' : ' hidden'}>${Object.entries(SHIP).map(([k, v]) => `<button type="button" class="chipb${o.ship === k ? ' on' : ''}" data-set="ship" data-v="${k}" aria-pressed="${o.ship === k}">${v}</button>`).join('')}</div>
  <label class="f nt">ملاحظاتك الداخلية<textarea rows="2" maxlength="1000" data-note>${h(o.cnote || '')}</textarea></label>
  <div class="row"><button type="button" class="btn ghost sm" data-save-note>حفظ الملاحظة</button></div>
</article>`;
    };
    res.send(C.page(req, c, 'orders', word, `
<section class="dhead"><div><p class="kick">${h(c.p.business_name)}</p><h1>${word} والمداخيل</h1></div>
<div class="row seg" role="group" aria-label="الفترة">${[['7', 'آخر 7 أيام'], ['30', 'آخر 30 يومًا'], ['all', 'كل الفترات']].map(([k, v]) => `<a class="chipb${per === k ? ' on' : ''}" href="${qs('t', k)}">${v}</a>`).join('')}</div></section>
<section class="kpis">
  <div class="card kpi"><span>${word}</span><b>${s.n}</b></div>
  <div class="card kpi"><span>طلبات مؤكَّدة</span><b>${s.conf}</b><small>نسبة التأكيد ${pct(s.confRate)}</small></div>
  <div class="card kpi"><span>طلبات مُسلَّمة</span><b>${s.delivered}</b><small>نسبة التسليم ${pct(s.delRate)}</small></div>
  <div class="card kpi big2"><span>المداخيل (الطلبات المُسلَّمة)</span><b>${money(s.revenue)}</b><small>قيد التوصيل: ${money(s.waiting)}</small></div>
  <div class="card kpi"><span>مرتجعات</span><b>${s.ret}</b></div>
  <div class="card kpi"><span>طلبات ملغاة</span><b>${s.canc}</b></div>
</section>
<nav class="row seg filt" aria-label="تصفية الطلبات">${FILTERS.map(([k, v]) => `<a class="chipb${f === k ? ' on' : ''}" href="${qs('f', k)}">${v}</a>`).join('')}</nav>
<section class="olist">${list.length ? list.map(card).join('') : `<p class="card mute">لا ${word === 'المواعيد' ? 'توجد مواعيد' : 'توجد طلبات'} في هذا التصنيف.</p>`}</section>`));
  });

  r.post('/wakala/dash/api/order/:id', express.json({ limit: '10kb' }), (req, res) => {
    const c = C.ctxFor(req);
    if (!c || !c.st) return res.status(403).json({ ok: false, error: 'ليست لديك صلاحية الوصول' });
    const o = q.get('SELECT * FROM wakala_orders WHERE id = ? AND store_id = ?', Number(req.params.id) || 0, c.st.id);
    if (!o) return res.status(404).json({ ok: false, error: 'الطلب غير موجود' });
    fromLegacy(o);
    const b = req.body || {};
    if (b.confirm && CONF[b.confirm]) { o.confirm = b.confirm; if (b.confirm !== 'confirmed') o.ship = ''; }
    if (b.ship != null && (SHIP[b.ship] || b.ship === '')) { if (o.confirm !== 'confirmed' && b.ship) return res.status(400).json({ ok: false, error: 'يجب تأكيد الطلب قبل تحديث حالة التوصيل' }); o.ship = b.ship; }
    if (b.note != null) o.cnote = C.clip(b.note, 1000);
    q.run("UPDATE wakala_orders SET confirm = ?, ship = ?, cnote = ?, status = ?, cupdated = datetime('now') WHERE id = ?", o.confirm, o.ship, o.cnote || null, legacy(o.confirm, o.ship), o.id);
    res.json({ ok: true, confirm: o.confirm, ship: o.ship });
  });
};
module.exports.stats = stats;
