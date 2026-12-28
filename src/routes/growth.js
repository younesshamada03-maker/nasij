'use strict';
// أدوات المسوّق للبيع: صفحات الهبوط، البيكسلات، الدومينات، الذكاء الاصطناعي، الإعلانات
const express = require('express');
const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');
const dns = require('node:dns').promises;
const multer = require('multer');
const { q, setting, audit } = require('../db');
const { requireRole } = require('../auth');
const { h, layout, money, date, table, stat, csrfInput, redirectMsg, badge } = require('../ui');
const L = require('../logic');
const S = require('../storage');
const AI = require('../ai');
const LP = require('../lp');
const ADS = require('../ads');
const { pageData } = require('./landing');
const LPC = require('../lpcontent');

const r = express.Router();
r.use(requireRole('marketer'));
const upload = multer({
  storage: multer.diskStorage({ destination: S.UP, filename: (req, f, cb) => cb(null, `tmp-${Date.now()}-${L.genToken(6)}`) }),
  limits: { fileSize: 100 * 1024 * 1024, files: 20 },
  fileFilter: (req, f, cb) => cb(null, require('../safefile').okMime(f.mimetype, /^(image|video)\//)),
});
const csrfQuery = (req, res, next) => (req.query._csrf === req.csrf ? next() : res.status(403).send('انتهت صلاحية الصفحة'));

// خانة فين المسوّق كيقول للـ AI شنو يبدل فالصفحة، وClaude كيعاود يكتبها
function aiRewriteBox(req, lp, next = '') {
  const on = AI.textEnabled();
  return `<form method="post" action="/m/lp/${lp.id}/regen" class="card airw" data-once data-busy="الذكاء الاصطناعي كيكتب الصفحة… (تقريبا دقيقة)">${csrfInput(req)}${next ? `<input type="hidden" name="next" value="${h(next)}">` : ''}
    <h3>✦ قول للذكاء الاصطناعي شنو يبدل فالصفحة</h3>
    <p class="muted">كتب شنو ما عجبكش وشنو بغيتي: الطريقة، الإحساس، شي تفصيل خاصو يبان، ولا خليها خاوية ويكتب ليك نسخة أحسن.</p>
    <textarea name="ai_notes" rows="3" maxlength="800" placeholder="مثلا: الكتابة باردة، بغيتها كتهضر مع البنت نيشان، ركز على الدفا والقماش التقيل، وزيد زاوية ديال الخدمة الصباح بكري"></textarea>
    <button class="btn" data-ai ${on ? '' : 'disabled title="ما خدامش دابا"'}>عاود كتب الصفحة</button>
    <small class="muted" style="display:block;margin-top:.5rem">التصاور والثمن ما كيتبدلوش.</small>
  </form>`;
}

const LP_STATUS = { draft: ['مسودة', 'gray'], published: ['منشورة', 'green'], paused: ['متوقفة', 'amber'] };
const JOB_STATUS = { queued: ['في الانتظار', 'gray'], running: ['قيد التوليد', 'blue'], done: ['جاهز', 'green'], failed: ['فشل', 'red'] };
const JOB_KIND = { image: 'صورة بالموديل', video: 'فيديو من صورة', swap: 'تبديل اللباس في فيديو مرجعي' };
const PLATFORM = { meta: 'Meta (فيسبوك وإنستغرام)', tiktok: 'TikTok', snapchat: 'Snapchat', google_ads: 'Google Ads', ga4: 'Google Analytics 4' };

function usableProduct(req, id) {
  return q.get("SELECT * FROM products WHERE id = ? AND status = 'active' AND (owner_type = 'factory' OR owner_id = ?)", Number(id) || 0, req.user.id);
}
function myLp(req, id) {
  return q.get('SELECT * FROM landing_pages WHERE id = ? AND marketer_id = ?', id, req.user.id);
}
function slugify(s) {
  const base = String(s || '').toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_]+/g, '-').replace(/-+/g, '-').slice(0, 30);
  return `${base || 'p'}-${crypto.randomBytes(3).toString('hex')}`;
}
function lpUrls(lp, req) {
  const out = [`${S.publicBase(req)}/p/${lp.slug}`];
  for (const d of q.all('SELECT host FROM domains WHERE marketer_id = ? AND verified = 1', lp.marketer_id)) out.push(`https://${d.host}/${lp.slug}`);
  return out;
}
const aiStatus = () => `<div class="hint">${AI.textEnabled() ? '✓ كتابة النص بالذكاء الاصطناعي مفعّلة.' : 'كتابة النص بالذكاء الاصطناعي متوقفة حالياً، والصفحة تُنشأ بنص جاهز يمكنك تعديله.'}
  ${AI.mediaEnabled() ? ' ✓ توليد الصور والفيديو مفعّل.' : ' توليد الصور والفيديو متوقف حالياً.'}
  ${setting('ai_billing') === 'marketer' ? `<br>التكلفة تُخصم من رصيدك: النص ${AI.priceFor('text')}، الصورة ${AI.priceFor('image')}، الفيديو ${AI.priceFor('video')} ${h(setting('currency'))}.` : ''}</div>`;

// ═════════════ صفحات الهبوط ═════════════
r.get('/lp', (req, res) => {
  const lps = q.all('SELECT l.*, p.name pname FROM landing_pages l JOIN products p ON p.id = l.product_id WHERE l.marketer_id = ? ORDER BY l.id DESC', req.user.id);
  const prods = q.all("SELECT id, name, code FROM products WHERE status = 'active' AND (owner_type = 'factory' OR owner_id = ?) ORDER BY name", req.user.id);
  res.send(layout(req, 'صفحات الهبوط', `
  <div class="card"><div class="card-h"><h3>إنشاء صفحة هبوط لموديل</h3></div>
    <form method="get" action="/m/lp/new" class="inline">
      <select name="product" required><option value="">اختر الموديل…</option>${prods.map(p => `<option value="${p.id}">${h(p.name)} (${h(p.code || '')})</option>`).join('')}</select>
      <button class="btn">إنشاء صفحة</button>
    </form>
    <p class="muted">كل صفحة لها رابط خاص، فيها صور وفيديوهات الموديل وفورم طلب صغير. الطلبيات تدخل مباشرة إلى التأكيد ثم التوصيل.</p>
  </div>
  <div class="card"><h3>صفحاتي</h3>
  ${table(['الصفحة', 'الموديل', 'الأسلوب', 'الحالة', 'الزيارات', 'الطلبيات', 'نسبة التحويل', ''], lps.map(l => [
    `<a href="/m/lp/${l.id}">${h(l.title)}</a>`, h(l.pname), h((LP.STYLES[l.style] || {}).name || l.style), badge(LP_STATUS, l.status),
    l.views, l.orders_count, l.views ? (Math.round(1000 * l.orders_count / l.views) / 10) + '%' : '—',
    `<a class="btn ghost sm" href="/m/lp/${l.id}">تعديل</a>`]), 'لم تنشئ أي صفحة بعد.')}
  </div>`));
});

