'use strict';
// الصفحات العامة: صفحة لكل فئة (مسوّق، مصنع، تعاونية، مطعم أو محل) وصفحات الدخول والتسجيل.
// كل فئة كتشوف غير الصفحة ديالها والزر ديالها، بلا ما تختار الدور.
const { q, setting, num } = require('./db');
const { h, layout, logo } = require('./ui');

const ARROW = '←';
const ok = '<span class="nx-ok">✓</span>';

function every() {
  const d = num('payout_interval_days');
  return d === 1 ? 'كل يوم' : d === 2 ? 'كل يومين' : `كل ${d} أيام`;
}

// صور حقيقية مرخّصة (Unsplash License)، كل صورة بنسختين: للهاتف وللحاسوب
const IMG = {
  rack: 'rack', rack2: 'rack2', factory: 'factory', oil: 'oil', riad: 'riad', parcel: 'parcel', shirts: 'shirts',
};
function pic(n, alt, cls = '', eager = false) {
  const b = `/static/img/site/${IMG[n] || n}`;
  return `<img class="${cls}" src="${b}.jpg" srcset="${b}_m.jpg 720w, ${b}.jpg 1340w" sizes="(max-width: 760px) 100vw, 60vw" alt="${h(alt)}"${eager ? ' fetchpriority="high"' : ' loading="lazy"'} decoding="async">`;
}
const cta = (href, label, cls = '') => `<a class="nx-cta ${cls}" href="${href}">${label} <i>${ARROW}</i></a>`;

