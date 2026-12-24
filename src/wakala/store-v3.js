'use strict';
// النسخة 3 ديال ستورات الوكالة (ديزاين 2030): عسل ذايب بـ WebGL، خلية 3D، كتبة وبوطونات وكادرات بالأنيميشن.
// نفس المعطيات ديال النسخة 2 (data.v === 2)، غير الشكل اللي تبدل. السلة والطلب هوما نفس store.js.
const V2 = require('./store-v2');
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = n => `${Number(n).toLocaleString('fr-MA')} <small>درهم</small>`;
const pct = z => z.old && z.old > z.price ? Math.round((1 - z.price / z.old) * 100) : 0;
const minZ = p => p.sizes.reduce((a, z) => (z.price < a.price ? z : a), p.sizes[0]);
const U = V2.UI2;

// التصويرة المقطوعة (webp بلا خلفية) إلا كاينة، وإلا الأصلية
const cut = (s, key) => V2.mediaUrl(s, key + '.webp') || V2.imgOf(s, key);
function img(s, key, alt, cls, eager) {
  const u = cut(s, key);
  return u ? `<img class="${cls || ''}" src="${u}" alt="${esc(alt)}"${eager ? ' fetchpriority="high"' : ' loading="lazy"'} decoding="async" draggable="false">` : `<span class="${cls || ''} ph"></span>`;
}
function vid(s, key, cls, auto) {
  const v = V2.mediaUrl(s, key + '.mp4'), p = V2.imgOf(s, key);
  if (!v) return `<span class="${cls} ph"></span>`;
  return auto ? `<video class="${cls}" src="${v}"${p ? ` poster="${p}"` : ''} autoplay muted loop playsinline preload="auto" aria-hidden="true"></video>`
    : `<video class="${cls}" data-src="${v}"${p ? ` poster="${p}"` : ''} muted loop playsinline preload="none" aria-hidden="true"></video>`;
}
// الكلمات كيطلعو وحدة بوحدة (كلمة كاملة باش الحروف العربية يبقاو مربوطين)
const words = (t, cls) => String(t).split(/\s+/).map((w, i) => `<span class="w"><span style="--d:${i}">${esc(w)}</span></span>`).join(' ');

function evid(d, list) {
  return `<div class="ev">${list.map((x, i) => { const r = x.r && d.refs[x.r];
    return `<article class="ev-c" data-rv style="--d:${i}"><span class="ev-n">${String(i + 1).padStart(2, '0')}</span><p>${esc(x.t)}</p>${r ? `<a class="ev-s" href="${esc(r.url)}" target="_blank" rel="noopener nofollow"><i aria-hidden="true"></i>${esc(r.t)}</a>` : ''}</article>`; }).join('')}</div>`;
}
const hexes = n => Array.from({ length: n }, (_, i) => `<i style="--i:${i}"></i>`).join('');

