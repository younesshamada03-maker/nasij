'use strict';
// الدروبشيبينغ: منتجات كيصيفطها المورّد مباشرة للزبون (CJ أو مورّد آخر).
// الاستيراد: من CJ بالـ API (مفتاح CJ_API_KEY)، أو من أي رابط منتج (العنوان والصور من الصفحة).
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { q, tx, setting, audit } = require('./db');
const S = require('./storage');

const env = k => process.env[k] || '';
const CJ = 'https://developers.cjdropshipping.com/api2.0/v1';
const cjEnabled = () => !!env('CJ_API_KEY');
let cjTok = null;

async function cjToken() {
  if (cjTok && cjTok.exp > Date.now()) return cjTok.t;
  const r = await fetch(`${CJ}/authentication/getAccessToken`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ apiKey: env('CJ_API_KEY') }) });
  const j = await r.json().catch(() => ({}));
  if (!j.data || !j.data.accessToken) throw new Error('CJ رفض المفتاح: ' + (j.message || r.status));
  cjTok = { t: j.data.accessToken, exp: Date.now() + 12 * 3600e3 };
  return cjTok.t;
}
async function cjGet(p, params) {
  const u = new URL(CJ + p);
  for (const [k, v] of Object.entries(params || {})) if (v !== undefined && v !== '') u.searchParams.set(k, v);
  const r = await fetch(u, { headers: { 'CJ-Access-Token': await cjToken() } });
  const j = await r.json().catch(() => ({}));
  if (!j.result && j.code !== 200) throw new Error('CJ: ' + (j.message || r.status));
  return j.data;
}
async function cjSearch(keyword, page = 1) {
  const d = await cjGet('/product/listV2', { keyWord: keyword, page, size: 20 });
  const list = [];
  for (const c of (d && d.content) || []) for (const p of c.productList || []) list.push({ id: p.id, name: p.nameEn, image: p.bigImage, price: Number(p.sellPrice) || 0 });
  return list;
}
async function cjProduct(pid) {
  return cjGet('/product/query', { pid });
}

