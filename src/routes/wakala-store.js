'use strict';
// الستورات ديال الكليان ديال الوكالة: /wakala/s/:slug
// كل ستور = JSON (الكتبة بثلاث لغات، المنتوجات، الأثمنة) كيكتبو Claude من الفهم + البحث، والإدارة عندها التحكم.
// الطلبات (الخلاص عند الاستلام) كتسجل فـ wakala_orders. Purchase ديال البيكسل كيتطلق غير فصفحة الشكر.
const express = require('express');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { db, q, DATA_DIR } = require('../db');
const V2 = require('../wakala/store-v2');
const V3 = require('../wakala/store-v3');
const V4 = require('../wakala/store-v4');
const V5 = require('../wakala/store-v5');
const V6 = require('../wakala/store-v6');
const V7 = require('../wakala/store-v7');
const VC = require('../wakala/store-clinic'); // سيت العيادة (theme 'clinic'): حجز موعد بلاصة السلة
const VC2 = require('../wakala/store-clinic2');
const VL = require('../wakala/store-lyne'); // LYNE MEDICAL (theme 'lyne'): شريك فتح العيادات، طلبات دراسة (kind 'lead') ومستشار ذكي
const V8 = require('../wakala/store-v8'); const V10 = require('../wakala/store-v10'); // آيت بوولي (theme '10'): «ثلج وزعفران»، 8 لغات
const V11 = require('../wakala/store-v11'); // آيت بوولي نسخة 2 (theme '11'): «ليل الأطلس»، فيديو فالخلفية
 const V9 = require('../wakala/store-v9'); // تيروار أزيلال النسخة 2 (theme '9'): «متحف الجوراسي»، الجيوبارك والديناصورات، عربية + فرنسية
// // تيروار أزيلال (theme '8'): «ليل الأطلس»، عربية + فرنسية، الكتبة {ar, fr} // العيادة، النسخة 2 (theme 'clinic2'): 3 لغات، s.L هي اللغة
const is4 = s => s.d.v === 2 && ['4', '5', '6', '7', '8', '9', '10', '11', 'clinic', 'clinic2'].includes(s.d.theme);
const VX = s => (s.d.theme === '11' ? V11 : s.d.theme === '10' ? V10 : s.d.theme === '9' ? V9 : s.d.theme === '8' ? V8 : s.d.theme === 'clinic2' ? VC2 : s.d.theme === 'clinic' ? VC : s.d.theme === '7' ? V7 : s.d.theme === '6' ? V6 : s.d.theme === '5' ? V5 : V4);
// النسخة 3 (ديزاين 2030): ?t=3 للمعاينة، ولا data.theme === '3' باش تولي هي الأصلية
// الكتبة ممكن تكون نص ولا {ar, fr} (النسخة 8)
const ttl = (s, x) => (x == null ? '' : typeof x === 'string' ? x : (x[s.L] || x.ar || ''));
const use3 = (req, s) => s.d.theme === '3' || req.query.t === '3';
const q3 = (req, s) => (s.d.theme !== '3' && req.query.t === '3' ? '?t=3' : '');

db.exec(`
CREATE TABLE IF NOT EXISTS wakala_stores (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER UNIQUE REFERENCES wakala_projects(id) ON DELETE CASCADE,
  slug TEXT NOT NULL UNIQUE,
  data TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft',
  source TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS wakala_orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  store_id INTEGER NOT NULL REFERENCES wakala_stores(id) ON DELETE CASCADE,
  kind TEXT NOT NULL DEFAULT 'order',
  token TEXT NOT NULL UNIQUE,
  items TEXT NOT NULL DEFAULT '[]',
  subtotal INTEGER NOT NULL DEFAULT 0,
  delivery INTEGER NOT NULL DEFAULT 0,
  total INTEGER NOT NULL DEFAULT 0,
  name TEXT, phone TEXT, city TEXT, address TEXT, country TEXT, note TEXT, lang TEXT,
  status TEXT NOT NULL DEFAULT 'new',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS wakala_orders_store ON wakala_orders(store_id, id);`);

const IMG = path.join(DATA_DIR, 'uploads', 'wakala-store');
fs.mkdirSync(IMG, { recursive: true });

const json = (s, d) => { try { return JSON.parse(s); } catch { return d; } };
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const LANGS = { ar: { dir: 'rtl', n: 'العربية', s: 'ع' }, fr: { dir: 'ltr', n: 'Français', s: 'FR' }, en: { dir: 'ltr', n: 'English', s: 'EN' }, de: { dir: 'ltr', n: 'Deutsch', s: 'DE' }, es: { dir: 'ltr', n: 'Español', s: 'ES' }, ko: { dir: 'ltr', n: '한국어', s: 'KO' }, zh: { dir: 'ltr', n: '中文', s: 'ZH' }, ru: { dir: 'ltr', n: 'Русский', s: 'RU' } };
const UI = {
  ar: { from: 'من', add: 'زيد للطلب', added: 'تزاد', order: 'طلبي', now: 'اطلب دابا', cur: 'درهم', products: 'المنتوجات', packs: 'الباكات', size: 'الحجم', qty: 'الكمية', benefits: 'علاش غادي يعجبك', use: 'كيفاش تستعملو', includes: 'شنو فالباك', maker: 'صاوباتو', batch: 'الدفعة', origin: 'الأصل', faq: 'أسئلة', delivery: 'التوصيل والخلاص', ma: 'فالمغرب', abroad: 'برا المغرب', empty: 'الطلب ديالك خاوي', sub: 'المجموع', ship: 'التوصيل', free: 'فابور', total: 'الكل', name: 'السمية الكاملة', phone: 'رقم التليفون', city: 'المدينة', address: 'العنوان', country: 'البلاد (إلا كنتي برا المغرب)', note: 'ملاحظة (اختياري)', confirm: 'أكد الطلب', cod: 'كتخلص ملي توصلك الطلبية', thanks: 'شكرا، الطلب ديالك وصلنا', thanksSub: 'غادي نعيطو ليك باش نأكدو معاك قبل ما نصيفطو.', num: 'رقم الطلب', back: 'رجع للستور', wa: 'طلب عبر واتساب', ws: 'طلب الجملة', qtyq: 'الكمية والمنتوجات', company: 'الشركة ولا الحانوت', send: 'صيفط الطلب', wsok: 'وصلنا الطلب ديالك، غادي نرجعو ليك بالثمن.', err: 'شي حاجة ما خدماتش، عاود جرب', story: 'القصة ديالنا', freeLeft: 'زيد {x} والتوصيل يولي فابور', freeOk: 'التوصيل فابور', close: 'سد', sample: 'ستور تجربة: الأثمنة والمعلومات مثال حتى تأكدهم التعاونية', menu: 'القائمة', save: 'كتربح', all: 'كاع المنتوجات', sub2: 'الاشتراك الشهري', subBtn: 'بغيت نشترك' },
  fr: { from: 'dès', add: 'Ajouter', added: 'Ajouté', order: 'Ma commande', now: 'Commander', cur: 'DH', products: 'Produits', packs: 'Packs', size: 'Format', qty: 'Quantité', benefits: 'Pourquoi vous allez l\'aimer', use: 'Utilisation', includes: 'Dans le pack', maker: 'Préparé par', batch: 'Lot', origin: 'Origine', faq: 'Questions', delivery: 'Livraison et paiement', ma: 'Au Maroc', abroad: 'Hors du Maroc', empty: 'Votre commande est vide', sub: 'Sous-total', ship: 'Livraison', free: 'Offerte', total: 'Total', name: 'Nom complet', phone: 'Téléphone', city: 'Ville', address: 'Adresse', country: 'Pays (hors Maroc)', note: 'Note (facultatif)', confirm: 'Confirmer la commande', cod: 'Paiement à la livraison', thanks: 'Merci, votre commande est bien reçue', thanksSub: 'Nous vous appelons pour la confirmer avant l\'envoi.', num: 'Commande n°', back: 'Retour à la boutique', wa: 'Commander sur WhatsApp', ws: 'Demande de gros', qtyq: 'Produits et quantités', company: 'Société ou boutique', send: 'Envoyer la demande', wsok: 'Demande reçue, nous revenons vers vous avec un prix.', err: 'Une erreur est survenue, réessayez', story: 'Notre histoire', freeLeft: 'Encore {x} pour la livraison offerte', freeOk: 'Livraison offerte', close: 'Fermer', sample: 'Boutique de test : prix et informations à confirmer par la coopérative', menu: 'Menu', save: 'Économisez', all: 'Tous les produits', sub2: 'Abonnement mensuel', subBtn: 'Je m\'abonne' },
  en: { from: 'from', add: 'Add to order', added: 'Added', order: 'My order', now: 'Order now', cur: 'MAD', products: 'Products', packs: 'Packs', size: 'Size', qty: 'Quantity', benefits: 'Why you\'ll love it', use: 'How to use it', includes: 'In the pack', maker: 'Made by', batch: 'Batch', origin: 'Origin', faq: 'Questions', delivery: 'Delivery and payment', ma: 'In Morocco', abroad: 'Outside Morocco', empty: 'Your order is empty', sub: 'Subtotal', ship: 'Delivery', free: 'Free', total: 'Total', name: 'Full name', phone: 'Phone number', city: 'City', address: 'Address', country: 'Country (outside Morocco)', note: 'Note (optional)', confirm: 'Confirm order', cod: 'Pay in cash on delivery', thanks: 'Thank you, we have your order', thanksSub: 'We\'ll call you to confirm before we ship.', num: 'Order no.', back: 'Back to the shop', wa: 'Order on WhatsApp', ws: 'Wholesale request', qtyq: 'Products and quantities', company: 'Company or shop', send: 'Send request', wsok: 'Request received, we\'ll come back with a price.', err: 'Something went wrong, try again', story: 'Our story', freeLeft: 'Add {x} for free delivery', freeOk: 'Free delivery', close: 'Close', sample: 'Test shop: prices and details to be confirmed by the cooperative', menu: 'Menu', save: 'Save', all: 'All products', sub2: 'Monthly subscription', subBtn: 'Subscribe' },
};