r.get('/lp/new', (req, res) => {
  const p = usableProduct(req, req.query.product);
  if (!p) return redirectMsg(res, '/m/lp', 'اختر موديلاً متاحاً', true);
  const cs = q.all("SELECT * FROM creatives WHERE product_id = ? ORDER BY id", p.id);
  const cost = p.owner_type === 'factory' ? p.wholesale_price : p.service_fee;
  res.send(layout(req, `صفحة هبوط: ${p.name}`, `
  ${aiStatus()}
  <form method="post" action="/m/lp/new" class="card">
    ${csrfInput(req)}<input type="hidden" name="product_id" value="${p.id}">
    <h3>1. اختر أسلوب الصفحة</h3>
    <div class="style-pick">${Object.entries(LP.STYLES).map(([k, s], i) => `<label class="style-card st-${k}"><input type="radio" name="style" value="${k}" ${i ? '' : 'checked'}><span class="sw"></span><b>${h(s.name)}</b><small>${h(s.desc)}</small></label>`).join('')}</div>
    <h3>2. اللغة والثمن</h3>
    <div class="grid2">
      <label>لغة الصفحة<select name="lang">${Object.entries(LP.LANGS).map(([k, v]) => `<option value="${k}">${h(v)}</option>`).join('')}</select></label>
      <label>ثمن البيع (${h(setting('currency'))})<input type="number" name="price" min="1" step="1" required value="${h(p.suggested_price || '')}"><small class="muted">${p.owner_type === 'factory' ? 'ثمن الجملة' : 'رسوم الخدمة'}: ${money(cost)} + التوصيل</small></label>
      <label>الثمن قبل التخفيض (اختياري)<input type="number" name="compare_price" min="0" step="1"></label>
      <label>ثمن قطعتين (اختياري)<input type="number" name="offer2_price" min="0" step="1"></label>
    </div>
    <label>ملاحظات للذكاء الاصطناعي (اختياري)<textarea name="notes" rows="2" maxlength="600" placeholder="مثلاً: مناسبة للعمل، القماش لا يتجعد، الفئة المستهدفة…"></textarea></label>
    <h3>3. الصور والفيديوهات من مكتبة الموديل</h3>
    ${cs.length ? `<div class="media-grid">${cs.map(c => `<label class="media pick"><input type="checkbox" name="creative" value="${c.id}" checked>${c.kind === 'image' ? `<img src="/files/${c.id}?inline=1" alt="" loading="lazy">` : `<video src="/files/${c.id}?inline=1" preload="metadata" muted playsinline></video>`}</label>`).join('')}</div>` : '<div class="empty">لا توجد صور في مكتبة هذا الموديل بعد. يمكنك رفع صورك أو توليدها بعد إنشاء الصفحة.</div>'}
    <button class="btn lg">${AI.textEnabled() ? 'إنشاء الصفحة وكتابة النص بالذكاء الاصطناعي' : 'إنشاء الصفحة'}</button>
  </form>`));
});

r.post('/lp/new', async (req, res, next) => {
  try {
    const b = req.body;
    const p = usableProduct(req, b.product_id);
    if (!p) return redirectMsg(res, '/m/lp', 'الموديل غير متاح', true);
    const price = Math.round(Number(b.price) || 0);
    if (price <= 0) return redirectMsg(res, `/m/lp/new?product=${p.id}`, 'أدخل ثمن البيع', true);
    const style = LP.STYLES[b.style] ? b.style : 'luxury', lang = LP.LANGS[b.lang] ? b.lang : 'ar';
    let gen;
    try { gen = await AI.generateLpContent({ marketerId: req.user.id, product: p, style, lang, notes: b.notes }); }
    catch (e) { gen = { content: AI.fallbackContent(p, lang), ai: false, err: e.message }; }
    const ids = [].concat(b.creative || []).map(Number).filter(Boolean);
    const own = new Set(q.all('SELECT id, kind FROM creatives WHERE product_id = ?', p.id).map(c => c.id));
    const kinds = Object.fromEntries(q.all('SELECT id, kind FROM creatives WHERE product_id = ?', p.id).map(c => [c.id, c.kind]));
    const media = ids.filter(id => own.has(id)).map(id => ({ t: kinds[id] === 'video' ? 'video' : 'image', c: id }));
    const rr = q.run(`INSERT INTO landing_pages(marketer_id, product_id, slug, style, lang, title, content_json, media_json, price, compare_price, offer2_price)
      VALUES (?,?,?,?,?,?,?,?,?,?,?)`, req.user.id, p.id, slugify(p.code || p.name), style, lang, gen.content.headline || p.name,
      JSON.stringify(gen.content), JSON.stringify(media), price, Number(b.compare_price) || null, Number(b.offer2_price) || null);
    redirectMsg(res, `/m/lp/${rr.lastInsertRowid}`, gen.err ? `أُنشئت الصفحة بنص جاهز لأن الذكاء الاصطناعي لم يعمل: ${gen.err}` : 'أُنشئت الصفحة كمسودة. راجعها ثم انشرها.', !!gen.err);
  } catch (e) { next(e); }
});

const linesOf = s => String(s || '').split('\n').map(x => x.trim()).filter(Boolean);

