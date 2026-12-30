'use strict';
// Adeli (tryadeli.com): API وحدة لـ Meta Ads و TikTok Ads على الحسابات الإعلانية ديال البائعين.
// - كل بائع عندو «profile» ديالو فـ Adeli، وكيربط الحساب الإعلاني ديالو بنفسو (OAuth ديال Meta/TikTok، ماشي حنا).
// - كل حملة كتتوجد موقفة (paused / disabled)، وما كتصرفش حتى يبرك البائع «طلق».
// - خدام غير إلا كان ADELI_API_KEY فـ Render. بلاش: كيبان «مازال ما مربوط».
// المراجع: tryadeli.com/docs/api/ads/create-campaign · /docs/api/connect · /docs/api/ads/update-status
const crypto = require('node:crypto');
const { q, db } = require('./db');

const env = k => (process.env[k] || '').trim();
const BASE = () => (env('ADELI_URL') || 'https://app.tryadeli.com').replace(/\/$/, '') + '/api/v1';
const ready = () => !!env('ADELI_API_KEY');

db.exec(`CREATE TABLE IF NOT EXISTS adeli_links (
  id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  platform TEXT NOT NULL, profile_id TEXT, session_id TEXT, account_id TEXT, ad_account_id TEXT, ad_account_name TEXT,
  status TEXT NOT NULL DEFAULT 'pending', created_at TEXT NOT NULL DEFAULT (datetime('now')), UNIQUE(user_id, platform))`);
try { db.exec('ALTER TABLE users ADD COLUMN adeli_profile_id TEXT'); } catch {}

async function call(method, path, body, { idem } = {}) {
  if (!ready()) { const e = new Error('Adeli مازال ما مربوط'); e.code = 'not_connected'; throw e; }
  const headers = { Authorization: `Bearer ${env('ADELI_API_KEY')}`, 'Content-Type': 'application/json' };
  if (idem) headers['Idempotency-Key'] = idem;
  const res = await fetch(BASE() + path, { method, headers, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(120e3) });
  const txt = await res.text();
  let j = {}; try { j = txt ? JSON.parse(txt) : {}; } catch { j = { raw: txt.slice(0, 300) }; }
  if (!res.ok) { const e = new Error((j.error && (j.error.message || j.error.code)) || `Adeli ${res.status}`); e.status = res.status; e.code = j.error && j.error.code; e.body = j; throw e; }
  return j;
}

// profile واحد لكل بائع (externalId = رقم الحساب عندنا، باش ما يتعاودش)
async function profileFor(u) {
  const row = q.get('SELECT adeli_profile_id FROM users WHERE id = ?', u.id);
  if (row && row.adeli_profile_id) return row.adeli_profile_id;
  const p = await call('POST', '/profiles', { name: `seller-${u.id}`, externalId: `tajer-${u.id}` }, { idem: `tajer-profile-${u.id}` });
  const id = p.id || (p.profile && p.profile.id);
  q.run('UPDATE users SET adeli_profile_id = ? WHERE id = ?', id, u.id);
  return id;
}

// كيرجع الرابط اللي البائع كيحلو فالمتصفح ديالو باش يربط Meta Ads ولا TikTok Ads
async function startConnect(u, platform, redirectUrl) {
  const pf = { meta: 'meta_ads', tiktok: 'tiktok_ads' }[platform];
  if (!pf) throw new Error('منصة ماشي معروفة');
  const profileId = await profileFor(u);
  const s = await call('POST', `/profiles/${profileId}/connect`, { platform: pf, redirectUrl });
  const sid = s.connectionSessionId || s.id || (s.session && s.session.id);
  q.run(`INSERT INTO adeli_links(user_id, platform, profile_id, session_id, status) VALUES (?,?,?,?, 'pending')
    ON CONFLICT(user_id, platform) DO UPDATE SET profile_id = excluded.profile_id, session_id = excluded.session_id, status = 'pending'`, u.id, platform, profileId, sid);
  return s.authUrl;
}

