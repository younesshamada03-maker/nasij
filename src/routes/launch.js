'use strict';
// واجهة الإطلاق بزر واحد، صفحة «إطلاقاتي»، وصفحة «الإعدادات» للمسوّق
const express = require('express');
const { q, setting } = require('../db');
const { requireRole } = require('../auth');
const { h, layout, money, date, csrfInput, redirectMsg, badge } = require('../ui');
const V = require('../views');
const S = require('../storage');
const AI = require('../ai');
const LP = require('../lp');
const LN = require('../launch');
const ADS = require('../ads');

const r = express.Router();
r.use(requireRole('marketer'));

const PLATFORM = { meta: 'Meta', tiktok: 'TikTok', snapchat: 'Snapchat', google_ads: 'Google Ads', ga4: 'Google Analytics' };
const mini = '<span class="mini"><i class="mh"></i><i class="mi"></i><i class="ml"></i><i class="ml s"></i><i class="mb"></i></span>';
const cur = () => h(setting('currency'));

function usable(req, id) {
  return q.get("SELECT * FROM products WHERE id = ? AND status = 'active' AND (owner_type = 'factory' OR owner_id = ?)", Number(id) || 0, req.user.id);
}

// ═════════════ الإطلاق بزر واحد ═════════════
r.get('/launch/:pid', (req, res) => {
  const p = usable(req, req.params.pid);
  if (!p) return redirectMsg(res, '/m/catalog', 'الموديل غير متاح', true);
  const tl = LN.talents();
  const refs = LN.refImages(p.id);
  const qt = LN.quote(5, 1);
  const base = setting('lp_base_domain');
  const doms = q.all('SELECT * FROM domains WHERE marketer_id = ? AND verified = 1 ORDER BY id', req.user.id);
  const px = q.all('SELECT platform FROM pixels WHERE marketer_id = ? AND active = 1', req.user.id);
  const metaOk = !!ADS.metaReady(req.user.id);
  const cost = p.owner_type === 'factory' ? p.wholesale_price : p.service_fee;
  const free = qt.billing !== 'marketer';
  const media = AI.mediaEnabled();
  const lib = LN.libraryMedia(p.id);
  res.send(layout(req, 'إطلاق موديل', `
  <form method="post" action="/m/launch/${p.id}" class="wiz" data-once data-quote data-img="${qt.image}" data-vid="${qt.video}" data-txt="${qt.text}" data-cur="${cur()}" data-free="${free ? 1 : 0}" data-lib="${media ? 0 : 1}">
    ${csrfInput(req)}<input type="hidden" name="idem" value="${require('node:crypto').randomBytes(12).toString('hex')}">
    <div class="card wiz-head">${V.productCover(p)}<div><h2>${h(p.name)}</h2><small class="muted">${p.owner_type === 'factory' ? 'ثمن الجملة' : 'رسوم الخدمة'}: ${p.market && p.market !== 'MA' ? `${cost} ${h(require('../markets').get(p.market).symbol)}` : money(cost)} + التوصيل${p.market && p.market !== 'MA' ? ` · السوق: ${h(require('../markets').get(p.market).name)}` : ''}</small></div></div>
    <section class="card wstep"><div class="wnum">1</div><div class="wbody">
      <h3>الصور والفيديوهات</h3>
      <div class="src-pick">
        <label class="src-card"><input type="radio" name="media_source" value="library" ${media ? '' : 'checked'}><b>صور وفيديوهات الموديل الجاهزة</b>
          <span>${lib.filter(m => m.t === 'image').length} صور و${lib.filter(m => m.t === 'video').length} فيديو من مكتبة الموديل. تُنشأ الصفحة فوراً.</span>
          <div class="src-th">${lib.slice(0, 6).map(m => m.t === 'image' ? `<img src="${h(S.creativeSrc(m.c))}" alt="" loading="lazy">` : `<video src="${h(S.creativeSrc(m.c))}" muted playsinline preload="metadata"></video>`).join('')}</div></label>
        <label class="src-card${media ? '' : ' off'}"><input type="radio" name="media_source" value="ai" ${media ? 'checked' : 'disabled'}><b>صور وفيديوهات جديدة خاصة بك</b>
          <span>${media ? 'نولّد صوراً وفيديوهات جديدة لحسابك وحدك. صور المكتبة كمرجع فقط.' : 'متوقف حتى تضيف الإدارة مفتاح Higgsfield.'}</span></label>
      </div>
      <div class="ai-only">
      ${refs.length ? '' : '<div class="hint">هذا الموديل ليس له صورة مرجعية بعد، فلا يمكن التوليد.</div>'}
      <h4>العارضة</h4>
      <div class="talent-pick">
        ${tl.map(t => `<label class="tp"><input type="checkbox" name="talent_ids" value="${t.id}"><img src="${h(S.assetSrc(t))}" alt="" loading="lazy"><span>${h(t.name)}</span></label>`).join('')}
        <div class="tp none"><b>بدون اختيار</b><span>عارضة مولّدة بالذكاء الاصطناعي (ليست شخصاً حقيقياً)</span></div>
      </div>
      <small class="muted">صور العارضات هنا فقط لمن وقّعن موافقة مكتوبة.</small>
      <div class="grid2">
        <div><h4>عدد الصور</h4><div class="seg">${LN.PHOTO_CHOICES.map(n => `<label><input type="radio" name="photos" value="${n}" ${n === 5 ? 'checked' : ''}><span>${n}</span></label>`).join('')}</div></div>
        <div><h4>عدد الفيديوهات القصيرة</h4><div class="seg">${LN.VIDEO_CHOICES.map(n => `<label><input type="radio" name="videos" value="${n}" ${n === 1 ? 'checked' : ''}><span>${n || 'بدون'}</span></label>`).join('')}</div></div>
      </div>
      </div>
    </div></section>

    <section class="card wstep"><div class="wnum">2</div><div class="wbody">
      <h3>الصفحة</h3>
      <div class="grid2">
        <label>اسم المتجر<input name="store_name" required maxlength="40" placeholder="مثلاً: دار سارة"></label>
        <label>ثمن البيع (${cur()})<input type="number" name="price" min="1" step="1" required value="${h(p.suggested_price || '')}"></label>
        <label>ثمن قطعتين (اختياري)<input type="number" name="offer2_price" min="0" step="1"></label>
        <label>لغة الصفحة<select name="lang">${Object.entries(LP.LANGS).map(([k, v]) => `<option value="${k}">${h(v)}</option>`).join('')}</select></label>
      </div>
      ${V.profitCalc(p, p.owner_type === 'factory' ? p.wholesale_price : p.service_fee, { price: p.suggested_price })}
      <p class="muted">${AI.textEnabled() ? 'النص يُكتب تلقائياً بالذكاء الاصطناعي، ويمكنك تعديله بعد ذلك.' : 'النص يُوضع جاهزاً، ويمكنك تعديله بعد ذلك.'}</p>
      <h4>شكل الصفحة</h4>
      <div class="style-pick">${Object.entries(LP.STYLES).map(([k, s], i) => `<label class="style-card st-${k}"><input type="radio" name="style" value="${k}" ${i ? '' : 'checked'}>${mini}<b>${h(s.name)}</b></label>`).join('')}</div>
    </div></section>

    <section class="card wstep"><div class="wnum">3</div><div class="wbody">
      <h3>النشر</h3>
      ${doms.length ? `<label>الرابط<select name="domain_id">${doms.map(d => `<option value="${d.id}">${h(d.host)}</option>`).join('')}</select></label>`
        : base ? `<label>اسم الرابط<span class="sub-in"><input name="sub" pattern="[a-z0-9-]{3,30}" maxlength="30" dir="ltr" placeholder="mystore"><span dir="ltr">.${h(base)}</span></span></label><small class="muted">حروف لاتينية صغيرة وأرقام و - فقط. إذا تركته فارغاً تُنشر الصفحة على رابط المنصة.</small>`
        : '<p class="muted">تُنشر الصفحة على رابط المنصة.</p>'}
      <div class="chk-line">${px.length ? `✓ البيكسلات تُضاف تلقائياً: ${[...new Set(px.map(x => PLATFORM[x.platform] || x.platform))].map(h).join('، ')}` : 'لا توجد بيكسلات بعد. يمكنك إضافتها من <a href="/m/setup">الإعدادات</a> في أي وقت.'}</div>
      <label class="check"><input type="checkbox" name="auto_publish" value="1" checked> انشر الصفحة تلقائياً عندما تكون جاهزة</label>
      <label class="check"><input type="checkbox" name="ad_platform" value="meta" ${metaOk ? '' : 'disabled'}> حضّر إعلان Meta متوقفاً (لا يُصرف شيء حتى تشغّله بنفسك)</label>
      ${metaOk ? `<label>الميزانية اليومية (بعملة الحساب الإعلاني)<input type="number" name="ad_budget" min="1" step="1" value="10"></label>` : '<small class="muted">لتفعيل هذا، اربط حساب Meta وأضف بيكسل Meta من <a href="/m/setup">الإعدادات</a>.</small>'}
    </div></section>

    <div class="wbar"><div><small>التكلفة</small><b data-quote-out>${free ? 'على المنصة' : `${qt.total} ${cur()}`}</b></div>
      <button class="btn lg" ${lib.length || (media && refs.length) ? '' : 'disabled'}>أنشئ الصفحة</button></div>
  </form>`));
});