function getStore(slug) {
  const s = q.get('SELECT * FROM wakala_stores WHERE slug = ?', String(slug || '').slice(0, 80));
  if (!s) return null;
  s.d = json(s.data, null);
  return s.d ? s : null;
}
function upsertStore(projectId, data, source, status) {
  const slug = String(data.slug || '').toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'store-' + projectId;
  data.slug = slug;
  const ex = q.get('SELECT id FROM wakala_stores WHERE project_id = ?', projectId);
  if (ex) q.run("UPDATE wakala_stores SET slug = ?, data = ?, source = ?, updated_at = datetime('now') WHERE id = ?", slug, JSON.stringify(data), source || null, ex.id);
  else q.run('INSERT INTO wakala_stores(project_id, slug, data, status, source) VALUES (?,?,?,?,?)', projectId, slug, JSON.stringify(data), status || 'draft', source || null);
  return q.get('SELECT * FROM wakala_stores WHERE project_id = ?', projectId);
}

// التصاور: /wakala/s/:slug/img/:key (فالديسك ديال Render)، وإلا ما كايناش كيبان لون هادئ بلاصتها
function imgUrl(s, key) {
  if (!key) return '';
  const f = path.join(IMG, s.slug, path.basename(key) + '.jpg');
  return fs.existsSync(f) ? `/wakala/s/${s.slug}/img/${encodeURIComponent(key)}.jpg?v=${Math.floor(fs.statSync(f).mtimeMs / 1000)}` : '';
}
function pic(s, key, alt, cls, eager) {
  const u = imgUrl(s, key);
  return u ? `<img class="${cls || ''}" src="${u}" alt="${esc(alt)}"${eager ? ' fetchpriority="high"' : ' loading="lazy"'} decoding="async">`
    : `<span class="${cls || ''} ph" role="img" aria-label="${esc(alt)}"></span>`;
}

const money = (n, L) => `${Number(n).toLocaleString('fr-MA')} ${UI[L].cur}`;

function pixelHead(d) {
  const px = d.pixels || {};
  let o = '';
  if (/^\d{6,20}$/.test(px.meta || '')) o += `<script>!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init','${px.meta}');fbq('track','PageView');</script>`;
  if (/^[A-Z0-9]{10,30}$/.test(px.tiktok || '')) o += `<script>!function(w,d,t){w.TiktokAnalyticsObject=t;var ttq=w[t]=w[t]||[];ttq.methods=["page","track","identify","instances","debug","on","off","once","ready","alias","group","enableCookie","disableCookie"];ttq.setAndDefer=function(t,e){t[e]=function(){t.push([e].concat(Array.prototype.slice.call(arguments,0)))}};for(var i=0;i<ttq.methods.length;i++)ttq.setAndDefer(ttq,ttq.methods[i]);ttq.load=function(e){var i="https://analytics.tiktok.com/i18n/pixel/events.js";ttq._i=ttq._i||{};ttq._i[e]=[];ttq._i[e]._u=i;var o=d.createElement("script");o.type="text/javascript";o.async=!0;o.src=i+"?sdkid="+e+"&lib="+t;var a=d.getElementsByTagName("script")[0];a.parentNode.insertBefore(o,a)};ttq.load('${px.tiktok}');ttq.page()}(window,document,'ttq');</script>`;
  return o;
}

function page(s, L, title, body, extra) {
  const d = s.d, dir = LANGS[L].dir, t = x => (x && (x[L] || x.ar)) || '';
  const lq = L === 'ar' ? '' : '?l=' + L, base = `/wakala/s/${s.slug}`;
  const langLinks = d.langs.filter(x => LANGS[x]).map(x => `<a href="${extra && extra.self ? extra.self : base}${x === 'ar' ? '' : '?l=' + x}" hreflang="${x}" lang="${x}"${x === L ? ' aria-current="true"' : ''}>${LANGS[x].s}</a>`).join('');
  const prods = d.products.map(p => ({ id: p.id, name: t(p.name), sizes: p.sizes.map(z => ({ l: t(z.l), price: z.price })), img: imgUrl(s, p.img) }));
  return `<!doctype html><html lang="${L}" dir="${dir}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${esc(title)}</title><meta name="robots" content="${d.sample && d.sample.length ? 'noindex' : 'index'}"><meta name="theme-color" content="#2b1d12">
<meta name="description" content="${esc(t(d.hero.sub))}"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(t(d.hero.sub))}">${imgUrl(s, d.hero.img) ? `<meta property="og:image" content="${imgUrl(s, d.hero.img)}">` : ''}
<link rel="preload" href="/static/wakala/fonts/ArefRuqaa-700-arabic.woff2" as="font" type="font/woff2" crossorigin><link rel="stylesheet" href="/static/wakala/fonts/fonts.css">
<link rel="stylesheet" href="/static/wakala/store.css?v=1">${pixelHead(d)}</head>
<body data-l="${L}">
<a class="skip" href="#main">${L === 'ar' ? 'دوز للمحتوى' : L === 'fr' ? 'Aller au contenu' : 'Skip to content'}</a>
${d.sample && d.sample.length ? `<div class="sample">${esc(UI[L].sample)}</div>` : ''}
<div class="topbar">${esc(t(d.topbar))}</div>
<header class="hd"><div class="wrap hd-in">
  <a class="logo" href="${base}${lq}">${esc(t(d.brand.name))}<small>${esc(t(d.brand.place))}</small></a>
  <nav class="langs" aria-label="language">${langLinks}</nav>
  <button class="cartbtn" type="button" data-open-cart aria-haspopup="dialog"><span>${esc(UI[L].order)}</span><b data-count>0</b></button>
</div></header>
<main id="main">${body}</main>
<footer class="ft"><div class="wrap ft-in">
  <div><b class="logo">${esc(t(d.brand.name))}</b><p>${esc(t(d.brand.place))}</p></div>
  <div><b>${esc(UI[L].delivery)}</b><p>${esc(t(d.delivery.ma))}</p><p>${esc(t(d.delivery.cod))}</p></div>
  <div><b>${esc(UI[L].products)}</b>${d.products.map(p => `<a href="${base}/p/${p.id}${lq}">${esc(t(p.name))}</a>`).join('')}</div>
</div></footer>
${d.brand.whatsapp ? `<a class="wa" href="https://wa.me/${esc(String(d.brand.whatsapp).replace(/\D/g, ''))}" target="_blank" rel="noopener" data-ev="Contact">${esc(UI[L].wa)}</a>` : ''}
<div class="sheet" id="cart" role="dialog" aria-modal="true" aria-labelledby="cart-h" hidden><div class="sheet-bg" data-close></div><div class="sheet-box">
  <div class="sheet-hd"><h2 id="cart-h">${esc(UI[L].order)}</h2><button type="button" class="x" data-close aria-label="${esc(UI[L].close)}">×</button></div>
  <div data-lines></div><div class="totals" data-totals></div>
  <form class="cod" data-cod novalidate>
    <label>${esc(UI[L].name)}<input name="name" autocomplete="name" required maxlength="80"></label>
    <label>${esc(UI[L].phone)}<input name="phone" type="tel" inputmode="tel" autocomplete="tel" required maxlength="20" dir="ltr"></label>
    <label>${esc(UI[L].city)}<input name="city" autocomplete="address-level2" required maxlength="60"></label>
    <label>${esc(UI[L].address)}<input name="address" autocomplete="street-address" maxlength="200"></label>
    <label>${esc(UI[L].country)}<input name="country" autocomplete="country-name" maxlength="60"></label>
    <label>${esc(UI[L].note)}<input name="note" maxlength="300"></label>
    <input name="website" class="hp" tabindex="-1" autocomplete="off" aria-hidden="true">
    <p class="err" data-err role="alert" hidden></p>
    <button class="btn big" type="submit">${esc(UI[L].confirm)}</button>
    <p class="mute">${esc(UI[L].cod)}</p>
  </form>
</div></div>
<script>window.WK=${JSON.stringify({ slug: s.slug, L, cur: UI[L].cur, ui: UI[L], free: d.delivery.free_from || 0, fee: d.delivery.fee || 0, sub: d.subscription && d.subscription.price ? { pid: d.subscription.pid, price: d.subscription.price } : null, products: prods }).replace(/</g, '\\u003c')};</script>
${extra && extra.js ? `<script>${extra.js}</script>` : ''}
<script src="/static/wakala/store.js?v=1" defer></script></body></html>`;
}

