'use strict';
// الذكاء الاصطناعي: نص صفحة الهبوط ونص الإعلانات (Claude) + الصور والفيديوهات (Higgsfield).
// المفاتيح تُقرأ من متغيرات البيئة فقط: ANTHROPIC_API_KEY و HIGGSFIELD_API_KEY.
// كل ميزة تبقى متوقفة حتى يُضاف مفتاحها.
const { q, tx, setting, num } = require('./db');
const L = require('./logic');
const S = require('./storage');

const env = k => (process.env[k] || '').trim();
const textEnabled = () => !!env('ANTHROPIC_API_KEY');
const mediaEnabled = () => !!(env('HF_CREDENTIALS') || env('HIGGSFIELD_API_KEY'));

// ───────────── الفوترة ─────────────
// ai_billing = platform (المنصة تتحمل التكلفة) أو marketer (تُخصم من رصيد المسوّق)
function priceFor(kind) {
  if (setting('ai_billing') !== 'marketer') return 0;
  return num({ text: 'ai_price_text', image: 'ai_price_image', video: 'ai_price_video', chat: 'ai_price_chat' }[kind] || 'ai_price_video');
}
function charge(userId, kind, note) {
  const price = priceFor(kind);
  if (!price) return 0;
  if (L.balance(userId) < price) throw new Error(`رصيدك لا يكفي. تكلفة هذه العملية ${price} ${setting('currency')}`);
  q.run('INSERT INTO ledger(user_id, kind, amount, note) VALUES (?,?,?,?)', userId, 'ai_charge', -price, note);
  return price;
}
function refund(userId, amount, note) {
  if (amount > 0) q.run('INSERT INTO ledger(user_id, kind, amount, note) VALUES (?,?,?,?)', userId, 'ai_refund', amount, note);
}

// ───────────── النص (Claude) ─────────────
let _client = null;
function client() {
  if (!_client) { const Anthropic = require('@anthropic-ai/sdk'); _client = new Anthropic(); }
  return _client;
}
const LANG_NAME = { ar: 'العربية الفصحى البسيطة', darija: 'الدارجة المغربية بحروف عربية', fr: 'الفرنسية' };
const STYLE_NAME = { luxury: 'فاخر وأنيق', minimal: 'بسيط وهادئ', offer: 'عرض وتخفيض (بدون مبالغة وبدون عدّاد وهمي)', story: 'قصة قصيرة تبدأ من موقف يومي', rose: 'ناعم ورقيق', olive: 'طبيعي وهادئ', navy: 'رسمي وأنيق', burgundy: 'شتوي دافئ وراقٍ', sand: 'مغربي دافئ', mono: 'جريء ومباشر', velvet: 'فخم وهادئ', sky: 'خفيف ومريح' };

function productBrief(p) {
  const vs = q.all('SELECT size, color, stock FROM variants WHERE product_id = ?', p.id);
  const sizes = [...new Set(vs.map(v => v.size).filter(Boolean))].join('، ');
  const colors = [...new Set(vs.map(v => v.color).filter(Boolean))].join('، ');
  return `اسم الموديل: ${p.name}\nالصنف: ${p.category || '—'}\nالوصف من المصنع: ${p.description || '—'}\nالمقاسات: ${sizes || '—'}\nالألوان: ${colors || '—'}`;
}

async function askJson(prompt, maxTokens = 4000, system = null) {
  const H = require('./health');
  let res;
  try { res = await client().beta.messages.create({
    model: setting('ai_text_model') || 'claude-opus-5-5',
    max_tokens: maxTokens,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: { effort: 'low' },
    system: system || 'أنت كاتب نصوص تسويقية لمتاجر الملابس في المغرب (الدفع عند الاستلام). تكتب نصاً صادقاً: لا تخترع آراء زبائن ولا أرقام مبيعات ولا عدّادات وهمية ولا ادعاءات لم ترد في وصف المنتج. أجب بكائن JSON واحد فقط بدون أي نص قبله أو بعده.',
    messages: [{ role: 'user', content: prompt }],
  }); } catch (e) {
    const raw = `${e.status ? `(${e.status}) ` : ''}${e.message}`;
    H.report('claude', raw);
    const err = new Error(H.plain('claude', raw)); err.final = H.fatal(raw); throw err;
  }
  H.clear('claude');
  if (res.stop_reason === 'refusal') throw new Error('رفض النموذج هذا الطلب');
  const text = res.content.filter(b => b.type === 'text').map(b => b.text).join('');
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) throw new Error('لم يُرجع النموذج نصاً صالحاً');
  return JSON.parse(m[0]);
}