r.post('/launch/:pid', async (req, res) => {
  try {
    const b = req.body;
    const ln = await LN.createLaunch(req.user, { ...b, product_id: req.params.pid, auto_publish: b.auto_publish === '1' }, req);
    redirectMsg(res, `/m/launches/${ln.id}`, ln.media_source === 'library' ? (ln.status === 'published' ? 'الصفحة تصاوبات وتنشرات' : 'الصفحة تصاوبات') : 'بدينا. تقدر تتبع كل خطوة هنا، ولا تسد الصفحة وتوصلك إشعارات.');
  } catch (e) { redirectMsg(res, `/m/launch/${req.params.pid}`, e.message, true); }
});

// ═════════════ إطلاقاتي ═════════════
function progress(s) {
  const steps = [
    ['الصور', s.photos.done >= s.photos.total || (s.status !== 'generating' && s.photos.done) ? 'ok' : s.status === 'failed' ? 'bad' : 'on', `${s.photos.done}/${s.photos.total}`],
    ...(s.videos.total ? [['الفيديو', s.videos.done >= s.videos.total ? 'ok' : s.status === 'generating' ? 'on' : 'bad', `${s.videos.done}/${s.videos.total}`]] : []),
    ['الصفحة', s.lp && s.lp.status === 'published' ? 'ok' : s.status === 'ready' ? 'on' : 'wait', s.lp && s.lp.status === 'published' ? 'منشورة' : 'مسودة'],
    ...(s.ad ? [['الإعلان', s.ad.status === 'created' ? 'ok' : s.ad.status === 'failed' ? 'bad' : 'wait', { created: 'متوقف في Meta', draft: 'مسودة', failed: 'لم يُنشأ', waiting: 'ينتظر' }[s.ad.status] || s.ad.status]] : []),
  ];
  return `<ol class="lsteps">${steps.map(([n, st, v]) => `<li class="${st}"><i></i><b>${n}</b><small>${h(v)}</small></li>`).join('')}</ol>`;
}
function linkRow(u) {
  return `<div class="copyrow lnk"><input readonly value="${h(u)}" dir="ltr"><button type="button" class="btn ghost sm" data-copy="${h(u)}">نسخ</button><a class="btn ghost sm" href="${h(u)}" target="_blank">فتح</a></div>`;
}

