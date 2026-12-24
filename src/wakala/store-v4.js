'use strict';
// النسخة 4 ديال ستورات الوكالة: هوية خاصة بكل كليان (أول وحدة: أرغافي، الصويرة).
// الأبيض المجيّر والأزرق ديال الصويرة وخشب العرعار، صندوق عرعار 3D كيتحل، شرائط متحركة كتوقف ملي الكليان يلمسها.
// نفس المعطيات ديال v2 (data.v === 2، data.theme === '4')، والسلة والطلب هوما store.js.
const V2 = require('./store-v2');
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = n => `${Number(n).toLocaleString('fr-MA')} <small>درهم</small>`;
const pct = z => z.old && z.old > z.price ? Math.round((1 - z.price / z.old) * 100) : 0;
const minZ = p => p.sizes.reduce((a, z) => (z.price < a.price ? z : a), p.sizes[0]);
const U = V2.UI2;
const pic = (s, key) => V2.imgOf(s, key);
function img(s, key, alt, cls, eager) {
  const u = pic(s, key);
  return u ? `<img class="${cls || ''}" src="${u}" alt="${esc(alt)}"${eager ? ' fetchpriority="high"' : ' loading="lazy"'} decoding="async" draggable="false">` : `<span class="${cls || ''} ph" role="img" aria-label="${esc(alt)}"></span>`;
}
function vid(s, key, cls, auto) {
  const v = V2.mediaUrl(s, key + '.mp4'), p = V2.imgOf(s, key);
  if (!v) return p ? `<img class="${cls}" src="${p}" alt="" loading="lazy">` : `<span class="${cls} ph"></span>`;
  return auto ? `<video class="${cls}" src="${v}"${p ? ` poster="${p}"` : ''} autoplay muted loop playsinline preload="auto" aria-hidden="true"></video>`
    : `<video class="${cls}" data-src="${v}"${p ? ` poster="${p}"` : ''} muted loop playsinline preload="none" aria-hidden="true"></video>`;
}
// الكلمات كيطلعو وحدة بوحدة (الكلمة كاملة باش الحروف العربية يبقاو مربوطين)
const words = t => String(t).split(/\s+/).map((w, i) => `<span class="w"><span style="--d:${i}">${esc(w)}</span></span>`).join(' ');
const stars = r => r ? `<span class="stars" aria-label="${esc(String(r[0]))} من 5، ${esc(String(r[1]))} تقييمًا"><i style="--r:${r[0] / 5}"></i><em>${esc(String(r[0]).replace('.', ','))} · ${esc(String(r[1]))} تقييمًا</em></span>` : '';

// نجمة المشربية (8 رؤوس): كتستعمل فالصندوق والكادرات والفواصل
const STAR = 'M50 2 61 27 88 16 77 43 100 50 77 57 88 84 61 73 50 98 39 73 12 84 23 57 0 50 23 43 12 16 39 27Z';
const lattice = (id, cls) => cls !== 'lat-svg' ? `<i class="${cls} bglat" aria-hidden="true"></i>` : `<svg class="${cls}" viewBox="0 0 200 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs><pattern id="${id}" width="34" height="34" patternUnits="userSpaceOnUse"><path d="${STAR}" transform="translate(4 4) scale(.26)"/><circle cx="0" cy="0" r="3.4"/><circle cx="34" cy="0" r="3.4"/><circle cx="0" cy="34" r="3.4"/><circle cx="34" cy="34" r="3.4"/></pattern></defs><rect width="200" height="200" fill="url(#${id})"/></svg>`;
const starI = cls => `<svg class="${cls || 'si'}" viewBox="0 0 100 100" aria-hidden="true"><path d="${STAR}"/></svg>`;

function srcLink(d, r) { const x = r && d.refs[r]; return x ? `<a class="ev-s" href="${esc(x.url)}" target="_blank" rel="noopener nofollow">${starI('ev-i')}<span>${esc(x.t)}</span></a>` : ''; }
const evid = (d, list) => `<div class="ev">${list.map((x, i) => `<article class="ev-c" data-rv style="--d:${i}"><p>${esc(x.t)}</p>${srcLink(d, x.r)}</article>`).join('')}</div>`;

