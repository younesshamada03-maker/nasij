'use strict';
// داشبورد LYNE MEDICAL: أقسام خاصة بخدمتو (شريك فتح عيادات الأسنان من الدراسة حتى الافتتاح)
//  - العملاء المحتملون: طلبات الدراسة ديال السيت (الفورم + الحاسبة + المستشار) بمراحل ومتابعة
//  - مشاريع العيادات: تتبع كل عيادة عبر المراحل التسع ديال الموقع
//  - عروض الأسعار: Devis كيتطبع PDF بالهوية ديال LYNE
// كلشي بالعربية الفصحى، وكيخدم فالتيليفون والبيسي. ما كيخلص حتى كريدي.
const express = require('express');
const { db, q, audit } = require('../db');
const { h } = require('../ui');
const C = require('./dash-core');

db.exec(`CREATE TABLE IF NOT EXISTS wakala_crm_leads (
  order_id INTEGER PRIMARY KEY REFERENCES wakala_orders(id) ON DELETE CASCADE,
  project_id INTEGER NOT NULL, stage TEXT NOT NULL DEFAULT 'new', value INTEGER, next_at TEXT, next_note TEXT, updated_at TEXT
);
CREATE TABLE IF NOT EXISTS wakala_crm_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT, project_id INTEGER NOT NULL, order_id INTEGER, cproject_id INTEGER,
  kind TEXT NOT NULL, text TEXT NOT NULL, by_user INTEGER, at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS wakala_crm_events_o ON wakala_crm_events(order_id, id);
CREATE TABLE IF NOT EXISTS wakala_crm_projects (
  id INTEGER PRIMARY KEY AUTOINCREMENT, project_id INTEGER NOT NULL, order_id INTEGER,
  name TEXT NOT NULL, doctor TEXT, phone TEXT, city TEXT, chairs INTEGER, budget INTEGER,
  start_at TEXT, target_at TEXT, phases TEXT NOT NULL DEFAULT '[]', notes TEXT, status TEXT NOT NULL DEFAULT 'active',
  created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT
);
CREATE TABLE IF NOT EXISTS wakala_crm_quotes (
  id INTEGER PRIMARY KEY AUTOINCREMENT, project_id INTEGER NOT NULL, order_id INTEGER, cproject_id INTEGER,
  number TEXT NOT NULL, client TEXT NOT NULL, client_phone TEXT, client_city TEXT, lines TEXT NOT NULL DEFAULT '[]',
  discount REAL NOT NULL DEFAULT 0, tva REAL NOT NULL DEFAULT 20, valid_days INTEGER NOT NULL DEFAULT 30, notes TEXT,
  status TEXT NOT NULL DEFAULT 'draft', created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT
);`);

const isLyne = c => !!(c && c.d && c.d.theme === 'lyne');
const STAGES = [
  ['new', 'طلب جديد', 'blue'], ['contacted', 'تم التواصل', 'cyan'], ['meeting', 'موعد / زيارة', 'violet'],
  ['quote', 'عرض سعر مُرسَل', 'amber'], ['signed', 'تم التوقيع', 'green'], ['lost', 'لم يتم', 'gray'],
];
const OPEN = new Set(['new', 'contacted', 'meeting', 'quote']);
const STAGE = Object.fromEntries(STAGES.map(s => [s[0], s]));
const QST = { draft: ['مسودة', 'mute'], sent: ['أُرسل', 'warn'], accepted: ['مقبول', 'ok'], refused: ['مرفوض', 'bad'] };
// أصناف جاهزة لعروض الأسعار (من أقسام الموقع)
const PRESETS = ['Étude de projet & business plan', 'Plans 2D / rendus 3D', 'Travaux d’aménagement (m²)', 'Fauteuil / unité dentaire', 'Radiologie intra-orale', 'Panoramique / CBCT', 'Scanner intra-oral', 'Autoclave & stérilisation', 'Compresseur & aspiration', 'Mobilier de cabinet', 'Dossier de financement bancaire', 'Recrutement & formation', 'Pack lancement marketing'];

const money = n => `<bdi>${Math.round(Number(n) || 0).toLocaleString('fr-FR').replace(/\u202f/g, '\u00a0')}</bdi> درهم`;
const num = n => Math.round(Number(n) || 0).toLocaleString('fr-FR').replace(/\u202f/g, '\u00a0');
const today = () => new Date().toISOString().slice(0, 10);
const daysAgo = at => { const d = Math.floor((Date.now() - new Date(String(at).replace(' ', 'T') + 'Z').getTime()) / 864e5); return d <= 0 ? 'اليوم' : d === 1 ? 'أمس' : `منذ ${d} أيام`; };
const phaseNames = c => {
  const it = (c.d.steps && c.d.steps.items) || [];
  const fb = ['اختيار المحل', 'التراخيص الإدارية', 'الشكل القانوني', 'التصميم والتهيئة', 'معدات الأسنان', 'التمويل', 'التركيب والتكوين', 'توظيف الطاقم', 'استراتيجية التسويق'];
  return fb.map((f, i) => (it[i] && it[i].t && it[i].t.ar) || f);
};

// وقت المغرب (UTC+1)
const locT = v => { const d = new Date(String(v || '').replace(' ', 'T') + (/[zZ]|[+-]\d\d:?\d\d$/.test(String(v)) ? '' : 'Z')); if (isNaN(d)) return String(v || '').slice(0, 16); d.setUTCHours(d.getUTCHours() + 1); return d.toISOString().slice(0, 16).replace('T', ' '); };
// قراءة الطلب ديال السيت
function parseNote(note) {
  const s = String(note || '');
  const get = k => { const m = new RegExp(k + ': (.*?)(?= · (?:الملف|المشروع|الموعد|البريد|الحاسبة|المصدر|الرسالة):|$)').exec(s); return m ? m[1].trim() : ''; };
  const sim = get('الحاسبة');
  const mb = /(\d[\d\s\u202f\u00a0.]*)\s*[–-]\s*(\d[\d\s\u202f\u00a0.]*)\s*(?:DH|MAD|درهم)/.exec(sim);
  const toN = x => Number(String(x).replace(/[^\d]/g, '')) || 0;
  const ch = /(?:fauteuils|chairs|الكراسي|كراسي|Fauteuils)\s*:\s*(\d)/i.exec(sim);
  const src = /المصدر: ([^.·]+)/.exec(s);
  return { msg: get('الرسالة'), who: get('الملف'), what: get('المشروع'), when: get('الموعد'), email: get('البريد'), sim, lo: mb ? toN(mb[1]) : 0, hi: mb ? toN(mb[2]) : 0, chairs: ch ? Number(ch[1]) : 0, source: src ? src[1].trim() : (sim ? 'الحاسبة + الاستمارة' : 'استمارة الدراسة') };
}
function leads(c) {
  const rows = q.all(`SELECT o.*, l.stage, l.value, l.next_at, l.next_note, l.updated_at lupd FROM wakala_orders o LEFT JOIN wakala_crm_leads l ON l.order_id = o.id WHERE o.store_id = ? AND o.kind = 'lead' ORDER BY o.id DESC LIMIT 500`, c.st.id);
  return rows.map(o => { const x = parseNote(o.note); return { ...o, x, stage: o.stage || (o.confirm === 'cancelled' ? 'lost' : 'new'), val: o.value != null ? o.value : x.lo }; });
}
function ensureLead(c, oid) {
  const o = q.get("SELECT * FROM wakala_orders WHERE id = ? AND store_id = ? AND kind = 'lead'", Number(oid) || 0, c.st.id);
  if (!o) return null;
  if (!q.get('SELECT 1 FROM wakala_crm_leads WHERE order_id = ?', o.id)) q.run('INSERT INTO wakala_crm_leads(order_id, project_id, value) VALUES (?,?,?)', o.id, c.p.id, parseNote(o.note).lo || null);
  return o;
}
const event = (c, f, kind, text, uid) => q.run('INSERT INTO wakala_crm_events(project_id, order_id, cproject_id, kind, text, by_user) VALUES (?,?,?,?,?,?)', c.p.id, f.order_id || null, f.cproject_id || null, kind, C.clip(text, 2000), uid || null);
function projects(c) {
  return q.all('SELECT * FROM wakala_crm_projects WHERE project_id = ? ORDER BY status = \'active\' DESC, id DESC', c.p.id).map(p => {
    const ph = C.json(p.phases, []), done = ph.filter(x => x && x.done).length;
    const cur = phaseNames(c).findIndex((_, i) => !(ph[i] && ph[i].done));
    return { ...p, ph, done, pct: Math.round(done * 100 / 9), cur };
  });
}
function quoteTotals(qt) {
  const lines = C.json(qt.lines, []);
  const ht = lines.reduce((a, l) => a + (Number(l.qty) || 0) * (Number(l.unit) || 0), 0);
  const disc = Math.min(ht, ht * (Number(qt.discount) || 0) / 100);
  const base = ht - disc, tva = base * (Number(qt.tva) || 0) / 100;
  return { lines, ht, disc, base, tva, ttc: base + tva };
}

// ═════════ الواجهات ═════════
const ring = (pct, label) => `<svg class="ring" viewBox="0 0 40 40" role="img" aria-label="${h(label || pct + '%')}"><circle cx="20" cy="20" r="16" pathLength="100"/><circle class="on" cx="20" cy="20" r="16" pathLength="100" style="--p:${pct}"/><text x="20" y="21.5">${pct}%</text></svg>`;
const telA = p => String(p || '').replace(/[^\d+]/g, '');
const waN = p => { let d = String(p || '').replace(/\D/g, ''); if (d.startsWith('0')) d = '212' + d.slice(1); return d; };