r.get('/lp/:id', (req, res) => {
  const lp = myLp(req, req.params.id);
  if (!lp) return res.status(404).send(layout(req, 'غير موجود', '<div class="empty">الصفحة غير موجودة.</div>'));
  const p = q.get('SELECT * FROM products WHERE id = ?', lp.product_id);
  const c = JSON.parse(lp.content_json || '{}');
  const F = LPC.toForm(c);
  const media = JSON.parse(lp.media_json || '[]');
  const data = pageData(lp, p, req);
  const creatives = q.all('SELECT * FROM creatives WHERE product_id = ? ORDER BY id', p.id);
  const inLp = new Set(media.filter(m => m.c).map(m => m.c));
  const jobs = q.all('SELECT * FROM ai_jobs WHERE lp_id = ? ORDER BY id DESC LIMIT 20', lp.id);
  const domains = q.all('SELECT * FROM domains WHERE marketer_id = ? AND verified = 1', req.user.id);
  const images = [
    ...creatives.filter(x => x.kind === 'image').map(x => ({ v: `c:${x.id}`, label: `صورة من مكتبة الموديل #${x.id}` })),
    ...media.filter(m => m.a).map(m => q.get("SELECT * FROM assets WHERE id = ? AND owner_id = ? AND kind = 'image'", m.a, req.user.id)).filter(Boolean).map(a => ({ v: `a:${a.id}`, label: `صورة مرفوعة ${a.original_name || '#' + a.id}` })),
  ];
  const refVideos = q.all("SELECT * FROM assets WHERE owner_id = ? AND kind = 'video' AND source = 'reference' ORDER BY id DESC LIMIT 20", req.user.id);
  const defPrompt = 'Photorealistic smartphone photo of a young Moroccan woman wearing exactly this garment (same fabric, color, cut and details as the reference image), natural daylight, real everyday location, full body, no text, no watermark';
  const imgOptions = images.map(x => `<option value="${x.v}">${h(x.label)}</option>`).join('');
  const urls = lpUrls(lp, req);
  res.send(layout(req, lp.title, `<div class="aiw aiw-ed">
  <div class="card">
    <div class="card-h"><h3>${h(p.name)} ${badge(LP_STATUS, lp.status)}</h3>
      <div class="actions">
        <a class="btn ghost sm" href="/m/lp/${lp.id}/preview" target="_blank">معاينة</a>
        <form method="post" action="/m/lp/${lp.id}/status">${csrfInput(req)}
          ${lp.status === 'published' ? '<button class="btn ghost sm" name="status" value="paused">إيقاف الصفحة</button>' : LPC.scoreLp(lp).ok ? '<button class="btn sm" name="status" value="published">نشر الصفحة</button>' : '<button class="btn sm" disabled title="كمّل جودة الصفحة أولاً">نشر الصفحة</button>'}</form>${lp.status === 'published' ? `<a class="btn sm" href="/m/test/${lp.id}">اختبار 20$</a>` : ''}
      </div></div>
    <div class="stats small">${stat('الزيارات', lp.views)}${stat('الطلبيات', lp.orders_count)}${stat('نسبة التحويل', lp.views ? (Math.round(1000 * lp.orders_count / lp.views) / 10) + '%' : '—')}</div>
    ${lp.status === 'published' ? urls.map(u => `<div class="copyrow lnk"><input readonly value="${h(u)}" dir="ltr"><button type="button" class="btn ghost sm" data-copy="${h(u)}">نسخ</button><a class="btn ghost sm" href="${h(u)}" target="_blank">فتح</a></div>`).join('') : '<p class="muted">الرابط يعمل بعد النشر.</p>'}
    ${data.pixels.length ? `<p class="muted">البيكسلات المفعّلة على هذه الصفحة: ${data.pixels.map(x => h(PLATFORM[x.platform])).join('، ')}</p>` : '<p class="muted">لم تضف أي بيكسل بعد. <a href="/m/pixels">أضف البيكسلات</a></p>'}
  </div>

  ${(() => { const sc = LPC.scoreLp(lp); return `<div class="card qscore ${sc.ok ? 'ok' : 'low'}"><div class="qs-n"><b>${sc.score}</b><small>/100</small></div>
    <div><h3>جودة الصفحة</h3><p class="muted">${sc.ok ? 'الصفحة جاهزة للنشر.' : `الصفحة ما تنشرش حتى توصل ${sc.min} نقطة.`}</p>
    ${sc.missing.length ? `<ul class="qs-l">${sc.missing.map(m => `<li><span>+${m.points}</span>${h(m.tip)}</li>`).join('')}</ul>` : ''}</div></div>`; })()}
  ${aiRewriteBox(req, lp)}
  <form method="post" action="/m/lp/${lp.id}" class="card">
    ${csrfInput(req)}
    <div class="card-h"><h3>المحتوى والثمن</h3></div>
    <h4 class="pick-h">✦ الستيل ديال الصفحة</h4>
    <div class="layout-pick">${Object.entries(LP.LAYOUTS).map(([k, v]) => `<label class="lay-card lay-${k}"><input type="radio" name="layout" value="${k}" ${(c.layout || 'xpage') === k ? 'checked' : ''}><span class="lay-sk"><i></i><i></i><i></i></span><b>${h(v.name)}</b><small>${h(v.desc)}</small></label>`).join('')}</div>
    <h4 class="pick-h">🎨 اللون الرئيسي</h4>
    <input type="hidden" name="accent_on" value="1">
    <div class="acc-pick"><label class="acc-sw acc-none" title="ألوان الثيم"><input type="radio" name="accent" value="" ${c.accent ? '' : 'checked'}><span>تلقائي</span></label>${LP.ACCENTS.map(x => `<label class="acc-sw"><input type="radio" name="accent" value="${x}" ${c.accent === x ? 'checked' : ''}><span style="background:${x}"></span></label>`).join('')}<label class="acc-sw acc-own" title="لون من اختيارك"><input type="radio" name="accent" value="${h(c.accent && !LP.ACCENTS.includes(c.accent) ? c.accent : '#c2405d')}" ${c.accent && !LP.ACCENTS.includes(c.accent) ? 'checked' : ''} id="accOwn"><input type="color" value="${h(c.accent || '#c2405d')}" aria-label="لون من اختيارك" oninput="var r=document.getElementById('accOwn');r.value=this.value;r.checked=true"></label></div>
    <h4 class="pick-h">الثيم (الخلفية والخط)</h4>
    <div class="style-pick">${Object.entries(LP.STYLES).map(([k, s]) => `<label class="style-card st-${k}"><input type="radio" name="style" value="${k}" ${lp.style === k ? 'checked' : ''}><span class="sw"></span><b>${h(s.name)}</b><small>${h(s.desc)}</small></label>`).join('')}</div>
    <div class="grid2">
      <label>لغة الصفحة<select name="lang">${Object.entries(LP.LANGS).map(([k, v]) => `<option value="${k}" ${lp.lang === k ? 'selected' : ''}>${h(v)}</option>`).join('')}</select></label>
      <label>الدومين الأساسي<select name="domain_id"><option value="">رابط المنصة</option>${domains.map(d => `<option value="${d.id}" ${lp.domain_id === d.id ? 'selected' : ''}>${h(d.host)}</option>`).join('')}</select></label>
      <label>ثمن البيع<input type="number" name="price" min="1" required value="${lp.price}"></label>
      <label>الثمن قبل التخفيض<input type="number" name="compare_price" min="0" value="${lp.compare_price || ''}"></label>
      <label>ثمن قطعتين<input type="number" name="offer2_price" min="0" value="${lp.offer2_price || ''}"></label>
      <label>نص زر الطلب<input name="cta" maxlength="40" value="${h(c.cta || '')}"></label>
    </div>
    <label>العنوان<input name="headline" maxlength="120" value="${h(c.headline || '')}"></label>
    <label>تكملة العنوان بلون آخر (اختياري)<input name="headline_em" maxlength="80" value="${h(c.headline_em || '')}"></label>
    <label>الكلمة فوق الصورة الأولى (اختياري)<input name="hero_badge" maxlength="40" value="${h(c.hero_badge || '')}"></label>
    <label>السطر تحت العنوان<input name="subheadline" maxlength="200" value="${h(c.subheadline || '')}"></label>
    <label>المميزات مع الإيموجي (سطر لكل ميزة: الفايدة | الشرح | الإيموجي)<textarea name="benefits" rows="5">${h(F.benefits)}</textarea></label>
    <label>المميزات القصيرة (سطر لكل ميزة)<textarea name="bullets" rows="5">${h(F.bullets)}</textarea></label>
    <label>الوصف<textarea name="description" rows="5">${h(c.description || '')}</textarea></label>
    <label>أسئلة متكررة (سطر لكل سؤال: السؤال | الجواب)<textarea name="faq" rows="4">${h(F.faq)}</textarea></label>
    <details class="more"><summary>أقسام الصفحة الكاملة (الزوايا، المواقف، التفاصيل، المخاوف…)</summary>
      <label>الشريط المتحرك (سطر لكل جملة قصيرة)<textarea name="marquee" rows="3">${h(F.marquee)}</textarea></label>
      <label>عنوان قسم المواقف<input name="pains_title" maxlength="120" value="${h(c.pains_title || '')}"></label>
      <label>السؤال فوق قسم المواقف<input name="pains_eyebrow" maxlength="60" value="${h(c.pains_eyebrow || '')}"></label>
      <label>المواقف (سطر لكل موقف: العنوان | الشرح | الإيموجي)<textarea name="pains" rows="4">${h(F.pains)}</textarea></label>
      <label>زوايا البيع (سطر لكل زاوية: العنوان | المشكل | فائدة؛ فائدة؛ فائدة | جملة الختام)<textarea name="angles" rows="4">${h(F.angles)}</textarea></label>
      <label>التفاصيل (سطر لكل تفصيل: الخاصية | القيمة)<textarea name="details" rows="4">${h(F.details)}</textarea></label>
      <label>نصيحة المقاس<input name="size_note" maxlength="200" value="${h(c.size_note || '')}"></label>
      <label>مخاوف الزبونة (سطر لكل واحدة: السؤال | الجواب)<textarea name="fears" rows="3">${h(F.fears)}</textarea></label>
      <label>المقارنة (سطر لكل نقطة: النقطة | هذا الموديل | العادي)<textarea name="compare" rows="3">${h(F.compare)}</textarea></label>
      <label>جملة الضمان (فارغ = الجملة الافتراضية: الدفع عند الاستلام ومكالمة التأكيد)<input name="guarantee" maxlength="240" value="${h(c.guarantee || '')}"></label>
      <label>عنوان آخر الصفحة<input name="final_title" maxlength="120" value="${h(c.final_title || '')}"></label>
    </details>
    <label>سطر في الشريط العلوي (اختياري)<input name="urgency" maxlength="160" value="${h(c.urgency || '')}"></label>
    <label>اسم العلامة في أعلى الصفحة (اختياري)<input name="brand" maxlength="40" value="${h(c.brand || '')}"></label>
    <label class="check"><input type="checkbox" name="sticky" value="1" ${c.sticky ? 'checked' : ''}> زر طلب ثابت أسفل الشاشة يظهر عند التمرير</label>
    <label class="check"><input type="checkbox" name="animate" value="1" ${c.animate !== false ? 'checked' : ''}> حركة خفيفة عند التمرير وتشغيل الفيديوهات تلقائياً بدون صوت</label>
    <button class="btn">حفظ</button>
  </form>

  <div class="card">
    <h3>الصور والفيديوهات في الصفحة</h3>
    ${data.media.length ? `<div class="media-grid">${data.media.map((m, i) => `<div class="media">
      ${m.type === 'image' ? `<img src="${h(m.src)}" alt="" loading="lazy">` : `<video src="${h(m.src)}" preload="metadata" controls playsinline muted></video>`}
      <div class="media-a"><form method="post" action="/m/lp/${lp.id}/media">${csrfInput(req)}<input type="hidden" name="i" value="${i}">
        ${i ? '<button class="btn ghost sm" name="op" value="up" title="تقديم">↑</button>' : '<span class="badge b-teal">الرئيسية</span>'}
        <button class="btn ghost sm danger" name="op" value="rm">إزالة</button></form></div></div>`).join('')}</div>` : '<div class="empty">لا توجد ملفات في الصفحة بعد.</div>'}
    ${creatives.filter(x => !inLp.has(x.id)).length ? `<form method="post" action="/m/lp/${lp.id}/media" class="inline">${csrfInput(req)}<input type="hidden" name="op" value="add">
      <select name="c">${creatives.filter(x => !inLp.has(x.id)).map(x => `<option value="${x.id}">${x.kind === 'image' ? 'صورة' : 'فيديو'} #${x.id} من مكتبة الموديل</option>`).join('')}</select><button class="btn ghost sm">إضافة</button></form>` : ''}
    <form method="post" action="/m/lp/${lp.id}/upload?_csrf=${h(req.csrf)}" enctype="multipart/form-data" class="upload">
      <label class="fpick"><input type="file" name="files" multiple accept="image/*,video/*" required onchange="this.parentNode.querySelector('span').textContent=this.files.length?this.files.length+' ملفات مختارين':'🖼️ ختار التصاور ولا الفيديوهات'"><span>🖼️ ختار التصاور ولا الفيديوهات</span></label><button class="btn sm">رفع صوري أو فيديوهاتي</button></form>
  </div>

  <div class="card">
    <h3>✦ صاوب تصاور وفيديوهات بالـ AI</h3>
    ${aiStatus()}
    <div class="cols">
      <form method="post" action="/m/lp/${lp.id}/ai" class="sub-card">${csrfInput(req)}<input type="hidden" name="kind" value="image">
        <h4>✦ تصاور جداد بالموديل ملبوس</h4>
        <label>التصويرة ديال الموديل<select name="ref" required>${imgOptions || '<option value="">لا توجد صور في المكتبة</option>'}</select></label>
        <input type="hidden" name="prompt" value="${h(defPrompt)}"><label>زيد ملاحظة (اختياري)<textarea name="note" rows="2" maxlength="400" placeholder="مثلا: فالزنقة، ضو الصباح، البنت كتمشي"></textarea></label>
        <label>شحال من تصويرة<select name="n"><option>1</option><option>2</option><option>4</option></select></label>
        <button class="btn sm" data-ai ${AI.mediaEnabled() && images.length ? '' : 'disabled'}>صاوب التصاور</button>
      </form>
      <form method="post" action="/m/lp/${lp.id}/ai" class="sub-card">${csrfInput(req)}<input type="hidden" name="kind" value="video">
        <h4>✦ فيديو قصير من تصويرة</h4>
        <label>التصويرة<select name="ref" required>${imgOptions || '<option value="">لا توجد صور</option>'}</select></label>
        <input type="hidden" name="prompt" value="The woman walks slowly toward the camera and turns to show the outfit, natural handheld phone video"><label>زيد ملاحظة (اختياري)<textarea name="note" rows="2" maxlength="400" placeholder="مثلا: فالزنقة، ضو الصباح، البنت كتمشي"></textarea></label>
        <button class="btn sm" data-ai ${AI.mediaEnabled() && images.length ? '' : 'disabled'}>صاوب الفيديو</button>
      </form>
      <div class="sub-card">
        <h4>✦ فيديو ترند بالموديل ديالك</h4>
        <p class="muted">رفع فيديو ترند، والـ AI كيبدل اللبسة اللي فيه بالموديل ديالك.</p>
        <form method="post" action="/m/lp/${lp.id}/ref?_csrf=${h(req.csrf)}" enctype="multipart/form-data" class="upload"><label class="fpick"><input type="file" name="file" accept="video/*" required onchange="this.parentNode.querySelector('span').textContent=this.files[0]?this.files[0].name:'📹 ختار الفيديو'"><span>📹 ختار الفيديو</span></label><button class="btn ghost sm">رفع الفيديو المرجعي</button></form>
        <form method="post" action="/m/lp/${lp.id}/ai">${csrfInput(req)}<input type="hidden" name="kind" value="swap">
          <label>الفيديو المرجعي<select name="video" required>${refVideos.map(v => `<option value="${v.id}">${h(v.original_name || 'فيديو #' + v.id)}</option>`).join('') || '<option value="">ارفع فيديو أولاً</option>'}</select></label>
          <label>التصويرة ديال الموديل<select name="ref" required>${imgOptions || '<option value="">لا توجد صور</option>'}</select></label>
          <input type="hidden" name="prompt" value="Replace the outfit worn in the video with the garment from the reference image, keep the same person, motion, background and lighting">
          <button class="btn sm" data-ai ${AI.mediaEnabled() && images.length && refVideos.length ? '' : 'disabled'}>بدّل اللبسة</button>
        </form>
      </div>
    </div>
    ${jobs.length ? `<h4>آخر المهام</h4>${table(['النوع', 'الحالة', 'التاريخ', ''], jobs.slice(0, 5).map(j => [h(JOB_KIND[j.kind]), badge(JOB_STATUS, j.status), date(j.created_at), h(require('../ui').sellerSafe(req, j.error || ''))]))}` : ''}
  </div>

  <form method="post" action="/m/lp/${lp.id}/delete" class="card">${csrfInput(req)}<button class="btn ghost sm danger" data-confirm="حذف الصفحة نهائياً؟ الطلبيات تبقى.">حذف الصفحة</button></form>
  </div>`));
});