r.get('/launches', (req, res) => {
  const ls = q.all('SELECT * FROM launches WHERE marketer_id = ? ORDER BY id DESC LIMIT 60', req.user.id).map(l => LN.summary(l, req));
  res.send(layout(req, 'إطلاقاتي', `
  <div class="actions"><a class="btn" href="/m/catalog">أطلق موديلاً جديداً</a><a class="btn ghost" href="/m/assistant">اطلب من Claude</a></div>
  ${ls.length ? `<div class="lgrid">${ls.map(s => `<a class="lcard" href="/m/launches/${s.id}">
    <div class="lcov">${s.media[0] ? (s.media[0].kind === 'image' ? `<img src="${h(s.media[0].src)}" alt="" loading="lazy">` : `<video src="${h(s.media[0].src)}" muted playsinline preload="metadata"></video>`) : '<span class="gen">قيد التوليد…</span>'}${badge(LN.STATUS, s.status)}</div>
    <div class="lbody"><b>${h(s.store_name)}</b><small class="muted">${h(s.model.name)}</small>
      ${progress(s)}
      <div class="lnums"><span><b>${s.lp ? s.lp.views : 0}</b> زيارة</span><span><b>${s.lp ? s.lp.orders : 0}</b> طلبية</span><span><b>${s.lp && s.lp.views ? (Math.round(1000 * s.lp.orders / s.lp.views) / 10) + '%' : '—'}</b> تحويل</span></div>
    </div></a>`).join('')}</div>` : '<div class="card empty">لم تطلق أي موديل بعد. اختر موديلاً من <a href="/m/catalog">المنتجات</a> واضغط «أطلق هذا الموديل».</div>'}`));
});

