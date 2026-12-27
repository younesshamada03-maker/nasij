'use strict';
// ربط حسابات الإعلانات (Meta وTikTok) وتحضير الحملات بالذكاء الاصطناعي.
// يعمل فقط بعد أن تضيف الإدارة مفاتيح تطبيق المطوّر في متغيرات البيئة:
//   META_APP_ID, META_APP_SECRET       (تطبيق Meta بصلاحية ads_management بعد مراجعة Meta)
//   TIKTOK_APP_ID, TIKTOK_APP_SECRET   (تطبيق TikTok for Business Marketing API بعد الموافقة)
// كل حملة تُنشأ في Meta تكون «متوقفة» (PAUSED)، والمسوّق هو من يشغّلها من مدير الإعلانات.
const express = require('express');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { q, setting, audit } = require('./db');
const { h, layout, date, table, csrfInput, redirectMsg, badge } = require('./ui');
const S = require('./storage');
const AI = require('./ai');
const LP = require('./lp');

const env = k => (process.env[k] || '').trim();
const metaEnabled = () => !!(env('META_APP_ID') && env('META_APP_SECRET'));
const tiktokEnabled = () => !!(env('TIKTOK_APP_ID') && env('TIKTOK_APP_SECRET'));
const gv = () => setting('ads_meta_api_version') || 'v21.0';

// ───────── تشفير الرموز ─────────
function encKey() { return crypto.createHash('sha256').update(env('TOKEN_SECRET') || setting('api_token') + '|ads').digest(); }
function encrypt(text) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', encKey(), iv);
  const data = Buffer.concat([c.update(String(text), 'utf8'), c.final()]);
  return [iv, c.getAuthTag(), data].map(b => b.toString('base64')).join('.');
}
function decrypt(s) {
  const [iv, tag, data] = String(s || '').split('.').map(x => Buffer.from(x, 'base64'));
  const d = crypto.createDecipheriv('aes-256-gcm', encKey(), iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(data), d.final()]).toString('utf8');
}

function stateFor(userId, platform) {
  const t = Math.floor(Date.now() / 1000);
  const raw = `${userId}.${platform}.${t}`;
  return `${raw}.${crypto.createHmac('sha256', encKey()).update(raw).digest('hex').slice(0, 20)}`;
}
function checkState(s, userId, platform) {
  const [u, p, t, sig] = String(s || '').split('.');
  const raw = `${u}.${p}.${t}`;
  const ok = sig === crypto.createHmac('sha256', encKey()).update(raw).digest('hex').slice(0, 20);
  return ok && Number(u) === userId && p === platform && Date.now() / 1000 - Number(t) < 900;
}
const callback = (req, platform) => `${S.publicBase(req)}/m/ads/${platform}/callback`;

// ───────── Meta Graph API ─────────
async function graph(method, p, params, token) {
  const url = new URL(`https://graph.facebook.com/${gv()}/${p.replace(/^\//, '')}`);
  const opts = { method, headers: {} };
  const body = new URLSearchParams();
  for (const [k, v] of Object.entries({ ...params, access_token: token })) {
    if (v === undefined || v === null) continue;
    const s = typeof v === 'object' ? JSON.stringify(v) : String(v);
    if (method === 'GET') url.searchParams.set(k, s); else body.set(k, s);
  }
  if (method !== 'GET') { opts.body = body; opts.headers['Content-Type'] = 'application/x-www-form-urlencoded'; }
  const res = await fetch(url, opts);
  const j = await res.json().catch(() => ({}));
  if (!res.ok || j.error) {
    const e = j.error || {};
    throw new Error(`Meta: ${e.error_user_msg || e.message || res.status}`);
  }
  return j;
}

async function metaToken(code, req) {
  const short = await graph('GET', 'oauth/access_token', { client_id: env('META_APP_ID'), client_secret: env('META_APP_SECRET'), redirect_uri: callback(req, 'meta'), code });
  const long = await graph('GET', 'oauth/access_token', { grant_type: 'fb_exchange_token', client_id: env('META_APP_ID'), client_secret: env('META_APP_SECRET'), fb_exchange_token: short.access_token });
  return { token: long.access_token || short.access_token, expires: long.expires_in ? new Date(Date.now() + long.expires_in * 1000).toISOString() : null };
}