function homeBody(s, L) {
  const d = s.d, t = x => (x && (x[L] || x.ar)) || '', u = UI[L], lq = L === 'ar' ? '' : '?l=' + L, base = `/wakala/s/${s.slug}`;
  const single = d.products.filter(p => p.kind !== 'pack'), packs = d.products.filter(p => p.kind === 'pack');
  const minP = p => Math.min(...p.sizes.map(z => z.price));
  const lbl = p => p.label ? `<span class="tag"><span>${esc(t(p.label.batch))}</span><span>${esc(t(p.label.origin))}</span></span>` : '';
  const card = p => `<article class="pc"><a class="pc-img" href="${base}/p/${p.id}${lq}">${pic(s, p.img, t(p.name), 'im')}${lbl(p)}</a>
    <div class="pc-b"><h3><a href="${base}/p/${p.id}${lq}">${esc(t(p.name))}</a></h3><p>${esc(t(p.short))}</p>
    <div class="pc-f"><span class="price">${p.sizes.length > 1 ? esc(u.from) + ' ' : ''}${money(minP(p), L)}</span><button class="btn sm" type="button" data-add="${p.id}" data-size="0">${esc(u.add)}</button></div></div></article>`;
  return `
<section class="hero">${pic(s, d.hero.img, t(d.hero.title), 'hero-im', true)}<div class="hero-sh"></div>
  <div class="wrap hero-in"><p class="kicker">${esc(t(d.hero.kicker))}</p><h1>${esc(t(d.hero.title))}</h1><p class="lead">${esc(t(d.hero.sub))}</p>
  <div class="ctas">${d.hero.ctas.map((c, i) => `<button class="btn${i ? ' light' : ' big'}" type="button" data-add="${esc(c.pid)}" data-size="0" data-open>${esc(t(c.label))}</button>`).join('')}</div></div>
</section>
<section class="trust"><div class="wrap trust-in">${d.trust.map(x => `<div><b>${esc(x.n)}</b><span>${esc(t(x.t))}</span></div>`).join('')}</div></section>
<section class="story" id="story"><div class="wrap story-in"><div class="story-im">${pic(s, d.story.img, t(d.story.title), 'im')}</div>
  <div class="story-tx"><p class="eyebrow">${esc(u.story)}</p><h2>${esc(t(d.story.title))}</h2><p>${esc(t(d.story.body))}</p><ul class="ticks">${d.story.points.map(x => `<li>${esc(t(x))}</li>`).join('')}</ul></div></div></section>
<section class="sec" id="products"><div class="wrap"><h2>${esc(u.products)}</h2><div class="grid">${single.map(card).join('')}</div></div></section>
${packs.length ? `<section class="sec packs" id="packs"><div class="wrap"><h2>${esc(u.packs)}</h2><div class="pk-list">${packs.map(p => { const z = p.sizes[0]; return `<article class="pk"><a class="pk-img" href="${base}/p/${p.id}${lq}">${pic(s, p.img, t(p.name), 'im')}</a>
  <div class="pk-b"><h3><a href="${base}/p/${p.id}${lq}">${esc(t(p.name))}</a></h3><p class="pk-in">${esc(t(p.short))}</p><p>${esc(t(p.desc))}</p>
  <div class="pc-f"><span class="price">${money(z.price, L)}${z.old ? ` <s>${money(z.old, L)}</s>` : ''}</span><button class="btn" type="button" data-add="${p.id}" data-size="0">${esc(u.add)}</button></div></div></article>`; }).join('')}</div></div></section>` : ''}
<section class="sec process"><div class="wrap process-in"><div><h2>${esc(t(d.process.title))}</h2><ol class="steps">${d.process.steps.map(x => `<li><b>${esc(t(x.t))}</b><span>${esc(t(x.d))}</span></li>`).join('')}</ol></div>
  <div class="process-im">${pic(s, d.process.img, t(d.process.title), 'im')}</div></div></section>
<section class="sec uses"><div class="wrap"><h2>${esc(t(d.uses.title))}</h2><div class="uses-in">${d.uses.items.map(x => `<div><h3>${esc(t(x.t))}</h3><p>${esc(t(x.d))}</p></div>`).join('')}</div></div></section>
<section class="sec duo"><div class="wrap duo-in">
  <div class="subs"><p class="eyebrow">${esc(u.sub2)}</p><h2>${esc(t(d.subscription.title))}</h2><p>${esc(t(d.subscription.body))}</p>
    <button class="btn" type="button" data-sub>${esc(u.subBtn)}</button></div>
  <div class="ws" id="wholesale">${pic(s, d.wholesale.img, t(d.wholesale.title), 'im ws-im')}<h2>${esc(t(d.wholesale.title))}</h2><p>${esc(t(d.wholesale.body))}</p>
    <form class="wsf" data-ws novalidate><label>${esc(u.company)}<input name="name" required maxlength="80"></label><label>${esc(u.phone)}<input name="phone" type="tel" inputmode="tel" required maxlength="20" dir="ltr"></label>
    <label>${esc(u.qtyq)}<textarea name="note" rows="3" required maxlength="600"></textarea></label><input name="website" class="hp" tabindex="-1" autocomplete="off" aria-hidden="true">
    <p class="err" data-err role="alert" hidden></p><button class="btn ghost" type="submit">${esc(u.send)}</button></form></div>
</div></section>
<section class="sec delivery"><div class="wrap"><h2>${esc(u.delivery)}</h2><div class="dl-in"><div><h3>${esc(u.ma)}</h3><p>${esc(t(d.delivery.ma))}</p><p>${esc(t(d.delivery.cod))}</p></div><div><h3>${esc(u.abroad)}</h3><p>${esc(t(d.delivery.abroad))}</p></div></div></div></section>
<section class="sec faq"><div class="wrap narrow"><h2>${esc(u.faq)}</h2>${d.faq.map(x => `<details><summary>${esc(t(x.q))}</summary><p>${esc(t(x.a))}</p></details>`).join('')}</div></section>`;
}

