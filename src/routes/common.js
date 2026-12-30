'use strict';
const express = require('express');
const I = require('../i18n');
const path = require('node:path');
const fs = require('node:fs');
const multer = require('multer');
const { q, tx, setting, num, DATA_DIR, audit } = require('../db');
const { hashPassword, verifyPassword, createSession, destroySession, requireRole } = require('../auth');
const ui = require('../ui');
const { h, layout, money, date, table, stat, csrfInput, redirectMsg, badge, PAYOUT_STATUS, ROLE, logo, statusBadge } = ui;
const L = require('../logic');
const V = require('../views');
const { streamZip } = require('../zip');
const LP = require('../landing');

const r = express.Router();
const UP = path.join(DATA_DIR, 'uploads');
const upload = multer({
  storage: multer.diskStorage({
    destination: UP,
    filename: (req, f, cb) => cb(null, `${Date.now()}-${L.genToken(6)}${require('../safefile').extFor(f.mimetype)}`),
  }),
  limits: { fileSize: 100 * 1024 * 1024, files: 30 },
  fileFilter: (req, f, cb) => cb(null, require('../safefile').okMime(f.mimetype, /^(image|video)\//)),
});

const HOME = { admin: '/admin', marketer: '/m/home', factory: '/f/products', agent: '/agent', warehouse: '/warehouse', client: '/c' };

r.get('/', (req, res) => {
  if (req.user) return res.redirect(HOME[req.user.role]);
  res.send(process.env.WINGS === 'all' ? require('../home').landing(req) : require('../homedk').home(req));
});
// صفحة عامة لكل فئة: كل واحد كيشوف غير الصفحة ديالو
r.get('/for/:who', (req, res, next) => {
  const who = LP.WHO[req.params.who]; if (!who) return next();
  if (who === 'marketer') return res.redirect(301, '/');
  res.send(require('../home').page(req, who));
});

// ───── الدخول والتسجيل ─────
function authPage(req, title, inner) {
  return LP.authShell(req, title, h(title), '', inner);
}
r.get('/login', (req, res) => {
  res.send(LP.authShell(req, 'تسجيل الدخول', I.tr(req, 'مرحباً بعودتك'), I.tr(req, 'ادخل إلى حسابك لمتابعة طلبياتك وأرباحك.'), require('./waauth').block(req, 'login') + I.trHtml(req, `
  <form method="post" action="/login" class="form">
    <input type="hidden" name="next" value="${h(req.query.next)}">
    <label>البريد الإلكتروني أو الهاتف<input name="login" required autocomplete="username" dir="ltr"></label>
    <label>كلمة المرور<input type="password" name="password" required autocomplete="current-password"></label>
    <button class="btn block">تسجيل الدخول</button></form>`), { alt: `<p class="au-alt">${I.tr(req, 'ليس لديك حساب؟')} <a href="/join/marketer">${I.tr(req, 'سجّل مجاناً')}</a></p>` }));
});
const loginTries = new Map();
r.post('/login', (req, res) => {
  const ip = req.ip;
  const t = loginTries.get(ip) || { n: 0, at: Date.now() };
  if (Date.now() - t.at > 15 * 60e3) { t.n = 0; t.at = Date.now(); }
  if (t.n >= 10) return redirectMsg(res, '/login', 'محاولات كثيرة، حاول بعد 15 دقيقة', true);
  const login = String(req.body.login || '').trim();
  const ph = /^[+\d\s\-٠-٩۰-۹]+$/.test(login) && /[\d٠-٩۰-۹]/.test(login) ? L.normPhone(login) : '';
  const u = q.get('SELECT * FROM users WHERE email = ? COLLATE NOCASE', login) || (ph ? q.get('SELECT * FROM users WHERE phone = ?', ph) : null);
  if (!u || !verifyPassword(req.body.password, u.password_hash)) {
    t.n++; loginTries.set(ip, t);
    return redirectMsg(res, '/login', 'المعلومات غير صحيحة', true);
  }
  if (u.status !== 'active') return redirectMsg(res, '/login', 'الحساب موقوف أو في انتظار التفعيل، تواصل مع الإدارة', true);
  loginTries.delete(ip);
  if (req.user) destroySession(req, res);
  createSession(res, u.id, req.secure);
  const next = String(req.body.next || '');
  res.redirect(next.startsWith('/') && !next.startsWith('//') && !next.startsWith('/\\') ? next : u.role === 'marketer' && u.wing === 'beauty' ? '/beauty/app' : HOME[u.role]);
});
r.post('/logout', (req, res) => { destroySession(req, res); res.redirect('/login'); });

// رابط تسجيل خاص لكل فئة: كل واحد كيشوف غير الفورم ديالو، بلا اختيار
const JOIN = { marketer: 'marketer', factory: 'factory', coop: 'coop', business: 'client', client: 'client' };
r.get('/join/:who', (req, res, next) => { if (!JOIN[req.params.who]) return next(); return registerPage(req, res, JOIN[req.params.who]); });
r.get('/register', (req, res) => registerPage(req, res, req.query.role));
function registerPage(req, res, want) {
  if (setting('allow_registration') !== '1') return res.send(authPage(req, 'التسجيل', '<p>التسجيل مغلق حالياً. تواصل مع الإدارة.</p>'));
  const ROLES = { marketer: 'مسوّق', factory: 'مصنع', coop: 'تعاونية', client: 'مطعم أو محل' };
  const role = ROLES[want] ? want : 'marketer';
  const MK = require('../markets');
  const gulf = MK.all(true).filter(m => m.code !== 'MA');
  const sub = { marketer: 'أطلق منتجاتك بنقرة: الصور والفيديو وصفحة الهبوط، والتأكيد والتوصيل علينا.', factory: 'سجّل مصنعك وأضف منتجاتك ليبيعها المسوّقون.', coop: 'متجر لمنتجات تعاونيتك: رابط واحد، صفحة لكل منتج، والتأكيد والتوصيل علينا.', client: 'موقع، صور وفيديوهات، إدارة إنستغرام وإعلانات لمطعمك أو مقهاك أو فندقك.' }[role];
  const org = role === 'factory' ? 'اسم المصنع' : role === 'coop' ? 'اسم التعاونية' : role === 'client' ? 'اسم المحل' : '';
  const needEmail = role === 'factory' || role === 'coop';
  res.send(LP.authShell(req, 'إنشاء حساب', I.tr(req, 'أنشئ حسابك مجاناً'), I.tr(req, sub), (role === 'marketer' ? require('./waauth').block(req, 'signup') : '') + I.trHtml(req, `
  <form method="post" action="/register" class="form">
    <input type="hidden" name="role" value="${role}">
    <label>${org ? 'اسم المسؤول' : 'الاسم الكامل'}<input name="name" required></label>
    ${org ? `<label>${org}<input name="company" required></label>` : ''}
    ${role === 'factory' && gulf.length ? `<label>البلد<select name="country"><option value="MA">المغرب</option>${gulf.map(m => `<option value="${m.code}">${h(m.name)}</option>`).join('')}</select></label>` : ''}
    <label>الهاتف<input name="phone" required dir="ltr" inputmode="numeric" autocomplete="tel" maxlength="20" placeholder="0600000000"></label>
    ${needEmail ? '<label>البريد الإلكتروني<input type="email" name="email" required dir="ltr"></label>' : ''}
    ${org ? '<label>المدينة<input name="city"></label>' : ''}
    <label>كلمة المرور <small>(8 أحرف على الأقل)</small><input type="password" name="password" minlength="8" required autocomplete="new-password"></label>
    ${needEmail ? '' : '<details class="more"><summary>البريد الإلكتروني (اختياري)</summary><label>البريد الإلكتروني<input type="email" name="email" dir="ltr"></label></details>'}
    <button class="btn block">إنشاء الحساب</button></form>
    <script>(function(){var f=document.querySelector('form[action="/register"]');if(!f)return;var K='regform:'+location.pathname,E=f.elements;
    E.phone.addEventListener('input',function(){var x=E.phone,v=x.value.replace(/[\u0660-\u0669]/g,function(d){return d.charCodeAt(0)-1632}).replace(/[\u06f0-\u06f9]/g,function(d){return d.charCodeAt(0)-1776}).replace(/[^0-9]/g,'');if(v!==x.value)x.value=v});
    try{if(/[?&]err=/.test(location.search)){var d=JSON.parse(sessionStorage.getItem(K)||'{}');Object.keys(d).forEach(function(k){if(E[k]&&E[k].type!=='password')E[k].value=d[k]})}}catch(e){}
    f.addEventListener('submit',function(){var d={};['name','company','phone','email','city','country'].forEach(function(k){if(E[k])d[k]=E[k].value});try{sessionStorage.setItem(K,JSON.stringify(d))}catch(e){}})})()</script>`), { who: role, home: { marketer: '/', factory: '/for/factory', coop: '/for/coop', client: '/for/business' }[role], alt: I.trHtml(req, '<p class="au-alt">لديك حساب؟ <a href="/login">تسجيل الدخول</a></p>') }));
}
r.post('/register', (req, res) => {
  if (setting('allow_registration') !== '1') return res.redirect('/register');
  const b = req.body;
  const pick = ['marketer', 'factory', 'coop', 'client'].includes(b.role) ? b.role : 'marketer';
  const role = pick === 'coop' ? 'factory' : pick, kind = pick === 'coop' ? 'coop' : '';
  const back = '/join/' + (pick === 'client' ? 'business' : pick);
  const MK = require('../markets');
  const country = role === 'factory' ? MK.get(b.country || 'MA').code : 'MA';
  const email = String(b.email || '').trim().toLowerCase() || null;
  if (!String(b.name || '').trim() || !b.phone || (role === 'factory' && !email) || ((role === 'factory' || role === 'client') && !String(b.company || '').trim()) || String(b.password || '').length < 8) return redirectMsg(res, back, 'املأ جميع الخانات، وكلمة المرور 8 أحرف على الأقل', true);
  const phone = country === 'MA' ? L.normPhone(b.phone) : MK.localPhone(b.phone, country);
  // المغرب: غير الأرقام، وأي رقم كيدوز (بحال فورم الطلب)
  if (!(country === 'MA' ? /\d/.test(phone) : MK.phoneOk(phone, country))) return redirectMsg(res, back, 'رقم الهاتف غير صحيح', true);
  if (q.get('SELECT id FROM users WHERE (email IS NOT NULL AND email = ? COLLATE NOCASE) OR phone = ?', email || '', phone))
    return redirectMsg(res, back, 'هذا البريد أو الهاتف مستعمل', true);
  const status = setting('require_approval') === '1' && role !== 'client' ? 'pending' : 'active';
  const ins = q.run('INSERT INTO users(role, kind, country, name, company, phone, email, city, password_hash, status) VALUES (?,?,?,?,?,?,?,?,?,?)',
    role, kind, country, b.name.trim(), b.company || null, phone, email, b.city || null, hashPassword(b.password), status);
  L.notifyRole('admin', { factory: kind === 'coop' ? 'تعاونية جديدة سجلت' : 'مصنع جديد سجل', client: 'زبون جديد للوكالة', marketer: 'مسوّق جديد سجل' }[role], `${b.name}${b.company ? ' · ' + b.company : ''}`, role === 'client' ? '/admin/clients' : '/admin/users');
  try { require('../agentwelcome').onSignup(q.get('SELECT * FROM users WHERE id = ?', Number(ins.lastInsertRowid))); } catch (e) { console.error('agent welcome', e.message); }
  if (status !== 'active') return redirectMsg(res, '/login', 'تم إنشاء الحساب، في انتظار تفعيله من الإدارة');
  if (req.user) destroySession(req, res);
  createSession(res, Number(ins.lastInsertRowid), req.secure);
  res.redirect(role === 'marketer' ? '/m/welcome' : role === 'client' ? '/c/profile' : HOME[role]);
});

// ───── الإشعارات ─────
r.get('/notifications', requireRole('admin', 'marketer', 'factory', 'agent', 'warehouse', 'client'), (req, res) => {
  const rows = q.all('SELECT * FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT 200', req.user.id);
  q.run('UPDATE notifications SET is_read = 1 WHERE user_id = ?', req.user.id);
  res.send(layout(req, 'الإشعارات', `<div class="card list">${rows.length ? rows.map(n => `<a class="notif${n.is_read ? '' : ' unread'}" href="${h(n.link || '#')}"><b>${h(n.title)}</b><span>${h(n.body)}</span><small>${date(n.created_at)}</small></a>`).join('') : '<div class="empty">لا توجد إشعارات.</div>'}</div>`));
});

// ───── الحساب والبنك ─────
r.get('/profile', requireRole('admin', 'marketer', 'factory', 'agent', 'warehouse', 'client'), (req, res) => {
  const u = req.user;
  const money_ = ['marketer', 'factory'].includes(u.role);
  res.send(layout(req, 'الحساب', `<form method="post" action="/profile" class="card form">${csrfInput(req)}
  <h3>المعلومات</h3><div class="grid2">
    <label>الاسم<input name="name" value="${h(u.name)}" required></label>
    ${u.role === 'factory' ? `<label>اسم المصنع<input name="company" value="${h(u.company)}"></label>` : ''}
    <label>الهاتف<input name="phone" value="${h(u.phone)}" dir="ltr"></label>
    <label>واتساب للإشعارات<input name="whatsapp" value="${h(u.whatsapp)}" dir="ltr" placeholder="06…"></label>
    <label>المدينة<input name="city" value="${h(u.city)}"></label>
  </div>
  ${money_ ? `<h3>المعلومات البنكية (للسحب)</h3><div class="grid2">
    <label>البنك<input name="bank_name" value="${h(u.bank_name)}"></label>
    <label>اسم صاحب الحساب<input name="account_holder" value="${h(u.account_holder)}"></label>
    <label class="full">رقم الحساب RIB (24 رقم)<input name="rib" value="${h(u.rib)}" dir="ltr" inputmode="numeric" pattern="[0-9 ]{24,30}">${u.rib ? '<small class="muted">باش تبدلو، كتب كلمة المرور الحالية فالخانة لتحت.</small>' : ''}</label>
  </div>` : ''}
  <h3>تغيير كلمة المرور</h3><div class="grid2">
    <label>كلمة المرور الحالية<input type="password" name="old_password" autocomplete="current-password"></label>
    <label>كلمة المرور الجديدة<input type="password" name="new_password" minlength="8" autocomplete="new-password"></label></div>
  <div class="actions"><button class="btn">حفظ</button></div></form>`));
});
r.post('/profile', requireRole('admin', 'marketer', 'factory', 'agent', 'warehouse', 'client'), (req, res) => {
  const b = req.body, u = req.user;
  q.run('UPDATE users SET name = ?, company = COALESCE(?, company), phone = ?, whatsapp = ?, city = ? WHERE id = ?', b.name || u.name, b.company ?? null, L.normPhone(b.phone), b.whatsapp || null, b.city || null, u.id);
  if (['marketer', 'factory'].includes(u.role)) {
    const rib = String(b.rib || '').replace(/\s/g, '');
    if (rib && !/^\d{24}$/.test(rib)) return redirectMsg(res, '/profile', 'يجب أن يتكون رقم RIB من 24 رقماً', true);
    // تبديل الحساب البنكي (ماشي أول مرة): خاص كلمة المرور الحالية، والإدارة كتوصلها إشعار
    const bankChanged = (u.rib || '') !== (rib || '') || (u.bank_name || '') !== (b.bank_name || '') || (u.account_holder || '') !== (b.account_holder || '');
    if (bankChanged && u.rib) {
      const full = q.get('SELECT password_hash FROM users WHERE id = ?', u.id);
      if (!b.old_password || !verifyPassword(b.old_password, full.password_hash)) return redirectMsg(res, '/profile', 'باش تبدل الحساب البنكي، كتب كلمة المرور الحالية', true);
    }
    q.run('UPDATE users SET bank_name = ?, account_holder = ?, rib = ? WHERE id = ?', b.bank_name || null, b.account_holder || null, rib || null, u.id);
    if (bankChanged && u.rib) { audit('bank', 'change', JSON.stringify({ user: u.id, old: String(u.rib).slice(-4), new: String(rib || '').slice(-4) })); L.notifyRole('admin', 'تبدل الحساب البنكي ديال مستعمل', `${u.name} (#${u.id}) بدل الـ RIB. تأكد معاه قبل الخلاص الجاي.`, '/admin/users/' + u.id); }
  }
  if (b.new_password) {
    const full = q.get('SELECT password_hash FROM users WHERE id = ?', u.id);
    if (!verifyPassword(b.old_password, full.password_hash)) return redirectMsg(res, '/profile', 'كلمة المرور الحالية غير صحيحة', true);
    if (String(b.new_password).length < 8) return redirectMsg(res, '/profile', 'كلمة المرور الجديدة قصيرة', true);
    q.run('UPDATE users SET password_hash = ? WHERE id = ?', hashPassword(b.new_password), u.id);
  }
  redirectMsg(res, '/profile', 'تم الحفظ');
});

// ───── الأرباح والسحب ─────
r.get('/wallet', requireRole('marketer', 'factory'), (req, res) => {
  const u = req.user;
  const bal = L.balance(u.id);
  const pending = L.pendingEarnings(u.id, u.role);
  const next = L.nextPayoutDate(u.id);
  const open = q.get("SELECT * FROM payouts WHERE user_id = ? AND status = 'requested'", u.id);
  const ledger = q.all('SELECT l.*, o.ref FROM ledger l LEFT JOIN orders o ON o.id = l.order_id WHERE l.user_id = ? ORDER BY l.id DESC LIMIT 100', u.id);
  const payouts = q.all('SELECT * FROM payouts WHERE user_id = ? ORDER BY id DESC', u.id);
  const KIND = { sale_profit: 'ربح طلبية', factory_sale: 'بيع', reversal: 'تصحيح', lead_fee: 'ثمن الطلب (الكوسميتيك)', payout: 'سحب', adjustment: 'تعديل من الإدارة' };
  res.send(layout(req, 'الفلوس', `
  <div class="stats">${stat('الرصيد القابل للسحب', money(bal), '', 'brand')}${u.role === 'marketer' ? stat('أرباح متوقعة (قيد التوصيل)', money(pending)) : ''}
    ${stat('السحب', num('payout_interval_days') === 2 ? 'كل 48 ساعة' : `كل ${num('payout_interval_days')} أيام`, next ? `السحب الجاي: ${date(next.toISOString())}` : 'تقدر تسحب دابا')}</div>
  <div class="card">
    ${open ? `<p>عندك طلب سحب كيتعالج: <a href="/wallet/invoice/${open.id}">${h(open.invoice_no)}</a> · ${money(open.amount)}</p>` :
      !u.rib ? `<p>زيد رقم الحساب البنكي (RIB) <a href="/profile">من صفحة الحساب</a> باش تقدر تسحب.</p>` :
      `<form method="post" action="/wallet/payout" class="inline">${csrfInput(req)}<button class="btn" ${bal <= 0 || next ? 'disabled' : ''}>سحب ${money(bal)}</button>
      <small class="muted">غادي يتحولو لـ ${h(u.bank_name || '')} · ${h(u.rib.slice(0, 6))}…${h(u.rib.slice(-4))}</small></form>`}
  </div>
  ${u.role === 'marketer' ? (() => {
    const os = q.all("SELECT * FROM orders WHERE marketer_id = ? ORDER BY id DESC LIMIT 40", u.id);
    const when = o => o.status === 'delivered' ? (o.settled ? 'دخل للرصيد' : 'كيدخل للرصيد قريباً') : ['returned', 'cancelled'].includes(o.status) ? 'بلا ربح، الرجوع بلاش' : 'كيدخل للرصيد ملي تتسلّم';
    return `<div class="card"><h3>طلبياتي وفين وصلو</h3><p class="muted">الربح ديال كل طلبية كيدخل للرصيد ملي تتسلّم، والسحب كل ${num('payout_interval_days') === 2 ? '48 ساعة' : num('payout_interval_days') + ' أيام'}${next ? `، والسحب الجاي: ${date(next.toISOString())}` : ''}.</p>
      ${table(['الطلبية', 'الحالة', 'الربح', 'الخلاص'], os.map(o => { const b = L.orderBreakdown(o); const none = ['returned', 'cancelled'].includes(o.status); return [`<a href="/m/orders/${o.id}" dir="ltr">${h(o.ref)}</a>`, statusBadge(o.status), none ? '0' : money(b.marketerProfit), when(o)]; }), 'ما كاين حتى طلبية باقي.')}</div>`;
  })() : ''}
  <div class="card"><h3>الفواتير والسحوبات</h3>${table(['الفاتورة', 'المبلغ', 'تم التسليم', 'مرتجع', 'الحالة', 'التاريخ'],
    payouts.map(p => [`<a href="/wallet/invoice/${p.id}" dir="ltr">${h(p.invoice_no)}</a>`, money(p.amount), p.delivered_count, p.returned_count, badge(PAYOUT_STATUS, p.status), date(p.requested_at)]), 'لا توجد سحوبات بعد.')}</div>
  <div class="card"><h3>حركة الحساب</h3>${table(['النوع', 'الطلبية', 'المبلغ', 'التاريخ'],
    ledger.map(l => [h(KIND[l.kind] || l.kind), l.ref ? `<span dir="ltr">${h(l.ref)}</span>` : '—', `<b class="${l.amount < 0 ? 'neg' : 'pos'}">${money(l.amount)}</b>`, date(l.created_at)]), 'لا توجد حركات بعد.')}</div>`));
});
r.post('/wallet/payout', requireRole('marketer', 'factory'), (req, res) => {
  try { const p = L.requestPayout(req.user.id); res.redirect(`/wallet/invoice/${p.id}`); }
  catch (e) { redirectMsg(res, '/wallet', e.message, true); }
});

function invoiceHtml(req, p) {
  const u = q.get('SELECT * FROM users WHERE id = ?', p.user_id);
  const lines = q.all("SELECT l.*, o.ref, o.customer_name, o.city, o.total_price, o.delivery_fee FROM ledger l LEFT JOIN orders o ON o.id = l.order_id WHERE l.payout_id = ? AND l.kind != 'payout' ORDER BY l.id", p.id);
  const prev = q.get("SELECT requested_at FROM payouts WHERE user_id = ? AND id < ? AND status != 'rejected' ORDER BY id DESC LIMIT 1", p.user_id, p.id);
  const returned = u.role === 'marketer' ? q.all("SELECT ref, customer_name, city FROM orders WHERE marketer_id = ? AND status = 'returned' AND returned_at > ? AND returned_at <= ?", u.id, prev ? prev.requested_at : '1970', p.requested_at) : [];
  return `<div class="invoice card" id="invoice">
  <div class="inv-head"><div class="hero-brand">${logo()}<b>${h(setting('platform_name'))}</b></div>
    <div><h2>فاتورة سحب</h2><b dir="ltr">${h(p.invoice_no)}</b><br><small>${date(p.requested_at)}</small><br>${badge(PAYOUT_STATUS, p.status)}${p.paid_at ? `<br><small>دفعت: ${date(p.paid_at)}</small>` : ''}</div></div>
  <div class="kv"><div><small>المستفيد</small><b>${h(u.name)}${u.company ? ' · ' + h(u.company) : ''}</b></div><div><small>الصفة</small><b>${ROLE[u.role]}</b></div>
    <div><small>البنك</small><b>${h(p.bank_name)}</b></div><div><small>صاحب الحساب</small><b>${h(p.account_holder)}</b></div><div><small>RIB</small><b dir="ltr">${h(p.rib)}</b></div>
    <div><small>الفترة</small><b>${prev ? date(prev.requested_at, false) : 'البداية'} ← ${date(p.requested_at, false)}</b></div></div>
  <div class="stats">${stat(u.role === 'factory' ? 'قطع مسلمة' : 'طلبيات مسلمة', p.delivered_count)}${stat(u.role === 'factory' ? 'قطع مرتجعة' : 'طلبيات مرتجعة', p.returned_count, 'المرتجع مجاني')}${stat('مجموع المبيعات', money(p.gross))}${u.role === 'marketer' ? stat('الجملة والتوصيل', money(p.fees)) : ''}${stat('الصافي المحول', money(p.amount), '', 'brand')}</div>
  ${table(['الطلبية', 'الزبون', 'المدينة', 'البيع', 'الاقتطاعات', 'الصافي'], lines.map(l => [l.ref ? `<span dir="ltr">${h(l.ref)}</span>` : h(l.note), h(l.customer_name), h(l.city), money(l.gross), money(l.fees), `<b>${money(l.amount)}</b>`]), 'لا توجد تفاصيل.')}
  ${returned.length ? `<h3>المرتجعات في هذه الفترة (بدون اقتطاع)</h3>${table(['الطلبية', 'الزبون', 'المدينة'], returned.map(o => [`<span dir="ltr">${h(o.ref)}</span>`, h(o.customer_name), h(o.city)]))}` : ''}
  ${p.note ? `<p><b>ملاحظة:</b> ${h(p.note)}</p>` : ''}
  <div class="actions noprint"><button class="btn" onclick="window.print()">طباعة / PDF</button></div></div>`;
}
r.get('/wallet/invoice/:id', requireRole('marketer', 'factory', 'admin'), (req, res) => {
  const p = q.get('SELECT * FROM payouts WHERE id = ?', req.params.id);
  if (!p || (req.user.role !== 'admin' && p.user_id !== req.user.id)) return res.status(404).send('غير موجود');
  res.send(layout(req, 'فاتورة ' + p.invoice_no, invoiceHtml(req, p)));
});

// ───── الملفات (المواد الإعلانية) ─────
function canSeeProduct(user, p) {
  if (!p) return false;
  if (['admin', 'warehouse', 'agent'].includes(user.role)) return true;
  if (p.owner_id === user.id) return true;
  return user.role === 'marketer' && p.owner_type === 'factory' && p.status === 'active';
}
function canManageProduct(user, p) {
  return p && (user.role === 'admin' || p.owner_id === user.id);
}
// تصويرة موديل معروض فالكتالوغ للصفحة العامة (غير الصور، غير الموديلات المعروضة ديال المعامل)
r.get('/pub/img/:id', (req, res) => {
  const c = q.get("SELECT c.* FROM creatives c JOIN products p ON p.id = c.product_id WHERE c.id = ? AND c.kind = 'image' AND p.status = 'active' AND p.owner_type = 'factory'", Number(req.params.id) || 0);
  if (!c) return res.status(404).end();
  const fp = path.join(UP, path.basename(c.file));
  if (!fs.existsSync(fp)) return res.status(404).end();
  res.sendFile(fp, { maxAge: '7d' });
});
r.get('/files/:id', requireRole('admin', 'marketer', 'factory', 'agent', 'warehouse'), (req, res) => {
  const c = q.get('SELECT * FROM creatives WHERE id = ?', req.params.id);
  const p = c && q.get('SELECT * FROM products WHERE id = ?', c.product_id);
  if (!c || !canSeeProduct(req.user, p)) return res.status(404).end();
  const fp = path.join(UP, path.basename(c.file));
  if (!fs.existsSync(fp)) return res.status(404).end();
  if (req.query.inline) return res.sendFile(fp, { maxAge: '7d' });
  res.download(fp, c.original_name || path.basename(fp));
});
r.get('/products/:id/creatives.zip', requireRole('admin', 'marketer', 'factory', 'agent', 'warehouse'), async (req, res) => {
  const p = q.get('SELECT * FROM products WHERE id = ?', req.params.id);
  if (!canSeeProduct(req.user, p)) return res.status(404).end();
  const files = q.all('SELECT * FROM creatives WHERE product_id = ?', p.id).map((c, i) => ({ path: path.join(UP, path.basename(c.file)), name: `${i + 1}-${(c.original_name || path.basename(c.file)).replace(/[\\/]/g, '_')}` })).filter(f => fs.existsSync(f.path));
  res.setHeader('Content-Type', 'application/zip');
  res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent((p.code || 'model') + '-creatives.zip')}"`);
  await streamZip(res, files);
});
// تعمير خانات الموديل بالذكاء الاصطناعي من الكلام (مكتوب أو بالصوت) والتصاور
const fillUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 12 * 1024 * 1024, files: 4 }, fileFilter: (req, f, cb) => cb(null, /^image\/(jpeg|png|webp|gif)$/.test(f.mimetype)) });
r.post('/ai/fill-product', requireRole('admin', 'factory', 'marketer'), (req, res, next) => {
  if (req.query._csrf !== req.csrf) return res.status(403).json({ error: 'انتهت صلاحية الصفحة، عاود حلّها' });
  next();
}, fillUpload.array('photos', 4), async (req, res) => {
  try {
    const AI = require('../ai');
    const b = req.body || {};
    const images = (req.files || []).map(f => ({ media_type: f.mimetype, data: f.buffer.toString('base64') }));
    const pid = Number(b.product_id) || 0;
    if (pid && images.length < 4) {
      const p = q.get('SELECT * FROM products WHERE id = ?', pid);
      if (p && canManageProduct(req.user, p)) {
        for (const c of q.all("SELECT * FROM creatives WHERE product_id = ? AND kind = 'image' ORDER BY id LIMIT 4", pid)) {
          if (images.length >= 4) break;
          const fp = path.join(UP, path.basename(c.file)), ext = path.extname(c.file).toLowerCase();
          const mt = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.gif': 'image/gif' }[ext];
          if (mt && fs.existsSync(fp) && fs.statSync(fp).size < 5 * 1024 * 1024) images.push({ media_type: mt, data: fs.readFileSync(fp).toString('base64') });
        }
      }
    }
    if (!String(b.text || '').trim() && !images.length) return res.status(400).json({ error: 'قول ولا كتب شي حاجة على الموديل، ولا زيد تصاور' });
    const out = await AI.fillProduct({ text: b.text, images, current: { name: b.name, category: b.category } });
    audit(req.user.id, 'ai_fill_product', { product: pid || null, images: images.length });
    res.json(out);
  } catch (e) { res.status(e.message && e.message.includes('مفتاح') ? 503 : 500).json({ error: require('../ui').sellerSafe(req, String(e.message || e).slice(0, 200)) }); }
});
r.post('/products/:id/creatives', requireRole('admin', 'factory', 'marketer'), (req, res, next) => {
  // CSRF في الرابط لأن الجسم multipart
  if (req.query._csrf !== req.csrf) return res.status(403).send('انتهت صلاحية الصفحة');
  next();
}, upload.array('files', 30), (req, res) => {
  const p = q.get('SELECT * FROM products WHERE id = ?', req.params.id);
  if (!canManageProduct(req.user, p)) { for (const f of req.files || []) fs.unlinkSync(f.path); return res.status(403).end(); }
  const clang = ['darija', 'ar', 'fr'].includes((req.body || {}).lang) ? req.body.lang : null;
  for (const f of req.files || []) q.run('INSERT INTO creatives(product_id, kind, file, original_name, size, uploaded_by, lang) VALUES (?,?,?,?,?,?,?)', p.id, f.mimetype.startsWith('video') ? 'video' : 'image', f.filename, f.originalname, f.size, req.user.id, clang);
  redirectMsg(res, backPath(req), `تم رفع ${(req.files || []).length} ملف`);
});
r.post('/creatives/:id/delete', requireRole('admin', 'factory', 'marketer'), (req, res) => {
  const c = q.get('SELECT * FROM creatives WHERE id = ?', req.params.id);
  const p = c && q.get('SELECT * FROM products WHERE id = ?', c.product_id);
  if (!canManageProduct(req.user, p)) return res.status(403).end();
  q.run('DELETE FROM creatives WHERE id = ?', c.id);
  try { fs.unlinkSync(path.join(UP, path.basename(c.file))); } catch {}
  redirectMsg(res, backPath(req), 'تم الحذف');
});