function home(req, c, W) {
  const L = c.st ? leads(c) : [], P = projects(c);
  const week = L.filter(o => Date.now() - new Date(String(o.created_at).replace(' ', 'T') + 'Z') < 7 * 864e5).length;
  const open = L.filter(o => OPEN.has(o.stage)), pipe = open.reduce((a, o) => a + (o.val || 0), 0);
  const signed = L.filter(o => o.stage === 'signed').length, lost = L.filter(o => o.stage === 'lost').length;
  const conv = signed + lost ? Math.round(signed * 100 / (signed + lost)) : null;
  const t = today(), due = L.filter(o => o.next_at && o.next_at <= t && OPEN.has(o.stage)).sort((a, b) => a.next_at.localeCompare(b.next_at));
  const fresh = L.filter(o => o.stage === 'new').slice(0, 5);
  const act = P.filter(p => p.status === 'active');
  const names = phaseNames(c);
  const bal = c.d && c.d.demo ? 50000 : W.balance(c.p.id);
  const WA = require('./dash-wa'), demo = !!(c.d && c.d.demo);
  const vis = c.st ? q.all('SELECT day, uniq FROM wakala_visits WHERE store_id = ? ORDER BY day DESC LIMIT 14', c.st.id).reverse() : [];
  const vmax = Math.max(1, ...vis.map(v => v.uniq)), vtod = (vis.find(v => v.day === WA.dayL()) || { uniq: 0 }).uniq, v7 = vis.slice(-7).reduce((a, v) => a + v.uniq, 0);
  const rdvs = q.all(`SELECT * FROM wakala_rdv WHERE project_id = ?${demo ? '' : ' AND sim = 0'} AND status IN ('booked','confirmed') AND at >= ? ORDER BY at LIMIT 4`, c.p.id, WA.dayL() + ' 00:00');
  const wat = WA.reportFor(c, WA.dayL(), demo).n;
  const hr = new Date().getUTCHours() + 1;
  return `
<section class="lx-hero reveal">
  <div><p class="lx-kick">${hr < 12 ? 'صباح الخير' : 'مساء الخير'}</p><h1>لوحة قيادة LYNE MEDICAL</h1><p class="lx-sub">من أول طلب دراسة إلى افتتاح العيادة: كل عملائك ومشاريعك وعروض أسعارك في مكان واحد.</p>
  <div class="row"><a class="btn" href="/wakala/dashboard/leads?p=${c.p.id}">العملاء المحتملون</a><a class="btn line" href="/wakala/dashboard/quotes/new?p=${c.p.id}">عرض سعر جديد</a>${c.st ? `<a class="btn ghost" href="/wakala/s/${h(c.st.slug)}" target="_blank" rel="noopener">معاينة الموقع ↗</a>` : ''}</div></div>
  <div class="lx-plan" aria-hidden="true">${names.map((n, i) => `<span style="--i:${i}">${i + 1}</span>`).join('')}</div>
</section>
<section class="lx-kpis">
  <a class="lx-kpi reveal" href="/wakala/dashboard/leads?p=${c.p.id}&s=new"><span>طلبات هذا الأسبوع</span><b data-count="${week}">${week}</b><small>${L.filter(o => o.stage === 'new').length} بانتظار أول اتصال</small></a>
  <a class="lx-kpi reveal" href="/wakala/dashboard/leads?p=${c.p.id}"><span>قيمة الفرص المفتوحة</span><b><bdi data-count="${pipe}">${num(pipe)}</bdi> <small>درهم</small></b><small>${open.length} فرص قيد المتابعة</small></a>
  <a class="lx-kpi reveal" href="/wakala/dashboard/projects?p=${c.p.id}"><span>عيادات قيد الإنجاز</span><b data-count="${act.length}">${act.length}</b><small>${P.filter(p => p.status === 'done').length} عيادات افتُتحت</small></a>
  <a class="lx-kpi reveal" href="/wakala/dashboard/leads?p=${c.p.id}&s=signed"><span>نسبة التحويل</span><b>${conv == null ? '—' : `<bdi data-count="${conv}">${conv}</bdi> <small>%</small>`}</b><small>${signed} موقَّعة من ${signed + lost} محسومة</small></a>
</section>
<section class="lx-grid">
  <article class="card reveal"><div class="lx-h"><h2>متابعات اليوم</h2><a href="/wakala/dashboard/leads?p=${c.p.id}&s=due">الكل</a></div>
    ${due.length ? `<ul class="lx-list">${due.slice(0, 6).map(o => `<li><a href="/wakala/dashboard/leads/${o.id}?p=${c.p.id}"><b>${h(o.name)}</b><small>${h(o.next_note || STAGE[o.stage][1])}</small></a><span class="lx-due${o.next_at < t ? ' late' : ''}">${o.next_at < t ? 'متأخرة' : 'اليوم'}</span></li>`).join('')}</ul>` : '<p class="lx-empty">لا توجد متابعات مستحقة اليوم.</p>'}
  </article>
  <article class="card reveal"><div class="lx-h"><h2>طلبات جديدة</h2><a href="/wakala/dashboard/leads?p=${c.p.id}&s=new">الكل</a></div>
    ${fresh.length ? `<ul class="lx-list">${fresh.map(o => `<li><a href="/wakala/dashboard/leads/${o.id}?p=${c.p.id}"><b>${h(o.name)}</b><small>${h([o.x.what, o.city].filter(Boolean).join(' · ') || 'طلب دراسة')}</small></a><span class="mute">${daysAgo(o.created_at)}</span></li>`).join('')}</ul>` : '<p class="lx-empty">لا توجد طلبات جديدة. تصل طلبات الدراسة من موقعك مباشرة إلى هنا.</p>'}
  </article>
  <article class="card reveal"><div class="lx-h"><h2>مسار البيع</h2></div>
    <ul class="lx-funnel">${STAGES.map(([k, n, col]) => { const m = L.filter(o => o.stage === k).length; return `<li class="c-${col}"><span>${n}</span><i style="--w:${L.length ? Math.max(4, m * 100 / L.length) : 4}%"></i><b>${m}</b></li>`; }).join('')}</ul>
  </article>
  <article class="card reveal"><div class="lx-h"><h2>العيادات قيد الإنجاز</h2><a href="/wakala/dashboard/projects?p=${c.p.id}">الكل</a></div>
    ${act.length ? `<ul class="lx-plist">${act.slice(0, 4).map(p => `<li><a href="/wakala/dashboard/projects/${p.id}?p=${c.p.id}">${ring(p.pct)}<span><b>${h(p.name)}</b><small>${p.cur >= 0 ? 'المرحلة الحالية: ' + h(names[p.cur]) : 'جاهزة للافتتاح'}</small></span></a></li>`).join('')}</ul>` : `<p class="lx-empty">لا توجد مشاريع بعد. حوّل عميلًا موقِّعًا إلى مشروع، أو <a href="/wakala/dashboard/projects/new?p=${c.p.id}">أنشئ مشروعًا</a>.</p>`}
  </article>
</section>
<section class="lx-grid">
  <article class="card reveal"><div class="lx-h"><h2>زوار الموقع</h2><span class="mute">آخر 14 يومًا</span></div>
    <div class="lx-vis"><div><b data-count="${vtod}">${vtod}</b><small>اليوم</small></div><div><b data-count="${v7}">${v7}</b><small>آخر 7 أيام</small></div></div>
    <div class="lx-bars" role="img" aria-label="الزيارات اليومية">${vis.map(v => `<i style="--h:${Math.max(4, Math.round(v.uniq * 100 / vmax))}%" title="${h(v.day)}: ${v.uniq}"></i>`).join('') || '<p class="lx-empty">تظهر الزيارات هنا بعد أول زائر.</p>'}</div>
  </article>
  <article class="card reveal"><div class="lx-h"><h2>المواعيد القادمة</h2><a href="/wakala/dashboard/rdv?p=${c.p.id}">الكل</a></div>
    <p class="lx-wat"><span>واتساب اليوم:</span> ${wat.convs} محادثات · ${wat.confirmed} تأكيدات · ${wat.rdv} مواعيد</p>
    ${rdvs.length ? `<ul class="lx-list">${rdvs.map(r => `<li><a href="${r.conv_id ? `/wakala/dashboard/whatsapp/${r.conv_id}` : '/wakala/dashboard/rdv'}?p=${c.p.id}"><b>${h(r.name || r.phone)}</b><small>${h(WA.fmtAt(r.at, 'ar'))} · ${r.mode === 'visio' ? 'عن بعد' : 'في المعرض'}</small></a><span class="mute">${r.source === 'whatsapp' ? 'واتساب' : 'الموقع'}</span></li>`).join('')}</ul>` : '<p class="lx-empty">لا توجد مواعيد قادمة. يحجزها وكيل واتساب تلقائيًا.</p>'}
  </article>
</section>
<section class="card lx-wallet reveal"><div><h2>رصيد خدمات الذكاء الاصطناعي</h2><p class="mute">المساعد والصور والفيديوهات تُخصم من هذا الرصيد. المونتاج وعروض الأسعار ومتابعة العملاء مجانية.</p></div><b dir="ltr">${W.dh(bal)}</b></section>`;
}