// نص احتياطي بدون مفتاح (قالب ثابت) حتى تعمل الصفحة من أول يوم
// النص الجاهز للموديل (تكتبه الإدارة مرة واحدة) يُستعمل عندما لا يكون Claude مفعّلاً، أو يفشل
function kitContent(p, lang) {
  if (!p || !p.lp_kit) return null;
  try {
    const j = JSON.parse(p.lp_kit);
    const k = j.kits ? j.kits[lang] : ((j.lang || 'darija') === lang ? j : null);
    return k ? require('./lpcontent').clean(k) : null;
  } catch { return null; }
}
function fallbackContent(p, lang) {
  const kit = kitContent(p, lang);
  if (kit && kit.headline) return { ...baseFallback(p, lang), ...kit };
  return baseFallback(p, lang);
}
function baseFallback(p, lang) {
  const fr = lang === 'fr';
  if ((p.vertical || 'clothing') !== 'clothing') {
    const gulf = p.market && p.market !== 'MA';
    if (fr) return { headline: p.name, subheadline: 'Paiement à la livraison', bullets: ['Paiement à la réception', 'Livraison rapide', 'Service client sur WhatsApp'], description: p.description || '', faq: [{ q: 'Comment payer ?', a: 'Vous payez en espèces au livreur à la réception.' }], cta: 'Commander maintenant', urgency: '' };
    return { headline: p.name, subheadline: gulf ? 'الدفع عند الاستلام والتوصيل السريع' : 'الدفع عند الاستلام والتوصيل إلى جميع المدن',
      bullets: ['الدفع نقداً عند الاستلام', 'توصيل سريع إلى باب المنزل', 'خدمة الزبناء على واتساب'], description: p.description || '',
      faq: [{ q: 'كيف أدفع؟', a: 'تدفع نقداً لعامل التوصيل عند استلام الطلبية.' }, { q: 'كم يستغرق التوصيل؟', a: gulf ? 'عادة من 2 إلى 5 أيام حسب المدينة.' : 'عادة من 24 إلى 72 ساعة حسب المدينة.' }],
      cta: lang === 'darija' ? 'طلب دابا' : 'اطلب الآن', urgency: '' };
  }
  if (fr) return {
    headline: p.name, subheadline: 'Paiement à la livraison partout au Maroc',
    bullets: ['Tissu agréable au quotidien', 'Plusieurs tailles et couleurs', 'Livraison dans toutes les villes', 'Vous payez à la réception'],
    description: p.description || '', faq: [{ q: 'Comment payer ?', a: 'Vous payez en espèces au livreur à la réception.' }, { q: 'Délai de livraison ?', a: 'Généralement 24 à 72 heures selon la ville.' }],
    cta: 'Commander maintenant', urgency: '',
  };
  return {
    headline: p.name,
    subheadline: lang === 'darija' ? 'خلّص ملّي توصلك الطلبية، التوصيل لجميع المدن' : 'الدفع عند الاستلام والتوصيل إلى جميع المدن',
    bullets: lang === 'darija'
      ? ['ثوب مريح للّبس اليومي', 'مقاسات وألوان مختلفة', 'التوصيل لكاع المدن', 'كتخلّص غير ملّي كتوصلك']
      : ['قماش مريح للاستعمال اليومي', 'مقاسات وألوان متعددة', 'توصيل إلى جميع المدن', 'تدفع فقط عند الاستلام'],
    description: p.description || '',
    faq: lang === 'darija'
      ? [{ q: 'كيفاش نخلّص؟', a: 'كتخلّص كاش للموزع ملّي توصلك الطلبية.' }, { q: 'شحال كتاخد التوصيلة؟', a: 'غالباً من 24 حتى 72 ساعة على حسب المدينة.' }]
      : [{ q: 'كيف أدفع؟', a: 'تدفع نقداً لعامل التوصيل عند استلام الطلبية.' }, { q: 'كم يستغرق التوصيل؟', a: 'عادة من 24 إلى 72 ساعة حسب المدينة.' }],
    cta: lang === 'darija' ? 'طلب دابا' : 'اطلب الآن',
    urgency: '',
  };
}

