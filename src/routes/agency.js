'use strict';
// وكالة التسويق بالذكاء الاصطناعي للمطاعم والمقاهي والفنادق:
// الزبون (role = client) كيعمّر معلومات المحل، كيطلب الخدمات، كيوافق على المنشورات، وكياخد موقع إلكتروني جاهز.
// الإدارة كتسيّر المشاريع، كترفع الصور والفيديوهات، وكتجهز المنشورات بنص من Claude.
const express = require('express');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { q, tx, setting, audit } = require('../db');
const { requireRole } = require('../auth');
const { h, layout, money, date, table, stat, csrfInput, redirectMsg, badge } = require('../ui');
const L = require('../logic');
const S = require('../storage');

const KINDS = { restaurant: 'مطعم', cafe: 'مقهى', hotel: 'فندق أو رياض', bakery: 'مخبزة وحلويات', salon: 'صالون تجميل', shop: 'محل', other: 'نشاط آخر' };
const PSTAT = { requested: ['مطلوب', 'amber'], in_progress: ['قيد الإنجاز', 'blue'], review: ['للمراجعة', 'purple'], done: ['منجز', 'green'], cancelled: ['ملغى', 'gray'] };
const POST_STAT = { draft: ['مسودة', 'gray'], to_approve: ['كيتسنى موافقتك', 'amber'], approved: ['موافق عليه', 'green'], changes: ['خاصو تعديل', 'red'], published: ['منشور', 'blue'] };
const SERVICES = { website: 'موقع', photos: 'صور', videos: 'فيديوهات', editing: 'مونتاج', instagram: 'إنستغرام', ads: 'إعلانات' };