// ملف من الصفحة (صورة أو فيديو) → بيانات
function mediaFile(ref) {
  if (ref.a) {
    const a = q.get('SELECT * FROM assets WHERE id = ?', ref.a);
    if (!a) return null;
    return { kind: a.kind, local: a.file ? path.join(S.UP, path.basename(a.file)) : null, url: S.assetUrl(a, null) };
  }
  if (ref.c) {
    const c = q.get('SELECT * FROM creatives WHERE id = ?', ref.c);
    if (!c) return null;
    return { kind: c.kind === 'video' ? 'video' : 'image', local: path.join(S.UP, path.basename(c.file)), url: S.creativeUrl(c.id, null) };
  }
  return null;
}

async function metaLaunch(camp, acc, lp, product, pixel) {
  const token = decrypt(acc.token_enc);
  const act = acc.account_id.startsWith('act_') ? acc.account_id : `act_${acc.account_id}`;
  const link = camp.link;
  const info = await graph('GET', act, { fields: 'currency' }, token);
  const minor = ['JPY', 'KRW', 'CLP', 'VND', 'ISK', 'HUF', 'TWD', 'COP', 'IDR', 'PYG'].includes(info.currency) ? 1 : 100;
  const ext = {};
  const c = await graph('POST', `${act}/campaigns`, { name: camp.name, objective: 'OUTCOME_SALES', status: 'PAUSED', special_ad_categories: [], is_adset_budget_sharing_enabled: false }, token);
  ext.campaign_id = c.id;
  const targeting = { geo_locations: { countries: [camp.country] }, age_min: camp.age_min, age_max: camp.age_max };
  if (camp.gender === 'female') targeting.genders = [2];
  if (camp.gender === 'male') targeting.genders = [1];
  const as = await graph('POST', `${act}/adsets`, {
    name: `${camp.name} · ${camp.country}`, campaign_id: c.id, daily_budget: Math.round(camp.daily_budget * minor), billing_event: 'IMPRESSIONS',
    optimization_goal: 'OFFSITE_CONVERSIONS', bid_strategy: 'LOWEST_COST_WITHOUT_CAP', promoted_object: { pixel_id: pixel.pixel_id, custom_event_type: pixel.event === 'lead' ? 'LEAD' : 'PURCHASE' },
    targeting, status: 'PAUSED',
  }, token);
  ext.adset_id = as.id;
  ext.ads = [];
  const refs = JSON.parse(camp.asset_ids || '[]');
  const firstImage = refs.map(mediaFile).find(m => m && m.kind === 'image');
  for (const ref of refs.slice(0, 5)) {
    const m = mediaFile(ref);
    if (!m) continue;
    const cta = { type: 'SHOP_NOW', value: { link } };
    let spec;
    if (m.kind === 'image') {
      if (!m.local || !fs.existsSync(m.local)) continue;
      const up = await graph('POST', `${act}/adimages`, { bytes: fs.readFileSync(m.local).toString('base64') }, token);
      const hash = Object.values(up.images || {})[0]?.hash;
      spec = { page_id: acc.page_id, link_data: { link, message: camp.primary_text, name: camp.headline, image_hash: hash, call_to_action: cta } };
    } else {
      if (!/^https:/.test(m.url) || !firstImage) continue;
      const v = await graph('POST', `${act}/advideos`, { file_url: m.url, name: camp.name }, token);
      spec = { page_id: acc.page_id, video_data: { video_id: v.id, message: camp.primary_text, title: camp.headline, image_url: firstImage.url, call_to_action: cta } };
    }
    const cr = await graph('POST', `${act}/adcreatives`, { name: `${camp.name} #${ext.ads.length + 1}`, object_story_spec: spec }, token);
    const ad = await graph('POST', `${act}/ads`, { name: `${camp.name} #${ext.ads.length + 1}`, adset_id: as.id, creative: { creative_id: cr.id }, status: 'PAUSED' }, token);
    ext.ads.push(ad.id);
  }
  if (!ext.ads.length) throw new Error('لم يُرفع أي إعلان: اختر صورة واحدة على الأقل');
  return ext;
}

// ───────── TikTok ─────────
async function tiktokToken(code) {
  const res = await fetch('https://business-api.tiktok.com/open_api/v1.3/oauth2/access_token/', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ app_id: env('TIKTOK_APP_ID'), secret: env('TIKTOK_APP_SECRET'), auth_code: code }),
  });
  const j = await res.json().catch(() => ({}));
  if (j.code !== 0) throw new Error(`TikTok: ${j.message || res.status}`);
  return { token: j.data.access_token, advertisers: j.data.advertiser_ids || [] };
}

