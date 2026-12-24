'use strict';
// الصالون، النسخة 1 (Glams by Meryama، فاس): «مرآة الجمال».
// المراية على شكل قلب (العلامة ديال الصالون فتصاور الرموش) كتولي مراية 3D فالهيرو وداخلها كيدور أقوى ريل ديالهم.
// أبواب على شكل قوس للخدمات بالريلز ديالهم، مختبر الأظافر (الستايل ← تصاور حقيقية من خدمتهم ← الحجز)،
// شريط الأعمال كيدوز بلا توقف، قسم العرايس، كارطة الوفاء 3D، والحجز فـ 3 خطوات.
// كل تصويرة ديال «الأعمال» هي من الإنستغرام ديال الصالون. تصاور الأجواء (a-*) من Unsplash (رخصة حرة) ومكتوب عليها فالفوتر.
const V2 = require('./store-v2');
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const mu = (s, f) => V2.mediaUrl(s, f);
const jpg = (s, key) => mu(s, key + '.jpg');
function img(s, key, alt, cls, eager) {
  const u = jpg(s, key);
  return u ? `<img class="${cls || ''}" src="${u}" alt="${esc(alt)}"${eager ? ' fetchpriority="high"' : ' loading="lazy"'} decoding="async" draggable="false">` : `<span class="${cls || ''} ph" role="img" aria-label="${esc(alt)}"></span>`;
}
function vid(s, key, cls, eager, max) {
  const v = mu(s, key + '.mp4'), p = jpg(s, key), w = mu(s, key + '.webm');
  if (!v) return p ? `<img class="${cls}" src="${p}" alt="" loading="lazy">` : `<span class="${cls} ph"></span>`;
  return `<video class="${cls}" data-src="${v}"${w ? ` data-webm="${w}"` : ''}${p ? ` poster="${p}"` : ''} muted loop playsinline preload="none"${eager ? ' data-eager' : ''}${max ? ` data-max="${max}"` : ''} aria-hidden="true"></video>`;
}
const words = t => String(t).split(/\s+/).map((w, i) => `<span class="w"><span style="--d:${i}">${esc(w)}</span></span>`).join(' ');
const HEART = 'M50 88C22 70 2 52 2 28 2 12 14 2 28 2c10 0 17 5 22 13C55 7 62 2 72 2c14 0 26 10 26 26 0 24-20 42-48 60Z';
const heart = cls => `<svg class="${cls}" viewBox="0 0 100 90" aria-hidden="true"><path d="${HEART}"/></svg>`;

