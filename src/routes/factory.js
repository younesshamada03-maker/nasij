'use strict';
const express = require('express');
const { q } = require('../db');
const { requireRole } = require('../auth');
const { h, layout, money, date, table, stat, redirectMsg, statusBadge, badge, PRODUCT_STATUS, pageArgs, pager } = require('../ui');
const L = require('../logic');
const V = require('../views');
const { saveProduct, saveVariants } = require('./common');

const r = express.Router();
r.use(requireRole('factory'));
const mine = (req, id) => q.get("SELECT * FROM products WHERE id = ? AND owner_id = ? AND owner_type = 'factory'", id, req.user.id);

r.get('/', (req, res) => {
  const id = req.user.id;
  const sold = q.get(`SELECT COALESCE(SUM(i.qty),0) n, COALESCE(SUM(i.qty * i.factory_price),0) v FROM order_items i JOIN orders o ON o.id = i.order_id JOIN products p ON p.id = i.product_id WHERE p.owner_id = ? AND o.status = 'delivered'`, id);
  const inway = q.get(`SELECT COALESCE(SUM(i.qty),0) n FROM order_items i JOIN orders o ON o.id = i.order_id JOIN products p ON p.id = i.product_id WHERE p.owner_id = ? AND o.status IN ('confirmed','packed','shipped')`, id);
  const low = q.all(`SELECT v.*, p.name, p.id pid FROM variants v JOIN products p ON p.id = v.product_id WHERE p.owner_id = ? AND v.stock <= ? ORDER BY v.stock`, id, Number(require('../db').setting('low_stock_threshold')) || 5);
  res.send(layout(req, 'الرئيسية', `
  <div class="stats">${stat('الرصيد', money(L.balance(id)), '<a href="/wallet">السحب</a>', 'brand')}${stat('قطع مسلمة', sold.n, money(sold.v))}${stat('قطع في الطريق', inway.n)}
    ${stat('منتجات معروضة', q.get("SELECT COUNT(*) c FROM products WHERE owner_id = ? AND status = 'active'", id).c)}</div>
  <div class="card"><div class="card-h"><h3>مقاسات نفدت أو قاربت على النفاد</h3><a href="/f/products">منتجاتي</a></div>
  ${table(['المنتج', 'المقاس / اللون', 'المتبقي'], low.map(v => [`<a href="/f/products/${v.pid}">${h(v.name)}</a>`, h([v.size, v.color].filter(Boolean).join(' / ')), v.stock <= 0 ? '<span class="badge b-red">نفد</span>' : `<span class="badge b-amber">${v.stock}</span>`]), 'المخزون جيد في جميع المقاسات.')}</div>`));
});

r.get('/products', (req, res) => {
  const rows = q.all(`SELECT p.*, (SELECT COALESCE(SUM(stock),0) FROM variants WHERE product_id = p.id) stock FROM products p WHERE owner_id = ? AND owner_type = 'factory' ORDER BY id DESC`, req.user.id);
  res.send(layout(req, 'الموديلات ديالي', `<div class="actions"><a class="btn" href="/f/products/new">زيد موديل</a></div>
  <div class="card">${table(['', 'الموديل', 'الثمن ديالك', 'الستوك', 'الحالة'], rows.map(p => [V.productCover(p), `<a href="/f/products/${p.id}">${h(p.name)}</a><br><small dir="ltr">${h(p.code)}</small>`, money(p.factory_price), p.stock, badge(PRODUCT_STATUS, p.status)]), 'مازال ما زدتي حتى موديل. برك على «زيد موديل».')}
  <p class="muted">كل موديل جديد كيتسنى موافقة الإدارة قبل ما يبان للبائعين.</p></div>`));
});
r.get('/products/new', (req, res) => res.send(layout(req, 'زيد موديل', V.factoryForm(req))));
r.post('/products/new', require('./common').newPhotos, (req, res) => {
  try { const id = saveProduct(req, null, 'factory'); redirectMsg(res, `/f/products/${id}`, (req.files || []).length ? `تزاد الموديل مع ${req.files.length} تصاور. الإدارة غادي تراجعو وتقبلو.` : 'تزاد الموديل. زيد التصاور لتحت، والإدارة غادي تراجعو.'); }
  catch (e) { require('./common').dropFiles(req); redirectMsg(res, '/f/products/new', e.message, true); }
});
r.get('/products/:id', (req, res) => {
  const p = mine(req, req.params.id);
  if (!p) return res.status(404).end();
  const nv = q.get('SELECT COUNT(*) c, COALESCE(SUM(stock),0) s FROM variants WHERE product_id = ?', p.id);
  res.send(layout(req, p.name, `<div class="aiw fac">
    ${p.status === 'pending' ? `<div class="fac-ok"><span class="fac-orb">✓</span><div><h2 style="margin:0;color:#fff">الموديل وصل للإدارة</h2><p class="muted" style="margin:.2rem 0 0">كتراجعو وكتقبلو، ومن بعد كيبان للبائعين فالكاتالوغ. غادي يوصلك إشعار.</p></div></div>` : ''}
    <div class="card"><div class="kv"><div><small>الحالة</small>${badge(PRODUCT_STATUS, p.status)}</div>
    <div><small>الثمن ديالك للحبة</small><b>${money(p.factory_price)}</b></div>
    <div><small>الستوك</small><b>${nv.s} حبة · ${nv.c} مقاس ولون</b></div></div>
    <p class="muted">إلا بدلتي الثمن ديالك، الموديل كيرجع للمراجعة.</p></div>
    ${V.productForm(req, p, { action: `/f/products/${p.id}`, role: 'factory' })}
    ${V.stockMatrix(req, p.id, `/f/products/${p.id}/variants`)}
    ${V.creativesBlock(req, p.id, { canUpload: true, uploadAction: `/products/${p.id}/creatives`, canDelete: true })}</div>`));
});
r.post('/products/:id', (req, res) => {
  const p = mine(req, req.params.id); if (!p) return res.status(404).end();
  try { saveProduct(req, p, 'factory'); redirectMsg(res, `/f/products/${p.id}`, 'تسجل'); } catch (e) { redirectMsg(res, `/f/products/${p.id}`, e.message, true); }
});
r.post('/products/:id/variants', (req, res) => {
  const p = mine(req, req.params.id); if (!p) return res.status(404).end();
  try { saveVariants(req, p.id); redirectMsg(res, `/f/products/${p.id}`, 'الستوك تبدل'); } catch (e) { redirectMsg(res, `/f/products/${p.id}`, e.message, true); }
});