function productBody(s, L, p) {
  const d = s.d, t = x => (x && (x[L] || x.ar)) || '', u = UI[L], lq = L === 'ar' ? '' : '?l=' + L, base = `/wakala/s/${s.slug}`;
  const inc = (p.includes || []).map(id => d.products.find(x => x.id === id)).filter(Boolean);
  const others = d.products.filter(x => x.id !== p.id).slice(0, 4);
  return `<div class="wrap crumbs"><a href="${base}${lq}#products">${esc(u.all)}</a></div>
<section class="pd wrap"><div class="pd-im">${pic(s, p.img, t(p.name), 'im', true)}</div>
<div class="pd-b"><h1>${esc(t(p.name))}</h1><p class="lead">${esc(t(p.short))}</p>
  ${p.label ? `<dl class="label"><div><dt>${esc(u.maker)}</dt><dd>${esc(t(p.label.maker))}</dd></div><div><dt>${esc(u.batch)}</dt><dd>${esc(t(p.label.batch))}</dd></div><div><dt>${esc(u.origin)}</dt><dd>${esc(t(p.label.origin))}</dd></div></dl>` : ''}
  <form class="buy" data-buy="${p.id}">
    ${p.sizes.length > 1 ? `<fieldset class="sizes"><legend>${esc(u.size)}</legend>${p.sizes.map((z, i) => `<label><input type="radio" name="size" value="${i}"${i ? '' : ' checked'}><span>${esc(t(z.l))}<b>${money(z.price, L)}</b></span></label>`).join('')}</fieldset>`
      : `<p class="price big">${money(p.sizes[0].price, L)}${p.sizes[0].old ? ` <s>${money(p.sizes[0].old, L)}</s>` : ''}</p><input type="hidden" name="size" value="0">`}
    <div class="qty"><span>${esc(u.qty)}</span><button type="button" data-q="-1" aria-label="-">−</button><input name="qty" value="1" inputmode="numeric" aria-label="${esc(u.qty)}"><button type="button" data-q="1" aria-label="+">+</button></div>
    <div class="buy-btns"><button class="btn big" type="submit" data-now>${esc(u.now)}</button><button class="btn light" type="button" data-addform>${esc(u.add)}</button></div>
    <p class="mute">${esc(t(d.topbar))}</p>
  </form>
  <p>${esc(t(p.desc))}</p>
  ${inc.length ? `<h2>${esc(u.includes)}</h2><ul class="inc">${inc.map(x => `<li><a href="${base}/p/${x.id}${lq}">${pic(s, x.img, t(x.name), 'im')}<span>${esc(t(x.name))}</span></a></li>`).join('')}</ul>` : ''}
  ${p.benefits && p.benefits.length ? `<h2>${esc(u.benefits)}</h2><ul class="ticks">${p.benefits.map(x => `<li>${esc(t(x))}</li>`).join('')}</ul>` : ''}
  ${p.use && p.use.length ? `<h2>${esc(u.use)}</h2><ul class="dots">${p.use.map(x => `<li>${esc(t(x))}</li>`).join('')}</ul>` : ''}
  <details><summary>${esc(u.delivery)}</summary><p>${esc(t(d.delivery.ma))}</p><p>${esc(t(d.delivery.abroad))}</p></details>
  ${d.faq.slice(0, 2).map(x => `<details><summary>${esc(t(x.q))}</summary><p>${esc(t(x.a))}</p></details>`).join('')}
</div></section>
<section class="sec"><div class="wrap"><h2>${esc(u.all)}</h2><div class="grid">${others.map(x => `<article class="pc"><a class="pc-img" href="${base}/p/${x.id}${lq}">${pic(s, x.img, t(x.name), 'im')}</a><div class="pc-b"><h3><a href="${base}/p/${x.id}${lq}">${esc(t(x.name))}</a></h3><div class="pc-f"><span class="price">${money(Math.min(...x.sizes.map(z => z.price)), L)}</span><button class="btn sm" type="button" data-add="${x.id}" data-size="0">${esc(u.add)}</button></div></div></article>`).join('')}</div></div></section>`;
}

const r = express.Router();
const lang = (req, d) => (d.langs.includes(req.query.l) && LANGS[req.query.l]) ? req.query.l : (d.lang_default && d.langs.includes(d.lang_default) ? d.lang_default : 'ar');
// السيت اللي مازال ماشي «live» كيبان غير للإدارة وللكليان مول المشروع (من الداشبورد ديالو)
function visible(req, s) {
  if (!s) return false;
  if (s.status === 'live') return true;
  if (!req.user && req.headers.cookie) { try { require('../auth').sessionMiddleware(req, {}, () => {}); } catch {} }
  const u = req.user;
  if (!u) return false;
  if (u.role === 'admin') return true;
  try { return !!q.get('SELECT 1 FROM wakala_access WHERE project_id = ? AND user_id = ?', s.project_id, u.id); } catch { return false; }
}

r.get('/wakala/s/:slug/img/:file', (req, res) => {
  const slug = path.basename(String(req.params.slug)), f = path.basename(String(req.params.file));
  if (!/\.jpg$/.test(f)) return res.status(404).end();
  const fp = path.join(IMG, slug, f);
  if (!fs.existsSync(fp)) return res.status(404).end();
  res.setHeader('Cache-Control', 'public, max-age=604800, immutable');
  res.type('image/jpeg').sendFile(fp);
});
// النسخة 2: التصاور والفيديوهات (mp4 كيدعم Range باش يخدم فالتليفون)
r.get('/wakala/s/:slug/m/:file', (req, res) => {
  const slug = path.basename(String(req.params.slug)), f = path.basename(String(req.params.file));
  if (!/^[\w.-]+\.(jpg|mp4|webp|webm)$/.test(f)) return res.status(404).end();
  const fp = path.join(IMG, slug, f);
  if (!fs.existsSync(fp)) return res.status(404).end();
  res.sendFile(fp, { maxAge: '7d', immutable: true });
});
r.get('/wakala/s/:slug', (req, res, next) => {
  const s = getStore(req.params.slug);
  if (!visible(req, s)) return next();
  if (s.d.theme === 'lyne') { s.L = lang(req, s.d); WAK().visit(s, req); return res.send(VL.shell(s, '', VL.home(s))); }
  if (is4(s)) { s.L = lang(req, s.d); const c = s.d.cats.find(x => x.id === req.query.c); return res.send(VX(s).shell(s, `${ttl(s, s.d.brand.name)} · ${ttl(s, s.d.hero.title)}`, VX(s).home(s, c ? c.id : ''))); }
  if (s.d.v === 2 && use3(req, s)) { const c = s.d.cats.find(x => x.id === req.query.c), q = q3(req, s); return res.send(V3.shell(s, `${s.d.brand.name} · ${s.d.hero.title}`, V3.home(s, c ? c.id : '', q), q)); }
  if (s.d.v === 2) { const c = s.d.cats.find(x => x.id === req.query.c); return res.send(V2.shell(s, `${s.d.brand.name} · ${s.d.hero.title}`, V2.home(s, c ? c.id : ''))); }
  const L = lang(req, s.d), t = x => (x && (x[L] || x.ar)) || '';
  res.send(page(s, L, `${t(s.d.brand.name)} · ${t(s.d.hero.title)}`, homeBody(s, L)));
});
r.get('/wakala/s/:slug/p/:pid', (req, res, next) => {
  const s = getStore(req.params.slug);
  if (!visible(req, s)) return next();
  if (s.d.theme === 'lyne') {
    const pg = (s.d.pages || []).find(x => x.id === req.params.pid); if (!pg) return next();
    s.L = lang(req, s.d); WAK().visit(s, req); const body = VL.product(s, pg);
    const vc = `window.WKVC=${JSON.stringify({ id: pg.id, name: ttl(s, pg.title), value: 0 })};`;
    return res.send(VL.shell(s, s._title, body, { js: vc.replace(/</g, '\\u003c'), self: '/p/' + pg.id, cls: 'inner' }));
  }
  const p = s.d.products.find(x => x.id === req.params.pid);
  if (!p) return next();
  if (is4(s)) {
    s.L = lang(req, s.d);
    const vc = `window.WKVC=${JSON.stringify({ id: p.id, name: ttl(s, p.name), value: p.sizes[0].price })};`;
    { const body = VX(s).product(s, p); return res.send(VX(s).shell(s, `${ttl(s, p.name)} · ${ttl(s, s.d.brand.name)}`, body, { js: vc.replace(/</g, '\\u003c'), self: '/p/' + p.id })); }
  }
  if (s.d.v === 2 && use3(req, s)) {
    const vc = `window.WKVC=${JSON.stringify({ id: p.id, name: p.name, value: p.sizes[0].price })};`, q = q3(req, s);
    return res.send(V3.shell(s, `${p.name} · ${s.d.brand.name}`, V3.product(s, p, q), q, { js: vc.replace(/</g, '\\u003c') }));
  }
  if (s.d.v === 2) {
    const vc = `window.WKVC=${JSON.stringify({ id: p.id, name: p.name, value: p.sizes[0].price })};`;
    return res.send(V2.shell(s, `${p.name} · ${s.d.brand.name}`, V2.product(s, p), { js: vc.replace(/</g, '\\u003c') }));
  }
  const L = lang(req, s.d), t = x => (x && (x[L] || x.ar)) || '';
  const vc = `window.WKVC=${JSON.stringify({ id: p.id, name: t(p.name), value: p.sizes[0].price })};`;
  res.send(page(s, L, `${t(p.name)} · ${t(s.d.brand.name)}`, productBody(s, L, p), { self: `/wakala/s/${s.slug}/p/${p.id}`, js: vc.replace(/</g, '\\u003c') }));
});
r.get('/wakala/s/:slug/merci/:token', (req, res, next) => {
  const s = getStore(req.params.slug);
  if (!s) return next();
  const o = q.get('SELECT * FROM wakala_orders WHERE token = ? AND store_id = ?', String(req.params.token).slice(0, 40), s.id);
  if (!o) return next();
  const L = LANGS[o.lang] && s.d.langs.includes(o.lang) ? o.lang : 'ar', u = UI[L], lq = L === 'ar' ? '' : '?l=' + L;
  const items = json(o.items, []);
  if (s.d.theme === 'lyne') { s.L = L; return res.send(VL.shell(s, VL.title(s, L), VL.merci(s, o), { js: `window.WKLEAD=${JSON.stringify({ id: o.token })};`.replace(/</g, '\\u003c'), cls: 'inner' })); }
  if (is4(s)) { s.L = o.lang; const body = VX(s).merci(s, o, items); return res.send(VX(s).shell(s, s.d.theme === '11' ? V11.title(s, o.lang) : s.d.theme === '10' ? V10.title(s, o.lang) : (s.d.theme === '8' || s.d.theme === '9') && o.lang === 'fr' ? 'Merci' : V2.UI2.thanks, body, { js: `window.WKBUY=${JSON.stringify({ id: o.token, value: o.total, ids: items.map(i => i.pid) })};`.replace(/</g, '\\u003c') })); }
  if (s.d.v === 2 && use3(req, s)) return res.send(V3.shell(s, V2.UI2.thanks, V3.merci(s, o, items, q3(req, s)), q3(req, s), { js: `window.WKBUY=${JSON.stringify({ id: o.token, value: o.total, ids: items.map(i => i.pid) })};`.replace(/</g, '\\u003c') }));
  if (s.d.v === 2) return res.send(V2.shell(s, V2.UI2.thanks, V2.merci(s, o, items), { js: `window.WKBUY=${JSON.stringify({ id: o.token, value: o.total, ids: items.map(i => i.pid) })};`.replace(/</g, '\\u003c') }));
  // Purchase: غير هنا، مرة وحدة لكل طلب (sessionStorage)
  const js = o.kind === 'order' ? `window.WKBUY=${JSON.stringify({ id: o.token, value: o.total, ids: items.map(i => i.pid) })};` : '';
  res.send(page(s, L, u.thanks, `<section class="merci wrap narrow"><div class="seal" aria-hidden="true"></div><h1>${esc(o.kind === 'order' ? u.thanks : u.wsok)}</h1>
  ${o.kind === 'order' ? `<p class="lead">${esc(u.thanksSub)}</p><p class="mute">${esc(u.num)} ${o.id}</p>
  <ul class="ol">${items.map(i => `<li><span>${esc(i.name)} · ${esc(i.size)} × ${i.qty}</span><b>${money(i.price * i.qty, L)}</b></li>`).join('')}</ul>
  <div class="totals"><div><span>${esc(u.sub)}</span><b>${money(o.subtotal, L)}</b></div><div><span>${esc(u.ship)}</span><b>${o.delivery ? money(o.delivery, L) : esc(u.free)}</b></div><div class="t"><span>${esc(u.total)}</span><b>${money(o.total, L)}</b></div></div>
  <p class="mute">${esc(u.cod)}</p>` : ''}
  <p><a class="btn light" href="/wakala/s/${s.slug}${lq}">${esc(u.back)}</a></p></section>`, { js }));
});