function backPath(req) {
  try { const u = new URL(req.get('referer') || '', `http://${req.get('host')}`); if (u.host === req.get('host')) return u.pathname; } catch {}
  return '/';
}

// ───── حفظ المنتج والمقاسات (مشترك) ─────
function autoCode() { let c; do { c = 'KH' + Math.floor(1000 + Math.random() * 89999); } while (q.get('SELECT id FROM products WHERE code = ?', c)); return c; }
function skuFor(code, size, color) {
  const base = `${code}-${String(size || 'U')}-${String(color || '')}`.replace(/\s+/g, '').toUpperCase();
  let s = base, i = 2; while (q.get('SELECT id FROM variants WHERE sku = ?', s)) s = `${base}${i++}`; return s;
}
function saveProduct(req, existing, ownerType) {
  const b = req.body, role = req.user.role;
  const fields = { name: String(b.name || '').trim(), category: b.category || null, description: b.description || null };
  if (!fields.name) throw new Error('اسم المنتج مطلوب');
  const MK = require('../markets');
  if (b.market) fields.market = MK.get(b.market).code;
  else if (!existing) fields.market = MK.get(req.user.country || 'MA').code;
  if (b.vertical && MK.VERTICALS[b.vertical]) fields.vertical = b.vertical;
  if (role === 'admin' && b.fulfillment) Object.assign(fields, {
    fulfillment: b.fulfillment === 'dropship' ? 'dropship' : 'stock', supplier: b.supplier || null, supplier_url: b.supplier_url || null,
    supplier_sku: b.supplier_sku || null, supplier_cost: Number(b.supplier_cost) || null, supplier_currency: String(b.supplier_currency || '').toUpperCase().slice(0, 3) || null,
  });
  let code = String(b.code || '').trim().toUpperCase() || existing?.code || autoCode();
  const dup = q.get('SELECT id FROM products WHERE code = ? AND id != ?', code, existing?.id || 0);
  if (dup) throw new Error('كود المنتج مستعمل');
  if (role === 'marketer') {
    Object.assign(fields, { suggested_price: Number(b.suggested_price) || null });
  } else {
    Object.assign(fields, { factory_price: Number(b.factory_price) || 0, factory_profit: Number(b.factory_profit) || 0 });
  }
  if (role === 'admin') Object.assign(fields, {
    wholesale_price: Number(b.wholesale_price) || 0, suggested_price: Number(b.suggested_price) || null, service_fee: Number(b.service_fee) || 0,
    status: b.status || existing?.status || 'pending', tested: b.tested ? 1 : 0, test_notes: b.test_notes || null,
  });
  return tx(() => {
    let id = existing?.id;
    if (existing) {
      const keys = Object.keys(fields);
      q.run(`UPDATE products SET ${keys.map(k => `${k} = ?`).join(', ')}, code = ? WHERE id = ?`, ...keys.map(k => fields[k]), code, id);
      // تعديل المصنع لثمنه يرجع المنتج للمراجعة إذا كان معروضاً
      if (role === 'factory' && existing.status === 'active' && Number(fields.factory_price) !== Number(existing.factory_price)) {
        q.run("UPDATE products SET status = 'pending' WHERE id = ?", id);
        L.notifyRole('admin', 'مصنع غيّر ثمن منتج', `${fields.name}: ${existing.factory_price} ← ${fields.factory_price}`, `/admin/products/${id}`);
      }
    } else {
      const ownerId = role === 'admin' ? Number(b.owner_id) || req.user.id : req.user.id;
      const status = role === 'admin' ? (fields.status || 'active') : (ownerType === 'marketer_own' ? 'awaiting_stock' : 'pending');
      const keys = Object.keys(fields).filter(k => k !== 'status');
      const ins = q.run(`INSERT INTO products(${keys.join(', ')}, code, owner_id, owner_type, status) VALUES (${keys.map(() => '?').join(', ')}, ?, ?, ?, ?)`, ...keys.map(k => fields[k]), code, ownerId, ownerType, status);
      id = Number(ins.lastInsertRowid);
      // المقاسات من الجدول المولد: v_size[], v_color[], v_stock[]
      const sizes = [].concat(b.v_size || []), colors = [].concat(b.v_color || []), stocks = [].concat(b.v_stock || []);
      sizes.forEach((sz, i) => {
        const col = colors[i] || '';
        if (q.get('SELECT id FROM variants WHERE product_id = ? AND size = ? AND color = ?', id, sz || '', col)) return;
        q.run('INSERT INTO variants(product_id, size, color, sku, stock) VALUES (?,?,?,?,?)', id, sz || '', col, skuFor(code, sz, col), Math.max(0, parseInt(stocks[i]) || 0));
      });
      // التصاور اللي تختارو فخانة الـ AI كيتسجلو مع الموديل
      for (const f of req.files || []) q.run('INSERT INTO creatives(product_id, kind, file, original_name, size, uploaded_by) VALUES (?,?,?,?,?,?)', id, f.mimetype.startsWith('video') ? 'video' : 'image', f.filename, f.originalname, f.size, req.user.id);
      if (role !== 'admin') L.notifyRole('admin', ownerType === 'marketer_own' ? 'مسوّق أرسل منتجاً خاصاً' : 'منتج جديد للمراجعة', fields.name, `/admin/products/${id}`);
    }
    return id;
  });
}
function saveVariants(req, pid, { canStock = true } = {}) {
  const b = req.body;
  const p = q.get('SELECT * FROM products WHERE id = ?', pid);
  tx(() => {
    for (const v of q.all('SELECT * FROM variants WHERE product_id = ?', pid)) {
      if (b[`del_${v.id}`]) {
        if (q.get('SELECT id FROM order_items WHERE variant_id = ? LIMIT 1', v.id)) { q.run('UPDATE variants SET stock = 0 WHERE id = ?', v.id); continue; }
        q.run('DELETE FROM variants WHERE id = ?', v.id); continue;
      }
      const sku = String(b[`sku_${v.id}`] || v.sku).trim();
      if (sku !== v.sku && q.get('SELECT id FROM variants WHERE sku = ? AND id != ?', sku, v.id)) throw new Error(`SKU مستعمل: ${sku}`);
      const stock = canStock ? Math.max(0, parseInt(b[`stock_${v.id}`]) || 0) : v.stock;
      q.run('UPDATE variants SET size = ?, color = ?, sku = ?, stock = ? WHERE id = ?', b[`size_${v.id}`] != null ? String(b[`size_${v.id}`]).replace(/[<>]/g, '') : v.size, b[`color_${v.id}`] != null ? String(b[`color_${v.id}`]).replace(/[<>]/g, '') : v.color, sku, stock, v.id);
      if (stock !== v.stock && stock <= num('low_stock_threshold')) L.checkStockAlerts(v.id);
    }
    if (b.new_size || b.new_color) {
      if (q.get('SELECT id FROM variants WHERE product_id = ? AND size = ? AND color = ?', pid, b.new_size || '', b.new_color || '')) throw new Error('هذا المقاس واللون موجود');
      const sku = String(b.new_sku || '').trim() || skuFor(p.code, b.new_size, b.new_color);
      if (q.get('SELECT id FROM variants WHERE sku = ?', sku)) throw new Error(`SKU مستعمل: ${sku}`);
      q.run('INSERT INTO variants(product_id, size, color, sku, stock) VALUES (?,?,?,?,?)', pid, b.new_size || '', b.new_color || '', sku, canStock ? Math.max(0, parseInt(b.new_stock) || 0) : 0);
    }
  });
  audit(req.user.id, 'variants_save', { pid });
}

