'use strict';
// الجزء 7: الكليان كيربط الكونط الإعلاني ديالو (Meta / TikTok) وكيطلق الإعلانات منو.
// الفلوس ديال الإعلان كتخلص بالكارط ديال الكليان فـMeta/TikTok، ماشي من الرصيد ديال الوكالة.
// الحملة كتصاوب «واقفة» (PAUSED)، والكليان هو اللي كيضغط «شغل» من بعد ما يشوفها.
const express = require('express');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { db, q, audit } = require('../db');
const { h } = require('../ui');
const C = require('./dash-core');
const ADS = require('../ads');

db.exec(`CREATE TABLE IF NOT EXISTS wakala_ad_accounts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL REFERENCES wakala_projects(id) ON DELETE CASCADE,
  platform TEXT NOT NULL, token_enc TEXT NOT NULL, expires_at TEXT,
  account_id TEXT, account_name TEXT, currency TEXT, page_id TEXT, page_name TEXT, pixel_id TEXT,
  advertisers TEXT, by_user INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(project_id, platform)
);
CREATE TABLE IF NOT EXISTS wakala_ad_camps (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL REFERENCES wakala_projects(id) ON DELETE CASCADE,
  platform TEXT NOT NULL, name TEXT, objective TEXT, daily_budget REAL, country TEXT, age_min INTEGER, age_max INTEGER, gender TEXT,
  link TEXT, primary_text TEXT, headline TEXT, media TEXT, status TEXT NOT NULL DEFAULT 'creating', ext TEXT, error TEXT, by_user INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT
);`);

const env = k => (process.env[k] || '').trim();
const cbUrl = (req, pf) => `${(env('PUBLIC_URL') || `${req.protocol}://${req.get('host')}`).replace(/\/$/, '')}/wakala/dash/ads/${pf}/callback`;
const sk = () => crypto.createHash('sha256').update(env('TOKEN_SECRET') || 'wk-ads').digest();
const stateFor = (uid, pid, pf) => { const raw = `${uid}.${pid}.${pf}.${Math.floor(Date.now() / 1000)}`; return raw + '.' + crypto.createHmac('sha256', sk()).update(raw).digest('hex').slice(0, 20); };
function checkState(s, uid, pf) {
  const [u, p, f, t, sig] = String(s || '').split('.');
  const raw = `${u}.${p}.${f}.${t}`;
  if (sig !== crypto.createHmac('sha256', sk()).update(raw).digest('hex').slice(0, 20)) return 0;
  if (Number(u) !== uid || f !== pf || Date.now() / 1000 - Number(t) > 900) return 0;
  return Number(p);
}
const acct = (pid, pf) => q.get('SELECT * FROM wakala_ad_accounts WHERE project_id = ? AND platform = ?', pid, pf);
const G = (m, p, params, token) => ADS.graph(m, p, params, token);
const STATUS = { creating: ['جارٍ الإنشاء…', 'mute'], paused: ['جاهزة ومتوقفة', 'warn'], active: ['نشطة', 'ok'], failed: ['تعذّر الإنشاء', 'bad'], stopped: ['متوقفة', 'mute'] };
const COUNTRIES = [['MA', 'المغرب'], ['FR', 'فرنسا'], ['ES', 'إسبانيا'], ['BE', 'بلجيكا'], ['NL', 'هولندا'], ['DE', 'ألمانيا'], ['IT', 'إيطاليا'], ['AE', 'الإمارات'], ['SA', 'السعودية'], ['QA', 'قطر'], ['KW', 'الكويت'], ['US', 'الولايات المتحدة'], ['CA', 'كندا'], ['GB', 'المملكة المتحدة']];

function mediaChoices(c) {
  const out = [];
  for (const im of C.imagesOf(c.st).filter(x => x.ext === 'jpg').slice(0, 80)) out.push({ kind: 'image', file: im.file, url: im.url });
  try { for (const j of q.all("SELECT file FROM wakala_ai_jobs WHERE project_id = ? AND kind = 'video' AND status = 'done' ORDER BY id DESC LIMIT 20", c.p.id)) out.unshift({ kind: 'video', file: j.file, url: `/wakala/s/${c.st.slug}/m/${encodeURIComponent(j.file)}` }); } catch {}
  return out;
}

