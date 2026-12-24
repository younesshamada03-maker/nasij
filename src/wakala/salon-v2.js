'use strict';
// الصالون، النسخة 2 (Glams by Meryama): «لؤلؤ ووردي». أنثوية وكيوت: لؤلؤي، وردي، ليلكي وذهبي وردي.
// الواجهة: قوس كبير فيه أقوى ريل ديالها وكروت بولارويد ديال خدمتها كيطيرو فـ 3D، ستيكرات وبريق.
// «مشكلتكِ ← الحل»: كروت كتقلب 3D من المشكل للنتيجة بتصويرة من خدمتها، قائمة خدمات بالتبويبات، مختبر الألوان،
// «تجربة Glams» (تصاور مؤقتة ديال أجواء الصالون حتى يصورو ديالهم)، شريط الأعمال، العرائس، كيف تجري الزيارة، الوفاء، الحجز.
// التصاور اللي كيبداو بـ x- مؤقتة (من سيتات أخرى، بطلب صاحب الوكالة باش الكليان يشوف الشكل ويصور بحالهم): عليها علامة «صورة مؤقتة»
// واللائحة ديالهم فـ d.shots. خاصهم يتبدلو بتصاور الصالون قبل أي نشر.
const V2 = require('./store-v2');
const S1 = require('./salon-v1');
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ms = s => ({ slug: s.d.media_slug || s.slug });
const mu = (s, f) => V2.mediaUrl(ms(s), f);
const jpg = (s, key) => mu(s, key + '.jpg');
const isTmp = k => /^x-/.test(String(k || ''));
function img(s, key, alt, cls, eager) {
  const u = jpg(s, key);
  return u ? `<img class="${cls || ''}" src="${u}" alt="${esc(alt)}"${eager ? ' fetchpriority="high"' : ' loading="lazy"'} decoding="async" draggable="false">` : `<span class="${cls || ''} ph" role="img" aria-label="${esc(alt)}"></span>`;
}
const tmp = key => isTmp(key) ? '<em class="tmp">صورة مؤقتة</em>' : '';
function vid(s, key, cls, max) {
  const v = mu(s, key + '.mp4'), p = jpg(s, key), w = mu(s, key + '.webm');
  if (!v) return p ? `<img class="${cls}" src="${p}" alt="" loading="lazy">` : `<span class="${cls} ph"></span>`;
  return `<video class="${cls}" data-src="${v}"${w ? ` data-webm="${w}"` : ''}${p ? ` poster="${p}"` : ''} muted loop playsinline preload="none"${max ? ` data-max="${max}"` : ''} aria-hidden="true"></video>`;
}
const media = (s, key, alt, cls) => /^r-/.test(key) ? vid(s, key, cls) : img(s, key, alt, cls);
const SPK = '<svg class="spk" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 0c1 6 4 10 12 12-8 2-11 6-12 12-1-6-4-10-12-12C8 10 11 6 12 0Z"/></svg>';
const BOW = '<svg class="bow" viewBox="0 0 64 40" aria-hidden="true"><path d="M32 18C24 6 6 0 4 10s10 20 28 10Zm0 0c8-12 26-18 28-8S50 30 32 20Z"/><path d="M30 18l-8 20 6-3 4 5 1-20Zm4 0 8 20-6-3-4 5-1-20Z" opacity=".85"/><circle cx="32" cy="19" r="4.5"/></svg>';
const ICON = {
  lash: '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M6 26c10-10 26-10 36 0" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/><path d="M6 26c10 8 26 8 36 0" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/><circle cx="24" cy="26" r="5" fill="currentColor"/><path d="M12 19l-3-6M18 16l-1-7M24 15V8M30 16l1-7M36 19l3-6" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>',
  nails: '<svg viewBox="0 0 48 48" aria-hidden="true"><rect x="16" y="20" width="16" height="22" rx="4" fill="none" stroke="currentColor" stroke-width="3"/><path d="M19 20v-6h10v6" fill="none" stroke="currentColor" stroke-width="3"/><path d="M22 14V6h4v8" fill="currentColor"/><path d="M20 30h8" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg>',
  makeup: '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M18 22h12v20H18z" fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round"/><path d="M20 22V12l8-6v16" fill="currentColor"/></svg>',
  hair: '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M8 18a10 10 0 0 1 20 0v4H8z" fill="none" stroke="currentColor" stroke-width="3"/><path d="M28 16h10l4-4M28 22h10l4 4" stroke="currentColor" stroke-width="3" stroke-linecap="round" fill="none"/><path d="M14 22l-2 18h6l2-18" fill="currentColor"/></svg>',
  care: '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M24 40C10 30 6 22 10 14c3-6 11-6 14 1 3-7 11-7 14-1 4 8 0 16-14 26Z" fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round"/><path d="M24 15v18" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>',
};
const words = t => String(t).split(/\s+/).map((w, i) => `<span class="w"><span style="--d:${i}">${esc(w)}</span></span>`).join(' ');

