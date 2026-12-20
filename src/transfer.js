'use strict';
// نقل الكتالوغ من نسخة لنسخة (مثلاً من نسخة التجربة لـ Render): ملف JSON واحد فيه المنتجات والمقاسات والصور وصفحات الهبوط
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { q, tx, audit } = require('./db');
const S = require('./storage');

const PCOLS = ['name', 'code', 'category', 'description', 'factory_price', 'factory_profit', 'wholesale_price', 'service_fee', 'suggested_price', 'status', 'tested', 'test_notes', 'stage', 'lp_kit', 'market', 'vertical', 'fulfillment', 'supplier', 'supplier_url', 'supplier_sku', 'supplier_cost', 'supplier_currency'];
const LCOLS = ['style', 'lang', 'title', 'content_json', 'price', 'compare_price', 'offer2_price'];

function exportCatalog({ ids } = {}) {
  const where = ids && ids.length ? `id IN (${ids.map(Number).join(',')})` : "status = 'active' AND owner_type = 'factory'";
  const products = q.all(`SELECT * FROM products WHERE ${where} ORDER BY id`);
  const out = { format: 'nasij-catalog', version: 1, exported_at: new Date().toISOString(), products: [] };
  for (const p of products) {
    const owner = q.get('SELECT name, company, city, country, kind FROM users WHERE id = ?', p.owner_id) || {};
    const files = [];
    for (const c of q.all('SELECT * FROM creatives WHERE product_id = ? ORDER BY id', p.id)) {
      const f = path.join(S.UP, c.file);
      if (!fs.existsSync(f)) continue;
      files.push({ id: c.id, kind: c.kind, name: c.original_name || c.file, ext: path.extname(c.file) || (c.kind === 'video' ? '.mp4' : '.jpg'), lang: c.lang || null, data: fs.readFileSync(f).toString('base64') });
    }
    const lp = q.get("SELECT * FROM landing_pages WHERE product_id = ? AND status = 'published' ORDER BY orders_count DESC, id DESC LIMIT 1", p.id);
    let lpOut = null;
    if (lp) {
      // صور الصفحة: كنحتافظو غير بالصور اللي من مكتبة المنتج (creatives)، بترتيبها
      const media = JSON.parse(lp.media_json || '[]').filter(m => m.c).map(m => ({ t: m.t, creative: m.c }));
      lpOut = { ...Object.fromEntries(LCOLS.map(k => [k, lp[k]])), media };
    }
    out.products.push({
      product: Object.fromEntries(PCOLS.map(k => [k, p[k]])), owner,
      variants: q.all('SELECT size, color, sku, stock FROM variants WHERE product_id = ? ORDER BY id', p.id),
      files, lp: lpOut,
    });
  }
  return out;
}

function importCatalog(data, { adminId, marketerId = null, keepStock = true } = {}) {
  if (!data || data.format !== 'nasij-catalog' || !Array.isArray(data.products)) throw new Error('هاد الملف ماشي ملف كتالوغ ديال نسيج');
  const mk = marketerId ? q.get("SELECT id FROM users WHERE id = ? AND role = 'marketer'", marketerId) : null;
  const res = { products: 0, skipped: 0, files: 0, pages: 0 };
  for (const it of data.products) {
    const p = it.product || {};
    if (p.code && q.get('SELECT id FROM products WHERE code = ?', p.code)) { res.skipped++; continue; }
    const ownerName = (it.owner && (it.owner.company || it.owner.name)) || 'مصنع';
    let owner = q.get("SELECT id FROM users WHERE role = 'factory' AND (company = ? OR name = ?) ORDER BY id LIMIT 1", ownerName, ownerName);
    if (!owner) {
      const pass = require('./auth').hashPassword(crypto.randomBytes(12).toString('hex'));
      owner = { id: Number(q.run("INSERT INTO users(role, kind, name, company, city, country, password_hash, status) VALUES ('factory', ?, ?, ?, ?, ?, ?, 'active')",
        (it.owner && it.owner.kind) || '', (it.owner && it.owner.name) || ownerName, ownerName, (it.owner && it.owner.city) || null, (it.owner && it.owner.country) || 'MA', pass).lastInsertRowid) };
    }
    const pid = tx(() => {
      const cols = PCOLS.filter(k => p[k] !== undefined);
      const id = Number(q.run(`INSERT INTO products(owner_id, owner_type, ${cols.join(', ')}) VALUES (?, 'factory', ${cols.map(() => '?').join(', ')})`, owner.id, ...cols.map(k => p[k])).lastInsertRowid);
      for (const v of it.variants || []) {
        const sku = v.sku && !q.get('SELECT id FROM variants WHERE sku = ?', v.sku) ? v.sku : null;
        q.run('INSERT OR IGNORE INTO variants(product_id, size, color, sku, stock) VALUES (?,?,?,?,?)', id, v.size || '', v.color || '', sku, keepStock ? Number(v.stock) || 0 : 0);
      }
      return id;
    });
    const map = {};
    for (const f of it.files || []) {
      try {
        const name = `imp-${Date.now()}-${crypto.randomBytes(4).toString('hex')}${String(f.ext || '.jpg').replace(/[^.\w]/g, '')}`;
        const buf = Buffer.from(f.data, 'base64');
        fs.writeFileSync(path.join(S.UP, name), buf);
        map[f.id] = Number(q.run('INSERT INTO creatives(product_id, kind, file, original_name, size, uploaded_by, lang) VALUES (?,?,?,?,?,?,?)', pid, f.kind === 'video' ? 'video' : 'image', name, String(f.name || name).slice(0, 120), buf.length, adminId, f.lang || null).lastInsertRowid);
        res.files++;
      } catch { /* ملف خاسر */ }
    }
    if (it.lp && mk) {
      const prod = q.get('SELECT * FROM products WHERE id = ?', pid);
      const base = require('./launch').libraryMedia(pid, it.lp.lang);
      const media = (it.lp.media || []).filter(m => map[m.creative]).map(m => ({ t: m.t, c: map[m.creative] }));
      const slug = String(prod.code || 'm' + pid).toLowerCase().replace(/[^a-z0-9]/g, '') + '-' + crypto.randomBytes(3).toString('hex');
      q.run(`INSERT INTO landing_pages(marketer_id, product_id, slug, ${LCOLS.join(', ')}, media_json, status) VALUES (?,?,?,${LCOLS.map(() => '?').join(',')},?, 'draft')`,
        mk.id, pid, slug, ...LCOLS.map(k => it.lp[k] ?? null), JSON.stringify(media.length ? media : base));
      res.pages++;
    }
    res.products++;
  }
  audit(adminId, 'catalog_import', res);
  return res;
}

module.exports = { exportCatalog, importCatalog };
