'use strict';
// الأساس المشترك ديال الداشبورد ديال الكليان: شكون عندو الحق، الستور ديالو، الحفظ بالنسخ، والصفحة بالتابات.
const fs = require('node:fs');
const path = require('node:path');
const { db, q, DATA_DIR } = require('../db');
const { h, csrfInput } = require('../ui');

for (const sql of [
  "ALTER TABLE wakala_stores ADD COLUMN client_edited INTEGER NOT NULL DEFAULT 0",
  "ALTER TABLE wakala_orders ADD COLUMN confirm TEXT NOT NULL DEFAULT 'pending'",
  "ALTER TABLE wakala_orders ADD COLUMN ship TEXT NOT NULL DEFAULT ''",
  "ALTER TABLE wakala_orders ADD COLUMN cnote TEXT",
  "ALTER TABLE wakala_orders ADD COLUMN cupdated TEXT",
]) { try { db.exec(sql); } catch {} }
db.exec(`
CREATE TABLE IF NOT EXISTS wakala_store_revs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  store_id INTEGER NOT NULL REFERENCES wakala_stores(id) ON DELETE CASCADE,
  data TEXT NOT NULL, note TEXT, by_user INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS wakala_store_revs_s ON wakala_store_revs(store_id, id);`);

// منتوج جديد على حساب القالب ديال الثيم (أول منتوج عادي، ماشي باك): نفس الخانات خاويين
const mlFor = (d, v) => { const langs = (d && d.langs) || ['ar']; const tpl = ((d && d.products) || [])[0] || {}; return (isML(tpl.name) || langs.length > 1) && !(tpl.i18n) ? Object.fromEntries(langs.map(x => [x, v])) : v; };
function newProduct(d, { name, L, cat }) {
  d.products = d.products || [];
  const langs = d.langs || ['ar'];
  const tpl = d.products.find(x => x.kind !== 'pack' && !/^pack/.test(x.cat || '')) || d.products[0] || {};
  const p = { id: 'n-' + require('node:crypto').randomBytes(4).toString('hex') };
  const MLv = v => mlFor(d, v);
  const SKIPK = new Set(['i18n', 'id', 'name', 'sizes', 'img', 'gal', 'cut', 'includes', 'price', 'old', 'badge', 'rating', 'reviews', 'video', 'poster']);
  for (const [k, v] of Object.entries(tpl)) {
    if (SKIPK.has(k)) continue;
    if (k === 'kind' || k === 'cat' || typeof v === 'number' || typeof v === 'boolean') { p[k] = v; continue; }
    if (Array.isArray(v)) p[k] = [];
    else if (isML(v)) p[k] = Object.fromEntries(langs.map(x => [x, '']));
    else if (typeof v === 'string') p[k] = '';
  }
  if (tpl.cat !== undefined) p.cat = (d.cats || []).find(x => x.id === cat) ? cat : tpl.cat;
  p.name = MLv(name);
  if (tpl.i18n && typeof tpl.i18n === 'object') {
    p.i18n = {};
    for (const [lg, o] of Object.entries(tpl.i18n)) { const n = {}; for (const [k, v] of Object.entries(o || {})) n[k] = Array.isArray(v) ? [] : typeof v === 'string' ? '' : v; n.name = name; p.i18n[lg] = n; }
  }
  return p;
}
const json = (s, d) => { try { return JSON.parse(s); } catch { return d; } };
const clip = (s, n) => String(s ?? '').trim().slice(0, n);
const IMG = path.join(DATA_DIR, 'uploads', 'wakala-store');

// ═════════ شكون عندو الحق ═════════
function projectsOf(user) {
  if (!user) return [];
  if (user.role === 'admin') return null; // الإدارة: كل مشروع
  return q.all('SELECT p.* FROM wakala_projects p WHERE p.id IN (SELECT project_id FROM wakala_access WHERE user_id = ?) ORDER BY p.id', user.id);
}
// كيرجع { p, st, d, admin, mine } ولا null
function ctxFor(req, pid) {
  if (!req.user) return null;
  const admin = req.user.role === 'admin';
  const want = Number(pid != null ? pid : (req.query.p || (req.body && req.body.p))) || 0;
  let p = null, mine = [];
  if (admin) { p = want ? q.get('SELECT * FROM wakala_projects WHERE id = ?', want) : null; mine = p ? [p] : []; }
  else { mine = projectsOf(req.user); p = mine.find(x => x.id === want) || (want ? null : mine[0]) || null; }
  if (!p) return null;
  const st = storeRow(p.id);
  return { p, st, d: st ? json(st.data, {}) : null, admin, mine };
}
const storeRow = pid => { try { return q.get('SELECT * FROM wakala_stores WHERE project_id = ?', pid); } catch { return null; } };

