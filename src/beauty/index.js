'use strict';
// جناح الكوسميتيك والمكملات: الكتالوغ، البراندات ديال البائعين، الطلبات وGoogle Sheet
// المورد كيأكد ويوصل. الطلبات كتمشي لـ Google Sheet اللي كيربطها الأدمين مع الحساب ديالو عند المورد.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { db, q, setting, setSetting } = require('../db');
const CATALOG = require('./catalog');

const PAIR = { hair: 'mask', skin: 'niacin', dig: 'enzyme', sleep: 'calm', joint: 'shampoo', energy: 'moringa' };
const PROB = { hair: 'تساقط الشعر', skin: 'البشرة والحبوب', dig: 'الهضم والنفخة', sleep: 'النوم والتوتر', joint: 'المفاصل', energy: 'العيا والطاقة' };
const SETS = ['shampoo', 'acneserum', 'gut', 'melato']; // الـ 16 تصويرة: 4 منتجات × (المشكل، الاستعمال، النتيجة، قبل)
const KINDS = ['problem', 'use', 'result', 'ba'];
const DEFAULTS = { beauty_del: '63', beauty_lead: '2', beauty_upsell: '79', beauty_sheet_url: '', beauty_sheet_secret: '', beauty_feed_token: '' };

function cols(t) { return db.prepare(`PRAGMA table_info(${t})`).all().map(c => c.name); }
function addCol(t, c, def) { if (!cols(t).includes(c)) db.exec(`ALTER TABLE ${t} ADD COLUMN ${c} ${def}`); }

// ───── أول تشغيل: الأعمدة، الإعدادات، المورد والمنتجات ─────
function init() {
  addCol('users', 'wing', 'TEXT');
  addCol('products', 'beauty_json', 'TEXT');
  addCol('orders', 'sheet_sent', 'INTEGER NOT NULL DEFAULT 0');
  addCol('orders', 'sheet_error', 'TEXT');
  for (const [k, v] of Object.entries(DEFAULTS)) if (setting(k) == null) setSetting(k, v);
  if (!setting('beauty_sheet_secret')) setSetting('beauty_sheet_secret', crypto.randomBytes(12).toString('hex'));
  if (!setting('beauty_feed_token')) setSetting('beauty_feed_token', crypto.randomBytes(16).toString('hex'));
  // حساب داخلي للمورد (ما كيدخلش بيه حتى واحد)
  let lab = q.get("SELECT id FROM users WHERE role = 'factory' AND kind = 'beauty_lab'");
  if (!lab) {
    const r = q.run("INSERT INTO users(role, kind, name, company, password_hash, status) VALUES ('factory','beauty_lab','مختبر التجميل','مختبر التجميل',?, 'active')", 'x$' + crypto.randomBytes(24).toString('hex'));
    lab = { id: Number(r.lastInsertRowid) };
  }
  for (const x of CATALOG) {
    const code = 'BTY-' + x.id.toUpperCase();
    if (q.get('SELECT id FROM products WHERE code = ?', code)) continue;
    const meta = { key: x.id, s: x.s, t: x.t, z: x.z, dr: x.dr, win: x.win, ss_ref: '', sci_ok: 0 };
    const r = q.run(`INSERT INTO products(owner_id, owner_type, name, code, category, description, factory_price, wholesale_price, suggested_price, status, stage, market, vertical, beauty_json)
      VALUES (?, 'factory', ?, ?, ?, ?, ?, ?, ?, 'active', 'beauty', 'MA', 'cosmetics', ?)`, lab.id, x.n, code, x.p, x.d, x.buy, x.buy, x.sell, JSON.stringify(meta));
    q.run("INSERT INTO variants(product_id, size, color, sku, stock) VALUES (?, '', '', ?, 100000)", Number(r.lastInsertRowid), code);
  }
  ensureDemo();
}

// صفحة تجريبية واحدة باسم «بائع تجريبي» (حساب داخلي ما كيدخلش بيه حتى واحد)، باش الإدارة تشوف وتوري صفحة كاملة
const DEMO = { slug: 'safa-skin', pid: 'acneserum', price: 199, tpl: 'pdp', id: { name: 'Safa', tag: 'بشرة صافية كل نهار', pal: 6, font: 0, lay: 1, pat: 1, pkc: 0, seed: 'demo-safa' },
  ph: { problem: 'acneserum', use: 'acneserum', result: 'acneserum', ba: 'acneserum' } };
