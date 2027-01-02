'use strict';
// رصد المنافسين: الكليان كيزيد المنافسين ديالو (حساب Instagram والسيت)، وكنجيبو آخر المنشورات ديالهم
// (النص، التفاعل، الفيديوهات) عبر Apify، باش يعرف شنو كيديرو وشنو خدام عندهم.
// كل تحديث كيتحسب من الرصيد ديالو (الثمن كيبان قبل)، وما كيخدم حتى يكون APIFY_TOKEN فـ Render.
const express = require('express');
const { db, q, audit } = require('../db');
const { h } = require('../ui');
const C = require('./dash-core');

db.exec(`CREATE TABLE IF NOT EXISTS wakala_watch (
  id INTEGER PRIMARY KEY AUTOINCREMENT, project_id INTEGER NOT NULL, name TEXT NOT NULL, ig TEXT, site TEXT, note TEXT,
  fetched_at TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS wakala_watch_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT, watch_id INTEGER NOT NULL REFERENCES wakala_watch(id) ON DELETE CASCADE, project_id INTEGER NOT NULL,
  kind TEXT NOT NULL DEFAULT 'post', text TEXT, url TEXT, img TEXT, likes INTEGER, comments INTEGER, views INTEGER, posted_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS wakala_watch_items_w ON wakala_watch_items(watch_id, id);`);

