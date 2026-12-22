'use strict';
// رادار المنتجات: الإدارة وحدها. لكل نيش، Claude/الخادم كيقلب فـ Meta Ad Library (عبر Apify)
// على إعلانات جديدة (أقل من max_age_days) ومكررة (min_duplicates أو أكثر)، كيعطي نقطة /100،
// وكيخلي أحسن «pick» منتجات بالتصاور والفيديو ورابط الستور ورابط الإعلان.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { q, tx, setting, audit } = require('./db');
const L = require('./logic');
const S = require('./storage');
const AI = require('./ai');

const env = k => (process.env[k] || '').trim();
const apifyEnabled = () => !!env('APIFY_TOKEN');
const COST_PER_AD = 0.0058; // سعر Apify لكل إعلان (الخطة المجانية)
const admin = () => q.get("SELECT id FROM users WHERE role = 'admin' ORDER BY id LIMIT 1");
const kw = n => String(n.keywords || '').split('\n').map(s => s.trim()).filter(Boolean).slice(0, 10);

function libraryUrl(country, keyword) {
  const p = new URLSearchParams({ active_status: 'active', ad_type: 'all', country, is_targeted_country: 'false', media_type: 'video', q: keyword, search_type: 'keyword_unordered' });
  return `https://www.facebook.com/ads/library/?${p.toString()}`;
}
const estimate = n => Math.round(kw(n).length * (Number(n.per_keyword) || 30) * COST_PER_AD * 100) / 100;

