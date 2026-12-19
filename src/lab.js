'use strict';
// مختبر الترندات: كل نهار نلقاو الموديلات الطالعة فـ TikTok، الذكاء الاصطناعي كيقترح موديلات مستوحاة منها (ماشي نسخة)،
// الإدارة كتوافق وتحدد الثمن والمعمل، المسوّقين كيبيعو بالطلب المسبق، والموديل اللي فات الحد كيمشي للمعمل.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { q, tx, setting, setSetting, audit } = require('./db');
const L = require('./logic');
const S = require('./storage');
const AI = require('./ai');

const env = k => (process.env[k] || '').trim();
const apifyEnabled = () => !!env('APIFY_TOKEN');
const LAB_STAGES = ['lab', 'validated', 'producing'];
const STAGE = { lab: ['فالمختبر', 'blue'], validated: ['نجح، كيتسنى المعمل', 'green'], producing: ['فالخياطة', 'amber'], catalog: ['فالكتالوغ', 'gray'], lab_closed: ['تسد', 'red'] };
const IDEA = { new: ['جديد', 'blue'], approved: ['تقبل', 'green'], rejected: ['ترفض', 'gray'] };
const n = k => Number(setting(k)) || 0;
const lines = k => String(setting(k) || '').split('\n').map(s => s.trim()).filter(Boolean);
const isPre = p => p && LAB_STAGES.includes(p.stage);

function fakeReq(base) {
  try { const u = new URL(base); return { protocol: u.protocol.replace(':', ''), get: () => u.host }; } catch { return null; }
}
const admin = () => q.get("SELECT id FROM users WHERE role = 'admin' ORDER BY id LIMIT 1");