function systemFor(p) {
  const MK = require('./markets'), v = MK.VERTICALS[p.vertical || 'clothing'] || 'منتجات', m = MK.get(p.market).name;
  const extra = p.vertical === 'cosmetics' ? ' منتجات التجميل: لا ادعاءات طبية، لا «علاج» ولا «شفاء» ولا نتائج مضمونة ولا «قبل وبعد»، لأن الإعلانات كترفض.' : p.vertical === 'food' ? ' المنتجات الغذائية: لا ادعاءات صحية أو علاجية.' : '';
  return `أنت كاتب نصوص تسويقية لمتاجر ${v} في ${m} (الدفع عند الاستلام). تكتب نصاً صادقاً: لا تخترع آراء زبائن ولا أرقام مبيعات ولا عدّادات وهمية ولا ادعاءات لم ترد في وصف المنتج.${extra} أجب بكائن JSON واحد فقط بدون أي نص قبله أو بعده.`;
}
// التصاور الحقيقيين ديال الموديل (من المعمل) باش Claude يحللهم بعينيه، ماشي غير من الوصف
function productPhotos(productId, k = 3) {
  const fs = require('node:fs'), path = require('node:path');
  const out = [];
  for (const c of q.all("SELECT file FROM creatives WHERE product_id = ? AND kind = 'image' AND COALESCE(original_name,'') NOT LIKE 'ai-%' ORDER BY id LIMIT ?", productId, k)) {
    try {
      const buf = fs.readFileSync(path.join(S.UP, c.file));
      if (buf.length > 4.5e6) continue;
      out.push({ type: 'image', source: { type: 'base64', media_type: /\.png$/i.test(c.file) ? 'image/png' : /\.webp$/i.test(c.file) ? 'image/webp' : 'image/jpeg', data: buf.toString('base64') } });
    } catch {}
  }
  return out;
}
// الإعلان الرابح من الرادار إلا كان الموديل جا منو: الهوك والزاوية ديالو
function winnerAd(productId) {
  try { return q.get("SELECT title, body FROM radar_items WHERE product_id = ? ORDER BY id DESC LIMIT 1", productId); } catch { return null; }
}
async function generateLpContent({ marketerId, product, style, lang, notes }) {
  if (!textEnabled()) return { content: fallbackContent(product, lang), ai: false };
  const cost = charge(marketerId, 'text', `نص صفحة هبوط: ${product.name}`);
  try {
    const photos = productPhotos(product.id), win = winnerAd(product.id);
    const text = `اكتب نص صفحة هبوط لهذا الموديل.
${photos.length ? `عندك ${photos.length} تصاور حقيقيين ديال الموديل. حللهم بعينيك قبل ما تكتب: نوع القطعة، القماش والملمس، القصة والطول، التفاصيل (البوطونات، القب، الجيوب، الياقة…)، الستايل، وفين وكيفاش كتلبس. كتب من التحليل ديالك ومن الوصف، وما تخترعش حاجة ما كتبانش فالتصاور ولا فالوصف.` : ''}
${productBrief(product)}
${win ? `الإعلان الرابح اللي جا منو هاد الموديل (خود منو الزاوية والهوك والطريقة، وما تنقلش الكلام كيما هو): ${String(win.title || '').slice(0, 200)} — ${String(win.body || '').slice(0, 600)}` : ''}
الأسلوب: ${STYLE_NAME[style] || style}
اللغة: ${LANG_NAME[lang] || lang}
${notes ? 'ملاحظات المسوّق: ' + String(notes).slice(0, 600) : ''}
${require('./lpcontent').AI_SPEC}${notes ? '\n' + require('./lpcontent').DESIGN_SPEC(Object.entries(require('./lp').STYLES).map(([k, v]) => `${k} (${v.name})`).join('، ')) : ''}`;
    const c = await askJson(photos.length ? [{ type: 'text', text }, ...photos] : text, 7000, systemFor(product));
    return { content: normalizeContent(c, product, lang), ai: true, cost };
  } catch (e) { refund(marketerId, cost, 'استرجاع: فشل توليد النص'); throw e; }
}
function normalizeContent(c, p, lang) {
  const fb = fallbackContent(p, lang);
  const o = require('./lpcontent').clean(c || {});
  if (c && c.theme && require('./lp').STYLES[c.theme]) o.theme = c.theme;
  for (const k of ['headline', 'subheadline', 'cta']) if (!o[k]) o[k] = fb[k];
  if (!o.bullets || !o.bullets.length) o.bullets = fb.bullets;
  if (!o.faq || !o.faq.length) o.faq = fb.faq;
  if (!o.description) o.description = fb.description;
  return o;
}

