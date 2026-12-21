'use strict';
// الإطلاق بزر واحد: صور وفيديوهات جديدة خاصة بالمسوّق + صفحة هبوط + نشر + إعلان متوقف (اختياري).
// صور مكتبة الموديل تُستعمل فقط كمرجع للقماش واللون، ولا تُضاف إلى الصفحة.
const crypto = require('node:crypto');
const { q, setting, audit } = require('./db');
const L = require('./logic');
const S = require('./storage');
const AI = require('./ai');
const LP = require('./lp');

const STATUS = {
  generating: ['قيد التوليد', 'blue'], ready: ['جاهز للنشر', 'amber'], published: ['منشور', 'green'], failed: ['لم يكتمل', 'red'],
};
const PHOTO_CHOICES = [3, 5, 8];
const VIDEO_CHOICES = [0, 1, 2];
const RESERVED = ['www', 'app', 'api', 'admin', 'mail', 'static'];

const SCENES = [
  'walking in a sunny Moroccan street with old doors behind her',
  'standing at home next to a window with soft daylight',
  'sitting in a modern cafe, relaxed pose',
  'in a green garden in the afternoon',
  'in a clean bright studio with soft light, full body',
  'on a rooftop at golden hour',
  'in a shopping street, looking at the camera and smiling',
  'by the sea on a calm day',
];
const MOVES = [
  'The woman walks slowly toward the camera and turns to show the outfit, natural handheld phone video',
  'The woman turns slowly 360 degrees to show the outfit from every side, steady phone video',
];

function fakeReq(base) {
  try { const u = new URL(base); return { protocol: u.protocol.replace(':', ''), get: () => u.host }; } catch { return null; }
}
function talents(ids) {
  const all = q.all(`SELECT t.id, t.name, a.id aid, a.key, a.url, a.file FROM talent_photos t JOIN assets a ON a.id = t.asset_id
    WHERE t.active = 1 AND t.consent = 1 ORDER BY t.id`);
  if (!ids) return all;
  const want = new Set(ids.map(Number));
  return all.filter(t => want.has(t.id));
}
function refImages(productId) {
  return q.all("SELECT id FROM creatives WHERE product_id = ? AND kind = 'image' ORDER BY id", productId);
}
function quote(photos, videos) {
  const text = AI.priceFor('text'), image = AI.priceFor('image'), video = AI.priceFor('video');
  return { text, image, video, total: text + photos * image + videos * video, currency: setting('currency'), billing: setting('ai_billing') };
}
const subOk = s => /^[a-z0-9](?:[a-z0-9-]{1,28})[a-z0-9]$/.test(s) && !RESERVED.includes(s);
function slugFor(p) {
  const base = String(p.code || p.name || '').toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_]+/g, '-').replace(/-+/g, '-').slice(0, 30);
  return `${base || 'p'}-${crypto.randomBytes(3).toString('hex')}`;
}

// اختيار الدومين: دومين موجود، أو دومين فرعي جديد، أو رابط المنصة
function pickDomain(userId, { domainId, sub }) {
  if (domainId) {
    const d = q.get('SELECT * FROM domains WHERE id = ? AND marketer_id = ? AND verified = 1', Number(domainId), userId);
    if (!d) throw new Error('الدومين غير متاح');
    return d.id;
  }
  const base = setting('lp_base_domain');
  sub = String(sub || '').toLowerCase().trim();
  if (sub && base) {
    if (!subOk(sub)) throw new Error('اسم الرابط: حروف لاتينية صغيرة وأرقام و - فقط (3 إلى 30)');
    const host = `${sub}.${base}`;
    const ex = q.get('SELECT * FROM domains WHERE host = ?', host);
    if (ex && ex.marketer_id !== userId) throw new Error('اسم الرابط محجوز لمسوّق آخر، اختر اسماً آخر');
    if (ex) return ex.id;
    return Number(q.run("INSERT INTO domains(marketer_id, host, kind, verify_token, verified) VALUES (?,?,'subdomain',?,1)", userId, host, L.genToken(8)).lastInsertRowid);
  }
  const d = q.get('SELECT id FROM domains WHERE marketer_id = ? AND verified = 1 ORDER BY id LIMIT 1', userId);
  return d ? d.id : null;
}

