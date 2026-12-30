'use strict';
// الواجهة ديال الملابس بحال فيديوهات الديمو: كحلة، تصويرة حقيقية، 4 خطوات، الحاسبة والكتالوغ الحقيقي.
// كل رقم كيتحسب من الكتالوغ والإعدادات الحقيقية. القديمة باقية فـ homeaff.js.
const { q, setting, num } = require('./db');
const { h, layout } = require('./ui');

const M = n => `/static/media/aff/${n}.jpg`;
const ICO = {
  spark: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/>',
  grid: '<path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z"/>',
  mega: '<path d="M3 10v4h4l6 4V6L7 10zM16 9a4 4 0 0 1 0 6"/>',
  truck: '<path d="M1 5h13v11H1zM14 9h4l4 4v3h-8z"/><circle cx="5" cy="18" r="2"/><circle cx="18" cy="18" r="2"/>',
  box: '<path d="M3 7l9-4 9 4-9 4-9-4zM3 7v10l9 4 9-4V7M12 11v10"/>',
  wallet: '<path d="M4 7h15a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a2 2 0 0 1 2-2h11"/><path d="M16 13.5h2"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7"/>',
  send: '<path d="M21 3L3 10.5l7 2.5 2.5 7z"/><path d="M10 13l4-4"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
};
const ic = (n, c = '') => `<svg class="ic ${c}" viewBox="0 0 24 24" aria-hidden="true">${ICO[n] || ''}</svg>`;

