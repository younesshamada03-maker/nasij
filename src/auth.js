'use strict';
const crypto = require('node:crypto');
const { q } = require('./db');

const COOKIE = 'khs';
const SESSION_DAYS = 30;

function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(String(pw), salt, 64);
  return `scrypt$${salt.toString('hex')}$${hash.toString('hex')}`;
}
function verifyPassword(pw, stored) {
  if (!stored || !stored.startsWith('scrypt$')) return false;
  const [, saltHex, hashHex] = stored.split('$');
  const hash = crypto.scryptSync(String(pw), Buffer.from(saltHex, 'hex'), 64);
  const expected = Buffer.from(hashHex, 'hex');
  return expected.length === hash.length && crypto.timingSafeEqual(expected, hash);
}

function parseCookies(header) {
  const out = {};
  (header || '').split(';').forEach(part => {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  });
  return out;
}

// نفس رمز الحماية لكل جلسات نفس المستعمل، باش الصفحات المفتوحة من قبل ما تقولش «انتهت صلاحية الصفحة»
function userCsrf(userId) {
  const r = q.get("SELECT csrf FROM sessions WHERE user_id = ? AND expires_at > ? ORDER BY rowid DESC LIMIT 1", userId, new Date().toISOString());
  return (r && r.csrf) || crypto.randomBytes(16).toString('hex');
}
function createSession(res, userId, secure) {
  const token = crypto.randomBytes(32).toString('hex');
  const csrf = userCsrf(userId);
  const expires = new Date(Date.now() + SESSION_DAYS * 864e5);
  q.run('INSERT INTO sessions(token, user_id, csrf, expires_at) VALUES (?,?,?,?)', token, userId, csrf, expires.toISOString());
  res.setHeader('Set-Cookie', `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_DAYS * 86400}${secure ? '; Secure' : ''}`);
}
function destroySession(req, res) {
  const token = parseCookies(req.headers.cookie)[COOKIE];
  if (token) q.run('DELETE FROM sessions WHERE token = ?', token);
  res.setHeader('Set-Cookie', `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
}

// يقرأ الجلسة ويضع req.user و req.csrf
function sessionMiddleware(req, res, next) {
  const token = parseCookies(req.headers.cookie)[COOKIE];
  req.user = null;
  if (token) {
    const s = q.get(`SELECT s.csrf, s.expires_at, u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ?`, token);
    if (s && new Date(s.expires_at) > new Date() && s.status === 'active') {
      req.csrf = s.csrf;
      delete s.password_hash; delete s.expires_at;
      req.user = s;
    }
  }
  next();
}

function csrfCheck(req, res, next) {
  if (req.method !== 'POST') return next();
  if (!req.user) return next();
  // الدخول وفتح حساب جديد كيبداو جلسة جديدة: ما كنحبسوهمش إلا كان التيليفون داخل بحساب آخر
  if (req.path === '/login' || req.path === '/register' || req.path === '/auth/wa/send' || req.path === '/auth/wa/verify') return next();
  const sent = (req.body && req.body._csrf) || req.query._csrf || req.headers['x-csrf-token'];
  if (sent && sent === req.csrf) return next();
  console.warn('csrf mismatch', req.method, req.path, sent ? 'stale token' : 'no token', 'user', req.user.id);
  // نرجعو المستعمل للصفحة اللي كان فيها، بالرمز الجديد، عوض صفحة بيضاء
  const ref = String(req.headers.referer || '');
  const host = String(req.headers.host || '');
  let back = '';
  try { const u = new URL(ref); if (u.host === host) back = u.pathname + u.search; } catch {}
  if (back && !String(req.headers.accept || '').includes('application/json')) {
    back = back.replace(/([?&])(ok|err)=[^&]*&?/g, '$1').replace(/[?&]$/, '');
    const msg = encodeURIComponent('الصفحة تجددات. عاود اضغط مرة أخرى.');
    return res.redirect(303, back + (back.includes('?') ? '&' : '?') + 'err=' + msg);
  }
  res.status(403).send('انتهت صلاحية الصفحة، أعد تحميلها وحاول مرة أخرى.');
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) return res.redirect('/login?next=' + encodeURIComponent(req.originalUrl));
    if (!roles.includes(req.user.role)) {
      // الإدارة اللي كتشوف المنصة كبائع: زر كيرجعها للإدارة ويديها لنفس الصفحة
      const { layout, csrfInput, h } = require('./ui');
      const back = roles.includes('admin') && require('./routes/hub').backAdmin(req);
      const next = /^\/admin(\/|$)/.test(req.originalUrl) ? req.originalUrl : '/admin';
      return res.status(403).send(layout(req, 'ماشي هاد الحساب', `<div class="card empty" style="max-width:520px;margin:8vh auto;text-align:center">
        <h3>هاد الصفحة ديال ${back ? 'الإدارة' : 'حساب آخر'}</h3>
        <p class="muted">${back ? 'دابا كتشوف المنصة كبائع. رجع للإدارة باش تحلها.' : 'دخلتي بحساب ما عندوش الحق يشوف هاد الصفحة. خرج ودخل بالحساب الصحيح.'}</p>
        ${back ? `<form method="post" action="/admin/back?next=${encodeURIComponent(next)}">${csrfInput(req)}<button class="btn lg">رجع للإدارة</button></form>`
          : `<form method="post" action="/logout">${csrfInput(req)}<button class="btn lg">خرج ودخل من جديد</button></form>`}</div>`));
    }
    next();
  };
}

module.exports = { userCsrf, hashPassword, verifyPassword, createSession, destroySession, sessionMiddleware, csrfCheck, requireRole };
