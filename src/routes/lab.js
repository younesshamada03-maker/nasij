'use strict';
// صفحات مختبر الترندات: الإدارة (/admin/lab) والمعمل (/f/lab)
const express = require('express');
const { q, setting, setSetting } = require('../db');
const { requireRole } = require('../auth');
const { h, layout, money, date, csrfInput, redirectMsg, badge } = require('../ui');
const V = require('../views');
const S = require('../storage');
const AI = require('../ai');
const LAB = require('../lab');

const prog = s => `<div class="lprog"><div class="lbar"><i style="width:${Math.min(100, Math.round(100 * s.confirmed / (s.threshold || 1)))}%"></i></div>
  <small><b>${s.confirmed}/${s.threshold}</b> طلبية مؤكدة · ${s.left} يوم باقي${s.spend ? ` · ${s.cpa ?? '—'} لكل طلبية` : ''}</small></div>`;

// ═════════════ الإدارة ═════════════
const admin = express.Router();
admin.use(requireRole('admin'));

admin.get('/', (req, res) => {
  const ideas = q.all("SELECT * FROM lab_ideas WHERE status = 'new' ORDER BY id DESC LIMIT 30");
  const prods = q.all("SELECT p.*, u.company FROM products p JOIN users u ON u.id = p.owner_id WHERE p.stage IN ('lab','validated','producing') ORDER BY p.id DESC");
  const facs = q.all("SELECT id, name, company FROM users WHERE role = 'factory' AND status = 'active' ORDER BY company, name");
  const n = k => h(setting(k));
  const ok = { anth: AI.textEnabled(), apify: LAB.apifyEnabled(), hf: AI.mediaEnabled() && !!setting('hf_image_model'), https: S.publicBase(req).startsWith('https://') };
  res.send(layout(req, 'مختبر الترندات', `
  <div class="card"><div class="card-h"><h3>كيفاش خدام</h3>
    <form method="post" action="/admin/lab/run">${csrfInput(req)}<button class="btn sm" ${ok.anth && ok.apify ? '' : 'disabled'}>قلّب على الترندات دابا</button></form></div>
    <ol class="steps"><li>${setting('lab_source') === 'tiktok' ? `كل يوم نبحث في TikTok عن فيديوهات الموضة المنشورة في آخر ${n('lab_days')} أيام.` : `كل يوم نبحث في Instagram بهاشتاغات كل دولة عن فيديوهات الملابس النسائية المنشورة في آخر ${n('lab_days')} أيام، وفيها أكثر من ${n('lab_min_comments')} تعليق، والتعليقات تسأل عن الثمن أو تريد الطلب. الجمهور: ${n('lab_audience')}.`}</li>
      <li>Claude كيقترح موديلات مستوحاة منهم (ماشي نسخة)، وHiggsfield كيصاوب ليهم صور واقعية.</li>
      <li>نتا كتوافق، كتحدد الثمن والمعمل، والموديل كيبان للمسوّقين فـ«المختبر» بالطلب المسبق.</li>
      <li>إلا فات ${n('lab_threshold_orders')} طلبية مؤكدة فـ ${n('lab_window_days')} أيام، كيتصيفط للمعمل يخيطو.</li></ol>
    <div class="chips">${[['Anthropic', ok.anth], ['APIFY_TOKEN', ok.apify], ['Higgsfield', ok.hf], ['رابط https', ok.https]].map(([t, v]) => `<span class="chip ${v ? '' : 'out'}">${v ? '✓' : '✕'} ${t}</span>`).join('')}</div>
    <p class="muted">التكلفة التقريبية لكل يوم: Apify حوالي ${setting('lab_source') === 'tiktok' ? ((Number(setting('lab_videos_per_query')) || 15) * 6 * 0.006).toFixed(2) : (LAB.igHashtags().reduce((s, r) => s + r.tags.length, 0) * (Number(setting('lab_videos_per_query')) || 15) * 0.0026).toFixed(2)}$، وClaude درهم ولا جوج، وHiggsfield ${Number(setting('lab_max_ideas')) * Number(setting('lab_images_per_idea'))} صورة. كتخلصها المنصة.</p>
  </div>

  <div class="card"><h3>اقتراحات جداد (${ideas.length})</h3>
  ${ideas.length ? ideas.map(i => {
    const src = JSON.parse(i.source_json || '{}');
    const imgs = JSON.parse(i.images_json || '[]').map(a => q.get('SELECT * FROM assets WHERE id = ?', a)).filter(Boolean);
    const ref = i.ref_asset_id && q.get('SELECT * FROM assets WHERE id = ?', i.ref_asset_id);
    const jobs = q.get("SELECT COUNT(*) c FROM ai_jobs WHERE lab_idea_id = ? AND status IN ('queued','running')", i.id).c;
    return `<form method="post" action="/admin/lab/ideas/${i.id}" class="sub-card idea">${csrfInput(req)}
      <div class="card-h"><h4>${h(i.title)} ${badge(LAB.IDEA, i.status)}</h4><small class="muted">${h(i.run_date || '')}</small></div>
      <div class="idea-g">
        ${ref ? `<figure><img src="${h(S.assetSrc(ref))}" alt="" loading="lazy"><figcaption>الفيديو المرجعي</figcaption></figure>` : ''}
        ${imgs.map(a => `<label class="media pick"><input type="checkbox" name="images" value="${a.id}" checked><img src="${h(S.assetSrc(a))}" alt="" loading="lazy"></label>`).join('')}
        ${jobs ? `<div class="empty">${jobs} صور قيد التوليد…</div>` : ''}
      </div>
      <p>${h(i.description || '')}</p>
      ${i.why ? `<p class="muted"><b>علاش:</b> ${h(i.why)}</p>` : ''}
      ${src.url ? `<p class="muted">المصدر: <a href="${h(src.url)}" target="_blank" rel="noopener noreferrer" dir="ltr">${src.platform === 'instagram' ? 'Instagram' : 'TikTok'}</a>${src.country ? ` · ${h(src.country)}` : ''} · ${Number(src.plays || 0).toLocaleString('en')} مشاهدة${src.comments ? ` · ${Number(src.comments).toLocaleString('en')} تعليق` : ''}${src.buy_sample ? ` · ${src.buy_hits} من ${src.buy_sample} تعليقات تسأل عن الثمن أو الطلب` : ''}</p>` : ''}
      <div class="grid2">
        <label>السمية<input name="name" value="${h(i.title)}" maxlength="80" required></label>
        <label>الصنف<input name="category" value="${h(i.category || '')}" maxlength="40"></label>
        <label>المعمل<select name="factory_id" required><option value="">ختار…</option>${facs.map(f => `<option value="${f.id}">${h(f.company || f.name)}</option>`).join('')}</select></label>
        <label>ثمن المعمل للقطعة<input type="number" name="factory_price" min="1" step="1" required></label>
        <label>ثمن الجملة للمسوّق<input type="number" name="wholesale_price" min="1" step="1" required></label>
        <label>ثمن البيع المقترح<input type="number" name="suggested_price" min="1" step="1"></label>
        <label>المقاسات<input name="sizes" value="${h(i.sizes || 'S، M، L، XL')}" required></label>
        <label>الألوان<input name="colors" value="${h(i.colors || '')}" required></label>
        <label>أقصى طلب مسبق لكل مقاس ولون<input type="number" name="capacity" min="1" value="${n('lab_capacity')}"></label>
      </div>
      <label>الوصف<textarea name="description" rows="3">${h(i.description || '')}</textarea></label>
      <div class="actions"><button class="btn sm" name="op" value="approve">قبول وعرضه فالمختبر</button><button class="btn ghost sm danger" name="op" value="reject" formnovalidate>رفض</button></div>
    </form>`;
  }).join('') : '<div class="empty">ما كاين حتى اقتراح جديد. البحث كيخدم كل نهار، ولا ضغط «قلّب على الترندات دابا».</div>'}
  </div>

  <div class="card"><h3>الموديلات فالمختبر</h3>
  ${prods.length ? prods.map(p => { const s = LAB.stats(p); return `<div class="sub-card lab-p">${V.productCover(p)}<div>
    <div class="card-h"><b>${h(p.name)}</b>${badge(LAB.STAGE, p.stage)}</div><small class="muted">${h(p.company || '')} · الجملة ${money(p.wholesale_price)}</small>
    ${prog(s)}${p.lab_note ? `<p class="muted">${h(p.lab_note)}</p>` : ''}
    ${['lab', 'validated'].includes(p.stage) ? `<form method="post" action="/admin/lab/products/${p.id}/close">${csrfInput(req)}<button class="btn ghost sm danger" data-confirm="سد هاد الموديل؟ الصفحات ديالو غادي توقف، والطلبات المسبقة خاصها مكالمة للزبائن.">سد المختبر</button></form>` : ''}</div></div>`; }).join('') : '<div class="empty">ما كاين حتى موديل فالمختبر دابا.</div>'}
  </div>

  <form method="post" action="/admin/lab/settings" class="card">${csrfInput(req)}<h3>الإعدادات</h3>
    <label class="check"><input type="checkbox" name="lab_enabled" value="1" ${setting('lab_enabled') === '1' ? 'checked' : ''}> تشغيل البحث اليومي (كيصرف من حساب Apify وHiggsfield ديال المنصة)</label>
    <div class="grid2">
      <label>الساعة (UTC)<input type="number" name="lab_hour" min="0" max="23" value="${n('lab_hour')}"></label>
      <label>الفيديوهات ديال آخر كم يوم<input type="number" name="lab_days" min="1" max="7" value="${n('lab_days')}"></label>
      <label>فيديوهات لكل بحث<input type="number" name="lab_videos_per_query" min="5" max="50" value="${n('lab_videos_per_query')}"></label>
      <label>اقتراحات فالنهار<input type="number" name="lab_max_ideas" min="1" max="10" value="${n('lab_max_ideas')}"></label>
      <label>صور لكل اقتراح<input type="number" name="lab_images_per_idea" min="0" max="4" value="${n('lab_images_per_idea')}"></label>
      <label>الحد: طلبيات مؤكدة<input type="number" name="lab_threshold_orders" min="1" value="${n('lab_threshold_orders')}"></label>
      <label>المدة بالأيام<input type="number" name="lab_window_days" min="1" value="${n('lab_window_days')}"></label>
      <label>أقصى تكلفة إعلان لكل طلبية (0 = بلا شرط)<input type="number" name="lab_max_cpa" min="0" step="0.5" value="${n('lab_max_cpa')}"></label>
      <label>مدة التوصيل فالطلب المسبق<input name="lab_delivery" maxlength="60" value="${n('lab_delivery')}"></label>
    </div>
    <h4>قواعد البحث</h4>
    <div class="grid2">
      <label>المصدر<select name="lab_source"><option value="instagram" ${setting('lab_source') !== 'tiktok' ? 'selected' : ''}>Instagram</option><option value="tiktok" ${setting('lab_source') === 'tiktok' ? 'selected' : ''}>TikTok</option></select></label>
      <label>نوع المحتوى في Instagram<select name="lab_ig_type"><option value="reels" ${setting('lab_ig_type') !== 'posts' ? 'selected' : ''}>فيديوهات (Reels)</option><option value="posts" ${setting('lab_ig_type') === 'posts' ? 'selected' : ''}>كل المنشورات</option></select></label>
      <label>أقل عدد من التعليقات<input type="number" name="lab_min_comments" min="0" value="${n('lab_min_comments')}"></label>
      <label>نسبة التعليقات التي تسأل عن الثمن أو الطلب (%)<input type="number" name="lab_min_buy_share" min="0" max="100" value="${n('lab_min_buy_share')}"></label>
    </div>
    <label>هاشتاغات Instagram: سطر لكل دولة، «الدولة: هاشتاغ، هاشتاغ»<textarea name="lab_ig_hashtags" rows="5" dir="auto">${n('lab_ig_hashtags')}</textarea></label>
    <label>كلمات السؤال عن الثمن أو الطلب (بلغات الدول، مفصولة بفواصل)<textarea name="lab_buy_words" rows="3" dir="auto">${n('lab_buy_words')}</textarea></label>
    <label>الجمهور<input name="lab_audience" maxlength="300" value="${n('lab_audience')}"></label>
    <label>الستايل المرجعي (وصف أو روابط موديلات تشبه ما تريد)<textarea name="lab_style_refs" rows="3" dir="auto">${n('lab_style_refs')}</textarea></label>
    <label>كلمات البحث في TikTok (سطر لكل واحدة، إذا كان المصدر TikTok)<textarea name="lab_queries" rows="4">${n('lab_queries')}</textarea></label>
    <button class="btn">حفظ</button>
  </form>`));
});

