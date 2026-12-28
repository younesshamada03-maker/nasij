'use strict';
// صفحة «رادار المنتجات» (/admin/radar): النيشات، النتائج بالنقطة، و«أضف إلى الكتالوغ»
const express = require('express');
const { q, setting } = require('../db');
const { requireRole } = require('../auth');
const { h, layout, money, date, csrfInput, redirectMsg } = require('../ui');
const S = require('../storage');
const R = require('../radar');

const r = express.Router();
r.use(requireRole('admin'));

const asset = id => id && q.get('SELECT * FROM assets WHERE id = ?', id);
const scoreTone = s => s >= 70 ? 'green' : s >= 45 ? 'amber' : 'gray';

r.get('/', (req, res) => {
  const niches = q.all('SELECT * FROM niches ORDER BY active DESC, id');
  const facs = q.all("SELECT id, name, company FROM users WHERE role = 'factory' AND status = 'active' ORDER BY company, name");
  const items = q.all("SELECT i.*, n.name niche FROM radar_items i JOIN niches n ON n.id = i.niche_id WHERE i.status = 'new' ORDER BY i.score DESC, i.id DESC LIMIT 40");
  const added = q.all("SELECT i.*, p.name pname FROM radar_items i LEFT JOIN products p ON p.id = i.product_id WHERE i.status = 'added' ORDER BY i.id DESC LIMIT 10");
  const ok = R.apifyEnabled();
  res.send(layout(req, 'رادار المنتجات', `
  <div class="card"><h3>منتجات جديدة (${items.length})</h3>
  ${items.length ? items.map(i => {
    const imgs = JSON.parse(i.image_assets || '[]').map(asset).filter(Boolean);
    const vid = asset(i.video_asset);
    return `<form method="post" action="/admin/radar/items/${i.id}" class="sub-card idea">${csrfInput(req)}
      <div class="card-h"><h4>${h(i.title || i.page_name || 'منتج')}</h4><span class="badge b-${scoreTone(i.score)}">${i.score}/100</span></div>
      <div class="chips"><span class="chip">${h(i.niche)}</span><span class="chip">بدا: ${i.started_at ? h(String(i.started_at).slice(0, 10)) : '—'} (${i.age_days} يوم)</span><span class="chip ${i.is_active === 0 ? 'stop' : 'live'}">${i.is_active === 0 ? `وقف${i.ended_at ? ' ' + h(String(i.ended_at).slice(0, 10)) : ''}` : 'مازال خدام'}</span><span class="chip">مكرر ${i.duplicates} مرات</span>${i.page_name ? `<span class="chip">${h(i.page_name)}</span>` : ''}</div>
      <div class="idea-g">
        ${imgs.map(a => `<figure><img src="${h(S.assetSrc(a))}" alt="" loading="lazy"></figure>`).join('')}
        ${vid ? `<figure><video src="${h(S.assetSrc(vid))}" controls playsinline preload="metadata"></video><figcaption><a href="${h(S.assetSrc(vid))}" download>تحميل الفيديو</a></figcaption></figure>` : ''}
        ${!imgs.length && !vid ? '<div class="empty">تعذّر تحميل الصور، افتح الإعلان.</div>' : ''}
      </div>
      ${i.body ? `<p class="muted">${h(i.body.slice(0, 280))}</p>` : ''}
      <p>${i.store_url ? `<a href="${h(i.store_url)}" target="_blank" rel="noopener noreferrer">رابط المتجر</a> · ` : ''}<a href="${h(i.ad_url)}" target="_blank" rel="noopener noreferrer">رابط الإعلان</a></p>
      <div class="grid2">
        <label>الاسم<input name="name" value="${h(i.title || '')}" maxlength="80" required></label>
        <label>الصنف<input name="category" maxlength="40"></label>
        <label>النوع<select name="vertical">${Object.entries(require('../markets').VERTICALS).map(([k, l]) => `<option value="${k}"${(/تجميل|عناية/.test(i.niche || '') ? 'cosmetics' : 'clothing') === k ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
        <label>المعمل<select name="factory_id" required><option value="">اختر…</option>${facs.map(f => `<option value="${f.id}">${h(f.company || f.name)}</option>`).join('')}</select></label>
        <label>ثمن المعمل للقطعة<input type="number" name="factory_price" min="1" step="1" required></label>
        <label>ثمن الجملة للمسوّق<input type="number" name="wholesale_price" min="1" step="1" required></label>
        <label>ثمن البيع المقترح<input type="number" name="suggested_price" min="1" step="1"></label>
        <label>المقاسات أو الأحجام<input name="sizes" placeholder="S، M، L أو 50ml، 100ml" required></label>
        <label>الألوان<input name="colors" placeholder="أسود، بيج" required></label>
        <label>حبات لكل مقاس ولون<input type="number" name="stock_per_variant" min="0" value="${h(setting('radar_default_stock') || '25')}"></label>
      </div>
      <label>الوصف<textarea name="description" rows="2"></textarea></label>
      <div class="actions"><button class="btn sm" name="op" value="add">أضف إلى الكتالوغ</button><button class="btn ghost sm danger" name="op" value="dismiss" formnovalidate>تجاهل</button></div>
    </form>`;
  }).join('') : '<div class="empty">لا توجد منتجات جديدة. شغّل البحث لنيش، أو فعّل البحث التلقائي.</div>'}
  </div>
  <div class="card"><div class="card-h"><h3>كيف يعمل</h3><span class="chip ${ok ? '' : 'out'}">${ok ? '✓' : '✕'} APIFY_TOKEN</span></div>
    <ol class="steps"><li>لكل نيش، نبحث في مكتبة إعلانات Meta في الدولة المختارة بكلمات النيش.</li>
      <li>نحتفظ فقط بالإعلانات المنشورة منذ أقل من الحد والمكررة 3 مرات أو أكثر، التي تذكر نوع لباسنا، ولها رابط صفحة منتج في متجر. ثم نعطي كل واحد نقطة من 100.</li>
      <li>تظهر هنا أحسن 5 منتجات بصورها وفيديوها ورابط المتجر ورابط الإعلان.</li>
      <li>زر واحد «أضف إلى الكتالوغ» يضيف الموديل، بـ ${h(setting('radar_default_stock') || '25')} حبة لكل مقاس ولون.</li></ol>
    <p class="muted">الصور والفيديوهات المحمّلة للمرجع والاختبار الداخلي. الإعلانات العامة تُصنع من صور العارضات اللواتي وقّعن موافقة، لا من فيديو المنافس كما هو.</p>
  </div>

  <div class="card"><h3>النيشات</h3>
  ${niches.map(n => `<div class="sub-card"><div class="card-h"><b>${h(n.name)}</b><small class="muted">${h(n.country)} · ${n.last_run ? 'آخر بحث ' + h(date(n.last_run)) : 'لم يُشغَّل بعد'}</small></div>
    <form method="post" action="/admin/radar/niches/${n.id}/run">${csrfInput(req)}<button class="btn sm" data-ai ${ok && n.active ? '' : 'disabled'} data-confirm="تشغيل البحث الآن؟ التكلفة التقريبية ${R.estimate(n)}$ من حساب Apify.">ابحث الآن · حوالي ${R.estimate(n)}$</button></form>
    <details><summary>إعدادات النيش</summary>
    <form method="post" action="/admin/radar/niches/${n.id}" class="form">${csrfInput(req)}
      <div class="grid3">
        <label>الاسم<input name="name" value="${h(n.name)}" maxlength="80" required></label>
        <label>الدولة (رمز من حرفين)<input name="country" value="${h(n.country)}" maxlength="2" dir="ltr" required></label>
        <label>عمر الإعلان الأقصى (أيام)<input type="number" name="max_age_days" min="1" max="30" value="${n.max_age_days}"></label>
        <label>أقل عدد تكرار<input type="number" name="min_duplicates" min="1" max="50" value="${n.min_duplicates}"></label>
        <label>عدد المنتجات المختارة<input type="number" name="pick" min="1" max="20" value="${n.pick}"></label>
        <label>إعلانات لكل كلمة<input type="number" name="per_keyword" min="5" max="100" value="${n.per_keyword}"></label>
      </div>
      <label>كلمات البحث (سطر لكل كلمة، بلغة الدولة)<textarea name="keywords" rows="4" dir="auto">${h(n.keywords)}</textarea></label>
      <label>كلمات لازم يذكرها الإعلان (واحدة على الأقل، مفصولة بفواصل)<textarea name="include_words" rows="2" dir="auto">${h(n.include_words || '')}</textarea></label>
      <label>كلمات ممنوعة (إعلان فيه وحدة منها كيتحيد)<textarea name="exclude_words" rows="2" dir="auto">${h(n.exclude_words || '')}</textarea></label>
      <label class="check"><input type="checkbox" name="require_store" value="1" ${Number(n.require_store ?? 1) ? 'checked' : ''}> فقط الإعلانات اللي عندها رابط صفحة منتج فمتجر (بلا إنستغرام، واتساب، خرائط المحلات، والناس العاديين)</label>
      <label class="check"><input type="checkbox" name="active" value="1" ${n.active ? 'checked' : ''}> مفعّل</label>
      <label class="check"><input type="checkbox" name="auto_daily" value="1" ${n.auto_daily ? 'checked' : ''}> بحث تلقائي كل يوم (يصرف من حساب Apify)</label>
      <div class="actions"><button class="btn ghost sm">حفظ</button></div>
    </form></details></div>`).join('')}
  <details><summary>نيش جديد</summary>
    <form method="post" action="/admin/radar/niches" class="form">${csrfInput(req)}
      <div class="grid2"><label>الاسم<input name="name" maxlength="80" required placeholder="مثلاً: معاطف نسائية · تركيا"></label>
      <label>الدولة<input name="country" maxlength="2" value="TR" dir="ltr" required></label></div>
      <label>كلمات البحث<textarea name="keywords" rows="3" dir="auto" required></textarea></label>
      <button class="btn sm">أضف النيش</button></form></details>
  </div>

  ${added.length ? `<div class="card"><h3>أُضيفت مؤخراً</h3><ul>${added.map(i => `<li>${i.product_id ? `<a href="/admin/products/${i.product_id}">${h(i.pname || i.title)}</a>` : h(i.title)} · ${i.score}/100</li>`).join('')}</ul></div>` : ''}`));
});

const nicheFields = b => ({
  name: String(b.name || '').trim().slice(0, 80), country: String(b.country || 'TR').trim().toUpperCase().slice(0, 2),
  keywords: String(b.keywords || '').split('\n').map(s => s.trim().slice(0, 80)).filter(Boolean).slice(0, 10).join('\n'),
});
const clamp = (v, lo, hi, d) => Math.min(hi, Math.max(lo, Number(v) || d));

r.post('/niches', (req, res) => {
  const f = nicheFields(req.body);
  if (!f.name || !/^[A-Z]{2}$/.test(f.country) || !f.keywords) return redirectMsg(res, '/admin/radar', 'أكمل الاسم والدولة وكلمات البحث', true);
  q.run('INSERT INTO niches(name, country, keywords) VALUES (?,?,?)', f.name, f.country, f.keywords);
  redirectMsg(res, '/admin/radar', 'أُضيف النيش');
});
r.post('/niches/:id', (req, res) => {
  const b = req.body, f = nicheFields(b);
  if (!f.name || !/^[A-Z]{2}$/.test(f.country)) return redirectMsg(res, '/admin/radar', 'الاسم والدولة مطلوبان', true);
  q.run('UPDATE niches SET name=?, country=?, keywords=?, max_age_days=?, min_duplicates=?, pick=?, per_keyword=?, active=?, auto_daily=?, include_words=?, exclude_words=?, require_store=? WHERE id=?',
    f.name, f.country, f.keywords, clamp(b.max_age_days, 1, 30, 7), clamp(b.min_duplicates, 1, 50, 3), clamp(b.pick, 1, 20, 5), clamp(b.per_keyword, 5, 100, 30),
    b.active === '1' ? 1 : 0, b.auto_daily === '1' ? 1 : 0, String(b.include_words || '').slice(0, 1500), String(b.exclude_words || '').slice(0, 1500), b.require_store === '1' ? 1 : 0, req.params.id);
  redirectMsg(res, '/admin/radar', 'حُفظ النيش');
});
// البحث كياخد حتى 5 دقايق: كيبدا فالخلفية، والنتيجة كتوصل كإشعار
r.post('/niches/:id/run', (req, res) => {
  const id = Number(req.params.id);
  if (!q.get('SELECT id FROM niches WHERE id = ? AND active = 1', id)) return redirectMsg(res, '/admin/radar', 'النيش غير مفعّل', true);
  R.runNiche(id).then(x => { if (!x.added) require('../logic').notifyRole('admin', 'رادار المنتجات: لا جديد', `${x.ads} إعلان، ${x.passed} مرّت من الشروط`, '/admin/radar'); })
    .catch(e => require('../logic').notifyRole('admin', 'رادار المنتجات توقّف', e.message, '/admin/radar'));
  redirectMsg(res, '/admin/radar', 'بدأ البحث. تصلك النتيجة في الإشعارات خلال دقائق.');
});
r.post('/items/:id', async (req, res) => {
  try {
    if (req.body.op === 'dismiss') { R.dismiss(Number(req.params.id)); return redirectMsg(res, '/admin/radar', 'تم التجاهل'); }
    const pid = await R.addToCatalog(Number(req.params.id), req.body, req.user.id);
    redirectMsg(res, `/admin/products/${pid}`, 'أُضيف إلى الكتالوغ');
  } catch (e) { redirectMsg(res, '/admin/radar', e.message, true); }
});

module.exports = r;

// ═════════ «صحة السيستيم»: كل مفتاح وربط فلائحة وحدة، باش يبان شنو ناقص قبل ما يحبس شي حاجة ═════════
const health = express.Router();
health.use(requireRole('admin'));
health.post('/recheck', async (req, res) => {
  const H = require('../health');
  for (const p of Object.keys(H.PROVIDERS)) H.clear(p);
  await H.checkAll({ fresh: true });
  res.redirect(303, '/admin/health');
});
health.post('/test-claude', async (req, res) => {
  const r = await require('../health').testClaude();
  res.redirect(303, '/admin/health?' + (r.ok ? 'ok=' : 'err=') + encodeURIComponent(r.msg));
});
// تجربة حقيقية ديال Higgsfield بالـ SDK (Seedance 2.5، 5 ثواني 720p). كتخلص من رصيد Higgsfield API، والإدارة هي اللي كتبرك.
health.post('/test-seedance', (req, res) => {
  const SDK = require('../hfsdk'), { setSetting, setting } = require('../db');
  const cur = JSON.parse(setting('hf_test_result') || '{}');
  if (cur.status === 'running' && Date.now() - (cur.at || 0) < 25 * 60e3) return res.redirect(303, '/admin/health?err=' + encodeURIComponent('التجربة مازال خدامة، تسنى النتيجة.'));
  if (!SDK.ready()) return res.redirect(303, '/admin/health?err=' + encodeURIComponent('ما كاينش HF_CREDENTIALS فـ Render بصيغة KeyID:Secret.'));
  setSetting('hf_test_result', JSON.stringify({ status: 'running', at: Date.now() }));
  SDK.seedanceTest().then(r => setSetting('hf_test_result', JSON.stringify({ ...r, at: Date.now() })))
    .catch(e => setSetting('hf_test_result', JSON.stringify({ ok: false, status: 'error', msg: String(e.message).slice(0, 200), at: Date.now() })));
  res.redirect(303, '/admin/health?ok=' + encodeURIComponent('بدات التجربة. Higgsfield كياخد شي دقايق، عاود حل هاد الصفحة.'));
});
health.get('/', async (req, res) => {
  const H = require('../health');
  const live = await H.checkAll();
  const runs = q.all("SELECT r.*, u.name uname FROM runs r JOIN users u ON u.id = r.owner_id WHERE r.status IN ('failed','waiting_input','running','queued') ORDER BY r.id DESC LIMIT 15");
  const { csrfInput: ci } = require('../ui');
  const liveHtml = `<div class="card"><div class="card-h"><h3>العنوان (IP) اللي كيشوف السيرفر</h3></div><small class="muted" dir="ltr">ip: ${h(req.ip)} · x-forwarded-for: ${h(String(req.headers['x-forwarded-for'] || '—'))}</small><p class="muted">إلا كان «ip» هو نفس العنوان الأول فـ x-forwarded-for، الحد ديال الطلبيات والدخول كيتحسب لكل زبون. إلا كان ديما نفس الرقم لكاع الناس، كيتحسب للموقع كامل.</p></div><div class="card"><div class="card-h"><h3>الأدوات دابا (فحص حقيقي)</h3>
    <div class="actions"><form method="post" action="/admin/health/recheck" class="inline">${ci(req)}<button class="btn ghost sm">عاود الفحص (فابور)</button></form>
    <form method="post" action="/admin/health/test-claude" class="inline">${ci(req)}<button class="btn sm" data-ai>جرب Claude بصح (أقل من 0.001 دولار)</button></form></div></div>
    ${live.map(x => `<div class="sub-card"><div class="card-h"><b>${x.ok ? '✅' : '⛔'} ${h(x.name)}</b></div><small class="muted">${h(x.msg)}${x.note ? ' · ' + h(x.note) : ''}</small></div>`).join('')}</div>
  ${(() => { const t = JSON.parse(require('../db').setting('hf_test_result') || '{}'), when = t.at ? new Date(t.at).toISOString().slice(0, 16).replace('T', ' ') : '';
    return `<div class="card" id="hf-test"><div class="card-h"><h3>تجربة Higgsfield بالـ SDK (Seedance 2.5)</h3></div>
    <p class="muted">فيديو 5 ثواني 720p 16:9 بالتعليمة «A cinematic scene at sunset». كتخلص من رصيد Higgsfield API ديالك. Higgsfield ما كيعطيش ثمن 720p بالضبط فالوثائق: 480p كيجي تقريبا 0.59 دولار و1080p تقريبا 3.26 دولار لـ 5 ثواني، و720p بيناتهم.</p>
    ${t.status ? `<div class="sub-card"><b>${t.status === 'running' ? '⏳ خدامة…' : t.ok ? '✅ واجد' : '⛔ ما نجحاتش'}</b> <small class="muted">${h(when)} UTC${t.request_id ? ' · ' + h(t.request_id) : ''}</small>
      ${t.ok ? `<p><a href="${h(t.url)}" target="_blank" rel="noopener">رابط الفيديو</a></p><video src="${h(t.url)}" controls playsinline style="max-width:420px;width:100%;border-radius:14px"></video>` : t.msg && t.status !== 'running' ? `<p>${h(t.msg)}</p>` : ''}</div>` : ''}
    <form method="post" action="/admin/health/test-seedance">${ci(req)}<button class="btn" data-ai data-confirm="غادي تخلص من رصيد Higgsfield API (بين 0.6 و 3.3 دولار تقريبا). نبداو؟">جرب Seedance 2.5 بصح</button></form></div>`; })()}
  <div class="card"><h3>الخدمات اللي وقفات ولا خدامة دابا</h3>
    ${runs.length ? runs.map(r => `<div class="sub-card"><div class="card-h"><b>#${r.id} ${h(r.title || r.kind)}</b><small class="muted">${h(r.uname)} · ${h({ failed: 'وقفات', waiting_input: 'كتسنى الجواب', running: 'خدامة', queued: 'فالطابور' }[r.status] || r.status)}</small></div>
      ${r.error ? `<small class="muted">${h(r.error)}</small>` : ''}
      ${r.status === 'failed' ? `<form method="post" action="/runs/${r.id}/retry" class="inline">${ci(req)}<button class="btn sm">عاود بيدك</button></form>` : ''}</div>`).join('') : '<p class="muted">ما كاين حتى خدمة واقفة.</p>'}</div>`;
  const AI = require('../ai'), Lg = require('../logic');
  const e = k => !!(process.env[k] || '').trim();
  const base = S.publicBase(req);
  const rows = [
    ['الرابط العام https', base.startsWith('https://'), 'PUBLIC_URL', 'روابط الصور والبيكسلات وصفحات البيع'],
    ['Claude (Anthropic)', AI.textEnabled(), 'ANTHROPIC_API_KEY', 'المحادثة، ملء الخانات بالصوت والصور، نصوص الصفحات'],
    ['الصور والفيديوهات (Higgsfield)', AI.mediaEnabled(), 'HF_CREDENTIALS (KeyID:Secret)', 'صور العارضات وفيديوهات الإطلاق'],
    ['البحث (Apify)', R.apifyEnabled(), 'APIFY_TOKEN', 'رادار المنتجات ومختبر الترندات'],
    ['Meta (إعلانات)', e('META_APP_ID') && e('META_APP_SECRET'), 'META_APP_ID + META_APP_SECRET', 'ربط حسابات Meta وإطلاق الإعلانات'],
    ['TikTok (إعلانات)', e('TIKTOK_APP_ID') && e('TIKTOK_APP_SECRET'), 'TIKTOK_APP_ID + TIKTOK_APP_SECRET', 'ربط حسابات TikTok'],
    ['CJ Dropshipping', e('CJ_API_KEY'), 'CJ_API_KEY', 'البحث والاستيراد من CJ (الاستيراد من رابط كيخدم بلا مفتاح)'],
    ['أسواق الخليج', !!q.get("SELECT 1 FROM markets WHERE active = 1 AND code != 'MA'"), 'صفحة «الأسواق»', 'الإمارات والسعودية والكويت وقطر وعمان والبحرين'],
    ['حسابات الوكالة', !!q.get('SELECT id FROM agency_accounts WHERE active = 1'), 'صفحة «حسابات الوكالة»', 'المسوّقون بلا حساب إعلاني'],
    ['شركة التوصيل (Assap)', !!(setting('delivery_api_base') && setting('delivery_api_key')), 'الإعدادات ← التوصيل', 'مزامنة حالة الطلبيات'],
    ['واتساب', Lg.whatsappReady ? Lg.whatsappReady() : false, 'الإعدادات ← واتساب', 'الإشعارات والتقارير على واتساب'],
    ['تخزين الملفات (S3/R2)', S.s3Enabled(), 'S3_ENDPOINT + S3_BUCKET + S3_ACCESS_KEY + S3_SECRET', 'حفظ الصور والفيديوهات خارج الخادم'],
  ];
  const okN = rows.filter(r => r[1]).length;
  res.send(layout(req, 'صحة السيستيم', `
  ${liveHtml}
  <div class="stats">${`<div class="stat brand"><span>جاهز</span><strong>${okN}/${rows.length}</strong><small>الباقي يوقف ميزة واحدة، لا المنصة</small></div>`}</div>
  <div class="card"><h3>المفاتيح والربط</h3>
  ${rows.map(([t, ok, where, what]) => `<div class="sub-card"><div class="card-h"><b>${ok ? '✅' : '⛔'} ${h(t)}</b><small class="muted">${ok ? 'يعمل' : 'غير مضاف'}</small></div>
    <small class="muted">${h(what)}${ok ? '' : ` · يُضاف في: <span dir="ltr">${h(where)}</span>`}</small></div>`).join('')}
  <p class="muted">المفاتيح تُضاف في إعدادات الخادم (Render ← Environment) ولا تُكتب هنا. هذه الصفحة تقرأ فقط إن كانت موجودة.</p></div>`));
});
module.exports.health = health;