function shell(s, title, body, js) {
  const d = s.d, b = d.brand, base = `/wakala/s/${s.slug}`, logo = jpg(s, 'logo');
  const ig = b.instagram ? `https://www.instagram.com/${encodeURIComponent(b.instagram)}/` : '';
  const ann = d.announce.map(x => `<span>${esc(x)}</span>${SPK}`).join('');
  return `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${esc(title)}</title><meta name="robots" content="noindex,nofollow"><meta name="theme-color" content="#fff6f7">
<meta name="description" content="${esc(d.hero.sub)}">${logo ? `<link rel="icon" href="${logo}">` : ''}
<link rel="preload" href="/static/wakala/fonts/ElMessiri-arabic.woff2" as="font" type="font/woff2" crossorigin><link rel="stylesheet" href="/static/wakala/fonts/elmessiri.css?v=1"><link rel="stylesheet" href="/static/wakala/fonts/fonts.css?v=2">
<link rel="stylesheet" href="/static/wakala/salon2.css?v=5"></head>
<body class="s2">
<div class="bg" aria-hidden="true"><i class="b1"></i><i class="b2"></i><i class="b3"></i></div>
<a class="skip" href="#main">انتقلي إلى المحتوى</a>
<div class="ann" aria-label="${esc(d.announce.join(' · '))}"><div class="ann-t" dir="ltr">${ann}${ann}${ann}</div></div>
<header class="hd"><div class="wrap hd-in">
  <a class="logo" href="${base}">${logo ? `<img src="${logo}" alt="" width="46" height="46">` : ''}<span><b>${esc(b.name)}</b><small>${esc(b.tagline)}</small></span></a>
  <nav class="nav" aria-label="القائمة"><a href="#care">مشكلتكِ وحلّها</a><a href="#services">الخدمات</a><a href="#lab">الألوان</a><a href="#works">أعمالنا</a><a href="#visit">الموقع</a></nav>
  <a class="sticker" href="#book" data-book><span>احجزي<br>موعدكِ</span>${SPK}</a>
</div></header>
<main id="main">${body}</main>
<footer class="ft"><div class="wrap ft-in">
  <div class="ft-b">${logo ? `<img src="${logo}" alt="" width="64" height="64" loading="lazy">` : ''}<div><b>${esc(b.name)}</b><p>${esc(b.address)}</p><p dir="ltr" class="ft-fr">${esc(b.address_fr)}</p></div></div>
  <div><b>أوقات العمل</b><p>${esc(b.hours.days)}: ${esc(b.hours.open)} – ${esc(b.hours.close)}</p><p><a href="tel:${esc(b.phone)}" dir="ltr">${esc(b.phone_show || b.phone)}</a></p></div>
  <div><b>تابعينا</b>${ig ? `<p><a href="${ig}" target="_blank" rel="noopener">@${esc(b.instagram)}</a></p>` : ''}<p><a href="#book" data-book>احجزي موعدكِ</a></p></div>
</div><p class="wrap ft-c">${esc(d.footer_note)}</p></footer>
<script>window.SAL=${JSON.stringify({ slug: s.slug, open: b.hours.open, close: b.hours.close, slots: S1.slots(d), wa: b.whatsapp || '' }).replace(/</g, '\\u003c')};${js || ''}</script>
<script src="/static/wakala/salon1.js?v=3" defer></script><script src="/static/wakala/salon2.js?v=1" defer></script></body></html>`;
}