// ───────── الصفحات ─────────
const router = express.Router();
const CAMP_STATUS = { draft: ['مسودة', 'gray'], launching: ['قيد الإنشاء', 'blue'], created: ['أُنشئت متوقفة في Meta', 'green'], failed: ['فشل', 'red'] };
const GENDER = { all: 'الكل', female: 'نساء', male: 'رجال' };

router.get('/', (req, res) => {
  const accs = Object.fromEntries(q.all('SELECT * FROM ad_accounts WHERE marketer_id = ?', req.user.id).map(a => [a.platform, a]));
  const camps = q.all('SELECT c.*, l.title lt FROM ad_campaigns c LEFT JOIN landing_pages l ON l.id = c.lp_id WHERE c.marketer_id = ? ORDER BY c.id DESC', req.user.id);
  const lps = q.all("SELECT id, title FROM landing_pages WHERE marketer_id = ? AND status = 'published' ORDER BY id DESC", req.user.id);
  const accCard = (pf, name, enabled) => {
    const a = accs[pf];
    if (!enabled) return `<div class="sub-card"><h4>${name}</h4><p class="muted">الربط غير متاح بعد. تحتاج الإدارة إلى تطبيق مطوّر موافَق عليه من ${name}.</p></div>`;
    if (!a) return `<div class="sub-card"><h4>${name}</h4><p class="muted">غير مربوط.</p><a class="btn sm" href="/m/ads/${pf}/connect">ربط حساب ${name}</a></div>`;
    return `<div class="sub-card"><h4>${name} <span class="badge b-green">مربوط</span></h4>
      <p>${a.account_id ? `الحساب الإعلاني: <b>${h(a.account_name || a.account_id)}</b>` : 'لم تختر الحساب الإعلاني بعد.'}${a.page_id ? '<br>الصفحة: <code dir="ltr">' + h(a.page_id) + '</code>' : ''}</p>
      <div class="inline"><a class="btn ghost sm" href="/m/ads/${pf}/account">${a.account_id ? 'تغيير الحساب' : 'اختيار الحساب'}</a>
      <form method="post" action="/m/ads/${pf}/disconnect">${csrfInput(req)}<button class="btn ghost sm danger" data-confirm="فصل الحساب؟">فصل</button></form></div></div>`;
  };
  res.send(layout(req, 'الإعلانات', `
  ${(() => { const own = q.get("SELECT account_id FROM ad_accounts WHERE marketer_id = ? AND platform = 'meta'", req.user.id); const g = !(own && own.account_id) && agencyFor(req.user.id, 'meta', false);
    return g ? `<div class="hint">الإعلانات ديالك فـ Meta كتمشي من حساب الوكالة «${h(g.name)}» ديال المنصة، ما خاصك تربط حتى حساب. إلا ربطتي حسابك، كتمشي منو.</div>`
      : !(own && own.account_id) && q.get("SELECT id FROM agency_accounts WHERE platform = 'meta' AND active = 1") ? '<div class="hint">ما ربطتيش حساب Meta؟ ما مشكلش: ملي تحضّر أول إعلان، كيتعطى ليك حساب ديال الوكالة بوحدو.</div>' : ''; })()}
  <div class="card"><h3>حسابات الإعلانات</h3><div class="cols">${accCard('meta', 'Meta', metaEnabled())}${accCard('tiktok', 'TikTok', tiktokEnabled())}</div></div>
  <form method="post" action="/m/ads/new" class="card">${csrfInput(req)}<h3>حملة جديدة لصفحة هبوط</h3>
    ${lps.length ? `<div class="inline"><select name="lp_id" required>${lps.map(l => `<option value="${l.id}">${h(l.title)}</option>`).join('')}</select>
      <select name="platform"><option value="meta">Meta</option><option value="tiktok">TikTok</option></select><button class="btn">تحضير الحملة</button></div>
      <p class="muted">الذكاء الاصطناعي يكتب نص الإعلان، وتراجع كل شيء قبل الإنشاء.</p>` : '<div class="empty">انشر صفحة هبوط أولاً.</div>'}
  </form>
  <div class="card"><h3>حملاتي</h3>${table(['الحملة', 'المنصة', 'الصفحة', 'الميزانية اليومية', 'الحالة', ''], camps.map(c => [
    `<a href="/m/ads/${c.id}">${h(c.name)}</a>`, c.platform === 'meta' ? 'Meta' : 'TikTok', h(c.lt || '—'), `${c.daily_budget}`, badge(CAMP_STATUS, c.status) + (c.error ? `<br><small class="neg">${h(c.error)}</small>` : ''),
    `<a class="btn ghost sm" href="/m/ads/${c.id}">فتح</a>`]), 'لا توجد حملات بعد.')}</div>
  ${(() => {
    const reps = q.all('SELECT r.*, l.title lt FROM ad_reports r LEFT JOIN landing_pages l ON l.id = r.lp_id WHERE r.marketer_id = ? ORDER BY r.id DESC LIMIT 40', req.user.id);
    const V = { too_early: ['مبكر للحكم', 'gray'], outside_rules: ['خارج القواعد', 'red'], within_rules: ['ضمن القواعد', 'green'], within_rules_selling: ['ضمن القواعد ويبيع', 'green'] };
    const n = (x, d = 2) => (x == null ? '—' : Number(x).toFixed(d));
    return `<div class="card"><h3>تقييمات Claude للإعلانات</h3><p class="muted">يسجّلها Claude ديالك كل ساعة حسب قواعد المنصة. أي تغيير في الإعلانات يتم فقط بعد موافقتك. <a href="/m/claude">ربط Claude</a></p>
    ${table(['الوقت', 'المنصة', 'الإعلان', 'الصرف', 'CPC', 'CTR %', 'CPM', 'مبيعات', 'التقييم'], reps.map(x => [date(x.created_at), h(x.platform || ''), h(x.ad_name || x.campaign_ref || x.lt || '—'),
      n(x.spend), n(x.cpc), n(x.ctr), n(x.cpm), x.purchases ?? '—', badge(V, x.verdict) + (x.note ? `<br><small>${h(x.note)}</small>` : '')]), 'لا توجد تقييمات بعد.')}</div>`;
  })()}`));
});

