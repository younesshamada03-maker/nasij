'use strict';
// سيت كراء الطوموبيلات (أول واحد: Faouzi Cars). theme 'c1'، 3 لغات (s.L).
// الواجهة: شوروم 3D ليلي (public/wakala/cars3d.js) فيه الطوموبيلات ديال الكليان بلا خلفية، كتبدلها بالسحب.
// الحجز فالفوق: المطار ولا المدينة، النهار والساعة، والتقدير ديال الثمن، والطلب كيتسجل فـ wakala_orders (kind 'booking').
// الأثمنة والأجوبة اللي فيها temp مؤقتة، والتصاور x-* مؤقتة (عليها «صورة مؤقتة») حتى يصورو الكليان ديالهم.
const V2 = require('./store-v2');
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const LANGS = { ar: { dir: 'rtl', s: 'ع' }, fr: { dir: 'ltr', s: 'FR' }, en: { dir: 'ltr', s: 'EN' } };
const mu = (s, f) => V2.mediaUrl({ slug: s.d.media_slug || s.slug }, f);
const tr = (s, x) => (x && typeof x === 'object' && !Array.isArray(x) ? (x[s.L] != null ? x[s.L] : x.ar) : x);
const U = (s, k) => tr(s, s.d.ui[k]);
const nl = t => esc(t).replace(/\n/g, '<br>');
const isTmp = k => /^x-/.test(String(k || ''));
const q = s => (s.L === 'ar' ? '' : '?l=' + s.L);
const base = s => `/wakala/s/${s.slug}`;
const money = (s, n) => `${Number(n).toLocaleString(s.L === 'en' ? 'en-US' : 'fr-MA')} ${U(s, 'cur')}`;

function img(s, key, alt, cls, eager) {
  if (!key) return `<span class="${cls || ''} ph" role="img" aria-label="${esc(alt)}"></span>`;
  const u = mu(s, key + (/^(cut|cw)-/.test(key) ? '.webp' : '.jpg'));
  return u ? `<img class="${cls || ''}" src="${u}" alt="${esc(alt)}"${eager ? ' fetchpriority="high"' : ' loading="lazy"'} decoding="async" draggable="false">`
    : `<span class="${cls || ''} ph" role="img" aria-label="${esc(alt)}"></span>`;
}
const tmp = (s, key) => (isTmp(key) ? `<em class="tmp">${esc(U(s, 'ph'))}</em>` : '');
function vid(s, key, cls) {
  const v = mu(s, key + '.mp4'), p = mu(s, key + '.jpg'), w = mu(s, key + '.webm');
  if (!v) return p ? `<img class="${cls}" src="${p}" alt="" loading="lazy">` : `<span class="${cls} ph"></span>`;
  return `<video class="${cls}" data-src="${v}"${w ? ` data-webm="${w}"` : ''}${p ? ` poster="${p}"` : ''} muted loop playsinline preload="none" aria-hidden="true"></video>`;
}
// صورة القسم: من الإنستغرام ديال الكليان إلا كانت فـ secimg، وإلا المؤقتة x-*
const SI = (s, k) => (s.d.secimg && s.d.secimg[k]) || k;
const media = (s, k, cls) => (/^r-/.test(k) ? vid(s, k, cls) : img(s, k, '', cls));
const carImg = c => c.img || (c.photos && c.photos[0]) || '';
const views = (s, n) => n >= 1e6 ? (n / 1e6).toLocaleString(s.L === 'en' ? 'en-US' : 'fr-MA', { maximumFractionDigits: 1 }) + (s.L === 'ar' ? ' مليون' : 'M') : n >= 1e3 ? Math.round(n / 1e3) + (s.L === 'ar' ? ' ألف' : 'k') : String(n);

const IC = {
  wa: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.1l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8s-.4-.1-.6.1-.7.8-.8 1-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.2-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.8 11.9 11.9 0 0 0 4.6 4c1.7.7 2.4.8 3.2.7a2.8 2.8 0 0 0 1.8-1.3 2.3 2.3 0 0 0 .2-1.3c-.1-.1-.3-.2-.5-.3Z" fill="currentColor"/></svg>',
  call: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.2 11.4 11.4 0 0 0 3.6.6 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1 11.4 11.4 0 0 0 .6 3.6 1 1 0 0 1-.3 1Z" fill="currentColor"/></svg>',
  plane: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5Z" fill="currentColor"/></svg>',
  clock: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 7v5l3 2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  star: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.5 6.7 19.4l1.2-6L3.4 9.3l6-.7Z" fill="currentColor"/></svg>',
  chat: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h16v12H8l-4 4Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>',
  ig: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="17.5" cy="6.5" r="1.2" fill="currentColor"/></svg>',
  arrow: '<svg class="arw" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14m-6-6 6 6-6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
};
const TRUST_IC = [IC.clock, IC.plane, IC.star, IC.chat];