// ───────── 1. الترندات من TikTok (Apify) ─────────
async function fetchTrends() {
  if (!apifyEnabled()) throw new Error('البحث فـ TikTok كيحتاج APIFY_TOKEN فإعدادات الخادم');
  const actor = setting('lab_apify_actor') || 'clockworks~tiktok-scraper';
  const body = { searchQueries: lines('lab_queries').slice(0, 10), searchSection: '/video', videoSearchSorting: 'MOST_LIKED', videoSearchDateFilter: 'PAST_WEEK', resultsPerPage: Math.min(50, n('lab_videos_per_query') || 15), shouldDownloadVideos: false };
  const res = await fetch(`${env('APIFY_API_BASE') || 'https://api.apify.com/v2'}/acts/${encodeURIComponent(actor)}/run-sync-get-dataset-items?timeout=280&clean=true`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${env('APIFY_TOKEN')}` }, body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`Apify رجع خطأ (${res.status})`);
  const items = await res.json();
  const since = Date.now() - (n('lab_days') || 3) * 86400e3;
  const seen = new Set();
  return (Array.isArray(items) ? items : []).filter(v => {
    const t = Date.parse(v.createTimeISO || '') || (v.createTime ? v.createTime * 1000 : 0);
    const url = v.webVideoUrl || '';
    if (!url || seen.has(url) || (t && t < since)) return false;
    seen.add(url); return true;
  }).sort((a, b) => (b.playCount || 0) - (a.playCount || 0)).slice(0, 12).map(v => ({
    url: v.webVideoUrl, plays: v.playCount || 0, likes: v.diggCount || 0, text: String(v.text || '').slice(0, 300),
    cover: (v.videoMeta && (v.videoMeta.coverUrl || v.videoMeta.originalCoverUrl)) || '', date: v.createTimeISO || '', author: (v.authorMeta && v.authorMeta.name) || '',
  }));
}

// ───────── 1ب. الترندات من Instagram (Apify) حسب قواعد البحث ─────────
const listSet = k => String(setting(k) || '').split(/[،,\n]/).map(s => s.trim().toLowerCase()).filter(Boolean);
function igHashtags() {
  return lines('lab_ig_hashtags').slice(0, 12).map(l => { const i = l.search(/[:：]/); const country = i > 0 ? l.slice(0, i).trim() : ''; return { country, tags: (i > 0 ? l.slice(i + 1) : l).split(/[،,]/).map(t => t.trim().replace(/^#/, '').replace(/\s+/g, '')).filter(Boolean).slice(0, 4) }; }).filter(r => r.tags.length);
}
function buyIntent(comments) {
  const words = listSet('lab_buy_words'); const texts = (comments || []).map(c => String((c && (c.text || c)) || '').toLowerCase()).filter(Boolean);
  const hits = texts.filter(t => words.some(w => t.includes(w))).length;
  return { sample: texts.length, hits, share: texts.length ? Math.round(100 * hits / texts.length) : null, examples: texts.filter(t => words.some(w => t.includes(w))).slice(0, 3).map(t => t.slice(0, 120)) };
}
async function fetchInstagram() {
  if (!apifyEnabled()) throw new Error('البحث فـ Instagram كيحتاج APIFY_TOKEN فإعدادات الخادم');
  const rows = igHashtags(); if (!rows.length) throw new Error('زيد الهاشتاغات فإعدادات المختبر');
  const tagCountry = {}; for (const r of rows) for (const t of r.tags) tagCountry[t.toLowerCase()] = r.country;
  const body = { hashtags: Object.keys(tagCountry), resultsType: setting('lab_ig_type') === 'posts' ? 'posts' : 'reels', resultsLimit: Math.min(50, n('lab_videos_per_query') || 15) };
  const actor = setting('lab_ig_actor') || 'apify~instagram-hashtag-scraper';
  const res = await fetch(`${env('APIFY_API_BASE') || 'https://api.apify.com/v2'}/acts/${encodeURIComponent(actor)}/run-sync-get-dataset-items?timeout=280&clean=true`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${env('APIFY_TOKEN')}` }, body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`Apify رجع خطأ (${res.status})`);
  const items = await res.json();
  return filterInstagram(Array.isArray(items) ? items : [], tagCountry);
}
// القواعد: منشور فآخر lab_days أيام، تعليقات أكثر من lab_min_comments، والتعليقات كتسول على الثمن ولا بغاو يطلبو
function filterInstagram(items, tagCountry = {}) {
  const since = Date.now() - (n('lab_days') || 3) * 86400e3, minC = n('lab_min_comments'), minShare = n('lab_min_buy_share');
  const seen = new Set(), out = [];
  for (const v of items) {
    const url = v.url || (v.shortCode ? `https://www.instagram.com/p/${v.shortCode}/` : '');
    const t = Date.parse(v.timestamp || '') || 0, comments = Number(v.commentsCount) || 0;
    if (!url || seen.has(url) || !t || t < since || comments <= minC) continue;
    if (v.type && !/video|reel|clips/i.test(String(v.type)) && setting('lab_ig_type') !== 'posts') continue;
    const bi = buyIntent(v.latestComments);
    if (bi.share !== null && bi.share < minShare) continue;
    seen.add(url);
    const tag = String(v.inputUrl || v.hashtag || '').toLowerCase().split('/').filter(Boolean).pop() || '';
    const caption = String(v.caption || '');
    const country = tagCountry[tag] || Object.entries(tagCountry).find(([k]) => caption.toLowerCase().includes('#' + k))?.[1] || '';
    out.push({ platform: 'instagram', url, comments, plays: Number(v.videoPlayCount || v.videoViewCount) || 0, likes: Number(v.likesCount) || 0, text: caption.slice(0, 300),
      cover: v.displayUrl || '', date: v.timestamp || '', author: v.ownerUsername || '', country, buy: bi });
  }
  return out.sort((a, b) => (b.buy.hits - a.buy.hits) || (b.comments - a.comments)).slice(0, 12);
}
const fetchSource = () => setting('lab_source') === 'tiktok' ? fetchTrends() : fetchInstagram();