r.get('/lp/:id/preview', (req, res) => {
  const lp = myLp(req, req.params.id);
  if (!lp) return res.status(404).end();
  const p = q.get('SELECT * FROM products WHERE id = ?', lp.product_id);
  res.setHeader('Cache-Control', 'no-store');
  res.send(LP.renderLp({ ...pageData(lp, p, req), actionPath: `/m/lp/${lp.id}/preview/thanks`, preview: true, livePath: lp.status === 'published' ? lpUrls(lp, req)[0] : '' }));
});
// فالمعاينة الطلبية ما كتسجلش: كنوريو صفحة الشكر كيف غادي يشوفها الزبون
r.get('/lp/:id/preview/thanks', (req, res) => {
  const lp = myLp(req, req.params.id);
  if (!lp) return res.status(404).end();
  const p = q.get('SELECT * FROM products WHERE id = ?', lp.product_id);
  const v = q.get('SELECT * FROM variants WHERE id = ? AND product_id = ?', Number(req.query.variant) || 0, p.id)
    || q.all('SELECT * FROM variants WHERE product_id = ?', p.id).find(x => (!req.query.vsize || String(x.size || '') === String(req.query.vsize)) && (!req.query.vcolor || String(x.color || '') === String(req.query.vcolor)));
  const qty = req.query.qty === '2' && lp.offer2_price ? 2 : 1;
  const order = { id: 0, ref: 'معاينة', customer_name: String(req.query.name || '').slice(0, 80), phone: L.normPhone(req.query.phone), total_price: qty === 2 ? lp.offer2_price : lp.price, currency: null };
  res.setHeader('Cache-Control', 'no-store');
  res.send(LP.renderThanks({ lp, product: p, order, pixels: [], backPath: `/m/lp/${lp.id}/preview`, preview: true, items: [{ qty, size: v && v.size, color: v && v.color }], livePath: lp.status === 'published' ? lpUrls(lp, req)[0] : '' }));
});