// ═════════ الحفظ: كل تبديل كيخلي نسخة قبلو باش نرجعو ليها ═════════
function saveStore(st, d, note, by) {
  const cur = q.get('SELECT data FROM wakala_stores WHERE id = ?', st.id);
  q.run('INSERT INTO wakala_store_revs(store_id, data, note, by_user) VALUES (?,?,?,?)', st.id, cur.data, clip(note, 200), by || null);
  q.run("UPDATE wakala_stores SET data = ?, client_edited = 1, updated_at = datetime('now') WHERE id = ?", JSON.stringify(d), st.id);
  // نخليو غير آخر 60 نسخة
  q.run('DELETE FROM wakala_store_revs WHERE store_id = ? AND id NOT IN (SELECT id FROM wakala_store_revs WHERE store_id = ? ORDER BY id DESC LIMIT 60)', st.id, st.id);
}

// ═════════ الكتبة: نص عادي ولا {ar, fr, ...} ═════════
const LANG_CODES = ['ar', 'fr', 'en', 'de', 'es', 'ko', 'zh', 'ru'];
const isML = v => v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length && Object.keys(v).every(k => LANG_CODES.includes(k)) && Object.values(v).every(x => typeof x === 'string');
const tget = (v, L) => (v == null ? '' : typeof v === 'string' ? v : isML(v) ? (v[L] ?? v.ar ?? Object.values(v)[0] ?? '') : '');
// كتبدل الكتبة فاللغة L بلا ما تمسح اللغات الأخرى
function tset(obj, key, L, val, langs) {
  const cur = obj[key];
  if (isML(cur)) { obj[key] = { ...cur, [L]: val }; return; }
  const base = (langs && langs[0]) || 'ar';
  if (L === base || !langs || langs.length < 2) obj[key] = val;
  else obj[key] = { [base]: typeof cur === 'string' ? cur : '', [L]: val };
}
// المنتوجات اللي فيهم i18n: { ar: { name, short, long }, fr: {...} } (ثيم العيادة 2)
const hasI = (p, L, k) => p && p.i18n && p.i18n[L] && typeof p.i18n[L] === 'object' && k in p.i18n[L];
const pget = (p, k, L) => (hasI(p, L, k) ? String(p.i18n[L][k] ?? '') : tget(p[k], L));
const phas = (p, k, L) => hasI(p, L, k) || p[k] != null;
function pset(p, k, L, val, langs) {
  if (p.i18n && typeof p.i18n === 'object') { p.i18n[L] = p.i18n[L] || {}; p.i18n[L][k] = val; if (k === 'name' && (L === ((langs || ['ar'])[0]))) p.name = val; return; }
  tset(p, k, L, val, langs);
}
// المسارات: "hero.title" ولا "faq.2.q"
function getPath(d, p) { return String(p).split('.').reduce((o, k) => (o == null ? undefined : o[k]), d); }
function parentOf(d, p) { const ks = String(p).split('.'); const last = ks.pop(); return [ks.reduce((o, k) => (o == null ? undefined : o[k]), d), last]; }

