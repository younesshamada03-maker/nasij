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
  if (!p) return redirectMsg(res, '/m/catalog', 'هاد الموديل ما متاحش', true);
  const refs = LN.refImages(p.id);
  const media = AI.mediaEnabled();
  const lib = LN.libraryMedia(p.id);
  const qt = LN.quote(6, 1);
  const free = qt.billing !== 'marketer';
  const cost = p.owner_type === 'factory' ? p.wholesale_price : p.service_fee;
  const fee = Number(setting('default_delivery_fee')) || Math.round((q.get("SELECT AVG(delivery_fee) f FROM cities WHERE active = 1 AND delivery_fee > 0 AND market = 'MA'") || {}).f || 35);
  const price = p.suggested_price || Math.round((cost + fee) * 1.6);
  const ai = media && refs.length;
  const can = ai || lib.length;
  const types = Object.entries(LN.VIDEO_TYPES);
  res.send(layout(req, 'طلق الموديل', `
  <form method="post" action="/m/launch/${p.id}" class="lf" data-once data-profit data-cost="${h(cost)}" data-fee="${h(fee)}">
    ${csrfInput(req)}<input type="hidden" name="idem" value="${require('node:crypto').randomBytes(12).toString('hex')}">
    <input type="hidden" name="media_source" value="${ai ? 'ai' : 'library'}"><input type="hidden" name="photos" value="6">
    <input type="hidden" name="lang" value="darija"><input type="hidden" name="auto_publish" value="1">
    <div class="lf-head">${V.productCover(p)}<div><h2>${h(p.name)}</h2><small class="muted">ثمن الجملة: ${money(cost)}</small></div></div>
    <div class="card lf-body">
      <label>سمية المتجر<input name="store_name" required maxlength="40" placeholder="مثلا: دار سارة" autocomplete="off"></label>
      <label>ثمن البيع (${cur()})<input type="number" name="price" min="1" step="1" required value="${h(price)}" inputmode="numeric" data-price></label>
      <p class="lf-profit" data-profit-out>الربح ديالك فكل قطعة توصلات: <b>${money(price - cost - fee)}</b></p>
      <small class="muted">ثمن البيع ناقص ثمن الجملة (${h(cost)}) وناقص التوصيل (${h(fee)}).</small>
      <fieldset class="lf-type"><legend>شنو بغيتي يتصاوب</legend>
        <label class="lf-opt"><input type="radio" name="videos" value="1" checked data-wantvid><b>تصاور + فيديو</b><small>3 تصاور للإعلانات، 3 للصفحة، وفيديو إعلان</small></label>
        <label class="lf-opt"><input type="radio" name="videos" value="0"><b>تصاور بلا فيديو</b><small>3 تصاور للإعلانات و3 للصفحة</small></label>
      </fieldset>
      <fieldset class="lf-type" data-vidtype><legend>نوع الفيديو</legend>
        ${types.map(([k, t], i) => `<label class="lf-opt"><input type="radio" name="video_type" value="${k}" ${i ? '' : 'checked'}><b>${h(t.label)}</b><small>${h(t.hint)}</small></label>`).join('')}
      </fieldset>
      <fieldset class="lf-type"><legend>✦ الستيل ديال صفحة البيع</legend>
        ${Object.entries(LP.LAYOUTS).map(([k, v], i) => `<label class="lf-opt"><input type="radio" name="layout" value="${k}" ${i ? '' : 'checked'}><b>${h(v.name)}</b><small>${h(v.desc)}</small></label>`).join('')}
      </fieldset>
      <fieldset class="lf-type lf-acc"><legend>🎨 اللون ديال الصفحة</legend>
        <div class="acc-pick"><label class="acc-sw acc-none"><input type="radio" name="accent" value="" checked><span>تلقائي</span></label>${LP.ACCENTS.map(x => `<label class="acc-sw"><input type="radio" name="accent" value="${x}"><span style="background:${x}"></span></label>`).join('')}<label class="acc-sw acc-own" title="لون من اختيارك"><input type="radio" name="accent" value="#c2405d" id="accOwnL"><input type="color" value="#c2405d" aria-label="لون من اختيارك" oninput="var r=document.getElementById('accOwnL');r.value=this.value;r.checked=true"></label></div>
      </fieldset>
    </div>
    <div class="card lf-what"><b>شنو غادي يتصاوب</b>
      <ol><li>${ai ? '3 تصاور ديال الإعلانات كيبانو حقيقيين، ومن بعد 3 تصاور ديال صفحة البيع' : 'التصاور ديال الموديل من المكتبة'}</li><li>صفحة البيع بالدارجة</li><li>${ai ? 'فيديو إعلان عمودي (إلا ختاريتيه) ونص الإعلان' : 'نص الإعلان'}</li><li>النشر مع البيكسل ديالك</li></ol>
      ${ai ? '' : `<p class="hint">${media ? 'هاد الموديل ما عندو حتى تصويرة مرجعية، غادي نخدمو بتصاور المكتبة.' : 'التصاور الجداد ما خدامينش دابا. غادي نخدمو بتصاور المكتبة.'}</p>`}
    </div>
    ${req.query.err ? `<div class="lf-err" role="alert" id="lf-err">${h(require('../ui').sellerSafe(req, req.query.err))}</div>` : ''}
    <div class="lf-bar">${ai && !free ? `<div><small>التكلفة</small><b>${qt.total} ${cur()}</b></div>` : '<div></div>'}
      <button class="btn lg" data-ai ${can ? '' : 'disabled'}>طلق الموديل</button></div>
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
  <div class="actions"><a class="btn" href="/m/catalog">طلق موديل جديد</a></div>
  ${ls.length ? `<div class="lgrid">${ls.map(s => `<a class="lcard" href="/m/launches/${s.id}">
    <div class="lcov">${s.media[0] ? (s.media[0].kind === 'image' ? `<img src="${h(s.media[0].src)}" alt="" loading="lazy">` : `<video src="${h(s.media[0].src)}" muted playsinline preload="metadata"></video>`) : '<span class="gen">قيد التوليد…</span>'}${badge(LN.STATUS, s.status)}</div>
    <div class="lbody"><b>${h(s.store_name)}</b><small class="muted">${h(s.model.name)}</small>
      ${progress(s)}
      <div class="lnums"><span><b>${s.lp ? s.lp.views : 0}</b> زيارة</span><span><b>${s.lp ? s.lp.orders : 0}</b> طلبية</span><span><b>${s.lp && s.lp.views ? (Math.round(1000 * s.lp.orders / s.lp.views) / 10) + '%' : '—'}</b> تحويل</span></div>
    </div></a>`).join('')}</div>` : '<div class="card empty">ما زال ما طلقتي حتى موديل. ختار موديل من <a href="/m/catalog">الموديلات</a> وضغط «طلق».</div>'}`));
});

