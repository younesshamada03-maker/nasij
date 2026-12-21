'use strict';
// لوحة الإدارة الرئيسية: كل الأدوات فبلاصة وحدة بأزرار واضحة، زر يدوي لكل حاجة أوتوماتيكية،
// «شوف المنصة كـ…» (الدخول لحساب أي فئة والرجوع)، ومساحة مسوّق خاصة بالإدارة باش تطلق منتجات بيدها.
const express = require('express');
const crypto = require('node:crypto');
const { q, setting, audit } = require('../db');
const { requireRole, hashPassword } = require('../auth');
const { h, layout, money, stat, csrfInput, redirectMsg, ROLE } = require('../ui');
const I = require('../i18n');
const L = require('../logic');

const r = express.Router();
const HOME = { admin: '/admin', marketer: '/m', factory: '/f', agent: '/agent', warehouse: '/warehouse', client: '/c' };
const COOKIE = 'khs', BACK = 'khs_back';
const cookies = req => Object.fromEntries((req.headers.cookie || '').split(';').map(p => p.trim().split('=')).filter(p => p[0]).map(([k, ...v]) => [k, decodeURIComponent(v.join('='))]));
const secure = req => req.secure || req.headers['x-forwarded-proto'] === 'https';
const ck = (req, name, val, maxAge) => `${name}=${val}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure(req) ? '; Secure' : ''}`;

function newSession(userId) {
  const token = crypto.randomBytes(32).toString('hex');
  q.run('INSERT INTO sessions(token, user_id, csrf, expires_at) VALUES (?,?,?,?)', token, userId, crypto.randomBytes(16).toString('hex'), new Date(Date.now() + 864e5).toISOString());
  return token;
}
// الإدارة اللي كتشوف المنصة كمستعمل آخر (للشريط فوق الصفحة)
function backAdmin(req) {
  const t = cookies(req)[BACK];
  if (!t) return null;
  const s = q.get("SELECT u.id, u.name FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ? AND u.role = 'admin' AND u.status = 'active' AND s.expires_at > ?", t, new Date().toISOString());
  return s || null;
}
function switchTo(req, res, user, to) {
  const cur = cookies(req)[COOKIE];
  const token = newSession(user.id);
  res.append('Set-Cookie', ck(req, COOKIE, token, 86400));
  if (!backAdmin(req)) res.append('Set-Cookie', ck(req, BACK, cur, 86400));
  audit(req.user.id, 'view_as', { user: user.id, role: user.role });
  res.redirect(to || HOME[user.role] || '/');
}

// مساحة المسوّق ديال الإدارة (حساب مسوّق مربوط بالمدير)
function houseMarketer(admin) {
  const email = `house-${admin.id}@tajer.local`;
  let u = q.get("SELECT * FROM users WHERE email = ? AND role = 'marketer'", email);
  if (!u) {
    const id = Number(q.run("INSERT INTO users(role, name, email, password_hash, status) VALUES ('marketer', ?, ?, ?, 'active')",
      `${setting('platform_name')} · ${admin.name}`, email, hashPassword(crypto.randomBytes(18).toString('hex'))).lastInsertRowid);
    u = q.get('SELECT * FROM users WHERE id = ?', id);
  }
  return u;
}