function shell(s, title, body, extra) {
  const d = s.d, base = `/wakala/s/${s.slug}`;
  const prods = d.products.map(p => ({ id: p.id, name: p.name, sizes: p.sizes.map(z => ({ l: z.l, price: z.price })), img: pic(s, p.img), pack: !!p.free_ship }));
  const fee = d.delivery && d.delivery.fee == null ? 0 : (d.delivery.fee || 0);
  const logo = V2.mediaUrl(s, (d.brand.logo || 'logo') + '.webp');
  const ig = d.brand.instagram ? `https://www.instagram.com/${encodeURIComponent(d.brand.instagram)}/` : '';
  return `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${esc(title)}</title><meta name="robots" content="noindex"><meta name="theme-color" content="#f4f6f3"><meta name="color-scheme" content="light">
<meta name="description" content="${esc(d.hero.sub)}"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(d.hero.sub)}">
<link rel="preload" href="/static/wakala/fonts/Amiri-700-arabic.woff2" as="font" type="font/woff2" crossorigin><link rel="stylesheet" href="/static/wakala/fonts/amiri.css?v=1"><link rel="stylesheet" href="/static/wakala/fonts/fonts.css?v=2">
<link rel="stylesheet" href="/static/wakala/store4.css?v=1"></head>
<body class="v4">
<div class="prog" aria-hidden="true"><i></i></div>
<a class="skip" href="#main">انتقل إلى المحتوى</a>
<div class="topbar"><div class="mq" data-mq><div class="mq-t" dir="ltr">${Array.from({ length: 6 }, () => `<span dir="rtl">${esc(d.topbar)}</span>${starI('mq-s')}`).join('')}</div></div></div>
<header class="hd"><div class="wrap hd-in">
  <a class="logo" href="${base}">${logo ? `<img src="${logo}" alt="" width="44" height="44">` : ''}<span><b>${esc(d.brand.name)}</b><small dir="ltr">${esc(d.brand.latin)}</small></span></a>
  <nav class="hd-nav" aria-label="${esc(U.menu || 'القائمة')}"><a href="${base}#shop">${esc(U.shop)}</a><a href="${base}#gifts">الهدايا</a><a href="${base}#science">العلم</a><a href="${base}#story">قصتنا</a></nav>
  <button class="cartbtn mag" type="button" data-open-cart aria-haspopup="dialog"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" d="M5 7h14l-1.2 11.2a2 2 0 0 1-2 1.8H8.2a2 2 0 0 1-2-1.8L5 7Zm4 0V6a3 3 0 0 1 6 0v1"/></svg><span>${esc(U.order)}</span><b data-count>0</b></button>
</div></header>
<main id="main">${body}</main>
<footer class="ft">${lattice('ftl', 'ft-lat')}<div class="wrap ft-in">
  <div class="ft-brand">${logo ? `<img src="${logo}" alt="" width="64" height="64">` : ''}<b>${esc(d.brand.name)}</b><p>${esc(d.brand.kind)} من ${esc(d.brand.place)}. ${esc(d.story ? d.story.title : '')}.</p></div>
  <div><h3>${esc(U.delivery || 'التوصيل')}</h3><p>${esc(d.delivery.text)}</p></div>
  <div><h3>تواصل معنا</h3>${d.brand.phone ? `<a href="tel:${esc(d.brand.phone)}" dir="ltr">${esc(d.brand.phone)}</a>` : ''}${d.brand.whatsapp ? `<a href="https://wa.me/${esc(d.brand.whatsapp)}" target="_blank" rel="noopener" data-ev="Contact">واتساب</a>` : ''}${ig ? `<a href="${ig}" target="_blank" rel="noopener" dir="ltr">@${esc(d.brand.instagram)}</a>` : ''}</div>
  <div><h3>الفئات</h3>${d.cats.map(c => `<a href="${base}?c=${esc(c.id)}#shop">${esc(c.name)}</a>`).join('')}</div>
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
    <input name="website" class="hp" tabindex="-1" autocomplete="off" aria-hidden="true">
    <p class="err" data-err role="alert" hidden></p>
    <button class="bt big" type="submit"><span>${esc(U.confirm)}</span></button>
    <p class="mute">${esc(U.cod)}</p>
  </form>
</div></div>
<script>window.WK=${JSON.stringify({ slug: s.slug, L: 'ar', cur: U.cur, ui: U, free: 0, fee, feeNote: d.delivery.fee == null ? d.delivery.fee_note : '', sub: null, products: prods }).replace(/</g, '\\u003c')};window.WKNOTES=${JSON.stringify(Object.fromEntries(d.cats.map(c => [c.id, c.short]))).replace(/</g, '\\u003c')};</script>
${extra && extra.js ? `<script>${extra.js}</script>` : ''}
<script src="/static/wakala/store.js?v=2" defer></script><script src="/static/wakala/store4.js?v=1" defer></script></body></html>`;
}

