'use strict';
const express = require('express');
const multer = require('multer');
const XLSX = require('xlsx');
const { q, setting, num } = require('../db');
const { requireRole } = require('../auth');
const { h, layout, money, date, table, stat, csrfInput, redirectMsg, statusBadge, badge, PRODUCT_STATUS } = require('../ui');
const L = require('../logic');
const V = require('../views');
const { saveProduct, saveVariants } = require('./common');

const r = express.Router();
r.use(requireRole('marketer'));
const memUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });

const PLATFORMS = { shopify: 'Shopify', youcan: 'YouCan', woocommerce: 'WooCommerce', xpage: 'Xpage', webhook: 'Webhook عام' };

r.get('/', (req, res) => {
  const id = req.user.id;
  const c = q.get(`SELECT COUNT(*) total,
    SUM(status IN ('new','no_answer','postponed')) pending, SUM(status IN ('confirmed','packed')) confirmed, SUM(status='shipped') shipped,
    SUM(status='delivered') delivered, SUM(status='returned') returned, SUM(status='cancelled') cancelled,
    SUM(status IN ('out_of_stock','needs_mapping')) blocked FROM orders WHERE marketer_id = ?`, id);
  const doneTotal = (c.delivered || 0) + (c.returned || 0);
  const recent = q.all('SELECT * FROM orders WHERE marketer_id = ? ORDER BY id DESC LIMIT 8', id);
  const I = require('../i18n'); const X = (a, d, e) => I.x(req, a, d, e);
  const picks = q.all(`SELECT p.id, p.name, p.wholesale_price, (SELECT id FROM creatives c WHERE c.product_id = p.id AND c.kind = 'image' ORDER BY id LIMIT 1) img
    FROM products p WHERE p.status = 'active' ORDER BY p.id DESC LIMIT 8`);
  const CS = require('../storage').creativeSrc;
  res.send(layout(req, 'الرئيسية', `
  <div class="card lhero"><div class="lh-t"><span class="lh-b">✨ ${X('بنقرة واحدة', 'بكليكة وحدة', 'One click')}</span>
    <h2>${X('أطلق منتجاً الآن', 'طلق منتوج دابا', 'Launch a product now')}</h2>
    <p>${X('اختر منتجاً: نجهّز لك الصور والفيديو وصفحة الهبوط بنموذج الطلب، والتأكيد والتوصيل علينا.', 'ختار منتوج: كنوجدو ليك التصاور والفيديو واللاندينغ بيج بفورم الطلب، والتأكيد والتوصيل علينا.', 'Pick a product: we prepare photos, video and a landing page with an order form. Confirmation and delivery are on us.')}</p></div>
    ${picks.length ? `<div class="hb-prods">${picks.map(p => `<a class="hb-prod" href="/m/launch/${p.id}">${p.img ? `<img src="${CS(p.img)}" alt="" loading="lazy">` : '<span>🛍️</span>'}<b>${h(p.name)}</b><small>${money(p.wholesale_price)} · ${X('أطلق', 'طلق', 'Launch')} ✨</small></a>`).join('')}</div>` : ''}
    <div class="actions"><a class="btn" href="/m/catalog">${X('كل المنتجات', 'كاع المنتوجات', 'All products')}</a><a class="btn ghost" href="/m/assistant">${X('اكتب لـ Claude', 'كتب لـ Claude', 'Ask Claude')}</a></div></div>
  <div class="stats">
    ${stat('الرصيد', money(L.balance(id)), `<a href="/wallet">السحب</a>`, 'brand')}
    ${stat('أرباح متوقعة', money(L.pendingEarnings(id, 'marketer')), 'طلبيات قيد التوصيل')}
    ${stat('طلبيات اليوم', q.get("SELECT COUNT(*) c FROM orders WHERE marketer_id = ? AND date(created_at) = date('now')", id).c)}
    ${stat('نسبة التسليم', doneTotal ? Math.round(100 * c.delivered / doneTotal) + '%' : '—', `${c.delivered || 0} مسلمة · ${c.returned || 0} مرتجعة`)}
  </div>
  <div class="stats small">
    ${stat('في انتظار التأكيد', c.pending || 0)}${stat('مؤكدة', c.confirmed || 0)}${stat('قيد التوصيل', c.shipped || 0)}${stat('ملغاة', c.cancelled || 0)}
    ${c.blocked ? stat('تحتاج تدخلك', c.blocked, '<a href="/m/orders?status=needs_mapping">عرض</a>', 'warn') : ''}
  </div>
  ${!q.get('SELECT id FROM launches WHERE marketer_id = ?', id) ? `<div class="card start"><div><b>ابدأ من هنا</b><p>اختر موديلاً من المنتجات واضغط «أطلق هذا الموديل»: نصنع لك صفحة الهبوط بصوره وفيديوهاته وننشرها، أو نولّد صوراً جديدة خاصة بك عندما يكون التوليد مفعّلاً. أو اكتب لـ Claude وهو يقوم بكل شيء معك.</p></div>
    <div class="actions"><a class="btn" href="/m/catalog">اختر موديلاً</a><a class="btn ghost" href="/m/assistant">اكتب لـ Claude</a></div></div>` : ''}
  <div class="card"><div class="card-h"><h3>آخر الطلبيات</h3><a href="/m/orders">الكل</a></div>${V.ordersTable(recent, '/m/orders')}</div>`));
});

