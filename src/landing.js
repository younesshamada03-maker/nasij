'use strict';
// الصفحات العامة: صفحة لكل فئة (مسوّق، معمل، تعاونية، مطعم أو محل) + الدخول والتسجيل، بثلاث لغات.
// كل فئة كتشوف غير الصفحة ديالها والزر ديالها. الصور: واجهات المنصة متحركة (ماشي صور مأخوذة من مواقع أخرى).
const { q, setting, num } = require('./db');
const { h, layout, logo } = require('./ui');
const I = require('./i18n');

const ok = '<span class="tx-ok" aria-hidden="true">✓</span>';

function facts() {
  const d = num('payout_interval_days') || 2;
  const fees = q.get("SELECT MIN(delivery_fee) mn FROM cities WHERE active = 1 AND market = 'MA' AND delivery_fee > 0") || {};
  return {
    days: d, fee: Math.round(fees.mn || 35),
    products: q.get("SELECT COUNT(*) c FROM products WHERE status = 'active'").c,
    cities: q.get("SELECT COUNT(*) c FROM cities WHERE active = 1").c,
    markets: q.all("SELECT code, name FROM markets WHERE active = 1 ORDER BY sort"),
    pk: q.all('SELECT * FROM agency_packages WHERE active = 1 ORDER BY sort, id'),
  };
}

