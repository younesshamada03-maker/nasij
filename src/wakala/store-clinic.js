'use strict';
// سيت عيادة (طبيب الأسنان) ديال الوكالة: data.theme === 'clinic'. ماشي ستور: ما كايناش سلة، كاين حجز موعد فـ 3 خطوات.
// الهيرو: سلايدر قبل/بعد بحالة حقيقية ديال الطبيبة. سنة 3D (three.js، public/wakala/clinic3d.js) كتحل طبقات مع السكرول، كل طبقة علاج.
// ألوان: كحل المداد، بيض البورسلين، ونعناعي المينا. الخلفية هادية (بلا حركة).
// المعلومات اللي ناقصين (العنوان، الأوقات، التيليفون...) كيبانو «يُضاف قريبًا» حتى تأكدهم الطبيبة.
// التصاور ديال Unsplash (amb-*) للجو فقط، مكتوب عليها «صورة توضيحية»، وما كتبانش أبدًا كحالات ديال الطبيبة.
const V2 = require('./store-v2');
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const M = (s, f) => V2.mediaUrl(s, f);
const J = (s, k) => M(s, k + '.jpg');
const tbd = '<span class="tbd">يُضاف قريبًا</span>';
function img(s, key, alt, cls, eager) {
  const u = J(s, key);
  return u ? `<img class="${cls || ''}" src="${u}" alt="${esc(alt)}"${eager ? ' fetchpriority="high"' : ' loading="lazy"'} decoding="async" draggable="false">` : `<span class="${cls || ''} ph" role="img" aria-label="${esc(alt)}"></span>`;
}
// شكل السنة: العلامة ديال الهوية (اللوغو، الفواصل، الأزرار)
const TOOTH = 'M30 8c-9 0-16 6-16 16 0 9 4 15 6 24 2 9 2 20 7 24 4 3 7-2 8-9 1-6 2-11 5-11s4 5 5 11c1 7 4 12 8 9 5-4 5-15 7-24 2-9 6-15 6-24 0-10-7-16-16-16-5 0-7 2-10 2s-5-2-10-2Z';
const tooth = cls => `<svg class="${cls || 'tg'}" viewBox="0 0 80 80" aria-hidden="true"><path d="${TOOTH}"/></svg>`;
const ill = '<span class="ill">صورة توضيحية</span>';

function ba(s, c, eager, cls) {
  return `<figure class="ba ${cls || ''}" style="--ar:${esc(c.ratio || '4/5')}" data-ba>
  ${img(s, c.before, 'قبل العلاج: ' + c.title, 'ba-b', eager)}
  <div class="ba-a">${img(s, c.after, 'بعد العلاج: ' + c.title, '', eager)}</div>
  <span class="ba-l ba-lb">قبل</span><span class="ba-l ba-la">بعد</span>
  <span class="ba-h" aria-hidden="true"><i></i></span>
  <input class="ba-r" type="range" min="0" max="100" value="50" aria-label="اسحب للمقارنة بين قبل وبعد: ${esc(c.title)}">
</figure>`;
}

