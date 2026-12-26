'use strict';
// لوحة الإدارة الرئيسية: كل الأدوات فبلاصة وحدة بأزرار واضحة، زر يدوي لكل حاجة أوتوماتيكية،
// «شوف المنصة كـ…» (الدخول لحساب أي فئة والرجوع)، ومساحة مسوّق خاصة بالإدارة باش تطلق منتجات بيدها.
const express = require('express');
const crypto = require('node:crypto');
const { q, setting, audit } = require('../db');
const { requireRole, hashPassword } = require('../auth');
const { h, layout, money, stat, csrfInput, redirectMsg, ROLE } = require('../ui');
const I = require('../i18n');
const L = require('../logic');

const r = express.Router();
const HOME = { admin: '/admin', marketer: '/m', factory: '/f', agent: '/agent', warehouse: '/warehouse', client: '/c' };
const COOKIE = 'khs', BACK = 'khs_back';
const cookies = req => Object.fromEntries((req.headers.cookie || '').split(';').map(p => p.trim().split('=')).filter(p => p[0]).map(([k, ...v]) => [k, decodeURIComponent(v.join('='))]));
const secure = req => req.secure || req.headers['x-forwarded-proto'] === 'https';
const ck = (req, name, val, maxAge) => `${name}=${val}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure(req) ? '; Secure' : ''}`;

function newSession(userId) {
  const token = crypto.randomBytes(32).toString('hex');
  q.run('INSERT INTO sessions(token, user_id, csrf, expires_at) VALUES (?,?,?,?)', token, userId, require('../auth').userCsrf(userId), new Date(Date.now() + 864e5).toISOString());
  return token;
}
// الإدارة اللي كتشوف المنصة كمستعمل آخر (للشريط فوق الصفحة)
function backAdmin(req) {
  const t = cookies(req)[BACK];
  if (!t) return null;
  const s = q.get("SELECT u.id, u.name FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ? AND u.role = 'admin' AND u.status = 'active' AND s.expires_at > ?", t, new Date().toISOString());
  return s || null;
}
function switchTo(req, res, user, to) {
  const cur = cookies(req)[COOKIE];
  const token = newSession(user.id);
  res.append('Set-Cookie', ck(req, COOKIE, token, 86400));
  if (!backAdmin(req)) res.append('Set-Cookie', ck(req, BACK, cur, 86400));
  audit(req.user.id, 'view_as', { user: user.id, role: user.role });
  res.redirect(to || (user.role === 'marketer' && user.wing === 'beauty' ? '/beauty/app' : HOME[user.role]) || '/');
}

// مساحة المسوّق ديال الإدارة (حساب مسوّق مربوط بالمدير)
function houseMarketer(admin) {
  const email = `house-${admin.id}@tajer.local`;
  let u = q.get("SELECT * FROM users WHERE email = ? AND role = 'marketer'", email);
  if (!u) {
    const id = Number(q.run("INSERT INTO users(role, name, email, password_hash, status) VALUES ('marketer', ?, ?, ?, 'active')",
      `${setting('platform_name')} · ${admin.name}`, email, hashPassword(crypto.randomBytes(18).toString('hex'))).lastInsertRowid);
    u = q.get('SELECT * FROM users WHERE id = ?', id);
  }
  return u;
}

r.post('/admin/workspace', requireRole('admin'), (req, res) => {
  const go = parseInt(req.query.go) || 0;
  switchTo(req, res, houseMarketer(req.user), go ? `/m/launch/${go}` : '/m');
});
r.post('/admin/as/:id', requireRole('admin'), (req, res) => {
  const u = q.get("SELECT * FROM users WHERE id = ? AND role != 'admin' AND status = 'active'", req.params.id);
  if (!u) return redirectMsg(res, '/admin', I.x(req, 'الحساب غير موجود أو غير مفعّل', 'الحساب ما كاينش ولا ما مفعلش', 'Account not found or inactive'), true);
  switchTo(req, res, u);
});
r.post('/admin/as-role/:role', requireRole('admin'), (req, res) => {
  const role = req.params.role;
  if (role === 'marketer') return switchTo(req, res, houseMarketer(req.user));
  const kind = role === 'coop' ? 'coop' : '';
  const real = role === 'coop' ? 'factory' : role;
  const u = q.get("SELECT * FROM users WHERE role = ? AND status = 'active' AND (? = '' OR kind = ?) ORDER BY id LIMIT 1", real, kind, kind);
  if (!u) return redirectMsg(res, '/admin', I.x(req, 'ما زال لا يوجد حساب من هذه الفئة. أنشئه من «الحسابات».', 'مازال ما كاين حتى حساب من هاد الفئة. صاوبو من «الحسابات».', 'No account of this type yet. Create one under Accounts.'), true);
  switchTo(req, res, u);
});
// الرجوع للإدارة (كيخدم من أي حساب، غير إلا كان كوكي الرجوع صحيح)
r.post('/admin/back', (req, res) => {
  const a = backAdmin(req);
  if (!a) return res.redirect('/login');
  const cur = cookies(req)[COOKIE];
  if (cur) q.run('DELETE FROM sessions WHERE token = ?', cur);
  res.append('Set-Cookie', ck(req, COOKIE, cookies(req)[BACK], 30 * 86400));
  res.append('Set-Cookie', ck(req, BACK, '', 0));
  const next = String(req.query.next || '');
  res.redirect(/^\/admin(\/[\w\-\/]*)?$/.test(next) ? next : '/admin');
});