function leadsView(req, c) {
  const all = leads(c), t = today();
  const s = String(req.query.s || '');
  const qq = String(req.query.q || '').trim().toLowerCase();
  let list = all;
  if (qq) list = list.filter(o => [o.name, o.phone, o.city, o.x.what, o.x.who].join(' ').toLowerCase().includes(qq));
  const due = s === 'due';
  if (due) list = list.filter(o => o.next_at && o.next_at <= t && OPEN.has(o.stage));
  const chips = [['', 'الكل', all.length], ...STAGES.map(([k, n]) => [k, n, all.filter(o => o.stage === k).length]), ['due', 'متابعات مستحقة', all.filter(o => o.next_at && o.next_at <= t && OPEN.has(o.stage)).length]];
  const card = o => `<article class="lx-lead" draggable="true" data-lead="${o.id}">
    <a class="lx-lead-a" href="/wakala/dashboard/leads/${o.id}?p=${c.p.id}"><b>${h(o.name)}</b><small>${h(o.x.who || '—')}</small></a>
    <p>${h(o.x.what || 'طلب دراسة')}${o.city ? ' · ' + h(o.city) : ''}</p>
    ${o.val ? `<p class="lx-val"><bdi>${num(o.val)}</bdi> درهم</p>` : ''}
    <div class="lx-meta"><span>${daysAgo(o.created_at)}</span>${o.next_at ? `<span class="lx-due${o.next_at < t ? ' late' : o.next_at === t ? '' : ' soon'}">${o.next_at < t ? 'متابعة متأخرة' : o.next_at === t ? 'متابعة اليوم' : 'متابعة ' + h(o.next_at.slice(5).split('-').reverse().join('/'))}</span>` : ''}</div>
    <div class="lx-acts"><a class="ico" href="tel:${h(telA(o.phone))}" aria-label="اتصال">☎</a><a class="ico wa" href="https://wa.me/${h(waN(o.phone))}" target="_blank" rel="noopener" aria-label="واتساب">✆</a>
    <select data-stage aria-label="المرحلة">${STAGES.map(([k, n]) => `<option value="${k}"${o.stage === k ? ' selected' : ''}>${n}</option>`).join('')}</select></div>
  </article>`;
  const board = due || s ? `<section class="lx-cards">${list.filter(o => due || o.stage === s).map(card).join('') || '<p class="lx-empty">لا يوجد عملاء في هذه المرحلة.</p>'}</section>`
    : `<section class="lx-board" data-board>${STAGES.map(([k, n, col]) => { const col_ = list.filter(o => o.stage === k); return `<div class="lx-col c-${col}" data-col="${k}"><h3>${n} <span>${col_.length}</span></h3><div class="lx-drop">${col_.map(card).join('') || '<p class="lx-empty">—</p>'}</div><p class="lx-sum">${col_.reduce((a, o) => a + (o.val || 0), 0) ? `<bdi>${num(col_.reduce((a, o) => a + (o.val || 0), 0))}</bdi> درهم` : ''}</p></div>`; }).join('')}</section>`;
  return `
<section class="dhead reveal"><div><p class="kick">LYNE MEDICAL</p><h1>العملاء المحتملون</h1><p class="mute">كل طلب دراسة من موقعك (الاستمارة والحاسبة والمستشار الذكي) يصل هنا. حرّك العميل بين المراحل، وحدّد موعد المتابعة التالي.</p></div></section>
<form class="lx-search reveal" method="get"><input type="hidden" name="p" value="${c.p.id}">${s ? `<input type="hidden" name="s" value="${h(s)}">` : ''}<input name="q" value="${h(qq)}" placeholder="ابحث بالاسم أو الهاتف أو المدينة…" aria-label="بحث"><button class="btn sm">بحث</button></form>
<nav class="lx-chips reveal" aria-label="المراحل">${chips.map(([k, n, m]) => `<a href="?p=${c.p.id}${k ? '&s=' + k : ''}"${s === k ? ' aria-current="true"' : ''}>${n} <b>${m}</b></a>`).join('')}</nav>
${all.length ? board : '<section class="card lx-empty-big reveal"><h2>لا توجد طلبات بعد</h2><p class="mute">عندما يملأ طبيب استمارة «الدراسة المجانية» أو يترك رقمه للمستشار الذكي في موقعك، يظهر هنا فورًا مع ميزانيته من الحاسبة.</p></section>'}`;
}

function leadDetail(req, c, o) {
  const x = parseNote(o.note);
  const l = q.get('SELECT * FROM wakala_crm_leads WHERE order_id = ?', o.id) || {};
  const stage = l.stage || 'new';
  const ev = q.all('SELECT * FROM wakala_crm_events WHERE order_id = ? ORDER BY id DESC LIMIT 60', o.id);
  const proj = q.get('SELECT id, name FROM wakala_crm_projects WHERE project_id = ? AND order_id = ?', c.p.id, o.id);
  const quotes = q.all('SELECT * FROM wakala_crm_quotes WHERE project_id = ? AND order_id = ? ORDER BY id DESC', c.p.id, o.id);
  const waText = encodeURIComponent(`Bonjour ${o.name || ''}, ici LYNE MEDICAL. Merci pour votre demande d'étude. Quand pouvons-nous vous appeler pour parler de votre projet ?`);
  return `
<p class="lx-back"><a href="/wakala/dashboard/leads?p=${c.p.id}">→ العملاء المحتملون</a></p>
<section class="lx-lhead card reveal" data-lead-page="${o.id}">
  <div><p class="kick">${h(x.source)} · <bdi>${h(locT(o.created_at))}</bdi></p><h1>${h(o.name)}</h1><p class="mute">${h([x.who, x.what, o.city].filter(Boolean).join(' · '))}</p>
  <div class="row"><a class="btn" href="tel:${h(telA(o.phone))}">☎ اتصال <bdi dir="ltr">${h(o.phone)}</bdi></a><a class="btn wa" href="https://wa.me/${h(waN(o.phone))}?text=${waText}" target="_blank" rel="noopener">واتساب</a>${x.email ? `<a class="btn line" href="mailto:${h(x.email)}">بريد إلكتروني</a>` : ''}</div></div>
  <div class="lx-stages" role="group" aria-label="المرحلة">${STAGES.map(([k, n, col]) => `<button type="button" class="c-${col}${stage === k ? ' on' : ''}" data-set-stage="${k}" aria-pressed="${stage === k}">${n}</button>`).join('')}</div>
</section>
<section class="lx-grid">
  <article class="card reveal"><h2>تفاصيل الطلب</h2>
    <dl class="lx-dl"><div><dt>الملف</dt><dd><bdi>${h(x.who || '—')}</bdi></dd></div><div><dt>المشروع</dt><dd><bdi>${h(x.what || '—')}</bdi></dd></div><div><dt>الموعد المفضّل</dt><dd><bdi>${h(x.when || '—')}</bdi></dd></div><div><dt>المدينة</dt><dd><bdi>${h(o.city || '—')}</bdi></dd></div>
    ${x.sim ? `<div class="w"><dt>نتيجة الحاسبة</dt><dd dir="auto">${h(x.sim)}</dd></div>` : ''}${x.msg ? `<div class="w"><dt>رسالة الطبيب</dt><dd dir="auto">${h(x.msg)}</dd></div>` : ''}</dl>
    ${o.note && !x.who && !x.sim ? `<p class="mute">${h(o.note)}</p>` : ''}
  </article>
  <form class="card reveal" data-lead-form>
    <h2>المتابعة</h2>
    <label class="f">القيمة التقديرية للمشروع (درهم)<input name="value" type="number" min="0" step="1000" dir="ltr" value="${h(l.value != null ? l.value : (x.lo || ''))}"></label>
    <div class="grid2"><label class="f">موعد المتابعة التالي<input name="next_at" type="date" dir="ltr" value="${h(l.next_at || '')}"></label>
    <label class="f">ماذا سنفعل؟<input name="next_note" maxlength="160" value="${h(l.next_note || '')}" placeholder="مثال: إرسال دراسة الميزانية"></label></div>
    <button class="btn">حفظ</button>
  </form>
</section>
<section class="lx-grid">
  <article class="card reveal"><h2>سجل التواصل</h2>
    <form class="lx-note" data-note><textarea name="text" rows="2" maxlength="2000" placeholder="اكتب ملاحظة: مكالمة، زيارة المحل، طلب الوثائق…" dir="auto" required></textarea><button class="btn sm">إضافة</button></form>
    <ol class="lx-tl">${ev.map(e => `<li class="k-${h(e.kind)}"><p dir="auto">${h(e.text)}</p><small>${h(String(e.at).slice(0, 16))}</small></li>`).join('') || '<li class="lx-empty">لا توجد ملاحظات بعد.</li>'}</ol>
  </article>
  <article class="card reveal"><h2>الخطوة التالية</h2>
    ${proj ? `<p>تحوّل هذا العميل إلى مشروع: <a href="/wakala/dashboard/projects/${proj.id}?p=${c.p.id}"><b>${h(proj.name)}</b></a></p>` : `<p class="mute">عند التوقيع، حوّل العميل إلى مشروع عيادة لتتبّع المراحل التسع حتى الافتتاح.</p><button class="btn" data-to-project>تحويل إلى مشروع عيادة</button>`}
    <hr><div class="row"><a class="btn line" href="/wakala/dashboard/quotes/new?p=${c.p.id}&lead=${o.id}">عرض سعر لهذا العميل</a><button type="button" class="btn ghost sm danger" data-lead-del="${o.id}">حذف الطلب</button></div>
    ${quotes.length ? `<ul class="lx-list">${quotes.map(qt => { const T = quoteTotals(qt); return `<li><a href="/wakala/dashboard/quotes/${qt.id}?p=${c.p.id}"><b dir="ltr">${h(qt.number)}</b><small>${money(T.ttc)}</small></a><span class="st ${QST[qt.status][1]}">${QST[qt.status][0]}</span></li>`; }).join('')}</ul>` : ''}
  </article>
</section>`;
}

