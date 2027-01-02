'use strict';
// الداشبورد ديال كليان الوكالة (الجزء 1): الدخول ديال كل كليان، الواجهة، والرصيد بالدرهم.
// - الوكالة كتصاوب رابط دعوة لكل مشروع، الكليان كيحط كلمة السر ديالو بيدّو (حتى واحد ما كيعرفها).
// - الرصيد = مجموع الحركات فـ wakala_ledger (بالسنتيم). الشحن من لوحة الوكالة، والخدمات (الأجزاء الجاية) كتنقص منو.
// - كل خدمة كتسجل التكلفة الحقيقية بالدولار، والثمن ديال الكليان = التكلفة × سعر الدولار × نسبة الوكالة.
const express = require('express');
const crypto = require('node:crypto');
const { db, q, tx, setting, setSetting, audit } = require('../db');
const { hashPassword, verifyPassword, createSession, destroySession, requireRole } = require('../auth');
const { h, csrfInput, redirectMsg, table } = require('../ui');
const L = require('../logic');

db.exec(`
CREATE TABLE IF NOT EXISTS wakala_access (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL REFERENCES wakala_projects(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(project_id, user_id)
);
CREATE TABLE IF NOT EXISTS wakala_invites (
  token TEXT PRIMARY KEY,
  project_id INTEGER NOT NULL REFERENCES wakala_projects(id) ON DELETE CASCADE,
  name TEXT, phone TEXT, email TEXT,
  created_by INTEGER,
  expires_at TEXT NOT NULL,
  used_at TEXT, user_id INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS wakala_ledger (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL REFERENCES wakala_projects(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,              -- topup | charge | refund
  amount INTEGER NOT NULL,         -- بالسنتيم: موجب = شحن، سالب = خدمة
  real_usd REAL,                   -- التكلفة الحقيقية ديال الخدمة بالدولار
  real_mad INTEGER,                -- نفس التكلفة بالسنتيم ديال الدرهم (بسعر نهار الخدمة)
  service TEXT, method TEXT, note TEXT,
  by_user INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS wakala_ledger_p ON wakala_ledger(project_id, id);
CREATE INDEX IF NOT EXISTS wakala_access_u ON wakala_access(user_id);`);