function view(req, c) {
  const meta = acct(c.p.id, 'meta'), tt = acct(c.p.id, 'tiktok');
  const camps = q.all('SELECT * FROM wakala_ad_camps WHERE project_id = ? ORDER BY id DESC LIMIT 40', c.p.id);
  const storeUrl = c.st ? `${(env('PUBLIC_URL') || `${req.protocol}://${req.get('host')}`).replace(/\/$/, '')}/wakala/s/${c.st.slug}` : '';
  const metaCard = !ADS.metaEnabled() ? `<p class="mute">الربط مع Meta غير متاح بعد، وستفعّله الوكالة قريبًا.</p>`
    : !meta ? `<p class="mute">اربط حسابك الإعلاني لإطلاق الحملات منه. تُدفع تكلفة الإعلانات ببطاقتك مباشرة لدى Meta.</p><a class="btn" href="/wakala/dash/ads/meta/connect?p=${c.p.id}">ربط Meta (فيسبوك وإنستغرام)</a>`
    : `<p>${meta.account_id ? `الحساب الإعلاني: <b>${h(meta.account_name || meta.account_id)}</b> <small dir="ltr">(${h(meta.currency || '')})</small><br>الصفحة: <b>${h(meta.page_name || meta.page_id || '—')}</b><br>البكسل: <b>${h(meta.pixel_id || 'بدون بكسل (حملة زيارات)')}</b>` : 'تم الربط، لكن لم تختر الحساب الإعلاني والصفحة بعد.'}</p>
      <div class="row"><a class="btn line sm" href="/wakala/dashboard/ads/meta-account?p=${c.p.id}">${meta.account_id ? 'تغيير الحساب' : 'اختيار الحساب والصفحة'}</a><button class="btn ghost sm danger" data-ads-disconnect="meta">إلغاء الربط</button></div>`;
  const ttCard = !ADS.tiktokEnabled() ? `<p class="mute">الربط مع TikTok غير متاح بعد، وستفعّله الوكالة قريبًا.</p>`
    : !tt ? `<a class="btn line" href="/wakala/dash/ads/tiktok/connect?p=${c.p.id}">ربط TikTok</a>`
    : `<p>تم الربط. الحساب الإعلاني: <b dir="ltr">${h(tt.account_id || '—')}</b></p><p class="mute">إطلاق حملات TikTok من هنا في انتظار موافقة TikTok على تطبيق الوكالة.</p><button class="btn ghost sm danger" data-ads-disconnect="tiktok">إلغاء الربط</button>`;
  const ready = meta && meta.account_id && meta.page_id;
  const media = ready && c.st ? mediaChoices(c) : [];
  return `
<section class="dhead"><div><p class="kick">${h(c.p.business_name)}</p><h1>الإعلانات من حسابك الإعلاني</h1><p class="mute">تُنشأ الحملة متوقفة لتراجعها أولًا، ثم تضغط «تشغيل الحملة». تُدفع تكلفة الإعلانات ببطاقتك لدى Meta وTikTok، ولا تُخصم من رصيدك.</p></div></section>
<section class="grid2">
  <article class="card"><h2>Meta</h2>${metaCard}</article>
  <article class="card"><h2>TikTok</h2>${ttCard}</article>
</section>
${ready ? `<form class="card" data-ad-new>
  <h2>حملة جديدة على Meta</h2>
  <div class="grid2">
    <label class="f">اسم الحملة<input name="name" maxlength="100" required value="${h(c.p.business_name)} · ${new Date().toISOString().slice(0, 10)}"></label>
    <label class="f">الميزانية اليومية (<span dir="ltr">${h(meta.currency || '')}</span>)<input name="daily_budget" type="number" min="1" step="1" required value="${meta.currency === 'MAD' ? 100 : 10}" dir="ltr"></label>
    <label class="f">الدولة<select name="country">${COUNTRIES.map(([k, t]) => `<option value="${k}">${t}</option>`).join('')}</select></label>
    <label class="f">الجمهور<select name="gender"><option value="all">الرجال والنساء</option><option value="female">النساء فقط</option><option value="male">الرجال فقط</option></select></label>
    <label class="f">العمر من<input name="age_min" type="number" min="18" max="65" value="25" dir="ltr"></label>
    <label class="f">إلى<input name="age_max" type="number" min="18" max="65" value="55" dir="ltr"></label>
  </div>
  <label class="f">رابط الصفحة المستهدفة<input name="link" type="url" dir="ltr" required value="${h(storeUrl)}"></label>
  <label class="f">النص الرئيسي للإعلان<textarea name="primary_text" rows="4" maxlength="2000" required></textarea></label>
  <label class="f">عنوان الإعلان<input name="headline" maxlength="120" required></label>
  <fieldset class="srcpick"><legend>الصور والفيديوهات (حتى 5)</legend>
    <div class="srcs">${media.map((m, i) => `<label class="src">${m.kind === 'video' ? `<video src="${h(m.url)}" muted playsinline preload="metadata"></video><i>فيديو</i>` : `<img src="${h(m.url)}" alt="" loading="lazy">`}<input type="checkbox" name="media" value="${h(m.kind + ':' + m.file)}"></label>`).join('') || '<p class="mute">لا توجد صور.</p>'}</div>
  </fieldset>
  <p class="mute">${meta.pixel_id ? 'حملة مبيعات: تستهدف Meta الأشخاص الأكثر قابلية للشراء (حدث Purchase في صفحة الشكر).' : 'لا يوجد بكسل: ستكون الحملة حملة زيارات للموقع.'}</p>
  <button class="btn">إنشاء الحملة (متوقفة)</button>
</form>` : ''}
<h2 class="sech">الحملات</h2>
<section class="camps">${camps.map(x => {
  const s = STATUS[x.status] || [x.status, 'mute'];
  const ext = C.json(x.ext, null);
  return `<article class="card camp" data-camp="${x.id}"><div class="row"><b>${h(x.name)}</b><span class="st ${s[1]}">${h(s[0])}</span></div>
  <small class="mute">${h(x.platform === 'meta' ? 'Meta' : 'TikTok')} · <span dir="ltr">${h(x.daily_budget)}/j</span> · ${h(x.country)} · ${h(String(x.created_at).slice(0, 16))}</small>
  ${x.error ? `<p class="alert">${h(x.error)}</p>` : ''}
  ${ext && ext.ads ? `<p class="mute">${ext.ads.length} إعلانات · رقم الحملة <span dir="ltr">${h(ext.campaign_id)}</span></p>` : ''}
  <div class="row">${x.status === 'paused' || x.status === 'stopped' ? `<button class="btn sm" data-camp-set="ACTIVE">تشغيل الحملة</button>` : ''}${x.status === 'active' ? `<button class="btn line sm" data-camp-set="PAUSED">إيقاف الحملة</button>` : ''}
  ${ext && ext.campaign_id ? `<a class="btn ghost sm" target="_blank" rel="noopener" href="https://adsmanager.facebook.com/adsmanager/manage/campaigns?act=${h(String(meta && meta.account_id || '').replace(/^act_/, ''))}&selected_campaign_ids=${h(ext.campaign_id)}">فتح في Ads Manager ↗</a>` : ''}</div></article>`;
}).join('') || '<p class="mute">لا توجد حملات بعد.</p>'}</section>`;
}