r.post('/lp/:id', (req, res) => {
  const lp = myLp(req, req.params.id);
  if (!lp) return res.status(404).end();
  const b = req.body;
  let old = {}; try { old = JSON.parse(lp.content_json || '{}'); } catch {}
  const content = LPC.clean(LPC.fromForm(b), old);
  const domainId = Number(b.domain_id) || null;
  if (domainId && !q.get('SELECT id FROM domains WHERE id = ? AND marketer_id = ?', domainId, req.user.id)) return res.status(400).end();
  const price = Math.round(Number(b.price) || 0);
  if (price <= 0) return redirectMsg(res, `/m/lp/${lp.id}`, 'أدخل ثمن البيع', true);
  q.run(`UPDATE landing_pages SET style = ?, lang = ?, title = ?, content_json = ?, price = ?, compare_price = ?, offer2_price = ?, domain_id = ?, updated_at = datetime('now') WHERE id = ?`,
    LP.STYLES[b.style] ? b.style : lp.style, LP.LANGS[b.lang] ? b.lang : lp.lang, content.headline || lp.title, JSON.stringify(content),
    price, Number(b.compare_price) || null, Number(b.offer2_price) || null, domainId, lp.id);
  redirectMsg(res, `/m/lp/${lp.id}`, 'تم الحفظ');
});

