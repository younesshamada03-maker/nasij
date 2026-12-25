'use strict';
// النسخة 9 ديال ستورات الوكالة (تيروار أزيلال، النسخة 2): «متحف الجوراسي». مبنية فوق 8 (اللغتين، الحاجات، الرباعية، الاختبار).
// مستوحاة من متحف أزيلال وجيوبارك مكون: حجر أحمر جوراسي، عظم عاجي، ضو المتحف على الفيترينات، ديناصور كيمشي فالهيرو
// وكيخلي الآثار، آثار كتبان مع السكرول، طبقات الزمن (من −200 مليون سنة لليوم)، خريطة المواقع الجيولوجية، ومناظر الإقليم.
// المنتوجات بحال قطع فالمتحف: رقم القطعة TA-0xx والاسم العلمي. الحقول ديال الكتبة {ar, fr}. السلة والطلب هوما store.js.
const V2 = require('./store-v2');
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let L = 'ar';
const t = x => (x == null ? '' : typeof x === 'string' ? x : (x[L] || x.ar || ''));
const UI = {
  ar: Object.assign({}, V2.UI2, { shop: 'المنتجات', needs: 'تسوّق حسب حاجتك', best: 'الأكثر طلبًا عند زبائننا', allp: 'كل المنتجات', gifts: 'الهدايا', science: 'ماذا تقول الدراسات', story: 'قصتنا', reels: 'من تعاونيتنا في أزيلال', why: 'لماذا تيروار أزيلال', fairs: 'المعارض', crafts: 'الحرف', ask: 'اسأل عبر واتساب', contact: 'تواصل معنا', cats: 'الفئات', bestTag: 'الأكثر طلبًا', rate: 'تقييمًا', save: 'توفّر', inBox: 'تجده أيضًا داخل', box: 'ما في الباقة', more: 'منتجات أخرى قد تعجبك', ftnote: 'المعلومات العلمية في هذا المتجر للتعريف، وليست بديلًا عن استشارة الطبيب.', skip: 'انتقل إلى المحتوى', prev: 'السابق', next: 'التالي', down: 'انزل', count: n => `${n} منتجًا، ولكل منها صفحة تشرح تركيبه وما تقوله الدراسات عنه.`, cur: 'درهم', trust1: 'بلا مواد حافظة ولا ملوّنات', crumbs: 'المسار', pics: 'الصور', pic: 'الصورة', less: 'أقل', moreq: 'أكثر', ofs: 'من 5', test: 'اختبار الزعفران', from_: 'من', geo: 'الجيوبارك', map: 'خريطة المواقع', strata: 'طبقات الزمن', lands: 'مناظر إقليم أزيلال', museum: 'المتحف', mapHint: 'اضغط على موقع لتراه', kinds: 'نوع الموقع', fromHere: 'من هذا الموقع', open: 'اكتشف المنتجات', src: 'المصدر', scroll: 'انزل عبر الزمن', vitrine: 'فيترينة التعاونية', approx: 'مواقع تقريبية' }),
  fr: { from: 'dès', add: 'Ajouter au panier', added: 'Ajouté', order: 'Panier', now: 'Commander', cur: 'DH', size: 'Format', qty: 'Quantité', empty: 'Votre panier est vide', sub: 'Sous-total', ship: 'Livraison', free: 'Offerte', total: 'Total', name: 'Nom complet', phone: 'Téléphone', city: 'Ville', address: 'Adresse', country: 'Pays (hors Maroc)', note: 'Note (facultatif)', confirm: 'Confirmer la commande', cod: 'Paiement en espèces à la livraison', thanks: 'Merci, nous avons reçu votre commande', thanksSub: 'Nous vous appelons pour confirmer la commande et l\'adresse avant l\'envoi.', num: 'Commande n°', back: 'Retour à la boutique', wa: 'Écrivez-nous sur WhatsApp', err: 'Une erreur est survenue, réessayez', close: 'Fermer', all: 'Tout', freeLeft: 'Encore {x} pour la livraison offerte', freeOk: 'Livraison offerte', comp: 'Composition', use: 'Utilisation', includes: 'Dans le coffret', sources: 'Références scientifiques', faq: 'Questions fréquentes', shop: 'Produits', delivery: 'Livraison et paiement', menu: 'Menu',
        needs: 'Achetez selon votre besoin', best: 'Les plus demandés', allp: 'Tous les produits', gifts: 'Cadeaux', science: 'Ce que disent les études', story: 'Notre histoire', reels: 'Depuis notre coopérative à Azilal', why: 'Pourquoi Terroir Azilal', fairs: 'Salons', crafts: 'Artisanat', ask: 'Demander sur WhatsApp', contact: 'Contact', cats: 'Catégories', bestTag: 'Très demandé', rate: 'avis', save: 'Économisez', inBox: 'Aussi dans', box: 'Dans le coffret', more: 'Vous aimerez aussi', ftnote: 'Les informations scientifiques de cette boutique sont données à titre informatif et ne remplacent pas l\'avis d\'un médecin.', skip: 'Aller au contenu', prev: 'Précédent', next: 'Suivant', down: 'Descendre', count: n => `${n} produits, chacun avec une fiche sur sa composition et ce qu'en disent les études.`, trust1: 'Sans conservateurs ni colorants', crumbs: 'Fil d\'Ariane', pics: 'Photos', pic: 'Photo', less: 'Moins', moreq: 'Plus', ofs: 'sur 5', test: 'Test du safran', from_: 'de', geo: 'Géoparc', map: 'Carte des sites', strata: 'Les couches du temps', lands: "Paysages de la province d'Azilal", museum: 'Musée', mapHint: 'Touchez un site pour le voir', kinds: 'Type de site', fromHere: 'De ce site', open: 'Voir les produits', src: 'Source', scroll: 'Descendre dans le temps', vitrine: 'Vitrine de la coopérative', approx: 'positions approximatives' },
};
let U = UI.ar;
const setL = s => { L = s.L === 'fr' && (s.d.langs || []).includes('fr') ? 'fr' : 'ar'; s.L = L; U = UI[L]; };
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
function cut(s, p, cls, eager, alt) {
  const u = cutU(s, p);
  return u ? `<img class="cut ${cls || ''}" src="${u}" alt="${esc(alt == null ? t(p.name) : alt)}"${eager ? ' fetchpriority="high"' : ' loading="lazy"'} decoding="async" draggable="false">` : img(s, p.img, alt == null ? t(p.name) : alt, cls, eager);
}
function vid(s, key, cls) {
  const v = V2.mediaUrl(s, key + '.mp4'), p = V2.imgOf(s, key);
  if (!v) return p ? `<img class="${cls}" src="${p}" alt="" loading="lazy">` : `<span class="${cls} ph"></span>`;
  return `<video class="${cls}" data-src="${v}"${p ? ` poster="${p}"` : ''} muted loop playsinline preload="none" aria-hidden="true"></video>`;
}
const words = x => String(t(x)).split(/\s+/).map((w, i) => `<span class="w"><span style="--d:${i}">${esc(w)}</span></span>`).join(' ');
const stars = r => r ? `<span class="stars" aria-label="${esc(String(r[0]))} ${esc(U.ofs)}"><i style="--r:${r[0] / 5}"></i><em>${esc(String(r[0]).replace('.', ','))} · ${esc(String(r[1]))} ${esc(U.rate)}</em></span>` : '';
// العلامة الصغيرة: خلية نحل سداسية
const HEX = 'M50 6 88 28v44L50 94 12 72V28Z';
const hex = cls => `<svg class="${cls || 'hx'}" viewBox="0 0 100 100" aria-hidden="true"><path d="${HEX}"/><path class="hx-i" d="M50 30 68 40v20L50 70 32 60V40Z"/></svg>`;
// زهرة الزعفران (للاختبار والفواصل)
const FLOWER = `<svg class="fl" viewBox="0 0 100 100" aria-hidden="true"><g class="fl-p"><path d="M50 50C38 30 40 12 50 4c10 8 12 26 0 46Z"/><path d="M50 50C38 30 40 12 50 4c10 8 12 26 0 46Z" transform="rotate(72 50 50)"/><path d="M50 50C38 30 40 12 50 4c10 8 12 26 0 46Z" transform="rotate(144 50 50)"/><path d="M50 50C38 30 40 12 50 4c10 8 12 26 0 46Z" transform="rotate(216 50 50)"/><path d="M50 50C38 30 40 12 50 4c10 8 12 26 0 46Z" transform="rotate(288 50 50)"/></g><g class="fl-s"><path d="M50 50 44 20"/><path d="M50 50 56 20"/><path d="M50 50 50 16"/></g></svg>`;
const ICON = {
  sun: '<circle cx="12" cy="12" r="4.5"/><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8"/>',
  snow: '<path d="M12 2v20M3.3 7l17.4 10M3.3 17 20.7 7M9 4l3 2 3-2M9 20l3-2 3 2"/>',
  pot: '<path d="M4 11h16l-1.5 7a2 2 0 0 1-2 1.6h-9a2 2 0 0 1-2-1.6Z"/><path d="M7 11c0-3 2.2-5 5-5s5 2 5 5M12 6V3.5"/>',
  gift: '<rect x="3.5" y="9" width="17" height="11.5" rx="1.5"/><path d="M2.5 9h19M12 9v11.5M12 9c-2-4-6-4-6-1.5S9.5 9 12 9Zm0 0c2-4 6-4 6-1.5S14.5 9 12 9Z"/>',
};
const icon = k => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${ICON[k] || ICON.sun}</svg>`;

function srcLink(d, r) { const x = r && d.refs[r]; return x ? `<a class="ev-s" href="${esc(x.url)}" target="_blank" rel="noopener nofollow">${hex('ev-i')}<span dir="ltr">${esc(x.t)}</span></a>` : ''; }
const evid = (d, list) => `<div class="ev">${list.map((x, i) => `<article class="ev-c" data-rv data-tilt style="--d:${i}"><p>${esc(t(x.t))}</p>${srcLink(d, x.r)}</article>`).join('')}</div>`;
const waHref = (d, msg) => d.brand.whatsapp ? `https://wa.me/${esc(d.brand.whatsapp)}${msg ? '?text=' + encodeURIComponent(t(msg)) : ''}` : '';

