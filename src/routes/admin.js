'use strict';
const LPC = require('../lpcontent');
const express = require('express');
const path = require('node:path');
const { q, tx, setting, setSetting, num, audit } = require('../db');
const { requireRole, hashPassword } = require('../auth');
const { h, layout, money, date, table, stat, csrfInput, redirectMsg, statusBadge, badge, PRODUCT_STATUS, PAYOUT_STATUS, ROLE, pageArgs, pager, STATUS } = require('../ui');
const L = require('../logic');
const V = require('../views');
const { saveProduct, saveVariants } = require('./common');

const r = express.Router();
r.use(requireRole('admin'));

r.get('/stats', (req, res) => {
  const c = q.get(`SELECT COUNT(*) total, SUM(date(created_at)=date('now')) today, SUM(status IN ('new','no_answer','postponed')) toconfirm,
    SUM(status='confirmed') topack, SUM(status='shipped') shipping, SUM(status='delivered') delivered, SUM(status='returned') returned,
    SUM(status IN ('needs_mapping','out_of_stock')) blocked FROM orders`);
  const revenue = q.get(`SELECT COALESCE(SUM(o.total_price),0) sale, COALESCE(SUM(o.delivery_fee),0) del FROM orders o WHERE status = 'delivered'`);
  const margin = q.get(`SELECT COALESCE(SUM((i.wholesale_price - i.factory_price + i.service_fee) * i.qty),0) m FROM order_items i JOIN orders o ON o.id = i.order_id WHERE o.status = 'delivered'`).m;
  const owed = q.get(`SELECT COALESCE(SUM(amount),0) s FROM ledger`).s;
  const pendingPayouts = q.get("SELECT COUNT(*) n, COALESCE(SUM(amount),0) s FROM payouts WHERE status = 'requested'");
  const noFee = q.get('SELECT COUNT(*) c FROM cities WHERE delivery_fee = 0 AND active = 1').c;
  const pendingProducts = q.get("SELECT COUNT(*) c FROM products WHERE status = 'pending'").c;
  const done = (c.delivered || 0) + (c.returned || 0);
  const top = q.all(`SELECT u.name, COUNT(*) n, SUM(o.status='delivered') d FROM orders o JOIN users u ON u.id = o.marketer_id WHERE o.created_at >= datetime('now','-30 days') GROUP BY o.marketer_id ORDER BY n DESC LIMIT 5`);
  const jb = require('../storage').publicBase(req);
  const joins = [['المسوّقين', 'marketer'], ['المعامل والمورّدين', 'factory'], ['التعاونيات', 'coop'], ['المطاعم والمقاهي والفنادق', 'business']];
  res.send(layout(req, 'الأرقام والإحصائيات', `
  <details class="card"><summary><b>روابط كل فئة</b> <small class="muted">صيفط لكل فئة الروابط ديالها فالإعلان ولا الرسالة: الصفحة كتشرح، والتسجيل كيدخّل مباشرة</small></summary>
    ${joins.map(([l, k]) => `<div class="grid2"><label>${l} · الصفحة<div class="copyrow"><input readonly dir="ltr" value="${h(jb)}${k === 'marketer' ? '/' : '/for/' + k}"></div></label><label>${l} · التسجيل<div class="copyrow"><input readonly dir="ltr" value="${h(jb)}/join/${k}"></div></label></div>`).join('')}</details>
  ${noFee ? `<div class="flash err">${noFee} مدينة بدون ثمن توصيل. <a href="/admin/cities">حدد الأثمنة</a> لكي تكون الحسابات صحيحة.</div>` : ''}
  <div class="stats">${stat('طلبيات اليوم', c.today || 0, `${c.total || 0} في المجموع`)}${stat('للتأكيد', c.toconfirm || 0, '<a href="/agent">التأكيد</a>')}
    ${stat('للتغليف', c.topack || 0, '<a href="/warehouse">المخزن</a>')}${stat('قيد التوصيل', c.shipping || 0)}</div>
  <div class="stats">${stat('نسبة التسليم', done ? Math.round(100 * c.delivered / done) + '%' : '—', `${c.delivered || 0} مسلمة · ${c.returned || 0} مرتجعة`)}
    ${stat('مبيعات مسلمة', money(revenue.sale))}${stat('هامش المنصة', money(margin), 'الفرق بين الجملة وثمن المصنع + رسوم الخدمة', 'brand')}
    ${stat('مستحقات الحسابات', money(owed), `${pendingPayouts.n} سحب في الانتظار · <a href="/admin/payouts">السحوبات</a>`)}</div>
  ${c.blocked || pendingProducts ? `<div class="stats small">${c.blocked ? stat('طلبيات متوقفة', c.blocked, '<a href="/admin/orders?status=needs_mapping">منتج غير معروف</a> · <a href="/admin/orders?status=out_of_stock">نفد</a>', 'warn') : ''}${pendingProducts ? stat('منتجات للمراجعة', pendingProducts, '<a href="/admin/products?status=pending">مراجعة</a>', 'warn') : ''}</div>` : ''}
  ${(() => {
    const act = q.get("SELECT COUNT(DISTINCT marketer_id) n FROM orders WHERE created_at >= datetime('now','-30 days')").n;
    const pr = q.get("SELECT COUNT(*) n, SUM(status IN ('confirmed','packed','shipped','delivered','returned')) cf FROM orders WHERE status NOT IN ('new','needs_mapping','out_of_stock')");
    const paid = q.get("SELECT COUNT(*) n, SUM(paid_at IS NOT NULL AND julianday(paid_at) - julianday(requested_at) <= 2) ok FROM payouts WHERE status = 'paid'");
    const rr = q.all("SELECT return_reason r, COUNT(*) n FROM orders WHERE status = 'returned' AND return_reason IS NOT NULL GROUP BY 1 ORDER BY 2 DESC");
    return `<div class="stats">${stat('مسوّقين نشيطين (30 يوم)', act || 0)}${stat('نسبة التأكيد', pr.n ? Math.round(100 * (pr.cf || 0) / pr.n) + '%' : '—')}
      ${stat('هامش المنصة فالطلبية المسلّمة', c.delivered ? money(Math.round(margin / c.delivered)) : '—')}${stat('سحوبات تخلصات', paid.n || 0, paid.n ? `${paid.ok || 0} منهم فـ 2 أيام ولا أقل` : '')}</div>
      ${rr.length ? `<div class="card"><h3>علاش كيرجعو الطلبيات</h3>${table(['السبب', 'العدد'], rr.map(x => [h(x.r), x.n]))}</div>` : ''}`;
  })()}
  ${(() => { const up = q.all(`SELECT b.*, u.name mname, p.name pname FROM big_launches b JOIN users u ON u.id = b.marketer_id JOIN products p ON p.id = b.product_id WHERE b.go_at >= datetime('now','-1 day') ORDER BY b.go_at LIMIT 10`);
    return up.length ? `<div class="card"><h3>إطلاقات كبيرة جاية</h3>${up.map(b => `<div class="bigl"><b>${h(b.kind === 'influencer' ? 'مؤثرة' : 'إعلان كبير')} · ${h(b.pname)} · ${h(b.mname)} · ${date(b.go_at)} · ${b.expected_orders} طلب</b>${b.note ? `<small class="muted">${h(b.note)}</small>` : ''}${V.readinessHtml(V.readiness(b.product_id, b.expected_orders, q.get("SELECT * FROM landing_pages WHERE id = (SELECT lp_id FROM launches WHERE id = ?)", b.launch_id)))}</div>`).join('')}</div>` : ''; })()}
  <div class="card"><h3>أنشط المسوّقين (30 يوم)</h3>${table(['المسوّق', 'الطلبيات', 'المسلمة'], top.map(t => [h(t.name), t.n, t.d]))}</div>`));
});