r.post('/admin/workspace', requireRole('admin'), (req, res) => {
  const go = parseInt(req.query.go) || 0;
  switchTo(req, res, houseMarketer(req.user), go ? `/m/launch/${go}` : '/m');
});
r.post('/admin/as/:id', requireRole('admin'), (req, res) => {
  const u = q.get("SELECT * FROM users WHERE id = ? AND role != 'admin' AND status = 'active'", req.params.id);
  if (!u) return redirectMsg(res, '/admin', I.x(req, 'الحساب غير موجود أو غير مفعّل', 'الحساب ما كاينش ولا ما مفعلش', 'Account not found or inactive'), true);
  switchTo(req, res, u);
});
r.post('/admin/as-role/:role', requireRole('admin'), (req, res) => {
  const role = req.params.role;
  if (role === 'marketer') return switchTo(req, res, houseMarketer(req.user));
  const kind = role === 'coop' ? 'coop' : '';
  const real = role === 'coop' ? 'factory' : role;
  const u = q.get("SELECT * FROM users WHERE role = ? AND status = 'active' AND (? = '' OR kind = ?) ORDER BY id LIMIT 1", real, kind, kind);
  if (!u) return redirectMsg(res, '/admin', I.x(req, 'ما زال لا يوجد حساب من هذه الفئة. أنشئه من «الحسابات».', 'مازال ما كاين حتى حساب من هاد الفئة. صاوبو من «الحسابات».', 'No account of this type yet. Create one under Accounts.'), true);
  switchTo(req, res, u);
});
// الرجوع للإدارة (كيخدم من أي حساب، غير إلا كان كوكي الرجوع صحيح)
r.post('/admin/back', (req, res) => {
  const a = backAdmin(req);
  if (!a) return res.redirect('/login');
  const cur = cookies(req)[COOKIE];
  if (cur) q.run('DELETE FROM sessions WHERE token = ?', cur);
  res.append('Set-Cookie', ck(req, COOKIE, cookies(req)[BACK], 30 * 86400));
  res.append('Set-Cookie', ck(req, BACK, '', 0));
  res.redirect('/admin');
});

// الأزرار اليدوية لكل حاجة أوتوماتيكية
const JOBS = {
  ai: [() => require('../ai').tick(), 'توليد الصور والفيديو', 'كل 15 ثانية'],
  wa: [() => require('../waagent').tick(), 'وكيل واتساب', 'كل دقيقة'],
  autopilot: [async () => { const AP = require('../autopilot'); let n = 0; for (const a of q.all('SELECT marketer_id FROM autopilot WHERE enabled = 1')) { await AP.runFor(a.marketer_id); n++; } return n; }, 'Autopilot الإعلانات', 'حسب كل مسوّق'],
  digests: [() => L.runHourlyDigests(), 'ملخص واتساب للمسوّقين', 'كل ساعة'],
  payouts: [() => L.runDuePayouts(null).length, 'السحوبات المستحقة', 'يدوي'],
};
r.post('/admin/run/:job', requireRole('admin'), async (req, res) => {
  const j = JOBS[req.params.job];
  if (!j) return res.status(404).end();
  try { const out = await j[0](); audit(req.user.id, 'run_' + req.params.job, ''); redirectMsg(res, req.get('referer') && req.get('referer').includes('/admin') ? '/admin' : '/admin', `${I.x(req, 'تم التشغيل', 'تشغّل', 'Ran')}: ${I.tr(req, j[1])}${typeof out === 'object' && out ? ' · ' + JSON.stringify(out).replace(/[{}"]/g, '').slice(0, 120) : ''}`); }
  catch (e) { redirectMsg(res, '/admin', `${j[1]}: ${e.message}`, true); }
});

