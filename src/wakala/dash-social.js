'use strict';
// الجزء 8: الكليان كيربط حساب Instagram ديالو (حساب احترافي مربوط بصفحة فيسبوك)،
// والمساعد ولا هو كيوجد منشور (صورة أو فيديو + النص). المنشور كيبقى «مسودة»
// وما كيتنشرش حتى يضغط الكليان «تأكيد النشر» بيدو.
// كيخدم غير ملي تزيد الإدارة META_APP_ID و META_APP_SECRET فـ Render، وتطبيق Meta فيه
// الصلاحيات instagram_basic و instagram_content_publish (بعد مراجعة Meta).
const express = require('express');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { db, q, audit } = require('../db');
const { h } = require('../ui');
const C = require('./dash-core');
const ADS = require('../ads');

db.exec(`CREATE TABLE IF NOT EXISTS wakala_ig_posts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL REFERENCES wakala_projects(id) ON DELETE CASCADE,
  kind TEXT NOT NULL, file TEXT NOT NULL, caption TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'draft', ext TEXT, error TEXT, by_user INTEGER, by_agent INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT
);
CREATE INDEX IF NOT EXISTS wakala_ig_posts_p ON wakala_ig_posts(project_id, id);`);

const env = k => (process.env[k] || '').trim();
const base = req => (env('PUBLIC_URL') || `${req.protocol}://${req.get('host')}`).replace(/\/$/, '');
const cbUrl = req => `${base(req)}/wakala/dash/ig/callback`;
const sk = () => crypto.createHash('sha256').update(env('TOKEN_SECRET') || 'wk-ig').digest();
const stateFor = (uid, pid) => { const raw = `${uid}.${pid}.ig.${Math.floor(Date.now() / 1000)}`; return raw + '.' + crypto.createHmac('sha256', sk()).update(raw).digest('hex').slice(0, 20); };
function checkState(s, uid) {
  const [u, p, f, t, sig] = String(s || '').split('.');
  const raw = `${u}.${p}.${f}.${t}`;
  if (sig !== crypto.createHmac('sha256', sk()).update(raw).digest('hex').slice(0, 20)) return 0;
  if (Number(u) !== uid || f !== 'ig' || Date.now() / 1000 - Number(t) > 900) return 0;
  return Number(p);
}
const acct = pid => q.get("SELECT * FROM wakala_ad_accounts WHERE project_id = ? AND platform = 'instagram'", pid);
const G = (m, p, params, token) => ADS.graph(m, p, params, token);
const SCOPES = 'instagram_basic,instagram_content_publish,pages_show_list,pages_read_engagement,business_management';
const STATUS = { draft: ['مسودة بانتظار تأكيدك', 'warn'], publishing: ['جارٍ النشر…', 'mute'], published: ['منشور', 'ok'], failed: ['تعذّر النشر', 'bad'] };
const CAP_MAX = 2200;

// الصور والفيديوهات اللي يقدر ينشر: صور الموقع (JPEG) + الفيديوهات المصنوعة بالذكاء الاصطناعي
function mediaChoices(c) { return require('./dash-montage').mediaChoices(c); }
function fileOk(c, kind, file) {
  const f = path.basename(String(file || ''));
  if (!c.st || !f) return '';
  if (kind === 'image' && !/\.jpg$/.test(f)) return '';
  if (kind === 'video' && !/\.mp4$/.test(f)) return '';
  return fs.existsSync(path.join(C.IMG, path.basename(c.st.slug), f)) ? f : '';
}
const mediaUrl = (c, kind, file) => `/wakala/s/${c.st.slug}/${kind === 'image' ? 'img' : 'm'}/${encodeURIComponent(file)}`;

// المساعد كيستعمل هادي: كيوجد مسودة فقط، ما كينشرش
function createDraft(c, { kind, file, caption }, uid, byAgent) {
  const k = kind === 'video' ? 'video' : 'image';
  let f = fileOk(c, k, file);
  if (!f && k === 'image' && file) f = fileOk(c, 'image', String(file).replace(/\.(jpg|webp)$/, '') + '.jpg');
  if (!f) throw new Error(k === 'video' ? 'الفيديو غير موجود (mp4 من قسم الفيديوهات)' : 'الصورة غير موجودة أو ليست JPEG، استعمل list_photos');
  const cap = C.clip(caption, CAP_MAX);
  const r = q.run('INSERT INTO wakala_ig_posts(project_id, kind, file, caption, by_user, by_agent) VALUES (?,?,?,?,?,?)', c.p.id, k, f, cap, uid || null, byAgent ? 1 : 0);
  return Number(r.lastInsertRowid);
}