// الأزرار اليدوية لكل حاجة أوتوماتيكية
const JOBS = {
  ai: [() => require('../ai').tick(), 'توليد الصور والفيديو', 'كل 15 ثانية'],
  wa: [() => require('../waagent').tick(), 'وكيل واتساب', 'كل دقيقة'],
  autopilot: [async () => { const AP = require('../autopilot'); let n = 0; for (const a of q.all('SELECT marketer_id FROM autopilot WHERE enabled = 1')) { await AP.runFor(a.marketer_id); n++; } return n; }, 'Autopilot الإعلانات', 'حسب كل مسوّق'],
  digests: [() => L.runHourlyDigests(), 'ملخص واتساب للمسوّقين', 'كل ساعة'],
  payouts: [() => L.runDuePayouts(null).length, 'السحوبات المستحقة', 'يدوي'],
};
r.post('/admin/run/:job', requireRole('admin'), async (req, res) => {
  const j = JOBS[req.params.job];
  if (!j) return res.status(404).end();
  try { const out = await j[0](); audit(req.user.id, 'run_' + req.params.job, ''); redirectMsg(res, req.get('referer') && req.get('referer').includes('/admin') ? '/admin' : '/admin', `${I.x(req, 'تم التشغيل', 'تشغّل', 'Ran')}: ${I.tr(req, j[1])}${typeof out === 'object' && out ? ' · ' + JSON.stringify(out).replace(/[{}"]/g, '').slice(0, 120) : ''}`); }
  catch (e) { redirectMsg(res, '/admin', `${j[1]}: ${e.message}`, true); }
});

// ───── لوحة الإدارة: شنو كيتسناك اليوم ─────
r.get('/admin', requireRole('admin'), (req, res) => {
  const n = sql => q.get(sql).c;
  const C = {
    toconfirm: n("SELECT COUNT(*) c FROM orders WHERE status IN ('new','no_answer','postponed')"), topack: n("SELECT COUNT(*) c FROM orders WHERE status = 'confirmed'"),
    shipped: n("SELECT COUNT(*) c FROM orders WHERE status = 'shipped'"), pending: n("SELECT COUNT(*) c FROM products WHERE status = 'pending'"),
    payouts: n("SELECT COUNT(*) c FROM payouts WHERE status = 'requested'"), users: n("SELECT COUNT(*) c FROM users WHERE status = 'pending'"),
    delivered: n("SELECT COUNT(*) c FROM orders WHERE status = 'delivered'"), orders: n('SELECT COUNT(*) c FROM orders'),
  };
  const AI = require('../ai');
  const keys = [['الكلام (Claude)', AI.textEnabled()], ['التصاور والفيديو (Higgsfield)', AI.mediaEnabled() && !!setting('hf_image_model')]];
  const base = require('../storage').publicBase(req);
  const todo = [
    ['/agent', C.toconfirm, 'طلبيات كيتسناو التأكيد'], ['/warehouse', C.topack, 'طلبيات كيتسناو التغليف'], ['/admin/orders?status=shipped', C.shipped, 'طلبيات فالطريق'],
    ['/admin/products?status=pending', C.pending, 'موديلات كيتسناو الموافقة'], ['/admin/users?status=pending', C.users, 'حسابات كيتسناو الموافقة'], ['/admin/payouts', C.payouts, 'سحوبات كيتسناو الخلاص'],
  ];
  const top = q.all("SELECT p.id, p.name, p.wholesale_price, (SELECT id FROM creatives c WHERE c.product_id = p.id AND c.kind = 'image' ORDER BY id LIMIT 1) img FROM products p WHERE p.status = 'active' ORDER BY p.id DESC LIMIT 4");
  const roles = [['marketer', 'بائع'], ['factory', 'معمل'], ['agent', 'موظف التأكيد'], ['warehouse', 'المخزن']];
  res.send(layout(req, 'اليوم', `
  <div class="today">${todo.map(([href, c, l]) => `<a class="td-card${c ? ' hot' : ''}" href="${href}"><strong>${c}</strong><span>${l}</span></a>`).join('')}</div>
  <p class="muted">${C.orders ? `${C.orders} طلبية فالمجموع، منها ${C.delivered} توصلات. <a href="/admin/stats">الأرقام كاملين</a>` : 'مازال ما كاين حتى طلبية.'}</p>

  <div class="card"><div class="card-h"><h3>جرب الإطلاق بحال بائع</h3>
    <form method="post" action="/admin/workspace" class="inline">${csrfInput(req)}<button class="btn sm">حل الحساب ديال البائع</button></form></div>
    ${top.length ? `<div class="hb-prods">${top.map(p => `<form method="post" action="/admin/workspace?go=${p.id}" class="hb-prod">${csrfInput(req)}<button>${p.img ? `<img src="${require('../storage').creativeSrc(p.img)}" alt="" loading="lazy">` : ''}<b>${h(p.name)}</b><small>الجملة ${money(p.wholesale_price)}</small><em>طلق</em></button></form>`).join('')}</div>` : '<p class="muted">مازال ما كاين حتى موديل معروض.</p>'}</div>

  <div class="card"><h3>شوف المنصة بحال</h3>
    <div class="hb-roles">${roles.map(([k, l]) => `<form method="post" action="/admin/as-role/${k}">${csrfInput(req)}<button class="btn ghost">${l}</button></form>`).join('')}</div></div>

  <div class="card"><h3>روابط التسجيل</h3>
    <div class="grid2"><label>البائعين<div class="copyrow"><input readonly dir="ltr" value="${h(base)}/join/marketer"></div></label>
    <label>المعامل<div class="copyrow"><input readonly dir="ltr" value="${h(base)}/join/factory"></div></label></div></div>

  <div class="hb-keys">${keys.map(([l, okk]) => `<span class="${okk ? 'on' : 'off'}">${l}: ${okk ? 'خدام' : 'ما مربوطش'}</span>`).join('')}<a href="/admin/health">التفاصيل</a></div>`));
});

module.exports = { router: r, backAdmin };
