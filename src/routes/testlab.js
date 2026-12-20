'use strict';
// اختبار 20$: القفل الأخضر قبل الإطلاق، الإطلاق (Meta متوقفة أو يدوي فـ TikTok وSnapchat)، وقرار أوقف أو وسّع
const express = require('express');
const { q, setting, audit } = require('../db');
const { h, layout, money, date, table, stat, csrfInput, redirectMsg } = require('../ui');
const L = require('../logic');
const MK = require('../markets');
const LPC = require('../lpcontent');
const S = require('../storage');

const r = express.Router();
const PF = { meta: 'Meta (فيسبوك وإنستغرام)', tiktok: 'TikTok', snapchat: 'Snapchat' };
const USD_MAD = () => Number(setting('usd_mad')) || 10;
// كلمات كتسبب رفض الإعلان أو إيقاف الحساب (ادعاءات طبية، نتائج مضمونة، قبل/بعد…)
const RISKY = ['مضمون 100', 'نتيجة مضمونة', 'علاج', 'يعالج', 'شفاء', 'دواء', 'تنحيف', 'نحافة', 'خسارة الوزن', 'قبل وبعد', 'قبل و بعد', 'أرخص ثمن في', 'الأفضل في العالم', 'مجاني 100', 'ربح سريع', 'guaranteed', 'cure', 'weight loss', 'before and after', 'before/after'];

function lpFor(req) { return q.get('SELECT l.*, p.name pname, p.market, p.wholesale_price, p.owner_type, p.service_fee, p.fulfillment FROM landing_pages l JOIN products p ON p.id = l.product_id WHERE l.id = ? AND l.marketer_id = ?', req.params.id, req.user.id); }
function economics(lp, uid) {
  const rep = L.accountReport(uid, 60), c = rep.rates.conf / 100, d = rep.rates.deliv / 100;
  const fee = q.get('SELECT MIN(delivery_fee) f FROM cities WHERE active = 1 AND market = ? AND delivery_fee > 0', lp.market).f || 0;
  const cost = lp.owner_type === 'factory' ? lp.wholesale_price : lp.service_fee;
  const margin = Number(lp.price) - Number(cost) - fee;
  const fx = MK.get(lp.market).fx_to_mad;
  return { margin, maxCpa: Math.max(0, Math.round(margin * c * d * 10) / 10), maxCpaMad: Math.round(margin * c * d * fx), conf: rep.rates.conf, deliv: rep.rates.deliv, fee };
}
function checks(lp, uid, platforms) {
  const content = JSON.parse(lp.content_json || '{}'), media = JSON.parse(lp.media_json || '[]');
  const sc = LPC.scoreLp(lp);
  const stock = q.get('SELECT COALESCE(SUM(stock),0) s FROM variants WHERE product_id = ?', lp.product_id).s;
  const text = JSON.stringify(content).toLowerCase();
  const risky = RISKY.filter(w => text.includes(w.toLowerCase()));
  const px = Object.fromEntries(Object.keys(PF).map(p => [p, q.get('SELECT * FROM pixels WHERE marketer_id = ? AND platform = ? AND active = 1', uid, p)]));
  const imgs = media.filter(m => (m.t || m.type) === 'image').length, vids = media.filter(m => (m.t || m.type) === 'video').length;
  const list = [
    { ok: lp.status === 'published', t: 'الصفحة منشورة', fix: `/m/lp/${lp.id}` },
    { ok: sc.ok, t: `جودة الصفحة ${sc.score}/100 (الحد ${sc.min})`, fix: `/m/lp/${lp.id}` },
    lp.fulfillment === 'dropship' ? { ok: true, t: 'المخزون عند المورّد (دروبشيبينغ)' } : { ok: stock >= 20, t: `المخزون ${stock} قطعة (20 على الأقل للاختبار)` },
    { ok: imgs >= 3 && vids >= 1, t: `المواد الإعلانية: ${imgs} صور و${vids} فيديو (3 صور وفيديو على الأقل)`, fix: `/m/lp/${lp.id}` },
    { ok: !risky.length, t: risky.length ? `كلمات كتسبب رفض الإعلان: ${risky.join('، ')}` : 'النص بلا كلمات خطيرة على الحساب', fix: `/m/lp/${lp.id}` },
    ...platforms.map(p => ({ ok: !!px[p], t: `بيكسل ${PF[p]}`, fix: '/m/pixels' })),
    { ok: platforms.length > 0, t: platforms.length ? `المنصات: ${platforms.map(p => PF[p]).join('، ')}` : 'اختار منصة وحدة على الأقل' },
  ];
  return { list, green: list.every(x => x.ok), px };
}