const pick = (o, ...keys) => { for (const k of keys) { const v = k.split('.').reduce((x, y) => (x == null ? x : x[y]), o); if (v != null && v !== '') return v; } return null; };
const https = u => (typeof u === 'string' && (/^https:\/\//.test(u) || (env('ALLOW_HTTP_MEDIA') && /^http:\/\//.test(u))) ? u : '');

// تحويل إعلان من Apify لشكل موحّد
function normalize(a) {
  const snap = a.snapshot || {};
  const cards = Array.isArray(snap.cards) ? snap.cards : [];
  const start = Number(pick(a, 'startDate', 'start_date')) || Date.parse(pick(a, 'startDateFormatted', 'start_date_formatted') || '') / 1000 || 0;
  const images = [
    ...(Array.isArray(snap.images) ? snap.images : []).map(i => pick(i, 'originalImageUrl', 'original_image_url', 'resizedImageUrl')),
    ...(Array.isArray(snap.videos) ? snap.videos : []).map(v => pick(v, 'videoPreviewImageUrl', 'video_preview_image_url')),
    ...cards.map(c => pick(c, 'originalImageUrl', 'original_image_url', 'videoPreviewImageUrl')),
  ].map(https).filter(Boolean);
  const video = https(pick(snap, 'videos.0.videoHdUrl', 'videos.0.video_hd_url', 'videos.0.videoSdUrl', 'videos.0.video_sd_url') || pick(cards[0] || {}, 'videoHdUrl', 'videoSdUrl') || '');
  const id = String(pick(a, 'adArchiveID', 'adArchiveId', 'ad_archive_id', 'adId') || '');
  // مازال خدام ولا وقف: Meta كيرجع isActive وتاريخ النهاية
  const act = pick(a, 'isActive', 'is_active');
  const end = Number(pick(a, 'endDate', 'end_date')) || Date.parse(pick(a, 'endDateFormatted', 'end_date_formatted') || '') / 1000 || 0;
  return {
    id, collation: String(pick(a, 'collationID', 'collationId', 'collation_id') || id),
    page: String(pick(a, 'pageName', 'page_name', 'snapshot.page_name', 'snapshot.pageName') || ''),
    title: String(pick(snap, 'title', 'cards.0.title') || '').slice(0, 200),
    body: String(pick(snap, 'body.text', 'body.markup.__html', 'cards.0.body') || '').replace(/<[^>]+>/g, ' ').slice(0, 600),
    store: https(pick(snap, 'linkUrl', 'link_url', 'cards.0.linkUrl', 'cards.0.link_url') || ''),
    start: start ? new Date(start * 1000).toISOString() : '',
    dups: Number(pick(a, 'collationCount', 'collation_count')) || 1,
    images: [...new Set(images)].slice(0, 6), video,
    active: act == null ? null : (act === true || act === 'true' || act === 1 ? 1 : 0),
    end: end ? new Date(end * 1000).toISOString() : '',
  };
}

// النقطة: الجدة 40، التكرار 40، الفيديو 10، رابط الستور 10
function score(ad, niche, now = Date.now()) {
  const maxAge = Number(niche.max_age_days) || 7, minDup = Number(niche.min_duplicates) || 3;
  const age = ad.start ? (now - Date.parse(ad.start)) / 86400e3 : Infinity;
  const passes = age <= maxAge && ad.dups >= minDup && !!ad.id && ad.active !== 0;
  const s = Math.round(40 * Math.max(0, 1 - age / maxAge) + Math.min(40, 40 * ad.dups / (minDup * 3)) + (ad.video ? 10 : 0) + (ad.store ? 10 : 0));
  return { age: Math.round(age * 10) / 10, passes, score: Math.min(100, s) };
}

// يختار أحسن الإعلانات: كيحيد النسخ ديال نفس الكرياتيف ونفس الستور
// فلتر الستايل: الإعلان خاصو يذكر نوع اللباس ديالنا، ما يكونش من الكلمات الممنوعة،
// ويكون عندو رابط صفحة منتج فمتجر (ماشي إنستغرام ولا واتساب ولا خريطة محل ولا شخص عادي)
const SOCIAL = /(^|\.)(instagram\.com|facebook\.com|fb\.com|wa\.me|whatsapp\.com|google\.[a-z.]+|goo\.gl|maps\.app\.goo\.gl|tiktok\.com|linktr\.ee|t\.me)$/i;
const words = s => String(s || '').split(/[\n,،]+/).map(w => w.trim().toLocaleLowerCase('tr')).filter(Boolean);
function styleOk(ad, niche) {
  const text = `${ad.title} ${ad.body} ${ad.store} ${ad.page}`.toLocaleLowerCase('tr');
  const inc = words(niche.include_words), exc = words(niche.exclude_words);
  if (inc.length && !inc.some(w => text.includes(w))) return 'style';
  if (exc.some(w => text.includes(w))) return 'excluded';
  if (Number(niche.require_store ?? 1)) {
    let u; try { u = new URL(ad.store); } catch { return 'no_store'; }
    if (SOCIAL.test(u.hostname) || u.pathname.replace(/\/+$/, '') === '') return 'no_store';
  }
  return '';
}
function rank(items, niche, now = Date.now()) {
  const seen = new Set(), out = [];
  for (const it of items.map(normalize).map(a => ({ ...a, ...score(a, niche, now) })).filter(a => a.passes && !styleOk(a, niche)).sort((x, y) => y.score - x.score || y.dups - x.dups)) {
    const key = it.collation + '|' + (it.store ? new URL(it.store).hostname + new URL(it.store).pathname : '');
    if (seen.has(it.collation) || seen.has(key)) continue;
    seen.add(it.collation); seen.add(key); out.push(it);
    if (out.length >= (Number(niche.pick) || 5)) break;
  }
  return out;
}


// فحص الستايل بالصورة (Claude): كنقارن صورة الإعلان مع صور موديلات الكتالوغ، وكنخليو غير اللي كيشبهوهم
async function imgB64(url) {
  try { const r = await fetch(url); const type = (r.headers.get('content-type') || '').split(';')[0];
    if (!r.ok || !/^image\/(jpeg|png|webp)$/.test(type)) return null; const buf = Buffer.from(await r.arrayBuffer()); return buf.length < 4.5e6 ? { type, data: buf.toString('base64') } : null; } catch { return null; }
}
function catalogRefs(k = 6) {
  const out = [];
  for (const c of q.all("SELECT c.file, c.original_name FROM creatives c JOIN products p ON p.id = c.product_id WHERE p.status = 'active' AND c.kind = 'image' GROUP BY c.product_id ORDER BY p.id DESC LIMIT ?", k)) {
    try { const buf = fs.readFileSync(path.join(S.UP, c.file)); if (buf.length < 4.5e6) out.push({ type: /\.png$/i.test(c.file) ? 'image/png' : /\.webp$/i.test(c.file) ? 'image/webp' : 'image/jpeg', data: buf.toString('base64') }); } catch {}
  }
  return out;
}
async function styleMatch(cands, niche) {
  if (!AI.textEnabled() || !cands.length) return cands;
  const refs = catalogRefs(); if (!refs.length) return cands;
  const content = [{ type: 'text', text: `هادو صور موديلات الكتالوغ ديالنا (${refs.length}). من بعدهم صور إعلانات. لكل إعلان قول واش اللباس من نفس الستايل (نفس نوع القطعة: بانشو، كاب، معطف طويل، شال، طقم؛ لباس نسائي محتشم وراقي)، وواش الصورة ديال منتج معروض للبيع بشكل احترافي، ماشي محل تجاري عادي ولا شخص عادي. أرجع JSON فقط: {"results":[{"n":1,"match":true,"why":"..."}]}` }];
  for (const r of refs) content.push({ type: 'image', source: { type: 'base64', media_type: r.type, data: r.data } });
  const list = [];
  for (const c of cands.slice(0, 15)) { const im = c.images[0] && await imgB64(c.images[0]); if (!im) continue; list.push(c); content.push({ type: 'text', text: `إعلان #${list.length}: ${c.title} ${c.body.slice(0, 160)}` }, { type: 'image', source: { type: 'base64', media_type: im.type, data: im.data } }); }
  if (!list.length) return cands;
  try {
    const res = await AI.client().beta.messages.create({ model: setting('ai_text_model') || 'claude-opus-5-5', max_tokens: 3000, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default', output_config: { effort: 'low' },
      system: 'أنت خبير موضة نسائية. أجب بكائن JSON واحد فقط.', messages: [{ role: 'user', content }] });
    if (res.stop_reason === 'refusal') return cands;
    const m = res.content.filter(b => b.type === 'text').map(b => b.text).join('').match(/\{[\s\S]*\}/);
    const ok = new Set((JSON.parse(m[0]).results || []).filter(r => r.match).map(r => Number(r.n)));
    return list.filter((c, i) => ok.has(i + 1));
  } catch { return cands; }
}

async function fetchAds(niche) {
  if (!apifyEnabled()) throw new Error('الرادار كيحتاج APIFY_TOKEN فإعدادات الخادم');
  const words = kw(niche); if (!words.length) throw new Error('زيد كلمات البحث للنيش');
  const actor = setting('radar_actor') || 'apify~facebook-ads-scraper';
  const body = { startUrls: words.map(w => ({ url: libraryUrl(niche.country || 'TR', w), userData: { keyword: w } })), resultsLimit: Math.min(100, Number(niche.per_keyword) || 30), activeStatus: 'active', sorting: 'relevancy_monthly_grouped', onlyAdsNewerThan: `${Number(niche.max_age_days) || 7} days` };
  const res = await fetch(`${env('APIFY_API_BASE') || 'https://api.apify.com/v2'}/acts/${encodeURIComponent(actor)}/run-sync-get-dataset-items?timeout=290&clean=true`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${env('APIFY_TOKEN')}` }, body: JSON.stringify(body),
  });
  if (res.status === 402 || res.status === 403) throw new Error('حساب Apify ما فيهش كريدي كافي، ولا الخطة ما كتسمحش');
  if (!res.ok) throw new Error(`Apify رجع خطأ (${res.status})`);
  const items = await res.json();
  return Array.isArray(items) ? items : [];
}

async function download(url, kind, ownerId) {
  try { return await S.saveFromUrl({ ownerId, kind, source: 'radar', url }); } catch { return null; }
}

const running = new Set();
async function runNiche(nicheId) {
  const niche = q.get('SELECT * FROM niches WHERE id = ?', nicheId);
  if (!niche) throw new Error('النيش غير موجود');
  if (running.has(niche.id)) throw new Error('الرادار خدام دابا على هاد النيش');
  running.add(niche.id);
  try {
    const raw = await fetchAds(niche);
    const top = (await styleMatch(rank(raw, { ...niche, pick: 15 }), niche)).slice(0, Number(niche.pick) || 5);
    const a = admin(), day = new Date().toISOString().slice(0, 10);
    let added = 0;
    for (const it of top) {
      if (q.get('SELECT id FROM radar_items WHERE niche_id = ? AND ad_id = ?', niche.id, it.id)) continue;
      const imgs = [];
      for (const u of it.images.slice(0, 4)) { const as = await download(u, 'image', a && a.id); if (as) imgs.push(as.id); }
      const vid = it.video ? await download(it.video, 'video', a && a.id) : null;
      q.run(`INSERT INTO radar_items(niche_id, ad_id, page_name, title, body, store_url, ad_url, started_at, age_days, duplicates, score, image_urls, video_url, image_assets, video_asset, run_date, is_active, ended_at)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`, niche.id, it.id, it.page, it.title, it.body, it.store, `https://www.facebook.com/ads/library/?id=${encodeURIComponent(it.id)}`,
        it.start, it.age, it.dups, it.score, JSON.stringify(it.images), it.video, JSON.stringify(imgs), vid ? vid.id : null, day, it.active == null ? 1 : it.active, it.end || null);
      added++;
    }
    q.run("UPDATE niches SET last_run = datetime('now') WHERE id = ?", niche.id);
    audit('system', 'radar_run', { niche: niche.id, ads: raw.length, passed: top.length, added });
    if (added) L.notifyRole('admin', `رادار المنتجات: ${added} منتجات جداد فـ «${niche.name}»`, 'راجعهم وزيد اللي عجبك للكتالوغ', '/admin/radar');
    return { ads: raw.length, passed: top.length, added };
  } finally { running.delete(niche.id); }
}