function waLink(s, text) { const n = s.d.brand.whatsapp; return n ? `https://wa.me/${n}${text ? '?text=' + encodeURIComponent(text) : ''}` : ''; }

function shell(s, title, body, o) {
  o = o || {};
  const d = s.d, b = d.brand, L = s.L, dir = LANGS[L].dir, nav = U(s, 'nav'), self = o.self || base(s), logo = mu(s, 'logo.jpg');
  const langs = d.langs.map(x => `<a href="${self}${x === 'ar' ? '' : '?l=' + x}" hreflang="${x}" lang="${x}"${x === L ? ' aria-current="true"' : ''}>${LANGS[x].s}</a>`).join('');
  const ids = ['fleet', 'airports', 'how', 'mre', 'faq'];
  const cfg = { L, slug: s.slug, cars: d.cars.map(c => ({ id: c.id, name: c.name, price: c.price })), wa: b.whatsapp, ui: { days: U(s, 'days'), cur: U(s, 'cur'), err: U(s, 'err'), need: U(s, 'need'), dates: U(s, 'dates') } };
  return `<!doctype html><html lang="${L}" dir="${dir}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${esc(title)}</title><meta name="robots" content="noindex,nofollow"><meta name="theme-color" content="#06070a">
<meta name="description" content="${esc(U(s, 'desc'))}">${logo ? `<link rel="icon" href="${logo}">` : ''}
<link rel="preload" href="/static/wakala/fonts/Alexandria-${L === 'ar' ? 'arabic' : 'latin'}.woff2" as="font" type="font/woff2" crossorigin><link rel="stylesheet" href="/static/wakala/fonts/alexandria.css?v=1">
<link rel="stylesheet" href="/static/wakala/cars1.css?v=8">${pixelHead(d)}</head>
<body class="c1 ${dir}">
<a class="skip" href="#main">${esc(nav[0])}</a>
<header class="hd" id="hd"><div class="wrap hd-in">
  <a class="logo" href="${base(s)}${q(s)}" aria-label="${esc(b.name)}">${logo ? `<img class="lgi" src="${logo}" alt="" width="40" height="40">` : '<span class="mk">F</span>'}<span class="wm">FAOUZI<b>CAR</b></span></a>
  <nav class="nav" aria-label="menu">${nav.map((n, i) => `<a href="${base(s)}${q(s)}#${ids[i]}">${esc(n)}</a>`).join('')}</nav>
  <div class="hd-r"><div class="lg">${langs}</div>
  <a class="btn sm ghost" href="tel:${esc(b.phone)}" aria-label="${esc(U(s, 'call'))}">${IC.call}<span>${esc(U(s, 'call'))}</span></a>
  <a class="btn sm" href="${o.bookHref || base(s) + q(s) + '#book'}" data-book>${esc(U(s, 'book'))}</a></div>
</div></header>
<main id="main">${body}</main>
<footer class="ft"><div class="wrap ft-in">
  <div><a class="logo" href="${base(s)}${q(s)}">${logo ? `<img class="lgi" src="${logo}" alt="" width="40" height="40">` : '<span class="mk">F</span>'}<span class="wm">FAOUZI<b>CAR</b></span></a><p>${esc(U(s, 'desc'))}</p></div>
  <div><b>${esc(U(s, 'call'))}</b><p><a href="tel:${esc(b.phone)}" dir="ltr">${esc(b.phone)}</a></p><p><a href="tel:${esc(b.phone2)}" dir="ltr">${esc(b.phone2)}</a></p></div>
  <div><b>${esc(U(s, 'follow'))}</b><p><a href="https://www.instagram.com/${encodeURIComponent(b.instagram)}/" target="_blank" rel="noopener">${IC.ig} @${esc(b.instagram)}</a></p><p><a href="${esc(b.facebook)}" target="_blank" rel="noopener">Facebook</a></p></div>
</div><p class="wrap ft-c">${esc(U(s, 'rights'))}</p>${s.d.credits ? `<p class="wrap ft-cr">${esc(tr(s, s.d.credits))}</p>` : ''}</footer>
${waLink(s) ? `<a class="fab" href="${waLink(s)}" target="_blank" rel="noopener" aria-label="WhatsApp">${IC.wa}</a>` : ''}
<script>window.FC=${JSON.stringify(cfg).replace(/</g, '\\u003c')}</script>
${o.stage ? '<script src="/static/wakala/cars3d.js?v=10" defer></script>' : ''}<script src="/static/wakala/cars1.js?v=6" defer></script>
${o.extra || ''}</body></html>`;
}