// قراءة صفحة منتج من أي متجر: العنوان، الصور، الثمن (og:* وJSON-LD)
async function readUrl(url) {
  if (!/^https:\/\//i.test(url)) throw new Error('الرابط خاصو يبدا بـ https://');
  const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; TajerBot/1.0)' }, redirect: 'follow' });
  if (!r.ok) throw new Error(`الصفحة ما تحلاتش (${r.status})`);
  const html = (await r.text()).slice(0, 2e6);
  const meta = k => { const m = html.match(new RegExp(`<meta[^>]+(?:property|name)=["']${k}["'][^>]+content=["']([^"']+)`, 'i')) || html.match(new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${k}["']`, 'i')); return m ? m[1] : ''; };
  const imgs = new Set();
  const og = meta('og:image'); if (og) imgs.add(og);
  for (const m of html.matchAll(/"image"\s*:\s*(\[[^\]]*\]|"[^"]+")/g)) { try { [].concat(JSON.parse(m[1])).forEach(x => typeof x === 'string' && imgs.add(x)); } catch {} }
  const price = Number(meta('product:price:amount') || meta('og:price:amount') || ((html.match(/"price"\s*:\s*"?([\d.]+)/) || [])[1])) || null;
  const cur = meta('product:price:currency') || meta('og:price:currency') || ((html.match(/"priceCurrency"\s*:\s*"([A-Z]{3})"/) || [])[1]) || '';
  const title = meta('og:title') || ((html.match(/<title>([^<]+)/i) || [])[1] || '').trim();
  return { title: title.slice(0, 120), description: meta('og:description').slice(0, 1000), images: [...imgs].filter(u => /^https:\/\//.test(u)).slice(0, 8), price, currency: cur };
}

async function saveImages(pid, urls, userId) {
  let n = 0;
  for (const u of urls.slice(0, 8)) {
    try {
      const r = await fetch(u); if (!r.ok) continue;
      const mime = (r.headers.get('content-type') || '').split(';')[0];
      if (!mime.startsWith('image/')) continue;
      const ext = mime.includes('png') ? '.png' : mime.includes('webp') ? '.webp' : '.jpg';
      const name = `ds-${Date.now()}-${crypto.randomBytes(4).toString('hex')}${ext}`;
      const buf = Buffer.from(await r.arrayBuffer());
      if (buf.length > 15 * 1024 * 1024) continue;
      fs.writeFileSync(path.join(S.UP, name), buf);
      q.run('INSERT INTO creatives(product_id, kind, file, original_name, size, uploaded_by) VALUES (?,?,?,?,?,?)', pid, 'image', name, path.basename(new URL(u).pathname).slice(0, 80), buf.length, userId);
      n++;
    } catch { /* صورة وحدة ما تحمّلاتش */ }
  }
  return n;
}

// إنشاء منتج دروبشيبينغ: الثمن بعملة السوق، والمخزون مفتوح عند المورّد
function createDropProduct(b, userId) {
  const owner = q.get("SELECT id FROM users WHERE id = ? AND role = 'factory'", Number(b.factory_id) || 0) || ensureSupplierAccount(b.supplier || 'مورّد دروبشيبينغ');
  const fp = Number(b.factory_price) || 0, wp = Number(b.wholesale_price) || 0;
  if (fp <= 0 || wp <= 0) throw new Error('حدد ثمن المورّد بعملة السوق وثمن الجملة');
  if (wp < fp) throw new Error('ثمن الجملة خاصو يكون أكبر من ثمن المورّد');
  const market = require('./markets').get(b.market).code;
  const code = 'DS' + crypto.randomBytes(3).toString('hex').toUpperCase();
  const opts = String(b.variants || '').split(/\n|[,،]/).map(s => s.trim()).filter(Boolean).slice(0, 30);
  return tx(() => {
    const pid = Number(q.run(`INSERT INTO products(owner_id, owner_type, name, code, category, description, factory_price, wholesale_price, suggested_price, status, stage, market, vertical, fulfillment, supplier, supplier_url, supplier_sku, supplier_cost, supplier_currency)
      VALUES (?, 'factory', ?, ?, ?, ?, ?, ?, ?, 'active', 'catalog', ?, ?, 'dropship', ?, ?, ?, ?, ?)`,
      owner.id, String(b.name || 'منتج').slice(0, 100), code, String(b.category || '').slice(0, 40), String(b.description || '').slice(0, 3000), fp, wp, Number(b.suggested_price) || null,
      market, b.vertical || 'other', String(b.supplier || '').slice(0, 60) || null, b.supplier_url || null, b.supplier_sku || null, Number(b.supplier_cost) || null, String(b.supplier_currency || '').toUpperCase().slice(0, 3) || null).lastInsertRowid);
    const list = opts.length ? opts : [''];
    list.forEach((o, i) => { const [size, color] = o.split('/').map(x => (x || '').trim()); q.run('INSERT INTO variants(product_id, size, color, sku, stock) VALUES (?,?,?,?,?)', pid, size || '', color || '', `${code}-${i + 1}`, 9999); });
    audit(userId, 'dropship_product', { pid, supplier: b.supplier });
    return pid;
  });
}
function ensureSupplierAccount(name) {
  const ex = q.get("SELECT id FROM users WHERE role = 'factory' AND kind = 'supplier' AND company = ?", name);
  if (ex) return ex;
  const pass = require('./auth').hashPassword(crypto.randomBytes(12).toString('hex'));
  return { id: Number(q.run("INSERT INTO users(role, kind, name, company, password_hash, status) VALUES ('factory', 'supplier', ?, ?, ?, 'active')", name, name, pass).lastInsertRowid) };
}

// طلبيات الدروبشيبينغ اللي تأكدات: كتسنى نطلبوها عند المورّد
function pending() {
  return q.all(`SELECT o.*, d.status ds_status, d.supplier_order_id, d.note ds_note FROM orders o LEFT JOIN dropship_orders d ON d.order_id = o.id
    WHERE o.status IN ('confirmed','packed','shipped') AND EXISTS (SELECT 1 FROM order_items i JOIN products p ON p.id = i.product_id WHERE i.order_id = o.id AND p.fulfillment = 'dropship')
    ORDER BY (o.status = 'confirmed') DESC, o.confirmed_at ASC LIMIT 200`);
}

module.exports = { cjEnabled, cjSearch, cjProduct, readUrl, saveImages, createDropProduct, pending };