r.post('/lp/:id/regen', async (req, res, next) => {
  try {
    const lp = myLp(req, req.params.id);
    if (!lp) return res.status(404).end();
    const p = q.get('SELECT * FROM products WHERE id = ?', lp.product_id);
    const style = LP.STYLES[req.body.style] ? req.body.style : lp.style, lang = LP.LANGS[req.body.lang] ? req.body.lang : lp.lang;
    let old = {}; try { old = JSON.parse(lp.content_json || '{}'); } catch {}
    const ask = String(req.body.ai_notes || '').trim().slice(0, 800);
    const notes = ask ? `${ask}
النص اللي كاين دابا فالصفحة (المسوّق ما عجبوش، كتب أحسن منو بزاف وما تعاودوش): العنوان: ${old.headline || ''} ${old.headline_em || ''} — السطر: ${old.subheadline || ''} — المميزات: ${(old.bullets || []).join('، ')}` : '';
    const gen = await AI.generateLpContent({ marketerId: req.user.id, product: p, style, lang, notes });
    for (const k of ['brand', 'sticky', 'animate']) if (k in old) gen.content[k] = old[k];
    // بلا طلب: الستيل واللون كيبقاو. بطلب: Claude كيختار الستيل، اللون والترتيب
    for (const k of ['layout', 'accent', 'sections']) if (!ask || !(k in gen.content)) { if (k in old) gen.content[k] = old[k]; else delete gen.content[k]; }
    const newStyle = ask && gen.content.theme ? gen.content.theme : style;
    delete gen.content.theme;
    q.run("UPDATE landing_pages SET style = ?, lang = ?, title = ?, content_json = ?, updated_at = datetime('now') WHERE id = ?", newStyle, lang, gen.content.headline || lp.title, JSON.stringify(gen.content), lp.id);
    const back = /^\/m\/launches\/\d+$/.test(String(req.body.next || '')) ? req.body.next : `/m/lp/${lp.id}`;
    redirectMsg(res, back, gen.ai ? 'الصفحة تعاودات تكتبات. شوفها دابا.' : 'الذكاء الاصطناعي ما خدامش، وتحط النص الجاهز');
  } catch (e) { redirectMsg(res, /^\/m\/launches\/\d+$/.test(String(req.body.next || '')) ? req.body.next : `/m/lp/${req.params.id}`, e.message, true); }
});

r.post('/lp/:id/status', (req, res) => {
  const lp = myLp(req, req.params.id);
  if (!lp) return res.status(404).end();
  const st = ['published', 'paused', 'draft'].includes(req.body.status) ? req.body.status : 'draft';
  if (st === 'published') {
    const p = q.get('SELECT status FROM products WHERE id = ?', lp.product_id);
    if (p.status !== 'active') return redirectMsg(res, `/m/lp/${lp.id}`, 'الموديل غير متاح حالياً', true);
    if (!JSON.parse(lp.media_json || '[]').length) return redirectMsg(res, `/m/lp/${lp.id}`, 'أضف صورة واحدة على الأقل قبل النشر', true);
    try { LPC.assertPublishable(lp); } catch (e) { return redirectMsg(res, `/m/lp/${lp.id}`, e.message, true); }
  }
  q.run("UPDATE landing_pages SET status = ?, updated_at = datetime('now') WHERE id = ?", st, lp.id);
  redirectMsg(res, `/m/lp/${lp.id}`, st === 'published' ? 'الصفحة منشورة الآن' : 'تم إيقاف الصفحة');
});

r.post('/lp/:id/media', (req, res) => {
  const lp = myLp(req, req.params.id);
  if (!lp) return res.status(404).end();
  const media = JSON.parse(lp.media_json || '[]');
  const i = Number(req.body.i);
  if (req.body.op === 'rm' && media[i]) media.splice(i, 1);
  if (req.body.op === 'up' && i > 0 && media[i]) [media[i - 1], media[i]] = [media[i], media[i - 1]];
  if (req.body.op === 'add') {
    const c = q.get('SELECT * FROM creatives WHERE id = ? AND product_id = ?', req.body.c, lp.product_id);
    if (c) media.push({ t: c.kind === 'video' ? 'video' : 'image', c: c.id });
  }
  q.run("UPDATE landing_pages SET media_json = ?, updated_at = datetime('now') WHERE id = ?", JSON.stringify(media), lp.id);
  res.redirect(`/m/lp/${lp.id}`);
});

r.post('/lp/:id/upload', csrfQuery, upload.array('files', 20), async (req, res, next) => {
  const lp = myLp(req, req.params.id);
  const files = req.files || [];
  if (!lp) { for (const f of files) fs.rmSync(f.path, { force: true }); return res.status(404).end(); }
  try {
    const media = JSON.parse(lp.media_json || '[]');
    for (const f of files) {
      const a = await S.saveAsset({ ownerId: req.user.id, kind: f.mimetype.startsWith('video/') ? 'video' : 'image', source: 'upload', filePath: f.path, mime: f.mimetype, originalName: f.originalname });
      media.push({ t: a.kind, a: a.id });
    }
    q.run("UPDATE landing_pages SET media_json = ?, updated_at = datetime('now') WHERE id = ?", JSON.stringify(media), lp.id);
    redirectMsg(res, `/m/lp/${lp.id}`, `تم رفع ${files.length} ملف`);
  } catch (e) { for (const f of files) fs.rmSync(f.path, { force: true }); next(e); }
});

r.post('/lp/:id/ref', csrfQuery, upload.single('file'), async (req, res, next) => {
  const lp = myLp(req, req.params.id);
  if (!lp || !req.file || !req.file.mimetype.startsWith('video/')) { if (req.file) fs.rmSync(req.file.path, { force: true }); return redirectMsg(res, `/m/lp/${req.params.id}`, 'ارفع ملف فيديو', true); }
  try {
    await S.saveAsset({ ownerId: req.user.id, kind: 'video', source: 'reference', filePath: req.file.path, mime: req.file.mimetype, originalName: req.file.originalname });
    redirectMsg(res, `/m/lp/${lp.id}`, 'تم رفع الفيديو المرجعي');
  } catch (e) { next(e); }
});