r.get('/launches/:id', (req, res) => {
  const ln = q.get('SELECT * FROM launches WHERE id = ? AND marketer_id = ?', req.params.id, req.user.id);
  if (!ln) return res.status(404).send(layout(req, 'غير موجود', '<div class="card empty">الإطلاق غير موجود.</div>'));
  const s = LN.summary(ln, req);
  const camp = s.ad && s.ad.id;
  const run = ln.engine_run_id && require('../engine').get(ln.engine_run_id);
  res.send(layout(req, s.store_name, `
  ${run ? require('../runview').panel(req, run) : ''}
  <div class="card">
    <div class="card-h"><h3>${h(s.model.name)} ${badge(LN.STATUS, s.status)}</h3>
      <div class="actions">${s.lp ? `<a class="btn ghost sm" href="/m/lp/${s.lp.id}/preview" target="_blank">معاينة</a><a class="btn ghost sm" href="/m/lp/${s.lp.id}">تعديل النص والثمن</a>` : ''}
        ${s.status === 'ready' ? `<form method="post" action="/m/launches/${s.id}/publish">${csrfInput(req)}<button class="btn sm">نشر الصفحة</button></form>` : ''}</div></div>
    ${run ? '' : progress(s)}
    ${s.lp ? `<p class="muted">جودة الصفحة: <b>${s.lp.quality}/100</b> ${s.lp.quality >= (Number(setting('lp_min_score')) || 70) ? '· جاهزة للنشر' : `· خاصها ${Number(setting('lp_min_score')) || 70} باش تنشر، <a href="/m/lp/${s.lp.id}">كمّل الناقص</a>`}</p>` : ''}
    ${s.note ? `<div class="hint">${h(s.note)}</div>` : ''}
    ${s.status === 'failed' && LN.libraryMedia(ln.product_id, (q.get('SELECT lang FROM landing_pages WHERE id = ?', ln.lp_id) || {}).lang).length ? `<form method="post" action="/m/launches/${s.id}/library" class="inline">${csrfInput(req)}<button class="btn">كمّل بتصاور الموديل الموجودة</button></form> <a class="btn ghost" href="/m/launch/${ln.product_id}">عاود جرب التوليد</a>` : ''}
    ${s.status === 'generating' && !run ? '<p class="muted">التوليد يأخذ بضع دقائق. يمكنك إغلاق هذه الصفحة، وستصلك إشعارات.</p>' : ''}
    ${s.lp && s.lp.status === 'published' ? linkRow(s.lp.url) : ''}
    <div class="lnums big"><span><b>${s.lp ? s.lp.views : 0}</b> زيارة</span><span><b>${s.lp ? s.lp.orders : 0}</b> طلبية</span><span><b>${s.lp && s.lp.views ? (Math.round(1000 * s.lp.orders / s.lp.views) / 10) + '%' : '—'}</b> تحويل</span></div>
  </div>
  <div class="card"><h3>${s.media_source === 'library' ? 'الصور والفيديوهات في الصفحة' : 'صورك وفيديوهاتك الخاصة'}</h3>
    ${s.media.length ? `<div class="media-grid">${s.media.map(m => `<div class="media">${m.kind === 'image' ? `<img src="${h(m.src)}" alt="" loading="lazy">` : `<video src="${h(m.src)}" controls muted playsinline preload="metadata"></video>`}
      <div class="media-a"><a class="btn ghost sm" href="${h(m.src)}" download>تحميل</a></div></div>`).join('')}</div>` : '<div class="empty">الصور قيد التوليد…</div>'}
  </div>
  ${camp ? `<div class="card"><h3>الإعلان</h3><p>${s.ad.status === 'created' ? 'أُنشئ الإعلان متوقفاً في Meta. راجعه في مدير الإعلانات وشغّله بنفسك.' : 'الإعلان مسودة في المنصة.'} الميزانية اليومية: ${s.ad.daily_budget}.</p><a class="btn ghost sm" href="/m/ads/${camp}">فتح الإعلان</a></div>` : ''}
  ${(() => {
    const big = q.get('SELECT * FROM big_launches WHERE launch_id = ? AND marketer_id = ? ORDER BY id DESC LIMIT 1', ln.id, req.user.id);
    const lpRow = ln.lp_id && q.get('SELECT * FROM landing_pages WHERE id = ?', ln.lp_id);
    const exp = Number(req.query.expected) || (big && big.expected_orders) || 200;
    return `<div class="card"><h3>إطلاق كبير مع مؤثرة ولا إعلان كبير</h3>
      <p class="muted">قبل ما تطلق، شوف واش المخزون والتأكيد واجدين للطلبات اللي غادي يجيو، وخبّر الإدارة والمصنع باش يوجدو.</p>
      <form method="get" class="inline"><label>شحال من طلب متوقع فـ 24 ساعة<input type="number" name="expected" min="10" value="${exp}" class="w80"></label><button class="btn ghost sm">شوف الجاهزية</button></form>
      ${V.readinessHtml(V.readiness(ln.product_id, exp, lpRow))}
      ${big ? `<div class="hint">خبّرتي الإدارة: ${h(big.kind === 'influencer' ? 'مؤثرة' : 'إعلان كبير')} نهار ${date(big.go_at)} · ${big.expected_orders} طلب متوقع.</div>` : ''}
      <form method="post" action="/m/launches/${ln.id}/big" class="form">${csrfInput(req)}<input type="hidden" name="expected" value="${exp}">
        <div class="grid2"><label>النوع<select name="kind"><option value="influencer">مؤثرة</option><option value="ads">إعلان كبير</option></select></label>
        <label>فوقاش<input type="datetime-local" name="go_at" required></label></div>
        <label>ملاحظة <small>(اختياري)</small><input name="note" maxlength="300" placeholder="مثلاً: ستوري فـ إنستغرام، 300 ألف متابع"></label>
        <button class="btn">خبّر الإدارة والمصنع</button></form></div>`;
  })()}
  <div class="card"><p class="muted">تريد تعديلاً؟ <a href="/m/assistant">اطلب من Claude</a> مثلاً: «بدّل العنوان» أو «زد 3 صور في الشارع».</p></div>`));
});
r.post('/launches/:id/library', async (req, res) => {
  try { await LN.useLibrary(req.user, Number(req.params.id)); redirectMsg(res, `/m/launches/${req.params.id}`, 'الصفحة واجدة بتصاور الموديل.'); }
  catch (e) { redirectMsg(res, `/m/launches/${req.params.id}`, e.message, true); }
});
r.post('/launches/:id/big', (req, res) => {
  const ln = q.get('SELECT * FROM launches WHERE id = ? AND marketer_id = ?', req.params.id, req.user.id);
  if (!ln) return res.status(404).end();
  const b = req.body, exp = Math.max(10, Math.round(Number(b.expected) || 0)), go = String(b.go_at || '').replace('T', ' ');
  if (!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(go)) return redirectMsg(res, `/m/launches/${ln.id}`, 'اختار النهار والساعة', true);
  const kind = b.kind === 'ads' ? 'ads' : 'influencer';
  q.run('INSERT INTO big_launches(marketer_id, launch_id, product_id, kind, go_at, expected_orders, note) VALUES (?,?,?,?,?,?,?)', req.user.id, ln.id, ln.product_id, kind, go, exp, String(b.note || '').slice(0, 300) || null);
  const p = q.get('SELECT name, owner_id, owner_type FROM products WHERE id = ?', ln.product_id);
  const L = require('../logic'), msg = `${req.user.name} · ${p.name} · ${go} · ${exp} طلب متوقع${b.note ? ' · ' + String(b.note).slice(0, 120) : ''}`;
  L.notifyRole('admin', kind === 'influencer' ? 'إطلاق مع مؤثرة جاي' : 'إعلان كبير جاي', msg, '/admin');
  L.notifyRole('agent', 'طلبات كثيرة جاية', `${go} · ${exp} طلب متوقع`, '/agent');
  if (p.owner_type === 'factory') L.notify(p.owner_id, 'طلبات كثيرة جاية على موديل ديالك', `${p.name} · ${go} · ${exp} طلب متوقع. وجّد المخزون.`, '/f/products');
  redirectMsg(res, `/m/launches/${ln.id}`, 'خبّرنا الإدارة والتأكيد والمصنع');
});

