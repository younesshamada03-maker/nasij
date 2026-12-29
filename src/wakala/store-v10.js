'use strict';
// النسخة 10 ديال ستورات الوكالة (تعاونية آيت بوولي، أزيلال): «ثلج وزعفران».
// خلفية بيضا بحال الثلج، أحمر الزعفران وبنفسجي الزهرة، تصاور التعاونية الحقيقية، 8 لغات (كل وحدة بالدرابو ديالها).
// الكتبة كاملة فالـ seed: d.ui[L] للواجهة و{ar, fr, en, de, es, ko, zh, ru} لكل نص. السلة والطلب هوما store.js.
const V2 = require('./store-v2');
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let L = 'ar', U = {};
const t = x => (x == null ? '' : typeof x === 'string' ? x : (x[L] || x.en || x.ar || ''));
const LN = {
  ar: { n: 'العربية', f: 'ma' }, fr: { n: 'Français', f: 'fr' }, en: { n: 'English', f: 'gb' }, de: { n: 'Deutsch', f: 'de' },
  es: { n: 'Español', f: 'es' }, ko: { n: '한국어', f: 'kr' }, zh: { n: '中文', f: 'cn' }, ru: { n: 'Русский', f: 'ru' },
};
// الدرابو بـ SVG (الإيموجي ما كيبانش فـ Windows)
const FLAG = {
  ma: '<rect width="30" height="20" fill="#c1272d"/><path d="M15 5.6l1.06 3.27h3.43l-2.78 2.02 1.06 3.27L15 12.14l-2.78 2.02 1.06-3.27-2.78-2.02h3.43z" fill="none" stroke="#006233" stroke-width=".9"/>',
  fr: '<rect width="10" height="20" fill="#0055a4"/><rect x="10" width="10" height="20" fill="#fff"/><rect x="20" width="10" height="20" fill="#ef4135"/>',
  gb: '<rect width="30" height="20" fill="#012169"/><path d="M0 0l30 20M30 0L0 20" stroke="#fff" stroke-width="4"/><path d="M0 0l30 20M30 0L0 20" stroke="#c8102e" stroke-width="1.6"/><path d="M15 0v20M0 10h30" stroke="#fff" stroke-width="6"/><path d="M15 0v20M0 10h30" stroke="#c8102e" stroke-width="3.4"/>',
  de: '<rect width="30" height="7" fill="#000"/><rect y="6.66" width="30" height="7" fill="#dd0000"/><rect y="13.33" width="30" height="6.67" fill="#ffce00"/>',
  es: '<rect width="30" height="20" fill="#aa151b"/><rect y="5" width="30" height="10" fill="#f1bf00"/>',
  kr: '<rect width="30" height="20" fill="#fff"/><circle cx="15" cy="10" r="5" fill="#cd2e3a"/><path d="M10 10a5 5 0 0 0 10 0 2.5 2.5 0 0 0-5 0 2.5 2.5 0 0 1-5 0z" fill="#0047a0"/><g stroke="#000" stroke-width=".9"><path d="M4.5 4.2l2.2-1.5M5.2 5.2l2.2-1.5M5.9 6.2l2.2-1.5M22.1 14.3l2.2 1.5M22.8 13.3l2.2 1.5M23.5 12.3l2.2 1.5M4.5 15.8l2.2 1.5M22.1 5.7l2.2-1.5"/></g>',
  cn: '<rect width="30" height="20" fill="#ee1c25"/><path d="M5 2.5l.9 2.7h2.8l-2.3 1.7.9 2.7L5 7.9 2.7 9.6l.9-2.7L1.3 5.2h2.8z" fill="#ffff00"/><g fill="#ffff00"><circle cx="10" cy="2" r=".8"/><circle cx="12" cy="4" r=".8"/><circle cx="12" cy="7" r=".8"/><circle cx="10" cy="9" r=".8"/></g>',
  eu: '<rect width="30" height="20" fill="#003399"/><g fill="#ffcc00">' + Array.from({ length: 12 }, (_, i) => `<circle cx="${(15 + 6 * Math.sin(i * Math.PI / 6)).toFixed(2)}" cy="${(10 - 6 * Math.cos(i * Math.PI / 6)).toFixed(2)}" r=".9"/>`).join('') + '</g>',
  us: '<rect width="30" height="20" fill="#fff"/>' + Array.from({ length: 7 }, (_, i) => `<rect y="${(i * 20 / 6.5).toFixed(2)}" width="30" height="1.54" fill="#b22234"/>`).join('') + '<rect width="13" height="10.8" fill="#3c3b6e"/>',
  ru: '<rect width="30" height="7" fill="#fff"/><rect y="6.66" width="30" height="7" fill="#0039a6"/><rect y="13.33" width="30" height="6.67" fill="#d52b1e"/>',
};
const flag = c => `<svg class="flag" viewBox="0 0 30 20" aria-hidden="true">${FLAG[c] || ''}</svg>`;
const setL = s => {
  const langs = s.d.langs || ['ar'];
  L = langs.includes(s.L) ? s.L : 'ar'; s.L = L;
  U = Object.assign({}, (s.d.ui || {}).en || {}, (s.d.ui || {})[L] || {});
};
const lq = () => (L === 'ar' ? '' : '?l=' + L);
const lqa = () => (L === 'ar' ? '' : '&l=' + L);
const money = n => `${Number(n).toLocaleString('fr-MA')} <small>${esc(U.cur)}</small>`;
const pct = z => z.old && z.old > z.price ? Math.round((1 - z.price / z.old) * 100) : 0;
const minZ = p => p.sizes.reduce((a, z) => (z.price < a.price ? z : a), p.sizes[0]);
const pic = (s, key) => V2.imgOf(s, key);
const cutU = (s, p) => p && p.cut ? V2.mediaUrl(s, p.cut + '.webp') : '';
function img(s, key, alt, cls, eager) {
  const u = pic(s, key);
  return u ? `<img class="${cls || ''}" src="${u}" alt="${esc(alt)}"${eager ? ' fetchpriority="high"' : ' loading="lazy"'} decoding="async" draggable="false">` : `<span class="${cls || ''} ph" role="img" aria-label="${esc(alt)}"></span>`;
}
function fimg(s, key, alt, cls, eager) {
  const u = pic(s, key);
  if (!u) return img(s, key, alt, cls, eager);
  return `<span class="${cls || ''} fitw"><img class="fb" src="${u}" alt="" aria-hidden="true" loading="lazy" decoding="async" draggable="false"><img class="ff" src="${u}" alt="${esc(alt)}"${eager ? ' fetchpriority="high"' : ' loading="lazy"'} decoding="async" draggable="false"></span>`;
}
function cut(s, p, cls, eager, alt) {
  const u = cutU(s, p);
  return u ? `<img class="cut ${cls || ''}" src="${u}" alt="${esc(alt == null ? t(p.name) : alt)}"${eager ? ' fetchpriority="high"' : ' loading="lazy"'} decoding="async" draggable="false">` : img(s, p.img, alt == null ? t(p.name) : alt, cls + ' as-cut', eager);
}
function vid(s, key, cls) {
  const v = V2.mediaUrl(s, key + '.mp4'), w = V2.mediaUrl(s, key + '.webm'), p = V2.imgOf(s, key);
  if (!v) return p ? `<img class="${cls}" src="${p}" alt="" loading="lazy">` : `<span class="${cls} ph"></span>`;
  return `<video class="${cls}" data-src="${v}"${w ? ` data-webm="${w}"` : ''}${p ? ` poster="${p}"` : ''} muted loop playsinline preload="none" aria-hidden="true"></video>`;
}
const stars = r => r ? `<span class="stars" aria-label="${esc(String(r[0]))}/5"><i style="--r:${r[0] / 5}"></i><em>${esc(String(r[0]))} · ${esc(String(r[1]))} ${esc(U.rate)}</em></span>` : '';
// زهرة الزعفران: 6 ورقات بنفسجية و3 خيوط حمر
const CROCUS = `<svg class="crocus" viewBox="0 0 100 100" aria-hidden="true"><g class="cr-p">${[0, 60, 120, 180, 240, 300].map(a => `<path d="M50 50C40 34 42 16 50 8c8 8 10 26 0 42Z" transform="rotate(${a} 50 50)"/>`).join('')}</g><g class="cr-s"><path d="M50 50 42 22"/><path d="M50 50 58 22"/><path d="M50 50 50 18"/></g></svg>`;
const ICON = {
  snow: '<path d="M12 2v20M3.3 7l17.4 10M3.3 17 20.7 7M9 4l3 2 3-2M9 20l3-2 3 2"/>',
  truck: '<path d="M3 7h11v9H3zM14 10h4l3 3v3h-7zM7 19a2 2 0 1 0 0-.01M17 19a2 2 0 1 0 0-.01"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3.2 3 14.8 0 18M12 3c-3 3.2-3 14.8 0 18"/>',
  seal: '<path d="M12 2l2.4 1.8 3-.2.9 2.9 2.5 1.7-1 2.8 1 2.8-2.5 1.7-.9 2.9-3-.2L12 22l-2.4-1.8-3 .2-.9-2.9-2.5-1.7 1-2.8-1-2.8 2.5-1.7.9-2.9 3 .2z"/><path d="M8.5 12l2.4 2.4 4.6-4.8"/>',
  cash: '<path d="M3 7h18v10H3zM7 12h.01M12 12a2 2 0 1 0 0-.01M17 12h.01"/>',
  hand: '<path d="M7 11V6a1.5 1.5 0 0 1 3 0v4M10 10V4.5a1.5 1.5 0 0 1 3 0V10M13 10V5.5a1.5 1.5 0 0 1 3 0V12M16 11.5a1.5 1.5 0 0 1 3 0V15a7 7 0 0 1-7 7h-.5A6.5 6.5 0 0 1 5 15.5L4 12.5a1.5 1.5 0 0 1 2.8-1.1L7 12"/>',
  sun: '<circle cx="12" cy="12" r="4.5"/><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8"/>',
  leaf: '<path d="M5 19c0-8 5-14 15-15-1 10-7 15-15 15Z"/><path d="M5 19 13 11"/>',
  drop: '<path d="M12 3c4 4.5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6.5 6-11Z"/>',
  pot: '<path d="M4 11h16l-1.5 7a2 2 0 0 1-2 1.6h-9a2 2 0 0 1-2-1.6Z"/><path d="M7 11c0-3 2.2-5 5-5s5 2 5 5M12 6V3.5"/>',
  gift: '<rect x="3.5" y="9" width="17" height="11.5" rx="1.5"/><path d="M2.5 9h19M12 9v11.5M12 9c-2-4-6-4-6-1.5S9.5 9 12 9Zm0 0c2-4 6-4 6-1.5S14.5 9 12 9Z"/>',
  heart: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z"/>',
};
const icon = k => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${ICON[k] || ICON.snow}</svg>`;
const ref = (d, r) => { const x = r && d.refs[r]; return x ? `<a class="ref" href="${esc(x.url)}" target="_blank" rel="noopener nofollow" dir="ltr">${esc(x.t)}</a>` : ''; };
const facts = (d, list) => `<ul class="facts">${(list || []).map((x, i) => `<li data-rv style="--d:${i}"><p>${esc(t(x.t))}</p>${ref(d, x.r)}</li>`).join('')}</ul>`;
const waHref = (d, msg) => d.brand.whatsapp ? `https://wa.me/${esc(d.brand.whatsapp)}${msg ? '?text=' + encodeURIComponent(t(msg)) : ''}` : '';
const href = (s, p) => `/wakala/s/${s.slug}/p/${p.id}${lq()}`;
const priceH = (p, z) => `<span class="price">${p.sizes.length > 1 ? `<em>${esc(U.from)}</em>` : ''}${money(z.price)}${z.old > z.price ? `<s>${z.old}</s>` : ''}</span>`;
const addB = (p, z, cls) => `<button class="bt sm${cls ? ' ' + cls : ''}" type="button" data-add="${p.id}" data-size="${p.sizes.indexOf(z)}"><span>${esc(U.add)}</span></button>`;
const sec = (cls, kicker, title, sub) => `<div class="sec-hd ${cls || ''}">${kicker ? `<p class="kicker">${CROCUS}<span>${esc(kicker)}</span></p>` : ''}<h2 data-rv>${esc(title)}</h2>${sub ? `<p class="sub" data-rv>${esc(sub)}</p>` : ''}</div>`;

