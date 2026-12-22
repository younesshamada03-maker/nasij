'use strict';
// الصفحة الرئيسية ديال الأفيليت: قصة بالساعة بحال dropify (موديل ← صفحة ← إعلانات ← فلوس)،
// نافذة كتبني الصفحة بحال xpage، والكتالوغ الحقيقي. التصاور ديال الموديلات حقيقية من الكتالوغ.
const { q, setting, num } = require('./db');
const { h, layout, logo } = require('./ui');
const I = require('./i18n');

const DROP = 'https://dropify.shop/assets/'; // صور مؤقتة للتجربة، كتبدل من بعد
const M = n => `/static/media/aff/${n}.jpg`;

function models() {
  return q.all(`SELECT p.id, p.name, p.wholesale_price, p.suggested_price,
      (SELECT c.id FROM creatives c WHERE c.product_id = p.id AND c.kind = 'image' ORDER BY c.id LIMIT 1) img,
      (SELECT COALESCE(SUM(v.stock),0) FROM variants v WHERE v.product_id = p.id) stock
    FROM products p WHERE p.status = 'active' AND p.owner_type = 'factory' ORDER BY p.id DESC LIMIT 8`).filter(p => p.img);
}

function home(req) {
  const name = h(setting('platform_name'));
  const every = num('payout_interval_days') || 2;
  const fee = Number(setting('default_delivery_fee')) || 35;
  const ms = models();
  const ex = ms[0] || { name: 'بانشو بالياقة ديال الفرو', wholesale_price: 160, suggested_price: 299 };
  const price = ex.suggested_price || 299, profit = Math.max(0, price - ex.wholesale_price - fee);
  const join = '/join/marketer';

  const scenes = [
    { t: 'الإثنين 09:12', d: 'النهار 1 · ختاريتي موديل', img: M('hero') },
    { t: 'الإثنين 09:16', d: 'النهار 1 · التصاور والصفحة', img: M('s2') },
    { t: 'الإثنين 09:24', d: 'النهار 1 · الإعلانات', img: M('s3') },
    { t: 'الخميس 17:40', d: 'النهار 4 · الفلوس', img: M('s4') },
  ];

  const story = `<section class="hx" data-hx>
  <div class="hx-pin">
    <div class="hx-bgs">${scenes.map((s, i) => `<div class="hx-bg${i ? '' : ' on'}" data-i="${i}" style="background-image:url('${s.img}')"></div>`).join('')}<div class="hx-shade"></div></div>
    <div class="hx-clock" data-clock><b>${scenes[0].t}</b><small>${scenes[0].d}</small></div>
  </div>
  <div class="hx-steps">
    <article class="hx-step hx-hero on" data-i="0">
      <span class="hx-k">TAJER AI · للبيع بالخلاص عند الاستلام فالمغرب</span>
      <h1><span>ختار موديل.</span><em>وخود مشروع.</em></h1>
      <p>تصاور جداد، صفحة بيع، فيديو إعلان، تأكيد وتوصيل. كلشي بالذكاء الاصطناعي، والسلعة عند المعمل.</p>
      <a class="hx-box" href="${join}"><span class="hx-ic">✦</span><span class="hx-ph">ختار موديل من الكتالوغ وبرك «طلق»</span><span class="hx-go">طلق دابا</span></a>
      <small class="hx-scroll">↓ نزل، وشوف كيفاش الموديل كيولي مبيعات</small>
    </article>
    <article class="hx-step" data-i="1">
      <span class="hx-k">التصاور والصفحة</span>
      <h2>شي دقايق من بعد، عندك صفحة بيع.</h2>
      <p>4 تصاور جداد ديال الموديل خاصين بيك، صفحة بالدارجة فيها المقاسات والألوان، وفورم صغير كيعمرو الزبونة فـ 20 ثانية.</p>
      <div class="hx-phone"><div class="hx-scr"><img src="${M('s2')}" alt=""><div class="hx-lp"><b>${h(ex.name)}</b><span>${price} درهم · الخلاص ملي توصلك</span><i>طلبي دابا</i></div></div></div>
    </article>
    <article class="hx-step" data-i="2">
      <span class="hx-k">الإعلانات</span>
      <h2>ومن بعدها، الإعلان واجد.</h2>
      <p>فيديو عمودي بالنوع اللي ختاريتي: بيع، تعريف ولا فيرال، ونص الإعلان بلا كلمات كتسد الحساب. كتطلقهم من الحساب ديالك.</p>
      <div class="hx-ads">
        <figure><img src="${M('s3')}" alt=""><figcaption><b>${name}</b><span>Instagram · Reels</span><i>طلبي دابا</i></figcaption></figure>
        <figure><video src="${DROP}9659fa4d040dc219d07ab9204ab85c91.mp4" autoplay muted loop playsinline poster="${M('m6')}"></video><figcaption><b>${name}</b><span>TikTok</span><i>طلبي دابا</i></figcaption></figure>
        <figure><img src="${M('m3')}" alt=""><figcaption><b>${name}</b><span>Snapchat</span><i>طلبي دابا</i></figcaption></figure>
      </div>
    </article>
    <article class="hx-step" data-i="3">
      <span class="hx-k">التأكيد والتوصيل</span>
      <h2>من بعد أيام، الفلوس فالحساب.</h2>
      <p>كنعيطو للزبونة، كنغلفو، كنصيفطو مع شركة التوصيل، وهي كتخلص عند الباب. الربح ديالك كيدخل للرصيد، والسحب كل ${every} أيام.</p>
      <div class="hx-wallet"><small>مثال على طلبية وحدة</small><div><span>ثمن البيع</span><b>${price} درهم</b></div><div><span>ثمن الجملة</span><b>− ${ex.wholesale_price} درهم</b></div><div><span>التوصيل</span><b>− ${fee} درهم</b></div><div class="t"><span>الربح ديالك</span><b>${profit} درهم</b></div></div>
      <a class="btn lg" href="${join}">حل حساب بائع</a>
    </article>
  </div>
</section>`;

  const cat = ms.length ? `<section class="hs" id="models"><div class="hs-in">
  <div class="hs-h"><span class="hs-k">01 · الكتالوغ</span><h2>موديلات واجدين، بالستوك ديال بصح.</h2><p>كل موديل عند المعمل بالمقاسات والألوان. المقاس اللي سالا كيتسد بوحدو، وما كتشري حتى حبة.</p></div>
  <div class="hs-grid">${ms.map(p => `<a class="hs-card" href="${join}"><img src="/pub/img/${p.img}" alt="${h(p.name)}" loading="lazy"><div><b>${h(p.name)}</b><span>الجملة ${p.wholesale_price} درهم${p.suggested_price ? ` · كيتباع ${p.suggested_price}` : ''}</span><i>طلق</i></div></a>`).join('')}</div>
</div></section>` : '';

  const build = `<section class="hs dark" id="how"><div class="hs-in hb">
  <div class="hb-copy"><span class="hs-k">02 · الإطلاق بكليكة</span><h2>برك «طلق».<br><em>والوكلاء كيخدمو قدامك.</em></h2>
    <ol class="hb-steps" data-hb>
      <li class="on"><b><i>1</i>الصور</b><span>4 تصاور جداد ديال الموديل، كيبانو وحدة بوحدة.</span></li>
      <li><b><i>2</i>صفحة البيع</b><span>النص بالدارجة، المقاسات والألوان، والفورم.</span></li>
      <li><b><i>3</i>فيديو الإعلان</b><span>9:16، بالنوع اللي ختاريتي، ونص الإعلان.</span></li>
      <li><b><i>4</i>النشر والبيكسل</b><span>الرابط واجد، وPurchase كيتسجل فصفحة الشكر.</span></li>
    </ol><a class="btn lg" href="${join}">جرب بموديل</a></div>
  <div class="hb-win"><div class="hb-bar"><i></i><i></i><i></i><span>${name}</span><b class="hb-live">مباشر</b></div>
    <div class="hb-body">
      <div class="hb-frames">${['m1', 'm2', 'm4', 'm6'].map((n, i) => `<div class="hb-fr" style="--d:${i}"><img src="${M(n)}" alt=""></div>`).join('')}</div>
      <div class="hb-lp"><div class="hb-lp-img"><img src="${M('m7')}" alt=""></div><div class="hb-lp-t"><b>${h(ex.name)}</b><span>${price} درهم</span><div class="hb-sz"><i>S</i><i class="on">M</i><i>L</i><i class="off">XL</i></div><em>طلبي دابا · ${price} درهم</em></div></div>
    </div>
    <div class="hb-foot"><span class="hb-dot"></span><span data-hb-say>كنصاوبو التصاور الجداد…</span></div>
  </div>
</div></section>`;

  const ops = `<section class="hs" id="ops"><div class="hs-in">
  <div class="hs-h"><span class="hs-k">03 · من بعد الطلبية</span><h2>نتا جيب الطلبيات. حنا نكملو.</h2></div>
  <div class="ho">${[
    ['التأكيد', 'فريق كيعيط للزبونة ويأكد المقاس والعنوان قبل ما تخرج السلعة.'],
    ['التغليف', 'المخزن كيغلف ويطبع الملصق، والستوك كينقص بوحدو.'],
    ['التوصيل', 'كتخرج مع شركة التوصيل لكاع المدن، والزبونة كتخلص عند الباب.'],
    ['الفلوس', `الربح كيدخل للرصيد ملي توصل الطلبية، والسحب كل ${every} أيام للحساب البنكي. والمرتجع ما كيتخصم عليك.`],
  ].map(([t, d], i) => `<div class="ho-c"><span>0${i + 1}</span><h3>${t}</h3><p>${d}</p></div>`).join('')}</div>
</div></section>`;

  const faq = [
    ['واش خاصني نشري السلعة؟', 'لا. السلعة عند المعمل، ونتا كتختار ثمن البيع فوق ثمن الجملة، والفرق ديالك.'],
    ['شحال كيتخلص الإطلاق؟', 'الثمن كيبان تحت الزر قبل ما تبرك. ما كيتخصم والو حتى توافق.'],
    ['الإعلانات من حسابي ولا من عندكم؟', 'من الحساب الإعلاني ديالك. كنعطيوك الفيديو والنص والرابط، والبيكسل ديالك كيكون فالصفحة.'],
    ['فوقاش كيوصلني الربح؟', `ملي الطلبية توصل وتتخلص، الربح كيدخل للرصيد، والسحب كل ${every} أيام.`],
    ['والمرتجع؟', 'المرتجع ما كيتخصم عليك والو.'],
  ];
  const body = `<div class="hm">
<header class="hm-nav"><div class="hm-nav-in"><a class="hm-brand" href="/">${logo()}<b>${name}</b></a>
  <nav class="hm-links"><a href="#models">الموديلات</a><a href="#how">كيفاش كتخدم</a><a href="#ops">التأكيد والتوصيل</a><a href="#faq">الأسئلة</a></nav>
  <div class="hm-r"><a class="hm-login" href="/login">دخول</a><a class="hm-cta" href="${join}">بدا فابور</a></div></div></header>
${story}
${cat}
${build}
${ops}
<section class="hs" id="faq"><div class="hs-in hq"><div><span class="hs-k">الأسئلة</span><h2>عندك سؤال؟</h2></div><div>${faq.map(([a, b], i) => `<details${i ? '' : ' open'}><summary>${a}</summary><p>${b}</p></details>`).join('')}</div></div></section>
<section class="hf"><div class="hs-in"><h2>دورك دابا.<br><em>ختار موديل وطلقو.</em></h2><a class="btn lg" href="${join}">حل حساب بائع</a><small>الحساب فابور، وكتشوف الثمن قبل أي إطلاق.</small></div></section>
<footer class="hm-foot"><div class="hs-in"><a class="hm-brand" href="/">${logo()}<b>${name}</b></a><a href="/for/factory">عندك معمل؟ زيد الموديلات ديالك</a><span>© ${new Date().getFullYear()} ${name}</span>${I.switcher(req, 'hm-lsw')}</div></footer>
</div>
<script>(function(){
var st=[].slice.call(document.querySelectorAll('.hx-step')),bg=[].slice.call(document.querySelectorAll('.hx-bg')),ck=document.querySelector('[data-clock]'),S=${JSON.stringify(scenes.map(s => [s.t, s.d]))};
if('IntersectionObserver' in window){var io=new IntersectionObserver(function(es){es.forEach(function(e){if(!e.isIntersecting)return;var i=+e.target.getAttribute('data-i');st.forEach(function(x){x.classList.toggle('on',x===e.target)});bg.forEach(function(b,j){b.classList.toggle('on',j===i)});ck.innerHTML='<b>'+S[i][0]+'</b><small>'+S[i][1]+'</small>';ck.classList.remove('tick');void ck.offsetWidth;ck.classList.add('tick')})},{threshold:.45});st.forEach(function(x){io.observe(x)})}
var hb=[].slice.call(document.querySelectorAll('[data-hb] li')),say=document.querySelector('[data-hb-say]'),win=document.querySelector('.hb-win'),T=['كنصاوبو التصاور الجداد…','كنكتبو صفحة البيع بالدارجة…','كنحركو التصويرة لفيديو عمودي…','الصفحة منشورة والبيكسل خدام ✓'],k=0;
if(hb.length)setInterval(function(){k=(k+1)%4;hb.forEach(function(x,j){x.classList.toggle('on',j===k)});say.textContent=T[k];win.setAttribute('data-s',k)},2600);
})();</script>`;
  const ver = require('./assetver');
  const head = `<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Readex+Pro:wght@400;600;700;800&display=swap"><link rel="stylesheet" href="/static/home-aff.css?v=${ver}">`;
  return layout(req, setting('platform_name'), body, { bodyClass: 'hm-page', head });
}
module.exports = { home };