// ═════ فورم الحجز (كتستعمل فالواجهة وفصفحة الطوموبيل) ═════
function placeOpts(s, sel) {
  const d = s.d, ap = d.airports.map(a => `<option value="ap:${a.code}"${sel === 'ap:' + a.code ? ' selected' : ''}>${esc(U(s, 'airport'))} ${esc(tr(s, a.n))} (${a.code})</option>`).join('');
  return `${ap}<option value="city">${esc(U(s, 'place_city'))}</option><option value="agency">${esc(U(s, 'place_agency'))} · ${esc(tr(s, d.brand.city))}</option>`;
}
function bookForm(s, carId) {
  const d = s.d, slots = d.slots.map(t => `<option${t === '10:00' ? ' selected' : ''}>${t}</option>`).join('');
  const carSel = d.cars.map(c => `<option value="${c.id}"${c.id === carId ? ' selected' : ''}>${esc(c.name)} · ${money(s, c.price)} ${esc(U(s, 'per_day'))}</option>`).join('');
  return `<form class="bk" id="book" data-bk novalidate>
  <div class="bk-h"><b>${esc(U(s, 'bk_h'))}</b><span class="tmpchip">${esc(U(s, 'tmp_price'))}</span></div>
  <div class="bk-s bk-1">
    <label class="f f-car"><span>${esc(U(s, 'car'))}</span><select name="car">${carSel}</select></label>
    <label class="f"><span>${esc(U(s, 'pick'))}</span><select name="pick">${placeOpts(s, 'ap:' + (d.brand.home || 'RBA'))}</select></label>
    <label class="f"><span>${esc(U(s, 'drop'))}</span><select name="drop"><option value="same">${esc(U(s, 'same'))}</option>${placeOpts(s, '')}</select></label>
    <div class="f f-dt"><span>${esc(U(s, 'p_from'))}</span><div><input type="date" name="d1" required><select name="t1">${slots}</select></div></div>
    <div class="f f-dt"><span>${esc(U(s, 'p_to'))}</span><div><input type="date" name="d2" required><select name="t2">${slots}</select></div></div>
    <div class="est" aria-live="polite"><span>${esc(U(s, 'est'))}</span><b data-est>—</b><small>${esc(U(s, 'deliv'))}</small></div>
    <button class="btn lg" type="button" data-next>${esc(U(s, 'next'))} ${IC.arrow}</button>
  </div>
  <div class="bk-s bk-2" hidden>
    <label class="f"><span>${esc(U(s, 'name'))}</span><input name="name" autocomplete="name" maxlength="80" required></label>
    <label class="f"><span>${esc(U(s, 'phone'))}</span><input name="phone" type="tel" inputmode="tel" autocomplete="tel" maxlength="20" dir="ltr" required></label>
    <label class="f"><span>${esc(U(s, 'flight'))}</span><input name="flight" maxlength="20" dir="ltr"></label>
    <label class="f" data-addr hidden><span>${esc(U(s, 'addr'))}</span><input name="addr" maxlength="200"></label>
    <label class="f f-wide"><span>${esc(U(s, 'note'))}</span><input name="note" maxlength="300"></label>
    <input class="hp" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">
    <p class="bk-sum" data-sum></p>
    <p class="bk-np">${esc(U(s, 'nopay'))}</p>
    <div class="bk-act"><button class="btn ghost" type="button" data-prev>${esc(U(s, 'back'))}</button><button class="btn lg" type="submit">${esc(U(s, 'send'))}</button></div>
    <p class="bk-err" data-err role="alert"></p>
  </div>
</form>`;
}