r.get('/', (req, res) => {
  const tests = q.all('SELECT t.*, l.slug, l.title, p.name pname FROM launch_tests t JOIN landing_pages l ON l.id = t.lp_id JOIN products p ON p.id = l.product_id WHERE t.marketer_id = ? ORDER BY t.id DESC', req.user.id);
  const pages = q.all("SELECT l.id, l.title, p.name pname FROM landing_pages l JOIN products p ON p.id = l.product_id WHERE l.marketer_id = ? AND l.status = 'published' ORDER BY l.id DESC", req.user.id);
  res.send(layout(req, 'اختبارات 20$', `
  <div class="card hint">كل موديل كيتجرب بـ 20$ فكل منصة. قبل الإطلاق كتشعل القفل الأخضر (الصفحة، البيكسل، المخزون، الفيديو، النص)، ومن بعد كنعطيوك القرار: أوقف ولا وسّع.</div>
  <div class="card"><h3>جرّب صفحة</h3>${pages.length ? `<div class="list">${pages.map(l => `<a class="notif" href="/m/test/${l.id}"><b>${h(l.pname)}</b><span>${h(l.title || '')}</span></a>`).join('')}</div>` : '<p class="muted">انشر صفحة أولاً من «المنتجات».</p>'}</div>
  <div class="card"><h3>الاختبارات</h3>${table(['الموديل', 'المنصات', 'الحالة', 'القرار', ''], tests.map(t => [h(t.pname), JSON.parse(t.platforms).map(p => PF[p] || p).join('، '), t.status === 'running' ? '<span class="badge b-blue">خدام</span>' : t.status === 'done' ? '<span class="badge b-green">سالا</span>' : '<span class="badge b-gray">جاهز</span>', h(t.decision || '—'), `<a href="/m/test/${t.lp_id}">فتح</a>`]), 'ما كاين حتى اختبار باقي.')}</div>`));
});

