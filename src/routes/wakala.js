'use strict';
// وكالة AI: واجهة بوحدها (/wakala) فنفس السيرفر ونفس قاعدة البيانات ديال تاجر.
// الكليان كيتسجل هنا (role = client, kind = wakala)، كيعرّف بمشروعو بالأوديو والتصاور، كيجاوب على الأسئلة، وكيطلب التعديلات.
// الإدارة كتشوف كلشي فـ /admin/wakala (نفس لوحة تاجر).
const express = require('express');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const multer = require('multer');
const { db, q, DATA_DIR, audit } = require('../db');
const { hashPassword, verifyPassword, createSession, destroySession, requireRole } = require('../auth');
const { h, layout, table, csrfInput, redirectMsg } = require('../ui');
const L = require('../logic');

db.exec(SCHEMA());
function SCHEMA() {
  return `
CREATE TABLE IF NOT EXISTS wakala_projects (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  niche TEXT NOT NULL DEFAULT '',
  business_name TEXT NOT NULL,
  city TEXT, phone TEXT, description TEXT,
  questions TEXT NOT NULL DEFAULT '[]',
  answers TEXT NOT NULL DEFAULT '{}',
  stage TEXT NOT NULL DEFAULT 'intake',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS wakala_files (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL REFERENCES wakala_projects(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  file TEXT NOT NULL,
  mime TEXT,
  size INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS wakala_changes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL REFERENCES wakala_projects(id) ON DELETE CASCADE,
  message TEXT,
  file_id INTEGER REFERENCES wakala_files(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS wakala_projects_user ON wakala_projects(user_id);`;
}

const UP = path.join(DATA_DIR, 'uploads', 'wakala');
fs.mkdirSync(UP, { recursive: true });
const MIME_OK = /^(image|audio)\/|^video\/webm$/;
const upload = multer({
  storage: multer.diskStorage({
    destination: UP,
    filename: (r_, f, cb) => cb(null, `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${(path.extname(f.originalname) || '').toLowerCase().replace(/[^.\w]/g, '').slice(0, 6)}`),
  }),
  limits: { fileSize: 25 * 1024 * 1024, files: 13 },
  fileFilter: (r_, f, cb) => cb(null, MIME_OK.test(f.mimetype)),
});
const STAGES = { intake: 'عرّف بمشروعك', questions: 'أسئلة الـ AI', research: 'البحث على الأقوى', store: 'الستور', pages: 'الصفحات والتصاور', posts: 'بوسطات إنستغرام', videos: 'فيديوهات فيرال', done: 'سالا' };
const NICHES = { doc: 'طبيب ولا عيادة', cafe: 'مقهى ولا مطعم', hotel: 'أوطيل ولا رياض', serv: 'شركة خدمات', coop: 'تعاونية' };
const isWakala = u => u && u.role === 'client';
const json = (s, d) => { try { return JSON.parse(s); } catch { return d; } };
const clip = (s, n) => String(s ?? '').trim().slice(0, n);
const VER = '1';

// ═════════ الصفحات ═════════
const r = express.Router();
const STATIC = path.join(__dirname, '..', '..', 'public', 'wakala');
const page = fs.readFileSync(path.join(STATIC, 'index.html'), 'utf8');

function shell(req, title, inner) {
  return `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${h(title)} · وكالة AI</title><meta name="robots" content="noindex">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;700&family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/static/wakala/style.css?v=${VER}"></head><body class="authp">
<div class="glow" aria-hidden="true"></div>
<header class="top"><div class="navp"><a class="logo" href="/wakala">${LOGO}وكالة AI</a><div class="end"><a class="btn line sm" href="/wakala">الصفحة الأولى</a></div></div></header>
<main class="wrap auth">${inner}</main></body></html>`;
}
const LOGO = '<svg viewBox="0 0 16 26" aria-hidden="true"><rect x="0" y="9" width="3" height="8" rx="1.5"/><rect x="4.3" y="4" width="3" height="18" rx="1.5"/><rect x="8.6" y="0" width="3" height="26" rx="1.5"/><rect x="12.9" y="7" width="3" height="12" rx="1.5"/></svg>';
const msg = req => req.query.err ? `<p class="alert" role="alert">${h(req.query.err)}</p>` : req.query.ok ? `<p class="okmsg">${h(req.query.ok)}</p>` : '';

