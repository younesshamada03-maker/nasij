'use strict';
// المتجر: رابط واحد فيه كل منتجات البائع (تعاونية، مصنع، أو مسوّق)، وكل منتج عندو صفحة بيع ديالو
const express = require('express');
const crypto = require('node:crypto');
const { q, setting, audit } = require('../db');
const { requireRole } = require('../auth');
const { h, layout, csrfInput, redirectMsg, table } = require('../ui');
const MK = require('../markets');

const pub = express.Router();
const me = express.Router();
me.use(requireRole('marketer', 'factory'));

const slugify = s => String(s || '').toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_]+/g, '-').replace(/-+/g, '-').slice(0, 30);

// صفحات المنتجات ديال التعاونية/المصنع: كتتصاوب أوتوماتيكياً بنص المنتج وصوره، وبالثمن المقترح
function ensureProductPages(user) {
  if (user.role !== 'factory') return 0;
  const AI = require('../ai'), LN = require('../launch');
  let n = 0;
  for (const p of q.all("SELECT * FROM products WHERE owner_id = ? AND owner_type = 'factory' AND status = 'active'", user.id)) {
    if (q.get('SELECT id FROM landing_pages WHERE marketer_id = ? AND product_id = ?', user.id, p.id)) continue;
    const media = LN.libraryMedia(p.id, 'ar');
    if (!media.length) continue;
    const c = AI.fallbackContent(p, 'ar');
    c.brand = user.store_name || user.company || user.name; c.sticky = true; c.animate = true;
    const price = Number(p.suggested_price) || Math.round((Number(p.wholesale_price) || Number(p.factory_price)) * 1.5);
    const slug = `${slugify(p.code || p.name) || 'p'}-${crypto.randomBytes(3).toString('hex')}`;
    q.run(`INSERT INTO landing_pages(marketer_id, product_id, slug, style, lang, title, content_json, media_json, price, status) VALUES (?,?,?,?,?,?,?,?,?, 'published')`,
      user.id, p.id, slug, 'minimal', 'ar', c.headline || p.name, JSON.stringify(c), JSON.stringify(media), price);
    n++;
  }
  return n;
}

me.get('/', (req, res) => {
  const u = q.get('SELECT * FROM users WHERE id = ?', req.user.id);
  const made = u.store_on ? ensureProductPages(u) : 0;
  const pages = q.all("SELECT l.*, p.name pname, p.market FROM landing_pages l JOIN products p ON p.id = l.product_id WHERE l.marketer_id = ? ORDER BY l.id DESC", u.id);
  const base = require('../storage').publicBase(req);
  const link = u.store_slug ? `${base}/store/${u.store_slug}` : '';
  res.send(layout(req, 'متجري', `
  <div class="card"><p>رابط واحد فيه كل ${u.role === 'factory' ? 'منتجاتك' : 'صفحاتك المنشورة'}. تحطه فالبيو ديال إنستغرام وتيك توك، والزبون كيختار المنتج وكيطلب بالدفع عند الاستلام.</p>
    ${link && u.store_on ? `<div class="copyrow"><input readonly value="${h(link)}" dir="ltr"><a class="btn sm" href="${h(link)}" target="_blank" rel="noopener">فتح</a></div>` : ''}
    ${made ? `<p class="ok">تصاوبو ${made} صفحة جديدة لمنتجاتك.</p>` : ''}</div>
  <form method="post" action="/mystore" class="card form">${csrfInput(req)}
    <div class="grid2"><label>اسم المتجر<input name="store_name" required value="${h(u.store_name || u.company || u.name)}"></label>
    <label>الرابط <small dir="ltr">/store/…</small><input name="store_slug" dir="ltr" required value="${h(u.store_slug || slugify(u.company || u.name) || 'store-' + u.id)}" pattern="[a-z0-9-]{3,30}"></label></div>
    <label>تعريف قصير<textarea name="store_bio" rows="2" placeholder="${u.role === 'factory' ? 'مثلاً: تعاونية نسائية لزيت الأركان من تارودانت' : 'مثلاً: موديلات نسائية راقية بالدفع عند الاستلام'}">${h(u.store_bio || '')}</textarea></label>
    <label class="check"><input type="checkbox" name="store_on" value="1"${u.store_on ? ' checked' : ''}> المتجر مفتوح للزبناء</label>
    <button class="btn">حفظ</button></form>
  <div class="card"><h3>المنتجات فالمتجر</h3>${table(['المنتج', 'الثمن', 'الحالة', ''], pages.map(l => [h(l.pname), `${l.price} ${h(MK.get(l.market).symbol)}`, l.status === 'published' ? '<span class="badge b-green">ظاهر</span>' : '<span class="badge b-gray">مخفي</span>',
    u.role === 'marketer' ? `<a href="/m/lp/${l.id}">تعديل</a>` : `<form method="post" action="/mystore/page/${l.id}" class="inline">${csrfInput(req)}<input type="number" name="price" value="${l.price}" class="w80" min="1" step="1"><button class="btn sm ghost" name="op" value="price">الثمن</button><button class="btn sm ghost" name="op" value="${l.status === 'published' ? 'hide' : 'show'}">${l.status === 'published' ? 'إخفاء' : 'إظهار'}</button></form>`]),
    u.role === 'factory' ? 'زيد منتجاتك وتقبلهم الإدارة، ومن بعد كتظهر هنا.' : 'انشر صفحة من «إطلاقاتي» وكتظهر هنا.')}</div>`));
});
me.post('/', (req, res) => {
  const b = req.body, slug = String(b.store_slug || '').toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 30);
  if (slug.length < 3) return redirectMsg(res, '/mystore', 'الرابط خاصو 3 حروف لاتينية على الأقل', true);
  if (q.get('SELECT id FROM users WHERE store_slug = ? AND id != ?', slug, req.user.id) || ['admin', 'login', 'new'].includes(slug)) return redirectMsg(res, '/mystore', 'هاد الرابط مستعمل، اختار آخر', true);
  q.run('UPDATE users SET store_name = ?, store_slug = ?, store_bio = ?, store_on = ? WHERE id = ?', String(b.store_name || '').trim().slice(0, 60), slug, String(b.store_bio || '').trim().slice(0, 300), b.store_on ? 1 : 0, req.user.id);
  audit(req.user.id, 'store_saved', { slug });
  redirectMsg(res, '/mystore', 'تم الحفظ');
});
me.post('/page/:id', (req, res) => {
  const l = q.get('SELECT * FROM landing_pages WHERE id = ? AND marketer_id = ?', req.params.id, req.user.id);
  if (!l || req.user.role !== 'factory') return res.status(404).end();
  if (req.body.op === 'price') q.run("UPDATE landing_pages SET price = ?, updated_at = datetime('now') WHERE id = ?", Math.max(1, Number(req.body.price) || l.price), l.id);
  if (req.body.op === 'hide') q.run("UPDATE landing_pages SET status = 'paused' WHERE id = ?", l.id);
  if (req.body.op === 'show') q.run("UPDATE landing_pages SET status = 'published' WHERE id = ?", l.id);
  redirectMsg(res, '/mystore', 'تم');
});