// ───── الكاتالوغ ─────
r.get('/catalog', (req, res) => {
  const cat = req.query.cat || '', s = req.query.s || '', tested = req.query.tested === '1', lab = req.query.tab === 'lab';
  const MK = require('../markets'), mkt = String(req.query.mkt || ''), vert = String(req.query.v || '');
  const LAB = require('../lab');
  const rows = q.all(`SELECT p.*, u.company, (SELECT COALESCE(SUM(stock),0) FROM variants WHERE product_id = p.id) stock
    FROM products p JOIN users u ON u.id = p.owner_id
    WHERE p.status = 'active' AND (p.owner_type = 'factory' OR p.owner_id = ?)
    AND ${lab ? "p.stage IN ('lab','validated','producing')" : "p.stage = 'catalog'"}
    ${cat ? 'AND p.category = ?' : ''} ${s ? 'AND (p.name LIKE ? OR p.code LIKE ?)' : ''} ${tested ? 'AND p.tested = 1' : ''}
    ${mkt ? 'AND p.market = ?' : ''} ${vert ? 'AND p.vertical = ?' : ''}
    ORDER BY p.tested DESC, p.id DESC`, req.user.id, ...(cat ? [cat] : []), ...(s ? [`%${s}%`, `%${s}%`] : []), ...(mkt ? [mkt] : []), ...(vert ? [vert] : []));
  const mkts = q.all("SELECT DISTINCT market FROM products WHERE status = 'active'").map(x => x.market);
  const verts = q.all("SELECT DISTINCT vertical FROM products WHERE status = 'active'").map(x => x.vertical);
  const pm = p => p.market && p.market !== 'MA' ? `${NUM(p.v)} ${h(MK.get(p.market).symbol)}` : money(p.v);
  const NUM = v => new Intl.NumberFormat('ar-MA', { maximumFractionDigits: 2 }).format(Number(v) || 0);
  const cats = q.all("SELECT DISTINCT category FROM products WHERE status = 'active' AND category IS NOT NULL AND category != ''");
  const labCount = q.get("SELECT COUNT(*) c FROM products WHERE status = 'active' AND stage IN ('lab','validated','producing')").c;
  res.send(layout(req, 'المنتجات', `
  <div class="tabs"><a href="/m/catalog" class="${lab ? '' : 'on'}">الكتالوغ</a>${process.env.WINGS === 'all' ? `<a href="/m/catalog?tab=lab" class="${lab ? 'on' : ''}">المختبر · طلب مسبق${labCount ? ` <b>${labCount}</b>` : ''}</a>` : ''}</div>
  ${lab ? `<div class="hint">موديلات جداد طالعين فالترند. كتبيعهم بالطلب المسبق، والتوصيل ${h(require('../db').setting('lab_delivery'))}. الموديل اللي كيوصل للحد كيتخيط عند المعمل ويدخل للكتالوغ.</div>` : ''}
  <form class="filters" method="get">${lab ? '<input type="hidden" name="tab" value="lab">' : ''}<input name="s" value="${h(s)}" placeholder="ابحث باسم أو كود المنتج">
    <select name="cat"><option value="">كل الأصناف</option>${cats.map(c => `<option${c.category === cat ? ' selected' : ''}>${h(c.category)}</option>`).join('')}</select>
    ${mkts.length > 1 ? `<select name="mkt"><option value="">كل الأسواق</option>${mkts.map(m => `<option value="${m}"${m === mkt ? ' selected' : ''}>${h(MK.get(m).name)}</option>`).join('')}</select>` : ''}
    ${verts.length > 1 ? `<select name="v"><option value="">كل الأنواع</option>${verts.map(x => `<option value="${x}"${x === vert ? ' selected' : ''}>${h(MK.VERTICALS[x] || x)}</option>`).join('')}</select>` : ''}
    <label class="check"><input type="checkbox" name="tested" value="1"${tested ? ' checked' : ''}> المجربة فقط</label><button class="btn ghost sm">تصفية</button></form>
  ${rows.length ? `<div class="pgrid">${rows.map(p => `<div class="pcard${p.stock <= 0 ? ' soldout' : ''}"><a class="plink" href="/m/catalog/${p.id}">
    ${V.productCover(p)}
    <div class="pbody"><b>${h(p.name)}</b><small class="muted" dir="ltr">${h(p.code)}</small>
      <div class="prow"><span>الجملة</span><b>${pm({ market: p.market, v: p.owner_type === 'factory' ? p.wholesale_price : p.service_fee })}</b></div>
      ${p.suggested_price ? `<div class="prow"><span>البيع المقترح</span><b>${pm({ market: p.market, v: p.suggested_price })}</b></div>` : ''}
      ${lab ? (() => { const st = LAB.stats(p); return `<div class="lprog"><div class="lbar"><i style="width:${Math.min(100, Math.round(100 * st.confirmed / (st.threshold || 1)))}%"></i></div><small><b>${st.confirmed}/${st.threshold}</b> طلبية · ${st.left} يوم باقي</small></div>`; })() : ''}
      <div class="tags">${p.market && p.market !== 'MA' ? `<span class="badge b-amber">${h(MK.get(p.market).name)}</span>` : ''}${p.fulfillment === 'dropship' ? '<span class="badge b-blue">دروبشيبينغ</span>' : ''}${lab ? '<span class="badge b-blue">طلب مسبق</span>' : ''}${p.tested ? '<span class="badge b-green">مُجرّب</span>' : ''}${p.owner_type === 'marketer_own' ? '<span class="badge b-purple">منتجك الخاص</span>' : ''}${lab ? '' : p.stock <= 0 ? '<span class="badge b-red">نفد</span>' : p.fulfillment === 'dropship' ? '<span class="badge b-gray">متوفر عند المورّد</span>' : `<span class="badge b-gray">${p.stock} قطعة</span>`}</div>
    </div></a>${p.stock > 0 ? `<a class="btn sm plaunch" data-ai href="/m/launch/${p.id}">أطلق هذا الموديل</a>` : ''}</div>`).join('')}</div>` : '<div class="empty card">لا توجد منتجات معروضة حالياً.</div>'}`));
});