// ───── الطلبيات ─────
r.get('/orders', (req, res) => {
  const { status, s, marketer } = req.query;
  const where = ['1=1'], args = [];
  if (status) { where.push('o.status = ?'); args.push(status); }
  if (marketer) { where.push('o.marketer_id = ?'); args.push(marketer); }
  if (s) { where.push('(o.ref LIKE ? OR o.customer_name LIKE ? OR o.phone LIKE ? OR o.tracking_number LIKE ?)'); args.push(...Array(4).fill(`%${s}%`)); }
  const total = q.get(`SELECT COUNT(*) c FROM orders o WHERE ${where.join(' AND ')}`, ...args).c;
  const { limit, offset } = pageArgs(req, 40);
  const rows = q.all(`SELECT o.*, u.name mname FROM orders o JOIN users u ON u.id = o.marketer_id WHERE ${where.join(' AND ')} ORDER BY o.id DESC LIMIT ? OFFSET ?`, ...args, limit, offset);
  res.send(layout(req, 'الطلبيات', `${V.ordersTabs(req)}${V.statusFilter(req, '/admin/orders')}
  <div class="actions"><a class="btn ghost sm" href="/admin/orders.csv?${new URLSearchParams(req.query)}">تصدير CSV</a></div>
  <div class="card">${V.ordersTable(rows, '/admin/orders', { showMarketer: true })}${pager(req, total, limit)}</div>`));
});
r.get('/orders.csv', (req, res) => {
  const rows = q.all(`SELECT o.ref, o.status, o.customer_name, o.phone, o.city, o.address, o.total_price, o.delivery_fee, o.tracking_number, u.name marketer, o.created_at FROM orders o JOIN users u ON u.id = o.marketer_id ${req.query.status ? 'WHERE o.status = ?' : ''} ORDER BY o.id DESC`, ...(req.query.status ? [req.query.status] : []));
  const esc = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
  res.type('text/csv').setHeader('Content-Disposition', 'attachment; filename="orders.csv"');
  res.send('﻿' + ['ref,status,name,phone,city,address,price,delivery_fee,tracking,marketer,created_at', ...rows.map(r => Object.values(r).map(esc).join(','))].join('\n'));
});
r.get('/orders/:id', (req, res) => {
  const o = q.get('SELECT * FROM orders WHERE id = ?', req.params.id);
  if (!o) return res.status(404).end();
  res.send(layout(req, 'الطلبية ' + o.ref, V.orderView(req, o, { role: 'admin' }) + `<div class="card"><h3>تغيير الحالة يدوياً (الإدارة)</h3>
    <form method="post" action="/admin/orders/${o.id}/force" class="form inline">${csrfInput(req)}<select name="status">${Object.entries(STATUS).map(([k, [l]]) => `<option value="${k}"${k === o.status ? ' selected' : ''}>${l}</option>`).join('')}</select>
    <input name="note" placeholder="السبب" required><button class="btn ghost sm" data-confirm="تغيير الحالة بدون المرور بالمراحل؟">تطبيق</button></form></div>
  <div class="card"><h3>تعديل معلومات الطلبية (الإدارة)</h3>
    <form method="post" action="/admin/orders/${o.id}/edit" class="form">${csrfInput(req)}
    <div class="grid2"><label>اسم الزبون<input name="customer_name" value="${h(o.customer_name)}"></label><label>الهاتف<input name="phone" value="${h(o.phone)}" dir="ltr"></label>
    <label>المدينة<input name="city" value="${h(o.city)}" list="cities-dl"></label><label>العنوان<input name="address" value="${h(o.address)}"></label>
    <label>المجموع<input type="number" step="0.01" min="0" name="total_price" value="${h(o.total_price)}"></label><label>ثمن التوصيل<input type="number" step="0.01" min="0" name="delivery_fee" value="${h(o.delivery_fee)}"></label></div>
    <label>ملاحظات<textarea name="notes" rows="2">${h(o.notes)}</textarea></label>
    <datalist id="cities-dl">${q.all('SELECT name FROM cities WHERE active = 1 ORDER BY name').map(c => `<option value="${h(c.name)}">`).join('')}</datalist>
    ${o.settled ? '<p class="muted">هاد الطلبية تحسبات فالأرباح. تبديل المجموع ما كيبدلش داكشي اللي تحسب.</p>' : ''}
    <button class="btn">سجّل التعديل</button></form></div>`));
});
r.post('/orders/:id/edit', (req, res) => {
  const o = q.get('SELECT * FROM orders WHERE id = ?', req.params.id);
  if (!o) return res.status(404).end();
  const b = req.body, n = (v, d) => (v === undefined || v === '' ? d : Math.max(0, Number(v) || 0));
  q.run("UPDATE orders SET customer_name = ?, phone = ?, city = ?, address = ?, notes = ?, total_price = ?, delivery_fee = ?, updated_at = datetime('now') WHERE id = ?",
    String(b.customer_name || '').trim().slice(0, 120), String(b.phone || '').trim().slice(0, 30), String(b.city || '').trim().slice(0, 80), String(b.address || '').trim().slice(0, 300), String(b.notes || '').trim().slice(0, 1000), n(b.total_price, o.total_price), n(b.delivery_fee, o.delivery_fee), o.id);
  q.run('INSERT INTO order_events(order_id, status, note, user_id) VALUES (?,?,?,?)', o.id, o.status, 'الإدارة عدّلات معلومات الطلبية', req.user.id);
  audit(req.user.id, 'order_edit', o.id);
  redirectMsg(res, `/admin/orders/${o.id}`, 'تسجل التعديل');
});

// ───── حسابات الإعلانات ديال الوكالة ─────
r.get('/agency', (req, res) => {
  const rows = q.all(`SELECT g.*, (SELECT COUNT(*) FROM agency_assignments x WHERE x.agency_id = g.id) n FROM agency_accounts g ORDER BY g.id`);
  const asg = q.all(`SELECT x.*, u.name mname, g.name gname FROM agency_assignments x JOIN users u ON u.id = x.marketer_id JOIN agency_accounts g ON g.id = x.agency_id ORDER BY g.id, u.name`);
  const opts = (v) => rows.filter(g => g.active).map(g => `<option value="${g.id}"${g.id === v ? ' selected' : ''}>${h(g.name)}</option>`).join('');
  res.send(layout(req, 'حسابات الوكالة', `<div class="card"><p class="muted">المسوّقين اللي ما ربطوش حساب Meta ديالهم، كيتعطاو حساب من هنا بوحدهم ملي يحضّرو أول إعلان، للحساب اللي فيه أقل عدد. الإعلانات كتتصاوب متوقفة دائماً.</p>
    ${table(['الحساب', 'رقم الحساب', 'الصفحة', 'البيكسل', 'المفتاح', 'المسوّقين', 'الحالة', ''], rows.map(g => [h(g.name), `<code dir="ltr">${h(g.account_id)}</code>`, `<code dir="ltr">${h(g.page_id || '—')}</code>`, `<code dir="ltr">${h(g.pixel_id || '—')}</code>`,
      process.env[g.token_env] ? `<span class="badge b-green">${h(g.token_env)}</span>` : `<span class="badge b-red">${h(g.token_env)} ناقص</span>`, `${g.n}/${g.max_marketers}`, g.active ? 'خدام' : 'موقوف',
      `<form method="post" action="/admin/agency/${g.id}/toggle" class="inline">${csrfInput(req)}<button class="btn ghost sm">${g.active ? 'وقّف' : 'شغّل'}</button></form>`]), 'ما كاين حتى حساب.')}</div>
  <form method="post" action="/admin/agency" class="card form">${csrfInput(req)}<h3>زيد حساب ديال الوكالة (Meta)</h3>
    <div class="grid2"><label>السمية<input name="name" required placeholder="وكالة 1"></label><label>رقم الحساب الإعلاني<input name="account_id" required dir="ltr" placeholder="act_1234567890"></label>
    <label>رقم صفحة فيسبوك<input name="page_id" dir="ltr"></label><label>رقم البيكسل <small>(إلا ما عندوش المسوّق بيكسل)</small><input name="pixel_id" dir="ltr"></label>
    <label>سمية المتغير اللي فيه المفتاح <small>(تزيدو انت فلوحة الاستضافة)</small><input name="token_env" required dir="ltr" placeholder="AGENCY_META_TOKEN_1" pattern="[A-Z][A-Z0-9_]{2,60}"></label>
    <label>أقصى عدد ديال المسوّقين<input type="number" name="max_marketers" min="1" value="20"></label></div>
    <p class="muted">المفتاح السري ديال الحساب ما كيتكتبش هنا. زيدو فمتغيرات البيئة فلوحة الاستضافة بنفس السمية.</p><button class="btn">زيد الحساب</button></form>
  <div class="card"><h3>شكون فين</h3>${table(['المسوّق', 'الحساب', ''], asg.map(x => [h(x.mname), h(x.gname), `<form method="post" action="/admin/agency/assign" class="inline">${csrfInput(req)}<input type="hidden" name="marketer_id" value="${x.marketer_id}"><select name="agency_id">${opts(x.agency_id)}</select><button class="btn ghost sm">بدّل</button></form>`]), 'حتى مسوّق ما تعطى ليه حساب باقي.')}</div>`));
});
r.post('/agency', (req, res) => {
  const b = req.body, env = String(b.token_env || '').trim().toUpperCase();
  if (!String(b.name || '').trim() || !String(b.account_id || '').trim() || !/^[A-Z][A-Z0-9_]{2,60}$/.test(env)) return redirectMsg(res, '/admin/agency', 'عمّر السمية، رقم الحساب، وسمية المتغير بالحروف الكبار', true);
  q.run('INSERT INTO agency_accounts(platform, name, account_id, page_id, pixel_id, token_env, max_marketers) VALUES (?,?,?,?,?,?,?)', 'meta', b.name.trim(), b.account_id.trim(), (b.page_id || '').trim() || null, (b.pixel_id || '').trim() || null, env, Math.max(1, Number(b.max_marketers) || 20));
  audit(req.user.id, 'agency_add', b.name);
  redirectMsg(res, '/admin/agency', 'تزاد الحساب');
});
r.post('/agency/:id/toggle', (req, res) => { q.run('UPDATE agency_accounts SET active = 1 - active WHERE id = ?', req.params.id); audit(req.user.id, 'agency_toggle', req.params.id); redirectMsg(res, '/admin/agency', 'تم'); });
r.post('/agency/assign', (req, res) => {
  const g = q.get('SELECT * FROM agency_accounts WHERE id = ? AND active = 1', req.body.agency_id);
  if (!g) return redirectMsg(res, '/admin/agency', 'الحساب غير موجود', true);
  q.run('INSERT OR REPLACE INTO agency_assignments(marketer_id, platform, agency_id) VALUES (?,?,?)', Number(req.body.marketer_id), g.platform, g.id);
  audit(req.user.id, 'agency_assign', { marketer: req.body.marketer_id, agency: g.id });
  redirectMsg(res, '/admin/agency', 'تبدّل');
});