function carCard(s, c) {
  const cat = s.d.cats.find(x => x.id === c.cat);
  const visual = c.img ? `<div class="cc-st"><i class="cc-ring"></i>${img(s, c.img, c.name, 'cc-cut')}</div>` : `<div class="cc-ph">${img(s, carImg(c), c.name, 'cc-photo')}</div>`;
  return `<article class="cc" data-cat="${esc(c.cat)}" data-tilt>
  ${visual}
  <div class="cc-b"><span class="cc-cat">${esc(tr(s, cat && cat.n))}</span><h3>${esc(c.name)}</h3><p class="cc-trim">${esc(c.trim)}</p>
  <ul class="chips">${c.specs.slice(0, 3).map(x => `<li>${esc(tr(s, x))}</li>`).join('')}</ul>
  <div class="cc-f"><div class="pr"><small>${esc(U(s, 'from'))}</small><b>${money(s, c.price)}</b><small>${esc(U(s, 'per_day'))}</small><em class="tmpchip">${esc(U(s, 'tmp_price'))}</em></div>
  <div class="cc-a"><a class="btn sm ghost" href="${base(s)}/c/${c.id}${q(s)}">${esc(U(s, 'details'))}</a><a class="btn sm" href="#book" data-pick="${c.id}">${esc(U(s, 'book'))}</a></div></div></div>
</article>`;
}

function mapSvg(s) {
  const A = s.d.airports, lo = [-10.2, -1.2], la = [29.9, 36.1], W = 520, H = 400;
  const X = v => ((v - lo[0]) / (lo[1] - lo[0])) * W, Y = v => H - ((v - la[0]) / (la[1] - la[0])) * H;
  const home = A.find(a => a.home) || A[0], hx = X(home.lon), hy = Y(home.lat);
  const arcs = A.filter(a => a !== home).map((a, i) => { const x = X(a.lon), y = Y(a.lat), mx = (hx + x) / 2, my = Math.min(hy, y) - 40 - Math.abs(x - hx) * .12; return `<path class="arc" style="--i:${i}" d="M${hx.toFixed(1)} ${hy.toFixed(1)} Q${mx.toFixed(1)} ${my.toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)}"/>`; }).join('');
  const dots = A.map(a => { const x = X(a.lon), y = Y(a.lat); return `<g class="ap${a.home ? ' home' : ''}" transform="translate(${x.toFixed(1)} ${y.toFixed(1)})"><circle r="${a.home ? 7 : 4.5}"/><circle class="pulse" r="${a.home ? 7 : 4.5}"/><text x="9" y="4">${a.code}</text></g>`; }).join('');
  return `<svg class="map" viewBox="-20 -20 ${W + 60} ${H + 40}" role="img" aria-label="${esc(A.map(a => tr(s, a.n)).join(', '))}"><defs><pattern id="gd" width="20" height="20" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r="1"/></pattern></defs><rect class="grid" x="-20" y="-20" width="${W + 60}" height="${H + 40}" fill="url(#gd)"/>${arcs}${dots}</svg>`;
}

