'use strict';
// الجزء 4: المساعد Claude ديال الكليان. كيكتب ليه ولا كيهضر معاه (الصوت كيتحول لكتبة فالمتصفح)،
// وهو كيبدل فالسيت ديالو بالأدوات (منتوجات، أثمنة، كتبة، ألوان، تصاور). كل رسالة كتنقص من الرصيد بالتكلفة الحقيقية.
const express = require('express');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { db, q, setting } = require('../db');
const { h } = require('../ui');
const C = require('./dash-core');

db.exec(`CREATE TABLE IF NOT EXISTS wakala_agent_msgs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL REFERENCES wakala_projects(id) ON DELETE CASCADE,
  role TEXT NOT NULL, text TEXT NOT NULL, photo TEXT, cost INTEGER, changes INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS wakala_agent_msgs_p ON wakala_agent_msgs(project_id, id);`);

// الأثمنة ديال Claude بالدولار لكل مليون token (من الصفحة الرسمية، دجنبر 2026)
const PRICE = [[/fable-5-2|mythos-5-2/, 8, 40, 0.2], [/fable|mythos/, 10, 50, 0.25], [/opus-5-[56]/, 4, 20, 0.2], [/opus/, 5, 25, 0.5], [/sonnet-5|sonnet-4-6/, 2, 10, 0.1], [/haiku-5/, 0.1, 0.5, 0.01], [/haiku/, 1, 5, 0.1]];
function usdOf(model, u) {
  const p = PRICE.find(x => x[0].test(model || '')) || [null, 5, 25, 0.5];
  const inp = (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0) * 1.25;
  return (inp * p[1] + (u.output_tokens || 0) * p[2] + (u.cache_read_input_tokens || 0) * p[3]) / 1e6;
}
const MODEL = () => setting('ai_text_model') || 'claude-opus-5-6';
const EST_USD = 0.15; // تقريبا رسالة وحدة مع الأدوات
const aiOn = () => !!(process.env.ANTHROPIC_API_KEY || '').trim();