// ═════════ الرصيد ═════════
const rate = () => Number(setting('wakala_usd_mad')) || 10;      // سعر الدولار بالدرهم
const markup = () => Number(setting('wakala_markup')) || 2;      // الثمن ديال الكليان = التكلفة × هاد النسبة
const dh = c => (Math.round(Number(c) || 0) / 100).toLocaleString('fr-MA', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' DH';
const balance = pid => q.get('SELECT COALESCE(SUM(amount),0) n FROM wakala_ledger WHERE project_id = ?', pid).n;
const lastTopup = pid => q.get("SELECT amount FROM wakala_ledger WHERE project_id = ? AND kind = 'topup' ORDER BY id DESC LIMIT 1", pid);
// باقي أقل من 20% ديال آخر شحن
function low(pid) { const t = lastTopup(pid); const b = balance(pid); return !!t && b > 0 && b < t.amount * 0.2; }
// الثمن اللي غادي يبان للكليان قبل ما يضغط (بالسنتيم)
const priceFor = realUsd => Math.ceil(Math.round((Number(realUsd) || 0) * rate() * markup() * 100 * 1e6) / 1e6);
const canAfford = (pid, cents) => balance(pid) >= cents;
// كتنقص الخدمة من الرصيد. كترجع false إلا الرصيد ما كافيش (الخدمة ما خاصهاش تخدم)
// force: الخدمة تسالات ديجا (مثلا الإيجنت) والتكلفة الحقيقية كتطلع شوية فوق التقدير: كتنقص ولو يولي الرصيد تحت الصفر
function charge(pid, { service, realUsd, cents, by, force }) {
  const price = cents != null ? Math.ceil(cents) : priceFor(realUsd);
  return tx(() => {
    if (!force && balance(pid) < price) return false;
    q.run("INSERT INTO wakala_ledger(project_id, kind, amount, real_usd, real_mad, service, by_user) VALUES (?, 'charge', ?, ?, ?, ?, ?)",
      pid, -price, Number(realUsd) || 0, Math.round((Number(realUsd) || 0) * rate() * 100), String(service || '').slice(0, 120), by || null);
    return true;
  });
}

// كترجع الفلوس ديال خدمة ما خدماتش
// realUsd: التكلفة اللي تسجلات مع الخدمة، كتنقص من التكلفة الحقيقية (Higgsfield ما كيحسبش اللي فشل)
function refund(pid, cents, service, realUsd = 0) {
  const c = Math.round(Number(cents) || 0); if (c <= 0) return;
  const u = Number(realUsd) || 0;
  q.run("INSERT INTO wakala_ledger(project_id, kind, amount, real_usd, real_mad, service) VALUES (?, 'refund', ?, ?, ?, ?)", pid, c, -u, -Math.round(u * rate() * 100), String(service || '').slice(0, 120));
}

// ═════════ شكون عندو الحق ═════════
const projectsOf = uid => q.all(`SELECT p.* FROM wakala_projects p WHERE p.id IN (SELECT project_id FROM wakala_access WHERE user_id = ?) ORDER BY p.id`, uid);
const hasDash = u => !!(u && u.role === 'client' && q.get('SELECT 1 FROM wakala_access WHERE user_id = ? LIMIT 1', u.id));
const storeOf = pid => { try { return q.get('SELECT id, slug, status FROM wakala_stores WHERE project_id = ?', pid); } catch { return null; } };

// ═════════ الصفحات ديال الكليان ═════════
const VER = '9';
const LOGO = '<svg viewBox="0 0 16 26" aria-hidden="true"><rect x="0" y="9" width="3" height="8" rx="1.5"/><rect x="4.3" y="4" width="3" height="18" rx="1.5"/><rect x="8.6" y="0" width="3" height="26" rx="1.5"/><rect x="12.9" y="7" width="3" height="12" rx="1.5"/></svg>';
function shell(req, title, inner, end = '') {
  return `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${h(title)} · وكالة AI</title><meta name="robots" content="noindex">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;700&family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/static/wakala/style.css?v=5"><link rel="stylesheet" href="/static/wakala/dash.css?v=${VER}"></head><body class="dashp">
<div class="glow" aria-hidden="true"></div>
<header class="top"><div class="navp"><a class="logo" href="/wakala/dashboard">${LOGO}وكالة AI</a><div class="end">${end}</div></div></header>
<main class="wrap dash">${inner}</main></body></html>`;
}
const msg = req => req.query.err ? `<p class="alert" role="alert">${h(req.query.err)}</p>` : req.query.ok ? `<p class="okmsg">${h(req.query.ok)}</p>` : '';
const clip = (s, n) => String(s ?? '').trim().slice(0, n);

const r = express.Router();
r.use((req, res, next) => require('../wakala/dash-lyne').alias(req, res, next));

// رابط الدعوة: الكليان كيحط كلمة السر ديالو
function inviteOf(token) {
  const t = q.get('SELECT i.*, p.business_name FROM wakala_invites i JOIN wakala_projects p ON p.id = i.project_id WHERE i.token = ?', String(token || '').slice(0, 80));
  if (!t || t.used_at || new Date(t.expires_at) < new Date()) return null;
  return t;
}
const existingUser = t => q.get('SELECT * FROM users WHERE (? <> \'\' AND phone = ?) OR (? <> \'\' AND email = ? COLLATE NOCASE) LIMIT 1', t.phone || '', t.phone || '', t.email || '', t.email || '');
r.get('/wakala/invite/:token', (req, res) => {
  const t = inviteOf(req.params.token);
  if (!t) return res.status(404).send(shell(req, 'الرابط', `<section class="card authc"><h1>انتهت صلاحية هذا الرابط</h1><p class="sub">ربما استُخدم من قبل أو انتهت مدته. اطلب رابطًا جديدًا من الوكالة، أو سجّل الدخول بحسابك.</p><p><a class="btn block" href="/wakala/login">تسجيل الدخول</a></p></section>`));
  const ex = existingUser(t);
  res.send(shell(req, 'لوحة التحكم', `<section class="card authc"><h1>مرحبًا ${h(t.name || '')}</h1><p class="sub">لوحة تحكم <b>${h(t.business_name)}</b> جاهزة. ${ex ? 'لديك حساب مسبق، أدخل كلمة المرور لربطه بالمشروع.' : 'اختر كلمة مرور للدخول.'}</p>${msg(req)}
<form method="post" action="/wakala/invite/${h(t.token)}">${csrfInput(req)}
<label class="f">رقم الهاتف أو البريد الإلكتروني<input value="${h(t.phone || t.email || '')}" dir="ltr" readonly autocomplete="username"></label>
<label class="f"><span>كلمة المرور ${ex ? '' : '<small>(8 أحرف على الأقل)</small>'}</span><input type="password" name="password" ${ex ? '' : 'minlength="8"'} required autocomplete="${ex ? 'current-password' : 'new-password'}"></label>
<button class="btn block">${ex ? 'تسجيل الدخول' : 'إنشاء الحساب والدخول'}</button></form></section>`));
});
r.post('/wakala/invite/:token', (req, res) => {
  const t = inviteOf(req.params.token);
  const back = '/wakala/invite/' + encodeURIComponent(req.params.token);
  if (!t) return res.redirect(303, back);
  const pw = String((req.body || {}).password || '');
  let u = existingUser(t);
  if (u) {
    if (!verifyPassword(pw, u.password_hash)) return redirectMsg(res, back, 'كلمة المرور غير صحيحة', true);
    if (u.status !== 'active') return redirectMsg(res, back, 'الحساب موقوف، يُرجى التواصل مع الوكالة', true);
    if (u.role !== 'client') return redirectMsg(res, back, 'هذا حساب إداري، استخدم رقمًا آخر لحساب العميل', true);
  } else {
    if (pw.length < 8) return redirectMsg(res, back, 'يجب أن تتكون كلمة المرور من 8 أحرف على الأقل', true);
    const ins = q.run("INSERT INTO users(role, kind, country, name, company, phone, email, password_hash, status) VALUES ('client','wakala','MA',?,?,?,?,?,'active')",
      t.name || t.business_name, t.business_name, t.phone || null, t.email || null, hashPassword(pw));
    u = q.get('SELECT * FROM users WHERE id = ?', Number(ins.lastInsertRowid));
  }
  q.run('INSERT OR IGNORE INTO wakala_access(project_id, user_id) VALUES (?, ?)', t.project_id, u.id);
  q.run("UPDATE wakala_invites SET used_at = datetime('now'), user_id = ? WHERE token = ?", u.id, t.token);
  audit(u.id, 'wakala_invite_used', { project: t.project_id });
  L.notifyRole('admin', 'كليان دخل للداشبورد', `${t.name || ''} · ${t.business_name}`, '/admin/wakala/' + t.project_id);
  if (req.user) destroySession(req, res);
  createSession(res, u.id, req.secure);
  res.redirect(303, '/wakala/dashboard');
});

// الأقسام ديال الداشبورد (الأجزاء 2 حتى 7 كيتزادو خطوة بخطوة)
const SECTIONS = [
  ['orders', 'الطلبات والمداخيل', 'تتبّع الطلبات وحالاتها، والتوصيل والملاحظات، وإجمالي مداخيلك.', 2],
  ['site', 'إدارة الموقع', 'المنتجات والأسعار والنصوص والصور والتصميم.', 3],
  ['agent', 'المساعد Claude', 'اكتب طلبك أو سجّله صوتيًا، وينفّذ المساعد التعديل في موقعك.', 4],
  ['photos', 'الصور والتصاميم الإعلانية', 'صور احترافية للمنتجات والإعلانات بالذكاء الاصطناعي.', 5],
  ['videos', 'الفيديوهات', 'فيديوهات إعلانية بالذكاء الاصطناعي انطلاقًا من صور منتجاتك.', 6],
  ['ads', 'الإعلانات', 'أطلق حملاتك الإعلانية من حسابك على Meta وTikTok.', 7],
];
const ICONS = {
  orders: '<path d="M4 5h16v14H4z M4 9h16 M9 13h6"/>',
  site: '<path d="M3 5h18v14H3z M3 9h18 M7 7h.01"/>',
  agent: '<path d="M12 3a4 4 0 0 1 4 4v4a4 4 0 0 1-8 0V7a4 4 0 0 1 4-4z M5 11a7 7 0 0 0 14 0 M12 18v3"/>',
  photos: '<path d="M4 6h16v13H4z M8 12l3 3 2-2 3 3 M9 9h.01"/>',
  videos: '<path d="M4 6h12v12H4z M16 10l4-2v8l-4-2"/>',
  ads: '<path d="M4 10v4h3l6 4V6L7 10z M17 9a4 4 0 0 1 0 6"/>',
};
const icon = k => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[k] || ''}</svg>`;

r.get('/wakala/dashboard', (req, res) => {
  if (!req.user) return res.redirect('/wakala/login');
  const C = require('../wakala/dash-core');
  const c = C.ctxFor(req);
  if (!c) {
    if (req.user.role === 'admin') return res.redirect('/admin/wakala');
    return res.send(shell(req, 'لوحة التحكم', `<section class="card authc"><h1>لا توجد لوحة تحكم بعد</h1><p class="sub">ستظهر هنا فور ربط الوكالة مشروعك بحسابك.</p><p><a class="btn block line" href="/wakala#app">العودة إلى مشروعك</a></p></section>`, logoutBtn(req)));
  }
  if (c.d && c.d.theme === 'lyne') { C.noStore(res); return res.send(C.page(req, c, 'home', 'لوحة القيادة', require('../wakala/dash-lyne').home(req, c, WALLET))); }
  const { p, st } = c;
  const bal = balance(p.id), isLow = low(p.id), zero = bal <= 0;
  const moves = q.all('SELECT id, kind, amount, service, method, note, created_at FROM wakala_ledger WHERE project_id = ? ORDER BY id DESC LIMIT 30', p.id);
  const wa = String(setting('wakala_agency_whatsapp') || '').replace(/\D/g, '');
  const topupHow = wa
    ? `<a class="btn ghost sm" href="https://wa.me/${h(wa)}?text=${encodeURIComponent('أرغب في شحن رصيد ' + p.business_name)}" target="_blank" rel="noopener">شحن الرصيد عبر واتساب</a>`
    : '<span class="mute">لشحن الرصيد، يُرجى التواصل مع الوكالة.</span>';
  const kindName = { topup: 'شحن', charge: 'خدمة', refund: 'استرجاع' };
  let kp = '';
  if (st) {
    const S7 = require('../wakala/dash-orders').stats(st, 7);
    kp = `<section class="kpis"><a class="kpi" href="/wakala/dashboard/orders?p=${p.id}"><b>${S7.n}</b><span>الطلبات (آخر 7 أيام)</span></a><a class="kpi" href="/wakala/dashboard/orders?p=${p.id}&f=pending"><b>${S7.pending}</b><span>بانتظار التأكيد</span></a><div class="kpi"><b>${S7.confRate == null ? '—' : S7.confRate + '%'}</b><span>نسبة التأكيد</span></div><div class="kpi"><b dir="ltr">${Math.round(S7.revenue).toLocaleString('fr-MA')} DH</b><span>المداخيل المُسلَّمة (7 أيام)</span></div></section>`;
  }
  C.noStore(res);
  res.send(C.page(req, c, 'home', 'لوحة التحكم', `
