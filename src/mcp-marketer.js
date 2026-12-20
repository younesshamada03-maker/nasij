'use strict';
// موصل Claude الخاص بكل مسوّق: كل مسوّق يربط Claude ديالو بالمنصة برابط خاص به.
// الأدوات لا ترى إلا بيانات هذا المسوّق. خطوات النشر والصرف تحتاج موافقة المسوّق في Claude.
const express = require('express');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const dns = require('node:dns').promises;
const net = require('node:net');
const { q, setting, audit } = require('./db');
const L = require('./logic');
const S = require('./storage');
const LP = require('./lp');

const r = express.Router();

// ───────── الرموز ─────────
const hashToken = t => crypto.createHash('sha256').update(String(t)).digest('hex');
function createToken(userId, label) {
  const token = 'nsj_' + crypto.randomBytes(24).toString('hex');
  q.run('INSERT INTO mcp_tokens(user_id, token_hash, hint, label) VALUES (?,?,?,?)', userId, hashToken(token), token.slice(-4), String(label || '').slice(0, 60) || null);
  return token;
}
function userForToken(t) {
  if (!/^nsj_[a-f0-9]{48}$/.test(String(t || ''))) return null;
  const row = q.get('SELECT * FROM mcp_tokens WHERE token_hash = ? AND revoked_at IS NULL', hashToken(t));
  if (!row) return null;
  const u = q.get("SELECT * FROM users WHERE id = ? AND role = 'marketer' AND status = 'active'", row.user_id);
  if (!u) return null;
  if (!row.last_used_at || Date.now() - Date.parse(row.last_used_at.replace(' ', 'T') + 'Z') > 300e3) q.run("UPDATE mcp_tokens SET last_used_at = datetime('now') WHERE id = ?", row.id);
  return u;
}

// ───────── الدليل (المهارة) ─────────
const SKILL_DIR = path.join(__dirname, '..', 'claude-plugin', 'nasij', 'skills', 'nasij-khedma');
let playbookCache = null;
function playbook() {
  if (playbookCache) return playbookCache;
  try { playbookCache = fs.readFileSync(path.join(SKILL_DIR, 'SKILL.md'), 'utf8').replace(/^---[\s\S]*?---\s*/, ''); }
  catch { playbookCache = 'الدليل غير متوفر على الخادم.'; }
  return playbookCache;
}
function adRules() {
  const n = k => Number(setting(k)) || 0;
  return {
    currency: setting('ad_currency') || 'USD',
    cpc_max: n('ad_cpc_max'), ctr_min_percent: n('ad_ctr_min'), cpm_max: n('ad_cpm_max'),
    min_impressions: n('ad_min_impressions') || 1000,
    scaling: setting('ad_scaling') || 'لم تحدد الإدارة طريقة التوسيع بعد. اقترح على المسوّق زيادة الميزانية بحذر (مثلاً 20% كل 24 ساعة للإعلان الرابح) وانتظر موافقته.',
    extra_rules: String(setting('ad_extra_rules') || '').split('\n').map(s => s.trim()).filter(Boolean),
    profit_rules: [
      'القاعدة الأولى هي الربح، ماشي غير CPC: لكل إعلان احسب الحد من get_model.break_even (أقصى ثمن لكل طلب، لكل طلبية مؤكدة، ولكل طلبية مسلّمة) بالثمن ديال الصفحة.',
      'مثال: ربح 100 درهم فالطلبية المسلّمة × 60% تأكيد × 70% تسليم = 42 درهم أقصى ثمن لكل طلب. إلا فاتو الإعلان بعد ما يوصل لعدد كافي ديال الطلبات، اقترح التوقيف.',
      'حكم على الإعلان بثمن الطلبية المؤكدة والمسلّمة ملي تكون الداتا كافية، ماشي بثمن الطلب بوحدو.',
    ],
    always: ['الإعلانات تُنشأ متوقفة (PAUSED) ولا تُشغَّل إلا بموافقة المسوّق', 'أي تغيير في الميزانية أو إيقاف أو توسيع يحتاج موافقة المسوّق', 'لا يُحكم على إعلان قبل min_impressions ظهور'],
  };
}

// ───────── مساعدات ─────────
function slugify(s) {
  const base = String(s || '').toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_]+/g, '-').replace(/-+/g, '-').slice(0, 30);
  return `${base || 'p'}-${crypto.randomBytes(3).toString('hex')}`;
}
function lpUrls(lp, req) {
  const out = [];
  const primary = lp.domain_id && q.get('SELECT host FROM domains WHERE id = ? AND verified = 1', lp.domain_id);
  if (primary) out.push(`https://${primary.host}/${lp.slug}`);
  out.push(`${S.publicBase(req)}/p/${lp.slug}`);
  for (const d of q.all('SELECT host FROM domains WHERE marketer_id = ? AND verified = 1', lp.marketer_id)) {
    const u = `https://${d.host}/${lp.slug}`; if (!out.includes(u)) out.push(u);
  }
  return out;
}
function previewUrl(lp, req, days = 7) {
  const exp = Math.floor(Date.now() / 1000) + days * 86400;
  return `${S.publicBase(req)}/lp-preview/${lp.id}/${exp}/${S.sign(`lpv${lp.id}.${exp}`)}`;
}
function usableProduct(u, id) {
  return q.get("SELECT * FROM products WHERE id = ? AND status = 'active' AND (owner_type = 'factory' OR owner_id = ?)", Number(id) || 0, u.id);
}
function myLp(u, id) {
  const lp = q.get('SELECT * FROM landing_pages WHERE id = ? AND marketer_id = ?', Number(id) || 0, u.id);
  if (!lp) throw new Error('الصفحة غير موجودة');
  return lp;
}
function assetOut(a, req) { return { asset_id: a.id, kind: a.kind, url: S.assetUrl(a, req), name: a.original_name || '', created_at: a.created_at }; }
const cost = p => (p.owner_type === 'factory' ? p.wholesale_price : p.service_fee);
const clip = (v, n) => String(v ?? '').trim().slice(0, n);
const lines = (v, max, len) => (Array.isArray(v) ? v : String(v || '').split('\n')).map(x => clip(x, len)).filter(Boolean).slice(0, max);