r.get('/wakala', (req, res) => {
  const me = req.user ? { id: req.user.id, name: req.user.name, role: req.user.role, company: req.user.company || '' } : null;
  res.setHeader('Cache-Control', 'no-store');
  res.send(page
    .replace('<!--CSRF-->', `<meta name="csrf" content="${h(req.csrf || '')}">`)
    .replace('<!--ME-->', `<script id="me" type="application/json">${JSON.stringify(me).replace(/</g, '\\u003c')}</script>`)
    .replace(/\{\{V\}\}/g, VER));
});
r.get('/wakala/', (req, res) => res.redirect('/wakala'));

r.get('/wakala/join', (req, res) => {
  if (isWakala(req.user)) return res.redirect('/wakala#app');
  res.send(shell(req, 'صاوب حساب', `<section class="card authc"><h1>صاوب الحساب ديالك</h1><p class="sub">حساب مجاني باش تعرّف بمشروعك وتتبع الخدمة ديالك.</p>${msg(req)}
<form method="post" action="/wakala/join">${csrfInput(req)}
<label class="f">سميتك<input name="name" required maxlength="80" autocomplete="name"></label>
<label class="f">سمية المشروع<input name="company" required maxlength="80"></label>
<label class="f">التليفون<input name="phone" required dir="ltr" inputmode="tel" maxlength="20" autocomplete="tel" placeholder="0600000000"></label>
<label class="f"><span>الإيميل <small>(اختياري)</small></span><input type="email" name="email" dir="ltr" maxlength="120" autocomplete="email"></label>
<label class="f"><span>كلمة السر <small>(8 حروف على الأقل)</small></span><input type="password" name="password" minlength="8" required autocomplete="new-password"></label>
<button class="btn block">صاوب الحساب</button></form>
<p class="alt">عندك حساب؟ <a href="/wakala/login">دخل</a></p></section>`));
});
r.post('/wakala/join', (req, res) => {
  const b = req.body || {};
  const back = '/wakala/join';
  const name = clip(b.name, 80), company = clip(b.company, 80);
  const email = clip(b.email, 120).toLowerCase() || null;
  if (!name || !company || !b.phone || String(b.password || '').length < 8) return redirectMsg(res, back, 'عمّر كاع الخانات، وكلمة السر 8 حروف على الأقل', true);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return redirectMsg(res, back, 'الإيميل ماشي صحيح', true);
  const phone = L.normPhone(b.phone);
  if (!/\d{6,}/.test(phone)) return redirectMsg(res, back, 'رقم التليفون ماشي صحيح', true);
  if (q.get('SELECT id FROM users WHERE (email IS NOT NULL AND email = ? COLLATE NOCASE) OR phone = ?', email || '', phone))
    return redirectMsg(res, back, 'هاد الإيميل ولا التليفون مستعمل. دخل بالحساب ديالك.', true);
  const ins = q.run("INSERT INTO users(role, kind, country, name, company, phone, email, password_hash, status) VALUES ('client','wakala','MA',?,?,?,?,?,'active')",
    name, company, phone, email, hashPassword(b.password));
  L.notifyRole('admin', 'كليان جديد فالوكالة', `${name} · ${company}`, '/admin/wakala');
  if (req.user) destroySession(req, res);
  createSession(res, Number(ins.lastInsertRowid), req.secure);
  res.redirect(303, '/wakala#app');
});

r.get('/wakala/login', (req, res) => {
  if (isWakala(req.user)) return res.redirect('/wakala#app');
  res.send(shell(req, 'دخول', `<section class="card authc"><h1>دخل للحساب ديالك</h1><p class="sub">تابع المشروع ديالك وطلب التعديلات.</p>${msg(req)}
<form method="post" action="/wakala/login">${csrfInput(req)}
<label class="f">التليفون ولا الإيميل<input name="login" required dir="ltr" autocomplete="username"></label>
<label class="f">كلمة السر<input type="password" name="password" required autocomplete="current-password"></label>
<button class="btn block">دخول</button></form>
<p class="alt">ما عندكش حساب؟ <a href="/wakala/join">صاوب حساب</a></p></section>`));
});
const tries = new Map();
r.post('/wakala/login', (req, res) => {
  const t = tries.get(req.ip) || { n: 0, at: Date.now() };
  if (Date.now() - t.at > 15 * 60e3) { t.n = 0; t.at = Date.now(); }
  if (t.n >= 10) return redirectMsg(res, '/wakala/login', 'محاولات بزاف، عاود من بعد 15 دقيقة', true);
  const login = clip((req.body || {}).login, 120);
  const ph = /\d/.test(login) && !login.includes('@') ? L.normPhone(login) : '';
  const u = q.get('SELECT * FROM users WHERE email = ? COLLATE NOCASE', login) || (ph ? q.get('SELECT * FROM users WHERE phone = ?', ph) : null);
  if (!u || !verifyPassword(req.body.password, u.password_hash)) { t.n++; tries.set(req.ip, t); return redirectMsg(res, '/wakala/login', 'المعلومات غالطة', true); }
  if (u.status !== 'active') return redirectMsg(res, '/wakala/login', 'الحساب موقوف، تواصل مع الوكالة', true);
  tries.delete(req.ip);
  if (req.user) destroySession(req, res);
  createSession(res, u.id, req.secure);
  res.redirect(303, u.role === 'client' ? '/wakala#app' : u.role === 'admin' ? '/admin/wakala' : '/');
});
r.post('/wakala/logout', (req, res) => { destroySession(req, res); res.redirect(303, '/wakala'); });