// ───── محتوى كل فئة ─────
function audiences() {
  const pay = every();
  const fees = q.get('SELECT MIN(delivery_fee) mn FROM cities WHERE active = 1 AND market = ?', 'MA') || {};
  const fee = Math.round(fees.mn || 35);
  const gulf = q.all("SELECT name FROM markets WHERE active = 1 AND code != 'MA' ORDER BY sort").map(m => m.name);
  const pk = q.all('SELECT * FROM agency_packages WHERE active = 1 ORDER BY sort, id');

  return {
    marketer: {
      join: '/join/marketer', title: 'بِع دون مخزون',
      img: 'rack', alt: 'ملابس معلّقة على رف خشبي',
      badge: 'للمسوّقين · الدفع عند الاستلام',
      h1: ['بِع ملابس جاهزة', 'دون مخزون ولا توصيل.'],
      lead: `اختر منتجاً من المصانع مباشرة، وأطلق صفحته وإعلانه بنقرة. نحن نؤكد الطلبيات ونغلّف ونوصل، وتسحب ربحك ${pay}.`,
      checks: ['منتجات مع صور وفيديوهات جاهزة للإعلان', 'صفحة بيع بالذكاء الاصطناعي في دقيقة', 'التأكيد والتوصيل علينا، والمرتجع مجاني'],
      links: [['#how', 'كيف تعمل'], ['#calc', 'احسب ربحك'], ['#faq', 'الأسئلة']],
      flow: [['تختار منتجاً', 'من كتالوج المصانع، بالمقاسات والألوان المتوفرة.'], ['تُطلق صفحته وإعلانه', 'صفحة بيع وبكسل وروابط الإعلانات جاهزة.'], ['نؤكد ونغلّف ونوصل', 'فريق التأكيد يتصل بالزبون، ثم شركة التوصيل.'], [`ربحك ${pay}`, 'يُحسب على كل طلبية مسلّمة، مع فاتورة مفصّلة.']],
      flowNote: 'مسار طلبية واحدة', story: ['shirts', 'lp:shirts', 'parcel', 'pay'],
      sections: [
        { img: 'shirts', alt: 'قمصان مطوية بألوان مختلفة', k: 'المنتجات', h: 'منتجات جاهزة للبيع، بصورها وفيديوهاتها.', p: 'كل منتج بسعر الجملة، والمخزون محسوب لكل مقاس ولون، وما نفد يُغلق تلقائياً. تحمّل المواد الإعلانية بنقرة.', li: ['سعر الجملة واضح، وأنت تحدد سعر البيع', 'مخزون لكل مقاس ولون', 'منتجات من المغرب، ومن موردين للدروبشيبينغ'] },
        { mock: 'lp', k: 'صفحة البيع', h: 'صفحة بيع وإعلان بنقرة واحدة.', p: 'الذكاء الاصطناعي يكتب صفحة بيع بالعربية أو الدارجة أو الفرنسية، وتضيف بكسل ميتا وتيك توك وسناب وغوغل، وتنشرها على رابط خاص بك.', li: ['استمارة طلب صغيرة: الاسم والهاتف والمدينة', 'تتبع كل زيارة وطلبية من كل إعلان', 'متجر صغير برابط واحد لكل منتجاتك'] },
        { mock: 'test', k: 'اختبار 20$', h: 'اختبر المنتج بميزانية صغيرة قبل أن تكبّر.', p: 'قفل أخضر يتأكد أن الصفحة والمخزون والصور والبكسل جاهزين قبل الإطلاق، ثم نحسب لك أقصى تكلفة للطلبية، وتقرر: توقف أو تكبّر.', li: ['فحص قبل صرف أي درهم', 'أقصى تكلفة مسموحة للطلبية حسب ربحك', 'قاعدة واضحة للتوقف أو التكبير'] },
        { img: 'parcel', alt: 'طرد مغلّف فوق زربية ملونة', k: 'التأكيد والتوصيل', h: 'من الطلبية إلى باب الزبون، ونحن نتكفل.', p: 'فريق التأكيد يتصل بزبائنك، والمستودع يغلّف ويطبع الملصق، وشركة التوصيل تسلّم وتحدّث الحالة مباشرة في حسابك.', li: ['إذا عندك فريق تأكيد، ارفع الطلبيات مؤكدة', 'حالة كل طلبية مباشرة', 'المرتجع مجاني ولا يُقتطع منك'] },
      ],
      calc: { fee },
      faq: [
        ['هل أحتاج إلى شراء مخزون؟', 'لا. تبيع منتجات المصانع المتوفرة على المنصة دون أن تشتري أي قطعة مسبقاً. وإذا كان عندك منتجك الخاص، ترسل مخزونك إلينا ونبيعه عنك، ولا تدفع إلا على ما يُباع.'],
        ['كيف أربح؟', 'نعرض عليك سعر الجملة لكل منتج، وأنت تحدد سعر البيع لزبونك. ربحك هو الفرق بعد رسوم التوصيل حسب المدينة.'],
        ['من يؤكد الطلبيات؟', 'فريق التأكيد لدينا يتصل بزبائنك. وإذا كان عندك فريق تأكيد خاص، ترفع الطلبيات كمؤكدة، ونتكفل نحن بالتوصيل.'],
        ['ماذا يحدث إذا رجعت الطلبية؟', 'المرتجع مجاني، ولا يُقتطع منك أي مبلغ على الطلبيات المرتجعة.'],
        ['متى أتوصل بأرباحي؟', `تطلب السحب ${pay} إلى حسابك البنكي (RIB)، وتصلك فاتورة بالطلبيات المسلّمة والمرتجعة والصافي.`],
        ...(gulf.length ? [['هل يمكن البيع في الخليج؟', `نعم، في: ${gulf.join('، ')}. الأسعار تظهر للزبون بعملة بلده، وأرباحك تُحسب بالدرهم.`]] : []),
      ],
      final: ['ابدأ تجارتك اليوم', 'التسجيل مجاني.'],
    },

    factory: {
      join: '/join/factory', title: 'بِع إنتاج مصنعك',
      img: 'factory', alt: 'يدان تخيطان قماشاً على آلة خياطة',
      badge: 'للمصانع والمعامل',
      h1: ['مصنعك يبيع كل يوم،', 'ومئات المسوّقين يعرضون منتجاتك.'],
      lead: 'أضف موديلاتك وسعر الجملة والمخزون لكل مقاس ولون. المسوّقون يبيعون، ونحن نؤكد ونوصل، وتتوصل بثمن كل قطعة مسلّمة.',
      checks: ['بلا إعلانات ولا تأكيد ولا توصيل من جهتك', 'مخزون محسوب لكل مقاس ولون', `دفعات ${pay} مع فاتورة مفصّلة`],
      links: [['#how', 'كيف تعمل'], ['#faq', 'الأسئلة']],
      flow: [['تضيف موديلاً', 'الصور والمقاسات والألوان وسعر الجملة.'], ['الإدارة توافق', 'نراجع المنتج قبل أن يظهر للمسوّقين.'], ['المسوّقون يبيعون', 'كل طلبية تنقص من المخزون تلقائياً.'], ['تتوصل بثمنك', `على كل قطعة مسلّمة، ${pay}.`]],
      flowNote: 'كيف تصلك الطلبيات', story: ['factory', 'rack2', 'parcel', 'pay'],
      sections: [
        { img: 'rack2', alt: 'ملابس معلّقة على رف معدني', k: 'الموديلات', h: 'أضف موديلاتك مرة واحدة.', p: 'صور وفيديوهات، مقاسات وألوان، وسعر الجملة الذي يناسبك. المنصة تضيف هامشها، والمسوّق يضيف ربحه.', li: ['مخزون لكل مقاس ولون', 'المقاس النافد يُغلق تلقائياً', 'ترى أي موديل يبيع أكثر'] },
        { img: 'parcel', alt: 'طرد مغلّف فوق زربية ملونة', k: 'التوصيل', h: 'لا تحمل همّ الزبون.', p: 'نحن نتصل بالزبون ونؤكد، ونغلّف ونسلّم لشركة التوصيل. أنت تجهّز السلعة فقط.', li: ['المرتجع يرجع إلى المخزون', 'حالة كل طلبية في حسابك', 'فاتورة مع كل دفعة'] },
      ],
      faq: [
        ['هل التسجيل مجاني؟', 'نعم. تسجّل مصنعك، والإدارة تراجع الحساب وتفعّله.'],
        ['من يحدد السعر؟', 'أنت تحدد سعر الجملة الذي تريده لكل موديل. المسوّق يبيع بسعره ويأخذ الفرق.'],
        ['كيف أتوصل بأموالي؟', `على كل قطعة مسلّمة، بتحويل إلى حسابك البنكي ${pay}، مع فاتورة.`],
        ['ماذا عن المرتجع؟', 'القطعة المرتجعة ترجع إلى مخزونك ولا تُحسب عليك كمبيعات.'],
        ...(gulf.length ? [['أنا مصنع في الخليج، هل أستطيع التسجيل؟', `نعم، اختر بلدك عند التسجيل. البلدان المتاحة: ${gulf.join('، ')}.`]] : []),
      ],
      final: ['سجّل مصنعك اليوم', 'ودع المسوّقين يبيعون عنك.'],
    },

    coop: {
      join: '/join/coop', title: 'متجر لتعاونيتك',
      img: 'oil', alt: 'زيت ذهبي يسيل من معصرة',
      badge: 'للتعاونيات',
      h1: ['منتجات تعاونيتك', 'في متجر واحد، يصل للمغرب كله.'],
      lead: 'نصنع لتعاونيتك متجراً برابط واحد وصفحة لكل منتج. الزبون يطلب ويدفع عند الاستلام، ونحن نؤكد ونوصل.',
      checks: ['رابط متجر خاص بتعاونيتك', 'صفحة بيع لكل منتج تلقائياً', 'التأكيد والتوصيل علينا'],
      links: [['#how', 'كيف تعمل'], ['#faq', 'الأسئلة']],
      flow: [['تضيفين منتجاتك', 'زيت الأركان، العسل، الكسكس، الصابون…'], ['المتجر جاهز', 'رابط واحد وصفحة لكل منتج.'], ['الزبون يطلب', 'يدفع عند الاستلام في مدينته.'], ['تتوصلين بثمنك', `على كل طلبية مسلّمة، ${pay}.`]],
      flowNote: 'من التعاونية إلى الزبون', story: ['oil', 'lp:oil', 'parcel', 'pay'],
      sections: [
        { img: 'oil', alt: 'زيت ذهبي يسيل من معصرة', k: 'المتجر', h: 'متجر باسم تعاونيتك.', p: 'اسم التعاونية وقصتها وصور منتجاتها، ورابط تشاركينه على واتساب وإنستغرام والإعلانات.', li: ['صفحة لكل منتج بزر طلب', 'تغيير السعر أو إخفاء منتج في ثانية', 'المسوّقون أيضاً يمكنهم بيع منتجاتك'] },
        { img: 'parcel', alt: 'طرد مغلّف فوق زربية ملونة', k: 'التوصيل', h: 'من التعاونية إلى باب الزبون.', p: 'نتصل بالزبون ونؤكد، ونسلّم لشركة التوصيل، وتتابعين كل طلبية من حسابك.', li: ['بلا تقنية ولا تعقيد', 'فاتورة مع كل دفعة', 'إشعار عند كل طلبية جديدة'] },
      ],
      faq: [
        ['هل أحتاج إلى خبرة في الإنترنت؟', 'لا. تضيفين المنتج بالصور والسعر، والمتجر وصفحاته تُصنع تلقائياً.'],
        ['من يتصل بالزبون؟', 'فريق التأكيد لدينا يتصل بكل زبون قبل الإرسال.'],
        ['كيف أتوصل بأموالي؟', `بتحويل إلى الحساب البنكي للتعاونية ${pay}، مع فاتورة.`],
      ],
      final: ['افتحي متجر تعاونيتك', 'التسجيل مجاني.'],
    },

    business: {
      join: '/join/business', title: 'تسويق لمطعمك أو فندقك',
      img: 'riad', alt: 'فناء رياض مغربي بطاولات مطعم',
      badge: 'للمطاعم والمقاهي والفنادق والمحلات',
      h1: ['زبائن جدد لمحلك،', 'بموقع وصور وإعلانات تُدار عنك.'],
      lead: 'نصنع لمطعمك أو مقهاك أو فندقك موقعاً، وصوراً وفيديوهات، وندير إنستغرام والإعلانات. ترسل الصور والمعلومات، وتوافق على كل منشور قبل نشره.',
      checks: ['موقع بقائمتك وموقعك على الخريطة وزر واتساب', 'منشورات تراها وتوافق عليها قبل النشر', 'كل شيء في حساب واحد'],
      links: [['#how', 'كيف تعمل'], ['#prices', 'الأسعار'], ['#faq', 'الأسئلة']],
      flow: [['تسجّل محلك', 'الاسم والنشاط والمدينة.'], ['ترسل الصور والمعلومات', 'القائمة والساعات والعنوان.'], ['نصنع ونقترح', 'الموقع والصور والمنشورات.'], ['توافق وننشر', 'لا شيء يُنشر قبل موافقتك.']],
      flowNote: 'كيف نعمل معك', story: ['riad', 'upload', 'site', 'posts'],
      sections: [
        { img: 'riad', alt: 'فناء رياض مغربي بطاولات مطعم', k: 'الموقع', h: 'موقع يجيب الزبون في ثوانٍ.', p: 'القائمة أو الخدمات، الصور، الساعات، الموقع على الخريطة، وزر واتساب للحجز والطلب.', li: ['رابط خاص بمحلك', 'يعمل على الهاتف والحاسوب', 'تحديث القائمة متى أردت'] },
        { mock: 'posts', k: 'إنستغرام والإعلانات', h: 'منشورات بانتظام، وأنت توافق.', p: 'نكتب المنشور ونجهّز الصورة، ويظهر في حسابك لتوافق أو تطلب تعديلاً. الإعلانات تُطلق بميزانية تحددها أنت.', li: ['تقويم منشورات واضح', 'صور وفيديوهات لمحلك', 'لا إعلان يُطلق دون موافقتك'] },
      ],
      prices: pk,
      faq: [
        ['هل أدفع قبل أن أرى العمل؟', 'لا. تطلب الخدمة من حسابك، ونتفق معك على التفاصيل قبل البدء.'],
        ['من يملك الموقع والحسابات؟', 'المحل يبقى ملكك، وحسابات إنستغرام والإعلانات تبقى باسمك.'],
        ['هل يُنشر شيء دون موافقتي؟', 'لا. كل منشور يظهر في حسابك أولاً، ولا يُنشر إلا بعد موافقتك.'],
      ],
      final: ['ابدأ مع محلك اليوم', 'التسجيل مجاني، والأسعار واضحة.'],
    },
  };
}