function ensureDemo() {
  if (q.get('SELECT 1 FROM landing_pages WHERE slug = ?', DEMO.slug)) return;
  const p = byKey(DEMO.pid); if (!p) return;
  let u = q.get("SELECT id FROM users WHERE role = 'marketer' AND email = 'demo-beauty@tajer.local'");
  if (!u) u = { id: Number(q.run("INSERT INTO users(role, name, email, password_hash, status, wing) VALUES ('marketer', 'بائع تجريبي', 'demo-beauty@tajer.local', ?, 'active', 'beauty')", 'x$' + crypto.randomBytes(24).toString('hex')).lastInsertRowid) };
  const two = Math.round(DEMO.price * 1.6 / 10) * 10 - 1;
  q.run(`INSERT INTO landing_pages(marketer_id, product_id, slug, style, lang, title, content_json, media_json, price, compare_price, offer2_price, status)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,'published')`, u.id, p.id, DEMO.slug, 'beauty', 'ar', `${DEMO.id.name} · ${p.name}`, JSON.stringify({ beauty: 1, pid: DEMO.pid, id: DEMO.id, tpl: DEMO.tpl, ph: DEMO.ph }), '[]', DEMO.price, two, two);
}
const num = k => Number(setting(k)) || 0;
const meta = p => { try { return JSON.parse(p.beauty_json || '{}'); } catch { return {}; } };
function rows(all = false) {
  return q.all(`SELECT * FROM products WHERE stage = 'beauty' ${all ? '' : "AND status = 'active'"} ORDER BY id`).map(p => ({ ...p, m: meta(p) }));
}
function byKey(key) { const p = q.get("SELECT * FROM products WHERE stage = 'beauty' AND code = ?", 'BTY-' + String(key).toUpperCase()); return p ? { ...p, m: meta(p) } : null; }
function variantOf(p) { return q.get('SELECT * FROM variants WHERE product_id = ? ORDER BY id LIMIT 1', p.id); }
// المنتج كيف كيشوفو البائع فالصفحة (P فالواجهة)
function clientProduct(p, sellers) {
  return { id: p.m.key, n: p.name, s: p.m.s, p: p.category, t: p.m.t, z: p.m.z, buy: Number(p.wholesale_price) || 0, sell: Number(p.suggested_price) || 0,
    dr: Number(p.m.dr) || 0.5, sl: sellers || 0, win: p.m.win ? 1 : 0, d: p.description || '', ok: p.m.sci_ok ? 1 : 0 };
}
function clientProducts(forBuyer = false) {
  const cnt = Object.fromEntries(q.all("SELECT product_id, COUNT(*) c FROM landing_pages WHERE style = 'beauty' GROUP BY product_id").map(r => [r.product_id, r.c]));
  // الزبون ما كيشوفش ثمن الشرا
  // كاع المنتجات (حتى المخبيين، باش المكمل ديال كل منتج يبان فالعرض)، والمخبي عليه off
  return rows(true).map(p => { const c = clientProduct(p, cnt[p.id]); if (p.status !== 'active') c.off = 1; if (forBuyer) { c.buy = 0; c.dr = 0; c.sl = 0; } return c; });
}
function sciOverrides() {
  const out = {};
  for (const p of rows(true)) if (p.m.sci && p.m.sci.c) out[p.m.key] = p.m.sci;
  return out;
}

// ───── العروض (نفس الحساب ديال الصفحة) ─────
function offers(lp, p) {
  const sell = Number(lp.price) || Number(p.suggested_price);
  const pairKey = PAIR[p.category] === p.m.key ? 'mask' : PAIR[p.category];
  const pr = byKey(pairKey);
  const list = [{ q: 1, price: sell, items: [[p, 1]] }, { q: 2, price: Math.round(sell * 1.6 / 10) * 10 - 1, items: [[p, 2]] }];
  if (pr) list.push({ q: 'pack', price: Math.round((sell + Number(pr.suggested_price)) * 0.78 / 10) * 10 - 1, items: [[p, 1], [pr, 1]] });
  return { list, pair: pr };
}