function validate(user, a) {
  const p = q.get("SELECT * FROM products WHERE id = ? AND status = 'active' AND (owner_type = 'factory' OR owner_id = ?)", Number(a.product_id) || 0, user.id);
  if (!p) throw new Error('الموديل غير متاح');
  const storeName = String(a.store_name || '').trim().slice(0, 40);
  if (!storeName) throw new Error('اكتب اسم المتجر');
  const price = Math.round(Number(a.price) || 0);
  if (price <= 0) throw new Error('اكتب ثمن البيع');
  const photos = PHOTO_CHOICES.includes(Number(a.photos)) ? Number(a.photos) : 5;
  const videos = VIDEO_CHOICES.includes(Number(a.videos)) ? Number(a.videos) : 1;
  const style = LP.STYLES[a.style] ? a.style : 'luxury';
  const lang = LP.LANGS[a.lang] ? a.lang : 'ar';
  const tl = talents([].concat(a.talent_ids || []));
  const adPlatform = a.ad_platform === 'meta' ? 'meta' : null;
  const adBudget = adPlatform ? Math.max(1, Math.round(Number(a.ad_budget) || 10)) : null;
  return { p, storeName, price, offer2: Number(a.offer2_price) || null, photos, videos, style, lang, tl, adPlatform, adBudget, autoPublish: a.auto_publish !== false && a.auto_publish !== '0' };
}

// صور وفيديوهات مكتبة الموديل كما هي (بدون توليد)، مرتبة: الصور ثم الفيديوهات
function libraryMedia(productId, lang) {
  // ملف فيه كتابة بلغة معينة كيبان غير فالصفحات بنفس اللغة
  const all = q.all("SELECT id, kind FROM creatives WHERE product_id = ? AND kind IN ('image','video') AND (lang IS NULL OR lang = ?) ORDER BY id", productId, lang || '');
  return [...all.filter(c => c.kind === 'image'), ...all.filter(c => c.kind === 'video')].map(c => ({ t: c.kind, c: c.id }));
}

async function createLaunch(user, a, req) {
  const v = validate(user, a);
  const lib = a.media_source === 'library' || !AI.mediaEnabled();
  if (lib) return createLibraryLaunch(user, v, a, req);
  if (!AI.mediaEnabled()) throw new Error('توليد الصور والفيديو متوقف حتى تضيف الإدارة مفتاح Higgsfield');
  const refs = refImages(v.p.id);
  if (!refs.length) throw new Error('هذا الموديل ليس له صورة مرجعية بعد');
  const qt = quote(v.photos, v.videos);
  if (qt.billing === 'marketer' && L.balance(user.id) < qt.total) throw new Error(`رصيدك لا يكفي. تكلفة هذا الإطلاق ${qt.total} ${qt.currency}`);
  const domainId = pickDomain(user.id, { domainId: a.domain_id, sub: a.sub });
  const base = S.publicBase(req);

  let gen;
  try { gen = await AI.generateLpContent({ marketerId: user.id, product: v.p, style: v.style, lang: v.lang }); }
  catch (e) { gen = { content: AI.fallbackContent(v.p, v.lang), ai: false }; }
  gen.content.brand = v.storeName;
  gen.content.sticky = true;
  gen.content.animate = true;

  const lpId = Number(q.run(`INSERT INTO landing_pages(marketer_id, product_id, slug, style, lang, title, content_json, media_json, price, offer2_price, domain_id)
    VALUES (?,?,?,?,?,?,?,?,?,?,?)`, user.id, v.p.id, slugFor(v.p), v.style, v.lang, gen.content.headline || v.p.name, JSON.stringify(gen.content), '[]', v.price, v.offer2, domainId).lastInsertRowid);
  const id = Number(q.run(`INSERT INTO launches(marketer_id, product_id, lp_id, store_name, talent_ids, photos, videos, auto_publish, ad_platform, ad_budget, base)
    VALUES (?,?,?,?,?,?,?,?,?,?,?)`, user.id, v.p.id, lpId, v.storeName, JSON.stringify(v.tl.map(t => t.id)), v.photos, v.videos, v.autoPublish ? 1 : 0, v.adPlatform, v.adBudget, base).lastInsertRowid);

  const fr = req || fakeReq(base);
  const who = v.tl.length ? 'the same woman as in the second reference photo (same face and body)' : 'a young Moroccan woman (an AI-generated person, not a real individual)';
  try {
    for (let i = 0; i < v.photos; i++) {
      const t = v.tl.length ? v.tl[i % v.tl.length] : null;
      AI.createMediaJob({
        marketerId: user.id, productId: v.p.id, lpId, kind: 'image', req: fr,
        imageUrl: S.creativeUrl(refs[i % refs.length].id, fr), talentUrl: t ? S.assetUrl(t, fr) : '',
        prompt: `Photorealistic smartphone photo of ${who} wearing exactly the garment from the first reference image (same fabric, color, cut and details), ${SCENES[i % SCENES.length]}, natural light, no text, no watermark, no logo`,
      });
    }
  } catch (e) {
    q.run("UPDATE launches SET status = 'failed', note = ? WHERE id = ?", String(e.message).slice(0, 300), id);
    throw e;
  }
  audit(user.id, 'launch_created', { id, product: v.p.id, photos: v.photos, videos: v.videos });
  setImmediate(() => AI.tick().catch(() => {}));
  return q.get('SELECT * FROM launches WHERE id = ?', id);
}