function nav(name, A) {
  return `<header class="nx-nav" data-lp-nav>
  <a class="nx-brand" href="${A.home}">${logo()}<b>${name}</b></a>
  <input type="checkbox" id="lpnav">
  <label class="nx-menu" for="lpnav" aria-label="القائمة"><span></span><span></span><span></span></label>
  <nav class="lp-links nx-links">${A.links.map(l => `<a href="${l[0]}">${l[1]}</a>`).join('')}<a href="/login">تسجيل الدخول</a></nav>
  ${cta(A.join, 'سجّل مجاناً', 'sm')}
</header>`;
}

function mock(kind, name) {
  const [k0, im] = String(kind).split(':');
  if (k0 === 'lp') {
    const oil = im === 'oil';
    return `<div class="nx-phone"><div class="nx-ph-top"><b>${name}</b><span>الدفع عند الاستلام</span></div>
    <img src="/static/img/site/${oil ? 'oil' : 'shirts'}_m.jpg" alt="" loading="lazy">
    <div class="nx-ph-b"><b data-typeit="${oil ? 'زيت أركان طبيعي من التعاونية' : 'قميص قطني بستة ألوان'}">${oil ? 'زيت أركان طبيعي من التعاونية' : 'قميص قطني بستة ألوان'}</b>${oil ? '<div class="nx-ph-sz"><span class="on">250 مل</span><span>500 مل</span></div>' : '<div class="nx-ph-sz"><span>S</span><span class="on">M</span><span>L</span><span>XL</span></div>'}
    <div class="nx-ph-f">الاسم الكامل</div><div class="nx-ph-f">رقم الهاتف</div><div class="nx-ph-btn">اطلب الآن</div></div></div>`;
  }
  if (kind === 'pay') return `<div class="nx-panel"><div class="nx-lock"><i>🧾</i><b>فاتورة السحب</b></div>
    <div class="nx-rule"><span>الطلبيات المسلّمة</span><b>تُحسب تلقائياً</b></div><div class="nx-rule"><span>المرتجع</span><b>لا يُقتطع منك</b></div><div class="nx-rule"><span>التحويل</span><b>إلى حسابك البنكي</b></div>
    <div class="nx-two"><span class="go">اطلب السحب</span></div><small>مثال توضيحي للشاشة</small></div>`;
  if (kind === 'upload') return `<div class="nx-panel"><div class="nx-lock"><i>📤</i><b>ملفات محلك</b></div>
    <div class="nx-thumbs"><img src="/static/img/site/riad_m.jpg" alt="" loading="lazy"><img src="/static/img/site/riad_m.jpg" alt="" loading="lazy" style="object-position:20% 50%"><img src="/static/img/site/riad_m.jpg" alt="" loading="lazy" style="object-position:90% 70%"></div>
    <div class="nx-rule"><span>القائمة</span><b>مرفوعة ✓</b></div><div class="nx-rule"><span>الساعات والعنوان</span><b>مكتملة ✓</b></div><small>مثال توضيحي للشاشة</small></div>`;
  if (kind === 'site') return `<div class="nx-phone"><div class="nx-ph-top"><b>رياض المدينة</b><span>مفتوح الآن</span></div>
    <img src="/static/img/site/riad_m.jpg" alt="" loading="lazy">
    <div class="nx-ph-b"><b data-typeit="طاولة لأربعة في الفناء الليلة">طاولة لأربعة في الفناء الليلة</b><div class="nx-ph-sz"><span class="on">القائمة</span><span>الموقع</span><span>الصور</span></div>
    <div class="nx-ph-btn wa">احجز على واتساب</div></div></div>`;
  if (kind === 'test') return `<div class="nx-panel"><div class="nx-lock"><i>🔒</i><b>جاهز للإطلاق</b></div>
    <ul class="nx-tick"><li>${ok}الصفحة منشورة</li><li>${ok}المخزون متوفر</li><li>${ok}3 صور وفيديو على الأقل</li><li>${ok}بكسل لكل منصة</li></ul>
    <div class="nx-rule"><span>أقصى تكلفة للطلبية</span><b>تُحسب من ربحك</b></div>
    <div class="nx-two"><span class="stop">توقف</span><span class="go">كبّر</span></div><small>مثال توضيحي للشاشة</small></div>`;
  if (kind === 'posts') return `<div class="nx-panel"><div class="nx-post"><img src="/static/img/site/riad_m.jpg" alt="" loading="lazy"><div><b>منشور الجمعة</b><p>طاولة لأربعة في الفناء، احجز على واتساب.</p></div></div>
    <div class="nx-two"><span class="stop">اطلب تعديلاً</span><span class="go">وافق</span></div><small>مثال توضيحي للشاشة</small></div>`;
  return '';
}