const clip = (v, n) => String(v == null ? '' : v).trim().slice(0, n);
const hits = new Map();
function saveLead(s, x) {
  const token = crypto.randomBytes(12).toString('hex');
  const parts = [x.who && `الملف: ${clip(x.who, 80)}`, x.what && `المشروع: ${clip(x.what, 80)}`, x.when && `الموعد: ${clip(x.when, 60)}`, x.email && `البريد: ${clip(x.email, 120)}`, x.sim && `الحاسبة: ${clip(x.sim, 300)}`, x.note && `الرسالة: ${clip(x.note, 600)}`].filter(Boolean);
  q.run('INSERT INTO wakala_orders(store_id, kind, token, items, subtotal, delivery, total, name, phone, city, address, country, note, lang) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
    s.id, 'lead', token, JSON.stringify([{ pid: 'lead', size: clip(x.when, 60), si: 0, qty: 1, price: 0, name: clip(x.what, 80) || 'طلب دراسة' }]), 0, 0, 0, clip(x.name, 80), clip(x.phone, 20), clip(x.city, 60), '', '', clip(parts.join(' · '), 1200), s.d.langs.includes(x.lang) ? x.lang : 'ar');
  if (!s.d.demo) try { require('../logic').notifyRole('admin', 'طلب دراسة جديد', `${s.slug}: ${clip(x.name, 80)} · ${clip(x.what, 80)}`, '/admin/wakala/store/' + s.id); } catch {}
  console.log('wakala lead', JSON.stringify({ store: s.slug, what: clip(x.what, 40) }));
  return token;
}
// العرض: شاشة واتساب مزيفة (ما كتصيفط والو) باش الزائر يجرب الوكيل، وشاشة الطبيب اللي كيوصلو فيها التقرير
const WAK = () => require('../wakala/dash-wa');
const demoCtx = s => ({ p: { id: s.project_id }, st: { id: s.id, slug: s.slug }, d: s.d });
r.get('/wakala/s/:slug/wa', (req, res, next) => {
  const s = getStore(req.params.slug);
  if (!s || !s.d.demo || s.d.theme !== 'lyne' || !visible(req, s)) return next();
  res.setHeader('Cache-Control', 'no-store');
  res.send(VL.waDemo(s, lang(req, s.d)));
});
r.get('/wakala/s/:slug/wa/doctor', (req, res, next) => {
  const s = getStore(req.params.slug);
  if (!s || !s.d.demo || s.d.theme !== 'lyne' || !visible(req, s)) return next();
  res.setHeader('Cache-Control', 'no-store');
  res.send(VL.waDoctor(s, WAK().reportFor(demoCtx(s), WAK().dayL(), true).text));
});
r.post('/wakala/s/:slug/wa/msg', express.json({ limit: '10kb' }), async (req, res) => {
  const s = getStore(req.params.slug);
  if (!s || !s.d.demo || s.d.theme !== 'lyne' || !visible(req, s)) return res.status(404).json({ ok: false });
  const b = req.body || {}, sid = /^[a-f0-9]{8}$/.test(b.sid || '') ? b.sid : crypto.randomBytes(4).toString('hex');
  const t = clip(b.t, 600); if (!t) return res.status(400).json({ ok: false });
  const ip = String(req.headers['x-forwarded-for'] || req.ip || '').split(',')[0];
  const now = Date.now(), hh = (hits.get('wa' + ip) || []).filter(x => now - x < 3600e3);
  if (hh.length >= 80) return res.status(429).json({ ok: false });
  hh.push(now); hits.set('wa' + ip, hh);
  try { const r_ = await WAK().incoming(demoCtx(s), { phone: '+2126' + parseInt(sid, 16).toString().slice(0, 8).padStart(8, '0'), name: clip(b.name, 60), text: t, sim: true }); res.json({ ok: true, sid, replies: r_.replies }); }
  catch (e) { console.error('demo wa', e.message); res.status(500).json({ ok: false }); }
});
r.post('/wakala/s/:slug/ai', express.json({ limit: '30kb' }), async (req, res) => {
  const s = getStore(req.params.slug);
  if (!visible(req, s) || s.d.theme !== 'lyne') return res.status(404).json({ ok: false });
  const ip = String(req.headers['x-forwarded-for'] || req.ip || '').split(',')[0];
  try { res.json(await VL.advise(s, req.body || {}, ip, x => saveLead(s, x))); }
  catch (e) { console.error('lyne ai route', e.message); res.json({ ok: true, mode: 'local' }); }
});
r.post('/wakala/s/:slug/order', express.json({ limit: '20kb' }), (req, res) => {
  const s = getStore(req.params.slug);
  if (!visible(req, s)) return res.status(404).json({ ok: false });
  const b = req.body || {};
  if (b.website) return res.json({ ok: true, url: `/wakala/s/${s.slug}` });
  const ip = String(req.headers['x-forwarded-for'] || req.ip || '').split(',')[0];
  const now = Date.now(), h = (hits.get(ip) || []).filter(x => now - x < 3600e3);
  if (h.length >= 20) return res.status(429).json({ ok: false, error: 'too many' });
  h.push(now); hits.set(ip, h);
  const L = s.d.langs.includes(b.lang) ? b.lang : (s.d.lang_default && s.d.langs.includes(s.d.lang_default) ? s.d.lang_default : 'ar'), u = s.d.v === 2 ? V2.UI2 : UI[L], t = x => (x == null ? '' : typeof x === 'string' ? x : (x[L] || x.ar || ''));
  const kind = b.kind === 'wholesale' ? 'wholesale' : b.kind === 'subscription' ? 'subscription' : 'order';
  const name = clip(b.name, 80), phone = clip(b.phone, 20).replace(/[^\d+ ]/g, '');
  if (name.length < 2 || phone.replace(/\D/g, '').length < 8) return res.status(400).json({ ok: false, error: u.name + ' / ' + u.phone });
  // LYNE MEDICAL: طلب دراسة (الملف، المشروع، الموعد، المدينة، تقدير الحاسبة)
  if (b.kind === 'lead' && s.d.theme === 'lyne') {
    const token = saveLead(s, { name, phone, city: b.city, who: b.who, what: b.what, when: b.when, email: b.email, sim: b.sim, note: b.note, lang: L });
    return res.json({ ok: true, url: `/wakala/s/${s.slug}/merci/${token}` });
  }
  // العيادة: طلب موعد (العلاج + النهار + الساعة)، بلا سلة ولا توصيل
  if (b.kind === 'booking' && (s.d.theme === 'clinic' || s.d.theme === 'clinic2')) {
    const p = s.d.products.find(x => x.id === b.service), day = clip(b.day, 10), slot = clip(b.slot, 5), BL = s.d.theme === 'clinic2' ? L : 'ar';
    if (!p || !/^\d{4}-\d{2}-\d{2}$/.test(day) || !/^\d{2}:\d{2}$/.test(slot)) return res.status(400).json({ ok: false, error: s.d.ui ? t(s.d.ui.e_when) : 'اختر العلاج واليوم والساعة.' });
    const token = crypto.randomBytes(12).toString('hex'), when = `${day} ${slot}`;
    q.run('INSERT INTO wakala_orders(store_id, kind, token, items, subtotal, delivery, total, name, phone, city, address, country, note, lang) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
      s.id, 'booking', token, JSON.stringify([{ pid: p.id, size: when, si: 0, qty: 1, price: 0, name: p.name }]), 0, 0, 0, name, phone, '', '', '', clip(`موعد: ${when}. ${clip(b.note, 300)}`, 600), BL);
    try { require('../logic').notifyRole('admin', 'طلب موعد جديد فسيت العيادة', `${s.slug}: ${name} · ${p.name} · ${when}`, '/admin/wakala/store/' + s.id); } catch {}
    console.log('wakala booking', JSON.stringify({ store: s.slug, svc: p.id, when }));
    return res.json({ ok: true, url: `/wakala/s/${s.slug}/merci/${token}` });
  }
  let items = [], sub = 0;
  if (kind !== 'wholesale') {
    for (const it of (Array.isArray(b.items) ? b.items : []).slice(0, 30)) {
      const p = s.d.products.find(x => x.id === it.pid); if (!p) continue;
      const zi = Math.max(0, Math.min(p.sizes.length - 1, Number(it.size) || 0)), z = p.sizes[zi];
      const qty = Math.max(1, Math.min(50, Number(it.qty) || 1));
      items.push({ pid: p.id, size: t(z.l), si: zi, qty, price: z.price, name: t(p.name) });
      sub += z.price * qty;
    }
    if (!items.length) return res.status(400).json({ ok: false, error: u.empty });
    if (kind === 'order' && !clip(b.city, 60)) return res.status(400).json({ ok: false, error: u.city });
  } else if (!clip(b.note, 600)) return res.status(400).json({ ok: false, error: u.qtyq });
  if (kind === 'subscription') {
    const sp = s.d.subscription || {}, p = s.d.products.find(x => x.id === sp.pid);
    if (!p || !sp.price) return res.status(400).json({ ok: false, error: u.err });
    items = [{ pid: p.id, size: t(p.sizes[0].l), si: 0, qty: 1, price: sp.price, name: t(p.name) + ' · ' + u.sub2 }]; sub = sp.price;
  }
  // خارج المغرب (theme 10): التوصيل كيتحسب من بعد عبر واتساب، والبلاد ضرورية
  const abroad = kind === 'order' && s.d.delivery && s.d.delivery.abroad && b.dest === 'abroad';
  if (abroad && !clip(b.country, 60)) return res.status(400).json({ ok: false, error: (s.d.ui && s.d.ui[L] && s.d.ui[L].country) || u.city });
  if (!abroad) b.country = '';
  const allFree = items.length && items.every(i => (s.d.products.find(p => p.id === i.pid) || {}).free_ship);
  const del = kind === 'order' && !allFree && !abroad ? (s.d.delivery.free_from && sub >= s.d.delivery.free_from ? 0 : (s.d.delivery.fee || 0)) : 0;
  const token = crypto.randomBytes(12).toString('hex');
  q.run('INSERT INTO wakala_orders(store_id, kind, token, items, subtotal, delivery, total, name, phone, city, address, country, note, lang) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
    s.id, kind, token, JSON.stringify(items), sub, del, sub + del, name, phone, clip(b.city, 60), clip(b.address, 200), clip(b.country, 60), clip(b.note, 600), L);
  try { require('../logic').notifyRole('admin', kind === 'order' ? 'طلب جديد فستور الوكالة' : 'طلب جملة/اشتراك فستور الوكالة', `${s.slug}: ${name} · ${sub + del} درهم`, '/admin/wakala/store/' + s.id); } catch {}
  console.log('wakala order', JSON.stringify({ store: s.slug, kind, total: sub + del, items: items.length }));
  res.json({ ok: true, url: `/wakala/s/${s.slug}/merci/${token}${b.t === '3' ? '?t=3' : ''}` });
});