function card(s, p, i) {
  const base = `/wakala/s/${s.slug}`, z = minZ(p), off = pct(z), alt = p.gal && p.gal[1];
  return `<article class="pc" data-cat="${esc(p.cat)}" data-tilt style="--i:${i % 12}">
  <a class="pc-img" href="${base}/p/${p.id}" aria-label="${esc(p.name)}">${img(s, p.img, p.name, 'im a')}${alt ? img(s, alt, '', 'im b') : ''}${off ? `<span class="off" dir="ltr">−${off}%</span>` : ''}${p.best ? '<span class="tagb">الأكثر طلبًا</span>' : ''}</a>
  <div class="pc-b"><p class="lat" dir="ltr">${esc(p.latin)}</p><h3><a href="${base}/p/${p.id}">${esc(p.name)}</a></h3>${stars(p.rating)}<p class="pc-s">${esc(p.short)}</p>
  <div class="pc-f"><span class="price">${p.sizes.length > 1 ? `<em>${esc(U.from)}</em>` : ''}${money(z.price)}${z.old > z.price ? `<s>${z.old}</s>` : ''}</span>
  <button class="bt sm" type="button" data-add="${p.id}" data-size="${p.sizes.indexOf(z)}"><span>${esc(U.add)}</span></button></div></div></article>`;
}
// شريط متحرك من ليمن لليسر بلا توقف، كيوقف ملي الكليان يحط الصبع ولا الماوس
function strip(s, list, cls) {
  const base = `/wakala/s/${s.slug}`;
  const one = p => { const z = minZ(p); return `<article class="sp"><a class="sp-img" href="${base}/p/${p.id}" tabindex="-1">${img(s, p.img, p.name, 'im')}</a><div class="sp-b"><h3><a href="${base}/p/${p.id}">${esc(p.name)}</a></h3><div class="pc-f"><span class="price">${money(z.price)}</span><button class="bt sm" type="button" data-add="${p.id}" data-size="${p.sizes.indexOf(z)}"><span>${esc(U.add)}</span></button></div></div></article>`; };
  const items = list.map(one).join('');
  return `<div class="strip ${cls || ''}" data-mq style="--n:${list.length}"><div class="strip-t" dir="ltr"><div class="strip-g" dir="rtl">${items}</div><div class="strip-g" dir="rtl" aria-hidden="true">${items}</div></div></div>`;
}
const reviewsWall = (list) => list.length ? `<div class="rv-strip" data-mq><div class="strip-t" dir="ltr">${[0, 1].map(k => `<div class="strip-g" dir="rtl"${k ? ' aria-hidden="true"' : ''}>${list.map(r => `<figure class="rv"><span class="rv-st" aria-label="5 من 5">★★★★★</span><blockquote dir="auto">${esc(r.t)}</blockquote><figcaption>${esc(r.n)}${r.p ? ` · <a href="${esc(r.p.href)}" tabindex="-1">${esc(r.p.name)}</a>` : ''}</figcaption></figure>`).join('')}</div>`).join('')}</div></div>` : '';

