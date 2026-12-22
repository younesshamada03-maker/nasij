'use strict';
// واجهة التأكيد + واجهة المخزن والتغليف
const express = require('express');
const { q, setting, num, tx } = require('../db');
const { requireRole } = require('../auth');
const { h, layout, money, omoney, date, table, stat, csrfInput, redirectMsg, statusBadge, badge, PRODUCT_STATUS } = require('../ui');
const L = require('../logic');
const V = require('../views');
const { createShipment, deliveryConfigured } = require('../integrations');

const r = express.Router();

// ═════════ التأكيد ═════════
const QUEUE = `o.status IN ('new','no_answer','postponed') AND o.self_confirmed = 0 AND (o.postponed_to IS NULL OR o.postponed_to <= ?)`;
r.get('/agent', requireRole('agent', 'admin'), (req, res) => {
  const now = new Date().toISOString();
  const rows = q.all(`SELECT o.*, u.name mname FROM orders o JOIN users u ON u.id = o.marketer_id WHERE ${QUEUE} ORDER BY (o.status = 'new') DESC, o.id ASC LIMIT 100`, now);
  const waiting = q.get(`SELECT COUNT(*) c FROM orders o WHERE ${QUEUE}`, now).c;
  const later = q.get("SELECT COUNT(*) c FROM orders WHERE status = 'postponed' AND postponed_to > ?", now).c;
  const mine = q.get(`SELECT SUM(status NOT IN ('new','no_answer','postponed')) done, COUNT(*) n FROM orders WHERE agent_id = ? AND date(updated_at) = date('now')`, req.user.id);
  const today = q.get(`SELECT COUNT(*) n, SUM(e.status='confirmed') c, SUM(e.status='cancelled') x FROM order_events e WHERE e.user_id = ? AND e.created_at >= date('now') AND e.status IN ('confirmed','cancelled','no_answer','postponed')`, req.user.id);
  res.send(layout(req, req.user.role === 'admin' ? 'الطلبيات' : 'التأكيد', `${V.ordersTabs(req)}
  <div class="stats">${stat('في الانتظار', waiting, later ? `${later} مؤجلة لوقت لاحق` : '')}${stat('اتصالاتي اليوم', today.n || 0)}${stat('أكدت اليوم', today.c || 0, '', 'brand')}${stat('ألغيت اليوم', today.x || 0)}</div>
  <div class="actions"><a class="btn lg" href="/agent/next">ابدأ: الطلبية التالية</a></div>
  <div class="card">${table(['الطلبية', 'الزبون', 'المدينة', 'الثمن', 'الحالة', 'المحاولات', 'دخلت'], rows.map(o => [
    `<a href="/agent/${o.id}" dir="ltr">${h(o.ref)}</a>`, `${h(o.customer_name)}<br><a dir="ltr" href="tel:${h(o.phone)}">${h(o.phone)}</a>`, h(o.city), omoney(o), statusBadge(o.status), o.attempts, `<small>${date(o.created_at)}</small>`]), 'لا توجد أي طلبية في الانتظار.')}${waiting > rows.length ? `<p class="muted">تظهر أول ${rows.length} طلبية. استعمل «الطلبية التالية» للمتابعة.</p>` : ''}</div>`));
});
r.get('/agent/next', requireRole('agent', 'admin'), (req, res) => {
  const now = new Date().toISOString();
  const o = q.get(`SELECT o.id FROM orders o WHERE ${QUEUE} AND (o.agent_id IS NULL OR o.agent_id = ? OR o.updated_at < datetime('now','-20 minutes')) ORDER BY (o.status = 'new') DESC, o.attempts ASC, o.id ASC LIMIT 1`, now, req.user.id);
  if (!o) return redirectMsg(res, '/agent', 'انتهت كل الطلبيات، أحسنت!');
  q.run("UPDATE orders SET agent_id = ?, updated_at = datetime('now') WHERE id = ?", req.user.id, o.id);
  res.redirect(`/agent/${o.id}?flow=1`);
});
r.get('/agent/:id', requireRole('agent', 'admin'), (req, res) => {
  const o = q.get('SELECT * FROM orders WHERE id = ?', req.params.id);
  if (!o) return res.status(404).end();
  const max = num('max_call_attempts');
  const quick = ['new', 'no_answer', 'postponed'].includes(o.status) ? `<div class="card quick">
    <form method="post" action="/orders/${o.id}/status" class="form">${csrfInput(req)}<input type="hidden" name="next" value="1">
      <div class="status-btns big">
        <button name="status" value="confirmed" class="btn st-confirmed">✓ مؤكد</button>
        <button name="status" value="no_answer" class="btn st-no_answer">لا يجيب${o.attempts + 1 >= max ? ' (آخر محاولة)' : ''}</button>
        <button name="status" value="postponed" class="btn st-postponed">مؤجل</button>
        <button name="status" value="cancelled" class="btn st-cancelled" data-confirm="إلغاء الطلبية؟">✕ ملغى</button>
      </div>
      <div class="grid2"><label>ملاحظة<input name="note" placeholder="سبب الإلغاء أو ملاحظة للتوصيل"></label><label>تأجيل إلى<input type="datetime-local" name="postponed_to"></label></div>
    </form><p class="muted">غيّر المقاس أو العنوان من الخانات أدناه قبل التأكيد إذا طلب الزبون ذلك. ${o.attempts + 1 >= max ? 'هذه آخر محاولة حسب الإعدادات.' : ''}</p></div>` : '';
  res.send(layout(req, 'تأكيد ' + o.ref, quick + V.orderView(req, o, { role: req.user.role === 'admin' ? 'admin' : 'agent' })));
});