// ═════════ API ديال الكليان ═════════
const api = express.Router();
api.use((req, res, next) => {
  if (!isWakala(req.user)) return res.status(401).json({ ok: false, error: 'دخل للحساب ديالك أولا' });
  next();
});
const own = (req, id) => q.get('SELECT * FROM wakala_projects WHERE id = ? AND user_id = ?', Number(id) || 0, req.user.id);
const fileUrl = f => `/wakala/file/${f.id}`;
function projectOut(p) {
  const files = q.all('SELECT id, kind, mime FROM wakala_files WHERE project_id = ? ORDER BY id', p.id);
  return {
    id: p.id, niche: p.niche, business_name: p.business_name, city: p.city, phone: p.phone, description: p.description,
    questions: json(p.questions, []), answers: json(p.answers, {}), stage: p.stage, created_at: p.created_at,
    has_audio: files.some(f => f.kind === 'audio'), photos: files.filter(f => f.kind === 'photo').length,
    changes: q.get('SELECT COUNT(*) n FROM wakala_changes WHERE project_id = ?', p.id).n,
  };
}
const dropFiles = list => (list || []).forEach(f => fs.rm(f.path, () => {}));

api.get('/state', (req, res) => {
  const p = q.get('SELECT * FROM wakala_projects WHERE user_id = ? ORDER BY id DESC LIMIT 1', req.user.id);
  res.json({ ok: true, project: p ? projectOut(p) : null });
});
api.post('/project', upload.fields([{ name: 'audio', maxCount: 1 }, { name: 'photos', maxCount: 12 }]), (req, res) => {
  const b = req.body || {}, fl = req.files || {};
  const all = [...(fl.audio || []), ...(fl.photos || [])];
  const name = clip(b.business_name, 120);
  if (!name) { dropFiles(all); return res.status(400).json({ ok: false, error: 'كتب سمية المشروع' }); }
  if (!all.length && !clip(b.description, 4000)) return res.status(400).json({ ok: false, error: 'سجل أوديو، زيد تصاور ولا كتب شي حاجة على مشروعك' });
  const qs = json(b.questions, []).filter(x => typeof x === 'string').slice(0, 6).map(x => x.slice(0, 300));
  const ins = q.run("INSERT INTO wakala_projects(user_id, niche, business_name, city, phone, description, questions, stage) VALUES (?,?,?,?,?,?,?,'questions')",
    req.user.id, NICHES[b.niche] ? b.niche : '', name, clip(b.city, 80), clip(b.phone, 20), clip(b.description, 4000), JSON.stringify(qs));
  const id = Number(ins.lastInsertRowid);
  for (const f of fl.audio || []) q.run('INSERT INTO wakala_files(project_id, kind, file, mime, size) VALUES (?,?,?,?,?)', id, 'audio', f.filename, f.mimetype, f.size);
  for (const f of fl.photos || []) q.run('INSERT INTO wakala_files(project_id, kind, file, mime, size) VALUES (?,?,?,?,?)', id, 'photo', f.filename, f.mimetype, f.size);
  L.notifyRole('admin', 'مشروع جديد فالوكالة', `${name} · ${req.user.name}`, '/admin/wakala/' + id);
  res.json({ ok: true, project: projectOut(own(req, id)) });
});
api.post('/answers', express.json({ limit: '200kb' }), (req, res) => {
  const p = own(req, (req.body || {}).id);
  if (!p) return res.status(404).json({ ok: false, error: 'المشروع ما لقيناهش' });
  const a = {}; for (const [k, v] of Object.entries((req.body || {}).answers || {}).slice(0, 10)) a[String(k).slice(0, 4)] = clip(v, 2000);
  q.run("UPDATE wakala_projects SET answers = ?, stage = CASE WHEN stage IN ('intake','questions') THEN 'research' ELSE stage END, updated_at = datetime('now') WHERE id = ?", JSON.stringify(a), p.id);
  res.json({ ok: true, project: projectOut(own(req, p.id)) });
});
api.post('/change', upload.single('audio'), (req, res) => {
  const p = own(req, (req.body || {}).id);
  if (!p) { dropFiles(req.file ? [req.file] : []); return res.status(404).json({ ok: false, error: 'المشروع ما لقيناهش' }); }
  const m = clip((req.body || {}).message, 2000);
  if (!m && !req.file) return res.status(400).json({ ok: false, error: 'كتب الطلب ولا سجل أوديو' });
  let fid = null;
  if (req.file) fid = Number(q.run('INSERT INTO wakala_files(project_id, kind, file, mime, size) VALUES (?,?,?,?,?)', p.id, 'change', req.file.filename, req.file.mimetype, req.file.size).lastInsertRowid);
  q.run('INSERT INTO wakala_changes(project_id, message, file_id) VALUES (?,?,?)', p.id, m || null, fid);
  L.notifyRole('admin', 'طلب تعديل فالوكالة', `${p.business_name}: ${m || 'رسالة صوتية'}`.slice(0, 140), '/admin/wakala/' + p.id);
  res.json({ ok: true });
});
api.use((err, req, res, next) => res.status(400).json({ ok: false, error: err.code === 'LIMIT_FILE_SIZE' ? 'ملف كبير بزاف (أكثر من 25 ميغا)' : 'ما تسجلش، عاود جرب' }));
r.use('/wakala/api', api);