function projectsView(req, c) {
  const P = projects(c), names = phaseNames(c);
  return `
<section class="dhead reveal"><div><p class="kick">LYNE MEDICAL</p><h1>مشاريع العيادات</h1><p class="mute">تتبّع كل عيادة عبر المراحل التسع: من اختيار المحل إلى حملة الافتتاح.</p></div><a class="btn" href="/wakala/dashboard/projects/new?p=${c.p.id}">＋ مشروع جديد</a></section>
<section class="lx-pgrid">${P.map(p => `<a class="card lx-pcard reveal${p.status !== 'active' ? ' off' : ''}" href="/wakala/dashboard/projects/${p.id}?p=${c.p.id}">
  <div class="lx-ph">${ring(p.pct)}<div><h3>${h(p.name)}</h3><small>${h([p.doctor, p.city].filter(Boolean).join(' · '))}</small></div></div>
  <ol class="lx-steps">${names.map((n, i) => `<li class="${p.ph[i] && p.ph[i].done ? 'done' : i === p.cur ? 'cur' : ''}" title="${h(n)}"></li>`).join('')}</ol>
  <p class="lx-pm"><span>${p.status === 'done' ? 'افتُتحت' : p.status === 'paused' ? 'متوقف' : p.cur >= 0 ? h(names[p.cur]) : 'جاهزة للافتتاح'}</span>${p.target_at ? `<span>الافتتاح: <bdi dir="ltr">${h(p.target_at.split('-').reverse().join('/'))}</bdi></span>` : ''}${p.budget ? `<span><bdi>${num(p.budget)}</bdi> درهم</span>` : ''}</p>
</a>`).join('') || `<section class="card lx-empty-big reveal"><h2>لا توجد مشاريع بعد</h2><p class="mute">أنشئ مشروعًا لكل عيادة توقّع معها، أو حوّل عميلًا من صفحة العملاء المحتملين.</p><a class="btn" href="/wakala/dashboard/projects/new?p=${c.p.id}">إنشاء أول مشروع</a></section>`}</section>`;
}

function projectForm(req, c, p) {
  const v = p || {};
  return `<p class="lx-back"><a href="/wakala/dashboard/projects?p=${c.p.id}">→ مشاريع العيادات</a></p>
<form class="card reveal" data-proj-form="${v.id || ''}">
  <h1>${v.id ? 'تعديل المشروع' : 'مشروع عيادة جديد'}</h1>
  <div class="grid2">
    <label class="f">اسم العيادة أو المشروع<input name="name" required maxlength="120" value="${h(v.name || '')}" placeholder="مثال: عيادة د. أمين · المعاريف"></label>
    <label class="f">الطبيب<input name="doctor" maxlength="80" value="${h(v.doctor || '')}"></label>
    <label class="f">الهاتف<input name="phone" maxlength="20" dir="ltr" value="${h(v.phone || '')}"></label>
    <label class="f">المدينة<input name="city" maxlength="60" value="${h(v.city || '')}"></label>
    <label class="f">عدد الكراسي<input name="chairs" type="number" min="1" max="20" dir="ltr" value="${h(v.chairs || '')}"></label>
    <label class="f">الميزانية (درهم)<input name="budget" type="number" min="0" step="1000" dir="ltr" value="${h(v.budget || '')}"></label>
    <label class="f">تاريخ البدء<input name="start_at" type="date" dir="ltr" value="${h(v.start_at || today())}"></label>
    <label class="f">تاريخ الافتتاح المستهدف<input name="target_at" type="date" dir="ltr" value="${h(v.target_at || '')}"></label>
  </div>
  <label class="f">ملاحظات<textarea name="notes" rows="3" maxlength="3000" dir="auto">${h(v.notes || '')}</textarea></label>
  ${v.id ? `<label class="f">الحالة<select name="status"><option value="active"${v.status === 'active' ? ' selected' : ''}>قيد الإنجاز</option><option value="paused"${v.status === 'paused' ? ' selected' : ''}>متوقف مؤقتًا</option><option value="done"${v.status === 'done' ? ' selected' : ''}>افتُتحت العيادة</option></select></label>` : ''}
  <div class="row"><button class="btn">${v.id ? 'حفظ' : 'إنشاء المشروع'}</button>${v.id ? '<button type="button" class="btn ghost danger" data-del-proj>حذف المشروع</button>' : ''}</div>
</form>`;
}

function projectDetail(req, c, p) {
  const names = phaseNames(c), ph = C.json(p.phases, []);
  const done = ph.filter(x => x && x.done).length, pct = Math.round(done * 100 / 9);
  const cur = names.findIndex((_, i) => !(ph[i] && ph[i].done));
  const ev = q.all('SELECT * FROM wakala_crm_events WHERE cproject_id = ? ORDER BY id DESC LIMIT 40', p.id);
  const quotes = q.all('SELECT * FROM wakala_crm_quotes WHERE project_id = ? AND cproject_id = ? ORDER BY id DESC', c.p.id, p.id);
  const left = p.target_at ? Math.ceil((new Date(p.target_at + 'T00:00:00Z') - Date.now()) / 864e5) : null;
  return `<p class="lx-back"><a href="/wakala/dashboard/projects?p=${c.p.id}">→ مشاريع العيادات</a></p>
<section class="card lx-phead reveal" data-proj="${p.id}">
  <div class="lx-ph">${ring(pct)}<div><p class="kick">${p.status === 'done' ? 'افتُتحت' : p.status === 'paused' ? 'متوقف مؤقتًا' : 'قيد الإنجاز'}</p><h1>${h(p.name)}</h1><p class="mute">${h([p.doctor, p.city, p.chairs ? p.chairs + ' كراسي' : ''].filter(Boolean).join(' · '))}</p></div></div>
  <div class="lx-pk"><div><span>الميزانية</span><b>${p.budget ? `<bdi>${num(p.budget)}</bdi> درهم` : '—'}</b></div><div><span>الافتتاح المستهدف</span><b>${p.target_at ? `<bdi dir="ltr">${h(p.target_at.split('-').reverse().join('/'))}</bdi>` : '—'}</b>${left != null && p.status === 'active' ? `<small class="${left < 0 ? 'late' : ''}">${left < 0 ? `متأخر بـ ${-left} يومًا` : `بعد ${left} يومًا`}</small>` : ''}</div><div><span>المراحل المنجزة</span><b><bdi dir="ltr">${done} / 9</bdi></b></div></div>
  <div class="row">${p.phone ? `<a class="btn sm" href="tel:${h(telA(p.phone))}">☎ اتصال</a><a class="btn sm wa" href="https://wa.me/${h(waN(p.phone))}" target="_blank" rel="noopener">واتساب</a>` : ''}<a class="btn line sm" href="/wakala/dashboard/projects/${p.id}/edit?p=${c.p.id}">تعديل</a><a class="btn line sm" href="/wakala/dashboard/quotes/new?p=${c.p.id}&proj=${p.id}">عرض سعر</a>${p.order_id ? `<a class="btn ghost sm" href="/wakala/dashboard/leads/${p.order_id}?p=${c.p.id}">ملف العميل</a>` : ''}</div>
</section>
<section class="card reveal"><h2>المراحل التسع</h2>
  <ol class="lx-phases">${names.map((n, i) => { const x = ph[i] || {}; return `<li class="${x.done ? 'done' : i === cur ? 'cur' : ''}" data-phase="${i}">
    <button type="button" class="lx-chk" data-toggle aria-pressed="${!!x.done}" aria-label="${x.done ? 'إلغاء الإنجاز' : 'تمت'}: ${h(n)}"><span>${x.done ? '✓' : i + 1}</span></button>
    <div><b>${h(n)}</b>${x.date ? `<small>أُنجزت في <bdi dir="ltr">${h(x.date.split('-').reverse().join('/'))}</bdi></small>` : i === cur ? '<small>المرحلة الحالية</small>' : ''}
    <input class="lx-pnote" data-pnote maxlength="300" value="${h(x.note || '')}" placeholder="ملاحظة على هذه المرحلة…" dir="auto" aria-label="ملاحظة ${h(n)}"></div></li>`; }).join('')}</ol>
</section>
<section class="lx-grid">
  <article class="card reveal"><h2>سجل المشروع</h2>
    <form class="lx-note" data-pnote-add><textarea name="text" rows="2" maxlength="2000" dir="auto" placeholder="مثال: تم استلام رخصة الهيئة، وصول الكرسي يوم الاثنين…" required></textarea><button class="btn sm">إضافة</button></form>
    <ol class="lx-tl">${ev.map(e => `<li class="k-${h(e.kind)}"><p dir="auto">${h(e.text)}</p><small>${h(String(e.at).slice(0, 16))}</small></li>`).join('') || '<li class="lx-empty">لا توجد ملاحظات بعد.</li>'}</ol>
  </article>
  <article class="card reveal"><h2>عروض الأسعار</h2>
    ${quotes.length ? `<ul class="lx-list">${quotes.map(qt => `<li><a href="/wakala/dashboard/quotes/${qt.id}?p=${c.p.id}"><b dir="ltr">${h(qt.number)}</b><small>${money(quoteTotals(qt).ttc)}</small></a><span class="st ${QST[qt.status][1]}">${QST[qt.status][0]}</span></li>`).join('')}</ul>` : '<p class="lx-empty">لا توجد عروض أسعار لهذا المشروع.</p>'}
    ${p.notes ? `<hr><p class="mute" dir="auto">${h(p.notes)}</p>` : ''}
  </article>
</section>`;
}