// ═════════ المخزن والتغليف ═════════
r.get('/warehouse', requireRole('warehouse', 'admin'), (req, res) => {
  const PRE = `EXISTS (SELECT 1 FROM order_items i JOIN products p ON p.id = i.product_id WHERE i.order_id = o.id AND p.stage IN ('lab','validated','producing'))`;
  const DS = `EXISTS (SELECT 1 FROM order_items i JOIN products p ON p.id = i.product_id WHERE i.order_id = o.id AND p.fulfillment = 'dropship')`;
  const confirmed = q.all(`SELECT o.* FROM orders o WHERE status = 'confirmed' AND NOT ${PRE} AND NOT ${DS} ORDER BY confirmed_at ASC`);
  const dsWait = q.get(`SELECT COUNT(*) c FROM orders o WHERE status = 'confirmed' AND ${DS}`).c;
  const preWait = q.get(`SELECT COUNT(*) c FROM orders o WHERE status = 'confirmed' AND ${PRE}`).c;
  const packed = q.all(`SELECT o.* FROM orders o WHERE status = 'packed' ORDER BY updated_at ASC`);
  const itemsTxt = id => L.orderItems(id).map(i => `${h(i.pname || i.raw_title)} <b>${h([i.size, i.color].filter(Boolean).join('/'))}</b> ×${i.qty}`).join('<br>');
  res.send(layout(req, req.user.role === 'admin' ? 'الطلبيات' : 'التغليف والإرسال', `${V.ordersTabs(req)}
  <div class="stats">${stat('للتغليف', confirmed.length, '', 'brand')}${stat('جاهزة للإرسال', packed.length)}${stat('خرجت اليوم', q.get("SELECT COUNT(*) c FROM orders WHERE date(shipped_at) = date('now')").c)}${preWait ? stat('طلبات مسبقة كتسنى المعمل', preWait) : ''}${dsWait ? stat('يرسلها المورّد', dsWait, req.user.role === 'admin' ? '<a href="/admin/dropship">الدروبشيبينغ</a>' : '') : ''}</div>
  ${deliveryConfigured() ? '' : `<div class="card hint">الربط الأوتوماتيكي مع ${h(setting('delivery_provider'))} لم يُفعَّل بعد (نحتاج إلى الوثائق ومفتاح الـ API الخاص بهم). حالياً يُدخَل رقم التتبع يدوياً، ويُطبع الملصق من هنا.</div>`}
  <form method="post" action="/warehouse/bulk" class="card">${csrfInput(req)}
    <div class="card-h"><h3>1. مؤكدة: للتغليف</h3><label class="check"><input type="checkbox" data-check-all="c"> تحديد الكل</label></div>
    ${table(['', 'الطلبية', 'المنتجات', 'المدينة', 'المبلغ للتحصيل', 'الملصق'], confirmed.map(o => [`<input type="checkbox" name="ids" value="${o.id}" data-group="c">`, (req.user.role === 'admin' ? `<a href="/admin/orders/${o.id}" dir="ltr">${h(o.ref)}</a>` : `<span dir="ltr">${h(o.ref)}</span>`), itemsTxt(o.id), h(o.city), omoney(o), o.label_printed ? '<span class="badge b-green">طبعت</span>' : '—']), 'لا توجد طلبيات مؤكدة.')}
    <div class="actions"><button name="act" value="labels" class="btn" formtarget="_blank">طباعة الملصق</button><button name="act" value="pack" class="btn ghost">تم التغليف</button></div>
  </form>
  <form method="post" action="/warehouse/ship" class="card">${csrfInput(req)}
    <div class="card-h"><h3>2. مغلفة: تسليم لشركة التوصيل</h3><label class="check"><input type="checkbox" data-check-all="p"> تحديد الكل</label></div>
    ${table(['', 'الطلبية', 'الزبون', 'المدينة', 'رقم التتبع'], packed.map(o => [`<input type="checkbox" name="ids" value="${o.id}" data-group="p">`, `<span dir="ltr">${h(o.ref)}</span>`, h(o.customer_name), h(o.city),
      `<input name="tracking_${o.id}" value="${h(o.tracking_number)}" dir="ltr" placeholder="${deliveryConfigured() ? 'تلقائي' : 'أدخل رقم التتبع'}">`]), 'لا توجد طلبيات مغلفة.')}
    <div class="actions"><button class="btn">تسليم لـ ${h(setting('delivery_provider'))}</button><button name="act" value="labels" formaction="/warehouse/bulk" formtarget="_blank" class="btn ghost">إعادة طباعة الملصق</button></div>
  </form>`));
});