admin.post('/run', async (req, res) => {
  try { const r = await LAB.runScout({ base: S.publicBase(req) }); redirectMsg(res, '/admin/lab', `لقينا ${r.trends} فيديو، وتزادو ${r.ideas} اقتراحات`); }
  catch (e) { redirectMsg(res, '/admin/lab', e.message, true); }
});
admin.post('/ideas/:id', async (req, res) => {
  try {
    if (req.body.op === 'reject') { q.run("UPDATE lab_ideas SET status = 'rejected' WHERE id = ? AND status = 'new'", req.params.id); return redirectMsg(res, '/admin/lab', 'ترفض الاقتراح'); }
    await LAB.approveIdea(Number(req.params.id), req.body, req.user.id);
    redirectMsg(res, '/admin/lab', 'الموديل ولا فالمختبر، والمسوّقين وصلهم إشعار');
  } catch (e) { redirectMsg(res, '/admin/lab', e.message, true); }
});
admin.post('/products/:id/close', (req, res) => {
  try { const open = LAB.closeLab(Number(req.params.id), req.user.id); redirectMsg(res, '/admin/lab', open ? `تسد. كاينين ${open} طلبات مسبقة مفتوحين: عيطو للزبائن وألغيوهم.` : 'تسد الموديل'); }
  catch (e) { redirectMsg(res, '/admin/lab', e.message, true); }
});
admin.post('/settings', (req, res) => {
  const b = req.body;
  setSetting('lab_enabled', b.lab_enabled === '1' ? '1' : '0');
  if (b.lab_source !== undefined) setSetting('lab_source', b.lab_source === 'tiktok' ? 'tiktok' : 'instagram');
  if (b.lab_ig_type !== undefined) setSetting('lab_ig_type', b.lab_ig_type === 'posts' ? 'posts' : 'reels');
  if (b.lab_min_buy_share !== undefined) setSetting('lab_min_buy_share', String(Math.min(100, Math.max(0, Number(b.lab_min_buy_share) || 0))));
  if (b.lab_ig_hashtags !== undefined) setSetting('lab_ig_hashtags', String(b.lab_ig_hashtags).split('\n').map(s => s.trim().slice(0, 160)).filter(Boolean).slice(0, 12).join('\n'));
  for (const k of ['lab_buy_words', 'lab_style_refs']) if (b[k] !== undefined) setSetting(k, String(b[k]).slice(0, 1500));
  if (b.lab_audience !== undefined) setSetting('lab_audience', String(b.lab_audience).slice(0, 300));
  for (const k of ['lab_hour', 'lab_days', 'lab_videos_per_query', 'lab_max_ideas', 'lab_images_per_idea', 'lab_threshold_orders', 'lab_window_days', 'lab_max_cpa', 'lab_min_comments']) if (b[k] !== undefined) setSetting(k, String(Math.max(0, Number(b[k]) || 0)));
  if (b.lab_delivery !== undefined) setSetting('lab_delivery', String(b.lab_delivery).slice(0, 60));
  if (b.lab_queries !== undefined) setSetting('lab_queries', String(b.lab_queries).split('\n').map(s => s.trim().slice(0, 80)).filter(Boolean).slice(0, 10).join('\n'));
  redirectMsg(res, '/admin/lab', 'تحفظات الإعدادات');
});