async function imageB64(url) {
  try {
    const r = await fetch(url);
    const type = (r.headers.get('content-type') || '').split(';')[0];
    if (!r.ok || !/^image\/(jpeg|png|webp)$/.test(type)) return null;
    const buf = Buffer.from(await r.arrayBuffer());
    return buf.length < 4.5e6 ? { type, buf } : null;
  } catch { return null; }
}

// ───────── 2. اقتراح موديلات مستوحاة (Claude) ─────────
async function proposeIdeas(trends) {
  const src = setting('lab_source') === 'tiktok' ? 'TikTok' : 'Instagram';
  const content = [{ type: 'text', text: `هادو فيديوهات ${src} طالعين فالموضة النسائية (آخر ${n('lab_days') || 3} أيام${src === 'Instagram' ? `، فيهم أكثر من ${n('lab_min_comments')} تعليق والتعليقات كتسول على الثمن ولا بغاو يطلبو` : ''}). اقترح ${n('lab_max_ideas') || 5} موديلات ديال الحوايج يقدر يخيطهم معمل مغربي، مستوحاين من الستايل اللي طالع، ماشي نسخة ديال موديل ديال شي علامة.
الجمهور: ${setting('lab_audience') || ''}. الستايل المرجعي: ${setting('lab_style_refs') || ''}. خلّي غير الفيديوهات اللي كيناسبو هاد الجمهور، وما تقترحش حوايج ديال البنات الصغار ولا حوايج مكشوفة.
لكل موديل: title (سمية قصيرة بالعربية)، category (عباية، قفطان، جلابة، سروال، فستان، طقم…)، description (القصة، نوع القماش، التفاصيل، الطول، الأكمام) بحال وصف المعمل، colors (3 ألوان)، sizes (المقاسات)، why (علاش غادي يتباع، من الفيديوهات)، video (رقم الفيديو اللي ستوحيتي منو).
ما تقترحش حتى حاجة فيها لوغو ولا اسم علامة. أرجع JSON فقط: {"ideas":[...]}` }];
  for (const [i, t] of trends.entries()) {
    content.push({ type: 'text', text: `#${i + 1}${t.country ? ` · ${t.country}` : ''} · ${t.plays} مشاهدة${t.comments ? ` · ${t.comments} تعليق` : ''}${t.buy && t.buy.sample ? ` · ${t.buy.hits}/${t.buy.sample} تعليقات على الثمن أو الطلب` : ''} · ${t.text}` });
    if (t.cover) { const im = await imageB64(t.cover); if (im) { t._img = im; content.push({ type: 'image', source: { type: 'base64', media_type: im.type, data: im.buf.toString('base64') } }); } }
  }
  const res = await AI.client().beta.messages.create({
    model: setting('ai_text_model') || 'claude-opus-5-5', max_tokens: 6000,
    betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default', output_config: { effort: 'medium' },
    system: 'أنت خبير موضة نسائية فالمغرب وكتخدم مع المعامل. كتقترح موديلات واقعية كيتخيطو بسهولة. أجب بكائن JSON واحد فقط.',
    messages: [{ role: 'user', content }],
  });
  if (res.stop_reason === 'refusal') throw new Error('رفض النموذج الطلب');
  const text = res.content.filter(b => b.type === 'text').map(b => b.text).join('');
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) throw new Error('ما رجعش النموذج اقتراحات صالحة');
  const ideas = JSON.parse(m[0]).ideas;
  return (Array.isArray(ideas) ? ideas : []).slice(0, n('lab_max_ideas') || 5);
}