// ───── المحتوى لكل فئة ولكل لغة ─────
function content(req, who) {
  const X = (ar, da, en) => I.x(req, ar, da, en);
  const F = facts();
  const every = F.days === 1 ? X('كل يوم', 'كل نهار', 'every day') : F.days === 2 ? X('كل يومين', 'كل جوج أيام', 'every 2 days') : X(`كل ${F.days} أيام`, `كل ${F.days} أيام`, `every ${F.days} days`);
  const gulf = F.markets.filter(m => m.code !== 'MA').map(m => m.name);
  const M = {
    marketer: {
      join: '/join/marketer', home: '/', title: X('أطلق منتجك بنقرة', 'طلق المنتج ديالك بنقرة', 'Launch a product in one click'),
      badge: X('للمسوّقين · الدفع عند الاستلام', 'للمسوّقين · الخلاص عند الاستلام', 'For sellers · Cash on delivery'),
      h1: [X('أطلق منتجاً بنقرة،', 'طلق منتج بنقرة وحدة،', 'Launch a product in one click,'), X('ونحن نتكفّل بالباقي.', 'والباقي علينا.', 'we handle the rest.')],
      lead: X(`اختر منتجاً جاهزاً من المعامل والتعاونيات. الذكاء الاصطناعي يصنع الصور والفيديو وصفحة البيع والإعلان، ونحن نؤكد الطلبيات ونغلّف ونوصل لزبونك، وتسحب ربحك ${every}.`,
        `ختار منتج واجد من المعامل والتعاونيات. الذكاء الاصطناعي كيصاوب التصاور والفيديو وصفحة البيع والإعلان، وحنا كنأكدو الطلبيات وكنغلفو وكنوصلو للزبون ديالك، ونتا كتسحب الربح ديالك ${every}.`,
        `Pick a ready product from factories and cooperatives. AI makes the photos, video, sales page and ad. We confirm every order, pack it and deliver it to your customer, and you withdraw your profit ${every}.`),
      prompt: X('اكتب: أطلق موديل «لورا» بالدارجة بميزانية 20$…', 'كتب: طلق موديل «لورا» بالدارجة بـ 20$…', 'Type: launch the “Lora” model in Darija with $20…'),
      go: X('ابدأ مجاناً', 'بدا فابور', 'Start free'),
      checks: [X('بلا مخزون: تبيع من كتالوج جاهز', 'بلا ستوك: كتبيع من كتالوغ واجد', 'No stock: sell from a ready catalog'), X('التأكيد والتوصيل علينا، والمرتجع مجاني', 'التأكيد والتوصيل علينا، والمرتجع فابور', 'We confirm and deliver, returns are free'), X('صور وفيديو وصفحة وإعلان بالذكاء الاصطناعي', 'تصاور وفيديو وصفحة وإعلان بالذكاء الاصطناعي', 'AI photos, video, page and ad')],
      flow: [
        [X('تختار منتجاً', 'كتختار منتج', 'Pick a product'), X('ملابس، تجميل، منتجات التعاونيات، بالمقاسات والمخزون.', 'حوايج، تجميل، منتوجات التعاونيات، بالمقاسات والستوك.', 'Clothing, beauty, cooperative goods, with sizes and stock.'), 'pick'],
        [X('الذكاء الاصطناعي يجهّز كل شيء', 'الذكاء الاصطناعي كيوجد كلشي', 'AI prepares everything'), X('صور وفيديو جديدة لك، صفحة بيع، وإعلان مع البكسل.', 'تصاور وفيديو جداد ليك، صفحة بيع، وإعلان مع البيكسل.', 'New photos and video for you, a sales page, an ad with the pixel.'), 'build'],
        [X('نؤكد ونوصل', 'كنأكدو وكنوصلو', 'We confirm and deliver'), X('وكيل واتساب وفريق التأكيد، ثم المخزن وشركة التوصيل.', 'وكيل واتساب وفريق التأكيد، ومن بعد المخزن وشركة التوصيل.', 'WhatsApp agent and confirmation team, then warehouse and courier.'), 'ship'],
        [X(`ربحك ${every}`, `الربح ديالك ${every}`, `Profit ${every}`), X('على كل طلبية مسلّمة، مع فاتورة مفصّلة.', 'على كل طلبية توصلات، مع فاتورة مفصلة.', 'On every delivered order, with a detailed invoice.'), 'pay'],
      ],
      sections: [
        { mock: 'agents', k: X('وكلاء أذكياء', 'وكلاء أذكياء', 'AI agents'), h: X('واتساب والإعلانات يشتغلان وحدهما، وأنت توافق.', 'واتساب والإعلانات كيخدمو بوحدهم، ونتا كتوافق.', 'WhatsApp and ads run themselves, you approve.'),
          p: X('وكيل واتساب يؤكد كل طلبية بلغة الزبون ويعرض قطعة ثانية. الـ Autopilot يقرأ نتائج الإعلانات ويقترح إيقاف الخاسر وتكبير الرابح.', 'وكيل واتساب كيأكد كل طلبية بلغة الزبون وكيعرض قطعة ثانية. الـ Autopilot كيقرا النتائج ديال الإعلانات وكيقترح توقيف الخاسر وتكبير الرابح.', 'The WhatsApp agent confirms each order in the buyer’s language and offers a second piece. Autopilot reads ad results and suggests pausing losers and scaling winners.'),
          li: [X('رفع الميزانية دائماً بموافقتك', 'رفع الميزانية ديما بالموافقة ديالك', 'Budget increases always need your yes'), X('كل شيء أوتوماتيكي له زر يدوي', 'كل حاجة أوتوماتيكية عندها زر يدوي', 'Every automation has a manual button')] },
        { mock: 'test', k: X('اختبار 20$', 'تيست 20$', '$20 test'), h: X('اختبر المنتج بميزانية صغيرة قبل أن تكبّر.', 'جرب المنتج بميزانية صغيرة قبل ما تكبر.', 'Test with a small budget before you scale.'),
          p: X('نتأكد أن الصفحة والمخزون والصور والبكسل جاهزة قبل صرف أي درهم، ونحسب لك أقصى تكلفة للطلبية حسب ربحك.', 'كنتأكدو بلي الصفحة والستوك والتصاور والبيكسل واجدين قبل ما تصرف حتى درهم، وكنحسبو ليك أقصى ثمن للطلبية حسب الربح ديالك.', 'We check the page, stock, media and pixel before you spend anything, and compute your max cost per order from your margin.'),
          li: [X('قاعدة واضحة للتوقف أو التكبير', 'قاعدة واضحة باش توقف ولا تكبر', 'A clear stop-or-scale rule'), X('تقرير بعد الاختبار', 'تقرير من بعد التيست', 'A report after the test')] },
        { mock: 'track', k: X('من الطلبية إلى الباب', 'من الطلبية حتى للباب', 'From order to door'), h: X('حالة كل طلبية مباشرة في حسابك.', 'الحالة ديال كل طلبية مباشرة فالحساب ديالك.', 'Every order’s status, live in your account.'),
          p: X('التأكيد، التغليف، الملصق، الشحن والتسليم، كلها داخل المنصة. إذا عندك فريق تأكيد، ترفع الطلبيات مؤكدة ونحن نوصل.', 'التأكيد، التغليف، الملصق، الشحن والتسليم، كلشي وسط المنصة. إلا عندك فريق التأكيد ديالك، كترفع الطلبيات مأكدة وحنا كنوصلو.', 'Confirmation, packing, label, shipping and delivery all happen inside. Have your own confirmation team? Upload confirmed orders and we deliver.'),
          li: [X('المرتجع مجاني ولا يُقتطع منك', 'المرتجع فابور وما كيتنقصش منك', 'Returns are free, nothing is deducted'), ...(gulf.length ? [X(`المغرب والخليج: ${gulf.join('، ')}`, `المغرب والخليج: ${gulf.join('، ')}`, `Morocco and the Gulf: ${gulf.join(', ')}`)] : [])] },
      ],
      calc: true,
      faq: [
        [X('هل أحتاج إلى شراء مخزون؟', 'واش خاصني نشري الستوك؟', 'Do I need to buy stock?'), X('لا. تبيع منتجات المعامل والتعاونيات المتوفرة. وإذا عندك منتجك الخاص، ترسله لنا ونبيعه عنك، ولا تدفع إلا على ما يُباع.', 'لا. كتبيع المنتجات ديال المعامل والتعاونيات اللي كاينين. وإلا عندك المنتج ديالك، كتصيفطو لينا وكنبيعوه عليك، وما كتخلص غير على اللي تباع.', 'No. You sell products already listed by factories and cooperatives. Have your own product? Send it to us and we sell it, you pay only on what sells.')],
        [X('من يتكفل بالتوصيل؟', 'شكون اللي كيوصل؟', 'Who handles delivery?'), X('نحن. المخزن يغلّف ويطبع الملصق، وشركة التوصيل تسلّم وتحدّث الحالة في حسابك.', 'حنا. المخزن كيغلف وكيطبع الملصق، وشركة التوصيل كتسلم وكتحدّث الحالة فالحساب ديالك.', 'We do. The warehouse packs and labels, the courier delivers and updates the status in your account.')],
        [X('كيف أربح؟', 'كيفاش كنربح؟', 'How do I earn?'), X('ترى سعر الجملة لكل منتج وتحدد سعر البيع. ربحك هو الفرق بعد رسوم التوصيل.', 'كتشوف ثمن الجملة ديال كل منتج وكتحدد ثمن البيع. الربح ديالك هو الفرق من بعد ثمن التوصيل.', 'You see the wholesale price and set your selling price. Your profit is the difference after the delivery fee.')],
        [X('متى أتوصل بأرباحي؟', 'إمتى كنتوصل بالأرباح ديالي؟', 'When do I get paid?'), X(`${every} إلى حسابك البنكي، مع فاتورة بالطلبيات المسلّمة والمرتجعة.`, `${every} للحساب البنكي ديالك، مع فاتورة فيها الطلبيات اللي توصلات واللي رجعات.`, `${every} to your bank account, with an invoice of delivered and returned orders.`)],
      ],
      final: [X('ابدأ تجارتك اليوم', 'بدا التجارة ديالك اليوم', 'Start selling today'), X('التسجيل مجاني.', 'التسجيل فابور.', 'Sign-up is free.')],
    },

    factory: {
      join: '/join/factory', home: '/for/factory', title: X('بِع إنتاج معملك', 'بيع الإنتاج ديال المعمل ديالك', 'Sell your factory’s production'),
      badge: X('للمعامل والمورّدين', 'للمعامل والموردين', 'For factories and suppliers'),
      h1: [X('معملك يبيع كل يوم،', 'المعمل ديالك كيبيع كل نهار،', 'Your factory sells every day,'), X('ومسوّقون كثيرون يعرضون منتجاتك.', 'وبزاف ديال المسوّقين كيعرضو المنتجات ديالك.', 'with many sellers promoting your products.')],
      lead: X(`أضف موديلاتك وسعر الجملة والمخزون لكل مقاس ولون. المسوّقون يبيعون، ونحن نؤكد ونغلّف ونوصل، وتتوصل بثمن كل قطعة مسلّمة ${every}.`, `زيد الموديلات ديالك وثمن الجملة والستوك لكل مقاس ولون. المسوّقين كيبيعو، وحنا كنأكدو وكنغلفو وكنوصلو، ونتا كتتوصل بثمن كل قطعة توصلات ${every}.`, `Add your models, wholesale price and stock per size and colour. Sellers sell, we confirm, pack and deliver, and you get paid for every delivered piece ${every}.`),
      prompt: X('أضف موديلاً: الصور، المقاسات، الألوان، سعر الجملة…', 'زيد موديل: التصاور، المقاسات، الألوان، ثمن الجملة…', 'Add a model: photos, sizes, colours, wholesale price…'),
      go: X('سجّل معملك', 'سجل المعمل ديالك', 'Register your factory'),
      checks: [X('بلا إعلانات ولا تأكيد ولا توصيل من جهتك', 'بلا إعلانات ولا تأكيد ولا توصيل من جيهتك', 'No ads, calls or delivery on your side'), X('مخزون محسوب لكل مقاس ولون', 'ستوك محسوب لكل مقاس ولون', 'Stock tracked per size and colour'), X(`دفعات ${every} مع فاتورة`, `الخلاص ${every} مع فاتورة`, `Paid ${every} with an invoice`)],
      flow: [
        [X('تضيف موديلاً', 'كتزيد موديل', 'Add a model'), X('الصور والمقاسات والألوان وسعر الجملة.', 'التصاور والمقاسات والألوان وثمن الجملة.', 'Photos, sizes, colours and wholesale price.'), 'pick'],
        [X('الإدارة توافق', 'الإدارة كتوافق', 'We approve'), X('نراجع المنتج قبل أن يظهر للمسوّقين.', 'كنراجعو المنتج قبل ما يبان للمسوّقين.', 'We review the product before sellers see it.'), 'build'],
        [X('المسوّقون يبيعون', 'المسوّقين كيبيعو', 'Sellers sell'), X('كل طلبية تنقص من المخزون تلقائياً.', 'كل طلبية كتنقص من الستوك بوحدها.', 'Each order deducts stock automatically.'), 'ship'],
        [X('تتوصل بثمنك', 'كتتوصل بالثمن ديالك', 'You get paid'), X(`على كل قطعة مسلّمة، ${every}.`, `على كل قطعة توصلات، ${every}.`, `For every delivered piece, ${every}.`), 'pay'],
      ],
      sections: [
        { mock: 'stock', k: X('المخزون', 'الستوك', 'Stock'), h: X('أضف موديلاتك مرة واحدة.', 'زيد الموديلات ديالك مرة وحدة.', 'List your models once.'), p: X('المقاس النافد يُغلق تلقائياً، وترى أي موديل يبيع أكثر، والمرتجع يرجع إلى مخزونك.', 'المقاس اللي سالا كيتسد بوحدو، وكتشوف أشمن موديل كيتباع كثر، والمرتجع كيرجع للستوك ديالك.', 'Sold-out sizes close automatically, you see what sells most, and returns go back to your stock.'), li: [X('المختبر يقترح موديلات مطلوبة', 'المختبر كيقترح موديلات مطلوبة', 'The lab suggests in-demand models'), X('حصرية لمسوّق يبيع جيداً', 'إنتاج حصري لمسوّق كيبيع مزيان', 'Exclusive runs for top sellers')] },
        { mock: 'track', k: X('التوصيل', 'التوصيل', 'Delivery'), h: X('لا تحمل همّ الزبون.', 'ما تحملش الهم ديال الزبون.', 'No customer headaches.'), p: X('نتصل بالزبون ونؤكد، ونغلّف ونسلّم لشركة التوصيل. أنت تجهّز السلعة فقط.', 'كنعيطو للزبون وكنأكدو، وكنغلفو وكنسلمو لشركة التوصيل. نتا غير وجد السلعة.', 'We call and confirm, pack and hand over to the courier. You just prepare the goods.'), li: [X('حالة كل طلبية في حسابك', 'الحالة ديال كل طلبية فالحساب ديالك', 'Every order status in your account'), X('فاتورة مع كل دفعة', 'فاتورة مع كل خلاص', 'An invoice with every payout')] },
      ],
      faq: [
        [X('هل التسجيل مجاني؟', 'واش التسجيل فابور؟', 'Is it free?'), X('نعم. تسجّل معملك، والإدارة تراجع الحساب وتفعّله.', 'إيه. كتسجل المعمل ديالك، والإدارة كتراجع الحساب وكتفعلو.', 'Yes. Register and we review and activate your account.')],
        [X('من يحدد السعر؟', 'شكون اللي كيحدد الثمن؟', 'Who sets the price?'), X('أنت تحدد سعر الجملة، والمسوّق يبيع بسعره ويأخذ الفرق.', 'نتا كتحدد ثمن الجملة، والمسوّق كيبيع بالثمن ديالو وكياخد الفرق.', 'You set the wholesale price; the seller sets the retail price and keeps the difference.')],
        [X('ماذا عن المرتجع؟', 'والمرتجع؟', 'What about returns?'), X('القطعة المرتجعة ترجع إلى مخزونك ولا تُحسب عليك كمبيعات.', 'القطعة اللي رجعات كترجع للستوك ديالك وما كتتحسبش عليك كمبيعات.', 'Returned pieces go back to your stock and are not counted as sales.')],
      ],
      final: [X('سجّل معملك اليوم', 'سجل المعمل ديالك اليوم', 'Register your factory today'), X('ودع المسوّقين يبيعون عنك.', 'وخلي المسوّقين يبيعو عليك.', 'Let sellers sell for you.')],
    },

    coop: {
      join: '/join/coop', home: '/for/coop', title: X('متجر لتعاونيتك', 'متجر للتعاونية ديالك', 'A store for your cooperative'),
      badge: X('للتعاونيات', 'للتعاونيات', 'For cooperatives'),
      h1: [X('منتجات تعاونيتك', 'المنتوجات ديال التعاونية ديالك', 'Your cooperative’s products'), X('تصل إلى المغرب كله والخليج.', 'كيوصلو للمغرب كامل وللخليج.', 'reach all of Morocco and the Gulf.')],
      lead: X('نصنع لتعاونيتك متجراً برابط واحد وصفحة لكل منتج. الزبون يطلب ويدفع عند الاستلام، ونحن نؤكد ونوصل.', 'كنصاوبو للتعاونية ديالك متجر برابط واحد وصفحة لكل منتج. الزبون كيطلب وكيخلص عند الاستلام، وحنا كنأكدو وكنوصلو.', 'We build your cooperative a store with one link and a page per product. Buyers order and pay on delivery; we confirm and deliver.'),
      prompt: X('زيت أركان، عسل، أملو، كسكس، صابون بلدي…', 'زيت أركان، عسل، أملو، كسكس، صابون بلدي…', 'Argan oil, honey, amlou, couscous, natural soap…'),
      go: X('افتحي متجرك', 'حلي المتجر ديالك', 'Open your store'),
      checks: [X('رابط متجر خاص بتعاونيتك', 'رابط متجر خاص بالتعاونية ديالك', 'Your own store link'), X('صفحة بيع لكل منتج تلقائياً', 'صفحة بيع لكل منتج بوحدها', 'A sales page per product, automatically'), X('التأكيد والتوصيل علينا', 'التأكيد والتوصيل علينا', 'We confirm and deliver')],
      flow: [
        [X('تضيفين منتجاتك', 'كتزيدي المنتوجات ديالك', 'Add your products'), X('بالصور والسعر فقط.', 'غير بالتصاور والثمن.', 'Just photos and a price.'), 'pick'],
        [X('المتجر جاهز', 'المتجر واجد', 'Your store is ready'), X('رابط واحد وصفحة لكل منتج.', 'رابط واحد وصفحة لكل منتج.', 'One link, a page per product.'), 'build'],
        [X('الزبون يطلب', 'الزبون كيطلب', 'Customers order'), X('يدفع عند الاستلام في مدينته.', 'كيخلص عند الاستلام فالمدينة ديالو.', 'They pay on delivery in their city.'), 'ship'],
        [X('تتوصلين بثمنك', 'كتتوصلي بالثمن ديالك', 'You get paid'), X(`على كل طلبية مسلّمة، ${every}.`, `على كل طلبية توصلات، ${every}.`, `For every delivered order, ${every}.`), 'pay'],
      ],
      sections: [
        { mock: 'store', k: X('المتجر', 'المتجر', 'Store'), h: X('متجر باسم تعاونيتك.', 'متجر بسمية التعاونية ديالك.', 'A store in your cooperative’s name.'), p: X('الاسم والقصة والمنتجات، ورابط تشاركينه على واتساب وإنستغرام والإعلانات. المسوّقون أيضاً يمكنهم بيع منتجاتك.', 'السمية والقصة والمنتوجات، ورابط كتبارطاجيه فواتساب وإنستغرام والإعلانات. والمسوّقين حتى هوما يقدرو يبيعو المنتوجات ديالك.', 'Name, story and products, with a link to share on WhatsApp, Instagram and ads. Sellers can sell your products too.'), li: [X('تغيير السعر أو إخفاء منتج في ثانية', 'تبدلي الثمن ولا تخبي منتج فثانية', 'Change a price or hide a product in a second')] },
      ],
      faq: [
        [X('هل أحتاج إلى خبرة في الإنترنت؟', 'واش خاصني نعرف الأنترنيت؟', 'Do I need tech skills?'), X('لا. تضيفين المنتج بالصور والسعر، والمتجر يُصنع تلقائياً.', 'لا. كتزيدي المنتج بالتصاور والثمن، والمتجر كيتصاوب بوحدو.', 'No. Add a product with photos and a price; the store builds itself.')],
        [X('من يتصل بالزبون؟', 'شكون اللي كيعيط للزبون؟', 'Who calls the customer?'), X('وكيل واتساب وفريق التأكيد لدينا.', 'وكيل واتساب وفريق التأكيد ديالنا.', 'Our WhatsApp agent and confirmation team.')],
      ],
      final: [X('افتحي متجر تعاونيتك', 'حلي المتجر ديال التعاونية ديالك', 'Open your cooperative’s store'), X('التسجيل مجاني.', 'التسجيل فابور.', 'Sign-up is free.')],
    },

    business: {
      join: '/join/business', home: '/for/business', title: X('تسويق لمطعمك أو محلك', 'تسويق للمطعم ولا المحل ديالك', 'Marketing for your restaurant or shop'),
      badge: X('للمطاعم والمقاهي والفنادق والمحلات', 'للمطاعم والقهاوي والأوطيلات والمحلات', 'For restaurants, cafés, hotels and shops'),
      h1: [X('زبائن جدد لمحلك،', 'كليان جداد للمحل ديالك،', 'New customers for your business,'), X('بموقع وصور وإعلانات تُدار عنك.', 'بموقع وتصاور وإعلانات كنديروها عليك.', 'with a site, photos and ads run for you.')],
      lead: X('نصنع موقعاً وصوراً وفيديوهات، وندير إنستغرام والإعلانات بالذكاء الاصطناعي. ترسل المعلومات، وتوافق على كل منشور قبل نشره.', 'كنصاوبو موقع وتصاور وفيديوهات، وكنسيرو إنستغرام والإعلانات بالذكاء الاصطناعي. كتصيفط المعلومات، وكتوافق على كل منشور قبل ما يتنشر.', 'We build a website, photos and videos, and run Instagram and ads with AI. You send the details and approve every post before it goes out.'),
      prompt: X('مطعم في مراكش، فناء، أطباق مغربية، حجز على واتساب…', 'ريسطو فمراكش، فناء، ماكلة مغربية، حجز فواتساب…', 'Restaurant in Marrakech, courtyard, Moroccan dishes, WhatsApp booking…'),
      go: X('ابدأ مع محلك', 'بدا مع المحل ديالك', 'Start with your business'),
      checks: [X('موقع بقائمتك وموقعك على الخريطة وزر واتساب', 'موقع فيه القائمة والبلاصة فالخريطة وزر واتساب', 'A site with your menu, map and WhatsApp button'), X('منشورات توافق عليها قبل النشر', 'منشورات كتوافق عليها قبل ما يتنشرو', 'Posts you approve before publishing'), X('أسعار واضحة', 'أثمنة واضحة', 'Clear prices')],
      flow: [
        [X('تسجّل محلك', 'كتسجل المحل ديالك', 'Register'), X('الاسم والنشاط والمدينة.', 'السمية والنشاط والمدينة.', 'Name, activity and city.'), 'pick'],
        [X('ترسل المعلومات', 'كتصيفط المعلومات', 'Send the details'), X('القائمة والساعات والعنوان والصور.', 'القائمة والساعات والعنوان والتصاور.', 'Menu, hours, address and photos.'), 'build'],
        [X('نصنع ونقترح', 'كنصاوبو وكنقترحو', 'We create'), X('الموقع والصور والمنشورات.', 'الموقع والتصاور والمنشورات.', 'Site, visuals and posts.'), 'posts'],
        [X('توافق وننشر', 'كتوافق وكننشرو', 'Approve and publish'), X('لا شيء يُنشر قبل موافقتك.', 'حتى حاجة ما كتنشر قبل الموافقة ديالك.', 'Nothing goes live without your yes.'), 'pay'],
      ],
      sections: [
        { mock: 'posts', k: X('إنستغرام والإعلانات', 'إنستغرام والإعلانات', 'Instagram and ads'), h: X('منشورات بانتظام، وأنت توافق.', 'منشورات بانتظام، ونتا كتوافق.', 'Regular posts, you approve.'), p: X('نكتب المنشور ونجهّز الصورة، ويظهر في حسابك لتوافق أو تطلب تعديلاً. الإعلانات تُطلق بميزانية تحددها أنت.', 'كنكتبو المنشور وكنوجدو التصويرة، وكيبان فالحساب ديالك باش توافق ولا تطلب تعديل. الإعلانات كتطلق بالميزانية اللي حددتي.', 'We write the post and prepare the visual; it appears in your account to approve or edit. Ads run on the budget you set.'), li: [X('تقويم منشورات واضح', 'برنامج منشورات واضح', 'A clear post calendar'), X('لا إعلان يُطلق دون موافقتك', 'حتى إعلان ما كيطلق بلا الموافقة ديالك', 'No ad without your approval')] },
      ],
      prices: F.pk,
      faq: [
        [X('من يملك الموقع والحسابات؟', 'شكون مول الموقع والحسابات؟', 'Who owns the site and accounts?'), X('المحل يبقى ملكك، وحسابات إنستغرام والإعلانات تبقى باسمك.', 'المحل ديالك، وحسابات إنستغرام والإعلانات كيبقاو بسميتك.', 'You do; Instagram and ad accounts stay in your name.')],
        [X('هل يُنشر شيء دون موافقتي؟', 'واش كيتنشر شي حاجة بلا الموافقة ديالي؟', 'Is anything published without me?'), X('لا. كل منشور يظهر في حسابك أولاً.', 'لا. كل منشور كيبان فالحساب ديالك هو الأول.', 'No. Every post shows in your account first.')],
      ],
      final: [X('ابدأ مع محلك اليوم', 'بدا مع المحل ديالك اليوم', 'Start with your business today'), X('التسجيل مجاني، والأسعار واضحة.', 'التسجيل فابور، والأثمنة واضحة.', 'Free sign-up, clear prices.')],
    },
  };
  return { A: M[who], F, X, every };
}