function home(s) {
  const d = s.d, b = d.brand, hero = d.cars.filter(c => c.img || c.stage), steps = U(s, 'steps').map(x => tr(s, x)), why = U(s, 'why').map(x => tr(s, x));
  // الزاوية الأولى = الطوموبيل ديال الكليان (إلا كانت)، والزوايا الأخرين ديال نفس الموديل مؤقتين (cw-*)
  const keysOf = c => [c.img || c.stage].concat(c.views || []).filter(k => mu(s, k + '.webp'));
  const stageCars = hero.map(c => { const ks = keysOf(c); return { id: c.id, img: mu(s, ks[0] + '.webp'), frames: ks.map(k => mu(s, k + '.webp')), tmp: ks.map(k => /^cw-o-/.test(k)), h: c.h, name: c.name }; });
  const info = hero.map((c, i) => `<div class="hi-c${i ? '' : ' on'}" data-hi="${i}"><span class="hi-trim">${esc(c.trim)}</span><h2>${esc(c.name)}</h2>
    <ul class="chips">${c.specs.map(x => `<li>${esc(tr(s, x))}</li>`).join('')}</ul>
    <div class="pr"><small>${esc(U(s, 'from'))}</small><b>${money(s, c.price)}</b><small>${esc(U(s, 'per_day'))}</small><em class="tmpchip">${esc(U(s, 'tmp_price'))}</em></div>
    <a class="btn" href="#book" data-pick="${c.id}">${esc(U(s, 'book_this'))}</a></div>`).join('');
  const dock = hero.map((c, i) => `<button type="button" class="dk${i ? '' : ' on'}" data-go="${i}" aria-label="${esc(c.name)}">${img(s, c.img || c.stage, c.name, 'dk-i', i < 2)}<span>${esc(c.name.split(' ').slice(-1)[0])}</span></button>`).join('');
  const trust = U(s, 'trust').map((t, i) => `<li>${TRUST_IC[i]}<span>${esc(tr(s, t))}</span></li>`).join('');
  return `
<section class="hero" aria-label="${esc(U(s, 'kicker'))}">
  <div class="stage" data-stage='${esc(JSON.stringify(stageCars))}'><canvas aria-hidden="true"></canvas><div class="stage-fb">${img(s, hero[0].img || hero[0].stage, hero[0].name, 'fb-i', true)}</div><em class="tmp st-tmp">${esc(U(s, 'ph'))}</em></div>
  <div class="wrap hero-in">
    <div class="hero-t"><p class="kick"><i></i>${esc(U(s, 'kicker'))}</p><h1>${nl(U(s, 'h1'))}</h1><p class="sub">${esc(U(s, 'sub'))}</p>
      <div class="hero-a"><a class="btn lg" href="#book">${esc(U(s, 'book'))}</a><a class="btn lg ghost" href="#fleet">${esc(U(s, 'see_fleet'))}</a></div></div>
    <div class="hero-i">${info}</div>
  </div>
  <div class="wrap dock-w"><div class="dock" role="tablist">${dock}</div><p class="drag">${esc(U(s, 'drag'))}</p></div>
</section>
<section class="bk-w"><div class="wrap">${bookForm(s, hero[0].id)}</div></section>
<section class="trust"><ul class="wrap">${trust}</ul></section>

<section class="sec fleet" id="fleet"><div class="wrap">
  <div class="sh rv"><h2>${esc(U(s, 'fl_h'))}</h2><p>${esc(U(s, 'fl_p'))}</p></div>
  <div class="tabs" role="tablist">${d.cats.map((c, i) => `<button type="button" role="tab" data-cat="${c.id}"${i ? '' : ' aria-selected="true"'}>${esc(tr(s, c.n))}</button>`).join('')}</div>
  <div class="grid">${d.cars.map(c => carCard(s, c)).join('')}</div>
</div></section>

<section class="sec how" id="how"><div class="wrap how-in">
  <div class="how-v rv"><figure>${media(s, SI(s, 'x-arrive'), 'how-i')}${tmp(s, SI(s, 'x-arrive'))}</figure></div>
  <div><h2 class="rv">${nl(U(s, 'st_h'))}</h2><ol class="steps">${steps.map((x, i) => `<li class="rv" style="--d:${i}"><span class="n">0${i + 1}</span><div><b>${esc(x[0])}</b><p>${esc(x[1])}</p></div></li>`).join('')}</ol></div>
</div></section>

<section class="sec airports" id="airports"><div class="wrap ap-in">
  <div class="rv"><h2>${nl(U(s, 'ap_h'))}</h2><p>${esc(U(s, 'ap_p'))}</p>
    <ul class="ap-l">${d.airports.map(a => `<li${a.home ? ' class="home"' : ''}><b>${a.code}</b><span>${esc(tr(s, a.n))}</span>${a.home ? `<em>${esc(U(s, 'home'))}</em>` : ''}</li>`).join('')}</ul></div>
  <div class="ap-v rv">${mapSvg(s)}<figure class="ap-ph">${media(s, SI(s, 'x-overhead'), 'ap-i')}${tmp(s, SI(s, 'x-overhead'))}</figure></div>
</div></section>

<section class="sec mre" id="mre"><div class="wrap mre-in">
  <figure class="mre-v rv">${media(s, SI(s, 'x-hotel'), 'mre-i')}${tmp(s, SI(s, 'x-hotel'))}</figure>
  <div class="rv"><p class="kick"><i></i>${esc(U(s, 'mre_k'))}</p><h2>${nl(U(s, 'mre_h'))}</h2><p>${esc(U(s, 'mre_p'))}</p>
    <ul class="ticks">${U(s, 'mre_l').map(x => `<li>${esc(tr(s, x))}</li>`).join('')}</ul>
    ${waLink(s) ? `<a class="btn lg wa" href="${waLink(s, s.d.brand.name)}" target="_blank" rel="noopener">${IC.wa}${esc(U(s, 'wa'))}</a>` : ''}</div>
</div></section>

<section class="sec sx"><div class="wrap sx-in">
  <div class="rv"><p class="kick"><i></i>${esc(U(s, 'sx_k'))}</p><h2>${nl(U(s, 'sx_h'))}</h2><p>${esc(U(s, 'sx_p'))}</p><a class="btn lg" href="#book" data-pick="staria">${esc(U(s, 'book_this'))}</a></div>
  <div class="sx-v rv"><div class="sx-st"><i class="cc-ring"></i>${img(s, 'cut-staria2', 'Hyundai Staria', 'sx-cut')}</div>
    <div class="sx-g">${['p-DVWLRo2DHs6-C3', 'p-DVWLRo2DHs6-C4', 'p-DVWLRo2DHs6-C2'].map(k => img(s, k, 'Hyundai Staria', 'sx-p')).join('')}</div></div>
</div></section>

<section class="sec reels"><div class="wrap"><div class="sh rv"><h2>${esc(U(s, 'rl_h'))}</h2><p>${esc(U(s, 'rl_p'))}</p></div></div>
  <div class="rl" data-rl>${d.reels.map(r => `<a class="rl-c" href="https://www.instagram.com/reel/${encodeURIComponent(r.code)}/" target="_blank" rel="noopener">${vid(s, 'r-' + r.code, 'rl-v')}<span class="rl-n">▶ ${views(s, r.plays)} ${esc(U(s, 'views'))}</span></a>`).join('')}</div>
  <div class="wrap rl-f"><a class="btn ghost" href="https://www.instagram.com/${encodeURIComponent(b.instagram)}/" target="_blank" rel="noopener">${IC.ig}${esc(U(s, 'follow'))}</a></div>
</section>

<section class="sec why"><div class="wrap why-in">
  <div><h2 class="rv">${esc(U(s, 'why_h'))}</h2><div class="why-g">${why.map((x, i) => `<div class="why-c rv" style="--d:${i}"><span class="n">0${i + 1}</span><b>${esc(x[0])}</b><p>${esc(x[1])}</p></div>`).join('')}</div></div>
  <figure class="why-v rv">${media(s, SI(s, 'x-clean'), 'why-i')}${tmp(s, SI(s, 'x-clean'))}</figure>
</div></section>

<section class="sec faq" id="faq"><div class="wrap faq-in"><h2 class="rv">${esc(U(s, 'fq_h'))}</h2>
  <div class="fq">${d.faq.map(f => `<details class="rv"><summary>${esc(tr(s, f.q))}</summary><p>${esc(tr(s, f.a))}${f.temp ? `<em class="tmpchip">${esc(U(s, 'tmp_info'))}</em>` : ''}</p></details>`).join('')}</div>
</div></section>

<section class="cta"><div class="wrap cta-in rv"><h2>${nl(U(s, 'cta_h'))}</h2><p>${esc(U(s, 'cta_p'))}</p>
  <div class="hero-a"><a class="btn lg" href="#book">${esc(U(s, 'book'))}</a><a class="btn lg ghost" href="tel:${esc(b.phone)}">${IC.call}<span dir="ltr">${esc(b.phone)}</span></a></div></div></section>`;
}