function shell(s, title, body, extra) {
  const d = s.d, b = d.brand, base = `/wakala/s/${s.slug}`;
  const ig = b.instagram ? `https://www.instagram.com/${encodeURIComponent(b.instagram)}/` : '';
  const svcs = d.products.map(p => ({ id: p.id, name: p.name }));
  return `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${esc(title)}</title><meta name="robots" content="noindex"><meta name="theme-color" content="#eef3f2">
<meta name="description" content="${esc(d.hero.sub)}"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(d.hero.sub)}">
<link rel="preload" href="/static/wakala/fonts/Alexandria-arabic.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/static/wakala/fonts/alexandria.css?v=1"><link rel="stylesheet" href="/static/wakala/fonts/fonts.css?v=2">
<link rel="stylesheet" href="/static/wakala/clinic.css?v=1"></head>
<body class="cl">
<a class="skip" href="#main">انتقل إلى المحتوى</a>
<header class="hd"><div class="wrap hd-in">
  <a class="logo" href="${base}">${tooth('lg')}<span><b>${esc(b.name)}</b><small dir="ltr">${esc(b.latin)}</small></span></a>
  <nav class="hd-nav" aria-label="القائمة"><a href="${base}#care">العلاجات</a><a href="${base}#cases">الحالات</a><a href="${base}#doctor">الطبيبة</a><a href="${base}#faq">أسئلة</a></nav>
  <a class="bt sm" href="${base}#book" data-ev="Contact"><span>احجز موعدًا</span></a>
</div></header>
<main id="main">${body}</main>
<footer class="ft"><div class="wrap ft-in">
  <div class="ft-brand">${tooth('lg')}<b>${esc(b.name)}</b><p dir="ltr">${esc(b.latin)}</p><p>${esc(b.kind)} في ${esc(b.city)}.</p></div>
  <div><h3>العيادة</h3><p>العنوان: ${b.address ? esc(b.address) : tbd}</p><p>الأوقات: ${b.hours ? esc(b.hours) : tbd}</p>${b.map ? `<a href="${esc(b.map)}" target="_blank" rel="noopener">الخريطة</a>` : ''}</div>
  <div><h3>تواصل</h3>${b.phone ? `<a href="tel:${esc(b.phone)}" dir="ltr">${esc(b.phone)}</a>` : `<p>الهاتف: ${tbd}</p>`}${b.whatsapp ? `<a href="https://wa.me/${esc(b.whatsapp)}" target="_blank" rel="noopener" data-ev="Contact">واتساب</a>` : ''}${ig ? `<a href="${ig}" target="_blank" rel="noopener" dir="ltr">@${esc(b.instagram)}</a>` : ''}</div>
  <div><h3>العلاجات</h3>${d.products.map(p => `<a href="${base}/p/${esc(p.id)}">${esc(p.name)}</a>`).join('')}</div>
</div><p class="wrap ft-note">المعلومات في هذا الموقع للتعريف، ولا تغني عن الفحص لدى الطبيبة. الصور المكتوب عليها «صورة توضيحية» ليست لمرضى العيادة.</p></footer>
<script>window.WKC=${JSON.stringify({ slug: s.slug, svcs, slots: d.slots, closed: d.closed || [0] }).replace(/</g, '\\u003c')};</script>
${extra && extra.js ? `<script>${extra.js}</script>` : ''}
<script src="/static/wakala/clinic.js?v=3" defer></script></body></html>`;
}

function hero(s) {
  const d = s.d, c = d.cases[0];
  return `<section class="hero"><div class="wrap hero-in">
  <div class="hero-t">
    <p class="kick">${tooth('tg')}${esc(d.hero.kicker)}</p>
    <h1>${esc(d.hero.title)}</h1>
    <p class="lead">${esc(d.hero.sub)}</p>
    <div class="ctas"><a class="bt big" href="#book" data-ev="Contact"><span>احجز موعدك</span></a><a class="bt ghost" href="#cases"><span>شاهد الحالات</span></a></div>
    <ul class="chips"><li>حالاتٌ حقيقية من عمل الطبيبة</li><li>حجزٌ في ثلاث خطوات</li><li>خطةٌ واضحة قبل البدء</li></ul>
  </div>
  <div class="hero-v">${ba(s, c, true, 'ba-hero')}<p class="cap">حالة حقيقية من عمل الطبيبة: ${esc(c.title)}. اسحب لترى الفرق.</p></div>
</div></section>
<div class="mq" aria-hidden="true"><div class="mq-t" dir="ltr">${Array.from({ length: 3 }, () => d.products.map(p => `<span dir="rtl">${esc(p.name)}</span>${tooth('mq-s')}`).join('')).join('')}</div></div>`;
}

function care(s) {
  const d = s.d, base = `/wakala/s/${s.slug}`;
  return `<section class="care" id="care" data-t3><div class="care-pin">
  <div class="care-stage"><canvas class="t3" aria-label="سنّ ثلاثية الأبعاد، اسحب لتديرها" role="img"></canvas><div class="t3-glow" aria-hidden="true"></div>
    <ol class="t3-dots" aria-hidden="true">${d.products.map((p, i) => `<li style="--i:${i}"></li>`).join('')}</ol></div>
  <div class="care-txt"><h2>داخل السنّ: ما الذي نعالجه، وكيف</h2>
  ${d.products.map((p, i) => `<article class="cs" data-step="${i}"><span class="cs-n">${String(i + 1).padStart(2, '0')}</span><h3>${esc(p.name)}</h3><p>${esc(p.long)}</p><p class="mute">المدة: ${esc(p.dur)}</p><a class="lnk" href="${base}#book" data-svc="${esc(p.id)}">احجز لهذا العلاج</a></article>`).join('')}
  </div></div></section>`;
}