r.get('/orders', (req, res) => {
  const { limit, offset } = pageArgs(req, 40);
  const where = 'p.owner_id = ? AND o.status IN (\'confirmed\',\'packed\',\'shipped\',\'delivered\',\'returned\')';
  const total = q.get(`SELECT COUNT(*) c FROM order_items i JOIN orders o ON o.id = i.order_id JOIN products p ON p.id = i.product_id WHERE ${where}`, req.user.id).c;
  const rows = q.all(`SELECT o.ref, o.status, o.city, o.updated_at, i.qty, i.factory_price, p.name, v.size, v.color FROM order_items i JOIN orders o ON o.id = i.order_id
    JOIN products p ON p.id = i.product_id LEFT JOIN variants v ON v.id = i.variant_id WHERE ${where} ORDER BY o.id DESC LIMIT ? OFFSET ?`, req.user.id, limit, offset);
  res.send(layout(req, 'المبيعات', `<div class="card">${table(['الطلبية', 'الموديل', 'المقاس / اللون', 'العدد', 'الفلوس ديالك', 'الحالة', 'آخر تبديل'],
    rows.map(x => [`<span dir="ltr">${h(x.ref)}</span>`, h(x.name), h([x.size, x.color].filter(Boolean).join(' / ')), x.qty, money(x.qty * x.factory_price), statusBadge(x.status), date(x.updated_at)]), 'مازال ما تباع والو.')}${pager(req, total, limit)}
    <p class="muted">الفلوس كتزاد فالرصيد ديالك ملي الطلبية كتوصل للزبون.</p></div>`));
});

// الستوك: كل المقاسات والألوان ديال الموديلات ديالي فبلاصة وحدة
r.get('/stock', (req, res) => {
  const rows = q.all(`SELECT v.*, p.name, p.code FROM variants v JOIN products p ON p.id = v.product_id WHERE p.owner_id = ? AND p.owner_type = 'factory' ORDER BY p.id DESC, v.color, v.size`, req.user.id);
  const by = new Map(); for (const v of rows) { if (!by.has(v.product_id)) by.set(v.product_id, { name: v.name, code: v.code, vs: [] }); by.get(v.product_id).vs.push(v); }
  res.send(layout(req, 'الستوك', rows.length ? `<form method="post" action="/f/stock">${require('../ui').csrfInput(req)}
  ${[...by.entries()].map(([pid, g]) => `<div class="card"><div class="card-h"><h3>${h(g.name)}</h3><small dir="ltr">${h(g.code)}</small></div>
    <div class="stock-grid">${g.vs.map(v => `<label class="stock-cell${v.stock <= 0 ? ' out' : ''}"><span>${h([v.size, v.color].filter(Boolean).join(' · ') || 'واحد')}</span><input type="number" min="0" name="v_${v.id}" value="${v.stock}" inputmode="numeric"></label>`).join('')}</div></div>`).join('')}
  <div class="actions sticky-save"><button class="btn lg">سجل الستوك</button></div></form>
  <p class="muted">المقاس اللي فيه 0 كيتطفى بوحدو عند البائعين وفصفحة البيع.</p>` : `<div class="card empty"><p>مازال ما عندك حتى موديل. <a href="/f/products/new">زيد موديل</a></p></div>`));
});
r.post('/stock', (req, res) => {
  const mineV = new Set(q.all(`SELECT v.id FROM variants v JOIN products p ON p.id = v.product_id WHERE p.owner_id = ? AND p.owner_type = 'factory'`, req.user.id).map(x => x.id));
  let n = 0;
  for (const [k, val] of Object.entries(req.body)) {
    const m = /^v_(\d+)$/.exec(k); if (!m || !mineV.has(Number(m[1]))) continue;
    const st = Math.max(0, Math.floor(Number(val) || 0));
    n += q.run('UPDATE variants SET stock = ? WHERE id = ? AND stock != ?', st, Number(m[1]), st).changes;
  }
  redirectMsg(res, '/f/stock', n ? `تبدلو ${n} ديال المقاسات` : 'ما تبدل والو');
});

module.exports = r;