function home(s, pre) {
  const d = s.d, b = d.brand, h = d.hero;
  const all = d.cats.flatMap(c => c.items.map(x => ({ ...x, cid: c.id })));
  const sel = all.find(x => x.id === pre);
  const polas = h.cards.map((c, i) => `<figure class="pola p${i}" style="--i:${i}">${img(s, c.img, c.t, 'pola-i', i < 2)}<figcaption>${esc(c.t)}</figcaption></figure>`).join('');
  const pills = d.pills.map(x => `<span class="pill">${esc(x)}</span>${SPK}`).join('');
  const care = d.problems.map((x, i) => `<div class="flip" data-flip data-rv style="--d:${i}"><div class="fl-in">
    <div class="fl-f"><span class="fl-ic">${ICON[x.icon] || ''}</span><b>${esc(x.p)}</b><small>${esc(x.hint)}</small><em>شاهدي الحل ←</em>
      <button class="fl-turn" type="button" aria-label="${esc(x.p)}: شاهدي الحل"></button></div>
    <div class="fl-b"><div class="fl-m">${media(s, x.img, x.sol, 'fl-i')}${tmp(x.img)}</div><div class="fl-t"><b>${esc(x.sol)}</b><span>${esc(x.why)}</span>
      <span class="fl-act"><button class="btn sm" type="button" data-pick="${esc(x.svc)}">احجزي هذا</button><button class="fl-back" type="button">رجوع</button></span></div></div>
  </div></div>`).join('');
  const tabs = d.cats.map((c, i) => `<button type="button" role="tab" class="tab${i ? '' : ' on'}" data-tab="${i}" aria-selected="${i ? 'false' : 'true'}"><span class="tab-ic">${ICON[c.id] || ''}</span>${esc(c.name)}</button>`).join('');
  const panels = d.cats.map((c, i) => `<div class="panel${i ? '' : ' on'}" data-panel="${i}" role="tabpanel">
    <div class="pn-m">${c.video ? vid(s, c.video, 'pn-v') : img(s, c.img, c.name, 'pn-v')}${tmp(c.img)}<span class="pn-tag">${esc(c.tag)}</span>${c.side ? `<figure class="pn-side">${img(s, c.side, c.name, 'pn-si')}${tmp(c.side)}</figure>` : ''}</div>
    <div class="pn-b"><h3>${esc(c.name)}</h3><p>${esc(c.long)}</p>
      <ul class="svc">${c.items.map(x => `<li><div><b>${esc(x.name)}</b>${x.fr ? `<small dir="ltr">${esc(x.fr)}</small>` : ''}<p>${esc(x.desc)}</p><span class="pr">${esc(x.price || d.price_note)}</span></div><button class="btn sm" type="button" data-pick="${x.id}">احجزي</button></li>`).join('')}</ul></div>
  </div>`).join('');
  const lab = d.lab;
  const labTabs = lab.styles.map((x, i) => `<button type="button" role="tab" class="lt${i ? '' : ' on'}" data-style="${i}" aria-selected="${i ? 'false' : 'true'}"><span class="bottle" style="--c:${esc(x.color)}"><i></i></span><span>${esc(x.name)}</span></button>`).join('');
  const labStacks = lab.styles.map((x, i) => `<div class="stack${i ? '' : ' on'}" data-stack="${i}">${x.imgs.map((k, j) => `<figure class="card" style="--j:${j}">${img(s, k, x.name + ' من أعمال الصالون', 'card-i', !i && !j)}</figure>`).join('')}</div>`).join('');
  const labText = lab.styles.map((x, i) => `<div class="lab-d${i ? '' : ' on'}" data-desc="${i}"><h3>${esc(x.name)}</h3><p>${esc(x.desc)}</p><p class="mute">${esc(x.tip)}</p></div>`).join('');
  const exp = d.experience;
  const bento = exp.tiles.map((t, i) => `<figure class="bt t${i}" data-rv style="--d:${i}">${media(s, t.img, t.t, 'bt-i')}${tmp(t.img)}<figcaption><b>${esc(t.t)}</b><span>${esc(t.d)}</span></figcaption></figure>`).join('');
  const works = d.works.map(w => `<figure class="fi"><span class="fi-m">${vid(s, w.v, 'fi-v')}</span><figcaption>${esc(w.t)}</figcaption></figure>`).join('');
  const br = d.bridal, loy = d.loyalty;
  const steps = d.visit_steps.map((x, i) => `<li data-rv style="--d:${i}"><span class="num">${i + 1}</span><b>${esc(x.t)}</b><span>${esc(x.d)}</span></li>`).join('');
  const svcOpts = d.cats.map(c => `<optgroup label="${esc(c.name)}">${c.items.map(x => `<option value="${x.id}"${sel && sel.id === x.id ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}</optgroup>`).join('');
  const map = `https://www.google.com/maps?q=${encodeURIComponent(b.map_q)}&output=embed`;
  return shell(s, `${b.name} · ${h.title}`, `
<section class="hero"><div class="wrap hero-in">
  <div class="hero-tx">
    <p class="kicker"><span class="badge">${SPK}${esc(h.kicker)}</span><span class="live" data-live>…</span></p>
    <h1>${words(h.title)}<svg class="squig" viewBox="0 0 300 20" preserveAspectRatio="none" aria-hidden="true"><path d="M2 14C40 2 70 18 110 9s70 9 110 0 60 6 78 2"/></svg></h1>
    <p class="lead">${esc(h.sub)}</p>
    <div class="ctas"><a class="btn big" href="#book" data-book>احجزي موعدكِ ${SPK}</a><a class="btn ghost" href="#care">شنو اللي يناسبني؟</a></div>
    <ul class="mini">${h.facts.map(x => `<li><b>${esc(x.n)}</b><span>${esc(x.t)}</span></li>`).join('')}</ul>
  </div>
  <div class="stage" data-stage>
    <div class="arch-big">${vid(s, h.video, 'ab-v', h.video_max)}<span class="ab-sh"></span></div>
    ${polas}
    <span class="stk s1">${esc(h.sticker1)}</span><span class="stk s2">${BOW}</span><span class="stk s3">${esc(h.sticker2)}</span>
    ${SPK.replace('class="spk"', 'class="spk f1"')}${SPK.replace('class="spk"', 'class="spk f2"')}${SPK.replace('class="spk"', 'class="spk f3"')}
  </div>
</div></section>
<div class="pills" aria-hidden="true"><div class="pills-t" dir="ltr">${pills}${pills}</div></div>

<section class="sec care" id="care"><div class="wrap">
  <header class="sh" data-rv><p class="eyebrow">${SPK} مشكلتكِ وحلّها</p><h2>${esc(d.care_title)}</h2><p>${esc(d.care_sub)}</p></header>
  <div class="flips">${care}</div>
</div></section>

<section class="sec services" id="services"><div class="wrap">
  <header class="sh" data-rv><p class="eyebrow">${SPK} الخدمات</p><h2>${esc(d.services_title)}</h2><p>${esc(d.services_sub)}</p></header>
  <div class="tabs" role="tablist" aria-label="الخدمات">${tabs}</div>
  <div class="panels">${panels}</div>
</div></section>

<section class="sec lab" id="lab"><div class="wrap">
  <header class="sh" data-rv><p class="eyebrow">${SPK} مختبر الألوان</p><h2>${esc(lab.title)}</h2><p>${esc(lab.sub)}</p></header>
  <div class="lab-tabs" role="tablist" aria-label="الستايل">${labTabs}</div>
  <div class="lab-grid">
    <div class="lab-stage" data-lab>${labStacks}<span class="lab-tag">من أعمال الصالون</span></div>
    <div class="lab-side">${labText}<button class="btn big" type="button" data-labbook>احجزي هذا الستايل</button></div>
  </div>
</div></section>

<section class="sec exp"><div class="wrap">
  <header class="sh" data-rv><p class="eyebrow">${SPK} تجربة Glams</p><h2>${esc(exp.title)}</h2><p>${esc(exp.sub)}</p></header>
  <div class="bento">${bento}</div>
</div></section>

<section class="sec works" id="works"><div class="wrap"><header class="sh" data-rv><p class="eyebrow">${SPK} أعمالنا</p><h2>${esc(d.works_title)}</h2><p>${esc(d.works_sub)}</p></header></div>
  <div class="flow" data-flow><div class="flow-t">${works}</div></div>
</section>

<section class="sec bridal" id="bridal"><div class="wrap br-in">
  <div class="br-fan" data-fan>${br.imgs.map((k, i) => `<figure class="fan" style="--i:${i}">${img(s, k, br.title, 'fan-i')}</figure>`).join('')}<figure class="fan fan-v">${vid(s, br.video, 'fan-i')}</figure>${BOW.replace('class="bow"', 'class="bow br-bow"')}</div>
  <div class="br-tx" data-rv><p class="eyebrow">${SPK} العرائس والسهرات</p><h2>${esc(br.title)}</h2><p>${esc(br.body)}</p>
    <ul class="ticks">${br.points.map(x => `<li>${esc(x)}</li>`).join('')}</ul>
    <button class="btn big" type="button" data-pick="${esc(br.svc)}">احجزي موعد الماكياج</button></div>
</div></section>

<section class="sec how"><div class="wrap"><header class="sh" data-rv><p class="eyebrow">${SPK} زيارتكِ خطوة بخطوة</p><h2>${esc(d.visit_title)}</h2></header><ol class="steps">${steps}</ol></div></section>

<section class="sec loyal"><div class="wrap ly-in">
  <div class="ly-tx" data-rv><p class="eyebrow">${SPK} بطاقة الوفاء</p><h2>${esc(loy.title)}</h2><p>${esc(loy.body)}</p><p class="mute">${esc(loy.note)}</p></div>
  <button class="lcard" type="button" data-lcard aria-label="اقلبي البطاقة">
    <span class="lc-f"><span class="lc-top"><b>GLAM'S</b><small>BY MERYAMA</small><em>بطاقة الوفاء</em></span>
      <span class="stamps">${Array.from({ length: 10 }, (_, i) => `<i style="--i:${i}"${i === 9 ? ' class="gift"' : ''}>${i === 9 ? `<b>${esc(loy.gift)}</b>` : '<svg class="st" viewBox="0 0 100 90"><path d="M50 88C22 70 2 52 2 28 2 12 14 2 28 2c10 0 17 5 22 13C55 7 62 2 72 2c14 0 26 10 26 26 0 24-20 42-48 60Z"/></svg>'}</i>`).join('')}</span></span>
    <span class="lc-b"><b>${esc(loy.back_title)}</b><span>${esc(loy.back)}</span><small dir="ltr">${esc(b.phone_show || b.phone)} · @${esc(b.instagram)}</small></span>
  </button>
</div></section>

<section class="sec book" id="book"><div class="wrap">
  <header class="sh" data-rv><p class="eyebrow">${SPK} الحجز</p><h2>${esc(d.book.title)}</h2><p>${esc(d.book.sub)}</p></header>
  <form class="bk" data-bk novalidate>
    <ol class="bk-steps" aria-hidden="true"><li class="on">الخدمة</li><li>اليوم والساعة</li><li>معلوماتكِ</li></ol>
    <fieldset class="bk-s on" data-step="0"><legend>اختاري الخدمة</legend>
      <label class="fld">الخدمة<select name="svc" required><option value="">اختاري…</option>${svcOpts}</select></label>
      <label class="fld">الستايل أو التفاصيل (اختياري)<input name="look" maxlength="60" placeholder="مثلًا: فرنش، بيبي بومر، رموش طبيعية"></label>
      <button class="btn big" type="button" data-next>التالي</button></fieldset>
    <fieldset class="bk-s" data-step="1"><legend>اختاري اليوم والساعة</legend><div class="days" data-days role="radiogroup" aria-label="اليوم"></div>
      <div class="times" data-times role="radiogroup" aria-label="الساعة"></div><p class="mute">${esc(d.book.slot_note)}</p>
      <div class="bk-nav"><button class="btn ghost" type="button" data-prev>رجوع</button><button class="btn big" type="button" data-next>التالي</button></div></fieldset>
    <fieldset class="bk-s" data-step="2"><legend>معلوماتكِ</legend>
      <label class="fld">الاسم<input name="name" autocomplete="name" required maxlength="80"></label>
      <label class="fld">رقم الهاتف<input name="phone" type="tel" inputmode="tel" autocomplete="tel" required maxlength="20" dir="ltr"></label>
      <label class="fld">ملاحظة (اختياري)<input name="note" maxlength="300"></label>
      <input name="website" class="hp" tabindex="-1" autocomplete="off" aria-hidden="true">
      <div class="bk-sum" data-sum></div>
      <div class="bk-nav"><button class="btn ghost" type="button" data-prev>رجوع</button><button class="btn big" type="submit">أكدي الحجز ${SPK}</button></div></fieldset>
    <p class="err" data-err role="alert" hidden></p>
  </form>
</div></section>

<section class="sec faq"><div class="wrap narrow"><header class="sh" data-rv><p class="eyebrow">${SPK} قبل موعدكِ</p><h2>أسئلة متكررة</h2></header>
  ${d.faq.map(x => `<details data-rv><summary>${esc(x.q)}</summary><p>${esc(x.a)}</p></details>`).join('')}</div></section>

<section class="sec visit" id="visit"><div class="wrap vs-in">
  <div class="vs-card" data-rv><p class="eyebrow">${SPK} زوري الصالون</p><h2>${esc(b.city_line)}</h2>
    <p>${esc(b.address)}</p><p dir="ltr" class="mute">${esc(b.address_fr)}</p>
    <ul class="hours"><li><span>${esc(b.hours.days)}</span><b dir="ltr">${esc(b.hours.open)} – ${esc(b.hours.close)}</b></li></ul>
    <div class="ctas"><a class="btn big" href="tel:${esc(b.phone)}">اتصلي بنا</a>${b.whatsapp ? `<a class="btn ghost" href="https://wa.me/${esc(b.whatsapp)}" target="_blank" rel="noopener">واتساب</a>` : ''}<a class="btn ghost" href="${esc(b.maps)}" target="_blank" rel="noopener">افتحي الخريطة</a></div></div>
  <div class="vs-map" data-rv>${d.visit_img ? `<figure class="vs-ph">${img(s, d.visit_img, 'واجهة الصالون', 'vs-pi')}${tmp(d.visit_img)}</figure>` : ''}<iframe title="خريطة الصالون" src="${map}" loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe></div>
</div></section>`, sel ? `window.SALPRE=${JSON.stringify(sel.id)};` : '');
}

function merci(s, o) {
  const d = s.d, b = d.brand;
  let it = {}; try { it = JSON.parse(o.items)[0] || {}; } catch {}
  const when = String(o.note || '').replace(/^الموعد:\s*/, '').split(' · ')[0];
  const msg = `مرحبًا ${b.name}، حجزت موعدًا من الموقع (رقم ${o.id}): ${it.name || ''}${it.size && it.size !== '—' ? ' · ' + it.size : ''}، ${when}. الاسم: ${o.name}`;
  const wa = b.whatsapp ? `https://wa.me/${b.whatsapp}?text=${encodeURIComponent(msg)}` : '';
  return shell(s, 'تم استلام حجزكِ · ' + b.name, `<section class="merci wrap narrow">
  <div class="seal">${BOW}</div>
  <h1>شكرًا ${esc(o.name)}، وصلنا طلب موعدكِ ${SPK}</h1>
  <p class="lead">${esc(d.book.thanks)}</p>
  <dl class="ticket"><div><dt>رقم الحجز</dt><dd>${o.id}</dd></div><div><dt>الخدمة</dt><dd>${esc(it.name || '')}${it.size && it.size !== '—' ? ' · ' + esc(it.size) : ''}</dd></div><div><dt>الموعد</dt><dd dir="ltr">${esc(when)}</dd></div></dl>
  <div class="ctas">${wa ? `<a class="btn big" href="${wa}" target="_blank" rel="noopener">أرسلي التأكيد على واتساب</a>` : ''}<a class="btn ghost" href="/wakala/s/${s.slug}">الرجوع للموقع</a></div>
</section>`, `window.SALBUY=${JSON.stringify({ id: o.token })};`);
}

module.exports = { home, merci };