function page(req, who) {
  const name = h(setting('platform_name'));
  const A = audiences()[who];
  A.home = who === 'marketer' ? '/' : `/for/${who}`;
  const sec = A.sections.map((s, i) => `<section class="nx-sec nx-rv${i % 2 ? ' alt' : ''}" ${i === 0 ? 'id="how"' : ''}>
  <div class="nx-wrap nx-split${i % 2 ? ' rev' : ''}">
    <div class="nx-media">${s.img ? pic(s.img, s.alt, 'nx-photo') : mock(s.mock, name)}</div>
    <div class="nx-copy"><span class="nx-k">0${i + 1} · ${s.k}</span><h2 class="nx-h2">${s.h}</h2><p class="nx-p">${s.p}</p>
      <ul class="nx-list">${s.li.map(t => `<li>${ok}${t}</li>`).join('')}</ul></div>
  </div></section>`).join('');

  const calc = A.calc ? `<section class="nx-sec dark" id="calc"><div class="nx-wrap">
    <span class="nx-k">احسب ربحك</span><h2 class="nx-h2">كم يمكن أن تربح؟ <span class="dim">جرّب بنفسك.</span></h2>
    <div class="lp-calc nx-calc" data-lpcalc data-fee="${A.calc.fee}">
      <div>
        <label>سعر البيع لزبونك <span data-o="price"></span><input type="range" min="150" max="600" step="5" value="299" data-i="price"></label>
        <label>سعر الجملة للمنتج <span data-o="cost"></span><input type="range" min="50" max="400" step="5" value="139" data-i="cost"></label>
        <label>الطلبيات المسلّمة في الشهر <span data-o="n"></span><input type="range" min="10" max="1500" step="10" value="100" data-i="n"></label>
        <p class="nx-small">رسوم التوصيل في الحساب: ${A.calc.fee} درهم للطلبية (أقل رسوم مدينة). المرتجع مجاني. هذا حساب تقريبي، وليس وعداً بأرباح.</p>
      </div>
      <div class="lp-res"><small>ربحك في الشهر حسب أرقامك</small><strong data-o="total">—</strong>
        <div class="ln"><span>ربحك في الطلبية</span><b data-o="per">—</b></div><div class="ln"><span>رسوم التوصيل</span><b>${A.calc.fee} د.م</b></div>
        ${cta(A.join, 'ابدأ الآن مجاناً', 'block')}</div>
    </div></div></section>` : '';

  const PERIOD = { once: 'مرة واحدة', month: 'في الشهر' };
  const prices = A.prices && A.prices.length ? `<section class="nx-sec" id="prices"><div class="nx-wrap">
    <span class="nx-k">الأسعار</span><h2 class="nx-h2">خدمات واضحة <span class="dim">بأسعار واضحة.</span></h2>
    <div class="nx-prices">${A.prices.map(p => `<div class="nx-price"><h3>${h(p.name)}</h3><p>${h(p.description || '')}</p><div class="amt"><b>${Math.round(p.price).toLocaleString('fr-MA').replace(/\u202f/g, ' ')}</b> د.م <small>${PERIOD[p.period] || h(p.period)}</small></div></div>`).join('')}</div>
    <div class="nx-center">${cta(A.join, 'اطلب خدمة')}</div></div></section>` : '';

  const body = `<div class="nx">
${nav(name, A)}
<section class="nx-hero">
  ${pic(A.img, A.alt, 'nx-hero-img', true)}
  <div class="nx-shade"></div>
  <div class="nx-wrap nx-hero-in">
    <span class="nx-badge"><b>${name}</b>${A.badge}</span>
    <h1 class="nx-h1">${A.h1[0]}<span>${A.h1[1]}</span></h1>
    <p class="nx-lead">${A.lead}</p>
    <ul class="nx-checks">${A.checks.map(c => `<li>${ok}${c}</li>`).join('')}</ul>
    <div class="nx-btns">${cta(A.join, 'سجّل مجاناً', 'lg')}<a class="nx-ghost" href="#how"><i>▶</i> كيف تعمل</a></div>
  </div>
</section>

<section class="nx-flow"><div class="nx-wrap">
  <ol class="nx-steps">${A.flow.map((f, i) => `<li><span class="n">0${i + 1}</span><b>${f[0]}</b></li>`).join('')}</ol>
</div></section>

<section class="nx-story" data-story><div class="nx-wrap nx-story-in">
  <div class="nx-story-media" aria-hidden="true">${A.story.map((m, i) => `<div class="nx-sm${i ? '' : ' on'}">${IMG[m] ? pic(m, '', 'nx-photo') : mock(m, name)}</div>`).join('')}</div>
  <div class="nx-story-steps"><span class="nx-k">${A.flowNote}</span>
    ${A.flow.map((f, i) => `<div class="nx-st${i ? '' : ' on'}" data-i="${i}"><span class="n">0${i + 1}</span><h3>${f[0]}</h3><p>${f[1]}</p><div class="nx-st-m">${IMG[A.story[i]] ? pic(A.story[i], '', 'nx-photo') : mock(A.story[i], name)}</div></div>`).join('')}
  </div>
</div></section>

${sec}
${calc}
${prices}

<section class="nx-sec" id="faq"><div class="nx-wrap nx-faq">
  <div><span class="nx-k">الأسئلة الشائعة</span><h2 class="nx-h2">لديك سؤال؟ <span class="dim">هذه أهم الأجوبة.</span></h2>${cta(A.join, 'سجّل مجاناً')}</div>
  <div>${A.faq.map((f, i) => `<details class="nx-q"${i ? '' : ' open'}><summary>${f[0]}</summary><p>${f[1]}</p></details>`).join('')}</div>
</div></section>

<section class="nx-final">
  ${pic(A.img, A.alt, 'nx-hero-img')}<div class="nx-shade"></div>
  <div class="nx-wrap"><h2 class="nx-h2">${A.final[0]} <span class="dim">${A.final[1]}</span></h2>${cta(A.join, 'سجّل مجاناً', 'lg')}</div>
</section>

<footer class="nx-foot"><div class="nx-wrap">
  <div class="nx-foot-in">
    <div><a class="nx-brand" href="${A.home}">${logo()}<b>${name}</b></a><p>${h(setting('platform_tagline'))}</p></div>
    <div><a href="${A.join}">التسجيل</a><a href="/login">تسجيل الدخول</a>${A.links.map(l => `<a href="${l[0]}">${l[1]}</a>`).join('')}</div>
  </div>
  <div class="nx-legal"><span>© ${new Date().getFullYear()} ${name}</span><span>صُنع في المغرب</span></div>
</div></footer>
</div>`;
  return layout(req, A.title, body, { bodyClass: 'lp-page nx-page' });
}

