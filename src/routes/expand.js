'use strict';
// الإدارة: الأسواق (الخليج)، الدروبشيبينغ (CJ أو أي رابط)، نقل الكتالوغ بين النسخ
const express = require('express');
const fs = require('node:fs');
const { q, tx, audit } = require('../db');
const { requireRole } = require('../auth');
const { h, layout, money, omoney, date, table, stat, csrfInput, redirectMsg, statusBadge } = require('../ui');
const L = require('../logic');
const MK = require('../markets');
const DS = require('../dropship');
const S = require('../storage');

const r = express.Router();
r.use(requireRole('admin'));
const NUM = v => new Intl.NumberFormat('ar-MA', { maximumFractionDigits: 3 }).format(Number(v) || 0);

// ═════════ الأسواق ═════════
r.get('/markets', (req, res) => {
  const rows = MK.all();
  const count = m => q.get("SELECT COUNT(*) c FROM products WHERE market = ? AND status = 'active'", m).c;
  res.send(layout(req, 'الأسواق', `
  <div class="card hint">فعّل سوقاً ليظهر للمصانع والمسوّقين. الأثمنة في كل سوق بعملته، والزبون يرى عملة بلده في صفحة البيع. الأرباح والسحوبات تُحسب بالدرهم المغربي بسعر الصرف وقت الطلبية، لذلك حدّث السعر عند تغيّره.</div>
  <form method="post" action="/admin/markets" class="card">${csrfInput(req)}
  ${table(['السوق', 'العملة', 'سعر الصرف بالدرهم', 'منتجات', 'مفعّل', ''], rows.map(m => [
    `<b>${h(m.name)}</b> <small class="muted" dir="ltr">+${h(m.phone_cc)}</small>`, `${h(m.symbol)} <small dir="ltr">${h(m.currency)}</small>`,
    m.code === 'MA' ? '1' : `<input type="number" step="0.0001" min="0" name="fx_${m.code}" value="${m.fx_to_mad}" class="w80">`,
    count(m.code), m.code === 'MA' ? '✓' : `<input type="checkbox" name="on_${m.code}" value="1"${m.active ? ' checked' : ''}>`,
    `<a href="/admin/cities?m=${m.code}">المدن والتوصيل</a>`]))}
  <div class="actions"><button class="btn">حفظ</button></div></form>`));
});
r.post('/markets', (req, res) => {
  const b = req.body;
  tx(() => { for (const m of MK.all()) if (m.code !== 'MA') q.run('UPDATE markets SET fx_to_mad = ?, active = ? WHERE code = ?', Number(b[`fx_${m.code}`]) || m.fx_to_mad, b[`on_${m.code}`] ? 1 : 0, m.code); });
  audit(req.user.id, 'markets_saved', {});
  redirectMsg(res, '/admin/markets', 'تم الحفظ');
});

