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
  generating: ['كيتصاوب', 'blue'], ready: ['واجد للنشر', 'amber'], published: ['منشور', 'green'], failed: ['ما كملش', 'red'],
};
const PHOTO_CHOICES = [3, 4, 5, 6, 8];
// أول 3 تصاور ديال الإعلانات (بحال تصاور زبونة حقيقية)، والباقي ديال صفحة البيع
const AD_PHOTOS = 3;
const VIDEO_CHOICES = [0, 1, 2];
const RESERVED = ['www', 'app', 'api', 'admin', 'mail', 'static'];

const AD_SCENES = [
  'mirror selfie in a bedroom, holding the phone, casual real-life look',
  'walking in a sunny Moroccan street, photo taken by a friend, candid moment',
  'close-up of the fabric and details while she holds the garment, shot by hand at home',
];
const LP_SCENES = [
  'full body front view, standing straight in a clean bright studio, plain light background, e-commerce product photo',
  'full body back view in the same clean studio, showing the back of the garment',
  'three-quarter view walking slowly in the studio, the garment moving naturally',
  'standing at home next to a window with soft daylight, full body',
  'in a calm Moroccan riad courtyard, full body',
];
function photoPrompt(i, who) {
  if (i < AD_PHOTOS) return `Realistic UGC photo for a social media ad, looks like a real customer shot it on an iPhone, not a studio photo. ${who} wearing exactly the garment from the first reference image (same fabric, color, cut and details), ${AD_SCENES[i % AD_SCENES.length]}, natural light, slight imperfections, no text, no watermark, no logo`;
  return `Photorealistic vertical e-commerce photo of ${who} wearing exactly the garment from the first reference image (same fabric, color, cut and details), ${LP_SCENES[(i - AD_PHOTOS) % LP_SCENES.length]}, soft even light, sharp details, no text, no watermark, no logo`;
}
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
// نوع فيديو الإعلان: كيتصاوب بالضبط النوع اللي اختار البائع، بلا زيادة
const VIDEO_TYPES = {
  sales: { label: 'فيديو بيع', hint: 'كيبين الموديل مزيان وكيدفع للطلب',
    move: 'The woman walks toward the camera, stops and turns to show the outfit details, fabric and fit clearly, vertical 9:16 phone video, natural light',
    copy: 'إعلان بيع مباشر: كيبين الموديل والثمن والتوصيل والخلاص عند الاستلام، وكيدعو للطلب بلا مبالغة' },
  awareness: { label: 'فيديو تعريف', hint: 'كيعرّف بالموديل والستيل ديالو',
    move: 'Slow cinematic shot, the woman stands calmly and the camera moves gently around her to present the outfit, vertical 9:16 video, soft light',
    copy: 'إعلان تعريف بالموديل: كيوصف الستيل والإحساس ديالو، بلا ضغط على الشراء' },
  viral: { label: 'فيديو فيرال', hint: 'حركة خفيفة بحال فيديوهات التيك توك',
    move: 'Casual trendy phone video, the woman does a quick playful turn and a small step toward the camera showing the outfit, vertical 9:16, natural handheld feel',
    copy: 'نص قصير بحال بوست عادي فالتيك توك ولا الريلز، خفيف وطبيعي، ماشي إعلان مباشر' },
};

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
  const orig = q.all("SELECT id FROM creatives WHERE product_id = ? AND kind = 'image' AND COALESCE(original_name,'') NOT LIKE 'ai-%' ORDER BY id", productId);
  return orig.length ? orig : q.all("SELECT id FROM creatives WHERE product_id = ? AND kind = 'image' ORDER BY id", productId);
}
function quote(photos, videos) {
  const text = AI.priceFor('text'), image = AI.priceFor('image'), video = AI.priceFor('video');
  // جوج نصوص: صفحة البيع + نص الإعلان
  return { text, image, video, total: 2 * text + photos * image + videos * video, currency: setting('currency'), billing: setting('ai_billing') };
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
  const photos = PHOTO_CHOICES.includes(Number(a.photos)) ? Number(a.photos) : 4;
  const videos = VIDEO_CHOICES.includes(Number(a.videos)) ? Number(a.videos) : 1;
  const style = LP.STYLES[a.style] ? a.style : 'rose';
  const lang = LP.LANGS[a.lang] ? a.lang : 'darija';
  const videoType = VIDEO_TYPES[a.video_type] ? a.video_type : 'sales';
  const tl = talents([].concat(a.talent_ids || []));
  const adPlatform = a.ad_platform === 'meta' ? 'meta' : null;
  const adBudget = adPlatform ? Math.max(1, Math.round(Number(a.ad_budget) || 10)) : null;
  const layout = LP.LAYOUTS[a.layout] ? a.layout : 'xpage', accent = LP.safeHex(a.accent);
  return { p, storeName, price, offer2: Number(a.offer2_price) || null, photos, videos, videoType, style, layout, accent, lang, tl, adPlatform, adBudget, autoPublish: a.auto_publish !== false && a.auto_publish !== '0' };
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
  const refs = refImages(v.p.id);
  if (!refs.length) throw new Error('هاد الموديل ما عندو حتى تصويرة مرجعية');
  const qt = quote(v.photos, v.videos);
  if (qt.billing === 'marketer' && L.balance(user.id) < qt.total) throw new Error(`الرصيد ديالك ما كافيش. هاد الإطلاق كيكلف ${qt.total} ${qt.currency}`);
  const base = S.publicBase(req);
  if (!base.startsWith('https://') && !process.env.ALLOW_HTTP_MEDIA) throw new Error('خاص الموقع يكون برابط https باش Higgsfield يقرا صور المنتج');
  // ضغطة وحدة = إطلاق واحد: نفس المفتاح فـ 10 دقايق كيرجع نفس الإطلاق
  const idem = String(a.idem || '').slice(0, 64) || null;
  if (idem) {
    const ex = q.get("SELECT l.* FROM launches l JOIN runs r ON r.id = l.engine_run_id WHERE r.owner_id = ? AND r.idem_key = ? AND r.created_at > datetime('now','-10 minutes')", user.id, idem);
    if (ex) return ex;
  }
  // الفحص قبل أي خصم: المفتاح والرصيد المعروف
  const H = require('./health');
  const hf = await H.check('higgsfield');
  if (!hf.ok) throw new Error(hf.msg);
  const domainId = pickDomain(user.id, { domainId: a.domain_id, sub: a.sub });
  const lpId = Number(q.run(`INSERT INTO landing_pages(marketer_id, product_id, slug, style, lang, title, content_json, media_json, price, offer2_price, domain_id)
    VALUES (?,?,?,?,?,?,?,?,?,?,?)`, user.id, v.p.id, slugFor(v.p), v.style, v.lang, v.p.name, JSON.stringify({ ...AI.fallbackContent(v.p, v.lang), layout: v.layout, accent: v.accent }), '[]', v.price, v.offer2, domainId).lastInsertRowid);
  const id = Number(q.run(`INSERT INTO launches(marketer_id, product_id, lp_id, store_name, talent_ids, photos, videos, auto_publish, ad_platform, ad_budget, base, video_type)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`, user.id, v.p.id, lpId, v.storeName, JSON.stringify(v.tl.map(t => t.id)), v.photos, v.videos, v.autoPublish ? 1 : 0, v.adPlatform, v.adBudget, base, v.videoType).lastInsertRowid);
  const E = require('./engine');
  const run = await E.start({ ownerId: user.id, kind: 'launch', idemKey: idem, title: `${v.storeName} · ${v.p.name}`, ref: { type: 'launch', id }, costEstimate: qt.total,
    input: { launch_id: id } });
  q.run('UPDATE launches SET engine_run_id = ? WHERE id = ?', run.id, id);
  audit(user.id, 'launch_created', { id, run: run.id, product: v.p.id, photos: v.photos, videos: v.videos });
  return q.get('SELECT * FROM launches WHERE id = ?', id);
}