// ───── صفحات الهبوط (الإدارة تقدر تبدل أي صفحة) ─────
const LPS = { draft: 'مسودة', published: 'منشورة', paused: 'متوقفة' };
r.get('/pages', (req, res) => {
  const rows = q.all(`SELECT l.*, u.name mname, p.name pname FROM landing_pages l JOIN users u ON u.id = l.marketer_id JOIN products p ON p.id = l.product_id ORDER BY l.id DESC LIMIT 300`);
  res.send(layout(req, 'صفحات الهبوط', rows.length ? `<div class="card">${table(['الصفحة', 'المسوّق', 'الموديل', 'الثمن', 'الحالة', ''], rows.map(l => [h(l.title || l.pname), h(l.mname), h(l.pname), money(l.price), h(LPS[l.status] || l.status), `<a class="btn ghost sm" href="/admin/pages/${l.id}">تعديل</a>`]))}</div>` : '<div class="empty card">حتى صفحة ما تصاوبات باقي.</div>'));
});
r.get('/pages/:id', (req, res) => {
  const l = q.get('SELECT l.*, p.name pname FROM landing_pages l JOIN products p ON p.id = l.product_id WHERE l.id = ?', req.params.id);
  if (!l) return res.status(404).end();
  let c = {}; try { c = JSON.parse(l.content_json || '{}'); } catch {}
  const LPm = require('../lp'), sc = LPC.scoreLp(l);
  const opt = (o, v) => Object.entries(o).map(([k, t]) => `<option value="${k}"${k === v ? ' selected' : ''}>${h(typeof t === 'string' ? t : t.name)}</option>`).join('');
  res.send(layout(req, 'تعديل الصفحة', `<div class="card"><p>${h(l.pname)} · الجودة ${sc.score}/100${l.status === 'published' ? ` · <a href="/p/${h(l.slug)}" target="_blank" rel="noopener">حل الصفحة</a>` : ''}</p>
    <form method="post" action="/admin/pages/${l.id}" class="form">${csrfInput(req)}
    <div class="grid2"><label>الحالة<select name="status">${opt(LPS, l.status)}</select></label><label>الشكل<select name="style">${opt(LPm.STYLES, l.style)}</select></label>
    <label>اللغة<select name="lang">${opt(LPm.LANGS, l.lang)}</select></label><label>ثمن البيع<input type="number" step="0.01" min="1" name="price" value="${h(l.price)}"></label>
    <label>الثمن قبل التخفيض<input type="number" step="0.01" min="0" name="compare_price" value="${h(l.compare_price || '')}"></label><label>ثمن جوج حبات<input type="number" step="0.01" min="0" name="offer2_price" value="${h(l.offer2_price || '')}"></label></div>
    <label>العنوان<input name="headline" value="${h(c.headline)}"></label><label>السطر تحت العنوان<input name="subheadline" value="${h(c.subheadline)}"></label>
    <label>المميزات (وحدة فكل سطر)<textarea name="bullets" rows="5">${h((c.bullets || []).join('\n'))}</textarea></label>
    <label>الوصف<textarea name="description" rows="4">${h(c.description)}</textarea></label>
    <label>الأسئلة (سؤال | جواب فكل سطر)<textarea name="faq" rows="5">${h((c.faq || []).map(x => x.q + ' | ' + x.a).join('\n'))}</textarea></label>
    <label>نص زر الطلب<input name="cta" value="${h(c.cta)}"></label>
    <button class="btn">سجّل التعديل</button></form></div>`));
});
r.post('/pages/:id', (req, res) => {
  const l = q.get('SELECT * FROM landing_pages WHERE id = ?', req.params.id);
  if (!l) return res.status(404).end();
  const b = req.body, LPm = require('../lp');
  let old = {}; try { old = JSON.parse(l.content_json || '{}'); } catch {}
  const lines = v => String(v || '').split('\n').map(x => x.trim()).filter(Boolean);
  const content = LPC.clean({ headline: b.headline, subheadline: b.subheadline, description: b.description, cta: b.cta, bullets: lines(b.bullets),
    faq: lines(b.faq).map(x => x.split('|')).filter(x => x.length >= 2).map(([qq, ...a]) => ({ q: qq.trim(), a: a.join('|').trim() })) }, old);
  const price = Number(b.price) || l.price;
  q.run("UPDATE landing_pages SET status = ?, style = ?, lang = ?, title = ?, content_json = ?, price = ?, compare_price = ?, offer2_price = ?, updated_at = datetime('now') WHERE id = ?",
    LPS[b.status] ? b.status : l.status, LPm.STYLES[b.style] ? b.style : l.style, LPm.LANGS[b.lang] ? b.lang : l.lang, content.headline || l.title, JSON.stringify(content), price, Number(b.compare_price) || null, Number(b.offer2_price) || null, l.id);
  audit(req.user.id, 'lp_admin_edit', l.id);
  redirectMsg(res, `/admin/pages/${l.id}`, 'تسجل التعديل');
});
r.post('/orders/:id/force', (req, res) => {
  try { L.setStatus(Number(req.params.id), req.body.status, { force: true, note: 'الإدارة: ' + (req.body.note || ''), userId: req.user.id }); audit(req.user.id, 'order_force', req.params.id); redirectMsg(res, `/admin/orders/${req.params.id}`, 'تم'); }
  catch (e) { redirectMsg(res, `/admin/orders/${req.params.id}`, e.message, true); }
});

// ───── المنتجات ─────
r.get('/products', (req, res) => {
  const st = req.query.status || '';
  const rows = q.all(`SELECT p.*, u.name owner, u.company, (SELECT COALESCE(SUM(stock),0) FROM variants WHERE product_id = p.id) stock FROM products p JOIN users u ON u.id = p.owner_id ${st ? 'WHERE p.status = ?' : ''} ORDER BY (p.status='pending') DESC, p.id DESC`, ...(st ? [st] : []));
  res.send(layout(req, 'المنتجات', `<form class="filters" method="get"><select name="status" onchange="this.form.submit()"><option value="">الكل</option>${Object.entries(PRODUCT_STATUS).map(([k, [l]]) => `<option value="${k}"${st === k ? ' selected' : ''}>${l}</option>`).join('')}</select></form>
  <div class="actions"><a class="btn" href="/admin/products/new">إضافة منتج</a></div>
  <div class="card">${table(['', 'المنتج', 'المالك', 'ثمن المصنع', 'الجملة', 'الهامش', 'المخزون', 'الحالة'], rows.map(p => [V.productCover(p), `<a href="/admin/products/${p.id}">${h(p.name)}</a><br><small dir="ltr">${h(p.code)}</small>${p.tested ? ' <span class="badge b-green">مُجرّب</span>' : ''}`,
    `${h(p.company || p.owner)}${p.owner_type === 'marketer_own' ? '<br><span class="badge b-purple">منتج مسوّق</span>' : ''}`, money(p.factory_price), p.owner_type === 'factory' ? money(p.wholesale_price) : `خدمة ${money(p.service_fee)}`,
    p.owner_type === 'factory' ? `<b class="${p.wholesale_price - p.factory_price < 0 ? 'neg' : ''}">${money(p.wholesale_price - p.factory_price)}</b>` : '—', p.stock, badge(PRODUCT_STATUS, p.status)]))}</div>`));
});
function ownerSelect(sel) {
  return `<label>المالك<select name="owner_id">${q.all("SELECT id, name, company, role FROM users WHERE role IN ('factory','marketer') AND status='active' ORDER BY role, name").map(u => `<option value="${u.id}"${u.id === sel ? ' selected' : ''}>${h(u.company || u.name)} (${ROLE[u.role]})</option>`).join('')}</select></label>`;
}
r.get('/products/new', (req, res) => {
  res.send(layout(req, 'إضافة منتج', V.productForm(req, {}, { action: '/admin/products/new', role: 'admin' }).replace('<div class="grid2">', `<div class="grid2">${ownerSelect()}<label>النوع<select name="owner_type"><option value="factory">منتج مصنع</option><option value="marketer_own">منتج خاص بمسوّق</option></select></label>`)));
});
r.post('/products/new', require('./common').newPhotos, (req, res) => {
  try { const id = saveProduct(req, null, req.body.owner_type === 'marketer_own' ? 'marketer_own' : 'factory'); redirectMsg(res, `/admin/products/${id}`, 'تمت الإضافة'); }
  catch (e) { require('./common').dropFiles(req); redirectMsg(res, '/admin/products/new', e.message, true); }
});
r.get('/products/:id', (req, res) => {
  const p = q.get('SELECT p.*, u.name owner, u.company FROM products p JOIN users u ON u.id = p.owner_id WHERE p.id = ?', req.params.id);
  if (!p) return res.status(404).end();
  res.send(layout(req, p.name, `<div class="card"><div class="kv"><div><small>المالك</small><b>${h(p.company || p.owner)}</b></div><div><small>النوع</small><b>${p.owner_type === 'factory' ? 'منتج مصنع' : 'منتج خاص بمسوّق'}</b></div>
    <div><small>ثمن المصنع</small><b>${money(p.factory_price)}</b></div><div><small>ربح المصنع المصرح به</small><b>${money(p.factory_profit)}</b></div>
    ${p.owner_type === 'factory' ? `<div><small>هامش المنصة في القطعة</small><b>${money(p.wholesale_price - p.factory_price)}</b></div>` : ''}</div>
    ${p.status === 'pending' ? `<form method="post" action="/admin/products/${p.id}/quick" class="inline">${csrfInput(req)}<input type="number" step="0.01" name="wholesale_price" placeholder="ثمن الجملة" value="${h(p.wholesale_price || '')}" required><button class="btn sm" name="act" value="approve">قبول وعرض المنتج</button><button class="btn ghost sm danger" name="act" value="hide">رفض</button></form>` : ''}</div>
    ${V.productForm(req, p, { action: `/admin/products/${p.id}`, role: 'admin' })}
    ${V.variantsEditor(req, p.id, `/admin/products/${p.id}/variants`)}
    ${V.creativesBlock(req, p.id, { canUpload: true, uploadAction: `/products/${p.id}/creatives`, canDelete: true })}
    ${kitForm(req, p)}`));
});