r.post('/lp/:id/ai', (req, res) => {
  const lp = myLp(req, req.params.id);
  if (!lp) return res.status(404).end();
  try {
    const kind = ['image', 'video', 'swap'].includes(req.body.kind) ? req.body.kind : 'image';
    const [t, rid] = String(req.body.ref || '').split(':');
    let imageUrl = '';
    if (t === 'c') { const c = q.get("SELECT id FROM creatives WHERE id = ? AND product_id = ? AND kind = 'image'", rid, lp.product_id); if (c) imageUrl = S.creativeUrl(c.id, req); }
    if (t === 'a') { const a = q.get("SELECT * FROM assets WHERE id = ? AND owner_id = ? AND kind = 'image'", rid, req.user.id); if (a) imageUrl = S.assetUrl(a, req); }
    if (!imageUrl) throw new Error('اختر صورة المنتج');
    let videoUrl = '';
    if (kind === 'swap') {
      const v = q.get("SELECT * FROM assets WHERE id = ? AND owner_id = ? AND kind = 'video'", req.body.video, req.user.id);
      if (!v) throw new Error('اختر الفيديو المرجعي');
      videoUrl = S.assetUrl(v, req);
    }
    const n = kind === 'image' ? Math.min(4, Math.max(1, Number(req.body.n) || 1)) : 1;
    for (let i = 0; i < n; i++) AI.createMediaJob({ marketerId: req.user.id, productId: lp.product_id, lpId: lp.id, kind, prompt: String(req.body.prompt || '') + (String(req.body.note || '').trim() ? '. Extra direction from the seller (translate if needed): ' + String(req.body.note).trim().slice(0, 400) : ''), imageUrl, videoUrl, req });
    setImmediate(() => AI.tick().catch(() => {}));
    redirectMsg(res, `/m/lp/${lp.id}`, 'بدأ التوليد. ستصلك إشعارات عندما تجهز الملفات وتُضاف إلى الصفحة تلقائياً.');
  } catch (e) { redirectMsg(res, `/m/lp/${lp.id}`, e.message, true); }
});

r.post('/lp/:id/delete', (req, res) => {
  const lp = myLp(req, req.params.id);
  if (!lp) return res.status(404).end();
  q.run('UPDATE orders SET lp_id = NULL WHERE lp_id = ?', lp.id);
  q.run('DELETE FROM landing_pages WHERE id = ?', lp.id);
  redirectMsg(res, '/m/lp', 'حُذفت الصفحة');
});

r.get('/ai', (req, res) => {
  const jobs = q.all('SELECT j.*, l.title lt FROM ai_jobs j LEFT JOIN landing_pages l ON l.id = j.lp_id WHERE j.marketer_id = ? ORDER BY j.id DESC LIMIT 100', req.user.id);
  res.send(layout(req, 'مهام الذكاء الاصطناعي', `${aiStatus()}<div class="card">${table(['النوع', 'الصفحة', 'الحالة', 'التكلفة', 'التاريخ', 'الملف'], jobs.map(j => {
    const a = j.asset_id && q.get('SELECT * FROM assets WHERE id = ?', j.asset_id);
    return [h(JOB_KIND[j.kind]), j.lp_id ? `<a href="/m/lp/${j.lp_id}">${h(j.lt || '')}</a>` : '—', badge(JOB_STATUS, j.status) + (j.error ? `<br><small class="neg">${h(require('../ui').sellerSafe(req, j.error))}</small>` : ''), j.cost ? money(j.cost) : '—', date(j.created_at),
      a ? `<a class="btn ghost sm" href="${h(S.assetSrc(a))}" target="_blank" download>تحميل</a>` : ''];
  }), 'لا توجد مهام بعد.')}</div>`));
});

// ═════════════ البيكسلات ═════════════
r.get('/pixels', (req, res) => {
  const px = q.all('SELECT * FROM pixels WHERE marketer_id = ? ORDER BY id', req.user.id);
  res.send(layout(req, 'البيكسلات', `
  <div class="card"><h3>البيكسلات المضافة</h3>
  ${table(['المنصة', 'المعرّف', 'الحدث عند الطلب', 'إرسال من الخادم', 'الحالة', ''], px.map(p => [h(PLATFORM[p.platform]), `<code dir="ltr">${h(p.pixel_id)}${p.label ? '/' + h(p.label) : ''}</code>`,
    p.event === 'lead' ? 'Lead' : 'Purchase', p.capi_token ? '<span class="badge b-green">مفعّل</span>' : '—', p.active ? '<span class="badge b-green">يعمل</span>' : '<span class="badge b-gray">متوقف</span>',
    `<form method="post" action="/m/pixels/${p.id}" class="inline">${csrfInput(req)}<button class="btn ghost sm" name="op" value="toggle">${p.active ? 'إيقاف' : 'تشغيل'}</button><button class="btn ghost sm danger" name="op" value="delete" data-confirm="حذف البيكسل؟">حذف</button></form>`]), 'لم تضف أي بيكسل بعد.')}
  <p class="muted">كل البيكسلات المفعّلة تعمل على جميع صفحات الهبوط ديالك: زيارة الصفحة، بداية ملء الفورم، والطلب في صفحة الشكر.</p></div>
  <form method="post" action="/m/pixels" class="card">${csrfInput(req)}
    <h3>إضافة بيكسل</h3>
    <div class="grid2">
      <label>المنصة<select name="platform">${Object.entries(PLATFORM).map(([k, v]) => `<option value="${k}">${h(v)}</option>`).join('')}</select></label>
      <label>المعرّف (Pixel ID أو AW-… أو G-…)<input name="pixel_id" required dir="ltr" maxlength="80"></label>
      <label>Conversion label (لـ Google Ads فقط)<input name="label" dir="ltr" maxlength="80"></label>
      <label>الحدث عند الطلب<select name="event"><option value="purchase">Purchase (شراء)</option><option value="lead">Lead (طلب محتمل)</option></select></label>
    </div>
    <label>رمز الإرسال من الخادم (اختياري: Meta Conversions API أو TikTok Events API أو Snapchat Conversions API)<input name="capi_token" dir="ltr" autocomplete="off" maxlength="400"><small class="muted">يحسّن دقة التتبع عندما يحجب المتصفح البيكسل. تجده في مدير الأحداث للمنصة.</small></label>
    <button class="btn">إضافة</button>
  </form>`));
});
r.post('/pixels', (req, res) => {
  const b = req.body;
  if (!PLATFORM[b.platform]) return res.status(400).end();
  const id = String(b.pixel_id || '').trim(), label = String(b.label || '').trim();
  if (!LP.safeId(id) || (label && !LP.safeId(label))) return redirectMsg(res, '/m/pixels', 'المعرّف غير صحيح: حروف وأرقام و - و _ فقط', true);
  q.run('INSERT INTO pixels(marketer_id, platform, pixel_id, label, capi_token, event) VALUES (?,?,?,?,?,?)', req.user.id, b.platform, id, label || null, String(b.capi_token || '').trim() || null, b.event === 'lead' ? 'lead' : 'purchase');
  redirectMsg(res, '/m/pixels', 'تمت إضافة البيكسل');
});
r.post('/pixels/:id', (req, res) => {
  const p = q.get('SELECT * FROM pixels WHERE id = ? AND marketer_id = ?', req.params.id, req.user.id);
  if (!p) return res.status(404).end();
  if (req.body.op === 'delete') q.run('DELETE FROM pixels WHERE id = ?', p.id);
  else q.run('UPDATE pixels SET active = 1 - active WHERE id = ?', p.id);
  res.redirect('/m/pixels');
});