// ───── الوحدات: كلشي فبلاصة وحدة (كتبان غير للمسوّق، والإدارة كتشوفهم فلوحة التحكم) ─────
function modules(X) {
  return [
    ['🛍️', X('كتالوج جاهز', 'كتالوغ واجد', 'Ready catalog'), X('منتجات المعامل والتعاونيات والدروبشيبينغ، بالمخزون لكل مقاس ولون.', 'منتوجات المعامل والتعاونيات والدروبشيبينغ، بالستوك لكل مقاس ولون.', 'Factory, cooperative and dropship products with stock per size and colour.')],
    ['✨', X('إطلاق بنقرة', 'إطلاق بنقرة', 'One-click launch'), X('صور وفيديو جديدة، صفحة بيع، ونص الإعلان.', 'تصاور وفيديو جداد، صفحة بيع، والنص ديال الإعلان.', 'New photos and video, a sales page and ad copy.')],
    ['📈', X('بكسل وإعلانات', 'بيكسل وإعلانات', 'Pixels and ads'), X('ميتا وتيك توك وسناب وغوغل، والحملات تُنشأ متوقفة حتى توافق.', 'ميتا وتيك توك وسناب وغوغل، والحملات كيتصاوبو متوقفين حتى توافق.', 'Meta, TikTok, Snap and Google; campaigns are created paused until you approve.')],
    ['💬', X('وكيل واتساب', 'وكيل واتساب', 'WhatsApp agent'), X('تأكيد، عرض قطعة ثانية، متابعة، واسترجاع الطلبات المتروكة.', 'تأكيد، عرض قطعة ثانية، متابعة، واسترجاع الطلبات اللي ما تكملوش.', 'Confirmation, second-piece offer, follow-up and abandoned-order recovery.')],
    ['📞', X('فريق التأكيد', 'فريق التأكيد', 'Confirmation team'), X('اتصال بكل زبون، ونتيجة بنقرة.', 'كنعيطو لكل زبون، والنتيجة بنقرة.', 'Every customer is called; one-click outcomes.')],
    ['📦', X('المخزن والتوصيل', 'المخزن والتوصيل', 'Warehouse and delivery'), X('تغليف، ملصق، شحن وتتبع مباشر.', 'تغليف، ملصق، شحن وتتبع مباشر.', 'Packing, labels, shipping and live tracking.')],
    ['🤖', X('Autopilot الإعلانات', 'Autopilot ديال الإعلانات', 'Ads Autopilot'), X('يقرأ النتائج ويقترح الإيقاف والتكبير داخل حدودك.', 'كيقرا النتائج وكيقترح التوقيف والتكبير داخل الحدود ديالك.', 'Reads results and suggests pausing and scaling within your limits.')],
    ['💸', X('الأرباح والفواتير', 'الأرباح والفواتير', 'Earnings and invoices'), X('سحب منتظم مع فاتورة مفصّلة.', 'سحب منتظم مع فاتورة مفصلة.', 'Regular payouts with detailed invoices.')],
  ];
}