// ───── الطلبيات: تعديل وتغيير الحالة (مشترك) ─────
function canSeeOrder(user, o) {
  if (!o) return false;
  if (['admin', 'agent', 'warehouse'].includes(user.role)) return true;
  if (user.role === 'marketer') return o.marketer_id === user.id;
  if (user.role === 'factory') return !!q.get('SELECT 1 FROM order_items i JOIN products p ON p.id = i.product_id WHERE i.order_id = ? AND p.owner_id = ?', o.id, user.id);
  return false;
}
function backTo(req, o) { return { admin: `/admin/orders/${o.id}`, agent: `/agent/${o.id}`, marketer: `/m/orders/${o.id}`, warehouse: '/warehouse' }[req.user.role] || '/'; }

r.post('/orders/:id/edit', requireRole('admin', 'agent', 'marketer'), (req, res) => {
  const o = q.get('SELECT * FROM orders WHERE id = ?', req.params.id);
  if (!canSeeOrder(req.user, o)) return res.status(404).end();
  if (req.user.role !== 'admin' && ['shipped', 'delivered', 'returned'].includes(o.status)) return redirectMsg(res, backTo(req, o), 'خرجت الطلبية للتوصيل، ولم يعد تعديلها ممكناً', true);
  const b = req.body;
  q.run(`UPDATE orders SET customer_name = ?, phone = ?, city = ?, address = ?, notes = ?, total_price = ?, delivery_fee = ?, updated_at = datetime('now') WHERE id = ?`,
    b.customer_name ?? o.customer_name, L.normPhone(b.phone ?? o.phone), b.city ?? o.city, b.address ?? o.address, b.notes ?? o.notes,
    Number(b.total_price ?? o.total_price) || 0, L.cityFee(b.city ?? o.city), o.id);
  L.event(o.id, o.status, 'تعديل معلومات الطلبية', req.user.id);
  redirectMsg(res, backTo(req, o), 'تم الحفظ');
});
r.post('/orders/:id/map', requireRole('admin', 'agent', 'marketer'), (req, res) => {
  const o = q.get('SELECT * FROM orders WHERE id = ?', req.params.id);
  if (!canSeeOrder(req.user, o)) return res.status(404).end();
  const v = L.findVariant({ sku: req.body.sku });
  const p = v && q.get('SELECT * FROM products WHERE id = ?', v.product_id);
  if (!p || p.status !== 'active' || (p.owner_type === 'marketer_own' && p.owner_id !== o.marketer_id)) return redirectMsg(res, backTo(req, o), 'SKU غير موجود أو غير متاح', true);
  const it = q.get('SELECT * FROM order_items WHERE order_id = ? AND product_id IS NULL LIMIT 1', o.id);
  if (it) q.run('UPDATE order_items SET product_id = ?, variant_id = ?, wholesale_price = ?, factory_price = ?, service_fee = ? WHERE id = ?',
    p.id, v.id, p.owner_type === 'factory' ? p.wholesale_price : 0, p.owner_type === 'factory' ? p.factory_price : 0, p.owner_type === 'marketer_own' ? p.service_fee : 0, it.id);
  if (!q.get('SELECT 1 FROM order_items WHERE order_id = ? AND product_id IS NULL', o.id) && o.status === 'needs_mapping') {
    try { L.setStatus(o.id, o.self_confirmed ? 'confirmed' : 'new', { note: 'تم ربط المنتج', userId: req.user.id, force: true }); } catch {}
  }
  redirectMsg(res, backTo(req, o), 'تم الربط');
});
r.post('/orders/:id/status', requireRole('admin', 'agent'), (req, res) => {
  const o = q.get('SELECT * FROM orders WHERE id = ?', req.params.id);
  if (!o) return res.status(404).end();
  try {
    const st = L.setStatus(o.id, req.body.status, { note: req.body.note, userId: req.user.id });
    if (req.user.role === 'agent') q.run('UPDATE orders SET agent_id = ? WHERE id = ?', req.user.id, o.id);
    if (st === 'postponed' && req.body.postponed_to) q.run('UPDATE orders SET postponed_to = ? WHERE id = ?', new Date(req.body.postponed_to).toISOString(), o.id);
    if (req.user.role === 'agent' && req.body.next) return res.redirect('/agent/next');
    redirectMsg(res, backTo(req, o), st !== req.body.status ? 'لم يتم التأكيد: المقاس نافد' : 'تم تغيير الحالة', st !== req.body.status);
  } catch (e) { redirectMsg(res, backTo(req, o), e.message, true); }
});
r.post('/orders/:id/carrier', requireRole('admin'), (req, res) => {
  const o = q.get('SELECT * FROM orders WHERE id = ?', req.params.id);
  const { applyCarrierUpdate } = require('../integrations');
  const rs = applyCarrierUpdate({ ref: o.ref, status: req.body.carrier_status });
  redirectMsg(res, backTo(req, o), rs.ok ? (rs.changed ? 'تم تحديث الحالة' : 'حالة الشركة غير معروفة في جدول الربط، تم حفظها فقط') : rs.error, !rs.ok);
});

// رفع التصاور مع الموديل الجديد، ومسحهم إلا ما تسجلش
const newPhotos = upload.array('photos', 10);
const dropFiles = req => { for (const f of req.files || []) { try { fs.unlinkSync(f.path); } catch {} } };
module.exports = { router: r, newPhotos, dropFiles, saveProduct, saveVariants, canSeeOrder, canSeeProduct, canManageProduct, invoiceHtml };