function home(req) {
  const name = h(setting('platform_name'));
  const days = num('payout_interval_days') || 2, every = days === 2 ? '48 ساعة' : `${days} أيام`;
  const casa = q.get("SELECT delivery_fee f FROM cities WHERE name IN ('الدار البيضاء','Casablanca') AND delivery_fee > 0 LIMIT 1");
  const fee = casa ? Number(casa.f) : (Number(setting('default_delivery_fee')) || 35);
  const nCities = q.get("SELECT COUNT(*) n FROM cities WHERE COALESCE(market,'MA') = 'MA'").n;
  const ms = q.all(`SELECT p.id, p.name, p.wholesale_price, p.suggested_price,
      (SELECT id FROM creatives c WHERE c.product_id = p.id AND c.kind = 'image' ORDER BY id LIMIT 1) img
    FROM products p WHERE p.status = 'active' AND p.owner_type = 'factory' AND EXISTS (SELECT 1 FROM creatives c2 WHERE c2.product_id = p.id AND c2.kind = 'image') ORDER BY p.tested DESC, p.id DESC LIMIT 8`).filter(p => p.img);
  const ex = ms.find(p => p.suggested_price) || null;
  const join = '/join/marketer';
  const calc = ex ? (() => {
    const pr = Math.round(ex.suggested_price), wh = Math.round(ex.wholesale_price), net = pr - wh - fee;
    return `<div class="dl-sec" id="calc"><div class="dl-calc"><div><h2>حسب الربح ديالك قبل ما تبدا</h2><p class="dl-sub">مثال من الكتالوغ دابا: <b>${h(ex.name)}</b> واصل لزبونة فالدار البيضاء.</p></div>
    <div>${[['ثمن البيع المقترح', pr], ['ثمن الجملة', '− ' + wh], ['التوصيل (الدار البيضاء)', '− ' + fee]].map(([a, b]) => `<div class="dl-row"><span>${a}</span><b class="dl-num">${b}</b></div>`).join('')}
    <div style="margin-top:12px"><span class="dl-mute">الربح ديالك فكل كولي توصل، قبل الإعلانات</span><div class="dl-tot dl-grad">${net} درهم</div><span class="dl-mute">المرتجع ما كيتخصم عليك والو.</span></div></div></div></div>`;
  })() : '';
  const steps = [
    ['grid', 'ختار الموديل', 'معامل مغربية بثمن الجملة، والربح ديالك كيبان قبل ما تبدا.'],
    ['spark', 'الـ agent AI كيبني كلشي', 'تصاور حقيقية، صفحة بيع بالدارجة، فيديوهات وبيكسل واجد.'],
    ['mega', 'إعلانات بالقواعد', 'تيك توك، ميتا وسناب. الإعلان اللي ما كيحترمش القواعد كيتوقف.'],
    ['truck', 'حنا كنأكدو ونوصلو، ونتا كتخلص', `التأكيد بالواتساب، التوصيل لـ ${nCities} مدينة، والخلاص كل ${every}.`],
  ];
  const faq = [
    ['واش خاصني خبرة؟', 'لا. الخبرة ديالنا فالبيع بالخلاص عند الاستلام حطيناها فالوكيل: التصاور، الكتابة، الصفحة، البيكسل والتأكيد. نتا كتختار الموديل والثمن.'],
    ['واش خاصني نشري السلعة؟', 'لا. السلعة عند المعمل، ونتا كتختار ثمن البيع فوق ثمن الجملة، والفرق ديالك.'],
    ['واش خاصني Shopify ولا YouCan؟', 'لا. الصفحة كتكون عندنا بسمية المتجر ديالك، والطلبيات كيدخلو مباشرة للتأكيد.'],
    ['الإعلانات من حسابي ولا من عندكم؟', 'من الحساب الإعلاني ديالك، والبيكسل ديالك كيكون فالصفحة. الحملات كيتوجدو موقفين، وما كيتطلقو حتى توافق نتا.'],
    ['فوقاش كيوصلني الربح؟', `ملي الطلبية توصل وتتخلص، الربح كيدخل للرصيد، والفلوس كتوصلك كل ${every}.`],
  ];
  const body = `<div class="dl">
<nav class="dl-nav"><a class="dl-logo" href="/"><i>✦</i><div>${name}<small>قسم الملابس</small></div></a>
  <div class="dl-links"><a href="#steps">كيفاش كيخدم</a><a href="#models">الموديلات</a><a href="#calc">الربح</a><a href="#faq">الأسئلة</a></div>
  <div class="dl-acts"><a class="dl-btn ghost sm" href="/login">دخول</a><a class="dl-btn sm" href="${join}">بدا فابور</a></div></nav>
<div class="dl-wrap">
 <section class="dl-hero"><div>
  <span class="dl-tag"><i></i>الـ <bdi>agent AI</bdi> ديالك خدام 24/24</span>
  <h1>المتجر ديالك ديال الحوايج <span class="dl-grad">كيبنيه الـ <bdi>agent AI</bdi></span> فدقايق</h1>
  <p class="dl-lead">ختار موديل من المعامل ديالنا، والوكيل كيصاوب التصاور وصفحة البيع والفيديوهات، والإعلانات بقواعد واضحة. حنا كنأكدو الطلبيات، كنوصلوها وكنجمعو الفلوس، والربح ديالك كيوصلك كل ${every}.</p>
  <div class="dl-ctas"><a class="dl-btn" href="${join}">حل الحساب ديالك فابور ${ic('send', 'sm')}</a><a class="dl-btn ghost" href="#steps">شوف كيفاش كيخدم</a></div>
  <div class="dl-trust">${['بلا رأسمال', 'بلا ستوك', `الخلاص كل ${every}`].map(x => `<span>${ic('check', 'sm')}${x}</span>`).join('')}</div></div>
  <div class="dl-hvis"><img src="${M('hero')}" alt="" fetchpriority="high">
   <div class="dl-chip c1"><span class="dl-dot">${ic('spark')}</span><div><b>الوكيل خدام</b><span>تصاور + صفحة بيع</span></div></div>
   <div class="dl-chip c2"><span class="dl-dot g">${ic('box')}</span><div><b>التوصيل</b><span>${nCities} مدينة فالمغرب</span></div></div>
   <div class="dl-chip c3"><span class="dl-dot v">${ic('wallet')}</span><div><b>الخلاص</b><span>كل ${every}</span></div></div></div>
 </section>
 <section class="dl-sec" id="steps"><h2>4 خطوات، والوكيل كيدير الباقي</h2><p class="dl-sub">من اختيار الموديل حتى الفلوس فالحساب البنكي، كلشي فداشبورد وحدة.</p>
  <div class="dl-steps">${steps.map((s, i) => `<div class="dl-stp"><span class="n">0${i + 1}</span><span class="dl-dot ${['', 'v', 'g', ''][i]}">${ic(s[0])}</span><h3>${s[1]}</h3><p>${s[2]}</p></div>`).join('')}</div></section>
 ${ms.length ? `<section class="dl-sec" id="models"><h2>موديلات واجدين تبيعهم اليوم</h2><p class="dl-sub">ثمن الجملة من المعامل، والربح محسوب على ثمن البيع المقترح قبل الإعلانات.</p>
  <div class="dl-cat">${ms.map(p => `<a class="dl-pc" href="${join}"><div class="im"><img src="/pub/img/${p.img}" alt="${h(p.name)}" loading="lazy"></div><div class="bd"><b>${h(p.name)}</b><div class="pr"><span>الجملة ${Math.round(p.wholesale_price)}</span>${p.suggested_price ? `<span>+${Math.max(0, Math.round(p.suggested_price - p.wholesale_price - fee))} ربح</span>` : ''}</div></div></a>`).join('')}</div></section>` : ''}
 ${calc}
 <section class="dl-sec" id="faq"><h2>الأسئلة</h2><div class="dl-faq">${faq.map(([a, b], i) => `<details${i ? '' : ' open'}><summary>${a}${ic('plus', 'sm')}</summary><p>${b}</p></details>`).join('')}</div></section>
 <div class="dl-foot"><h2>واجد لأول بيعة؟</h2><a class="dl-btn" href="${join}">حل الحساب ديالك فابور</a></div>
</div></div>`;
  return layout(req, 'بيع الحوايج بلا رأسمال', body, { head: `<link rel="stylesheet" href="/static/home-dk.css?v=${require('./assetver')}">`, bodyClass: 'dlb' });
}

module.exports = { home };