// ═════════════ الدومينات ═════════════
function platformHost(req) { try { return new URL(S.publicBase(req)).host; } catch { return req.get('host'); } }
r.get('/domains', (req, res) => {
  const ds = q.all('SELECT * FROM domains WHERE marketer_id = ? ORDER BY id', req.user.id);
  const base = setting('lp_base_domain');
  const host = platformHost(req);
  res.send(layout(req, 'الدومينات', `
  <div class="hint">لكل مسوّق دومين خاص به، حتى إذا حُظر دومين واحد في الإعلانات لا يتأثر الآخرون.</div>
  ${base ? `<form method="post" action="/m/domains/sub" class="card">${csrfInput(req)}<h3>دومين فرعي مجاني</h3>
    <div class="inline"><input name="sub" required pattern="[a-z0-9-]{3,30}" maxlength="30" dir="ltr" placeholder="mystore"><span dir="ltr">.${h(base)}</span><button class="btn">حجز</button></div>
    <small class="muted">حروف لاتينية صغيرة وأرقام و - فقط.</small></form>` : ''}
  <form method="post" action="/m/domains" class="card">${csrfInput(req)}<h3>ربط دومين خاص بك</h3>
    <div class="inline"><input name="host" required dir="ltr" placeholder="shop.mydomain.com" maxlength="120"><button class="btn">إضافة</button></div>
    <p class="muted">يُفضَّل دومين فرعي مثل shop.mydomain.com.</p></form>
  <div class="card"><h3>دوميناتي</h3>
  ${ds.length ? ds.map(d => `<div class="sub-card">
    <div class="card-h"><b dir="ltr">${h(d.host)}</b> ${d.verified ? '<span class="badge b-green">يعمل</span>' : '<span class="badge b-amber">في انتظار الإعداد</span>'}</div>
    ${d.kind === 'custom' && !d.verified ? `<p>أضف هذين السجلين في إعدادات DNS عند شركة الدومين، ثم اضغط «تحقق»:</p>
      ${table(['النوع', 'الاسم', 'القيمة'], [['CNAME', `<code dir="ltr">${h(d.host)}</code>`, `<code dir="ltr">${h(host)}</code>`], ['TXT', `<code dir="ltr">_nasij.${h(d.host)}</code>`, `<code dir="ltr">nasij-verify=${h(d.verify_token)}</code>`]])}
      <p class="muted">بعد التحقق، تضيف الإدارة الدومين في لوحة الاستضافة لتفعيل شهادة https.</p>` : ''}
    <form method="post" action="/m/domains/${d.id}" class="inline">${csrfInput(req)}${!d.verified ? '<button class="btn sm" name="op" value="verify">تحقق</button>' : ''}<button class="btn ghost sm danger" name="op" value="delete" data-confirm="حذف الدومين؟">حذف</button></form>
  </div>`).join('') : '<div class="empty">لا توجد دومينات بعد. صفحاتك تعمل على رابط المنصة.</div>'}</div>`));
});
r.post('/domains/sub', (req, res) => {
  const base = setting('lp_base_domain');
  const sub = String(req.body.sub || '').toLowerCase().trim();
  if (!base || !/^[a-z0-9](?:[a-z0-9-]{1,28})[a-z0-9]$/.test(sub) || ['www', 'app', 'api', 'admin', 'mail', 'static'].includes(sub)) return redirectMsg(res, '/m/domains', 'الاسم غير صالح', true);
  try {
    q.run("INSERT INTO domains(marketer_id, host, kind, verify_token, verified) VALUES (?,?,'subdomain',?,1)", req.user.id, `${sub}.${base}`, L.genToken(8));
    redirectMsg(res, '/m/domains', 'تم حجز الدومين الفرعي');
  } catch { redirectMsg(res, '/m/domains', 'هذا الاسم محجوز', true); }
});
r.post('/domains', (req, res) => {
  const host = String(req.body.host || '').toLowerCase().trim().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
  if (!/^(?=.{4,120}$)([a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/.test(host)) return redirectMsg(res, '/m/domains', 'الدومين غير صحيح', true);
  const base = setting('lp_base_domain');
  if (host === platformHost(req) || (base && (host === base || host.endsWith('.' + base)))) return redirectMsg(res, '/m/domains', 'لا يمكن إضافة هذا الدومين', true);
  try {
    q.run("INSERT INTO domains(marketer_id, host, kind, verify_token) VALUES (?,?,'custom',?)", req.user.id, host, L.genToken(10));
    redirectMsg(res, '/m/domains', 'أُضيف الدومين. أكمل إعداد DNS.');
  } catch { redirectMsg(res, '/m/domains', 'هذا الدومين مضاف من قبل', true); }
});
r.post('/domains/:id', async (req, res) => {
  const d = q.get('SELECT * FROM domains WHERE id = ? AND marketer_id = ?', req.params.id, req.user.id);
  if (!d) return res.status(404).end();
  if (req.body.op === 'delete') {
    q.run('UPDATE landing_pages SET domain_id = NULL WHERE domain_id = ?', d.id);
    q.run('DELETE FROM domains WHERE id = ?', d.id);
    return redirectMsg(res, '/m/domains', 'حُذف الدومين');
  }
  let ok = false;
  try { ok = (await dns.resolveTxt(`_nasij.${d.host}`)).some(rec => rec.join('') === `nasij-verify=${d.verify_token}`); } catch {}
  q.run("UPDATE domains SET verified = ?, checked_at = datetime('now') WHERE id = ?", ok ? 1 : 0, d.id);
  if (ok) { audit(req.user.id, 'domain_verified', { host: d.host }); L.notifyRole('admin', 'دومين مسوّق جديد يحتاج إضافة في الاستضافة', d.host, '/admin/settings'); }
  redirectMsg(res, '/m/domains', ok ? 'تم التحقق من الدومين' : 'لم نجد سجل TXT بعد. قد يأخذ تحديث DNS بعض الوقت.', !ok);
});

// ═════════════ الإعلانات ═════════════
r.use('/ads', ADS.router);

module.exports = r;
module.exports.aiRewriteBox = aiRewriteBox;