// «حسابي»: نسب المسوّق، تكلفة الإعلان اليومية، الربح المحقق والمتوقع
r.get('/account', (req, res) => {
  const days = Math.min(90, Math.max(7, Number(req.query.days) || 30));
  const A = L.accountReport(req.user.id, days), R = A.rates, T = A.totals, P = A.projection;
  const r1 = v => Math.round(v * 10) / 10, sg = v => `<b class="${v >= 0 ? 'pos' : 'neg'}">${money(Math.round(v))}</b>`;
  const today = new Date().toISOString().slice(0, 10);
  res.send(layout(req, 'حسابي', `
  <div class="filters">${[7, 30, 90].map(n => `<a class="btn ${n === days ? '' : 'ghost'} sm" href="/m/account?days=${n}">${n} يوماً</a>`).join('')}</div>
  <div class="stats">${stat('الطلبات الواردة', T.leads, `آخر ${days} يوماً`)}${stat('نسبة التأكيد', R.conf + '%', R.realC ? `من ${R.processed} طلبية لديك` : 'تقديرية حتى تصل 10 طلبيات')}
    ${stat('نسبة التسليم', R.deliv + '%', R.realD ? `من ${R.finished} طلبية انتهت` : 'تقديرية حتى تنتهي 5 طلبيات')}${stat('المصروف على الإعلانات', money(Math.round(T.spend)), T.leads ? `${money(r1(T.spend / T.leads))} لكل طلبية` : '')}</div>
  <div class="stats">${stat('الربح المحقق', money(Math.round(T.real - T.spend)), 'المسلَّم ناقص الإعلانات', 'brand')}${stat('الربح المتوقع', money(Math.round(T.exp - T.spend)), 'مع الطلبيات التي لم تنتهِ، بنسبك')}
    ${stat('الأيام السبعة القادمة (تقدير)', money(Math.round(P.next7)), `${r1(P.avgLeads)} طلبية و${money(Math.round(P.avgSpend))} إعلانات يومياً`)}${stat('أقصى تكلفة لكل طلبية', money(r1(A.breakEven)), 'حتى لا تخسر')}</div>
  <form method="post" action="/m/account/spend" class="card form">${csrfInput(req)}<h3>تكلفة الإعلانات اليومية</h3>
    <p class="muted">أدخل ما صرفته كل يوم ليُحسب ربحك الحقيقي والتوقع. إذا أدخلت اليوم نفسه مرة أخرى يُستبدل المبلغ. يمكنك أيضاً أن تطلب من Claude في المحادثة تسجيله.</p>
    <div class="grid3"><label>اليوم<input type="date" name="day" value="${today}" max="${today}" required></label>
    <label>المنصة<select name="platform">${Object.entries(L.SPEND_PLATFORMS).map(([k, v]) => `<option value="${k}">${h(v)}</option>`).join('')}</select></label>
    <label>المبلغ (${h(setting('currency'))})<input type="number" name="amount" min="0" step="1" inputmode="decimal" required></label></div>
    <button class="btn">سجّل</button></form>
  <div class="card"><h3>يوماً بيوم</h3>${table(['اليوم', 'طلبيات', 'مؤكدة', 'مسلَّمة', 'الإعلانات', 'لكل طلبية', 'الربح المحقق', 'الربح المتوقع'],
    A.days.map(x => [date(x.d + ' 12:00:00', false), x.leads, x.conf, x.deliv, money(Math.round(x.spend)), x.leads ? money(r1(x.spend / x.leads)) : '—', sg(x.real - x.spend), sg(x.exp - x.spend)]), 'لا توجد أيام بعد.')}
    <p class="muted">الربح المتوقع يحسب الطلبيات التي لم تنتهِ بنسبة تأكيد ${R.conf}% وتسليم ${R.deliv}%. وتوقع 30 يوماً: ${money(Math.round(P.next30))}. هذا تقدير وليس وعداً.</p></div>`));
});
r.post('/account/spend', (req, res) => {
  const b = req.body, d = String(b.day || ''), today = new Date().toISOString().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || d > today) return redirectMsg(res, '/m/account', 'اختر يوماً ليس في المستقبل', true);
  const a = Number(b.amount); if (!(a >= 0)) return redirectMsg(res, '/m/account', 'أدخل المبلغ', true);
  L.logAdSpend(req.user.id, d, b.platform, a);
  redirectMsg(res, '/m/account', 'تم التسجيل');
});