const landing = req => page(req, 'marketer');
const WHO = { marketer: 'marketer', factory: 'factory', coop: 'coop', business: 'business' };

// صفحة الدخول أو التسجيل: الفورم على جهة، وصورة حقيقية على الجهة الأخرى
function authShell(req, title, heading, sub, inner, opts = {}) {
  const name = h(setting('platform_name'));
  const IMGS = { marketer: ['rack', 'ملابس معلّقة على رف خشبي'], factory: ['factory', 'آلة خياطة'], coop: ['oil', 'زيت ذهبي من معصرة'], client: ['riad', 'فناء رياض مغربي'] };
  const [im, alt] = IMGS[opts.who] || IMGS.marketer;
  const cap = { marketer: `منتجات جاهزة، توصيل علينا، <span>وأرباحك ${every()}.</span>`, factory: `مصنعك يبيع، <span>ونحن نؤكد ونوصل.</span>`, coop: `متجر لتعاونيتك، <span>والتوصيل علينا.</span>`, client: `موقع وصور وإعلانات، <span>وأنت توافق.</span>` }[opts.who || 'marketer'] || '';
  return layout(req, title, `<div class="au">
  <div class="au-form"><div class="lp-grid-bg"></div>
    <a class="hero-brand" href="${opts.home || '/'}">${logo()}<b>${name}</b></a>
    <div class="au-box">
      <h1>${heading}</h1><p>${sub}</p>
      <div class="au-card">${inner}</div>
      ${opts.alt || ''}
    </div>
  </div>
  <div class="au-vis nx-auvis">${pic(im, alt, 'nx-hero-img', true)}<div class="nx-shade"></div>
    <p class="au-cap">${cap}</p>
  </div>
</div>`, { bodyClass: 'au-page' });
}

module.exports = { landing, page, WHO, authShell };