r.get('/launches/:id', (req, res) => {
  const ln = q.get('SELECT * FROM launches WHERE id = ? AND marketer_id = ?', req.params.id, req.user.id);
  if (!ln) return res.status(404).send(layout(req, 'غير موجود', '<div class="card empty">الإطلاق غير موجود.</div>'));
  const s = LN.summary(ln, req);
  const camp = s.ad && s.ad.id;
  const run = ln.engine_run_id && require('../engine').get(ln.engine_run_id);
  if (run) return res.send(layout(req, s.store_name, `<div class="aiw">
  ${require('../liveview').panel(req, ln)}
  ${run.status === 'done' ? `<div class="card"><div class="lnums big"><span><b>${s.lp ? s.lp.views : 0}</b> زيارة</span><span><b>${s.lp ? s.lp.orders : 0}</b> طلبية</span></div>
    ${s.lp && s.status === 'published' ? `<div class="actions"><a class="btn ghost sm" href="/m/lp/${s.lp.id}">بدّل النص والثمن</a></div>` : ''}</div>` : ''}</div>`));
  res.send(layout(req, s.store_name, `
  <div class="card">
    <div class="card-h"><h3>${h(s.model.name)} ${badge(LN.STATUS, s.status)}</h3>
      <div class="actions">${s.lp ? `<a class="btn ghost sm" href="/m/lp/${s.lp.id}/preview" target="_blank">معاينة</a><a class="btn ghost sm" href="/m/lp/${s.lp.id}">تعديل النص والثمن</a>` : ''}
        ${s.status === 'ready' ? `<form method="post" action="/m/launches/${s.id}/publish">${csrfInput(req)}<button class="btn sm">نشر الصفحة</button></form>` : ''}</div></div>
    ${run ? '' : progress(s)}
    ${s.lp ? `<p class="muted">جودة الصفحة: <b>${s.lp.quality}/100</b> ${s.lp.quality >= (Number(setting('lp_min_score')) || 70) ? '· جاهزة للنشر' : `· خاصها ${Number(setting('lp_min_score')) || 70} باش تنشر، <a href="/m/lp/${s.lp.id}">كمّل الناقص</a>`}</p>` : ''}
    ${s.note ? `<div class="hint">${h(require("../ui").sellerSafe(req, s.note))}</div>` : ''}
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
`));
});
r.get('/launches/:id/live.json', (req, res) => {
  const ln = q.get('SELECT * FROM launches WHERE id = ? AND marketer_id = ?', req.params.id, req.user.id);
  if (!ln) return res.status(404).json({ error: 'ما كاينش' });
  res.set('Cache-Control', 'no-store').json(require('../liveview').liveData(req, ln));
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
  try { LN.publish(req.user.id, req.params.id); redirectMsg(res, `/m/launches/${req.params.id}`, 'الصفحة تنشرات'); }
  catch (e) { redirectMsg(res, `/m/launches/${req.params.id}`, e.message, true); }
});