function shell(s, title, body, extra) {
  setL(s);
  const d = s.d, base = `/wakala/s/${s.slug}`, dir = L === 'ar' ? 'rtl' : 'ltr';
  const prods = d.products.map(p => ({ id: p.id, name: t(p.name), sizes: p.sizes.map(z => ({ l: t(z.l), price: z.price })), img: cutU(s, p) || pic(s, p.img), pack: !!p.free_ship }));
  const fee = d.delivery && d.delivery.fee == null ? 0 : (d.delivery.fee || 0);
  const logo = V2.mediaUrl(s, (d.brand.logo || 'logo') + '.webp');
  const ig = d.brand.instagram ? `https://www.instagram.com/${encodeURIComponent(d.brand.instagram)}/` : '';
  const self = (extra && extra.self) || '';
  const langs = (d.langs || ['ar']).map(x => `<a href="${base}${self}${x === 'ar' ? '' : '?l=' + x}" hreflang="${x}" lang="${x}"${x === L ? ' aria-current="true"' : ''}>${x === 'ar' ? 'ع' : x.toUpperCase()}</a>`).join('');
  const ui = Object.assign({}, U); delete ui.count;
  return `<!doctype html><html lang="${L}" dir="${dir}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${esc(title)}</title><meta name="robots" content="noindex"><meta name="theme-color" content="#0d0907"><meta name="color-scheme" content="dark">
<meta name="description" content="${esc(t(d.hero.sub))}"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(t(d.hero.sub))}">
<link rel="preload" href="/static/wakala/fonts/ReemKufi-700-arabic.woff2" as="font" type="font/woff2" crossorigin><link rel="stylesheet" href="/static/wakala/fonts/reemkufi.css?v=1"><link rel="stylesheet" href="/static/wakala/fonts/instrument.css?v=1"><link rel="stylesheet" href="/static/wakala/fonts/fonts.css?v=2">
<link rel="stylesheet" href="/static/wakala/store9.css?v=1"></head>
<body class="v5 v6 v7 v8 v9" data-l="${L}">
<div class="rockbg" aria-hidden="true"><i></i><i></i><i></i></div><div class="vign" aria-hidden="true"></div>
<div class="prog" aria-hidden="true"><i></i></div>
<a class="skip" href="#main">${esc(U.skip)}</a>
<div class="topbar"><div class="mq"><div class="mq-t" dir="ltr">${Array.from({ length: 6 }, () => `<span dir="${dir}">${esc(t(d.topbar))}</span>${hex('mq-s')}`).join('')}</div></div></div>
<header class="hd"><div class="wrap hd-in">
  <a class="logo" href="${base}${lq()}">${logo ? `<img src="${logo}" alt="" width="42" height="42">` : ''}<span><b>${esc(t(d.brand.name))}</b><small>${esc(t(d.brand.kind))}</small></span></a>
  <nav class="hd-nav" aria-label="${esc(U.menu)}"><a href="${base}${lq()}#shop">${esc(U.shop)}</a><a href="${base}${lq()}#needs">${esc(U.needs)}</a><a href="${base}${lq()}#geo">${esc(U.geo)}</a><a href="${base}${lq()}#science">${esc(U.science)}</a></nav>
  <nav class="langs" aria-label="Langue">${langs}</nav>
  <button class="cartbtn mag" type="button" data-open-cart aria-haspopup="dialog"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" d="M5 7h14l-1.2 11.2a2 2 0 0 1-2 1.8H8.2a2 2 0 0 1-2-1.8L5 7Zm4 0V6a3 3 0 0 1 6 0v1"/></svg><span>${esc(U.order)}</span><b data-count>0</b></button>
</div></header>
<main id="main">${body}</main>
<footer class="ft"><div class="wrap ft-in">
  <div class="ft-brand">${logo ? `<img src="${logo}" alt="" width="60" height="60">` : ''}<b>${esc(t(d.brand.name))}</b><p>${esc(t(d.brand.kind))} · ${esc(t(d.brand.place))}</p></div>
  <div><h3>${esc(U.delivery)}</h3><p>${esc(t(d.delivery.text))}</p></div>
  <div><h3>${esc(U.contact)}</h3>${d.brand.phone ? `<a href="tel:${esc(d.brand.phone)}" dir="ltr">${esc(d.brand.phone)}</a>` : ''}${d.brand.whatsapp ? `<a href="${waHref(d)}" target="_blank" rel="noopener" data-ev="Contact">WhatsApp</a>` : ''}${ig ? `<a href="${ig}" target="_blank" rel="noopener" dir="ltr">@${esc(d.brand.instagram)}</a>` : ''}</div>
  <div><h3>${esc(U.cats)}</h3>${d.cats.map(c => `<a href="${base}?c=${esc(c.id)}${lqa()}#shop">${esc(t(c.name))}</a>`).join('')}</div>
</div><p class="wrap ft-note">${d.geo ? `${esc(t(d.geo.unesco))} · ${esc(t(d.geo.credit))}<br>` : ''}${esc(U.ftnote)}</p></footer>
${d.brand.whatsapp ? `<a class="wa mag" href="${waHref(d)}" target="_blank" rel="noopener" data-ev="Contact" aria-label="${esc(U.wa)}"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="currentColor" d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2c-1.5 0-3-.4-4.3-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.4.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5c-.2 0-.4.1-.7.3-.2.3-.9.9-.9 2.2s1 2.6 1.1 2.7c.1.2 1.9 2.9 4.6 4 1.7.7 2.4.8 3.2.7.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.2-1.2-.1-.1-.3-.2-.5-.3Z"/></svg></a>` : ''}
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
<script>window.WK=${JSON.stringify({ slug: s.slug, L, cur: U.cur, ui, free: 0, fee, feeNote: d.delivery.fee == null ? t(d.delivery.fee_note) : '', sub: null, products: prods }).replace(/</g, '\\u003c')};window.WKNOTES=${JSON.stringify(Object.fromEntries(d.cats.map(c => [c.id, t(c.short)]))).replace(/</g, '\\u003c')};</script>
${extra && extra.js ? `<script>${extra.js}</script>` : ''}
<script src="/static/wakala/store.js?v=2" defer></script><script src="/static/wakala/store9.js?v=1" defer></script></body></html>`;
}

const priceH = (p, z) => `<span class="price">${p.sizes.length > 1 ? `<em>${esc(U.from)}</em>` : ''}${money(z.price)}${z.old > z.price ? `<s>${z.old}</s>` : ''}</span>`;
const addB = (p, z, cls) => `<button class="bt sm${cls ? ' ' + cls : ''}" type="button" data-add="${p.id}" data-size="${p.sizes.indexOf(z)}"><span>${esc(U.add)}</span></button>`;
const href = (s, p) => `/wakala/s/${s.slug}/p/${p.id}${lq()}`;

function card(s, p, i) {
  const z = minZ(p), off = pct(z);
  return `<article class="pc" data-cat="${esc(p.cat)}" data-tilt style="--i:${i % 12}">
  <a class="pc-img" href="${href(s, p)}" aria-label="${esc(t(p.name))}"><span class="archbg"><span class="pc-ph">${img(s, p.img, '', 'im')}</span></span><span class="glow" aria-hidden="true"></span>${cut(s, p, 'pc-cut', false, '')}${off ? `<span class="off" dir="ltr">−${off}%</span>` : ''}${p.best ? `<span class="tagb">${esc(U.bestTag)}</span>` : ''}</a>
  <div class="pc-b"><p class="spec" dir="ltr"><b>${esc(p.spec || '')}</b> ${esc(p.latin)}</p><h3><a href="${href(s, p)}">${esc(t(p.name))}</a></h3>${stars(p.rating)}<p class="pc-s">${esc(t(p.short))}</p>
  <div class="pc-f">${priceH(p, z)}${addB(p, z)}</div></div></article>`;
}
function flow(s, list, cls) {
  const one = p => { const z = minZ(p); return `<article class="fi"><a class="fi-img" href="${href(s, p)}" tabindex="-1" draggable="false"><span class="archbg"><span class="pc-ph">${img(s, p.img, '', 'im')}</span></span><span class="glow" aria-hidden="true"></span>${cut(s, p, 'fi-cut', false, t(p.name))}</a><div class="fi-b"><h3><a href="${href(s, p)}" draggable="false">${esc(t(p.name))}</a></h3>${stars(p.rating)}<div class="pc-f">${priceH(p, z)}${addB(p, z)}</div></div></article>`; };
  return `<div class="flow ${cls || ''}" data-flow><div class="flow-t">${list.map(one).join('')}</div></div>`;
}

function needs(s, d) {
  const byId = id => d.products.find(p => p.id === id);
  if (!d.needs || !d.needs.length) return '';
  return `<section class="needs" id="needs"><div class="wrap"><div class="sec-hd"><h2 class="split" data-rv>${words(U.needs)}</h2></div>
  <div class="nd-tabs" role="tablist">${d.needs.map((n, i) => `<button type="button" role="tab" data-need="${esc(n.id)}" aria-selected="${i ? 'false' : 'true'}">${icon(n.icon)}<span><b>${esc(t(n.t))}</b><small>${esc(t(n.d))}</small></span></button>`).join('')}</div>
  <div class="nd-panes">${d.needs.map((n, i) => `<div class="nd-p${i ? '' : ' on'}" data-pane="${esc(n.id)}">${n.pids.map(byId).filter(Boolean).map((p, k) => { const z = minZ(p); return `<a class="nd-c" href="${href(s, p)}" style="--k:${k}"><span class="glow" aria-hidden="true"></span>${cut(s, p, 'nd-cut', false, '')}<span class="nd-t"><b>${esc(t(p.name))}</b>${priceH(p, z)}</span></a>`; }).join('')}</div>`).join('')}</div>
  </div></section>`;
}
function quad(s, d) {
  const q = d.quad; if (!q) return '';
  const p = d.products.find(x => x.id === q.pid);
  return `<section class="quad" data-sc><div class="wrap quad-in">
  <div class="q-stage" data-rv><span class="q-ring" aria-hidden="true"></span>${p ? `<a href="${href(s, p)}" class="q-prod"><span class="glow" aria-hidden="true"></span>${cut(s, p, 'q-cut', false, t(p.name))}</a>` : ''}
    ${q.items.map((x, i) => `<div class="q-orb" style="--k:${i}"><b><span class="q-dot q-${esc(x.k)}" style="position:static;opacity:1" aria-hidden="true"></span>${esc(t(x.t))}</b></div>`).join('')}</div>
  <div class="q-t"><h2 class="split" data-rv>${words(q.title)}</h2><ol class="q-list">${q.items.map((x, i) => `<li data-rv style="--d:${i}"><span class="q-dot q-${esc(x.k)}" aria-hidden="true"></span><div><b>${esc(t(x.t))}</b><p>${esc(t(x.d))}</p>${srcLink(d, x.r)}</div></li>`).join('')}</ol>
  ${p ? `<div class="pc-f">${priceH(p, minZ(p))}${addB(p, minZ(p))}</div>` : ''}</div>
</div></section>`;
}
function test(s, d) {
  const x = d.test; if (!x) return '';
  const p = d.products.find(y => y.cat === 'saffron');
  return `<section class="test" id="test" data-sc><div class="wrap test-in">
  <div class="test-v" data-rv><div class="frame arch" data-tilt>${vid(s, x.video, 'fv')}<span class="frame-b" aria-hidden="true"></span></div>${FLOWER}</div>
  <div class="test-t"><p class="kicker">${hex('kick-s')}${esc(U.test)}</p><h2 class="split" data-rv>${words(x.title)}</h2><p class="lead" data-rv>${esc(t(x.sub))}</p>
  <ol class="steps">${x.steps.map((st, i) => `<li data-rv data-tilt style="--d:${i}"><span class="st-n">${i + 1}</span><div><h3>${esc(t(st.t))}</h3><p>${esc(t(st.d))}</p></div></li>`).join('')}</ol>
  ${x.note ? `<p class="t-note">${esc(t(x.note.t))} ${srcLink(d, x.note.r)}</p>` : ''}
  ${p ? `<a class="bt mag" href="${href(s, p)}"><span>${esc(t(p.name))}</span></a>` : ''}</div>
</div></section>`;
}
function fairs(s, d) {
  const f = d.fairs; if (!f) return '';
  return `<section class="fairs"><div class="wrap"><div class="sec-hd"><h2 class="split" data-rv>${words(f.title)}</h2></div>
  <div class="fr-g">${f.items.map((x, i) => `<figure class="fr" data-rv data-tilt style="--d:${i}"><div class="fr-im">${img(s, x.img, '', 'im')}</div><figcaption><span class="when">${esc(t(x.when))}</span><p>${esc(t(x.t))}</p></figcaption></figure>`).join('')}</div></div></section>`;
}
function crafts(s, d) {
  const c = d.crafts; if (!c) return '';
  return `<section class="crafts" id="crafts"><div class="wrap crafts-in"><div class="cr-t"><h2 class="split" data-rv>${words(c.title)}</h2><p class="lead" data-rv>${esc(t(c.body))}</p>${d.brand.whatsapp ? `<a class="bt mag" data-rv href="${waHref(d, c.wa)}" target="_blank" rel="noopener" data-ev="Contact"><span>${esc(U.ask)}</span></a>` : ''}</div>
  <div class="cr-g">${c.items.map((x, i) => `<figure class="cr" data-rv data-tilt style="--d:${i}"><div class="cr-arch">${img(s, x.img, t(x.t), 'im')}</div><figcaption>${esc(t(x.t))}</figcaption></figure>`).join('')}</div></div></section>`;
}
function chapters(s, d) {
  const base = `/wakala/s/${s.slug}`, byId = id => d.products.find(p => p.id === id);
  const n = d.features.length;
  return `<section class="hz" id="science" data-hz style="--n:${n}"><div class="hz-pin"><div class="hz-hd wrap"><h2>${esc(U.science)}</h2><div class="hz-bar" aria-hidden="true"><i></i></div></div>
  <div class="hz-track">${d.features.map((f, k) => { const p = byId(f.prod); return `<article class="hz-p" data-k="${k}">
    <div class="hz-v"><div class="arch">${vid(s, f.video, 'fv')}<span class="arch-b" aria-hidden="true"></span></div>${p ? `<span class="hz-prod">${cut(s, p, 'hz-cut', false, '')}</span>` : ''}</div>
    <div class="hz-t"><p class="chap-k"><span>${String(k + 1).padStart(2, '0')}</span> / ${String(n).padStart(2, '0')}</p><h3>${esc(t(f.title))}</h3><p class="lead">${esc(t(f.body))}</p>${evid(d, f.facts)}<a class="bt ghost mag" href="${base}?c=${esc(f.cta)}${lqa()}#shop"><span>${esc(t((d.cats.find(c => c.id === f.cta) || {}).name) || U.shop)}</span></a></div>
  </article>`; }).join('')}</div></div></section>`;
}

// ===== النسخة 9: المتحف والجيوبارك =====
// صوروبود (بحال أطلسوروس) كيمشي: الجسم + 4 رجلين كيتحركو
const DINO = `<svg class="dino" viewBox="0 0 400 190" aria-hidden="true"><g class="dn-far"><path class="lg lg2" d="M138 122h18l-1 50h-16Z"/><path class="lg lg1" d="M230 124h20l-2 50h-17Z"/></g><path class="dn-b" d="M22 42C26 32 44 30 54 36c12 6 30 20 50 42 16 16 36 14 66 8 35-6 70 0 92 12 38 14 88 30 136 46-46-4-98-10-130-10-28 12-78 14-108 6-32-12-56-36-74-58-14-16-26-30-38-32-10 0-22 0-26-8Z"/><circle class="dn-e" cx="36" cy="40" r="2.4"/><g class="dn-near"><path class="lg lg1" d="M152 128h22l-2 52h-18Z"/><path class="lg lg2" d="M246 124h24l-3 56h-19Z"/></g></svg>`;
// أثر لاحم بثلاث أصابع، وأثر صوروبود مدوّر
const PRINT = '<svg class="fp" viewBox="0 0 40 48" aria-hidden="true"><path d="M20 46c-6 0-9-4-9-9 0-3 1-6 2-8L6 8c-1-3 2-5 4-3l8 16 1-19c0-3 4-3 4 0l1 19 8-16c2-2 5 0 4 3l-7 21c1 2 2 5 2 8 0 5-3 9-9 9Z"/></svg>';
const PAD = '<svg class="fp pad" viewBox="0 0 48 44" aria-hidden="true"><ellipse cx="24" cy="26" rx="20" ry="16"/><ellipse cx="9" cy="8" rx="4" ry="5"/><ellipse cx="19" cy="4" rx="4" ry="4.5"/><ellipse cx="30" cy="4" rx="4" ry="4.5"/><ellipse cx="40" cy="9" rx="4" ry="5"/></svg>';
const hudC = '<span class="hud" aria-hidden="true"><i></i><i></i><i></i><i></i></span>';

function vitrine(s, list) {
  const tints = s.d.tints || {};
  return `<div class="pt vit" data-portal>
  <div class="vit-case" aria-hidden="true"><span class="vit-spot"></span><span class="vit-glass"></span><span class="vit-scan"></span><span class="vit-plinth"><i></i></span></div>
  <div class="pt-track">${list.map((p, i) => `<a class="pt-it" href="${href(s, p)}" data-i="${i}" data-tint="${tints[p.id] || '#e2a64b'}" aria-label="${esc(t(p.name))}" draggable="false">${cut(s, p, 'pt-cut', i < 3, '')}</a>`).join('')}</div>
  <div class="pt-caps">${list.map((p, i) => { const z = minZ(p); return `<div class="pt-cap${i ? '' : ' on'}" data-i="${i}"><p class="spec" dir="ltr"><b>${esc(p.spec || '')}</b> ${esc(p.latin)}</p><b class="nm">${esc(t(p.name))}</b><span class="th-pr">${priceH(p, z)}${addB(p, z)}</span></div>`; }).join('')}</div>
  <button class="pt-nav prev" type="button" data-pt="-1" aria-label="${esc(U.prev)}"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button><button class="pt-nav next" type="button" data-pt="1" aria-label="${esc(U.next)}"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button>
</div>`;
}
function hero9(s, d, ring) {
  const h = d.hero, g = d.geo || {};
  return `<section class="gx" data-gx>
  <div class="gx-bg" aria-hidden="true">${img(s, 'geo-hero', '', 'gx-im', true)}<span class="gx-sh"></span><span class="gx-scan"></span><span class="gx-grid"></span></div>
  <div class="wrap gx-in">
    <div class="gx-t">
      <p class="gx-k"><span class="pulse" aria-hidden="true"></span>${esc(t(h.kicker))}</p>
      <h1 class="split in">${words(h.title)}</h1>
      <p class="lead rise">${esc(t(h.sub))}</p>
      <div class="ctas rise"><a class="bt big mag" href="#shop"><span>${esc(U.shop)}</span></a><a class="bt ghost mag" href="#geo"><span>${esc(U.map)}</span></a></div>
      <ul class="gx-stats rise">${(g.stats || []).map(x => `<li><b><span data-num="${esc(x.n)}">${esc(x.n)}</span>${x.u ? `<small dir="ltr">${esc(x.u)}</small>` : ''}</b><span>${esc(t(x.t))}</span></li>`).join('')}</ul>
    </div>
    <div class="gx-v">${hudC}<p class="gx-co" dir="ltr">${esc(g.coords || '')} · ${esc(U.vitrine)}</p>${vitrine(s, ring)}</div>
  </div>
  <div class="ridge" aria-hidden="true"><svg class="rg" viewBox="0 0 1200 120" preserveAspectRatio="none"><path d="M0 120V70c90-10 170-36 260-30s160 30 250 22 170-40 280-34 190 30 410 10v82Z"/></svg><div class="walker">${DINO}</div><div class="steps-tr">${Array.from({ length: 14 }, (_, i) => `<i style="--i:${i}">${PAD}</i>`).join('')}</div></div>
  <p class="gx-unesco" dir="${L === 'ar' ? 'rtl' : 'ltr'}">${esc(t(g.unesco || ''))}</p>
</section>`;
}
function trail(s, d) {
  const x = d.geo && d.geo.trail; if (!x) return '';
  return `<section class="trail" data-trail><div class="tr-path" aria-hidden="true">${Array.from({ length: 12 }, (_, i) => `<i style="--i:${i}">${PRINT}</i>`).join('')}</div>
  <div class="wrap tr-in"><figure class="tr-f" data-rv>${img(s, x.img, '', 'im')}${hudC}<figcaption dir="ltr">Breviparopus · Iouaridène · ~90 m</figcaption></figure>
  <div class="tr-t"><h2 class="split" data-rv>${words(x.t)}</h2><p class="lead" data-rv>${esc(t(x.d))}</p></div></div></section>`;
}
function museum(s, d) {
  const m = d.geo && d.geo.museum; if (!m) return '';
  const byId = id => d.products.find(p => p.id === id), p = byId('safran');
  return `<section class="mus" id="museum" data-sc><div class="wrap mus-in">
  <figure class="mus-f" data-rv>${img(s, m.img, t(m.title), 'im')}${hudC}<span class="tag t1" dir="ltr">L ≈ 15 m</span><span class="tag t2" dir="ltr">~165 Ma</span><span class="tag t3" dir="ltr">Wawmda · Azilal</span></figure>
  <div class="mus-t"><p class="kicker">${esc(t(m.k))}</p><h2 class="split" data-rv>${words(m.title)}</h2><p class="spec" dir="ltr">${esc(m.latin)}</p><p class="lead" data-rv>${esc(t(m.body))}</p>
  <ul class="mus-n">${m.facts.map((x, i) => `<li data-rv style="--d:${i}"><b>${esc(x.n)}<small dir="ltr">${esc(x.u)}</small></b><span>${esc(t(x.t))}</span></li>`).join('')}</ul>
  <a class="ev-s" href="${esc(m.src)}" target="_blank" rel="noopener nofollow">${esc(U.src)}: <span dir="ltr">Monbaron, Russell &amp; Taquet (1999)</span></a>
  ${p ? `<a class="bt mag" href="${href(s, p)}"><span>${esc(t(p.name))}</span></a>` : ''}</div>
</div></section>`;
}
function strata(s, d) {
  const st = d.geo && d.geo.strata; if (!st) return '';
  return `<section class="strata" id="strata" data-strata><div class="wrap"><div class="sec-hd"><h2 class="split" data-rv>${words(U.strata)}</h2><p data-rv>${esc(U.scroll)}</p></div>
  <div class="st-in"><div class="st-meter" aria-hidden="true"><i></i><b data-depth>−200 Ma</b></div>
  <ol class="st-l">${st.map((x, i) => [x, i]).reverse().map(([x, i]) => `<li class="st-x st-${i}" data-age="${esc(t(x.age))}" data-rv><div class="st-band" aria-hidden="true"></div><div class="st-c"><p class="st-a"><span>${esc(t(x.age))}</span> · ${esc(t(x.era))}</p><h3>${esc(t(x.t))}</h3><p>${esc(t(x.d))}</p>${x.shop ? `<a class="bt sm mag" href="#shop"><span>${esc(U.open)}</span></a>` : ''}</div><figure class="st-f">${img(s, x.img, '', 'im')}</figure></li>`).join('')}</ol></div>
  </div></section>`;
}
function geomap(s, d) {
  const g = d.geo; if (!g || !g.sites) return '';
  const byId = id => d.products.find(p => p.id === id);
  const card = x => { const p = x.pid && byId(x.pid); return `<article class="gm-c${x.id === 'coop' ? ' on' : ''}" data-site="${esc(x.id)}"><figure>${img(s, x.img, t(x.name), 'im')}</figure><div class="gm-cb"><p class="gm-k k-${esc(x.k)}">${esc(t(g.kinds[x.k]))}</p><h3>${esc(t(x.name))}</h3><p>${esc(t(x.d))}</p>${p ? `<a class="gm-p" href="${href(s, p)}">${cut(s, p, 'gm-cut', false, '')}<span><small>${esc(U.fromHere)}</small><b>${esc(t(p.name))}</b>${priceH(p, minZ(p))}</span></a>` : ''}${x.cta === 'shop' ? `<a class="bt sm mag" href="#shop"><span>${esc(U.open)}</span></a>` : ''}</div></article>`; };
  return `<section class="gmap" id="geo"><div class="wrap"><div class="sec-hd"><h2 class="split" data-rv>${words(U.map)}</h2><p data-rv>${esc(t(g.unesco))} · ${esc(U.mapHint)}</p></div>
  <div class="gm-in"><div class="gm-m" dir="ltr" data-rv>
    <svg class="gm-svg" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><defs><pattern id="gmh" width="3" height="3" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><path d="M0 0v3" stroke-width=".35"/></pattern></defs>
      <path class="gm-zone" d="M3 40C2 26 14 14 26 12c10-2 18-10 30-8 14 2 26 0 36 6 6 4 6 14 4 22-2 10 2 18 0 28-2 12-10 20-16 28-6 8-18 10-30 10S30 96 22 90C12 84 6 72 4 60 3 52 3 46 3 40Z"/>
      <path class="gm-hatch" d="M3 40C2 26 14 14 26 12c10-2 18-10 30-8 14 2 26 0 36 6 6 4 6 14 4 22-2 10 2 18 0 28-2 12-10 20-16 28-6 8-18 10-30 10S30 96 22 90C12 84 6 72 4 60 3 52 3 46 3 40Z" fill="url(#gmh)"/>
      <path class="gm-c1" d="M10 70c14-6 24-18 40-16s26 16 44 8"/><path class="gm-c2" d="M14 50c12-4 22-14 36-12s28 10 46 2"/><path class="gm-c3" d="M18 30c10-2 20-10 32-8s22 6 38 0"/>
      <path class="gm-riv" d="M50 8c-4 6-10 8-12 14s-6 10-11 14"/>
    </svg>
    ${g.sites.map(x => `<button type="button" class="gm-pin k-${esc(x.k)}${x.x > 62 ? ' r' : ''}${x.id === 'coop' ? ' on' : ''}" data-pin="${esc(x.id)}" style="left:${(3 + x.x * .94).toFixed(1)}%;top:${(4 + x.y * .87).toFixed(1)}%" aria-label="${esc(t(x.name))}" aria-pressed="${x.id === 'coop'}"><i></i><span>${esc(t(x.name))}</span></button>`).join('')}
    <p class="gm-leg">${['geo', 'nat', 'cult', 'coop'].map(k => `<span class="k-${k}"><i></i>${esc(t(g.kinds[k]))}</span>`).join('')}<em>${esc(U.approx)}</em></p>
  </div>
  <div class="gm-cards" aria-live="polite">${g.sites.map(card).join('')}</div></div>
  </div></section>`;
}
function lands(s, d) {
  const l = d.geo && d.geo.lands; if (!l) return '';
  return `<section class="lands" aria-label="${esc(U.lands)}"><div class="wrap"><h2 class="split" data-rv>${words(U.lands)}</h2></div>
  <div class="flow land-flow" data-flow data-speed="30"><div class="flow-t">${l.map(x => `<figure class="fi land">${img(s, x.img, t(x.t), 'im')}<figcaption>${esc(t(x.t))}</figcaption></figure>`).join('')}</div></div></section>`;
}

function home(s, cat) {
  setL(s);
  const d = s.d;
  cat = cat || '';
  const counts = Object.fromEntries(d.cats.map(c => [c.id, d.products.filter(p => p.cat === c.id).length]));
  const byId = id => d.products.find(p => p.id === id);
  const ring = (d.ring || []).map(byId).filter(Boolean);
  const best = d.products.filter(p => p.best);
  const packs = d.products.filter(p => p.cat === 'packs');
  const gbox = byId('panier') || packs[0];
  return `
${hero9(s, d, ring)}

${trail(s, d)}

<section class="best" id="best"><div class="wrap"><div class="sec-hd"><h2 class="split" data-rv>${words(U.best)}</h2><a class="more" data-rv href="#shop">${esc(U.allp)}</a></div></div>${flow(s, best.length >= 3 ? best : d.products.slice(0, 6))}</section>

${needs(s, d)}

<section class="shop" id="shop"><div class="wrap">
  <div class="sec-hd"><h2 class="split" data-rv>${words(U.shop)}</h2><p data-rv>${esc(U.count(d.products.length))}</p></div>
  <div class="tabs" role="tablist" aria-label="${esc(U.cats)}"><span class="tab-ind" aria-hidden="true"></span><button role="tab" type="button" data-tab="" aria-selected="${cat ? 'false' : 'true'}">${esc(U.all)} <i>${d.products.length}</i></button>${d.cats.map(c => `<button role="tab" type="button" data-tab="${esc(c.id)}" aria-selected="${cat === c.id ? 'true' : 'false'}">${esc(t(c.name))} <i>${counts[c.id]}</i></button>`).join('')}</div>
  <p class="cat-note" data-catnote>${esc(t((d.cats.find(c => c.id === cat) || {}).short))}</p>
  <div class="grid" data-grid data-cur="${esc(cat)}">${d.products.map((p, i) => card(s, p, i)).join('')}</div>
</div></section>

${museum(s, d)}

${strata(s, d)}

${geomap(s, d)}

${quad(s, d)}

${test(s, d)}

<section class="reels" aria-label="${esc(U.reels)}"><div class="wrap"><h2 class="split" data-rv>${words(U.reels)}</h2></div>
  <div class="flow reel-flow" data-flow data-speed="34"><div class="flow-t">${(d.reels || []).map(r => `<div class="fi reel">${vid(s, r, 'rv-v')}</div>`).join('')}</div></div></section>

${chapters(s, d)}

${lands(s, d)}

<section class="gifts" id="gifts" data-sc><div class="wrap">
  <div class="gifts-in"><div class="gifts-t"><h2 class="split" data-rv>${words(t((d.cats.find(c => c.id === 'packs') || {}).name) || U.gifts)}</h2><p class="lead" data-rv>${esc(t((d.cats.find(c => c.id === 'packs') || {}).short))}</p></div>
  <div class="gift-stage" data-rv aria-hidden="true"><span class="rays"></span><div class="spin">${gbox ? cut(s, gbox, 'gift-cut', false, '') : ''}</div><span class="gshadow"></span></div></div>
  <div class="cof">${packs.map((p, i) => { const z = minZ(p); return `<article class="cf" data-rv data-tilt style="--d:${i}"><a class="cf-img" href="${href(s, p)}"><span class="glow" aria-hidden="true"></span>${cut(s, p, 'cf-cut', false, t(p.name))}${pct(z) ? `<span class="off" dir="ltr">−${pct(z)}%</span>` : ''}</a>
    <div class="cf-b"><p class="spec" dir="ltr"><b>${esc(p.spec || '')}</b></p><h3><a href="${href(s, p)}">${esc(t(p.name))}</a></h3><ul>${(p.contents || []).map(c => `<li>${esc(t(c))}</li>`).join('')}</ul>
    <div class="pc-f">${priceH(p, z)}${addB(p, z)}</div></div></article>`; }).join('')}</div>
</div></section>

${fairs(s, d)}

${crafts(s, d)}

<section class="story" id="story" data-sc><div class="wrap story-in">
  <div class="story-v" data-rv><div class="frame arch tall" data-tilt>${vid(s, d.story.video, 'fv')}<span class="frame-b" aria-hidden="true"></span></div><div class="frame arch small" data-tilt>${vid(s, 'r-DdbxbPsI8Ua', 'fv')}<span class="frame-b" aria-hidden="true"></span></div></div>
  <div class="story-t"><h2 class="split" data-rv>${words(d.story.title)}</h2><p class="lead big" data-rv>${esc(t(d.story.body))}</p></div>
</div></section>

<section class="faq" id="faq"><div class="wrap narrow"><h2 class="split" data-rv>${words(U.faq)}</h2>${d.faq.map((x, i) => `<details data-rv style="--d:${i}"><summary>${esc(t(x.q))}</summary><p>${esc(t(x.a))}</p></details>`).join('')}
<details class="refs"><summary>${esc(U.sources)} (${Object.keys(d.refs).length})</summary><ol dir="ltr">${Object.values(d.refs).map(r => `<li><a href="${esc(r.url)}" target="_blank" rel="noopener nofollow">${esc(r.t)}</a></li>`).join('')}</ol></details></div></section>`;
}

function product(s, p) {
  setL(s);
  const d = s.d, base = `/wakala/s/${s.slug}`, c = d.cats.find(x => x.id === p.cat) || {};
  const inc = (p.includes || []).map(id => d.products.find(x => x.id === id)).filter(Boolean);
  const others = d.products.filter(x => x.id !== p.id);
  const rel = [...others.filter(x => x.cat === p.cat), ...others.filter(x => x.cat !== p.cat)];
  const gal = (p.gal && p.gal.length ? p.gal : [p.img]).filter(k => pic(s, k));
  const hasCut = !!cutU(s, p);
  const z0 = p.sizes[0];
  const frames = [hasCut ? `<figure class="gal-f stagef on" data-i="0"><span class="pool" aria-hidden="true"><i></i><i></i></span><span class="float">${cut(s, p, 'big-cut', true)}</span></figure>` : '']
    .concat(gal.map((k, i) => `<figure class="gal-f${!hasCut && !i ? ' on' : ''}" data-i="${i + (hasCut ? 1 : 0)}">${img(s, k, '', 'im', !hasCut && !i)}</figure>`)).filter(Boolean);
  const thumbs = [hasCut ? cut(s, p, 'th-cut', false, '') : ''].concat(gal.map(k => img(s, k, '', 'im'))).filter(Boolean);
  const del = t(d.delivery.text).replace(/[،,] ?(والدفع عند الاستلام|paiement à la livraison)\.?$/, '');
  const inBox = d.products.filter(x => (x.includes || []).includes(p.id));
  return `<section class="pd"><div class="wrap">
<nav class="crumbs" aria-label="${esc(U.crumbs)}"><a href="${base}${lq()}#shop">${esc(U.shop)}</a><span aria-hidden="true">/</span><a href="${base}?c=${esc(p.cat)}${lqa()}#shop">${esc(t(c.name))}</a></nav>
<div class="pd-in">
  <div class="gal" data-gal>
    <div class="gal-main" data-tilt>${frames.join('')}</div>
    ${thumbs.length > 1 ? `<div class="gal-th" role="tablist" aria-label="${esc(U.pics)}">${thumbs.map((th, i) => `<button type="button" role="tab" data-g="${i}" aria-selected="${i ? 'false' : 'true'}" aria-label="${esc(U.pic)} ${i + 1}">${th}</button>`).join('')}</div>` : ''}
  </div>
  <div class="pd-b"><p class="spec" dir="ltr"><b>${esc(p.spec || '')}</b> ${esc(p.latin)}</p><h1 class="split in">${words(p.name)}</h1>${stars(p.rating)}<p class="lead rise">${esc(t(p.short))}</p>
  ${p.contents && p.contents.length ? `<ul class="contents rise">${p.contents.map(x => `<li>${hex('ci')}${esc(t(x))}</li>`).join('')}</ul>` : ''}
  <form class="buy rise" data-buy="${p.id}">
    ${p.sizes.length > 1 ? `<fieldset class="sizes"><legend>${esc(U.size)}</legend>${p.sizes.map((z, i) => `<label><input type="radio" name="size" value="${i}"${i ? '' : ' checked'}><span><em>${esc(t(z.l))}</em><b>${money(z.price)}</b>${z.old > z.price ? `<s>${z.old}</s><i class="save">${esc(U.save)} ${z.old - z.price} ${esc(U.cur)}</i>` : ''}</span></label>`).join('')}</fieldset>`
      : `<p class="price big">${money(z0.price)}${z0.old > z0.price ? `<s>${z0.old}</s> <span class="off" dir="ltr">−${pct(z0)}%</span>` : ''}</p><p class="mute size-l">${esc(t(z0.l))}${z0.old > z0.price ? ` · <i class="save">${esc(U.save)} ${z0.old - z0.price} ${esc(U.cur)}</i>` : ''}</p><input type="hidden" name="size" value="0">`}
    <div class="qty"><span>${esc(U.qty)}</span><button type="button" data-q="-1" aria-label="${esc(U.less)}">−</button><input name="qty" value="1" inputmode="numeric" aria-label="${esc(U.qty)}"><button type="button" data-q="1" aria-label="${esc(U.moreq)}">+</button></div>
    <div class="buy-btns"><button class="bt big mag" type="submit" data-now><span>${esc(U.now)}</span></button><button class="bt ghost" type="button" data-addform><span>${esc(U.add)}</span></button></div>
    <ul class="trust">
      <li><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7h18v10H3zM7 12h.01M12 12a2 2 0 1 0 0-.01M17 12h.01"/></svg>${esc(U.cod)}</li>
      <li><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7h11v9H3zM14 10h4l3 3v3h-7zM7 19a2 2 0 1 0 0-.01M17 19a2 2 0 1 0 0-.01"/></svg>${esc(del)}</li>
      <li><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3c4 4 6 7 6 10a6 6 0 0 1-12 0c0-3 2-6 6-10Z"/></svg>${esc(U.trust1)}</li>
    </ul>
  </form>
  ${inBox.length ? `<div class="also"><p class="also-h">${hex('ci')}${esc(U.inBox)}</p>${inBox.slice(0, 2).map(x => { const z = minZ(x); return `<a class="also-c" href="${href(s, x)}">${cut(s, x, 'also-cut', false, '')}<span><b>${esc(t(x.name))}</b>${priceH(x, z)}</span></a>`; }).join('')}</div>` : ''}
  </div>
</div></div></section>
${p.body ? `<section class="crave" data-sc><div class="wrap narrow"><p class="crave-t" data-rv>${esc(t(p.body))}</p></div></section>` : ''}
${p.angles && p.angles.length ? `<section class="angles-s"><div class="wrap"><h2 class="split" data-rv>${words(U.why === UI.ar.why ? 'لماذا تختاره' : (L === 'fr' ? 'Pourquoi le choisir' : U.why))}</h2><div class="angles">${p.angles.map((a, i) => `<article class="ang" data-rv data-tilt style="--d:${i}">${hex('ang-i')}<h3>${esc(t(a.t))}</h3>${a.d ? `<p>${esc(t(a.d))}</p>` : ''}</article>`).join('')}</div></div></section>` : ''}
<section class="pd-more"><div class="wrap pd-more-in">
  <div class="pd-main">
    ${inc.length ? `<h2 class="split" data-rv>${words(U.box)}</h2><ul class="inc">${inc.map((x, i) => `<li data-rv data-tilt style="--d:${i}"><a href="${href(s, x)}"><span class="glow" aria-hidden="true"></span>${cut(s, x, 'inc-cut', false, t(x.name))}<span>${esc(t(x.name))}</span></a></li>`).join('')}</ul>` : ''}
    ${p.science && p.science.length ? `<h2 class="split" data-rv>${words(U.science)}</h2>${evid(d, p.science)}` : ''}
    ${p.comp && p.comp.length ? `<h2 class="split" data-rv>${words(U.comp)}</h2><dl class="comp" data-rv>${p.comp.map(([k, v]) => `<div><dt>${esc(t(k))}</dt><dd>${esc(t(v))}</dd></div>`).join('')}</dl>` : ''}
    ${p.use && p.use.length ? `<h2 class="split" data-rv>${words(U.use)}</h2><ul class="use">${p.use.map((x, i) => `<li data-rv style="--d:${i}">${hex('ci')}<span>${esc(t(x))}</span></li>`).join('')}</ul>` : ''}
  </div>
  <aside class="pd-side">${p.video ? `<div class="frame arch sticky" data-tilt>${vid(s, p.video, 'fv')}<span class="frame-b" aria-hidden="true"></span></div>` : ''}</aside>
</div></section>
<section class="best related"><div class="wrap"><div class="sec-hd"><h2 class="split" data-rv>${words(U.more)}</h2></div></div>${flow(s, rel)}</section>`;
}

function merci(s, o, items) {
  setL(s);
  const base = `/wakala/s/${s.slug}`;
  return `<section class="merci"><div class="wrap narrow merci-in">
  <div class="seal" aria-hidden="true"><svg viewBox="0 0 100 100"><path class="seal-s" d="${HEX}"/><path class="seal-c" d="M32 52l12 12 26-28"/></svg></div>
  <h1 class="split in">${words(U.thanks)}</h1><p class="lead">${esc(U.thanksSub)}</p><p class="mute">${esc(U.num)} ${o.id}</p>
  <ul class="ol">${items.map(i => `<li><span>${esc(i.name)} · ${esc(i.size)} × ${i.qty}</span><b>${money(i.price * i.qty)}</b></li>`).join('')}</ul>
  <div class="totals"><div><span>${esc(U.sub)}</span><b>${money(o.subtotal)}</b></div><div><span>${esc(U.ship)}</span><b>${o.delivery ? money(o.delivery) : (s.d.delivery.fee == null ? esc(t(s.d.delivery.fee_note)) : esc(U.free))}</b></div><div class="t"><span>${esc(U.total)}</span><b>${money(o.total)}</b></div></div>
  <p class="mute">${esc(U.cod)}</p><p><a class="bt ghost mag" href="${base}${lq()}"><span>${esc(U.back)}</span></a></p></div></section>`;
}

module.exports = { shell, home, product, merci };