// ═════════ الإدارة: /admin/wakala/store/:id ═════════
const { requireRole } = require('../auth');
const { h, layout, table, csrfInput, redirectMsg } = require('../ui');
const admin = express.Router();
admin.use(requireRole('admin'));
const KIND = { order: 'طلب', wholesale: 'جملة', subscription: 'اشتراك', booking: 'موعد', lead: 'طلب دراسة' };
const OST = { new: 'جديد', progress: 'في طور', confirmed: 'تأكد', shipped: 'تصيفط', delivered: 'وصل', returned: 'رجع', cancelled: 'تلغى' };
admin.get('/:id', (req, res, next) => {
  const s = q.get('SELECT * FROM wakala_stores WHERE id = ?', Number(req.params.id) || 0);
  if (!s) return next();
  const d = json(s.data, {}), px = d.pixels || {};
  const orders = q.all('SELECT * FROM wakala_orders WHERE store_id = ? ORDER BY id DESC LIMIT 200', s.id);
  const rows = orders.map(o => [`#${o.id}<br><span class="wk-mute">${h(o.created_at)}</span>`, h(KIND[o.kind] || o.kind), `${h(o.name)}<br><span dir="ltr">${h(o.phone)}</span>`,
    h([o.city, o.country].filter(Boolean).join(' · ')), json(o.items, []).map(i => `${h(i.name)} · ${h(i.size)} × ${i.qty}`).join('<br>') + (o.note ? `<br><span class="wk-mute">${h(o.note)}</span>` : ''),
    o.total ? `${o.total} درهم` : '—',
    `<form method="post" action="/admin/wakala/store/${s.id}/order/${o.id}" style="display:flex;gap:4px">${csrfInput(req)}<select name="status">${Object.entries(OST).map(([k, v]) => `<option value="${k}"${o.status === k ? ' selected' : ''}>${v}</option>`).join('')}</select><button class="btn ghost sm">حفظ</button></form>`]);
  res.send(layout(req, 'الستور ' + s.slug, `<p><a href="/admin/wakala/${s.project_id}">← المشروع</a></p><h1>الستور: ${h((d.brand && (typeof d.brand.name === 'string' ? d.brand.name : d.brand.name && d.brand.name.ar)) || s.slug)}</h1>
  <div class="card"><p><a href="/wakala/s/${h(s.slug)}" target="_blank" rel="noopener">/wakala/s/${h(s.slug)}</a> · ${s.status === 'live' ? 'منشور' : 'مخبي (غير الإدارة كتشوفو)'} · <span class="wk-mute">${h(s.source || '')}</span></p>
  <form method="post" action="/admin/wakala/store/${s.id}/settings" class="form" style="max-width:420px">${csrfInput(req)}
  <label>الحالة<select name="status"><option value="live"${s.status === 'live' ? ' selected' : ''}>منشور</option><option value="draft"${s.status !== 'live' ? ' selected' : ''}>مخبي</option></select></label>
  <label>واتساب (أرقام فقط)<input name="whatsapp" value="${h((d.brand || {}).whatsapp || '')}" dir="ltr" inputmode="tel"></label>
  <label>Meta Pixel ID<input name="meta" value="${h(px.meta || '')}" dir="ltr"></label>
  <label>TikTok Pixel ID<input name="tiktok" value="${h(px.tiktok || '')}" dir="ltr"></label>
  <button class="btn">حفظ</button></form>
  ${d.sample && d.sample.length ? `<h3>خص الكليان يأكد</h3><ul class="wk-ol">${d.sample.map(x => `<li>${h(x)}</li>`).join('')}</ul>` : ''}</div>
  <div class="card"><h3>الطلبات (${orders.length})</h3>${table(['الرقم', 'النوع', 'الكليان', 'المدينة', 'شنو طلب', 'المجموع', 'الحالة'], rows, 'مازال حتى طلب.')}</div>`));
});
admin.post('/:id/settings', (req, res) => {
  const s = q.get('SELECT * FROM wakala_stores WHERE id = ?', Number(req.params.id) || 0);
  if (!s) return redirectMsg(res, '/admin/wakala', 'الستور ما لقيناهش', true);
  const d = json(s.data, {}), b = req.body || {};
  d.brand = d.brand || {}; d.brand.whatsapp = String(b.whatsapp || '').replace(/\D/g, '').slice(0, 15);
  d.pixels = { meta: /^\d{6,20}$/.test(b.meta || '') ? b.meta : '', tiktok: /^[A-Z0-9]{10,30}$/.test(b.tiktok || '') ? b.tiktok : '' };
  q.run("UPDATE wakala_stores SET data = ?, status = ?, updated_at = datetime('now') WHERE id = ?", JSON.stringify(d), b.status === 'live' ? 'live' : 'draft', s.id);
  redirectMsg(res, '/admin/wakala/store/' + s.id, 'تسجل');
});
admin.post('/:id/order/:oid', (req, res) => {
  const id = Number(req.params.id) || 0;
  if (OST[req.body.status]) q.run('UPDATE wakala_orders SET status = ? WHERE id = ? AND store_id = ?', req.body.status, Number(req.params.oid) || 0, id);
  redirectMsg(res, '/admin/wakala/store/' + id, 'تبدلات الحالة');
});