r.post('/warehouse/bulk', requireRole('warehouse', 'admin'), (req, res) => {
  const ids = [].concat(req.body.ids || []).map(Number).filter(Boolean);
  if (!ids.length) return redirectMsg(res, '/warehouse', 'اختر طلبية على الأقل', true);
  if (req.body.act === 'labels') {
    for (const id of ids) q.run('UPDATE orders SET label_printed = 1 WHERE id = ?', id);
    return res.send(labelsPage(ids));
  }
  let n = 0;
  for (const id of ids) { try { L.setStatus(id, 'packed', { userId: req.user.id, note: 'تم التغليف' }); n++; } catch {} }
  redirectMsg(res, '/warehouse', `تم تغليف ${n} طلبية`);
});

r.post('/warehouse/ship', requireRole('warehouse', 'admin'), async (req, res) => {
  const ids = [].concat(req.body.ids || []).map(Number).filter(Boolean);
  if (!ids.length) return redirectMsg(res, '/warehouse', 'اختر طلبية على الأقل', true);
  let ok = 0; const errs = [];
  for (const id of ids) {
    const o = q.get('SELECT * FROM orders WHERE id = ?', id);
    if (!o || o.status !== 'packed') continue;
    let tracking = String(req.body[`tracking_${id}`] || '').trim();
    if (!tracking && deliveryConfigured()) {
      const rs = await createShipment(o, L.orderItems(id));
      if (rs.ok) tracking = rs.tracking; else { errs.push(`${o.ref}: ${rs.error}`); continue; }
    }
    if (!tracking) { errs.push(`${o.ref}: رقم التتبع ناقص`); continue; }
    try { L.setStatus(id, 'shipped', { userId: req.user.id, tracking, note: `سلمت لـ ${setting('delivery_provider')} · ${tracking}` }); ok++; }
    catch (e) { errs.push(`${o.ref}: ${e.message}`); }
  }
  redirectMsg(res, '/warehouse', `خرجت ${ok} طلبية${errs.length ? ' · مشاكل: ' + errs.join(' | ') : ''}`, ok === 0 && errs.length > 0);
});