async function waitContainer(id, token) {
  for (let i = 0; i < 40; i++) {
    const v = await G('GET', id, { fields: 'status_code' }, token).catch(() => null);
    const s = v && v.status_code;
    if (s === 'FINISHED') return;
    if (s === 'ERROR' || s === 'EXPIRED') throw new Error('رفض Instagram الفيديو');
    await new Promise(r => setTimeout(r, 6000));
  }
  throw new Error('تأخر Instagram في معالجة الفيديو');
}
async function publish(req, c, post, uid) {
  const a = acct(c.p.id);
  if (!a || !a.account_id) throw new Error('اربط حساب Instagram أولًا');
  const token = ADS.decrypt(a.token_enc);
  const url = base(req) + mediaUrl(c, post.kind, post.file);
  q.run("UPDATE wakala_ig_posts SET status = 'publishing', error = NULL, updated_at = datetime('now') WHERE id = ?", post.id);
  try {
    const params = post.kind === 'video' ? { media_type: 'REELS', video_url: url, caption: post.caption } : { image_url: url, caption: post.caption };
    const cont = await G('POST', `${a.account_id}/media`, params, token);
    if (post.kind === 'video') await waitContainer(cont.id, token);
    const pub = await G('POST', `${a.account_id}/media_publish`, { creation_id: cont.id }, token);
    const info = await G('GET', pub.id, { fields: 'permalink' }, token).catch(() => ({}));
    q.run("UPDATE wakala_ig_posts SET status = 'published', ext = ?, updated_at = datetime('now') WHERE id = ?", JSON.stringify({ media_id: pub.id, permalink: info.permalink || '' }), post.id);
    audit(uid, 'wakala_ig_publish', { project: c.p.id, post: post.id });
  } catch (e) {
    q.run("UPDATE wakala_ig_posts SET status = 'failed', error = ?, updated_at = datetime('now') WHERE id = ?", C.clip(e.message, 300), post.id);
  }
}

