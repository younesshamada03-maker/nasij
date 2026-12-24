'use strict';
// النسخة 2 ديال ستورات الوكالة: كتبة بالفصحى، فئات، فيديوهات، والعلم مع المصادر لكل منتوج.
// كتخدم ملي يكون data.v === 2 (أول كليان: مناحل المغرب). النسخة 1 (ستور أركان التجربة) بقات كيف ما هي.
const fs = require('node:fs');
const path = require('node:path');

const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = n => `${Number(n).toLocaleString('fr-MA')} درهم`;

const UI2 = {
  from: 'ابتداءً من', add: 'أضف إلى السلة', added: 'أُضيف', order: 'السلة', now: 'اطلب الآن', cur: 'درهم', size: 'الحجم', qty: 'الكمية',
  empty: 'سلتك فارغة', sub: 'المجموع', ship: 'التوصيل', free: 'مجاني', total: 'الإجمالي', name: 'الاسم الكامل', phone: 'رقم الهاتف', city: 'المدينة',
  address: 'العنوان', country: 'البلد (إن كنت خارج المغرب)', note: 'ملاحظة (اختياري)', confirm: 'تأكيد الطلب', cod: 'تدفع نقدًا عند استلام الطلب',
  thanks: 'شكرًا لك، وصلنا طلبك', thanksSub: 'سنتصل بك لتأكيد الطلب والعنوان قبل الإرسال.', num: 'رقم الطلب', back: 'العودة إلى المتجر',
  wa: 'اسألنا عبر واتساب', err: 'حدث خطأ، حاول مرة أخرى', close: 'إغلاق', all: 'الكل', freeLeft: 'أضف {x} ليصبح التوصيل مجانيًا', freeOk: 'التوصيل مجاني',
  sub2: 'اشتراك', save: 'وفّر', science: 'ماذا تقول الدراسات', comp: 'التركيب', use: 'طريقة الاستعمال', caution: 'تنبيه', why: 'لماذا تختاره',
  includes: 'ما في الباقة', related: 'من الفئة نفسها', sources: 'المراجع العلمية', faq: 'أسئلة يطرحها عملاؤنا', source: 'المصدر', shop: 'المنتجات',
  watch: 'من وحدتنا', delivery: 'التوصيل والدفع', sample: 'متجر تجريبي: بعض المعلومات بانتظار تأكيد التعاونية', menu: 'القائمة', qtyq: 'المنتجات والكميات',
};

function mediaUrl(s, file) {
  if (!file) return '';
  const f = path.basename(String(file));
  const fp = path.join(require('../routes/wakala-store').IMG, s.slug, f);
  return fs.existsSync(fp) ? `/wakala/s/${s.slug}/m/${encodeURIComponent(f)}?v=${Math.floor(fs.statSync(fp).mtimeMs / 1000)}` : '';
}
const imgOf = (s, key) => mediaUrl(s, key + '.jpg');
function pic(s, key, alt, cls, eager) {
  const u = imgOf(s, key);
  return u ? `<img class="${cls || ''}" src="${u}" alt="${esc(alt)}"${eager ? ' fetchpriority="high"' : ' loading="lazy"'} decoding="async">`
    : `<span class="${cls || ''} ph" role="img" aria-label="${esc(alt)}"></span>`;
}
// فيديو صامت كيدور: كيتحمّل ويخدم غير ملي يبان فالشاشة (store2.js)، والهيرو كيبدا دغيا
function vid(s, key, cls, hero) {
  const v = mediaUrl(s, key + '.mp4'), p = imgOf(s, key);
  if (!v) return p ? `<img class="${cls}" src="${p}" alt="" loading="lazy">` : `<span class="${cls} ph"></span>`;
  return hero ? `<video class="${cls}" src="${v}"${p ? ` poster="${p}"` : ''} autoplay muted loop playsinline preload="auto" aria-hidden="true"></video>`
    : `<video class="${cls}" data-src="${v}"${p ? ` poster="${p}"` : ''} muted loop playsinline preload="none" aria-hidden="true"></video>`;
}
const pct = z => z.old && z.old > z.price ? Math.round((1 - z.price / z.old) * 100) : 0;
const minZ = p => p.sizes.reduce((a, z) => (z.price < a.price ? z : a), p.sizes[0]);

function evid(d, list) {
  return `<ol class="ev">${list.map(x => { const r = x.r && d.refs[x.r];
    return `<li><p>${esc(x.t)}</p>${r ? `<a class="src" href="${esc(r.url)}" target="_blank" rel="noopener nofollow">${esc(UI2.source)}: ${esc(r.t)}</a>` : ''}</li>`; }).join('')}</ol>`;
}

