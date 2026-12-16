'use strict';
// قراءة الطلبيات القادمة من المتاجر + الربط مع شركة التوصيل
const { setting, q } = require('./db');
const { setStatus, event } = require('./logic');

const s = v => (v === null || v === undefined ? '' : String(v)).trim();
const fullName = (a = {}) => s(a.name) || [a.first_name, a.last_name].map(s).filter(Boolean).join(' ');

// يبحث في أي JSON عن أول مفتاح يطابق إحدى الكلمات
function deepFind(obj, keys, depth = 0) {
  if (!obj || typeof obj !== 'object' || depth > 5) return undefined;
  for (const k of Object.keys(obj)) {
    if (keys.includes(k.toLowerCase()) && obj[k] !== null && typeof obj[k] !== 'object' && s(obj[k])) return obj[k];
  }
  for (const k of Object.keys(obj)) {
    if (obj[k] && typeof obj[k] === 'object' && !Array.isArray(obj[k])) {
      const v = deepFind(obj[k], keys, depth + 1); if (v !== undefined) return v;
    }
  }
  return undefined;
}
function deepArray(obj, keys) {
  if (!obj || typeof obj !== 'object') return null;
  for (const k of Object.keys(obj)) if (keys.includes(k.toLowerCase()) && Array.isArray(obj[k])) return obj[k];
  for (const k of Object.keys(obj)) if (obj[k] && typeof obj[k] === 'object' && !Array.isArray(obj[k])) { const r = deepArray(obj[k], keys); if (r) return r; }
  return null;
}

function parseShopify(b) {
  const a = b.shipping_address || b.billing_address || b.customer?.default_address || {};
  return {
    external_id: s(b.id || b.name), customer_name: fullName(a) || fullName(b.customer || {}),
    phone: s(a.phone || b.phone || b.customer?.phone), city: s(a.city), address: [a.address1, a.address2].map(s).filter(Boolean).join(' '),
    notes: s(b.note), total_price: Number(b.total_price) || 0,
    items: (b.line_items || []).map(li => ({ sku: s(li.sku), title: [li.title, li.variant_title].map(s).filter(Boolean).join(' - '), qty: li.quantity, unit_price: Number(li.price) || 0, size: optionValue(li, ['size', 'taille', 'المقاس']), color: optionValue(li, ['color', 'couleur', 'اللون']) })),
  };
}
function optionValue(li, names) {
  for (const p of li.properties || []) if (names.includes(s(p.name).toLowerCase())) return s(p.value);
  return '';
}
function parseWoo(b) {
  const a = b.shipping && (b.shipping.address_1 || b.shipping.city) ? b.shipping : (b.billing || {});
  return {
    external_id: s(b.id || b.number), customer_name: fullName(a) || fullName(b.billing || {}),
    phone: s(a.phone || b.billing?.phone), city: s(a.city), address: [a.address_1, a.address_2].map(s).filter(Boolean).join(' '),
    notes: s(b.customer_note), total_price: Number(b.total) || 0,
    items: (b.line_items || []).map(li => {
      const meta = Object.fromEntries((li.meta_data || []).map(m => [s(m.display_key || m.key).toLowerCase().replace(/^pa_/, ''), s(m.display_value || m.value)]));
      return { sku: s(li.sku), title: s(li.name), qty: li.quantity, unit_price: Number(li.price) || (Number(li.total) / (li.quantity || 1)) || 0, size: meta.size || meta.taille || '', color: meta.color || meta.couleur || '' };
    }),
  };
}
// شكل عام: يستعمل لـ YouCan و Xpage وأي Webhook، ويحاول فهم أشهر أسماء الحقول
function parseGeneric(b) {
  if (b && b.data && typeof b.data === 'object' && !Array.isArray(b.data)) b = { ...b.data, ...b, data: undefined };
  const itemsArr = deepArray(b, ['items', 'line_items', 'products', 'variants', 'order_items', 'cart']) || [];
  let items = itemsArr.map(it => ({
    sku: s(it.sku || it.code || it.variant_sku || it.product_sku || it.reference || it.ref),
    product_code: s(it.product_code || it.product_ref || it.model || it.product?.code || it.product?.sku),
    title: s(it.title || it.name || it.product_name),
    qty: Number(it.qty || it.quantity || 1),
    unit_price: Number(it.price || it.unit_price || 0),
    size: s(it.size || it.taille || it.variant?.size),
    color: s(it.color || it.couleur || it.variant?.color),
  }));
  if (!items.length) {
    const sku = deepFind(b, ['sku', 'product_code', 'code', 'product_sku']);
    if (sku) items = [{ sku: s(sku), qty: Number(deepFind(b, ['qty', 'quantity']) || 1), unit_price: 0, size: s(deepFind(b, ['size', 'taille'])), color: s(deepFind(b, ['color', 'couleur'])) }];
  }
  const first = deepFind(b, ['first_name', 'firstname']), last = deepFind(b, ['last_name', 'lastname']);
  return {
    external_id: s(deepFind(b, ['id', 'order_id', 'ref', 'reference', 'number', 'order_number'])),
    customer_name: s(deepFind(b, ['customer_name', 'full_name', 'fullname', 'name', 'nom'])) || [first, last].map(s).filter(Boolean).join(' '),
    phone: s(deepFind(b, ['phone', 'telephone', 'tel', 'mobile', 'phone_number'])),
    city: s(deepFind(b, ['city', 'ville', 'region', 'المدينة'])),
    address: s(deepFind(b, ['address', 'address1', 'address_1', 'adresse', 'street', 'العنوان'])),
    notes: s(deepFind(b, ['notes', 'note', 'comment', 'customer_note'])),
    total_price: Number(deepFind(b, ['total_price', 'total', 'price', 'amount', 'cod_amount'])) || 0,
    confirmed: ['1', 'true', 'yes', 'confirmed', 'نعم'].includes(s(deepFind(b, ['confirmed', 'is_confirmed'])).toLowerCase()),
    items,
  };
}
function parseStorePayload(platform, body) {
  // نبداو بالشكل ديال المنصة، وإذا نقصات معلومات كنجربو الأشكال الأخرى
  const order = platform === 'shopify' ? [parseShopify, parseGeneric, parseWoo] : platform === 'woocommerce' ? [parseWoo, parseGeneric, parseShopify] : [parseGeneric, parseShopify, parseWoo];
  const score = p => (p.phone ? 2 : 0) + (p.items.length ? 2 : 0) + (p.city ? 1 : 0) + (p.customer_name ? 1 : 0);
  let best = null;
  for (const fn of order) {
    let p; try { p = fn(body || {}); } catch { continue; }
    if (!best || score(p) > score(best)) best = p;
    if (score(best) >= 6) break;
  }
  return best;
}