// ───────── الصفحة العمومية للمتجر ─────────
const CSS = `*{box-sizing:border-box}body{margin:0;font-family:'Tajawal',system-ui,sans-serif;background:#faf7f2;color:#1f1a14}a{color:inherit}
.top{background:#1f1a14;color:#f6efe3;padding:28px 18px 22px;text-align:center}.top h1{margin:0 0 6px;font-size:clamp(1.6rem,5vw,2.4rem)}.top p{margin:0 auto;max-width:560px;opacity:.85;line-height:1.7}
.trust{display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin-top:14px}.trust span{background:rgba(255,255,255,.1);border-radius:99px;padding:6px 12px;font-size:.85rem}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:14px;max-width:1100px;margin:22px auto;padding:0 14px}
@media(min-width:760px){.grid{grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:20px}}
.it{background:#fff;border-radius:16px;overflow:hidden;text-decoration:none;box-shadow:0 4px 18px rgba(31,26,20,.07);display:flex;flex-direction:column;transition:transform .2s}.it:hover{transform:translateY(-3px)}
.it .im{aspect-ratio:4/5;background:#eee6d8 center/cover no-repeat}.it .b{padding:12px 12px 14px;display:flex;flex-direction:column;gap:6px;flex:1}.it b{font-size:1rem;line-height:1.4}
.it .pr{font-weight:800;color:#a2672b;font-size:1.1rem}.it s{color:#9a8f80;font-weight:400;font-size:.9rem;margin-inline-start:6px}.it .go{margin-top:auto;background:#1f1a14;color:#fff;text-align:center;border-radius:10px;padding:9px;font-weight:700}
.empty{text-align:center;padding:60px 20px;color:#7a6f60}.ft{text-align:center;color:#9a8f80;font-size:.85rem;padding:24px}`;
pub.get('/store/:slug', (req, res) => {
  const u = q.get('SELECT * FROM users WHERE store_slug = ? AND store_on = 1 AND status = \'active\'', String(req.params.slug).toLowerCase());
  if (!u) return res.status(404).send('<!doctype html><meta charset="utf-8"><p style="font-family:sans-serif;text-align:center;margin-top:20vh">المتجر غير موجود</p>');
  const LND = require('./landing');
  const pages = q.all(`SELECT l.*, p.market FROM landing_pages l JOIN products p ON p.id = l.product_id WHERE l.marketer_id = ? AND l.status = 'published' AND p.status = 'active'
    AND EXISTS (SELECT 1 FROM variants v WHERE v.product_id = p.id AND v.stock > 0) ORDER BY l.orders_count DESC, l.id DESC LIMIT 120`, u.id);
  const items = pages.map(l => {
    const m = LND.resolveMedia(l, req).find(x => x.type === 'image');
    const c = JSON.parse(l.content_json || '{}');
    const sym = MK.symbol(l.market, l.lang);
    return `<a class="it" href="/p/${h(l.slug)}"><div class="im" style="background-image:url('${h(m ? m.src : '')}')"></div><div class="b"><b>${h(c.headline || l.title)}</b>
      <span class="pr">${l.price} ${h(sym)}${l.compare_price > l.price ? `<s>${l.compare_price} ${h(sym)}</s>` : ''}</span><span class="go">${l.lang === 'fr' ? 'Commander' : 'اطلب الآن'}</span></div></a>`;
  }).join('');
  res.setHeader('Cache-Control', 'no-store');
  res.send(`<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${h(u.store_name || u.company || u.name)}</title><meta name="description" content="${h(u.store_bio || '')}">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Tajawal:wght@400;700;800&display=swap"><style>${CSS}</style></head><body>
<header class="top"><h1>${h(u.store_name || u.company || u.name)}</h1>${u.store_bio ? `<p>${h(u.store_bio)}</p>` : ''}
<div class="trust"><span>الدفع عند الاستلام</span><span>التوصيل لجميع المدن</span>${u.whatsapp ? `<a href="https://wa.me/${h(String(u.whatsapp).replace(/\D/g, ''))}"><span>واتساب</span></a>` : ''}</div></header>
${items ? `<main class="grid">${items}</main>` : '<p class="empty">لا توجد منتجات متاحة حالياً.</p>'}
<p class="ft">${h(setting('platform_name') || 'Tajer AI BKlika')}</p></body></html>`);
});

module.exports = { pub, me, ensureProductPages };