async function generateAdCopy({ marketerId, product, lang, platform, kind }) {
  if (!textEnabled()) return { primary_text: `${product.name} — الدفع عند الاستلام والتوصيل إلى جميع المدن. اطلب الآن.`, headline: product.name, ai: false };
  const cost = charge(marketerId, 'text', `نص إعلان: ${product.name}`);
  try {
    const c = await askJson(`اكتب نص إعلان ${platform === 'tiktok' ? 'تيك توك' : 'فيسبوك وإنستغرام'} لهذا الموديل.
${productBrief(product)}
اللغة: ${LANG_NAME[lang] || lang}
${kind ? `نوع الإعلان: ${kind}
` : ''}ممنوع: أرقام زبناء، عداد تنازلي، «الكمية محدودة» أو أي ضغط بالوقت، وعود مضمونة، «الأرخص» أو «رقم 1».
أرجع JSON: primary_text (نص الإعلان، 2 إلى 4 أسطر قصيرة)، headline (عنوان قصير لا يتجاوز 40 حرفاً).`, 1500);
    return { primary_text: String(c.primary_text || '').slice(0, 1000), headline: String(c.headline || product.name).slice(0, 60), ai: true };
  } catch (e) { refund(marketerId, cost, 'استرجاع: فشل توليد نص الإعلان'); throw e; }
}

// ───────────── الصور والفيديو (Higgsfield) ─────────────
// الواجهة البرمجية لـ Higgsfield غير متزامنة: نرسل الطلب، نأخذ رقمه، ثم نسأل عن حالته.
// المسارات وشكل الطلب قابلة للتعديل من الإعدادات لأن أسماء النماذج تتغير.
const JOB_KIND = { image: ['hf_image_model', 'hf_image_template', 'image'], video: ['hf_video_model', 'hf_video_template', 'video'], swap: ['hf_swap_model', 'hf_swap_template', 'video'] };

function fillTemplate(tpl, vars) {
  const esc = v => JSON.stringify(String(v ?? '')).slice(1, -1);
  const out = tpl.replace(/\{\{(\w+)\}\}/g, (_, k) => esc(vars[k]));
  const obj = JSON.parse(out);
  // حذف العناصر الفارغة من القوائم، وحذف القائمة إذا فرغت
  for (const [k, v] of Object.entries(obj)) if (Array.isArray(v)) { const f = v.filter(x => x !== ''); if (f.length) obj[k] = f; else delete obj[k]; }
  return obj;
}
// Higgsfield كيطلب Key ID و Secret: إما HIGGSFIELD_API_KEY = "id:secret"، ولا HIGGSFIELD_API_KEY = id و HIGGSFIELD_API_SECRET = secret
function hfCreds() {
  let key = String(env('HF_CREDENTIALS') || env('HIGGSFIELD_API_KEY') || '').trim().replace(/^(Key|Bearer)\s+/i, '');
  const sec = String(env('HIGGSFIELD_API_SECRET') || '').trim();
  if (sec && !key.includes(':')) key = `${key}:${sec}`;
  const [id, secret] = key.includes(':') ? [key.slice(0, key.indexOf(':')), key.slice(key.indexOf(':') + 1)] : [key, ''];
  return { key, id, secret };
}
function hfHeaders() {
  const c = hfCreds();
  const scheme = env('HIGGSFIELD_AUTH_SCHEME') || 'Key';
  const hd = { Authorization: scheme ? `${scheme} ${c.key}` : c.key, 'Content-Type': 'application/json', Accept: 'application/json' };
  if (c.secret) { hd['hf-api-key'] = c.id; hd['hf-secret'] = c.secret; }
  return hd;
}
const hfUrl = p => setting('hf_api_base').replace(/\/$/, '') + p;