function carPage(s, c) {
  const d = s.d, cat = d.cats.find(x => x.id === c.cat);
  const gal = (c.video ? [vid(s, c.video, 'cp-m')] : []).concat((c.photos || []).filter(k => k !== c.video).map(k => img(s, k, c.name, 'cp-m')));
  const others = d.cars.filter(x => x.id !== c.id);
  return `<section class="cp"><div class="wrap cp-in">
  <div class="cp-g">${c.img ? `<div class="cp-st"><i class="cc-ring"></i>${img(s, c.img, c.name, 'cp-cut', true)}</div>` : ''}<div class="cp-th">${gal.map(g => `<div class="cp-t">${g}</div>`).join('')}</div></div>
  <div class="cp-t1"><a class="crumb" href="${base(s)}${q(s)}#fleet">← ${esc(U(s, 'fl_h'))}</a><span class="cc-cat">${esc(tr(s, cat && cat.n))}</span><h1>${esc(c.name)}</h1><p class="cc-trim">${esc(c.trim)}</p>
    <p class="cp-l">${esc(tr(s, c.line))}</p>
    <ul class="chips">${c.specs.map(x => `<li>${esc(tr(s, x))}</li>`).join('')}</ul>
    <p class="cp-for"><b>${esc(U(s, 'ideal'))}:</b> ${esc(tr(s, c.for))}</p>
    <div class="pr big"><small>${esc(U(s, 'from'))}</small><b>${money(s, c.price)}</b><small>${esc(U(s, 'per_day'))}</small><em class="tmpchip">${esc(U(s, 'tmp_price'))}</em></div>
    <p class="cp-w">${esc(U(s, 'week'))}</p>
  </div>
</div></section>
<section class="bk-w cpb"><div class="wrap">${bookForm(s, c.id)}</div></section>
<section class="sec"><div class="wrap"><div class="sh"><h2>${esc(U(s, 'others'))}</h2></div><div class="grid">${others.map(x => carCard(s, x)).join('')}</div></div></section>`;
}

