'use strict';
// التسجيل والدخول بالواتساب (بحال الديمو): الرقم ← رمز من 6 أرقام فالواتساب ← الداشبورد.
// خدام غير ملي WhatsApp Business مربوط (L.whatsappReady). قبل ذلك كيبان «مازال ما مربوط» والتسجيل العادي كيبقا.
const express = require('express');
const crypto = require('node:crypto');
const { q, db, setting } = require('../db');
const { hashPassword, createSession, destroySession } = require('../auth');
const { h, redirectMsg } = require('../ui');
const L = require('../logic');
const LP = require('../landing');
const I = require('../i18n');

db.exec(`CREATE TABLE IF NOT EXISTS wa_otp (
  id INTEGER PRIMARY KEY AUTOINCREMENT, token TEXT UNIQUE NOT NULL, phone TEXT NOT NULL, purpose TEXT NOT NULL,
  name TEXT, city TEXT, code_hash TEXT NOT NULL, tries INTEGER NOT NULL DEFAULT 0, used INTEGER NOT NULL DEFAULT 0,
  ip TEXT, expires_at INTEGER NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now')))`);

const r = express.Router();
const ready = () => L.whatsappReady();
const sha = s => crypto.createHash('sha256').update(String(s)).digest('hex');
const now = () => Date.now();
const WA_IC = '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 20.5l1.3-4.3A8.5 8.5 0 1 1 8 19.4z"/><path d="M9 9.5c.3 2.5 2.5 4.7 5 5l1.2-1.2 1.8.8-.4 1.6c-3.6.2-7.6-3.8-7.4-7.4l1.6-.4.8 1.8z"/></svg>';

// البلوك اللي كيتزاد فصفحة التسجيل ديال البائع وفصفحة الدخول
function block(req, mode) {
  const X = (a, d, e) => I.x(req, a, d, e);
  if (!ready()) return `<div class="wa-auth off"><div class="wa-auth-h">${WA_IC}<b>${X(mode === 'login' ? 'الدخول عبر واتساب' : 'التسجيل عبر واتساب', mode === 'login' ? 'الدخول بالواتساب' : 'التسجيل بالواتساب', mode === 'login' ? 'Log in with WhatsApp' : 'Sign up with WhatsApp')}</b><span class="wa-soon">${X('غير مربوط بعد', 'مازال ما مربوط', 'Not connected yet')}</span></div>
    <p>${X('سيعمل عندما يُربط واتساب بيزنس. استعمل الاستمارة أسفله الآن.', 'غادي يخدم ملي يتربط WhatsApp Business. دابا استعمل الفورم اللي لتحت.', 'It will work once WhatsApp Business is connected. Use the form below for now.')}</p></div>`;
  const cities = q.all("SELECT name FROM cities WHERE active = 1 AND COALESCE(market,'MA') = 'MA' ORDER BY name").map(c => c.name);
  return `<form method="post" action="/auth/wa/send" class="form wa-auth">
    <input type="hidden" name="mode" value="${mode}"><input type="hidden" name="next" value="${h(req.query.next || '')}">
    <div class="wa-auth-h">${WA_IC}<b>${X(mode === 'login' ? 'الدخول عبر واتساب' : 'التسجيل عبر واتساب', mode === 'login' ? 'الدخول بالواتساب' : 'التسجيل بالواتساب', mode === 'login' ? 'Log in with WhatsApp' : 'Sign up with WhatsApp')}</b></div>
    ${mode === 'signup' ? `<label>${X('الاسم الكامل', 'السمية الكاملة', 'Full name')}<input name="name" required maxlength="80" autocomplete="name"></label>` : ''}
    <label>${X('رقم واتساب', 'رقم الواتساب', 'WhatsApp number')}<input name="phone" required dir="ltr" inputmode="numeric" autocomplete="tel" maxlength="20" placeholder="06 12 34 56 78"></label>
    ${mode === 'signup' && cities.length ? `<label>${X('المدينة', 'المدينة', 'City')}<select name="city"><option value="">—</option>${cities.map(c => `<option>${h(c)}</option>`).join('')}</select></label>` : ''}
    <button class="btn block wa-go">${WA_IC} ${X('أرسل رمز التحقق عبر واتساب', 'صيفط ليا الرمز فالواتساب', 'Send the code on WhatsApp')}</button></form>
    <div class="au-or"><span>${X('أو', 'ولا', 'or')}</span></div>`;
}