// البحث عن أول رابط ملف في رد غير معروف الشكل
function findMediaUrl(o, depth = 0) {
  if (depth > 6 || o == null) return null;
  if (typeof o === 'string') return /^https?:\/\/\S+\.(mp4|mov|webm|jpe?g|png|webp)(\?|$)/i.test(o) ? o : null;
  if (Array.isArray(o)) { for (const x of o) { const r = findMediaUrl(x, depth + 1); if (r) return r; } return null; }
  if (typeof o === 'object') {
    for (const k of ['url', 'video_url', 'image_url', 'output', 'result', 'results', 'outputs', 'media', 'images', 'videos', 'data']) {
      if (k in o) { const r = findMediaUrl(o[k], depth + 1); if (r) return r; }
    }
    for (const v of Object.values(o)) { const r = findMediaUrl(v, depth + 1); if (r) return r; }
  }
  return null;
}
function findStatus(o) {
  const s = String((o && (o.status || o.state || (o.data && o.data.status))) || '').toLowerCase();
  if (/(complete|succe|done|finish|ready)/.test(s)) return 'done';
  if (/(fail|error|cancel|nsfw|reject)/.test(s)) return 'failed';
  return 'running';
}

// إنشاء مهمة: kind = image | video | swap
function createMediaJob({ marketerId, productId, lpId, kind, prompt, imageUrl, videoUrl, talentUrl, req }) {
  if (!mediaEnabled()) throw new Error('توليد الصور والفيديو متوقف حتى يُضاف مفتاح Higgsfield في إعدادات الخادم');
  const [modelKey] = JOB_KIND[kind] || [];
  if (!modelKey) throw new Error('نوع غير معروف');
  if (!setting(modelKey)) throw new Error('لم يُحدَّد اسم النموذج بعد في إعدادات الإدارة');
  if (!S.publicBase(req).startsWith('https://') && !env('ALLOW_HTTP_MEDIA')) throw new Error('يجب أن يكون الموقع منشوراً برابط https حتى يقرأ Higgsfield صور المنتج');
  return tx(() => {
    const cost = charge(marketerId, kind === 'image' ? 'image' : 'video', `توليد ${kind === 'image' ? 'صورة' : 'فيديو'}`);
    const r = q.run('INSERT INTO ai_jobs(marketer_id, product_id, lp_id, kind, provider, status, prompt, input_json, cost) VALUES (?,?,?,?,?,?,?,?,?)',
      marketerId, productId || null, lpId || null, kind, 'higgsfield', 'queued', String(prompt || '').slice(0, 2000), JSON.stringify({ image_url: imageUrl || '', video_url: videoUrl || '', talent_url: talentUrl || '' }), cost);
    return Number(r.lastInsertRowid);
  });
}