// ═════════════ الإعدادات (مرة واحدة) ═════════════
r.get('/setup', (req, res) => {
  const u = req.user.id;
  const px = q.get('SELECT COUNT(*) c FROM pixels WHERE marketer_id = ? AND active = 1', u).c;
  const dm = q.get('SELECT COUNT(*) c FROM domains WHERE marketer_id = ? AND verified = 1', u).c;
  const item = (done, title, desc, href, btn, opt) => `<a class="setup-i${done ? ' done' : ''}" href="${href}"><span class="tick">${done ? '✓' : ''}</span>
    <div><b>${title}${opt ? ' <small class="muted">(اختياري)</small>' : ''}</b><small>${desc}</small></div><span class="btn ghost sm">${btn}</span></a>`;
  res.send(layout(req, 'الإعدادات', `
  <div class="card"><h3>إعداد مرة واحدة</h3><p class="muted">بعد هذه الخطوات، كل إطلاق يأخذ الرابط والبيكسلات والحساب الإعلاني تلقائياً.</p>
  <div class="setup">
    ${item(px > 0, 'البيكسلات', px ? `${px} بيكسل خدام فكاع الصفحات ديالك` : 'Meta و TikTok و Snapchat و Google', '/m/pixels', px ? 'تعديل' : 'إضافة')}
    ${item(dm > 0, 'الرابط (الدومين)', dm ? `${dm} دومين واجد` : 'دومين فرعي مجاني أو دومينك الخاص', '/m/domains', dm ? 'تعديل' : 'إضافة')}
    ${item(!!req.user.rib, 'الحساب البنكي (RIB)', req.user.rib ? 'مسجل، الخلاص كيوصلك ليه' : 'باش توصلك الفلوس ديال الطلبيات', '/profile', req.user.rib ? 'بدّل' : 'زيد')}
  </div></div>`));
});

module.exports = r;