// حدود: 3 رموز لكل رقم ف15 دقيقة، و10 لكل IP فالساعة
function limited(phone, ip) {
  const t15 = now() - 15 * 60e3, t60 = now() - 60 * 60e3;
  const byPhone = q.get('SELECT COUNT(*) n FROM wa_otp WHERE phone = ? AND expires_at - 600000 > ?', phone, t15).n;
  const byIp = q.get('SELECT COUNT(*) n FROM wa_otp WHERE ip = ? AND expires_at - 600000 > ?', ip, t60).n;
  return byPhone >= 3 || byIp >= 10;
}

r.post('/auth/wa/send', async (req, res) => {
  const mode = req.body.mode === 'login' ? 'login' : 'signup';
  const back = mode === 'login' ? '/login' : '/join/marketer';
  if (!ready()) return redirectMsg(res, back, 'التسجيل بالواتساب مازال ما مربوط', true);
  if (mode === 'signup' && setting('allow_registration') !== '1') return redirectMsg(res, back, 'التسجيل مغلق حالياً', true);
  const phone = L.normPhone(req.body.phone || '');
  const name = String(req.body.name || '').trim().slice(0, 80);
  if (!/^0[5-7]\d{8}$/.test(phone)) return redirectMsg(res, back, 'رقم الواتساب ماشي صحيح', true);
  if (mode === 'signup' && !name) return redirectMsg(res, back, 'كتب السمية ديالك', true);
  const u = q.get('SELECT id FROM users WHERE phone = ?', phone);
  if (mode === 'signup' && u) return redirectMsg(res, '/login', 'هاد الرقم عندو حساب، دخل بيه', true);
  if (limited(phone, req.ip)) return redirectMsg(res, back, 'طلبتي بزاف ديال الرموز، عاود من بعد 15 دقيقة', true);
  const token = crypto.randomBytes(18).toString('base64url');
  const code = String(crypto.randomInt(0, 1e6)).padStart(6, '0');
  q.run('INSERT INTO wa_otp(token, phone, purpose, name, city, code_hash, ip, expires_at) VALUES (?,?,?,?,?,?,?,?)',
    token, phone, mode, name || null, String(req.body.city || '').slice(0, 60) || null, sha(token + code), req.ip, now() + 10 * 60e3);
  // للدخول: ما كنقولوش واش الرقم عندو حساب (الرمز ما كيتصيفطش إلا إلا كان)
  let sent = { ok: true };
  if (mode === 'signup' || u) sent = await L.sendWaTo(phone, `${setting('platform_name')}: رمز التحقق ديالك هو ${code}. صالح 10 دقايق. ما تعطيه لحتى واحد.`,
    { template: setting('whatsapp_otp_template') || undefined });
  if (!sent.ok) return redirectMsg(res, back, 'ما قدرناش نصيفطو الرمز فالواتساب دابا، جرب الفورم العادي', true);
  res.redirect(`/auth/wa/code?t=${token}${req.body.next ? '&next=' + encodeURIComponent(req.body.next) : ''}`);
});