// ملصق بباركود Code128
function code128(text) {
  const P = ['212222','222122','222221','121223','121322','131222','122213','122312','132212','221213','221312','231212','112232','122132','122231','113222','123122','123221','223211','221132','221231','213212','223112','312131','311222','321122','321221','312212','322112','322211','212123','212321','232121','111323','131123','131321','112313','132113','132311','211313','231113','231311','112133','112331','132131','113123','113321','133121','313121','211331','231131','213113','213311','213131','311123','311321','331121','312113','312311','332111','314111','221411','431111','111224','111422','121124','121421','141122','141221','112214','112412','122114','122411','142112','142211','241211','221114','413111','241112','134111','111242','121142','121241','114212','124112','124211','411212','421112','421211','212141','214121','412121','111143','111341','131141','114113','114311','411113','411311','113141','114131','311141','411131','211412','211214','211232','2331112'];
  const codes = [104]; let sum = 104;
  [...String(text)].forEach((ch, i) => { const c = Math.max(0, Math.min(94, ch.charCodeAt(0) - 32)); codes.push(c); sum += c * (i + 1); });
  codes.push(sum % 103, 106);
  let x = 10, bars = '';
  for (const c of codes) { const w = P[c]; for (let i = 0; i < w.length; i++) { const n = Number(w[i]) * 2; if (i % 2 === 0) bars += `<rect x="${x}" y="0" width="${n}" height="60"/>`; x += n; } }
  return `<svg class="barcode" viewBox="0 0 ${x + 10} 60" preserveAspectRatio="none">${bars}</svg>`;
}
function labelsPage(ids) {
  const name = h(setting('platform_name'));
  const labels = ids.map(id => {
    const o = q.get('SELECT * FROM orders WHERE id = ?', id); if (!o) return '';
    const items = L.orderItems(id);
    return `<div class="label">
      <div class="lh"><b>${name}</b><span>${h(setting('delivery_provider'))}</span></div>
      ${code128(o.tracking_number || o.ref)}<div class="lref" dir="ltr">${h(o.tracking_number || o.ref)}</div>
      <div class="lto"><b>${h(o.customer_name)}</b><span dir="ltr">${h(o.phone)}</span><span><b>${h(o.city)}</b> · ${h(o.address)}</span></div>
      <div class="litems">${items.map(i => `${h(i.pname || i.raw_title)} · ${h([i.size, i.color].filter(Boolean).join('/'))} ×${i.qty}`).join('<br>')}</div>
      <div class="lcod">المبلغ للتحصيل: <b>${omoney(o)}</b></div>
      ${o.notes ? `<div class="lnote">${h(o.notes)}</div>` : ''}
      <div class="lfoot" dir="ltr">${h(o.ref)} · ${date(o.created_at, false)}</div></div>`;
  }).join('');
  return `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>ملصق</title><link rel="stylesheet" href="/static/style.css?v=${require('../assetver')}"></head>
  <body class="labels-page"><div class="noprint actions"><button class="btn" onclick="print()">طباعة</button></div><div class="labels">${labels}</div><script>setTimeout(()=>print(),400)</script></body></html>`;
}

const RETURN_REASONS = ['الزبون ما جاوبش الموزع', 'الزبون بدّل رأيو', 'المقاس ما جاش', 'الجودة ما عجباتوش', 'العنوان غالط', 'ما كانش عندو الفلوس', 'سبب آخر'];
r.get('/warehouse/returns', requireRole('warehouse', 'admin'), (req, res) => {
  const rows = q.all("SELECT * FROM orders WHERE status = 'returned' AND return_received = 0 ORDER BY returned_at ASC");
  const done = q.all("SELECT * FROM orders WHERE status = 'returned' AND return_received = 1 ORDER BY returned_at DESC LIMIT 30");
  res.send(layout(req, req.user.role === 'admin' ? 'الطلبيات' : 'المرتجعات', `${V.ordersTabs(req)}<div class="card"><h3>في انتظار الاستلام في المخزن</h3><p class="muted">اختر سبب الرجوع قبل تأكيد الاستلام، باش تبان الأسباب فلوحة الإدارة.</p>
  ${table(['الطلبية', 'الزبون', 'المنتجات', 'رقم التتبع', ''], rows.map(o => [`<span dir="ltr">${h(o.ref)}</span>`, h(o.customer_name), L.orderItems(o.id).map(i => `${h(i.pname)} ${h([i.size, i.color].filter(Boolean).join('/'))} ×${i.qty}`).join('<br>'), `<span dir="ltr">${h(o.tracking_number)}</span>`,
    `<form method="post" action="/warehouse/returns/${o.id}" class="inline">${csrfInput(req)}<select name="reason" aria-label="سبب الرجوع">${RETURN_REASONS.map(x => `<option${x === o.return_reason ? ' selected' : ''}>${h(x)}</option>`).join('')}</select><button class="btn sm">استلمت السلعة</button></form>`]), 'لا توجد مرتجعات في الانتظار.')}
  <p class="muted">عند تأكيد الاستلام، تعود السلعة إلى المخزون تلقائياً.</p></div>
  <div class="card"><h3>آخر المرتجعات المستلمة</h3>${table(['الطلبية', 'الزبون', 'السبب', 'تاريخ الرجوع'], done.map(o => [`<span dir="ltr">${h(o.ref)}</span>`, h(o.customer_name), h(o.return_reason || '—'), date(o.returned_at)]))}</div>`));
});
r.post('/warehouse/returns/:id', requireRole('warehouse', 'admin'), (req, res) => {
  try { const rr = RETURN_REASONS.includes(req.body.reason) ? req.body.reason : null; if (rr) q.run('UPDATE orders SET return_reason = ? WHERE id = ?', rr, Number(req.params.id)); L.receiveReturn(Number(req.params.id), req.user.id); redirectMsg(res, '/warehouse/returns', 'تم إرجاع السلعة للمخزون'); }
  catch (e) { redirectMsg(res, '/warehouse/returns', e.message, true); }
});