// ستور التجربة ديال التعاونية: الكتبة كتبها Claude فالشات بنفس البرومبت (src/wakala/store-prompt.js)
setTimeout(() => {
  try {
    const { setting, setSetting } = require('../db');
    const seedDir = path.join(__dirname, '..', 'wakala', 'seed');
    if (setting('wakala_store_coop_1') !== 'done') {
      const p = q.get("SELECT id FROM wakala_projects WHERE niche = 'coop' AND business_name LIKE 'تجربة Claude:%' ORDER BY id LIMIT 1");
      if (p) {
        setSetting('wakala_store_coop_1', 'done');
        const data = JSON.parse(fs.readFileSync(path.join(seedDir, 'argan-taroudant.json'), 'utf8'));
        const st = upsertStore(p.id, data, 'claude-chat 2026-12-23', 'draft');
        q.run("UPDATE wakala_projects SET stage = 'store' WHERE id = ? AND stage IN ('intake','questions','research')", p.id);
        console.log('wakala store seeded', st.slug, 'project', p.id);
      }
    }
    // التصاور اللي تصاوبو بـ Higgsfield: كنكوبيوهم للديسك إلا ما كاينينش
    const imgSeed = path.join(seedDir, 'img');
    if (fs.existsSync(imgSeed)) for (const slug of fs.readdirSync(imgSeed)) {
      const to = path.join(IMG, path.basename(slug)); fs.mkdirSync(to, { recursive: true });
      for (const f of fs.readdirSync(path.join(imgSeed, slug))) if (/\.jpg$/.test(f)) {
        const src = path.join(imgSeed, slug, f), dst = path.join(to, f);
        if (!fs.existsSync(dst) || fs.statSync(dst).size !== fs.statSync(src).size) fs.copyFileSync(src, dst);
      }
    }
    seedManahil(seedDir, setting, setSetting);
    seedClient(seedDir, setting, setSetting, { file: 'argavie.json', key: 'wakala_store_argavie', name: 'أرغافي', city: 'الصويرة',
      desc: 'تعاونية أرغافي (ArgaVie) النسائية بالصويرة: أملو، زيت الأركان الغذائي والتجميلي، زيت الزيتون من الشياظمة، وصناديق هدايا من خشب العرعار. ثاني كليان حقيقي للوكالة (نسخة تجريبية).', source: 'claude-chat 2026-12-24 (argavie v4)' });
    seedClient(seedDir, setting, setSetting, { file: 'argavie-v2.json', key: 'wakala_store_argavie_v2', name: 'أرغافي (نسخة 2)', city: 'الصويرة',
      desc: 'نسخة ثانية من ستور أرغافي بتصميم «أرجوان موكادور» للمقارنة. نفس المنتوجات والكتبة (نسخة تجريبية).', source: 'claude-chat 2026-12-24 (argavie v7)' });
    seedClient(seedDir, setting, setSetting, { file: 'dr-techbibi.json', key: 'wakala_store_dr_techbibi', name: 'عيادة الدكتورة أحلام', city: 'الدار البيضاء', niche: 'doc',
      desc: 'طبيبة الأسنان Dr. Techbibi Ahlame (إنستغرام dr.techbibi) بالدار البيضاء. سيت عيادة بحجز موعد، بالتصاور والريلز ديالها. ثالث كليان حقيقي للوكالة (نسخة تجريبية).', source: 'claude-chat 2026-12-24 (clinic v1)' });
    seedClient(seedDir, setting, setSetting, { file: 'dr-techbibi-v2.json', key: 'wakala_store_dr_techbibi_v2', name: 'عيادة الدكتورة أحلام (نسخة 2)', city: 'الدار البيضاء', niche: 'doc',
      desc: 'نسخة ثانية من سيت الطبيبة بثلاث لغات وتقنيات وتصاور مؤقتة (معاينة خاصة، خاص تتبدل التصاور المؤقتة بتصاورها قبل الإطلاق). نسخة تجريبية.', source: 'claude-chat 2026-12-24 (clinic v2)' });
    seedClient(seedDir, setting, setSetting, { file: 'terroir-azilal.json', key: 'wakala_store_terroir_azilal', name: 'تيروار أزيلال', city: 'أزيلال',
      desc: 'تعاونية تغواغ أزيلال (Terroir Azilal، إنستغرام terroirazilal): زعفران، عسل الزعتر والأعشاب الجبلية، التركيبة الرباعية، لوز وجوز، زيوت، أعشاب وحرف الدوم. سادس كليان للوكالة (نسخة تجريبية، الأثمنة مؤقتة).', source: 'claude-chat 2026-12-25 (terroir v8)' });
    seedClient(seedDir, setting, setSetting, { file: 'ait-bououlli.json', key: 'wakala_store_ait_bououlli', name: 'تعاونية آيت بوولي', city: 'آيت بوولي، أزيلال',
      desc: 'التعاونية الفلاحية آيت بوولي متعددة الخدمات (إقليم أزيلال، شريك جيوبارك مكون): زعفران بيو، جوز ولوز، زيوت، عسل بجميع أنواعه، أملو، أعشاب وتيزانات، طواجن وأواني الطين. سابع كليان للوكالة، 8 لغات، الأثمنة تقديرية.', source: 'claude-chat 2026-12-27 (ait-bououlli v10)' });
    seedClient(seedDir, setting, setSetting, { file: 'ait-bououlli-v2.json', key: 'wakala_store_ait_bououlli_v2', name: 'تعاونية آيت بوولي (نسخة 2)', city: 'آيت بوولي، أزيلال',
      desc: 'تعاونية آيت بوولي، النسخة 2: ثيم «ليل الأطلس» غامق بفيديو كيتحرك فالخلفية وكيتبدل مع كل قسم (حقل الزعفران، ثلج الأطلس، العسل، الجوز، الطين). نفس المنتوجات والأثمنة ديال النسخة 1.', source: 'claude-chat 2026-12-27 (ait-bououlli v11)' });
    seedClient(seedDir, setting, setSetting, { file: 'ait-bououlli-v3.json', key: 'wakala_store_ait_bououlli_v3', name: 'تعاونية آيت بوولي (نسخة 3)', city: 'آيت بوولي، أزيلال',
      desc: 'تعاونية آيت بوولي، النسخة 3: نفس تصميم النسخة 1، وكل منتج عندو صفحة كاملة: المذاق، شنو كيدير ف الجسم مع الدراسات، المواد والفيتامينات، ولمن كيصلح، ب 8 لغات.', source: 'claude-chat 2026-12-27 (ait-bououlli v3 rich copy)' });
    seedClient(seedDir, setting, setSetting, { file: 'terroir-azilal-v2.json', key: 'wakala_store_terroir_azilal_v2', name: 'تيروار أزيلال (نسخة 2)', city: 'أزيلال',
      desc: 'تيروار أزيلال، النسخة 2: ديزاين «متحف الجوراسي» مستوحى من متحف أزيلال وجيوبارك مكون (الديناصورات، الآثار، طبقات الزمن، خريطة المواقع، مناظر الإقليم). نفس المنتوجات، الأثمنة مؤقتة.', source: 'claude-chat 2026-12-25 (terroir v9)' });
    seedClient(seedDir, setting, setSetting, { file: 'lyne-medical.json', key: 'wakala_store_lyne_medical', name: 'LYNE MEDICAL', city: 'الدار البيضاء', niche: 'serv',
      desc: 'LYNE MEDICAL: شريك متكامل كيعاون أطباء الأسنان يحلو ويجهزو ويمولو عياداتهم (9 مراحل). السيت كيجمع طلبات الدراسة، فيه حاسبة الميزانية ومستشار ذكي، ب 3 لغات.', source: 'claude-chat 2027-01-01 (lyne theme)' });
    // نسخة العرض: نفس السيت، بيانات تجريبية، ما كيتصيفط والو وما كيتخلص حتى كريدي
    seedClient(seedDir, setting, setSetting, { file: 'lyne-medical.json', key: 'wakala_store_lyne_demo', name: 'LYNE MEDICAL (démo)', city: 'الدار البيضاء', niche: 'serv', tv: 'demo-1',
      transform: d => { d.slug = 'lyne-medical-demo'; d.demo = true; d.pixels = {}; if (d.ai) d.ai.on = false; },
      desc: 'نسخة العرض (démo) ديال LYNE MEDICAL: بيانات تجريبية باش نوريو الخدمة كاملة. ما كيتصيفط والو وما كيتخلص حتى كريدي.', source: 'claude-chat 2027-01-02 (lyne demo)' });
    require('../wakala/dash-demo').seed().catch(e => console.error('wakala demo seed', e.message));
  } catch (e) { console.error('wakala store seed', e.message); }
}, 7000);