r.get('/auth/wa/code', (req, res) => {
  const o = q.get('SELECT * FROM wa_otp WHERE token = ?', String(req.query.t || ''));
  if (!o || o.used || o.expires_at < now()) return redirectMsg(res, '/login', 'الرمز سالا، طلب واحد جديد', true);
  const X = (a, d, e) => I.x(req, a, d, e);
  const masked = o.phone.replace(/^(\d{4})\d{4}(\d{2})$/, '$1 •• •• $2');
  res.send(LP.authShell(req, X('رمز التحقق', 'رمز التحقق', 'Verification code'), X('أدخل الرمز', 'دخل الرمز', 'Enter the code'), X(`أرسلنا رمزًا من 6 أرقام إلى واتساب ${masked}`, `صيفطنا رمز من 6 أرقام للواتساب ${masked}`, `We sent a 6-digit code to WhatsApp ${masked}`), `
  <form method="post" action="/auth/wa/verify" class="form wa-auth">
    <input type="hidden" name="t" value="${h(o.token)}"><input type="hidden" name="next" value="${h(req.query.next || '')}">
    <div class="wa-note">${WA_IC}<span>${X('افتح واتساب، الرمز يصل خلال ثوانٍ', 'حل الواتساب، الرمز كيوصل فثواني', 'Open WhatsApp, the code arrives in seconds')}</span></div>
    <input class="otp-in" name="code" required inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" dir="ltr" placeholder="••••••" aria-label="الرمز">
    <button class="btn block">${X('ادخل إلى لوحتك', 'دخل للداشبورد ديالك', 'Enter my dashboard')}</button></form>`, { who: 'marketer', alt: `<p class="au-alt"><a href="${o.purpose === 'login' ? '/login' : '/join/marketer'}">${X('غيّر الرقم', 'بدل الرقم', 'Change the number')}</a></p>` }));
});

r.post('/auth/wa/verify', (req, res) => {
  const o = q.get('SELECT * FROM wa_otp WHERE token = ?', String(req.body.t || ''));
  if (!o || o.used || o.expires_at < now() || o.tries >= 5) return redirectMsg(res, '/login', 'الرمز سالا، طلب واحد جديد', true);
  const code = String(req.body.code || '').replace(/\D/g, '');
  if (sha(o.token + code) !== o.code_hash) {
    q.run('UPDATE wa_otp SET tries = tries + 1 WHERE id = ?', o.id);
    return redirectMsg(res, `/auth/wa/code?t=${o.token}`, 'الرمز ماشي صحيح', true);
  }
  q.run('UPDATE wa_otp SET used = 1 WHERE id = ?', o.id);
  let u = q.get('SELECT * FROM users WHERE phone = ?', o.phone);
  if (o.purpose === 'signup' && !u) {
    const status = setting('require_approval') === '1' ? 'pending' : 'active';
    const ins = q.run('INSERT INTO users(role, country, name, phone, whatsapp, city, password_hash, status) VALUES (?,?,?,?,?,?,?,?)',
      'marketer', 'MA', o.name || 'بائع', o.phone, o.phone, o.city, hashPassword(crypto.randomBytes(24).toString('hex')), status);
    u = q.get('SELECT * FROM users WHERE id = ?', Number(ins.lastInsertRowid));
    L.notifyRole('admin', 'مسوّق جديد سجل بالواتساب', `${u.name} · ${u.phone}`, '/admin/users');
    try { require('../agentwelcome').onSignup(u); } catch (e) { console.error('agent welcome', e.message); }
    if (status !== 'active') return redirectMsg(res, '/login', 'تم إنشاء الحساب، في انتظار تفعيله من الإدارة');
  }
  if (!u) return redirectMsg(res, '/login', 'الرمز ماشي صحيح', true);
  if (u.status !== 'active') return redirectMsg(res, '/login', 'الحساب موقوف أو في انتظار التفعيل، تواصل مع الإدارة', true);
  if (req.user) destroySession(req, res);
  createSession(res, u.id, req.secure);
  const next = String(req.body.next || '');
  const HOME = { admin: '/admin', marketer: u.wing === 'beauty' ? '/beauty/app' : '/m/home', factory: '/f/products', agent: '/agent', warehouse: '/warehouse' };
  res.redirect(next.startsWith('/') && !next.startsWith('//') && !next.startsWith('/\\') ? next : HOME[u.role] || '/');
});

module.exports = { router: r, block };