function view(req, c) {
  const demo = !!(c.d && c.d.demo), a = acct(c.p.id), on = ADS.metaEnabled() || demo;
  if (c.d && c.d.demo) q.run("UPDATE wakala_ig_posts SET status = 'published', ext = '{\"demo\":1}' WHERE project_id = ? AND status = 'publishing' AND updated_at <= datetime('now', '-4 seconds')", c.p.id);
  const posts = q.all("SELECT * FROM wakala_ig_posts WHERE project_id = ? ORDER BY status = 'draft' DESC, created_at DESC, id DESC LIMIT 40", c.p.id);
  const media = mediaChoices(c), pv0 = media.find(m => m.kind === 'image') || media[0];
  const card = !on ? `<p class="mute">الربط مع Instagram غير متاح بعد، وستفعّله الوكالة قريبًا. يمكنك من الآن تجهيز المنشورات هنا أو عبر المساعد، وتنشرها بعد الربط.</p><p><span class="st mute">غير مربوط</span></p>`
    : !a ? `<p class="mute">اربط حساب Instagram الاحترافي (المرتبط بصفحة فيسبوك) لتنشر منه مباشرة.</p><a class="btn" href="/wakala/dash/ig/connect?p=${c.p.id}">ربط Instagram</a>`
    : !a.account_id ? `<p>تم الربط، لكن لم نجد حساب Instagram احترافيًا مرتبطًا بصفحاتك.</p><div class="row"><a class="btn line sm" href="/wakala/dashboard/instagram/account?p=${c.p.id}">اختيار الحساب</a><button class="btn ghost sm danger" data-ig-disconnect>إلغاء الربط</button></div>`
    : `<p>الحساب: <b dir="ltr">@${h(a.account_name || a.account_id)}</b>${a.page_name ? `<br>الصفحة: <b>${h(a.page_name)}</b>` : ''}</p>${demo ? '' : `<div class="row"><a class="btn line sm" href="/wakala/dashboard/instagram/account?p=${c.p.id}">تغيير الحساب</a><button class="btn ghost sm danger" data-ig-disconnect>إلغاء الربط</button></div>`}`;
  const ready = on && a && a.account_id;
  return `
<section class="dhead"><div><p class="kick">${h(c.p.business_name)}</p><h1>النشر على Instagram</h1><p class="mute">جهّز المنشور هنا أو اطلبه من المساعد، مثل: «انشر لي هذه الصورة على إنستغرام مع نص عن...». لا يُنشر أي شيء قبل أن تضغط «تأكيد النشر».</p></div></section>
<section class="card"><h2>حساب Instagram</h2>${card}</section>
${c.d && c.d.theme === 'lyne' ? '<div class="lx-igwrap">' : ''}<form class="card" data-ig-new>
  <h2>منشور جديد</h2>
  <fieldset class="srcpick"><legend>اختر صورة أو فيديو</legend>
    <div class="srcs">${media.map(m => `<label class="src">${m.kind === 'video' ? `<video src="${h(m.url)}#t=0.8" muted playsinline preload="metadata"></video><i>فيديو</i>` : `<img src="${h(m.url)}" alt="" loading="lazy">`}<input type="radio" name="media" value="${h(m.kind + ':' + m.file)}" required></label>`).join('') || '<p class="mute">لا توجد صور بعد.</p>'}</div>
  </fieldset>
  <label class="f">نص المنشور<textarea name="caption" dir="auto" rows="5" maxlength="${CAP_MAX}" placeholder="اكتب النص والوسوم (#)…"></textarea></label>
  <button class="btn">حفظ كمسودة</button>
</form>${c.d && c.d.theme === 'lyne' ? `<aside><p class="lx-igtitle">هكذا سيظهر المنشور لمتابعيك</p><article class="igprev" aria-label="معاينة المنشور"><div class="ih"><span class="av"><i><svg viewBox="0 0 64 48"><path d="M6 4h7v34h15v6H6z"/><path d="M22 4h6l12 26L52 4h6v40h-6V16L42 38h-4L28 16v22h-6z"/></svg></i></span><span><b>${h((a && a.account_name) || 'lynemedical')}</b><small>Casablanca, Maroc</small></span></div><div class="im">${pv0 ? (pv0.kind === 'video' ? `<video src="${h(pv0.url)}" muted autoplay loop playsinline></video>` : `<img src="${h(pv0.url)}" alt="">`) : '<p>اختر صورة</p>'}</div><div class="ia"><svg viewBox="0 0 24 24"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/></svg><svg viewBox="0 0 24 24"><path d="M4 19l1.5-4A8 8 0 1 1 9 18.5z"/></svg><svg viewBox="0 0 24 24"><path d="M21 3L10 14 M21 3l-7 18-4-7-7-4z"/></svg></div><p class="ic2"><b>${h((a && a.account_name) || 'lynemedical')}</b> <span class="cap" dir="auto">نص المنشور يظهر هنا…</span></p></article></aside></div>` : ''}
<h2 class="sech">المنشورات</h2>
<section class="camps">${posts.map(x => {
  const s = STATUS[x.status] || [x.status, 'mute'], ext = C.json(x.ext, null), u = mediaUrl(c, x.kind, x.file);
  return `<article class="card camp igp" data-igp="${x.id}">
  <div class="igm">${x.kind === 'video' ? `<video src="${h(u)}" muted playsinline controls preload="metadata"></video>` : `<img src="${h(u)}" alt="" loading="lazy">`}</div>
  <div><div class="row"><span class="st ${s[1]}">${h(s[0])}</span><small class="mute">${x.by_agent ? 'من المساعد · ' : ''}${h(String(x.created_at).slice(0, 16))}</small></div>
  <p class="igc" dir="auto">${h(x.caption) || '<span class="mute">بدون نص</span>'}</p>
  ${x.error ? `<p class="alert">${h(x.error)}</p>` : ''}
  <div class="row">${x.status === 'draft' || x.status === 'failed' ? `<button class="btn sm" data-ig-pub${ready ? '' : ' disabled title="اربط Instagram أولًا"'}>تأكيد النشر</button><button class="btn ghost sm danger" data-ig-del>حذف المسودة</button>` : ''}
  ${ext && ext.permalink ? `<a class="btn line sm" target="_blank" rel="noopener" href="${h(ext.permalink)}">فتح في Instagram ↗</a>` : ''}</div></div></article>`;
}).join('') || '<p class="mute">لا توجد منشورات بعد.</p>'}</section>`;
}