// ═════════ الدروبشيبينغ ═════════
const DS_STATUS = { to_place: ['خاص يتطلب عند المورّد', 'amber'], placed: ['تطلب عند المورّد', 'blue'], problem: ['مشكل', 'red'] };
function dsForm(req, d = {}) {
  const markets = MK.all().filter(m => m.active);
  return `<form method="post" action="/admin/dropship/create" class="card form">${csrfInput(req)}
  <h3>منتج دروبشيبينغ جديد</h3>
  ${(d.images || []).length ? `<div class="thumbs-row">${d.images.map(u => `<img src="${h(u)}" alt="" loading="lazy">`).join('')}</div>` : ''}
  ${(d.images || []).map(u => `<input type="hidden" name="images" value="${h(u)}">`).join('')}
  <div class="grid2">
    <label>اسم المنتج<input name="name" required value="${h(d.name)}"></label>
    <label>السوق<select name="market">${markets.map(m => `<option value="${m.code}"${(d.market || 'MA') === m.code ? ' selected' : ''}>${h(m.name)} · ${h(m.symbol)}</option>`).join('')}</select></label>
    <label>نوع المنتج<select name="vertical">${Object.entries(MK.VERTICALS).map(([k, l]) => `<option value="${k}"${(d.vertical || 'other') === k ? ' selected' : ''}>${h(l)}</option>`).join('')}</select></label>
    <label>الصنف<input name="category" value="${h(d.category)}"></label>
    <label>المورّد<input name="supplier" value="${h(d.supplier || 'CJ')}"></label>
    <label>رابط المنتج عند المورّد<input name="supplier_url" dir="ltr" value="${h(d.supplier_url)}"></label>
    <label>كود المورّد<input name="supplier_sku" dir="ltr" value="${h(d.supplier_sku)}"></label>
    <label>ثمن المورّد بعملته <small>(${h(d.supplier_currency || 'USD')})</small><input type="number" step="0.01" min="0" name="supplier_cost" value="${h(d.supplier_cost)}"></label>
    <input type="hidden" name="supplier_currency" value="${h(d.supplier_currency || 'USD')}">
    <label>ثمن المورّد مع الشحن بعملة السوق <small>(هذا ما يُدفع للمورّد)</small><input type="number" step="0.01" min="0" name="factory_price" required value="${h(d.factory_price)}"></label>
    <label>ثمن الجملة للمسوّقين بعملة السوق<input type="number" step="0.01" min="0" name="wholesale_price" required value="${h(d.wholesale_price)}"></label>
    <label>ثمن البيع المقترح<input type="number" step="0.01" min="0" name="suggested_price" value="${h(d.suggested_price)}"></label>
  </div>
  <label>الخيارات <small>(سطر لكل خيار، بالشكل: المقاس / اللون)</small><textarea name="variants" rows="3" placeholder="M / أسود&#10;L / أسود">${h(d.variants)}</textarea></label>
  <label>الوصف<textarea name="description" rows="3">${h(d.description)}</textarea></label>
  <button class="btn">أضف للكتالوغ</button></form>`;
}
r.get('/dropship', async (req, res) => {
  const rows = DS.pending();
  const kw = String(req.query.q || '').trim();
  let found = [], err = '';
  if (kw && DS.cjEnabled()) { try { found = await DS.cjSearch(kw); } catch (e) { err = e.message; } }
  const prods = q.all("SELECT p.*, (SELECT COUNT(*) FROM order_items i WHERE i.product_id = p.id) sold FROM products p WHERE fulfillment = 'dropship' ORDER BY id DESC LIMIT 50");
  res.send(layout(req, 'الدروبشيبينغ', `
  <div class="stats">${stat('خاص تتطلب عند المورّد', rows.filter(o => (o.ds_status || 'to_place') === 'to_place' && o.status === 'confirmed').length, '', 'brand')}${stat('منتجات دروبشيبينغ', prods.length)}</div>
  <div class="card"><div class="card-h"><h3>الطلبيات المؤكدة</h3></div>
  <p class="muted">هاد الطلبيات ما كتدوزش للمخزن: كطلبها عند المورّد بعنوان الزبون، وكتكتب رقم الطلب ورقم التتبع.</p>
  ${table(['الطلبية', 'الزبون', 'المنتج', 'المبلغ', 'عند المورّد', ''], rows.map(o => [
    `<a href="/admin/orders/${o.id}" dir="ltr">${h(o.ref)}</a><br>${statusBadge(o.status)}`, `${h(o.customer_name)}<br><small dir="ltr">${h(o.phone)}</small><br><small>${h(o.city)} · ${h(o.address)}</small>`,
    L.orderItems(o.id).map(i => `${h(i.pname || i.raw_title)} <b>${h([i.size, i.color].filter(Boolean).join('/'))}</b> ×${i.qty}`).join('<br>'), omoney(o),
    `<span class="badge b-${(DS_STATUS[o.ds_status || 'to_place'] || DS_STATUS.to_place)[1]}">${h((DS_STATUS[o.ds_status || 'to_place'] || DS_STATUS.to_place)[0])}</span>${o.supplier_order_id ? `<br><small dir="ltr">${h(o.supplier_order_id)}</small>` : ''}`,
    `<form method="post" action="/admin/dropship/order/${o.id}" class="form compact">${csrfInput(req)}<input name="supplier_order_id" placeholder="رقم الطلب عند المورّد" dir="ltr" value="${h(o.supplier_order_id || '')}"><input name="tracking" placeholder="رقم التتبع" dir="ltr" value="${h(o.tracking_number || '')}"><button class="btn sm">حفظ</button></form>`]), 'لا توجد طلبيات دروبشيبينغ مؤكدة.')}</div>
  <div class="card"><h3>استيراد من CJ Dropshipping</h3>
  ${DS.cjEnabled() ? `<form method="get" class="filters"><input name="q" value="${h(kw)}" placeholder="مثلاً: hair serum، abaya، phone holder" dir="auto"><button class="btn ghost sm">ابحث</button></form>
    ${err ? `<p class="err">${h(err)}</p>` : ''}
    ${found.length ? `<div class="pgrid">${found.map(p => `<div class="pcard"><img src="${h(p.image)}" alt="" loading="lazy" style="aspect-ratio:1;object-fit:cover;width:100%"><div class="pbody"><b>${h(p.name)}</b><div class="prow"><span>ثمن CJ</span><b dir="ltr">$${NUM(p.price)}</b></div></div><a class="btn sm" href="/admin/dropship/cj/${encodeURIComponent(p.id)}">جهّزه للكتالوغ</a></div>`).join('')}</div>` : kw ? '<p class="muted">ما لقينا والو بهاد الكلمة.</p>' : ''}`
    : '<p class="muted">زيد المفتاح CJ_API_KEY فإعدادات الخادم (Render) باش يخدم البحث فـ CJ. تقدر دابا تستورد من أي رابط منتج.</p>'}
  </div>
  <form method="post" action="/admin/dropship/url" class="card form">${csrfInput(req)}<h3>استيراد من رابط منتج</h3>
    <p class="muted">رابط من AliExpress، CJ، Shopify، xPage أو أي متجر: كنقراو العنوان والصور والثمن، ومن بعد كتراجع وكتحط الأثمنة.</p>
    <label>الرابط<input name="url" dir="ltr" required placeholder="https://"></label><button class="btn ghost">اقرأ الصفحة</button></form>
  ${dsForm(req, {})}
  <div class="card"><h3>منتجات الدروبشيبينغ</h3>${table(['المنتج', 'السوق', 'المورّد', 'الجملة', 'بيعات'], prods.map(p => [`<a href="/admin/products/${p.id}">${h(p.name)}</a>`, h(MK.get(p.market).name), p.supplier_url ? `<a href="${h(p.supplier_url)}" target="_blank" rel="noopener">${h(p.supplier || 'الرابط')}</a>` : h(p.supplier || ''), `${NUM(p.wholesale_price)} ${h(MK.get(p.market).symbol)}`, p.sold]), 'ما كاين حتى منتج دروبشيبينغ.')}</div>`));
});
r.get('/dropship/cj/:pid', async (req, res) => {
  try {
    const d = await DS.cjProduct(req.params.pid);
    const imgs = [].concat(d.productImageSet || [], d.productImage ? [d.productImage] : []).filter(u => typeof u === 'string' && u.startsWith('http'));
    const variants = (d.variants || []).slice(0, 30).map(v => String(v.variantKey || v.variantNameEn || '').replace(/-/g, ' / ')).filter(Boolean).join('\n');
    res.send(layout(req, 'منتج من CJ', dsForm(req, { name: d.productNameEn, supplier: 'CJ', supplier_url: `https://cjdropshipping.com/product/-p-${d.pid}.html`, supplier_sku: d.productSku, supplier_cost: d.sellPrice, supplier_currency: 'USD', images: [...new Set(imgs)].slice(0, 8), variants, description: String(d.description || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 1500) })));
  } catch (e) { redirectMsg(res, '/admin/dropship', e.message, true); }
});
r.post('/dropship/url', async (req, res) => {
  try {
    const d = await DS.readUrl(String(req.body.url || '').trim());
    res.send(layout(req, 'منتج من رابط', dsForm(req, { name: d.title, description: d.description, images: d.images, supplier_url: req.body.url, supplier_cost: d.price, supplier_currency: d.currency || 'USD', supplier: new URL(req.body.url).hostname.replace(/^www\./, '') })));
  } catch (e) { redirectMsg(res, '/admin/dropship', e.message, true); }
});
r.post('/dropship/create', async (req, res) => {
  try {
    const pid = DS.createDropProduct(req.body, req.user.id);
    const imgs = [].concat(req.body.images || []).filter(u => /^https:\/\//.test(u));
    await DS.saveImages(pid, imgs, req.user.id);
    redirectMsg(res, `/admin/products/${pid}`, 'تزاد للكتالوغ. راجع الصور والنص، وكتب نص الصفحة من «نص صفحة البيع».');
  } catch (e) { redirectMsg(res, '/admin/dropship', e.message, true); }
});
r.post('/dropship/order/:id', (req, res) => {
  const o = q.get('SELECT * FROM orders WHERE id = ?', req.params.id);
  if (!o) return res.status(404).end();
  const sid = String(req.body.supplier_order_id || '').trim().slice(0, 80), tr = String(req.body.tracking || '').trim().slice(0, 80);
  q.run(`INSERT INTO dropship_orders(order_id, supplier_order_id, status, updated_at) VALUES (?,?,?,datetime('now'))
    ON CONFLICT(order_id) DO UPDATE SET supplier_order_id = excluded.supplier_order_id, status = excluded.status, updated_at = excluded.updated_at`, o.id, sid || null, sid ? 'placed' : 'to_place');
  if (tr && ['confirmed', 'packed'].includes(o.status)) L.setStatus(o.id, 'shipped', { userId: req.user.id, tracking: tr, note: 'أرسلها المورّد' });
  else if (tr) q.run('UPDATE orders SET tracking_number = ? WHERE id = ?', tr, o.id);
  redirectMsg(res, '/admin/dropship', 'تم الحفظ');
});

// ═════════ نقل الكتالوغ ═════════
const upload = require('multer')({ storage: require('multer').diskStorage({ destination: S.UP, filename: (q_, f, cb) => cb(null, `tmp-import-${Date.now()}`) }), limits: { fileSize: 600 * 1024 * 1024, files: 1 } });
r.get('/transfer', (req, res) => {
  const n = q.get("SELECT COUNT(*) c FROM products WHERE status = 'active' AND owner_type = 'factory'").c;
  const marketers = q.all("SELECT id, name, phone FROM users WHERE role = 'marketer' AND status = 'active' ORDER BY id DESC LIMIT 200");
  res.send(layout(req, 'نقل الكتالوغ', `
  <div class="card"><h3>تصدير</h3><p>ملف واحد فيه ${n} منتج معروض: المقاسات والمخزون والصور والفيديوهات ونص صفحة البيع.</p><a class="btn" href="/admin/transfer/export">تحميل ملف الكتالوغ</a></div>
  <form method="post" action="/admin/transfer/import?_csrf=${h(req.csrf)}" enctype="multipart/form-data" class="card form"><h3>استيراد</h3>
    <p class="muted">المنتجات اللي عندها نفس الكود كتبقى كيف هي وما كتتعاودش.</p>
    <label>ملف الكتالوغ (.json)<input type="file" name="file" accept=".json,application/json" required></label>
    <label>صفحات البيع الجاهزة لحساب المسوّق <small>(اختياري: كتتزاد كمسودات)</small><select name="marketer_id"><option value="">بلا صفحات</option>${marketers.map(m => `<option value="${m.id}">${h(m.name)} · ${h(m.phone || '')}</option>`).join('')}</select></label>
    <button class="btn">استورد</button></form>`));
});
r.get('/transfer/export', (req, res) => {
  const data = require('../transfer').exportCatalog();
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="nasij-catalog-${new Date().toISOString().slice(0, 10)}.json"`);
  res.send(JSON.stringify(data));
});
r.post('/transfer/import', upload.single('file'), (req, res) => {
  if (!req.file) return redirectMsg(res, '/admin/transfer', 'اختر الملف', true);
  try {
    const data = JSON.parse(fs.readFileSync(req.file.path, 'utf8'));
    const out = require('../transfer').importCatalog(data, { adminId: req.user.id, marketerId: Number(req.body.marketer_id) || null });
    redirectMsg(res, '/admin/products', `تزادو ${out.products} منتج و${out.files} ملف${out.pages ? ` و${out.pages} صفحة` : ''}${out.skipped ? `، و${out.skipped} كانو من قبل` : ''}`);
  } catch (e) { redirectMsg(res, '/admin/transfer', e.message, true); }
  finally { fs.rm(req.file.path, () => {}); }
});

module.exports = r;