// ─── خطوات الإطلاق فالمحرك ───
const lnOf = ctx => q.get('SELECT * FROM launches WHERE id = ?', ctx.input.launch_id);
function jobCounts(ids) {
  if (!ids || !ids.length) return { done: 0, failed: 0, open: 0, total: 0, err: null };
  const rows = q.all(`SELECT id, status, error, asset_id FROM ai_jobs WHERE id IN (${ids.map(() => '?').join(',')}) ORDER BY id`, ...ids);
  return { done: rows.filter(r => r.status === 'done').length, failed: rows.filter(r => r.status === 'failed').length,
    open: rows.filter(r => r.status === 'queued' || r.status === 'running').length, total: ids.length,
    err: (rows.find(r => r.status === 'failed' && r.error) || {}).error || null, assets: rows.filter(r => r.asset_id).map(r => r.asset_id) };
}
async function addToCatalog(asset, productId, userId) {
  const fs = require('node:fs'), path = require('node:path');
  const ext = (asset.mime || '').includes('png') ? '.png' : (asset.mime || '').includes('webp') ? '.webp' : '.jpg';
  const name = `ai-${Date.now()}-${require('node:crypto').randomBytes(4).toString('hex')}${ext}`;
  if (asset.file && fs.existsSync(path.join(S.UP, asset.file))) fs.copyFileSync(path.join(S.UP, asset.file), path.join(S.UP, name));
  else if (asset.url) { const r = await fetch(asset.url, { signal: AbortSignal.timeout(20000) }); if (!r.ok) return false; fs.writeFileSync(path.join(S.UP, name), Buffer.from(await r.arrayBuffer())); }
  else return false;
  q.run('INSERT INTO creatives(product_id, kind, file, original_name, size, uploaded_by) VALUES (?,?,?,?,?,?)', productId, 'image', name, name, fs.statSync(path.join(S.UP, name)).size, userId);
  return true;
}
// الترتيب: الصور (الإعلانات ثم الصفحة) ← صفحة البيع ← فيديو الإعلان ← النشر والبيكسل
function launchSteps() {
  return [
    { key: 'images', label: 'الصور', attempts: 1, resetKeys: ['image_jobs'], run: async ctx => {
      const ln = lnOf(ctx);
      let ids = ctx.data.image_jobs;
      if (!ids) {
        const refs = refImages(ln.product_id), tl = talents(JSON.parse(ln.talent_ids || '[]'));
        const fr = fakeReq(ln.base);
        const who = tl.length ? 'the same woman as in the second reference photo (same face and body)' : 'a young Moroccan woman (an AI-generated person, not a real individual)';
        ids = [];
        for (let i = 0; i < ln.photos; i++) {
          const t = tl.length ? tl[i % tl.length] : null;
          ids.push(AI.createMediaJob({ marketerId: ln.marketer_id, productId: ln.product_id, lpId: ln.lp_id, kind: 'image', req: fr,
            imageUrl: S.creativeUrl(refs[i % refs.length].id, fr), talentUrl: t ? S.assetUrl(t, fr) : '',
            prompt: photoPrompt(i, who) }));
        }
        ctx.save({ image_jobs: ids });
        const ad = Math.min(AD_PHOTOS, ids.length);
        ctx.log(ids.length > ad ? `بدينا ${ad} تصاور ديال الإعلانات، ومن بعدهم ${ids.length - ad} ديال صفحة البيع.` : `بدينا ${ids.length} تصاور ديال الإعلانات.`);
        setImmediate(() => AI.tick().catch(() => {}));
      }
      const c = jobCounts(ids);
      if (c.open) return { wait: 6, detail: `${c.done} من ${c.total} واجدين` };
      if (!c.done) {
        const H = require('./health');
        // Higgsfield خاوي ولا المفتاح ما مقبولش: الصفحة كتكمل بتصاور الكاتالوغ الحقيقيين، والتصاور الجداد كيتزادو من بعد
        const lpRow = q.get('SELECT lang FROM landing_pages WHERE id = ?', ln.lp_id);
        const lib = H.fatal(c.err) ? libraryMedia(ln.product_id, lpRow && lpRow.lang).filter(m => m.t === 'image') : [];
        if (!lib.length) { const e = new Error(H.plain('higgsfield', c.err) + ' الفلوس رجعات لرصيدك إلا تخصمات.'); e.final = true; throw e; }
        q.run("UPDATE landing_pages SET media_json = ?, updated_at = datetime('now') WHERE id = ?", JSON.stringify(lib), ln.lp_id);
        q.run("UPDATE launches SET media_source = 'library', photos = ? WHERE id = ?", lib.length, ln.id);
        ctx.save({ sorted: 1, ad_assets: [], lib: 1 });
        ctx.log(`${H.plain('higgsfield', c.err).replace(/،? ?ومن بعد ضغط «عاود هاد الخطوة»/, '')} كملنا الصفحة بـ ${lib.length} تصاور حقيقيين من الكاتالوغ.`);
        return { detail: 'تصاور الكاتالوغ', say: `التصاور الجداد ما تصاوبوش، الصفحة غادي تكمل بـ ${lib.length} تصاور حقيقيين من الكاتالوغ.` };
      }
      if (!ctx.data.sorted) {
        // صفحة البيع: تصاور الصفحة هوما الأولين، وتصاور الإعلانات من بعدهم
        const rows = q.all(`SELECT id, asset_id FROM ai_jobs WHERE id IN (${ids.map(() => '?').join(',')}) ORDER BY id`, ...ids);
        const adA = rows.slice(0, AD_PHOTOS).map(r => r.asset_id).filter(Boolean), lpA = rows.slice(AD_PHOTOS).map(r => r.asset_id).filter(Boolean);
        const lp = q.get('SELECT media_json FROM landing_pages WHERE id = ?', ln.lp_id);
        const media = JSON.parse(lp.media_json || '[]');
        const rank = m => lpA.includes(m.a) ? 0 : adA.includes(m.a) ? 1 : 2;
        media.sort((x, y) => rank(x) - rank(y));
        q.run("UPDATE landing_pages SET media_json = ?, updated_at = datetime('now') WHERE id = ?", JSON.stringify(media), ln.lp_id);
        // كل تصويرة تصاوبات كتزاد للكاتالوغ ديال الموديل
        let added = 0;
        for (const aid of [...lpA, ...adA]) {
          const a = q.get('SELECT * FROM assets WHERE id = ?', aid);
          try { if (a && await addToCatalog(a, ln.product_id, ln.marketer_id)) added++; } catch (e) { console.error('catalog add', e.message); }
        }
        ctx.save({ sorted: 1, ad_assets: adA });
        if (added) ctx.log(`زدنا ${added} تصاور جداد للكاتالوغ ديال الموديل.`);
      }
      return { detail: `${c.done} من ${c.total} واجدين`, say: c.failed ? `واجدين ${c.done} تصاور، و${c.failed} ما نجحوش (الفلوس ديالهم رجعات).` : `واجدين ${c.done} تصاور.` };
    } },
    { key: 'copy', label: 'صفحة البيع', attempts: 3, run: async ctx => {
      const ln = lnOf(ctx), lp = q.get('SELECT * FROM landing_pages WHERE id = ?', ln.lp_id), p = q.get('SELECT * FROM products WHERE id = ?', ln.product_id);
      const use = c => {
        const { out, removed } = require('./safewords').clean(c);
        out.brand = ln.store_name; out.sticky = true; out.animate = true;
        try { const prev = JSON.parse(q.get('SELECT content_json FROM landing_pages WHERE id = ?', lp.id).content_json || '{}'); for (const k of ['layout', 'accent']) if (prev[k]) out[k] = prev[k]; } catch {}
        q.run("UPDATE landing_pages SET content_json = ?, title = ?, updated_at = datetime('now') WHERE id = ?", JSON.stringify(out), out.headline || p.name, lp.id);
        if (removed.length) ctx.log(`حيدنا من النص كلمات كتخلي الإعلان يترفض: ${removed.join('، ')}.`);
      };
      const ans = ctx.answer('copy_fallback');
      if (ans === 'yes') { use(AI.fallbackContent(p, lp.lang)); return { say: 'كملنا بالنص الجاهز ديال الموديل.' }; }
      if (ans === 'no') { const e = new Error('وقفتي الإطلاق حيت Claude ما خدمش'); e.final = true; throw e; }
      if (!AI.textEnabled()) { use(AI.fallbackContent(p, lp.lang)); return { say: 'كتبنا الصفحة بالنص الجاهز ديال الموديل (Claude ما مربوطش).' }; }
      ctx.log('كنكتبو النص ديال الصفحة بالدارجة.');
      try { const g = await AI.generateLpContent({ marketerId: ln.marketer_id, product: p, style: lp.style, lang: lp.lang }); use(g.content); }
      catch (e) {
        if (!e.final && ctx.attempt < 3) throw e;
        return { ask: { id: 'copy_fallback', question: `${e.message} نكملو بالنص الجاهز ديال الموديل؟`, options: [['yes', 'إيه، كمل بالنص الجاهز'], ['no', 'لا، وقف الإطلاق']] } };
      }
      return { say: 'صفحة البيع واجدة.' };
    } },
    { key: 'videos', label: 'فيديو الإعلان', attempts: 1, resetKeys: ['video_jobs'], run: async ctx => {
      const ln = lnOf(ctx), vt = VIDEO_TYPES[ln.video_type] || VIDEO_TYPES.sales;
      let ids = ctx.data.video_jobs || [];
      if (ln.videos && !ctx.data.video_jobs) {
        const imgs = ctx.data.lib ? [] : (ctx.data.ad_assets && ctx.data.ad_assets.length ? ctx.data.ad_assets : jobCounts(ctx.data.image_jobs).assets).slice(0, ln.videos);
        const fr = fakeReq(ln.base);
        ids = imgs.map(aid => AI.createMediaJob({ marketerId: ln.marketer_id, productId: ln.product_id, lpId: ln.lp_id, kind: 'video', req: fr,
          imageUrl: S.assetUrl(q.get('SELECT * FROM assets WHERE id = ?', aid), fr), prompt: vt.move }));
        ctx.save({ video_jobs: ids });
        q.run("UPDATE launches SET videos_created = ? WHERE id = ?", ids.length, ln.id);
        if (ids.length) ctx.log(`بدينا ${vt.label} من التصاور. هادي كتاخد شي دقايق.`);
        setImmediate(() => AI.tick().catch(() => {}));
      }
      const c = jobCounts(ids);
      if (c.open) return { wait: 8, detail: 'كيتصاوب…' };
      // نص الإعلان (كابشن) حسب نوع الفيديو
      if (!ln.ad_caption) {
        const p = q.get('SELECT * FROM products WHERE id = ?', ln.product_id), lp = q.get('SELECT lang FROM landing_pages WHERE id = ?', ln.lp_id);
        let cp;
        try { cp = await AI.generateAdCopy({ marketerId: ln.marketer_id, product: p, lang: lp.lang, platform: 'meta', kind: vt.copy }); }
        catch { cp = { primary_text: `${p.name}\nالتوصيل لكاع المدن، والخلاص ملّي توصلك.`, headline: p.name }; }
        const { out, removed } = require('./safewords').clean(cp);
        q.run('UPDATE launches SET ad_caption = ?, ad_headline = ? WHERE id = ?', out.primary_text || p.name, out.headline || p.name, ln.id);
        if (removed.length) ctx.log(`حيدنا من نص الإعلان: ${removed.join('، ')}.`);
      }
      if (!ln.videos) return { skip: true };
      if (ctx.data.lib && !ids.length) return { detail: 'ما تصاوبش', say: 'الفيديو ما تصاوبش حيت ما كاينينش تصاور جداد من Higgsfield. الصفحة خدامة بتصاور الكاتالوغ.' };
      if (!c.done) return { detail: 'ما نجحش', say: `الفيديو ما نجحش: ${require('./health').plain('higgsfield', c.err)} الصفحة كملات بالتصاور.` };
      return { detail: 'واجد', say: `${vt.label} واجد.` };
    } },
    { key: 'publish', label: 'النشر والبيكسل', attempts: 2, run: async ctx => {
      const ln = lnOf(ctx);
      const lpRow = q.get('SELECT * FROM landing_pages WHERE id = ?', ln.lp_id);
      const sc = require('./lpcontent').scoreLp(lpRow);
      const p = q.get('SELECT status FROM products WHERE id = ?', ln.product_id);
      const px = q.all('SELECT DISTINCT platform FROM pixels WHERE marketer_id = ? AND active = 1', ln.marketer_id).map(x => x.platform);
      const pxSay = px.length ? `البيكسل خدام فالصفحة (${px.join('، ')}).` : 'ما زال ما زدتيش البيكسل: زيدو من «الحساب» قبل ما تطلق الإعلان.';
      if (ln.auto_publish && sc.ok && p && p.status === 'active') {
        q.run("UPDATE landing_pages SET status = 'published', updated_at = datetime('now') WHERE id = ?", ln.lp_id);
        q.run("UPDATE launches SET status = 'published', note = NULL, updated_at = datetime('now') WHERE id = ?", ln.id);
        return { say: `الصفحة منشورة. ${pxSay}` };
      }
      q.run("UPDATE launches SET status = 'ready', note = ?, updated_at = datetime('now') WHERE id = ?", sc.ok ? null : `ما نشرناش الصفحة: الجودة ${sc.score}/100 والحد ${sc.min}. كمّل الناقص من «بدّل النص والثمن».`, ln.id);
      return { say: sc.ok ? `الصفحة واجدة. ضغط «نشر الصفحة» ملي تكون موافق. ${pxSay}` : `الصفحة واجدة ولكن الجودة ${sc.score}/100، والحد باش تنشر ${sc.min}.` };
    } },
  ];
}
function defineLaunchKind() {
  const E = require('./engine');
  E.define('launch', {
    title: 'إطلاق موديل',
    steps: launchSteps(),
    onDone: run => {
      const ln = q.get('SELECT * FROM launches WHERE engine_run_id = ?', run.id);
      if (ln) L.notify(ln.marketer_id, ln.status === 'published' ? 'الإطلاق واجد والصفحة منشورة' : 'التصاور واجدين، شوف الصفحة ونشرها', ln.store_name, `/m/launches/${ln.id}`);
    },
    onFail: (run, step, msg) => {
      const ln = q.get('SELECT * FROM launches WHERE engine_run_id = ?', run.id);
      if (!ln) return;
      q.run("UPDATE launches SET status = 'failed', note = ?, updated_at = datetime('now') WHERE id = ?", `${step.label}: ${msg}`, ln.id);
      L.notify(ln.marketer_id, 'الإطلاق وقف', msg.slice(0, 120), `/m/launches/${ln.id}`);
    },
  });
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
    VALUES (?,?,?,?,?,?,?,?,?,?,?)`, user.id, v.p.id, slugFor(v.p), v.style, v.lang, gen.content.headline || v.p.name, JSON.stringify({ ...gen.content, layout: v.layout, accent: v.accent }), JSON.stringify(media), v.price, v.offer2, domainId).lastInsertRowid);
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
  if (!ln || ln.engine_run_id) return;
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
  if (ln && !ln.engine_run_id) await maybeFinish(ln.id);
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
  if (!ln || !ln.lp_id) throw new Error('الإطلاق ما كاينش');
  const lp = q.get('SELECT media_json FROM landing_pages WHERE id = ?', ln.lp_id);
  if (!JSON.parse(lp.media_json || '[]').length) throw new Error('ما كاينين حتى تصاور واجدين');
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
  // تصاور الكاتالوغ: إلا اختارهم البائع، ولا إلا Higgsfield ما رجع حتى تصويرة والصفحة تكملات بيهم
  const lib = ln.media_source === 'library' || (!!lp && jobs.some(j => j.kind === 'image') && !jobs.some(j => j.kind === 'image' && j.status === 'done') && JSON.parse(lp.media_json || '[]').some(m => m.c));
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

defineLaunchKind();
module.exports = { libraryMedia, STATUS, PHOTO_CHOICES, VIDEO_CHOICES, VIDEO_TYPES, talents, refImages, quote, createLaunch, onJobDone, onJobFailed, maybeFinish, useLibrary, plainMediaError, publish, summary, subOk };