function cases(s) {
  const d = s.d;
  return `<section class="cases" id="cases"><div class="wrap">
  <div class="sec-hd"><h2>حالات من العيادة، قبل وبعد</h2><p>صورٌ لحالات حقيقية عالجتها الطبيبة ونشرتها على حسابها. اسحب الخط لترى الفرق.</p></div>
  <div class="cases-g">${d.cases.map(c => `<article class="case">${ba(s, c, false)}<div class="case-b"><h3>${esc(c.title)}</h3><p>${esc(c.text)}</p>
    <figure class="case-w">${img(s, c.work, 'أثناء العلاج: ' + c.title, '')}<figcaption>أثناء العلاج</figcaption></figure></div></article>`).join('')}</div>
</div></section>`;
}

function doctor(s) {
  const b = s.d.brand;
  return `<section class="doc" id="doctor"><div class="wrap doc-in">
  <figure class="doc-p">${img(s, 'doctor', b.name + ' أثناء العمل', '')}<figure class="doc-m">${img(s, 'amb-mirror', 'مرآة طبيب الأسنان', '')}${ill}</figure></figure>
  <div class="doc-t"><p class="kick">${tooth('tg')}الطبيبة</p><h2>${esc(b.name)}</h2><p class="lat" dir="ltr">${esc(b.latin)}</p>
    <blockquote>«الدقّةُ تلتقي بالفن»<cite>من كلمات الطبيبة</cite></blockquote>
    <p>طبيبة أسنان في الدار البيضاء، تعمل بالعدسات المكبّرة لترى أدقّ التفاصيل، وتنشر حالاتها قبل العلاج وبعده.</p>
    <dl class="facts"><div><dt>الشهادات</dt><dd>${b.diplomas ? esc(b.diplomas) : tbd}</dd></div><div><dt>سنوات الخبرة</dt><dd>${b.years ? esc(b.years) : tbd}</dd></div><div><dt>المدينة</dt><dd>${esc(b.city)}</dd></div></dl>
  </div></div></section>`;
}

function reels(s) {
  const d = s.d;
  return `<section class="reels"><div class="wrap"><div class="sec-hd"><h2>من داخل العيادة</h2><p>لقطاتٌ من يوم عمل الطبيبة، كما نشرتها على حسابها.</p></div>
  <div class="rl">${d.reels.map(r => { const v = M(s, r.key + '.mp4'), p = J(s, r.key); return `<figure class="rl-c">${v ? `<video data-src="${v}"${p ? ` poster="${p}"` : ''} muted loop playsinline preload="none" aria-hidden="true"></video>` : '<span class="ph"></span>'}<figcaption>${esc(r.t)}</figcaption></figure>`; }).join('')}</div></div></section>`;
}

function calm(s) {
  const d = s.d, j = d.journey;
  return `<section class="calm"><div class="wrap">
  <div class="sec-hd"><h2>زيارتك خطوةً بخطوة</h2><p>لا مفاجآت: تعرف ما سيحدث قبل أن يحدث.</p></div>
  <div class="calm-g">
    <figure class="cg-i cg-a">${img(s, d.amb[0], 'ابتسامة واثقة', '')}${ill}</figure>
    <ol class="jr">${j.map((x, i) => `<li><span class="jr-n">${i + 1}</span><div><h3>${esc(x.t)}</h3><p>${esc(x.d)}</p></div></li>`).join('')}</ol>
    <figure class="cg-i cg-b">${img(s, d.amb[1], 'أدوات الفحص المعقّمة', '')}${ill}</figure>
    <figure class="cg-i cg-c">${img(s, d.amb[2], 'ابتسامة', '')}${ill}</figure>
  </div></div></section>`;
}

function faq(s) {
  return `<section class="faq" id="faq"><div class="wrap narrow"><div class="sec-hd"><h2>أسئلة يطرحها المرضى</h2></div>
  ${s.d.faq.map(x => `<details class="qa"><summary>${esc(x.q)}${tooth('qa-i')}</summary><p>${esc(x.a)}</p></details>`).join('')}</div></section>`;
}