function shell(s, title, body, extra) {
  const d = s.d, base = `/wakala/s/${s.slug}`, u = UI2;
  const prods = d.products.map(p => ({ id: p.id, name: p.name, sizes: p.sizes.map(z => ({ l: z.l, price: z.price })), img: imgOf(s, p.img), pack: !!p.free_ship }));
  const fee = d.delivery && d.delivery.fee == null ? 0 : (d.delivery.fee || 0);
  return `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${esc(title)}</title><meta name="robots" content="${d.sample && d.sample.length ? 'noindex' : 'index'}"><meta name="theme-color" content="#16261d">
<meta name="description" content="${esc(d.hero.sub)}"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(d.hero.sub)}">${imgOf(s, d.hero.video) ? `<meta property="og:image" content="${imgOf(s, d.hero.video)}">` : ''}
<link rel="preload" href="/static/wakala/fonts/ReemKufi-700-arabic.woff2" as="font" type="font/woff2" crossorigin><link rel="stylesheet" href="/static/wakala/fonts/fonts.css?v=2">
<link rel="stylesheet" href="/static/wakala/store2.css?v=1">${extra && extra.head || ''}</head>
<body class="v2">
<a class="skip" href="#main">انتقل إلى المحتوى</a>
${d.sample && d.sample.length ? `<div class="sample">${esc(u.sample)}</div>` : ''}
<div class="topbar">${esc(d.topbar)}</div>
<header class="hd"><div class="wrap hd-in">
  <a class="logo" href="${base}"><b>${esc(d.brand.name)}</b><small>${esc(d.brand.kind)} · ${esc(d.brand.place)}</small></a>
  <nav class="hd-nav" aria-label="${esc(u.menu)}"><a href="${base}#shop">${esc(u.shop)}</a><a href="${base}#science">العلم</a><a href="${base}#process">وحدتنا</a><a href="${base}#faq">أسئلة</a></nav>
  <button class="cartbtn" type="button" data-open-cart aria-haspopup="dialog"><span>${esc(u.order)}</span><b data-count>0</b></button>
</div></header>
<main id="main">${body}</main>
<footer class="ft"><div class="wrap ft-in">
  <div><b class="ft-logo">${esc(d.brand.name)}</b><p>${esc(d.brand.kind)} ${esc(d.brand.name)}، ${esc(d.brand.place)}. تأسست سنة ${esc(d.brand.since)}.</p></div>
  <div><b>${esc(u.delivery)}</b><p>${esc(d.delivery.text)}</p></div>
  <div><b>تواصل معنا</b>${d.brand.phone ? `<p><a href="tel:${esc(d.brand.phone)}" dir="ltr">${esc(d.brand.phone.replace(/^\+212/, '0').replace(/(\d{4})(\d{2})(\d{2})(\d{2})/, '$1 $2 $3 $4'))}</a></p>` : ''}${d.brand.whatsapp ? `<p><a href="https://wa.me/${esc(d.brand.whatsapp)}" target="_blank" rel="noopener" data-ev="Contact">واتساب</a></p>` : ''}</div>
  <div><b>الفئات</b>${d.cats.map(c => `<a href="${base}?c=${esc(c.id)}#shop">${esc(c.name)}</a>`).join('')}</div>
</div><p class="wrap ft-note">المعلومات العلمية في هذا المتجر للتعريف، وليست بديلًا عن استشارة الطبيب.</p></footer>
${d.brand.whatsapp ? `<a class="wa" href="https://wa.me/${esc(d.brand.whatsapp)}" target="_blank" rel="noopener" data-ev="Contact" aria-label="${esc(u.wa)}"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="currentColor" d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2c-1.5 0-3-.4-4.3-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.4.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5c-.2 0-.4.1-.7.3-.2.3-.9.9-.9 2.2s1 2.6 1.1 2.7c.1.2 1.9 2.9 4.6 4 1.7.7 2.4.8 3.2.7.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.2-1.2-.1-.1-.3-.2-.5-.3Z"/></svg><span>${esc(u.wa)}</span></a>` : ''}
<div class="sheet" id="cart" role="dialog" aria-modal="true" aria-labelledby="cart-h" hidden><div class="sheet-bg" data-close></div><div class="sheet-box">
  <div class="sheet-hd"><h2 id="cart-h">${esc(u.order)}</h2><button type="button" class="x" data-close aria-label="${esc(u.close)}">×</button></div>
  <div data-lines></div><div class="totals" data-totals></div>
  <form class="cod" data-cod novalidate>
    <label>${esc(u.name)}<input name="name" autocomplete="name" required maxlength="80"></label>
    <label>${esc(u.phone)}<input name="phone" type="tel" inputmode="tel" autocomplete="tel" required maxlength="20" dir="ltr"></label>
    <label>${esc(u.city)}<input name="city" autocomplete="address-level2" required maxlength="60"></label>
    <label>${esc(u.address)}<input name="address" autocomplete="street-address" maxlength="200"></label>
    <label>${esc(u.note)}<input name="note" maxlength="300"></label>
    <input name="website" class="hp" tabindex="-1" autocomplete="off" aria-hidden="true">
    <p class="err" data-err role="alert" hidden></p>
    <button class="btn big" type="submit">${esc(u.confirm)}</button>
    <p class="mute">${esc(u.cod)}</p>
  </form>
</div></div>
<script>window.WK=${JSON.stringify({ slug: s.slug, L: 'ar', cur: u.cur, ui: u, free: 0, fee, feeNote: d.delivery.fee == null ? d.delivery.fee_note : '', sub: null, products: prods }).replace(/</g, '\\u003c')};window.WKCATS=${JSON.stringify(d.cats.map(c => ({ id: c.id, short: c.short }))).replace(/</g, '\\u003c')};</script>
${extra && extra.js ? `<script>${extra.js}</script>` : ''}
<script src="/static/wakala/store.js?v=2" defer></script><script src="/static/wakala/store2.js?v=1" defer></script></body></html>`;
}

function card(s, p, i) {
  const base = `/wakala/s/${s.slug}`, z = minZ(p), off = pct(z);
  return `<article class="pc" data-cat="${esc(p.cat)}" style="--i:${i % 12}"><a class="pc-img" href="${base}/p/${p.id}">${pic(s, p.img, p.name, 'im')}${off ? `<span class="off" dir="ltr">−${off}%</span>` : ''}</a>
  <div class="pc-b"><h3><a href="${base}/p/${p.id}">${esc(p.name)}</a></h3><p class="lat" dir="ltr">${esc(p.latin)}</p><p>${esc(p.short)}</p>
  <div class="pc-f"><span class="price">${p.sizes.length > 1 ? `<small>${esc(UI2.from)}</small> ` : ''}${money(z.price)}${z.old > z.price ? ` <s>${money(z.old)}</s>` : ''}</span>
  <button class="btn sm" type="button" data-add="${p.id}" data-size="${p.sizes.indexOf(z)}">${esc(UI2.add)}</button></div></div></article>`;
}

function home(s, cat) {
  cat = cat || s.d.cats[0].id;
  const d = s.d, base = `/wakala/s/${s.slug}`, u = UI2, h = d.hero;
  const counts = Object.fromEntries(d.cats.map(c => [c.id, d.products.filter(p => p.cat === c.id).length]));
  const feat = (f, k) => `<section class="feat${k % 2 ? ' rev' : ''}"><div class="wrap feat-in">
    <div class="feat-v">${vid(s, f.video, 'fv')}</div>
    <div class="feat-t"><h2>${esc(f.title)}</h2><p class="lead">${esc(f.body)}</p>${evid(d, f.facts)}
    <a class="btn ghost" href="${base}?c=${esc(f.cta)}#shop">${esc((d.cats.find(c => c.id === f.cta) || {}).name || u.shop)}</a></div></div></section>`;
  const packs = d.products.filter(p => p.cat === 'packs');
  return `
<section class="hero"><div class="hero-in wrap">
  <div class="hero-t">
    <p class="kicker">${esc(h.kicker)}</p>
    <h1>${esc(h.title)}</h1>
    <p class="lead">${esc(h.sub)}</p>
    <div class="ctas"><a class="btn big" href="#shop">تسوّق المنتجات</a><a class="btn ghost" href="#science">اقرأ ما يقوله العلم</a></div>
    <figure class="spec" aria-label="${esc(h.spec_title)}"><figcaption><b>${esc(h.spec_title)}</b><span>${esc(h.spec_src)}</span></figcaption>
      <dl>${h.spec.map(([k, v], i) => `<div style="--i:${i}"><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl></figure>
  </div>
  <div class="hero-v">${vid(s, h.video, 'hv', true)}<span class="hero-tag">${esc(d.brand.place)}</span></div>
</div></section>
<section class="proofs"><div class="wrap proofs-in">${d.proofs.map(x => `<div><b>${esc(x.n)}</b><span>${esc(x.t)}</span></div>`).join('')}</div></section>

<section class="shop" id="shop"><div class="wrap">
  <div class="shop-hd"><h2>${esc(u.shop)}</h2><p>${d.products.length} منتجًا، لكل منها صفحة تشرح تركيبه وما تقوله الدراسات عنه.</p></div>
  <div class="tabs" role="tablist" aria-label="الفئات"><button role="tab" type="button" data-tab="all" aria-selected="${cat ? 'false' : 'true'}">${esc(u.all)} <i>${d.products.length}</i></button>${d.cats.map(c => `<button role="tab" type="button" data-tab="${esc(c.id)}" aria-selected="${cat === c.id ? 'true' : 'false'}">${esc(c.name)} <i>${counts[c.id]}</i></button>`).join('')}</div>
  <p class="cat-note" data-catnote>${esc(cat ? (d.cats.find(c => c.id === cat) || {}).short || '' : '')}</p>
  <div class="grid" data-grid${cat ? ` data-cur="${esc(cat)}"` : ''}>${d.products.map((p, i) => card(s, p, i)).join('')}</div>
</div></section>

<div id="science">${d.features.map(feat).join('')}</div>

<section class="process" id="process"><div class="wrap process-in">
  <div class="process-t"><h2>${esc(d.process.title)}</h2><p class="lead">${esc(d.process.body)}</p>
  <ol class="steps">${d.process.steps.map(x => `<li><b>${esc(x.t)}</b><span>${esc(x.d)}</span></li>`).join('')}</ol></div>
  <div class="process-v">${vid(s, d.process.video, 'fv')}</div>
</div></section>

${packs.length ? `<section class="packs"><div class="wrap"><h2>الباقات: تشكيلات بثمن أقل، والتوصيل مجاني</h2><div class="pk-list">${packs.map(p => { const z = p.sizes[0]; return `<article class="pk"><a class="pk-img" href="${base}/p/${p.id}">${pic(s, p.img, p.name, 'im')}</a>
  <div class="pk-b"><h3><a href="${base}/p/${p.id}">${esc(p.name)}</a></h3><p>${esc(p.short)}</p><div class="pc-f"><span class="price">${money(z.price)}${z.old > z.price ? ` <s>${money(z.old)}</s>` : ''}</span><button class="btn sm" type="button" data-add="${p.id}" data-size="0">${esc(u.add)}</button></div></div></article>`; }).join('')}</div></div></section>` : ''}

<section class="origin"><div class="origin-v">${vid(s, d.origin.video, 'ov')}</div><div class="wrap origin-t"><h2>${esc(d.origin.title)}</h2><p>${esc(d.origin.body)}</p></div></section>

<section class="shopv"><div class="wrap shopv-in"><div class="shopv-v">${vid(s, d.shop.video, 'fv')}</div><div><h2>${esc(d.shop.title)}</h2><p class="lead">${esc(d.shop.body)}</p>
  ${d.brand.whatsapp ? `<a class="btn" href="https://wa.me/${esc(d.brand.whatsapp)}" target="_blank" rel="noopener" data-ev="Contact">${esc(u.wa)}</a>` : ''}</div></div></section>

<section class="faq" id="faq"><div class="wrap narrow"><h2>${esc(u.faq)}</h2>${d.faq.map(x => `<details><summary>${esc(x.q)}</summary><p>${esc(x.a)}</p></details>`).join('')}</div></section>
<section class="refs" id="refs"><div class="wrap narrow"><details><summary>${esc(u.sources)} (${Object.keys(d.refs).length})</summary><ol>${Object.values(d.refs).map(r => `<li><a href="${esc(r.url)}" target="_blank" rel="noopener nofollow">${esc(r.t)}</a></li>`).join('')}</ol></details></div></section>`;
}

function product(s, p) {
  const d = s.d, base = `/wakala/s/${s.slug}`, u = UI2, c = d.cats.find(x => x.id === p.cat) || {};
  const inc = (p.includes || []).map(id => d.products.find(x => x.id === id)).filter(Boolean);
  const rel = d.products.filter(x => x.cat === p.cat && x.id !== p.id).slice(0, 4);
  const z0 = p.sizes[0];
  return `<div class="wrap crumbs"><a href="${base}#shop">${esc(u.shop)}</a><span aria-hidden="true">/</span><a href="${base}?c=${esc(p.cat)}#shop">${esc(c.name || '')}</a></div>
<section class="pd wrap"><div class="pd-im">${pic(s, p.img, p.name, 'im', true)}</div>
<div class="pd-b"><p class="lat" dir="ltr">${esc(p.latin)}</p><h1>${esc(p.name)}</h1><p class="lead">${esc(p.short)}</p>
  <form class="buy" data-buy="${p.id}">
    ${p.sizes.length > 1 ? `<fieldset class="sizes"><legend>${esc(u.size)}</legend>${p.sizes.map((z, i) => `<label><input type="radio" name="size" value="${i}"${i ? '' : ' checked'}><span>${esc(z.l)}<b>${money(z.price)}</b>${z.old > z.price ? `<s>${money(z.old)}</s>` : ''}</span></label>`).join('')}</fieldset>`
      : `<p class="price big">${money(z0.price)}${z0.old > z0.price ? ` <s>${money(z0.old)}</s> <span class="off" dir="ltr">−${pct(z0)}%</span>` : ''}</p><input type="hidden" name="size" value="0">`}
    <div class="qty"><span>${esc(u.qty)}</span><button type="button" data-q="-1" aria-label="أقل">−</button><input name="qty" value="1" inputmode="numeric" aria-label="${esc(u.qty)}"><button type="button" data-q="1" aria-label="أكثر">+</button></div>
    <div class="buy-btns"><button class="btn big" type="submit" data-now>${esc(u.now)}</button><button class="btn ghost" type="button" data-addform>${esc(u.add)}</button></div>
    <p class="mute">${esc(u.cod)}${p.free_ship ? ' · التوصيل مجاني' : ''}</p>
  </form>
  ${p.angles && p.angles.length ? `<h2>${esc(u.why)}</h2><ul class="angles">${p.angles.map(a => `<li><b>${esc(a.t)}</b>${a.d ? `<span>${esc(a.d)}</span>` : ''}</li>`).join('')}</ul>` : ''}
</div></section>
<section class="pd-more wrap">
  <div class="pd-main">
    ${p.body ? `<p class="lead">${esc(p.body)}</p>` : ''}
    ${inc.length ? `<h2>${esc(u.includes)}</h2><ul class="inc">${inc.map(x => `<li><a href="${base}/p/${x.id}">${pic(s, x.img, x.name, 'im')}<span>${esc(x.name)}</span></a></li>`).join('')}</ul>` : ''}
    ${p.science && p.science.length ? `<h2>${esc(u.science)}</h2>${evid(d, p.science)}` : ''}
    ${p.comp && p.comp.length ? `<h2>${esc(u.comp)}</h2><dl class="comp">${p.comp.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>` : ''}
    ${p.use && p.use.length ? `<h2>${esc(u.use)}</h2><ul class="dots">${p.use.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
    ${p.caution ? `<aside class="caution"><b>${esc(u.caution)}</b><p>${esc(p.caution)}</p></aside>` : ''}
  </div>
  <aside class="pd-side">${p.video ? `<div class="pd-v">${vid(s, p.video, 'fv')}<span class="vtag">${esc(u.watch)}</span></div>` : ''}</aside>
</section>
${rel.length ? `<section class="shop"><div class="wrap"><h2>${esc(u.related)}</h2><div class="grid">${rel.map((x, i) => card(s, x, i)).join('')}</div></div></section>` : ''}`;
}

function merci(s, o, items) {
  const u = UI2, base = `/wakala/s/${s.slug}`;
  return `<section class="merci wrap narrow"><h1>${esc(u.thanks)}</h1><p class="lead">${esc(u.thanksSub)}</p><p class="mute">${esc(u.num)} ${o.id}</p>
  <ul class="ol">${items.map(i => `<li><span>${esc(i.name)} · ${esc(i.size)} × ${i.qty}</span><b>${money(i.price * i.qty)}</b></li>`).join('')}</ul>
  <div class="totals"><div><span>${esc(u.sub)}</span><b>${money(o.subtotal)}</b></div><div><span>${esc(u.ship)}</span><b>${o.delivery ? money(o.delivery) : (s.d.delivery.fee == null && !items.every(i => (s.d.products.find(p => p.id === i.pid) || {}).free_ship) ? esc(s.d.delivery.fee_note) : esc(u.free))}</b></div><div class="t"><span>${esc(u.total)}</span><b>${money(o.total)}</b></div></div>
  <p class="mute">${esc(u.cod)}</p><p><a class="btn ghost" href="${base}">${esc(u.back)}</a></p></section>`;
}

module.exports = { UI2, shell, home, product, merci, mediaUrl, imgOf };