// ───────── 3. صور واقعية لكل اقتراح (Higgsfield) ─────────
const SCENES = ['standing in a bright studio, full body, soft light', 'walking in a sunny Moroccan street', 'standing at home near a window with daylight'];
function queueIdeaImages(idea, refUrl, base) {
  const a = admin();
  if (!a || !AI.mediaEnabled() || !setting('hf_image_model')) return 0;
  const k = Math.min(4, n('lab_images_per_idea') || 3);
  for (let i = 0; i < k; i++) {
    q.run("INSERT INTO ai_jobs(marketer_id, kind, provider, status, prompt, input_json, cost, lab_idea_id) VALUES (?,?,?,?,?,?,0,?)", a.id, 'image', 'higgsfield', 'queued',
      `Photorealistic smartphone photo of a young Moroccan woman (an AI-generated person, not a real individual) wearing a new garment: ${idea.description}. Inspired by the style of the outfit in the reference image but not a copy, different face and person, ${SCENES[i % SCENES.length]}, no logo, no text, no watermark`.slice(0, 1900),
      JSON.stringify({ image_url: refUrl || '', video_url: '', talent_url: '' }), idea.id);
  }
  return k;
}
// تُنادى من ai.js عندما تجهز صورة اقتراح
function onIdeaImage(job, asset) {
  const idea = q.get('SELECT * FROM lab_ideas WHERE id = ?', job.lab_idea_id);
  if (!idea) return;
  const imgs = JSON.parse(idea.images_json || '[]'); imgs.push(asset.id);
  q.run('UPDATE lab_ideas SET images_json = ? WHERE id = ?', JSON.stringify(imgs), idea.id);
}

let running = false;
async function runScout({ base } = {}) {
  if (running) throw new Error('البحث خدام دابا');
  if (!AI.textEnabled()) throw new Error('اقتراح الموديلات كيحتاج مفتاح Anthropic');
  running = true;
  try {
    const trends = await fetchSource();
    if (!trends.length) throw new Error('ما لقيناش فيديوهات جداد هاد المرة');
    const ideas = await proposeIdeas(trends);
    const b = base || S.publicBase(null);
    const fr = fakeReq(b);
    const day = new Date().toISOString().slice(0, 10);
    let made = 0;
    for (const it of ideas) {
      const src = trends[(Number(it.video) || 1) - 1] || trends[0];
      let ref = null;
      if (src && src._img) ref = await S.saveAsset({ ownerId: admin() && admin().id, kind: 'image', source: 'trend', body: src._img.buf, mime: src._img.type, originalName: 'trend-cover.jpg' });
      const idRow = q.run('INSERT INTO lab_ideas(title, category, description, colors, sizes, why, source_json, ref_asset_id, run_date) VALUES (?,?,?,?,?,?,?,?,?)',
        String(it.title || 'موديل').slice(0, 80), String(it.category || '').slice(0, 40), String(it.description || '').slice(0, 1200),
        [].concat(it.colors || []).map(String).slice(0, 6).join('، '), [].concat(it.sizes || []).map(String).slice(0, 8).join('، '), String(it.why || '').slice(0, 400),
        JSON.stringify(src ? { platform: src.platform || 'tiktok', url: src.url, plays: src.plays, likes: src.likes, comments: src.comments || 0, country: src.country || '', buy_hits: src.buy ? src.buy.hits : null, buy_sample: src.buy ? src.buy.sample : null, text: src.text, date: src.date, author: src.author } : {}), ref ? ref.id : null, day);
      const idea = q.get('SELECT * FROM lab_ideas WHERE id = ?', Number(idRow.lastInsertRowid));
      if (fr && (b.startsWith('https://') || env('ALLOW_HTTP_MEDIA'))) queueIdeaImages(idea, ref ? S.assetUrl(ref, fr) : '', b);
      made++;
    }
    setSetting('lab_last_run', day);
    audit('system', 'lab_scout', { trends: trends.length, ideas: made });
    L.notifyRole('admin', `مختبر الترندات: ${made} اقتراحات جداد`, 'راجعهم وحدد الثمن والمعمل', '/admin/lab');
    setImmediate(() => AI.tick().catch(() => {}));
    return { trends: trends.length, ideas: made };
  } finally { running = false; }
}

