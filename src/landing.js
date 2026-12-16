'use strict';
// الصفحة الرئيسية العامة وصفحات الدخول والتسجيل
const { q, setting, num } = require('./db');
const { h, layout, logo } = require('./ui');

const ARROW = '←';
const ok = '<span class="lp-ok">✓</span>';
const x = '<span class="lp-x">✕</span>';

function every() {
  const d = num('payout_interval_days');
  return d === 1 ? 'كل يوم' : d === 2 ? 'كل يومين' : `كل ${d} أيام`;
}

function nav(name) {
  return `<header class="lp-nav" data-lp-nav>
  <a class="hero-brand" href="/">${logo()}<b>${name}</b></a>
  <input type="checkbox" id="lpnav">
  <label class="lp-menu" for="lpnav" aria-label="القائمة"><span></span><span></span><span></span></label>
  <nav class="lp-links">
    <a href="#how">كيف تعمل</a><a href="#course">الدورة المجانية</a><a href="#ai">الوكيل الذكي</a><a href="#calc">احسب أرباحك</a><a href="#faq">الأسئلة</a><a href="/login">تسجيل الدخول</a>
  </nav>
  <a class="lp-cta" href="/register">سجّل مجاناً <i>${ARROW}</i></a>
</header>`;
}

function landing(req) {
  const name = h(setting('platform_name'));
  const pay = every();
  const fees = q.get('SELECT MIN(delivery_fee) mn, MAX(delivery_fee) mx FROM cities WHERE active = 1') || {};
  const fee = Math.round(fees.mn || 35);

  const marquee = [
    ['طلبية مسلّمة', 'الدار البيضاء', '+145'], ['طلبية مؤكدة', 'مراكش', '+120'], ['سحب ناجح', 'طنجة', '+2 340'],
    ['طلبية مسلّمة', 'فاس', '+98'], ['طلبية مسلّمة', 'أكادير', '+165'], ['طلبية مؤكدة', 'الرباط', '+132'],
    ['طلبية مسلّمة', 'وجدة', '+110'], ['سحب ناجح', 'مكناس', '+1 780'],
  ].map(([t, c, a]) => `<span>${t} · ${c} <b>${a} د.م</b></span>`).join('');

  const steps = [
    ['أنشئ حسابك', 'في أقل من دقيقة', 'سجّل كمسوّق بالاسم والهاتف والبريد، واستفد مباشرة من الدورة التكوينية المجانية.',
      `<div class="f on">الاسم الكامل</div><div class="f">الهاتف</div><div class="f">البريد الإلكتروني</div><div class="b">إنشاء الحساب</div>`],
    ['اختر منتجاً مجرَّباً', 'من المصانع مباشرة', 'تصفّح منتجات الملابس المجرَّبة، وشاهد المقاسات والألوان المتوفرة، وحمّل الصور والفيديوهات الجاهزة للإعلان.',
      `<div class="pr"><i></i><div><b>طقم رياضي رجالي</b><small>سعر الجملة 139 د.م</small></div></div><div class="tg"><span class="on">M</span><span class="on">L</span><span>XL</span><span>أسود</span><span>رمادي</span></div><div class="b">تحميل المواد الإعلانية</div>`],
    ['اربط متجرك', 'بنقرة أو برابط Webhook', 'اربط متجرك على YouCan أو Shopify أو WooCommerce أو Xpage، أو ارفع ملف Excel، فتصل الطلبيات إلينا تلقائياً.',
      `<div class="ln"><span>Shopify</span><span class="st">مربوط</span></div><div class="ln"><span>YouCan</span><span class="st">مربوط</span></div><div class="ln"><span>WooCommerce</span><span class="st w">في الانتظار</span></div><div class="ln"><span>ملف Excel</span><span class="st">32 طلبية</span></div>`],
    ['نؤكد ونغلّف ونوصل', 'وأنت تتابع كل خطوة', 'فريقنا يؤكد الطلبيات هاتفياً، ثم نغلّفها ونسلّمها لشركة التوصيل، وتتابع حالة كل طلبية مباشرة.',
      `<div class="ln"><span>#10482 · مراكش</span><span class="st">مؤكدة</span></div><div class="ln"><span>#10483 · طنجة</span><span class="st">مغلّفة</span></div><div class="ln"><span>#10484 · فاس</span><span class="st w">قيد التوصيل</span></div><div class="ln"><span>#10485 · أكادير</span><span class="st">مسلّمة</span></div>`],
    ['اسحب أرباحك ' + pay, 'مباشرة إلى حسابك البنكي', 'تُحسب أرباحك تلقائياً على كل طلبية مسلّمة، وتصلك فاتورة مفصّلة مع كل سحب. المرتجع لا يُقتطع منك.',
      `<div class="ln"><span>الطلبيات المسلّمة</span><b>48</b></div><div class="ln"><span>المرتجع</span><b>0 د.م</b></div><div class="ln"><span>الصافي</span><b>5 760 د.م</b></div><div class="b">اسحب إلى حسابك البنكي</div>`],
  ];

  const mods = [
    ['البيع عند الاستلام بالذكاء الاصطناعي ووكيل Claude', 'كيف تدير تجارة الدفع عند الاستلام كاملة بمساعدة الذكاء الاصطناعي، وكيف تربط وكيل Claude بحسابك ليعمل نيابة عنك.'],
    ['إطلاق الإعلانات بالذكاء الاصطناعي', 'كيف تطلق حملاتك الإعلانية بالذكاء الاصطناعي، ويتابعها الوكيل باستمرار، ويوسّع الحملات الناجحة ويوقف الخاسرة.'],
    ['صور وفيديوهات للمنتجات تبدو حقيقية', 'كيف تصنع لأي منتج صوراً وفيديوهات بالذكاء الاصطناعي تبدو حقيقية وجاهزة للإعلان.'],
    ['إضافة المنتجات وبناء المتاجر بالذكاء الاصطناعي', 'كيف تضيف أي منتج إلى متجرك، وكيف تبني متاجرك كاملة بالذكاء الاصطناعي.'],
    ['الوكيل يتولى كل شيء بأفضل طريقة', 'كيف تجعل الوكيل الذكي ينفّذ كل هذه المهام بأفضل طريقة، وأنت تتابع النتائج وتتخذ القرار.'],
  ];

  const journey = [
    ['الإعلان', 'زبونك يشاهد إعلانك بالصور والفيديوهات الجاهزة.', '<span>نقرة على الإعلان</span><b>1</b>'],
    ['الطلبية في متجرك', 'تصلنا الطلبية تلقائياً من متجرك المربوط.', '<span>طلبية جديدة</span><b>#10482</b>'],
    ['التأكيد', 'نتصل بالزبون ونؤكد المقاس واللون والعنوان.', '<span>الحالة</span><b>مؤكدة ✓</b>'],
    ['التوصيل', 'نغلّف ونسلّم لشركة التوصيل ونتابع الحالة مباشرة.', '<span>Assap Delivery</span><b>مسلّمة</b>'],
    ['إلى حسابك البنكي', 'يُضاف ربحك إلى رصيدك وتسحبه ' + pay + '.', '<span>ربحك</span><b>+120 د.م</b>'],
  ];

  const tasksBase = ['تشتري المخزون قبل أن تبيع', 'تؤكد كل طلبية بنفسك هاتفياً', 'تتفاوض مع شركة التوصيل وحدك', 'تدفع ثمن المرتجعات', 'تصوّر المنتجات وتصنع الإعلانات بنفسك', 'تنتظر أسابيع لتتوصل بأموالك'];
  const tasksWith = ['تبيع دون شراء أي مخزون مسبقاً', 'فريقنا يؤكد الطلبيات عنك', 'نتكفل بالتغليف والتوصيل مع Assap Delivery', 'المرتجع مجاني ولا يُقتطع منك', 'صور وفيديوهات جاهزة لكل منتج', 'تسحب أرباحك ' + pay];

  const ints = [
    ['Shopify', 'ربط بنقرة أو Webhook', '#5e8e3e', 'S'], ['YouCan', 'ربط برابط Webhook', '#6d28d9', 'Y'], ['WooCommerce', 'ربط برابط Webhook', '#7f54b3', 'W'],
    ['Xpage', 'ربط برابط Webhook', '#0ea5e9', 'X'], ['Excel', 'استيراد الطلبيات من ملف', '#16a34a', 'XL'], ['Webhook', 'لأي متجر آخر', '#334155', '{}'],
    ['Assap Delivery', 'التوصيل وتتبع الحالة', '#f97316', 'A'], ['Claude', 'تحكم كامل عبر MCP', '#d97757', 'C'], ['WhatsApp', 'الإشعارات', '#22c55e', 'W'],
  ];

  const faq = [
    ['هل أحتاج إلى شراء مخزون؟', 'لا. تبيع منتجات المصانع المتوفرة على المنصة دون أن تشتري أي قطعة مسبقاً. وإذا كان لديك منتجك الخاص، يمكنك إرسال مخزونك إلينا ونبيعه عنك، ولا تدفع إلا على ما يُباع.'],
    ['كيف أربح؟', 'نعرض عليك سعر الجملة لكل منتج، وأنت تحدد سعر البيع لزبونك. ربحك هو الفرق بعد خصم رسوم التوصيل حسب المدينة.'],
    ['من يؤكد الطلبيات؟', 'فريق التأكيد لدينا يتصل بزبائنك ويؤكد الطلبيات. وإذا كان لديك فريق تأكيد خاص بك، يمكنك رفع الطلبيات كطلبيات مؤكدة، ونتكفل نحن بالتوصيل.'],
    ['ماذا يحدث إذا رجعت الطلبية؟', 'المرتجع مجاني، ولا يُقتطع منك أي مبلغ على الطلبيات المرتجعة.'],
    ['متى أتوصل بأرباحي؟', `يمكنك طلب السحب ${pay} إلى حسابك البنكي (RIB)، وتصلك فاتورة مفصّلة بالطلبيات المسلّمة والمرتجعة والصافي.`],
    ['ما الذي تتضمنه الدورة التكوينية؟', 'عند التسجيل تستفيد من دورة تكوينية مجانية حول البيع عند الاستلام بالذكاء الاصطناعي ووكيل Claude، وإطلاق الإعلانات وتوسيعها بالذكاء الاصطناعي، وصناعة صور وفيديوهات حقيقية المظهر للمنتجات، وبناء المتاجر بالذكاء الاصطناعي.'],
    ['هل يمكن لـ Claude التحكم في حسابي؟', 'نعم. للمنصة واجهة MCP يتصل بها وكيل Claude ليتابع الطلبيات والمخزون والأرباح وينفّذ المهام نيابة عنك.'],
  ];

  const body = `<div class="lp">
${nav(name)}

<section class="lp-hero">
  <div class="lp-grid-bg"></div><div class="lp-glow"></div>
  <div class="lp-wrap lp-hero-in">
    <div>
      <a class="lp-badge" href="#course"><b>جديد</b> دورة تكوينية مجانية مع كل تسجيل ${ARROW}</a>
      <h1 class="lp-h1">بِع الملابس في المغرب <span class="dim">دون <span class="lp-rot" data-rot="مخزون|تأكيد|توصيل|مرتجعات|تعقيد">مخزون</span></span></h1>
      <p class="lp-lead">منتجات ملابس مجرَّبة من المصانع مباشرة. اربط متجرك، ونحن نؤكد ونغلّف ونوصل، وتسحب أرباحك ${pay}.</p>
      <ul class="lp-checks">
        <li>${ok}منتجات مجرَّبة مع صور وفيديوهات جاهزة للإعلان</li>
        <li>${ok}التأكيد والتغليف والتوصيل علينا، والمرتجع مجاني</li>
        <li>${ok}دورة تكوينية مجانية في التجارة بالذكاء الاصطناعي</li>
      </ul>
      <div class="lp-btns">
        <a class="lp-cta lime lg" href="/register">ابدأ الآن مجاناً <i>${ARROW}</i></a>
        <a class="lp-ghost" href="#how"><i>▶</i> شاهد كيف تعمل</a>
      </div>
      <p class="lp-note">التسجيل مجاني · مصنع؟ <a href="/register?role=factory">سجّل مصنعك من هنا</a></p>
    </div>
    <div class="lp-bal">
      <span class="tagx">مثال</span>
      <small>رصيدك المتاح</small>
      <div class="lp-amt">12 480<span>د.م</span></div>
      <div class="lp-up">▲ ‎+18% هذا الأسبوع</div>
      <svg class="lp-spark" viewBox="0 0 300 70" preserveAspectRatio="none"><defs><linearGradient id="sp" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#a3e635" stop-opacity=".45"/><stop offset="1" stop-color="#a3e635" stop-opacity="0"/></linearGradient></defs><path d="M0 58 L30 50 L60 54 L90 40 L120 44 L150 30 L180 34 L210 20 L240 24 L270 10 L300 6 L300 70 L0 70Z" fill="url(#sp)"/><path d="M0 58 L30 50 L60 54 L90 40 L120 44 L150 30 L180 34 L210 20 L240 24 L270 10 L300 6" fill="none" stroke="#a3e635" stroke-width="2.5"/></svg>
      <div class="lp-rows">
        <div class="lp-row hl"><span class="av">الد</span><div>الدار البيضاء<small>طقم رياضي · مسلّمة</small></div><b>+145 د.م</b></div>
        <div class="lp-row"><span class="av">مر</span><div>مراكش<small>قفطان عصري · مسلّمة</small></div><b>+180 د.م</b></div>
        <div class="lp-row"><span class="av">طن</span><div>طنجة<small>جلابة رجالية · مسلّمة</small></div><b>+120 د.م</b></div>
      </div>
      <button class="lp-withdraw" type="button">اسحب إلى حسابك البنكي ${ARROW}</button>
    </div>
  </div>
</section>

<div class="lp-marquee" aria-hidden="true"><div class="lp-track">${marquee}${marquee}</div></div>
<p class="lp-wrap lp-ex" style="padding-top:.6rem">الأرقام في هذه الصفحة أمثلة توضيحية.</p>

<section class="lp-sec lp-light">
  <div class="lp-wrap">
    <span class="lp-kicker">أخيراً أصبح ممكناً</span>
    <h2 class="lp-h2">تجارة ملابس كاملة <span class="dim">دون أن تحمل همّ المخزون والتوصيل.</span></h2>
    <p class="lp-p">ركّز على الإعلان والبيع، ونحن نتكفل بكل ما يأتي بعد الطلبية.</p>
    <a class="lp-pill" href="/register">أنشئ حسابك <i>${ARROW}</i></a>
    <div class="lp-vs">
      <div class="lp-before"><h3>قبل</h3><ul>${tasksBase.slice(0, 5).map(t => `<li>${x}${t}</li>`).join('')}</ul></div>
      <div class="lp-after"><h3>مع ${name}</h3><ul>${tasksWith.slice(0, 5).map(t => `<li>${ok}${t}</li>`).join('')}</ul></div>
    </div>
  </div>
</section>

<section class="lp-sec lp-dark" id="how">
  <div class="lp-wrap">
    <span class="lp-kicker">كيف تعمل</span>
    <h2 class="lp-h2">من الفكرة إلى أول طلبية <span class="dim">في خمس خطوات.</span></h2>
    <div class="lp-steps" data-steps>
      <div>
        ${steps.map((s, i) => `<div class="lp-step${i ? '' : ' on'}"><div class="lp-num">0${i + 1}</div><h3>${s[0]}</h3><h4>${s[1]}</h4><p>${s[2]}</p></div>`).join('')}
        <div class="lp-ctrl">
          <button class="lp-arrow" type="button" data-prev aria-label="السابق">→</button>
          <div class="lp-dots">${steps.map((s, i) => `<button type="button" class="${i ? '' : 'on'}" data-go="${i}" aria-label="الخطوة ${i + 1}"></button>`).join('')}</div>
          <button class="lp-arrow" type="button" data-next aria-label="التالي">←</button>
        </div>
      </div>
      <div class="lp-vis"><div class="lp-grid-bg"></div>${steps.map((s, i) => `<div class="lp-mini${i ? '' : ' on'}">${s[3]}</div>`).join('')}</div>
    </div>
  </div>
</section>

<section class="lp-sec lp-light">
  <div class="lp-wrap lp-center">
    <span class="lp-kicker">لوحة التحكم</span>
    <h2 class="lp-h2">كل تجارتك في مكان واحد <span class="dim">وبشكل مباشر.</span></h2>
    <p class="lp-p">طلبياتك ومخزون كل مقاس ولون وأرباحك وسحوباتك، على الهاتف والحاسوب.</p>
  </div>
  <div class="lp-wrap">
    <div class="lp-dash">
      <div class="lp-dside">${logo()}<span class="on">الرئيسية</span><span>المنتجات</span><span>طلبياتي</span><span>ربط المتاجر</span><span>الأرباح والسحب</span><span>الإشعارات</span></div>
      <div class="lp-dmain">
        <div class="lp-tabs">
          <div class="on"><small>الأرباح</small><b>8 940 د.م</b><em>▲ ‎+12%</em></div>
          <div><small>الطلبيات</small><b>214</b><em>▲ ‎+9%</em></div>
          <div><small>نسبة التأكيد</small><b>78%</b><em>▲ ‎+4%</em></div>
          <div><small>نسبة التسليم</small><b>71%</b><em>▲ ‎+3%</em></div>
        </div>
        <div class="lp-chart"><svg viewBox="0 0 600 170" preserveAspectRatio="none"><defs><linearGradient id="ch" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#a3e635" stop-opacity=".4"/><stop offset="1" stop-color="#a3e635" stop-opacity="0"/></linearGradient></defs><g stroke="rgba(255,255,255,.06)"><line x1="0" y1="40" x2="600" y2="40"/><line x1="0" y1="85" x2="600" y2="85"/><line x1="0" y1="130" x2="600" y2="130"/></g><path d="M0 140 C60 130 80 100 130 108 S220 70 270 80 S360 40 410 52 S500 20 600 18 L600 170 L0 170Z" fill="url(#ch)"/><path d="M0 140 C60 130 80 100 130 108 S220 70 270 80 S360 40 410 52 S500 20 600 18" fill="none" stroke="#a3e635" stroke-width="3"/><circle cx="410" cy="52" r="6" fill="#0b0f0c" stroke="#a3e635" stroke-width="3"/></svg></div>
        <div class="lp-dcols">
          <div><h5>آخر الطلبيات</h5>
            <div class="lp-li"><span>#10485 · أكادير</span><span class="badge b-green">مسلّمة</span></div>
            <div class="lp-li"><span>#10484 · فاس</span><span class="badge b-amber">قيد التوصيل</span></div>
            <div class="lp-li"><span>#10483 · طنجة</span><span class="badge b-teal">مغلّفة</span></div>
          </div>
          <div><h5>الأكثر مبيعاً</h5>
            <div class="lp-li"><div style="flex:1">طقم رياضي رجالي<div class="lp-bar"><i style="width:86%"></i></div></div><small>86</small></div>
            <div class="lp-li"><div style="flex:1">قفطان عصري<div class="lp-bar"><i style="width:64%"></i></div></div><small>64</small></div>
            <div class="lp-li"><div style="flex:1">جلابة رجالية<div class="lp-bar"><i style="width:41%"></i></div></div><small>41</small></div>
          </div>
        </div>
      </div>
    </div>
    <div class="lp-feats">
      <div class="lp-feat" style="--fb:radial-gradient(circle at 30% 20%,rgba(163,230,53,.45),transparent 55%),linear-gradient(160deg,#1f3323,#0b0f0c)"><div class="art"><span class="chipx l">مسلّمة</span><span class="chipx">قيد التوصيل</span><span class="chipx">مؤكدة</span></div><h3>تتبع مباشر</h3><p>حالة كل طلبية من شركة التوصيل في نفس اللحظة.</p></div>
      <div class="lp-feat" style="--fb:radial-gradient(circle at 70% 25%,rgba(250,204,21,.35),transparent 55%),linear-gradient(160deg,#33301b,#0b0f0c)"><div class="art"><span class="chipx">S · 12</span><span class="chipx">M · 30</span><span class="chipx l">L · نفد</span></div><h3>مخزون بالمقاس واللون</h3><p>ينقص تلقائياً مع كل طلبية، ويُغلق ما نفد.</p></div>
      <div class="lp-feat" style="--fb:radial-gradient(circle at 30% 30%,rgba(56,189,248,.35),transparent 55%),linear-gradient(160deg,#17283a,#0b0f0c)"><div class="art"><span class="chipx">12 صورة</span><span class="chipx">4 فيديوهات</span></div><h3>مواد إعلانية جاهزة</h3><p>صور وفيديوهات لكل منتج، تحمّلها بنقرة.</p></div>
      <div class="lp-feat" style="--fb:radial-gradient(circle at 70% 30%,rgba(244,114,182,.32),transparent 55%),linear-gradient(160deg,#35182a,#0b0f0c)"><div class="art"><span class="chipx">INV-2026-000148</span></div><h3>فواتير تلقائية</h3><p>المسلّم والمرتجع والصافي ورقم الحساب البنكي مع كل سحب.</p></div>
    </div>
  </div>
</section>

<section class="lp-sec lp-dark" id="ai">
  <div class="lp-wrap lp-center">
    <span class="lp-kicker">الوكيل الذكي</span>
    <h2 class="lp-h2">وكيلك الذكي <span class="dim">يتحكم في كل شيء.</span></h2>
    <p class="lp-p">اربط وكيل Claude بحسابك، واطلب منه ما تريد بلغتك: متابعة الطلبيات، فحص المخزون، حساب الأرباح، والمزيد.</p>
    <div class="lp-ai">
      <div class="lp-prompt"><div class="t" data-type="أعطني طلبيات اليوم التي لم تُؤكد بعد|ما هي المنتجات الأكثر مبيعاً هذا الأسبوع في الدار البيضاء؟|ما المقاسات التي نفدت من الطقم الرياضي؟|كم ربحت هذا الأسبوع، ومتى يمكنني السحب؟"></div>
        <div class="bar"><div class="lp-chips"><span>الطلبيات</span><span>المخزون</span><span>الأرباح</span></div><span class="lp-send">${ARROW}</span></div></div>
      <div class="lp-resp" data-resp>${logo().replace('class="logo"', 'class="logo av"')}<p data-resp-t>لديك 14 طلبية جديدة اليوم، 9 منها مؤكدة و5 في انتظار الاتصال. أرسلت لك القائمة.</p></div>
      <div class="lp-tools"><span>Claude</span><span>MCP</span><span>REST API</span><span>26 أداة جاهزة</span></div>
    </div>
  </div>
</section>

<section class="lp-sec lp-light" id="course">
  <div class="lp-wrap">
    <div class="lp-course">
      <div class="lp-course-card"><div class="lp-glow"></div>
        <span class="free">مجاناً مع التسجيل</span>
        <h3>سجّل معنا واستفد من دورة تكوينية مجانية</h3>
        <p>عند تسجيلك في ${name} تستفيد من دورة تكوينية مجانية تتعلم فيها كيف تدير تجارتك بالذكاء الاصطناعي، من الإعلان إلى بناء المتجر، والوكيل يتولى التنفيذ بأفضل طريقة.</p>
        <a class="lp-cta lime" href="/register">سجّل واحصل على الدورة <i>${ARROW}</i></a>
      </div>
      <div>
        <span class="lp-kicker">الدورة التكوينية</span>
        <h2 class="lp-h2">ماذا ستتعلم <span class="dim">في الدورة؟</span></h2>
        <div class="lp-mods">${mods.map((m, i) => `<div class="lp-mod"><span class="n">0${i + 1}</span><div><h4>${m[0]}</h4><p>${m[1]}</p></div></div>`).join('')}</div>
      </div>
    </div>
  </div>
</section>

<section class="lp-sec lp-dark">
  <div class="lp-wrap">
    <span class="lp-kicker">رحلة البيع</span>
    <h2 class="lp-h2">من الإعلان <span class="dim">إلى حسابك البنكي.</span></h2>
    <div class="lp-journey">${journey.map((j, i) => `<div class="lp-jc"><span class="jn">0${i + 1}</span><h4>${j[0]}</h4><p>${j[1]}</p><div class="ui">${j[2]}</div></div>`).join('')}</div>
  </div>
</section>

<section class="lp-sec lp-light">
  <div class="lp-wrap lp-center">
    <span class="lp-kicker">الفرق واضح</span>
    <h2 class="lp-h2">من يقوم بماذا؟</h2>
    <div class="lp-tog" data-tog><button type="button" class="on" data-v="0">بدون منصة</button><button type="button" data-v="1">مع ${name}</button></div>
    <ul class="lp-tlist" data-tlist>
      <ul class="base">${tasksBase.map(t => `<li>${x}${t}</li>`).join('')}</ul>
      <ul class="alt">${tasksWith.map(t => `<li>${ok}${t}</li>`).join('')}</ul>
    </ul>
  </div>
</section>

<section class="lp-sec lp-light" id="calc">
  <div class="lp-wrap">
    <span class="lp-kicker">احسب أرباحك</span>
    <h2 class="lp-h2">كم يمكن أن تربح؟ <span class="dim">جرّب بنفسك.</span></h2>
    <div class="lp-calc" data-lpcalc data-fee="${fee}">
      <div>
        <label>سعر البيع لزبونك <span data-o="price"></span><input type="range" min="150" max="600" step="5" value="299" data-i="price"></label>
        <label>سعر الجملة للمنتج <span data-o="cost"></span><input type="range" min="50" max="400" step="5" value="139" data-i="cost"></label>
        <label>الطلبيات المسلّمة في الشهر <span data-o="n"></span><input type="range" min="10" max="1500" step="10" value="200" data-i="n"></label>
        <p class="lp-ex">رسوم التوصيل في الحساب: ${fee} درهم للطلبية (أقل رسوم مدينة في الإعدادات). المرتجع مجاني.</p>
      </div>
      <div class="lp-res">
        <small>ربحك المتوقع في الشهر</small>
        <strong data-o="total">—</strong>
        <div class="ln"><span>ربحك في الطلبية</span><b data-o="per">—</b></div>
        <div class="ln"><span>رسوم التوصيل</span><b>${fee} د.م</b></div>
        <a class="btn block" href="/register" style="margin-top:.6rem">ابدأ الآن مجاناً</a>
      </div>
    </div>
  </div>
</section>

<section class="lp-sec lp-light">
  <div class="lp-wrap lp-center">
    <span class="lp-kicker">الربط</span>
    <h2 class="lp-h2">يعمل مع أدواتك <span class="dim">من اليوم الأول.</span></h2>
    <div class="lp-ints">${ints.map(i => `<div class="lp-int"><i style="background:${i[2]}">${i[3]}</i><b>${i[0]}</b><small>${i[1]}</small></div>`).join('')}</div>
  </div>
</section>

<section class="lp-sec lp-dark" id="faq">
  <div class="lp-wrap lp-faq">
    <div class="lp-faq-side">
      <span class="lp-kicker">الأسئلة الشائعة</span>
      <h2 class="lp-h2">لديك سؤال؟ <span class="dim">هذه أهم الأجوبة.</span></h2>
      <a class="lp-cta lime" href="/register">سجّل مجاناً <i>${ARROW}</i></a>
    </div>
    <div>${faq.map((f, i) => `<details class="lp-q"${i ? '' : ' open'}><summary><span class="qn">0${i + 1}</span>${f[0]}</summary><p>${f[1]}</p></details>`).join('')}</div>
  </div>
</section>

<section class="lp-sec lp-dark">
  <div class="lp-wrap lp-notif">
    <div>
      <span class="lp-kicker">الإشعارات</span>
      <h2 class="lp-h2">كل جديد يصلك <span class="dim">في نفس اللحظة.</span></h2>
      <p class="lp-p">طلبية جديدة، تأكيد، تسليم، سحب. تصلك الإشعارات داخل المنصة أو على واتساب.</p>
    </div>
    <div class="lp-phone">
      <div class="clock">09:41</div>
      <div class="lp-nt">${logo().replace('class="logo"', 'class="logo ico"')}<div><b>${name} · طلبية مسلّمة</b>طلبية #10485 إلى أكادير، ربحك ‎+165 د.م</div></div>
      <div class="lp-nt">${logo().replace('class="logo"', 'class="logo ico"')}<div><b>${name} · طلبية مؤكدة</b>طلبية #10486 إلى الرباط، المقاس L</div></div>
      <div class="lp-nt">${logo().replace('class="logo"', 'class="logo ico"')}<div><b>${name} · تم السحب</b>تم تحويل 2 340 د.م إلى حسابك</div></div>
    </div>
  </div>
</section>

<section class="lp-final lp-dark">
  <div class="lp-grid-bg"></div><div class="lp-glow"></div>
  <div class="lp-wrap" style="position:relative">
    <h2 class="lp-h2">ابدأ تجارتك اليوم <span class="dim">واحصل على الدورة مجاناً.</span></h2>
    <div class="lp-btns" style="justify-content:center"><a class="lp-cta lime lg" href="/register">سجّل كمسوّق <i>${ARROW}</i></a><a class="lp-ghost" href="/register?role=factory"><i>＋</i> سجّل كمصنع</a></div>
  </div>
</section>

<footer class="lp-foot">
  <div class="lp-wrap">
    <div class="lp-foot-in">
      <div><a class="hero-brand" href="/" style="color:#fff">${logo()}<b>${name}</b></a><p>${h(setting('platform_tagline'))}</p></div>
      <div><h5>المنصة</h5><a href="#how">كيف تعمل</a><a href="#calc">احسب أرباحك</a><a href="#ai">الوكيل الذكي</a></div>
      <div><h5>الحسابات</h5><a href="/register">التسجيل كمسوّق</a><a href="/register?role=factory">التسجيل كمصنع</a><a href="/login">تسجيل الدخول</a></div>
      <div><h5>المساعدة</h5><a href="#course">الدورة التكوينية</a><a href="#faq">الأسئلة الشائعة</a></div>
    </div>
    <div class="lp-copy"><span>© ${new Date().getFullYear()} ${name}</span><span>صُنع في المغرب</span></div>
  </div>
</footer>
</div>`;
  return layout(req, setting('platform_tagline'), body, { bodyClass: 'lp-page' });
}