module.exports = function (r) {
  r.get('/wakala/dashboard/instagram', (req, res) => {
    const c = C.ctxFor(req);
    if (!c) return res.redirect(req.user ? '/wakala/dashboard' : '/wakala/login');
    C.noStore(res);
    res.send(C.page(req, c, 'instagram', 'Instagram', view(req, c)));
  });
  r.get('/wakala/dash/ig/connect', (req, res) => {
    const c = C.ctxFor(req);
    if (!c || !ADS.metaEnabled()) return res.redirect('/wakala/dashboard/instagram' + (c ? '?p=' + c.p.id : ''));
    const u = new URL(`https://www.facebook.com/${ADS.gv()}/dialog/oauth`);
    u.searchParams.set('client_id', env('META_APP_ID'));
    u.searchParams.set('redirect_uri', cbUrl(req));
    u.searchParams.set('state', stateFor(req.user.id, c.p.id));
    u.searchParams.set('scope', SCOPES);
    res.redirect(u.toString());
  });
  r.get('/wakala/dash/ig/callback', async (req, res) => {
    const pid = req.user ? checkState(req.query.state, req.user.id) : 0;
    const c = pid && C.ctxFor(req, pid);
    const back = `/wakala/dashboard/instagram?p=${pid || ''}`;
    if (!c || !req.query.code) return res.redirect(back + '&err=' + encodeURIComponent('لم يكتمل الربط'));
    try {
      const p = { client_id: env('META_APP_ID'), client_secret: env('META_APP_SECRET') };
      const short = await G('GET', 'oauth/access_token', { ...p, redirect_uri: cbUrl(req), code: String(req.query.code) });
      const long = await G('GET', 'oauth/access_token', { ...p, grant_type: 'fb_exchange_token', fb_exchange_token: short.access_token }).catch(() => ({}));
      const tok = long.access_token || short.access_token;
      const exp = long.expires_in ? new Date(Date.now() + long.expires_in * 1000).toISOString() : null;
      q.run(`INSERT INTO wakala_ad_accounts(project_id, platform, token_enc, expires_at, by_user) VALUES (?, 'instagram', ?, ?, ?)
        ON CONFLICT(project_id, platform) DO UPDATE SET token_enc = excluded.token_enc, expires_at = excluded.expires_at, by_user = excluded.by_user, account_id = NULL, account_name = NULL, page_id = NULL, page_name = NULL`, c.p.id, ADS.encrypt(tok), exp, req.user.id);
      audit(req.user.id, 'wakala_ig_connect', { project: c.p.id });
      res.redirect(`/wakala/dashboard/instagram/account?p=${c.p.id}`);
    } catch (e) { res.redirect(back + '&err=' + encodeURIComponent(e.message)); }
  });
  r.get('/wakala/dashboard/instagram/account', async (req, res) => {
    const c = C.ctxFor(req);
    if (!c) return res.redirect('/wakala/dashboard');
    const a = acct(c.p.id);
    if (!a) return res.redirect('/wakala/dashboard/instagram?p=' + c.p.id);
    C.noStore(res);
    try {
      const pages = await G('GET', 'me/accounts', { fields: 'id,name,instagram_business_account{id,username}', limit: 50 }, ADS.decrypt(a.token_enc));
      const igs = (pages.data || []).filter(x => x.instagram_business_account);
      res.send(C.page(req, c, 'instagram', 'اختيار الحساب', `<form class="card" method="post" action="/wakala/dash/ig/account?p=${c.p.id}"><input type="hidden" name="_csrf" value="${h(req.csrf || '')}">
        <h1>اختيار حساب Instagram</h1>
        ${igs.length ? `<label class="f">الحساب<select name="ig" required>${igs.map(x => `<option value="${h(x.instagram_business_account.id)}|${h(x.instagram_business_account.username || '')}|${h(x.id)}|${h(x.name)}"${a.account_id === x.instagram_business_account.id ? ' selected' : ''}>@${h(x.instagram_business_account.username || x.instagram_business_account.id)} · ${h(x.name)}</option>`).join('')}</select></label><button class="btn">حفظ</button>`
        : '<p class="alert">لم نجد حساب Instagram احترافيًا مرتبطًا بإحدى صفحاتك على فيسبوك. حوّل الحساب إلى حساب احترافي واربطه بالصفحة من إعدادات Instagram، ثم أعد الربط.</p>'}
        </form>`));
    } catch (e) { res.redirect(`/wakala/dashboard/instagram?p=${c.p.id}&err=${encodeURIComponent(e.message)}`); }
  });
  r.post('/wakala/dash/ig/account', (req, res) => {
    const c = C.ctxFor(req);
    if (!c) return res.redirect('/wakala/dashboard');
    const [id, user, pg, ...pn] = String(req.body.ig || '').split('|');
    if (!/^\d+$/.test(id) || !/^\d+$/.test(pg)) return res.redirect(`/wakala/dashboard/instagram?p=${c.p.id}&err=${encodeURIComponent('الاختيار غير صحيح')}`);
    q.run("UPDATE wakala_ad_accounts SET account_id = ?, account_name = ?, page_id = ?, page_name = ? WHERE project_id = ? AND platform = 'instagram'", id, C.clip(user, 60), pg, C.clip(pn.join('|'), 120), c.p.id);
    res.redirect(`/wakala/dashboard/instagram?p=${c.p.id}&ok=${encodeURIComponent('تم ربط حساب Instagram')}`);
  });

  const need = (req, res) => { const c = C.ctxFor(req); if (!c) { res.status(403).json({ ok: false, error: 'ليست لديك صلاحية الوصول' }); return null; } return c; };
  const postOf = (c, id) => q.get('SELECT * FROM wakala_ig_posts WHERE id = ? AND project_id = ?', Number(id) || 0, c.p.id);
  r.post('/wakala/dash/api/ig/disconnect', express.json({ limit: '5kb' }), (req, res) => {
    const c = need(req, res); if (!c) return;
    q.run("DELETE FROM wakala_ad_accounts WHERE project_id = ? AND platform = 'instagram'", c.p.id);
    res.json({ ok: true });
  });
  r.post('/wakala/dash/api/ig/new', express.json({ limit: '20kb' }), (req, res) => {
    const c = need(req, res); if (!c) return;
    const [kind, file] = String((req.body || {}).media || '').split(':');
    try { const id = createDraft(c, { kind, file, caption: (req.body || {}).caption }, req.user.id, false); res.json({ ok: true, id }); }
    catch (e) { res.status(400).json({ ok: false, error: e.message }); }
  });
  r.post('/wakala/dash/api/ig/:id/delete', express.json({ limit: '5kb' }), (req, res) => {
    const c = need(req, res); if (!c) return;
    const p = postOf(c, req.params.id);
    if (!p || !['draft', 'failed'].includes(p.status)) return res.status(404).json({ ok: false, error: 'المسودة غير موجودة' });
    q.run('DELETE FROM wakala_ig_posts WHERE id = ?', p.id);
    res.json({ ok: true });
  });
  // النشر: غير بالضغطة ديال الكليان على «تأكيد النشر»
  r.post('/wakala/dash/api/ig/:id/publish', express.json({ limit: '5kb' }), (req, res) => {
    const c = need(req, res); if (!c) return;
    const p = postOf(c, req.params.id);
    // العرض (démo): كنبيّنو النشر بلا ما نصيفطو حتى حاجة لـ Instagram
    if (c.d && c.d.demo && p && ['draft', 'failed'].includes(p.status)) {
      q.run("UPDATE wakala_ig_posts SET status = 'publishing', updated_at = datetime('now') WHERE id = ?", p.id);
      setTimeout(() => { try { q.run("UPDATE wakala_ig_posts SET status = 'published', ext = ?, updated_at = datetime('now') WHERE id = ?", JSON.stringify({ demo: 1 }), p.id); } catch {} }, 4000).unref();
      return res.json({ ok: true });
    }
    if (!ADS.metaEnabled()) return res.status(503).json({ ok: false, error: 'الربط مع Instagram غير متاح بعد' });
    if (!p || !['draft', 'failed'].includes(p.status)) return res.status(404).json({ ok: false, error: 'المنشور غير موجود أو نُشر من قبل' });
    const a = acct(c.p.id);
    if (!a || !a.account_id) return res.status(400).json({ ok: false, error: 'اربط حساب Instagram أولًا' });
    if (!fileOk(c, p.kind, p.file)) return res.status(400).json({ ok: false, error: 'الملف لم يعد موجودًا' });
    publish(req, c, p, req.user.id).catch(e => console.error('wakala ig', e.message));
    res.json({ ok: true });
  });
};
module.exports.createDraft = createDraft;
module.exports.mediaChoices = mediaChoices;