// ───── واجهات متحركة (مرسومة بالكود، بلا صور مأخوذة من مواقع أخرى) ─────
const TILE = { pick: ['👗', '🧴', '🍯'], posts: ['🍽️', '☕', '🏨'] };
function ui(kind, X, name) {
  if (kind === 'builder') return `<div class="tx-dev" aria-hidden="true">
    <div class="tx-phone"><div class="tx-notch"></div>
      <div class="tx-scr" data-cycle>
        <div class="tx-stage on"><small>${X('الكتالوج', 'الكتالوغ', 'Catalog')}</small>
          <div class="tx-prods"><div class="tx-pr sel"><i class="g1">👗</i><b>${X('عباية «لورا»', 'عباية «لورا»', '“Lora” abaya')}</b><span>149 ${X('د.م', 'درهم', 'MAD')}</span></div><div class="tx-pr"><i class="g2">🧴</i><b>${X('سيروم أركان', 'سيروم أركان', 'Argan serum')}</b><span>89</span></div><div class="tx-pr"><i class="g3">🍯</i><b>${X('عسل جبلي', 'عسل جبلي', 'Mountain honey')}</b><span>120</span></div></div>
          <div class="tx-mini"><div><span>${X('سعر الجملة', 'ثمن الجملة', 'Wholesale')}</span><b>149</b></div><div><span>${X('سعر البيع', 'ثمن البيع', 'Your price')}</span><b>299</b></div><div><span>${X('ربحك المتوقع', 'الربح ديالك', 'Your profit')}</span><b class="up">≈ 115</b></div><div><span>${X('المخزون', 'الستوك', 'Stock')}</span><b>S·M·L · 25</b></div></div>
          <div class="tx-btn">${X('أطلق هذا المنتج', 'طلق هاد المنتج', 'Launch this product')} ✨</div></div>
        <div class="tx-stage"><small>${X('الذكاء الاصطناعي يجهّز…', 'الذكاء الاصطناعي كيوجد…', 'AI is preparing…')}</small>
          <div class="tx-gen"><span class="sh"></span><span class="sh"></span><span class="sh"></span><span class="sh"></span></div>
          <ul class="tx-todo"><li class="d">${ok}${X('4 صور جديدة', '4 تصاور جداد', '4 new photos')}</li><li class="d">${ok}${X('فيديو 9:16', 'فيديو 9:16', '9:16 video')}</li><li>${X('صفحة البيع', 'صفحة البيع', 'Sales page')}</li></ul></div>
        <div class="tx-stage"><div class="tx-lp"><div class="tx-lp-img g1">👗</div><b>${X('عباية «لورا» بالدارجة', 'عباية «لورا»', '“Lora” abaya')}</b><div class="tx-sz"><span>S</span><span class="on">M</span><span>L</span></div><div class="tx-f"></div><div class="tx-f"></div><div class="tx-btn">${X('اطلب الآن · الدفع عند الاستلام', 'طلب دابا · الخلاص عند الاستلام', 'Order now · Pay on delivery')}</div></div></div>
      </div></div>
    <div class="tx-toast t1"><i>🛒</i><div><b>${X('طلبية جديدة', 'طلبية جديدة', 'New order')}</b><small>${X('الدار البيضاء · 299 د.م', 'كازا · 299 درهم', 'Casablanca · 299 MAD')}</small></div></div>
    <div class="tx-toast t2 wa"><i>💬</i><div><b>${X('أكدت الزبونة على واتساب', 'الزبونة أكدات فواتساب', 'Confirmed on WhatsApp')}</b><small>«${X('نعم، وزيد وحدة أخرى', 'إيه، وزيد وحدة', 'Yes, and add one more')}»</small></div></div>
    <div class="tx-toast t3"><i>🚚</i><div><b>${X('خرجت للتوصيل', 'خرجات للتوصيل', 'Out for delivery')}</b><small>${X('رقم التتبع جاهز', 'رقم التتبع واجد', 'Tracking ready')}</small></div></div>
    <div class="tx-toast t4 pay"><i>💸</i><div><b>+128 ${X('د.م', 'درهم', 'MAD')}</b><small>${X('أُضيفت لرصيدك', 'تزادو للرصيد ديالك', 'Added to your balance')}</small></div></div>
  </div>`;
  if (kind === 'pick') return `<div class="tx-card"><small>${X('الكتالوج', 'الكتالوغ', 'Catalog')}</small><div class="tx-prods">${TILE.pick.map((e, i) => `<div class="tx-pr${i ? '' : ' sel'}"><i class="g${i + 1}">${e}</i><b>${[X('عباية', 'عباية', 'Abaya'), X('سيروم', 'سيروم', 'Serum'), X('عسل', 'عسل', 'Honey')][i]}</b><span>${['M · L', '30 ml', '500 g'][i]}</span></div>`).join('')}</div><div class="tx-meter"><span>${X('المخزون', 'الستوك', 'Stock')}</span><b>25 / ${X('مقاس', 'مقاس', 'size')}</b></div></div>`;
  if (kind === 'build') return `<div class="tx-card"><small>${X('يجهّز الآن', 'كيوجد دابا', 'Preparing')}</small><div class="tx-gen"><span class="sh"></span><span class="sh"></span><span class="sh"></span><span class="sh"></span></div><ul class="tx-todo"><li class="d">${ok}${X('صور وفيديو جديدة', 'تصاور وفيديو جداد', 'New photos and video')}</li><li class="d">${ok}${X('صفحة البيع', 'صفحة البيع', 'Sales page')}</li><li>${X('نص الإعلان والبكسل', 'النص ديال الإعلان والبيكسل', 'Ad copy and pixel')}</li></ul></div>`;
  if (kind === 'ship' || kind === 'track') return `<div class="tx-card"><small>${X('مسار الطلبية', 'الطريق ديال الطلبية', 'Order journey')}</small><ol class="tx-line">${[[X('طلبية جديدة', 'طلبية جديدة', 'New order'), 'd'], [X('مؤكدة على واتساب', 'مأكدة فواتساب', 'Confirmed on WhatsApp'), 'd'], [X('مغلّفة · الملصق مطبوع', 'مغلفة · الملصق مطبوع', 'Packed · label printed'), 'd'], [X('قيد التوصيل', 'فالطريق', 'Out for delivery'), 'on'], [X('مسلّمة', 'توصلات', 'Delivered'), '']].map(([t, c]) => `<li class="${c}"><i></i>${t}</li>`).join('')}</ol></div>`;
  if (kind === 'pay') return `<div class="tx-card"><small>${X('فاتورة السحب', 'فاتورة السحب', 'Payout invoice')}</small><div class="tx-rule"><span>${X('الطلبيات المسلّمة', 'الطلبيات اللي توصلات', 'Delivered orders')}</span><b>${X('تُحسب تلقائياً', 'كتحسب بوحدها', 'Auto-calculated')}</b></div><div class="tx-rule"><span>${X('المرتجع', 'المرتجع', 'Returns')}</span><b>${X('لا يُقتطع منك', 'ما كيتنقصش', 'Not deducted')}</b></div><div class="tx-rule"><span>${X('التحويل', 'التحويل', 'Transfer')}</span><b>RIB</b></div><div class="tx-btn">${X('اطلب السحب', 'طلب السحب', 'Request payout')}</div></div>`;
  if (kind === 'agents') return `<div class="tx-card"><small>${X('وكيل واتساب', 'وكيل واتساب', 'WhatsApp agent')}</small><div class="tx-chat"><p class="o">${X('سلام سارة، توصلنا بطلبك. نأكدو؟ وإلا بغيتي جوج، الثانية بـ 20% أقل.', 'سلام سارة، توصلنا بطلبك. نأكدو؟ وإلا بغيتي جوج، الثانية بـ 20% أقل.', 'Hi Sara, we got your order. Confirm? A second one is 20% off.')}</p><p class="i">${X('جوج عافاك', 'جوج عافاك', 'Two please')}</p><p class="o">${X('زدنا ليك القطعة الثانية ✓', 'زدنا ليك القطعة الثانية ✓', 'Second piece added ✓')}</p></div><div class="tx-rule"><span>Autopilot</span><b>${X('إيقاف إعلان خاسر · ينتظر موافقتك', 'توقيف إعلان خاسر · كيتسنى الموافقة ديالك', 'Pause losing ad · awaiting you')}</b></div></div>`;
  if (kind === 'test') return `<div class="tx-card"><small>${X('جاهز للإطلاق', 'واجد للإطلاق', 'Ready to launch')}</small><ul class="tx-todo">${[X('الصفحة منشورة', 'الصفحة منشورة', 'Page published'), X('المخزون متوفر', 'الستوك كاين', 'Stock available'), X('صور وفيديو', 'تصاور وفيديو', 'Photos and video'), X('بكسل لكل منصة', 'بيكسل لكل منصة', 'Pixel per platform')].map(t => `<li class="d">${ok}${t}</li>`).join('')}</ul><div class="tx-two"><span class="stop">${X('توقف', 'وقف', 'Stop')}</span><span class="go">${X('كبّر', 'كبر', 'Scale')}</span></div></div>`;
  if (kind === 'stock') return `<div class="tx-card"><small>${X('المخزون لكل مقاس ولون', 'الستوك لكل مقاس ولون', 'Stock per size and colour')}</small>${[['S', X('أسود', 'كحل', 'Black'), 25], ['M', X('أسود', 'كحل', 'Black'), 12], ['L', X('بيج', 'بيج', 'Beige'), 0]].map(([s, c, n]) => `<div class="tx-rule"><span>${s} · ${c}</span><b class="${n ? '' : 'off'}">${n ? n : X('نفد · مغلق', 'سالا · مسدود', 'Sold out · closed')}</b></div>`).join('')}</div>`;
  if (kind === 'store') return `<div class="tx-card"><small>${X('متجر التعاونية', 'المتجر ديال التعاونية', 'Cooperative store')}</small><div class="tx-prods">${['🫒', '🍯', '🧼'].map((e, i) => `<div class="tx-pr"><i class="g${i + 1}">${e}</i><b>${[X('زيت أركان', 'زيت أركان', 'Argan oil'), X('عسل', 'عسل', 'Honey'), X('صابون بلدي', 'صابون بلدي', 'Natural soap')][i]}</b><span>${['250 ml', '500 g', '200 g'][i]}</span></div>`).join('')}</div><div class="tx-btn">${X('شارك الرابط', 'بارطاجي الرابط', 'Share the link')}</div></div>`;
  if (kind === 'posts') return `<div class="tx-card"><small>${X('منشور الجمعة', 'منشور نهار الجمعة', 'Friday post')}</small><div class="tx-post"><i class="g2">🍽️</i><p>${X('طاولة لأربعة في الفناء الليلة. احجز على واتساب.', 'طابلة لربعة فالفناء الليلة. حجز فواتساب.', 'A table for four in the courtyard tonight. Book on WhatsApp.')}</p></div><div class="tx-two"><span class="stop">${X('اطلب تعديلاً', 'طلب تعديل', 'Ask for edits')}</span><span class="go">${X('وافق', 'وافق', 'Approve')}</span></div></div>`;
  return '';
}