r.get('/warehouse/stock', requireRole('warehouse', 'admin'), (req, res) => {
  const s = req.query.s || '';
  const rows = q.all(`SELECT v.*, p.name, p.code, p.status pstatus, p.owner_type, u.name owner FROM variants v JOIN products p ON p.id = v.product_id JOIN users u ON u.id = p.owner_id
    ${s ? 'WHERE p.name LIKE ? OR p.code LIKE ? OR v.sku LIKE ?' : ''} ORDER BY (p.status = 'awaiting_stock') DESC, p.name, v.color, v.size LIMIT 500`, ...(s ? [`%${s}%`, `%${s}%`, `%${s}%`] : []));
  res.send(layout(req, 'المخزون', `<form class="filters" method="get"><input name="s" value="${h(s)}" placeholder="بحث بالاسم أو الكود أو SKU"><button class="btn ghost sm">بحث</button></form>
  <form method="post" action="/warehouse/stock" class="card">${csrfInput(req)}
  ${table(['المنتج', 'المالك', 'المقاس / اللون', 'SKU', 'المخزون'], rows.map(v => [`${h(v.name)}<br>${badge(PRODUCT_STATUS, v.pstatus)}`, `${h(v.owner)}${v.owner_type === 'marketer_own' ? ' <span class="badge b-purple">منتج مسوّق</span>' : ''}`, h([v.size, v.color].filter(Boolean).join(' / ')), `<span dir="ltr">${h(v.sku)}</span>`, `<input type="number" min="0" name="stock_${v.id}" value="${v.stock}" class="w80">`]))}
  <label class="check"><input type="checkbox" name="activate" value="1"> تفعيل المنتجات الخاصة التي وصلت سلعتها (في انتظار وصول السلعة ← معروض)</label>
  <div class="actions"><button class="btn">حفظ المخزون</button></div></form>`));
});
r.post('/warehouse/stock', requireRole('warehouse', 'admin'), (req, res) => {
  const changed = new Set();
  tx(() => {
    for (const [k, val] of Object.entries(req.body)) {
      const m = k.match(/^stock_(\d+)$/); if (!m) continue;
      const v = q.get('SELECT * FROM variants WHERE id = ?', m[1]); if (!v) continue;
      const n = Math.max(0, parseInt(val) || 0);
      if (n !== v.stock) { q.run('UPDATE variants SET stock = ? WHERE id = ?', n, v.id); changed.add(v.product_id); if (n <= num('low_stock_threshold')) L.checkStockAlerts(v.id); }
    }
    if (req.body.activate) {
      for (const p of q.all("SELECT * FROM products WHERE status = 'awaiting_stock'")) {
        const st = q.get('SELECT COALESCE(SUM(stock),0) s FROM variants WHERE product_id = ?', p.id).s;
        if (st > 0 && changed.has(p.id)) { q.run("UPDATE products SET status = 'active' WHERE id = ?", p.id); L.notify(p.owner_id, 'وصلت سلعتك وتم تفعيل المنتج', `${p.name} · ${st} قطعة`, `/m/own/${p.id}`); }
      }
    }
  });
  redirectMsg(res, '/warehouse/stock', `تم تحديث ${changed.size} منتج`);
});

module.exports = r;