// الصندوق ديال العرعار 3D: الغطا كيتحل والعلب كيطلعو منو
function box3d(s, items) {
  return `<div class="scene" data-scene aria-hidden="true"><div class="sea"><svg viewBox="0 0 600 120" preserveAspectRatio="none"><path class="wv w1" d="M0 60 Q75 30 150 60 T300 60 T450 60 T600 60 V120 H0Z"/><path class="wv w2" d="M0 70 Q75 45 150 70 T300 70 T450 70 T600 70 V120 H0Z"/></svg></div>
  <div class="drop"><i></i></div><div class="ripple"></div>
  <div class="box" data-box><div class="bx">
    <div class="f fr">${lattice('lf', 'lat-svg')}<span class="brand-burn">${esc(s.d.brand.latin)}</span></div>
    <div class="f bk"></div><div class="f lf"></div><div class="f rt"></div><div class="f bm"></div>
    <div class="inner"><span class="beam"></span>${items.map((p, i) => `<span class="jar j${i}">${img(s, p.img, '', 'im', i < 2)}</span>`).join('')}</div>
    <div class="lid"><div class="f tp">${lattice('lt', 'lat-svg')}</div><div class="f tpu"></div><div class="f lip"></div></div>
  </div><span class="shadow"></span></div></div>`;
}