// ───────────── شركة التوصيل (Assap Delivery) ─────────────
// ملاحظة: لم نجد وثائق عامة لـ API ديال Assap. هذا الربط قابل للضبط من الإعدادات،
// ويحتاج تعديل الحقول حسب الوثائق اللي غادي تعطيكم الشركة.
function deliveryConfigured() {
  return !!(setting('delivery_api_base') && setting('delivery_api_key') && setting('delivery_create_path'));
}
async function createShipment(order, items) {
  if (!deliveryConfigured()) return { ok: false, manual: true, error: 'الربط مع شركة التوصيل غير مفعل بعد. أدخل رقم التتبع يدوياً.' };
  const url = setting('delivery_api_base').replace(/\/$/, '') + '/' + setting('delivery_create_path').replace(/^\//, '');
  const payload = {
    reference: order.ref, customer_name: order.customer_name, phone: order.phone, city: order.city, address: order.address,
    cod_amount: order.total_price, note: order.notes,
    products: items.map(i => `${i.pname || i.raw_title} ${[i.size, i.color].filter(Boolean).join('/')} x${i.qty}`).join(' + '),
    quantity: items.reduce((a, i) => a + i.qty, 0),
  };
  try {
    const r = await fetch(url, { method: 'POST', headers: { Authorization: `Bearer ${setting('delivery_api_key')}`, 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(payload), signal: AbortSignal.timeout(20000) });
    const text = await r.text();
    let j = {}; try { j = JSON.parse(text); } catch {}
    const tracking = j.tracking_number || j.tracking || j.code || j.barcode || j.data?.tracking_number || j.data?.code;
    if (!r.ok || !tracking) return { ok: false, error: `رد شركة التوصيل (${r.status}): ${text.slice(0, 300)}` };
    return { ok: true, tracking: String(tracking) };
  } catch (e) { return { ok: false, error: 'تعذر الاتصال بشركة التوصيل: ' + e.message }; }
}

function statusMap() {
  const m = {};
  for (const line of (setting('delivery_status_map') || '').split('\n')) {
    const i = line.lastIndexOf('=');
    if (i > 0) m[line.slice(0, i).trim().toLowerCase()] = line.slice(i + 1).trim();
  }
  return m;
}
function mapCarrierStatus(raw) {
  const m = statusMap(), r = s(raw).toLowerCase();
  if (m[r]) return m[r];
  for (const [k, v] of Object.entries(m)) if (k && r.includes(k)) return v;
  return null;
}
// تحديث حالة من شركة التوصيل (Webhook أو تحديث يدوي)
function applyCarrierUpdate({ tracking, ref, status }) {
  const o = tracking ? q.get('SELECT * FROM orders WHERE tracking_number = ?', s(tracking)) : null;
  const order = o || (ref ? q.get('SELECT * FROM orders WHERE ref = ?', s(ref)) : null);
  if (!order) return { ok: false, error: 'الطلبية غير موجودة' };
  const mapped = mapCarrierStatus(status);
  q.run("UPDATE orders SET carrier_status = ?, updated_at = datetime('now') WHERE id = ?", s(status), order.id);
  if (!mapped || mapped === order.status) { event(order.id, order.status, `تحديث من شركة التوصيل: ${s(status)}`); return { ok: true, order_id: order.id, status: order.status, changed: false }; }
  try {
    const st = setStatus(order.id, mapped, { note: `شركة التوصيل: ${s(status)}`, force: ['shipped', 'delivered', 'returned'].includes(mapped) && ['confirmed', 'packed', 'shipped', 'delivered'].includes(order.status) });
    return { ok: true, order_id: order.id, status: st, changed: true };
  } catch (e) { return { ok: false, error: e.message }; }
}

module.exports = { parseStorePayload, parseShopify, parseWoo, parseGeneric, createShipment, deliveryConfigured, applyCarrierUpdate, mapCarrierStatus };