// أول دخول: موديل مجرّب مقترح وزر واحد للإطلاق
r.get('/welcome', (req, res) => {
  const p = q.get(`SELECT p.*, (SELECT COALESCE(SUM(stock),0) FROM variants WHERE product_id = p.id) stock,
      (SELECT COUNT(DISTINCT o.id) FROM orders o JOIN order_items i ON i.order_id = o.id WHERE i.product_id = p.id AND o.status = 'delivered') sold
    FROM products p WHERE p.status = 'active' AND p.owner_type = 'factory' AND COALESCE(p.stage,'catalog') = 'catalog'
      AND (SELECT COALESCE(SUM(stock),0) FROM variants WHERE product_id = p.id) > 0
    ORDER BY p.tested DESC, sold DESC, p.id DESC LIMIT 1`);
  const first = h(String(req.user.name || '').split(' ')[0]);
  res.send(layout(req, 'مرحبا', `<div class="card welcome">
    <h2>مرحبا ${first}، الحساب ديالك واجد</h2>
    <ol class="wsteps"><li class="ok">تسجلتي</li><li class="on">طلق صفحة لموديل</li><li>الإعلان كيجيب الطلبيات، والمنصة كتأكد وكتوصّل</li></ol>
    ${p ? `<p>نقترحو عليك تبداي بهاد الموديل${p.tested ? '، حيت تجرّب وباع' : ''}:</p>
    <div class="welcome-p">${V.productCover(p)}<div><h3>${h(p.name)}</h3>${p.tested && p.test_notes ? `<p class="muted">${h(p.test_notes)}</p>` : ''}
      <p>ثمن الجملة: <b>${money(p.wholesale_price)}</b> + التوصيل${p.suggested_price ? ` · ثمن البيع المقترح: <b>${money(p.suggested_price)}</b>` : ''}</p>
      <div class="actions"><a class="btn" data-ai href="/m/launch/${p.id}">أطلق هذا الموديل</a><a class="btn ghost" href="/m/catalog">شوف موديلات أخرى</a></div></div></div>
    ${V.profitCalc(p, p.wholesale_price)}` : '<div class="empty">ما كاين حتى موديل متوفر دابا. <a href="/m/catalog">شوف المنتجات</a></div>'}
  </div>`));
});

r.get('/catalog/:id', (req, res) => {
  const p = q.get("SELECT * FROM products WHERE id = ? AND status = 'active' AND (owner_type = 'factory' OR owner_id = ?)", req.params.id, req.user.id);
  if (!p) return res.status(404).send(layout(req, 'غير موجود', '<div class="empty">المنتج غير متاح.</div>'));
  const vs = q.all('SELECT * FROM variants WHERE product_id = ? ORDER BY color, size', p.id);
  const cost = p.owner_type === 'factory' ? p.wholesale_price : p.service_fee;
  const lab = ['lab', 'validated', 'producing'].includes(p.stage), LAB = require('../lab');
  const stats = q.get(`SELECT COUNT(DISTINCT o.id) n, SUM(o.status='delivered') d, SUM(o.status='returned') rt FROM orders o JOIN order_items i ON i.order_id = o.id WHERE i.product_id = ?`, p.id);
  res.send(layout(req, p.name, `
  <div class="cols">
    <div class="card">
      <div class="phead">${V.productCover(p)}<div><h2>${h(p.name)}</h2><small dir="ltr" class="muted">${h(p.code)}</small>
        ${lab ? (() => { const st = LAB.stats(p); return `<div class="lprog"><div class="lbar"><i style="width:${Math.min(100, Math.round(100 * st.confirmed / (st.threshold || 1)))}%"></i></div><small><b>${st.confirmed}/${st.threshold}</b> طلبية · ${st.left} يوم باقي</small></div>`; })() : ''}
      <div class="tags">${lab ? '<span class="badge b-blue">طلب مسبق</span>' : ''}${p.tested ? '<span class="badge b-green">مُجرّب</span>' : ''}${p.category ? `<span class="badge b-gray">${h(p.category)}</span>` : ''}</div></div></div>
      <div class="actions"><a class="btn" data-ai href="/m/launch/${p.id}">أطلق هذا الموديل</a><a class="btn ghost" href="/m/assistant">اسأل Claude عنه</a></div>
      ${p.description ? `<p>${h(p.description).replace(/\n/g, '<br>')}</p>` : ''}
      ${p.tested && p.test_notes ? `<div class="hint"><b>نتيجة التجربة:</b> ${h(p.test_notes)}</div>` : ''}
      <div class="kv"><div><small>${p.owner_type === 'factory' ? 'ثمن الجملة' : 'رسوم الخدمة عن القطعة'}</small><b>${money(cost)}</b></div>
        ${p.suggested_price ? `<div><small>ثمن البيع المقترح</small><b>${money(p.suggested_price)}</b></div>` : ''}
        <div><small>طلبيات على هذا المنتج</small><b>${stats.n || 0}</b></div>
        ${(stats.d || 0) + (stats.rt || 0) ? `<div><small>نسبة التسليم</small><b>${Math.round(100 * (stats.d || 0) / ((stats.d || 0) + (stats.rt || 0)))}%</b></div>` : ''}</div>
      ${V.profitCalc(p, cost)}
    </div>
    <div class="card">
      <h3>المقاسات والألوان المتوفرة</h3>
      ${table(['المقاس', 'اللون', 'SKU للربط', 'المتوفر'], vs.map(v => [h(v.size || '—'), h(v.color || '—'), `<code dir="ltr" class="copy" data-copy="${h(v.sku)}">${h(v.sku)}</code>`, v.stock <= 0 ? '<span class="badge b-red">نفد، أوقف الإعلان</span>' : v.stock]))}
      <p class="muted">استعمل الـ SKU في متجرك لكل مقاس ولون، لكي تدخل الطلبيات مربوطة تلقائياً. المقاس الذي ينفد يُوقَف تلقائياً.</p>
    </div>
  </div>
  ${V.creativesBlock(req, p.id, { canUpload: p.owner_id === req.user.id, uploadAction: `/products/${p.id}/creatives`, canDelete: p.owner_id === req.user.id })}`));
});