// ───────── 4. الموافقة: الاقتراح يولي موديل فالمختبر ─────────
async function copyAssetToCreative(asset, productId, userId) {
  const ext = (asset.mime || '').includes('png') ? '.png' : (asset.mime || '').includes('webp') ? '.webp' : '.jpg';
  const name = `lab-${Date.now()}-${crypto.randomBytes(4).toString('hex')}${ext}`;
  if (asset.file) fs.copyFileSync(path.join(S.UP, asset.file), path.join(S.UP, name));
  else if (asset.url) { const r = await fetch(asset.url); if (!r.ok) return null; fs.writeFileSync(path.join(S.UP, name), Buffer.from(await r.arrayBuffer())); }
  else return null;
  const size = fs.statSync(path.join(S.UP, name)).size;
  q.run('INSERT INTO creatives(product_id, kind, file, original_name, size, uploaded_by) VALUES (?,?,?,?,?,?)', productId, 'image', name, asset.original_name || name, size, userId);
  return name;
}
async function approveIdea(id, b, userId) {
  const idea = q.get("SELECT * FROM lab_ideas WHERE id = ? AND status = 'new'", id);
  if (!idea) throw new Error('الاقتراح غير موجود أو تقرر من قبل');
  const fac = q.get("SELECT id FROM users WHERE id = ? AND role = 'factory'", Number(b.factory_id) || 0);
  if (!fac) throw new Error('اختر المعمل');
  const fp = Number(b.factory_price) || 0, wp = Number(b.wholesale_price) || 0;
  if (fp <= 0 || wp <= 0) throw new Error('حدد ثمن المعمل وثمن الجملة');
  const sizes = String(b.sizes || '').split(/[,،\s]+/).map(s => s.trim()).filter(Boolean).slice(0, 8);
  const colors = String(b.colors || '').split(/[,،]+/).map(s => s.trim()).filter(Boolean).slice(0, 6);
  if (!sizes.length || !colors.length) throw new Error('حدد المقاسات والألوان');
  const cap = Math.max(1, Math.min(1000, Number(b.capacity) || n('lab_capacity') || 50));
  const pick = new Set([].concat(b.images || []).map(Number));
  const imgs = JSON.parse(idea.images_json || '[]').filter(a => pick.has(a));
  if (!imgs.length) throw new Error('اختر صورة وحدة على الأقل');
  const code = 'LAB' + crypto.randomBytes(3).toString('hex').toUpperCase();
  const pid = tx(() => {
    const p = Number(q.run(`INSERT INTO products(owner_id, owner_type, name, code, category, description, factory_price, wholesale_price, suggested_price, status, stage, lab_since, lab_idea_id)
      VALUES (?, 'factory', ?, ?, ?, ?, ?, ?, ?, 'active', 'lab', datetime('now'), ?)`, fac.id, String(b.name || idea.title).slice(0, 80), code, String(b.category || idea.category || '').slice(0, 40),
      String(b.description || idea.description || '').slice(0, 2000), fp, wp, Number(b.suggested_price) || null, idea.id).lastInsertRowid);
    let k = 0;
    for (const c of colors) for (const s of sizes) q.run('INSERT INTO variants(product_id, size, color, sku, stock) VALUES (?,?,?,?,?)', p, s, c, `${code}-${s}-${++k}`, cap);
    q.run("UPDATE lab_ideas SET status = 'approved', product_id = ? WHERE id = ?", p, idea.id);
    return p;
  });
  for (const a of imgs) { const as = q.get('SELECT * FROM assets WHERE id = ?', a); if (as) await copyAssetToCreative(as, pid, userId); }
  audit(userId, 'lab_approve', { idea: idea.id, product: pid });
  L.notify(fac.id, 'موديل جديد فالمختبر باسمك', `${b.name || idea.title}: كيتباع بالطلب المسبق. إلا نجح غادي نطلبو منك الإنتاج.`, '/f/lab');
  for (const m of q.all("SELECT id FROM users WHERE role = 'marketer' AND status = 'active'")) L.notify(m.id, 'موديل جديد فالمختبر', String(b.name || idea.title), '/m/catalog?tab=lab');
  return pid;
}

