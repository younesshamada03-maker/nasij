'use strict';
// اللغات: العربية الفصحى (الأصل)، الدارجة، والإنجليزية. الاختيار كيتخزن فكوكي «lang».
// tr(req, نص بالفصحى) كيرجع الترجمة إلا كانت فالقاموس، وإلا كيرجع النص كما هو.
const LANGS = {
  ar: { dir: 'rtl', html: 'ar', name: 'العربية', short: 'ع' },
  darija: { dir: 'rtl', html: 'ar-MA', name: 'الدارجة', short: 'د' },
  en: { dir: 'ltr', html: 'en', name: 'English', short: 'EN' },
};

// [الفصحى، الدارجة، الإنجليزية]
const PHRASES = [
  ['اليوم', 'اليوم', 'Today'], ['الموديلات', 'الموديلات', 'Models'], ['المفاتيح والتجربة', 'المفاتيح والتجربة', 'Keys & test'], ['رادار المنتجات', 'رادار المنتجات', 'Product radar'], ['الخلاص', 'الخلاص', 'Payout'],
  ['تسجيل الدخول', 'دخول', 'Log in'], ['مرحباً بعودتك', 'مرحبا بيك من جديد', 'Welcome back'], ['ادخل إلى حسابك لمتابعة طلبياتك وأرباحك.', 'دخل للحساب ديالك باش تتبع الطلبيات والأرباح ديالك.', 'Log in to follow your orders and earnings.'],
  ['البريد الإلكتروني أو الهاتف', 'الإيميل ولا التيليفون', 'Email or phone'], ['كلمة المرور', 'كلمة السر', 'Password'], ['ليس لديك حساب؟', 'ما عندكش حساب؟', 'No account?'], ['سجّل مجاناً', 'تسجل فابور', 'Sign up free'],
  ['إنشاء حساب', 'فتح حساب', 'Sign up'], ['أنشئ حسابك مجاناً', 'حل الحساب ديالك فابور', 'Create your free account'], ['اسم المسؤول', 'سمية المسؤول', 'Contact name'], ['الاسم الكامل', 'السمية الكاملة', 'Full name'],
  ['اسم المصنع', 'سمية المعمل', 'Factory name'], ['اسم التعاونية', 'سمية التعاونية', 'Cooperative name'], ['اسم المحل', 'سمية المحل', 'Business name'], ['البلد', 'البلاد', 'Country'], ['المغرب', 'المغرب', 'Morocco'],
  ['الهاتف', 'التيليفون', 'Phone'], ['البريد الإلكتروني', 'الإيميل', 'Email'], ['المدينة', 'المدينة', 'City'], ['(8 أحرف على الأقل)', '(8 حروف على الأقل)', '(at least 8 characters)'], ['البريد الإلكتروني (اختياري)', 'الإيميل (إلا بغيتي)', 'Email (optional)'],
  ['إنشاء الحساب', 'حل الحساب', 'Create account'], ['لديك حساب؟', 'عندك حساب؟', 'Have an account?'],
  ['أطلق منتجاتك بنقرة: الصور والفيديو وصفحة الهبوط، والتأكيد والتوصيل علينا.', 'طلق المنتوجات ديالك بكليكة: التصاور والفيديو واللاندينغ بيج، والتأكيد والتوصيل علينا.', 'Launch products in one click: photos, video and landing page. Confirmation and delivery are on us.'],
  ['سجّل مصنعك وأضف منتجاتك ليبيعها المسوّقون.', 'سجل المعمل ديالك وزيد المنتوجات باش يبيعوهم المسوّقين.', 'Register your factory and add products for marketers to sell.'],
  // القائمة
  ['لوحة التحكم', 'لوحة التحكم', 'Dashboard'], ['رادار المنتجات', 'رادار المنتجات', 'Product radar'], ['صحة السيستيم', 'صحة السيستيم', 'System health'],
  ['الطلبيات', 'الطلبيات', 'Orders'], ['المنتجات', 'المنتجات', 'Products'], ['الدروبشيبينغ', 'الدروبشيبينغ', 'Dropshipping'], ['صفحات الهبوط', 'صفحات الهبوط', 'Landing pages'],
  ['حسابات الإعلانات', 'حسابات الإعلانات', 'Ad accounts'], ['وكالة التسويق', 'وكالة التسويق', 'Marketing agency'], ['التأكيد', 'التأكيد', 'Confirmation'], ['وكيل واتساب', 'وكيل واتساب', 'WhatsApp agent'],
  ['المخزن والتغليف', 'المخزن والتغليف', 'Warehouse & packing'], ['الحسابات', 'الحسابات', 'Accounts'], ['السحوبات', 'السحوبات', 'Payouts'], ['المدن والتوصيل', 'المدن والتوصيل', 'Cities & delivery'],
  ['الأسواق', 'الأسواق', 'Markets'], ['نقل الكتالوغ', 'نقل الكتالوغ', 'Catalog transfer'], ['صور العارضات', 'صور العارضات', 'Model photos'], ['مختبر الترندات', 'مختبر الترندات', 'Trend lab'],
  ['الإعدادات والربط', 'الإعدادات والربط', 'Settings & integrations'], ['الرئيسية', 'الرئيسية', 'Home'], ['إطلاقاتي', 'الإطلاقات ديالي', 'My launches'], ['اختبار 20$', 'تيست 20$', '$20 test'],
  ['الوكلاء الأذكياء', 'الوكلاء الأذكياء', 'AI agents'], ['طلبياتي', 'الطلبيات ديالي', 'My orders'], ['حسابي', 'الحساب ديالي', 'My account'], ['متجري', 'المتجر ديالي', 'My store'],
  ['منتجاتي الخاصة', 'المنتجات ديالي', 'My own products'], ['الأرباح والسحب', 'الأرباح والسحب', 'Earnings & payouts'], ['الإعدادات', 'الإعدادات', 'Settings'], ['الحساب والبنك', 'الحساب والبنك', 'Account & bank'],
  ['منتجاتي', 'المنتجات ديالي', 'My products'], ['المختبر', 'المختبر', 'Lab'], ['المبيعات', 'المبيعات', 'Sales'], ['طلبيات التأكيد', 'طلبيات التأكيد', 'Orders to confirm'],
  ['معلومات المحل', 'معلومات المحل', 'Business info'], ['الخدمات', 'الخدمات', 'Services'], ['المنشورات', 'المنشورات', 'Posts'], ['الموقع', 'الموقع', 'Website'],
  ['التغليف والإرسال', 'التغليف والإرسال', 'Packing & shipping'], ['المرتجعات', 'المرتجعات', 'Returns'], ['المخزون', 'المخزون', 'Stock'],
  ['مساحة المسوّق', 'مساحة المسوّق', 'Marketer workspace'], ['أطلق منتجاً', 'طلق منتج', 'Launch a product'],
  // الأدوار والأعلى
  ['الإدارة', 'الإدارة', 'Admin'], ['مسوّق', 'مسوّق', 'Marketer'], ['مصنع', 'معمل', 'Factory'], ['موظف التأكيد', 'موظف التأكيد', 'Confirmation agent'], ['زبون الوكالة', 'زبون الوكالة', 'Agency client'],
  ['تسجيل الخروج', 'خروج', 'Log out'], ['الإشعارات', 'الإشعارات', 'Notifications'], ['القائمة', 'القائمة', 'Menu'], ['الرجوع', 'رجوع', 'Back'], ['حفظ', 'حفظ', 'Save'],
  ['الصفحة غير موجودة', 'الصفحة ما كايناش', 'Page not found'], ['لا توجد بيانات بعد.', 'ما كاين حتى حاجة دابا.', 'No data yet.'],
  ['التالي', 'التالي', 'Next'], ['السابق', 'اللي قبل', 'Previous'],
  ['كل الأصناف', 'كاع الأصناف', 'All categories'],
  ['تصفية', 'صفّي', 'Filter'],
  ['أطلق هذا الموديل', 'طلق', 'Launch'],
  ['ابحث باسم أو كود المنتج', 'قلب بالسمية ولا الكود ديال الموديل', 'Search by name or code'],
  ['استيراد من Excel', 'زيد من Excel', 'Import from Excel'],
  ['كل الحالات', 'كاع الحالات', 'All statuses'],
  ['بحث', 'قلب', 'Search'],
  ['الزبون', 'الزبونة', 'Customer'],
  ['الحالة', 'الحالة', 'Status'],
  ['التاريخ', 'النهار', 'Date'],
  ['بحث: الاسم، الهاتف، الرقم', 'قلب بالسمية، التيليفون ولا رقم الطلبية', 'Search: name, phone, number'],
  ['أرباح متوقعة (قيد التوصيل)', 'الربح اللي جاي (فالطريق)', 'Expected earnings (in delivery)'],
  ['متاح الآن', 'تقدر تسحب دابا', 'Available now'],
  ['لا توجد سحوبات بعد.', 'ما زال ما سحبتي والو.', 'No payouts yet.'],
  ['لا توجد سحوبات.', 'ما كاين حتى سحب.', 'No payouts.'],
  ['المبلغ', 'المبلغ', 'Amount'],
  ['الرصيد القابل للسحب', 'الفلوس اللي تقدر تسحب', 'Withdrawable balance'],
  ['الأرباح والسحب', 'الفلوس', 'Money'],
  ['السحب', 'السحب', 'Payouts'],
  ['الفواتير والسحوبات', 'الفواتير والسحوبات', 'Invoices and payouts'],
  ['حركة الحساب', 'شنو دخل وشنو خرج', 'Account activity'],
  ['لا توجد حركات بعد.', 'ما كاين والو دابا.', 'Nothing yet.'],
  ['النوع', 'النوع', 'Type'],
  ['الطلبية', 'الطلبية', 'Order'],
  ['الفاتورة', 'الفاتورة', 'Invoice'],
  ['تم التسليم', 'توصلات', 'Delivered'],
  ['مرتجع', 'رجعات', 'Returned'],
  ['الربح', 'الربح', 'Profit'],
  ['الخلاص', 'الخلاص', 'Payout'],
  ['بعد هذه الخطوات، كل إطلاق يأخذ الرابط والبيكسلات والحساب الإعلاني تلقائياً.', 'من بعد هاد الخطوات، كل إطلاق كياخد الرابط والبيكسل بوحدو.', 'After these steps every launch uses your link and pixel automatically.'],
  ['إعداد مرة واحدة', 'كتديرها مرة وحدة', 'One-time setup'],
  ['تعديل', 'بدّل', 'Edit'],
  ['إضافة', 'زيد', 'Add'],
  ['حذف', 'حيد', 'Delete'],
  ['حفظ', 'سجل', 'Save'],
  ['الاسم', 'السمية', 'Name'],
  ['الحدث عند الطلب', 'الحدث ملي كتطلب الزبونة', 'Event on order'],
  ['إرسال من الخادم', 'كيتصيفط من السيرفر', 'Server-side'],
  ['كل البيكسلات المفعّلة تعمل على جميع صفحات الهبوط ديالك: زيارة الصفحة، بداية ملء الفورم، والطلب في صفحة الشكر.', 'كاع البيكسلات اللي مشعلين كيخدمو فكاع الصفحات ديالك: الزيارة، ملي تبدا تعمّر الفورم، والطلب فصفحة الشكر.', 'All active pixels run on all your pages: page view, form start, and the order on the thank-you page.'],
  ['إضافة بيكسل', 'زيد بيكسل', 'Add pixel'],
  ['رمز الإرسال من الخادم (اختياري: Meta Conversions API أو TikTok Events API أو Snapchat Conversions API)', 'رمز الإرسال من السيرفر (اختياري: Meta Conversions API ولا TikTok Events API ولا Snapchat Conversions API)', 'Server token (optional)'],
  ['يحسّن دقة التتبع عندما يحجب المتصفح البيكسل. تجده في مدير الأحداث للمنصة.', 'كيخلي التتبع أدق ملي المتصفح كيحبس البيكسل. كتلقاه فـ Events Manager ديال المنصة.', 'Improves tracking when the browser blocks the pixel.'],
  ['رقم الحساب RIB (24 رقم)', 'رقم الحساب RIB (24 رقم)', 'RIB (24 digits)'],
  ['كل موديل جديد كيتسنى موافقة الإدارة قبل ما يبان للبائعين.', 'كل موديل جديد كيتسنى موافقة الإدارة قبل ما يبان للبائعين.', 'Each new model waits for admin approval.'],
  ['ثمن المصنع للقطعة', 'ثمن المعمل ديال الحبة', 'Factory price per piece'],
  ['(المبلغ الذي يأخذه المصنع)', '(الفلوس اللي كياخد المعمل)', '(what the factory gets)'],
  ['(يُستعمل لربط الطلبيات، يولد تلقائياً إذا تركته فارغاً)', '(كيتولد بوحدو إلا خليتيه خاوي)', '(auto-generated if empty)'],
  ['المقاسات والألوان', 'المقاسات والألوان', 'Sizes and colors'],
  ['اكتب المقاسات والألوان مفصولة بفاصلة، ثم اضغط "توليد الجدول" وحدد الكمية لكل مقاس ولون.', 'كتب المقاسات والألوان وفرق بيناتهم بفاصلة، ومن بعد ضغط «صاوب الجدول» وكتب الكمية ديال كل مقاس ولون.', 'Type sizes and colors separated by commas, then build the table.'],
  ['المقاسات', 'المقاسات', 'Sizes'],
  ['الألوان', 'الألوان', 'Colors'],
  ['إضافة المنتج', 'زيد الموديل', 'Add model'],
  ['إضافة منتج', 'زيد موديل', 'Add model'],
  ['مثلاً: فستان طويل بالكتان، المقاسات من S حتى XL، 10 حبات فكل مقاس، الثمن 120 درهم', 'مثلا: كسوة طويلة بالكتان، المقاسات من S حتى XL، 10 حبات فكل مقاس، الثمن 120 درهم', 'e.g. long linen dress, S to XL, 10 per size, 120 MAD'],
  ['المقاس / اللون', 'المقاس / اللون', 'Size / color'],
  ['العدد', 'العدد', 'Count'],
  ['موظف التأكيد', 'موظف التأكيد', 'Confirmation agent'],
  ['ثمن المصنع', 'ثمن المعمل', 'Factory price'],
  ['المخزون', 'الستوك', 'Stock'],
  ['التأكيد', 'التأكيد', 'Confirmation'],
  ['المرتجعات', 'المرتجعات', 'Returns'],
  ['المسوّق', 'البائع', 'Seller'],
  ['إنشاء السحوبات المستحقة الآن', 'صاوب السحوبات اللي حان وقتهم دابا', 'Create due payouts now'],
  ['عدد محاولات الاتصال قبل الإلغاء', 'شحال من مرة نعيطو قبل ما نلغيو', 'Call attempts before cancelling'],
  ['تنبيه المخزون عند بقاء', 'نبّهني ملي يبقاو فالستوك', 'Stock alert at'],
  ['الحسابات الجديدة تحتاج تفعيل من الإدارة', 'الحسابات الجداد خاصهم الموافقة ديال الإدارة', 'New accounts need admin approval'],
  ['السحب كل (أيام)', 'السحب كل (أيام)', 'Payout every (days)'],
  ['حفظ الإعدادات', 'سجل الإعدادات', 'Save settings'],
  ['غير موجود', 'ما كاينش', 'Not found'],
  ['لا توجد أي طلبية في الانتظار.', 'ما كاينة حتى طلبية كتسنى.', 'No orders waiting.'],
  ['جاهزة للإرسال', 'واجدة للإرسال', 'Ready to ship'],
  ['لا توجد طلبيات مؤكدة.', 'ما كاينة حتى طلبية مأكدة.', 'No confirmed orders.'],
  ['طباعة الملصق', 'طبع الملصق', 'Print label'],
  ['تم التغليف', 'تغلفات', 'Packed'],
  ['لا توجد طلبيات مغلفة.', 'ما كاينة حتى طلبية مغلفة.', 'No packed orders.'],
  ['إعادة طباعة الملصق', 'عاود طبع الملصق', 'Reprint label'],
  ['اختر سبب الرجوع قبل تأكيد الاستلام، باش تبان الأسباب فلوحة الإدارة.', 'ختار علاش رجعات قبل ما تأكد أنها وصلات، باش تبان الأسباب للإدارة.', 'Pick a return reason before confirming.'],
  ['لا توجد مرتجعات في الانتظار.', 'ما كاينة حتى مرتجعة كتسنى.', 'No returns waiting.'],
  ['عند تأكيد الاستلام، تعود السلعة إلى المخزون تلقائياً.', 'ملي تأكد أنها وصلات، السلعة كترجع للستوك بوحدها.', 'Stock returns automatically when you confirm.'],
  ['آخر المرتجعات المستلمة', 'آخر المرتجعات اللي وصلو', 'Latest received returns'],
  ['إذا كنت تبيع أيضاً من متجر خاص بك', 'إلا كنتي كتبيع حتى من متجر ديالك', 'If you also sell from your own store'],
  ['ملخص كل ساعة للطلبيات والإعلانات', 'ملخص كل ساعة ديال الطلبيات', 'Hourly summary'],
  ['الإعدادات', 'الإعدادات', 'Settings'],
  ['البيكسلات', 'البيكسل', 'Pixels'],
  ['الرابط (الدومين)', 'الرابط (الدومين)', 'Link (domain)'],
  ['دومين فرعي مجاني أو دومينك الخاص', 'دومين فرعي فابور ولا الدومين ديالك', 'Free subdomain or your domain'],
  ['ربط', 'ربط', 'Connect'],
  ['ضبط', 'ظبط', 'Set up'],
  ['حساب الإعلانات', 'حساب الإعلانات', 'Ad account'],
  ['ربط متجرك', 'ربط المتجر ديالك', 'Connect your store'],
  ['ملخص واتساب', 'ملخص واتساب', 'WhatsApp summary'],
  ['(اختياري)', '(اختياري)', '(optional)'],
];
const MAP = new Map(PHRASES.map(p => [p[0], p]));
const IDX = { ar: 0, darija: 1, en: 2 };