// ───── الطلبيات ─────
r.get('/orders', (req, res) => {
  const { status, s } = req.query;
  const where = ['marketer_id = ?'], args = [req.user.id];
  if (status) { where.push('status = ?'); args.push(status); }
  if (s) { where.push('(ref LIKE ? OR customer_name LIKE ? OR phone LIKE ?)'); args.push(`%${s}%`, `%${s}%`, `%${s}%`); }
  const total = q.get(`SELECT COUNT(*) c FROM orders WHERE ${where.join(' AND ')}`, ...args).c;
  const { limit, offset } = require('../ui').pageArgs(req);
  const rows = q.all(`SELECT * FROM orders WHERE ${where.join(' AND ')} ORDER BY id DESC LIMIT ? OFFSET ?`, ...args, limit, offset);
  res.send(layout(req, 'طلبياتي', `
  <div class="actions"><a class="btn" href="/m/orders/new">طلبية يدوية</a><a class="btn ghost" href="/m/import">استيراد من Excel</a></div>
  ${V.statusFilter(req, '/m/orders')}
  <div class="card">${V.ordersTable(rows, '/m/orders')}${require('../ui').pager(req, total, limit)}</div>`));
});

function itemRowsForm() {
  const prods = q.all(`SELECT v.id, v.sku, v.size, v.color, v.stock, p.name FROM variants v JOIN products p ON p.id = v.product_id
    WHERE p.status = 'active' AND (p.owner_type = 'factory' OR p.owner_id = ?) ORDER BY p.name, v.color, v.size`, arguments[0]);
  return prods;
}
r.get('/orders/new', (req, res) => {
  const vs = itemRowsForm(req.user.id);
  const opts = vs.map(v => `<option value="${v.id}"${v.stock <= 0 ? ' disabled' : ''}>${h(v.name)} · ${h([v.size, v.color].filter(Boolean).join(' / '))} ${v.stock <= 0 ? '(نفد)' : `(${v.stock})`}</option>`).join('');
  res.send(layout(req, 'طلبية يدوية', `<form method="post" action="/m/orders/new" class="card form">${csrfInput(req)}
  <div class="grid2">
    <label>اسم الزبون<input name="customer_name" required></label>
    <label>الهاتف<input name="phone" required dir="ltr" inputmode="tel"></label>
    <label>المدينة<select name="city" required>${V.cityOptions()}</select></label>
    <label>ثمن البيع الإجمالي<input type="number" step="0.01" name="total_price" required></label>
  </div>
  <label>العنوان<textarea name="address" rows="2" required></textarea></label>
  <div class="items" data-items><div class="grid2 item"><label>المنتج والمقاس<select name="variant_id" required><option value="">— اختر —</option>${opts}</select></label><label>الكمية<input type="number" name="qty" min="1" value="1"></label></div></div>
  <button type="button" class="btn ghost sm" data-add-item>إضافة منتج آخر</button>
  <label>ملاحظات<textarea name="notes" rows="2"></textarea></label>
  <label class="check"><input type="checkbox" name="self_confirmed" value="1"> هذه الطلبية مؤكدة مسبقاً من فريقي (نتكفل بالتوصيل فقط)</label>
  <div class="actions"><button class="btn">إضافة الطلبية</button></div></form>`));
});
r.post('/orders/new', (req, res) => {
  const b = req.body;
  const vids = [].concat(b.variant_id || []), qtys = [].concat(b.qty || []);
  const items = vids.filter(Boolean).map((v, i) => ({ variant_id: Number(v), qty: Number(qtys[i]) || 1, unit_price: 0 }));
  const totalQty = items.reduce((a, i) => a + i.qty, 0) || 1;
  items.forEach(i => { i.unit_price = L.round((Number(b.total_price) || 0) / totalQty); });
  try {
    const o = L.createOrder({ marketer_id: req.user.id, user_id: req.user.id, source: 'manual', customer_name: b.customer_name, phone: b.phone, city: b.city, address: b.address, notes: b.notes, total_price: b.total_price, items, self_confirmed: !!b.self_confirmed });
    redirectMsg(res, `/m/orders/${o.id}`, 'تمت إضافة الطلبية');
  } catch (e) { redirectMsg(res, '/m/orders/new', e.message, true); }
});
r.get('/orders/:id', (req, res) => {
  const o = q.get('SELECT * FROM orders WHERE id = ? AND marketer_id = ?', req.params.id, req.user.id);
  if (!o) return res.status(404).send(layout(req, 'غير موجود', '<div class="empty">الطلبية غير موجودة.</div>'));
  res.send(layout(req, 'الطلبية ' + o.ref, V.orderView(req, o, { role: 'marketer' })));
});

