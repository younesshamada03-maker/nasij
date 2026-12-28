'use strict';
// منطق المنصة: الطلبيات، المخزون، الأرباح، السحوبات، الإشعارات.
const crypto = require('node:crypto');
const { q, tx, setting, num, audit } = require('./db');

const round = n => Math.round((Number(n) || 0) * 100) / 100;

// ───────────── الإشعارات ─────────────
function notify(userId, title, body = '', link = '') {
  if (!userId) return;
  q.run('INSERT INTO notifications(user_id, title, body, link) VALUES (?,?,?,?)', userId, title, body, link);
  sendWhatsApp(userId, `${title}${body ? '\n' + body : ''}`).catch(() => {});
}
function notifyRole(role, title, body = '', link = '') {
  for (const u of q.all("SELECT id FROM users WHERE role = ? AND status = 'active'", role)) notify(u.id, title, body, link);
}
// واتساب: معطل افتراضياً. يحتاج رقم WhatsApp Business API (Meta Cloud API).
// الرسائل التي تبدأ منا (خارج 24 ساعة من آخر رسالة من المستعمل) تحتاج نموذجاً معتمداً: whatsapp_template بمتغير واحد.
function waNumber(p) {
  let d = String(p || '').replace(/[^\d]/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  if (/^0[5-7]\d{8}$/.test(d)) d = '212' + d.slice(1);
  return d.length >= 10 ? d : '';
}
function whatsappReady() { return setting('whatsapp_enabled') === '1' && !!setting('whatsapp_phone_id') && !!setting('whatsapp_api_token'); }
async function sendWhatsApp(userId, text) {
  const u = q.get('SELECT whatsapp, phone FROM users WHERE id = ?', userId);
  return sendWaTo(u && (u.whatsapp || u.phone), text);
}
// إرسال لأي رقم: داخل 24 ساعة من آخر رسالة من الزبون نص عادي، وإلا نموذج معتمد من Meta بمتغير واحد
async function sendWaTo(phone, text, { template, freeText = false } = {}) {
  if (!whatsappReady()) return { ok: false, status: 'not_configured' };
  const to = waNumber(phone);
  if (!to) return { ok: false, status: 'no_number' };
  const base = setting('whatsapp_api_url') || 'https://graph.facebook.com/v21.0';
  const tpl = freeText ? '' : (template || setting('whatsapp_template'));
  const body = tpl
    ? { messaging_product: 'whatsapp', to, type: 'template', template: { name: tpl, language: { code: setting('whatsapp_template_lang') || 'ar' }, components: [{ type: 'body', parameters: [{ type: 'text', text: String(text).replace(/[\r\n\t]+/g, ' · ').replace(/ {4,}/g, ' ').slice(0, 1000) }] }] } }
    : { messaging_product: 'whatsapp', to, type: 'text', text: { body: String(text).slice(0, 4000) } };
  try {
    const res = await fetch(`${base}/${setting('whatsapp_phone_id')}/messages`, {
      method: 'POST', headers: { Authorization: `Bearer ${setting('whatsapp_api_token')}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
    if (!res.ok) return { ok: false, status: 'failed', http: res.status, error: (await res.text()).slice(0, 300) };
    const j = await res.json().catch(() => ({}));
    return { ok: true, status: 'sent', id: (j.messages && j.messages[0] && j.messages[0].id) || null };
  } catch (e) { return { ok: false, status: 'failed', error: e.message }; }
}

// ملخص كل ساعة على واتساب للمسوّقين الذين فعّلوه
function hourlyDigestText(userId) {
  const since = new Date(Date.now() - 3600e3).toISOString().replace('T', ' ').slice(0, 19);
  const cnt = (w, ...p) => q.get(`SELECT COUNT(*) n FROM orders WHERE marketer_id = ? AND ${w}`, userId, ...p).n;
  const ev = st => q.get('SELECT COUNT(*) n FROM order_events e JOIN orders o ON o.id = e.order_id WHERE o.marketer_id = ? AND e.status = ? AND e.created_at >= ?', userId, st, since).n;
  const today = q.get("SELECT COUNT(*) n, SUM(status IN ('confirmed','packed','shipped','delivered')) c FROM orders WHERE marketer_id = ? AND created_at >= date('now')", userId);
  const top = q.all("SELECT title, views, orders_count FROM landing_pages WHERE marketer_id = ? AND status = 'published' ORDER BY orders_count DESC LIMIT 3", userId);
  return [`${setting('platform_name')}: آخر ساعة`,
    `طلبيات جديدة: ${cnt('created_at >= ?', since)} · مؤكدة: ${ev('confirmed')} · مسلمة: ${ev('delivered')} · مرتجعة: ${ev('returned')}`,
    `اليوم: ${today.n || 0} طلبية، منها ${today.c || 0} مؤكدة`,
    ...top.map(t => `${t.title}: ${t.views} زيارة، ${t.orders_count} طلبية`)].join('\n');
}
async function runHourlyDigests() {
  if (!whatsappReady()) return 0;
  const due = q.all("SELECT id FROM users WHERE role = 'marketer' AND status = 'active' AND wa_hourly = 1 AND (wa_last_digest IS NULL OR wa_last_digest <= datetime('now', '-59 minutes'))");
  for (const u of due) {
    q.run("UPDATE users SET wa_last_digest = datetime('now') WHERE id = ?", u.id);
    await sendWhatsApp(u.id, hourlyDigestText(u.id));
  }
  return due.length;
}

// ───────────── أدوات ─────────────
function genRef() {
  const d = new Date();
  const ymd = `${String(d.getUTCFullYear()).slice(2)}${String(d.getUTCMonth() + 1).padStart(2, '0')}${String(d.getUTCDate()).padStart(2, '0')}`;
  return `KH${ymd}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}
function genToken(n = 20) { return crypto.randomBytes(n).toString('hex'); }
function normPhone(p) {
  // الأرقام العربية (٠-٩ و۰-۹) كتولي عادية، والرقم بلا 0 فاللول كنزيدوه
  let s = String(p || '').replace(/[٠-٩]/g, d => d.charCodeAt(0) - 0x660).replace(/[۰-۹]/g, d => d.charCodeAt(0) - 0x6f0).replace(/[^\d+]/g, '');
  if (s.startsWith('+212')) s = '0' + s.slice(4);
  else if (s.startsWith('00212')) s = '0' + s.slice(5);
  else if (s.startsWith('212') && s.length === 12) s = '0' + s.slice(3);
  else if (/^[5-7]\d{8}$/.test(s)) s = '0' + s;
  return s;
}
function cityFee(city) {
  // مدينة ما معروفاش ولا بلا ثمن فالمغرب: الثمن الافتراضي (الإدارة تقدر تبدلو)، ماشي 0
  const def = Number(setting('default_delivery_fee')) || require('./cities-ma').OTHER;
  if (!city) return def;
  const c = q.get('SELECT delivery_fee, market FROM cities WHERE name = ? COLLATE NOCASE', String(city).trim());
  if (!c) return def;
  if (c.market && c.market !== 'MA') return Number(c.delivery_fee);
  return Number(c.delivery_fee) || def;
}

// إيجاد المقاس/اللون من الكود (SKU) أو كود المنتج + المقاس + اللون
function findVariant({ sku, product_code, size, color, variant_id }) {
  if (variant_id) return q.get('SELECT v.*, p.owner_id, p.owner_type, p.status pstatus FROM variants v JOIN products p ON p.id = v.product_id WHERE v.id = ?', variant_id);
  if (sku) {
    const v = q.get('SELECT v.*, p.owner_id, p.owner_type, p.status pstatus FROM variants v JOIN products p ON p.id = v.product_id WHERE v.sku = ? COLLATE NOCASE', String(sku).trim());
    if (v) return v;
    product_code = product_code || sku;
  }
  if (product_code) {
    const p = q.get('SELECT * FROM products WHERE code = ? COLLATE NOCASE', String(product_code).trim());
    if (!p) return null;
    const vs = q.all('SELECT v.*, ? owner_id, ? owner_type, ? pstatus FROM variants v WHERE product_id = ?', p.owner_id, p.owner_type, p.status, p.id);
    const norm = s => String(s || '').trim().toLowerCase();
    let v = vs.find(x => norm(x.size) === norm(size) && norm(x.color) === norm(color));
    if (!v && vs.length === 1) v = vs[0];
    if (!v && size && !color) v = vs.find(x => norm(x.size) === norm(size));
    return v || null;
  }
  return null;
}

// ───────────── إنشاء طلبية ─────────────
// items: [{sku, product_code, size, color, variant_id, qty, unit_price, title}]
function createOrder(data) {
  return tx(() => {
    if (data.store_id && data.external_id) {
      const ex = q.get('SELECT id FROM orders WHERE store_id = ? AND external_id = ?', data.store_id, String(data.external_id));
      if (ex) return { id: ex.id, duplicate: true };
    }
    const ref = genRef();
    const fee = cityFee(data.city);
    // السوق ديال الطلبية من أول منتج فيها (المغرب أو الخليج)
    const v0 = (data.items || []).length ? findVariant(data.items[0]) : null;
    const pm = v0 ? (q.get('SELECT market FROM products WHERE id = ?', v0.product_id) || {}).market : null;
    const mk = require('./markets').get(data.market || pm || 'MA');
    const r = q.run(`INSERT INTO orders(ref, marketer_id, store_id, source, external_id, customer_name, phone, city, address, notes, total_price, delivery_fee, raw_payload, market, currency, fx)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      ref, data.marketer_id, data.store_id || null, data.source || 'manual', data.external_id ? String(data.external_id) : null,
      data.customer_name || '', mk.code === 'MA' ? normPhone(data.phone) : require('./markets').localPhone(data.phone, mk.code), (data.city || '').trim(), data.address || '', data.notes || '',
      round(data.total_price), fee, data.raw_payload ? String(data.raw_payload).slice(0, 20000) : null, mk.code, mk.currency, Number(mk.fx_to_mad) || 1);
    const orderId = Number(r.lastInsertRowid);
    let unmatched = false, sum = 0;
    for (const it of data.items || []) {
      const qty = Math.max(1, parseInt(it.qty) || 1);
      const v = findVariant(it);
      let product = null;
      if (v) product = q.get('SELECT * FROM products WHERE id = ?', v.product_id);
      const allowed = product && product.status === 'active' &&
        (product.owner_type === 'factory' || product.owner_id === data.marketer_id);
      if (!allowed) unmatched = true;
      const unit = round(it.unit_price);
      sum += unit * qty;
      q.run(`INSERT INTO order_items(order_id, product_id, variant_id, raw_sku, raw_title, qty, unit_price, wholesale_price, factory_price, service_fee)
        VALUES (?,?,?,?,?,?,?,?,?,?)`, orderId, allowed ? product.id : null, allowed ? v.id : null,
        it.sku || it.product_code || null, it.title || null, qty, unit,
        allowed && product.owner_type === 'factory' ? product.wholesale_price : 0,
        allowed && product.owner_type === 'factory' ? product.factory_price : 0,
        allowed && product.owner_type === 'marketer_own' ? product.service_fee : 0);
    }
    if (!data.items || !data.items.length) unmatched = true;
    if (!Number(data.total_price) && sum) q.run('UPDATE orders SET total_price = ? WHERE id = ?', round(sum), orderId);
    event(orderId, 'new', `طلبية جديدة (${sourceLabel(data.source)})`, data.user_id);
    notify(data.marketer_id, 'طلبية جديدة', `${ref} · ${data.customer_name || ''} · ${data.city || ''}`, (q.get('SELECT role FROM users WHERE id = ?', data.marketer_id) || {}).role === 'factory' ? '/f/orders' : `/m/orders/${orderId}`);
    if (unmatched) {
      setStatusInner(orderId, 'needs_mapping', { note: 'كود المنتج غير موجود أو غير متاح لهذا الحساب', force: true });
    } else if (data.self_confirmed) {
      q.run('UPDATE orders SET self_confirmed = 1 WHERE id = ?', orderId);
      setStatusInner(orderId, 'confirmed', { note: 'مؤكدة من طرف فريق المسوّق', userId: data.user_id });
    } else {
      // تحقق من المخزون مسبقاً: إذا كان المقاس نافداً لا ندخلها للتأكيد
      if (!stockAvailable(orderId)) { setStatusInner(orderId, 'out_of_stock', { note: 'المقاس أو اللون نافد، كتسنى المعمل', force: true }); notifyFactoryWaiting(orderId); }
    }
    return { id: orderId, ref };
  });
}
function sourceLabel(s) { return ({ manual: 'يدوي', excel: 'ملف Excel', shopify: 'Shopify', youcan: 'YouCan', woocommerce: 'WooCommerce', xpage: 'Xpage', webhook: 'Webhook', api: 'API', landing: 'صفحة هبوط' })[s] || s; }

function event(orderId, status, note, userId) {
  q.run('INSERT INTO order_events(order_id, status, note, user_id) VALUES (?,?,?,?)', orderId, status, note || '', userId || null);
}

function orderItems(orderId) {
  return q.all(`SELECT i.*, p.name pname, p.code pcode, p.owner_id, p.owner_type, v.size, v.color, v.sku, v.stock
    FROM order_items i LEFT JOIN products p ON p.id = i.product_id LEFT JOIN variants v ON v.id = i.variant_id WHERE i.order_id = ?`, orderId);
}
function stockAvailable(orderId) {
  const items = orderItems(orderId);
  const need = {};
  for (const it of items) { if (!it.variant_id) return false; need[it.variant_id] = (need[it.variant_id] || 0) + it.qty; }
  return Object.entries(need).every(([vid, n]) => (q.get('SELECT stock FROM variants WHERE id = ?', vid)?.stock || 0) >= n);
}

// ───────────── تغيير الحالة ─────────────
const TRANSITIONS = {
  new: ['confirmed', 'no_answer', 'postponed', 'cancelled', 'out_of_stock'],
  no_answer: ['confirmed', 'no_answer', 'postponed', 'cancelled', 'out_of_stock'],
  postponed: ['confirmed', 'no_answer', 'postponed', 'cancelled', 'out_of_stock'],
  out_of_stock: ['new', 'confirmed', 'cancelled'],
  needs_mapping: ['new', 'cancelled'],
  confirmed: ['packed', 'shipped', 'cancelled'],
  packed: ['shipped', 'confirmed', 'cancelled'],
  shipped: ['delivered', 'returned'],
  delivered: ['returned'],
  returned: [],
  cancelled: ['new'],
};

function setStatus(orderId, status, opts = {}) {
  return tx(() => setStatusInner(orderId, status, opts));
}

function setStatusInner(orderId, status, { note = '', userId = null, force = false, tracking = null, carrierStatus = null } = {}) {
  const o = q.get('SELECT * FROM orders WHERE id = ?', orderId);
  if (!o) throw new Error('الطلبية غير موجودة');
  if (!force && o.status !== status && !(TRANSITIONS[o.status] || []).includes(status) && !(status === 'no_answer' && o.status === 'no_answer'))
    throw new Error(`لا يمكن تغيير الحالة من "${o.status}" إلى "${status}"`);
  const items = orderItems(orderId);

  // المخزون: ينقص عند التأكيد، ويرجع عند الإلغاء أو استلام المرتجع
  if (status === 'confirmed' && !o.stock_taken) {
    if (!stockAvailable(orderId)) { status = 'out_of_stock'; note = (note ? note + ' — ' : '') + 'المقاس أو اللون نافد، كتسنى المعمل'; notifyFactoryWaiting(orderId); }
    else {
      for (const it of items) q.run('UPDATE variants SET stock = stock - ? WHERE id = ?', it.qty, it.variant_id);
      q.run('UPDATE orders SET stock_taken = 1 WHERE id = ?', orderId);
      for (const it of items) checkStockAlerts(it.variant_id);
    }
  }
  if (status === 'cancelled' && o.stock_taken) {
    for (const it of items) q.run('UPDATE variants SET stock = stock + ? WHERE id = ?', it.qty, it.variant_id);
    q.run('UPDATE orders SET stock_taken = 0 WHERE id = ?', orderId);
  }
  if (status === 'no_answer') q.run('UPDATE orders SET attempts = attempts + 1 WHERE id = ?', orderId);
  // ثمن التوصيل حسب المدينة إذا كان ما تحددش ملي دخلات الطلبية
  if (['confirmed', 'shipped', 'delivered'].includes(status) && !o.delivery_fee) { const f = cityFee(o.city); if (f) q.run('UPDATE orders SET delivery_fee = ? WHERE id = ?', f, orderId); }

  const stamp = { confirmed: 'confirmed_at', shipped: 'shipped_at', delivered: 'delivered_at', returned: 'returned_at' }[status];
  q.run(`UPDATE orders SET status = ?, updated_at = datetime('now')${stamp ? `, ${stamp} = datetime('now')` : ''}${tracking ? ', tracking_number = ?' : ''}${carrierStatus ? ', carrier_status = ?' : ''} WHERE id = ?`,
    status, ...(tracking ? [tracking] : []), ...(carrierStatus ? [carrierStatus] : []), orderId);

  // الأرباح: تحتسب عند التسليم، وتلغى إذا تحولت الطلبية لمرتجع بعد التسليم
  if (status === 'delivered' && !o.settled) settleOrder(orderId);
  if (status !== 'delivered' && o.settled) reverseOrder(orderId);

  event(orderId, status, note, userId);
  const msg = { confirmed: 'تم تأكيد الطلبية', cancelled: 'ألغيت الطلبية', shipped: 'الطلبية خرجت للتوصيل', delivered: 'تم تسليم الطلبية', returned: 'أُرجعت الطلبية (مرتجع)', out_of_stock: 'طلبية كتسنى المعمل: المقاس سالا', needs_mapping: 'طلبية تحتاج ربط المنتج' }[status];
  if (msg) notify(o.marketer_id, msg, `${o.ref} · ${o.customer_name || ''}`, `/m/orders/${orderId}`);
  return status;
}

// المعمل كيوصلو شنو خاصو يصاوب لطلبية كتسنى
function notifyFactoryWaiting(orderId) {
  const o = q.get('SELECT ref FROM orders WHERE id = ?', orderId) || {};
  for (const it of orderItems(orderId)) {
    if (!it.variant_id || !it.owner_id || (it.stock || 0) >= it.qty) continue;
    const label = `${it.pname} · ${[it.size, it.color].filter(Boolean).join(' / ')}`;
    notify(it.owner_id, 'طلبية كتسنى: صاوب هاد المقاس', `${label} · ${it.qty} قطعة · ${o.ref || ''}`, '/f/stock');
    notifyRole('admin', 'طلبية كتسنى المعمل', `${label} · ${o.ref || ''}`, `/admin/orders/${orderId}`);
  }
}
// ملي المعمل يزيد الستوك، الطلبيات اللي كتسنى كترجع للتأكيد (الأقدم أولا)
function releaseWaiting() {
  let n = 0;
  for (const o of q.all("SELECT id FROM orders WHERE status = 'out_of_stock' ORDER BY id LIMIT 200")) {
    if (!stockAvailable(o.id)) continue;
    try { setStatus(o.id, 'new', { note: 'الستوك رجع، الطلبية رجعات للتأكيد' }); n++; } catch {}
  }
  return n;
}

function checkStockAlerts(variantId) {
  const v = q.get('SELECT v.*, p.name, p.owner_id, p.id pid FROM variants v JOIN products p ON p.id = v.product_id WHERE v.id = ?', variantId);
  if (!v) return;
  const label = `${v.name} · ${[v.size, v.color].filter(Boolean).join(' / ')}`;
  if (v.stock <= 0) {
    notify(v.owner_id, 'مقاس نفد من المخزون', label, `/f/products/${v.pid}`);
    notifyRole('admin', 'مقاس نفد من المخزون', label, `/admin/products/${v.pid}`);
    // المسوقون الذين باعوا هذا المنتج في آخر 30 يوماً
    const ms = q.all(`SELECT DISTINCT o.marketer_id FROM orders o JOIN order_items i ON i.order_id = o.id WHERE i.product_id = ? AND o.created_at >= datetime('now','-30 days')`, v.pid);
    for (const m of ms) if (m.marketer_id !== v.owner_id) notify(m.marketer_id, 'مقاس سالا: البيع ما كيوقفش، الطلبيات كتسنى المعمل', label, `/m/catalog/${v.pid}`);
  } else if (v.stock <= num('low_stock_threshold')) {
    notify(v.owner_id, 'المخزون قارب على النفاد', `${label} · بقي ${v.stock}`, `/f/products/${v.pid}`);
    notifyRole('admin', 'المخزون قارب على النفاد', `${label} · بقي ${v.stock}`, `/admin/products/${v.pid}`);
  }
}

// استلام المرتجع في المخزن: يرجع المخزون
function receiveReturn(orderId, userId) {
  return tx(() => {
    const o = q.get('SELECT * FROM orders WHERE id = ?', orderId);
    if (!o || o.status !== 'returned') throw new Error('الطلبية ليست مرتجعاً');
    if (o.return_received) return;
    if (o.stock_taken) for (const it of orderItems(orderId)) q.run('UPDATE variants SET stock = stock + ? WHERE id = ?', it.qty, it.variant_id);
    q.run('UPDATE orders SET return_received = 1, stock_taken = 0 WHERE id = ?', orderId);
    event(orderId, 'returned', 'تم استلام المرتجع في المخزن وأُعيدت السلعة إلى المخزون', userId);
  });
}

// ───────────── الحسابات ─────────────
function orderBreakdown(o, items) {
  items = items || orderItems(o.id);
  const sale = round(o.total_price);
  const delivery = round(o.delivery_fee);
  let wholesale = 0, service = 0;
  const factories = {};
  for (const it of items) {
    wholesale += it.wholesale_price * it.qty;
    service += it.service_fee * it.qty;
    if (it.owner_type === 'factory' && it.owner_id) factories[it.owner_id] = (factories[it.owner_id] || 0) + it.factory_price * it.qty;
  }
  const marketerProfit = round(sale - delivery - wholesale - service);
  return { sale, delivery, wholesale: round(wholesale), service: round(service), marketerProfit, factories };
}

function settleOrder(orderId) {
  const o = q.get('SELECT * FROM orders WHERE id = ?', orderId);
  const b = orderBreakdown(o);
  // طلبيات الخليج: المبالغ بعملة السوق، والرصيد بالدرهم المغربي بسعر الصرف ديال الطلبية
  const fx = Number(o.fx) || 1, cv = v => round(v * fx), tag = fx !== 1 ? ` (${o.currency} × ${fx})` : '';
  q.run(`INSERT INTO ledger(user_id, order_id, kind, amount, gross, fees, note) VALUES (?,?,?,?,?,?,?)`,
    o.marketer_id, orderId, 'sale_profit', cv(b.marketerProfit), cv(b.sale), cv(b.delivery + b.wholesale + b.service), `ربح الطلبية ${o.ref}${tag}`);
  for (const [fid, amt] of Object.entries(b.factories)) {
    q.run(`INSERT INTO ledger(user_id, order_id, kind, amount, gross, fees, note) VALUES (?,?,?,?,?,?,?)`,
      Number(fid), orderId, 'factory_sale', cv(amt), cv(amt), 0, `بيع عبر الطلبية ${o.ref}${tag}`);
    notify(Number(fid), 'بيع جديد تم تسليمه', `${o.ref} · ${round(amt)}`, '/wallet');
  }
  q.run('UPDATE orders SET settled = 1 WHERE id = ?', orderId);
}
function reverseOrder(orderId) {
  const o = q.get('SELECT * FROM orders WHERE id = ?', orderId);
  const rows = q.all("SELECT user_id, SUM(amount) a FROM ledger WHERE order_id = ? AND kind IN ('sale_profit','factory_sale','reversal') GROUP BY user_id", orderId);
  for (const r of rows) if (round(r.a) !== 0)
    q.run(`INSERT INTO ledger(user_id, order_id, kind, amount, note) VALUES (?,?,?,?,?)`, r.user_id, orderId, 'reversal', -round(r.a), `إلغاء ربح ${o.ref} بعد تغير الحالة`);
  q.run('UPDATE orders SET settled = 0 WHERE id = ?', orderId);
}

function balance(userId) {
  return round(q.get('SELECT COALESCE(SUM(amount),0) s FROM ledger WHERE user_id = ?', userId).s);
}
function pendingEarnings(userId, role) {
  // أرباح متوقعة من الطلبيات قيد التوصيل (للمسوّق فقط)
  if (role !== 'marketer') return 0;
  const os = q.all("SELECT * FROM orders WHERE marketer_id = ? AND status IN ('confirmed','packed','shipped')", userId);
  return round(os.reduce((s, o) => s + orderBreakdown(o).marketerProfit * (Number(o.fx) || 1), 0));
}

function lastPayout(userId) {
  return q.get("SELECT * FROM payouts WHERE user_id = ? AND status != 'rejected' ORDER BY id DESC LIMIT 1", userId);
}
function nextPayoutDate(userId) {
  const lp = lastPayout(userId);
  if (!lp) return null;
  const d = new Date(lp.requested_at.replace(' ', 'T') + 'Z');
  d.setTime(d.getTime() + num('payout_interval_days') * 864e5);
  return d > new Date() ? d : null;
}

function requestPayout(userId, { note = '', byAdmin = false } = {}) {
  return tx(() => {
    const u = q.get('SELECT * FROM users WHERE id = ?', userId);
    if (!u) throw new Error('الحساب غير موجود');
    const next = nextPayoutDate(userId);
    if (next) throw new Error(`السحب متاح مرة كل ${num('payout_interval_days')} أيام. السحب القادم: ${next.toISOString().slice(0, 16).replace('T', ' ')}`);
    if (q.get("SELECT id FROM payouts WHERE user_id = ? AND status = 'requested'", userId)) throw new Error('لديك طلب سحب قيد المعالجة');
    const amt = balance(userId);
    if (amt <= 0) throw new Error('الرصيد لا يسمح بالسحب');
    if (amt < num('payout_min_amount')) throw new Error(`أقل مبلغ للسحب هو ${num('payout_min_amount')}`);
    if (!u.rib) throw new Error('أضف رقم الحساب البنكي (RIB) في صفحة الحساب قبل السحب');
    const lp = lastPayout(userId);
    const since = lp ? lp.requested_at : '1970-01-01';
    const open = q.all('SELECT * FROM ledger WHERE user_id = ? AND payout_id IS NULL', userId);
    const gross = round(open.filter(l => l.kind !== 'payout').reduce((s, l) => s + (l.gross || 0), 0));
    const fees = round(open.filter(l => l.kind !== 'payout').reduce((s, l) => s + (l.fees || 0), 0));
    let delivered = 0, returned = 0;
    if (u.role === 'marketer') {
      delivered = q.get("SELECT COUNT(*) c FROM orders WHERE marketer_id = ? AND status = 'delivered' AND delivered_at > ?", userId, since).c;
      returned = q.get("SELECT COUNT(*) c FROM orders WHERE marketer_id = ? AND status = 'returned' AND returned_at > ?", userId, since).c;
    } else if (u.role === 'factory') {
      delivered = q.get(`SELECT COALESCE(SUM(i.qty),0) c FROM order_items i JOIN orders o ON o.id = i.order_id JOIN products p ON p.id = i.product_id WHERE p.owner_id = ? AND o.status = 'delivered' AND o.delivered_at > ?`, userId, since).c;
      returned = q.get(`SELECT COALESCE(SUM(i.qty),0) c FROM order_items i JOIN orders o ON o.id = i.order_id JOIN products p ON p.id = i.product_id WHERE p.owner_id = ? AND o.status = 'returned' AND o.returned_at > ?`, userId, since).c;
    }
    const r = q.run(`INSERT INTO payouts(user_id, amount, delivered_count, returned_count, gross, fees, bank_name, account_holder, rib, note)
      VALUES (?,?,?,?,?,?,?,?,?,?)`, userId, amt, delivered, returned, gross, fees, u.bank_name, u.account_holder, u.rib, note);
    const pid = Number(r.lastInsertRowid);
    const inv = `INV-${new Date().getUTCFullYear()}-${String(pid).padStart(6, '0')}`;
    q.run('UPDATE payouts SET invoice_no = ? WHERE id = ?', inv, pid);
    q.run('UPDATE ledger SET payout_id = ? WHERE user_id = ? AND payout_id IS NULL', pid, userId);
    q.run('INSERT INTO ledger(user_id, payout_id, kind, amount, note) VALUES (?,?,?,?,?)', userId, pid, 'payout', -amt, `سحب ${inv}`);
    notifyRole('admin', 'طلب سحب جديد', `${u.name} · ${amt}`, '/admin/payouts');
    notify(userId, byAdmin ? 'تم إنشاء فاتورة سحب لك' : 'تم استلام طلب السحب', `${inv} · ${amt}`, `/wallet/invoice/${pid}`);
    return { id: pid, invoice_no: inv, amount: amt };
  });
}
function markPayout(payoutId, status, adminId, note = '') {
  return tx(() => {
    const p = q.get('SELECT * FROM payouts WHERE id = ?', payoutId);
    if (!p || p.status !== 'requested') throw new Error('لا يمكن تعديل هذا السحب');
    if (status === 'paid') {
      q.run("UPDATE payouts SET status = 'paid', paid_at = datetime('now'), note = COALESCE(NULLIF(?, ''), note) WHERE id = ?", note, payoutId);
      notify(p.user_id, 'تم تحويل أموالك', `${p.invoice_no} · ${p.amount}`, `/wallet/invoice/${payoutId}`);
    } else {
      q.run("UPDATE payouts SET status = 'rejected', note = ? WHERE id = ?", note, payoutId);
      q.run("DELETE FROM ledger WHERE payout_id = ? AND kind = 'payout'", payoutId);
      q.run('UPDATE ledger SET payout_id = NULL WHERE payout_id = ?', payoutId);
      notify(p.user_id, 'تم رفض طلب السحب', note || p.invoice_no, '/wallet');
    }
    audit(adminId, 'payout_' + status, { payoutId });
  });
}
// إنشاء سحوبات لكل من حل موعده (يمكن تشغيله من الإدارة أو من Claude)
function runDuePayouts(adminId) {
  const users = q.all("SELECT id FROM users WHERE role IN ('marketer','factory') AND status = 'active' AND rib IS NOT NULL AND rib != ''");
  const done = [];
  for (const u of users) {
    try { if (balance(u.id) > 0) done.push(requestPayout(u.id, { byAdmin: true })); } catch { /* غير مستحق بعد */ }
  }
  if (adminId) audit(adminId, 'run_due_payouts', { count: done.length });
  return done;
}

const SPEND_PLATFORMS = { all: 'كل المنصات', meta: 'Meta', tiktok: 'TikTok', snap: 'Snapchat', google: 'Google' };
function logAdSpend(uid, day, platform, amount) {
  const pf = SPEND_PLATFORMS[platform] ? platform : 'all';
  q.run(`INSERT INTO ad_spend(marketer_id, day, platform, amount) VALUES (?,?,?,?) ON CONFLICT(marketer_id, day, platform) DO UPDATE SET amount = excluded.amount, updated_at = datetime('now')`, uid, day, pf, Number(amount) || 0);
}
// نسب المسوّق من طلبياته، الربح المحقق والمتوقع يوماً بيوم، وتوقع الأيام القادمة
function accountReport(uid, days = 30) {
  const all = q.get(`SELECT SUM(status NOT IN ('new','needs_mapping','out_of_stock')) proc, SUM(status IN ('confirmed','packed','shipped','delivered','returned')) cf, SUM(status='delivered') d, SUM(status='returned') rt FROM orders WHERE marketer_id = ?`, uid) || {};
  const fin = (all.d || 0) + (all.rt || 0);
  const rates = { conf: all.proc >= 10 ? Math.round(100 * all.cf / all.proc) : 60, deliv: fin >= 5 ? Math.round(100 * all.d / fin) : 70, realC: all.proc >= 10, realD: fin >= 5, processed: all.proc || 0, finished: fin };
  const c = rates.conf / 100, dv = rates.deliv / 100;
  const exp = (o, pr) => o.status === 'delivered' ? pr : ['returned', 'cancelled', 'needs_mapping', 'out_of_stock'].includes(o.status) ? 0 : ['confirmed', 'packed', 'shipped'].includes(o.status) ? pr * dv : pr * c * dv;
  const D = {}, day = d => D[d] || (D[d] = { d, leads: 0, conf: 0, deliv: 0, spend: 0, real: 0, exp: 0 });
  const os = q.all(`SELECT * FROM orders WHERE marketer_id = ? AND created_at >= date('now', ?) ORDER BY id`, uid, `-${days} days`);
  let marginSum = 0;
  for (const o of os) {
    const pr = orderBreakdown(o).marketerProfit, x = day(String(o.created_at).slice(0, 10)); marginSum += pr;
    x.leads++; if (['confirmed', 'packed', 'shipped', 'delivered', 'returned'].includes(o.status)) x.conf++;
    if (o.status === 'delivered') { x.deliv++; x.real += pr; } x.exp += exp(o, pr);
  }
  for (const s of q.all(`SELECT day, SUM(amount) a FROM ad_spend WHERE marketer_id = ? AND day >= date('now', ?) GROUP BY day`, uid, `-${days} days`)) day(s.day).spend += s.a;
  const list = Object.values(D).sort((a, b) => b.d.localeCompare(a.d));
  const totals = list.reduce((t, x) => { for (const k of ['leads', 'conf', 'deliv', 'spend', 'real', 'exp']) t[k] += x[k]; return t; }, { leads: 0, conf: 0, deliv: 0, spend: 0, real: 0, exp: 0 });
  const rec = list.slice(0, 7), nd = Math.max(1, rec.length);
  const avgLeads = rec.reduce((s, x) => s + x.leads, 0) / nd, avgSpend = rec.reduce((s, x) => s + x.spend, 0) / nd, avgMargin = os.length ? marginSum / os.length : 0;
  const perDay = avgLeads * c * dv * avgMargin - avgSpend;
  return { days: list, totals: Object.fromEntries(Object.entries(totals).map(([k, v]) => [k, round(v)])), rates, breakEven: round(avgMargin * c * dv),
    projection: { basis_days: rec.length, avgLeads: round(avgLeads), avgSpend: round(avgSpend), avgMargin: round(avgMargin), perDay: round(perDay), next7: round(perDay * 7), next30: round(perDay * 30) } };
}

module.exports = {
  SPEND_PLATFORMS, logAdSpend, accountReport,
  round, notify, notifyRole, genRef, genToken, normPhone, cityFee, findVariant, createOrder, setStatus, setStatusInner, TRANSITIONS,
  orderItems, stockAvailable, receiveReturn, orderBreakdown, balance, pendingEarnings, nextPayoutDate, requestPayout, markPayout,
  runDuePayouts, notifyFactoryWaiting, releaseWaiting, event, sourceLabel, checkStockAlerts, sendWhatsApp, sendWaTo, waNumber, whatsappReady, hourlyDigestText, runHourlyDigests,
};