// الإطلاق بصور الموديل الموجودة: الصفحة تُصنع فوراً وتُنشر إذا كانت الجودة كافية
async function createLibraryLaunch(user, v, a, req) {
  const media = libraryMedia(v.p.id, v.lang);
  if (!media.length) throw new Error('هذا الموديل ليس له صور بعد');
  const domainId = pickDomain(user.id, { domainId: a.domain_id, sub: a.sub });
  const base = S.publicBase(req);
  let gen;
  try { gen = await AI.generateLpContent({ marketerId: user.id, product: v.p, style: v.style, lang: v.lang }); }
  catch (e) { gen = { content: AI.fallbackContent(v.p, v.lang), ai: false }; }
  gen.content.brand = v.storeName;
  gen.content.sticky = true;
  gen.content.animate = true;
  const lpId = Number(q.run(`INSERT INTO landing_pages(marketer_id, product_id, slug, style, lang, title, content_json, media_json, price, offer2_price, domain_id)
    VALUES (?,?,?,?,?,?,?,?,?,?,?)`, user.id, v.p.id, slugFor(v.p), v.style, v.lang, gen.content.headline || v.p.name, JSON.stringify(gen.content), JSON.stringify(media), v.price, v.offer2, domainId).lastInsertRowid);
  const nImg = media.filter(m => m.t === 'image').length, nVid = media.length - nImg;
  const id = Number(q.run(`INSERT INTO launches(marketer_id, product_id, lp_id, store_name, talent_ids, photos, videos, auto_publish, ad_platform, ad_budget, base, media_source)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,'library')`, user.id, v.p.id, lpId, v.storeName, '[]', nImg, nVid, v.autoPublish ? 1 : 0, v.adPlatform, v.adBudget, base).lastInsertRowid);
  audit(user.id, 'launch_created', { id, product: v.p.id, media: 'library' });
  let status = 'ready', note = null;
  const sc = require('./lpcontent').scoreLp(q.get('SELECT * FROM landing_pages WHERE id = ?', lpId));
  if (v.autoPublish && sc.ok) { q.run("UPDATE landing_pages SET status = 'published', updated_at = datetime('now') WHERE id = ?", lpId); status = 'published'; }
  else if (v.autoPublish) note = `ما نشرناش الصفحة: الجودة ${sc.score}/100 والحد ${sc.min}. كمّل الناقص من «تعديل النص والثمن».`;
  q.run("UPDATE launches SET status = ?, note = ?, updated_at = datetime('now') WHERE id = ?", status, note, id);
  if (v.adPlatform === 'meta' && status === 'published') await prepareAd(q.get('SELECT * FROM launches WHERE id = ?', id)).catch(e => q.run('UPDATE launches SET note = ? WHERE id = ?', `الإعلان: ${String(e.message).slice(0, 200)}`, id));
  return q.get('SELECT * FROM launches WHERE id = ?', id);
}