// النص الجاهز للموديل: يُستعمل في كل صفحة جديدة عندما لا يكون Claude مفعّلاً (يمكن للمسوّق تعديله بعد ذلك)
// النص الجاهز محفوظ لكل لغة: { kits: { darija: {...}, ar: {...}, fr: {...} } }
const KIT_LANGS = { darija: 'الدارجة', ar: 'العربية الفصحى', fr: 'Français' };
function kitsOf(p) {
  let j = {}; try { j = JSON.parse(p.lp_kit || '{}'); } catch {}
  if (j.kits) return j.kits;
  return j.headline ? { [j.lang || 'darija']: j } : {};
}
function kitForm(req, p) {
  const kits = kitsOf(p);
  const kl = KIT_LANGS[req.query.kl] ? req.query.kl : 'darija';
  const c = kits[kl] || {};
  const F = LPC.toForm(c);
  const ta = (n, l, rows = 4) => `<label>${l}<textarea name="${n}" rows="${rows}">${h(F[n] ?? c[n] ?? '')}</textarea></label>`;
  const inp = (n, l, max = 200) => `<label>${l}<input name="${n}" maxlength="${max}" value="${h(c[n] || '')}"></label>`;
  const done = Object.keys(KIT_LANGS).filter(k => kits[k] && kits[k].headline);
  return `<details class="card" id="kit" ${done.length && !req.query.kl ? '' : 'open'}><summary><b>النص الجاهز للصفحة</b> <small class="muted">${done.length ? 'مكتوب: ' + done.map(k => KIT_LANGS[k]).join('، ') : 'فارغ'} · يُستعمل في كل صفحة جديدة عندما لا يكون Claude مفعّلاً</small></summary>
  <div class="seg">${Object.entries(KIT_LANGS).map(([k, n]) => `<a class="btn ${k === kl ? '' : 'ghost'} sm" href="/admin/products/${p.id}?kl=${k}#kit">${n}${done.includes(k) ? ' ✓' : ''}</a>`).join(' ')}</div>
  <form method="post" action="/admin/products/${p.id}/kit" class="form" ${kl === 'fr' ? 'dir="ltr"' : ''}>${csrfInput(req)}
    <input type="hidden" name="lang" value="${kl}">
    ${inp('headline', 'العنوان', 120)}${inp('subheadline', 'السطر تحت العنوان')}
    ${ta('bullets', 'المميزات (سطر لكل ميزة)', 5)}
    <label>الوصف<textarea name="description" rows="4">${h(c.description || '')}</textarea></label>
    ${ta('marquee', 'الشريط المتحرك (سطر لكل جملة)', 3)}${inp('pains_title', 'عنوان قسم المواقف', 120)}
    ${ta('pains', 'المواقف (العنوان | الشرح)')}${ta('angles', 'زوايا البيع (العنوان | المشكل | فائدة؛ فائدة؛ فائدة | جملة الختام)')}
    ${ta('details', 'التفاصيل (الخاصية | القيمة)')}${inp('size_note', 'نصيحة المقاس')}
    ${ta('fears', 'مخاوف الزبونة (السؤال | الجواب)', 3)}${ta('faq', 'أسئلة متكررة (السؤال | الجواب)')}
    ${ta('compare', 'المقارنة (النقطة | هذا الموديل | العادي)', 3)}${inp('cta', 'نص زر الطلب', 40)}${inp('final_title', 'عنوان آخر الصفحة', 120)}
    <button class="btn">حفظ النص الجاهز</button></form></details>`;
}
r.post('/products/:id/kit', (req, res) => {
  const p = q.get('SELECT id FROM products WHERE id = ?', req.params.id); if (!p) return res.status(404).end();
  const c = LPC.clean(LPC.fromForm(req.body));
  delete c.sticky; delete c.animate;
  const lang = KIT_LANGS[req.body.lang] ? req.body.lang : 'darija';
  const kits = kitsOf(q.get('SELECT lp_kit FROM products WHERE id = ?', p.id));
  if (c.headline) kits[lang] = c; else delete kits[lang];
  q.run('UPDATE products SET lp_kit = ? WHERE id = ?', Object.keys(kits).length ? JSON.stringify({ kits }) : null, p.id);
  redirectMsg(res, `/admin/products/${p.id}?kl=${lang}`, 'تم حفظ النص الجاهز');
});
r.post('/products/:id', (req, res) => {
  const p = q.get('SELECT * FROM products WHERE id = ?', req.params.id); if (!p) return res.status(404).end();
  try {
    saveProduct(req, p, p.owner_type);
    const np = q.get('SELECT * FROM products WHERE id = ?', p.id);
    if (np.status === 'active' && p.status !== 'active') L.notify(p.owner_id, 'منتجك معروض الآن للمسوّقين', p.name, p.owner_type === 'factory' ? `/f/products/${p.id}` : `/m/own/${p.id}`);
    redirectMsg(res, `/admin/products/${p.id}`, 'تم الحفظ');
  } catch (e) { redirectMsg(res, `/admin/products/${p.id}`, e.message, true); }
});
r.post('/products/:id/quick', (req, res) => {
  const p = q.get('SELECT * FROM products WHERE id = ?', req.params.id); if (!p) return res.status(404).end();
  if (req.body.act === 'approve') {
    q.run("UPDATE products SET status = 'active', wholesale_price = ? WHERE id = ?", Number(req.body.wholesale_price) || 0, p.id);
    L.notify(p.owner_id, 'تم قبول منتجك وعرضه', p.name, p.owner_type === 'factory' ? `/f/products/${p.id}` : `/m/own/${p.id}`);
  } else { q.run("UPDATE products SET status = 'hidden' WHERE id = ?", p.id); L.notify(p.owner_id, 'لم يتم قبول المنتج', p.name, ''); }
  redirectMsg(res, `/admin/products/${p.id}`, 'تم');
});
r.post('/products/:id/variants', (req, res) => {
  try { saveVariants(req, Number(req.params.id)); redirectMsg(res, `/admin/products/${req.params.id}`, 'تم الحفظ'); } catch (e) { redirectMsg(res, `/admin/products/${req.params.id}`, e.message, true); }
});