function nav(req, name, A, X) {
  const links = [['#how', X('كيف تعمل', 'كيفاش كتخدم', 'How it works')], ...(A.calc ? [['#calc', X('احسب ربحك', 'حسب الربح ديالك', 'Profit calculator')]] : []), ...(A.prices && A.prices.length ? [['#prices', X('الأسعار', 'الأثمنة', 'Pricing')]] : []), ['#faq', X('الأسئلة', 'الأسئلة', 'FAQ')]];
  return `<header class="tx-nav" data-lp-nav>
  <a class="tx-brand" href="${A.home}">${logo()}<b>${name}</b></a>
  <input type="checkbox" id="lpnav" hidden>
  <label class="tx-menu" for="lpnav" aria-label="${X('القائمة', 'القائمة', 'Menu')}"><span></span><span></span><span></span></label>
  <nav class="tx-links">${links.map(l => `<a href="${l[0]}">${l[1]}</a>`).join('')}${I.switcher(req, 'dark')}<a href="/login">${X('تسجيل الدخول', 'دخول', 'Log in')}</a></nav>
  <a class="tx-cta sm" href="${A.join}">${A.go}</a>
</header>`;
}

function page(req, who) {
  const name = h(setting('platform_name'));
  const { A, F, X } = content(req, who);
  const flowIds = A.flow.map(f => f[2]);

  const stats = [
    [F.products, X('منتج جاهز للبيع الآن', 'منتج واجد للبيع دابا', 'products ready to sell')],
    [F.cities, X('مدينة للتوصيل', 'مدينة للتوصيل', 'delivery cities')],
    [F.markets.length, F.markets.length > 1 ? X('أسواق: المغرب والخليج', 'أسواق: المغرب والخليج', 'markets: Morocco and the Gulf') : X('سوق: المغرب', 'سوق: المغرب', 'market: Morocco')],
    [F.days, X('أيام بين كل سحب', 'أيام بين كل سحب', 'days between payouts')],
  ].filter(s => s[0] > 0);

  const sec = A.sections.map((s, i) => `<section class="tx-sec${i % 2 ? ' alt' : ''} nx-rv">
  <div class="tx-wrap tx-split${i % 2 ? ' rev' : ''}">
    <div class="tx-media">${ui(s.mock, X, name)}</div>
    <div class="tx-copy"><span class="tx-k">${s.k}</span><h2 class="tx-h2">${s.h}</h2><p class="tx-p">${s.p}</p>
      <ul class="tx-list">${s.li.map(t => `<li>${ok}${t}</li>`).join('')}</ul></div>
  </div></section>`).join('');

  const calc = A.calc ? `<section class="tx-sec dark" id="calc"><div class="tx-wrap">
    <span class="tx-k">${X('احسب ربحك', 'حسب الربح ديالك', 'Profit calculator')}</span><h2 class="tx-h2">${X('كم يمكن أن تربح؟', 'شحال تقدر تربح؟', 'How much could you earn?')} <span class="dim">${X('جرّب بأرقامك.', 'جرب بالأرقام ديالك.', 'Try your numbers.')}</span></h2>
    <div class="lp-calc tx-calc" data-lpcalc data-fee="${F.fee}">
      <div>
        <label>${X('سعر البيع لزبونك', 'ثمن البيع للزبون', 'Your selling price')} <span data-o="price"></span><input type="range" min="80" max="600" step="5" value="299" data-i="price"></label>
        <label>${X('سعر الجملة', 'ثمن الجملة', 'Wholesale price')} <span data-o="cost"></span><input type="range" min="30" max="400" step="5" value="139" data-i="cost"></label>
        <label>${X('الطلبيات المسلّمة في الشهر', 'الطلبيات اللي توصلات فالشهر', 'Delivered orders per month')} <span data-o="n"></span><input type="range" min="10" max="1500" step="10" value="100" data-i="n"></label>
        <p class="tx-small">${X(`رسوم التوصيل في الحساب: ${F.fee} د.م للطلبية. المرتجع مجاني. حساب تقريبي، وليس وعداً بأرباح.`, `ثمن التوصيل فالحساب: ${F.fee} درهم للطلبية. المرتجع فابور. حساب تقريبي، ماشي وعد بالأرباح.`, `Delivery fee used: ${F.fee} MAD per order. Returns are free. An estimate, not a promise of earnings.`)}</p>
      </div>
      <div class="lp-res"><small>${X('ربحك في الشهر', 'الربح ديالك فالشهر', 'Your monthly profit')}</small><strong data-o="total">—</strong>
        <div class="ln"><span>${X('ربحك في الطلبية', 'الربح فالطلبية', 'Profit per order')}</span><b data-o="per">—</b></div>
        <a class="tx-cta block" href="${A.join}">${A.go}</a></div>
    </div></div></section>` : '';

  const PERIOD = { once: X('مرة واحدة', 'مرة وحدة', 'one-time'), month: X('في الشهر', 'فالشهر', 'per month') };
  const prices = A.prices && A.prices.length ? `<section class="tx-sec" id="prices"><div class="tx-wrap">
    <span class="tx-k">${X('الأسعار', 'الأثمنة', 'Pricing')}</span><h2 class="tx-h2">${X('خدمات واضحة بأسعار واضحة.', 'خدمات واضحة بأثمنة واضحة.', 'Clear services, clear prices.')}</h2>
    <div class="tx-prices">${A.prices.map(p => `<div class="tx-price nx-rv"><h3>${h(p.name)}</h3><p>${h(p.description || '')}</p><div class="amt"><b>${Math.round(p.price).toLocaleString('fr-MA').replace(/\u202f/g, ' ')}</b> ${X('د.م', 'درهم', 'MAD')} <small>${PERIOD[p.period] || h(p.period)}</small></div></div>`).join('')}</div></div></section>` : '';

  const body = `<div class="tx">
${nav(req, name, A, X)}
<section class="tx-hero">
  <div class="tx-mesh" aria-hidden="true"><i></i><i></i><i></i></div>
  <div class="tx-wrap tx-hero-in">
    <div class="tx-hero-copy">
      <span class="tx-badge"><b>AI</b>${A.badge}</span>
      <h1 class="tx-h1">${A.h1[0]}<span>${A.h1[1]}</span></h1>
      <p class="tx-lead">${A.lead}</p>
      <a class="tx-prompt" href="${A.join}"><span class="tx-pi">✨</span><span class="tx-pt" data-typeit="${h(A.prompt)}">${h(A.prompt)}</span><span class="tx-cta">${A.go}</span></a>
      <ul class="tx-checks">${A.checks.map(c => `<li>${ok}${c}</li>`).join('')}</ul>
    </div>
    ${ui('builder', X, name)}
  </div>
  ${stats.length ? `<div class="tx-wrap"><div class="tx-stats">${stats.map(s => `<div><b data-count="${s[0]}">${s[0]}</b><span>${s[1]}</span></div>`).join('')}</div></div>` : ''}
</section>

${who === 'marketer' ? `<section class="tx-sec" id="all"><div class="tx-wrap">
  <span class="tx-k">${X('كل شيء في منصة واحدة', 'كلشي فمنصة وحدة', 'Everything in one platform')}</span>
  <h2 class="tx-h2">${X('من المنتج إلى الربح،', 'من المنتج حتى للربح،', 'From product to profit,')} <span class="dim">${X('بدون أدوات متفرقة.', 'بلا أدوات مفرقين.', 'without scattered tools.')}</span></h2>
  <div class="tx-mods">${modules(X).map(m => `<div class="tx-mod nx-rv"><i>${m[0]}</i><b>${m[1]}</b><p>${m[2]}</p></div>`).join('')}</div>
</div></section>` : ''}

<section class="tx-story" id="how" data-story><div class="tx-wrap tx-story-in">
  <div class="tx-story-media" aria-hidden="true">${flowIds.map((m, i) => `<div class="nx-sm${i ? '' : ' on'}">${ui(m, X, name)}</div>`).join('')}</div>
  <div class="tx-story-steps"><span class="tx-k">${X('كيف تعمل', 'كيفاش كتخدم', 'How it works')}</span>
    ${A.flow.map((f, i) => `<div class="nx-st${i ? '' : ' on'}" data-i="${i}"><span class="n">0${i + 1}</span><h3>${f[0]}</h3><p>${f[1]}</p><div class="nx-st-m">${ui(f[2], X, name)}</div></div>`).join('')}
  </div>
</div></section>

${sec}
${calc}
${prices}

<section class="tx-sec" id="faq"><div class="tx-wrap tx-faq">
  <div><span class="tx-k">${X('الأسئلة الشائعة', 'الأسئلة', 'FAQ')}</span><h2 class="tx-h2">${X('لديك سؤال؟', 'عندك شي سؤال؟', 'Questions?')} <span class="dim">${X('هذه أهم الأجوبة.', 'ها أهم الأجوبة.', 'Here are the answers.')}</span></h2><a class="tx-cta" href="${A.join}">${A.go}</a></div>
  <div>${A.faq.map((f, i) => `<details class="tx-q"${i ? '' : ' open'}><summary>${f[0]}</summary><p>${f[1]}</p></details>`).join('')}</div>
</div></section>

<section class="tx-final"><div class="tx-mesh" aria-hidden="true"><i></i><i></i></div>
  <div class="tx-wrap"><h2 class="tx-h2">${A.final[0]} <span class="dim">${A.final[1]}</span></h2><a class="tx-cta lg" href="${A.join}">${A.go}</a></div>
</section>

<footer class="tx-foot"><div class="tx-wrap">
  <div class="tx-foot-in">
    <div><a class="tx-brand" href="${A.home}">${logo()}<b>${name}</b></a><p>${X('تجارتك الإلكترونية كاملة بنقرة واحدة وبالذكاء الاصطناعي.', 'التجارة الإلكترونية ديالك كاملة بنقرة وحدة وبالذكاء الاصطناعي.', 'Your whole e-commerce business in one click, with AI.')}</p></div>
    <div><a href="${A.join}">${X('التسجيل', 'التسجيل', 'Sign up')}</a><a href="/login">${X('تسجيل الدخول', 'دخول', 'Log in')}</a>${I.switcher(req, 'dark')}</div>
  </div>
  <div class="tx-legal"><span>© ${new Date().getFullYear()} ${name}</span><span>${X('صُنع في المغرب', 'مصنوع فالمغرب', 'Made in Morocco')}</span></div>
</div></footer>
</div>`;
  return layout(req, A.title, body, { bodyClass: 'lp-page tx-page' });
}