// ربط Meta
router.get('/meta/connect', (req, res) => {
  if (!metaEnabled()) return redirectMsg(res, '/m/ads', 'ربط Meta غير متاح بعد', true);
  const u = new URL(`https://www.facebook.com/${gv()}/dialog/oauth`);
  u.searchParams.set('client_id', env('META_APP_ID'));
  u.searchParams.set('redirect_uri', callback(req, 'meta'));
  u.searchParams.set('state', stateFor(req.user.id, 'meta'));
  u.searchParams.set('scope', 'ads_management,ads_read,business_management,pages_show_list,pages_read_engagement');
  res.redirect(u.toString());
});
router.get('/meta/callback', async (req, res) => {
  if (!checkState(req.query.state, req.user.id, 'meta') || !req.query.code) return redirectMsg(res, '/m/ads', 'لم يكتمل الربط', true);
  try {
    const t = await metaToken(String(req.query.code), req);
    q.run(`INSERT INTO ad_accounts(marketer_id, platform, token_enc, expires_at) VALUES (?, 'meta', ?, ?)
      ON CONFLICT(marketer_id, platform) DO UPDATE SET token_enc = excluded.token_enc, expires_at = excluded.expires_at`, req.user.id, encrypt(t.token), t.expires);
    audit(req.user.id, 'ads_connect', 'meta');
    res.redirect('/m/ads/meta/account');
  } catch (e) { redirectMsg(res, '/m/ads', e.message, true); }
});
router.get('/meta/account', async (req, res) => {
  const a = q.get("SELECT * FROM ad_accounts WHERE marketer_id = ? AND platform = 'meta'", req.user.id);
  if (!a) return res.redirect('/m/ads');
  try {
    const token = decrypt(a.token_enc);
    const [accs, pages] = await Promise.all([graph('GET', 'me/adaccounts', { fields: 'id,name,currency,account_status', limit: 50 }, token), graph('GET', 'me/accounts', { fields: 'id,name', limit: 50 }, token)]);
    res.send(layout(req, 'اختيار حساب Meta', `<form method="post" action="/m/ads/meta/account" class="card">${csrfInput(req)}
      <label>الحساب الإعلاني<select name="account" required>${(accs.data || []).map(x => `<option value="${h(x.id)}|${h(x.name)}" ${a.account_id === x.id ? 'selected' : ''}>${h(x.name)} (${h(x.currency)})</option>`).join('')}</select></label>
      <label>صفحة فيسبوك التي تظهر في الإعلان<select name="page_id" required>${(pages.data || []).map(x => `<option value="${h(x.id)}" ${a.page_id === x.id ? 'selected' : ''}>${h(x.name)}</option>`).join('')}</select></label>
      <button class="btn">حفظ</button></form>`));
  } catch (e) { redirectMsg(res, '/m/ads', e.message, true); }
});
router.post('/meta/account', (req, res) => {
  const [id, ...name] = String(req.body.account || '').split('|');
  if (!/^act_\d+$/.test(id) || !/^\d+$/.test(String(req.body.page_id || ''))) return redirectMsg(res, '/m/ads', 'اختيار غير صحيح', true);
  q.run("UPDATE ad_accounts SET account_id = ?, account_name = ?, page_id = ? WHERE marketer_id = ? AND platform = 'meta'", id, name.join('|').slice(0, 120), req.body.page_id, req.user.id);
  redirectMsg(res, '/m/ads', 'تم حفظ الحساب الإعلاني');
});