<section class="dhead">
  <div><p class="kick">لوحة تحكم</p><h1>${h(p.business_name)}</h1>
  ${st ? `<p class="links"><a href="/wakala/s/${h(st.slug)}" target="_blank" rel="noopener">معاينة موقعك ↗</a></p>` : ''}</div>
</section>
${kp}
<section class="grid">
  <article class="card wallet${zero ? ' zero' : isLow ? ' low' : ''}" aria-labelledby="w-t">
    <h2 id="w-t">رصيدك</h2>
    <p class="big" dir="ltr">${dh(bal)}</p>
    ${zero ? '<p class="warnline">نفد رصيدك: خدمات الذكاء الاصطناعي متوقفة إلى حين الشحن، بينما يعمل الموقع والطلبات بشكل طبيعي.</p>'
      : isLow ? '<p class="warnline">تبقّى لديك أقل من 20% من آخر عملية شحن.</p>'
      : '<p class="mute">تظهر تكلفة كل خدمة من خدمات الذكاء الاصطناعي قبل تأكيدها، ثم تُخصم من هذا الرصيد.</p>'}
    <div class="row">${topupHow}</div>
  </article>
  <article class="card hist" aria-labelledby="h-t">
    <h2 id="h-t">سجل العمليات</h2>
    ${moves.length ? `<ul class="moves">${moves.map(m => `<li><span class="k ${h(m.kind)}">${h(kindName[m.kind] || m.kind)}</span><span class="what">${h(m.service || m.note || (m.kind === 'topup' ? 'شحن الرصيد' : ''))}<small>${h(String(m.created_at).slice(0, 16))}</small></span><b dir="ltr" class="${m.amount < 0 ? 'neg' : 'pos'}">${m.amount < 0 ? '−' : '+'}${dh(Math.abs(m.amount))}</b></li>`).join('')}</ul>` : '<p class="mute">لا توجد عمليات بعد.</p>'}
  </article>