function parse(cookie) {
  const m = /(?:^|;\s*)lang=([a-z]+)/.exec(cookie || '');
  return m && LANGS[m[1]] ? m[1] : null;
}
function middleware(req, res, next) {
  req.lang = parse(req.headers.cookie) || 'darija';
  next();
}
const langOf = req => (req && req.lang && LANGS[req.lang] ? req.lang : 'darija');
function tr(req, s) {
  const l = langOf(req);
  if (l === 'ar') return s;
  const p = MAP.get(s);
  return p ? p[IDX[l]] : s;
}
// x(req, فصحى، دارجة، إنجليزية)
function x(req, ar, darija, en) {
  const l = langOf(req);
  return l === 'en' ? (en ?? ar) : l === 'darija' ? (darija ?? ar) : ar;
}
// زر اختيار اللغة
function switcher(req, cls = '') {
  const cur = langOf(req);
  const back = encodeURIComponent((req.originalUrl || '/').replace(/[?&](ok|err)=[^&]*/g, ''));
  return `<div class="lsw ${cls}" role="group" aria-label="Language">${Object.entries(LANGS).map(([k, v]) =>
    `<a href="/lang/${k}?next=${back}" class="${k === cur ? 'on' : ''}" lang="${v.html}" hreflang="${v.html}">${v.name}</a>`).join('')}</div>`;
}
function route(app) {
  app.get('/lang/:l', (req, res) => {
    const l = LANGS[req.params.l] ? req.params.l : 'ar';
    let next = String(req.query.next || '/');
    if (!next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\')) next = '/';
    res.setHeader('Set-Cookie', `lang=${l}; Path=/; Max-Age=${365 * 86400}; SameSite=Lax`);
    res.redirect(next);
  });
}

// ترجمة النصوص داخل HTML (بين الوسوم) حسب القاموس
function trHtml(req, html) {
  if (langOf(req) === 'ar') return html;
  return html.replace(/>([^<>]+)</g, (m, t) => { const k = t.trim(); if (!k) return m; const v = tr(req, k); return v === k ? m : '>' + t.replace(k, v) + '<'; })
    .replace(/placeholder="([^"]+)"/g, (m, t) => { const v = tr(req, t); return v === t ? m : `placeholder="${v.replace(/"/g, '&quot;')}"`; });
}
module.exports = { LANGS, middleware, langOf, tr, x, trHtml, switcher, route, PHRASES };
