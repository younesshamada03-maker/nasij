'use strict';
// الواجهة العامة الجديدة (2026-12-21): متحركة، قصيرة، واضحة. بثلاث لغات.
// الصور والفيديوهات: كل خانة media كتقرا ملف من public/media/<slot>.(mp4|jpg|webp) إلا كان،
// وإلا كتبان واجهة متحركة مرسومة بالكود. ما كاين حتى ميديا مأخوذة من مواقع أخرى.
const fs = require('fs');
const path = require('path');
const { setting } = require('./db');
const { h, layout, logo } = require('./ui');
const I = require('./i18n');
const LP = require('./landing');

const MEDIA_DIR = path.join(__dirname, '..', 'public', 'media');
let PEX = {};
if (!process.env.NO_PEX) try { PEX = JSON.parse(fs.readFileSync(path.join(MEDIA_DIR, 'pexels.json'), 'utf8')); } catch {}
function pexels(id) {
  const base = `https://videos.pexels.com/video-files/${id}/${id}-`;
  const srcs = [];
  for (const r of ['hd_1920_1080', 'hd_1280_720']) for (const f of [25, 30, 24, 50, 60]) srcs.push(`<source src="${base}${r}_${f}fps.mp4" type="video/mp4">`);
  return `<video class="ai-vid" autoplay muted loop playsinline preload="metadata" poster="https://images.pexels.com/videos/${id}/pexels-photo-${id}.jpeg?auto=compress&cs=tinysrgb&w=1600">${srcs.join('')}</video>`;
}
function media(slot) {
  if (Number(PEX[slot])) return pexels(Number(PEX[slot]));
  for (const ext of ['mp4', 'webm']) if (fs.existsSync(path.join(MEDIA_DIR, `${slot}.${ext}`))) {
    const poster = ['jpg', 'webp'].find(e => fs.existsSync(path.join(MEDIA_DIR, `${slot}.${e}`)));
    return `<video class="ai-vid" autoplay muted loop playsinline preload="metadata"${poster ? ` poster="/static/media/${slot}.${poster}"` : ''}><source src="/static/media/${slot}.${ext}" type="video/${ext}"></video>`;
  }
  for (const ext of ['webp', 'jpg', 'png']) if (fs.existsSync(path.join(MEDIA_DIR, `${slot}.${ext}`))) return `<img class="ai-img" src="/static/media/${slot}.${ext}" alt="" loading="lazy">`;
  return '';
}

const arrow = '<span class="ai-arr" aria-hidden="true"><svg viewBox="0 0 16 16" width="14" height="14"><path d="M5 11 11 5M6 5h5v5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></span>';
const tick = '<svg class="ai-tick" viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><path d="m3.5 8.5 3 3 6-7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const btn = (href, label, cls = '') => `<a class="ai-btn ${cls}" href="${href}"><span>${label}</span>${arrow}</a>`;