// ───── الاستيراد من Excel ─────
const COLS = ['الاسم', 'الهاتف', 'المدينة', 'العنوان', 'SKU', 'الكمية', 'ثمن البيع', 'ملاحظات', 'مؤكدة'];
r.get('/import/template.xlsx', (req, res) => {
  const ws = XLSX.utils.aoa_to_sheet([COLS, ['فاطمة الزهراء', '0612345678', 'الدار البيضاء', 'حي المعاريف، زنقة 12', 'KH1001-M-أسود', 1, 249, '', 'لا']]);
  ws['!cols'] = COLS.map(() => ({ wch: 18 }));
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'الطلبيات');
  res.setHeader('Content-Disposition', 'attachment; filename="orders-template.xlsx"');
  res.type('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet').send(XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }));
});
r.get('/import', (req, res) => {
  res.send(layout(req, 'استيراد الطلبيات من Excel', `<div class="card">
  <p>حمّل النموذج، واملأ سطراً لكل طلبية، ثم ارفعه. الأعمدة: ${COLS.map(c => `<code>${c}</code>`).join(' · ')}.</p>
  <p class="muted">خانة "مؤكدة" = نعم إذا كان فريقك أكد الطلبية (نتكفل بالتوصيل فقط). نفس رقم الهاتف ونفس الـ SKU في عدة سطور = طلبية واحدة بعدة منتجات.</p>
  <a class="btn ghost" href="/m/import/template.xlsx">تحميل النموذج</a>
  <form method="post" action="/m/import?_csrf=${h(req.csrf)}" enctype="multipart/form-data" class="upload">
    <input type="file" name="file" accept=".xlsx,.xls,.csv" required><button class="btn">رفع واستيراد</button></form></div>`));
});
r.post('/import', (req, res, next) => { if (req.query._csrf !== req.csrf) return res.status(403).end(); next(); }, memUpload.single('file'), (req, res) => {
  if (!req.file) return redirectMsg(res, '/m/import', 'اختر ملفاً', true);
  let rows;
  try {
    const wb = XLSX.read(req.file.buffer, { type: 'buffer' });
    rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '' });
  } catch { return redirectMsg(res, '/m/import', 'تعذرت قراءة الملف', true); }
  const pick = (row, ...names) => { for (const n of names) for (const k of Object.keys(row)) if (k.trim().toLowerCase() === n.toLowerCase()) return row[k]; return ''; };
  // تجميع السطور حسب الهاتف
  const groups = new Map();
  for (const row of rows) {
    const phone = L.normPhone(pick(row, 'الهاتف', 'phone', 'telephone', 'tel'));
    if (!phone) continue;
    const g = groups.get(phone) || { customer_name: pick(row, 'الاسم', 'name', 'nom'), phone, city: pick(row, 'المدينة', 'city', 'ville'), address: pick(row, 'العنوان', 'address', 'adresse'), notes: pick(row, 'ملاحظات', 'notes'), total_price: 0, confirmed: false, items: [] };
    const price = Number(pick(row, 'ثمن البيع', 'price', 'prix', 'total')) || 0;
    const qty = Number(pick(row, 'الكمية', 'qty', 'quantity', 'quantite')) || 1;
    g.total_price += price;
    g.items.push({ sku: String(pick(row, 'SKU', 'sku', 'code')).trim(), qty, unit_price: L.round(price / qty) });
    if (['نعم', 'yes', 'oui', '1', 'true'].includes(String(pick(row, 'مؤكدة', 'confirmed', 'confirme')).trim().toLowerCase())) g.confirmed = true;
    groups.set(phone, g);
  }
  let ok = 0, problems = 0;
  for (const g of groups.values()) {
    try {
      const o = L.createOrder({ marketer_id: req.user.id, user_id: req.user.id, source: 'excel', ...g, self_confirmed: g.confirmed });
      ok++;
      const st = q.get('SELECT status FROM orders WHERE id = ?', o.id).status;
      if (['needs_mapping', 'out_of_stock'].includes(st)) problems++;
    } catch { problems++; }
  }
  redirectMsg(res, '/m/orders', `تم استيراد ${ok} طلبية${problems ? ` · ${problems} تحتاج مراجعة (SKU غير معروف أو مقاس نافد)` : ''}`, ok === 0);
});