const env = k => (process.env[k] || '').trim();
const PER = 6;                 // منشورات لكل منافس
const USD_PER_ITEM = 0.0027;   // تقريبًا: instagram-scraper ديال Apify
const isDemo = c => !!(c && c.d && c.d.demo);
const handle = s => String(s || '').trim().replace(/^https?:\/\/(www\.)?instagram\.com\//i, '').replace(/^@/, '').replace(/[/?#].*$/, '').slice(0, 40);
const num = n => Math.round(Number(n) || 0).toLocaleString('fr-FR').replace(/\u202f/g, '\u00a0');
const ago = at => { if (!at) return ''; const d = Math.floor((Date.now() - Date.parse(String(at).replace(' ', 'T') + (String(at).includes('Z') ? '' : 'Z'))) / 864e5); return d <= 0 ? 'اليوم' : d === 1 ? 'أمس' : `منذ ${d} أيام`; };

async function fetchIg(handles) {
  const r = await fetch(`${env('APIFY_API_BASE') || 'https://api.apify.com/v2'}/acts/apify~instagram-scraper/run-sync-get-dataset-items?timeout=240&clean=true`, {
    method: 'POST', headers: { Authorization: 'Bearer ' + env('APIFY_TOKEN'), 'Content-Type': 'application/json' },
    body: JSON.stringify({ directUrls: handles.map(x => `https://www.instagram.com/${x}/`), resultsType: 'posts', resultsLimit: PER, addParentData: false }),
    signal: AbortSignal.timeout(260000),
  });
  if (!r.ok) throw new Error('Apify HTTP ' + r.status);
  const j = await r.json();
  return Array.isArray(j) ? j : [];
}

function view(req, c) {
  const W = q.all('SELECT * FROM wakala_watch WHERE project_id = ? ORDER BY id', c.p.id);
  const items = q.all('SELECT * FROM wakala_watch_items WHERE project_id = ? ORDER BY COALESCE(posted_at, created_at) DESC LIMIT 200', c.p.id);
  const on = !!env('APIFY_TOKEN') || isDemo(c);
  const by = id => items.filter(x => x.watch_id === id);
  const top = items.slice().sort((a, b) => ((b.likes || 0) + (b.comments || 0) * 3 + (b.views || 0) / 20) - ((a.likes || 0) + (a.comments || 0) * 3 + (a.views || 0) / 20)).slice(0, 3);
  const name = id => (W.find(x => x.id === id) || {}).name || '';
  const card = x => `<article class="lx-wi">${x.img ? `<img src="${h(x.img)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ''}<div><p dir="auto">${h(C.clip(x.text || '', 220))}</p>
  <small>${[x.kind === 'video' ? 'فيديو' : '', x.views ? `▶ <bdi>${num(x.views)}</bdi>` : '', x.likes != null ? `♥ <bdi>${num(x.likes)}</bdi>` : '', x.comments != null ? `<bdi>${num(x.comments)}</bdi> تعليق` : '', x.posted_at ? ago(x.posted_at) : ''].filter(Boolean).join(' · ')}</small>
  ${x.url && /^https:\/\/(www\.)?instagram\.com\//.test(x.url) ? `<a href="${h(x.url)}" target="_blank" rel="noopener noreferrer">فتح المنشور ↗</a>` : ''}</div></article>`;
  return `
<section class="dhead reveal"><div><p class="kick">LYNE MEDICAL</p><h1>رصد المنافسين</h1><p class="mute">أضف المنافسين الذين تريد متابعتهم. نجلب آخر منشوراتهم على Instagram ونرتّبها حسب التفاعل، لتعرف ما الذي يجذب الأطباء عندهم.</p></div></section>
<section class="card lx-conn"><div class="lx-conn-h"><span class="lx-wa-ic">${eye}</span><div><h2>البحث التلقائي (Apify)</h2><p class="mute">${on ? `آخر ${PER} منشورات لكل منافس في كل تحديث.` : 'سيُفعَّل قريبًا. يمكنك من الآن إضافة المنافسين.'}</p></div><span class="st ${on ? 'ok' : 'mute'}">${on ? 'مربوط' : 'غير مربوط'}</span></div>
${W.length && on ? `<div class="row"><button class="btn" data-watch-run>تحديث الآن</button><small class="mute">${isDemo(c) ? 'بيانات عرض' : `التكلفة التقريبية تظهر قبل التأكيد`}</small></div>` : ''}</section>
${top.length ? `<section class="card reveal"><h2>الأكثر تفاعلًا هذا الأسبوع</h2><div class="lx-wtop">${top.map(x => `<div><span class="lx-wname">${h(name(x.watch_id))}</span>${card(x)}</div>`).join('')}</div></section>` : ''}
${W.map(w => `<section class="card reveal" data-watch="${w.id}"><div class="lx-ch"><h2>${h(w.name)}</h2><div class="row">${w.ig ? `<a class="lx-chip" href="https://www.instagram.com/${h(w.ig)}/" target="_blank" rel="noopener noreferrer" dir="ltr">@${h(w.ig)}</a>` : ''}${w.site && /^https?:\/\//.test(w.site) ? `<a class="lx-chip" href="${h(w.site)}" target="_blank" rel="noopener noreferrer">الموقع ↗</a>` : ''}<button class="btn ghost sm danger" data-watch-del>حذف</button></div></div>
${w.note ? `<p class="mute">${h(w.note)}</p>` : ''}${w.fetched_at ? `<p class="mute">آخر تحديث: ${ago(w.fetched_at)}</p>` : ''}
<div class="lx-wlist">${by(w.id).slice(0, PER).map(card).join('') || '<p class="mute">لا توجد منشورات بعد. اضغط «تحديث الآن».</p>'}</div></section>`).join('')}
<form class="card reveal" data-watch-add><h2>إضافة منافس</h2><div class="g2">
<label class="f"><span>الاسم</span><input name="name" required maxlength="80"></label>
<label class="f"><span>حساب Instagram</span><input name="ig" dir="ltr" placeholder="@compte"></label>
<label class="f"><span>الموقع</span><input name="site" dir="ltr" placeholder="https://"></label>
<label class="f"><span>ملاحظة</span><input name="note" maxlength="200"></label></div><button class="btn">إضافة</button></form>`;
}
const eye = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="3"/></svg>';

module.exports = function (r) {
  r.get('/wakala/dashboard/watch', (req, res) => {
    const c = C.ctxFor(req); if (!c) return res.redirect(req.user ? '/wakala/dashboard' : '/wakala/login');
    C.noStore(res); res.send(C.page(req, c, 'watch', 'رصد المنافسين', view(req, c)));
  });
  const need = (req, res) => { const c = C.ctxFor(req); if (!c || !c.st) { res.status(403).json({ ok: false, error: 'ليست لديك صلاحية الوصول' }); return null; } return c; };
  r.post('/wakala/dash/api/watch/add', express.json({ limit: '5kb' }), (req, res) => {
    const c = need(req, res); if (!c) return;
    const b = req.body || {}, name = C.clip(b.name, 80);
    if (!name) return res.status(400).json({ ok: false, error: 'اكتب اسم المنافس' });
    if (q.get('SELECT COUNT(*) n FROM wakala_watch WHERE project_id = ?', c.p.id).n >= 12) return res.status(400).json({ ok: false, error: 'الحد الأقصى 12 منافسًا' });
    const site = C.clip(b.site, 200);
    q.run('INSERT INTO wakala_watch(project_id, name, ig, site, note) VALUES (?,?,?,?,?)', c.p.id, name, handle(b.ig) || null, /^https?:\/\//.test(site) ? site : null, C.clip(b.note, 200) || null);
    res.json({ ok: true });
  });
  r.post('/wakala/dash/api/watch/:id/delete', express.json({ limit: '5kb' }), (req, res) => {
    const c = need(req, res); if (!c) return;
    q.run('DELETE FROM wakala_watch WHERE id = ? AND project_id = ?', Number(req.params.id) || 0, c.p.id);
    res.json({ ok: true });
  });
  // estimate: كيرجع الثمن بلا ما يخدم. run: كيخدم وكينقص من الرصيد
  r.post('/wakala/dash/api/watch/run', express.json({ limit: '5kb' }), async (req, res) => {
    const c = need(req, res); if (!c) return;
    const list = q.all("SELECT * FROM wakala_watch WHERE project_id = ? AND ig IS NOT NULL AND ig != ''", c.p.id);
    if (!list.length) return res.status(400).json({ ok: false, error: 'أضف حساب Instagram لمنافس واحد على الأقل' });
    if (isDemo(c)) { q.run("UPDATE wakala_watch SET fetched_at = datetime('now') WHERE project_id = ?", c.p.id); return res.json({ ok: true, demo: true }); }
    if (!env('APIFY_TOKEN')) return res.status(400).json({ ok: false, error: 'هذه الخدمة غير مفعّلة حاليًا' });
    const W = require('../routes/wakala-dash');
    const usd = list.length * PER * USD_PER_ITEM, price = W.priceFor(usd);
    if (!(req.body && req.body.confirm)) return res.json({ ok: true, estimate: true, price, priceTxt: W.dh(price), enough: W.canAfford(c.p.id, price) });
    if (!W.charge(c.p.id, { service: 'رصد المنافسين', realUsd: usd, cents: price, by: req.user.id })) return res.status(402).json({ ok: false, error: 'رصيدك غير كافٍ. يُرجى شحن الرصيد.' });
    try {
      const rows = await fetchIg(list.map(x => x.ig));
      for (const w of list) {
        const mine = rows.filter(x => String(x.ownerUsername || '').toLowerCase() === w.ig.toLowerCase()).slice(0, PER);
        if (!mine.length) continue;
        q.run('DELETE FROM wakala_watch_items WHERE watch_id = ?', w.id);
        for (const x of mine) q.run('INSERT INTO wakala_watch_items(watch_id, project_id, kind, text, url, img, likes, comments, views, posted_at) VALUES (?,?,?,?,?,?,?,?,?,?)',
          w.id, c.p.id, x.type === 'Video' ? 'video' : 'post', C.clip(x.caption, 1200), C.clip(x.url, 300), /^https:\/\//.test(x.displayUrl || '') ? x.displayUrl : null, x.likesCount ?? null, x.commentsCount ?? null, x.videoViewCount || x.videoPlayCount || null, x.timestamp || null);
        q.run("UPDATE wakala_watch SET fetched_at = datetime('now') WHERE id = ?", w.id);
      }
      audit(req.user.id, 'wakala.watch.run', 'wakala_project', c.p.id, String(rows.length));
      res.json({ ok: true, n: rows.length });
    } catch (e) {
      W.refund(c.p.id, price, 'رصد المنافسين (لم يكتمل)', usd);
      res.status(502).json({ ok: false, error: 'تعذّر جلب المنشورات، أُعيد المبلغ إلى رصيدك' });
    }
  });
};