const landing = req => page(req, 'marketer');
const WHO = { marketer: 'marketer', factory: 'factory', coop: 'coop', business: 'business' };

// صفحة الدخول أو التسجيل: الفورم على جهة، ولوحة متحركة على الجهة الأخرى
function authShell(req, title, heading, sub, inner, opts = {}) {
  const name = h(setting('platform_name'));
  const X = (ar, da, en) => I.x(req, ar, da, en);
  const who = opts.who || 'marketer';
  const cap = {
    marketer: X('منتجات جاهزة، والتأكيد والتوصيل علينا.', 'منتجات واجدين، والتأكيد والتوصيل علينا.', 'Ready products. We confirm and deliver.'),
    factory: X('معملك يبيع، ونحن نؤكد ونوصل.', 'المعمل ديالك كيبيع، وحنا كنأكدو وكنوصلو.', 'Your factory sells; we confirm and deliver.'),
    coop: X('متجر لتعاونيتك، والتوصيل علينا.', 'متجر للتعاونية ديالك، والتوصيل علينا.', 'A store for your cooperative; we deliver.'),
    client: X('موقع وصور وإعلانات، وأنت توافق.', 'موقع وتصاور وإعلانات، ونتا كتوافق.', 'Site, visuals and ads; you approve.'),
  }[who] || '';
  const card = { marketer: 'ship', factory: 'stock', coop: 'store', client: 'posts' }[who] || 'ship';
  return layout(req, title, `<div class="au tx-au">
  <div class="au-form">
    <div class="tx-au-top"><a class="hero-brand" href="${opts.home || '/'}">${logo()}<b>${name}</b></a>${I.switcher(req)}</div>
    <div class="au-box">
      <h1>${heading}</h1>${sub ? `<p>${sub}</p>` : ''}
      <div class="au-card">${inner}</div>
      ${opts.alt || ''}
    </div>
  </div>
  <div class="au-vis tx-auvis"><div class="tx-mesh" aria-hidden="true"><i></i><i></i><i></i></div>
    <div class="tx-auvis-in">${ui(card, X, name)}<p class="au-cap">${cap}</p></div>
  </div>
</div>`, { bodyClass: 'au-page' });
}

module.exports = { landing, page, WHO, authShell, content };
