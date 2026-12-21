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
];
const MAP = new Map(PHRASES.map(p => [p[0], p]));
const IDX = { ar: 0, darija: 1, en: 2 };

function parse(cookie) {
  const m = /(?:^|;\s*)lang=([a-z]+)/.exec(cookie || '');
  return m && LANGS[m[1]] ? m[1] : null;
}
function middleware(req, res, next) {
  req.lang = parse(req.headers.cookie) || 'ar';
  next();
}
const langOf = req => (req && req.lang && LANGS[req.lang] ? req.lang : 'ar');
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
    if (!next.startsWith('/') || next.startsWith('//')) next = '/';
    res.setHeader('Set-Cookie', `lang=${l}; Path=/; Max-Age=${365 * 86400}; SameSite=Lax`);
    res.redirect(next);
  });
}

module.exports = { LANGS, middleware, langOf, tr, x, switcher, route, PHRASES };