// ═════════ الأدوات ═════════
const TOOLS = [
  { name: 'get_overview', description: 'معلومات عامة على السيت: السمية، اللغات، الأقسام، التوصيل، عدد المنتوجات.', input_schema: { type: 'object', properties: {}, additionalProperties: false } },
  { name: 'list_products', description: 'لائحة المنتوجات: id، السمية، القسم، الأحجام والأثمنة.', input_schema: { type: 'object', properties: { lang: { type: 'string' } }, additionalProperties: false } },
  { name: 'get_product', description: 'كاع المعلومات ديال منتوج واحد (JSON).', input_schema: { type: 'object', properties: { pid: { type: 'string' } }, required: ['pid'], additionalProperties: false } },
  { name: 'update_product', description: 'بدل منتوج: السمية، الوصف القصير، الوصف الكامل فلغة وحدة، و/ولا الأحجام والأثمنة (درهم). sizes كتعوض اللائحة كاملة.', input_schema: { type: 'object', properties: { pid: { type: 'string' }, lang: { type: 'string' }, name: { type: 'string' }, short: { type: 'string' }, body: { type: 'string' }, sizes: { type: 'array', items: { type: 'object', properties: { l: { type: 'string' }, price: { type: 'number' }, old: { type: ['number', 'null'] } }, required: ['l', 'price'], additionalProperties: false } } }, required: ['pid'], additionalProperties: false } },
  { name: 'add_product', description: 'زيد منتوج جديد. photo_key اختياري (تصويرة صيفطها الكليان).', input_schema: { type: 'object', properties: { lang: { type: 'string' }, name: { type: 'string' }, short: { type: 'string' }, body: { type: 'string' }, cat: { type: 'string' }, sizes: { type: 'array', items: { type: 'object', properties: { l: { type: 'string' }, price: { type: 'number' }, old: { type: ['number', 'null'] } }, required: ['l', 'price'], additionalProperties: false } }, photo_key: { type: 'string' } }, required: ['name', 'sizes'], additionalProperties: false } },
  { name: 'delete_product', description: 'حيد منتوج من السيت.', input_schema: { type: 'object', properties: { pid: { type: 'string' } }, required: ['pid'], additionalProperties: false } },
  { name: 'set_product_photo', description: 'حط تصويرة (key من list_photos ولا من التصويرة اللي صيفط الكليان) كتصويرة رئيسية للمنتوج.', input_schema: { type: 'object', properties: { pid: { type: 'string' }, key: { type: 'string' } }, required: ['pid', 'key'], additionalProperties: false } },
  { name: 'list_texts', description: 'الكتبة ديال السيت (من غير المنتوجات) بالمسارات ديالها. section اختياري (مثلا hero، faq، delivery).', input_schema: { type: 'object', properties: { section: { type: 'string' }, lang: { type: 'string' } }, additionalProperties: false } },
  { name: 'set_text', description: 'بدل كتبة وحدة بالمسار ديالها (من list_texts) فلغة وحدة. للأرقام (الأثمنة، التوصيل) صيفط value كرقم.', input_schema: { type: 'object', properties: { path: { type: 'string' }, lang: { type: 'string' }, value: { type: ['string', 'number'] } }, required: ['path', 'value'], additionalProperties: false } },
  { name: 'get_colors', description: 'الألوان ديال الديزاين (المتغيرات) والقيم الحالية.', input_schema: { type: 'object', properties: {}, additionalProperties: false } },
  { name: 'set_colors', description: 'بدل ألوان الديزاين. vars: {"--name": "#rrggbb"}.', input_schema: { type: 'object', properties: { vars: { type: 'object', additionalProperties: { type: 'string' } } }, required: ['vars'], additionalProperties: false } },
  { name: 'set_custom_css', description: 'CSS إضافي كيتزاد فكاع الصفحات ديال السيت (كيعوض اللي قبل). للتبديلات ديال الديزاين اللي ما كتكفيش فيها الألوان. خليه قصير ومضبوط، وما تخبيش الفورم ديال الطلب.', input_schema: { type: 'object', properties: { css: { type: 'string' } }, required: ['css'], additionalProperties: false } },
  { name: 'list_photos', description: 'التصاور اللي فالسيت (key).', input_schema: { type: 'object', properties: {}, additionalProperties: false } },
  { name: 'list_site_photos', description: 'أماكن الصور فصفحات السيت (path) مع الصورة الحالية (key). استعملها قبل set_site_photo.', input_schema: { type: 'object', properties: {}, additionalProperties: false } },
  { name: 'set_site_photo', description: 'بدل صورة فبلاصة من السيت (path من list_site_photos) بصورة أخرى (key من list_photos ولا التصويرة اللي صيفط الكليان).', input_schema: { type: 'object', properties: { path: { type: 'string' }, key: { type: 'string' } }, required: ['path', 'key'], additionalProperties: false } },
  { name: 'list_instagram_media', description: 'الصور (JPEG) والفيديوهات اللي يقدر الكليان ينشرهم فInstagram: kind و file.', input_schema: { type: 'object', properties: {}, additionalProperties: false } },
  { name: 'create_montage', description: 'كتركب فيديو (مونتاج) من صور وفيديوهات بالترتيب (kind و file من list_instagram_media). مجاني. format: reel (9:16) ولا square ولا wide. seconds: مدة كل عنصر. audio: تخلي صوت الفيديوهات. الفيديو كيبان فقسم «المونتاج» ملي يسالي.', input_schema: { type: 'object', properties: { format: { type: 'string', enum: ['reel', 'square', 'wide'] }, audio: { type: 'boolean' }, items: { type: 'array', maxItems: 12, items: { type: 'object', properties: { kind: { type: 'string', enum: ['image', 'video'] }, file: { type: 'string' }, seconds: { type: 'number' }, start: { type: 'number' } }, required: ['kind', 'file'], additionalProperties: false } } }, required: ['items'], additionalProperties: false } },
  { name: 'prepare_instagram_post', description: 'كتوجد مسودة منشور Instagram (صورة ولا فيديو + النص). ما كتنشرش: الكليان هو اللي كيضغط «تأكيد النشر» فقسم Instagram.', input_schema: { type: 'object', properties: { kind: { type: 'string', enum: ['image', 'video'] }, file: { type: 'string', description: 'file من list_instagram_media' }, caption: { type: 'string' } }, required: ['kind', 'file', 'caption'], additionalProperties: false } },
];