async function waitVideo(id, token) {
  for (let i = 0; i < 30; i++) {
    const v = await G('GET', id, { fields: 'status' }, token).catch(() => null);
    const s = v && v.status && v.status.video_status;
    if (s === 'ready') return true;
    if (s === 'error') throw new Error('رفضت Meta الفيديو');
    await new Promise(r => setTimeout(r, 4000));
  }
  throw new Error('استغرقت Meta وقتًا طويلًا في معالجة الفيديو، يُرجى المحاولة لاحقًا');
}
async function launch(campId, st, a, req) {
  const x = q.get('SELECT * FROM wakala_ad_camps WHERE id = ?', campId);
  const token = ADS.decrypt(a.token_enc);
  const act = a.account_id.startsWith('act_') ? a.account_id : 'act_' + a.account_id;
  const ext = { ads: [] };
  try {
    const info = await G('GET', act, { fields: 'currency' }, token);
    const minor = ['JPY', 'KRW', 'CLP', 'VND', 'ISK', 'HUF', 'TWD', 'COP', 'IDR', 'PYG'].includes(info.currency) ? 1 : 100;
    const sales = !!a.pixel_id;
    const c = await G('POST', `${act}/campaigns`, { name: x.name, objective: sales ? 'OUTCOME_SALES' : 'OUTCOME_TRAFFIC', status: 'PAUSED', special_ad_categories: [], is_adset_budget_sharing_enabled: false }, token);
    ext.campaign_id = c.id;
    const targeting = { geo_locations: { countries: [x.country] }, age_min: x.age_min, age_max: x.age_max };
    if (x.gender === 'female') targeting.genders = [2];
    if (x.gender === 'male') targeting.genders = [1];
    const as = await G('POST', `${act}/adsets`, {
      name: `${x.name} · ${x.country}`, campaign_id: c.id, daily_budget: Math.round(x.daily_budget * minor), billing_event: 'IMPRESSIONS',
      optimization_goal: sales ? 'OFFSITE_CONVERSIONS' : 'LINK_CLICKS', bid_strategy: 'LOWEST_COST_WITHOUT_CAP',
      ...(sales ? { promoted_object: { pixel_id: a.pixel_id, custom_event_type: 'PURCHASE' } } : {}),
      targeting, status: 'PAUSED',
    }, token);
    ext.adset_id = as.id;
    const dir = path.join(C.IMG, path.basename(st.slug));
    const media = C.json(x.media, []);
    const base = (env('PUBLIC_URL') || `${req.protocol}://${req.get('host')}`).replace(/\/$/, '');
    const firstImg = media.find(m => m.kind === 'image');
    for (const m of media.slice(0, 5)) {
      const f = path.join(dir, path.basename(m.file));
      if (!fs.existsSync(f)) continue;
      const cta = { type: 'SHOP_NOW', value: { link: x.link } };
      let spec;
      if (m.kind === 'image') {
        const up = await G('POST', `${act}/adimages`, { bytes: fs.readFileSync(f).toString('base64') }, token);
        const hash = Object.values(up.images || {})[0]?.hash;
        spec = { page_id: a.page_id, link_data: { link: x.link, message: x.primary_text, name: x.headline, image_hash: hash, call_to_action: cta } };
      } else {
        const v = await G('POST', `${act}/advideos`, { file_url: `${base}/wakala/s/${st.slug}/m/${encodeURIComponent(path.basename(m.file))}`, name: x.name }, token);
        await waitVideo(v.id, token);
        const thumb = firstImg ? `${base}/wakala/s/${st.slug}/img/${encodeURIComponent(path.basename(firstImg.file))}` : null;
        spec = { page_id: a.page_id, video_data: { video_id: v.id, message: x.primary_text, title: x.headline, ...(thumb ? { image_url: thumb } : {}), call_to_action: cta } };
      }
      const cr = await G('POST', `${act}/adcreatives`, { name: `${x.name} #${ext.ads.length + 1}`, object_story_spec: spec }, token);
      const ad = await G('POST', `${act}/ads`, { name: `${x.name} #${ext.ads.length + 1}`, adset_id: as.id, creative: { creative_id: cr.id }, status: 'PAUSED' }, token);
      ext.ads.push(ad.id);
    }
    if (!ext.ads.length) throw new Error('لم يُضف أي إعلان');
    q.run("UPDATE wakala_ad_camps SET status = 'paused', ext = ?, error = NULL, updated_at = datetime('now') WHERE id = ?", JSON.stringify(ext), campId);
  } catch (e) {
    q.run("UPDATE wakala_ad_camps SET status = 'failed', ext = ?, error = ?, updated_at = datetime('now') WHERE id = ?", JSON.stringify(ext), C.clip(e.message, 400), campId);
  }
}