function shell(s, title, body, extra) {
  setL(s);
  const d = s.d, base = `/wakala/s/${s.slug}`, dir = L === 'ar' ? 'rtl' : 'ltr';
  const prods = d.products.map(p => ({ id: p.id, name: t(p.name), sizes: p.sizes.map(z => ({ l: t(z.l), price: z.price })), img: cutU(s, p) || pic(s, p.img), pack: !!p.free_ship }));
  const logo = pic(s, d.brand.logo || 'logo');
  const self = (extra && extra.self) || '';
  const langs = (d.langs || ['ar']).map(x => `<a href="${base}${self}${x === 'ar' ? '' : '?l=' + x}" hreflang="${x}" lang="${x}"${x === L ? ' aria-current="true"' : ''}>${flag(LN[x].f)}<span>${esc(LN[x].n)}</span></a>`).join('');
  const ui = Object.assign({}, U);
  const top = t(d.topbar).split(' · ');
  return `<!doctype html><html lang="${L}" dir="${dir}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${esc(title)}</title><meta name="robots" content="noindex"><meta name="theme-color" content="#f6f4ef"><meta name="color-scheme" content="light">
<meta name="description" content="${esc(t(d.hero.sub))}"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(t(d.hero.sub))}">${pic(s, d.hero.img) ? `<meta property="og:image" content="${pic(s, d.hero.img)}">` : ''}
${(d.langs || []).map(x => `<link rel="alternate" hreflang="${x}" href="${base}${self}${x === 'ar' ? '' : '?l=' + x}">`).join('')}
<link rel="preload" href="/static/wakala/fonts/ReemKufi-700-arabic.woff2" as="font" type="font/woff2" crossorigin><link rel="stylesheet" href="/static/wakala/fonts/reemkufi.css?v=1"><link rel="stylesheet" href="/static/wakala/fonts/fonts.css?v=2"><link rel="stylesheet" href="/static/wakala/fonts/instrument.css?v=1">
<link rel="stylesheet" href="/static/wakala/store10.css?v=5">${d.lp ? '<link rel="stylesheet" href="/static/wakala/fonts/alexandria.css?v=1"><link rel="stylesheet" href="/static/wakala/store10lp.css?v=8">' : ''}</head>
<body class="v10" data-l="${L}"${d.lp ? ' data-lp' : ''}>
<canvas class="snow" aria-hidden="true"></canvas>
<a class="skip" href="#main">${esc(U.skip)}</a>
<div class="topbar"><div class="mq" aria-hidden="true"><div class="mq-t" dir="ltr">${Array.from({ length: 4 }, () => top.map(x => `<span dir="${dir}">${esc(x)}</span><i>✻</i>`).join('')).join('')}</div></div><p class="sr">${esc(t(d.topbar))}</p></div>
<header class="hd"><div class="wrap hd-in">
  <a class="logo" href="${base}${lq()}">${logo ? `<img src="${logo}" alt="" width="46" height="46">` : ''}<span><b>${esc(t(d.brand.name))}</b><small>${esc(t(d.brand.kind))}</small></span></a>
  <nav class="hd-nav" aria-label="${esc(U.menu)}"><a href="${base}${lq()}#shop">${esc(U.shop)}</a><a href="${base}${lq()}#flower">${esc(U.process)}</a><a href="${base}${lq()}#honey">${esc(U.honeyNav)}</a><a href="${base}${lq()}#gifts">${esc(U.gifts)}</a><a href="${base}${lq()}#tour">${esc(U.tour)}</a></nav>
  <div class="lang" data-lang><button type="button" class="lang-b" aria-haspopup="true" aria-expanded="false">${flag(LN[L].f)}<span>${esc(LN[L].n)}</span><svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2"/></svg></button><div class="lang-m" role="menu">${langs}</div></div>
  <button class="cartbtn" type="button" data-open-cart aria-haspopup="dialog"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" d="M5 7h14l-1.2 11.2a2 2 0 0 1-2 1.8H8.2a2 2 0 0 1-2-1.8L5 7Zm4 0V6a3 3 0 0 1 6 0v1"/></svg><span>${esc(U.order)}</span><b data-count>0</b></button>
</div></header>
<main id="main">${body}</main>
<footer class="ft"><div class="wrap ft-in">
  <div class="ft-brand">${logo ? `<img src="${logo}" alt="" width="72" height="72" loading="lazy">` : ''}<b>${esc(t(d.brand.name))}</b><p>${esc(t(d.brand.place))}</p></div>
  <div><h3>${esc(U.delivery)}</h3><p>${esc(t(d.delivery.text))}</p><p>${esc(t(d.delivery.abroad_text))}</p></div>
  <div><h3>${esc(U.contact)}</h3>${d.brand.phone ? `<a href="tel:${esc(d.brand.phone.replace(/\s/g, ''))}" dir="ltr">${esc(d.brand.phone)}</a>` : ''}${d.brand.whatsapp ? `<a href="${waHref(d)}" target="_blank" rel="noopener" data-ev="Contact">WhatsApp</a>` : ''}${d.brand.email ? `<a href="mailto:${esc(d.brand.email)}" dir="ltr">${esc(d.brand.email)}</a>` : ''}</div>
  <div><h3>${esc(U.cats)}</h3>${d.cats.map(c => `<a href="${base}?c=${esc(c.id)}${lqa()}#shop">${esc(t(c.name))}</a>`).join('')}</div>
</div><p class="wrap ft-note">${esc(U.ftnote)}</p></footer>
${d.brand.whatsapp ? `<a class="wa" href="${waHref(d)}" target="_blank" rel="noopener" data-ev="Contact" aria-label="${esc(U.wa)}"><svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path fill="currentColor" d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2c-1.5 0-3-.4-4.3-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.4.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5c-.2 0-.4.1-.7.3-.2.3-.9.9-.9 2.2s1 2.6 1.1 2.7c.1.2 1.9 2.9 4.6 4 1.7.7 2.4.8 3.2.7.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.2-1.2-.1-.1-.3-.2-.5-.3Z"/></svg></a>` : ''}
<div class="sheet" id="cart" role="dialog" aria-modal="true" aria-labelledby="cart-h" hidden><div class="sheet-bg" data-close></div><div class="sheet-box">
  <div class="sheet-hd"><h2 id="cart-h">${esc(U.order)}</h2><button type="button" class="x" data-close aria-label="${esc(U.close)}">×</button></div>
  <div data-lines></div><div class="totals" data-totals></div>
  <form class="cod" data-cod novalidate>
    ${d.delivery.abroad ? `<fieldset class="dest"><legend>${esc(U.dest)}</legend><label><input type="radio" name="dest" value="ma" checked><span>${flag('ma')}${esc(U.destMa)}</span></label><label><input type="radio" name="dest" value="abroad"><span>${icon('globe')}${esc(U.destAbroad)}</span></label></fieldset>` : ''}
    <label><span>${esc(U.name)}</span><input name="name" autocomplete="name" required maxlength="80"></label>
    <label><span>${esc(U.phone)}</span><input name="phone" type="tel" inputmode="tel" autocomplete="tel" required maxlength="20" dir="ltr"></label>
    <label class="cty" hidden><span>${esc(U.country)}</span><input name="country" autocomplete="country-name" maxlength="60"></label>
    <label><span>${esc(U.city)}</span><input name="city" autocomplete="address-level2" required maxlength="60"></label>
    <label><span>${esc(U.address)}</span><input name="address" autocomplete="street-address" maxlength="200"></label>
    <label><span>${esc(U.note)}</span><input name="note" maxlength="300"></label>
    <input name="website" class="hp" tabindex="-1" autocomplete="off" aria-hidden="true">
    <p class="err" data-err role="alert" hidden></p>
    <button class="bt big" type="submit"><span>${esc(U.confirm)}</span></button>
    <p class="mute" data-codnote>${esc(U.cod)}</p>
  </form>
</div></div>
<script>window.WK=${JSON.stringify({ slug: s.slug, L, cur: U.cur, ui, free: 0, fee: d.delivery.fee || 0, feeMa: d.delivery.fee || 0, feeNote: '', abroadNote: t(d.delivery.abroad_fee), sub: null, products: prods }).replace(/</g, '\\u003c')};</script>
${extra && extra.js ? `<script>${extra.js}</script>` : ''}
<script src="/static/wakala/store.js?v=3" defer></script><script src="/static/wakala/store10.js?v=1" defer></script></body></html>`;
}

function card(s, p, i) {
  const z = minZ(p), off = pct(z);
  return `<article class="pc" data-cat="${esc(p.cat)}" style="--i:${i % 12}">
  <a class="pc-img" href="${href(s, p)}" aria-label="${esc(t(p.name))}"><span class="pc-bg">${img(s, p.img, '', 'im')}</span>${s.d.lp && !cutU(s, p) ? fimg(s, p.img, t(p.name), 'pc-fit') : cut(s, p, 'pc-cut', false, '')}${off ? `<span class="off" dir="ltr">−${off}%</span>` : ''}${p.best ? `<span class="tagb">${esc(U.bestTag)}</span>` : ''}</a>
  <div class="pc-b"><p class="lat" dir="ltr">${esc(p.latin || '')}</p><h3><a href="${href(s, p)}">${esc(t(p.name))}</a></h3>${stars(p.rating)}<p class="pc-s">${esc(t(p.short))}</p>
  <div class="pc-f">${priceH(p, z)}${addB(p, z)}</div></div></article>`;
}
function flow(s, list) {
  const one = p => { const z = minZ(p); return `<article class="fi"><a class="fi-img" href="${href(s, p)}" tabindex="-1" draggable="false"><span class="halo" aria-hidden="true"></span>${cut(s, p, 'fi-cut', false, t(p.name))}</a><div class="fi-b"><h3><a href="${href(s, p)}" draggable="false">${esc(t(p.name))}</a></h3><div class="pc-f">${priceH(p, z)}${addB(p, z)}</div></div></article>`; };
  return `<div class="flow" data-flow><div class="flow-t">${list.map(one).join('')}</div></div>`;
}
// الباب: حقل الزعفران تحت الجبال الحمرين، والمنتوجات كيدورو قدامو كبار
function portal(s, d, list) {
  return `<div class="pt" data-portal>
  <div class="door"><span class="door-ph">${img(s, d.hero.img, '', 'im', true)}</span><span class="door-fade" aria-hidden="true"></span></div>
  <div class="pt-track">${list.map((p, i) => `<a class="pt-it" href="${href(s, p)}" data-i="${i}" aria-label="${esc(t(p.name))}" draggable="false">${cut(s, p, 'pt-cut', i < 2, '')}</a>`).join('')}</div>
  <div class="pt-caps">${list.map((p, i) => { const z = minZ(p); return `<div class="pt-cap${i ? '' : ' on'}" data-i="${i}"><b>${esc(t(p.name))}</b><span class="pt-pr">${priceH(p, z)}${addB(p, z)}</span></div>`; }).join('')}</div>
  <div class="pt-dots" role="tablist">${list.map((p, i) => `<button type="button" data-pt-go="${i}" aria-label="${esc(t(p.name))}"${i ? '' : ' aria-current="true"'}></button>`).join('')}</div>
</div>`;
}
function trust(d) {
  return `<section class="trust-s"><div class="wrap trust-g">${(d.trust || []).map((x, i) => `<div class="tr" data-rv style="--d:${i}">${icon(x.icon)}<span><b>${esc(t(x.t))}</b><small>${esc(t(x.d))}</small></span></div>`).join('')}</div></section>`;
}
function process(s, d) {
  const x = d.process; if (!x) return '';
  return `<section class="flower" id="flower"><div class="wrap">${sec('', t(x.kicker), t(x.title), t(x.sub))}
  ${x.video ? `<div class="bloom" data-rv>${vid(s, x.video, 'fv')}<div class="bloom-t"><h3>${esc(t(x.vt))}</h3><p>${esc(t(x.vd))}</p></div></div>` : ''}
  <ol class="fl-steps">${x.steps.map((st, i) => `<li class="fl-st" data-rv style="--d:${i}"><div class="fl-ph arch">${img(s, st.img, t(st.t), 'im')}</div><div class="fl-t"><span class="fl-n">${String(i + 1).padStart(2, '0')}</span><h3>${esc(t(st.t))}</h3><p>${esc(t(st.d))}</p></div></li>`).join('')}</ol>
  <div class="nums">${(d.numbers || []).map((n, i) => `<div class="num" data-rv style="--d:${i}"><b data-num="${esc(n.n)}">${esc(n.n)}</b><span>${esc(t(n.t))}</span>${n.r ? ref(d, n.r) : ''}</div>`).join('')}</div>
</div></section>`;
}
function needs(s, d) {
  const byId = id => d.products.find(p => p.id === id);
  if (!d.needs || !d.needs.length) return '';
  return `<section class="needs" id="needs"><div class="wrap">${sec('', '', U.needs, '')}
  <div class="nd-tabs" role="tablist">${d.needs.map((n, i) => `<button type="button" role="tab" data-need="${esc(n.id)}" aria-selected="${i ? 'false' : 'true'}">${icon(n.icon)}<span><b>${esc(t(n.t))}</b><small>${esc(t(n.d))}</small></span></button>`).join('')}</div>
  <div class="nd-panes">${d.needs.map((n, i) => `<div class="nd-p${i ? '' : ' on'}" data-pane="${esc(n.id)}">${n.pids.map(byId).filter(Boolean).map((p, k) => { const z = minZ(p); return `<a class="nd-c" href="${href(s, p)}" style="--k:${k}">${cut(s, p, 'nd-cut', false, '')}<span class="nd-t"><b>${esc(t(p.name))}</b>${priceH(p, z)}</span></a>`; }).join('')}</div>`).join('')}</div>
  </div></section>`;
}
function honey(s, d) {
  const h = d.honeys; if (!h) return '';
  const byId = id => d.products.find(p => p.id === id);
  return `<section class="honey" id="honey"><div class="wrap">${sec('', t(h.kicker), t(h.title), t(h.sub))}
  <div class="hn-g">${h.rows.map((r, i) => { const p = byId(r.pid); if (!p) return ''; return `<article class="hn" data-rv style="--d:${i}">
    <a class="hn-ph" href="${href(s, p)}">${img(s, p.img, '', 'im')}<span class="hn-col" style="--c:${esc(r.color)}" aria-hidden="true"></span></a>
    <div class="hn-b"><h3><a href="${href(s, p)}">${esc(t(p.name))}</a></h3><dl><div><dt>${esc(U.taste)}</dt><dd>${esc(t(r.taste))}</dd></div><div><dt>${esc(U.bestFor)}</dt><dd>${esc(t(r.best))}</dd></div></dl>
    <div class="hn-sz">${p.sizes.map((z, k) => `<button type="button" class="chip" data-add="${p.id}" data-size="${k}"><em>${esc(t(z.l))}</em><b>${money(z.price)}</b></button>`).join('')}</div></div></article>`; }).join('')}</div>
  ${h.note ? `<p class="hn-note" data-rv>${esc(t(h.note))}</p>` : ''}
</div></section>`;
}
function compare(d) {
  const c = d.compare; if (!c) return '';
  return `<section class="cmp"><div class="wrap narrow">${sec('', '', t(c.title), t(c.sub))}
  <div class="cmp-t" data-rv role="table"><div class="cmp-r cmp-h" role="row"><span role="columnheader"></span><span role="columnheader" class="us">${esc(t(c.us))}</span><span role="columnheader">${esc(t(c.them))}</span></div>
  ${c.rows.map(r => `<div class="cmp-r" role="row"><span role="rowheader">${esc(t(r.k))}</span><span role="cell" class="us"><i class="yes" aria-hidden="true">✓</i>${esc(t(r.us))}</span><span role="cell"><i class="no" aria-hidden="true">–</i>${esc(t(r.them))}</span></div>`).join('')}</div>
</div></section>`;
}
function chapters(s, d) {
  const base = `/wakala/s/${s.slug}`;
  return `<section class="chap" id="science"><div class="wrap">${sec('', '', U.science, U.scienceSub)}
  ${d.chapters.map((f, k) => `<article class="ch${k % 2 ? ' flip' : ''}">
    <div class="ch-ph"><div class="arch big" data-rv>${img(s, f.imgs[0], '', 'im')}</div>${f.imgs[1] ? `<div class="arch small" data-rv>${img(s, f.imgs[1], '', 'im')}</div>` : ''}</div>
    <div class="ch-t"><p class="ch-k">${String(k + 1).padStart(2, '0')} / ${String(d.chapters.length).padStart(2, '0')}</p><h3 data-rv>${esc(t(f.title))}</h3><p class="lead" data-rv>${esc(t(f.body))}</p>${facts(d, f.facts)}
    <a class="bt ghost" href="${base}?c=${esc(f.cta)}${lqa()}#shop"><span>${esc(t((d.cats.find(c => c.id === f.cta) || {}).name) || U.shop)}</span></a></div>
  </article>`).join('')}
</div></section>`;
}
function clay(s, d) {
  const c = d.clay; if (!c) return '';
  const list = d.products.filter(p => p.cat === 'clay');
  return `<section class="clay" id="clay"><div class="wrap clay-in">
  <div class="clay-ph arch" data-rv>${img(s, c.img, t(c.title), 'im')}</div>
  <div class="clay-t">${sec('', t(c.kicker), t(c.title), t(c.body))}
  <div class="clay-l">${list.map(p => { const z = minZ(p); return `<a class="clay-c" href="${href(s, p)}">${img(s, p.img, '', 'im')}<span><b>${esc(t(p.name))}</b>${priceH(p, z)}</span></a>`; }).join('')}</div></div>
</div></section>`;
}
function gifts(s, d) {
  const packs = d.products.filter(p => p.cat === 'gifts');
  const c = d.cats.find(x => x.id === 'gifts') || {};
  return `<section class="gifts" id="gifts"><div class="wrap">${sec('', '', t(c.name), t(c.short))}
  <div class="cof">${packs.map((p, i) => { const z = minZ(p); return `<article class="cf" data-rv style="--d:${i}"><a class="cf-img" href="${href(s, p)}">${cut(s, p, 'cf-cut', false, t(p.name))}${pct(z) ? `<span class="off" dir="ltr">−${pct(z)}%</span>` : ''}</a>
    <div class="cf-b"><h3><a href="${href(s, p)}">${esc(t(p.name))}</a></h3><ul>${(p.contents || []).map(x => `<li>${esc(t(x))}</li>`).join('')}</ul>
    <div class="pc-f">${priceH(p, z)}${addB(p, z)}</div></div></article>`; }).join('')}</div>
</div></section>`;
}
function tour(s, d) {
  const x = d.tour; if (!x) return '';
  return `<section class="tour" id="tour"><div class="wrap tour-in">
  <div class="tour-v"><div class="arch phone" data-rv>${vid(s, x.video, 'fv')}</div></div>
  <div class="tour-t">${sec('', t(x.kicker), t(x.title), t(x.body))}
  <div class="tour-g">${x.imgs.map((k, i) => `<figure data-rv style="--d:${i}">${img(s, k, '', 'im')}</figure>`).join('')}</div>
  ${x.place ? `<p class="tour-p">${icon('globe')}<span>${esc(t(x.place))}</span></p>` : ''}</div>
</div></section>`;
}
function certs(s, d) {
  const c = d.certs; if (!c) return '';
  return `<section class="certs" id="certs"><div class="wrap">${sec('', t(c.kicker), t(c.title), t(c.body))}
  <div class="ce-g">${c.items.map((x, i) => `<div class="ce" data-rv style="--d:${i}">${x.flag ? flag(x.flag) : icon(x.icon || 'seal')}<b>${esc(t(x.t))}</b><small>${esc(t(x.d))}</small></div>`).join('')}</div>
  <div class="ce-row"><figure class="ce-ph" data-rv>${img(s, c.img, '', 'im')}<figcaption>${esc(t(c.cap))}</figcaption></figure>
  <div class="ce-ship" data-rv>${icon('globe')}<h3>${esc(t(c.shipT))}</h3><p>${esc(t(c.shipD))}</p>${d.brand.whatsapp ? `<a class="bt" href="${waHref(d, c.wa)}" target="_blank" rel="noopener" data-ev="Contact"><span>${esc(U.askWa)}</span></a>` : ''}</div></div>
</div></section>`;
}
function story(s, d) {
  const x = d.story; if (!x) return '';
  return `<section class="story" id="story"><div class="wrap story-in">
  <div class="story-ph">${x.imgs.map((k, i) => `<div class="arch s${i}" data-rv>${img(s, k, '', 'im')}</div>`).join('')}</div>
  <div class="story-t">${sec('', t(x.kicker), t(x.title), '')}<p class="lead big" data-rv>${esc(t(x.body))}</p></div>
</div></section>`;
}

function home(s, cat) {
  setL(s);
  const d = s.d, h = d.hero;
  cat = cat || '';
  const counts = Object.fromEntries(d.cats.map(c => [c.id, d.products.filter(p => p.cat === c.id).length]));
  const byId = id => d.products.find(p => p.id === id);
  const ring = (d.ring || []).map(byId).filter(Boolean);
  const best = d.products.filter(p => p.best);
  return `
<section class="hero"><div class="wrap hero-in">
  <div class="hero-t">
    <p class="kicker">${CROCUS}<span>${esc(t(h.kicker))}</span></p>
    <h1>${esc(t(h.title))}</h1>
    <p class="lead">${esc(t(h.sub))}</p>
    <div class="ctas"><a class="bt big" href="#shop"><span>${esc(U.shop)}</span></a><a class="bt ghost" href="#flower"><span>${esc(U.process)}</span></a></div>
    <ul class="hero-m">${(h.marks || []).map(m => `<li>${icon(m.icon)}<span>${esc(t(m.t))}</span></li>`).join('')}</ul>
  </div>
  ${portal(s, d, ring)}
</div></section>
${trust(d)}
<section class="best" id="best"><div class="wrap">${sec('row', '', U.best, '')}</div>${flow(s, best.length >= 3 ? best : d.products.slice(0, 8))}</section>
${process(s, d)}
${needs(s, d)}
<section class="shop" id="shop"><div class="wrap">
  ${sec('', '', U.shop, U.count.replace('{n}', d.products.length))}
  <div class="tabs" role="tablist" aria-label="${esc(U.cats)}"><button role="tab" type="button" data-tab="" aria-selected="${cat ? 'false' : 'true'}">${esc(U.all)} <i>${d.products.length}</i></button>${d.cats.map(c => `<button role="tab" type="button" data-tab="${esc(c.id)}" aria-selected="${cat === c.id ? 'true' : 'false'}">${esc(t(c.name))} <i>${counts[c.id]}</i></button>`).join('')}</div>
  <div class="grid" data-grid data-cur="${esc(cat)}">${d.products.map((p, i) => card(s, p, i)).join('')}</div>
</div></section>
${honey(s, d)}
${compare(d)}
${chapters(s, d)}
${clay(s, d)}
${gifts(s, d)}
${tour(s, d)}
${certs(s, d)}
${story(s, d)}
<section class="faq" id="faq"><div class="wrap narrow">${sec('', '', U.faq, '')}${d.faq.map((x, i) => `<details data-rv style="--d:${i}"><summary>${esc(t(x.q))}</summary><p>${esc(t(x.a))}</p></details>`).join('')}
<details class="refs"><summary>${esc(U.sources)} (${Object.keys(d.refs).length})</summary><ol dir="ltr">${Object.values(d.refs).map(r => `<li><a href="${esc(r.url)}" target="_blank" rel="noopener nofollow">${esc(r.t)}</a></li>`).join('')}</ol></details></div></section>`;
}

// صفحة كتبيع (النسخة 3، الدفعة 2): هوك، مقارنة، اختبار، أسئلة، دعوة للطلب. كتبان غير إلا كانت p.hook.
function sellTop(s, p) {
  if (!p.hook) return '';
  const h = p.hook;
  return `<section class="sx-hook"><div class="wrap narrow">
  ${h.k ? `<p class="kicker sx-k">${CROCUS}<span>${esc(t(h.k))}</span></p>` : ''}<h2 class="sx-h" data-rv>${esc(t(h.h))}</h2>
  ${h.sub ? `<p class="sx-sub" data-rv>${esc(t(h.sub))}</p>` : ''}
  ${h.pts && h.pts.length ? `<ul class="sx-pts">${h.pts.map((x, i) => `<li data-rv style="--d:${i}"><span class="sx-ck">✓</span><span>${esc(t(x))}</span></li>`).join('')}</ul>` : ''}
</div></section>
${p.vs ? `<section class="sx-vs"><div class="wrap">${sec('', '', t(p.vs.h), '')}<div class="sx-vs-in">
  <div class="sx-bad" data-rv><h3>${esc(t(p.vs.badH))}</h3><ul>${p.vs.bad.map(x => `<li><span class="sx-x">✕</span>${esc(t(x))}</li>`).join('')}</ul></div>
  <div class="sx-good" data-rv><h3>${esc(t(p.vs.goodH))}</h3><ul>${p.vs.good.map(x => `<li><span class="sx-ck">✓</span>${esc(t(x))}</li>`).join('')}</ul></div>
</div></div></section>` : ''}`;
}
function sellEnd(s, p) {
  if (!p.hook) return '';
  return `${p.proof ? `<section class="sx-proof"><div class="wrap narrow">${sec('', t(p.proof.k), t(p.proof.h), '')}<ol class="sx-steps">${p.proof.steps.map((x, i) => `<li data-rv style="--d:${i}"><b>${i + 1}</b><span>${esc(t(x))}</span></li>`).join('')}</ol></div></section>` : ''}
${p.pfaq && p.pfaq.length ? `<section class="faq sx-faq"><div class="wrap narrow">${sec('', '', U.faq, '')}${p.pfaq.map((x, i) => `<details data-rv style="--d:${i}"${i ? '' : ' open'}><summary>${esc(t(x.q))}</summary><p>${esc(t(x.a))}</p></details>`).join('')}</div></section>` : ''}
${p.cta ? `<section class="sx-cta"><div class="wrap narrow"><h2 data-rv>${esc(t(p.cta.h))}</h2>${p.cta.sub ? `<p data-rv>${esc(t(p.cta.sub))}</p>` : ''}<a class="bt big" href="#buy"><span>${esc(U.now)}</span></a></div></section>` : ''}`;
}
// صفحة المنتج الغنية (النسخة 3): المذاق، شنو كيدير ف الجسم، المواد والفيتامينات، لمن كيصلح.
// كتبان غير إلا كانت هاد الحقول فالمنتج، النسخة 1 ما فيهاش وكتبقى كيف هيا.
function rich(s, p) {
  if (!(p.taste || (p.helps && p.helps.length) || (p.nutrients && p.nutrients.length) || (p.suits && p.suits.length))) return '';
  const d = s.d, gal = (p.gal && p.gal.length ? p.gal : [p.img]).filter(k => pic(s, k));
  const ph = gal[1] || gal[0] || p.img;
  const ref = r => (r && d.refs[r] ? `<a class="rx-ref" href="${esc(d.refs[r].url)}" target="_blank" rel="noopener nofollow">${icon('seal')}<span>${esc(U.study)}</span></a>` : '');
  return `${p.taste ? `<section class="rx-taste"><div class="wrap rx-taste-in">
  <div class="rx-tf" data-rv><div class="arch rx-arch">${img(s, ph, '', 'im')}</div>${cutU(s, p) ? cut(s, p, 'rx-cut', false, '') : ''}</div>
  <div class="rx-tt">${sec('', U.tasteK, U.tasteH, '')}<p class="rx-lead" data-rv>${esc(t(p.taste))}</p>
  ${p.notes && p.notes.length ? `<ul class="rx-notes" data-rv>${p.notes.map(x => `<li>${esc(t(x))}</li>`).join('')}</ul>` : ''}</div>
</div></section>` : ''}
${p.helps && p.helps.length ? `<section class="rx-helps"><div class="wrap">${sec('', U.helpsK, U.helpsH, U.helpsSub)}<div class="rx-hg">${p.helps.map((h, i) => `<article class="rx-h" data-rv style="--d:${i}"><div class="rx-hi">${icon(h.icon || 'leaf')}</div><h3>${esc(t(h.t))}</h3><p>${esc(t(h.d))}</p>${ref(h.r)}</article>`).join('')}</div></div></section>` : ''}
${(p.nutrients && p.nutrients.length) || (p.suits && p.suits.length) ? `<section class="rx-ns"><div class="wrap rx-ns-in">
  ${p.nutrients && p.nutrients.length ? `<div class="rx-nu"><h2 data-rv>${esc(U.nutriH)}</h2>${p.per ? `<p class="mute rx-per">${esc(t(p.per))}</p>` : ''}<ul class="rx-nl">${p.nutrients.map((n, i) => `<li data-rv style="--d:${i}"><div class="rx-nk"><b>${esc(t(n.k))}</b>${n.v ? `<span dir="ltr">${esc(t(n.v))}</span>` : ''}</div><p>${esc(t(n.d))}</p></li>`).join('')}</ul></div>` : ''}
  ${p.suits && p.suits.length ? `<div class="rx-su"><h2 data-rv>${esc(U.suitsH)}</h2><ul class="rx-sl">${p.suits.map((x, i) => `<li data-rv style="--d:${i}">${icon('heart')}<span>${esc(t(x))}</span></li>`).join('')}</ul></div>` : ''}
</div></section>` : ''}`;
}

// لاندينغ بيج لكل منتج (النسخة 3): فونت Alexandria، بوطونات دايرين، أنيميشن هادية، كتبة قليلة.
// كتخدم غير إلا d.lp والمنتج عندو p.hook. النسخة 1 ما فيهاش d.lp.
function landing(s, p) {
  setL(s);
  const d = s.d, base = `/wakala/s/${s.slug}`, c = d.cats.find(x => x.id === p.cat) || {};
  const others = d.products.filter(x => x.id !== p.id);
  const rel = [...others.filter(x => x.cat === p.cat), ...others.filter(x => x.cat !== p.cat)].slice(0, 12);
  const gal = (p.gal && p.gal.length ? p.gal : [p.img]).filter(k => pic(s, k));
  const z0 = minZ(p), h = p.hook || {}, hasCut = !!cutU(s, p);
  const ref = r => (r && d.refs[r] ? `<a class="lp-ref" href="${esc(d.refs[r].url)}" target="_blank" rel="noopener nofollow">${icon('seal')}<span>${esc(U.study)}</span></a>` : '');
  const badges = (p.badges || []).map((b, i) => `<span class="lp-badge b${i}">${icon(b.icon || 'seal')}${esc(t(b.t))}</span>`).join('');
  const sizes = p.sizes.length > 1
    ? `<fieldset class="lp-sizes"><legend>${esc(U.size)}</legend>${p.sizes.map((z, i) => `<label><input type="radio" name="size" value="${i}"${i ? '' : ' checked'}><span><em>${esc(t(z.l))}</em><b>${money(z.price)}</b></span></label>`).join('')}</fieldset>`
    : `<input type="hidden" name="size" value="0"><p class="lp-one">${esc(t(z0.l))} · <b>${money(z0.price)}</b></p>`;
  return `<section class="lp-hero"><div class="wrap lp-hero-in">
  <div class="lp-vis" data-rv>
    <div class="lp-glow" aria-hidden="true"></div><div class="lp-ring" aria-hidden="true"></div>
    <div class="arch lp-arch">${fimg(s, (hasCut ? gal[1] : gal[0]) || gal[0] || p.img, '', 'im', true)}</div>
    ${hasCut ? cut(s, p, 'lp-cut', true) : ''}${badges}
  </div>
  <div class="lp-txt">
    <nav class="crumbs" aria-label="${esc(U.crumbs)}"><a href="${base}${lq()}#shop">${esc(U.shop)}</a><span aria-hidden="true">/</span><a href="${base}?c=${esc(p.cat)}${lqa()}#shop">${esc(t(c.name))}</a></nav>
    ${h.k ? `<p class="lp-chip">${CROCUS}<span>${esc(t(h.k))}</span></p>` : ''}
    <h1 class="lp-h1">${esc(t(h.h || p.name))}</h1>
    <p class="lp-name">${esc(t(p.name))}</p>
    ${h.sub ? `<p class="lp-sub">${esc(t(h.sub))}</p>` : ''}
    <form class="buy lp-buy" id="buy" data-buy="${p.id}">
      ${sizes}
      <div class="lp-row"><div class="qty lp-qty"><button type="button" data-q="-1" aria-label="−">−</button><input name="qty" value="1" inputmode="numeric" aria-label="${esc(U.qty)}"><button type="button" data-q="1" aria-label="+">+</button></div>
      <button class="lp-btn" type="submit" data-now><span>${esc(U.now)}</span>${icon('truck')}</button></div>
      <button class="lp-btn2" type="button" data-addform><span>${esc(U.add)}</span></button>
      <ul class="lp-trust"><li>${icon('cash')}<span>${esc(U.cod)}</span></li><li>${icon('truck')}<span>${esc(U.lpShip || t(d.delivery.text))}</span></li><li>${icon('globe')}<span>${esc(U.lpWorld || t(d.delivery.abroad_text))}</span></li></ul>
    </form>
  </div>
</div></section>
${p.pain && p.pain.items ? `<section class="lp-pain"><div class="wrap">
  <div class="lp-hd">${p.pain.k ? `<p class="lp-chip">${CROCUS}<span>${esc(t(p.pain.k))}</span></p>` : ''}<h2 class="lp-h2" data-rv>${esc(t(p.pain.h))}</h2></div>
  <ol class="lp-pain-l">${p.pain.items.map((x, i) => `<li data-rv style="--d:${i}"><p class="lp-pp"><i aria-hidden="true">✕</i><b>${esc(t(x.p))}</b></p><p class="lp-ps"><i aria-hidden="true">✓</i><span>${esc(t(x.s))}</span></p></li>`).join('')}</ol>
  <p class="lp-pain-cta"><a class="lp-btn sm" href="#buy"><span>${esc(U.now)}</span></a></p>
</div></section>` : ''}
${h.pts && h.pts.length ? `<section class="lp-pts"><div class="wrap"><ul>${h.pts.map((x, i) => `<li data-rv style="--d:${i}"><span class="lp-pi">${icon((p.ptIcons || [])[i] || ['sun', 'leaf', 'seal', 'heart'][i % 4])}</span><span>${esc(t(x))}</span></li>`).join('')}</ul></div></section>` : ''}
${gal.length > 1 ? `<section class="lp-gal"><div class="wrap"><div class="lp-gal-in">${gal.map((k, i) => `<figure data-rv style="--d:${i}">${fimg(s, k, t(p.name), 'im')}</figure>`).join('')}</div></div></section>` : ''}
${p.taste ? `<section class="lp-taste"><div class="wrap lp-split">
  <div class="arch lp-arch2" data-rv>${fimg(s, (hasCut ? gal[2] : gal[1]) || gal[0] || p.img, '', 'im')}</div>
  <div><p class="lp-chip">${CROCUS}<span>${esc(t(p.tasteK || '') || U.tasteK)}</span></p><h2 class="lp-h2" data-rv>${esc(t(p.tasteH || '') || U.tasteH)}</h2><p class="lp-p" data-rv>${esc(t(p.taste))}</p>
  ${p.notes && p.notes.length ? `<ul class="lp-notes" data-rv>${p.notes.map(x => `<li>${esc(t(x))}</li>`).join('')}</ul>` : ''}
  <a class="lp-btn sm" href="#buy"><span>${esc(U.now)}</span></a></div>
</div></section>` : ''}
${p.helps && p.helps.length ? `<section class="lp-ben"><div class="wrap"><div class="lp-hd"><p class="lp-chip">${CROCUS}<span>${esc(U.helpsK)}</span></p><h2 class="lp-h2" data-rv>${esc(U.helpsH)}</h2></div>
<div class="lp-ben-g">${p.helps.map((x, i) => `<article class="lp-b" data-rv style="--d:${i}"><span class="lp-bi">${icon(x.icon || 'leaf')}</span><h3>${esc(t(x.t))}</h3>${x.s ? `<p class="lp-bs">${esc(t(x.s))}</p>` : ''}<details><summary>${esc(U.how)}</summary><p>${esc(t(x.d))}</p>${ref(x.r)}</details></article>`).join('')}</div></div></section>` : ''}
${p.vs ? `<section class="lp-vs"><div class="wrap"><div class="lp-hd"><h2 class="lp-h2" data-rv>${esc(t(p.vs.h))}</h2></div><div class="lp-vs-in">
  <div class="lp-bad" data-rv><h3>${esc(t(p.vs.badH))}</h3><ul>${p.vs.bad.map(x => `<li><i>✕</i>${esc(t(x))}</li>`).join('')}</ul></div>
  <div class="lp-good" data-rv><h3>${esc(t(p.vs.goodH))}</h3><ul>${p.vs.good.map(x => `<li><i>✓</i>${esc(t(x))}</li>`).join('')}</ul></div>
</div></div></section>` : ''}
${p.nutrients && p.nutrients.length ? `<section class="lp-nu"><div class="wrap"><div class="lp-hd"><h2 class="lp-h2" data-rv>${esc(U.nutriH)}</h2>${p.per ? `<p class="lp-per">${esc(t(p.per))}</p>` : ''}</div>
<ul class="lp-nu-g">${p.nutrients.map((n, i) => `<li data-rv style="--d:${i}"><b dir="auto"${/\d/.test(t(n.v) || '') ? '' : ' class="w"'}>${esc(t(n.v) || '•')}</b><span>${esc(t(n.k))}</span><small>${esc(t(n.d))}</small></li>`).join('')}</ul></div></section>` : ''}
${p.suits && p.suits.length ? `<section class="lp-su"><div class="wrap"><div class="lp-hd"><h2 class="lp-h2" data-rv>${esc(U.suitsH)}</h2></div><ul class="lp-su-l">${p.suits.map((x, i) => `<li data-rv style="--d:${i}">${icon('heart')}<span>${esc(t(x))}</span></li>`).join('')}</ul></div></section>` : ''}
${p.proof ? `<section class="lp-proof"><div class="wrap"><div class="lp-hd"><p class="lp-chip">${CROCUS}<span>${esc(t(p.proof.k))}</span></p><h2 class="lp-h2" data-rv>${esc(t(p.proof.h))}</h2></div><ol>${p.proof.steps.map((x, i) => `<li data-rv style="--d:${i}"><b>${i + 1}</b><span>${esc(t(x))}</span></li>`).join('')}</ol></div></section>` : ''}
${p.pfaq && p.pfaq.length ? `<section class="lp-faq"><div class="wrap narrow"><div class="lp-hd"><h2 class="lp-h2" data-rv>${esc(U.faq)}</h2></div>${p.pfaq.map((x, i) => `<details data-rv style="--d:${i}"${i ? '' : ' open'}><summary>${esc(t(x.q))}</summary><p>${esc(t(x.a))}</p></details>`).join('')}</div></section>` : ''}
${p.cta ? `<section class="lp-cta"><div class="wrap narrow"><h2 data-rv>${esc(t(p.cta.h))}</h2>${p.cta.sub ? `<p data-rv>${esc(t(p.cta.sub))}</p>` : ''}<a class="lp-btn light" href="#buy"><span>${esc(U.now)}</span></a></div></section>` : ''}
<section class="best related"><div class="wrap">${sec('row', '', U.more, '')}</div>${flow(s, rel)}</section>`;
}
function product(s, p) {
  if (s.d.lp && p.hook) return landing(s, p);
  setL(s);
  const d = s.d, base = `/wakala/s/${s.slug}`, c = d.cats.find(x => x.id === p.cat) || {};
  const inc = (p.includes || []).map(id => d.products.find(x => x.id === id)).filter(Boolean);
  const others = d.products.filter(x => x.id !== p.id);
  const rel = [...others.filter(x => x.cat === p.cat), ...others.filter(x => x.cat !== p.cat)].slice(0, 12);
  const gal = (p.gal && p.gal.length ? p.gal : [p.img]).filter(k => pic(s, k));
  const hasCut = !!cutU(s, p);
  const z0 = p.sizes[0];
  const frames = [hasCut ? `<figure class="gal-f stagef on" data-i="0">${cut(s, p, 'big-cut', true)}</figure>` : '']
    .concat(gal.map((k, i) => `<figure class="gal-f${!hasCut && !i ? ' on' : ''}" data-i="${i + (hasCut ? 1 : 0)}">${img(s, k, '', 'im', !hasCut && !i)}</figure>`)).filter(Boolean);
  const thumbs = [hasCut ? cut(s, p, 'th-cut', false, '') : ''].concat(gal.map(k => img(s, k, '', 'im'))).filter(Boolean);
  return `<section class="pd"><div class="wrap">
<nav class="crumbs" aria-label="${esc(U.crumbs)}"><a href="${base}${lq()}#shop">${esc(U.shop)}</a><span aria-hidden="true">/</span><a href="${base}?c=${esc(p.cat)}${lqa()}#shop">${esc(t(c.name))}</a></nav>
<div class="pd-in">
  <div class="gal" data-gal>
    <div class="gal-main">${frames.join('')}</div>
    ${thumbs.length > 1 ? `<div class="gal-th" role="tablist" aria-label="${esc(U.pics)}">${thumbs.map((th, i) => `<button type="button" role="tab" data-g="${i}" aria-selected="${i ? 'false' : 'true'}" aria-label="${esc(U.pic)} ${i + 1}">${th}</button>`).join('')}</div>` : ''}
  </div>
  <div class="pd-b"><p class="lat" dir="ltr">${esc(p.latin || '')}</p><h1>${esc(t(p.name))}</h1>${stars(p.rating)}<p class="lead">${esc(t(p.short))}</p>
  ${p.contents && p.contents.length ? `<ul class="contents">${p.contents.map(x => `<li>${icon('gift')}${esc(t(x))}</li>`).join('')}</ul>` : ''}
  <form class="buy" id="buy" data-buy="${p.id}">
    ${p.sizes.length > 1 ? `<fieldset class="sizes"><legend>${esc(U.size)}</legend>${p.sizes.map((z, i) => `<label><input type="radio" name="size" value="${i}"${i ? '' : ' checked'}><span><em>${esc(t(z.l))}</em><b>${money(z.price)}</b>${z.old > z.price ? `<s>${z.old}</s>` : ''}</span></label>`).join('')}</fieldset>`
      : `<p class="price big">${money(z0.price)}${z0.old > z0.price ? ` <s>${z0.old}</s> <span class="off" dir="ltr">−${pct(z0)}%</span>` : ''}</p><p class="mute size-l">${esc(t(z0.l))}</p><input type="hidden" name="size" value="0">`}
    <div class="qty"><span>${esc(U.qty)}</span><button type="button" data-q="-1" aria-label="−">−</button><input name="qty" value="1" inputmode="numeric" aria-label="${esc(U.qty)}"><button type="button" data-q="1" aria-label="+">+</button></div>
    <div class="buy-btns"><button class="bt big" type="submit" data-now><span>${esc(U.now)}</span></button><button class="bt ghost" type="button" data-addform><span>${esc(U.add)}</span></button></div>
    <ul class="ptrust"><li>${icon('cash')}${esc(U.cod)}</li><li>${icon('truck')}${esc(t(d.delivery.text))}</li><li>${icon('globe')}${esc(t(d.delivery.abroad_text))}</li><li>${icon('seal')}${esc(U.trust1)}</li></ul>
  </form>
  </div>
</div></div></section>
${p.body && !p.hook ? `<section class="crave"><div class="wrap narrow"><p data-rv>${esc(t(p.body))}</p></div></section>` : ''}
${sellTop(s, p)}
${rich(s, p)}
${sellEnd(s, p)}
${!p.hook && p.angles && p.angles.length ? `<section class="angles-s"><div class="wrap">${sec('', '', U.whyIt, '')}<div class="angles">${p.angles.map((a, i) => `<article class="ang" data-rv style="--d:${i}">${icon(a.icon || 'leaf')}<h3>${esc(t(a.t))}</h3>${a.d ? `<p>${esc(t(a.d))}</p>` : ''}</article>`).join('')}</div></div></section>` : ''}
<section class="pd-more"><div class="wrap pd-more-in">
  ${inc.length ? `<div><h2 data-rv>${esc(U.box)}</h2><ul class="inc">${inc.map(x => `<li><a href="${href(s, x)}">${cut(s, x, 'inc-cut', false, t(x.name))}<span>${esc(t(x.name))}</span></a></li>`).join('')}</ul></div>` : ''}
  ${!p.hook && p.science && p.science.length ? `<div><h2 data-rv>${esc(U.science)}</h2>${facts(d, p.science)}</div>` : ''}
  ${p.comp && p.comp.length ? `<div><h2 data-rv>${esc(U.comp)}</h2><dl class="comp" data-rv>${p.comp.map(([k, v]) => `<div><dt>${esc(t(k))}</dt><dd>${esc(t(v))}</dd></div>`).join('')}</dl></div>` : ''}
  ${p.use && p.use.length ? `<div><h2 data-rv>${esc(U.use)}</h2><ul class="use">${p.use.map((x, i) => `<li data-rv style="--d:${i}">${icon('sun')}<span>${esc(t(x))}</span></li>`).join('')}</ul></div>` : ''}
</div></section>
<section class="best related"><div class="wrap">${sec('row', '', U.more, '')}</div>${flow(s, rel)}</section>`;
}

function merci(s, o, items) {
  setL(s);
  const base = `/wakala/s/${s.slug}`, abroad = !!o.country;
  return `<section class="merci"><div class="wrap narrow merci-in">
  <div class="seal" aria-hidden="true">${CROCUS}</div>
  <h1>${esc(U.thanks)}</h1><p class="lead">${esc(abroad ? U.thanksAbroad : U.thanksSub)}</p><p class="mute">${esc(U.num)} ${o.id}</p>
  <ul class="ol">${items.map(i => `<li><span>${esc(i.name)} · ${esc(i.size)} × ${i.qty}</span><b>${money(i.price * i.qty)}</b></li>`).join('')}</ul>
  <div class="totals"><div><span>${esc(U.sub)}</span><b>${money(o.subtotal)}</b></div><div><span>${esc(U.ship)}</span><b>${o.delivery ? money(o.delivery) : esc(abroad ? t(s.d.delivery.abroad_fee) : U.free)}</b></div><div class="t"><span>${esc(U.total)}</span><b>${money(o.total)}</b></div></div>
  <p class="mute">${esc(abroad ? t(s.d.delivery.abroad_fee) : U.cod)}</p><p><a class="bt ghost" href="${base}${lq()}"><span>${esc(U.back)}</span></a></p></div></section>`;
}
function title(s, lang) { s.L = lang; setL(s); return U.thanks; }

module.exports = { shell, home, product, merci, title };