function buildContent(a, prev = {}) {
  return require('./lpcontent').clean(a, prev);
}
function buildMedia(u, productId, list) {
  if (!Array.isArray(list)) throw new Error('media يجب أن تكون لائحة');
  const out = [];
  for (const m of list.slice(0, 30)) {
    if (m && m.asset_id) {
      const a = q.get("SELECT * FROM assets WHERE id = ? AND owner_id = ? AND kind IN ('image','video')", Number(m.asset_id), u.id);
      if (!a) throw new Error(`الملف ${m.asset_id} غير موجود في ملفاتك`);
      out.push({ t: a.kind, a: a.id });
    } else if (m && m.creative_id) {
      const c = q.get('SELECT * FROM creatives WHERE id = ? AND product_id = ?', Number(m.creative_id), productId);
      if (!c) throw new Error(`الصورة ${m.creative_id} ليست من مكتبة هذا الموديل`);
      out.push({ t: c.kind === 'video' ? 'video' : 'image', c: c.id });
    }
  }
  return out;
}
function lpOut(lp, req) {
  const p = q.get('SELECT name, code FROM products WHERE id = ?', lp.product_id);
  return {
    id: lp.id, product_id: lp.product_id, product: p && p.name, status: lp.status, style: lp.style, lang: lp.lang, title: lp.title,
    price: lp.price, compare_price: lp.compare_price, offer2_price: lp.offer2_price, domain_id: lp.domain_id,
    content: JSON.parse(lp.content_json || '{}'), media: JSON.parse(lp.media_json || '[]').map(m => (m.a ? { asset_id: m.a, kind: m.t } : { creative_id: m.c, kind: m.t })),
    views: lp.views, orders: lp.orders_count, conversion_percent: lp.views ? Math.round(1000 * lp.orders_count / lp.views) / 10 : null,
    preview_url: previewUrl(lp, req), live_urls: lp.status === 'published' ? lpUrls(lp, req) : [],
  };
}