// ───── ربط المتاجر ─────
function hookUrl(req, token) { return `${process.env.PUBLIC_URL || `${req.protocol}://${req.get('host')}`}/hooks/store/${token}`; }
const GUIDE = {
  shopify: 'في Shopify: الإعدادات ← الإشعارات ← Webhooks ← إنشاء Webhook، الحدث "Order creation"، الصيغة JSON، والصق الرابط. إذا كنت تستعمل Easy Sell فإن الطلبيات تدخل كطلبيات Shopify عادية.',
  youcan: 'في YouCan: الإعدادات ← Webhooks (أو تطبيقات الربط) ← أضف Webhook لحدث الطلبية الجديدة، والصق الرابط.',
  woocommerce: 'في WooCommerce: الإعدادات ← متقدم ← Webhooks ← إضافة، الموضوع "Order created"، والصق الرابط في Delivery URL.',
  xpage: 'في Xpage: أضف الرابط في إعدادات Webhook الخاصة بالطلبيات (Order webhook).',
  webhook: 'أرسل طلب POST بصيغة JSON فيه: name, phone, city, address, price, items:[{sku, qty}], confirmed (اختياري).',
};
r.get('/stores', (req, res) => {
  const stores = q.all('SELECT s.*, (SELECT COUNT(*) FROM orders WHERE store_id = s.id) n FROM stores s WHERE marketer_id = ? ORDER BY id DESC', req.user.id);
  res.send(layout(req, 'ربط المتاجر', `
  <form method="post" action="/m/stores" class="card form">${csrfInput(req)}<h3>ربط متجر جديد</h3>
    <div class="grid2"><label>المنصة<select name="platform">${Object.entries(PLATFORMS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label>
    <label>اسم المتجر<input name="name" required placeholder="مثلاً: متجر فساتين"></label></div>
    <label class="check"><input type="checkbox" name="self_confirm" value="1"> لدي فريق تأكيد: الطلبيات القادمة من هذا المتجر مؤكدة مسبقاً (نتكفل بالتوصيل فقط)</label>
    <button class="btn">إنشاء رابط الربط</button></form>
  ${stores.map(s => `<div class="card store">
    <div class="card-h"><h3>${h(s.name)} <span class="badge b-gray">${PLATFORMS[s.platform] || s.platform}</span>${s.self_confirm ? ' <span class="badge b-teal">مؤكدة مسبقاً</span>' : ''}${s.active ? '' : ' <span class="badge b-red">موقوف</span>'}</h3>
      <small class="muted">${s.n} طلبية · آخر طلبية: ${s.last_hit_at ? date(s.last_hit_at) : 'لا شيء بعد'}</small></div>
    <label>رابط الـ Webhook<div class="copyrow"><input readonly value="${h(hookUrl(req, s.token))}" dir="ltr"><button type="button" class="btn sm" data-copy="${h(hookUrl(req, s.token))}">نسخ</button></div></label>
    <p class="muted">${h(GUIDE[s.platform])}</p>
    <p class="muted">مهم: يجب أن يكون الـ SKU لكل مقاس ولون في متجرك هو نفس الـ SKU الموجود في صفحة المنتج لدينا.</p>
    <form method="post" action="/m/stores/${s.id}" class="inline">${csrfInput(req)}
      <button name="act" value="toggle_confirm" class="btn ghost sm">${s.self_confirm ? 'إلغاء التأكيد المسبق' : 'الطلبيات مؤكدة مسبقاً'}</button>
      <button name="act" value="toggle" class="btn ghost sm">${s.active ? 'إيقاف' : 'تفعيل'}</button>
      <button name="act" value="rotate" class="btn ghost sm" data-confirm="سيتوقف الرابط القديم. هل أنت متأكد؟">رابط جديد</button>
      <button name="act" value="delete" class="btn ghost sm danger" data-confirm="حذف الربط؟">حذف</button></form>
  </div>`).join('')}`));
});
r.post('/stores', (req, res) => {
  const platform = PLATFORMS[req.body.platform] ? req.body.platform : 'webhook';
  q.run('INSERT INTO stores(marketer_id, platform, name, token, self_confirm) VALUES (?,?,?,?,?)', req.user.id, platform, String(req.body.name || 'متجري').slice(0, 80), L.genToken(), req.body.self_confirm ? 1 : 0);
  redirectMsg(res, '/m/stores', 'تم إنشاء رابط الربط، انسخه وضعه في متجرك');
});
r.post('/stores/:id', (req, res) => {
  const s = q.get('SELECT * FROM stores WHERE id = ? AND marketer_id = ?', req.params.id, req.user.id);
  if (!s) return res.status(404).end();
  const act = req.body.act;
  if (act === 'toggle_confirm') q.run('UPDATE stores SET self_confirm = 1 - self_confirm WHERE id = ?', s.id);
  if (act === 'toggle') q.run('UPDATE stores SET active = 1 - active WHERE id = ?', s.id);
  if (act === 'rotate') q.run('UPDATE stores SET token = ? WHERE id = ?', L.genToken(), s.id);
  if (act === 'delete') q.run('DELETE FROM stores WHERE id = ?', s.id);
  redirectMsg(res, '/m/stores', 'تم');
});

// ───── منتجاتي الخاصة (نخزّن ونبيع لك) ─────
r.get('/own', (req, res) => {
  const rows = q.all(`SELECT p.*, (SELECT COALESCE(SUM(stock),0) FROM variants WHERE product_id = p.id) stock,
    (SELECT COALESCE(SUM(i.qty),0) FROM order_items i JOIN orders o ON o.id = i.order_id WHERE i.product_id = p.id AND o.status = 'delivered') sold
    FROM products p WHERE owner_id = ? AND owner_type = 'marketer_own' ORDER BY id DESC`, req.user.id);
  res.send(layout(req, 'منتجاتي الخاصة', `
  <div class="card hint"><b>كيف تعمل هذه الخدمة؟</b> لديك منتج خاص بك جرّبته ونجح؟ أرسله إلينا، فنخزّنه لدينا ونتكفل بالتأكيد والتغليف والتوصيل. لا تدفع إلا عند البيع، وعلى ما بِيع فقط: رسوم الخدمة عن كل قطعة مبيعة + ثمن التوصيل.
    <ol><li>أضف المنتج والمقاسات والكميات التي سترسلها.</li><li>أرسل السلعة إلى مخزننا.</li><li>نعدّ السلعة ونفعّل المنتج، فيظهر في كتالوجك أنت وحدك.</li></ol></div>
  <div class="actions"><a class="btn" href="/m/own/new">إضافة منتج خاص</a></div>
  <div class="card">${table(['المنتج', 'الحالة', 'في المخزن', 'المباع', 'رسوم الخدمة/قطعة'], rows.map(p => [`<a href="/m/own/${p.id}">${h(p.name)}</a><br><small dir="ltr">${h(p.code)}</small>`, badge(PRODUCT_STATUS, p.status), p.stock, p.sold, p.service_fee ? money(p.service_fee) : '<span class="muted">تحدده الإدارة</span>']), 'لم تُضف أي منتج خاص بعد.')}</div>`));
});
r.get('/own/new', (req, res) => res.send(layout(req, 'إضافة منتج خاص', V.productForm(req, {}, { action: '/m/own/new', role: 'marketer' }) + '<p class="muted">الكميات هنا هي التي سترسلها إلينا. يُحتسب المخزون الفعلي عند وصول السلعة إلى المخزن.</p>')));
r.post('/own/new', (req, res) => {
  try { const id = saveProduct(req, null, 'marketer_own'); redirectMsg(res, `/m/own/${id}`, 'تم إرسال المنتج. أرسل السلعة إلى المخزن وسنفعّله عند وصولها.'); }
  catch (e) { redirectMsg(res, '/m/own/new', e.message, true); }
});
r.get('/own/:id', (req, res) => {
  const p = q.get("SELECT * FROM products WHERE id = ? AND owner_id = ? AND owner_type = 'marketer_own'", req.params.id, req.user.id);
  if (!p) return res.status(404).end();
  res.send(layout(req, p.name, `<div class="card"><div class="kv"><div><small>الحالة</small>${badge(PRODUCT_STATUS, p.status)}</div><div><small>الكود</small><b dir="ltr">${h(p.code)}</b></div>
    <div><small>رسوم الخدمة عن القطعة المباعة</small><b>${p.service_fee ? money(p.service_fee) : 'تحدده الإدارة'}</b></div></div></div>
    ${V.productForm(req, p, { action: `/m/own/${p.id}`, role: 'marketer' })}
    ${V.variantsEditor(req, p.id, `/m/own/${p.id}/variants`, { canStock: p.status === 'awaiting_stock' })}
    ${V.creativesBlock(req, p.id, { canUpload: true, uploadAction: `/products/${p.id}/creatives`, canDelete: true })}`));
});
r.post('/own/:id', (req, res) => {
  const p = q.get("SELECT * FROM products WHERE id = ? AND owner_id = ? AND owner_type = 'marketer_own'", req.params.id, req.user.id);
  if (!p) return res.status(404).end();
  try { saveProduct(req, p, 'marketer_own'); redirectMsg(res, `/m/own/${p.id}`, 'تم الحفظ'); } catch (e) { redirectMsg(res, `/m/own/${p.id}`, e.message, true); }
});
r.post('/own/:id/variants', (req, res) => {
  const p = q.get("SELECT * FROM products WHERE id = ? AND owner_id = ? AND owner_type = 'marketer_own'", req.params.id, req.user.id);
  if (!p) return res.status(404).end();
  try { saveVariants(req, p.id, { canStock: p.status === 'awaiting_stock' }); redirectMsg(res, `/m/own/${p.id}`, 'تم الحفظ'); } catch (e) { redirectMsg(res, `/m/own/${p.id}`, e.message, true); }
});

module.exports = r;