function book(s, pre) {
  const d = s.d;
  return `<section class="book" id="book"><div class="wrap book-in">
  <div class="book-t"><p class="kick">${tooth('tg')}موعدك</p><h2>احجز موعدك في ثلاث خطوات</h2><p>اختر العلاج، ثم اليوم والساعة، ثم اترك اسمك ورقمك. نتصل بك لتأكيد الموعد.</p>
    <ol class="bk-steps" aria-hidden="true"><li class="on">العلاج</li><li>اليوم والساعة</li><li>بياناتك</li></ol></div>
  <form class="bk" data-bk novalidate>
    <fieldset class="bk-p on" data-p="0"><legend>1. ما الذي تحتاجه؟</legend>
      <div class="opts">${d.products.map((p, i) => `<label class="opt"><input type="radio" name="service" value="${esc(p.id)}"${(pre ? pre === p.id : i === 0) ? ' checked' : ''}><span><b>${esc(p.name)}</b><small>${esc(p.short)}</small></span></label>`).join('')}</div>
      <button class="bt" type="button" data-next><span>التالي</span></button></fieldset>
    <fieldset class="bk-p" data-p="1" hidden><legend>2. اختر اليوم والساعة</legend>
      <div class="days" data-days role="radiogroup" aria-label="اليوم"></div>
      <div class="slots" data-slots role="radiogroup" aria-label="الساعة"></div>
      <div class="bk-nav"><button class="bt ghost" type="button" data-prev><span>رجوع</span></button><button class="bt" type="button" data-next><span>التالي</span></button></div></fieldset>
    <fieldset class="bk-p" data-p="2" hidden><legend>3. بياناتك</legend>
      <label><span>الاسم الكامل</span><input name="name" autocomplete="name" required maxlength="80"></label>
      <label><span>رقم الهاتف</span><input name="phone" type="tel" inputmode="tel" autocomplete="tel" required maxlength="20" dir="ltr"></label>
      <label><span>ملاحظة (اختياري)</span><input name="note" maxlength="300" placeholder="مثلًا: ألم في ضرس من يومين"></label>
      <input name="website" class="hp" tabindex="-1" autocomplete="off" aria-hidden="true">
      <p class="sum" data-sum></p>
      <div class="bk-nav"><button class="bt ghost" type="button" data-prev><span>رجوع</span></button><button class="bt big" type="submit"><span>تأكيد طلب الموعد</span></button></div></fieldset>
    <p class="err" data-err role="alert" hidden></p>
  </form></div></section>`;
}

function home(s) { return hero(s) + care(s) + cases(s) + doctor(s) + reels(s) + calm(s) + faq(s) + book(s); }

// صفحة العلاج: النص الكامل والحالة اللي كتخصو (إلا كاينة) والحجز مختار فيه هاد العلاج
function product(s, p) {
  const d = s.d, base = `/wakala/s/${s.slug}`, c = d.cases.find(x => x.svc === p.id);
  return `<section class="svc"><div class="wrap svc-in">
  <div class="svc-t"><nav class="crumbs"><a href="${base}">الرئيسية</a><span>/</span><a href="${base}#care">العلاجات</a></nav>
    <h1>${esc(p.name)}</h1><p class="lead">${esc(p.long)}</p><p class="mute">المدة: ${esc(p.dur)}</p>
    <div class="ctas"><a class="bt big" href="#book" data-ev="Contact"><span>احجز لهذا العلاج</span></a></div></div>
  <div class="svc-v">${c ? ba(s, c, true) + `<p class="cap">حالة حقيقية من عمل الطبيبة: ${esc(c.title)}.</p>` : `<figure class="svc-i">${img(s, p.img, p.name, '', true)}${/^amb-/.test(p.img) ? ill : ''}</figure>`}</div>
</div></section>${faq(s)}${book(s, p.id)}`;
}

function merci(s, o, items) {
  const base = `/wakala/s/${s.slug}`, it = items[0] || {}, b = s.d.brand;
  return `<section class="merci"><div class="wrap narrow merci-in">
  <div class="seal" aria-hidden="true">${tooth('seal-t')}<svg class="seal-c" viewBox="0 0 100 100"><path d="M30 52l13 13 27-29"/></svg></div>
  <h1>وصلنا طلب موعدك</h1><p class="lead">شكرًا ${esc(o.name)}. سنتصل بك على الرقم <bdi dir="ltr">${esc(o.phone)}</bdi> لتأكيد الموعد.</p>
  <dl class="facts"><div><dt>العلاج</dt><dd>${esc(it.name || '')}</dd></div><div><dt>الوقت المطلوب</dt><dd dir="ltr">${esc(it.size || '')}</dd></div><div><dt>رقم الطلب</dt><dd>${o.id}</dd></div></dl>
  ${b.whatsapp ? `<p><a class="bt" href="https://wa.me/${esc(b.whatsapp)}" target="_blank" rel="noopener" data-ev="Contact"><span>راسلنا على واتساب</span></a></p>` : ''}
  <p><a class="bt ghost" href="${base}"><span>العودة إلى الموقع</span></a></p></div></section>`;
}

module.exports = { shell, home, product, merci };