// ───── رسومات متحركة بالكود (خلفيات الخانات اللي ما فيهاش ميديا بعد) ─────
function mock(kind, X) {
  const DH = X('د.م', 'درهم', 'MAD');
  switch (kind) {
    case 'pick': return `<div class="mk mk-pick"><div class="mk-h">${X('الكتالوج', 'الكتالوغ', 'Catalog')}</div>
      <div class="mk-grid">${[['👗', X('عباية «لورا»', 'عباية «لورا»', '“Lora” abaya'), 149, 1], ['🧥', X('معطف صوف', 'كبوط صوف', 'Wool coat'), 210], ['🧴', X('سيروم أركان', 'سيروم أركان', 'Argan serum'), 89], ['🍯', X('عسل جبلي', 'عسل الجبل', 'Mountain honey'), 120]].map(p => `<div class="mk-prod${p[3] ? ' on' : ''}"><i>${p[0]}</i><b>${p[1]}</b><span>${p[2]} ${DH}</span></div>`).join('')}</div>
      <div class="mk-row"><span>${X('المخزون', 'الستوك', 'Stock')}</span><b>S · M · L — 25</b></div>
      <div class="mk-cta">${X('أطلق هذا المنتج', 'طلق هاد المنتج', 'Launch this product')} ✨</div></div>`;
    case 'gen': return `<div class="mk mk-gen"><div class="mk-h"><span class="ai-dot"></span>${X('الذكاء الاصطناعي يصنع…', 'الذكاء الاصطناعي كيصاوب…', 'AI is creating…')}</div>
      <div class="mk-shots">${[1, 2, 3, 4].map(i => `<span class="sh s${i}"></span>`).join('')}<span class="sh vid">▶ 9:16</span></div>
      <ul class="mk-todo"><li class="d">${tick}${X('4 صور جديدة خاصة بك', '4 تصاور جداد خاصين بيك', '4 new photos, just for you')}</li><li class="d">${tick}${X('فيديو قصير للإعلان', 'فيديو قصير للإعلان', 'A short ad video')}</li><li>${X('صفحة البيع', 'صفحة البيع', 'Sales page')}</li></ul></div>`;
    case 'page': return `<div class="mk mk-page"><div class="mk-phone"><div class="mk-notch"></div><div class="mk-lp"><div class="mk-lp-img">👗</div><b>${X('عباية «لورا»', 'عباية «لورا»', '“Lora” abaya')}</b><div class="mk-sz"><span>S</span><span class="on">M</span><span>L</span></div><div class="mk-price">249 ${DH}</div><div class="mk-form"><i></i><i></i></div><div class="mk-buy">${X('اطلب الآن · الدفع عند الاستلام', 'طلب دابا · خلص عند الاستلام', 'Order now · Pay on delivery')}</div></div></div>
      <div class="mk-ads">${['Meta', 'TikTok', 'Snapchat'].map((p, i) => `<span style="--i:${i}">${p} <em>${X('جاهز', 'واجد', 'ready')}</em></span>`).join('')}</div></div>`;
    case 'chat': return `<div class="mk mk-chat"><div class="mk-wa"><b>${X('وكيل واتساب', 'وكيل واتساب', 'WhatsApp agent')}</b><small>${X('متصل', 'متصل', 'online')}</small></div>
      <div class="mk-msgs" data-chat>
        <p class="o">${X('سلام سارة 👋 طلبيتك: عباية «لورا» مقاس M، 249 درهم، الدفع عند الاستلام. نأكدو؟', 'سلام سارة 👋 الطلبية ديالك: عباية «لورا» مقاس M، 249 درهم، خلص عند الاستلام. نأكدو؟', 'Hi Sara 👋 Your order: “Lora” abaya, size M, 249 MAD, pay on delivery. Confirm?')}</p>
        <p class="i">${X('نعم، وزيدي واحدة بلون آخر', 'واخا، وزيدي وحدة بلون آخر', 'Yes, and add one in another colour')}</p>
        <p class="o">${X('تمام ✓ زدت الثانية بخصم 10٪. المجموع 473 درهم. الطلبية مؤكدة.', 'تمام ✓ زدت الثانية بـ 10٪ أقل. المجموع 473 درهم. الطلبية مأكدة.', 'Done ✓ Second one added at 10% off. Total 473 MAD. Order confirmed.')}</p>
      </div><div class="mk-tag">${tick}${X('مؤكدة', 'مأكدة', 'Confirmed')} · +1 ${X('قطعة', 'قطعة', 'item')}</div></div>`;
    case 'ship': return `<div class="mk mk-ship"><div class="mk-h">${X('مسار الطلبية', 'الطريق ديال الطلبية', 'Order journey')}</div>
      <ol class="mk-line">${[X('مؤكدة', 'مأكدة', 'Confirmed'), X('مغلّفة · الملصق مطبوع', 'مغلفة · الملصق مطبوع', 'Packed · label printed'), X('في الطريق', 'فالطريق', 'On the way'), X('سُلّمت · الدفع عند الباب', 'توصلات · خلصات عند الباب', 'Delivered · paid at the door')].map((s, i) => `<li style="--i:${i}">${s}</li>`).join('')}</ol></div>`;
    case 'pay': return `<div class="mk mk-pay"><div class="mk-h">${X('رصيدك', 'الرصيد ديالك', 'Your balance')}</div><div class="mk-big"><b data-count="1280">1280</b> ${DH}</div>
      <div class="mk-row"><span>${X('الطلبيات المسلّمة', 'الطلبيات اللي توصلات', 'Delivered orders')}</span><b>10</b></div><div class="mk-row"><span>${X('المرتجع', 'المرتجع', 'Returns')}</span><b>0 ${DH}</b></div>
      <div class="mk-cta">${X('اسحب أرباحك', 'سحب الأرباح', 'Withdraw')}</div><small class="mk-note">${X('مثال للتوضيح', 'مثال للتوضيح', 'Illustrative example')}</small></div>`;
    case 'ads': return `<div class="mk mk-ads2"><div class="mk-h">Autopilot</div>
      <svg class="mk-chart" viewBox="0 0 300 110" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="g1" x1="0" x2="1"><stop offset="0" stop-color="#7C3AED"/><stop offset="1" stop-color="#06B6D4"/></linearGradient></defs><path class="ln" d="M0 92 C40 88 60 70 90 74 S140 46 170 50 S230 22 300 14" fill="none" stroke="url(#g1)" stroke-width="3" stroke-linecap="round"/></svg>
      <ul class="mk-acts"><li>${tick}${X('إيقاف إعلان خاسر', 'توقيف إعلان خاسر', 'Paused a losing ad')}</li><li>${tick}${X('نسخة جديدة من الرابح', 'نسخة جديدة من الرابح', 'New version of the winner')}</li><li class="w">${X('رفع الميزانية +20٪ · ينتظر موافقتك', 'تزيد الميزانية +20٪ · كيتسنى الموافقة ديالك', 'Budget +20% · waiting for your yes')}</li></ul></div>`;
    case 'stock': return `<div class="mk mk-stock"><div class="mk-h">${X('المخزون لكل مقاس ولون', 'الستوك لكل مقاس ولون', 'Stock per size and colour')}</div>${[['S', 25], ['M', 18], ['L', 9], ['XL', 0]].map(([s, n], i) => `<div class="mk-bar" style="--v:${n / 25};--i:${i}"><span>${s}</span><i></i><b>${n || X('نفد · موقوف تلقائياً', 'سالا · توقف بوحدو', 'sold out · auto-blocked')}</b></div>`).join('')}</div>`;
    case 'langs': return `<div class="mk mk-langs" data-rot>${[['العربية', 'اطلب الآن · الدفع عند الاستلام'], ['الدارجة', 'طلب دابا · خلص عند الاستلام'], ['English', 'Order now · Pay on delivery']].map((l, i) => `<div class="mk-lg${i ? '' : ' on'}"><small>${l[0]}</small><b>${l[1]}</b></div>`).join('')}</div>`;
    case 'store': return `<div class="mk mk-pick"><div class="mk-h">${X('متجر التعاونية', 'المتجر ديال التعاونية', 'Cooperative store')}</div><div class="mk-grid">${[['🫒', X('زيت أركان', 'زيت أركان', 'Argan oil'), 180, 1], ['🍯', X('عسل', 'عسل', 'Honey'), 120], ['🌰', X('أملو', 'أملو', 'Amlou'), 95], ['🧼', X('صابون بلدي', 'صابون بلدي', 'Black soap'), 40]].map(p => `<div class="mk-prod${p[3] ? ' on' : ''}"><i>${p[0]}</i><b>${p[1]}</b><span>${p[2]} ${DH}</span></div>`).join('')}</div><div class="mk-cta">${X('رابط متجرك جاهز', 'الرابط ديال المتجر واجد', 'Your store link is ready')} ✓</div></div>`;
    case 'posts': return `<div class="mk mk-chat"><div class="mk-wa"><b>${X('منشور الجمعة', 'منشور الجمعة', 'Friday post')}</b><small>${X('ينتظر موافقتك', 'كيتسنى الموافقة ديالك', 'awaiting your yes')}</small></div><div class="mk-lp-img big">🍽️</div><p class="mk-cap">${X('طاولة لأربعة في الفناء الليلة. احجز على واتساب.', 'طابلة لربعة فالفناء الليلة. حجز فواتساب.', 'A table for four in the courtyard tonight. Book on WhatsApp.')}</p><div class="mk-cta">${X('وافق وانشر', 'وافق ونشر', 'Approve & post')}</div></div>`;
    default: return '';
  }
}
// خانة: ميديا حقيقية إلا كانت، وإلا الرسم المتحرك
const slot = (name, kind, X, cls = '') => { const m = media(name); return `<div class="ai-slot ${cls}${m ? ' has-m' : ''}">${m || mock(kind, X)}</div>`; };