function quotesView(req, c) {
  const Q = q.all('SELECT * FROM wakala_crm_quotes WHERE project_id = ? ORDER BY id DESC LIMIT 200', c.p.id).map(x => ({ ...x, T: quoteTotals(x) }));
  const sum = k => Q.filter(x => x.status === k).reduce((a, x) => a + x.T.ttc, 0);
  return `
<section class="dhead reveal"><div><p class="kick">LYNE MEDICAL</p><h1>عروض الأسعار</h1><p class="mute">جهّز عرض السعر (Devis) بالمعدات والخدمات، وأرسله للطبيب بصيغة PDF بهوية LYNE.</p></div><a class="btn" href="/wakala/dashboard/quotes/new?p=${c.p.id}">＋ عرض سعر جديد</a></section>
<section class="lx-kpis sm">
  <div class="lx-kpi reveal"><span>مرسلة بانتظار الرد</span><b><bdi>${num(sum('sent'))}</bdi> <small>درهم</small></b></div>
  <div class="lx-kpi reveal"><span>مقبولة</span><b><bdi>${num(sum('accepted'))}</bdi> <small>درهم</small></b></div>
  <div class="lx-kpi reveal"><span>عدد العروض</span><b>${Q.length}</b></div>
</section>
<section class="camps">${Q.map(x => `<a class="card lx-qrow reveal" href="/wakala/dashboard/quotes/${x.id}?p=${c.p.id}"><div><b dir="ltr">${h(x.number)}</b><span>${h(x.client)}</span><small>${h(String(x.created_at).slice(0, 10))}</small></div><div><b>${money(x.T.ttc)}</b><span class="st ${QST[x.status][1]}">${QST[x.status][0]}</span></div></a>`).join('') || '<section class="card lx-empty-big reveal"><h2>لا توجد عروض أسعار بعد</h2><p class="mute">ابدأ من عميل في «العملاء المحتملون» أو من مشروع عيادة، فتُملأ معلومات الطبيب تلقائيًا.</p></section>'}</section>`;
}

function quoteForm(req, c, qt, pre) {
  const v = qt || pre || {};
  const lines = qt ? C.json(qt.lines, []) : (pre && pre.lines) || [{ label: PRESETS[0], qty: 1, unit: 0 }];
  return `<p class="lx-back"><a href="/wakala/dashboard/quotes?p=${c.p.id}">→ عروض الأسعار</a></p>
<form class="card reveal" data-quote-form="${qt ? qt.id : ''}">
  <input type="hidden" name="order_id" value="${h(v.order_id || '')}"><input type="hidden" name="cproject_id" value="${h(v.cproject_id || '')}">
  <h1>${qt ? 'تعديل عرض السعر ' + `<bdi dir="ltr">${h(qt.number)}</bdi>` : 'عرض سعر جديد'}</h1>
  <p class="mute">يُطبع العرض بالفرنسية، كما ترسله عادةً إلى الأطباء. الأسعار بالدرهم دون احتساب الضريبة (HT).</p>
  <div class="grid2">
    <label class="f">الطبيب أو العيادة<input name="client" required maxlength="120" value="${h(v.client || '')}"></label>
    <label class="f">الهاتف<input name="client_phone" maxlength="20" dir="ltr" value="${h(v.client_phone || '')}"></label>
    <label class="f">المدينة<input name="client_city" maxlength="60" value="${h(v.client_city || '')}"></label>
    <label class="f">صلاحية العرض (أيام)<input name="valid_days" type="number" min="1" max="180" dir="ltr" value="${h(v.valid_days || 30)}"></label>
  </div>
  <h2 class="sech">البنود</h2>
  <datalist id="lxp">${PRESETS.map(x => `<option value="${h(x)}">`).join('')}</datalist>
  <div class="lx-lines" data-lines>${lines.map(l => lineRow(l)).join('')}</div>
  <button type="button" class="btn line sm" data-add-line>＋ بند جديد</button>
  <div class="grid2 lx-qset">
    <label class="f">تخفيض (%)<input name="discount" type="number" min="0" max="100" step="0.5" dir="ltr" value="${h(v.discount || 0)}"></label>
    <label class="f">الضريبة على القيمة المضافة (%)<input name="tva" type="number" min="0" max="30" step="1" dir="ltr" value="${h(v.tva != null ? v.tva : 20)}"></label>
  </div>
  <label class="f">ملاحظات تظهر في العرض<textarea name="notes" rows="3" maxlength="2000" dir="auto" placeholder="Délais de livraison, conditions de paiement…">${h(v.notes || '')}</textarea></label>
  <div class="lx-tot" data-tot><div><span>المجموع HT</span><b data-t="ht">0</b></div><div><span>التخفيض</span><b data-t="disc">0</b></div><div><span>TVA</span><b data-t="tva">0</b></div><div class="big"><span>المجموع TTC</span><b data-t="ttc">0</b></div></div>
  <button class="btn">${qt ? 'حفظ' : 'حفظ العرض'}</button>
</form>`;
}
function lineRow(l) {
  return `<div class="lx-line"><input name="label" list="lxp" maxlength="160" value="${h(l.label || '')}" placeholder="البند" aria-label="البند" dir="auto"><input name="qty" type="number" min="0" step="1" dir="ltr" value="${h(l.qty != null ? l.qty : 1)}" aria-label="الكمية"><input name="unit" type="number" min="0" step="100" dir="ltr" value="${h(l.unit || 0)}" aria-label="سعر الوحدة HT"><b data-lt>0</b><button type="button" class="ico" data-del-line aria-label="حذف البند">✕</button></div>`;
}

function quoteDetail(req, c, qt) {
  const T = quoteTotals(qt);
  return `<p class="lx-back"><a href="/wakala/dashboard/quotes?p=${c.p.id}">→ عروض الأسعار</a></p>
<section class="card lx-lhead reveal" data-quote="${qt.id}"><div><p class="kick">عرض سعر</p><h1 dir="ltr">${h(qt.number)}</h1><p class="mute">${h(qt.client)} · ${money(T.ttc)} TTC</p>
  <div class="row"><a class="btn" href="/wakala/dashboard/quotes/${qt.id}/print?p=${c.p.id}" target="_blank" rel="noopener">فتح العرض وطباعته PDF</a><a class="btn line" href="/wakala/dashboard/quotes/${qt.id}/edit?p=${c.p.id}">تعديل</a><button type="button" class="btn ghost danger" data-del-quote>حذف</button>${qt.client_phone ? `<a class="btn wa" target="_blank" rel="noopener" href="https://wa.me/${h(waN(qt.client_phone))}?text=${encodeURIComponent(`Bonjour, voici votre devis LYNE MEDICAL ${qt.number} d'un montant de ${num(T.ttc)} DH TTC. Je vous l'envoie en PDF.`)}">واتساب للطبيب</a>` : ''}</div></div>
  <div class="lx-stages" role="group" aria-label="حالة العرض">${Object.entries(QST).map(([k, v]) => `<button type="button" class="${qt.status === k ? 'on' : ''}" data-qstatus="${k}" aria-pressed="${qt.status === k}">${v[0]}</button>`).join('')}</div>
</section>
<section class="card reveal"><table class="lx-qt"><thead><tr><th>البند</th><th>الكمية</th><th>سعر الوحدة HT</th><th>المجموع HT</th></tr></thead><tbody>${T.lines.map(l => `<tr><td dir="auto">${h(l.label)}</td><td>${h(l.qty)}</td><td><bdi>${num(l.unit)}</bdi></td><td><bdi>${num(l.qty * l.unit)}</bdi></td></tr>`).join('')}</tbody></table>
<div class="lx-tot"><div><span>المجموع HT</span><b>${money(T.ht)}</b></div>${T.disc ? `<div><span>التخفيض ${h(qt.discount)}%</span><b>− ${money(T.disc)}</b></div>` : ''}<div><span>TVA ${h(qt.tva)}%</span><b>${money(T.tva)}</b></div><div class="big"><span>المجموع TTC</span><b>${money(T.ttc)}</b></div></div></section>`;
}