// ───── الصفحة (التسجيل، التطبيق، صفحة البيع) ─────
let PAGE = null;
function page() {
  if (!PAGE || process.env.NODE_ENV !== 'production') PAGE = fs.readFileSync(path.join(__dirname, 'page.html'), 'utf8');
  return PAGE;
}
const json = o => JSON.stringify(o).replace(/</g, '\\u003c').replace(/\u2028|\u2029/g, '');
// الألوان البرتقاليين ديال الواجهة كيولو وردي/بنفسجي (هوية الكوسميتيك فالديمو)
const BT_PINK = [[/#ffb020/gi, '#F472B6'], [/#ff8a1a|#ff9a1f|#ff7a1a/gi, '#E879B9'], [/#ff5f1f/gi, '#C084FC'], [/#ffc24d|#ffd166/gi, '#F9A8D4'], [/#ffe1b0|#ffe0a3/gi, '#FBCFE8'],
  [/rgb\(255 176 32/g, 'rgb(244 114 182'], [/rgb\(255 1[2-7]\d \d\d\//g, 'rgb(232 121 185/'], [/rgb\(255 1[2-7]\d \d\d\)/g, 'rgb(232 121 185)']];
function render(tj, { pixHead = '', pixBody = '' } = {}) {
  const base = { del: num('beauty_del'), lead: num('beauty_lead'), upsell: num('beauty_upsell'), cities: q.all("SELECT name FROM cities WHERE active = 1 AND COALESCE(market, 'MA') = 'MA' ORDER BY name").map(c => c.name),
    brands: [], orders: [], daily: [], sci: sciOverrides(), ...tj };
  // لون الكوسميتيك بحال فيديوهات الديمو (وردي) فالواجهة والداشبورد، صفحة البيع ديال البائع كتبقى بالهوية ديالها
  const pink = base.mode === 'lp' ? '' : '<style>html:root{--amb:#F472B6;--g1:#F9A8D4;--g2:#F472B6;--g3:#A78BFA}</style>';
  let html = page();
  if (pink) for (const [a, b] of BT_PINK) html = html.replace(a, b);
  return html.replace('<!--PIXHEAD-->', pixHead + pink).replace('<!--TJ-->', `<script>window.TJ=${json(base)}</script>${pixBody}`);
}

// ───── أرقام البائع ─────
const ST_IDX = { new: 0, needs_mapping: 0, out_of_stock: 0, postponed: 0, confirmed: 1, packed: 1, shipped: 2, delivered: 3, returned: 4, cancelled: 4, no_answer: 5 };
const DAYS = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
function orderProfit(o) {
  if (o.status !== 'delivered') return 0;
  const buy = q.get('SELECT COALESCE(SUM(qty * wholesale_price), 0) s FROM order_items WHERE order_id = ?', o.id).s;
  return Math.round(o.total_price - buy - (Number(o.delivery_fee) || num('beauty_del')) - num('beauty_lead'));
}
function sellerState(user) {
  const lps = q.all("SELECT * FROM landing_pages WHERE marketer_id = ? AND style = 'beauty' ORDER BY id DESC", user.id);
  const prod = Object.fromEntries(rows(true).map(p => [p.id, p]));
  const brands = [], idOf = {};
  for (const lp of lps) {
    const c = JSON.parse(lp.content_json || '{}'), p = prod[lp.product_id];
    if (!p || !c.id) continue;
    const st = q.get("SELECT COUNT(*) n, SUM(status = 'delivered') d, SUM(status IN ('delivered','returned')) f FROM orders WHERE lp_id = ?", lp.id);
    const dl = q.all("SELECT * FROM orders WHERE lp_id = ? AND status = 'delivered'", lp.id);
    const gross = dl.reduce((s, o) => s + orderProfit(o) + num('beauty_lead'), 0);
    const net = Math.round(gross - (st.n || 0) * num('beauty_lead'));
    idOf[lp.id] = c.id;
    brands.push({ lp: lp.id, slug: lp.slug, url: `/p/${lp.slug}`, pid: p.m.key, id: c.id, tpl: c.tpl || 'pdp', price: lp.price, ph: c.ph || {},
      leads: st.n || 0, del: st.d || 0, dr: st.f ? (st.d || 0) / st.f : 0, spend: 0, net, status: lp.status });
  }
  const ords = lps.length ? q.all(`SELECT o.*, (SELECT product_id FROM order_items WHERE order_id = o.id ORDER BY id LIMIT 1) pid FROM orders o
    WHERE o.marketer_id = ? AND o.lp_id IN (${lps.map(() => '?').join(',')}) ORDER BY o.id DESC LIMIT 200`, user.id, ...lps.map(l => l.id)) : [];
  const orders = ords.map(o => ({ n: o.customer_name, c: o.city, s: ST_IDX[o.status] ?? 0, t: String(o.created_at).slice(5, 16).replace('T', ' '),
    lp: o.lp_id, pid: (prod[o.pid] || {}).m ? prod[o.pid].m.key : '', idn: idOf[o.lp_id], p: o.total_price, pr: orderProfit(o), ref: o.ref }));
  const daily = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(Date.now() - i * 864e5), key = d.toISOString().slice(0, 10);
    const v = ords.filter(o => o.status === 'delivered' && String(o.delivered_at || '').slice(0, 10) === key).reduce((s, o) => s + orderProfit(o), 0);
    daily.push({ l: DAYS[d.getUTCDay()], v });
  }
  const pixels = q.get('SELECT COUNT(*) c FROM pixels WHERE marketer_id = ? AND active = 1', user.id).c;
  return { brands, orders, daily, pixels };
}

// ───── Google Sheet ─────
const HEAD = ['date', 'order_id', 'customer_name', 'phone', 'city', 'address', 'product', 'sku', 'supplier_ref', 'quantity', 'total_price', 'brand', 'seller', 'seller_phone', 'note'];
function sheetRows(o, onlyItem = 0) {
  const items = q.all(`SELECT oi.*, p.name pname, p.code, p.beauty_json FROM order_items oi LEFT JOIN products p ON p.id = oi.product_id WHERE oi.order_id = ? ${onlyItem ? 'AND oi.id = ?' : ''} ORDER BY oi.id`, o.id, ...(onlyItem ? [onlyItem] : []));
  const lp = o.lp_id ? q.get('SELECT title FROM landing_pages WHERE id = ?', o.lp_id) : null;
  const u = q.get('SELECT name, phone FROM users WHERE id = ?', o.marketer_id) || {};
  return items.map((it, i) => [String(o.created_at).replace('T', ' ').slice(0, 19), o.ref, o.customer_name, o.phone, o.city, o.address, it.pname || it.raw_title || '', it.code || '',
    (meta({ beauty_json: it.beauty_json }).ss_ref || ''), it.qty, onlyItem ? it.unit_price * it.qty : i === 0 ? o.total_price : 0, lp ? lp.title : '', u.name || '', u.phone || '', onlyItem ? 'زيادة على نفس الطلب' : i === 0 ? '' : 'نفس الطلب'].map(v => v == null ? '' : v));
}
function isBeautyOrder(o) { return !!(o && o.lp_id && q.get("SELECT 1 FROM landing_pages WHERE id = ? AND style = 'beauty'", o.lp_id)); }
async function pushSheet(orderId, onlyItem = 0) {
  const url = setting('beauty_sheet_url');
  const o = q.get('SELECT * FROM orders WHERE id = ?', orderId);
  if (!o || !isBeautyOrder(o)) return { ok: false, error: 'not beauty' };
  if (!url) { q.run('UPDATE orders SET sheet_error = ? WHERE id = ?', 'رابط الشيت ما زال ما تزادش', orderId); return { ok: false, error: 'no url' }; }
  try {
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, redirect: 'follow', signal: AbortSignal.timeout(20000),
      body: JSON.stringify({ secret: setting('beauty_sheet_secret'), headers: HEAD, rows: sheetRows(o, onlyItem) }) });
    const t = (await r.text()).slice(0, 200);
    if (!r.ok || !/^ok/.test(t.trim())) throw new Error(`HTTP ${r.status} ${t.replace(/<[^>]*>/g, ' ').trim().slice(0, 120)}`);
    q.run('UPDATE orders SET sheet_sent = 1, sheet_error = NULL WHERE id = ?', orderId);
    return { ok: true };
  } catch (e) {
    if (!o.sheet_error) require('../logic').notifyRole('admin', 'طلب ما تصيفطش للشيت', `${o.ref} · ${String(e.message || e).slice(0, 80)}`, '/admin/beauty');
    q.run('UPDATE orders SET sheet_error = ? WHERE id = ?', String(e.message || e).slice(0, 300), orderId);
    return { ok: false, error: e.message };
  }
}
async function pushPending() {
  const list = q.all("SELECT o.id FROM orders o JOIN landing_pages l ON l.id = o.lp_id WHERE l.style = 'beauty' AND o.sheet_sent = 0 ORDER BY o.id LIMIT 200");
  let ok = 0, bad = 0, err = '';
  for (const o of list) { const r = await pushSheet(o.id); if (r.ok) ok++; else { bad++; err = r.error; } }
  return { ok, bad, err };
}
// كل دقيقة: الطلبات اللي فاتو 3 دقايق وباقي ما تصيفطوش (كل طلب كيتعاود 10 مرات على الأكثر بالنهار)
let busy = false;
async function pushDue() {
  if (busy || !setting('beauty_sheet_url')) return;
  busy = true;
  try {
    const list = q.all(`SELECT o.id FROM orders o JOIN landing_pages l ON l.id = o.lp_id WHERE l.style = 'beauty' AND o.sheet_sent = 0
      AND o.created_at < datetime('now','-3 minutes') AND o.created_at > datetime('now','-2 days') ORDER BY o.id LIMIT 30`);
    for (const o of list) await pushSheet(o.id);
  } catch (e) { console.error('beauty sheet', e.message); } finally { busy = false; }
}
function start() { const t = setInterval(() => pushDue().catch(() => {}), 60e3); t.unref && t.unref(); }
function csvFeed() {
  const list = q.all("SELECT o.* FROM orders o JOIN landing_pages l ON l.id = o.lp_id WHERE l.style = 'beauty' ORDER BY o.id DESC LIMIT 2000");
  const esc = v => { const s = String(v ?? ''); return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const out = [HEAD.join(',')];
  for (const o of list.reverse()) for (const r of sheetRows(o)) out.push(r.map(esc).join(','));
  return '\ufeff' + out.join('\r\n') + '\r\n';
}
const SCRIPT = secret => `function doPost(e) {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheets()[0];
  var d = JSON.parse(e.postData.contents);
  if (d.secret !== '${secret}') return ContentService.createTextOutput('no');
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    if (sheet.getLastRow() === 0) sheet.appendRow(d.headers);
    (d.rows || []).forEach(function (r) { sheet.appendRow(r); });
  } finally { lock.releaseLock(); }
  return ContentService.createTextOutput('ok');
}`;

// ───── صفحة البيع العمومية (/p/:slug) ─────
function lpData(lp) { const c = JSON.parse(lp.content_json || '{}'); return { pid: c.pid, id: c.id, tpl: c.tpl || 'pdp', ph: c.ph || {}, price: lp.price }; }
function lpPage({ lp, product, pixels, base, thanks = null }) {
  const LP = require('../lp');
  const cid = product.code || product.id;
  const head = LP.pixelHead(pixels);
  const ev = thanks ? LP.pixelEvent(pixels, 'purchase', { value: thanks.total, currency: 'MAD', eventId: thanks.ref, contentId: cid }) : LP.pixelEvent(pixels, 'view', { value: lp.price, currency: 'MAD', contentId: cid });
  return render({ mode: 'lp', products: clientProducts(true), lp: { ...lpData(lp), action: `${base}/order`, base }, thanks },
    { pixHead: head, pixBody: ev ? `<script>${ev}</script>` : '' });
}
// الطلب: العرض 0 = علبة، 1 = جوج، 2 = الروتين (المنتج + المكمل ديالو)
function orderItems(lp, product, offerIdx) {
  const p = { ...product, m: meta(product) };
  const { list } = offers(lp, p);
  const o = list[Math.max(0, Math.min(list.length - 1, parseInt(offerIdx) || 0))];
  const lines = o.items.map(([x, n]) => ({ x, n, v: variantOf(x) })).filter(l => l.v);
  const full = lines.reduce((s, l) => s + Number(l.x === p ? lp.price : l.x.suggested_price) * l.n, 0) || o.price;
  // الثمن ديال كل سطر كيتقسم على حساب الثمن ديالو، والمجموع = ثمن العرض
  const items = lines.map(l => ({ variant_id: l.v.id, qty: l.n, unit_price: Math.round(100 * o.price * (Number(l.x === p ? lp.price : l.x.suggested_price)) / full) / 100, title: l.x.name }));
  return { total: o.price, items };
}
function upsellItem(lp, product) {
  const p = { ...product, m: meta(product) };
  const pair = offers(lp, p).pair;
  if (!pair) return null;
  const v = variantOf(pair);
  return v ? { variant_id: v.id, qty: 1, unit_price: num('beauty_upsell'), title: pair.name, pair } : null;
}

module.exports = { start, pushDue, lpPage, orderItems, upsellItem, lpData, init, PAIR, PROB, SETS, KINDS, rows, byKey, variantOf, clientProducts, offers, render, sellerState, orderProfit, pushSheet, pushPending, csvFeed, SCRIPT, HEAD, meta, num, isBeautyOrder };