// أول كليان حقيقي: تعاونية مناحل المغرب. الستور (v2) والتصاور والفيديوهات ديالهم (من الإنستغرام والسيت ديالهم، بموافقتهم)
function seedManahil(seedDir, setting, setSetting) {
  const file = path.join(seedDir, 'manahil-almaghrib.json');
  if (!fs.existsSync(file)) return;
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  const ver = crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex').slice(0, 12);
  if (setting('wakala_store_manahil') !== ver) {
    let p = q.get("SELECT id FROM wakala_projects WHERE niche = 'coop' AND business_name = 'مناحل المغرب' ORDER BY id LIMIT 1");
    if (!p) {
      const adminU = q.get("SELECT id FROM users WHERE role = 'admin' ORDER BY id LIMIT 1");
      if (!adminU) return;
      q.run("INSERT INTO wakala_projects(user_id, niche, business_name, city, phone, description, stage) VALUES (?,?,?,?,?,?,'store')",
        adminU.id, 'coop', 'مناحل المغرب', 'فم الجمعة، أزيلال', data.brand.phone || '',
        'تعاونية مناحل المغرب، تأسست سنة 2016 بفم الجمعة (أزيلال): عسل حرّ، زعفران، أملو، زيوت الطعام والعناية، ولوازم النحّال. أول كليان حقيقي للوكالة (نسخة تجريبية).');
      p = q.get("SELECT id FROM wakala_projects WHERE niche = 'coop' AND business_name = 'مناحل المغرب' ORDER BY id DESC LIMIT 1");
    }
    const ex = q.get('SELECT * FROM wakala_stores WHERE project_id = ?', p.id);
    // الكليان بدل فالسيت من الداشبورد: ما نمسحوش التبديلات ديالو
    if (ex && ex.client_edited) { setSetting('wakala_store_manahil', ver); console.log('wakala store seed skipped (client edited)', ex.slug); }
    else {
    if (ex) { const old = json(ex.data, {}); data.brand.whatsapp = (old.brand || {}).whatsapp || data.brand.whatsapp; data.pixels = old.pixels || {}; }
    const st = upsertStore(p.id, data, 'claude-chat 2026-12-24 (manahil v2)', 'live');
    setSetting('wakala_store_manahil', ver);
    console.log('wakala store seeded', st.slug, 'project', p.id, ver);
    }
  }
  for (const m of [data.media, data.media2]) if (m && m.url) fetchMedia(data.slug, m).catch(e => console.error('wakala media', e.message));
}

// كليان جديد من ملف seed: كنصاوبو المشروع (إلا ما كاينش) والستور، وكنجيبو الميديا ديالو
function seedClient(seedDir, setting, setSetting, o) {
  const file = path.join(seedDir, o.file);
  if (!fs.existsSync(file)) return;
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (o.transform) o.transform(data);
  const ver = crypto.createHash('sha256').update(fs.readFileSync(file)).update(o.tv || '').digest('hex').slice(0, 12);
  if (setting(o.key) !== ver) {
    let p = q.get("SELECT id FROM wakala_projects WHERE niche = ? AND business_name = ? ORDER BY id LIMIT 1", o.niche || 'coop', o.name);
    if (!p) {
      const adminU = q.get("SELECT id FROM users WHERE role = 'admin' ORDER BY id LIMIT 1");
      if (!adminU) return;
      q.run("INSERT INTO wakala_projects(user_id, niche, business_name, city, phone, description, stage) VALUES (?,?,?,?,?,?,'store')", adminU.id, o.niche || 'coop', o.name, o.city, data.brand.phone || '', o.desc);
      p = q.get("SELECT id FROM wakala_projects WHERE niche = ? AND business_name = ? ORDER BY id DESC LIMIT 1", o.niche || 'coop', o.name);
    }
    const ex = q.get('SELECT * FROM wakala_stores WHERE project_id = ?', p.id);
    if (ex && ex.client_edited) { setSetting(o.key, ver); console.log('wakala store seed skipped (client edited)', ex.slug); }
    else {
    if (ex) { const old = json(ex.data, {}); data.brand.whatsapp = (old.brand || {}).whatsapp || data.brand.whatsapp; data.brand.phone = (old.brand || {}).phone || data.brand.phone; data.pixels = data.demo ? {} : (old.pixels || {}); }
    const st = upsertStore(p.id, data, o.source, 'live');
    setSetting(o.key, ver);
    console.log('wakala store seeded', st.slug, 'project', p.id, ver);
    }
  }
  for (const m of [data.media, data.media2, data.media3, data.media4, data.media5, data.media6, data.media7]) if (m && m.url) fetchMedia(data.slug, m).catch(e => console.error("wakala media", data.slug, e.message));
  if (data.mediaDir) try { copyMedia(data.slug, data.mediaDir); } catch (e) { console.error('wakala media dir', data.slug, e.message); }
}

// تصاور محطوطين فالريبو (media/<slug>): كنكوبيوهم للديسك إلا ما كانوش ولا تبدلو
function copyMedia(slug, rel) {
  const from = path.join(__dirname, '..', '..', 'media', path.basename(String(rel)));
  if (!fs.existsSync(from)) return;
  const dir = path.join(IMG, path.basename(slug)); fs.mkdirSync(dir, { recursive: true });
  let n = 0;
  for (const f of fs.readdirSync(from)) {
    if (!/^[\w.-]+\.(jpg|webp|mp4)$/.test(f)) continue;
    const a = path.join(from, f), b = path.join(dir, f);
    if (fs.existsSync(b) && fs.statSync(b).size === fs.statSync(a).size) continue;
    fs.copyFileSync(a, b); n++;
  }
  if (n) console.log('wakala media dir', slug, n, 'files');
}

// كنجيبو الميديا مرة وحدة (tar ustar) ونتأكدو من sha256، من بعد كيبقاو فالديسك ديال Render
async function fetchMedia(slug, m) {
  const dir = path.join(IMG, path.basename(slug)), mark = path.join(dir, '.media-' + String(m.sha256).slice(0, 12));
  if (fs.existsSync(mark)) return;
  const r = await fetch(m.url);
  if (!r.ok) throw new Error('download ' + r.status);
  const buf = Buffer.from(await r.arrayBuffer());
  if (crypto.createHash('sha256').update(buf).digest('hex') !== m.sha256) throw new Error('sha256 mismatch');
  fs.mkdirSync(dir, { recursive: true });
  let off = 0, n = 0;
  while (off + 512 <= buf.length) {
    const hd = buf.subarray(off, off + 512);
    if (hd.every(b => b === 0)) break;
    const name = hd.toString('utf8', 0, 100).replace(/\0.*$/s, ''), size = parseInt(hd.toString('utf8', 124, 136).replace(/\0.*$/s, '').trim() || '0', 8), type = hd[156];
    off += 512;
    const base = path.basename(name);
    if ((type === 48 || type === 0) && /^[\w.-]+\.(jpg|mp4|webp|webm)$/.test(base)) { fs.writeFileSync(path.join(dir, base), buf.subarray(off, off + size)); n++; }
    off += Math.ceil(size / 512) * 512;
  }
  fs.writeFileSync(mark, String(n));
  console.log('wakala media ready', slug, n, 'files');
}

module.exports = { router: r, admin, getStore, upsertStore, IMG, UI, fetchMedia, visible };