// الملفات: غير مول المشروع ولا الإدارة
r.get('/wakala/file/:id', (req, res) => {
  if (!req.user) return res.status(401).end();
  const f = q.get('SELECT f.*, p.user_id FROM wakala_files f JOIN wakala_projects p ON p.id = f.project_id WHERE f.id = ?', Number(req.params.id) || 0);
  if (!f || (req.user.role !== 'admin' && f.user_id !== req.user.id)) return res.status(404).end();
  res.setHeader('Cache-Control', 'private, max-age=3600');
  if (f.mime) res.type(f.mime);
  res.sendFile(path.join(UP, path.basename(f.file)));
});

// ═════════ الإدارة: نفس لوحة تاجر ═════════
const admin = express.Router();
admin.use(requireRole('admin'));
const CSS = `<style>.wk-st{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px;margin-bottom:14px}.wk-st .card{margin:0}.wk-st b{font-size:26px;display:block}
.wk-th{display:grid;grid-template-columns:repeat(auto-fill,minmax(96px,1fr));gap:8px}.wk-th img{width:100%;aspect-ratio:1;object-fit:cover;border-radius:10px;display:block}
.wk-ol{margin:6px 0;padding-inline-start:20px}.wk-ol li{margin-bottom:8px}.wk-mute{color:#6b7280;font-size:13px}audio{max-width:100%}</style>`;
admin.get('/', (req, res) => {
  const list = q.all(`SELECT p.*, u.name uname, u.phone uphone,
    (SELECT COUNT(*) FROM wakala_changes c WHERE c.project_id = p.id) nch,
    (SELECT COUNT(*) FROM wakala_files f WHERE f.project_id = p.id AND f.kind = 'audio') naud
    FROM wakala_projects p JOIN users u ON u.id = p.user_id ORDER BY p.id DESC LIMIT 300`);
  const clients = q.get("SELECT COUNT(*) n FROM users WHERE role = 'client' AND kind = 'wakala'").n;
  const rows = list.map(p => [`<a href="/admin/wakala/${p.id}"><b>${h(p.business_name)}</b></a><br><span class="wk-mute">${h(p.uname)} · <span dir="ltr">${h(p.uphone || '')}</span></span>`,
    h(NICHES[p.niche] || '—'), h(STAGES[p.stage] || p.stage), p.nch, `<span class="wk-mute">${h(p.created_at)}</span>`]);
  res.send(layout(req, 'الوكالة', `${CSS}<h1>الوكالة</h1><p class="wk-mute">الكليان اللي تسجلو من <a href="/wakala" target="_blank" rel="noopener">واجهة الوكالة</a> والمشاريع ديالهم.</p>
  <div class="wk-st"><div class="card"><b>${clients}</b>حسابات</div><div class="card"><b>${list.length}</b>مشاريع</div><div class="card"><b>${list.reduce((a, p) => a + p.nch, 0)}</b>طلبات تعديل</div></div>
  <div class="card">${table(['المشروع', 'المجال', 'فين وصل', 'تعديلات', 'تسجل'], rows, 'مازال حتى مشروع.')}</div>`));
});
admin.get('/:id', (req, res, next) => {
  const p = q.get('SELECT p.*, u.name uname, u.phone uphone, u.email uemail FROM wakala_projects p JOIN users u ON u.id = p.user_id WHERE p.id = ?', Number(req.params.id) || 0);
  if (!p) return next();
  const files = q.all('SELECT * FROM wakala_files WHERE project_id = ? ORDER BY id', p.id);
  const changes = q.all('SELECT c.*, f.id fid FROM wakala_changes c LEFT JOIN wakala_files f ON f.id = c.file_id WHERE c.project_id = ? ORDER BY c.id DESC', p.id);
  const qs = json(p.questions, []), ans = json(p.answers, {});
  const aud = files.filter(f => f.kind === 'audio'), ph = files.filter(f => f.kind === 'photo');
  res.send(layout(req, p.business_name, `${CSS}<p><a href="/admin/wakala">← كاع المشاريع</a></p><h1>${h(p.business_name)}</h1>
  <p class="wk-mute">${h(NICHES[p.niche] || '')} · ${h(p.city || '')} · ${h(p.uname)} · <span dir="ltr">${h(p.uphone || '')}</span> ${p.uemail ? '· <span dir="ltr">' + h(p.uemail) + '</span>' : ''}</p>
  <div class="card"><form method="post" action="/admin/wakala/${p.id}/stage" class="form" style="max-width:320px">${csrfInput(req)}
  <label>المرحلة<select name="stage">${Object.entries(STAGES).map(([k, v]) => `<option value="${k}"${p.stage === k ? ' selected' : ''}>${v}</option>`).join('')}</select></label><button class="btn">حفظ</button></form></div>
  ${p.description ? `<div class="card"><h3>الكتبة</h3><p>${h(p.description)}</p></div>` : ''}
  ${aud.length ? `<div class="card"><h3>الأوديو</h3>${aud.map(f => `<audio controls preload="none" src="/wakala/file/${f.id}"></audio>`).join('')}</div>` : ''}
  ${ph.length ? `<div class="card"><h3>التصاور (${ph.length})</h3><div class="wk-th">${ph.map(f => `<a href="/wakala/file/${f.id}" target="_blank" rel="noopener"><img src="/wakala/file/${f.id}" alt="" loading="lazy"></a>`).join('')}</div></div>` : ''}
  ${qs.length ? `<div class="card"><h3>الأسئلة والأجوبة</h3><ol class="wk-ol">${qs.map((x, i) => `<li><span class="wk-mute">${h(x)}</span><br>${h(ans[i] || '—')}</li>`).join('')}</ol></div>` : ''}
  <div class="card"><h3>طلبات التعديل (${changes.length})</h3>${changes.length ? `<ul class="wk-ol">${changes.map(c => `<li><span class="wk-mute">${h(c.created_at)}</span><br>${c.message ? h(c.message) : ''}${c.fid ? `<audio controls preload="none" src="/wakala/file/${c.fid}"></audio>` : ''}</li>`).join('')}</ul>` : '<p class="wk-mute">والو</p>'}</div>`));
});
admin.post('/:id/stage', (req, res) => {
  const id = Number(req.params.id) || 0;
  if (!STAGES[req.body.stage]) return redirectMsg(res, '/admin/wakala/' + id, 'مرحلة ماشي صحيحة', true);
  q.run("UPDATE wakala_projects SET stage = ?, updated_at = datetime('now') WHERE id = ?", req.body.stage, id);
  audit(req.user.id, 'wakala_stage', { id, stage: req.body.stage });
  redirectMsg(res, '/admin/wakala/' + id, 'تبدلات المرحلة');
});

module.exports = { router: r, admin, STAGES };
