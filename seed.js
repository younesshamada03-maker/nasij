'use strict';
// تهيئة المنصة: حساب الإدارة + المدن. استعمل --demo لإضافة بيانات تجريبية.
const crypto = require('node:crypto');
const { q, tx } = require('./src/db');
const { hashPassword } = require('./src/auth');

const CITIES = ['الدار البيضاء', 'الرباط', 'سلا', 'تمارة', 'القنيطرة', 'المحمدية', 'برشيد', 'سطات', 'الجديدة', 'آسفي', 'مراكش', 'أكادير', 'إنزكان', 'آيت ملول', 'تارودانت', 'تزنيت', 'كلميم', 'العيون', 'الداخلة', 'ورزازات', 'الرشيدية', 'بني ملال', 'خريبكة', 'الفقيه بن صالح', 'خنيفرة', 'فاس', 'مكناس', 'إفران', 'تازة', 'وجدة', 'الناظور', 'بركان', 'الحسيمة', 'طنجة', 'تطوان', 'العرائش', 'القصر الكبير', 'شفشاون', 'الفنيدق', 'المضيق', 'سيدي قاسم', 'سيدي سليمان', 'الصويرة', 'قلعة السراغنة', 'بنسليمان', 'الخميسات', 'وزان', 'تاوريرت', 'جرسيف', 'الصخيرات'];

tx(() => {
  for (const c of CITIES) q.run('INSERT OR IGNORE INTO cities(name, delivery_fee) VALUES (?, 0)', c);
});

if (!q.get("SELECT id FROM users WHERE role = 'admin'")) {
  const email = (process.env.ADMIN_EMAIL || 'admin@nasij.local').toLowerCase();
  const pass = process.env.ADMIN_PASSWORD || crypto.randomBytes(6).toString('base64url');
  q.run("INSERT INTO users(role, name, email, password_hash) VALUES ('admin', 'الإدارة', ?, ?)", email, hashPassword(pass));
  console.log(process.env.ADMIN_PASSWORD ? `حساب الإدارة: ${email} (كلمة المرور هي التي وضعتها في ADMIN_PASSWORD)` : `حساب الإدارة: ${email}  كلمة المرور: ${pass}  (غيّرها من صفحة الحساب)`);
} else console.log('حساب الإدارة موجود.');

if (process.argv.includes('--demo')) {
  const pass = hashPassword('demo12345');
  const mk = (role, name, email, extra = {}) => {
    const ex = q.get('SELECT id FROM users WHERE email = ?', email);
    if (ex) return ex.id;
    return Number(q.run('INSERT INTO users(role, name, email, password_hash, phone, company, rib, bank_name, account_holder) VALUES (?,?,?,?,?,?,?,?,?)',
      role, name, email, pass, extra.phone || null, extra.company || null, extra.rib || null, extra.bank || null, extra.holder || null).lastInsertRowid);
  };
  const f = mk('factory', 'كريم', 'factory@demo.ma', { company: 'مصنع النسيج (تجريبي)', phone: '0600000001', rib: '000000000000000000000001', bank: 'بنك تجريبي', holder: 'مصنع النسيج' });
  const m = mk('marketer', 'سارة', 'marketer@demo.ma', { phone: '0600000002', rib: '000000000000000000000002', bank: 'بنك تجريبي', holder: 'سارة' });
  mk('agent', 'موظف التأكيد', 'agent@demo.ma');
  mk('warehouse', 'المخزن', 'warehouse@demo.ma');
  if (!q.get('SELECT id FROM products WHERE owner_id = ?', f)) {
    tx(() => {
      const id = Number(q.run(`INSERT INTO products(owner_id, owner_type, name, category, description, factory_price, factory_profit, wholesale_price, suggested_price, status, tested, test_notes)
        VALUES (?, 'factory', 'جلابة نسائية (تجريبي)', 'نساء', 'منتج تجريبي للتجربة فقط', 120, 30, 150, 249, 'active', 1, 'تجربة داخلية')`, f).lastInsertRowid);
      q.run('UPDATE products SET code = ? WHERE id = ?', 'KH' + String(id).padStart(4, '0'), id);
      for (const s of ['S', 'M', 'L']) for (const c of ['أسود', 'بيج']) q.run('INSERT INTO variants(product_id, size, color, sku, stock) VALUES (?,?,?,?,?)', id, s, c, `KH${String(id).padStart(4, '0')}-${s}-${c}`, 6);
    });
  }
  console.log('بيانات تجريبية: factory@demo.ma / marketer@demo.ma / agent@demo.ma / warehouse@demo.ma — كلمة المرور demo12345');
}