// ───────── 5. الفيلتر ─────────
function stats(p) {
  const conf = q.get(`SELECT COUNT(DISTINCT o.id) c, COALESCE(SUM(i.qty),0) pcs FROM orders o JOIN order_items i ON i.order_id = o.id
    WHERE i.product_id = ? AND o.status IN ('confirmed','packed','shipped','delivered') AND o.created_at >= ?`, p.id, p.lab_since || '1970-01-01');
  const all = q.get(`SELECT COUNT(DISTINCT o.id) c FROM orders o JOIN order_items i ON i.order_id = o.id WHERE i.product_id = ? AND o.status NOT IN ('cancelled') AND o.created_at >= ?`, p.id, p.lab_since || '1970-01-01');
  const spend = q.get(`SELECT COALESCE(SUM(r.spend),0) s FROM ad_reports r JOIN landing_pages l ON l.id = r.lp_id WHERE l.product_id = ? AND r.created_at >= ?`, p.id, p.lab_since || '1970-01-01').s;
  const days = p.lab_since ? Math.floor((Date.now() - Date.parse(p.lab_since.replace(' ', 'T') + 'Z')) / 86400e3) : 0;
  const th = n('lab_threshold_orders') || 20, win = n('lab_window_days') || 10, maxCpa = n('lab_max_cpa');
  const cpa = conf.c ? Math.round(100 * spend / conf.c) / 100 : null;
  return { confirmed: conf.c, pieces: conf.pcs, orders: all.c, spend, cpa, days, threshold: th, window: win, max_cpa: maxCpa, left: Math.max(0, win - days),
    passes: conf.c >= th && (!spend || !maxCpa || (cpa !== null && cpa <= maxCpa)) };
}
// الطلبات المسبقة حسب المقاس واللون (ورقة الإنتاج)
function sheet(pid) {
  return q.all(`SELECT v.id, v.size, v.color, v.stock,
    COALESCE((SELECT SUM(i.qty) FROM order_items i JOIN orders o ON o.id = i.order_id WHERE i.variant_id = v.id AND o.status NOT IN ('cancelled','returned')),0) pre,
    COALESCE((SELECT SUM(i.qty) FROM order_items i JOIN orders o ON o.id = i.order_id WHERE i.variant_id = v.id AND o.stock_taken = 0 AND o.status IN ('new','no_answer','postponed','out_of_stock')),0) waiting
    FROM variants v WHERE v.product_id = ? ORDER BY v.color, v.id`, pid);
}
function validateAll() {
  const out = [];
  for (const p of q.all("SELECT * FROM products WHERE stage = 'lab'")) {
    const s = stats(p);
    if (s.passes) {
      q.run("UPDATE products SET stage = 'validated', lab_note = ? WHERE id = ?", `نجح: ${s.confirmed} طلبية مؤكدة${s.cpa !== null && s.spend ? `، ${s.cpa} لكل طلبية` : ''}`, p.id);
      L.notifyRole('admin', `نجح فالمختبر: ${p.name}`, `${s.confirmed} طلبية مؤكدة`, '/admin/lab');
      L.notify(p.owner_id, `نجح الموديل: ${p.name}`, `${s.confirmed} طلبية مسبقة مؤكدة. شوف ورقة الإنتاج.`, '/f/lab');
      out.push({ id: p.id, result: 'validated' });
    } else if (s.days > s.window && !p.lab_note) {
      q.run('UPDATE products SET lab_note = ? WHERE id = ?', `سالات المدة (${s.window} أيام) بـ ${s.confirmed} من ${s.threshold}`, p.id);
      L.notifyRole('admin', `ما نجحش فالمختبر: ${p.name}`, `${s.confirmed} من ${s.threshold} فـ ${s.window} أيام. قرر واش تسدو.`, '/admin/lab');
      out.push({ id: p.id, result: 'expired' });
    }
  }
  return out;
}