// ───── الحسابات ─────
r.get('/users', (req, res) => {
  const role = req.query.role || '', st = req.query.status || '';
  const ROLES = ['marketer', 'factory', 'agent', 'warehouse', 'admin'];
  const where = ["role IN ('marketer','factory','agent','warehouse','admin')", "COALESCE(email, '') NOT LIKE 'house-%@tajer.local'"], args = [];
  if (role) { where.push('role = ?'); args.push(role); }
  if (st) { where.push('status = ?'); args.push(st); }
  const rows = q.all(`SELECT u.*, (SELECT COALESCE(SUM(amount),0) FROM ledger WHERE user_id = u.id) bal FROM users u WHERE ${where.join(' AND ')} ORDER BY (status='pending') DESC, id DESC`, ...args);
  const seg = [['', 'الكل'], ...ROLES.slice(0, 4).map(k => [k, ROLE[k]])];
  res.send(layout(req, 'الحسابات', `
  <div class="seg">${seg.map(([k, l]) => `<a class="${role === k && !st ? 'on' : ''}" href="?role=${k}">${l}</a>`).join('')}<a class="${st === 'pending' ? 'on' : ''}" href="?status=pending">كيتسناو الموافقة</a></div>
  <div class="card">${table(['السمية', 'الحساب', 'التيليفون', 'الرصيد', 'الحالة', ''], rows.map(u => [`<a href="/admin/users/${u.id}">${h(u.company || u.name)}</a>${u.company ? `<br><small>${h(u.name)}</small>` : ''}`, ROLE[u.role], `<span dir="ltr">${h(u.phone)}</span>`, ['marketer', 'factory'].includes(u.role) ? money(u.bal) : '—',
    u.status === 'active' ? '<span class="badge b-green">مفعل</span>' : `<span class="badge b-red">${u.status === 'pending' ? 'كيتسنى' : 'موقوف'}</span>`,
    u.role !== 'admin' && u.status === 'active' ? `<form method="post" action="/admin/as/${u.id}" class="inline">${csrfInput(req)}<button class="btn ghost sm">دخل كـ</button></form>` : (u.status === 'pending' ? `<a class="btn sm" href="/admin/users/${u.id}">راجع</a>` : '')]), 'ما كاين حتى حساب هنا.')}</div>
  <details class="card"><summary><b>زيد حساب (بائع، معمل، موظف التأكيد، المخزن)</b></summary>
  <form method="post" action="/admin/users" class="form">${csrfInput(req)}<div class="grid2">
    <label>الحساب<select name="role">${ROLES.map(k => `<option value="${k}">${ROLE[k]}</option>`).join('')}</select></label>
    <label>السمية<input name="name" required></label><label>سمية المعمل (للمعامل)<input name="company"></label>
    <label>التيليفون<input name="phone" dir="ltr"></label><label>الإيميل<input type="email" name="email" required dir="ltr"></label>
    <label>كلمة السر<input name="password" minlength="8" required></label></div><button class="btn">زيد</button></form></details>`));
});
r.post('/users', (req, res) => {
  const b = req.body;
  if (!ROLE[b.role] || !b.email || String(b.password || '').length < 8) return redirectMsg(res, '/admin/users', 'معلومات ناقصة', true);
  if (q.get('SELECT id FROM users WHERE email = ? COLLATE NOCASE', b.email)) return redirectMsg(res, '/admin/users', 'البريد مستعمل', true);
  q.run('INSERT INTO users(role, name, company, phone, email, password_hash) VALUES (?,?,?,?,?,?)', b.role, b.name, b.company || null, L.normPhone(b.phone), b.email.toLowerCase(), hashPassword(b.password));
  audit(req.user.id, 'user_create', { email: b.email, role: b.role });
  redirectMsg(res, '/admin/users', 'تمت إضافة الحساب');
});
r.get('/users/:id', (req, res) => {
  const u = q.get('SELECT * FROM users WHERE id = ?', req.params.id); if (!u) return res.status(404).end();
  const orders = u.role === 'marketer' ? q.get(`SELECT COUNT(*) n, SUM(status='delivered') d, SUM(status='returned') r FROM orders WHERE marketer_id = ?`, u.id) : null;
  res.send(layout(req, u.company || u.name, `<div class="card"><div class="kv">
    <div><small>الدور</small><b>${ROLE[u.role]}</b></div><div><small>البريد</small><b dir="ltr">${h(u.email)}</b></div><div><small>الهاتف</small><b dir="ltr">${h(u.phone)}</b></div>
    <div><small>المدينة</small><b>${h(u.city)}</b></div><div><small>البنك</small><b>${h(u.bank_name)}</b></div><div><small>RIB</small><b dir="ltr">${h(u.rib)}</b></div>
    ${['marketer', 'factory'].includes(u.role) ? `<div><small>الرصيد</small><b>${money(L.balance(u.id))}</b></div>` : ''}
    ${orders ? `<div><small>الطلبيات</small><b>${orders.n} · ${orders.d || 0} مسلمة · ${orders.r || 0} مرتجعة</b></div><div><a href="/admin/orders?marketer=${u.id}">عرض الطلبيات</a></div>` : ''}</div></div>
  <form method="post" action="/admin/users/${u.id}" class="card form">${csrfInput(req)}<h3>التعديل</h3><div class="grid2">
    <label>الدور<select name="role">${Object.entries(ROLE).map(([k, l]) => `<option value="${k}"${u.role === k ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
    <label>الحالة<select name="status"><option value="active"${u.status === 'active' ? ' selected' : ''}>مفعل</option><option value="pending"${u.status === 'pending' ? ' selected' : ''}>في الانتظار</option><option value="suspended"${u.status === 'suspended' ? ' selected' : ''}>موقوف</option></select></label>
    <label>كلمة مرور جديدة (اختياري)<input name="password" minlength="8"></label></div><button class="btn">حفظ</button></form>
  ${['marketer', 'factory'].includes(u.role) ? `<form method="post" action="/admin/users/${u.id}/adjust" class="card form">${csrfInput(req)}<h3>تعديل الرصيد يدوياً</h3><div class="grid2">
    <label>المبلغ (سالب للاقتطاع)<input type="number" step="0.01" name="amount" required></label><label>السبب<input name="note" required></label></div><button class="btn ghost" data-confirm="تأكيد تعديل الرصيد؟">تطبيق</button></form>` : ''}`));
});
r.post('/users/:id', (req, res) => {
  const u = q.get('SELECT * FROM users WHERE id = ?', req.params.id); if (!u) return res.status(404).end();
  if (u.id === req.user.id && (req.body.role !== 'admin' || req.body.status !== 'active')) return redirectMsg(res, `/admin/users/${u.id}`, 'لا يمكنك إيقاف حسابك أو تغيير دوره', true);
  q.run('UPDATE users SET role = ?, status = ? WHERE id = ?', ROLE[req.body.role] ? req.body.role : u.role, req.body.status || u.status, u.id);
  if (req.body.password) q.run('UPDATE users SET password_hash = ? WHERE id = ?', hashPassword(req.body.password), u.id);
  if (req.body.status !== 'active') q.run('DELETE FROM sessions WHERE user_id = ?', u.id);
  audit(req.user.id, 'user_update', { id: u.id, role: req.body.role, status: req.body.status });
  redirectMsg(res, `/admin/users/${u.id}`, 'تم الحفظ');
});
r.post('/users/:id/adjust', (req, res) => {
  const amt = Number(req.body.amount);
  if (!amt) return redirectMsg(res, `/admin/users/${req.params.id}`, 'مبلغ غير صحيح', true);
  q.run('INSERT INTO ledger(user_id, kind, amount, gross, note) VALUES (?,?,?,?,?)', req.params.id, 'adjustment', amt, amt > 0 ? amt : 0, req.body.note || 'تعديل');
  L.notify(Number(req.params.id), 'تعديل في رصيدك', `${amt} · ${req.body.note || ''}`, '/wallet');
  audit(req.user.id, 'balance_adjust', { id: req.params.id, amt });
  redirectMsg(res, `/admin/users/${req.params.id}`, 'تم تعديل الرصيد');
});

// ───── السحوبات ─────
r.get('/payouts', (req, res) => {
  const st = req.query.status || 'requested';
  const rows = q.all(`SELECT p.*, u.name, u.company, u.role FROM payouts p JOIN users u ON u.id = p.user_id ${st !== 'all' ? 'WHERE p.status = ?' : ''} ORDER BY p.id DESC LIMIT 300`, ...(st !== 'all' ? [st] : []));
  const due = q.all("SELECT id FROM users WHERE role IN ('marketer','factory') AND status = 'active'").filter(u => L.balance(u.id) > 0 && !L.nextPayoutDate(u.id)).length;
  res.send(layout(req, 'السحوبات', `
  <div class="card"><p>السحب كل <b>${num('payout_interval_days')}</b> أيام. ${due} حساب لديه رصيد وحان موعد سحبه.</p>
    <form method="post" action="/admin/payouts/run" class="inline">${csrfInput(req)}<button class="btn" data-confirm="إنشاء فواتير سحب لكل الحسابات المستحقة؟">إنشاء السحوبات المستحقة الآن</button></form>
    <a class="btn ghost" href="/admin/payouts.csv">تصدير التحويلات البنكية (CSV)</a></div>
  <div class="seg">${[['requested', 'في الانتظار'], ['paid', 'مدفوعة'], ['rejected', 'مرفوضة'], ['all', 'الكل']].map(([k, l]) => `<a class="${st === k ? 'on' : ''}" href="?status=${k}">${l}</a>`).join('')}</div>
  <div class="card">${table(['الفاتورة', 'المستفيد', 'المبلغ', 'RIB', 'الحالة', 'التاريخ', ''], rows.map(p => [`<a href="/wallet/invoice/${p.id}" dir="ltr">${h(p.invoice_no)}</a>`, `${h(p.company || p.name)}<br><small>${ROLE[p.role]}</small>`, `<b>${money(p.amount)}</b>`,
    `<small dir="ltr">${h(p.rib)}</small><br><small>${h(p.bank_name)} · ${h(p.account_holder)}</small>`, badge(PAYOUT_STATUS, p.status), date(p.requested_at),
    p.status === 'requested' ? `<form method="post" action="/admin/payouts/${p.id}" class="inline">${csrfInput(req)}<input name="note" placeholder="مرجع التحويل" class="w120"><button name="act" value="paid" class="btn sm">تم التحويل</button><button name="act" value="rejected" class="btn ghost sm danger" data-confirm="رفض السحب؟ المبلغ يرجع للرصيد">رفض</button></form>` : h(p.note || '')]), 'لا توجد سحوبات.')}</div>`));
});
r.post('/payouts/run', (req, res) => { const done = L.runDuePayouts(req.user.id); redirectMsg(res, '/admin/payouts', `تم إنشاء ${done.length} فاتورة سحب`); });
r.post('/payouts/:id', (req, res) => {
  try { L.markPayout(Number(req.params.id), req.body.act === 'paid' ? 'paid' : 'rejected', req.user.id, req.body.note); redirectMsg(res, '/admin/payouts', 'تم'); }
  catch (e) { redirectMsg(res, '/admin/payouts', e.message, true); }
});
r.get('/payouts.csv', (req, res) => {
  const rows = q.all("SELECT p.invoice_no, u.name, u.company, p.account_holder, p.bank_name, p.rib, p.amount FROM payouts p JOIN users u ON u.id = p.user_id WHERE p.status = 'requested' ORDER BY p.id");
  const esc = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
  res.type('text/csv').setHeader('Content-Disposition', 'attachment; filename="payouts.csv"');
  res.send('﻿' + ['invoice,name,company,account_holder,bank,rib,amount', ...rows.map(r => Object.values(r).map(esc).join(','))].join('\n'));
});

// ───── المدن وأثمنة التوصيل ─────
r.get('/cities', (req, res) => {
  const MKT = require('../markets'), mk = MKT.get(req.query.m || 'MA');
  const rows = q.all('SELECT * FROM cities WHERE market = ? ORDER BY name', mk.code);
  const tabs = `<div class="tabs">${MKT.all().filter(m => m.active || m.code === mk.code).map(m => `<a href="/admin/cities?m=${m.code}" class="${m.code === mk.code ? 'on' : ''}">${h(m.name)}</a>`).join('')}<a href="/admin/markets">الأسواق</a></div>`;
  res.send(layout(req, 'المدن وأثمنة التوصيل', tabs + `<p class="muted">الأثمنة بعملة ${h(mk.name)}: ${h(mk.symbol)}</p>` + `<div class="card hint">يُقتطع ثمن التوصيل من ربح المسوّق في كل طلبية مُسلَّمة. المرتجع مجاني (لا يُقتطع أي شيء). أدخل الأثمنة المتفق عليها مع ${h(setting('delivery_provider'))}.</div>
  <form method="post" action="/admin/cities?m=${mk.code}" class="card">${csrfInput(req)}<input type="hidden" name="market" value="${mk.code}">
  ${table(['المدينة', 'ثمن التوصيل', 'مفعلة', 'حذف'], rows.map(c => [`<input name="name_${c.id}" value="${h(c.name)}">`, `<input type="number" step="0.01" min="0" name="fee_${c.id}" value="${c.delivery_fee}" class="w80">${c.delivery_fee == 0 ? ' <span class="badge b-amber">حدد الثمن</span>' : ''}`, `<input type="checkbox" name="active_${c.id}" value="1"${c.active ? ' checked' : ''}>`, `<input type="checkbox" name="del_${c.id}" value="1">`]))}
  <div class="grid2"><label>إضافة مدن (سطر لكل مدينة، ويمكن "المدينة=الثمن")<textarea name="new" rows="3" placeholder="الدار البيضاء=35\nطنجة=40"></textarea></label>
  <label>تطبيق ثمن واحد على كل المدن (اختياري)<input type="number" step="0.01" name="all_fee"></label></div>
  <div class="actions"><button class="btn">حفظ</button></div></form>`));
});
r.post('/cities', (req, res) => {
  const b = req.body;
  tx(() => {
    const mkc = require('../markets').get(b.market || 'MA').code;
    for (const c of q.all('SELECT * FROM cities WHERE market = ?', mkc)) {
      if (b[`del_${c.id}`]) { q.run('DELETE FROM cities WHERE id = ?', c.id); continue; }
      q.run('UPDATE cities SET name = ?, delivery_fee = ?, active = ? WHERE id = ?', b[`name_${c.id}`] || c.name, b.all_fee !== '' && b.all_fee !== undefined ? Number(b.all_fee) : Number(b[`fee_${c.id}`]) || 0, b[`active_${c.id}`] ? 1 : 0, c.id);
    }
    for (const line of String(b.new || '').split('\n')) {
      const [name, fee] = line.split('=').map(s => s && s.trim());
      if (name) q.run('INSERT INTO cities(name, delivery_fee, market) VALUES (?,?,?) ON CONFLICT(name) DO UPDATE SET delivery_fee = excluded.delivery_fee', name, Number(fee) || 0, mkc);
    }
  });
  redirectMsg(res, '/admin/cities?m=' + (b.market || 'MA'), 'تم الحفظ');
});

// ───── الإعدادات والربط ─────
// ───── النسخة الاحتياطية والديسك ─────
r.get('/backup', (req, res) => {
  const fs = require('node:fs'), path = require('node:path'), { DATA_DIR } = require('../db');
  const last = JSON.parse(setting('last_backup') || '{}');
  let disk = null; try { const st = fs.statfsSync(DATA_DIR); disk = { total: st.blocks * st.bsize, free: st.bavail * st.bsize }; } catch {}
  const mb = n => (n / 1048576).toFixed(0) + ' MB';
  let dbSize = 0; try { dbSize = fs.statSync(process.env.DB_PATH || path.join(DATA_DIR, 'platform.db')).size; } catch {}
  const off = !!(process.env.BACKUP_S3_BUCKET || '').trim() && require('../storage').s3Enabled();
  res.send(layout(req, 'النسخة الاحتياطية', `<div class="card">
    <h3>آخر نسخة</h3><p>${last.at ? `${h(date(last.at))} · ${h(mb(last.size || 0))} · ${h(last.where || '')}` : 'مازال ما تصاوبات حتى نسخة. كتصاوب بوحدها دقيقة من بعد ما يشعل السيرفر، ومن بعد كل نهار.'}</p>
    <p class="muted">${off ? 'النسخة كتطلع كل نهار حتى للتخزين برا السيرفر.' : 'النسخة كتبقى غير فالسيرفر (آخر 3 أيام). باش تولي برا السيرفر، خاص bucket خاص فـ Cloudflare R2 ولا S3.'}</p>
    <a class="btn" href="/admin/backup/download">حمل نسخة دابا</a></div>
    <div class="card"><h3>الديسك</h3><p>${disk ? `فيه ${h(mb(disk.free))} خاويين من ${h(mb(disk.total))}` : 'ما قدرتش نقرا الديسك'} · قاعدة البيانات: ${h(mb(dbSize))}</p>
    ${disk && disk.free < disk.total * 0.2 ? '<p class="err">الديسك قريب يعمر: إلا عمر، الطلبيات الجداد ما غاديش يتسجلو.</p>' : ''}</div>`));
});
r.get('/backup/download', (req, res) => {
  const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
  const file = path.join(os.tmpdir(), `platform-${Date.now()}.db`);
  try { require('../backup').snapshot(file); } catch (e) { return redirectMsg(res, '/admin/backup', 'ما قدرتش نصاوب النسخة: ' + e.message, true); }
  audit('admin', 'backup_download', String(req.user.id));
  res.download(file, `tajer-backup-${new Date().toISOString().slice(0, 10)}.db`, () => fs.unlink(file, () => {}));
});
r.get('/settings', (req, res) => {
  const base = process.env.PUBLIC_URL || `${req.protocol}://${req.get('host')}`;
  const s = k => h(setting(k));
  const chk = k => setting(k) === '1' ? ' checked' : '';
  res.send(layout(req, 'الإعدادات والربط', `
  <form method="post" action="/admin/settings" class="card form">${csrfInput(req)}<h3>عام</h3><div class="grid2">
    <label>اسم المنصة<input name="platform_name" value="${s('platform_name')}"></label><label>الشعار النصي<input name="platform_tagline" value="${s('platform_tagline')}"></label>
    <label>العملة<input name="currency" value="${s('currency')}"></label><label>عدد محاولات الاتصال قبل الإلغاء<input type="number" name="max_call_attempts" value="${s('max_call_attempts')}"></label>
    <label>تنبيه المخزون عند بقاء<input type="number" name="low_stock_threshold" value="${s('low_stock_threshold')}"></label>
    <label class="check"><input type="checkbox" name="allow_registration" value="1"${chk('allow_registration')}> التسجيل مفتوح للمسوّقين والمصانع</label>
    <label class="check"><input type="checkbox" name="require_approval" value="1"${chk('require_approval')}> الحسابات الجديدة تحتاج تفعيل من الإدارة</label></div>
  <h3>السحب</h3><div class="grid2"><label>السحب كل (أيام)<input type="number" min="1" name="payout_interval_days" value="${s('payout_interval_days')}"></label><label>أقل مبلغ للسحب<input type="number" min="0" name="payout_min_amount" value="${s('payout_min_amount')}"></label></div>
  <h3>شركة التوصيل</h3><div class="grid2">
    <label>اسم الشركة<input name="delivery_provider" value="${s('delivery_provider')}"></label>
    <label>رابط الـ API الأساسي<input name="delivery_api_base" value="${s('delivery_api_base')}" dir="ltr" placeholder="من وثائق Assap"></label>
    <label>مسار إنشاء الشحنة<input name="delivery_create_path" value="${s('delivery_create_path')}" dir="ltr" placeholder="/api/parcels"></label>
    <label>مفتاح الـ API<input type="password" name="delivery_api_key" placeholder="${setting('delivery_api_key') ? '•••••• (محفوظ)' : 'غير محدد'}" autocomplete="off"></label></div>
  <label>ربط الحالات (سطر لكل حالة: نص الحالة عند الشركة=حالتنا: shipped أو delivered أو returned)<textarea name="delivery_status_map" rows="6" dir="ltr">${s('delivery_status_map')}</textarea></label>
  <div class="hint">رابط الـ Webhook الذي تعطيه لشركة التوصيل لكي تتحدث الحالات في اللحظة نفسها:<div class="copyrow"><input readonly dir="ltr" value="${h(base)}/hooks/delivery/${s('delivery_webhook_secret')}"><button type="button" class="btn sm" data-copy="${h(base)}/hooks/delivery/${s('delivery_webhook_secret')}">نسخ</button></div>
    <small>يقبل JSON فيه tracking_number (أو ref) و status. إذا لم يكن لديهم Webhook، يمكن إضافة تحديث دوري كل بضع دقائق بعد استلام الوثائق.</small></div>
  <h3>واتساب (اختياري)</h3><div class="grid2">
    <label class="check"><input type="checkbox" name="whatsapp_enabled" value="1"${chk('whatsapp_enabled')}> إرسال الإشعارات على واتساب</label>
    <label>Phone number ID (Meta)<input name="whatsapp_phone_id" value="${s('whatsapp_phone_id')}" dir="ltr"></label>
    <label>Access token<input type="password" name="whatsapp_api_token" placeholder="${setting('whatsapp_api_token') ? '•••••• (محفوظ)' : 'غير محدد'}" autocomplete="off"></label>
    <label>اسم النموذج المعتمد من Meta (للملخص كل ساعة)<input name="whatsapp_template" value="${s('whatsapp_template')}" dir="ltr" placeholder="nasij_update"><small class="muted">نموذج فيه متغير واحد {{1}}. بدونه تُرسل رسالة نصية عادية، ولا تصل إلا إذا راسلكم المسوّق خلال آخر 24 ساعة.</small></label>
    <label>لغة النموذج<input name="whatsapp_template_lang" value="${s('whatsapp_template_lang')}" dir="ltr" placeholder="ar"></label></div>
  <small class="muted">يحتاج رقم WhatsApp Business API. الرسائل التي تبدأ منكم تحتاج إلى نماذج معتمدة من Meta.</small>
  <h3>قواعد الإعلانات (يقرأها Claude ديال كل مسوّق)</h3><div class="grid2">
    <label>أقصى ثمن للنقرة CPC<input type="number" step="0.01" min="0" name="ad_cpc_max" value="${s('ad_cpc_max')}"></label>
    <label>أقل نسبة نقر CTR (%)<input type="number" step="0.1" min="0" name="ad_ctr_min" value="${s('ad_ctr_min')}"></label>
    <label>أقصى ثمن لألف ظهور CPM<input type="number" step="0.01" min="0" name="ad_cpm_max" value="${s('ad_cpm_max')}"></label>
    <label>أقل عدد ظهور قبل الحكم على الإعلان<input type="number" min="0" name="ad_min_impressions" value="${s('ad_min_impressions')}"></label>
    <label>عملة الإعلانات<input name="ad_currency" value="${s('ad_currency')}" dir="ltr"></label></div>
  <label>طريقة السكيلينغ (يطبّقها Claude فقط عندما يقول له المسوّق «سكيلي»)<textarea name="ad_scaling" rows="4" placeholder="اتركه فارغاً لاستعمال الطريقة الافتراضية">${s('ad_scaling')}</textarea></label>
  <label>قواعد إضافية (سطر لكل قاعدة)<textarea name="ad_extra_rules" rows="4">${s('ad_extra_rules')}</textarea></label>
  <small class="muted">Claude يقرأ هذه القيم في كل مرة قبل إطلاق أو تقييم إعلان، فأي تعديل هنا يصل لكل المسوّقين مباشرة. الإعلانات تُنشأ متوقفة ولا تُشغَّل إلا بعد موافقة المسوّق.</small>
  <h3>صفحات الهبوط والذكاء الاصطناعي والإعلانات</h3>
  <div class="hint">المفاتيح السرية تُضاف في متغيرات البيئة في لوحة الاستضافة (Render)، وليس هنا. هذه الحالة فقط:
    ${table(['المتغير', 'الاستعمال', 'الحالة'], ENV_STATUS.map(([k, use]) => [`<code dir="ltr">${k}</code>`, use, process.env[k] ? '<span class="badge b-green">موجود</span>' : '<span class="badge b-gray">غير موجود</span>']))}</div>
  <div class="grid2">
    <label>الدومين الأساسي للدومينات الفرعية<input name="lp_base_domain" value="${s('lp_base_domain')}" dir="ltr" placeholder="mypages.ma"><small class="muted">يحتاج سجل DNS من نوع * (wildcard) يشير إلى الخادم.</small></label>
    <label>من يدفع تكلفة الذكاء الاصطناعي<select name="ai_billing"><option value="platform" ${setting('ai_billing') === 'platform' ? 'selected' : ''}>المنصة</option><option value="marketer" ${setting('ai_billing') === 'marketer' ? 'selected' : ''}>تُخصم من رصيد المسوّق</option></select></label>
    <label>ثمن كتابة النص<input type="number" min="0" step="0.5" name="ai_price_text" value="${s('ai_price_text')}"></label>
    <label>ثمن الصورة<input type="number" min="0" step="0.5" name="ai_price_image" value="${s('ai_price_image')}"></label>
    <label>ثمن الفيديو<input type="number" min="0" step="0.5" name="ai_price_video" value="${s('ai_price_video')}"></label>
    <label>نموذج Claude للنصوص<input name="ai_text_model" value="${s('ai_text_model')}" dir="ltr"></label>
    <label>نسخة Meta Graph API<input name="ads_meta_api_version" value="${s('ads_meta_api_version')}" dir="ltr"></label>
  </div>
  <h4>Higgsfield (الصور والفيديو)</h4>
  <div class="grid2">
    <label>رابط الـ API<input name="hf_api_base" value="${s('hf_api_base')}" dir="ltr"></label>
    <label>مسار إرسال الطلب<input name="hf_submit_path" value="${s('hf_submit_path')}" dir="ltr"></label>
    <label>مسار حالة الطلب<input name="hf_status_path" value="${s('hf_status_path')}" dir="ltr"></label>
    <label>نموذج الصور<input name="hf_image_model" value="${s('hf_image_model')}" dir="ltr"></label>
    <label>نموذج الفيديو من صورة<input name="hf_video_model" value="${s('hf_video_model')}" dir="ltr"></label>
    <label>نموذج تبديل اللباس (Genjutsu)<input name="hf_swap_model" value="${s('hf_swap_model')}" dir="ltr"></label>
  </div>
  <label>شكل طلب الصور (JSON)<textarea name="hf_image_template" rows="3" dir="ltr">${s('hf_image_template')}</textarea></label>
  <label>شكل طلب الفيديو (JSON)<textarea name="hf_video_template" rows="3" dir="ltr">${s('hf_video_template')}</textarea></label>
  <label>شكل طلب تبديل اللباس (JSON)<textarea name="hf_swap_template" rows="3" dir="ltr">${s('hf_swap_template')}</textarea></label>
  <small class="muted">المتغيرات المتاحة: {{model}} {{prompt}} {{image_url}} {{video_url}}. أسماء النماذج تؤخذ من حسابك في Higgsfield.</small>
  ${(() => { const ds = q.all("SELECT d.host, u.name FROM domains d JOIN users u ON u.id = d.marketer_id WHERE d.kind = 'custom' AND d.verified = 1 ORDER BY d.id DESC LIMIT 50"); return ds.length ? `<h4>دومينات المسوّقين المتحقَّق منها</h4><p class="muted">أضف كل دومين في لوحة الاستضافة (Custom Domains) لتفعيل https.</p>${table(['الدومين', 'المسوّق'], ds.map(d => [`<code dir="ltr">${h(d.host)}</code>`, h(d.name)]))}` : ''; })()}
  <div class="actions"><button class="btn">حفظ الإعدادات</button></div></form>

  <div class="card"><h3>ربط Claude (تحكم كامل)</h3>
    <p>أضف هذا الرابط في Claude كـ Custom Connector (الإعدادات ← Connectors ← Add custom connector). بعد ذلك يستطيع Claude قراءة أي شيء في المنصة وتعديله: الطلبيات، المنتجات، المخزون، الحسابات، السحوبات، الإعدادات.</p>
    <div class="copyrow"><input readonly dir="ltr" value="${h(base)}/mcp/${s('api_token')}"><button type="button" class="btn sm" data-copy="${h(base)}/mcp/${s('api_token')}">نسخ</button></div>
    <p class="muted">ويوجد أيضاً API عادي: <code dir="ltr">${h(base)}/api/v1/…</code> بالرأس <code dir="ltr">Authorization: Bearer &lt;token&gt;</code>. الرابط يحتوي على المفتاح السري، فلا تشاركه مع أي أحد.</p>
    <form method="post" action="/admin/settings/rotate" class="inline">${csrfInput(req)}<button name="which" value="api_token" class="btn ghost sm" data-confirm="سيتوقف الرابط القديم. هل أنت متأكد؟">تغيير مفتاح Claude</button><button name="which" value="delivery_webhook_secret" class="btn ghost sm" data-confirm="سيتوقف رابط شركة التوصيل القديم. هل أنت متأكد؟">تغيير رابط شركة التوصيل</button></form></div>
  <div class="card"><h3>آخر العمليات</h3>${table(['من', 'العملية', 'التفاصيل', 'الوقت'], q.all('SELECT * FROM audit ORDER BY id DESC LIMIT 20').map(a => [h(a.actor), h(a.action), `<small dir="ltr" style="word-break:break-all">${h(String(a.detail).slice(0, 120))}</small>`, date(a.created_at)]))}</div>`));
});
const ENV_STATUS = [
  ['PUBLIC_URL', 'رابط المنصة العام (https)'], ['ANTHROPIC_API_KEY', 'كتابة نصوص الصفحات والإعلانات'], ['HIGGSFIELD_API_KEY', 'توليد الصور والفيديو'],
  ['S3_ENDPOINT', 'التخزين الخارجي للملفات'], ['S3_BUCKET', 'اسم الحاوية'], ['S3_ACCESS_KEY', 'مفتاح التخزين'], ['S3_SECRET', 'سر التخزين'], ['S3_PUBLIC_URL', 'رابط الملفات العام'],
  ['META_APP_ID', 'ربط حسابات Meta'], ['META_APP_SECRET', 'سر تطبيق Meta'], ['TIKTOK_APP_ID', 'ربط حسابات TikTok'], ['TIKTOK_APP_SECRET', 'سر تطبيق TikTok'], ['TOKEN_SECRET', 'تشفير رموز الإعلانات'],
];
const SETTING_KEYS = ['lp_base_domain', 'ai_billing', 'ai_price_text', 'ai_price_image', 'ai_price_video', 'ai_text_model', 'ads_meta_api_version', 'hf_api_base', 'hf_submit_path', 'hf_status_path', 'hf_image_model', 'hf_video_model', 'hf_swap_model', 'hf_image_template', 'hf_video_template', 'hf_swap_template', 'platform_name', 'platform_tagline', 'currency', 'max_call_attempts', 'low_stock_threshold', 'payout_interval_days', 'payout_min_amount', 'delivery_provider', 'delivery_api_base', 'delivery_create_path', 'delivery_status_map', 'whatsapp_phone_id', 'whatsapp_template', 'whatsapp_template_lang', 'ad_cpc_max', 'ad_ctr_min', 'ad_cpm_max', 'ad_min_impressions', 'ad_currency', 'ad_scaling', 'ad_extra_rules'];
r.post('/settings', (req, res) => {
  for (const k of SETTING_KEYS) if (req.body[k] !== undefined) setSetting(k, String(req.body[k]).trim());
  for (const k of ['allow_registration', 'require_approval', 'whatsapp_enabled']) setSetting(k, req.body[k] ? '1' : '0');
  for (const k of ['delivery_api_key', 'whatsapp_api_token']) if (req.body[k]) setSetting(k, req.body[k].trim());
  if (Number(setting('payout_interval_days')) < 1) setSetting('payout_interval_days', '1');
  if (!['platform', 'marketer'].includes(setting('ai_billing'))) setSetting('ai_billing', 'platform');
  const bd = setting('lp_base_domain').toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
  setSetting('lp_base_domain', /^([a-z0-9-]+\.)+[a-z]{2,}$/.test(bd) ? bd : '');
  audit(req.user.id, 'settings_save', '');
  redirectMsg(res, '/admin/settings', 'تم حفظ الإعدادات');
});
r.post('/settings/rotate', (req, res) => {
  if (['api_token', 'delivery_webhook_secret'].includes(req.body.which)) setSetting(req.body.which, L.genToken(req.body.which === 'api_token' ? 24 : 16));
  audit(req.user.id, 'rotate', req.body.which);
  redirectMsg(res, '/admin/settings', 'تم تغيير المفتاح');
});

// ───── صور العارضات (بموافقة مكتوبة) — يستعملها Claude ديال المسوّقين لتبديل اللباس فقط ─────
const S = require('../storage');
const fs = require('node:fs');
const talentUpload = require('multer')({
  storage: require('multer').diskStorage({ destination: S.UP, filename: (req, f, cb) => cb(null, `tmp-${Date.now()}-${L.genToken(6)}`) }),
  limits: { fileSize: 25 * 1024 * 1024, files: 31 },
  fileFilter: (req, f, cb) => cb(null, require('../safefile').okMime(f.mimetype, f.fieldname === 'consent_file' ? /^(image\/|application\/pdf)/ : /^image\//)),
});
r.get('/talent', (req, res) => {
  const rows = q.all('SELECT t.*, a.key, a.url FROM talent_photos t JOIN assets a ON a.id = t.asset_id ORDER BY t.id DESC');
  const active = rows.filter(t => t.active && t.consent).length;
  res.send(layout(req, 'صور العارضات', `
  <div class="card"><h3>إضافة صور</h3>
    <p>هذه الصور وحدها يستعملها Claude ديال المسوّقين ليلبس العارضة موديلاتنا (يبدّل اللباس فقط ويترك الوجه والجسم كما هما). أضف فقط صور فتيات وقّعن موافقة مكتوبة على استعمال صورهن في الإعلانات وصفحات البيع.</p>
    <form method="post" action="/admin/talent?_csrf=${h(req.csrf)}" enctype="multipart/form-data" class="form">
      <div class="grid2"><label>اسم العارضة (أو رمز)<input name="name" required maxlength="60"></label>
      <label>الصور (حتى 30)<input type="file" name="photos" accept="image/*" multiple required></label>
      <label>وثيقة الموافقة (اختياري: صورة أو PDF)<input type="file" name="consent_file" accept="image/*,application/pdf"></label>
      <label>ملاحظة عن الموافقة (اختياري)<input name="consent_note" maxlength="200" placeholder="مثلاً: عقد موقّع بتاريخ …، مدة الاستعمال …"></label></div>
      <label class="check"><input type="checkbox" name="consent" value="1" required> أؤكد أن هذه العارضة وقّعت موافقة مكتوبة على استعمال صورها وتعديل لباسها في الإعلانات وصفحات البيع</label>
      <div class="actions"><button class="btn">رفع</button></div>
    </form></div>
  <div class="card"><h3>الصور (${active} متاحة لـ Claude)</h3>
    ${rows.length ? `<div class="talent-grid">${rows.map(t => `<div class="t"><img src="${h(S.assetSrc(t))}" alt="" loading="lazy"><div><b>${h(t.name)}</b><br>
      ${t.active && t.consent ? badge({ on: ['متاحة', 'green'] }, 'on') : badge({ off: ['موقوفة', 'gray'] }, 'off')}
      ${t.consent_asset_id ? ' <a href="/admin/talent/consent/' + t.id + '">الموافقة</a>' : ''}<br>
      <form method="post" action="/admin/talent/${t.id}/toggle">${csrfInput(req)}<button class="btn ghost sm">${t.active ? 'إيقاف' : 'تفعيل'}</button></form>
      <form method="post" action="/admin/talent/${t.id}/delete">${csrfInput(req)}<button class="btn ghost sm" data-confirm="حذف هذه الصورة نهائياً؟">حذف</button></form></div></div>`).join('')}</div>`
      : '<div class="empty">لا توجد صور بعد.</div>'}</div>`));
});
r.post('/talent', talentUpload.fields([{ name: 'photos', maxCount: 30 }, { name: 'consent_file', maxCount: 1 }]), async (req, res, next) => {
  const photos = (req.files && req.files.photos) || [], cf = (req.files && req.files.consent_file || [])[0];
  const clean = () => { for (const f of [...photos, ...(cf ? [cf] : [])]) fs.rmSync(f.path, { force: true }); };
  const name = String(req.body.name || '').trim().slice(0, 60);
  if (req.body.consent !== '1' || !name || !photos.length) { clean(); return redirectMsg(res, '/admin/talent', 'أدخل الاسم والصور وأكّد الموافقة المكتوبة', true); }
  try {
    let consentId = null;
    if (cf) { // وثيقة الموافقة تبقى خاصة على الخادم: لا تُرفع للتخزين العام ولا تُفتح من رابط عام
      const key = require('node:crypto').randomBytes(16).toString('hex'), name = `consent-${key}${cf.mimetype === 'application/pdf' ? '.pdf' : ''}`;
      fs.renameSync(cf.path, path.join(S.UP, name));
      consentId = Number(q.run("INSERT INTO assets(owner_id, key, kind, source, file, mime, size, original_name) VALUES (?,?,'doc','consent',?,?,?,?)", req.user.id, key, name, cf.mimetype, cf.size || 0, cf.originalname || '').lastInsertRowid);
    }
    for (const f of photos) {
      const a = await S.saveAsset({ ownerId: req.user.id, kind: 'image', source: 'talent', filePath: f.path, mime: f.mimetype, originalName: f.originalname });
      q.run('INSERT INTO talent_photos(name, asset_id, consent, consent_note, consent_asset_id, active, created_by) VALUES (?,?,1,?,?,1,?)', name, a.id, String(req.body.consent_note || '').slice(0, 200), consentId, req.user.id);
    }
    audit(req.user.id, 'talent_add', `${name} ×${photos.length}`);
    redirectMsg(res, '/admin/talent', `أُضيفت ${photos.length} صورة`);
  } catch (e) { clean(); next(e); }
});
r.get('/talent/consent/:id', (req, res) => {
  const a = q.get('SELECT a.* FROM talent_photos t JOIN assets a ON a.id = t.consent_asset_id WHERE t.id = ?', req.params.id);
  if (!a) return res.status(404).end();
  const fp = path.join(S.UP, path.basename(a.file || ''));
  if (!a.file || !fs.existsSync(fp)) return res.status(404).end();
  res.set('Cache-Control', 'private, no-store');
  res.sendFile(fp);
});
r.post('/talent/:id/toggle', (req, res) => {
  q.run('UPDATE talent_photos SET active = 1 - active WHERE id = ?', req.params.id);
  redirectMsg(res, '/admin/talent', 'تم');
});
r.post('/talent/:id/delete', (req, res) => {
  q.run('DELETE FROM talent_photos WHERE id = ?', req.params.id);
  audit(req.user.id, 'talent_delete', String(req.params.id));
  redirectMsg(res, '/admin/talent', 'تم الحذف');
});

module.exports = r;