module.exports = function (r) {
  r.get('/wakala/dashboard/ads', (req, res) => {
    const c = C.ctxFor(req);
    if (!c) return res.redirect(req.user ? '/wakala/dashboard' : '/wakala/login');
    C.noStore(res);
    res.send(C.page(req, c, 'ads', 'الإعلانات', view(req, c)));
  });
  // ربط Meta
  r.get('/wakala/dash/ads/meta/connect', (req, res) => {
    const c = C.ctxFor(req);
    if (!c || !ADS.metaEnabled()) return res.redirect('/wakala/dashboard/ads' + (c ? '?p=' + c.p.id : ''));
    const u = new URL(`https://www.facebook.com/${ADS.gv()}/dialog/oauth`);
    u.searchParams.set('client_id', env('META_APP_ID'));
    u.searchParams.set('redirect_uri', cbUrl(req, 'meta'));
    u.searchParams.set('state', stateFor(req.user.id, c.p.id, 'meta'));
    u.searchParams.set('scope', 'ads_management,ads_read,business_management,pages_show_list,pages_read_engagement');
    res.redirect(u.toString());
  });
  r.get('/wakala/dash/ads/meta/callback', async (req, res) => {
    const pid = req.user ? checkState(req.query.state, req.user.id, 'meta') : 0;
    const c = pid && C.ctxFor(req, pid);
    const back = `/wakala/dashboard/ads?p=${pid || ''}`;
    if (!c || !req.query.code) return res.redirect(back + '&err=' + encodeURIComponent('لم يكتمل الربط'));
    try {
      const p = { client_id: env('META_APP_ID'), client_secret: env('META_APP_SECRET') };
      const short = await G('GET', 'oauth/access_token', { ...p, redirect_uri: cbUrl(req, 'meta'), code: String(req.query.code) });
      const long = await G('GET', 'oauth/access_token', { ...p, grant_type: 'fb_exchange_token', fb_exchange_token: short.access_token });
      const tok = long.access_token || short.access_token;
      const exp = long.expires_in ? new Date(Date.now() + long.expires_in * 1000).toISOString() : null;
      q.run(`INSERT INTO wakala_ad_accounts(project_id, platform, token_enc, expires_at, by_user) VALUES (?, 'meta', ?, ?, ?)
        ON CONFLICT(project_id, platform) DO UPDATE SET token_enc = excluded.token_enc, expires_at = excluded.expires_at, by_user = excluded.by_user`, c.p.id, ADS.encrypt(tok), exp, req.user.id);
      audit(req.user.id, 'wakala_ads_connect', { project: c.p.id, platform: 'meta' });
      res.redirect(`/wakala/dashboard/ads/meta-account?p=${c.p.id}`);
    } catch (e) { res.redirect(back + '&err=' + encodeURIComponent(e.message)); }
  });
  r.get('/wakala/dashboard/ads/meta-account', async (req, res) => {
    const c = C.ctxFor(req);
    if (!c) return res.redirect('/wakala/dashboard');
    const a = acct(c.p.id, 'meta');
    if (!a) return res.redirect('/wakala/dashboard/ads?p=' + c.p.id);
    C.noStore(res);
    try {
      const token = ADS.decrypt(a.token_enc);
      const [accs, pages] = await Promise.all([G('GET', 'me/adaccounts', { fields: 'id,name,currency,account_status', limit: 50 }, token), G('GET', 'me/accounts', { fields: 'id,name', limit: 50 }, token)]);
      let pixels = [];
      const cur = a.account_id || (accs.data && accs.data[0] && accs.data[0].id);
      if (cur) pixels = (await G('GET', `${cur}/adspixels`, { fields: 'id,name', limit: 50 }, token).catch(() => ({ data: [] }))).data || [];
      res.send(C.page(req, c, 'ads', 'اختيار الحساب', `<form class="card" method="post" action="/wakala/dash/ads/meta/account?p=${c.p.id}"><input type="hidden" name="_csrf" value="${h(req.csrf || '')}">
        <h1>اختيار الحساب الإعلاني والصفحة</h1>
        <label class="f">الحساب الإعلاني<select name="account" required>${(accs.data || []).map(x => `<option value="${h(x.id)}|${h(x.currency)}|${h(x.name)}"${a.account_id === x.id ? ' selected' : ''}>${h(x.name)} (${h(x.currency)})</option>`).join('')}</select></label>
        <label class="f">صفحة فيسبوك التي ستظهر في الإعلان<select name="page" required>${(pages.data || []).map(x => `<option value="${h(x.id)}|${h(x.name)}"${a.page_id === x.id ? ' selected' : ''}>${h(x.name)}</option>`).join('')}</select></label>
        <label class="f">البكسل (لحملات المبيعات)<select name="pixel"><option value="">بدون بكسل (حملة زيارات)</option>${pixels.map(x => `<option value="${h(x.id)}"${a.pixel_id === x.id ? ' selected' : ''}>${h(x.name)} · ${h(x.id)}</option>`).join('')}</select></label>
        ${!(accs.data || []).length ? '<p class="alert">لم نجد أي حساب إعلاني في حساب فيسبوك هذا.</p>' : ''}
        <button class="btn">حفظ</button></form>`));
    } catch (e) { res.redirect(`/wakala/dashboard/ads?p=${c.p.id}&err=${encodeURIComponent(e.message)}`); }
  });
  r.post('/wakala/dash/ads/meta/account', (req, res) => {
    const c = C.ctxFor(req);
    if (!c) return res.redirect('/wakala/dashboard');
    const [id, cur, ...nm] = String(req.body.account || '').split('|');
    const [pg, ...pn] = String(req.body.page || '').split('|');
    const px = String(req.body.pixel || '');
    if (!/^act_\d+$/.test(id) || !/^\d+$/.test(pg) || (px && !/^\d+$/.test(px))) return res.redirect(`/wakala/dashboard/ads?p=${c.p.id}&err=${encodeURIComponent('الاختيار غير صحيح')}`);
    q.run("UPDATE wakala_ad_accounts SET account_id = ?, currency = ?, account_name = ?, page_id = ?, page_name = ?, pixel_id = ? WHERE project_id = ? AND platform = 'meta'",
      id, C.clip(cur, 8), C.clip(nm.join('|'), 120), pg, C.clip(pn.join('|'), 120), px || null, c.p.id);
    res.redirect(`/wakala/dashboard/ads?p=${c.p.id}&ok=${encodeURIComponent('تم حفظ الحساب الإعلاني')}`);
  });
  // ربط TikTok
  r.get('/wakala/dash/ads/tiktok/connect', (req, res) => {
    const c = C.ctxFor(req);
    if (!c || !ADS.tiktokEnabled()) return res.redirect('/wakala/dashboard/ads' + (c ? '?p=' + c.p.id : ''));
    const u = new URL('https://business-api.tiktok.com/portal/auth');
    u.searchParams.set('app_id', env('TIKTOK_APP_ID'));
    u.searchParams.set('redirect_uri', cbUrl(req, 'tiktok'));
    u.searchParams.set('state', stateFor(req.user.id, c.p.id, 'tiktok'));
    res.redirect(u.toString());
  });
  r.get('/wakala/dash/ads/tiktok/callback', async (req, res) => {
    const pid = req.user ? checkState(req.query.state, req.user.id, 'tiktok') : 0;
    const c = pid && C.ctxFor(req, pid);
    const code = req.query.auth_code || req.query.code;
    const back = `/wakala/dashboard/ads?p=${pid || ''}`;
    if (!c || !code) return res.redirect(back + '&err=' + encodeURIComponent('لم يكتمل الربط'));
    try {
      const rr = await fetch('https://business-api.tiktok.com/open_api/v1.3/oauth2/access_token/', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ app_id: env('TIKTOK_APP_ID'), secret: env('TIKTOK_APP_SECRET'), auth_code: String(code) }) });
      const j = await rr.json().catch(() => ({}));
      if (j.code !== 0) throw new Error('TikTok: ' + (j.message || rr.status));
      const advs = (j.data && j.data.advertiser_ids) || [];
      q.run(`INSERT INTO wakala_ad_accounts(project_id, platform, token_enc, account_id, advertisers, by_user) VALUES (?, 'tiktok', ?, ?, ?, ?)
        ON CONFLICT(project_id, platform) DO UPDATE SET token_enc = excluded.token_enc, account_id = excluded.account_id, advertisers = excluded.advertisers`, c.p.id, ADS.encrypt(j.data.access_token), String(advs[0] || ''), JSON.stringify(advs), req.user.id);
      audit(req.user.id, 'wakala_ads_connect', { project: c.p.id, platform: 'tiktok' });
      res.redirect(back + '&ok=' + encodeURIComponent('تم ربط TikTok'));
    } catch (e) { res.redirect(back + '&err=' + encodeURIComponent(e.message)); }
  });
  const need = (req, res) => { const c = C.ctxFor(req); if (!c) { res.status(403).json({ ok: false, error: 'ليست لديك صلاحية الوصول' }); return null; } return c; };
  r.post('/wakala/dash/api/ads/disconnect', express.json({ limit: '5kb' }), (req, res) => {
    const c = need(req, res); if (!c) return;
    q.run('DELETE FROM wakala_ad_accounts WHERE project_id = ? AND platform = ?', c.p.id, req.body.platform === 'tiktok' ? 'tiktok' : 'meta');
    res.json({ ok: true });
  });
  r.post('/wakala/dash/api/ads/new', express.json({ limit: '50kb' }), (req, res) => {
    const c = need(req, res); if (!c) return;
    const a = acct(c.p.id, 'meta');
    if (!c.st || !a || !a.account_id || !a.page_id) return res.status(400).json({ ok: false, error: 'اربط Meta واختر الحساب الإعلاني والصفحة أولًا' });
    const b = req.body || {};
    const budget = Number(b.daily_budget), amin = Math.max(18, Math.min(65, Number(b.age_min) || 18)), amax = Math.max(amin, Math.min(65, Number(b.age_max) || 65));
    if (!(budget >= 1 && budget <= 1e6)) return res.status(400).json({ ok: false, error: 'الميزانية غير صحيحة' });
    if (!/^https:\/\//.test(String(b.link || ''))) return res.status(400).json({ ok: false, error: 'يجب أن يبدأ الرابط بـ https://' });
    if (!C.clip(b.primary_text, 2000) || !C.clip(b.headline, 120)) return res.status(400).json({ ok: false, error: 'اكتب النص الرئيسي وعنوان الإعلان' });
    const allowed = new Map(mediaChoices(c).map(m => [m.kind + ':' + m.file, m]));
    const media = (Array.isArray(b.media) ? b.media : []).map(k => allowed.get(String(k))).filter(Boolean).slice(0, 5).map(m => ({ kind: m.kind, file: m.file }));
    if (!media.length) return res.status(400).json({ ok: false, error: 'اختر صورة أو فيديو' });
    if (media.some(m => m.kind === 'video') && !media.some(m => m.kind === 'image')) return res.status(400).json({ ok: false, error: 'مع الفيديو، اختر صورة واحدة على الأقل لتكون غلافًا له' });
    const country = COUNTRIES.some(([k]) => k === b.country) ? b.country : 'MA';
    const ins = q.run(`INSERT INTO wakala_ad_camps(project_id, platform, name, objective, daily_budget, country, age_min, age_max, gender, link, primary_text, headline, media, by_user) VALUES (?, 'meta', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      c.p.id, C.clip(b.name, 100) || c.p.business_name, a.pixel_id ? 'sales' : 'traffic', budget, country, amin, amax, ['female', 'male'].includes(b.gender) ? b.gender : 'all',
      C.clip(b.link, 500), C.clip(b.primary_text, 2000), C.clip(b.headline, 120), JSON.stringify(media), req.user.id);
    const id = Number(ins.lastInsertRowid);
    audit(req.user.id, 'wakala_ad_create', { project: c.p.id, camp: id });
    launch(id, c.st, a, req);
    res.json({ ok: true, id });
  });
  // شغل / وقف: كيبدل الحالة ديال الحملة، المجموعة والإعلانات
  r.post('/wakala/dash/api/ads/:id/status', express.json({ limit: '5kb' }), async (req, res) => {
    const c = need(req, res); if (!c) return;
    const x = q.get('SELECT * FROM wakala_ad_camps WHERE id = ? AND project_id = ?', Number(req.params.id) || 0, c.p.id);
    const a = acct(c.p.id, 'meta');
    const ext = x && C.json(x.ext, null);
    if (!x || !a || !ext || !ext.campaign_id) return res.status(404).json({ ok: false, error: 'الحملة غير موجودة' });
    const to = req.body.status === 'ACTIVE' ? 'ACTIVE' : 'PAUSED';
    try {
      const token = ADS.decrypt(a.token_enc);
      for (const id of [...(ext.ads || []), ext.adset_id, ext.campaign_id].filter(Boolean)) await G('POST', id, { status: to }, token);
      q.run("UPDATE wakala_ad_camps SET status = ?, updated_at = datetime('now') WHERE id = ?", to === 'ACTIVE' ? 'active' : 'stopped', x.id);
      audit(req.user.id, 'wakala_ad_status', { camp: x.id, to });
      res.json({ ok: true });
    } catch (e) { res.status(400).json({ ok: false, error: e.message }); }
  });
};
