'use strict';
const { setting, q } = require('./db');
const I = require('./i18n');

function h(v) {
  if (v === null || v === undefined) return '';
  return String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
const NUM_FMT = new Intl.NumberFormat('fr-MA', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
const DATE_FMT = new Intl.DateTimeFormat('fr-MA', { timeZone: 'Africa/Casablanca', year: 'numeric', month: '2-digit', day: '2-digit' });
const DT_FMT = new Intl.DateTimeFormat('fr-MA', { timeZone: 'Africa/Casablanca', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false });
function money(v) {
  const n = Number(v) || 0;
  return `${NUM_FMT.format(n)} ${h(setting('currency'))}`;
}
// مبلغ الطلبية بعملة السوق ديالها (طلبيات الخليج)
function omoney(o, v = o.total_price) {
  if (!o || !o.currency || o.currency === 'MAD') return money(v);
  return `${NUM_FMT.format(Number(v) || 0)} ${h(require('./markets').get(o.market).symbol)}`;
}
function date(v, withTime = true) {
  if (!v) return '—';
  const d = new Date(v.includes('T') ? v : v.replace(' ', 'T') + 'Z');
  if (isNaN(d)) return h(v);
  return (withTime ? DT_FMT : DATE_FMT).format(d);
}

const STATUS = {
  new: ['جديدة', 'blue'],
  no_answer: ['ما جاوبش', 'amber'],
  postponed: ['مأجلة', 'amber'],
  confirmed: ['مأكدة', 'teal'],
  cancelled: ['ملغية', 'gray'],
  out_of_stock: ['سالا الستوك', 'red'],
  needs_mapping: ['موديل ما معروفش', 'red'],
  packed: ['مغلفة', 'purple'],
  shipped: ['فالطريق', 'purple'],
  delivered: ['توصلات', 'green'],
  returned: ['رجعات', 'red'],
};
const PRODUCT_STATUS = {
  pending: ['كيتسنى الموافقة', 'amber'], active: ['معروض', 'green'], hidden: ['مخبي', 'gray'], awaiting_stock: ['كيتسنى السلعة', 'amber'],
};
const ROLE = { admin: 'الإدارة', marketer: 'بائع', factory: 'معمل', agent: 'موظف التأكيد', warehouse: 'المخزن', client: 'زبون' };
const PAYOUT_STATUS = { requested: ['كيتعالج', 'amber'], paid: ['تخلص', 'green'], rejected: ['مرفوض', 'red'] };

function badge(map, key) {
  const [label, color] = map[key] || [key, 'gray'];
  return `<span class="badge b-${color}">${h(label)}</span>`;
}
const statusBadge = s => badge(STATUS, s);

// القوائم: الأفيلييت بوحدو. كل حساب كيشوف غير الخدمة ديالو.
const NAV = {
  admin: [
    ['/admin', 'اليوم', 'grid'], ['/admin/radar', 'رادار المنتجات', 'pulse'], ['/admin/products', 'الموديلات', 'tag'], ['/admin/beauty', 'الكوسميتيك', 'spark'], ['/admin/orders', 'الطلبيات', 'box'], ['/wa', 'وكيل واتساب', 'phone'],
    ['/admin/users', 'الحسابات', 'users'], ['/admin/wakala', 'الوكالة', 'spark'], ['/admin/payouts', 'الخلاص', 'cash'], ['/admin/health', 'المفاتيح والتجربة', 'spark'], ['/admin/backup', 'النسخة الاحتياطية', 'box'], ['/admin/settings', 'الإعدادات', 'gear'],
  ],
  marketer: [
    ['/m/home', 'الرئيسية', 'home'], ['/m/catalog', 'الموديلات', 'tag'], ['/m/assistant', 'الـ agent AI', 'spark'], ['/m/launches', 'الإطلاقات ديالي', 'spark'], ['/m/ads', 'الإعلانات', 'mega'], ['/m/orders', 'الطلبيات', 'box'], ['/m/agents', 'وكيل واتساب', 'phone'], ['/beauty/app', 'الكوسميتيك', 'spark'], ['/wallet', 'الفلوس', 'cash'], ['/m/setup', 'الحساب', 'user'],
  ],
  factory: [
    ['/f/products', 'الموديلات ديالي', 'tag'], ['/f/stock', 'الستوك', 'pack'], ['/f/orders', 'المبيعات', 'box'], ['/wallet', 'الخلاص', 'cash'],
  ],
  agent: [['/agent', 'التأكيد', 'phone'], ['/wa', 'وكيل واتساب', 'spark'], ['/profile', 'الحساب', 'user']],
  client: [['/c', 'الرئيسية', 'grid'], ['/profile', 'الحساب', 'user']],
  warehouse: [['/warehouse', 'التغليف والإرسال', 'pack'], ['/warehouse/returns', 'المرتجعات', 'box'], ['/warehouse/stock', 'الستوك', 'tag'], ['/profile', 'الحساب', 'user']],
};
// صفحات كتبان مختارة فالقائمة ولو كان الرابط مختلف
const NAV_ALIAS = [[/^\/admin\/wa(\/|$)/, '/wa'], [/^\/m\/launch\//, '/m/catalog'], [/^\/m\/lp/, '/m/launches'], [/^\/(agent|warehouse)/, '/admin/orders'], [/^\/(admin\/cities|admin\/talent|admin\/pages)/, '/admin/settings'], [/^\/(profile|m\/pixels|m\/domains)/, '/m/setup']];

const ICONS = {
  bot: '<rect x="4" y="8" width="16" height="12" rx="3"/><path d="M12 4v4M9 13h.01M15 13h.01M9 17h6"/>',
  camera: '<path d="M3 7h4l2-3h6l2 3h4v13H3z"/><circle cx="12" cy="13" r="4"/>',
  page: '<path d="M5 3h10l4 4v14H5zM15 3v4h4M8 12h8M8 16h5"/>',
  pulse: '<path d="M3 12h4l3-7 4 14 3-7h4"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>',
  mega: '<path d="M3 10v4h4l6 4V6L7 10zM16 9a4 4 0 0 1 0 6M19 6a8 8 0 0 1 0 12"/>',
  spark: '<path d="M12 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2z"/>',
  grid: '<path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z"/>',
  box: '<path d="M3 7l9-4 9 4-9 4-9-4zM3 7v10l9 4 9-4V7M12 11v10"/>',
  tag: '<path d="M3 12V3h9l9 9-9 9-9-9z"/><circle cx="7.5" cy="7.5" r="1.5"/>',
  phone: '<path d="M5 3h4l2 5-3 2a11 11 0 006 6l2-3 5 2v4a2 2 0 01-2 2A17 17 0 013 5a2 2 0 012-2z"/>',
  pack: '<path d="M4 8h16v12H4zM2 4h20v4H2zM10 12h4"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2 20c0-4 3-6 7-6s7 2 7 6M16 4a3.5 3.5 0 010 7M18 14c2.5.5 4 2.5 4 6"/>',
  cash: '<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="3"/>',
  truck: '<path d="M1 5h13v11H1zM14 9h4l4 4v3h-8z"/><circle cx="5" cy="18" r="2"/><circle cx="18" cy="18" r="2"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/>',
  link: '<path d="M10 14a5 5 0 007 0l3-3a5 5 0 00-7-7l-1 1M14 10a5 5 0 00-7 0l-3 3a5 5 0 007 7l1-1"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-7 8-7s8 3 8 7"/>',
  home: '<path d="M4 11l8-7 8 7v9a1 1 0 0 1-1 1h-5v-6h-4v6H5a1 1 0 0 1-1-1z"/>',
  bell: '<path d="M6 8a6 6 0 0112 0c0 7 3 8 3 8H3s3-1 3-8M10 20a2 2 0 004 0"/>',
};
const icon = (n, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n] || ''}</svg>`;

function logo() {
  return `<svg class="logo" viewBox="0 0 40 40" aria-hidden="true"><defs><linearGradient id="lg-r" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFD98A"/><stop offset="1" stop-color="#F59E0B"/></linearGradient></defs><rect width="40" height="40" rx="12" fill="url(#lg-r)"/><path d="M9 27.5l7.5-7.5 5 5L31 15.5" fill="none" stroke="#0B1020" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/><path d="M24.5 14.5H32v7.5" fill="none" stroke="#0B1020" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}

function csrfInput(req) { return req && req.csrf ? `<input type="hidden" name="_csrf" value="${h(req.csrf)}">` : ''; }

function flash(req) {
  const ok = req.query && req.query.ok, err = req.query && req.query.err;
  return (ok ? `<div class="flash ok">${h(ok)}</div>` : '') + (err ? `<div class="flash err">${h(sellerSafe(req, err))}</div>` : '');
}

// البائع والمعمل ما كيشوفوش السميات ديال الخدمات التقنية، الأثمنة ديالها، المفاتيح ولا الأخطاء التقنية.
// الإدارة (ولا الإدارة ملي كتشوف كبائع) كتشوف كلشي كيما هو.
const TECH = /(Claude|Anthropic|Higgsfield|Kling|Seedance|qwen|Apify|OpenAI|Gemini|\bAPI\b|credits?|console\.|not_enough|model_not_found|\b40[0-9]\b|\b50[0-9]\b|مفتاح|دولار|\{")/i;
// ملي الإدارة كتدخل كبائع، كتشوف بالضبط داكشي اللي كيشوفو البائع
function isStaff(req) { return !!(req && req.user && req.user.role === 'admin'); }
function sellerSafe(req, text, fallback) {
  if (!text || isStaff(req) || !TECH.test(String(text))) return text;
  if (/فيديو/.test(text) && /الكاتالوغ|تصاور/.test(text)) return 'الفيديو ما تصاوبش هاد المرة، والصفحة خدامة بتصاور الموديل.';
  if (/الكاتالوغ/.test(text)) return 'الصفحة تكملات بالتصاور الحقيقيين ديال الموديل.';
  return fallback || 'وقع مشكل تقني مؤقت عندنا. الفريق توصل بيه، عاود جرب من بعد شوية.';
}
// شبكة أمان فالصفحة كاملة: سميات الخدمات كتولي «AI»
const sellerHtml = (req, html) => isStaff(req) ? html : String(html).replace(/Claude|Higgsfield|Anthropic/g, 'AI');

function layout(req, title, body, opts = {}) {
  const name = h(setting('platform_name'));
  const user = req.user;
  let nav = '', top = '';
  if (user) {
    const unread = q.get('SELECT COUNT(*) c FROM notifications WHERE user_id = ? AND is_read = 0', user.id).c;
    const path = ((req.originalUrl || req.url || '/').split('?')[0]).replace(/\/+$/, '') || '/';
    const items = NAV[user.role] || [];
    // الخانة اللي كتطابق أكثر (أطول رابط)، وإلا الرابط البديل
    let best = null; for (const [href] of items) if ((path === href || path.startsWith(href + '/')) && (!best || href.length > best.length)) best = href;
    if (!best) for (const [re, to] of NAV_ALIAS) if (re.test(path) && items.some(i => i[0] === to)) { best = to; break; }
    const exact = items.find(i => i[0] === path);
    if (exact) title = exact[1];
    nav = items.map(([href, label, ic]) => {
      const active = href === best ? ' active' : '';
      return `<a class="nav-a${active}" href="${href}">${icon(ic)}<span>${I.tr(req, label)}</span></a>`;
    }).join('');
    const dk = user.role === 'marketer';
    const bal = dk ? `<a class="bal" href="/wallet">${icon('cash', 'sm')}<b>${money(Math.max(0, require('./logic').balance(user.id)))}</b></a>` : '';
    top = `${bal}
      <a class="bell" href="/notifications" title="الإشعارات">${icon('bell')}${unread ? `<b>${unread > 99 ? '99+' : unread}</b>` : ''}</a>
      <div class="who"><span>${h(user.name)}</span><small>${I.tr(req, ROLE[user.role])}</small></div>
      <form method="post" action="/logout">${csrfInput(req)}<button class="btn ghost sm">${I.tr(req, 'تسجيل الخروج')}</button></form>`;
  }
  return `<!doctype html>
<html lang="${I.LANGS[I.langOf(req)].html}" dir="${I.LANGS[I.langOf(req)].dir}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#0B1020">
<title>${h(I.tr(req, title))} · ${name}</title>
<link rel="icon" href="/static/favicon.svg">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&family=Readex+Pro:wght@400;600;700;800&display=swap">
<link rel="stylesheet" href="/static/style.css?v=${require('./assetver')}">
${user && user.role === 'marketer' ? `<link rel="stylesheet" href="/static/dash.css?v=${require('./assetver')}">` : ''}
${opts.head || ''}
</head>
<body class="${user ? 'app' : 'public'}${user && user.role === 'marketer' ? ' dk' + (user.wing === 'beauty' || /^\/beauty/.test(req.path || '') ? ' bt' : '') : ''}${opts.bodyClass ? ' ' + opts.bodyClass : ''}">
${user ? `
<input type="checkbox" id="navtoggle" hidden>
<aside class="side">
  <a class="brand" href="/">${logo()}<span>${name}</span></a>
  <nav>${nav}</nav>
  ${I.switcher(req, 'side-lsw')}
</aside>
<label for="navtoggle" class="scrim"></label>
<div class="main">
  <header class="top">
    <label for="navtoggle" class="burger" aria-label="القائمة"><span></span><span></span><span></span></label>
    <h1>${h(I.tr(req, title))}</h1>
    <div class="top-r">${top}</div>
  </header>
  ${(() => { const a = user.role !== 'admin' && require('./routes/hub').backAdmin(req); return a ? `<div class="asbar"><span>${I.x(req, 'أنت ترى المنصة كـ', 'كتشوف المنصة كـ', 'You are viewing as')} <b>${h(user.name)}</b> · ${I.tr(req, ROLE[user.role])}</span><form method="post" action="/admin/back">${csrfInput(req)}<button class="btn sm">${I.x(req, 'رجوع للإدارة', 'رجع للإدارة', 'Back to admin')}</button></form></div>` : ''; })()}
  ${user.role === 'marketer' ? bottomNav(req, (((req.originalUrl || req.url || '/').split('?')[0]).replace(/\/+$/, '') || '/')) : ''}
  <main class="content">${sellerHtml(req, flash(req) + I.trHtml(req, body))}</main>
</div>` : `<main class="public-main">${flash(req)}${body}</main>`}
<script src="/static/app.js?v=${require('./assetver')}" defer></script>
</body></html>`;
}

// القائمة التحتانية ديال البائع فالتيليفون (بحال الديمو): 4 خانات والوكيل فالوسط
function bottomNav(req, path) {
  const beauty = req.user.wing === 'beauty';
  const it = [['/m/home', 'الرئيسية', 'home'], [beauty ? '/beauty/app' : '/m/catalog', beauty ? 'الكوسميتيك' : 'الموديلات', 'tag'], ['/m/assistant', 'الـ agent AI', 'spark', 1], ['/m/orders', 'الطلبيات', 'box'], ['/wallet', 'الفلوس', 'cash']];
  return `<nav class="bnav" aria-label="القائمة">${it.map(([href, t, ic, mid]) => `<a href="${href}" class="${mid ? 'mid' : ''}${path === href || path.startsWith(href + '/') ? ' on' : ''}">${mid ? `<span class="orb">${icon(ic)}</span>` : icon(ic)}<span>${I.tr(req, t)}</span></a>`).join('')}</nav>`;
}

function table(headers, rows, empty = 'لا توجد بيانات بعد.') {
  if (!rows.length) return `<div class="empty">${h(empty)}</div>`;
  return `<div class="tbl-wrap"><table class="tbl"><thead><tr>${headers.map(x => `<th>${x}</th>`).join('')}</tr></thead>
<tbody>${rows.map(r => `<tr>${r.map((c, i) => `<td data-l="${h(String(headers[i]).replace(/<[^>]+>/g, ''))}">${c ?? ''}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}

function stat(label, value, sub = '', tone = '') {
  return `<div class="stat ${tone}"><small>${h(label)}</small><strong>${value}</strong>${sub ? `<span>${sub}</span>` : ''}</div>`;
}

function pager(req, total, per) {
  const page = Math.max(1, parseInt(req.query.page) || 1);
  const pages = Math.ceil(total / per);
  if (pages <= 1) return '';
  const qs = p => { const u = new URLSearchParams(req.query); u.set('page', p); return '?' + u.toString(); };
  return `<div class="pager">${page > 1 ? `<a class="btn ghost sm" href="${qs(page - 1)}">السابق</a>` : ''}<span>صفحة ${page} من ${pages}</span>${page < pages ? `<a class="btn ghost sm" href="${qs(page + 1)}">التالي</a>` : ''}</div>`;
}
function pageArgs(req, per = 30) {
  const page = Math.max(1, parseInt(req.query.page) || 1);
  return { limit: per, offset: (page - 1) * per };
}

function redirectMsg(res, to, msg, isErr = false) {
  const sep = to.includes('?') ? '&' : '?';
  res.redirect(`${to}${sep}${isErr ? 'err' : 'ok'}=${encodeURIComponent(msg)}`);
}

module.exports = { isStaff, sellerSafe, sellerHtml, omoney, h, money, date, STATUS, PRODUCT_STATUS, ROLE, PAYOUT_STATUS, badge, statusBadge, layout, table, stat, pager, pageArgs, csrfInput, icon, logo, redirectMsg };