function slots(d) {
  const [oh, om] = (d.brand.hours.open || '10:30').split(':').map(Number), [ch, cm] = (d.brand.hours.close || '20:00').split(':').map(Number);
  const out = []; for (let m = oh * 60 + om; m <= ch * 60 + cm - 60; m += 30) out.push(String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'));
  return out;
}
function findService(d, id) {
  for (const c of d.cats) for (const x of c.items) if (x.id === id) return { ...x, cat: c.name };
  return null;
}

function shell(s, title, body, js) {
  const d = s.d, b = d.brand, base = `/wakala/s/${s.slug}`;
  const ig = b.instagram ? `https://www.instagram.com/${encodeURIComponent(b.instagram)}/` : '';
  const px = d.pixels || {};
  let pxh = '';
  if (/^\d{6,20}$/.test(px.meta || '')) pxh += `<script>!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init','${px.meta}');fbq('track','PageView');</script>`;
  if (/^[A-Z0-9]{10,30}$/.test(px.tiktok || '')) pxh += `<script>!function(w,d,t){w.TiktokAnalyticsObject=t;var ttq=w[t]=w[t]||[];ttq.methods=["page","track","identify","instances","debug","on","off","once","ready","alias","group","enableCookie","disableCookie"];ttq.setAndDefer=function(t,e){t[e]=function(){t.push([e].concat(Array.prototype.slice.call(arguments,0)))}};for(var i=0;i<ttq.methods.length;i++)ttq.setAndDefer(ttq,ttq.methods[i]);ttq.load=function(e){var i="https://analytics.tiktok.com/i18n/pixel/events.js";ttq._i=ttq._i||{};ttq._i[e]=[];ttq._i[e]._u=i;var o=d.createElement("script");o.type="text/javascript";o.async=!0;o.src=i+"?sdkid="+e+"&lib="+t;var a=d.getElementsByTagName("script")[0];a.parentNode.insertBefore(o,a)};ttq.load('${px.tiktok}');ttq.page()}(window,document,'ttq');</script>`;
  const logo = jpg(s, 'logo');
  return `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${esc(title)}</title><meta name="robots" content="noindex"><meta name="theme-color" content="#1a0d19"><meta name="color-scheme" content="dark">
<meta name="description" content="${esc(d.hero.sub)}"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(d.hero.sub)}">${logo ? `<meta property="og:image" content="${logo}"><link rel="icon" href="${logo}">` : ''}
<link rel="preload" href="/static/wakala/fonts/Amiri-700-arabic.woff2" as="font" type="font/woff2" crossorigin><link rel="stylesheet" href="/static/wakala/fonts/amiri.css?v=1"><link rel="stylesheet" href="/static/wakala/fonts/fonts.css?v=2">
<link rel="stylesheet" href="/static/wakala/salon1.css?v=3">${pxh}</head>
<body>
<div class="bg" aria-hidden="true"><i class="b1"></i><i class="b2"></i><i class="b3"></i></div>
<a class="skip" href="#main">انتقلي إلى المحتوى</a>
<header class="hd"><div class="wrap hd-in">
  <a class="logo" href="${base}">${logo ? `<img src="${logo}" alt="" width="44" height="44">` : ''}<span><b>${esc(b.name)}</b><small>${esc(b.tagline)}</small></span></a>
  <nav class="nav" aria-label="القائمة"><a href="${base}#services">الخدمات</a><a href="${base}#lab">مختبر الأظافر</a><a href="${base}#works">أعمالنا</a><a href="${base}#bridal">العرائس</a><a href="${base}#visit">الموقع</a></nav>
  <a class="btn hd-cta" href="${base}#book" data-book>احجزي موعدك</a>
</div></header>
<main id="main">${body}</main>
<footer class="ft"><div class="wrap ft-in">
  <div class="ft-b">${logo ? `<img src="${logo}" alt="" width="64" height="64" loading="lazy">` : ''}<div><b>${esc(b.name)}</b><p>${esc(b.address)}</p><p dir="ltr" class="ft-fr">${esc(b.address_fr)}</p></div></div>
  <div><b>أوقات العمل</b><p>${esc(b.hours.days)}: ${esc(b.hours.open)} – ${esc(b.hours.close)}</p><p><a href="tel:${esc(b.phone)}" dir="ltr">${esc(b.phone_show || b.phone)}</a></p></div>
  <div><b>تابعينا</b>${ig ? `<p><a href="${ig}" target="_blank" rel="noopener">@${esc(b.instagram)}</a></p>` : ''}<p><a href="${base}#book" data-book>احجزي موعدك</a></p></div>
</div><p class="wrap ft-c">صور الأعمال من صالون ${esc(b.name)}. صور الأجواء: ${esc((d.credits || []).join('، '))} على Unsplash.</p></footer>
<script>window.SAL=${JSON.stringify({ slug: s.slug, open: b.hours.open, close: b.hours.close, slots: slots(d), wa: b.whatsapp || '' }).replace(/</g, '\\u003c')};${js || ''}</script>
<script src="/static/wakala/salon1.js?v=3" defer></script></body></html>`;
}

function home(s, pre) {
  const d = s.d, b = d.brand, h = d.hero;
  const all = d.cats.flatMap(c => c.items.map(x => ({ ...x, cid: c.id, cat: c.name })));
  const sel = all.find(x => x.id === pre);
  const proofs = d.proofs.map((x, i) => `<div class="pf" data-rv style="--d:${i}"><b>${esc(x.n)}</b><span>${esc(x.t)}</span></div>`).join('');
  const chips = (h.chips || []).map((c, i) => `<span class="chip c${i}">${esc(c)}</span>`).join('');
  const doors = d.cats.map((c, i) => `<article class="door" data-rv style="--d:${i}">
    <button class="door-in" type="button" data-cat="${c.id}" aria-haspopup="dialog" aria-label="${esc(c.name)}">
      <span class="arch">${c.video ? vid(s, c.video, 'arch-m') : img(s, c.img, c.name, 'arch-m')}<span class="arch-g"></span>${c.amb ? '<span class="amb">صورة للأجواء</span>' : ''}</span>
      <span class="door-t"><small>${esc(c.tag)}</small><b>${esc(c.name)}</b><span>${esc(c.blurb)}</span><em>${c.items.length} خدمات ←</em></span>
    </button></article>`).join('');
  const sheets = d.cats.map(c => `<div class="sheet" id="cat-${c.id}" role="dialog" aria-modal="true" aria-labelledby="cat-${c.id}-h" hidden><div class="sheet-bg" data-close></div>
    <div class="sheet-box"><div class="sheet-hd"><div><small>${esc(c.tag)}</small><h2 id="cat-${c.id}-h">${esc(c.name)}</h2></div><button type="button" class="x" data-close aria-label="إغلاق">×</button></div>
    <p class="sheet-p">${esc(c.long || c.blurb)}</p>
    <ul class="svc">${c.items.map(x => `<li><div><b>${esc(x.name)}</b>${x.fr ? `<small dir="ltr">${esc(x.fr)}</small>` : ''}<p>${esc(x.desc)}</p><span class="pr">${esc(x.price || d.price_note)}</span></div><button class="btn sm" type="button" data-pick="${x.id}">احجزي</button></li>`).join('')}</ul></div></div>`).join('');
  const lab = d.lab;
  const labTabs = lab.styles.map((x, i) => `<button type="button" role="tab" class="lt${i ? '' : ' on'}" data-style="${i}" aria-selected="${i ? 'false' : 'true'}"><i style="--c:${esc(x.color)}"></i>${esc(x.name)}</button>`).join('');
  const labStacks = lab.styles.map((x, i) => `<div class="stack${i ? '' : ' on'}" data-stack="${i}">${x.imgs.map((k, j) => `<figure class="card" style="--j:${j}">${img(s, k, x.name + ' من أعمال الصالون', 'card-i', !i && !j)}</figure>`).join('')}</div>`).join('');
  const labText = lab.styles.map((x, i) => `<div class="lab-d${i ? '' : ' on'}" data-desc="${i}"><h3>${esc(x.name)}</h3><p>${esc(x.desc)}</p><p class="mute">${esc(x.tip)}</p></div>`).join('');
  const works = d.works.map(w => `<figure class="fi"><span class="fi-m">${vid(s, w.v, 'fi-v')}</span><figcaption>${esc(w.t)}</figcaption></figure>`).join('');
  const br = d.bridal;
  const loy = d.loyalty;
  const days = `<div class="days" data-days role="radiogroup" aria-label="اليوم"></div>`;
  const svcOpts = d.cats.map(c => `<optgroup label="${esc(c.name)}">${c.items.map(x => `<option value="${x.id}"${sel && sel.id === x.id ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}</optgroup>`).join('');
  const map = `https://www.google.com/maps?q=${encodeURIComponent(b.map_q)}&output=embed`;
  return shell(s, `${b.name} · ${h.title}`, `
<section class="hero" data-hero>
  <div class="wrap hero-in">
    <div class="hero-tx">
      <p class="kicker"><span class="live" data-live>…</span>${esc(h.kicker)}</p>
      <h1>${words(h.title)}</h1>
      <p class="lead">${esc(h.sub)}</p>
      <div class="ctas"><a class="btn big" href="#book" data-book>احجزي موعدك</a><a class="btn ghost" href="#works">شاهدي أعمالنا</a></div>
    </div>
    <div class="mirror-wrap" data-mirror>
      <div class="mirror">
        <span class="m-handle"></span>
        <span class="m-h"><span class="m-back"></span><span class="m-edge"></span><span class="m-frame"></span>
        <span class="m-glass">${vid(s, h.video, 'm-v', true, h.video_max)}<span class="m-sheen"></span></span></span>
      </div>
      <div class="chips">${chips}</div>
      <p class="m-cap">${esc(h.caption)}</p>
    </div>
  </div>
</section>
<section class="proofs"><div class="wrap pf-in">${proofs}</div></section>

<section class="sec" id="services"><div class="wrap">
  <header class="sh" data-rv><p class="eyebrow">الخدمات</p><h2>${esc(d.services_title)}</h2><p>${esc(d.services_sub)}</p></header>
  <div class="doors">${doors}</div>
</div></section>
${sheets}

<section class="sec lab" id="lab"><div class="wrap lab-in">
  <header class="sh" data-rv><p class="eyebrow">مختبر الأظافر</p><h2>${esc(lab.title)}</h2><p>${esc(lab.sub)}</p></header>
  <div class="lab-tabs" role="tablist" aria-label="الستايل">${labTabs}</div>
  <div class="lab-grid">
    <div class="lab-stage" data-lab><span class="lab-bg">${img(s, d.amb.fur, '', 'lab-bgi')}</span>${labStacks}<span class="lab-tag">من أعمال الصالون</span></div>
    <div class="lab-side">${labText}<button class="btn big" type="button" data-labbook>احجزي هذا الستايل</button></div>
  </div>
</div></section>

<section class="sec works" id="works"><div class="wrap"><header class="sh" data-rv><p class="eyebrow">أعمالنا</p><h2>${esc(d.works_title)}</h2><p>${esc(d.works_sub)}</p></header></div>
  <div class="flow" data-flow><div class="flow-t">${works}</div></div>
</section>

<section class="sec bridal" id="bridal"><div class="wrap br-in">
  <div class="br-fan" data-fan>${br.imgs.map((k, i) => `<figure class="fan" style="--i:${i}">${img(s, k, br.title, 'fan-i')}</figure>`).join('')}<figure class="fan fan-v">${vid(s, br.video, 'fan-i')}</figure></div>
  <div class="br-tx" data-rv><p class="eyebrow">العرائس والسهرات</p><h2>${esc(br.title)}</h2><p>${esc(br.body)}</p>
    <ul class="ticks">${br.points.map(x => `<li>${esc(x)}</li>`).join('')}</ul>
    <button class="btn big" type="button" data-pick="${esc(br.svc)}">احجزي موعد الماكياج</button></div>
</div></section>

<section class="sec loyal"><div class="wrap ly-in">
  <div class="ly-tx" data-rv><p class="eyebrow">بطاقة الوفاء</p><h2>${esc(loy.title)}</h2><p>${esc(loy.body)}</p><p class="mute">${esc(loy.note)}</p></div>
  <button class="lcard" type="button" data-lcard aria-label="اقلبي البطاقة">
    <span class="lc-f"><span class="lc-top"><b>GLAM'S</b><small>BY MERYAMA</small><em>بطاقة الوفاء</em></span>
      <span class="stamps">${Array.from({ length: 10 }, (_, i) => `<i style="--i:${i}"${i === 9 ? ' class="gift"' : ''}>${i === 9 ? `<b>${esc(loy.gift)}</b>` : heart('st')}</i>`).join('')}</span>
      <span class="lc-leaf" aria-hidden="true"></span></span>
    <span class="lc-b"><b>${esc(loy.back_title)}</b><span>${esc(loy.back)}</span><small dir="ltr">${esc(b.phone_show || b.phone)} · @${esc(b.instagram)}</small></span>
  </button>
</div></section>

<section class="sec book" id="book"><div class="bk-bg">${img(s, d.amb.roses, '', 'bk-bgi')}</div><div class="wrap bk-in">
  <header class="sh" data-rv><p class="eyebrow">الحجز</p><h2>${esc(d.book.title)}</h2><p>${esc(d.book.sub)}</p></header>
  <form class="bk" data-bk novalidate>
    <ol class="bk-steps" aria-hidden="true"><li class="on">الخدمة</li><li>اليوم والساعة</li><li>معلوماتكِ</li></ol>
    <fieldset class="bk-s on" data-step="0"><legend>اختاري الخدمة</legend>
      <label class="fld">الخدمة<select name="svc" required><option value="">اختاري…</option>${svcOpts}</select></label>
      <label class="fld">الستايل أو التفاصيل (اختياري)<input name="look" maxlength="60" placeholder="مثلًا: فرنش، بيبي بومر، رموش طبيعية"></label>
      <button class="btn big" type="button" data-next>التالي</button></fieldset>
    <fieldset class="bk-s" data-step="1"><legend>اختاري اليوم والساعة</legend>${days}
      <div class="times" data-times role="radiogroup" aria-label="الساعة"></div>
      <p class="mute">${esc(d.book.slot_note)}</p>
      <div class="bk-nav"><button class="btn ghost" type="button" data-prev>رجوع</button><button class="btn big" type="button" data-next>التالي</button></div></fieldset>
    <fieldset class="bk-s" data-step="2"><legend>معلوماتكِ</legend>
      <label class="fld">الاسم<input name="name" autocomplete="name" required maxlength="80"></label>
      <label class="fld">رقم الهاتف<input name="phone" type="tel" inputmode="tel" autocomplete="tel" required maxlength="20" dir="ltr"></label>
      <label class="fld">ملاحظة (اختياري)<input name="note" maxlength="300"></label>
      <input name="website" class="hp" tabindex="-1" autocomplete="off" aria-hidden="true">
      <div class="bk-sum" data-sum></div>
      <div class="bk-nav"><button class="btn ghost" type="button" data-prev>رجوع</button><button class="btn big" type="submit">أكدي الحجز</button></div></fieldset>
    <p class="err" data-err role="alert" hidden></p>
  </form>
</div></section>

<section class="sec faq"><div class="wrap narrow"><header class="sh" data-rv><p class="eyebrow">قبل موعدكِ</p><h2>أسئلة متكررة</h2></header>
  ${d.faq.map(x => `<details data-rv><summary>${esc(x.q)}</summary><p>${esc(x.a)}</p></details>`).join('')}</div></section>

<section class="sec visit" id="visit"><div class="vs-bg">${img(s, d.amb.room, '', 'vs-i')}</div><div class="wrap vs-in">
  <div class="vs-card" data-rv><p class="eyebrow">زوري الصالون</p><h2>${esc(b.city_line)}</h2>
    <p>${esc(b.address)}</p><p dir="ltr" class="mute">${esc(b.address_fr)}</p>
    <ul class="hours"><li><span>${esc(b.hours.days)}</span><b dir="ltr">${esc(b.hours.open)} – ${esc(b.hours.close)}</b></li></ul>
    <div class="ctas"><a class="btn big" href="tel:${esc(b.phone)}">اتصلي بنا</a>${b.whatsapp ? `<a class="btn ghost" href="https://wa.me/${esc(b.whatsapp)}" target="_blank" rel="noopener">واتساب</a>` : ''}<a class="btn ghost" href="${esc(b.maps)}" target="_blank" rel="noopener">افتحي الخريطة</a></div></div>
  <div class="vs-map" data-rv><iframe title="خريطة الصالون" src="${map}" loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe></div>
</div></section>`, sel ? `window.SALPRE=${JSON.stringify(sel.id)};` : '');
}

function merci(s, o) {
  const d = s.d, b = d.brand;
  let it = {}; try { it = JSON.parse(o.items)[0] || {}; } catch {}
  const when = String(o.note || '').replace(/^الموعد:\s*/, '').split(' · ')[0];
  const msg = `مرحبًا ${b.name}، حجزت موعدًا من الموقع (رقم ${o.id}): ${it.name || ''}${it.size && it.size !== '—' ? ' · ' + it.size : ''}، ${when}. الاسم: ${o.name}`;
  const wa = b.whatsapp ? `https://wa.me/${b.whatsapp}?text=${encodeURIComponent(msg)}` : '';
  return shell(s, 'تم استلام حجزكِ · ' + b.name, `<section class="merci wrap narrow">
  <div class="seal">${heart('seal-h')}</div>
  <h1>شكرًا ${esc(o.name)}، وصلنا طلب موعدكِ</h1>
  <p class="lead">${esc(d.book.thanks)}</p>
  <dl class="mc"><div><dt>رقم الحجز</dt><dd>${o.id}</dd></div><div><dt>الخدمة</dt><dd>${esc(it.name || '')}${it.size && it.size !== '—' ? ' · ' + esc(it.size) : ''}</dd></div><div><dt>الموعد</dt><dd dir="ltr">${esc(when)}</dd></div></dl>
  <div class="ctas">${wa ? `<a class="btn big" href="${wa}" target="_blank" rel="noopener">أرسلي التأكيد على واتساب</a>` : ''}<a class="btn ghost" href="/wakala/s/${s.slug}">الرجوع للموقع</a></div>
</section>`, `window.SALBUY=${JSON.stringify({ id: o.token })};`);
}

module.exports = { home, merci, slots, findService };
