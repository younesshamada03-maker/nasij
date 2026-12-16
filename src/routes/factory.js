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
  res.send(layout(req, 'منتجاتي', `<div class="actions"><a class="btn" href="/f/products/new">إضافة منتج</a></div>
  <div class="card">${table(['', 'المنتج', 'ثمن المصنع', 'المخزون', 'الحالة'], rows.map(p => [V.productCover(p), `<a href="/f/products/${p.id}">${h(p.name)}</a><br><small dir="ltr">${h(p.code)}</small>`, money(p.factory_price), p.stock, badge(PRODUCT_STATUS, p.status)]), 'لم تُضف أي منتج بعد.')}</div>`));
});
r.get('/products/new', (req, res) => res.send(layout(req, 'إضافة منتج', V.productForm(req, {}, { action: '/f/products/new', role: 'factory' }))));
r.post('/products/new', (req, res) => {
  try { const id = saveProduct(req, null, 'factory'); redirectMsg(res, `/f/products/${id}`, 'تمت الإضافة. أضف الصور والفيديوهات، وستراجع الإدارة المنتج.'); }
  catch (e) { redirectMsg(res, '/f/products/new', e.message, true); }
});
r.get('/products/:id', (req, res) => {
  const p = mine(req, req.params.id);
  if (!p) return res.status(404).end();
  res.send(layout(req, p.name, `<div class="card"><div class="kv"><div><small>الحالة</small>${badge(PRODUCT_STATUS, p.status)}</div>
    <div><small>ثمن الجملة للمسوّقين</small><b>${p.wholesale_price ? money(p.wholesale_price) : 'تحدده الإدارة'}</b></div></div>
    <p class="muted">إذا غيرت ثمن المصنع، يعود المنتج إلى المراجعة.</p></div>
    ${V.productForm(req, p, { action: `/f/products/${p.id}`, role: 'factory' })}
    ${V.variantsEditor(req, p.id, `/f/products/${p.id}/variants`)}
    ${V.creativesBlock(req, p.id, { canUpload: true, uploadAction: `/products/${p.id}/creatives`, canDelete: true })}`));
});
r.post('/products/:id', (req, res) => {
  const p = mine(req, req.params.id); if (!p) return res.status(404).end();
  try { saveProduct(req, p, 'factory'); redirectMsg(res, `/f/products/${p.id}`, 'تم الحفظ'); } catch (e) { redirectMsg(res, `/f/products/${p.id}`, e.message, true); }
});
r.post('/products/:id/variants', (req, res) => {
  const p = mine(req, req.params.id); if (!p) return res.status(404).end();
  try { saveVariants(req, p.id); redirectMsg(res, `/f/products/${p.id}`, 'تم تحديث المخزون'); } catch (e) { redirectMsg(res, `/f/products/${p.id}`, e.message, true); }
});

r.get('/orders', (req, res) => {
  const { limit, offset } = pageArgs(req, 40);
  const where = 'p.owner_id = ? AND o.status IN (\'confirmed\',\'packed\',\'shipped\',\'delivered\',\'returned\')';
  const total = q.get(`SELECT COUNT(*) c FROM order_items i JOIN orders o ON o.id = i.order_id JOIN products p ON p.id = i.product_id WHERE ${where}`, req.user.id).c;
  const rows = q.all(`SELECT o.ref, o.status, o.city, o.updated_at, i.qty, i.factory_price, p.name, v.size, v.color FROM order_items i JOIN orders o ON o.id = i.order_id
    JOIN products p ON p.id = i.product_id LEFT JOIN variants v ON v.id = i.variant_id WHERE ${where} ORDER BY o.id DESC LIMIT ? OFFSET ?`, req.user.id, limit, offset);
  res.send(layout(req, 'المبيعات', `<div class="card">${table(['الطلبية', 'المنتج', 'المقاس / اللون', 'الكمية', 'مبلغك', 'الحالة', 'آخر تحديث'],
    rows.map(x => [`<span dir="ltr">${h(x.ref)}</span>`, h(x.name), h([x.size, x.color].filter(Boolean).join(' / ')), x.qty, money(x.qty * x.factory_price), statusBadge(x.status), date(x.updated_at)]), 'لا توجد مبيعات بعد.')}${pager(req, total, limit)}
    <p class="muted">يُضاف المبلغ إلى رصيدك عند تسليم الطلبية للزبون.</p></div>`));
});

module.exports = r;