// ربط TikTok
router.get('/tiktok/connect', (req, res) => {
  if (!tiktokEnabled()) return redirectMsg(res, '/m/ads', 'ربط TikTok غير متاح بعد', true);
  const u = new URL('https://business-api.tiktok.com/portal/auth');
  u.searchParams.set('app_id', env('TIKTOK_APP_ID'));
  u.searchParams.set('redirect_uri', callback(req, 'tiktok'));
  u.searchParams.set('state', stateFor(req.user.id, 'tiktok'));
  res.redirect(u.toString());
});
router.get('/tiktok/callback', async (req, res) => {
  const code = req.query.auth_code || req.query.code;
  if (!checkState(req.query.state, req.user.id, 'tiktok') || !code) return redirectMsg(res, '/m/ads', 'لم يكتمل الربط', true);
  try {
    const t = await tiktokToken(String(code));
    q.run(`INSERT INTO ad_accounts(marketer_id, platform, token_enc, account_id) VALUES (?, 'tiktok', ?, ?)
      ON CONFLICT(marketer_id, platform) DO UPDATE SET token_enc = excluded.token_enc, account_id = excluded.account_id`, req.user.id, encrypt(t.token), String(t.advertisers[0] || ''));
    audit(req.user.id, 'ads_connect', 'tiktok');
    redirectMsg(res, '/m/ads', 'تم ربط TikTok');
  } catch (e) { redirectMsg(res, '/m/ads', e.message, true); }
});
router.get('/tiktok/account', (req, res) => res.redirect('/m/ads'));

router.post('/:pf/disconnect', (req, res) => {
  q.run('DELETE FROM ad_accounts WHERE marketer_id = ? AND platform = ?', req.user.id, req.params.pf);
  redirectMsg(res, '/m/ads', 'تم فصل الحساب');
});

// تحضير حملة
router.post('/new', async (req, res) => {
  const lp = q.get("SELECT * FROM landing_pages WHERE id = ? AND marketer_id = ?", req.body.lp_id, req.user.id);
  if (!lp) return res.status(404).end();
  const platform = req.body.platform === 'tiktok' ? 'tiktok' : 'meta';
  const p = q.get('SELECT * FROM products WHERE id = ?', lp.product_id);
  let copy;
  try { copy = await AI.generateAdCopy({ marketerId: req.user.id, product: p, lang: lp.lang, platform }); }
  catch (e) { copy = { primary_text: '', headline: p.name, err: e.message }; }
  const media = JSON.parse(lp.media_json || '[]').slice(0, 3);
  const r = q.run(`INSERT INTO ad_campaigns(marketer_id, lp_id, platform, name, daily_budget, primary_text, headline, asset_ids) VALUES (?,?,?,?,?,?,?,?)`,
    req.user.id, lp.id, platform, `${p.name} · ${new Date().toISOString().slice(0, 10)}`, 10, copy.primary_text, copy.headline, JSON.stringify(media));
  redirectMsg(res, `/m/ads/${r.lastInsertRowid}`, copy.err ? `لم يعمل الذكاء الاصطناعي: ${copy.err}` : 'راجع الحملة ثم أنشئها', !!copy.err);
});