function home(s, cat) {
  const d = s.d, base = `/wakala/s/${s.slug}`, h = d.hero;
  cat = cat || '';
  const counts = Object.fromEntries(d.cats.map(c => [c.id, d.products.filter(p => p.cat === c.id).length]));
  const byId = id => d.products.find(p => p.id === id);
  const jars = ['amlou-pistache', 'huile-argan', 'amlou-beldi'].map(byId).filter(Boolean);
  const best = d.products.filter(p => p.best);
  const coffrets = d.products.filter(p => p.cat === 'coffrets');
  const allRev = d.products.flatMap(p => (p.reviews || []).map(r => Object.assign({}, r, { p: { name: p.name, href: `${base}/p/${p.id}` } })));
  const feat = (f, k) => `<section class="feat${k % 2 ? ' rev' : ''}"><div class="wrap feat-in">
    <div class="feat-v" data-rv><div class="arch" data-tilt>${vid(s, f.video, 'fv')}<span class="arch-b" aria-hidden="true"></span></div></div>
    <div class="feat-t"><h2 class="split" data-rv>${words(f.title)}</h2><p class="lead" data-rv>${esc(f.body)}</p>${evid(d, f.facts)}
    <a class="bt ghost mag" data-rv href="${base}?c=${esc(f.cta)}#shop"><span>${esc((d.cats.find(c => c.id === f.cta) || {}).name || U.shop)}</span></a></div></div></section>`;
  return `
<section class="hero">${lattice('hl', 'hero-lat')}<div class="wrap hero-in">
  <div class="hero-t">
    <p class="kicker">${starI('kick-s')}${esc(h.kicker)}</p>
    <h1 class="split in">${words(h.title)}</h1>
    <p class="lead rise">${esc(h.sub)}</p>
    <div class="ctas rise"><a class="bt big mag" href="#shop"><span>تسوّق المنتجات</span></a><a class="bt ghost mag" href="#gifts"><span>صناديق الهدايا</span></a></div>
    <ul class="hero-p rise">${d.proofs.map(x => `<li><b data-num="${esc(x.n)}">${esc(x.n)}</b><span>${esc(x.t)}</span></li>`).join('')}</ul>
  </div>
  ${box3d(s, jars)}
</div><a class="scroll-cue" href="#best" aria-label="انزل"><span></span></a></section>

<section class="best" id="best"><div class="wrap"><div class="sec-hd"><h2 class="split" data-rv>${words('الأكثر طلبًا عند زبائننا')}</h2><a class="more" data-rv href="#shop">كل المنتجات</a></div></div>${strip(s, best.length >= 3 ? best : d.products.slice(0, 6))}</section>

<section class="shop" id="shop"><div class="wrap">
  <div class="sec-hd"><h2 class="split" data-rv>${words(U.shop)}</h2><p data-rv>${d.products.length} منتجًا، ولكل منها صفحة تشرح تركيبه وما تقوله الدراسات عنه.</p></div>
  <div class="tabs" role="tablist" aria-label="الفئات"><span class="tab-ind" aria-hidden="true"></span><button role="tab" type="button" data-tab="" aria-selected="${cat ? 'false' : 'true'}">${esc(U.all)} <i>${d.products.length}</i></button>${d.cats.map(c => `<button role="tab" type="button" data-tab="${esc(c.id)}" aria-selected="${cat === c.id ? 'true' : 'false'}">${esc(c.name)} <i>${counts[c.id]}</i></button>`).join('')}</div>
  <p class="cat-note" data-catnote>${esc((d.cats.find(c => c.id === cat) || {}).short || '')}</p>
  <div class="grid" data-grid data-cur="${esc(cat)}">${d.products.map((p, i) => card(s, p, i)).join('')}</div>
</div></section>

<section class="reels" aria-label="من ورشتنا في الصويرة"><div class="wrap"><h2 class="split" data-rv>${words('من ورشتنا وشوارع الصويرة')}</h2></div>
  <div class="reel-strip" data-mq><div class="strip-t" dir="ltr">${[0, 1].map(k => `<div class="strip-g"${k ? ' aria-hidden="true"' : ''}>${(d.reels || []).map(r => `<div class="reel">${vid(s, r, 'rv-v')}</div>`).join('')}</div>`).join('')}</div></div></section>

<div id="science">${d.features.map(feat).join('')}</div>

<section class="gifts" id="gifts">${lattice('gl', 'gift-lat')}<div class="wrap">
  <div class="gifts-in"><div class="gifts-t"><h2 class="split" data-rv>${words(d.gift.title)}</h2><p class="lead" data-rv>${esc(d.gift.body)}</p></div>
  <div class="gifts-v" data-rv><div class="arch light" data-tilt>${vid(s, d.gift.video, 'fv')}<span class="arch-b" aria-hidden="true"></span></div></div></div>
  <div class="cof">${coffrets.map((p, i) => { const z = minZ(p); return `<article class="cf" data-rv data-tilt style="--d:${i}"><a class="cf-img" href="${base}/p/${p.id}">${img(s, p.img, p.name, 'im')}${pct(z) ? `<span class="off" dir="ltr">−${pct(z)}%</span>` : ''}</a>
    <div class="cf-b"><h3><a href="${base}/p/${p.id}">${esc(p.name)}</a></h3>${stars(p.rating)}<ul>${(p.contents || []).map(c => `<li>${esc(c)}</li>`).join('')}</ul>
    <div class="pc-f"><span class="price">${p.sizes.length > 1 ? `<em>${esc(U.from)}</em>` : ''}${money(z.price)}${z.old > z.price ? `<s>${z.old}</s>` : ''}</span><button class="bt sm light" type="button" data-add="${p.id}" data-size="${p.sizes.indexOf(z)}"><span>${esc(U.add)}</span></button></div></div></article>`; }).join('')}</div>
</div></section>

${allRev.length ? `<section class="reviews"><div class="wrap"><h2 class="split" data-rv>${words('ما كتبه زبائننا')}</h2></div>${reviewsWall(allRev)}</section>` : ''}

<section class="story" id="story"><div class="wrap story-in">
  <div class="story-v" data-rv><div class="arch tall" data-tilt>${vid(s, d.story.video, 'fv')}<span class="arch-b" aria-hidden="true"></span></div><div class="arch small" data-tilt>${vid(s, 'medina', 'fv')}<span class="arch-b" aria-hidden="true"></span></div></div>
  <div class="story-t"><h2 class="split" data-rv>${words(d.story.title)}</h2><p class="lead big" data-rv>${esc(d.story.body)}</p></div>
</div></section>

<section class="faq" id="faq"><div class="wrap narrow"><h2 class="split" data-rv>${words(U.faq || 'أسئلة متكررة')}</h2>${d.faq.map((x, i) => `<details data-rv style="--d:${i}"><summary>${esc(x.q)}</summary><p>${esc(x.a)}</p></details>`).join('')}
<details class="refs"><summary>${esc(U.sources || 'المصادر')} (${Object.keys(d.refs).length})</summary><ol>${Object.values(d.refs).map(r => `<li><a href="${esc(r.url)}" target="_blank" rel="noopener nofollow">${esc(r.t)}</a></li>`).join('')}</ol></details></div></section>`;
}