// ───── الكوبي: قصير وواضح ─────
function copy(req, who) {
  const X = (a, d, e) => I.x(req, a, d, e);
  const { A, F, every } = LP.content(req, who);
  const base = {
    join: A.join, home: A.home, title: A.title, go: A.go,
    faq: A.faq, final: A.final, prices: A.prices, calc: A.calc,
  };
  if (who === 'marketer') return Object.assign(base, {
    pill: X('جديد · وكيل واتساب يؤكد الطلبيات وحده', 'جديد · وكيل واتساب كيأكد الطلبيات بوحدو', 'New · a WhatsApp agent that confirms orders'),
    h1a: X('اختر منتجاً.', 'ختار منتج.', 'Pick a product.'),
    h1b: X('واحصل على', 'وخود', 'Get'),
    rot: [X('متجر.', 'متجر.', 'a store.'), X('إعلانات.', 'إعلانات.', 'ads.'), X('زبائن.', 'كليان.', 'customers.'), X('أرباح.', 'أرباح.', 'profit.')],
    sub: X('الصور، الفيديو، صفحة البيع، الإعلان، التأكيد والتوصيل. كلها بالذكاء الاصطناعي، بنقرة واحدة.', 'التصاور، الفيديو، صفحة البيع، الإعلان، التأكيد والتوصيل. كلشي بالذكاء الاصطناعي، بكليكة وحدة.', 'Photos, video, sales page, ads, confirmation and delivery. All by AI, in one click.'),
    prompt: X('أطلق عباية «لورا» بـ 249 درهماً في المغرب', 'طلق عباية «لورا» بـ 249 درهم فالمغرب', 'Launch the “Lora” abaya at 249 MAD in Morocco'),
    promptGo: X('أطلق', 'طلق', 'Launch'),
    checks: [X('بلا مخزون', 'بلا ستوك', 'No stock'), X('التوصيل علينا', 'التوصيل علينا', 'We deliver'), X('الدفع عند الاستلام', 'الخلاص عند الاستلام', 'Cash on delivery')],
    story: [
      [X('الإثنين 09:12', 'الإثنين 09:12', 'Mon 09:12'), X('تختار منتجاً.', 'كتختار منتج.', 'You pick a product.'), X('من كتالوج جاهز، بالمقاسات والمخزون.', 'من كتالوغ واجد، بالمقاسات والستوك.', 'From a ready catalog, with sizes and stock.'), 'pick'],
      [X('09:13', '09:13', '09:13'), X('الذكاء الاصطناعي يصنع الصور والفيديو.', 'الذكاء الاصطناعي كيصاوب التصاور والفيديو.', 'AI makes the photos and video.'), X('جديدة وخاصة بك، ليست صور غيرك.', 'جداد وخاصين بيك، ماشي ديال شي واحد آخر.', 'New and yours, not someone else’s.'), 'gen'],
      [X('09:20', '09:20', '09:20'), X('صفحة البيع والإعلان جاهزان.', 'صفحة البيع والإعلان واجدين.', 'Your page and ads are ready.'), X('Meta وTikTok وSnapchat، تنطلق بموافقتك.', 'Meta وTikTok وSnapchat، كيطلقو بالموافقة ديالك.', 'Meta, TikTok and Snapchat, live on your yes.'), 'page'],
      [X('11:40', '11:40', '11:40'), X('أول طلبية، مؤكدة على واتساب.', 'أول طلبية، مأكدة فواتساب.', 'First order, confirmed on WhatsApp.'), X('بلغة الزبون، مع عرض قطعة ثانية.', 'بلغة الزبون، مع عرض قطعة ثانية.', 'In the buyer’s language, with a second-item offer.'), 'chat'],
      [X('الخميس 17:40', 'الخميس 17:40', 'Thu 17:40'), X('سُلّمت، والدفع عند الباب.', 'توصلات، وخلصات عند الباب.', 'Delivered, paid at the door.'), X('نغلّف ونطبع الملصق ونوصل.', 'كنغلفو، كنطبعو الملصق، وكنوصلو.', 'We pack, label and deliver.'), 'ship'],
      [X('السبت', 'السبت', 'Sat'), X('ربحك في حسابك.', 'الربح ديالك فالحساب.', 'Your profit, in your account.'), X(`سحب ${every}، والمرتجع مجاني.`, `سحب ${every}، والمرتجع فابور.`, `Payouts ${every}. Returns are free.`), 'pay'],
    ],
    storyK: X('مثال: يوم واحد', 'مثال: نهار واحد', 'Example: one day'),
    storyH: X('من منتج إلى ربح، في أيام.', 'من منتج حتى للربح، فأيام.', 'From product to profit, in days.'),
    demo: {
      k: X('الإطلاق بنقرة', 'الإطلاق بكليكة', 'One-click launch'),
      h: [X('اكتب ما تريد.', 'كتب شنو بغيتي.', 'Say what you want.'), X('والذكاء الاصطناعي يبني.', 'والذكاء الاصطناعي كيبني.', 'AI builds it.')],
      steps: [
        [X('اختر المنتج', 'ختار المنتج', 'Pick the product'), X('أو اكتبه بكلماتك.', 'ولا كتبو بالهضرة ديالك.', 'Or describe it in your words.')],
        [X('الصور والفيديو', 'التصاور والفيديو', 'Photos and video'), X('تُصنع لك في دقائق.', 'كيتصاوبو ليك فدقايق.', 'Made for you in minutes.')],
        [X('عدّل بكلمة', 'بدّل بكلمة', 'Edit with a word'), X('«اجعل العنوان أقوى».', '«خلي العنوان أقوى».', '“Make the headline punchier.”')],
        [X('انشر وبِع', 'نشر وبيع', 'Publish and sell'), X('الطلبيات تبدأ بالوصول.', 'الطلبيات كيبداو يوصلو.', 'Orders start coming in.')],
      ],
    },
    bentoK: X('كل شيء في منصة واحدة', 'كلشي فمنصة وحدة', 'Everything in one place'),
    bentoH: [X('أنت تبيع.', 'نتا بيع.', 'You sell.'), X('والباقي يعمل وحده.', 'والباقي كيخدم بوحدو.', 'The rest runs itself.')],
    bento: [
      ['chat', X('وكيل واتساب', 'وكيل واتساب', 'WhatsApp agent'), X('يؤكد، يعرض قطعة ثانية، ويسترجع الطلبات المتروكة.', 'كيأكد، كيعرض قطعة ثانية، وكيرجع الطلبيات المتروكة.', 'Confirms, upsells and recovers abandoned orders.'), 'w2'],
      ['ads', X('Autopilot الإعلانات', 'Autopilot الإعلانات', 'Ads Autopilot'), X('يوقف الخاسر ويقترح تكبير الرابح. الميزانية بموافقتك.', 'كيوقف الخاسر وكيقترح تكبير الرابح. الميزانية بالموافقة ديالك.', 'Pauses losers, suggests scaling winners. Budget on your yes.'), ''],
      ['stock', X('مخزون حقيقي', 'ستوك حقيقي', 'Real stock'), X('لكل مقاس ولون، والنافد يتوقف تلقائياً.', 'لكل مقاس ولون، واللي سالا كيتوقف بوحدو.', 'Per size and colour; sold-out stops itself.'), ''],
      ['ship', X('التأكيد والتوصيل', 'التأكيد والتوصيل', 'Confirmation & delivery'), X('فريق تأكيد، مخزن، وتتبع مباشر.', 'فريق تأكيد، مخزن، وتتبع مباشر.', 'A call team, a warehouse and live tracking.'), ''],
      ['pay', X(`أرباح ${every}`, `أرباح ${every}`, `Paid ${every}`), X('فاتورة مفصّلة لكل سحب.', 'فاتورة مفصلة لكل سحب.', 'A detailed invoice with every payout.'), ''],
      ['langs', X('3 لغات', '3 لغات', '3 languages'), X('العربية والدارجة والإنجليزية، للصفحات والرسائل.', 'العربية والدارجة والإنجليزية، للصفحات والميساجات.', 'Arabic, Darija and English, for pages and messages.'), 'w3'],
    ],
  });
  // باقي الفئات: نفس التصميم بالمحتوى ديالهم
  const kinds = { factory: ['stock', 'pick', 'ship', 'pay'], coop: ['gen', 'store', 'chat', 'pay'], business: ['gen', 'posts', 'chat', 'ads'] }[who] || ['pick', 'gen', 'ship', 'pay'];
  return Object.assign(base, {
    pill: A.badge, h1a: A.h1[0], h1b: A.h1[1], rot: null, sub: A.lead, prompt: A.prompt, promptGo: A.go, checks: A.checks,
    story: A.flow.map((f, i) => [`0${i + 1}`, f[0], f[1], kinds[i] || 'pick']),
    storyK: X('كيف تعمل', 'كيفاش كتخدم', 'How it works'), storyH: A.title,
    sections: A.sections,
  });
}