const LOGO = `<svg viewBox="0 0 64 48" aria-hidden="true"><path d="M6 4h7v34h15v6H6z"/><path d="M22 4h6l12 26L52 4h6v40h-6V16L42 38h-4L28 16v22h-6z" opacity=".92"/></svg>`;
function quotePrint(c, qt) {
  const T = quoteTotals(qt), b = (c.d.brand) || {};
  const f = n => Math.round(Number(n) || 0).toLocaleString('fr-FR').replace(/\u202f/g, '\u00a0');
  const d = new Date(String(qt.created_at).replace(' ', 'T') + 'Z'), until = new Date(d.getTime() + (qt.valid_days || 30) * 864e5);
  const fd = x => x.toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' });
  const phone = b.phone || b.whatsapp || '', email = b.email || '';
  return `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Devis ${h(qt.number)} · LYNE MEDICAL</title><meta name="robots" content="noindex">
<link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?family=Instrument+Serif&family=Alexandria:wght@400;500;600;700&display=swap" rel="stylesheet">
<style>:root{--ink:#081427;--blue:#2f6bff;--cyan:#5ad1ff;--line:#d6e0ef;--muted:#596a86}*{box-sizing:border-box}body{margin:0;font:14px/1.55 Alexandria,system-ui,sans-serif;color:var(--ink);background:#eef2f9}.pg{max-width:820px;margin:24px auto;background:#fff;border-radius:18px;overflow:hidden;box-shadow:0 20px 60px rgba(8,20,39,.12)}
.hd{background:linear-gradient(135deg,#081427,#12305c);color:#fff;padding:32px 40px;display:flex;justify-content:space-between;align-items:flex-start;gap:20px}.lg{display:flex;align-items:center;gap:10px}.lg svg{width:44px;height:33px;fill:#fff}.lg b{font:400 1.5rem/1 "Instrument Serif",serif;letter-spacing:.16em;display:block}.lg small{font-size:.6rem;letter-spacing:.42em;opacity:.75}
.hd h1{margin:0;font:400 2.4rem/1 "Instrument Serif",serif;text-align:right}.hd p{margin:6px 0 0;text-align:right;opacity:.85}.bd{padding:32px 40px}.two{display:grid;grid-template-columns:1fr 1fr;gap:20px;margin-bottom:28px}.box{border:1px solid var(--line);border-radius:14px;padding:14px 16px}.box h3{margin:0 0 6px;font-size:.72rem;letter-spacing:.12em;text-transform:uppercase;color:var(--muted)}
table{width:100%;border-collapse:collapse}th{font-size:.72rem;letter-spacing:.08em;text-transform:uppercase;color:var(--muted);text-align:left;padding:10px 8px;border-bottom:2px solid var(--ink)}td{padding:12px 8px;border-bottom:1px solid var(--line)}td.n,th.n{text-align:right;white-space:nowrap}
.tot{margin:18px 0 0 auto;width:min(340px,100%)}.tot div{display:flex;justify-content:space-between;padding:6px 0}.tot .g{border-top:2px solid var(--ink);margin-top:6px;padding-top:12px;font-size:1.2rem;font-weight:700}.tot .g b{color:var(--blue)}.nt{margin-top:26px;color:var(--muted);white-space:pre-wrap}.ft{padding:18px 40px;background:#f5f7fb;color:var(--muted);font-size:.8rem;display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px}
.pb{position:fixed;bottom:20px;left:50%;transform:translateX(-50%);background:var(--blue);color:#fff;border:0;border-radius:999px;padding:14px 28px;font:600 15px Alexandria,sans-serif;box-shadow:0 10px 30px rgba(47,107,255,.35);cursor:pointer}
@media(max-width:600px){.hd,.bd{padding:22px}.two{grid-template-columns:1fr}.hd{flex-direction:column}.hd h1,.hd p{text-align:left}th:nth-child(3),td:nth-child(3){display:none}}
@media print{body{background:#fff}.pg{margin:0;box-shadow:none;border-radius:0;max-width:none}.pb{display:none}.hd{-webkit-print-color-adjust:exact;print-color-adjust:exact}}</style></head><body>
<div class="pg"><header class="hd"><div class="lg">${LOGO}<span><b>LYNE</b><small>MEDICAL</small></span></div><div><h1>Devis</h1><p>N° ${h(qt.number)}<br>${fd(d)}</p></div></header>
<main class="bd"><div class="two"><div class="box"><h3>Émetteur</h3><b>LYNE MEDICAL</b><br>Casablanca, Maroc${phone ? '<br>' + h(phone) : ''}${email ? '<br>' + h(email) : ''}</div><div class="box"><h3>Client</h3><b>${h(qt.client)}</b>${qt.client_city ? '<br>' + h(qt.client_city) : ''}${qt.client_phone ? '<br>' + h(qt.client_phone) : ''}</div></div>
<table><thead><tr><th>Désignation</th><th class="n">Qté</th><th class="n">P.U. HT</th><th class="n">Total HT</th></tr></thead><tbody>${T.lines.map(l => `<tr><td>${h(l.label)}</td><td class="n">${h(l.qty)}</td><td class="n">${f(l.unit)} DH</td><td class="n">${f(l.qty * l.unit)} DH</td></tr>`).join('')}</tbody></table>
<div class="tot"><div><span>Total HT</span><span>${f(T.ht)} DH</span></div>${T.disc ? `<div><span>Remise ${h(qt.discount)} %</span><span>− ${f(T.disc)} DH</span></div><div><span>Net HT</span><span>${f(T.base)} DH</span></div>` : ''}<div><span>TVA ${h(qt.tva)} %</span><span>${f(T.tva)} DH</span></div><div class="g"><span>Total TTC</span><b>${f(T.ttc)} DH</b></div></div>
${qt.notes ? `<p class="nt">${h(qt.notes)}</p>` : ''}<p class="nt">Devis valable jusqu'au ${fd(until)}.</p></main>
<footer class="ft"><span>LYNE MEDICAL · Votre partenaire clé en main pour cabinets dentaires</span><span>Du local nu au premier patient</span></footer></div>
<button class="pb" onclick="window.print()">Imprimer / PDF</button></body></html>`;
}