function myCamp(req) { return q.get('SELECT * FROM ad_campaigns WHERE id = ? AND marketer_id = ?', req.params.id, req.user.id); }

router.get('/:id', (req, res) => {
  const c = myCamp(req);
  if (!c) return res.status(404).send(layout(req, 'غير موجود', '<div class="empty">الحملة غير موجودة.</div>'));
  const lp = c.lp_id && q.get('SELECT * FROM landing_pages WHERE id = ?', c.lp_id);
  const acc = q.get('SELECT * FROM ad_accounts WHERE marketer_id = ? AND platform = ?', req.user.id, c.platform);
  const pixel = q.get('SELECT * FROM pixels WHERE marketer_id = ? AND platform = ? AND active = 1 ORDER BY id LIMIT 1', req.user.id, c.platform);
  const media = lp ? JSON.parse(lp.media_json || '[]') : [];
  const chosen = JSON.stringify(JSON.parse(c.asset_ids || '[]'));
  const ext = c.external_json ? JSON.parse(c.external_json) : null;
  const editable = c.status === 'draft' || c.status === 'failed';
  const missing = [];
  if (c.platform === 'meta') {
    if (!metaEnabled()) missing.push('ربط Meta غير متاح بعد في المنصة');
    else if (!acc) missing.push('اربط حساب Meta');
    else if (!acc.account_id || !acc.page_id) missing.push('اختر الحساب الإعلاني والصفحة');
    if (!pixel) missing.push('أضف بيكسل Meta في صفحة البيكسلات');
  }
  const thumbs = media.map((m, i) => {
    const f = mediaFile(m);
    if (!f) return '';
    const src = m.a ? S.assetSrc(q.get('SELECT * FROM assets WHERE id = ?', m.a)) : S.creativeSrc(m.c);
    const on = JSON.parse(chosen).some(x => JSON.stringify(x) === JSON.stringify(m));
    return `<label class="media pick"><input type="checkbox" name="media" value="${i}" ${on ? 'checked' : ''} ${editable ? '' : 'disabled'}>${f.kind === 'image' ? `<img src="${h(src)}" alt="" loading="lazy">` : `<video src="${h(src)}" preload="metadata" muted playsinline></video>`}</label>`;
  }).join('');
  res.send(layout(req, c.name, `
  ${ext ? `<div class="flash ok">أُنشئت الحملة في Meta وهي متوقفة. افتح مدير الإعلانات وراجعها ثم شغّلها بنفسك. رقم الحملة: <code dir="ltr">${h(ext.campaign_id)}</code>، عدد الإعلانات: ${ext.ads.length}.</div>` : ''}
  <form method="post" action="/m/ads/${c.id}" class="card">${csrfInput(req)}
    <h3>${c.platform === 'meta' ? 'حملة Meta' : 'حملة TikTok'} ${badge(CAMP_STATUS, c.status)}</h3>
    <div class="grid2">
      <label>اسم الحملة<input name="name" maxlength="120" value="${h(c.name)}" ${editable ? '' : 'disabled'}></label>
      <label>الميزانية اليومية (بعملة الحساب الإعلاني)<input type="number" name="daily_budget" min="1" step="1" value="${c.daily_budget}" ${editable ? '' : 'disabled'}></label>
      <label>البلد<select name="country" ${editable ? '' : 'disabled'}><option value="MA">المغرب</option></select></label>
      <label>الجنس<select name="gender" ${editable ? '' : 'disabled'}>${Object.entries(GENDER).map(([k, v]) => `<option value="${k}" ${c.gender === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
      <label>العمر من<input type="number" name="age_min" min="18" max="65" value="${c.age_min}" ${editable ? '' : 'disabled'}></label>
      <label>إلى<input type="number" name="age_max" min="18" max="65" value="${c.age_max}" ${editable ? '' : 'disabled'}></label>
    </div>
    <label>نص الإعلان<textarea name="primary_text" rows="4" maxlength="1000" ${editable ? '' : 'disabled'}>${h(c.primary_text || '')}</textarea></label>
    <label>العنوان<input name="headline" maxlength="60" value="${h(c.headline || '')}" ${editable ? '' : 'disabled'}></label>
    <h4>الصور والفيديوهات (حتى 5)</h4>
    ${thumbs ? `<div class="media-grid">${thumbs}</div>` : '<div class="empty">لا توجد ملفات في صفحة الهبوط.</div>'}
    ${lp ? `<p class="muted">رابط الإعلان: <code dir="ltr">${h(S.publicBase(req))}/p/${h(lp.slug)}</code></p>` : ''}
    ${editable ? '<button class="btn ghost">حفظ</button>' : ''}
  </form>
  ${editable ? (c.platform === 'meta' ? `<form method="post" action="/m/ads/${c.id}/launch" class="card">${csrfInput(req)}
      ${missing.length ? `<div class="hint">قبل الإنشاء:<ul>${missing.map(m => `<li>${h(m)}</li>`).join('')}</ul></div>` : ''}
      <p>يُنشئ الحملة والمجموعة والإعلانات في حسابك على Meta <b>متوقفة</b>. لا يُصرف أي مبلغ حتى تشغّلها بنفسك من مدير الإعلانات.</p>
      <button class="btn" ${missing.length ? 'disabled' : ''}>إنشاء الحملة متوقفة في Meta</button></form>`
    : `<div class="card"><p>إنشاء حملات TikTok من المنصة ما زال قيد التطوير. انسخ النص والملفات وأنشئ الحملة من TikTok Ads Manager.</p></div>`) : ''}
  <form method="post" action="/m/ads/${c.id}/delete" class="card">${csrfInput(req)}<button class="btn ghost sm danger" data-confirm="حذف الحملة من المنصة؟ لا يحذفها من Meta.">حذف من المنصة</button></form>`));
});

router.post('/:id', (req, res) => {
  const c = myCamp(req);
  if (!c || !['draft', 'failed'].includes(c.status)) return res.status(404).end();
  const b = req.body;
  const lp = c.lp_id && q.get('SELECT media_json FROM landing_pages WHERE id = ?', c.lp_id);
  const media = lp ? JSON.parse(lp.media_json || '[]') : [];
  const chosen = [].concat(b.media || []).map(Number).filter(i => media[i]).slice(0, 5).map(i => media[i]);
  const ageMin = Math.min(65, Math.max(18, Number(b.age_min) || 18)), ageMax = Math.min(65, Math.max(ageMin, Number(b.age_max) || 45));
  q.run('UPDATE ad_campaigns SET name = ?, daily_budget = ?, country = ?, gender = ?, age_min = ?, age_max = ?, primary_text = ?, headline = ?, asset_ids = ? WHERE id = ?',
    String(b.name || c.name).slice(0, 120), Math.max(1, Number(b.daily_budget) || c.daily_budget), 'MA', GENDER[b.gender] ? b.gender : 'all', ageMin, ageMax,
    String(b.primary_text || '').slice(0, 1000), String(b.headline || '').slice(0, 60), JSON.stringify(chosen), c.id);
  redirectMsg(res, `/m/ads/${c.id}`, 'تم الحفظ');
});

router.post('/:id/launch', async (req, res) => {
  const c = myCamp(req);
  if (!c || c.platform !== 'meta' || !['draft', 'failed'].includes(c.status)) return res.status(404).end();
  const acc = q.get("SELECT * FROM ad_accounts WHERE marketer_id = ? AND platform = 'meta'", req.user.id);
  const pixel = q.get("SELECT * FROM pixels WHERE marketer_id = ? AND platform = 'meta' AND active = 1 ORDER BY id LIMIT 1", req.user.id);
  const lp = c.lp_id && q.get('SELECT * FROM landing_pages WHERE id = ?', c.lp_id);
  if (!metaEnabled() || !acc || !acc.account_id || !acc.page_id || !pixel || !lp) return redirectMsg(res, `/m/ads/${c.id}`, 'أكمل الخطوات الناقصة أولاً', true);
  q.run("UPDATE ad_campaigns SET status = 'launching', error = NULL WHERE id = ?", c.id);
  try {
    const dom = lp.domain_id && q.get('SELECT host FROM domains WHERE id = ? AND verified = 1', lp.domain_id);
    const link = dom ? `https://${dom.host}/${lp.slug}` : `${S.publicBase(req)}/p/${lp.slug}`;
    const p = q.get('SELECT * FROM products WHERE id = ?', lp.product_id);
    const ext = await metaLaunch({ ...c, link }, acc, lp, p, pixel);
    q.run("UPDATE ad_campaigns SET status = 'created', external_json = ? WHERE id = ?", JSON.stringify(ext), c.id);
    audit(req.user.id, 'ads_meta_created', { campaign: c.id, ext });
    redirectMsg(res, `/m/ads/${c.id}`, 'أُنشئت الحملة متوقفة في Meta');
  } catch (e) {
    q.run("UPDATE ad_campaigns SET status = 'failed', error = ? WHERE id = ?", String(e.message).slice(0, 400), c.id);
    redirectMsg(res, `/m/ads/${c.id}`, e.message, true);
  }
});

// إنشاء حملة Meta متوقفة من مكان آخر (الإطلاق بزر واحد). ترجع null إذا كانت خطوة ناقصة.
// حسابات الإعلانات ديال الوكالة: كل مسوّق ما ربطش حسابو كيتعطى حساب، والحسابات كيتوزعو بالتساوي
function agencyFor(userId, platform = 'meta', assign = true) {
  let g = q.get('SELECT g.* FROM agency_assignments x JOIN agency_accounts g ON g.id = x.agency_id WHERE x.marketer_id = ? AND x.platform = ? AND g.active = 1', userId, platform);
  if (g || !assign) return g || null;
  g = q.get(`SELECT g.*, (SELECT COUNT(*) FROM agency_assignments x WHERE x.agency_id = g.id) n FROM agency_accounts g
    WHERE g.platform = ? AND g.active = 1 AND (SELECT COUNT(*) FROM agency_assignments x WHERE x.agency_id = g.id) < g.max_marketers ORDER BY n ASC, g.id ASC LIMIT 1`, platform);
  if (g) { q.run('INSERT OR REPLACE INTO agency_assignments(marketer_id, platform, agency_id) VALUES (?,?,?)', userId, platform, g.id); audit(userId, 'agency_assigned', { agency: g.id }); }
  return g || null;
}
function metaReady(userId) {
  const acc = q.get("SELECT * FROM ad_accounts WHERE marketer_id = ? AND platform = 'meta'", userId);
  const pixel = q.get("SELECT * FROM pixels WHERE marketer_id = ? AND platform = 'meta' AND active = 1 ORDER BY id LIMIT 1", userId);
  if (metaEnabled() && acc && acc.account_id && acc.page_id && pixel) return { acc, pixel };
  if (acc && acc.account_id) return null;
  const g = agencyFor(userId, 'meta'), tok = g && process.env[g.token_env];
  const px = pixel || (g && g.pixel_id ? { platform: 'meta', pixel_id: g.pixel_id, event: 'purchase' } : null);
  return g && tok && g.page_id && px ? { acc: { account_id: g.account_id, page_id: g.page_id, token_enc: encrypt(tok) }, pixel: px, agency: g } : null;
}
async function createPausedMeta(campId, base) {
  const c = q.get('SELECT * FROM ad_campaigns WHERE id = ?', campId);
  const ready = c && metaReady(c.marketer_id);
  const lp = c && c.lp_id && q.get('SELECT * FROM landing_pages WHERE id = ?', c.lp_id);
  if (!ready || !lp) return null;
  q.run("UPDATE ad_campaigns SET status = 'launching', error = NULL WHERE id = ?", c.id);
  try {
    const dom = lp.domain_id && q.get('SELECT host FROM domains WHERE id = ? AND verified = 1', lp.domain_id);
    const link = dom ? `https://${dom.host}/${lp.slug}` : `${base}/p/${lp.slug}`;
    const p = q.get('SELECT * FROM products WHERE id = ?', lp.product_id);
    const ext = await metaLaunch({ ...c, link }, ready.acc, lp, p, ready.pixel);
    q.run("UPDATE ad_campaigns SET status = 'created', external_json = ? WHERE id = ?", JSON.stringify(ext), c.id);
    audit(c.marketer_id, 'ads_meta_created', { campaign: c.id, ext });
    return ext;
  } catch (e) {
    q.run("UPDATE ad_campaigns SET status = 'failed', error = ? WHERE id = ?", String(e.message).slice(0, 400), c.id);
    throw e;
  }
}

router.post('/:id/delete', (req, res) => {
  const c = myCamp(req);
  if (!c) return res.status(404).end();
  q.run('DELETE FROM ad_campaigns WHERE id = ?', c.id);
  redirectMsg(res, '/m/ads', 'حُذفت الحملة من المنصة');
});

module.exports = { router, metaEnabled, tiktokEnabled, encrypt, decrypt, metaReady, createPausedMeta, agencyFor, graph, gv };