const upload = require('multer')({
  storage: require('multer').diskStorage({ destination: S.UP, filename: (r_, f, cb) => cb(null, `ag-${Date.now()}-${crypto.randomBytes(4).toString('hex')}${(path.extname(f.originalname) || '').toLowerCase().replace(/[^.\w]/g, '').slice(0, 6)}`) }),
  limits: { fileSize: 300 * 1024 * 1024, files: 20 },
  fileFilter: (r_, f, cb) => cb(null, /^(image|video)\//.test(f.mimetype)),
});
const fileUrl = f => `/agency/file/${f.id}/${S.sign('ag' + f.id)}`;
const profileOf = uid => q.get('SELECT * FROM biz_profiles WHERE user_id = ?', uid);
const slugify = s => String(s || '').toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_]+/g, '-').replace(/-+/g, '-').slice(0, 30);
function parseMenu(t) {
  // سطر لكل طبق: الاسم | الثمن | وصف ؛ وسطر يبدا بـ # هو عنوان قسم
  const out = []; let sec = { title: '', items: [] };
  for (const line of String(t || '').split('\n').map(s => s.trim()).filter(Boolean)) {
    if (line.startsWith('#')) { if (sec.items.length || sec.title) out.push(sec); sec = { title: line.replace(/^#+\s*/, ''), items: [] }; continue; }
    const [name, price, desc] = line.split('|').map(s => (s || '').trim());
    sec.items.push({ name, price, desc });
  }
  if (sec.items.length || sec.title) out.push(sec);
  return out;
}
function files(uid, side) { return q.all(`SELECT * FROM agency_files WHERE client_id = ? ${side ? 'AND side = ?' : ''} ORDER BY id DESC`, uid, ...(side ? [side] : [])); }
function gallery(list) {
  return list.length ? `<div class="agal">${list.map(f => f.kind === 'video' ? `<a href="${fileUrl(f)}" target="_blank" rel="noopener"><video src="${fileUrl(f)}" muted playsinline preload="metadata"></video></a>` : `<a href="${fileUrl(f)}" target="_blank" rel="noopener"><img src="${fileUrl(f)}" alt="" loading="lazy"></a>`).join('')}</div>` : '';
}
const AGCSS = `<style>.agal{display:grid;grid-template-columns:repeat(auto-fill,minmax(110px,1fr));gap:8px}.agal img,.agal video{width:100%;aspect-ratio:1;object-fit:cover;border-radius:10px;display:block}
.pkg{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:12px}.pkg .card{margin:0;display:flex;flex-direction:column;gap:6px}.pkg .card .btn{margin-top:auto}
.post{display:grid;grid-template-columns:96px 1fr;gap:12px;align-items:start;border-top:1px solid var(--line,#eee);padding:12px 0}.post img,.post video{width:96px;height:96px;object-fit:cover;border-radius:10px}
@media(max-width:520px){.post{grid-template-columns:72px 1fr}.post img,.post video{width:72px;height:72px}}</style>`;

// ═════════ الملفات (موقّعة) ═════════
const files_ = express.Router();
files_.get('/agency/file/:id/:sig', (req, res) => {
  if (req.params.sig !== S.sign('ag' + req.params.id)) return res.status(403).end();
  const f = q.get('SELECT * FROM agency_files WHERE id = ?', req.params.id);
  if (!f) return res.status(404).end();
  res.setHeader('Cache-Control', 'public, max-age=86400');
  res.sendFile(path.join(S.UP, f.file));
});

// ═════════ الزبون ═════════
const c = express.Router();
c.use(requireRole('client'));

c.get('/', (req, res) => {
  const p = profileOf(req.user.id);
  const projects = q.all('SELECT j.*, k.service FROM agency_projects j LEFT JOIN agency_packages k ON k.id = j.package_id WHERE client_id = ? ORDER BY id DESC', req.user.id);
  const waiting = q.all("SELECT * FROM content_posts WHERE client_id = ? AND status = 'to_approve' ORDER BY day", req.user.id);
  const done = p ? [p.name, p.city, p.phone, p.about, JSON.parse(p.photos_json || '[]').length].filter(Boolean).length : 0;
  res.send(layout(req, 'الرئيسية', AGCSS + `
  <div class="stats">${stat('معلومات المحل', `${Math.round(100 * done / 5)}%`, '<a href="/c/profile">كمّل</a>', 'brand')}${stat('الخدمات', projects.filter(j => !['done', 'cancelled'].includes(j.status)).length, '<a href="/c/services">اطلب خدمة</a>')}${stat('منشورات كتسنى موافقتك', waiting.length, waiting.length ? '<a href="/c/posts">شوف</a>' : '')}
    ${stat('الموقع', p && p.site_status === 'published' ? 'منشور' : 'مسودة', `<a href="/c/site">الموقع</a>`)}</div>
  ${p ? '' : '<div class="card hint">بدا بمعلومات المحل والصور: منها كنصاوبو الموقع والمنشورات والإعلانات. <a class="btn sm" href="/c/profile">عمّر المعلومات</a></div>'}
  <div class="card"><div class="card-h"><h3>خدماتي</h3><a href="/c/services">كل الخدمات</a></div>
  ${table(['الخدمة', 'الثمن', 'الحالة', 'التاريخ'], projects.map(j => [`<a href="/c/projects/${j.id}">${h(j.title)}</a>`, money(j.price), badge(PSTAT, j.status), date(j.created_at, false)]), 'ما طلبتي حتى خدمة باقي.')}</div>`));
});

c.get('/profile', (req, res) => {
  const p = profileOf(req.user.id) || {};
  const photos = files(req.user.id, 'client');
  res.send(layout(req, 'معلومات المحل', AGCSS + `
  <form method="post" action="/c/profile" class="card form">${csrfInput(req)}
  <div class="grid2">
    <label>اسم المحل<input name="name" required value="${h(p.name || req.user.company || '')}"></label>
    <label>النشاط<select name="kind">${Object.entries(KINDS).map(([k, l]) => `<option value="${k}"${p.kind === k ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
    <label>المدينة<input name="city" value="${h(p.city || req.user.city || '')}"></label>
    <label>العنوان<input name="address" value="${h(p.address)}"></label>
    <label>الهاتف<input name="phone" dir="ltr" value="${h(p.phone || req.user.phone || '')}"></label>
    <label>واتساب للحجز والطلبات<input name="whatsapp" dir="ltr" value="${h(p.whatsapp || '')}" placeholder="2126…"></label>
    <label>إنستغرام<input name="instagram" dir="ltr" value="${h(p.instagram || '')}" placeholder="@…"></label>
    <label>رابط Google Maps<input name="maps_url" dir="ltr" value="${h(p.maps_url || '')}"></label>
  </div>
  <label>أوقات العمل<textarea name="hours" rows="2" placeholder="كل يوم من 9 صباحاً حتى 11 ليلاً">${h(p.hours || '')}</textarea></label>
  <label>تعريف بالمحل <small>(شنو كيميزكم، الأجواء، القصة)</small><textarea name="about" rows="3">${h(p.about || '')}</textarea></label>
  <label>القائمة أو الخدمات <small>(سطر لكل طبق: الاسم | الثمن | وصف قصير. وسطر كيبدا بـ # هو عنوان قسم)</small><textarea name="menu" rows="6" placeholder="# المشروبات&#10;قهوة سوداء | 12 | &#10;عصير البرتقال | 18 | طازج">${h(p.menu || '')}</textarea></label>
  <button class="btn">حفظ</button></form>
  <div class="card"><h3>صور المحل والأطباق</h3>
    <p class="muted">صور حقيقية من الهاتف كافية: منها كنصاوبو صور احترافية وفيديوهات.</p>${gallery(photos)}
    <form method="post" action="/c/upload?_csrf=${h(req.csrf)}" enctype="multipart/form-data" class="upload"><input type="file" name="files" accept="image/*,video/*" multiple required><button class="btn sm">رفع</button></form></div>`));
});
c.post('/profile', (req, res) => {
  const b = req.body, ex = profileOf(req.user.id);
  const v = k => String(b[k] || '').trim().slice(0, k === 'menu' ? 6000 : k === 'about' ? 2000 : 300);
  if (!v('name')) return redirectMsg(res, '/c/profile', 'اسم المحل مطلوب', true);
  if (ex) q.run("UPDATE biz_profiles SET kind = ?, name = ?, city = ?, address = ?, phone = ?, whatsapp = ?, instagram = ?, maps_url = ?, hours = ?, about = ?, menu = ?, updated_at = datetime('now') WHERE user_id = ?",
    KINDS[b.kind] ? b.kind : 'other', v('name'), v('city'), v('address'), v('phone'), v('whatsapp'), v('instagram'), /^https:\/\//.test(v('maps_url')) ? v('maps_url') : '', v('hours'), v('about'), v('menu'), req.user.id);
  else {
    let slug = slugify(v('name')) || `${KINDS[b.kind] ? b.kind : 'biz'}-${req.user.id}`;
    if (q.get('SELECT 1 FROM biz_profiles WHERE slug = ?', slug)) slug += '-' + crypto.randomBytes(2).toString('hex');
    q.run('INSERT INTO biz_profiles(user_id, kind, name, slug, city, address, phone, whatsapp, instagram, maps_url, hours, about, menu) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)',
      req.user.id, KINDS[b.kind] ? b.kind : 'other', v('name'), slug, v('city'), v('address'), v('phone'), v('whatsapp'), v('instagram'), /^https:\/\//.test(v('maps_url')) ? v('maps_url') : '', v('hours'), v('about'), v('menu'));
  }
  redirectMsg(res, '/c/profile', 'تم الحفظ');
});
c.post('/upload', upload.array('files', 20), (req, res) => {
  for (const f of req.files || []) q.run("INSERT INTO agency_files(client_id, kind, file, original_name, side) VALUES (?,?,?,?, 'client')", req.user.id, f.mimetype.startsWith('video') ? 'video' : 'image', f.filename, String(f.originalname).slice(0, 120));
  if ((req.files || []).length) L.notifyRole('admin', 'زبون الوكالة رفع صوراً', `${req.user.name} · ${(req.files || []).length}`, `/admin/clients/${req.user.id}`);
  redirectMsg(res, req.get('referer') && req.get('referer').includes('/c/projects/') ? new URL(req.get('referer')).pathname : '/c/profile', `تم رفع ${(req.files || []).length} ملف`);
});

c.get('/services', (req, res) => {
  const pk = q.all('SELECT * FROM agency_packages WHERE active = 1 ORDER BY sort, id');
  res.send(layout(req, 'الخدمات', AGCSS + `<div class="pkg">${pk.map(k => `<form method="post" action="/c/services/${k.id}" class="card form">${csrfInput(req)}
    <b>${h(k.name)}</b><small class="muted">${h(k.description || '')}</small><b>${money(k.price)}${k.period === 'month' ? ' في الشهر' : ''}</b>
    <textarea name="brief" rows="2" placeholder="ملاحظة (اختياري): شنو بغيتي بالضبط؟"></textarea><button class="btn sm">اطلب</button></form>`).join('')}</div>
    <p class="muted">من بعد الطلب كنتصلو بيك باش نأكدو التفاصيل والأداء. ما كيتخلص والو قبل التأكيد.</p>`));
});
c.post('/services/:id', (req, res) => {
  const k = q.get('SELECT * FROM agency_packages WHERE id = ? AND active = 1', req.params.id);
  if (!k) return res.status(404).end();
  const id = Number(q.run('INSERT INTO agency_projects(client_id, package_id, title, brief, price) VALUES (?,?,?,?,?)', req.user.id, k.id, k.name, String(req.body.brief || '').slice(0, 2000), k.price).lastInsertRowid);
  L.notifyRole('admin', 'طلب جديد للوكالة', `${req.user.name} · ${k.name}`, `/admin/clients/projects/${id}`);
  audit(req.user.id, 'agency_request', { project: id });
  redirectMsg(res, `/c/projects/${id}`, 'توصلنا بالطلب ديالك، غادي نتصلو بيك');
});
c.get('/projects/:id', (req, res) => {
  const j = q.get('SELECT * FROM agency_projects WHERE id = ? AND client_id = ?', req.params.id, req.user.id);
  if (!j) return res.status(404).end();
  const fl = q.all("SELECT * FROM agency_files WHERE project_id = ? AND side = 'agency' ORDER BY id DESC", j.id);
  res.send(layout(req, j.title, AGCSS + `<div class="card"><div class="kv"><div><small>الحالة</small>${badge(PSTAT, j.status)}</div><div><small>الثمن</small><b>${money(j.price)}</b></div><div><small>الأداء</small>${j.paid ? '<span class="badge b-green">مخلّص</span>' : '<span class="badge b-amber">باقي</span>'}</div></div>
    ${j.brief ? `<p>${h(j.brief)}</p>` : ''}</div>
    <div class="card"><h3>الملفات الجاهزة</h3>${gallery(fl) || '<p class="muted">باقي ما تزاد والو.</p>'}${fl.length ? '<p class="muted">اضغط على الصورة أو الفيديو باش تحلو وتحمّلو.</p>' : ''}</div>`));
});

c.get('/posts', (req, res) => {
  const rows = q.all('SELECT p.*, f.id fid, f.kind fkind FROM content_posts p LEFT JOIN agency_files f ON f.id = p.file_id WHERE p.client_id = ? ORDER BY p.day DESC LIMIT 100', req.user.id);
  res.send(layout(req, 'المنشورات', AGCSS + `<div class="card">${rows.length ? rows.map(p => `<div class="post">${p.fid ? (p.fkind === 'video' ? `<video src="${fileUrl({ id: p.fid })}" muted playsinline preload="metadata"></video>` : `<img src="${fileUrl({ id: p.fid })}" alt="">`) : '<span></span>'}
    <div><small class="muted">${h(p.day)} · ${h(p.platform)}</small> ${badge(POST_STAT, p.status)}<p style="white-space:pre-wrap">${h(p.caption || '')}</p>
    ${p.status === 'to_approve' ? `<form method="post" action="/c/posts/${p.id}" class="row-btns">${csrfInput(req)}<button class="btn sm" name="op" value="approve">موافق</button><input name="note" placeholder="شنو نبدلو؟"><button class="btn sm ghost" name="op" value="changes">طلب تعديل</button></form>` : ''}</div></div>`).join('') : '<p class="muted">ملي نجهزو المنشورات ديال الشهر كيبانو هنا باش توافق عليهم قبل النشر.</p>'}</div>`));
});
c.post('/posts/:id', (req, res) => {
  const p = q.get("SELECT * FROM content_posts WHERE id = ? AND client_id = ? AND status = 'to_approve'", req.params.id, req.user.id);
  if (!p) return res.status(404).end();
  const ok = req.body.op === 'approve';
  q.run('UPDATE content_posts SET status = ?, client_note = ? WHERE id = ?', ok ? 'approved' : 'changes', ok ? null : String(req.body.note || '').slice(0, 500), p.id);
  L.notifyRole('admin', ok ? 'الزبون وافق على منشور' : 'الزبون طلب تعديل منشور', `${req.user.name} · ${p.day}`, `/admin/clients/${req.user.id}`);
  redirectMsg(res, '/c/posts', ok ? 'وافقتي على المنشور' : 'توصلنا بالملاحظة');
});

// الموقع الإلكتروني
c.get('/site', (req, res) => {
  const p = profileOf(req.user.id);
  if (!p) return redirectMsg(res, '/c/profile', 'عمّر معلومات المحل أولاً');
  const base = S.publicBase(req), link = `${base}/w/${p.slug}`;
  res.send(layout(req, 'الموقع', `<div class="card"><p>موقع بصفحة واحدة: الصور، ${p.kind === 'hotel' ? 'الغرف والخدمات' : 'القائمة'}، أوقات العمل، الخريطة، وزر واتساب للحجز والطلب.</p>
    <div class="copyrow"><input readonly value="${h(link)}" dir="ltr"><a class="btn sm" href="/w/${h(p.slug)}?preview=1" target="_blank" rel="noopener">معاينة</a></div>
    <form method="post" action="/c/site" class="row-btns">${csrfInput(req)}
      <button class="btn sm ghost" name="op" value="write"${require('../ai').textEnabled() ? '' : ' disabled'}>كتب النص بـ Claude</button>
      <button class="btn sm" name="op" value="${p.site_status === 'published' ? 'hide' : 'publish'}">${p.site_status === 'published' ? 'إيقاف الموقع' : 'نشر الموقع'}</button></form>
    ${require('../ai').textEnabled() ? '' : '<p class="muted">كتابة النص بـ Claude متوقفة حتى يتزاد مفتاح Anthropic. الموقع كيخدم بالمعلومات اللي كتبتي.</p>'}
    <p class="muted">${p.site_views} زيارة</p></div>`));
});
c.post('/site', async (req, res) => {
  const p = profileOf(req.user.id);
  if (!p) return res.redirect('/c/profile');
  if (req.body.op === 'publish' || req.body.op === 'hide') { q.run('UPDATE biz_profiles SET site_status = ? WHERE user_id = ?', req.body.op === 'publish' ? 'published' : 'draft', req.user.id); return redirectMsg(res, '/c/site', req.body.op === 'publish' ? 'الموقع منشور' : 'الموقع متوقف'); }
  try { await writeSite(p); redirectMsg(res, '/c/site', 'كتبنا النص، شوف المعاينة'); } catch (e) { redirectMsg(res, '/c/site', e.message, true); }
});
async function writeSite(p) {
  const AI = require('../ai');
  if (!AI.textEnabled()) throw new Error('Claude متوقف حتى يتزاد المفتاح');
  const j = await AI.askJson(`اكتب نص موقع بصفحة واحدة لـ ${KINDS[p.kind] || 'محل'} في المغرب، بالعربية البسيطة.
الاسم: ${p.name}\nالمدينة: ${p.city || ''}\nالتعريف من صاحب المحل: ${p.about || ''}\nالقائمة أو الخدمات: ${String(p.menu || '').slice(0, 1500)}
أرجع JSON: {"headline": "عنوان قصير جذاب", "tagline": "سطر واحد", "about": "فقرة من 2 إلى 3 جمل", "highlights": ["3 أو 4 نقط قوة قصيرة من المعلومات فقط"], "cta": "نص زر الحجز أو الطلب"}`, 1500,
  'أنت كاتب نصوص لمواقع المطاعم والمقاهي والفنادق. لا تخترع آراء زبائن ولا جوائز ولا أرقام ولا خدمات لم يذكرها صاحب المحل. أجب بكائن JSON واحد فقط.');
  q.run("UPDATE biz_profiles SET site_json = ?, updated_at = datetime('now') WHERE user_id = ?", JSON.stringify(j), p.user_id);
}

// ═════════ الموقع العمومي ═════════
const pub = express.Router();
pub.get('/w/:slug', (req, res) => {
  const p = q.get('SELECT * FROM biz_profiles WHERE slug = ?', String(req.params.slug).toLowerCase());
  const owner = p && q.get('SELECT * FROM users WHERE id = ?', p.user_id);
  const isOwner = req.user && (req.user.id === (p && p.user_id) || req.user.role === 'admin');
  if (!p || (p.site_status !== 'published' && !(req.query.preview && isOwner))) return res.status(404).send('<!doctype html><meta charset="utf-8"><p style="font-family:sans-serif;text-align:center;margin-top:20vh">الموقع غير متاح</p>');
  if (!req.query.preview) q.run('UPDATE biz_profiles SET site_views = site_views + 1 WHERE user_id = ?', p.user_id);
  const s = JSON.parse(p.site_json || '{}');
  const ph = files(p.user_id).filter(f => f.kind === 'image');
  const hero = ph.find(f => f.side === 'agency') || ph[0];
  const menu = parseMenu(p.menu);
  const wa = String(p.whatsapp || '').replace(/\D/g, '');
  const ctaTxt = s.cta || (p.kind === 'hotel' ? 'احجز عبر واتساب' : 'اطلب أو احجز عبر واتساب');
  res.setHeader('Cache-Control', 'no-store');
  res.send(`<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${h(p.name)}${p.city ? ' · ' + h(p.city) : ''}</title><meta name="description" content="${h(s.tagline || p.about || '')}">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Tajawal:wght@400;700;800&display=swap">
<style>*{box-sizing:border-box}body{margin:0;font-family:'Tajawal',system-ui,sans-serif;color:#1d1b18;background:#fbf8f3;line-height:1.7}a{color:inherit}
.hero{position:relative;min-height:64vh;display:flex;align-items:flex-end;color:#fff;background:#2a241c center/cover no-repeat}.hero:after{content:'';position:absolute;inset:0;background:linear-gradient(transparent 20%,rgba(0,0,0,.72))}
.hero .in{position:relative;z-index:1;padding:28px 20px 34px;max-width:980px;margin:0 auto;width:100%}.hero h1{font-size:clamp(2rem,6vw,3.4rem);margin:0;line-height:1.15}.hero p{margin:8px 0 18px;font-size:1.1rem;opacity:.92}
.btn{display:inline-block;background:#c58a3b;color:#fff;text-decoration:none;font-weight:800;padding:13px 22px;border-radius:12px}.btn.o{background:rgba(255,255,255,.14);margin-inline-start:8px}
section{max-width:980px;margin:0 auto;padding:34px 20px}h2{font-size:1.6rem;margin:0 0 14px}.hl{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px}.hl div{background:#fff;border-radius:14px;padding:14px 16px;box-shadow:0 3px 14px rgba(0,0,0,.05);font-weight:700}
.menu h3{margin:18px 0 6px;color:#9b6a2c}.mi{display:flex;justify-content:space-between;gap:12px;border-bottom:1px dashed #e4dccf;padding:9px 0}.mi small{display:block;color:#7c7366;font-weight:400}.mi b{white-space:nowrap}
.gal{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px}@media(min-width:760px){.gal{grid-template-columns:repeat(4,1fr)}}.gal img{width:100%;aspect-ratio:1;object-fit:cover;border-radius:12px;display:block}
.info{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px}.info div{background:#fff;border-radius:14px;padding:16px}.info small{color:#7c7366;display:block}
.fab{position:fixed;bottom:16px;inset-inline-start:16px;z-index:5;box-shadow:0 8px 24px rgba(0,0,0,.25)}footer{text-align:center;color:#8a8173;padding:26px;font-size:.85rem}</style></head><body>
<header class="hero" style="${hero ? `background-image:url('${h(fileUrl(hero))}')` : ''}"><div class="in"><small>${h(KINDS[p.kind] || '')}${p.city ? ' · ' + h(p.city) : ''}</small><h1>${h(s.headline || p.name)}</h1><p>${h(s.tagline || '')}</p>
${wa ? `<a class="btn" href="https://wa.me/${h(wa)}">${h(ctaTxt)}</a>` : ''}${p.maps_url ? `<a class="btn o" href="${h(p.maps_url)}" target="_blank" rel="noopener">الموقع على الخريطة</a>` : ''}</div></header>
${s.about || p.about ? `<section><h2>${h(p.name)}</h2><p>${h(s.about || p.about)}</p>${(s.highlights || []).length ? `<div class="hl">${s.highlights.slice(0, 4).map(x => `<div>${h(x)}</div>`).join('')}</div>` : ''}</section>` : ''}
${menu.length ? `<section class="menu"><h2>${p.kind === 'hotel' ? 'الغرف والخدمات' : 'القائمة'}</h2>${menu.map(sc => `${sc.title ? `<h3>${h(sc.title)}</h3>` : ''}${sc.items.map(i => `<div class="mi"><span>${h(i.name)}${i.desc ? `<small>${h(i.desc)}</small>` : ''}</span>${i.price ? `<b>${h(i.price)} ${/\d$/.test(i.price) ? 'درهم' : ''}</b>` : ''}</div>`).join('')}`).join('')}</section>` : ''}
${ph.length > 1 ? `<section><h2>صور</h2><div class="gal">${ph.slice(0, 12).map(f => `<img src="${h(fileUrl(f))}" alt="" loading="lazy">`).join('')}</div></section>` : ''}
<section><div class="info">${p.hours ? `<div><small>أوقات العمل</small>${h(p.hours)}</div>` : ''}${p.address ? `<div><small>العنوان</small>${h(p.address)}${p.city ? '، ' + h(p.city) : ''}</div>` : ''}
${p.phone ? `<div><small>الهاتف</small><a dir="ltr" href="tel:${h(p.phone)}">${h(p.phone)}</a></div>` : ''}${p.instagram ? `<div><small>إنستغرام</small><a dir="ltr" href="https://instagram.com/${h(String(p.instagram).replace(/^@/, ''))}" target="_blank" rel="noopener">${h(p.instagram)}</a></div>` : ''}</div></section>
${wa ? `<a class="btn fab" href="https://wa.me/${h(wa)}">واتساب</a>` : ''}
<footer>${h(p.name)}</footer></body></html>`);
});

// ═════════ الإدارة ═════════
const a = express.Router();
a.use(requireRole('admin'));
a.get('/', (req, res) => {
  const rows = q.all(`SELECT u.*, b.name bname, b.kind bkind, b.slug, b.site_status, (SELECT COUNT(*) FROM agency_projects j WHERE j.client_id = u.id AND j.status NOT IN ('done','cancelled')) open
    FROM users u LEFT JOIN biz_profiles b ON b.user_id = u.id WHERE u.role = 'client' ORDER BY u.id DESC`);
  const projects = q.all("SELECT j.*, u.name uname FROM agency_projects j JOIN users u ON u.id = j.client_id WHERE j.status NOT IN ('done','cancelled') ORDER BY j.id DESC LIMIT 100");
  const pk = q.all('SELECT * FROM agency_packages ORDER BY sort, id');
  const income = q.get('SELECT COALESCE(SUM(price),0) s FROM agency_projects WHERE paid = 1').s;
  res.send(layout(req, 'الوكالة', `
  <div class="stats">${stat('الزبناء', rows.length, '', 'brand')}${stat('مشاريع مفتوحة', projects.length)}${stat('المدخول المخلّص', money(income))}</div>
  <div class="card hint">زبون جديد كيتسجل من <a href="/register?role=client">صفحة التسجيل (محل أو مطعم)</a>، ولا كتزيدو من «الحسابات» بدور «زبون الوكالة».</div>
  <div class="card"><h3>المشاريع المفتوحة</h3>${table(['المشروع', 'الزبون', 'الثمن', 'الحالة', ''], projects.map(j => [h(j.title), `<a href="/admin/clients/${j.client_id}">${h(j.uname)}</a>`, money(j.price), badge(PSTAT, j.status), `<a href="/admin/clients/projects/${j.id}">فتح</a>`]), 'ما كاين حتى مشروع مفتوح.')}</div>
  <div class="card"><h3>الزبناء</h3>${table(['الزبون', 'المحل', 'الموقع', 'مفتوح'], rows.map(u => [`<a href="/admin/clients/${u.id}">${h(u.name)}</a><br><small dir="ltr">${h(u.phone || '')}</small>`, `${h(u.bname || '—')}<br><small>${h(KINDS[u.bkind] || '')}</small>`, u.slug ? `<a href="/w/${h(u.slug)}?preview=1" target="_blank" rel="noopener">${u.site_status === 'published' ? 'منشور' : 'معاينة'}</a>` : '—', u.open]), 'ما كاين حتى زبون باقي.')}</div>
  <form method="post" action="/admin/clients/packages" class="card">${csrfInput(req)}<h3>الخدمات والأثمنة</h3>
  ${table(['الخدمة', 'الوصف', 'الثمن', 'الدورية', 'مفعّلة'], pk.map(k => [`<input name="name_${k.id}" value="${h(k.name)}">`, `<input name="desc_${k.id}" value="${h(k.description || '')}">`, `<input type="number" name="price_${k.id}" value="${k.price}" class="w80" min="0">`,
    `<select name="period_${k.id}"><option value="month"${k.period === 'month' ? ' selected' : ''}>شهري</option><option value="once"${k.period === 'once' ? ' selected' : ''}>مرة وحدة</option></select>`, `<input type="checkbox" name="on_${k.id}" value="1"${k.active ? ' checked' : ''}>`]))}
  <div class="actions"><button class="btn">حفظ</button></div></form>`));
});
a.post('/packages', (req, res) => {
  const b = req.body;
  tx(() => { for (const k of q.all('SELECT * FROM agency_packages')) q.run('UPDATE agency_packages SET name = ?, description = ?, price = ?, period = ?, active = ? WHERE id = ?', String(b[`name_${k.id}`] || k.name).slice(0, 80), String(b[`desc_${k.id}`] || '').slice(0, 300), Math.max(0, Number(b[`price_${k.id}`]) || 0), b[`period_${k.id}`] === 'once' ? 'once' : 'month', b[`on_${k.id}`] ? 1 : 0, k.id); });
  redirectMsg(res, '/admin/clients', 'تم الحفظ');
});
a.get('/projects/:id', (req, res) => {
  const j = q.get('SELECT j.*, u.name uname FROM agency_projects j JOIN users u ON u.id = j.client_id WHERE j.id = ?', req.params.id);
  if (!j) return res.status(404).end();
  const fl = q.all("SELECT * FROM agency_files WHERE project_id = ? ORDER BY id DESC", j.id);
  res.send(layout(req, j.title, AGCSS + `<div class="card"><p><a href="/admin/clients/${j.client_id}">${h(j.uname)}</a></p>${j.brief ? `<p>${h(j.brief)}</p>` : ''}
  <form method="post" action="/admin/clients/projects/${j.id}" class="form">${csrfInput(req)}<div class="grid2">
    <label>الحالة<select name="status">${Object.entries(PSTAT).map(([k, [l]]) => `<option value="${k}"${j.status === k ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
    <label>الثمن<input type="number" name="price" value="${j.price}" min="0"></label></div>
    <label class="check"><input type="checkbox" name="paid" value="1"${j.paid ? ' checked' : ''}> الزبون خلّص</label><button class="btn">حفظ</button></form></div>
  <div class="card"><h3>الملفات الجاهزة للزبون</h3>${gallery(fl)}
  <form method="post" action="/admin/clients/projects/${j.id}/upload?_csrf=${h(req.csrf)}" enctype="multipart/form-data" class="upload"><input type="file" name="files" accept="image/*,video/*" multiple required><button class="btn sm">رفع</button></form>
  <p class="muted">الصور والفيديوهات اللي كتجهزهم (بالذكاء الاصطناعي ولا بالمونتاج) كترفعهم هنا، والزبون كيشوفهم فصفحة المشروع.</p></div>`));
});
a.post('/projects/:id', (req, res) => {
  const j = q.get('SELECT * FROM agency_projects WHERE id = ?', req.params.id); if (!j) return res.status(404).end();
  const st = PSTAT[req.body.status] ? req.body.status : j.status;
  q.run("UPDATE agency_projects SET status = ?, price = ?, paid = ?, updated_at = datetime('now') WHERE id = ?", st, Math.max(0, Number(req.body.price) || 0), req.body.paid ? 1 : 0, j.id);
  if (st !== j.status) L.notify(j.client_id, `${j.title}: ${PSTAT[st][0]}`, '', `/c/projects/${j.id}`);
  redirectMsg(res, `/admin/clients/projects/${j.id}`, 'تم الحفظ');
});
a.post('/projects/:id/upload', upload.array('files', 20), (req, res) => {
  const j = q.get('SELECT * FROM agency_projects WHERE id = ?', req.params.id); if (!j) return res.status(404).end();
  for (const f of req.files || []) q.run("INSERT INTO agency_files(project_id, client_id, kind, file, original_name, side) VALUES (?,?,?,?,?, 'agency')", j.id, j.client_id, f.mimetype.startsWith('video') ? 'video' : 'image', f.filename, String(f.originalname).slice(0, 120));
  if ((req.files || []).length) L.notify(j.client_id, 'ملفات جديدة جاهزة', j.title, `/c/projects/${j.id}`);
  redirectMsg(res, `/admin/clients/projects/${j.id}`, `تم رفع ${(req.files || []).length} ملف`);
});
a.get('/:id', (req, res) => {
  const u = q.get("SELECT * FROM users WHERE id = ? AND role = 'client'", req.params.id);
  if (!u) return res.status(404).end();
  const p = profileOf(u.id) || {};
  const fl = files(u.id);
  const posts = q.all('SELECT * FROM content_posts WHERE client_id = ? ORDER BY day DESC LIMIT 60', u.id);
  const projects = q.all('SELECT * FROM agency_projects WHERE client_id = ? ORDER BY id DESC', u.id);
  res.send(layout(req, p.name || u.name, AGCSS + `
  <div class="card"><div class="kv"><div><small>الزبون</small><b>${h(u.name)}</b></div><div><small>الهاتف</small><a dir="ltr" href="tel:${h(u.phone || '')}">${h(u.phone || '')}</a></div><div><small>النشاط</small>${h(KINDS[p.kind] || '—')}</div><div><small>المدينة</small>${h(p.city || '')}</div></div>
    ${p.slug ? `<p><a href="/w/${h(p.slug)}?preview=1" target="_blank" rel="noopener">معاينة الموقع</a> · ${p.site_status === 'published' ? 'منشور' : 'مسودة'}</p>` : '<p class="muted">الزبون ما عمّرش معلومات المحل باقي.</p>'}
    ${p.slug ? `<form method="post" action="/admin/clients/${u.id}/site" class="row-btns">${csrfInput(req)}<button class="btn sm ghost"${require('../ai').textEnabled() ? '' : ' disabled'}>كتب نص الموقع بـ Claude</button></form>` : ''}</div>
  <div class="card"><h3>المشاريع</h3>${table(['المشروع', 'الثمن', 'الحالة'], projects.map(j => [`<a href="/admin/clients/projects/${j.id}">${h(j.title)}</a>`, money(j.price), badge(PSTAT, j.status)]), 'ما كاين حتى مشروع.')}</div>
  <div class="card"><h3>الصور والفيديوهات</h3>${gallery(fl) || '<p class="muted">ما كاين والو.</p>'}</div>
  <form method="post" action="/admin/clients/${u.id}/posts" class="card form">${csrfInput(req)}<h3>منشور جديد</h3>
    <div class="grid2"><label>النهار<input type="date" name="day" required value="${new Date().toISOString().slice(0, 10)}"></label>
    <label>المنصة<select name="platform"><option value="instagram">Instagram</option><option value="tiktok">TikTok</option><option value="facebook">Facebook</option></select></label>
    <label>الصورة أو الفيديو<select name="file_id"><option value="">بلا</option>${fl.map(f => `<option value="${f.id}">${f.kind === 'video' ? 'فيديو' : 'صورة'} #${f.id} · ${h(f.original_name || '')}</option>`).join('')}</select></label></div>
    <label>النص <small>(خليه خاوي وClaude يكتبو)</small><textarea name="caption" rows="3"></textarea></label>
    <label>الفكرة <small>(لـ Claude)</small><input name="idea" placeholder="مثلاً: طبق الأسبوع، عرض الفطور، أجواء العشية"></label>
    <button class="btn">زيد وصيفط للزبون يوافق</button></form>
  <div class="card"><h3>المنشورات</h3>${posts.length ? posts.map(x => `<div class="post"><span></span><div><small class="muted">${h(x.day)} · ${h(x.platform)}</small> ${badge(POST_STAT, x.status)}<p style="white-space:pre-wrap">${h(x.caption || '')}</p>${x.client_note ? `<p class="err">${h(x.client_note)}</p>` : ''}
    <form method="post" action="/admin/clients/posts/${x.id}" class="row-btns">${csrfInput(req)}${x.status === 'approved' ? '<button class="btn sm" name="op" value="published">تنشر</button>' : ''}<button class="btn sm ghost" name="op" value="delete">حذف</button></form></div></div>`).join('') : '<p class="muted">ما كاين حتى منشور.</p>'}</div>`));
});
a.post('/:id/site', async (req, res) => {
  const p = profileOf(Number(req.params.id));
  if (!p) return res.status(404).end();
  try { await writeSite(p); redirectMsg(res, `/admin/clients/${p.user_id}`, 'تكتب نص الموقع'); } catch (e) { redirectMsg(res, `/admin/clients/${p.user_id}`, e.message, true); }
});
a.post('/:id/posts', async (req, res) => {
  const u = q.get("SELECT * FROM users WHERE id = ? AND role = 'client'", req.params.id); if (!u) return res.status(404).end();
  let caption = String(req.body.caption || '').trim();
  if (!caption) {
    const AI = require('../ai'), p = profileOf(u.id) || {};
    if (!AI.textEnabled()) return redirectMsg(res, `/admin/clients/${u.id}`, 'كتب النص، ولا زيد مفتاح Anthropic باش يكتبو Claude', true);
    try {
      const j = await AI.askJson(`اكتب نص منشور ${req.body.platform || 'instagram'} لـ ${KINDS[p.kind] || 'محل'} اسمه ${p.name || u.name} في ${p.city || 'المغرب'}. الفكرة: ${String(req.body.idea || '').slice(0, 300)}. التعريف: ${String(p.about || '').slice(0, 600)}.
أرجع JSON: {"caption": "نص المنشور بالدارجة المغربية الخفيفة، 2 إلى 4 أسطر، مع دعوة للحجز أو الزيارة، و5 هاشتاغات في الأخير"}`, 800, 'أنت مسؤول محتوى لمطاعم ومقاهي وفنادق في المغرب. لا تخترع أثمنة ولا عروض ولا آراء. أجب بكائن JSON واحد فقط.');
      caption = String(j.caption || '').slice(0, 2200);
    } catch (e) { return redirectMsg(res, `/admin/clients/${u.id}`, e.message, true); }
  }
  const fid = q.get('SELECT id FROM agency_files WHERE id = ? AND client_id = ?', Number(req.body.file_id) || 0, u.id);
  q.run("INSERT INTO content_posts(client_id, day, platform, caption, file_id, status) VALUES (?,?,?,?,?, 'to_approve')", u.id, String(req.body.day || '').slice(0, 10), String(req.body.platform || 'instagram').slice(0, 20), caption, fid ? fid.id : null);
  L.notify(u.id, 'منشور جديد كيتسنى موافقتك', String(req.body.day || ''), '/c/posts');
  redirectMsg(res, `/admin/clients/${u.id}`, 'تزاد المنشور وتصيفط للزبون');
});
a.post('/posts/:id', (req, res) => {
  const x = q.get('SELECT * FROM content_posts WHERE id = ?', req.params.id); if (!x) return res.status(404).end();
  if (req.body.op === 'delete') q.run('DELETE FROM content_posts WHERE id = ?', x.id);
  if (req.body.op === 'published') q.run("UPDATE content_posts SET status = 'published' WHERE id = ?", x.id);
  redirectMsg(res, `/admin/clients/${x.client_id}`, 'تم');
});

module.exports = { files: files_, client: c, pub, admin: a, KINDS };
