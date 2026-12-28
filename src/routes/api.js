'use strict';
// ربط Claude: خادم MCP (Streamable HTTP) + API عادي بنفس الأدوات
const express = require('express');
const crypto = require('crypto');
const { db, q, tx, setting, setSetting, audit, DEFAULT_SETTINGS } = require('../db');
const { hashPassword } = require('../auth');
const L = require('../logic');
const I = require('../integrations');

const r = express.Router();

function tokenOk(t) {
  const real = Buffer.from(String(setting('api_token') || ''));
  const got = Buffer.from(String(t || ''));
  return real.length > 10 && real.length === got.length && crypto.timingSafeEqual(real, got);
}
function bearer(req) { return (req.get('authorization') || '').replace(/^Bearer\s+/i, '').trim(); }

const ORDER_FIELDS = ['customer_name', 'phone', 'city', 'address', 'notes', 'total_price', 'delivery_fee', 'tracking_number', 'postponed_to', 'agent_id'];
const PRODUCT_FIELDS = ['name', 'category', 'description', 'factory_price', 'factory_profit', 'wholesale_price', 'service_fee', 'suggested_price', 'status', 'tested', 'test_notes', 'owner_id', 'owner_type'];
const USER_FIELDS = ['name', 'company', 'phone', 'email', 'city', 'role', 'status', 'bank_name', 'account_holder', 'rib'];
function pickUpdate(table, id, fields, allowed) {
  const keys = Object.keys(fields || {}).filter(k => allowed.includes(k));
  if (!keys.length) throw new Error('لا توجد حقول صالحة. المسموح: ' + allowed.join(', '));
  q.run(`UPDATE ${table} SET ${keys.map(k => `${k} = ?`).join(', ')} WHERE id = ?`, ...keys.map(k => fields[k]), id);
  return q.get(`SELECT * FROM ${table} WHERE id = ?`, id);
}
function getOrder(a) {
  const o = a.id ? q.get('SELECT * FROM orders WHERE id = ?', a.id) : q.get('SELECT * FROM orders WHERE ref = ?', a.ref || '');
  if (!o) throw new Error('الطلبية غير موجودة');
  return o;
}
const S = (props, required = []) => ({ type: 'object', properties: props, required });
const str = d => ({ type: 'string', description: d }), int = d => ({ type: 'integer', description: d }), numb = d => ({ type: 'number', description: d });
const obj = d => ({ type: 'object', description: d, additionalProperties: true });