// ───── لوحة الإدارة ─────
r.get('/admin', requireRole('admin'), (req, res) => {
  const X = (a, d, e) => I.x(req, a, d, e);
  const n = sql => q.get(sql).c;
  const C = {
    products: n("SELECT COUNT(*) c FROM products WHERE status = 'active'"), pending: n("SELECT COUNT(*) c FROM products WHERE status = 'pending'"),
    orders: n('SELECT COUNT(*) c FROM orders'), toconfirm: n("SELECT COUNT(*) c FROM orders WHERE status IN ('new','no_answer','postponed')"), topack: n("SELECT COUNT(*) c FROM orders WHERE status = 'confirmed'"),
    marketers: n("SELECT COUNT(*) c FROM users WHERE role = 'marketer' AND email NOT LIKE 'house-%@tajer.local'"), factories: n("SELECT COUNT(*) c FROM users WHERE role = 'factory' AND kind != 'coop'"), coops: n("SELECT COUNT(*) c FROM users WHERE role = 'factory' AND kind = 'coop'"), clients: n("SELECT COUNT(*) c FROM users WHERE role = 'client'"),
    pages: n("SELECT COUNT(*) c FROM landing_pages WHERE status = 'published'"), launches: n('SELECT COUNT(*) c FROM launches'), payouts: n("SELECT COUNT(*) c FROM payouts WHERE status = 'requested'"),
    wa: n('SELECT COUNT(*) c FROM wa_threads WHERE needs_human = 1'), ap: n("SELECT COUNT(*) c FROM autopilot_actions WHERE status = 'proposed'"), jobs: n("SELECT COUNT(*) c FROM ai_jobs WHERE status IN ('queued','running')"),
  };
  const AI = require('../ai');
  const keys = [[X('الذكاء الاصطناعي (Claude)', 'الذكاء الاصطناعي (Claude)', 'AI text (Claude)'), AI.textEnabled()], [X('الصور والفيديو (Higgsfield)', 'التصاور والفيديو (Higgsfield)', 'Images & video (Higgsfield)'), AI.mediaEnabled() && !!setting('hf_image_model')], [X('واتساب', 'واتساب', 'WhatsApp'), L.whatsappReady()], [X('إعلانات Meta', 'إعلانات Meta', 'Meta ads'), !!(process.env.META_APP_ID && process.env.META_APP_SECRET)], [X('رابط الموقع (PUBLIC_URL)', 'رابط الموقع (PUBLIC_URL)', 'Site URL (PUBLIC_URL)'), !!process.env.PUBLIC_URL]];
  const base = require('../storage').publicBase(req);
  const btn = (job, label) => `<form method="post" action="/admin/run/${job}" class="inline">${csrfInput(req)}<button class="btn ghost sm">${label || X('شغّل الآن', 'شغّل دابا', 'Run now')}</button></form>`;
  const tool = (ic, href, title, desc, count, extra = '') => `<div class="hb-tool"><div class="hb-t"><i>${ic}</i><div><a href="${href}"><b>${title}</b></a><p>${desc}</p></div>${count !== null && count !== undefined ? `<span class="hb-n">${count}</span>` : ''}</div><div class="hb-a"><a class="btn sm" href="${href}">${X('افتح', 'حل', 'Open')}</a>${extra}</div></div>`;
  const groups = [
    [X('المنتجات والكتالوج', 'المنتجات والكتالوغ', 'Products & catalog'), [
      tool('🛍️', '/admin/products', X('المنتجات', 'المنتجات', 'Products'), X('كل المنتجات، الأسعار، المخزون، والموافقة.', 'كل المنتجات، الأثمنة، الستوك، والموافقة.', 'All products, prices, stock and approval.'), C.products, `<a class="btn ghost sm" href="/admin/products/new">${X('أضف منتجاً يدوياً', 'زيد منتج بيدك', 'Add product manually')}</a>`),
      tool('🌍', '/admin/dropship', X('الدروبشيبينغ', 'الدروبشيبينغ', 'Dropshipping'), X('استورد منتجاً من رابط (CJ وغيره).', 'جيب منتج من رابط (CJ وغيرو).', 'Import a product from a link (CJ, etc.).'), null),
      tool('📡', '/admin/radar', X('رادار المنتجات', 'رادار المنتجات', 'Product radar'), X('يبحث عن المنتجات الرابحة في الإعلانات. كل بحث بزر.', 'كيقلب على المنتجات الرابحة فالإعلانات. كل بحث بزر.', 'Finds winning products in ads. Each search is a button.'), null),
      tool('🧪', '/admin/lab', X('مختبر الترندات', 'مختبر الترندات', 'Trend lab'), X('أفكار موديلات من الترندات، بزر تشغيل يدوي.', 'أفكار موديلات من الترندات، بزر تشغيل يدوي.', 'Model ideas from trends, with a manual run button.'), null),
      tool('📦', '/admin/transfer', X('نقل الكتالوج', 'نقل الكتالوغ', 'Catalog transfer'), X('تصدير واستيراد الكتالوج كاملاً.', 'تصدير واستيراد الكتالوغ كامل.', 'Export and import the full catalog.'), null),
      tool('📸', '/admin/talent', X('صور العارضات', 'صور العارضات', 'Model photos'), X('صور العارضات بموافقتهن، للتوليد.', 'تصاور العارضات بالموافقة ديالهم، للتوليد.', 'Consented model photos for generation.'), null),
    ]],
    [X('البيع والإطلاق', 'البيع والإطلاق', 'Selling & launches'), [
      tool('✨', '#start', X('أطلق منتجاً بنقرة', 'طلق منتج بنقرة', 'One-click launch'), X('صور وفيديو جديدة + صفحة بيع + إعلان، من مساحة المسوّق ديال الإدارة.', 'تصاور وفيديو جداد + صفحة بيع + إعلان، من مساحة المسوّق ديال الإدارة.', 'New photos and video, a sales page and an ad, from the admin’s marketer workspace.'), C.launches, `<form method="post" action="/admin/workspace" class="inline">${csrfInput(req)}<button class="btn ghost sm">${X('افتح مساحة المسوّق', 'حل مساحة المسوّق', 'Open marketer workspace')}</button></form>`),
      tool('📄', '/admin/pages', X('صفحات الهبوط', 'صفحات الهبوط', 'Landing pages'), X('كل الصفحات المنشورة، مع الإخفاء والتعديل.', 'كل الصفحات المنشورة، مع الإخفاء والتعديل.', 'All published pages, hide or edit.'), C.pages),
      tool('📣', '/admin/agency', X('حسابات الإعلانات', 'حسابات الإعلانات', 'Ad accounts'), X('حسابات الوكالة لتمويل إعلانات المسوّقين الرابحين.', 'حسابات الوكالة باش نمولو الإعلانات ديال المسوّقين الرابحين.', 'Agency accounts to fund winning sellers’ ads.'), null),
      tool('🤖', '/admin', X('Autopilot الإعلانات', 'Autopilot ديال الإعلانات', 'Ads Autopilot'), X('قرارات تنتظر موافقة المسوّقين. الزر يراجع كل الحملات الآن.', 'قرارات كتسنى الموافقة ديال المسوّقين. الزر كيراجع كل الحملات دابا.', 'Decisions awaiting sellers. The button reviews all campaigns now.'), C.ap, btn('autopilot', X('راجع الإعلانات الآن', 'راجع الإعلانات دابا', 'Review ads now'))),
    ]],
    [X('الطلبيات والتوصيل', 'الطلبيات والتوصيل', 'Orders & delivery'), [
      tool('🧾', '/admin/orders', X('الطلبيات', 'الطلبيات', 'Orders'), X('كل الطلبيات بالحالة، وتغيير الحالة يدوياً.', 'كل الطلبيات بالحالة، وتبدال الحالة بيدك.', 'All orders by status; change status manually.'), C.orders),
      tool('📞', '/agent', X('التأكيد', 'التأكيد', 'Confirmation'), X('الطلبيات التي تنتظر الاتصال.', 'الطلبيات اللي كتسنى العيطة.', 'Orders waiting for a call.'), C.toconfirm),
      tool('💬', '/wa', X('وكيل واتساب', 'وكيل واتساب', 'WhatsApp agent'), X('المحادثات، المسودات، والردود اليدوية.', 'المحادثات، المسودات، والردود بيدك.', 'Chats, drafts and manual replies.'), C.wa, btn('wa') + `<a class="btn ghost sm" href="/admin/wa">${X('الإعدادات', 'الإعدادات', 'Settings')}</a>`),
      tool('📦', '/warehouse', X('المخزن والتغليف', 'المخزن والتغليف', 'Warehouse & packing'), X('تغليف، ملصقات، إرسال ومرتجعات.', 'تغليف، ملصقات، إرسال ومرتجعات.', 'Packing, labels, shipping and returns.'), C.topack),
      tool('🚚', '/admin/cities', X('المدن والتوصيل', 'المدن والتوصيل', 'Cities & delivery'), X('أثمنة التوصيل والمرتجع لكل مدينة.', 'أثمنة التوصيل والمرتجع لكل مدينة.', 'Delivery and return fees per city.'), null),
      tool('🌐', '/admin/markets', X('الأسواق', 'الأسواق', 'Markets'), X('المغرب والخليج، كل سوق بعملته.', 'المغرب والخليج، كل سوق بالعملة ديالو.', 'Morocco and the Gulf, each in its currency.'), null),
    ]],
    [X('الحسابات والأموال', 'الحسابات والفلوس', 'Accounts & money'), [
      tool('👥', '/admin/users', X('الحسابات', 'الحسابات', 'Accounts'), X(`مسوّقون ${C.marketers} · معامل ${C.factories} · تعاونيات ${C.coops}. زر «ادخل كـ» في كل حساب.`, `مسوّقين ${C.marketers} · معامل ${C.factories} · تعاونيات ${C.coops}. زر «دخل كـ» فكل حساب.`, `Sellers ${C.marketers} · factories ${C.factories} · co-ops ${C.coops}. “View as” on each account.`), null),
      tool('💸', '/admin/payouts', X('السحوبات', 'السحوبات', 'Payouts'), X('طلبات السحب والفواتير.', 'طلبات السحب والفواتير.', 'Payout requests and invoices.'), C.payouts, btn('payouts', X('نفّذ المستحقة الآن', 'دير المستحقين دابا', 'Process due now'))),
      tool('🏪', '/admin/clients', X('وكالة التسويق', 'وكالة التسويق', 'Marketing agency'), X('المطاعم والمحلات وخدماتهم.', 'المطاعم والمحلات والخدمات ديالهم.', 'Restaurants, shops and their services.'), C.clients),
    ]],
    [X('التشغيل والربط', 'التشغيل والربط', 'System & integrations'), [
      tool('⚙️', '/admin/settings', X('الإعدادات والربط', 'الإعدادات والربط', 'Settings & integrations'), X('المفاتيح، نماذج Higgsfield، التوصيل، واتساب، قواعد الإعلانات.', 'المفاتيح، النماذج ديال Higgsfield، التوصيل، واتساب، قواعد الإعلانات.', 'Keys, Higgsfield models, delivery, WhatsApp, ad rules.'), null),
      tool('🩺', '/admin/health', X('صحة السيستيم', 'صحة السيستيم', 'System health'), X('هل كل ربط يعمل.', 'واش كل ربط خدام.', 'Whether each integration works.'), null),
      tool('🎬', '/admin/settings#hf', X('توليد الصور والفيديو', 'توليد التصاور والفيديو', 'Image & video generation'), X('المهام قيد التوليد. الزر يشغّلها الآن.', 'المهام اللي كتولد. الزر كيشغلهم دابا.', 'Jobs being generated. The button runs them now.'), C.jobs, btn('ai')),
      tool('📲', '/admin/settings', X('ملخص واتساب للمسوّقين', 'ملخص واتساب للمسوّقين', 'WhatsApp digest for sellers'), X('يُرسل كل ساعة لمن فعّله.', 'كيتصيفط كل ساعة للي فعلو.', 'Sent hourly to those who enabled it.'), null, btn('digests', X('أرسل الآن', 'صيفط دابا', 'Send now'))),
    ]],
  ];
  const roles = [['marketer', X('مسوّق', 'مسوّق', 'Seller'), '🧑‍💼'], ['factory', X('معمل', 'معمل', 'Factory'), '🏭'], ['coop', X('تعاونية', 'تعاونية', 'Co-op'), '🌿'], ['client', X('مطعم أو محل', 'مطعم ولا محل', 'Restaurant/shop'), '🍽️'], ['agent', X('موظف التأكيد', 'موظف التأكيد', 'Confirmation agent'), '📞'], ['warehouse', X('المخزن', 'المخزن', 'Warehouse'), '📦']];
  const joins = [['marketer', X('المسوّقون', 'المسوّقين', 'Sellers'), '/'], ['factory', X('المعامل', 'المعامل', 'Factories'), '/for/factory'], ['coop', X('التعاونيات', 'التعاونيات', 'Co-ops'), '/for/coop'], ['business', X('المطاعم والمحلات', 'المطاعم والمحلات', 'Restaurants & shops'), '/for/business']];
  const top = q.all("SELECT p.id, p.name, p.code, p.wholesale_price, (SELECT id FROM creatives c WHERE c.product_id = p.id AND c.kind = 'image' ORDER BY id LIMIT 1) img FROM products p WHERE p.status = 'active' ORDER BY p.id DESC LIMIT 6");

  res.send(layout(req, 'لوحة التحكم', `
  <section class="hb-hero" id="start">
    <div><h2>${X('ابدأ من هنا', 'بدا من هنا', 'Start here')}</h2><p>${X('كل أداة في المنصة موجودة تحت، وكل شيء أوتوماتيكي له زر يدوي. لتطلق منتجاً بنفسك، افتح مساحة المسوّق ديال الإدارة.', 'كل أداة فالمنصة كاينة لتحت، وكل حاجة أوتوماتيكية عندها زر يدوي. باش تطلق منتج بيدك، حل مساحة المسوّق ديال الإدارة.', 'Every tool is below, and every automation has a manual button. To launch a product yourself, open the admin’s marketer workspace.')}</p></div>
    <div class="hb-go">
      <form method="post" action="/admin/workspace">${csrfInput(req)}<button class="btn lg">✨ ${X('أطلق منتجاً بنقرة', 'طلق منتج بنقرة', 'Launch a product')}</button></form>
      <a class="btn ghost lg" href="/admin/products/new">➕ ${X('أضف منتجاً', 'زيد منتج', 'Add a product')}</a>
    </div>
    ${top.length ? `<div class="hb-prods">${top.map(p => `<form method="post" action="/admin/workspace?go=${p.id}" class="hb-prod">${csrfInput(req)}<button>${p.img ? `<img src="${require('../storage').creativeSrc(p.img)}" alt="" loading="lazy">` : '<span>🛍️</span>'}<b>${h(p.name)}</b><small>${money(p.wholesale_price)} · ${X('أطلق', 'طلق', 'Launch')} ✨</small></button></form>`).join('')}</div>` : ''}
  </section>

  <div class="hb-keys">${keys.map(([l, okk]) => `<span class="${okk ? 'on' : 'off'}">${okk ? '●' : '○'} ${l}</span>`).join('')}<a href="/admin/health">${X('التفاصيل', 'التفاصيل', 'Details')}</a></div>

  <div class="card"><h3>👀 ${X('شاهد المنصة كما تراها كل فئة', 'شوف المنصة كيف كتشوفها كل فئة', 'See the platform as each role')}</h3>
    <p class="muted">${X('تدخل إلى حساب من الفئة وترى أزرارها وصفحاتها، ثم ترجع للإدارة من الشريط فوق.', 'كتدخل لحساب من الفئة وكتشوف الأزرار والصفحات ديالها، ومن بعد كترجع للإدارة من الشريط اللي لفوق.', 'Enter an account of that role and see its buttons and pages, then return from the bar at the top.')}</p>
    <div class="hb-roles">${roles.map(([k, l, ic]) => `<form method="post" action="/admin/as-role/${k}">${csrfInput(req)}<button class="btn ghost">${ic} ${l}</button></form>`).join('')}</div></div>

  <div class="card"><h3>🔗 ${X('رابط لكل فئة', 'رابط لكل فئة', 'A link per role')}</h3>
    ${joins.map(([k, l, pg]) => `<div class="grid2"><label>${l} · ${X('الصفحة', 'الصفحة', 'Page')}<div class="copyrow"><input readonly dir="ltr" value="${h(base)}${pg}"></div></label><label>${l} · ${X('التسجيل', 'التسجيل', 'Sign-up')}<div class="copyrow"><input readonly dir="ltr" value="${h(base)}/join/${k}"></div></label></div>`).join('')}</div>

  <div id="tools">${groups.map(([g, items]) => `<h3 class="hb-g">${g}</h3><div class="hb-grid">${items.join('')}</div>`).join('')}</div>

  ${C.orders ? `<a class="btn ghost" href="/admin/stats">${X('الأرقام والإحصائيات', 'الأرقام والإحصائيات', 'Numbers & stats')}</a>` : `<div class="card empty"><p>${X('ما زالت لا توجد طلبيات. الأرقام تظهر هنا مع أول طلبية.', 'مازال ما كاين حتى طلبية. الأرقام غادي يبانو هنا مع أول طلبية.', 'No orders yet. Numbers appear here with the first order.')}</p></div>`}`));
});

module.exports = { router: r, backAdmin };