</section>
<h2 class="sech">خدماتك</h2>
<section class="tiles">${SECTIONS.map(([k, t, d]) => `<a class="tile" href="/wakala/dashboard/${k}?p=${p.id}">${icon(k)}<h3>${h(t)}</h3><p>${h(d)}</p></a>`).join('')}</section>`));
});
// الأجزاء 2 حتى 7
const WALLET = { balance, priceFor, canAfford, charge: (...a) => charge(...a), refund: (...a) => refund(...a), low, dh };
require('../wakala/dash-orders')(r);
require('../wakala/dash-site')(r);
require('../wakala/dash-agent')(r, WALLET);
require('../wakala/dash-media')(r, WALLET);
require('../wakala/dash-ads')(r);
require('../wakala/dash-social')(r);
require('../wakala/dash-montage')(r);
require('../wakala/dash-lyne')(r);
require('../wakala/dash-wa')(r);
require('../wakala/dash-watch')(r);

function logoutBtn(req) {
  return `<form method="post" action="/wakala/logout" style="margin:0">${csrfInput(req)}<button class="btn ghost sm">خروج</button></form>`;
}

// ═════════ الإدارة ═════════
// كارط فصفحة المشروع فـ /admin/wakala/:id
function adminCard(req, p) {
  const acc = q.all('SELECT a.id, u.id uid, u.name, u.phone, u.email FROM wakala_access a JOIN users u ON u.id = a.user_id WHERE a.project_id = ? ORDER BY a.id', p.id);
  const inv = q.all("SELECT * FROM wakala_invites WHERE project_id = ? AND used_at IS NULL AND expires_at > datetime('now') ORDER BY created_at DESC", p.id);
  const base = (req.protocol + '://' + req.get('host'));
  const bal = balance(p.id);
  const led = q.all('SELECT l.*, u.name byname FROM wakala_ledger l LEFT JOIN users u ON u.id = l.by_user WHERE l.project_id = ? ORDER BY l.id DESC LIMIT 100', p.id);
  const tot = q.get(`SELECT COALESCE(SUM(CASE WHEN kind='topup' THEN amount END),0) top, COALESCE(-SUM(CASE WHEN kind IN ('charge','refund') THEN amount END),0) spent,
    COALESCE(SUM(CASE WHEN kind IN ('charge','refund') THEN real_mad END),0) real FROM wakala_ledger WHERE project_id = ?`, p.id);
  const kindName = { topup: 'شحن', charge: 'خدمة', refund: 'رجوع' };
  const rows = led.map(l => [h(String(l.created_at).slice(0, 16)), h(kindName[l.kind] || l.kind), h([l.service, l.method, l.note].filter(Boolean).join(' · ')),
    `<span dir="ltr">${l.amount < 0 ? '−' : '+'}${dh(Math.abs(l.amount))}</span>`,
    l.kind === 'charge' ? `<span dir="ltr">${dh(l.real_mad)} <small>($${(+l.real_usd || 0).toFixed(3)})</small></span>` : '—',
    l.kind === 'charge' ? `<span dir="ltr">${dh(-l.amount - (l.real_mad || 0))}</span>` : '—', h(l.byname || '')]);
  return `<div class="card" id="dash"><h3>الداشبورد ديال الكليان</h3>
  <p><a class="btn ghost" href="/wakala/dashboard?p=${p.id}" target="_blank" rel="noopener">شوف الداشبورد بحال الكليان</a></p>
  <h4 style="margin-top:14px">شكون كيدخل</h4>
  ${acc.length ? `<ul class="wk-ol">${acc.map(a => `<li>${h(a.name)} · <span dir="ltr">${h(a.phone || a.email || '')}</span>
    <form method="post" action="/admin/wakala/dash/${p.id}/access/${a.id}/remove" style="display:inline">${csrfInput(req)}<button class="btn ghost" style="padding:2px 10px;min-height:0">حيد الدخول</button></form></li>`).join('')}</ul>` : '<p class="wk-mute">مازال حتى واحد.</p>'}
  ${inv.length ? `<p class="wk-mute">روابط ديال الدعوة اللي مازال ما تستعملوش (صالحين 7 أيام):</p><ul class="wk-ol">${inv.map(i => `<li>${h(i.name || '')} · <span dir="ltr">${h(i.phone || i.email || '')}</span><br><input readonly dir="ltr" style="width:100%" value="${h(base + '/wakala/invite/' + i.token)}" onclick="this.select()"></li>`).join('')}</ul>` : ''}
  <form method="post" action="/admin/wakala/dash/${p.id}/invite" class="form" style="max-width:420px">${csrfInput(req)}
    <label>سمية الكليان<input name="name" maxlength="80" required></label>
    <label>التليفون<input name="phone" dir="ltr" inputmode="tel" maxlength="20" placeholder="0600000000"></label>
    <label>ولا الإيميل<input name="email" type="email" dir="ltr" maxlength="120"></label>
    <button class="btn">صاوب رابط الدعوة</button>
    <p class="wk-mute">صيفط الرابط للكليان فواتساب. هو اللي كيختار كلمة السر ديالو.</p></form>
  <h4 style="margin-top:18px">الرصيد: <span dir="ltr">${dh(bal)}</span>${low(p.id) ? ' <span style="color:#b45309">(أقل من 20%)</span>' : ''}</h4>
  <div class="wk-st"><div class="card"><b dir="ltr">${dh(tot.top)}</b>تشارجا</div><div class="card"><b dir="ltr">${dh(tot.spent)}</b>تخلص فالخدمات</div><div class="card"><b dir="ltr">${dh(tot.real)}</b>التكلفة الحقيقية</div><div class="card"><b dir="ltr">${dh(tot.spent - tot.real)}</b>الربح ديال الوكالة</div></div>
  <form method="post" action="/admin/wakala/dash/${p.id}/topup" class="form" style="max-width:420px">${csrfInput(req)}
    <label>زيد الرصيد (درهم)<input name="amount" type="number" min="1" max="100000" step="0.01" required dir="ltr"></label>
    <label>طريقة الخلاص<select name="method"><option>virement</option><option>Cash Plus</option><option>Wafacash</option><option>كاش</option><option>أخرى</option></select></label>
    <label>ملاحظة / رقم الوصل<input name="note" maxlength="160"></label>
    <button class="btn">زيد الرصيد</button></form>
  <div style="margin-top:12px">${table(['التاريخ', 'النوع', 'التفاصيل', 'الكليان', 'التكلفة الحقيقية', 'الربح', 'شكون'], rows, 'مازال حتى حركة.')}</div></div>`;
}
// كارط فصفحة كاع المشاريع: الإعدادات ديال الأثمنة
function adminSettingsCard(req) {
  return `<div class="card"><h3>الأثمنة ديال الخدمات</h3>
  <form method="post" action="/admin/wakala/dash/settings" class="form" style="max-width:420px">${csrfInput(req)}
  <label>سعر الدولار بالدرهم<input name="rate" type="number" step="0.01" min="1" max="100" value="${h(rate())}" dir="ltr"></label>
  <label>النسبة ديال الوكالة (الثمن = التكلفة × هاد الرقم)<input name="markup" type="number" step="0.1" min="1" max="20" value="${h(markup())}" dir="ltr"></label>
  <label>تقدير التكلفة ديال تصويرة Higgsfield بجودة عادية ($)<input name="img_med" type="number" step="0.001" min="0.001" max="5" value="${h(Number(setting('wakala_hf_img_med_usd')) || 0.12)}" dir="ltr"></label>
  <label>تقدير التكلفة ديال تصويرة بجودة عالية ($)<input name="img_hi" type="number" step="0.001" min="0.001" max="5" value="${h(Number(setting('wakala_hf_img_hi_usd')) || 0.4)}" dir="ltr"></label>
  <label>واتساب الوكالة (للشحن)<input name="wa" dir="ltr" inputmode="tel" maxlength="20" value="${h(setting('wakala_agency_whatsapp') || '')}" placeholder="2126XXXXXXXX"></label>
  <button class="btn">حفظ</button></form></div>`;
}

const admin = express.Router();
admin.use(requireRole('admin'));
const P = req => q.get('SELECT * FROM wakala_projects WHERE id = ?', Number(req.params.id) || 0);
// الرسالة قبل #dash باش تبان وتنزل الصفحة للكارط
const toDash = (res, id, m, err) => res.redirect(303, `/admin/wakala/${id}?${err ? 'err' : 'ok'}=${encodeURIComponent(m)}#dash`);
admin.post('/settings', (req, res) => {
  const b = req.body || {};
  const rt = Number(b.rate), mk = Number(b.markup);
  if (!(rt >= 1 && rt <= 100) || !(mk >= 1 && mk <= 20)) return redirectMsg(res, '/admin/wakala', 'الأرقام ماشي صحيحين', true);
  setSetting('wakala_usd_mad', rt); setSetting('wakala_markup', mk);
  for (const [k, f] of [['img_med', 'wakala_hf_img_med_usd'], ['img_hi', 'wakala_hf_img_hi_usd']]) { const v = Number(b[k]); if (v > 0 && v <= 5) setSetting(f, v); }
  setSetting('wakala_agency_whatsapp', String(b.wa || '').replace(/\D/g, '').slice(0, 15));
  audit(req.user.id, 'wakala_prices', { rate: rt, markup: mk });
  redirectMsg(res, '/admin/wakala', 'تحفظو الأثمنة');
});
admin.post('/:id/invite', (req, res) => {
  const p = P(req); if (!p) return redirectMsg(res, '/admin/wakala', 'المشروع ما لقيناهش', true);
  const b = req.body || {};
  const name = clip(b.name, 80), email = clip(b.email, 120).toLowerCase();
  const phone = b.phone ? L.normPhone(b.phone) : '';
  if (!name || (!phone && !email)) return toDash(res, p.id, 'دخل السمية والتليفون ولا الإيميل', true);
  if (phone && !/\d{6,}/.test(phone)) return toDash(res, p.id, 'رقم التليفون ماشي صحيح', true);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return toDash(res, p.id, 'الإيميل ماشي صحيح', true);
  const ex = q.get('SELECT role FROM users WHERE (? <> \'\' AND phone = ?) OR (? <> \'\' AND email = ? COLLATE NOCASE) LIMIT 1', phone, phone, email, email);
  if (ex && ex.role !== 'client') return toDash(res, p.id, 'هاد الرقم ولا الإيميل ديال حساب ديال الإدارة ولا الفريق', true);
  const token = crypto.randomBytes(24).toString('base64url');
  q.run("INSERT INTO wakala_invites(token, project_id, name, phone, email, created_by, expires_at) VALUES (?,?,?,?,?,?, datetime('now','+7 days'))",
    token, p.id, name, phone || null, email || null, req.user.id);
  audit(req.user.id, 'wakala_invite', { project: p.id });
  toDash(res, p.id, 'الرابط واجد، نسخو وصيفطو للكليان');
});
admin.post('/:id/access/:aid/remove', (req, res) => {
  const p = P(req); if (!p) return redirectMsg(res, '/admin/wakala', 'المشروع ما لقيناهش', true);
  q.run('DELETE FROM wakala_access WHERE id = ? AND project_id = ?', Number(req.params.aid) || 0, p.id);
  audit(req.user.id, 'wakala_access_remove', { project: p.id });
  toDash(res, p.id, 'تحيد الدخول');
});
admin.post('/:id/topup', (req, res) => {
  const p = P(req); if (!p) return redirectMsg(res, '/admin/wakala', 'المشروع ما لقيناهش', true);
  const amt = Math.round(Number(String((req.body || {}).amount || '').replace(',', '.')) * 100);
  if (!(amt >= 100 && amt <= 10000000)) return toDash(res, p.id, 'المبلغ ماشي صحيح', true);
  const METHODS = ['virement', 'Cash Plus', 'Wafacash', 'كاش', 'أخرى'];
  const method = METHODS.includes(req.body.method) ? req.body.method : 'أخرى';
  q.run("INSERT INTO wakala_ledger(project_id, kind, amount, method, note, by_user) VALUES (?, 'topup', ?, ?, ?, ?)", p.id, amt, method, clip(req.body.note, 160) || null, req.user.id);
  audit(req.user.id, 'wakala_topup', { project: p.id, amount: amt, method });
  for (const a of q.all('SELECT user_id FROM wakala_access WHERE project_id = ?', p.id)) {
    try { L.notify(a.user_id, 'تم شحن رصيدك', `+${dh(amt)}`, '/wakala/dashboard?p=' + p.id); } catch {}
  }
  toDash(res, p.id, 'تزاد الرصيد: ' + dh(amt));
});

// الألوان والـCSS اللي بدل الكليان: كيتزادو فالصفحات ديال السيت قبل </head>
function designInject(req, res, next) {
  if (req.method !== 'GET') return next();
  const m = /^\/wakala\/s\/([\w-]+)(\/(?!img\/|m\/).*)?$/.exec(req.path);
  if (!m) return next();
  let st; try { st = q.get('SELECT data FROM wakala_stores WHERE slug = ? AND client_edited = 1', m[1]); } catch { return next(); }
  if (!st) return next();
  let style = '';
  try { style = require('../wakala/dash-core').designStyle(JSON.parse(st.data)); } catch {}
  if (!style) return next();
  const send = res.send.bind(res);
  res.send = body => send(res.statusCode === 200 && typeof body === 'string' && body.includes('</head>') ? body.replace('</head>', style + '</head>') : body);
  next();
}

module.exports = { designInject, router: r, admin, adminCard, adminSettingsCard, hasDash, balance, priceFor, canAfford, charge, refund, low, dh };