// ═════════ المسارات ═════════
module.exports = function (r) {
  const gate = (req, res, fn) => {
    const c = C.ctxFor(req);
    if (!c) return res.redirect(req.user ? '/wakala/dashboard' : '/wakala/login');
    if (!isLyne(c) || !c.st) return res.redirect('/wakala/dashboard?p=' + c.p.id);
    C.noStore(res);
    return fn(c);
  };
  const page = (req, c, tab, title, inner) => C.page(req, c, tab, title, inner);
  r.get('/wakala/dashboard/leads', (req, res) => gate(req, res, c => res.send(page(req, c, 'leads', 'العملاء المحتملون', leadsView(req, c)))));
  r.get('/wakala/dashboard/leads/:id', (req, res) => gate(req, res, c => { const o = ensureLead(c, req.params.id); if (!o) return res.redirect('/wakala/dashboard/leads?p=' + c.p.id); res.send(page(req, c, 'leads', o.name || 'عميل', leadDetail(req, c, o))); }));
  r.get('/wakala/dashboard/projects', (req, res) => gate(req, res, c => res.send(page(req, c, 'projects', 'مشاريع العيادات', projectsView(req, c)))));
  r.get('/wakala/dashboard/projects/new', (req, res) => gate(req, res, c => res.send(page(req, c, 'projects', 'مشروع جديد', projectForm(req, c, null)))));
  const projOf = (c, id) => q.get('SELECT * FROM wakala_crm_projects WHERE id = ? AND project_id = ?', Number(id) || 0, c.p.id);
  r.get('/wakala/dashboard/projects/:id', (req, res) => gate(req, res, c => { const p = projOf(c, req.params.id); if (!p) return res.redirect('/wakala/dashboard/projects?p=' + c.p.id); res.send(page(req, c, 'projects', p.name, projectDetail(req, c, p))); }));
  r.get('/wakala/dashboard/projects/:id/edit', (req, res) => gate(req, res, c => { const p = projOf(c, req.params.id); if (!p) return res.redirect('/wakala/dashboard/projects?p=' + c.p.id); res.send(page(req, c, 'projects', p.name, projectForm(req, c, p))); }));
  r.get('/wakala/dashboard/quotes', (req, res) => gate(req, res, c => res.send(page(req, c, 'quotes', 'عروض الأسعار', quotesView(req, c)))));
  r.get('/wakala/dashboard/quotes/new', (req, res) => gate(req, res, c => {
    let pre = null;
    if (req.query.lead) { const o = ensureLead(c, req.query.lead); if (o) { const x = parseNote(o.note); pre = { order_id: o.id, client: o.name, client_phone: o.phone, client_city: o.city, lines: x.chairs ? [{ label: PRESETS[0], qty: 1, unit: 0 }, { label: PRESETS[3], qty: x.chairs, unit: 0 }] : null }; } }
    if (req.query.proj) { const p = projOf(c, req.query.proj); if (p) pre = { cproject_id: p.id, order_id: p.order_id, client: p.doctor ? `${p.doctor} · ${p.name}` : p.name, client_phone: p.phone, client_city: p.city, lines: p.chairs ? [{ label: PRESETS[3], qty: p.chairs, unit: 0 }] : null }; }
    if (pre && !pre.lines) delete pre.lines;
    res.send(page(req, c, 'quotes', 'عرض سعر جديد', quoteForm(req, c, null, pre)));
  }));
  const qOf = (c, id) => q.get('SELECT * FROM wakala_crm_quotes WHERE id = ? AND project_id = ?', Number(id) || 0, c.p.id);
  r.get('/wakala/dashboard/quotes/:id', (req, res) => gate(req, res, c => { const x = qOf(c, req.params.id); if (!x) return res.redirect('/wakala/dashboard/quotes?p=' + c.p.id); res.send(page(req, c, 'quotes', x.number, quoteDetail(req, c, x))); }));
  r.get('/wakala/dashboard/quotes/:id/edit', (req, res) => gate(req, res, c => { const x = qOf(c, req.params.id); if (!x) return res.redirect('/wakala/dashboard/quotes?p=' + c.p.id); res.send(page(req, c, 'quotes', x.number, quoteForm(req, c, x))); }));
  r.get('/wakala/dashboard/quotes/:id/print', (req, res) => gate(req, res, c => { const x = qOf(c, req.params.id); if (!x) return res.status(404).end(); res.send(quotePrint(c, x)); }));

  // ─── API ───
  const need = (req, res) => { const c = C.ctxFor(req); if (!c || !isLyne(c) || !c.st) { res.status(403).json({ ok: false, error: 'ليست لديك صلاحية الوصول' }); return null; } return c; };
  const J = express.json({ limit: '60kb' });
  const dateOk = v => /^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) ? String(v) : null;
  const intOr = (v, d = null) => { const n = Math.round(Number(v)); return Number.isFinite(n) && n >= 0 && String(v).trim() !== '' ? n : d; };
  r.post('/wakala/dash/api/lyne/lead/:id/stage', J, (req, res) => {
    const c = need(req, res); if (!c) return;
    const o = ensureLead(c, req.params.id), st = String((req.body || {}).stage || '');
    if (!o || !STAGE[st]) return res.status(400).json({ ok: false, error: 'المرحلة غير صحيحة' });
    const old = q.get('SELECT stage FROM wakala_crm_leads WHERE order_id = ?', o.id).stage;
    q.run("UPDATE wakala_crm_leads SET stage = ?, updated_at = datetime('now') WHERE order_id = ?", st, o.id);
    q.run("UPDATE wakala_orders SET confirm = ?, cupdated = datetime('now') WHERE id = ?", st === 'signed' ? 'confirmed' : st === 'lost' ? 'cancelled' : st === 'new' ? 'pending' : 'progress', o.id);
    if (old !== st) event(c, { order_id: o.id }, 'stage', `تغيّرت المرحلة: ${STAGE[old] ? STAGE[old][1] : '—'} ← ${STAGE[st][1]}`, req.user.id);
    res.json({ ok: true });
  });
  r.post('/wakala/dash/api/lyne/lead/:id', J, (req, res) => {
    const c = need(req, res); if (!c) return;
    const o = ensureLead(c, req.params.id); if (!o) return res.status(404).json({ ok: false });
    const b = req.body || {};
    q.run("UPDATE wakala_crm_leads SET value = ?, next_at = ?, next_note = ?, updated_at = datetime('now') WHERE order_id = ?", intOr(b.value), dateOk(b.next_at), C.clip(b.next_note, 160) || null, o.id);
    if (dateOk(b.next_at)) event(c, { order_id: o.id }, 'plan', `متابعة يوم ${dateOk(b.next_at).split('-').reverse().join('/')}${b.next_note ? ': ' + C.clip(b.next_note, 160) : ''}`, req.user.id);
    res.json({ ok: true });
  });
  // حذف طلب (مكرر، تجربة، ولا رسالة مزعجة)
  r.post('/wakala/dash/api/lyne/lead/:id/delete', J, (req, res) => {
    const c = need(req, res); if (!c) return;
    const o = q.get("SELECT id FROM wakala_orders WHERE id = ? AND store_id = ? AND kind = 'lead'", Number(req.params.id) || 0, c.st.id);
    if (!o) return res.status(404).json({ ok: false, error: 'الطلب غير موجود' });
    q.run('DELETE FROM wakala_crm_events WHERE order_id = ?', o.id); q.run('DELETE FROM wakala_crm_leads WHERE order_id = ?', o.id);
    q.run('UPDATE wakala_crm_projects SET order_id = NULL WHERE order_id = ?', o.id); q.run('UPDATE wakala_crm_quotes SET order_id = NULL WHERE order_id = ?', o.id);
    try { q.run('UPDATE wakala_wa_conv SET order_id = NULL WHERE order_id = ?', o.id); q.run('UPDATE wakala_rdv SET order_id = NULL WHERE order_id = ?', o.id); } catch {}
    q.run('DELETE FROM wakala_orders WHERE id = ?', o.id);
    audit(req.user.id, 'wakala.lead.delete', 'wakala_order', o.id, '');
    res.json({ ok: true });
  });
  r.post('/wakala/dash/api/lyne/lead/:id/note', J, (req, res) => {
    const c = need(req, res); if (!c) return;
    const o = ensureLead(c, req.params.id), t = C.clip((req.body || {}).text, 2000);
    if (!o || !t) return res.status(400).json({ ok: false, error: 'اكتب الملاحظة أولًا' });
    event(c, { order_id: o.id }, 'note', t, req.user.id);
    res.json({ ok: true });
  });
  r.post('/wakala/dash/api/lyne/lead/:id/project', J, (req, res) => {
    const c = need(req, res); if (!c) return;
    const o = ensureLead(c, req.params.id); if (!o) return res.status(404).json({ ok: false });
    const ex = q.get('SELECT id FROM wakala_crm_projects WHERE project_id = ? AND order_id = ?', c.p.id, o.id);
    if (ex) return res.json({ ok: true, id: ex.id });
    const x = parseNote(o.note), l = q.get('SELECT value FROM wakala_crm_leads WHERE order_id = ?', o.id) || {};
    const id = Number(q.run('INSERT INTO wakala_crm_projects(project_id, order_id, name, doctor, phone, city, chairs, budget, start_at) VALUES (?,?,?,?,?,?,?,?,?)', c.p.id, o.id, `عيادة ${o.name}`, o.name, o.phone, o.city, x.chairs || null, l.value || x.lo || null, today()).lastInsertRowid);
    q.run("UPDATE wakala_crm_leads SET stage = 'signed', updated_at = datetime('now') WHERE order_id = ?", o.id);
    q.run("UPDATE wakala_orders SET confirm = 'confirmed' WHERE id = ?", o.id);
    event(c, { order_id: o.id, cproject_id: id }, 'stage', 'تحوّل العميل إلى مشروع عيادة', req.user.id);
    audit(req.user.id, 'wakala_lyne_project', { project: c.p.id, id });
    res.json({ ok: true, id });
  });
  r.post('/wakala/dash/api/lyne/project', J, (req, res) => {
    const c = need(req, res); if (!c) return;
    const b = req.body || {}, name = C.clip(b.name, 120);
    if (!name) return res.status(400).json({ ok: false, error: 'اكتب اسم المشروع' });
    const vals = [name, C.clip(b.doctor, 80) || null, C.clip(b.phone, 20) || null, C.clip(b.city, 60) || null, intOr(b.chairs), intOr(b.budget), dateOk(b.start_at), dateOk(b.target_at), C.clip(b.notes, 3000) || null];
    const id = Number(b.id) || 0;
    if (id) {
      const p = projOf(c, id); if (!p) return res.status(404).json({ ok: false });
      const stt = ['active', 'paused', 'done'].includes(b.status) ? b.status : p.status;
      q.run("UPDATE wakala_crm_projects SET name=?, doctor=?, phone=?, city=?, chairs=?, budget=?, start_at=?, target_at=?, notes=?, status=?, updated_at=datetime('now') WHERE id = ?", ...vals, stt, id);
      if (stt !== p.status) event(c, { cproject_id: id }, 'stage', stt === 'done' ? 'افتُتحت العيادة' : stt === 'paused' ? 'توقف المشروع مؤقتًا' : 'استُؤنف المشروع', req.user.id);
      return res.json({ ok: true, id });
    }
    const nid = Number(q.run('INSERT INTO wakala_crm_projects(project_id, name, doctor, phone, city, chairs, budget, start_at, target_at, notes) VALUES (?,?,?,?,?,?,?,?,?,?)', c.p.id, ...vals).lastInsertRowid);
    event(c, { cproject_id: nid }, 'stage', 'أُنشئ المشروع', req.user.id);
    res.json({ ok: true, id: nid });
  });
  r.post('/wakala/dash/api/lyne/project/:id/phase', J, (req, res) => {
    const c = need(req, res); if (!c) return;
    const p = projOf(c, req.params.id), i = Number((req.body || {}).i);
    if (!p || !(i >= 0 && i < 9)) return res.status(400).json({ ok: false });
    const ph = C.json(p.phases, []); for (let k = 0; k < 9; k++) ph[k] = ph[k] || {};
    const b = req.body || {};
    if (b.note != null) ph[i].note = C.clip(b.note, 300);
    if (b.done != null) { ph[i].done = !!b.done; ph[i].date = b.done ? today() : null; event(c, { cproject_id: p.id }, 'phase', `${b.done ? 'أُنجزت' : 'أُعيد فتح'} مرحلة: ${phaseNames(c)[i]}`, req.user.id); }
    q.run("UPDATE wakala_crm_projects SET phases = ?, updated_at = datetime('now') WHERE id = ?", JSON.stringify(ph), p.id);
    const done = ph.filter(x => x.done).length;
    res.json({ ok: true, done, pct: Math.round(done * 100 / 9) });
  });
  r.post('/wakala/dash/api/lyne/project/:id/note', J, (req, res) => {
    const c = need(req, res); if (!c) return;
    const p = projOf(c, req.params.id), t = C.clip((req.body || {}).text, 2000);
    if (!p || !t) return res.status(400).json({ ok: false, error: 'اكتب الملاحظة أولًا' });
    event(c, { cproject_id: p.id, order_id: p.order_id }, 'note', t, req.user.id);
    res.json({ ok: true });
  });
  r.post('/wakala/dash/api/lyne/quote', J, (req, res) => {
    const c = need(req, res); if (!c) return;
    const b = req.body || {}, client = C.clip(b.client, 120);
    if (!client) return res.status(400).json({ ok: false, error: 'اكتب اسم الطبيب أو العيادة' });
    const lines = (Array.isArray(b.lines) ? b.lines : []).slice(0, 60).map(l => ({ label: C.clip(l.label, 160), qty: Math.max(0, Number(l.qty) || 0), unit: Math.max(0, Math.round(Number(l.unit) || 0)) })).filter(l => l.label);
    if (!lines.length) return res.status(400).json({ ok: false, error: 'أضف بندًا واحدًا على الأقل' });
    const vals = [client, C.clip(b.client_phone, 20) || null, C.clip(b.client_city, 60) || null, JSON.stringify(lines), Math.min(100, Math.max(0, Number(b.discount) || 0)), Math.min(30, Math.max(0, b.tva === '' || b.tva == null ? 20 : Number(b.tva) || 0)), Math.min(180, Math.max(1, Number(b.valid_days) || 30)), C.clip(b.notes, 2000) || null];
    const id = Number(b.id) || 0;
    if (id) {
      if (!qOf(c, id)) return res.status(404).json({ ok: false });
      q.run("UPDATE wakala_crm_quotes SET client=?, client_phone=?, client_city=?, lines=?, discount=?, tva=?, valid_days=?, notes=?, updated_at=datetime('now') WHERE id = ?", ...vals, id);
      return res.json({ ok: true, id });
    }
    const y = new Date().getUTCFullYear(), n = q.get('SELECT COUNT(*) n FROM wakala_crm_quotes WHERE project_id = ? AND number LIKE ?', c.p.id, `DV-${y}-%`).n + 1;
    const oid = ensureLead(c, b.order_id) ? Number(b.order_id) : null, cp = projOf(c, b.cproject_id) ? Number(b.cproject_id) : null;
    const nid = Number(q.run('INSERT INTO wakala_crm_quotes(project_id, order_id, cproject_id, number, client, client_phone, client_city, lines, discount, tva, valid_days, notes) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)', c.p.id, oid, cp, `DV-${y}-${String(n).padStart(3, '0')}`, ...vals).lastInsertRowid);
    if (oid) event(c, { order_id: oid, cproject_id: cp }, 'quote', `أُعدّ عرض سعر DV-${y}-${String(n).padStart(3, '0')}`, req.user.id);
    res.json({ ok: true, id: nid });
  });
  r.post('/wakala/dash/api/lyne/quote/:id/delete', J, (req, res) => {
    const c = need(req, res); if (!c) return;
    const x = qOf(c, req.params.id); if (!x) return res.status(404).json({ ok: false });
    q.run('DELETE FROM wakala_crm_quotes WHERE id = ?', x.id);
    res.json({ ok: true });
  });
  r.post('/wakala/dash/api/lyne/project/:id/delete', J, (req, res) => {
    const c = need(req, res); if (!c) return;
    const p = projOf(c, req.params.id); if (!p) return res.status(404).json({ ok: false });
    q.run('DELETE FROM wakala_crm_events WHERE cproject_id = ? AND order_id IS NULL', p.id);
    q.run('UPDATE wakala_crm_quotes SET cproject_id = NULL WHERE cproject_id = ?', p.id);
    q.run('DELETE FROM wakala_crm_projects WHERE id = ?', p.id);
    res.json({ ok: true });
  });
  r.post('/wakala/dash/api/lyne/quote/:id/status', J, (req, res) => {
    const c = need(req, res); if (!c) return;
    const x = qOf(c, req.params.id), s = String((req.body || {}).status || '');
    if (!x || !QST[s]) return res.status(400).json({ ok: false });
    q.run("UPDATE wakala_crm_quotes SET status = ?, updated_at = datetime('now') WHERE id = ?", s, x.id);
    if (x.order_id && s !== x.status) {
      event(c, { order_id: x.order_id, cproject_id: x.cproject_id }, 'quote', `عرض السعر ${x.number}: ${QST[s][0]}`, req.user.id);
      const l = q.get('SELECT stage FROM wakala_crm_leads WHERE order_id = ?', x.order_id);
      if (l && s === 'sent' && ['new', 'contacted', 'meeting'].includes(l.stage)) q.run("UPDATE wakala_crm_leads SET stage = 'quote' WHERE order_id = ?", x.order_id);
    }
    res.json({ ok: true });
  });
};