function shell(s, title, body, q, extra) {
  const d = s.d, base = `/wakala/s/${s.slug}`;
  const prods = d.products.map(p => ({ id: p.id, name: p.name, sizes: p.sizes.map(z => ({ l: z.l, price: z.price })), img: cut(s, p.img), pack: !!p.free_ship }));
  const fee = d.delivery && d.delivery.fee == null ? 0 : (d.delivery.fee || 0);
  return `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${esc(title)}</title><meta name="robots" content="noindex"><meta name="theme-color" content="#0b0805"><meta name="color-scheme" content="dark">
<meta name="description" content="${esc(d.hero.sub)}"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(d.hero.sub)}">
<link rel="preload" href="/static/wakala/fonts/Alexandria-arabic.woff2" as="font" type="font/woff2" crossorigin><link rel="stylesheet" href="/static/wakala/fonts/alexandria.css?v=1">
<link rel="stylesheet" href="/static/wakala/store3.css?v=1"></head>
<body class="v3">
<div class="prog" aria-hidden="true"><i></i></div>
<a class="skip" href="#main">انتقل إلى المحتوى</a>
<div class="topbar"><div class="mq"><div class="mq-t">${Array.from({ length: 4 }, () => `<span>${esc(d.topbar)}</span><b aria-hidden="true">✦</b><span>${d.sample && d.sample.length ? esc(U.sample) : esc(d.brand.kind + ' ' + d.brand.name + ' · ' + d.brand.place)}</span><b aria-hidden="true">✦</b>`).join('')}</div></div></div>
<header class="hd"><div class="wrap hd-in">
  <a class="logo" href="${base}${q}"><span class="logo-hex" aria-hidden="true"></span><span><b>${esc(d.brand.name)}</b><small>${esc(d.brand.latin)}</small></span></a>
  <nav class="hd-nav" aria-label="${esc(U.menu)}"><a href="${base}${q}#shop">${esc(U.shop)}</a><a href="${base}${q}#science">العلم</a><a href="${base}${q}#process">وحدتنا</a><a href="${base}${q}#faq">أسئلة</a></nav>
  <button class="cartbtn mag" type="button" data-open-cart aria-haspopup="dialog"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" d="M5 7h14l-1.2 11.2a2 2 0 0 1-2 1.8H8.2a2 2 0 0 1-2-1.8L5 7Zm4 0V6a3 3 0 0 1 6 0v1"/></svg><span>${esc(U.order)}</span><b data-count>0</b></button>
</div></header>
<main id="main">${body}</main>
<footer class="ft"><div class="ft-glow" aria-hidden="true"></div><div class="wrap ft-in">
  <div class="ft-brand"><b>${esc(d.brand.name)}</b><p>${esc(d.brand.kind)} ${esc(d.brand.name)}، ${esc(d.brand.place)}. تأسست سنة ${esc(d.brand.since)}.</p></div>
  <div><h3>${esc(U.delivery)}</h3><p>${esc(d.delivery.text)}</p></div>
  <div><h3>تواصل معنا</h3>${d.brand.phone ? `<a href="tel:${esc(d.brand.phone)}" dir="ltr">${esc(d.brand.phone.replace(/^\+212/, '0').replace(/(\d{4})(\d{2})(\d{2})(\d{2})/, '$1 $2 $3 $4'))}</a>` : ''}${d.brand.whatsapp ? `<a href="https://wa.me/${esc(d.brand.whatsapp)}" target="_blank" rel="noopener" data-ev="Contact">واتساب</a>` : ''}</div>
  <div><h3>الفئات</h3>${d.cats.map(c => `<a href="${base}${q}${q ? '&' : '?'}c=${esc(c.id)}#shop">${esc(c.name)}</a>`).join('')}</div>
</div><p class="wrap ft-note">المعلومات العلمية في هذا المتجر للتعريف، وليست بديلًا عن استشارة الطبيب.</p></footer>
${d.brand.whatsapp ? `<a class="wa mag" href="https://wa.me/${esc(d.brand.whatsapp)}" target="_blank" rel="noopener" data-ev="Contact" aria-label="${esc(U.wa)}"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="currentColor" d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2c-1.5 0-3-.4-4.3-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.4.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5c-.2 0-.4.1-.7.3-.2.3-.9.9-.9 2.2s1 2.6 1.1 2.7c.1.2 1.9 2.9 4.6 4 1.7.7 2.4.8 3.2.7.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.2-1.2-.1-.1-.3-.2-.5-.3Z"/></svg></a>` : ''}
<div class="sheet" id="cart" role="dialog" aria-modal="true" aria-labelledby="cart-h" hidden><div class="sheet-bg" data-close></div><div class="sheet-box">
  <div class="sheet-hd"><h2 id="cart-h">${esc(U.order)}</h2><button type="button" class="x" data-close aria-label="${esc(U.close)}">×</button></div>
  <div data-lines></div><div class="totals" data-totals></div>
  <form class="cod" data-cod novalidate>
    <label><span>${esc(U.name)}</span><input name="name" autocomplete="name" required maxlength="80"></label>
    <label><span>${esc(U.phone)}</span><input name="phone" type="tel" inputmode="tel" autocomplete="tel" required maxlength="20" dir="ltr"></label>
    <label><span>${esc(U.city)}</span><input name="city" autocomplete="address-level2" required maxlength="60"></label>
    <label><span>${esc(U.address)}</span><input name="address" autocomplete="street-address" maxlength="200"></label>
    <label><span>${esc(U.note)}</span><input name="note" maxlength="300"></label>
    <input name="website" class="hp" tabindex="-1" autocomplete="off" aria-hidden="true">${q ? '<input type="hidden" name="t" value="3">' : ''}
    <p class="err" data-err role="alert" hidden></p>
    <button class="bt big" type="submit"><span>${esc(U.confirm)}</span></button>
    <p class="mute">${esc(U.cod)}</p>
  </form>
</div></div>
<script>window.WK=${JSON.stringify({ slug: s.slug, L: 'ar', cur: U.cur, ui: U, free: 0, fee, feeNote: d.delivery.fee == null ? d.delivery.fee_note : '', sub: null, products: prods }).replace(/</g, '\\u003c')};window.WKCATS=${JSON.stringify(d.cats.map(c => ({ id: c.id, short: c.short }))).replace(/</g, '\\u003c')};</script>
${extra && extra.js ? `<script>${extra.js}</script>` : ''}
<script src="/static/wakala/store.js?v=2" defer></script><script src="/static/wakala/store3.js?v=1" defer></script></body></html>`;
}

function card(s, p, i, q) {
  const base = `/wakala/s/${s.slug}`, z = minZ(p), off = pct(z);
  return `<article class="pc" data-cat="${esc(p.cat)}" data-tilt style="--i:${i % 12}">
  <a class="pc-img" href="${base}/p/${p.id}${q}" aria-label="${esc(p.name)}"><span class="pc-glow" aria-hidden="true"></span>${img(s, p.img, p.name, 'im')}${off ? `<span class="off" dir="ltr">−${off}%</span>` : ''}</a>
  <div class="pc-b"><p class="lat" dir="ltr">${esc(p.latin)}</p><h3><a href="${base}/p/${p.id}${q}">${esc(p.name)}</a></h3><p class="pc-s">${esc(p.short)}</p>
  <div class="pc-f"><span class="price">${p.sizes.length > 1 ? `<em>${esc(U.from)}</em>` : ''}${money(z.price)}${z.old > z.price ? `<s>${z.old}</s>` : ''}</span>
  <button class="bt sm" type="button" data-add="${p.id}" data-size="${p.sizes.indexOf(z)}"><span>${esc(U.add)}</span></button></div></div></article>`;
}

function home(s, cat, q) {
  cat = cat || s.d.cats[0].id;
  const d = s.d, base = `/wakala/s/${s.slug}`, h = d.hero;
  const counts = Object.fromEntries(d.cats.map(c => [c.id, d.products.filter(p => p.cat === c.id).length]));
  const star = d.products.find(p => p.id === 'euphorbe-resinifera') || d.products[0];
  const orbit = ['safran', 'amlou-argan', 'argan-cosm', 'jujubier'].map(id => d.products.find(p => p.id === id)).filter(Boolean);
  const terms = ['كروسين', 'سافرانال', 'HMF أقل من 40', 'غاما-توكوفيرول', 'حمض الغاليك', 'غلوكوز أوكسيداز', 'لينالول', 'أوجينول', 'حمض اللينوليك', 'سكوالين'];
  const feat = (f, k) => `<section class="feat${k % 2 ? ' rev' : ''}"><div class="wrap feat-in">
    <div class="feat-v" data-rv><div class="frame" data-tilt>${vid(s, f.video, 'fv')}<span class="frame-c" aria-hidden="true"></span></div></div>
    <div class="feat-t"><p class="eyebrow" data-rv>${String(k + 1).padStart(2, '0')} / ${String(d.features.length).padStart(2, '0')}</p><h2 class="split" data-rv>${words(f.title)}</h2><p class="lead" data-rv>${esc(f.body)}</p>${evid(d, f.facts)}
    <a class="bt ghost mag" data-rv href="${base}${q}${q ? '&' : '?'}c=${esc(f.cta)}#shop"><span>${esc((d.cats.find(c => c.id === f.cta) || {}).name || U.shop)}</span></a></div></div></section>`;
  const packs = d.products.filter(p => p.cat === 'packs');
  const specBox = `<figure class="spec glass"><figcaption><b>${esc(h.spec_title)}</b><span>${esc(h.spec_src)}</span></figcaption>
        <dl>${h.spec.map(([k, v], i) => `<div style="--i:${i}"><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl></figure>`;
  return `
<section class="hero"><canvas class="honey" aria-hidden="true"></canvas><div class="hero-fade" aria-hidden="true"></div>
  <div class="comb" aria-hidden="true"><div class="comb-in">${hexes(42)}</div></div>
  <div class="wrap hero-in">
    <div class="hero-t">
      <p class="kicker"><span class="dot" aria-hidden="true"></span>${esc(h.kicker)}</p>
      <h1 class="split in">${words(h.title)}</h1>
      <p class="lead rise">${esc(h.sub)}</p>
      <div class="ctas rise"><a class="bt big mag" href="#shop"><span>تسوّق المنتجات</span></a><a class="bt ghost mag" href="#science"><span>اقرأ ما يقوله العلم</span></a></div>
      ${specBox.replace('class="spec glass"', 'class="spec glass spec-m"')}
    </div>
    <div class="stage" data-stage>
      <div class="ring r1" aria-hidden="true"></div><div class="ring r2" aria-hidden="true"></div>
      <div class="star">${img(s, star.img, star.name, 'star-im', true)}</div>
      ${orbit.map((p, i) => `<a class="orb o${i}" href="${base}/p/${p.id}${q}" aria-label="${esc(p.name)}">${img(s, p.img, p.name, '')}</a>`).join('')}
      ${specBox}
    </div>
  </div>
  <a class="scroll-cue" href="#proofs" aria-label="انزل"><span></span></a>
</section>
<div class="terms" aria-hidden="true"><div class="mq-t">${[...terms, ...terms].map(t => `<span>${esc(t)}</span><b>⬡</b>`).join('')}</div></div>
<section class="proofs" id="proofs"><div class="wrap proofs-in">${d.proofs.map((x, i) => `<div class="pf glass" data-rv style="--d:${i}"><b data-num="${esc(x.n)}">${esc(x.n)}</b><span>${esc(x.t)}</span></div>`).join('')}</div></section>

<section class="shop" id="shop"><div class="wrap">
  <div class="shop-hd"><h2 class="split" data-rv>${words(U.shop)}</h2><p data-rv>${d.products.length} منتجًا، لكل منها صفحة تشرح تركيبه وما تقوله الدراسات عنه.</p></div>
  <div class="tabs" role="tablist" aria-label="الفئات"><span class="tab-ind" aria-hidden="true"></span><button role="tab" type="button" data-tab="all" aria-selected="${cat ? 'false' : 'true'}">${esc(U.all)} <i>${d.products.length}</i></button>${d.cats.map(c => `<button role="tab" type="button" data-tab="${esc(c.id)}" aria-selected="${cat === c.id ? 'true' : 'false'}">${esc(c.name)} <i>${counts[c.id]}</i></button>`).join('')}</div>
  <p class="cat-note" data-catnote>${esc((d.cats.find(c => c.id === cat) || {}).short || '')}</p>
  <div class="grid" data-grid data-cur="${esc(cat)}">${d.products.map((p, i) => card(s, p, i, q)).join('')}</div>
</div></section>

<div id="science">${d.features.map(feat).join('')}</div>

<section class="process" id="process"><div class="wrap">
  <div class="process-hd"><h2 class="split" data-rv>${words(d.process.title)}</h2><p class="lead" data-rv>${esc(d.process.body)}</p></div>
  <div class="process-in"><div class="process-v" data-rv><div class="frame" data-tilt>${vid(s, d.process.video, 'fv')}<span class="frame-c" aria-hidden="true"></span></div></div>
  <ol class="steps">${d.process.steps.map((x, i) => `<li data-rv style="--d:${i}"><span class="st-n">${i + 1}</span><b>${esc(x.t)}</b><span>${esc(x.d)}</span></li>`).join('')}<li class="st-line" aria-hidden="true"><i></i></li></ol></div>
</div></section>

${packs.length ? `<section class="packs"><div class="wrap"><h2 class="split" data-rv>${words('الباقات: تشكيلات بثمن أقل، والتوصيل مجاني')}</h2><div class="pk-list" data-drag>${packs.map((p, i) => { const z = p.sizes[0]; return `<article class="pk" data-rv style="--d:${i}"><a class="pk-img" href="${base}/p/${p.id}${q}">${V2.imgOf(s, p.img) ? `<img src="${V2.imgOf(s, p.img)}" alt="${esc(p.name)}" loading="lazy">` : ''}</a>
  <div class="pk-b"><h3><a href="${base}/p/${p.id}${q}">${esc(p.name)}</a></h3><p>${esc(p.short)}</p><div class="pc-f"><span class="price">${money(z.price)}${z.old > z.price ? `<s>${z.old}</s>` : ''}</span><button class="bt sm" type="button" data-add="${p.id}" data-size="0"><span>${esc(U.add)}</span></button></div></div></article>`; }).join('')}</div></div></section>` : ''}

<section class="origin" data-par><div class="origin-v">${vid(s, d.origin.video, 'ov')}</div><div class="origin-sh" aria-hidden="true"></div><div class="wrap origin-t"><h2 class="split" data-rv>${words(d.origin.title)}</h2><p data-rv>${esc(d.origin.body)}</p></div></section>

<section class="shopv"><div class="wrap shopv-in"><div class="shopv-v" data-rv><div class="frame" data-tilt>${vid(s, d.shop.video, 'fv')}<span class="frame-c" aria-hidden="true"></span></div></div><div><h2 class="split" data-rv>${words(d.shop.title)}</h2><p class="lead" data-rv>${esc(d.shop.body)}</p>
  ${d.brand.whatsapp ? `<a class="bt mag" data-rv href="https://wa.me/${esc(d.brand.whatsapp)}" target="_blank" rel="noopener" data-ev="Contact"><span>${esc(U.wa)}</span></a>` : ''}</div></div></section>

<section class="faq" id="faq"><div class="wrap narrow"><h2 class="split" data-rv>${words(U.faq)}</h2>${d.faq.map((x, i) => `<details class="glass" data-rv style="--d:${i}"><summary>${esc(x.q)}</summary><p>${esc(x.a)}</p></details>`).join('')}
<details class="glass refs"><summary>${esc(U.sources)} (${Object.keys(d.refs).length})</summary><ol>${Object.values(d.refs).map(r => `<li><a href="${esc(r.url)}" target="_blank" rel="noopener nofollow">${esc(r.t)}</a></li>`).join('')}</ol></details></div></section>`;
}

function product(s, p, q) {
  const d = s.d, base = `/wakala/s/${s.slug}`, c = d.cats.find(x => x.id === p.cat) || {};
  const inc = (p.includes || []).map(id => d.products.find(x => x.id === id)).filter(Boolean);
  const rel = d.products.filter(x => x.cat === p.cat && x.id !== p.id).slice(0, 4);
  const z0 = p.sizes[0], pack = p.cat === 'packs';
  return `<section class="pd"><canvas class="honey dim" aria-hidden="true"></canvas><div class="hero-fade" aria-hidden="true"></div><div class="wrap">
<nav class="crumbs" aria-label="المسار"><a href="${base}${q}#shop">${esc(U.shop)}</a><span aria-hidden="true">/</span><a href="${base}${q}${q ? '&' : '?'}c=${esc(p.cat)}#shop">${esc(c.name || '')}</a></nav>
<div class="pd-in">
  <div class="pd-stage" data-stage>${pack ? `<div class="pd-pack">${V2.imgOf(s, p.img) ? `<img src="${V2.imgOf(s, p.img)}" alt="${esc(p.name)}" fetchpriority="high">` : ''}</div>` : `<div class="ring r1" aria-hidden="true"></div><div class="ring r2" aria-hidden="true"></div><div class="comb sm" aria-hidden="true"><div class="comb-in">${hexes(24)}</div></div><div class="star">${img(s, p.img, p.name, 'star-im', true)}</div>`}</div>
  <div class="pd-b"><p class="lat" dir="ltr">${esc(p.latin)}</p><h1 class="split in">${words(p.name)}</h1><p class="lead rise">${esc(p.short)}</p>
  <form class="buy glass rise" data-buy="${p.id}">
    ${p.sizes.length > 1 ? `<fieldset class="sizes"><legend>${esc(U.size)}</legend>${p.sizes.map((z, i) => `<label><input type="radio" name="size" value="${i}"${i ? '' : ' checked'}><span><em>${esc(z.l)}</em><b>${money(z.price)}</b>${z.old > z.price ? `<s>${z.old}</s>` : ''}</span></label>`).join('')}</fieldset>`
      : `<p class="price big">${money(z0.price)}${z0.old > z0.price ? `<s>${z0.old}</s> <span class="off" dir="ltr">−${pct(z0)}%</span>` : ''}</p><input type="hidden" name="size" value="0">`}
    <div class="qty"><span>${esc(U.qty)}</span><button type="button" data-q="-1" aria-label="أقل">−</button><input name="qty" value="1" inputmode="numeric" aria-label="${esc(U.qty)}"><button type="button" data-q="1" aria-label="أكثر">+</button></div>
    <div class="buy-btns"><button class="bt big mag" type="submit" data-now><span>${esc(U.now)}</span></button><button class="bt ghost" type="button" data-addform><span>${esc(U.add)}</span></button></div>
    <p class="mute">${esc(U.cod)}${p.free_ship ? ' · التوصيل مجاني' : ''}</p>
  </form></div>
</div></div></section>
${p.angles && p.angles.length ? `<section class="angles-s"><div class="wrap"><h2 class="split" data-rv>${words(U.why)}</h2><div class="angles">${p.angles.map((a, i) => `<article class="ang glass" data-rv data-tilt style="--d:${i}"><span class="ang-n">${String(i + 1).padStart(2, '0')}</span><h3>${esc(a.t)}</h3>${a.d ? `<p>${esc(a.d)}</p>` : ''}</article>`).join('')}</div></div></section>` : ''}
<section class="pd-more"><div class="wrap pd-more-in">
  <div class="pd-main">
    ${p.body ? `<p class="lead big" data-rv>${esc(p.body)}</p>` : ''}
    ${inc.length ? `<h2 class="split" data-rv>${words(U.includes)}</h2><ul class="inc">${inc.map((x, i) => `<li data-rv style="--d:${i}"><a href="${base}/p/${x.id}${q}" class="glass">${img(s, x.img, x.name, 'im')}<span>${esc(x.name)}</span></a></li>`).join('')}</ul>` : ''}
    ${p.science && p.science.length ? `<h2 class="split" data-rv>${words(U.science)}</h2>${evid(d, p.science)}` : ''}
    ${p.comp && p.comp.length ? `<h2 class="split" data-rv>${words(U.comp)}</h2><dl class="comp glass" data-rv>${p.comp.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>` : ''}
    ${p.use && p.use.length ? `<h2 class="split" data-rv>${words(U.use)}</h2><ol class="use">${p.use.map((x, i) => `<li data-rv style="--d:${i}">${esc(x)}</li>`).join('')}</ol>` : ''}
    ${p.caution ? `<aside class="caution" data-rv><b>${esc(U.caution)}</b><p>${esc(p.caution)}</p></aside>` : ''}
  </div>
  <aside class="pd-side">${p.video ? `<div class="frame sticky" data-tilt>${vid(s, p.video, 'fv')}<span class="frame-c" aria-hidden="true"></span><span class="vtag">${esc(U.watch)}</span></div>` : ''}</aside>
</div></section>
${rel.length ? `<section class="shop"><div class="wrap"><h2 class="split" data-rv>${words(U.related)}</h2><div class="grid">${rel.map((x, i) => card(s, x, i, q)).join('')}</div></div></section>` : ''}`;
}

function merci(s, o, items, q) {
  const base = `/wakala/s/${s.slug}`;
  return `<section class="merci"><canvas class="honey dim" aria-hidden="true"></canvas><div class="hero-fade" aria-hidden="true"></div><div class="wrap narrow merci-in glass">
  <div class="seal" aria-hidden="true"><svg viewBox="0 0 52 52"><circle cx="26" cy="26" r="24"/><path d="M15 27l7 7 15-16"/></svg></div>
  <h1 class="split in">${words(U.thanks)}</h1><p class="lead">${esc(U.thanksSub)}</p><p class="mute">${esc(U.num)} ${o.id}</p>
  <ul class="ol">${items.map(i => `<li><span>${esc(i.name)} · ${esc(i.size)} × ${i.qty}</span><b>${money(i.price * i.qty)}</b></li>`).join('')}</ul>
  <div class="totals"><div><span>${esc(U.sub)}</span><b>${money(o.subtotal)}</b></div><div><span>${esc(U.ship)}</span><b>${o.delivery ? money(o.delivery) : (s.d.delivery.fee == null && !items.every(i => (s.d.products.find(p => p.id === i.pid) || {}).free_ship) ? esc(s.d.delivery.fee_note) : esc(U.free))}</b></div><div class="t"><span>${esc(U.total)}</span><b>${money(o.total)}</b></div></div>
  <p class="mute">${esc(U.cod)}</p><p><a class="bt ghost mag" href="${base}${q}"><span>${esc(U.back)}</span></a></p></div></section>`;
}

module.exports = { shell, home, product, merci };