// تحميل ملف من رابط خارجي بأمان: https فقط، لا عناوين داخلية، حجم محدود
function privateIp(ip) {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number);
    return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
  }
  const x = ip.toLowerCase();
  if (x.startsWith('::ffff:')) return privateIp(x.slice(7));
  return x === '::' || x === '::1' || x.startsWith('fc') || x.startsWith('fd') || x.startsWith('fe8') || x.startsWith('fe9') || x.startsWith('fea') || x.startsWith('feb');
}
async function safeDownload(url, maxBytes) {
  let u = new URL(String(url));
  for (let hop = 0; hop < 5; hop++) {
    if (u.protocol !== 'https:') throw new Error('الرابط يجب أن يبدأ بـ https');
    const host = u.hostname.replace(/^\[|\]$/g, '');
    const addrs = net.isIP(host) ? [{ address: host }] : await dns.lookup(host, { all: true });
    if (!addrs.length || addrs.some(a => privateIp(a.address))) throw new Error('هذا الرابط غير مسموح');
    const res = await fetch(u, { redirect: 'manual', signal: AbortSignal.timeout(120e3) });
    if (res.status >= 300 && res.status < 400 && res.headers.get('location')) { u = new URL(res.headers.get('location'), u); continue; }
    if (!res.ok) throw new Error(`تعذر تحميل الملف (${res.status})`);
    const mime = (res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    if (!/^(image|video)\//.test(mime)) throw new Error('الملف ليس صورة أو فيديو');
    if (Number(res.headers.get('content-length') || 0) > maxBytes) throw new Error('الملف كبير جداً');
    const chunks = []; let size = 0;
    for await (const ch of res.body) { size += ch.length; if (size > maxBytes) throw new Error('الملف كبير جداً'); chunks.push(ch); }
    return { buf: Buffer.concat(chunks), mime, name: path.basename(u.pathname) };
  }
  throw new Error('تحويلات كثيرة في الرابط');
}

const LIMIT = { image: 25 * 1024 * 1024, video: 300 * 1024 * 1024 };
const PIXEL_PLATFORMS = ['meta', 'tiktok', 'snapchat', 'google_ads', 'ga4'];

// ───────── الأدوات ─────────
const Sch = (props, required = []) => ({ type: 'object', properties: props, required });
const str = d => ({ type: 'string', description: d }), int = d => ({ type: 'integer', description: d }), numb = d => ({ type: 'number', description: d }), bool = d => ({ type: 'boolean', description: d });
const lpProps = {
  style: str(`أسلوب الصفحة: ${Object.keys(LP.STYLES).join(', ')}`), lang: str(`لغة الصفحة: ${Object.keys(LP.LANGS).join(', ')}`),
  brand: str('اسم العلامة يظهر أعلى الصفحة (اختياري، حتى 40 حرفاً)'),
  headline: str('العنوان (حتى 120)'), subheadline: str('السطر تحت العنوان (حتى 200)'),
  bullets: { type: 'array', items: { type: 'string' }, description: 'المميزات الحقيقية، حتى 8' },
  description: str('وصف قصير'), faq: { type: 'array', items: { type: 'object', properties: { q: { type: 'string' }, a: { type: 'string' } } }, description: 'أسئلة متكررة حقيقية' },
  marquee: { type: 'array', items: { type: 'string' }, description: 'جمل قصيرة جداً للشريط المتحرك، حتى 8' },
  pains_title: str('عنوان قسم المواقف'), pains: { type: 'array', items: { type: 'object', properties: { t: { type: 'string' }, d: { type: 'string' } } }, description: '3 أو 4 مواقف يومية {t, d}' },
  angles: { type: 'array', items: { type: 'object', properties: { title: { type: 'string' }, pain: { type: 'string' }, gets: { type: 'array', items: { type: 'string' } }, line: { type: 'string' } } }, description: '2 أو 3 زوايا بيع {title, pain, gets[], line}' },
  details: { type: 'array', items: { type: 'object', properties: { k: { type: 'string' }, v: { type: 'string' } } }, description: 'تفاصيل من وصف المصنع فقط {k, v}' },
  size_note: str('نصيحة المقاس'), fears: { type: 'array', items: { type: 'object', properties: { q: { type: 'string' }, a: { type: 'string' } } }, description: 'مخاوف الزبونة مع الجواب {q, a}' },
  compare: { type: 'array', items: { type: 'object', properties: { k: { type: 'string' }, us: { type: 'string' }, them: { type: 'string' } } }, description: 'مقارنة صادقة {k, us, them} (اختياري)' },
  guarantee: str('جملة الضمان (اختياري)'), final_title: str('عنوان آخر الصفحة'),
  cta: str('نص زر الطلب (حتى 40)'), urgency: str('سطر في الشريط العلوي، معلومة حقيقية فقط (اختياري)'),
  sticky: bool('زر طلب ثابت يتحرك أسفل الشاشة (افتراضي true)'), animate: bool('حركات ظهور عند التمرير وتشغيل الفيديوهات تلقائياً (افتراضي true)'),
  price: numb('ثمن البيع بالدرهم'), compare_price: numb('ثمن سابق حقيقي فقط (اختياري)'), offer2_price: numb('ثمن قطعتين (اختياري)'),
  media: { type: 'array', items: { type: 'object', properties: { asset_id: { type: 'integer' }, creative_id: { type: 'integer' } } }, description: 'الملفات بالترتيب: [{asset_id}] من import_media أو [{creative_id}] من get_model. الأولى هي الرئيسية.' },
  domain_id: int('الدومين الأساسي للصفحة (من whoami.domains)'),
};

const TOOLS = [
  { name: 'whoami', description: 'معلومات حسابك في Tajer AI BKlika: الاسم، الدومينات، عدد الصفحات، الرصيد، وحالة واتساب.', inputSchema: Sch({}),
    run: (a, u, req) => ({
      name: u.name, company: u.company, platform: setting('platform_name'), currency: setting('currency'), platform_url: S.publicBase(req),
      domains: q.all('SELECT id, host, kind, verified FROM domains WHERE marketer_id = ? ORDER BY id', u.id),
      subdomain_base: setting('lp_base_domain') || null,
      landing_pages: q.get('SELECT COUNT(*) n FROM landing_pages WHERE marketer_id = ?', u.id).n,
      pixels: q.get('SELECT COUNT(*) n FROM pixels WHERE marketer_id = ? AND active = 1', u.id).n,
      balance: L.balance(u.id),
      whatsapp: { number_set: !!L.waNumber(u.whatsapp || u.phone), hourly_digest: !!u.wa_hourly, platform_ready: L.whatsappReady() },
      next_step: 'إذا قال المسوّق «دير خدمتك»، نادِ get_playbook واتبع الخطوات.',
    }) },
  { name: 'get_playbook', description: 'دليل الخدمة الكاملة («دير خدمتك»): الخطوات والقواعد. نادِه قبل البدء.', inputSchema: Sch({}), run: () => ({ playbook: playbook() }) },
  { name: 'get_research_rules', description: 'قواعد البحث عن الموديلات الطالعة التي حددتها الإدارة (المصدر، الهاشتاغات لكل دولة، المدة، أقل عدد تعليقات، كلمات السؤال عن الثمن، الجمهور، الستايل). نادِه قبل أي بحث بـ Apify واتبعه حرفياً.', inputSchema: Sch({}),
    run: () => { const LAB = require('./lab'); const words = String(setting('lab_buy_words') || '').split(/[،,]/).map(s => s.trim()).filter(Boolean);
      return { source: setting('lab_source') || 'instagram', instagram_actor: (setting('lab_ig_actor') || 'apify~instagram-hashtag-scraper').replace('~', '/'), content_type: setting('lab_ig_type') || 'reels',
        hashtags_by_country: LAB.igHashtags(), max_age_days: Number(setting('lab_days')) || 3, min_comments: Number(setting('lab_min_comments')) || 0,
        min_buy_comment_share_percent: Number(setting('lab_min_buy_share')) || 0, buy_words: words, audience: setting('lab_audience') || '', style_refs: setting('lab_style_refs') || '',
        results_per_hashtag: Math.min(50, Number(setting('lab_videos_per_query')) || 15), approx_cost_usd_per_result: 0.0026,
        how: 'شغّل Actor الهاشتاغات بكل الهاشتاغات (resultsType حسب content_type). احتفظ فقط بما نُشر في آخر max_age_days أيام وتعليقاته أكثر من min_comments، والتعليقات (latestComments) تسأل عن الثمن أو تريد الطلب حسب buy_words. ثم احتفظ بما يناسب audience و style_refs فقط. قل للمسوّق التكلفة التقريبية وانتظر موافقته قبل التشغيل.' }; } },
  { name: 'get_ad_rules', description: 'قواعد الإعلانات الحالية في المنصة (CPC، CTR، CPM، التوسيع، قواعد إضافية). نادِه قبل كل قرار إعلاني.', inputSchema: Sch({}), run: () => adRules() },

  { name: 'list_models', description: 'الموديلات المتاحة للبيع مع المخزون والتكلفة والثمن المقترح، بما فيها موديلات المختبر (طلب مسبق).', inputSchema: Sch({ search: str('بحث بالاسم أو الكود أو الصنف'), category: str('') }),
    run: (a, u) => {
      const w = ["p.status = 'active'", "(p.owner_type = 'factory' OR p.owner_id = ?)"], pr = [u.id];
      if (a.search) { w.push('(p.name LIKE ? OR p.code LIKE ? OR p.category LIKE ?)'); pr.push(...Array(3).fill(`%${a.search}%`)); }
      if (a.category) { w.push('p.category = ?'); pr.push(a.category); }
      return q.all(`SELECT p.id, p.code, p.name, p.category, p.owner_type, p.wholesale_price, p.service_fee, p.suggested_price, p.tested, p.stage,
        (SELECT COALESCE(SUM(stock),0) FROM variants WHERE product_id = p.id) stock, (SELECT COUNT(*) FROM creatives WHERE product_id = p.id) media
        FROM products p WHERE ${w.join(' AND ')} ORDER BY p.tested DESC, p.id DESC LIMIT 200`, ...pr)
        .map(p => ({ ...p, your_cost: cost(p), preorder: ['lab', 'validated', 'producing'].includes(p.stage), note: 'your_cost بدون التوصيل. preorder=true: موديل فالمختبر، كيتباع بالطلب المسبق والتوصيل ' + setting('lab_delivery') }));
    } },
  { name: 'get_model', description: 'تفاصيل موديل: الوصف، المقاسات والألوان والمخزون، روابط صوره وفيديوهاته، والحد ديال الربح (break_even) لقواعد الإعلان.', inputSchema: Sch({ id: int(''), price: numb('ثمن البيع ديال الصفحة (اختياري)') }, ['id']),
    run: (a, u, req) => {
      const p = usableProduct(u, a.id); if (!p) throw new Error('الموديل غير متاح');
      return {
        id: p.id, code: p.code, name: p.name, category: p.category, description: p.description, your_cost: cost(p), suggested_price: p.suggested_price, test_notes: p.test_notes,
        variants: q.all('SELECT id, size, color, stock FROM variants WHERE product_id = ? ORDER BY id', p.id),
        media: q.all('SELECT id, kind FROM creatives WHERE product_id = ? ORDER BY id', p.id).map(c => ({ creative_id: c.id, kind: c.kind, url: S.creativeUrl(c.id, req) })),
        delivery: 'ثمن التوصيل حسب المدينة ويُخصم من ربحك. الإرجاع مجاني للزبون.',
        break_even: (() => {
          const R = require('./views').productRates(p.id), conf = R.conf ?? 60, deliv = R.deliv ?? 70;
          const fee = Math.round((q.get('SELECT AVG(delivery_fee) f FROM cities WHERE active = 1 AND delivery_fee > 0') || {}).f || 35);
          const price = a.price || p.suggested_price || 0, margin = price - cost(p) - fee, c = conf / 100, d = deliv / 100;
          return { price_used: price, delivery_fee: fee, confirmation_rate: conf, delivery_rate: deliv, rates_from_real_orders: R.conf !== null, profit_per_delivered: margin,
            max_cost_per_lead: Math.round(margin * c * d * 10) / 10, max_cost_per_confirmed: Math.round(margin * d * 10) / 10, max_cost_per_delivered: margin, note: 'مرر price ديال الصفحة باش يتحسب بالثمن ديالها.' };
        })(),
      };
    } },
  { name: 'list_talent_photos', description: 'صور العارضات اللواتي وقّعن موافقة مكتوبة. هذه وحدها المسموح بها لصور وفيديوهات الفتيات.', inputSchema: Sch({}),
    run: (a, u, req) => q.all('SELECT t.id AS talent_id, t.name AS talent_name, a.key, a.url FROM talent_photos t JOIN assets a ON a.id = t.asset_id WHERE t.active = 1 AND t.consent = 1 ORDER BY t.id')
      .map(t => ({ talent_id: t.talent_id, name: t.talent_name, url: S.assetUrl(t, req) })) },

  { name: 'import_media', description: 'إدخال صورة أو فيديو إلى ملفاتك في Tajer AI BKlika من رابط https (مثلاً نتيجة Higgsfield)، أو من base64 للصور الصغيرة. إذا أعطيت lp_id يُضاف الملف إلى آخر الصفحة.', inputSchema: Sch({ url: str('رابط https للملف'), data_base64: str('أو محتوى الصورة base64 (حتى 15MB)'), mime: str('مع base64: image/jpeg أو image/png أو image/webp'), name: str('اسم للملف'), lp_id: int('إضافة إلى هذه الصفحة (اختياري)') }),
    run: async (a, u, req) => {
      const lp = a.lp_id ? myLp(u, a.lp_id) : null;
      let file;
      if (a.data_base64) {
        if (!/^image\/(jpeg|png|webp)$/.test(a.mime || '')) throw new Error('mime غير مقبول');
        const buf = Buffer.from(String(a.data_base64).replace(/^data:[^,]+,/, ''), 'base64');
        if (!buf.length || buf.length > 15 * 1024 * 1024) throw new Error('حجم الصورة غير مقبول');
        file = { buf, mime: a.mime, name: a.name || 'image' };
      } else if (a.url) file = await safeDownload(a.url, LIMIT.video);
      else throw new Error('أعط url أو data_base64');
      const kind = file.mime.startsWith('video/') ? 'video' : 'image';
      if (file.buf.length > LIMIT[kind]) throw new Error('الملف كبير جداً');
      const asset = await S.saveAsset({ ownerId: u.id, kind, source: 'claude', body: file.buf, mime: file.mime, originalName: clip(a.name || file.name, 120) });
      if (lp) {
        const media = JSON.parse(lp.media_json || '[]'); media.push({ t: kind, a: asset.id });
        q.run("UPDATE landing_pages SET media_json = ?, updated_at = datetime('now') WHERE id = ?", JSON.stringify(media), lp.id);
      }
      return { ...assetOut(asset, req), added_to_lp: lp ? lp.id : null };
    } },
  { name: 'list_media', description: 'ملفاتك المرفوعة أو المولّدة في Tajer AI BKlika.', inputSchema: Sch({ kind: str('image أو video'), limit: int('افتراضي 50') }),
    run: (a, u, req) => q.all("SELECT * FROM assets WHERE owner_id = ? AND kind IN ('image','video') AND (? IS NULL OR kind = ?) ORDER BY id DESC LIMIT ?", u.id, a.kind || null, a.kind || null, Math.min(Number(a.limit) || 50, 200)).map(x => assetOut(x, req)) },

  { name: 'create_landing_page', description: 'إنشاء صفحة هبوط (مسودة) لموديل. ترجع preview_url لتعرضه على المسوّق قبل النشر.', inputSchema: Sch({ product_id: int('الموديل'), ...lpProps }, ['product_id', 'price', 'headline']),
    run: (a, u, req) => {
      const p = usableProduct(u, a.product_id); if (!p) throw new Error('الموديل غير متاح');
      const price = Math.round(Number(a.price) || 0); if (price <= 0) throw new Error('أدخل ثمن البيع');
      if (a.domain_id && !q.get('SELECT id FROM domains WHERE id = ? AND marketer_id = ?', a.domain_id, u.id)) throw new Error('الدومين ليس لك');
      const content = buildContent({ sticky: true, animate: true, ...a });
      const media = buildMedia(u, p.id, a.media || []);
      const res = q.run(`INSERT INTO landing_pages(marketer_id, product_id, slug, style, lang, title, content_json, media_json, price, compare_price, offer2_price, domain_id) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
        u.id, p.id, slugify(p.code || p.name), LP.STYLES[a.style] ? a.style : 'luxury', LP.LANGS[a.lang] ? a.lang : 'ar', content.headline || p.name,
        JSON.stringify(content), JSON.stringify(media), price, Number(a.compare_price) || null, Number(a.offer2_price) || null, Number(a.domain_id) || null);
      return lpOut(q.get('SELECT * FROM landing_pages WHERE id = ?', Number(res.lastInsertRowid)), req);
    } },
  { name: 'update_landing_page', description: 'تعديل صفحة هبوط. أرسل فقط الحقول التي تتغير. media إذا أُرسلت تعوّض لائحة الملفات كاملة.', inputSchema: Sch({ id: int(''), ...lpProps }, ['id']),
    run: (a, u, req) => {
      const lp = myLp(u, a.id);
      if (a.domain_id && !q.get('SELECT id FROM domains WHERE id = ? AND marketer_id = ?', a.domain_id, u.id)) throw new Error('الدومين ليس لك');
      const content = buildContent(a, JSON.parse(lp.content_json || '{}'));
      const price = a.price !== undefined ? Math.round(Number(a.price) || 0) : lp.price; if (price <= 0) throw new Error('ثمن البيع غير صحيح');
      const media = a.media !== undefined ? buildMedia(u, lp.product_id, a.media) : JSON.parse(lp.media_json || '[]');
      q.run(`UPDATE landing_pages SET style = ?, lang = ?, title = ?, content_json = ?, media_json = ?, price = ?, compare_price = ?, offer2_price = ?, domain_id = ?, updated_at = datetime('now') WHERE id = ?`,
        LP.STYLES[a.style] ? a.style : lp.style, LP.LANGS[a.lang] ? a.lang : lp.lang, content.headline || lp.title, JSON.stringify(content), JSON.stringify(media), price,
        a.compare_price !== undefined ? Number(a.compare_price) || null : lp.compare_price, a.offer2_price !== undefined ? Number(a.offer2_price) || null : lp.offer2_price,
        a.domain_id !== undefined ? Number(a.domain_id) || null : lp.domain_id, lp.id);
      return lpOut(q.get('SELECT * FROM landing_pages WHERE id = ?', lp.id), req);
    } },
  { name: 'get_landing_page', description: 'صفحة هبوط كاملة مع رابط المعاينة والروابط المنشورة والإحصائيات.', inputSchema: Sch({ id: int('') }, ['id']), run: (a, u, req) => lpOut(myLp(u, a.id), req) },
  { name: 'list_landing_pages', description: 'صفحاتك مع الزيارات والطلبيات ونسبة التحويل.', inputSchema: Sch({}),
    run: (a, u, req) => q.all('SELECT * FROM landing_pages WHERE marketer_id = ? ORDER BY id DESC LIMIT 100', u.id).map(lp => { const o = lpOut(lp, req); delete o.content; delete o.media; return o; }) },
  { name: 'publish_landing_page', description: 'نشر الصفحة. لا تنادِها إلا بعد أن يقول المسوّق «نعم» على المعاينة في هذه المحادثة، وأرسل client_approved: true.', inputSchema: Sch({ id: int(''), client_approved: bool('المسوّق وافق صراحة على النشر'), domain_id: int('الدومين الأساسي (اختياري)') }, ['id', 'client_approved']),
    run: (a, u, req) => {
      if (a.client_approved !== true) throw new Error('النشر يحتاج موافقة المسوّق: اعرض عليه المعاينة أولاً');
      const lp = myLp(u, a.id);
      const p = q.get('SELECT status FROM products WHERE id = ?', lp.product_id);
      if (!p || p.status !== 'active') throw new Error('الموديل غير متاح حالياً');
      if (!JSON.parse(lp.media_json || '[]').length) throw new Error('أضف صورة واحدة على الأقل قبل النشر');
      require('./lpcontent').assertPublishable(lp);
      let domainId = lp.domain_id;
      if (a.domain_id) { if (!q.get('SELECT id FROM domains WHERE id = ? AND marketer_id = ? AND verified = 1', a.domain_id, u.id)) throw new Error('الدومين غير جاهز أو ليس لك'); domainId = Number(a.domain_id); }
      q.run("UPDATE landing_pages SET status = 'published', domain_id = ?, updated_at = datetime('now') WHERE id = ?", domainId, lp.id);
      audit(u.id, 'claude_publish_lp', { lp: lp.id });
      return lpOut(q.get('SELECT * FROM landing_pages WHERE id = ?', lp.id), req);
    } },
  { name: 'pause_landing_page', description: 'إيقاف صفحة منشورة (لا تقبل طلبيات جديدة).', inputSchema: Sch({ id: int('') }, ['id']),
    run: (a, u, req) => { const lp = myLp(u, a.id); q.run("UPDATE landing_pages SET status = 'paused', updated_at = datetime('now') WHERE id = ?", lp.id); return { id: lp.id, status: 'paused' }; } },

  { name: 'claim_subdomain', description: 'حجز دومين فرعي مجاني (مثلاً name.base). اسأل المسوّق عن الاسم أولاً.', inputSchema: Sch({ name: str('حروف لاتينية صغيرة وأرقام و - (3 إلى 30)') }, ['name']),
    run: (a, u) => {
      const base = setting('lp_base_domain'); if (!base) throw new Error('الدومينات الفرعية غير مفعّلة بعد عند الإدارة. الصفحة تعمل على رابط المنصة.');
      const sub = String(a.name || '').toLowerCase().trim();
      if (!/^[a-z0-9](?:[a-z0-9-]{1,28})[a-z0-9]$/.test(sub) || ['www', 'app', 'api', 'admin', 'mail', 'static'].includes(sub)) throw new Error('الاسم غير صالح');
      const mine = q.get('SELECT id, host FROM domains WHERE host = ? AND marketer_id = ?', `${sub}.${base}`, u.id);
      if (mine) return { domain_id: mine.id, host: mine.host, note: 'هذا الدومين لك من قبل' };
      try { const res = q.run("INSERT INTO domains(marketer_id, host, kind, verify_token, verified) VALUES (?,?,'subdomain',?,1)", u.id, `${sub}.${base}`, L.genToken(8)); return { domain_id: Number(res.lastInsertRowid), host: `${sub}.${base}` }; }
      catch { throw new Error('هذا الاسم محجوز، اقترح اسماً آخر'); }
    } },

  { name: 'list_pixels', description: 'البيكسلات المضافة على صفحاتك.', inputSchema: Sch({}), run: (a, u) => q.all('SELECT id, platform, pixel_id, label, event, active, capi_token IS NOT NULL server_events FROM pixels WHERE marketer_id = ? ORDER BY id', u.id) },
  { name: 'add_pixel', description: `إضافة بيكسل إلى كل صفحاتك. المنصات: ${PIXEL_PLATFORMS.join(', ')}. أنشئ البيكسل أولاً في منصة الإعلانات بموافقة المسوّق، ثم أضف معرّفه هنا.`, inputSchema: Sch({ platform: str(''), pixel_id: str('المعرّف'), label: str('Conversion label لـ Google Ads فقط'), event: str('purchase أو lead (افتراضي purchase)'), capi_token: str('رمز الإرسال من الخادم (اختياري)') }, ['platform', 'pixel_id']),
    run: (a, u) => {
      if (!PIXEL_PLATFORMS.includes(a.platform)) throw new Error('المنصة غير معروفة');
      const id = String(a.pixel_id || '').trim(), label = String(a.label || '').trim();
      if (!LP.safeId(id) || (label && !LP.safeId(label))) throw new Error('المعرّف غير صحيح');
      const ex = q.get('SELECT id FROM pixels WHERE marketer_id = ? AND platform = ? AND pixel_id = ?', u.id, a.platform, id);
      if (ex) return { id: ex.id, note: 'البيكسل مضاف من قبل' };
      const res = q.run('INSERT INTO pixels(marketer_id, platform, pixel_id, label, capi_token, event) VALUES (?,?,?,?,?,?)', u.id, a.platform, id, label || null, String(a.capi_token || '').trim() || null, a.event === 'lead' ? 'lead' : 'purchase');
      return { id: Number(res.lastInsertRowid), platform: a.platform, pixel_id: id };
    } },
  { name: 'remove_pixel', description: 'حذف بيكسل.', inputSchema: Sch({ id: int('') }, ['id']),
    run: (a, u) => { const r2 = q.run('DELETE FROM pixels WHERE id = ? AND marketer_id = ?', a.id, u.id); if (!r2.changes) throw new Error('البيكسل غير موجود'); return { ok: true }; } },

  { name: 'list_orders', description: 'طلبياتك (الهاتف مخفي جزئياً).', inputSchema: Sch({ status: str('new, no_answer, postponed, confirmed, cancelled, packed, shipped, delivered, returned...'), lp_id: int(''), days: int('آخر كم يوم (افتراضي 7)'), limit: int('افتراضي 50') }),
    run: (a, u) => q.all(`SELECT o.ref, o.status, o.customer_name, o.phone, o.city, o.total_price, o.delivery_fee, o.lp_id, o.source, o.created_at FROM orders o
      WHERE o.marketer_id = ? AND (? IS NULL OR o.status = ?) AND (? IS NULL OR o.lp_id = ?) AND o.created_at >= datetime('now', ?) ORDER BY o.id DESC LIMIT ?`,
      u.id, a.status || null, a.status || null, a.lp_id || null, a.lp_id || null, `-${Math.min(Math.max(Number(a.days) || 7, 1), 365)} days`, Math.min(Number(a.limit) || 50, 300))
      .map(o => ({ ...o, phone: o.phone ? '••••' + String(o.phone).slice(-4) : '' })) },
  { name: 'get_stats', description: 'إحصائيات: الطلبيات حسب الحالة، نسبة التأكيد والتسليم، أداء كل صفحة، الرصيد.', inputSchema: Sch({ days: int('آخر كم يوم (افتراضي 7)') }),
    run: (a, u) => {
      const since = `-${Math.min(Math.max(Number(a.days) || 7, 1), 365)} days`;
      const by = Object.fromEntries(q.all("SELECT status, COUNT(*) n FROM orders WHERE marketer_id = ? AND created_at >= datetime('now', ?) GROUP BY status", u.id, since).map(x => [x.status, x.n]));
      const total = Object.values(by).reduce((s, n) => s + n, 0);
      const confirmedPlus = ['confirmed', 'packed', 'shipped', 'delivered', 'returned'].reduce((s, k) => s + (by[k] || 0), 0);
      const done = (by.delivered || 0) + (by.returned || 0);
      return {
        period_days: Number(a.days) || 7, orders_total: total, by_status: by,
        confirmation_rate_percent: total ? Math.round(1000 * confirmedPlus / total) / 10 : null,
        delivery_rate_percent: done ? Math.round(1000 * (by.delivered || 0) / done) / 10 : null,
        landing_pages: q.all('SELECT id, title, status, views, orders_count orders FROM landing_pages WHERE marketer_id = ? ORDER BY orders_count DESC LIMIT 20', u.id).map(l => ({ ...l, conversion_percent: l.views ? Math.round(1000 * l.orders / l.views) / 10 : null })),
        balance: L.balance(u.id), pending_earnings: L.pendingEarnings(u.id), currency: setting('currency'),
      };
    } },

  { name: 'log_ad_report', description: 'تسجيل نتائج إعلان (من منصة الإعلانات) ومقارنتها بقواعد المنصة. ترجع CPC و CTR و CPM و verdict.', inputSchema: Sch({ platform: str('meta أو tiktok أو غيرها'), campaign_ref: str('معرّف الحملة أو المجموعة'), ad_name: str(''), lp_id: int(''), spend: numb('المبلغ المصروف بعملة القواعد'), impressions: int(''), clicks: int('نقرات الرابط'), purchases: int('المشتريات في منصة الإعلان'), note: str('') }, ['platform', 'spend', 'impressions', 'clicks']),
    run: (a, u) => {
      const R = adRules();
      const spend = Math.max(0, Number(a.spend) || 0), imp = Math.max(0, Math.round(Number(a.impressions) || 0)), clicks = Math.max(0, Math.round(Number(a.clicks) || 0));
      const cpc = clicks ? Math.round(1e4 * spend / clicks) / 1e4 : null;
      const ctr = imp ? Math.round(1e4 * 100 * clicks / imp) / 1e4 : null;
      const cpm = imp ? Math.round(1e4 * 1000 * spend / imp) / 1e4 : null;
      const issues = [];
      let verdict;
      if (imp < R.min_impressions) verdict = 'too_early';
      else {
        if (R.cpc_max && (cpc === null || cpc > R.cpc_max)) issues.push(`CPC ${cpc ?? '—'} أعلى من ${R.cpc_max}`);
        if (R.ctr_min_percent && ctr < R.ctr_min_percent) issues.push(`CTR ${ctr}% أقل من ${R.ctr_min_percent}%`);
        if (R.cpm_max && cpm > R.cpm_max) issues.push(`CPM ${cpm} أعلى من ${R.cpm_max}`);
        verdict = issues.length ? 'outside_rules' : (Number(a.purchases) > 0 ? 'within_rules_selling' : 'within_rules');
      }
      if (a.lp_id) myLp(u, a.lp_id);
      q.run('INSERT INTO ad_reports(marketer_id, lp_id, platform, campaign_ref, ad_name, spend, impressions, clicks, purchases, cpc, ctr, cpm, verdict, note) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
        u.id, a.lp_id || null, clip(a.platform, 20), clip(a.campaign_ref, 80) || null, clip(a.ad_name, 120) || null, spend, imp, clicks, Number(a.purchases) || 0, cpc, ctr, cpm, verdict, clip(a.note, 500) || null);
      const next = { too_early: `انتظر حتى ${R.min_impressions} ظهور قبل الحكم.`, outside_rules: 'اقترح على المسوّق إيقاف الإعلان أو تبديل الكريياتيف، ونفّذ بعد موافقته.', within_rules: 'الإعلان داخل القواعد. تابع حتى تظهر المشتريات.', within_rules_selling: `مرشح للتوسيع: ${R.scaling}. نفّذ فقط إذا طلب المسوّق التوسيع.` }[verdict];
      return { cpc, ctr_percent: ctr, cpm, currency: R.currency, verdict, issues, next };
    } },
  { name: 'get_my_account', description: 'حساب المسوّق: نسب التأكيد والتسليم الخاصة به، تكلفة الإعلانات اليومية، الربح المحقق والمتوقع يوماً بيوم، وتوقع 7 و30 يوماً القادمة بالنسب التقديرية. الربح المتوقع تقدير وليس وعداً.', inputSchema: Sch({ days: int('آخر كم يوم (7 إلى 90، افتراضي 30)') }),
    run: (a, u) => L.accountReport(u.id, Math.min(90, Math.max(7, Number(a.days) || 30))) },
  { name: 'log_ad_spend', description: 'تسجيل ما صرفه المسوّق على الإعلانات في يوم (يستبدل المبلغ إذا سُجّل اليوم نفسه). لا تسجّل إلا رقماً قاله المسوّق أو قرأته من منصة الإعلان بموافقته.', inputSchema: Sch({ day: str('YYYY-MM-DD، ليس في المستقبل'), platform: str('all أو meta أو tiktok أو snap أو google'), amount: numb('المبلغ بعملة المنصة') }, ['day', 'amount']),
    run: (a, u) => { const d = String(a.day || ''); if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || d > new Date().toISOString().slice(0, 10)) throw new Error('يوم غير صالح'); if (!(Number(a.amount) >= 0)) throw new Error('مبلغ غير صالح'); L.logAdSpend(u.id, d, a.platform, a.amount); return { ok: true, report: L.accountReport(u.id, 7).projection }; } },
  { name: 'list_ad_reports', description: 'آخر تقارير الإعلانات المسجلة.', inputSchema: Sch({ limit: int('افتراضي 30') }),
    run: (a, u) => q.all('SELECT * FROM ad_reports WHERE marketer_id = ? ORDER BY id DESC LIMIT ?', u.id, Math.min(Number(a.limit) || 30, 200)) },

  // ───── الإطلاق بزر واحد ─────
  { name: 'quote_launch', description: 'تكلفة إطلاق موديل قبل البدء (صور وفيديوهات جديدة + نص). photos: 3 أو 5 أو 8، videos: 0 أو 1 أو 2.', inputSchema: Sch({ photos: int(''), videos: int('') }),
    run: a => { const LN = require('./launch'); const p = LN.PHOTO_CHOICES.includes(Number(a.photos)) ? Number(a.photos) : 5, v = LN.VIDEO_CHOICES.includes(Number(a.videos)) ? Number(a.videos) : 1; return { photos: p, videos: v, ...LN.quote(p, v), note: 'billing=platform تعني أن المنصة تتحمل التكلفة' }; } },
  { name: 'launch_model', description: 'إطلاق موديل بخطوة واحدة: يولّد صوراً وفيديوهات جديدة خاصة بالمسوّق (صور المكتبة مرجع فقط)، ينشئ صفحة الهبوط بالنص، يربط الرابط والبيكسلات، ينشر تلقائياً عند جاهزية الصور إذا auto_publish، ويحضّر إعلان Meta متوقفاً إذا ad_platform=meta. يصرف من الرصيد وينشر: اعرض الملخص والتكلفة على المسوّق وانتظر موافقته.',
    inputSchema: Sch({ product_id: int('الموديل'), store_name: str('اسم المتجر'), price: numb('ثمن البيع'), offer2_price: numb('ثمن قطعتين (اختياري)'), style: str('luxury أو minimal أو offer أو story'), lang: str('ar أو darija أو fr'),
      talent_ids: { type: 'array', items: { type: 'integer' }, description: 'عارضات من list_talent_photos (فارغ = عارضة مولّدة)' }, photos: int('3 أو 5 أو 8'), videos: int('0 أو 1 أو 2'),
      sub: str('اسم رابط فرعي جديد (اختياري)'), domain_id: int('دومين موجود (اختياري)'), auto_publish: bool('النشر تلقائياً عند جاهزية الصور'), ad_platform: str('meta أو فارغ'), ad_budget: numb('الميزانية اليومية'), marketer_approved: bool('المسوّق وافق على الملخص والتكلفة') }, ['product_id', 'store_name', 'price', 'marketer_approved']),
    run: async (a, u, req) => { if (a.marketer_approved !== true) throw new Error('الإطلاق يحتاج موافقة المسوّق على الملخص والتكلفة'); const LN = require('./launch'); return LN.summary(await LN.createLaunch(u, a, req), req); } },
  { name: 'list_launches', description: 'إطلاقاتك: الحالة، عدد الصور والفيديوهات الجاهزة، رابط الصفحة، الزيارات والطلبيات، والإعلان.', inputSchema: Sch({}),
    run: (a, u, req) => { const LN = require('./launch'); return q.all('SELECT * FROM launches WHERE marketer_id = ? ORDER BY id DESC LIMIT 30', u.id).map(l => { const o = LN.summary(l, req); delete o.media; return o; }); } },
  { name: 'get_launch', description: 'تفاصيل إطلاق واحد مع ملفاته.', inputSchema: Sch({ id: int('') }, ['id']),
    run: (a, u, req) => { const l = q.get('SELECT * FROM launches WHERE id = ? AND marketer_id = ?', a.id, u.id); if (!l) throw new Error('الإطلاق غير موجود'); return require('./launch').summary(l, req); } },

  { name: 'send_whatsapp_update', description: 'إرسال تقرير قصير على واتساب المسوّق (الرقم المسجل في Tajer AI BKlika). 3 إلى 6 أسطر.', inputSchema: Sch({ text: str('نص التقرير (حتى 1000 حرف)') }, ['text']),
    run: async (a, u) => {
      const text = clip(a.text, 1000); if (!text) throw new Error('النص فارغ');
      const out = await L.sendWhatsApp(u.id, text);
      const msg = { sent: 'تم الإرسال', not_configured: 'واتساب غير مفعّل بعد عند الإدارة (يحتاج WhatsApp Business API).', no_number: 'لا يوجد رقم واتساب في حساب المسوّق. يضيفه من صفحة «ربط Claude».', failed: 'فشل الإرسال' }[out.status];
      return { status: out.status, message: msg };
    } },
];
const TOOL_MAP = Object.fromEntries(TOOLS.map(t => [t.name, t]));
const WRITES = /^(create|update|publish|pause|claim|add|remove|import|log|send|launch)/;

const INSTRUCTIONS = `موصل منصة Tajer AI BKlika للمسوّق. إذا قال المسوّق «دير خدمتك» أو طلب الخدمة الكاملة، نادِ get_playbook أولاً واتبعه خطوة بخطوة.
قواعد: النشر والصرف وإطلاق الإعلانات وتغيير الميزانيات تحتاج موافقة المسوّق الصريحة في المحادثة. صور الفتيات فقط من list_talent_photos. قواعد الإعلانات من get_ad_rules.`;
const PROMPTS = [{ name: 'dir_khedmtek', title: 'دير خدمتك', description: 'ابدأ الخدمة الكاملة: الموديلات، الترند، الصور والفيديوهات، صفحة الهبوط، الإعلانات، والمتابعة.', arguments: [] }];

async function handle(req, res, u) {
  if (req.method === 'GET') return res.status(405).set('Allow', 'POST').json({ error: 'use POST' });
  if (req.method === 'DELETE') return res.status(200).end();
  const msgs = Array.isArray(req.body) ? req.body : [req.body];
  const out = [];
  for (const m of msgs) {
    if (!m || m.jsonrpc !== '2.0' || !m.method) { if (m && m.id !== undefined) out.push({ jsonrpc: '2.0', id: m.id, error: { code: -32600, message: 'Invalid request' } }); continue; }
    if (m.id === undefined || m.id === null) continue;
    let result, error;
    try {
      if (m.method === 'initialize') result = { protocolVersion: m.params?.protocolVersion || '2025-06-18', capabilities: { tools: { listChanged: false }, prompts: { listChanged: false } }, serverInfo: { name: `${setting('platform_name')} (مسوّق)`, version: '1.0.0' }, instructions: INSTRUCTIONS };
      else if (m.method === 'ping') result = {};
      else if (m.method === 'tools/list') result = { tools: TOOLS.map(({ name, description, inputSchema }) => ({ name, description, inputSchema })) };
      else if (m.method === 'tools/call') {
        const t = TOOL_MAP[m.params?.name];
        if (!t) result = { content: [{ type: 'text', text: 'أداة غير معروفة' }], isError: true };
        else {
          try {
            const data = await t.run(m.params?.arguments || {}, u, req);
            if (WRITES.test(t.name)) audit(u.id, 'claude:' + t.name, JSON.stringify(m.params?.arguments || {}).replace(/"data_base64":"[^"]*"/, '"data_base64":"…"').slice(0, 400));
            result = { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };
          } catch (e) { result = { content: [{ type: 'text', text: 'خطأ: ' + e.message }], isError: true }; }
        }
      } else if (m.method === 'prompts/list') result = { prompts: PROMPTS };
      else if (m.method === 'prompts/get') {
        if (m.params?.name !== 'dir_khedmtek') error = { code: -32602, message: 'Unknown prompt' };
        else result = { description: PROMPTS[0].description, messages: [{ role: 'user', content: { type: 'text', text: `${playbook()}\n\n---\nدير خدمتك: ابدأ من «قبل البدء: الربط» ثم اسألني أشمن موديلات بغيت نخدمو عليهم.` } }] };
      } else if (m.method === 'resources/list') result = { resources: [] };
      else error = { code: -32601, message: 'Method not found' };
    } catch (e) { error = { code: -32603, message: e.message }; }
    out.push(error ? { jsonrpc: '2.0', id: m.id, error } : { jsonrpc: '2.0', id: m.id, result });
  }
  if (!out.length) return res.status(202).end();
  res.json(Array.isArray(req.body) ? out : out[0]);
}
const bearer = req => (req.get('authorization') || '').replace(/^Bearer\s+/i, '').trim();
r.all('/mcp/m/:token', (req, res, next) => { const u = userForToken(req.params.token); if (!u) return res.status(401).json({ error: 'unauthorized' }); handle(req, res, u).catch(next); });
r.all('/mcp/m', (req, res, next) => { const u = userForToken(bearer(req)); if (!u) return res.status(401).json({ error: 'unauthorized' }); handle(req, res, u).catch(next); });

// معاينة موقّعة لصفحة الهبوط (يفتحها المسوّق من Claude بدون تسجيل الدخول)
r.get('/lp-preview/:id/:exp/:sig', (req, res) => {
  const { id, exp, sig } = req.params;
  const good = S.sign(`lpv${id}.${exp}`);
  if (sig.length !== good.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(good)) || Number(exp) * 1000 < Date.now()) return res.status(403).send('انتهت صلاحية رابط المعاينة');
  const lp = q.get('SELECT * FROM landing_pages WHERE id = ?', Number(id));
  if (!lp) return res.status(404).end();
  const p = q.get('SELECT * FROM products WHERE id = ?', lp.product_id);
  const { pageData } = require('./routes/landing');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Robots-Tag', 'noindex');
  res.send(LP.renderLp({ ...pageData(lp, p, req), actionPath: '#', preview: true }));
});

module.exports = { router: r, TOOLS, createToken, userForToken, hashToken, playbook, adRules, SKILL_DIR };
