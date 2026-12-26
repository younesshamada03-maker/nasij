'use strict';
// جناح الكوسميتيك: /beauty (التسجيل)، /beauty/app (البائع)، /admin/beauty (الإدارة)
const express = require('express');
const crypto = require('node:crypto');
const { q, setting, setSetting } = require('../db');
const { requireRole, hashPassword, createSession, destroySession } = require('../auth');
const { h, layout, money, csrfInput, redirectMsg, statusBadge } = require('../ui');
const L = require('../logic');
const B = require('../beauty');
const S = require('../storage');

const r = express.Router();
const noStore = res => res.setHeader('Cache-Control', 'no-store');
const isAjax = req => String(req.headers.accept || '').includes('application/json') || req.is('application/json');

// ───── صفحة التسجيل (عمومية) ─────
r.get('/beauty', (req, res) => {
  noStore(res);
  const u = req.user;
  res.send(B.render({ mode: 'join', products: B.clientProducts().map(p => ({ ...p, sl: 0 })),
    user: u ? { name: u.name, role: u.role } : null, csrf: req.csrf || '' }));
});
r.post('/beauty/join', (req, res) => {
  const b = req.body || {};
  const out = (code, o) => res.status(code).json(o);
  if (setting('allow_registration') !== '1') return out(403, { error: 'التسجيل مسدود دابا. تواصل مع الإدارة.' });
  const name = String(b.name || '').trim().slice(0, 80), phone = L.normPhone(b.phone), pw = String(b.password || '');
  if (name.length < 3) return out(400, { error: 'كتب الاسم الكامل' });
  if (!/^\d{6,}$/.test(phone)) return out(400, { error: 'كتب رقم الواتساب (غير الأرقام)' });
  if (pw.length < 8) return out(400, { error: 'كلمة السر خاصها 8 حروف ولا أكثر' });
  if (q.get('SELECT id FROM users WHERE phone = ?', phone)) return out(409, { error: 'هاد الرقم عندو حساب. دخل بيه من «عندي حساب».' });
  const wing = b.wing === 'clo' ? null : b.wing === 'both' ? 'both' : 'beauty';
  const exp = { 0: 'مبتدئ', 1: 'خدم شوية', 2: 'محترف' }[String(b.exp)] || '';
  const status = setting('require_approval') === '1' ? 'pending' : 'active';
  const ins = q.run('INSERT INTO users(role, name, phone, whatsapp, city, password_hash, status, wing) VALUES (?,?,?,?,?,?,?,?)',
    'marketer', name, phone, phone, String(b.city || '').slice(0, 60) || null, hashPassword(pw), status, wing);
  L.notifyRole('admin', 'بائع جديد فالكوسميتيك', `${name} · ${b.city || ''}${exp ? ' · ' + exp : ''}`, '/admin/users');
  if (status !== 'active') return out(200, { ok: true, go: '/login', pending: true });
  if (req.user) destroySession(req, res);
  createSession(res, Number(ins.lastInsertRowid), req.secure);
  out(200, { ok: true, go: wing === null ? '/m/welcome' : '/beauty/app#studio' });
});