// سبب الفشل بكلام واضح (الرد الأصلي ديال Higgsfield كيبقى فـ ai_jobs.error للإدارة)
function plainMediaError(e) {
  const t = String(e || '');
  if (!t) return '';
  if (/\((401|403)\)|unauthori|invalid.{0,12}key|forbidden/i.test(t)) return 'السبب: مفتاح Higgsfield فإعدادات Render ما مقبولش.';
  if (/\(402\)|credit|balance|insufficient|payment|top.?up|quota/i.test(t)) return 'السبب: رصيد Higgsfield API خاوي. الرصيد ديال API منفصل على الاشتراك ديال الموقع.';
  if (/https|يقرأ Higgsfield/.test(t)) return 'السبب: Higgsfield ما قدرش يقرا صور المنتج من الموقع.';
  if (/\((404|422|400)\)/.test(t)) return 'السبب: Higgsfield رفض اسم النموذج ولا شكل الطلب.';
  if (/انتهت المهلة/.test(t)) return 'السبب: Higgsfield طوّل بزاف وما رجعش الصورة.';
  return `السبب: ${t.slice(0, 160)}`;
}

// كمّل الإطلاق اللي فشل بتصاور الموديل الموجودة
async function useLibrary(user, id) {
  const ln = q.get("SELECT * FROM launches WHERE id = ? AND marketer_id = ?", id, user.id);
  if (!ln) throw new Error('الإطلاق ما كاينش');
  if (ln.status !== 'failed') throw new Error('هاد الإطلاق ما فشلش');
  const lp = q.get('SELECT * FROM landing_pages WHERE id = ?', ln.lp_id);
  const media = libraryMedia(ln.product_id, lp && lp.lang);
  if (!media.length) throw new Error('هاد الموديل ما عندو حتى تصويرة فالمكتبة');
  q.run("UPDATE landing_pages SET media_json = ?, updated_at = datetime('now') WHERE id = ?", JSON.stringify(media), ln.lp_id);
  let status = 'ready', note = null;
  const sc = require('./lpcontent').scoreLp(q.get('SELECT * FROM landing_pages WHERE id = ?', ln.lp_id));
  if (ln.auto_publish && sc.ok) { q.run("UPDATE landing_pages SET status = 'published', updated_at = datetime('now') WHERE id = ?", ln.lp_id); status = 'published'; }
  else if (ln.auto_publish) note = `ما نشرناش الصفحة: الجودة ${sc.score}/100 والحد ${sc.min}. كمّل الناقص من «تعديل النص والثمن».`;
  q.run("UPDATE launches SET status = ?, note = ?, media_source = 'library', photos = ?, videos = ?, updated_at = datetime('now') WHERE id = ?", status, note, media.filter(m => m.t === 'image').length, media.filter(m => m.t !== 'image').length, id);
  audit(user.id, 'launch_library_fallback', { id });
  return q.get('SELECT * FROM launches WHERE id = ?', id);
}

// كل صورة تجهز: تُضاف للصفحة (في ai.js)، ونطلق منها فيديو إذا بقي عدد
async function onJobDone(job, asset) {
  const ln = q.get('SELECT * FROM launches WHERE lp_id = ?', job.lp_id);
  if (!ln) return;
  if (job.kind === 'image' && ln.videos_created < ln.videos) {
    const fr = fakeReq(ln.base);
    q.run("UPDATE launches SET videos_created = videos_created + 1, updated_at = datetime('now') WHERE id = ?", ln.id);
    try {
      AI.createMediaJob({ marketerId: ln.marketer_id, productId: ln.product_id, lpId: ln.lp_id, kind: 'video', req: fr, imageUrl: S.assetUrl(asset, fr), prompt: MOVES[ln.videos_created % MOVES.length] });
    } catch (e) {
      q.run("UPDATE launches SET note = ? WHERE id = ?", `لم يبدأ الفيديو: ${String(e.message).slice(0, 200)}`, ln.id);
    }
  }
  await maybeFinish(ln.id);
}
async function onJobFailed(job) {
  const ln = q.get('SELECT * FROM launches WHERE lp_id = ?', job.lp_id);
  if (ln) await maybeFinish(ln.id);
}