// ═════════════ المعمل ═════════════
const factory = express.Router();
factory.use(requireRole('factory'));
factory.get('/', (req, res) => {
  const prods = q.all("SELECT * FROM products WHERE owner_id = ? AND stage IN ('lab','validated','producing') ORDER BY stage = 'validated' DESC, id DESC", req.user.id);
  res.send(layout(req, 'المختبر', `
  <div class="hint">هادو موديلات كيتباعو بالطلب المسبق. ما تخيط والو حتى يولي الموديل «نجح». الطلبات المسبقة حسب المقاس واللون كتبان هنا.</div>
  ${prods.length ? prods.map(p => {
    const s = LAB.stats(p), sh = LAB.sheet(p.id);
    const total = sh.reduce((a, v) => a + v.pre, 0);
    return `<div class="card"><div class="card-h"><h3>${h(p.name)}</h3>${badge(LAB.STAGE, p.stage)}</div>
      ${prog(s)}
      <form method="post" action="/f/lab/${p.id}/done">${csrfInput(req)}
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>المقاس</th><th>اللون</th><th>طلبات مسبقة</th>${p.stage !== 'lab' ? '<th>زيادة للمخزون</th>' : ''}</tr></thead><tbody>
        ${sh.map(v => `<tr><td data-l="المقاس">${h(v.size || '—')}</td><td data-l="اللون">${h(v.color || '—')}</td><td data-l="طلبات مسبقة"><b>${v.pre}</b></td>${p.stage !== 'lab' ? `<td data-l="زيادة للمخزون"><input type="number" class="w80" name="v_${v.id}" min="0" value="0"></td>` : ''}</tr>`).join('')}
      </tbody></table></div>
      <p><b>المجموع: ${total} قطعة</b> خاصها تتخيط للطلبات المسبقة.</p>
      ${p.stage === 'validated' ? `<div class="actions"><button class="btn" formaction="/f/lab/${p.id}/start">بدينا الخياطة</button></div>` : ''}
      ${p.stage !== 'lab' ? `<p class="muted">ملي تسالي، كتب شحال زدتي فوق الطلبات المسبقة لكل مقاس، وضغط «الإنتاج واجد». الطلبات المسبقة غادي تمشي للتغليف.</p><button class="btn">الإنتاج واجد</button>` : ''}
      </form></div>`;
  }).join('') : '<div class="card empty">ما عندك حتى موديل فالمختبر دابا.</div>'}`));
});
factory.post('/:id/start', (req, res) => {
  try { LAB.startProduction(Number(req.params.id), req.user.id); redirectMsg(res, '/f/lab', 'تسجل: بدا الإنتاج'); } catch (e) { redirectMsg(res, '/f/lab', e.message, true); }
});
factory.post('/:id/done', (req, res) => {
  try {
    const extra = {}; for (const [k, v] of Object.entries(req.body)) if (/^v_\d+$/.test(k)) extra[k.slice(2)] = v;
    LAB.finishProduction(Number(req.params.id), req.user.id, extra);
    redirectMsg(res, '/f/lab', 'الموديل دخل للكتالوغ، والطلبات المسبقة مشات للتغليف');
  } catch (e) { redirectMsg(res, '/f/lab', e.message, true); }
});

module.exports = { admin, factory };