// ───── التطبيق ديال البائع ─────
const seller = requireRole('marketer');
r.get('/beauty/app', seller, (req, res) => {
  noStore(res);
  const st = B.sellerState(req.user);
  res.send(B.render({ mode: 'app', products: B.clientProducts(), ...st, user: { name: req.user.name }, csrf: req.csrf || '', back: !!require('./hub').backAdmin(req) }));
});
r.get('/beauty/api/state', seller, (req, res) => { noStore(res); res.json(B.sellerState(req.user)); });
function uniqueSlug(name) {
  const base = String(name || 'brand').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 24) || 'brand';
  for (let i = 0; i < 20; i++) { const s = `${base}-${crypto.randomBytes(3).toString('hex')}`; if (!q.get('SELECT 1 FROM landing_pages WHERE slug = ?', s)) return s; }
  return `b-${crypto.randomBytes(6).toString('hex')}`;
}
// الهوية: كنقبلو غير الأرقام والنصوص القصار (الصفحة كتعاود تبنيها بنفس الحساب)
function cleanId(i) {
  const n = (v, max) => Math.max(0, Math.min(max, parseInt(v) || 0));
  const t = (v, len) => String(v || '').replace(/[<>"'`\\]/g, '').trim().slice(0, len);
  return { name: t(i && i.name, 14) || 'Brand', tag: t(i && i.tag, 26), pal: n(i && i.pal, 9), font: n(i && i.font, 5), lay: n(i && i.lay, 5), pat: n(i && i.pat, 3), pkc: n(i && i.pkc, 3), seed: t(i && i.seed, 40) };
}
function cleanPh(ph) {
  const out = {};
  for (const k of B.KINDS) if (ph && k in ph) out[k] = B.SETS.includes(ph[k]) ? ph[k] : null;
  return out;
}
r.post('/beauty/api/launch', seller, (req, res) => {
  const b = req.body || {};
  const p = B.byKey(b.pid);
  if (!p || p.status !== 'active') return res.status(400).json({ error: 'هاد المنتج ما بقاش متوفر' });
  const id = cleanId(b.id);
  const minP = Math.ceil(Number(p.wholesale_price) + B.num('beauty_del'));
  const price = Math.round(Number(b.price) || Number(p.suggested_price));
  if (price < minP) return res.status(400).json({ error: `الثمن خاصو يكون ${minP} درهم ولا أكثر (ثمن المنتج + التوصيل)` });
  if (price > 5000) return res.status(400).json({ error: 'الثمن كبير بزاف' });
  // نفس السمية على نفس المنتج عند بائع آخر: لا
  const taken = q.all("SELECT content_json FROM landing_pages WHERE style = 'beauty' AND product_id = ? AND marketer_id != ?", p.id, req.user.id)
    .some(l => { try { return String(JSON.parse(l.content_json).id.name).toLowerCase() === id.name.toLowerCase(); } catch { return false; } });
  if (taken) return res.status(409).json({ error: 'هاد السمية مستعملة عند بائع آخر فنفس المنتج. بدلها شوية.' });
  const tpl = b.tpl === 'list' ? 'list' : 'pdp';
  const content = { beauty: 1, pid: p.m.key, id, tpl, ph: cleanPh(b.ph) };
  const slug = uniqueSlug(id.name);
  const o = B.offers({ price }, p);
  const ins = q.run(`INSERT INTO landing_pages(marketer_id, product_id, slug, style, lang, title, content_json, media_json, price, compare_price, offer2_price, status)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,'published')`, req.user.id, p.id, slug, 'beauty', 'ar', `${id.name} · ${p.name}`, JSON.stringify(content), '[]', price, Math.round(price * 1.6 / 10) * 10 - 1, o.list[1].price);
  res.json({ ok: true, lp: Number(ins.lastInsertRowid), slug, url: `/p/${slug}`, abs: `${S.publicBase(req)}/p/${slug}` });
});
r.post('/beauty/api/lp/:id', seller, (req, res) => {
  const lp = q.get("SELECT * FROM landing_pages WHERE id = ? AND marketer_id = ? AND style = 'beauty'", Number(req.params.id), req.user.id);
  if (!lp) return res.status(404).json({ error: 'الصفحة ما كايناش' });
  const c = JSON.parse(lp.content_json || '{}'), b = req.body || {};
  if (b.tpl) c.tpl = b.tpl === 'list' ? 'list' : 'pdp';
  if (b.ph) c.ph = cleanPh(b.ph);
  if (b.status && ['published', 'paused'].includes(b.status)) q.run('UPDATE landing_pages SET status = ? WHERE id = ?', b.status, lp.id);
  q.run("UPDATE landing_pages SET content_json = ?, updated_at = datetime('now') WHERE id = ?", JSON.stringify(c), lp.id);
  res.json({ ok: true });
});

// ───── الإدارة ─────
const admin = requireRole('admin');
const SCI_HELP = 'السطر 1: علاش كيوقع المشكل. السطر 2: الجملة تحت العنوان. من بعد 4 سطور ديال المكونات: السمية | الدور القصير | كيفاش كيخدم';
function sciText(s) { return s && s.c ? [s.c, s.sub, ...(s.i || []).map(x => x.join(' | '))].join('\n') : ''; }
function sciParse(t) {
  const ls = String(t || '').split(/\r?\n/).map(x => x.trim()).filter(Boolean);
  if (ls.length < 3) return null;
  const i = ls.slice(2, 6).map(l => l.split('|').map(x => x.trim())).filter(x => x.length >= 3 && x[0]).map(x => [x[0], x[1], x.slice(2).join(' | ')]);
  return i.length >= 3 ? { c: ls[0], sub: ls[1], i } : null;
}
r.get('/admin/beauty', admin, (req, res) => {
  const base = S.publicBase(req);
  const ps = B.rows(true);
  const sold = Object.fromEntries(q.all("SELECT product_id, COUNT(*) c FROM landing_pages WHERE style = 'beauty' GROUP BY product_id").map(x => [x.product_id, x.c]));
  const ords = q.all("SELECT o.*, l.title lt FROM orders o JOIN landing_pages l ON l.id = o.lp_id WHERE l.style = 'beauty' ORDER BY o.id DESC LIMIT 40");
  const pend = q.get("SELECT COUNT(*) c FROM orders o JOIN landing_pages l ON l.id = o.lp_id WHERE l.style = 'beauty' AND o.sheet_sent = 0").c;
  const sellers = q.get("SELECT COUNT(*) c FROM users WHERE role = 'marketer' AND wing IN ('beauty','both')").c;
  const brands = q.get("SELECT COUNT(*) c FROM landing_pages WHERE style = 'beauty'").c;
  const feed = `${base}/beauty/feed/${setting('beauty_feed_token')}.csv`;
  res.send(layout(req, 'الكوسميتيك', `
  <div class="stats"><div class="stat"><span>البائعين فالكوسميتيك</span><b>${sellers}</b></div><div class="stat"><span>البراندات</span><b>${brands}</b></div>
    <div class="stat"><span>الطلبات</span><b>${q.get("SELECT COUNT(*) c FROM orders o JOIN landing_pages l ON l.id = o.lp_id WHERE l.style = 'beauty'").c}</b></div>
    <div class="stat"><span>ما تصيفطوش للشيت</span><b>${pend}</b></div></div>
  <div class="card"><p>صفحة التسجيل: <a href="/beauty" target="_blank">${h(base)}/beauty</a> · التطبيق ديال البائع: <a href="/beauty/app">/beauty/app</a></p></div>

  <form method="post" action="/admin/beauty/settings" class="card form">${csrfInput(req)}
    <h3>الحساب والـ Google Sheet</h3>
    <div class="grid2">
      <label>التوصيل للكولي (درهم)<input name="del" inputmode="numeric" value="${h(setting('beauty_del'))}"></label>
      <label>ثمن الطلب (lead) (درهم)<input name="lead" inputmode="numeric" value="${h(setting('beauty_lead'))}"></label>
      <label>ثمن المنتج الزايد فصفحة الشكر (درهم)<input name="upsell" inputmode="numeric" value="${h(setting('beauty_upsell'))}"></label>
      <label>رابط Apps Script ديال الشيت<input name="sheet_url" dir="ltr" placeholder="https://script.google.com/macros/s/.../exec" value="${h(setting('beauty_sheet_url'))}"></label>
    </div>
    <div class="actions"><button class="btn">حفظ</button></div>
  </form>
  <details class="card"><summary><b>كيفاش تربط الشيت (مرة وحدة)</b></summary>
    <ol>
      <li>صاوب Google Sheet جديد فالحساب ديالك، ومن القائمة: <b>Extensions → Apps Script</b>.</li>
      <li>مسح الكود اللي كاين، ولصق هاد الكود، ومن بعد Save:</li>
    </ol>
    <pre dir="ltr" style="white-space:pre-wrap;font-size:12px;background:#0b1020;color:#e5e7eb;padding:12px;border-radius:10px">${h(B.SCRIPT(setting('beauty_sheet_secret')))}</pre>
    <ol start="3">
      <li><b>Deploy → New deployment</b> → النوع <b>Web app</b> → Execute as: <b>Me</b> → Who has access: <b>Anyone</b> → Deploy، ووافق على الصلاحيات.</li>
      <li>نسخ الرابط اللي كيسالي بـ <code>/exec</code> ولصقو فالخانة الفوق، ومن بعد «حفظ» و«جرب».</li>
      <li>من بعد ربط نفس الشيت مع الحساب ديالك عند المورد (Google Sheets).</li>
    </ol>
    <p class="muted">بديل بلا كود: فالشيت كتب فالخانة A1: <code dir="ltr">=IMPORTDATA("${h(feed)}")</code> (كيتجدد بوحدو كل ساعة تقريبا). هاد الرابط سري، ما تعطيه لحد.</p>
  </details>
  <div class="card row" style="gap:8px;flex-wrap:wrap">
    <form method="post" action="/admin/beauty/sheet/test">${csrfInput(req)}<button class="btn ghost">جرب الشيت</button></form>
    <form method="post" action="/admin/beauty/sheet/push">${csrfInput(req)}<button class="btn ghost">صيفط الطلبات اللي باقين (${pend})</button></form>
    <a class="btn ghost" href="/beauty/feed/${h(setting('beauty_feed_token'))}.csv">تحميل الطلبات CSV</a>
  </div>

  <h3>البائعين</h3>
  <div class="card"><table class="tbl"><thead><tr><th>البائع</th><th>المدينة</th><th>البراندات</th><th>الطلبات</th><th>توصلو</th><th></th></tr></thead><tbody>
  ${q.all(`SELECT u.*, (SELECT COUNT(*) FROM landing_pages l WHERE l.marketer_id = u.id AND l.style = 'beauty') nb,
      (SELECT COUNT(*) FROM orders o JOIN landing_pages l ON l.id = o.lp_id WHERE o.marketer_id = u.id AND l.style = 'beauty') no,
      (SELECT COUNT(*) FROM orders o JOIN landing_pages l ON l.id = o.lp_id WHERE o.marketer_id = u.id AND l.style = 'beauty' AND o.status = 'delivered') nd
    FROM users u WHERE u.role = 'marketer' AND (u.wing IN ('beauty','both') OR EXISTS (SELECT 1 FROM landing_pages l WHERE l.marketer_id = u.id AND l.style = 'beauty')) ORDER BY u.id DESC LIMIT 200`).map(u => `<tr>
    <td>${h(u.name)}<br><small dir="ltr">${h(u.phone || '')}</small></td><td>${h(u.city || '')}</td><td>${u.nb}</td><td>${u.no}</td><td>${u.nd}</td>
    <td>${u.status === 'active' ? `<form method="post" action="/admin/as/${u.id}">${csrfInput(req)}<button class="btn ghost sm">دخل كـ ${h(u.name.split(' ')[0])}</button></form>` : `<small class="muted">${h(u.status)}</small>`}</td></tr>`).join('') || '<tr><td colspan="6" class="muted">ما زال حتى بائع.</td></tr>'}
  </tbody></table></div>
  <div class="card"><h3>البراندات</h3><table class="tbl"><thead><tr><th>البراند</th><th>البائع</th><th>الثمن</th><th>الزيارات</th><th>الطلبات</th><th></th></tr></thead><tbody>
  ${q.all("SELECT l.*, u.name un FROM landing_pages l JOIN users u ON u.id = l.marketer_id WHERE l.style = 'beauty' ORDER BY l.id DESC LIMIT 100").map(l => `<tr><td>${h(l.title)}</td><td>${h(l.un)}</td><td>${money(l.price)}</td><td>${l.views}</td><td>${l.orders_count}</td><td><a href="/p/${h(l.slug)}" target="_blank">الصفحة</a></td></tr>`).join('') || '<tr><td colspan="6" class="muted">ما زال حتى براند.</td></tr>'}
  </tbody></table></div>

  <h3>المنتجات والأثمنة (مؤقتة)</h3>
  <p class="muted">ثمن المنتج هو اللي كيخلص البائع على كل كولي توصل. الثمن المقترح هو اللي كيبان فالكتالوغ. نسبة التوصيل تقدير كيبان للبائع فالحساب.</p>
  ${ps.map(p => `<form method="post" action="/admin/beauty/p/${p.id}" class="card form">${csrfInput(req)}
    <div class="row sp"><b>${h(p.name)}</b><span class="muted">${h(B.PROB[p.category] || p.category)} · ${h(p.code)} · ${sold[p.id] || 0} براند</span></div>
    <div class="grid2" style="grid-template-columns:repeat(auto-fit,minmax(150px,1fr))">
      <label>السمية<input name="name" value="${h(p.name)}"></label>
      <label>ثمن المنتج<input name="buy" inputmode="decimal" value="${h(p.wholesale_price)}"></label>
      <label>الثمن المقترح<input name="sell" inputmode="decimal" value="${h(p.suggested_price)}"></label>
      <label>نسبة التوصيل %<input name="dr" inputmode="numeric" value="${Math.round((Number(p.m.dr) || 0) * 100)}"></label>
      <label>المرجع عند المورد<input name="ss_ref" dir="ltr" value="${h(p.m.ss_ref || '')}"></label>
      <label>الحالة<select name="status"><option value="active"${p.status === 'active' ? ' selected' : ''}>كيبان</option><option value="hidden"${p.status !== 'active' ? ' selected' : ''}>مخبي</option></select></label>
    </div>
    <label class="chk"><input type="checkbox" name="win" value="1"${p.m.win ? ' checked' : ''}> وينر</label>
    <label class="chk"><input type="checkbox" name="sci_ok" value="1"${p.m.sci_ok ? ' checked' : ''}> المكونات تأكدو من الورقة التقنية ديال المورد</label>
    <details><summary>النص العلمي (اختياري)</summary><label>${h(SCI_HELP)}<textarea name="sci" rows="6" placeholder="خليه خاوي باش يبقى النص الحالي">${h(sciText(p.m.sci))}</textarea></label></details>
    <div class="actions"><button class="btn sm">حفظ</button></div></form>`).join('')}

  <h3>آخر الطلبات</h3>
  <div class="card"><table class="tbl"><thead><tr><th>الرقم</th><th>الزبون</th><th>المدينة</th><th>البراند</th><th>المجموع</th><th>الحالة</th><th>الشيت</th></tr></thead><tbody>
  ${ords.map(o => `<tr><td><a href="/admin/orders/${o.id}">${h(o.ref)}</a></td><td>${h(o.customer_name)}<br><small dir="ltr">${h(o.phone)}</small></td><td>${h(o.city)}</td><td>${h(o.lt)}</td><td>${money(o.total_price)}</td><td>${statusBadge(o.status)}</td>
    <td>${o.sheet_sent ? '✓' : `<small class="muted">${h(o.sheet_error || 'باقي')}</small>`}</td></tr>`).join('') || '<tr><td colspan="7" class="muted">ما كاين حتى طلب دابا.</td></tr>'}
  </tbody></table></div>`));
});
r.post('/admin/beauty/settings', admin, (req, res) => {
  const b = req.body;
  for (const k of ['del', 'lead', 'upsell']) if (b[k] !== undefined && !isNaN(Number(b[k]))) setSetting('beauty_' + k, String(Math.max(0, Number(b[k]))));
  const url = String(b.sheet_url || '').trim();
  if (url && !/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(url)) return redirectMsg(res, '/admin/beauty', 'الرابط خاصو يكون ديال Apps Script وكيسالي بـ /exec', true);
  setSetting('beauty_sheet_url', url);
  redirectMsg(res, '/admin/beauty', 'تحفظ');
});
r.post('/admin/beauty/p/:id', admin, (req, res) => {
  const p = q.get("SELECT * FROM products WHERE id = ? AND stage = 'beauty'", Number(req.params.id));
  if (!p) return redirectMsg(res, '/admin/beauty', 'المنتج ما كاينش', true);
  const b = req.body, m = B.meta(p);
  const buy = Number(b.buy), sell = Number(b.sell);
  if (!(buy >= 0) || !(sell > 0)) return redirectMsg(res, '/admin/beauty', 'الأثمنة خاصها تكون أرقام', true);
  m.dr = Math.max(0, Math.min(100, Number(b.dr) || 0)) / 100;
  m.win = b.win ? 1 : 0; m.sci_ok = b.sci_ok ? 1 : 0; m.ss_ref = String(b.ss_ref || '').trim().slice(0, 60);
  if (String(b.sci || '').trim()) { const s = sciParse(b.sci); if (!s) return redirectMsg(res, '/admin/beauty', 'النص العلمي: خاص سطر السبب، سطر العنوان، و3 مكونات على الأقل (السمية | الدور | الشرح)', true); m.sci = s; }
  else delete m.sci;
  q.run('UPDATE products SET name = ?, wholesale_price = ?, factory_price = ?, suggested_price = ?, status = ?, beauty_json = ? WHERE id = ?',
    String(b.name || p.name).trim().slice(0, 80) || p.name, buy, buy, sell, b.status === 'hidden' ? 'hidden' : 'active', JSON.stringify(m), p.id);
  redirectMsg(res, '/admin/beauty', `تحفظ: ${p.name}`);
});
r.post('/admin/beauty/sheet/test', admin, async (req, res) => {
  const url = setting('beauty_sheet_url');
  if (!url) return redirectMsg(res, '/admin/beauty', 'زيد رابط Apps Script الأول', true);
  try {
    const rr = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, redirect: 'follow', signal: AbortSignal.timeout(20000),
      body: JSON.stringify({ secret: setting('beauty_sheet_secret'), headers: B.HEAD, rows: [] }) });
    const t = (await rr.text()).trim();
    if (/^ok/.test(t)) return redirectMsg(res, '/admin/beauty', 'الشيت مربوط ✓ (السطر ديال العناوين تزاد إلا كان الشيت خاوي)');
    redirectMsg(res, '/admin/beauty', t === 'no' ? 'الشيت جاوب ولكن الكود السري ماشي هو. عاود لصق الكود من هاد الصفحة.' : `الشيت ما جاوبش مزيان (${rr.status}). تأكد من Deploy و Anyone.`, true);
  } catch (e) { redirectMsg(res, '/admin/beauty', 'ما قدرناش نوصلو للشيت: ' + String(e.message).slice(0, 80), true); }
});
r.post('/admin/beauty/sheet/push', admin, async (req, res) => {
  const x = await B.pushPending();
  redirectMsg(res, '/admin/beauty', `تصيفطو ${x.ok}${x.bad ? ` · ما تصيفطوش ${x.bad}: ${String(x.err || '').slice(0, 60)}` : ''}`, !!x.bad && !x.ok);
});
// الطلبات CSV للشيت (IMPORTDATA)، بالرمز السري
r.get('/beauty/feed/:token.csv', (req, res) => {
  const t = String(setting('beauty_feed_token') || '');
  if (!t || String(req.params.token).length !== t.length || !crypto.timingSafeEqual(Buffer.from(String(req.params.token)), Buffer.from(t))) return res.status(404).end();
  noStore(res);
  res.type('text/csv; charset=utf-8').send(B.csvFeed());
});

module.exports = r;