function merci(s, o, items) {
  const it = items[0] || {}, c = s.d.cars.find(x => x.id === it.pid) || {};
  const text = `${s.d.brand.name} · ${U(s, 'num')} ${o.id}\n${it.name || ''} · ${it.size || ''}\n${o.note || ''}\n${o.name} · ${o.phone}`;
  const total = Number(o.total) || 0;
  const px = s.d.pixels || {};
  const ev = `<script>(function(){var k='fc-px-${esc(o.token)}';if(localStorage.getItem(k))return;localStorage.setItem(k,1);var v={value:${total},currency:'MAD',content_ids:['${esc(it.pid || '')}'],content_type:'product'};${px.meta ? "if(window.fbq)fbq('track','Purchase',v);" : ''}${px.tiktok ? "if(window.ttq)ttq.track('CompletePayment',v);" : ''}})()</script>`;
  return `<section class="mc"><div class="wrap mc-in">
  ${c.img ? `<div class="mc-st"><i class="cc-ring"></i>${img(s, c.img, c.name, 'mc-cut', true)}</div>` : ''}
  <h1>${esc(U(s, 'thanks'))}</h1><p class="mc-n">${esc(U(s, 'num'))} #${o.id}</p>
  <div class="mc-s"><b>${esc(it.name || '')}</b><span>${esc(it.size || '')}</span><span>${esc(o.note || '')}</span>${total ? `<span>${esc(U(s, 'est'))}: ${money(s, total)} <em class="tmpchip">${esc(U(s, 'tmp_price'))}</em></span>` : ''}</div>
  <p>${esc(U(s, 'thanks_p'))}</p>
  <div class="hero-a">${waLink(s) ? `<a class="btn lg wa" href="${waLink(s, text)}" target="_blank" rel="noopener">${IC.wa}${esc(U(s, 'send_wa'))}</a>` : ''}<a class="btn lg ghost" href="${base(s)}${q(s)}">${esc(U(s, 'back_home'))}</a></div>
</div></section>${ev}`;
}

function pixelHead(d) {
  const px = d.pixels || {};
  let o = '';
  if (/^\d{6,20}$/.test(px.meta || '')) o += `<script>!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init','${px.meta}');fbq('track','PageView');</script>`;
  if (/^[A-Z0-9]{10,30}$/.test(px.tiktok || '')) o += `<script>!function(w,d,t){w.TiktokAnalyticsObject=t;var ttq=w[t]=w[t]||[];ttq.methods=["page","track","identify","instances","debug","on","off","once","ready","alias","group","enableCookie","disableCookie"];ttq.setAndDefer=function(t,e){t[e]=function(){t.push([e].concat(Array.prototype.slice.call(arguments,0)))}};for(var i=0;i<ttq.methods.length;i++)ttq.setAndDefer(ttq,ttq.methods[i]);ttq.load=function(e){var i="https://analytics.tiktok.com/i18n/pixel/events.js";ttq._i=ttq._i||{};ttq._i[e]=[];ttq._i[e]._u=i;var o=d.createElement("script");o.type="text/javascript";o.async=!0;o.src=i+"?sdkid="+e+"&lib="+t;var a=d.getElementsByTagName("script")[0];a.parentNode.insertBefore(o,a)};ttq.load('${px.tiktok}');ttq.page()}(window,document,'ttq');</script>`;
  return o;
}

module.exports = { shell, home, carPage, merci, pixelHead, U, tr, money };