r.get('/:id', (req, res) => {
  const lp = lpFor(req); if (!lp) return res.status(404).end();
  const t = q.get('SELECT * FROM launch_tests WHERE lp_id = ? ORDER BY id DESC LIMIT 1', lp.id);
  const platforms = t ? JSON.parse(t.platforms) : String(req.query.pf || 'meta,tiktok,snapchat').split(',').filter(p => PF[p]);
  const C = checks(lp, req.user.id, platforms), E = economics(lp, req.user.id), sym = MK.symbol(lp.market, 'ar');
  const base = S.publicBase(req), link = `${base}/p/${lp.slug}`;
  const ADS = require('../ads'), metaOk = !!ADS.metaReady(req.user.id);
  // النتائج: المصروف المسجل من نهار بداية الاختبار، والطلبيات ديال الصفحة
  const since = t && t.started_at ? t.started_at.slice(0, 10) : null;
  const spend = since ? q.get('SELECT COALESCE(SUM(amount),0) s FROM ad_spend WHERE marketer_id = ? AND day >= ?', req.user.id, since).s : 0;
  const orders = since ? q.get("SELECT COUNT(*) c, SUM(status IN ('confirmed','packed','shipped','delivered')) cf FROM orders WHERE lp_id = ? AND created_at >= ?", lp.id, t.started_at).c : 0;
  const budgetMad = (t ? t.budget_usd : 20) * USD_MAD() * Math.max(1, platforms.length);
  const cpa = orders ? Math.round(spend / orders) : null;
  let verdict = '';
  if (t && t.status === 'running') {
    if (spend >= budgetMad * 0.5 && !orders) verdict = ['أوقف', `صرفتي ${Math.round(spend)} درهم وما جات حتى طلبية: وقّف الإعلان وبدّل الفيديو ولا الموديل.`, 'red'];
    else if (cpa !== null && cpa <= E.maxCpaMad * 0.7 && orders >= 3) verdict = ['وسّع', `ثمن الطلب ${cpa} درهم، تحت الحد ديالك ${E.maxCpaMad}: زيد الميزانية 20% كل يوم وخلي نفس الفيديو.`, 'green'];
    else if (cpa !== null && cpa > E.maxCpaMad) verdict = ['أوقف', `ثمن الطلب ${cpa} درهم فوق الحد ديالك ${E.maxCpaMad}: كتخسر فكل طلبية.`, 'red'];
    else verdict = ['كمّل', spend < budgetMad ? `باقي ما سالاتش الميزانية (${Math.round(spend)} من ${Math.round(budgetMad)} درهم). سجّل المصروف كل يوم فـ «حسابي».` : 'النتيجة قريبة من الحد: جرّب فيديو آخر بنفس الصفحة قبل ما تقرر.', 'amber'];
  }
  const utm = p => `${link}?utm_source=${p}&utm_medium=paid&utm_campaign=test-${lp.id}`;
  res.send(layout(req, `اختبار 20$ · ${lp.pname}`, `
  <div class="card"><h3>${C.green ? '🟢 القفل الأخضر: جاهز للإطلاق' : '🔒 القفل: كمّل هاد النقط قبل الإطلاق'}</h3>
  <ul class="checks">${C.list.map(x => `<li class="${x.ok ? 'ok' : 'no'}"><span>${x.ok ? '✓' : '✕'}</span> ${h(x.t)}${!x.ok && x.fix ? ` <a href="${x.fix}">صلّح</a>` : ''}</li>`).join('')}</ul>
  ${t ? '' : `<form method="get" class="row-btns">${Object.entries(PF).map(([k, l]) => `<label class="check"><input type="checkbox" name="pf" value="${k}"${platforms.includes(k) ? ' checked' : ''} onchange="this.form.pf.value=[...this.form.querySelectorAll('[name=pf]:checked')].map(x=>x.value).join(',')"> ${l}</label>`).join('')}<button class="btn sm ghost">تحديث</button></form>`}</div>
  <div class="stats">${stat('الربح فالطلبية المسلّمة', `${Math.round(E.margin)} ${h(sym)}`)}${stat('أقصى ثمن إعلان لكل طلب', `${E.maxCpaMad} درهم`, `بنسبة تأكيد ${E.conf}% وتسليم ${E.deliv}%`, 'brand')}${stat('الميزانية', `${(t ? t.budget_usd : 20)}$ × ${platforms.length}`, `≈ ${Math.round(budgetMad)} درهم`)}</div>
  ${!t ? `<form method="post" action="/m/test/${lp.id}/start" class="card">${csrfInput(req)}<input type="hidden" name="platforms" value="${h(platforms.join(','))}">
    <p>ملي تضغط: ${platforms.includes('meta') ? (metaOk ? 'كنصاوبو حملة Meta بـ 20$ فاليوم <b>متوقفة</b>، وكتشعلها أنت من Ads Manager. ' : 'Meta: الحساب ماشي مربوط، فغادي تطلقها بيدك بالمعلومات اللي تحت. ') : ''}TikTok وSnapchat كتطلقهم بيدك بالرابط والقواعد اللي تحت. ما كيتصرف حتى درهم من هنا.</p>
    <button class="btn"${C.green ? '' : ' disabled'}>أطلق اختبار 20$</button></form>` : ''}
  ${t && t.status === 'running' && verdict ? `<div class="card"><h3>القرار: <span class="badge b-${verdict[2]}">${verdict[0]}</span></h3><p>${h(verdict[1])}</p>
    <div class="kv"><div><small>المصروف المسجّل</small><b>${Math.round(spend)} درهم</b></div><div><small>الطلبات</small><b>${orders}</b></div><div><small>ثمن الطلب</small><b>${cpa === null ? '—' : cpa + ' درهم'}</b></div></div>
    <form method="post" action="/m/test/${lp.id}/decide" class="row-btns">${csrfInput(req)}<button class="btn sm" name="d" value="وسّع">وسّعت</button><button class="btn sm ghost" name="d" value="أوقف">وقّفت</button><button class="btn sm ghost" name="d" value="بدّلت الفيديو">بدّلت الفيديو</button></form>
    <p class="muted">سجّل المصروف ديال كل يوم فـ <a href="/m/account">حسابي</a> باش يتحسب القرار صحيح.</p></div>` : ''}
  <div class="card"><h3>معلومات الإطلاق اليدوي</h3>
    ${platforms.map(p => `<p><b>${PF[p]}</b></p><div class="copyrow"><input readonly dir="ltr" value="${h(utm(p))}"></div>`).join('')}
    <h4>القواعد اللي تحطها فالمنصة</h4><ul>
      <li>الميزانية: 20$ فاليوم، حملة مبيعات (Purchase) على البيكسل ديال المنصة.</li>
      <li>أوقف الإعلان أوتوماتيكياً إلا صرف ${Math.round(E.maxCpaMad / USD_MAD() * 1.5 * 10) / 10}$ بلا حتى طلبية.</li>
      <li>أوقفو إلا ثمن الطلب فات ${Math.round(E.maxCpaMad / USD_MAD() * 10) / 10}$ (${E.maxCpaMad} درهم).</li>
      <li>إلا ثمن الطلب تحت ${Math.round(E.maxCpaMad * 0.7 / USD_MAD() * 10) / 10}$ مع 3 طلبات أو أكثر: زيد الميزانية 20% فاليوم.</li></ul>
    <p class="muted">فـ Meta: Ads Manager ← القواعد (Rules). فـ TikTok: Automated rules. فـ Snapchat: Rules. الأثمنة بالدولار بسعر ${USD_MAD()} درهم.</p></div>`));
});
r.post('/:id/start', async (req, res) => {
  const lp = lpFor(req); if (!lp) return res.status(404).end();
  if (q.get("SELECT id FROM launch_tests WHERE lp_id = ? AND status IN ('ready','running')", lp.id)) return redirectMsg(res, `/m/test/${lp.id}`, 'الاختبار ديال هاد الصفحة خدام من قبل');
  const platforms = String(req.body.platforms || '').split(',').filter(p => PF[p]);
  const C = checks(lp, req.user.id, platforms);
  if (!C.green) return redirectMsg(res, `/m/test/${lp.id}`, 'القفل باقي ما خضرش: كمّل النقط الحمر', true);
  const id = Number(q.run("INSERT INTO launch_tests(marketer_id, lp_id, platforms, budget_usd, status, started_at) VALUES (?,?,?,?, 'running', datetime('now'))", req.user.id, lp.id, JSON.stringify(platforms), 20).lastInsertRowid);
  let note = '';
  if (platforms.includes('meta')) {
    const ADS = require('../ads');
    if (ADS.metaReady(req.user.id)) {
      try {
        const media = JSON.parse(lp.media_json || '[]').slice(0, 5);
        const cid = Number(q.run('INSERT INTO ad_campaigns(marketer_id, lp_id, platform, name, daily_budget, primary_text, headline, asset_ids) VALUES (?,?,?,?,?,?,?,?)', req.user.id, lp.id, 'meta', `اختبار 20$ · ${lp.pname}`, 20, '', lp.title || lp.pname, JSON.stringify(media)).lastInsertRowid);
        await ADS.createPausedMeta(cid, S.publicBase(req));
        note = 'حملة Meta تصاوبات متوقفة: شعلها من Ads Manager.';
      } catch (e) { note = 'Meta: ' + String(e.message).slice(0, 200); }
    }
  }
  q.run('UPDATE launch_tests SET note = ? WHERE id = ?', note || null, id);
  audit(req.user.id, 'test_started', { lp: lp.id, platforms });
  redirectMsg(res, `/m/test/${lp.id}`, note || 'الاختبار بدا. طلق الإعلانات بالرابط والقواعد، وسجّل المصروف كل يوم.');
});
r.post('/:id/decide', (req, res) => {
  const lp = lpFor(req); if (!lp) return res.status(404).end();
  const d = ['وسّع', 'أوقف', 'بدّلت الفيديو'].includes(req.body.d) ? req.body.d : null;
  if (!d) return res.redirect(`/m/test/${lp.id}`);
  q.run("UPDATE launch_tests SET decision = ?, decided_at = datetime('now'), status = ? WHERE lp_id = ? AND status = 'running'", d, d === 'بدّلت الفيديو' ? 'running' : 'done', lp.id);
  redirectMsg(res, `/m/test/${lp.id}`, 'تسجل القرار');
});

module.exports = r;