function page(req, who = 'marketer') {
  const name = h(setting('platform_name'));
  const X = (a, d, e) => I.x(req, a, d, e);
  const { F } = LP.content(req, who);
  const C = copy(req, who);
  const links = [['#story', X('كيف تعمل', 'كيفاش كتخدم', 'How it works')], ...(C.demo ? [['#demo', X('الذكاء الاصطناعي', 'الذكاء الاصطناعي', 'AI')]] : []), ...(C.calc ? [['#calc', X('أرباحك', 'الأرباح', 'Earnings')]] : []), ['#faq', X('الأسئلة', 'الأسئلة', 'FAQ')]];
  const stats = [
    [F.products, '', X('منتج جاهز للبيع', 'منتج واجد للبيع', 'products ready to sell')],
    [F.cities, '', X('مدينة للتوصيل', 'مدينة للتوصيل', 'delivery cities')],
    [F.days, '', X('أيام بين كل سحب', 'أيام بين كل سحب', 'days between payouts')],
    [0, X(' د.م', ' درهم', ' MAD'), X('على المرتجع', 'على المرتجع', 'charged on returns')],
  ];

  const hero = `<section class="ai-hero">
  <div class="ai-hero-bg" aria-hidden="true">${media('hero') || '<div class="ai-aurora"><i></i><i></i><i></i></div><div class="ai-gridbg"></div>'}<div class="ai-shade"></div></div>
  <div class="ai-wrap ai-hero-in">
    <a class="ai-pill rv" href="${C.join}"><b>AI</b><span>${C.pill}</span>${arrow}</a>
    <h1 class="ai-h1 rv"><span class="l1">${C.h1a}</span><span class="l2">${C.h1b}${C.rot ? ` <span class="ai-rot" data-rot-words="${h(JSON.stringify(C.rot))}"><span class="w">${C.rot[0]}</span></span>` : ''}</span></h1>
    <p class="ai-sub rv">${C.sub}</p>
    <a class="ai-prompt rv" href="${C.join}"><span class="ai-spark">✦</span><span class="ai-type" data-type="${h(C.prompt)}">${h(C.prompt)}</span><span class="ai-btn sm light"><span>${C.promptGo}</span>${arrow}</span></a>
    <ul class="ai-checks rv">${C.checks.slice(0, 3).map(c => `<li>${tick}${c}</li>`).join('')}</ul>
    <div class="ai-ctas rv">${btn(C.join, C.go, 'light lg')}<a class="ai-ghost" href="#story"><span class="pl">▶</span>${X('شاهد كيف تعمل', 'شوف كيفاش كتخدم', 'See how it works')}</a></div>
  </div>
  <div class="ai-wrap"><div class="ai-stats rv">${stats.map(s => `<div><b><span data-count="${s[0]}">${s[0]}</span>${s[1]}</b><small>${s[2]}</small></div>`).join('')}</div></div>
</section>`;

  const story = `<section class="ai-story" id="story" data-story>
  <div class="ai-wrap"><div class="ai-head rv"><span class="ai-k">${C.storyK}</span><h2 class="ai-h2">${C.storyH}</h2></div></div>
  <div class="ai-wrap ai-story-in">
    <div class="ai-story-vis" aria-hidden="true"><div class="ai-clock" data-clock>${C.story[0][0]}</div>${C.story.map((s, i) => `<div class="ai-sv${i ? '' : ' on'}" data-i="${i}">${slot('story' + (i + 1), s[3], X)}</div>`).join('')}</div>
    <div class="ai-steps">${C.story.map((s, i) => `<article class="ai-step${i ? '' : ' on'}" data-i="${i}" data-t="${h(s[0])}"><span class="ai-t">${s[0]}</span><h3>${s[1]}</h3><p>${s[2]}</p><div class="ai-step-m">${slot('story' + (i + 1), s[3], X)}</div></article>`).join('')}</div>
  </div>
</section>`;

  const demo = C.demo ? `<section class="ai-sec dark" id="demo"><div class="ai-wrap ai-demo">
  <div class="ai-demo-copy rv"><span class="ai-k">${C.demo.k}</span><h2 class="ai-h2">${C.demo.h[0]}<br><span class="ai-g">${C.demo.h[1]}</span></h2>
    <ol class="ai-dsteps" data-dsteps>${C.demo.steps.map((s, i) => `<li class="${i ? '' : 'on'}" data-i="${i}"><b><em>${i + 1}</em>${s[0]}</b><span>${s[1]}</span></li>`).join('')}</ol>
    ${btn(C.join, C.go, 'light')}</div>
  <div class="ai-win rv" data-demo>
    <div class="ai-win-bar"><i></i><i></i><i></i><span>${name}</span><b class="ai-live">${X('مباشر', 'مباشر', 'Live')}</b></div>
    <div class="ai-win-body">
      <div class="ai-ds on" data-i="0">${mock('pick', X)}</div>
      <div class="ai-ds" data-i="1">${slot('demo-media', 'gen', X)}</div>
      <div class="ai-ds" data-i="2"><div class="mk mk-edit"><div class="mk-lp-img">👗</div><div class="mk-sel"><b>${X('عباية تُلبس كل يوم', 'عباية كتلبس كل نهار', 'An abaya for every day')}</b><span class="mk-ai">AI</span></div><div class="mk-chip">✦ ${X('اجعل العنوان أقوى', 'خلي العنوان أقوى', 'Make it punchier')}</div><div class="mk-new">${X('أناقة «لورا»، براحة اليوم كله.', 'الأناقة ديال «لورا»، براحة النهار كامل.', '“Lora”: elegant, comfy, all day.')}</div></div></div>
      <div class="ai-ds" data-i="3">${mock('page', X)}</div>
    </div>
    <div class="ai-win-foot"><span class="ai-spark">✦</span><span class="ai-type2" data-type="${h(C.prompt)}">${h(C.prompt)}</span><span class="ai-ok">${tick}${X('جاهز', 'واجد', 'Ready')}</span></div>
  </div>
</div></section>` : '';

  const bento = C.bento ? `<section class="ai-sec" id="all"><div class="ai-wrap">
  <div class="ai-head rv"><span class="ai-k">${C.bentoK}</span><h2 class="ai-h2">${C.bentoH[0]} <span class="ai-dim">${C.bentoH[1]}</span></h2></div>
  <div class="ai-bento">${C.bento.map(b => `<div class="ai-card rv ${b[3]}"><div class="ai-card-m">${slot('f-' + b[0], b[0], X)}</div><h3>${b[1]}</h3><p>${b[2]}</p></div>`).join('')}</div>
</div></section>` : '';

  const sections = (C.sections || []).map((s, i) => `<section class="ai-sec${i % 2 ? ' alt' : ''}"><div class="ai-wrap ai-split${i % 2 ? ' rev' : ''}">
  <div class="rv">${slot('sec-' + who + '-' + i, s.mock === 'test' ? 'ads' : s.mock === 'agents' ? 'chat' : s.mock === 'track' ? 'ship' : s.mock, X, 'tall')}</div>
  <div class="rv"><span class="ai-k">${s.k}</span><h2 class="ai-h2 sm">${s.h}</h2><p class="ai-p">${s.p}</p><ul class="ai-list">${s.li.map(t => `<li>${tick}${t}</li>`).join('')}</ul></div>
</div></section>`).join('');

  const calc = C.calc ? `<section class="ai-sec alt" id="calc"><div class="ai-wrap">
  <div class="ai-head rv"><span class="ai-k">${X('احسب ربحك', 'حسب الربح ديالك', 'Profit calculator')}</span><h2 class="ai-h2">${X('كم يمكن أن تربح؟', 'شحال تقدر تربح؟', 'How much could you make?')}</h2></div>
  <div class="ai-calc rv" data-lpcalc data-fee="${F.fee}">
    <div class="ai-calc-in">
      <label><span>${X('سعر البيع', 'ثمن البيع', 'Selling price')}</span><output data-o="price"></output><input type="range" min="80" max="600" step="5" value="249" data-i="price"></label>
      <label><span>${X('سعر الجملة', 'ثمن الجملة', 'Wholesale price')}</span><output data-o="cost"></output><input type="range" min="30" max="400" step="5" value="139" data-i="cost"></label>
      <label><span>${X('طلبيات مسلّمة في الشهر', 'طلبيات توصلات فالشهر', 'Delivered orders a month')}</span><output data-o="n"></output><input type="range" min="10" max="1500" step="10" value="100" data-i="n"></label>
      <p class="ai-small">${X(`التوصيل ${F.fee} د.م للطلبية، والمرتجع مجاني. حساب تقريبي وليس وعداً.`, `التوصيل ${F.fee} درهم للطلبية، والمرتجع فابور. حساب تقريبي ماشي وعد.`, `Delivery ${F.fee} MAD per order, returns free. An estimate, not a promise.`)}</p>
    </div>
    <div class="ai-calc-out"><small>${X('ربحك في الشهر', 'الربح ديالك فالشهر', 'Your monthly profit')}</small><strong data-o="total">—</strong><div><span>${X('في كل طلبية', 'فكل طلبية', 'Per order')}</span><b data-o="per">—</b></div>${btn(C.join, C.go, 'light')}</div>
  </div></div></section>` : '';

  const PERIOD = { once: X('مرة واحدة', 'مرة وحدة', 'one-time'), month: X('في الشهر', 'فالشهر', 'per month') };
  const prices = C.prices && C.prices.length ? `<section class="ai-sec" id="prices"><div class="ai-wrap"><div class="ai-head rv"><span class="ai-k">${X('الأسعار', 'الأثمنة', 'Pricing')}</span><h2 class="ai-h2">${X('أسعار واضحة.', 'أثمنة واضحة.', 'Clear prices.')}</h2></div>
  <div class="ai-prices">${C.prices.map(p => `<div class="ai-price rv"><h3>${h(p.name)}</h3><p>${h(p.description || '')}</p><div class="amt"><b>${Math.round(p.price).toLocaleString('fr-MA').replace(/\u202f/g, ' ')}</b> ${X('د.م', 'درهم', 'MAD')} <small>${PERIOD[p.period] || ''}</small></div>${btn(C.join, C.go)}</div>`).join('')}</div></div></section>` : '';

  const faq = `<section class="ai-sec" id="faq"><div class="ai-wrap ai-faq">
  <div class="rv"><span class="ai-k">${X('الأسئلة', 'الأسئلة', 'FAQ')}</span><h2 class="ai-h2">${X('أسئلة؟', 'عندك سؤال؟', 'Questions?')}<br><span class="ai-dim">${X('هذه الأجوبة.', 'ها الأجوبة.', 'Answers.')}</span></h2></div>
  <div class="rv">${C.faq.map((f, i) => `<details class="ai-q"${i ? '' : ' open'}><summary>${f[0]}<i></i></summary><p>${f[1]}</p></details>`).join('')}</div>
</div></section>`;

  const final = `<section class="ai-final"><div class="ai-aurora" aria-hidden="true"><i></i><i></i><i></i></div><div class="ai-wrap rv">
  <h2 class="ai-h2 xl">${C.final[0]}</h2><p class="ai-sub">${C.final[1]}</p>${btn(C.join, C.go, 'light lg')}</div></section>`;

  const body = `<div class="ai">
<header class="ai-nav" data-nav><div class="ai-nav-in">
  <a class="ai-brand" href="${C.home}">${logo()}<b>${name}</b></a>
  <nav class="ai-links">${links.map(l => `<a href="${l[0]}">${l[1]}</a>`).join('')}</nav>
  <div class="ai-nav-r">${I.switcher(req, 'ai-lsw')}<a class="ai-login" href="/login">${X('دخول', 'دخول', 'Log in')}</a>${btn(C.join, C.go, 'sm')}</div>
</div></header>
${hero}
${story}
${demo}
${bento}
${sections}
${calc}
${prices}
${faq}
${final}
<footer class="ai-foot"><div class="ai-wrap ai-foot-in">
  <div><a class="ai-brand" href="${C.home}">${logo()}<b>${name}</b></a><p>${X('تجارتك الإلكترونية كاملة، بنقرة واحدة وبالذكاء الاصطناعي.', 'التجارة الإلكترونية ديالك كاملة، بكليكة وحدة وبالذكاء الاصطناعي.', 'Your whole e-commerce business, in one click, with AI.')}</p></div>
  <nav><a href="/">${X('المسوّقون', 'المسوّقين', 'Sellers')}</a><a href="/for/factory">${X('المعامل', 'المعامل', 'Factories')}</a><a href="/for/coop">${X('التعاونيات', 'التعاونيات', 'Cooperatives')}</a><a href="/for/business">${X('المطاعم والمحلات', 'المطاعم والمحلات', 'Restaurants & shops')}</a><a href="/login">${X('دخول', 'دخول', 'Log in')}</a></nav>
  ${I.switcher(req, 'ai-lsw')}
</div><div class="ai-wrap ai-legal"><span>© ${new Date().getFullYear()} ${name}</span><span>${X('صُنع في المغرب', 'مصنوع فالمغرب', 'Made in Morocco')}${Object.keys(PEX).some(k => Number(PEX[k])) ? ' · ' + X('فيديوهات المعاينة من Pexels', 'فيديوهات المعاينة من Pexels', 'Preview videos from Pexels') : ''}</span></div></footer>
</div>`;
  const ver = require('./assetver');
  const head = `<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Readex+Pro:wght@300;400;500;600;700&display=swap"><link rel="stylesheet" href="/static/home.css?v=${ver}"><script src="/static/home.js?v=${ver}" defer></script><meta name="theme-color" content="#0A0A0B">`;
  return layout(req, C.title, body, { bodyClass: 'ai-page', head });
}

module.exports = { page, landing: req => page(req, 'marketer'), media };