// ───────── 6. المعمل ─────────
function startProduction(pid, factoryId) {
  const p = q.get("SELECT * FROM products WHERE id = ? AND owner_id = ? AND stage = 'validated'", pid, factoryId);
  if (!p) throw new Error('الموديل ماشي فهاد المرحلة');
  q.run("UPDATE products SET stage = 'producing' WHERE id = ?", p.id);
  L.notifyRole('admin', `بدا الإنتاج: ${p.name}`, '', '/admin/lab');
}
function finishProduction(pid, factoryId, extra) {
  const p = q.get("SELECT * FROM products WHERE id = ? AND owner_id = ? AND stage IN ('validated','producing')", pid, factoryId);
  if (!p) throw new Error('الموديل ماشي فهاد المرحلة');
  tx(() => {
    // المخزون الجديد = الزيادة + الطلبات المسبقة اللي مازال ما تأكدوش (باش يقدرو يتأكدو)
    for (const v of sheet(p.id)) q.run('UPDATE variants SET stock = ? WHERE id = ?', Math.max(0, Math.round(Number(extra[v.id]) || 0)) + v.waiting, v.id);
    q.run("UPDATE products SET stage = 'catalog', lab_note = ? WHERE id = ?", `دخل للكتالوغ ${new Date().toISOString().slice(0, 10)}`, p.id);
  });
  L.notifyRole('warehouse', `الطلبات المسبقة ديال ${p.name} واجدة للتغليف`, '', '/warehouse');
  L.notifyRole('admin', `${p.name} دخل للكتالوغ`, '', '/admin/lab');
}
function closeLab(pid, userId) {
  const p = q.get("SELECT * FROM products WHERE id = ? AND stage IN ('lab','validated')", pid);
  if (!p) throw new Error('الموديل ماشي فالمختبر');
  q.run("UPDATE products SET stage = 'lab_closed', status = 'hidden' WHERE id = ?", p.id);
  q.run("UPDATE landing_pages SET status = 'paused' WHERE product_id = ? AND status = 'published'", p.id);
  audit(userId, 'lab_close', { product: p.id });
  const open = q.get(`SELECT COUNT(DISTINCT o.id) c FROM orders o JOIN order_items i ON i.order_id = o.id WHERE i.product_id = ? AND o.status NOT IN ('cancelled','delivered','returned')`, p.id).c;
  return open;
}

// ───────── البرمجة اليومية ─────────
async function dailyTick() {
  const day = new Date().toISOString().slice(0, 10);
  if (q.get("SELECT id FROM products WHERE stage = 'lab' LIMIT 1")) validateAll();
  if (setting('lab_enabled') !== '1' || setting('lab_last_run') === day) return;
  if (new Date().getUTCHours() < (n('lab_hour') || 9)) return;
  if (!S.publicBase(null).startsWith('https://')) return;
  setSetting('lab_last_run', day); // مرة وحدة فالنهار حتى إلا فشل
  await runScout().catch(e => L.notifyRole('admin', 'مختبر الترندات ما خدمش اليوم', String(e.message).slice(0, 200), '/admin/lab'));
}
function startDaily() { setInterval(() => dailyTick().catch(e => console.error('lab', e)), 10 * 60e3).unref(); }

module.exports = { filterInstagram, igHashtags, buyIntent, STAGE, IDEA, LAB_STAGES, isPre, apifyEnabled, runScout, approveIdea, stats, sheet, validateAll, startProduction, finishProduction, closeLab, onIdeaImage, startDaily, dailyTick };