// عندما تنتهي كل المهام: النشر التلقائي ثم تحضير الإعلان
async function maybeFinish(id) {
  const ln = q.get('SELECT * FROM launches WHERE id = ?', id);
  if (!ln || ln.status !== 'generating') return;
  const open = q.get("SELECT COUNT(*) c FROM ai_jobs WHERE lp_id = ? AND status IN ('queued','running')", ln.lp_id).c;
  const imgs = q.get("SELECT COUNT(*) c FROM ai_jobs WHERE lp_id = ? AND kind = 'image' AND status = 'done'", ln.lp_id).c;
  const waitingVideo = ln.videos_created < Math.min(ln.videos, imgs);
  if (open || waitingVideo) return;
  if (!imgs) {
    const err = q.get("SELECT error FROM ai_jobs WHERE lp_id = ? AND status = 'failed' AND error IS NOT NULL ORDER BY id LIMIT 1", ln.lp_id);
    q.run("UPDATE launches SET status = 'failed', note = ?, updated_at = datetime('now') WHERE id = ?", `لم تنجح أي صورة. ${plainMediaError(err && err.error)} المبلغ رجع لرصيدك إذا كان مخصوماً.`, id);
    L.notify(ln.marketer_id, 'لم يكتمل الإطلاق', 'لم تنجح أي صورة', `/m/launches/${id}`);
    return;
  }
  let status = 'ready';
  if (ln.auto_publish) {
    const p = q.get('SELECT status FROM products WHERE id = ?', ln.product_id);
    const sc = require('./lpcontent').scoreLp(q.get('SELECT * FROM landing_pages WHERE id = ?', ln.lp_id));
    if (p && p.status === 'active' && sc.ok) { q.run("UPDATE landing_pages SET status = 'published', updated_at = datetime('now') WHERE id = ?", ln.lp_id); status = 'published'; }
    else if (!sc.ok) q.run('UPDATE launches SET note = ? WHERE id = ?', `ما نشرناش الصفحة: الجودة ${sc.score}/100 والحد ${sc.min}. كمّل الناقص من «تعديل النص والثمن».`, id);
  }
  q.run("UPDATE launches SET status = ?, updated_at = datetime('now') WHERE id = ?", status, id);
  if (ln.ad_platform === 'meta' && !ln.ad_campaign_id && status === 'published') await prepareAd(ln).catch(e => q.run('UPDATE launches SET note = ? WHERE id = ?', `الإعلان: ${String(e.message).slice(0, 200)}`, id));
  L.notify(ln.marketer_id, status === 'published' ? 'الإطلاق جاهز والصفحة منشورة' : 'الصور جاهزة، راجع الصفحة وانشرها', ln.store_name, `/m/launches/${id}`);
}

async function prepareAd(ln) {
  const ADS = require('./ads');
  const lp = q.get('SELECT * FROM landing_pages WHERE id = ?', ln.lp_id);
  const p = q.get('SELECT * FROM products WHERE id = ?', ln.product_id);
  let copy;
  try { copy = await AI.generateAdCopy({ marketerId: ln.marketer_id, product: p, lang: lp.lang, platform: 'meta' }); }
  catch { copy = { primary_text: '', headline: p.name }; }
  const media = JSON.parse(lp.media_json || '[]').slice(0, 5);
  const cid = Number(q.run(`INSERT INTO ad_campaigns(marketer_id, lp_id, platform, name, daily_budget, primary_text, headline, asset_ids) VALUES (?,?,?,?,?,?,?,?)`,
    ln.marketer_id, lp.id, 'meta', `${ln.store_name} · ${p.name}`, ln.ad_budget || 10, copy.primary_text, copy.headline, JSON.stringify(media)).lastInsertRowid);
  q.run('UPDATE launches SET ad_campaign_id = ? WHERE id = ?', cid, ln.id);
  // تُنشأ متوقفة في Meta إذا كان الحساب والبيكسل جاهزين، وإلا تبقى مسودة في المنصة
  await ADS.createPausedMeta(cid, ln.base);
}