async function submitJob(job) {
  const [modelKey, tplKey] = JOB_KIND[job.kind];
  const inp = JSON.parse(job.input_json || '{}');
  const body = fillTemplate(setting(tplKey), { model: setting(modelKey), prompt: job.prompt, image_url: inp.image_url, video_url: inp.video_url, talent_url: inp.talent_url });
  // صورة العارضة كمرجع ثانٍ حتى لو كان القالب القديم لا يذكرها
  for (const k of ['input_images', 'image_urls']) if (inp.talent_url && Array.isArray(body[k]) && !body[k].includes(inp.talent_url)) body[k].push(inp.talent_url);
  const res = await fetch(hfUrl(setting('hf_submit_path').replace('{model}', setting(modelKey).split('/').map(encodeURIComponent).join('/'))), { method: 'POST', headers: hfHeaders(), body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Higgsfield رفض الطلب (${res.status}): ${JSON.stringify(data).slice(0, 300)}`);
  const id = data.id || data.job_id || data.request_id || (data.data && data.data.id) || (data.job_set && data.job_set.id);
  const url = findMediaUrl(data);
  q.run("UPDATE ai_jobs SET status = 'running', external_id = ?, updated_at = datetime('now') WHERE id = ?", id ? String(id) : null, job.id);
  if (url) await finishJob(job, url);
  else if (!id) throw new Error('لم يُرجع Higgsfield رقم المهمة');
}

async function pollJob(job) {
  const res = await fetch(hfUrl(setting('hf_status_path').replace('{id}', encodeURIComponent(job.external_id))), { headers: hfHeaders() });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`تعذرت قراءة حالة المهمة (${res.status})`);
  const st = findStatus(data);
  const url = findMediaUrl(data);
  if (st === 'failed') throw new Error(`فشلت المهمة عند Higgsfield: ${String(data.error || data.message || data.status || '').slice(0, 200)}`);
  if (url && st !== 'running') await finishJob(job, url);
  else if (url && Date.now() - new Date(job.updated_at.replace(' ', 'T') + 'Z') > 30 * 60e3) await finishJob(job, url);
}

async function finishJob(job, url) {
  require('./health').clear('higgsfield');
  const asset = await S.saveFromUrl({ ownerId: job.marketer_id, kind: JOB_KIND[job.kind][2], source: 'ai', url });
  q.run("UPDATE ai_jobs SET status = 'done', asset_id = ?, updated_at = datetime('now') WHERE id = ?", asset.id, job.id);
  if (job.lp_id) {
    const lp = q.get('SELECT media_json FROM landing_pages WHERE id = ?', job.lp_id);
    if (lp) {
      const media = JSON.parse(lp.media_json || '[]');
      media.push({ t: asset.kind, a: asset.id });
      q.run("UPDATE landing_pages SET media_json = ?, updated_at = datetime('now') WHERE id = ?", JSON.stringify(media), job.lp_id);
    }
  }
  if (job.lab_idea_id) { require('./lab').onIdeaImage(job, asset); return; }
  const ln = job.lp_id && q.get('SELECT id FROM launches WHERE lp_id = ?', job.lp_id);
  if (ln) { try { await require('./launch').onJobDone(job, asset); } catch (e) { console.error('launch hook', e); } }
  else L.notify(job.marketer_id, job.kind === 'image' ? 'الصورة جاهزة' : 'الفيديو جاهز', '', job.lp_id ? `/m/lp/${job.lp_id}` : '/m/ai');
}

function failJob(job, err) {
  if (/Higgsfield|higgsfield/.test(String(err && err.message))) require('./health').report('higgsfield', err.message);
  q.run("UPDATE ai_jobs SET status = 'failed', error = ?, updated_at = datetime('now') WHERE id = ?", String(err.message || err).slice(0, 500), job.id);
  refund(job.marketer_id, job.cost, `استرجاع: فشل مهمة #${job.id}`);
  if (job.lab_idea_id) return;
  const ln = job.lp_id && q.get('SELECT id FROM launches WHERE lp_id = ?', job.lp_id);
  if (ln) require('./launch').onJobFailed(job).catch(e => console.error('launch hook', e));
  else L.notify(job.marketer_id, 'فشل توليد الملف', String(err.message || err).slice(0, 200), '/m/ai');
}

let busy = false;
async function tick() {
  if (busy || !mediaEnabled()) return;
  busy = true;
  try {
    for (const job of q.all("SELECT * FROM ai_jobs WHERE status IN ('queued','running') ORDER BY id LIMIT 20")) {
      try {
        if (job.status === 'queued') await submitJob(job);
        else if (job.external_id) await pollJob(job);
        // مهلة قصوى: ساعتان
        if (Date.now() - new Date(job.created_at.replace(' ', 'T') + 'Z') > 2 * 3600e3) {
          const cur = q.get('SELECT status FROM ai_jobs WHERE id = ?', job.id);
          if (cur.status !== 'done') failJob(job, new Error('انتهت المهلة'));
        }
      } catch (e) {
        // ضغط مؤقت (429، انقطاع): نعاودو حتى 3 مرات قبل ما نحسبوها فاشلة
        const H = require('./health');
        const n = (job.tries || 0) + 1;
        if (!H.fatal(e.message) && /429|rate|overload|ETIMEDOUT|ECONNRESET|fetch failed|ENOTFOUND|socket|\(5\d\d\)/i.test(String(e.message)) && n < 3) {
          q.run("UPDATE ai_jobs SET tries = ?, updated_at = datetime('now') WHERE id = ?", n, job.id);
        } else failJob(job, e);
      }
    }
  } finally { busy = false; }
}
function startWorker() { setInterval(() => tick().catch(e => console.error('ai worker', e)), 5e3).unref(); }

// يعمّر خانات موديل من كلام صاحبه (مكتوب أو بالصوت) ومن التصاور. images: [{media_type, data}] بـ base64.
async function fillProduct({ text, images = [], current = {} }) {
  if (!textEnabled()) throw new Error('التعمير بالذكاء الاصطناعي متوقف حتى تضيف الإدارة مفتاح Anthropic');
  const content = images.slice(0, 4).map(im => ({ type: 'image', source: { type: 'base64', media_type: im.media_type, data: im.data } }));
  content.push({ type: 'text', text: `عمّر معلومات موديل فمنصة أفلييت ديال الحوايج فالمغرب.
المعلومات الحالية: السمية «${current.name || ''}»، الصنف «${current.category || ''}».
كلام صاحب الموديل (ممكن بالدارجة، وممكن فارغ): «${String(text || '').slice(0, 2000) || '—'}»
${content.length > 0 ? `عندك ${content.length} تصاور ديال الموديل.` : 'ما كاينينش تصاور.'}
أرجع JSON فقط بهذه المفاتيح:
name: سمية قصيرة وواضحة بالعربية، ولا null إلا كانت الحالية مزيانة.
category: الصنف بكلمة أو جوج (مثلاً فساتين، عبايات، أطقم).
description: من 2 حتى 4 جمل بالعربية الفصحى البسيطة: نوع القطعة، القماش، القصّة، الطول، كيفاش كتلبس. غير اللي باين فالتصاور ولا اللي تقال.
features: من 3 حتى 5 مميزات قصيرة، غير على حوايج باينة ولا متقالة.
sizes: لائحة المقاسات اللي تقالو (مثلاً «من S حتى XL» = S, M, L, XL)، ولا لائحة فارغة.
colors: الألوان اللي باينين فالتصاور ولا اللي تقالو، بالعربية.
stock: عدد الحبات لكل مقاس ولون إلا تقال هكا (مثلاً «10 فكل مقاس»)، ولا null.
stock_total: المجموع ديال الحبات إلا تقال المجموع (مثلاً «فيه 100 حبة»)، ولا null. إلا تقال المجموع، خلي stock null.
factory_price: ثمن المصنع للقطعة بالدرهم إلا تقال، ولا null.
ما تخترعش الثمن ولا الكمية ولا المقاسات. إلا شي حاجة ما معروفاش، خليها فارغة.` });
  const res = await client().beta.messages.create({
    model: setting('ai_text_model') || 'claude-opus-5-5',
    max_tokens: 2000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: { effort: 'low' },
    system: 'كتعمّر معلومات منتجات الملابس من الكلام والتصاور بصدق. ما تخترعش. جاوب بكائن JSON واحد فقط.',
    messages: [{ role: 'user', content }],
  });
  if (res.stop_reason === 'refusal') throw new Error('رفض النموذج هذا الطلب');
  const t = res.content.filter(b => b.type === 'text').map(b => b.text).join('');
  const m = t.match(/\{[\s\S]*\}/);
  if (!m) throw new Error('ما رجعش جواب مفهوم');
  const v = JSON.parse(m[0]);
  const arr = x => (Array.isArray(x) ? x.map(y => String(y).trim()).filter(Boolean).slice(0, 12) : []);
  return {
    name: v.name ? String(v.name).slice(0, 120) : null, category: v.category ? String(v.category).slice(0, 60) : null,
    description: v.description ? String(v.description).slice(0, 1500) : null, features: arr(v.features).slice(0, 6),
    sizes: arr(v.sizes), colors: arr(v.colors),
    stock: Number(v.stock) > 0 ? Math.round(Number(v.stock)) : null, stock_total: Number(v.stock_total) > 0 ? Math.round(Number(v.stock_total)) : null, factory_price: Number(v.factory_price) > 0 ? Number(v.factory_price) : null,
  };
}

module.exports = { hfCreds, hfHeaders, askJson, fillProduct, textEnabled, mediaEnabled, priceFor, charge, refund, client, generateLpContent, generateAdCopy, fallbackContent, createMediaJob, startWorker, tick, findMediaUrl, findStatus, fillTemplate };