const TOOLS = [
  { name: 'overview', description: 'ملخص المنصة: عدد الطلبيات حسب الحالة، المبيعات، الأرصدة، السحوبات المعلقة، المخزون المنخفض.', inputSchema: S({}),
    run: () => ({
      orders_by_status: Object.fromEntries(q.all('SELECT status, COUNT(*) n FROM orders GROUP BY status').map(x => [x.status, x.n])),
      orders_today: q.get("SELECT COUNT(*) n FROM orders WHERE date(created_at) = date('now')").n,
      delivered_sales: q.get("SELECT COALESCE(SUM(total_price),0) s FROM orders WHERE status = 'delivered'").s,
      balances_owed: q.get('SELECT COALESCE(SUM(amount),0) s FROM ledger').s,
      pending_payouts: q.all("SELECT id, user_id, amount, invoice_no FROM payouts WHERE status = 'requested'"),
      pending_products: q.get("SELECT COUNT(*) n FROM products WHERE status = 'pending'").n,
      low_stock: q.all('SELECT v.id variant_id, p.name, v.size, v.color, v.stock FROM variants v JOIN products p ON p.id = v.product_id WHERE p.status = ? AND v.stock <= ? ORDER BY v.stock LIMIT 50', 'active', Number(setting('low_stock_threshold')) || 5),
      users_by_role: Object.fromEntries(q.all('SELECT role, COUNT(*) n FROM users GROUP BY role').map(x => [x.role, x.n])),
    }) },
  { name: 'db_schema', description: 'بنية قاعدة البيانات (الجداول والأعمدة) لكتابة استعلامات SQL.', inputSchema: S({}),
    run: () => Object.fromEntries(q.all("SELECT name, sql FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").map(t => [t.name, t.sql])) },
  { name: 'sql_query', description: 'تنفيذ استعلام قراءة SQL (SELECT/WITH/PRAGMA) على قاعدة SQLite. يرجع حتى 500 سطر.', inputSchema: S({ sql: str('الاستعلام'), params: { type: 'array', items: {}, description: 'قيم ? بالترتيب' } }, ['sql']),
    run: a => {
      if (!/^\s*(select|with|pragma|explain)\b/i.test(a.sql)) throw new Error('هذه الأداة للقراءة فقط. استعمل sql_execute للتعديل.');
      // قراءة فقط بصح: حتى WITH ... DELETE ما يدوزش
      db.exec('PRAGMA query_only = ON');
      let rows;
      try { rows = db.prepare(a.sql).all(...(a.params || [])); } finally { db.exec('PRAGMA query_only = OFF'); }
      return { count: rows.length, rows: rows.slice(0, 500) };
    } },
  { name: 'sql_execute', description: 'تنفيذ أمر SQL يعدّل البيانات (INSERT/UPDATE/DELETE/ALTER...). تحكم كامل: استعمله بحذر. ملاحظة: تغيير حالة طلبية بـ SQL لا يحتسب المخزون والأرباح، استعمل update_order_status لذلك.', inputSchema: S({ sql: str('الأمر'), params: { type: 'array', items: {} } }, ['sql']),
    run: a => { const res = db.prepare(a.sql).run(...(a.params || [])); return { changes: Number(res.changes), lastInsertRowid: Number(res.lastInsertRowid) }; } },

  { name: 'list_orders', description: 'لائحة الطلبيات مع فلترة.', inputSchema: S({ status: str('new, no_answer, postponed, confirmed, cancelled, out_of_stock, needs_mapping, packed, shipped, delivered, returned'), search: str('رقم الطلبية أو الاسم أو الهاتف أو التتبع'), marketer_id: int(''), limit: int('افتراضي 50'), offset: int('') }),
    run: a => {
      const w = ['1=1'], p = [];
      if (a.status) { w.push('o.status = ?'); p.push(a.status); }
      if (a.marketer_id) { w.push('o.marketer_id = ?'); p.push(a.marketer_id); }
      if (a.search) { w.push('(o.ref LIKE ? OR o.customer_name LIKE ? OR o.phone LIKE ? OR o.tracking_number LIKE ?)'); p.push(...Array(4).fill(`%${a.search}%`)); }
      return q.all(`SELECT o.id, o.ref, o.status, o.customer_name, o.phone, o.city, o.total_price, o.delivery_fee, o.tracking_number, o.source, o.created_at, u.name marketer FROM orders o JOIN users u ON u.id = o.marketer_id WHERE ${w.join(' AND ')} ORDER BY o.id DESC LIMIT ? OFFSET ?`, ...p, Math.min(a.limit || 50, 500), a.offset || 0);
    } },
  { name: 'get_order', description: 'تفاصيل طلبية: المنتجات، الحسابات، السجل.', inputSchema: S({ id: int(''), ref: str('') }),
    run: a => { const o = getOrder(a); const items = L.orderItems(o.id); return { order: o, items, breakdown: L.orderBreakdown(o, items), events: q.all('SELECT * FROM order_events WHERE order_id = ? ORDER BY id', o.id) }; } },
  { name: 'update_order_status', description: 'تغيير حالة طلبية مع حساب المخزون والأرباح تلقائياً. force=true يتجاوز ترتيب المراحل.', inputSchema: S({ id: int(''), ref: str(''), status: str('الحالة الجديدة'), note: str(''), force: { type: 'boolean' }, tracking: str('رقم التتبع عند الشحن'), postponed_to: str('YYYY-MM-DD') }, ['status']),
    run: a => { const o = getOrder(a); if (a.postponed_to) q.run('UPDATE orders SET postponed_to = ? WHERE id = ?', a.postponed_to, o.id); const st = L.setStatus(o.id, a.status, { note: a.note ? 'Claude: ' + a.note : 'Claude', force: !!a.force, tracking: a.tracking || null }); return { id: o.id, status: st }; } },
  { name: 'edit_order', description: 'تعديل معلومات طلبية: ' + ORDER_FIELDS.join(', '), inputSchema: S({ id: int(''), ref: str(''), fields: obj('الحقول والقيم') }, ['fields']),
    run: a => pickUpdate('orders', getOrder(a).id, a.fields, ORDER_FIELDS) },
  { name: 'create_order', description: 'إنشاء طلبية لمسوّق. items: [{sku, qty, unit_price}] أو {variant_id, qty}.', inputSchema: S({ marketer_id: int(''), customer_name: str(''), phone: str(''), city: str(''), address: str(''), notes: str(''), total_price: numb('ثمن البيع للزبون'), self_confirmed: { type: 'boolean', description: 'مؤكدة من فريق المسوّق' }, items: { type: 'array', items: { type: 'object' } } }, ['marketer_id', 'phone', 'items']),
    run: a => L.createOrder({ ...a, source: 'api' }) },
  { name: 'carrier_update', description: 'تطبيق تحديث من شركة التوصيل (مثل الـ webhook).', inputSchema: S({ tracking: str(''), ref: str(''), status: str('نص الحالة عند الشركة') }, ['status']),
    run: a => I.applyCarrierUpdate(a) },

  { name: 'list_products', description: 'لائحة المنتجات مع المخزون.', inputSchema: S({ status: str('pending, active, hidden, awaiting_stock'), owner_id: int(''), search: str('') }),
    run: a => {
      const w = ['1=1'], p = [];
      if (a.status) { w.push('p.status = ?'); p.push(a.status); }
      if (a.owner_id) { w.push('p.owner_id = ?'); p.push(a.owner_id); }
      if (a.search) { w.push('(p.name LIKE ? OR p.code LIKE ?)'); p.push(`%${a.search}%`, `%${a.search}%`); }
      return q.all(`SELECT p.*, u.name owner, (SELECT COALESCE(SUM(stock),0) FROM variants WHERE product_id = p.id) stock FROM products p JOIN users u ON u.id = p.owner_id WHERE ${w.join(' AND ')} ORDER BY p.id DESC LIMIT 300`, ...p);
    } },
  { name: 'get_product', description: 'تفاصيل منتج مع المقاسات والألوان والمواد الإعلانية.', inputSchema: S({ id: int('') }, ['id']),
    run: a => ({ product: q.get('SELECT * FROM products WHERE id = ?', a.id), variants: q.all('SELECT * FROM variants WHERE product_id = ? ORDER BY id', a.id), creatives: q.all('SELECT id, kind, original_name, size FROM creatives WHERE product_id = ?', a.id) }) },
  { name: 'update_product', description: 'تعديل منتج: ' + PRODUCT_FIELDS.join(', '), inputSchema: S({ id: int(''), fields: obj('') }, ['id', 'fields']),
    run: a => pickUpdate('products', a.id, a.fields, PRODUCT_FIELDS) },
  { name: 'create_product', description: 'إضافة منتج. variants: [{size, color, stock}]', inputSchema: S({ owner_id: int('المصنع أو المسوّق'), owner_type: str('factory أو marketer_own'), name: str(''), category: str(''), description: str(''), factory_price: numb(''), factory_profit: numb(''), wholesale_price: numb(''), service_fee: numb(''), suggested_price: numb(''), status: str(''), variants: { type: 'array', items: { type: 'object' } } }, ['owner_id', 'name']),
    run: a => tx(() => {
      const type = a.owner_type === 'marketer_own' ? 'marketer_own' : 'factory';
      const res = q.run(`INSERT INTO products(owner_id, owner_type, name, category, description, factory_price, factory_profit, wholesale_price, service_fee, suggested_price, status) VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
        a.owner_id, type, a.name, a.category || '', a.description || '', a.factory_price || 0, a.factory_profit || 0, a.wholesale_price || 0, a.service_fee || 0, a.suggested_price || null, a.status || 'pending');
      const id = Number(res.lastInsertRowid), code = 'KH' + String(id).padStart(4, '0');
      q.run('UPDATE products SET code = ? WHERE id = ?', code, id);
      for (const v of a.variants || []) q.run('INSERT INTO variants(product_id, size, color, sku, stock) VALUES (?,?,?,?,?)', id, v.size || '', v.color || '', [code, v.size, v.color].filter(Boolean).join('-').toUpperCase().replace(/\s+/g, ''), Number(v.stock) || 0);
      return { id, code };
    }) },
  { name: 'set_stock', description: 'تحديد مخزون مقاس/لون (variant_id) أو إضافة مقاس جديد (product_id + size + color).', inputSchema: S({ variant_id: int(''), product_id: int(''), size: str(''), color: str(''), stock: int('الكمية الجديدة'), add: int('أو أضف/أنقص هذا العدد') }),
    run: a => {
      let v = a.variant_id ? q.get('SELECT * FROM variants WHERE id = ?', a.variant_id) : q.get('SELECT * FROM variants WHERE product_id = ? AND size = ? AND color = ?', a.product_id, a.size || '', a.color || '');
      if (!v) {
        if (!a.product_id) throw new Error('المقاس غير موجود');
        const p = q.get('SELECT code FROM products WHERE id = ?', a.product_id);
        const res = q.run('INSERT INTO variants(product_id, size, color, sku, stock) VALUES (?,?,?,?,0)', a.product_id, a.size || '', a.color || '', [p.code, a.size, a.color].filter(Boolean).join('-').toUpperCase().replace(/\s+/g, ''));
        v = q.get('SELECT * FROM variants WHERE id = ?', res.lastInsertRowid);
      }
      const stock = a.stock !== undefined ? Number(a.stock) : v.stock + Number(a.add || 0);
      q.run('UPDATE variants SET stock = ? WHERE id = ?', Math.max(0, stock), v.id);
      L.checkStockAlerts(v.id);
      return q.get('SELECT * FROM variants WHERE id = ?', v.id);
    } },

  { name: 'list_users', description: 'لائحة الحسابات مع الأرصدة.', inputSchema: S({ role: str('admin, marketer, factory, agent, warehouse'), status: str('active, pending, suspended') }),
    run: a => q.all(`SELECT u.id, u.role, u.name, u.company, u.phone, u.email, u.city, u.status, u.rib, u.created_at, (SELECT COALESCE(SUM(amount),0) FROM ledger WHERE user_id = u.id) balance FROM users u WHERE (? IS NULL OR role = ?) AND (? IS NULL OR status = ?) ORDER BY id DESC`, a.role || null, a.role || null, a.status || null, a.status || null) },
  { name: 'create_user', description: 'إنشاء حساب (مثلاً موظف تأكيد أو مخزن).', inputSchema: S({ role: str(''), name: str(''), email: str(''), password: str('8 حروف على الأقل'), phone: str(''), company: str('') }, ['role', 'name', 'email', 'password']),
    run: a => { if (String(a.password).length < 8) throw new Error('كلمة المرور قصيرة'); const res = q.run('INSERT INTO users(role, name, company, phone, email, password_hash) VALUES (?,?,?,?,?,?)', a.role, a.name, a.company || null, L.normPhone(a.phone), a.email.toLowerCase(), hashPassword(a.password)); return { id: Number(res.lastInsertRowid) }; } },
  { name: 'update_user', description: 'تعديل حساب: ' + USER_FIELDS.join(', ') + ' (و password لكلمة مرور جديدة).', inputSchema: S({ id: int(''), fields: obj('') }, ['id', 'fields']),
    run: a => {
      const f = { ...a.fields };
      if (f.password) { q.run('UPDATE users SET password_hash = ? WHERE id = ?', hashPassword(String(f.password)), a.id); delete f.password; }
      if (f.status && f.status !== 'active') q.run('DELETE FROM sessions WHERE user_id = ?', a.id);
      const u = Object.keys(f).length ? pickUpdate('users', a.id, f, USER_FIELDS) : q.get('SELECT * FROM users WHERE id = ?', a.id);
      delete u.password_hash; return u;
    } },
  { name: 'adjust_balance', description: 'زيادة أو اقتطاع مبلغ من رصيد حساب (سالب للاقتطاع).', inputSchema: S({ user_id: int(''), amount: numb(''), note: str('السبب') }, ['user_id', 'amount', 'note']),
    run: a => { q.run('INSERT INTO ledger(user_id, kind, amount, gross, note) VALUES (?,?,?,?,?)', a.user_id, 'adjustment', a.amount, a.amount > 0 ? a.amount : 0, a.note); L.notify(a.user_id, 'تعديل في رصيدك', `${a.amount} · ${a.note}`, '/wallet'); return { balance: L.balance(a.user_id) }; } },

  { name: 'list_payouts', description: 'السحوبات.', inputSchema: S({ status: str('requested, paid, rejected') }),
    run: a => q.all('SELECT p.*, u.name, u.role FROM payouts p JOIN users u ON u.id = p.user_id WHERE (? IS NULL OR p.status = ?) ORDER BY p.id DESC LIMIT 300', a.status || null, a.status || null) },
  { name: 'run_due_payouts', description: 'إنشاء فواتير السحب لكل الحسابات التي حان موعدها.', inputSchema: S({}), run: () => L.runDuePayouts('claude') },
  { name: 'mark_payout', description: 'تسجيل سحب كمدفوع (paid) أو رفضه (rejected). يُسجَّل فقط، ولا يحوّل الأموال.', inputSchema: S({ id: int(''), status: str('paid أو rejected'), note: str('مرجع التحويل أو السبب') }, ['id', 'status']),
    run: a => { L.markPayout(a.id, a.status === 'paid' ? 'paid' : 'rejected', 'claude', a.note || ''); return q.get('SELECT * FROM payouts WHERE id = ?', a.id); } },

  { name: 'get_settings', description: 'كل إعدادات المنصة (المفاتيح السرية مخفية).', inputSchema: S({}),
    run: () => Object.fromEntries(q.all('SELECT key, value FROM settings').map(s => [s.key, /token|key|secret/.test(s.key) && s.value ? '••••' : s.value])) },
  { name: 'set_setting', description: 'تغيير إعداد. المفاتيح: ' + Object.keys(DEFAULT_SETTINGS).filter(k => k !== 'api_token').join(', '), inputSchema: S({ key: str(''), value: str('') }, ['key', 'value']),
    run: a => { if (a.key === 'api_token') throw new Error('مفتاح Claude لا يتغير إلا من صفحة الإعدادات'); setSetting(a.key, String(a.value)); return { ok: true }; } },
  { name: 'set_city_fee', description: 'تحديد ثمن التوصيل لمدينة (أو إضافتها).', inputSchema: S({ city: str(''), fee: numb(''), active: { type: 'boolean' } }, ['city', 'fee']),
    run: a => { q.run('INSERT INTO cities(name, delivery_fee, active) VALUES (?,?,?) ON CONFLICT(name) DO UPDATE SET delivery_fee = excluded.delivery_fee, active = excluded.active', a.city.trim(), a.fee, a.active === false ? 0 : 1); return q.get('SELECT * FROM cities WHERE name = ?', a.city.trim()); } },
  { name: 'notify_user', description: 'إرسال إشعار داخل المنصة لحساب أو لكل حسابات دور معين.', inputSchema: S({ user_id: int(''), role: str(''), title: str(''), body: str(''), link: str('') }, ['title']),
    run: a => { if (a.user_id) L.notify(a.user_id, a.title, a.body || '', a.link || ''); else if (a.role) L.notifyRole(a.role, a.title, a.body || '', a.link || ''); else throw new Error('حدد user_id أو role'); return { ok: true }; } },
];
const TOOL_MAP = Object.fromEntries(TOOLS.map(t => [t.name, t]));

async function callTool(name, args) {
  const t = TOOL_MAP[name];
  if (!t) throw new Error('أداة غير معروفة: ' + name);
  const out = await t.run(args || {});
  if (t.name.match(/^(sql_execute|update|edit|create|set|adjust|mark|run|notify)/)) audit('claude', 'tool:' + name, JSON.stringify(args || {}).slice(0, 500));
  return out;
}

// ───── MCP ─────
async function mcp(req, res) {
  if (req.method === 'GET') return res.status(405).set('Allow', 'POST').json({ error: 'use POST' });
  if (req.method === 'DELETE') return res.status(200).end();
  const msgs = Array.isArray(req.body) ? req.body : [req.body];
  const out = [];
  for (const m of msgs) {
    if (!m || m.jsonrpc !== '2.0' || !m.method) { if (m && m.id !== undefined) out.push({ jsonrpc: '2.0', id: m.id, error: { code: -32600, message: 'Invalid request' } }); continue; }
    if (m.id === undefined || m.id === null) continue; // notification
    let result, error;
    try {
      if (m.method === 'initialize') result = { protocolVersion: m.params?.protocolVersion || '2025-06-18', capabilities: { tools: { listChanged: false } }, serverInfo: { name: setting('platform_name') + ' platform', version: '1.0.0' }, instructions: 'أدوات للتحكم الكامل في منصة الأفيلييت: الطلبيات، المنتجات، المخزون، الحسابات، السحوبات، الإعدادات، و SQL مباشر.' };
      else if (m.method === 'ping') result = {};
      else if (m.method === 'tools/list') result = { tools: TOOLS.map(({ name, description, inputSchema }) => ({ name, description, inputSchema })) };
      else if (m.method === 'tools/call') {
        try { const data = await callTool(m.params?.name, m.params?.arguments); result = { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] }; }
        catch (e) { result = { content: [{ type: 'text', text: 'خطأ: ' + e.message }], isError: true }; }
      } else if (m.method === 'resources/list') result = { resources: [] };
      else if (m.method === 'prompts/list') result = { prompts: [] };
      else error = { code: -32601, message: 'Method not found' };
    } catch (e) { error = { code: -32603, message: e.message }; }
    out.push(error ? { jsonrpc: '2.0', id: m.id, error } : { jsonrpc: '2.0', id: m.id, result });
  }
  if (!out.length) return res.status(202).end();
  res.json(Array.isArray(req.body) ? out : out[0]);
}
r.all('/mcp/:token', (req, res, next) => { if (!tokenOk(req.params.token)) return res.status(401).json({ error: 'unauthorized' }); mcp(req, res).catch(next); });
r.all('/mcp', (req, res, next) => { if (!tokenOk(bearer(req))) return res.status(401).json({ error: 'unauthorized' }); mcp(req, res).catch(next); });

// ───── REST ─────
r.use('/api/v1', (req, res, next) => tokenOk(bearer(req)) ? next() : res.status(401).json({ error: 'unauthorized' }));
r.get('/api/v1/tools', (req, res) => res.json(TOOLS.map(({ name, description, inputSchema }) => ({ name, description, inputSchema }))));
r.post('/api/v1/tools/:name', async (req, res) => {
  try { res.json({ ok: true, data: await callTool(req.params.name, req.body) }); }
  catch (e) { res.status(400).json({ ok: false, error: e.message }); }
});
r.get('/api/v1/orders', async (req, res) => res.json(await callTool('list_orders', { ...req.query, limit: Number(req.query.limit) || 50, offset: Number(req.query.offset) || 0 })));
r.get('/api/v1/orders/:ref', async (req, res) => { try { res.json(await callTool('get_order', /^\d+$/.test(req.params.ref) ? { id: Number(req.params.ref) } : { ref: req.params.ref })); } catch (e) { res.status(404).json({ error: e.message }); } });

module.exports = { router: r, TOOLS, callTool };