function product(s, p) {
  const d = s.d, base = `/wakala/s/${s.slug}`, c = d.cats.find(x => x.id === p.cat) || {};
  const inc = (p.includes || []).map(id => d.products.find(x => x.id === id)).filter(Boolean);
  const others = d.products.filter(x => x.id !== p.id);
  const rel = [...others.filter(x => x.cat === p.cat), ...others.filter(x => x.cat !== p.cat)];
  const gal = (p.gal && p.gal.length ? p.gal : [p.img]).filter(k => pic(s, k));
  const z0 = p.sizes[0];
  return `<section class="pd">${lattice('pl', 'hero-lat')}<div class="wrap">
<nav class="crumbs" aria-label="المسار"><a href="${base}#shop">${esc(U.shop)}</a><span aria-hidden="true">/</span><a href="${base}?c=${esc(p.cat)}#shop">${esc(c.name || '')}</a></nav>
<div class="pd-in">
  <div class="gal" data-gal>
    <div class="gal-main" data-tilt>${gal.map((k, i) => `<figure class="gal-f${i ? '' : ' on'}" data-i="${i}">${img(s, k, i ? '' : p.name, 'im', !i)}</figure>`).join('') || img(s, p.img, p.name, 'im', true)}<span class="gal-shine" aria-hidden="true"></span></div>
    ${gal.length > 1 ? `<div class="gal-th" role="tablist" aria-label="الصور">${gal.map((k, i) => `<button type="button" role="tab" data-g="${i}" aria-selected="${i ? 'false' : 'true'}" aria-label="الصورة ${i + 1}">${img(s, k, '', 'im')}</button>`).join('')}</div>` : ''}
  </div>
  <div class="pd-b"><p class="lat" dir="ltr">${esc(p.latin)}</p><h1 class="split in">${words(p.name)}</h1>${stars(p.rating)}<p class="lead rise">${esc(p.short)}</p>
  ${p.contents && p.contents.length ? `<ul class="contents rise">${p.contents.map(x => `<li>${starI('ci')}${esc(x)}</li>`).join('')}</ul>` : ''}
  <form class="buy rise" data-buy="${p.id}">
    ${p.sizes.length > 1 ? `<fieldset class="sizes"><legend>${esc(U.size)}</legend>${p.sizes.map((z, i) => `<label><input type="radio" name="size" value="${i}"${i ? '' : ' checked'}><span><em>${esc(z.l)}</em><b>${money(z.price)}</b>${z.old > z.price ? `<s>${z.old}</s>` : ''}</span></label>`).join('')}</fieldset>`
      : `<p class="price big">${money(z0.price)}${z0.old > z0.price ? `<s>${z0.old}</s> <span class="off" dir="ltr">−${pct(z0)}%</span>` : ''}</p><p class="mute size-l">${esc(z0.l)}</p><input type="hidden" name="size" value="0">`}
    <div class="qty"><span>${esc(U.qty)}</span><button type="button" data-q="-1" aria-label="أقل">−</button><input name="qty" value="1" inputmode="numeric" aria-label="${esc(U.qty)}"><button type="button" data-q="1" aria-label="أكثر">+</button></div>
    <div class="buy-btns"><button class="bt big mag" type="submit" data-now><span>${esc(U.now)}</span></button><button class="bt ghost" type="button" data-addform><span>${esc(U.add)}</span></button></div>
    <p class="mute">${esc(U.cod)} · ${esc(d.delivery.text.replace(/، والدفع عند الاستلام\.?$/, ''))}</p>
  </form></div>
</div></div></section>
${p.body ? `<section class="crave"><div class="wrap narrow"><p class="crave-t" data-rv>${esc(p.body)}</p></div></section>` : ''}
${p.angles && p.angles.length ? `<section class="angles-s"><div class="wrap"><h2 class="split" data-rv>${words(U.why)}</h2><div class="angles">${p.angles.map((a, i) => `<article class="ang" data-rv data-tilt style="--d:${i}">${starI('ang-i')}<h3>${esc(a.t)}</h3>${a.d ? `<p>${esc(a.d)}</p>` : ''}</article>`).join('')}</div></div></section>` : ''}
<section class="pd-more"><div class="wrap pd-more-in">
  <div class="pd-main">
    ${inc.length ? `<h2 class="split" data-rv>${words('ما في الصندوق')}</h2><ul class="inc">${inc.map((x, i) => `<li data-rv style="--d:${i}"><a href="${base}/p/${x.id}">${img(s, x.img, x.name, 'im')}<span>${esc(x.name)}</span></a></li>`).join('')}</ul>` : ''}
    ${p.science && p.science.length ? `<h2 class="split" data-rv>${words(U.science)}</h2>${evid(d, p.science)}` : ''}
    ${p.comp && p.comp.length ? `<h2 class="split" data-rv>${words(U.comp)}</h2><dl class="comp" data-rv>${p.comp.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>` : ''}
    ${p.use && p.use.length ? `<h2 class="split" data-rv>${words(U.use)}</h2><ul class="use">${p.use.map((x, i) => `<li data-rv style="--d:${i}">${starI('ci')}<span>${esc(x)}</span></li>`).join('')}</ul>` : ''}
  </div>
  <aside class="pd-side">${p.video ? `<div class="arch sticky" data-tilt>${vid(s, p.video, 'fv')}<span class="arch-b" aria-hidden="true"></span></div>` : ''}</aside>
</div></section>
${p.reviews && p.reviews.length ? `<section class="reviews"><div class="wrap"><h2 class="split" data-rv>${words('ما كتبه زبائننا')}</h2></div>${reviewsWall(p.reviews)}</section>` : ''}
<section class="best related"><div class="wrap"><div class="sec-hd"><h2 class="split" data-rv>${words('منتجات أخرى قد تعجبك')}</h2></div></div>${strip(s, rel)}</section>`;
}

function merci(s, o, items) {
  const base = `/wakala/s/${s.slug}`;
  return `<section class="merci">${lattice('ml', 'hero-lat')}<div class="wrap narrow merci-in">
  <div class="seal" aria-hidden="true"><svg viewBox="0 0 100 100"><path class="seal-s" d="${STAR}"/><path class="seal-c" d="M30 52l13 13 28-30"/></svg></div>
  <h1 class="split in">${words(U.thanks)}</h1><p class="lead">${esc(U.thanksSub)}</p><p class="mute">${esc(U.num)} ${o.id}</p>
  <ul class="ol">${items.map(i => `<li><span>${esc(i.name)} · ${esc(i.size)} × ${i.qty}</span><b>${money(i.price * i.qty)}</b></li>`).join('')}</ul>
  <div class="totals"><div><span>${esc(U.sub)}</span><b>${money(o.subtotal)}</b></div><div><span>${esc(U.ship)}</span><b>${o.delivery ? money(o.delivery) : (s.d.delivery.fee == null ? esc(s.d.delivery.fee_note) : esc(U.free))}</b></div><div class="t"><span>${esc(U.total)}</span><b>${money(o.total)}</b></div></div>
  <p class="mute">${esc(U.cod)}</p><p><a class="bt ghost mag" href="${base}"><span>${esc(U.back)}</span></a></p></div></section>`;
}

module.exports = { shell, home, product, merci };