r.post('/launches/:id/publish', (req, res) => {
  try { LN.publish(req.user.id, req.params.id); redirectMsg(res, `/m/launches/${req.params.id}`, 'الصفحة منشورة الآن'); }
  catch (e) { redirectMsg(res, `/m/launches/${req.params.id}`, e.message, true); }
});

// ═════════════ الإعدادات (مرة واحدة) ═════════════
r.get('/setup', (req, res) => {
  const u = req.user.id;
  const px = q.get('SELECT COUNT(*) c FROM pixels WHERE marketer_id = ? AND active = 1', u).c;
  const dm = q.get('SELECT COUNT(*) c FROM domains WHERE marketer_id = ? AND verified = 1', u).c;
  const acc = q.all('SELECT platform, account_id FROM ad_accounts WHERE marketer_id = ?', u);
  const tok = q.get('SELECT COUNT(*) c FROM mcp_tokens WHERE user_id = ? AND revoked_at IS NULL', u).c;
  const wa = q.get('SELECT wa_hourly FROM users WHERE id = ?', u);
  const st = q.get('SELECT COUNT(*) c FROM stores WHERE marketer_id = ?', u).c;
  const item = (done, title, desc, href, btn, opt) => `<a class="setup-i${done ? ' done' : ''}" href="${href}"><span class="tick">${done ? '✓' : ''}</span>
    <div><b>${title}${opt ? ' <small class="muted">(اختياري)</small>' : ''}</b><small>${desc}</small></div><span class="btn ghost sm">${btn}</span></a>`;
  res.send(layout(req, 'الإعدادات', `
  <div class="card"><h3>إعداد مرة واحدة</h3><p class="muted">بعد هذه الخطوات، كل إطلاق يأخذ الرابط والبيكسلات والحساب الإعلاني تلقائياً.</p>
  <div class="setup">
    ${item(px > 0, 'البيكسلات', px ? `${px} بيكسل يعمل على كل صفحاتك` : 'Meta و TikTok و Snapchat و Google', '/m/pixels', px ? 'تعديل' : 'إضافة')}
    ${item(dm > 0, 'الرابط (الدومين)', dm ? `${dm} دومين جاهز` : 'دومين فرعي مجاني أو دومينك الخاص', '/m/domains', dm ? 'تعديل' : 'إضافة')}
    ${item(acc.some(a => a.platform === 'meta' && a.account_id), 'حساب الإعلانات', 'ربط Meta لتحضير الإعلانات متوقفة', '/m/ads', acc.length ? 'تعديل' : 'ربط', true)}
    ${item(st > 0, 'ربط متجرك', 'إذا كنت تبيع أيضاً من متجر خاص بك', '/m/stores', st ? 'تعديل' : 'ربط', true)}
    ${item(!!(wa && wa.wa_hourly), 'ملخص واتساب', 'ملخص كل ساعة للطلبيات والإعلانات', '/m/claude#wa', 'ضبط', true)}
    ${item(tok > 0, 'Claude خارج المنصة', 'لمن يريد العمل من تطبيق Claude ديالو. Claude داخل المنصة لا يحتاج أي ربط.', '/m/claude', tok ? 'تعديل' : 'ربط', true)}
  </div></div>`));
});

module.exports = r;