// كاع الكتبة اللي فالسيت (من غير المنتوجات) باش الكليان يبدلها
const SKIP_TOP = new Set(['v', 'theme', 'slug', 'langs', 'kind', 'products', 'pixels', 'sample', 'refs', 'credits', 'ui', 'private', 'media_slug', 'shots', 'design', 'custom_css', 'currency', 'secimg']);
const SKIP_KEY = new Set(['id', 'img', 'cut', 'gal', 'icon', 'href', 'url', 'video', 'poster', 'src', 'pid', 'slug', 'sha256', 'cat', 'theme', 'key', 'file', 'files', 'ico', 'mp4', 'webm', 'jpg', 'webp', 'color', 'bg', 'tint', 'lat', 'lng', 'map', 'wa', 'whatsapp', 'email', 'ig', 'instagram', 'tiktok', 'facebook', 'model3d', 'glb', 'img2', 'imgs', 'anim', 'class', 'cls', 'svg']);
const NUM_KEY = new Set(['price', 'old', 'fee', 'free_from', 'price_from', 'deposit', 'abroad_fee']);
function textFields(d) {
  const out = [];
  const walk = (v, p, key) => {
    if (out.length > 1500) return;
    if (/^media\d*$|^films?$/.test(p.split('.')[0])) return;
    if (key && SKIP_KEY.has(key)) return;
    if (isML(v)) { out.push({ path: p, kind: 'text', v }); return; }
    if (typeof v === 'string') { if (v.length >= 2 && (/\s/.test(v) || /[\u0600-\u06FF]/.test(v)) && !/^(https?:|\/|#)/.test(v)) out.push({ path: p, kind: 'text', v }); return; }
    if (typeof v === 'number') { if (key && NUM_KEY.has(key)) out.push({ path: p, kind: 'num', v }); return; }
    if (Array.isArray(v)) { v.forEach((x, i) => walk(x, p + '.' + i, key)); return; }
    if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) walk(x, p ? p + '.' + k : k, k);
  };
  for (const [k, v] of Object.entries(d || {})) if (!SKIP_TOP.has(k)) walk(v, k, k);
  return out;
}
const SEC_NAME = { brand: 'معلومات المشروع', topbar: 'الشريط العلوي', hero: 'الواجهة الرئيسية', trust: 'الثقة', proofs: 'الدلائل', process: 'طريقة عملنا', numbers: 'الأرقام', ring: 'الحلقة', cats: 'الأقسام', needs: 'الاحتياجات', features: 'المميزات', honeys: 'أنواع العسل', compare: 'المقارنة', chapters: 'الفصول', clay: 'الطين', tour: 'الجولة', certs: 'الشهادات', story: 'القصة', faq: 'الأسئلة', delivery: 'التوصيل', gift: 'الهدايا', reels: 'الفيديوهات', origin: 'الأصل', shop: 'المتجر', uses: 'الاستعمالات', wholesale: 'الجملة', subscription: 'الاشتراك', tech: 'التقنيات', symptoms: 'الأعراض', delay: 'التأخير', journey: 'المراحل', cases: 'الحالات', amb: 'الأجواء', who: 'من نحن', cars: 'السيارات', airports: 'المطارات', works: 'أعمالنا', bridal: 'العرائس', loyalty: 'الوفاء', book: 'الحجز', lab: 'المختبر', quad: 'التركيبة', test: 'التجربة', fairs: 'المعارض', crafts: 'الحرف', tints: 'الألوان', geo: 'الجغرافيا', announce: 'الإعلان', pills: 'الكلمات', problems: 'المشاكل', experience: 'التجربة', visit_steps: 'الزيارة' };
const secName = k => SEC_NAME[k] || k;
// اسم واضح لكل خانة ف«النصوص» بلاصة المسار التقني
const FIELD = { t: 'العنوان', title: 'العنوان', d: 'الوصف', desc: 'الوصف', body: 'النص', text: 'النص', name: 'الاسم', q: 'السؤال', a: 'الجواب', sub: 'العنوان الفرعي', kicker: 'العنوان التمهيدي', n: 'الرقم', s: 'النص المرافق', short: 'الوصف القصير', long: 'الوصف الكامل', specs: 'المواصفات', spec: 'المواصفة', taste: 'المذاق', best: 'الاستعمال الأمثل', us: 'نحن', them: 'غيرنا', tip: 'نصيحة', k: 'العنوان', pills: 'الكلمات', place: 'المكان', tag: 'الوسم', blurb: 'نبذة', points: 'النقاط', kind: 'النوع', when: 'التوقيت', price: 'السعر', latin: 'الاسم العلمي', line: 'السطر', for: 'مناسب لـ', p: 'الفقرة', hint: 'توضيح', sol: 'الحل', why: 'السبب', fee: 'رسوم التوصيل', fee_note: 'ملاحظة الرسوم', city: 'المدينة', note: 'ملاحظة', announce: 'الإعلان', chips: 'الوسوم', phone: 'الهاتف', phone_show: 'الهاتف المعروض', cap: 'التعليق', label: 'التسمية', tagline: 'الشعار', address: 'العنوان البريدي', days: 'الأيام', thanks: 'رسالة الشكر', caption: 'التعليق', founder: 'المؤسس', credit: 'المصدر', abroad_text: 'نص الشحن الدولي', abroad_fee: 'رسوم الشحن الدولي', free_from: 'التوصيل المجاني ابتداءً من', cod: 'الدفع عند الاستلام', city_line: 'سطر المدينة', footer_note: 'ملاحظة التذييل', gift: 'الهدية', ar: 'العربية', fr: 'الفرنسية', en: 'الإنجليزية' };
function fieldLabel(path) {
  const parts = String(path).split('.').slice(1);
  const out = [];
  let pend = 0;
  for (let i = 0; i < parts.length; i++) {
    const x = parts[i];
    if (/^\d+$/.test(x)) { if (i === parts.length - 1) out.push('العنصر ' + (Number(x) + 1)); else pend = Number(x) + 1; }
    else { out.push((FIELD[x] || x) + (pend ? ' ' + pend : '')); pend = 0; }
  }
  return out.join(' · ') || secName(String(path).split('.')[0]);
}

// ═════════ التصاور اللي فالسيت ═════════
function imagesOf(st) {
  const dir = path.join(IMG, path.basename(st.slug));
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter(f => /\.(jpg|webp)$/.test(f) && !f.startsWith('.')).sort().map(f => ({ file: f, key: f.replace(/\.(jpg|webp)$/, ''), ext: f.split('.').pop(), url: `/wakala/s/${st.slug}/${f.endsWith('.jpg') ? 'img' : 'm'}/${encodeURIComponent(f)}?v=${Math.floor(fs.statSync(path.join(dir, f)).mtimeMs / 1000)}` }));
}
const imgUrlOf = (st, key) => {
  if (!key) return '';
  const dir = path.join(IMG, path.basename(st.slug));
  for (const [e, r] of [['jpg', 'img'], ['webp', 'm']]) { const f = path.join(dir, path.basename(key) + '.' + e); if (fs.existsSync(f)) return `/wakala/s/${st.slug}/${r}/${encodeURIComponent(path.basename(key) + '.' + e)}?v=${Math.floor(fs.statSync(f).mtimeMs / 1000)}`; }
  return '';
};

// ═════════ ملف الألوان ديال الثيم ═════════
const THEME_CSS = { '4': 'store4', '5': 'store5', '6': 'store6', '7': 'store7', '8': 'store8', '9': 'store9', '10': 'store10', '11': 'store11', clinic: 'clinic', clinic2: 'clinic2', lyne: 'lyne', s1: 'salon1', s2: 'salon2', c1: 'cars1', '3': 'store3' };
function cssFileOf(d) {
  const n = THEME_CSS[d.theme] || (d.kind === 'salon' ? (d.v === 2 ? 'salon2' : 'salon1') : d.kind === 'cars' ? 'cars1' : d.v === 2 ? 'store2' : 'store');
  return path.join(__dirname, '..', '..', 'public', 'wakala', n + '.css');
}
function colorVars(d) {
  const f = cssFileOf(d);
  if (!fs.existsSync(f)) return [];
  const css = fs.readFileSync(f, 'utf8');
  const m = css.match(/:root\s*\{([^}]*)\}/);
  if (!m) return [];
  const out = [];
  for (const x of m[1].matchAll(/(--[\w-]+)\s*:\s*(#[0-9a-fA-F]{3,8})\b/g)) if (!out.find(o => o.name === x[1])) out.push({ name: x[1], def: x[2].length === 4 ? '#' + x[2].slice(1).split('').map(c => c + c).join('') : x[2].slice(0, 7) });
  return out.slice(0, 24);
}
// الستايل اللي كيتزاد فالسيت (الألوان اللي بدل الكليان + CSS ديال المساعد)
function designStyle(d) {
  const ds = d && d.design || {};
  const vars = Object.entries(ds.vars || {}).filter(([k, v]) => /^--[\w-]{1,40}$/.test(k) && /^#[0-9a-fA-F]{6}$/.test(v)).map(([k, v]) => `${k}:${v}`).join(';');
  const css = String(d && d.custom_css || '').replace(/<\/?style/gi, '').replace(/@import/gi, '').slice(0, 20000);
  if (!vars && !css) return '';
  return `<style id="wk-design">${vars ? `:root{${vars}}` : ''}${css}</style>`;
}

// ═════════ الصفحة ديال الداشبورد بالتابات ═════════
const VER = '13';
const LOGO = '<svg viewBox="0 0 16 26" aria-hidden="true"><rect x="0" y="9" width="3" height="8" rx="1.5"/><rect x="4.3" y="4" width="3" height="18" rx="1.5"/><rect x="8.6" y="0" width="3" height="26" rx="1.5"/><rect x="12.9" y="7" width="3" height="12" rx="1.5"/></svg>';
const TABS = [['home', 'الرئيسية', ''], ['orders', 'الطلبات', '/orders'], ['site', 'الموقع', '/site'], ['agent', 'المساعد', '/agent'], ['photos', 'الصور', '/photos'], ['videos', 'الفيديوهات', '/videos'], ['montage', 'المونتاج', '/montage'], ['instagram', 'Instagram', '/instagram'], ['ads', 'الإعلانات', '/ads']];
function page(req, c, tab, title, inner, opts = {}) {
  const q_ = `?p=${c.p.id}`;
  const nav = `<nav class="dtabs" aria-label="الأقسام">${TABS.map(([k, t, u]) => `<a href="/wakala/dashboard${u}${q_}"${k === tab ? ' aria-current="page"' : ''}>${t}</a>`).join('')}</nav>`;
  const pick = c.mine && c.mine.length > 1 ? `<select class="ppick" aria-label="المشروع" onchange="location='/wakala/dashboard${(TABS.find(t => t[0] === tab) || ['', '', ''])[2]}?p='+this.value">${c.mine.map(x => `<option value="${x.id}"${x.id === c.p.id ? ' selected' : ''}>${h(x.business_name)}</option>`).join('')}</select>` : '';
  return `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${h(title)} · ${h(c.p.business_name)}</title><meta name="robots" content="noindex"><meta name="csrf" content="${h(req.csrf || '')}">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;700&family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/static/wakala/style.css?v=5"><link rel="stylesheet" href="/static/wakala/dash.css?v=${VER}"></head><body class="dashp" data-page="${h(tab)}" data-p="${c.p.id}">
<div class="glow" aria-hidden="true"></div>
<header class="top"><div class="navp"><a class="logo" href="/wakala/dashboard${q_}">${LOGO}وكالة AI</a>${pick}<div class="end"><form method="post" action="/wakala/logout" style="margin:0">${csrfInput(req)}<button class="btn ghost sm">تسجيل الخروج</button></form></div></div></header>
<div class="wrap">${nav}</div>
<main class="wrap dash">${c.admin ? '<p class="note">أنت تعاين لوحة التحكم كما يراها العميل (حساب الإدارة).</p>' : ''}${req.query.err ? `<p class="alert" role="alert">${h(req.query.err)}</p>` : req.query.ok ? `<p class="okmsg">${h(req.query.ok)}</p>` : ''}${inner}</main>
<div class="toast" id="toast" role="status" aria-live="polite"></div>
<script src="/static/wakala/dash.js?v=${VER}" defer></script>${opts.js ? `<script>${opts.js}</script>` : ''}</body></html>`;
}
const noStore = res => res.setHeader('Cache-Control', 'no-store');

module.exports = { newProduct, mlFor, pget, pset, phas, json, clip, IMG, ctxFor, storeRow, saveStore, isML, tget, tset, getPath, parentOf, textFields, secName, fieldLabel, imagesOf, imgUrlOf, colorVars, designStyle, page, noStore, LANG_CODES };
