'use strict';
// الصفحة الرئيسية ديال جناح الأفيليت: عنوان ثابت، 4 خطوات، زر واحد. بلا وعود ديال حوايج ما خدامينش.
const { q, setting, num } = require('./db');
const { h, layout, logo } = require('./ui');
const I = require('./i18n');

function home(req) {
  const name = h(setting('platform_name'));
  const every = num('payout_interval_days') || 2;
  const models = q.get("SELECT COUNT(*) c FROM products WHERE status = 'active' AND owner_type = 'factory'").c;
  const cities = q.get("SELECT COUNT(*) c FROM cities WHERE active = 1 AND (market IS NULL OR market = 'MA')").c;
  const steps = [
    ['ختار موديل', 'من الموديلات ديال المعامل، بالمقاسات والستوك الحقيقي. ما كتشري والو.'],
    ['طلق بكليكة', 'كنصاوبو ليك تصاور جداد ديال الموديل، صفحة البيع بالدارجة، وفيديو للإعلان.'],
    ['طلق الإعلان ديالك', 'من الحساب الإعلاني ديالك، والبيكسل كيتسجل فيه كل طلب.'],
    ['حنا كنأكدو ونوصلو', `الزبونة كتخلص ملي توصلها، والربح ديالك كيدخل للحساب. السحب كل ${every} أيام.`],
  ];
  const faq = [
    ['واش خاصني نشري السلعة؟', 'لا. السلعة عند المعامل، ونتا كتبيع بالثمن اللي بغيتي فوق ثمن الجملة.'],
    ['شكون كيأكد مع الزبونة ويوصل؟', 'فريق التأكيد ديال المنصة كيعيط للزبونة، والمخزن كيغلف ويصيفط مع شركة التوصيل.'],
    ['فوقاش كيوصلني الربح؟', `ملي الطلبية توصل وتتخلص، الربح كيدخل للرصيد ديالك. والسحب كل ${every} أيام للحساب البنكي ديالك.`],
    ['والمرتجع؟', 'المرتجع ما كيتخصم عليك والو.'],
  ];
  const body = `<div class="af">
  <header class="af-nav"><a class="af-brand" href="/">${logo()}<b>${name}</b></a>
    <div class="af-nav-r"><a class="af-login" href="/login">دخول</a><a class="btn sm" href="/join/marketer">حل حساب</a></div></header>
  <section class="af-hero">
    <h1>بيع الحوايج بلا ستوك.<br><span>حنا كنصاوبو، نأكدو ونوصلو.</span></h1>
    <p>ختار موديل، والمنصة كتصاوب ليك التصاور وصفحة البيع والفيديو. نتا طلق الإعلان، وحنا نكملو الباقي.</p>
    <div class="af-cta"><a class="btn lg" href="/join/marketer">حل حساب بائع</a><a class="btn ghost lg" href="/login">عندي حساب</a></div>
    <ul class="af-facts">${models ? `<li><b>${models}</b> موديل واجد</li>` : ''}${cities ? `<li><b>${cities}</b> مدينة للتوصيل</li>` : ''}<li>السحب كل <b>${every}</b> أيام</li><li>المرتجع <b>فابور</b></li></ul>
  </section>
  <section class="af-sec"><h2>كيفاش كتخدم</h2>
    <ol class="af-steps">${steps.map(([t, d], i) => `<li><i>${i + 1}</i><div><h3>${h(t)}</h3><p>${h(d)}</p></div></li>`).join('')}</ol></section>
  <section class="af-sec"><h2>أسئلة</h2>${faq.map(([qq, a], i) => `<details class="af-q"${i ? '' : ' open'}><summary>${h(qq)}</summary><p>${h(a)}</p></details>`).join('')}</section>
  <section class="af-final"><h2>بدا اليوم</h2><a class="btn lg" href="/join/marketer">حل حساب بائع</a></section>
  <footer class="af-foot"><span>© ${new Date().getFullYear()} ${name}</span><a href="/for/factory">عندك معمل؟</a>${I.switcher(req, 'af-lsw')}</footer>
</div>`;
  return layout(req, `${setting('platform_name')}`, body, { bodyClass: 'af-page' });
}
module.exports = { home };