// صفحة الدخول أو التسجيل بتصميم مقسوم
function authShell(req, title, heading, sub, inner, opts = {}) {
  const name = h(setting('platform_name'));
  return layout(req, title, `<div class="au">
  <div class="au-form"><div class="lp-grid-bg"></div>
    <a class="hero-brand" href="/">${logo()}<b>${name}</b></a>
    <div class="au-box">
      <h1>${heading}</h1><p>${sub}</p>
      ${opts.gift ? `<div class="au-gift"><span class="lp-ok">✓</span><span><b>دورة تكوينية مجانية</b> في التجارة بالذكاء الاصطناعي مع حسابك الجديد.</span></div>` : ''}
      <div class="au-card">${inner}</div>
      ${opts.alt || ''}
    </div>
  </div>
  <div class="au-vis"><div class="lp-grid-bg"></div>
    <div class="au-coll"><i style="--c1:#3a4d2e;--c2:#141a15"></i><i style="--c1:#5b4a2a;--c2:#17140d"></i><i style="--c1:#2a3d4d;--c2:#0e1418"></i><i style="--c1:#4d2a3b;--c2:#170d12"></i></div>
    <div class="au-chip"><i>✓</i><div><b>طلبية مسلّمة · الدار البيضاء</b><span>ربحك ‎+145 د.م</span></div></div>
    <p class="au-cap">منتجات مجرَّبة، توصيل علينا، <span>وأرباحك ${every()}.</span></p>
  </div>
</div>`, { bodyClass: 'au-page' });
}

module.exports = { landing, authShell };