function runTool(c, name, inp, ch, uid) {
  const d = c.d, langs = d.langs || ['ar'], L = langs.includes(inp.lang) ? inp.lang : langs[0];
  const P = id => (d.products || []).find(x => x.id === id);
  const sizesOf = (arr, old) => arr.slice(0, 12).map((z, j) => { const b = old && old[j] ? { ...old[j] } : {}; const t = { l: b.l != null ? b.l : C.mlFor(d, '') }; C.tset(t, 'l', L, C.clip(z.l, 60), langs); b.l = t.l; b.price = Math.max(0, Math.round(Number(z.price) || 0)); if (z.old && Number(z.old) > 0) b.old = Math.round(Number(z.old)); else if ('old' in b) b.old = null; return b; });
  const changed = note => { ch.push(note); };
  switch (name) {
    case 'get_overview': return { name: C.tget((d.brand || {}).name, L), langs, cats: (d.cats || []).map(x => ({ id: x.id, name: C.tget(x.name || x.t || x.title, L) })), products: (d.products || []).length, delivery: d.delivery || null, site: `/wakala/s/${c.st.slug}` };
    case 'list_products': return (d.products || []).map(p => ({ id: p.id, name: C.pget(p, 'name', L), cat: p.cat, sizes: (p.sizes || []).map(z => ({ l: C.tget(z.l, L), price: z.price, old: z.old ?? null })) }));
    case 'get_product': { const p = P(inp.pid); if (!p) throw new Error('المنتج غير موجود'); return JSON.stringify(p).slice(0, 12000); }
    case 'update_product': {
      const p = P(inp.pid); if (!p) throw new Error('المنتج غير موجود');
      if (inp.name) C.pset(p, 'name', L, C.clip(inp.name, 140), langs);
      if (inp.short != null) C.pset(p, 'short', L, C.clip(inp.short, 600), langs);
      if (inp.body != null) C.pset(p, ['body', 'desc', 'long'].find(k => C.phas(p, k, L)) || 'body', L, C.clip(inp.body, 4000), langs);
      if (Array.isArray(inp.sizes) && inp.sizes.length) p.sizes = sizesOf(inp.sizes, p.sizes);
      changed('تعديل المنتج: ' + C.tget(p.name, L)); return 'تم التعديل';
    }
    case 'add_product': {
      if (!Array.isArray(inp.sizes) || !inp.sizes.length) throw new Error('أضف سعرًا واحدًا على الأقل');
      const p = C.newProduct(d, { name: C.clip(inp.name, 140), L, cat: inp.cat });
      if (inp.short) C.pset(p, 'short', L, C.clip(inp.short, 600), langs);
      if (inp.body) C.pset(p, ['body', 'desc', 'long'].find(k => C.phas(p, k, L)) || 'body', L, C.clip(inp.body, 4000), langs);
      p.sizes = sizesOf(inp.sizes, null);
      if (inp.photo_key && C.imgUrlOf(c.st, inp.photo_key)) p.img = path.basename(inp.photo_key);
      d.products.push(p); changed('إضافة منتج: ' + inp.name); return { ok: true, pid: p.id };
    }
    case 'delete_product': { const i = (d.products || []).findIndex(x => x.id === inp.pid); if (i < 0) throw new Error('المنتج غير موجود'); if (d.products.length < 2) throw new Error('يجب أن يبقى منتج واحد على الأقل'); const [p] = d.products.splice(i, 1); changed('حذف منتج: ' + C.tget(p.name, L)); return 'تم الحذف'; }
    case 'set_product_photo': { const p = P(inp.pid); if (!p) throw new Error('المنتج غير موجود'); const k = path.basename(String(inp.key)); if (!C.imgUrlOf(c.st, k)) throw new Error('الصورة غير موجودة'); p.img = k; if (Array.isArray(p.gal)) p.gal = [k, ...p.gal.filter(x => x !== k)].slice(0, 8); delete p.cut; changed('تغيير صورة ' + C.tget(p.name, L)); return 'تم التعديل'; }
    case 'list_texts': { const all = C.textFields(d).filter(f => !inp.section || f.path.split('.')[0] === inp.section); return all.slice(0, 250).map(f => ({ path: f.path, value: f.kind === 'num' ? f.v : C.tget(f.v, L).slice(0, 300) })); }
    case 'set_text': {
      const f = C.textFields(d).find(x => x.path === inp.path); if (!f) throw new Error('المسار غير موجود، استعمل list_texts');
      const [par, key] = C.parentOf(d, f.path);
      if (f.kind === 'num') { const n = Number(inp.value); if (!Number.isFinite(n) || n < 0) throw new Error('الرقم غير صحيح'); par[key] = n; } else C.tset(par, key, L, C.clip(inp.value, 6000), langs);
      changed('تعديل النص: ' + f.path); return 'تم التعديل';
    }
    case 'get_colors': { const cur = (d.design && d.design.vars) || {}; return C.colorVars(d).map(v => ({ name: v.name, value: cur[v.name] || v.def })); }
    case 'set_colors': { const ok = new Set(C.colorVars(d).map(v => v.name)), vars = { ...((d.design && d.design.vars) || {}) }; let n = 0; for (const [k, v] of Object.entries(inp.vars || {})) if (ok.has(k) && /^#[0-9a-fA-F]{6}$/.test(v)) { vars[k] = v.toLowerCase(); n++; } if (!n) throw new Error('لم يُقبل أي لون، استعمل get_colors'); d.design = { ...(d.design || {}), vars }; changed('تعديل الألوان'); return `تم تعديل ${n} ألوان`; }
    case 'set_custom_css': { d.custom_css = String(inp.css || '').replace(/<\/?style/gi, '').replace(/@import/gi, '').slice(0, 20000); changed('تعديل التصميم (CSS)'); return 'تمت الإضافة'; }
    case 'list_photos': return C.imagesOf(c.st).map(x => x.key).slice(0, 300);
    case 'list_site_photos': return sitePhotos(d).slice(0, 200).map(x => ({ path: x.path, key: x.v }));
    case 'set_site_photo': {
      const f = sitePhotos(d).find(x => x.path === inp.path); if (!f) throw new Error('المكان غير موجود، استعمل list_site_photos');
      const k = String(inp.key || '').replace(/\.(jpg|webp)$/, ''); if (!C.imagesOf(c.st).some(x => x.key === k)) throw new Error('الصورة غير موجودة، استعمل list_photos');
      f.par[f.k] = k; changed('تغيير صورة: ' + f.path); return 'تم تغيير الصورة';
    }
    case 'list_instagram_media': return require('./dash-social').mediaChoices(c).slice(0, 150).map(x => ({ kind: x.kind, file: x.file }));
    case 'create_montage': { const id = require('./dash-montage').start(c, inp, uid, true); return `بدأ تركيب الفيديو رقم ${id}. سيظهر في قسم «المونتاج» بعد دقيقة أو دقيقتين، ثم يمكن نشره عبر prepare_instagram_post بعد أن يجهز.`; }
    case 'prepare_instagram_post': { const id = require('./dash-social').createDraft(c, inp, uid, true); return `تم حفظ المسودة رقم ${id} في قسم Instagram. لن تُنشر حتى يضغط العميل «تأكيد النشر».`; }
    default: throw new Error('أداة غير معروفة');
  }
}

// أماكن الصور فالسيت (صفحات، أقسام، قبل/بعد)
const IMGK = new Set(['img', 'img2', 'poster', 'before', 'after']);
const SKIP_IMG_TOP = new Set(['products', 'design', 'pixels', 'sample', 'refs', 'ui', 'private', 'shots']);
function sitePhotos(d) {
  const out = [];
  const walk = (o, p) => {
    if (Array.isArray(o)) return o.forEach((v, i) => walk(v, p + '.' + i));
    if (!o || typeof o !== 'object') return;
    for (const [k, v] of Object.entries(o)) {
      if (IMGK.has(k) && typeof v === 'string' && /^[\w-]{1,80}$/.test(v)) out.push({ path: p + '.' + k, v, par: o, k });
      else if (v && typeof v === 'object') walk(v, p + '.' + k);
    }
  };
  for (const [k, v] of Object.entries(d || {})) if (!SKIP_IMG_TOP.has(k) && v && typeof v === 'object') walk(v, k);
  return out;
}

function systemFor(c) {
  return `أنت المساعد ديال «${c.p.business_name}» فداشبورد الوكالة. الكليان هو مول المشروع، وكيطلب منك تبدل السيت ديالو (${'/wakala/s/' + c.st.slug}).
- أجب دائمًا بالعربية الفصحى بأسلوب مهني وواضح وموجز، إلا إذا كتب العميل بلغة أخرى فأجبه بلغته.
- كتبدل غير بالأدوات اللي عندك. قبل ما تبدل منتوج، شوف اللائحة (list_products) باش تعرف الـ id الصحيح. لا تخترع منتوج ولا ثمن ولا شهادة ما قالهاش الكليان.
- إلا الطلب ما واضحش (مثلا ما قالش الثمن ديال منتوج جديد)، سول سؤال واحد قبل ما تبدل.
- الكتبة اللي كتكتب فالسيت: بلغة السيت (العربية الفصحى البسيطة ولا اللغة اللي طلب)، علمية ومقنعة: سمي المكونات وكيفاش كيخدمو، بلا مبالغة وبلا وعود طبية.
- السيت فيه هاد اللغات: ${(c.d.langs || ['ar']).join(', ')}. إلا بدلتي كتبة وكاينين لغات أخرى، بدلها فكاع اللغات إلا طلب الكليان.
- باش تبدل صورة فالسيت: list_site_photos ثم set_site_photo. الصور الجديدة ديال الذكاء الاصطناعي كتصاوب فقسم «الصور».
- إلا طلب فيديو مونتاج (يجمع صور وفيديوهات): list_instagram_media ثم create_montage بالترتيب اللي طلب. النص فوق الفيديو كيزيدو هو من قسم «المونتاج».
- إلا طلب الكليان ينشر فInstagram: list_instagram_media ثم prepare_instagram_post بنص مقنع بلغة الحساب. أنت ما كتنشرش أبدًا: قول ليه المسودة واجدة فقسم Instagram وخاصو يضغط «تأكيد النشر».
- فالأخير قول للكليان شنو تبدل بالضبط فجملة ولا جوج.`;
}

const jobs = new Map(); // id → { status, reply, cost, changes, error }
async function runAgent(c, uid, text, photoKey, W) {
  const Anthropic = require('@anthropic-ai/sdk');
  const client = new Anthropic();
  const hist = q.all('SELECT role, text FROM wakala_agent_msgs WHERE project_id = ? ORDER BY id DESC LIMIT 12', c.p.id).reverse();
  const messages = [];
  for (const m of hist) { const role = m.role === 'user' ? 'user' : 'assistant'; if (messages.length && messages[messages.length - 1].role === role) messages[messages.length - 1].content += '\n' + m.text; else messages.push({ role, content: m.text }); }
  if (messages.length && messages[0].role !== 'user') messages.shift();
  const content = [];
  if (photoKey) {
    const dir = path.join(C.IMG, path.basename(c.st.slug));
    const f = ['jpg', 'webp'].map(e => path.join(dir, path.basename(photoKey) + '.' + e)).find(x => fs.existsSync(x));
    if (f) { const buf = fs.readFileSync(f); const t = require('./dash-site').imgType(buf); if (buf.length < 4.5e6 && t) content.push({ type: 'image', source: { type: 'base64', media_type: t === 'jpg' ? 'image/jpeg' : 'image/' + t, data: buf.toString('base64') } }); }
    content.push({ type: 'text', text: `(أرسل العميل صورة، وحُفظت في الموقع بالمفتاح ${path.basename(photoKey)})` });
  }
  content.push({ type: 'text', text });
  if (messages.length && messages[messages.length - 1].role === 'user') messages.push({ role: 'assistant', content: 'حسنًا.' });
  messages.push({ role: 'user', content });
  let usd = 0, reply = '';
  const ch = [];
  for (let i = 0; i < 12; i++) {
    const res = await client.beta.messages.create({ model: MODEL(), max_tokens: 8000, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default', output_config: { effort: 'medium' }, system: systemFor(c), tools: TOOLS, messages });
    usd += usdOf(res.model, res.usage || {});
    if (res.stop_reason === 'refusal') { reply = 'عذرًا، لا يمكنني تنفيذ هذا الطلب.'; break; }
    messages.push({ role: 'assistant', content: res.content });
    const text_ = res.content.filter(b => b.type === 'text').map(b => b.text).join('\n').trim();
    if (res.stop_reason !== 'tool_use') { reply = text_; break; }
    const results = [];
    for (const b of res.content.filter(x => x.type === 'tool_use')) {
      try { const out = runTool(c, b.name, b.input || {}, ch, uid); results.push({ type: 'tool_result', tool_use_id: b.id, content: typeof out === 'string' ? out : JSON.stringify(out).slice(0, 20000) }); }
      catch (e) { results.push({ type: 'tool_result', tool_use_id: b.id, content: e.message, is_error: true }); }
    }
    messages.push({ role: 'user', content: results });
    reply = text_;
  }
  if (ch.length) C.saveStore(c.st, c.d, 'المساعد: ' + ch.slice(0, 3).join('، '), uid);
  const price = W.priceFor(usd);
  W.charge(c.p.id, { service: 'المساعد Claude' + (ch.length ? ` (${ch.length} تعديلات)` : ''), realUsd: usd, by: uid, force: true });
  q.run('INSERT INTO wakala_agent_msgs(project_id, role, text, cost, changes) VALUES (?,?,?,?,?)', c.p.id, 'assistant', reply || 'تم.', price, ch.length);
  return { reply: reply || 'تم.', cost: price, changes: ch };
}

module.exports = function (r, W) {
  r.get('/wakala/dashboard/agent', (req, res) => {
    const c = C.ctxFor(req);
    if (!c) return res.redirect(req.user ? '/wakala/dashboard' : '/wakala/login');
    C.noStore(res);
    const msgs = q.all('SELECT * FROM wakala_agent_msgs WHERE project_id = ? ORDER BY id DESC LIMIT 40', c.p.id).reverse();
    const est = W.priceFor(EST_USD);
    res.send(C.page(req, c, 'agent', 'المساعد Claude', `
<section class="dhead"><div><p class="kick">${h(c.p.business_name)}</p><h1>المساعد Claude</h1><p class="mute">اكتب طلبك أو سجّله صوتيًا، مثل: «أضف منتجًا جديدًا» أو «غيّر سعر...» أو «غيّر لون الأزرار». ينفّذ المساعد التعديل مباشرة في موقعك، ويمكنك التراجع عن أي تعديل من «الموقع ← سجل التعديلات».</p></div>
<div class="card wal mini"><span>الرصيد</span><b dir="ltr">${W.dh(W.balance(c.p.id))}</b></div></section>
${!c.st ? '<p class="card mute">لم يُنشأ موقعك بعد. سيعمل المساعد فور إطلاق الموقع.</p>' : !aiOn() ? '<p class="card alert">المساعد غير مفعّل حاليًا. يُرجى التواصل مع الوكالة.</p>' : ''}
<section class="card achat" aria-live="polite"><div class="msgs" id="msgs">${msgs.map(m => `<div class="m ${m.role === 'user' ? 'u' : 'a'}">${m.photo ? `<img src="${h(C.imgUrlOf(c.st, m.photo))}" alt="">` : ''}<p>${h(m.text)}</p>${m.role !== 'user' && m.cost ? `<small dir="ltr">−${W.dh(m.cost)}${m.changes ? ` · ${m.changes} تعديلات` : ''}</small>` : ''}</div>`).join('') || '<p class="mute empty">لا توجد رسائل بعد. مثال: «غيّر سعر الزعفران 1 غرام إلى 45 درهمًا».</p>'}</div>
<form class="ask" id="askf" ${!c.st || !aiOn() ? 'aria-disabled="true"' : ''}>
  <div id="pv" class="pv" hidden><img alt=""><button type="button" class="btn line sm" data-pv-del>إزالة</button></div>
  <textarea id="askt" rows="2" maxlength="3000" placeholder="اكتب طلبك أو اضغط على الميكروفون للتحدث…"></textarea>
  <div class="row"><button type="button" class="btn line sm mic" id="mic" aria-pressed="false">🎙️ تحدّث</button>
  <select id="micl" aria-label="لغة التحدث"><option value="ar-MA">الدارجة المغربية</option><option value="ar-SA">العربية الفصحى</option><option value="fr-FR">Français</option></select>
  <label class="btn line sm up">📷 صورة<input type="file" id="askp" accept="image/jpeg,image/png,image/webp" hidden></label>
  <button class="btn" id="asks">إرسال</button></div>
  <p class="mute small">تكلفة الرسالة الواحدة نحو <bdi dir="ltr">${W.dh(est)}</bdi>، وتظهر التكلفة الفعلية أسفل كل رد. يجب أن يتوفر رصيدك على هذا المبلغ على الأقل.</p>
</form></section>`));
  });

  r.post('/wakala/dash/api/agent', express.json({ limit: '20kb' }), (req, res) => {
    const c = C.ctxFor(req);
    if (!c || !c.st) return res.status(403).json({ ok: false, error: 'ليست لديك صلاحية الوصول' });
    if (!aiOn()) return res.status(503).json({ ok: false, error: 'المساعد غير مفعّل حاليًا' });
    const text = C.clip((req.body || {}).text, 3000), photo = C.clip((req.body || {}).photo, 60).replace(/[^\w-]/g, '');
    if (!text) return res.status(400).json({ ok: false, error: 'اكتب طلبك أولًا' });
    if (!W.canAfford(c.p.id, W.priceFor(EST_USD))) return res.status(402).json({ ok: false, error: 'رصيدك غير كافٍ. يُرجى شحن الرصيد لاستخدام المساعد.' });
    if ([...jobs.values()].some(j => j.pid === c.p.id && j.status === 'running')) return res.status(409).json({ ok: false, error: 'المساعد ما يزال يعالج طلبك السابق' });
    q.run('INSERT INTO wakala_agent_msgs(project_id, role, text, photo) VALUES (?,?,?,?)', c.p.id, 'user', text, photo || null);
    const id = crypto.randomBytes(8).toString('hex');
    jobs.set(id, { pid: c.p.id, status: 'running', at: Date.now() });
    runAgent(c, req.user.id, text, photo, W)
      .then(o => jobs.set(id, { pid: c.p.id, status: 'done', ...o, balance: W.dh(W.balance(c.p.id)), costTxt: W.dh(o.cost) }))
      .catch(e => { console.error('wakala agent', e.message); q.run('INSERT INTO wakala_agent_msgs(project_id, role, text) VALUES (?,?,?)', c.p.id, 'assistant', 'تعذّر إكمال الطلب: ' + String(e.message).slice(0, 200)); jobs.set(id, { pid: c.p.id, status: 'failed', error: 'تعذّر إكمال الطلب، يُرجى المحاولة بعد قليل.' }); });
    res.json({ ok: true, job: id });
  });
  r.get('/wakala/dash/api/agent/:job', (req, res) => {
    const j = jobs.get(String(req.params.job));
    const c = C.ctxFor(req, j && j.pid);
    if (!j || !c) return res.status(404).json({ ok: false });
    res.json({ ok: true, ...j });
    if (j.status !== 'running') setTimeout(() => jobs.delete(String(req.params.job)), 60e3).unref();
  });
};
module.exports.runTool = runTool;
module.exports.usdOf = usdOf;
module.exports.TOOLS = TOOLS;