// من بعد الرجوع: كنتأكدو من السيرفر (ماشي من الرابط)، وكناخدو أول حساب إعلاني
async function finishConnect(u, platform) {
  const l = q.get('SELECT * FROM adeli_links WHERE user_id = ? AND platform = ?', u.id, platform);
  if (!l || !l.session_id) throw new Error('ما كاين حتى ربط بادي');
  const s = await call('GET', `/profiles/${l.profile_id}/connect/${l.session_id}`);
  if (!s.accountId || !['connected', 'processing'].includes(s.status)) {
    q.run("UPDATE adeli_links SET status = ? WHERE id = ?", s.status || 'failed', l.id);
    return { ok: false, status: s.status };
  }
  const acc = await call('GET', `/ads/accounts?accountId=${encodeURIComponent(s.accountId)}&refresh=true`);
  const list = acc.adAccounts || acc.accounts || acc.data || [];
  const a = list[0] || {};
  q.run("UPDATE adeli_links SET account_id = ?, ad_account_id = ?, ad_account_name = ?, status = ? WHERE id = ?",
    s.accountId, a.id || a.adAccountId || null, a.name || null, s.status === 'connected' && a.id ? 'connected' : s.status, l.id);
  return { ok: true, status: s.status, adAccounts: list };
}

function links(userId) {
  const out = {};
  for (const l of q.all('SELECT * FROM adeli_links WHERE user_id = ?', userId)) out[l.platform] = l;
  return out;
}

// رقم المغرب فـ TikTok كناخدوه من Targeting options (ماشي رقم مكتوب باليد)
async function tiktokMorocco(l) {
  const r = await call('GET', `/ads/targeting?accountId=${encodeURIComponent(l.account_id)}&adAccountId=${encodeURIComponent(l.ad_account_id)}&type=locations&goal=traffic`);
  const list = r.locations || r.options || r.data || [];
  const m = list.find(x => /morocco|maroc|المغرب/i.test(x.name || '') && !x.parentId) || list.find(x => /morocco|maroc/i.test(x.name || ''));
  if (!m) throw new Error('ما لقيناش المغرب فـ TikTok targeting');
  return String(m.id || m.locationId);
}

// حملة موقفة من إطلاق: الفيديو/التصويرة ديال الإطلاق، رابط صفحة البيع، الميزانية والمدة
async function createPaused(u, platform, { name, dailyBudget, video, image, cover, text, headline, url, days = 7, ageMin = 18, ageMax = 45 }) {
  const l = links(u.id)[platform];
  if (!l || l.status !== 'connected' || !l.ad_account_id) throw new Error('ربط الحساب الإعلاني ديالك هو اللول');
  const d0 = new Date(Date.now() + 864e5), d1 = new Date(Date.now() + (days + 1) * 864e5);
  const ymd = d => d.toISOString().slice(0, 10);
  let body;
  if (platform === 'tiktok') {
    body = { adAccountId: l.ad_account_id, campaignName: name, goal: 'traffic', dailyBudget, startDate: ymd(d0), endDate: ymd(d1),
      targeting: { locationIds: [await tiktokMorocco(l)] },
      creative: { video: { url: video }, ...(cover ? { coverImage: { url: cover } } : {}), adText: String(text || headline || name).slice(0, 100), callToAction: 'SHOP_NOW', landingPageUrl: url },
      identity: { displayName: String(u.name || name).slice(0, 40), avatar: { url: cover || image } } };
  } else {
    const creative = video ? { type: 'video', video: { url: video }, ...(cover ? { thumbnail: { url: cover } } : {}), body: text, headline, callToAction: 'SHOP_NOW', linkUrl: url }
      : { type: 'image', image: { url: image }, body: text, headline, callToAction: 'SHOP_NOW', linkUrl: url };
    body = { adAccountId: l.ad_account_id, objective: 'traffic', campaignName: name, budget: { type: 'daily', amount: dailyBudget },
      startDate: ymd(d0), targeting: { locations: { countries: ['MA'] }, ageMin, ageMax }, creative };
  }
  const idem = 'tajer-' + crypto.createHash('sha256').update(JSON.stringify(body)).digest('hex').slice(0, 32);
  return call('POST', `/ads/campaigns?accountId=${encodeURIComponent(l.account_id)}`, body, { idem });
}

// «طلق»: كيشعل الحملة اللي كانت موقفة. البائع هو اللي كيبرك.
async function setStatus(u, platform, { objectId, level, recordId, status }) {
  const l = links(u.id)[platform];
  if (!l) throw new Error('الحساب الإعلاني ماشي مربوط');
  return call('PUT', `/ads/status?accountId=${encodeURIComponent(l.account_id)}`, { adAccountId: l.ad_account_id, objectId, level, status, ...(recordId ? { campaignRecordId: recordId } : {}) });
}

module.exports = { ready, call, profileFor, startConnect, finishConnect, links, createPaused, setStatus };