// ═════════ الداشبورد كصفحة أدمين ديال السيت ديالو: /wakala/s/<slug>/admin ═════════
// الطبيب كيشوف غير LYNE (اللوغو والألوان) وما كيبانش اسم الوكالة، والمحرك ديالنا هو اللي خدام من تحت.
const LOGO_SVG = LOGO;
function loginPage(req, base, err) {
  return `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="theme-color" content="#081427"><title>دخول · LYNE MEDICAL</title><meta name="robots" content="noindex">
<link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?family=Alexandria:wght@400;500;600;700&family=Instrument+Serif&display=swap" rel="stylesheet">
<style>*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px;font:16px/1.6 Alexandria,system-ui,sans-serif;color:#fff;background:radial-gradient(90% 70% at 85% 10%,#1d4fc4 0,transparent 60%),linear-gradient(150deg,#081427,#12305c)}
body::before{content:"";position:fixed;inset:0;background-image:linear-gradient(rgba(255,255,255,.05) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.05) 1px,transparent 1px);background-size:30px 30px;pointer-events:none}
.c{position:relative;width:min(420px,100%);background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.14);backdrop-filter:blur(18px);border-radius:28px;padding:34px 28px;box-shadow:0 30px 80px rgba(0,0,0,.35);animation:u .7s cubic-bezier(.2,.8,.2,1)}@keyframes u{from{opacity:0;transform:translateY(16px)}}
.lg{display:flex;align-items:center;gap:12px;margin-bottom:26px}.lg svg{width:46px;height:34px;fill:#fff}.lg b{display:block;font:400 1.4rem/1 "Instrument Serif",serif;letter-spacing:.18em}.lg small{font-size:.6rem;letter-spacing:.42em;opacity:.7}
h1{margin:0 0 6px;font-size:24px}p{margin:0 0 22px;color:rgba(255,255,255,.7);font-size:14px}label{display:grid;gap:6px;font-size:14px;margin-bottom:14px}
input{min-height:50px;border-radius:14px;border:1.5px solid rgba(255,255,255,.18);background:rgba(255,255,255,.08);color:#fff;padding:0 16px;font:inherit}input:focus{outline:0;border-color:#5ad1ff;box-shadow:0 0 0 4px rgba(90,209,255,.18)}
button{width:100%;min-height:52px;border:0;border-radius:999px;background:linear-gradient(135deg,#2f6bff,#4c8dff);color:#fff;font:600 16px Alexandria,sans-serif;cursor:pointer;box-shadow:0 12px 30px rgba(47,107,255,.4);transition:transform .25s}button:hover{transform:translateY(-2px)}
.er{background:rgba(214,69,69,.18);border:1px solid rgba(214,69,69,.5);color:#ffd9d9;border-radius:12px;padding:10px 12px;font-size:14px;margin-bottom:14px}</style></head><body>
<main class="c"><div class="lg">${LOGO_SVG}<span><b>LYNE</b><small>MEDICAL</small></span></div><h1>لوحة الإدارة</h1><p>العملاء، مشاريع العيادات، عروض الأسعار، والمحتوى.</p>
${err ? `<div class="er" role="alert">${h(err)}</div>` : ''}
<form method="post" action="/wakala/login"><input type="hidden" name="_csrf" value="${h(req.csrf || '')}"><input type="hidden" name="next" value="${h(base)}">
<label>الهاتف أو البريد الإلكتروني<input name="login" required dir="ltr" autocomplete="username"></label>
<label>كلمة المرور<input type="password" name="password" required autocomplete="current-password"></label>
<button>دخول</button></form></main></body></html>`;
}
const ADMIN_RE = /^\/wakala\/s\/([\w-]{1,80})\/admin(\/[^?]*)?(\?.*)?$/;
function alias(req, res, next) {
  const m = ADMIN_RE.exec(req.originalUrl || req.url);
  if (!m) return next();
  const st = q.get('SELECT id, project_id, slug, data FROM wakala_stores WHERE slug = ?', m[1]);
  let theme = ''; try { theme = st && JSON.parse(st.data).theme; } catch {}
  if (!st || theme !== 'lyne') return next();
  const base = `/wakala/s/${st.slug}/admin`, sub = (m[2] || '').replace(/\/$/, '');
  res.setHeader('X-Robots-Tag', 'noindex');
  if (sub === '/login') { C.noStore(res); return res.send(loginPage(req, base, req.query.err ? String(req.query.err).slice(0, 120) : '')); }
  if (!req.user) return res.redirect(base + '/login');
  if (!C.ctxFor(req, st.project_id)) return res.redirect(base + '/login?err=' + encodeURIComponent('هذا الحساب لا يملك صلاحية الدخول إلى هذه اللوحة'));
  const qs = new URLSearchParams(m[3] ? m[3].slice(1) : ''); qs.set('p', String(st.project_id));
  req.url = '/wakala/dashboard' + sub + '?' + qs.toString();
  req.lxBase = base;
  const fix = u => typeof u === 'string' && u.startsWith('/wakala/dashboard') ? base + u.slice('/wakala/dashboard'.length) : u;
  const redir = res.redirect.bind(res);
  res.redirect = (a, b) => (typeof a === 'number' ? redir(a, fix(b)) : redir(fix(a)));
  const send = res.send.bind(res);
  res.send = body => send(typeof body === 'string' && body.startsWith('<!DOCTYPE') ? body.split('"/wakala/dashboard').join('"' + base).split("'/wakala/dashboard").join("'" + base) : body);
  next();
}
module.exports.alias = alias;
module.exports.home = home;
module.exports.isLyne = isLyne;
module.exports.parseNote = parseNote;
module.exports.leads = leads;