function publish(userId, id) {
  const ln = q.get('SELECT * FROM launches WHERE id = ? AND marketer_id = ?', id, userId);
  if (!ln || !ln.lp_id) throw new Error('الإطلاق غير موجود');
  const lp = q.get('SELECT media_json FROM landing_pages WHERE id = ?', ln.lp_id);
  if (!JSON.parse(lp.media_json || '[]').length) throw new Error('لا توجد صور جاهزة بعد');
  require('./lpcontent').assertPublishable(q.get('SELECT * FROM landing_pages WHERE id = ?', ln.lp_id));
  q.run("UPDATE landing_pages SET status = 'published', updated_at = datetime('now') WHERE id = ?", ln.lp_id);
  q.run("UPDATE launches SET status = 'published', updated_at = datetime('now') WHERE id = ?", ln.id);
  return ln;
}

// ملخص إطلاق للعرض أو لـ Claude
function summary(ln, req) {
  const lp = ln.lp_id && q.get('SELECT * FROM landing_pages WHERE id = ?', ln.lp_id);
  const p = q.get('SELECT id, name, code FROM products WHERE id = ?', ln.product_id);
  const jobs = ln.lp_id ? q.all('SELECT kind, status, asset_id FROM ai_jobs WHERE lp_id = ? ORDER BY id', ln.lp_id) : [];
  const cnt = (k, st) => jobs.filter(j => (k === 'image' ? j.kind === 'image' : j.kind !== 'image') && (!st || j.status === st)).length;
  const lib = ln.media_source === 'library';
  const media = lib && lp ? JSON.parse(lp.media_json || '[]').map(m => ({ kind: m.t, src: S.creativeSrc(m.c) }))
    : jobs.filter(j => j.asset_id).map(j => q.get('SELECT * FROM assets WHERE id = ?', j.asset_id)).filter(Boolean).map(a => ({ kind: a.kind, src: S.assetSrc(a) }));
  const dom = lp && lp.domain_id && q.get('SELECT host FROM domains WHERE id = ? AND verified = 1', lp.domain_id);
  const url = lp ? (dom ? `https://${dom.host}/${lp.slug}` : `${S.publicBase(req) || ln.base || ''}/p/${lp.slug}`) : '';
  const camp = ln.ad_campaign_id && q.get('SELECT id, status, daily_budget FROM ad_campaigns WHERE id = ?', ln.ad_campaign_id);
  return {
    id: ln.id, status: ln.status, status_label: (STATUS[ln.status] || [ln.status])[0], store_name: ln.store_name, model: p, note: ln.note,
    media_source: lib ? 'library' : 'ai',
    photos: lib ? { done: ln.photos, total: ln.photos, failed: 0 } : { done: cnt('image', 'done'), total: ln.photos, failed: cnt('image', 'failed') },
    videos: lib ? { done: ln.videos, total: ln.videos, failed: 0 } : { done: cnt('video', 'done'), total: ln.videos, failed: cnt('video', 'failed') },
    lp: lp && { id: lp.id, status: lp.status, url, views: lp.views, orders: lp.orders_count, price: lp.price, style: lp.style, quality: require('./lpcontent').scoreLp(lp).score },
    ad: camp ? { id: camp.id, status: camp.status, daily_budget: camp.daily_budget } : (ln.ad_platform ? { status: 'waiting' } : null),
    media,
    created_at: ln.created_at,
  };
}

module.exports = { libraryMedia, STATUS, PHOTO_CHOICES, VIDEO_CHOICES, talents, refImages, quote, createLaunch, onJobDone, onJobFailed, maybeFinish, useLibrary, plainMediaError, publish, summary, subOk };