// «أضف إلى الكتالوغ»: موديل معروض، كل مقاس ولون فيه radar_default_stock حبة، والتصاور والفيديو فالمكتبة
async function addToCatalog(itemId, b, userId) {
  const it = q.get("SELECT * FROM radar_items WHERE id = ? AND status = 'new'", itemId);
  if (!it) throw new Error('المنتج غير موجود ولا تزاد من قبل');
  const fac = q.get("SELECT id FROM users WHERE id = ? AND role = 'factory'", Number(b.factory_id) || 0);
  if (!fac) throw new Error('اختر المعمل');
  const fp = Number(b.factory_price) || 0, wp = Number(b.wholesale_price) || 0;
  if (fp <= 0 || wp <= 0) throw new Error('حدد ثمن المعمل وثمن الجملة');
  const sizes = String(b.sizes || '').split(/[,،\s]+/).map(s => s.trim()).filter(Boolean).slice(0, 10);
  const colors = String(b.colors || '').split(/[,،]+/).map(s => s.trim()).filter(Boolean).slice(0, 8);
  if (!sizes.length || !colors.length) throw new Error('حدد المقاسات والألوان');
  const stock = Math.max(0, Math.min(10000, Number(b.stock_per_variant) || Number(setting('radar_default_stock')) || 25));
  const code = 'RD' + crypto.randomBytes(3).toString('hex').toUpperCase();
  const pid = tx(() => {
    const vert = require('./markets').VERTICALS[b.vertical] ? b.vertical : 'clothing';
    const p = Number(q.run(`INSERT INTO products(owner_id, owner_type, name, code, category, description, factory_price, wholesale_price, suggested_price, status, stage, vertical)
      VALUES (?, 'factory', ?, ?, ?, ?, ?, ?, ?, 'active', 'catalog', ?)`, fac.id, String(b.name || it.title || 'موديل').slice(0, 80), code, String(b.category || '').slice(0, 40),
      String(b.description || '').slice(0, 2000), fp, wp, Number(b.suggested_price) || null, vert).lastInsertRowid);
    let k = 0;
    for (const c of colors) for (const s of sizes) q.run('INSERT INTO variants(product_id, size, color, sku, stock) VALUES (?,?,?,?,?)', p, s, c, `${code}-${++k}`, stock);
    q.run("UPDATE radar_items SET status = 'added', product_id = ? WHERE id = ?", p, it.id);
    return p;
  });
  const ids = [...JSON.parse(it.image_assets || '[]'), ...(it.video_asset ? [it.video_asset] : [])];
  for (const id of ids) {
    const as = q.get('SELECT * FROM assets WHERE id = ?', id); if (!as) continue;
    const kind = as.kind === 'video' ? 'video' : 'image';
    const ext = kind === 'video' ? '.mp4' : (as.mime || '').includes('png') ? '.png' : (as.mime || '').includes('webp') ? '.webp' : '.jpg';
    const name = `radar-${Date.now()}-${crypto.randomBytes(4).toString('hex')}${ext}`;
    try {
      if (as.file) fs.copyFileSync(path.join(S.UP, as.file), path.join(S.UP, name));
      else if (as.url) { const r = await fetch(as.url); if (!r.ok) continue; fs.writeFileSync(path.join(S.UP, name), Buffer.from(await r.arrayBuffer())); }
      else continue;
      q.run('INSERT INTO creatives(product_id, kind, file, original_name, size, uploaded_by) VALUES (?,?,?,?,?,?)', pid, kind, name, name, fs.statSync(path.join(S.UP, name)).size, userId);
    } catch { /* ملف واحد ما تنقلش، نكملو */ }
  }
  audit(userId, 'radar_add', { item: it.id, product: pid });
  for (const m of q.all("SELECT id FROM users WHERE role = 'marketer' AND status = 'active'")) L.notify(m.id, 'موديل جديد فالكتالوغ', String(b.name || it.title || ''), `/m/catalog/${pid}`);
  return pid;
}

function dismiss(itemId) { q.run("UPDATE radar_items SET status = 'dismissed' WHERE id = ? AND status = 'new'", itemId); }

// كل نهار: النيشات اللي فيها auto_daily
async function dailyTick() {
  if (!apifyEnabled()) return;
  const day = new Date().toISOString().slice(0, 10);
  for (const n of q.all('SELECT * FROM niches WHERE active = 1 AND auto_daily = 1')) {
    if (String(n.last_run || '').slice(0, 10) === day) continue;
    try { await runNiche(n.id); } catch (e) { console.error('radar', n.id, e.message); }
  }
}
function startDaily() { setInterval(() => dailyTick().catch(() => {}), 30 * 60e3).unref(); }

module.exports = { styleOk, apifyEnabled, estimate, libraryUrl, normalize, score, rank, runNiche, addToCatalog, dismiss, startDaily, COST_PER_AD, kw };
