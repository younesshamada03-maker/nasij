'use strict';
// الجزء 5 و6: التصاور/الكرياتيف والفيديوهات بالذكاء الاصطناعي عبر Higgsfield API (بالساروت ديال الوكالة).
// قبل أي خدمة: الثمن الحقيقي كيتحسب من Higgsfield (/estimate) وكيبان للكليان بالدرهم. ملي كيأكد: كينقص من الرصيد،
// وإلا فشلات الخدمة كيرجع ليه. النتيجة كتتسجل فالديسك ديال السيت (Higgsfield كيمسحها من بعد 7 أيام).
const express = require('express');
const fs = require('node:fs');
const path = require('node:path');
const { db, q, setting } = require('../db');
const { h } = require('../ui');
const C = require('./dash-core');
const HF = require('../hfsdk');

db.exec(`CREATE TABLE IF NOT EXISTS wakala_ai_jobs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL REFERENCES wakala_projects(id) ON DELETE CASCADE,
  kind TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'running',
  prompt TEXT, input TEXT, est_usd REAL, price INTEGER, file TEXT, error TEXT, by_user INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT
);
CREATE INDEX IF NOT EXISTS wakala_ai_jobs_p ON wakala_ai_jobs(project_id, id);`);
// الخدمات اللي كانو خدامين ملي السيرفر تعاود: نرجعو الفلوس
setTimeout(() => {
  try { for (const j of q.all("SELECT * FROM wakala_ai_jobs WHERE status = 'running' AND created_at < datetime('now','-40 minutes')")) failJob(j, 'أُعيد تشغيل الخادم قبل اكتمال الخدمة'); } catch (e) { console.error('wakala ai jobs', e.message); }
}, 15000).unref();

const DEMO_BAL = 50000; // العرض: رصيد للعرض فقط، ما كيتسجلش فالحسابات
const EP = { image: 'marketing-studio/image', video: 'kling-video/v2.6/pro/image-to-video' };
const IMG_AR = ['1:1', '3:4', '4:3', '9:16', '16:9', '2:3', '3:2'];
const VID_AR = ['9:16', '1:1', '16:9'];
let W = null;

function base(req) { try { return require('../storage').publicBase(req); } catch { return `${req.protocol}://${req.get('host')}`; } }
const absUrl = (req, u) => (u ? base(req) + u.replace(/\?.*$/, '') : '');
function inputFor(kind, b, srcUrl) {
  if (kind === 'image') return { prompt: C.clip(b.prompt, 2000), image_urls: srcUrl ? [srcUrl] : [], aspect_ratio: IMG_AR.includes(b.ar) ? b.ar : '1:1', resolution: '2k', quality: b.quality === 'high' ? 'high' : 'medium' };
  return { prompt: C.clip(b.prompt, 2000), image_url: srcUrl, duration: Number(b.duration) === 10 ? 10 : 5, aspect_ratio: VID_AR.includes(b.ar) ? b.ar : '9:16', sound: b.sound === 'on' ? 'on' : 'off' };
}
async function estimate(kind, input) {
  const creds = HF.credentials ? HF.credentials() : '';
  if (!creds.includes(':')) throw new Error('هذه الخدمة غير مفعّلة حاليًا');
  const b = (setting('hf_api_base') || 'https://api.higgsfield.ai').replace(/\/$/, '');
  const r = await fetch(`${b}/estimate/${EP[kind]}`, { method: 'POST', headers: { Authorization: `Key ${creds}`, 'Content-Type': 'application/json' }, body: JSON.stringify(input) });
  const j = await r.json().catch(() => ({}));
  const pick = o => o && typeof o === 'object' ? (o.usd ?? o.cost_usd ?? o.price_usd ?? o.estimated_cost ?? o.cost ?? o.price ?? o.amount) : undefined;
  let v = pick(j); if (v == null) v = pick(j.data);
  let usd = Number(v);
  if (r.ok && !Number.isFinite(usd) && j.type === 'description') {
    // Higgsfield كيعطي غير الوصف ديال الثمن: كنحسبوه حنا من الأثمنة اللي فيه
    const t = String(j.pricing_description || '');
    if (kind === 'video') {
      const off = /sound=off\)?\s*:?\s*\$(\d+(?:\.\d+)?)/.exec(t), on = /sound=on\)?\s*:?\s*\$(\d+(?:\.\d+)?)/.exec(t);
      const rate = input.sound === 'on' ? (on ? Number(on[1]) : 0.1332) : (off ? Number(off[1]) : 0.0666);
      usd = rate * (Number(input.duration) || 5);
    } else {
      // الصورة كتحسب بالـtokens: تقدير محافظ (الإدارة تقدر تبدلو فالإعدادات)
      usd = input.quality === 'high' ? (Number(setting('wakala_hf_img_hi_usd')) || 0.4) : (Number(setting('wakala_hf_img_med_usd')) || 0.12);
    }
  }
  if (!r.ok || !Number.isFinite(usd)) console.log('wakala hf estimate', kind, r.status, JSON.stringify(j).slice(0, 3000));
  if (!r.ok || !Number.isFinite(usd)) throw new Error('تعذّر الحصول على التكلفة من Higgsfield' + (j.detail ? ': ' + String(typeof j.detail === 'string' ? j.detail : JSON.stringify(j.detail)).slice(0, 160) : ` (${r.status})`));
  return usd;
}
function failJob(j, why) {
  q.run("UPDATE wakala_ai_jobs SET status = 'failed', error = ?, updated_at = datetime('now') WHERE id = ? AND status = 'running'", C.clip(why, 300), j.id);
  if (j.price && W) W.refund(j.project_id, j.price, (j.kind === 'image' ? 'صورة' : 'فيديو') + ` #${j.id} لم تكتمل`, j.est_usd);
}
async function runJob(jobId, kind, input, st) {
  const j = q.get('SELECT * FROM wakala_ai_jobs WHERE id = ?', jobId);
  try {
    const out = await HF.run(EP[kind], input);
    if (!out.ok) return failJob(j, out.msg);
    const r = await fetch(out.url);
    if (!r.ok) return failJob(j, 'تعذّر جلب النتيجة من Higgsfield');
    const buf = Buffer.from(await r.arrayBuffer());
    const dir = path.join(C.IMG, path.basename(st.slug)); fs.mkdirSync(dir, { recursive: true });
    const file = `ai-${jobId}.${kind === 'image' ? 'jpg' : 'mp4'}`;
    fs.writeFileSync(path.join(dir, file), buf);
    q.run("UPDATE wakala_ai_jobs SET status = 'done', file = ?, updated_at = datetime('now') WHERE id = ?", file, jobId);
    console.log('wakala ai job done', jobId, kind, st.slug);
  } catch (e) { failJob(j, String(e.message || e)); }
}
const fileUrl = (st, f) => (f ? `/wakala/s/${st.slug}/${f.endsWith('.jpg') ? 'img' : 'm'}/${encodeURIComponent(f)}` : '');

function view(req, c, kind) {
  const isImg = kind === 'image', word = isImg ? 'الصور والتصاميم الإعلانية' : 'الفيديوهات';
  const jobs = q.all('SELECT * FROM wakala_ai_jobs WHERE project_id = ? AND kind = ? ORDER BY id DESC LIMIT 60', c.p.id, kind);
  const pics = c.st ? C.imagesOf(c.st).filter(x => x.ext === 'jpg') : [];
  const prods = (c.d && c.d.products) || [];
  const ready = HF.ready();
  const tips = isImg ? 'مثال: «ضع المنتج على طاولة خشبية في مطبخ مغربي بإضاءة نهارية طبيعية»، أو «الصورة نفسها مع تغيير الخلفية إلى الأبيض فقط».'
    : 'مثال: «تقترب الكاميرا ببطء من المنتج، ويد تفتح البرطمان، بإضاءة طبيعية».';
  return `
<section class="dhead"><div><p class="kick">${h(c.p.business_name)}</p><h1>${word} بالذكاء الاصطناعي</h1><p class="mute">${isImg ? 'اختر صورة من موقعك أو ارفع صورة جديدة، ثم صِف التعديل المطلوب. تبقى الصورة كما هي ولا يتغير إلا ما طلبته.' : 'اختر صورة المنتج ثم صِف الحركة التي تريدها في الفيديو. يُنشأ الفيديو انطلاقًا من هذه الصورة.'}</p></div>
<div class="card wal mini"><span>الرصيد</span><b dir="ltr">${W.dh(c.d && c.d.demo ? DEMO_BAL : W.balance(c.p.id))}</b></div></section>
${!c.st ? '<p class="card mute">لم يُنشأ موقعك بعد.</p>' : !ready ? '<p class="card alert">هذه الخدمة غير مفعّلة حاليًا. يُرجى التواصل مع الوكالة.</p>' : ''}
<form class="card gen" data-gen="${kind}">
  <fieldset class="srcpick"><legend>الصورة (${isImg ? 'اختيارية' : 'مطلوبة'})</legend>
    <div class="srcs">${pics.slice(0, 120).map(x => `<label class="src"><input type="radio" name="src" value="${h(x.key)}"><img src="${h(x.url)}" alt="" loading="lazy"></label>`).join('')}</div>
    <label class="btn line sm up">رفع صورة جديدة<input type="file" accept="image/jpeg,image/png" data-gen-up hidden></label>
  </fieldset>
  <label class="f">صِف ما تريده<textarea name="prompt" rows="3" maxlength="2000" required placeholder="${h(tips)}"></textarea></label>
  <div class="grid2">
    <label class="f">المقاس<select name="ar">${(isImg ? [['1:1', 'مربع 1:1 (منشور)'], ['3:4', 'عمودي 3:4'], ['9:16', 'قصة 9:16'], ['16:9', 'أفقي 16:9']] : [['9:16', 'عمودي 9:16 (ريلز وتيك توك)'], ['1:1', 'مربع 1:1'], ['16:9', 'أفقي 16:9']]).map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select></label>
    ${isImg ? `<label class="f">الجودة<select name="quality"><option value="medium">قياسية (للمنشورات والموقع)</option><option value="high">عالية (تفاصيل أدق وتكلفة أعلى)</option></select></label>` : `<label class="f">المدة<select name="duration"><option value="5">5 ثوانٍ</option><option value="10">10 ثوانٍ</option></select></label>
    <label class="f">الصوت<select name="sound"><option value="off">بدون صوت</option><option value="on">مع صوت (يُنشأ مع الفيديو)</option></select></label>`}
  </div>
  <div class="row"><button type="button" class="btn ghost" data-est>احسب التكلفة</button><span class="price" data-price aria-live="polite"></span>
  <button class="btn" data-go hidden>تأكيد وإنشاء ${isImg ? 'الصورة' : 'الفيديو'}</button></div>
</form>
<h2 class="sech">أعمالك السابقة</h2>
<section class="pgrid jobs" data-jobs="${kind}">${jobs.map(j => jobCard(c, j, prods)).join('') || '<p class="mute">لا توجد أعمال بعد.</p>'}</section>`;
}
function jobCard(c, j, prods) {
  const u = c.st ? fileUrl(c.st, j.file) : '';
  const st = { running: 'جارٍ الإنشاء… (يمكنك مغادرة الصفحة والعودة لاحقًا)', done: '', failed: 'لم تكتمل: ' + (j.error || '') + (j.price ? ' (أُعيد المبلغ إلى رصيدك)' : '') }[j.status];
  return `<figure class="card pic job" data-job="${j.id}" data-status="${h(j.status)}">
  ${j.status === 'done' ? (j.kind === 'image' ? `<a href="${h(u)}" target="_blank" rel="noopener"><img src="${h(u)}" alt="" loading="lazy"></a>` : `<video src="${h(u)}" controls playsinline preload="metadata"></video>`) : `<div class="ph ${j.status}"></div>`}
  <figcaption><small>${h(String(j.prompt || '').slice(0, 120))}</small>${st ? `<small class="${j.status === 'failed' ? 'alert' : 'mute'}">${h(st)}</small>` : ''}
  <small dir="ltr">${j.price ? '−' + W.dh(j.price) : ''} · ${h(String(j.created_at).slice(0, 16))}</small>
  ${j.status === 'done' ? `<div class="row"><a class="btn line sm" href="${h(u)}" download>تحميل</a>${j.kind === 'image' && prods.length ? `<select data-assign aria-label="استخدامها صورةً لمنتج"><option value="">استخدامها صورةً لمنتج…</option>${prods.map(p => `<option value="${h(p.id)}">${h(C.tget(p.name, (c.d.langs || ['ar'])[0]).slice(0, 50))}</option>`).join('')}</select>` : ''}</div>` : ''}
  </figcaption></figure>`;
}

// العرض: كنبيّنو الخدمة خدامة بلا Higgsfield وبلا كريدي (كنرجعو صورة/فيديو من اللي ديجا فالموقع)
function demoJob(req, c) {
  const b = req.body || {}, kind = b.kind === 'video' ? 'video' : 'image';
  const fs_ = require('node:fs'), dir = path.join(C.IMG, path.basename(c.st.slug));
  const pool = fs_.existsSync(dir) ? fs_.readdirSync(dir).filter(f => kind === 'image' ? /^(eq-|design|equip|site|finance|team|b2b)[\w-]*\.jpg$/.test(f) : /^montage-[\w-]+\.mp4$/.test(f)) : [];
  const src = path.basename(String(b.src || '')) + '.jpg';
  const file = kind === 'image' ? (pool.includes(src) ? src : pool[Math.floor(Math.random() * pool.length)]) : pool[0];
  const ins = q.run('INSERT INTO wakala_ai_jobs(project_id, kind, prompt, input, est_usd, price, by_user) VALUES (?,?,?,?,?,?,?)', c.p.id, kind, C.clip(b.prompt, 2000), '{"demo":1}', 0, 0, req.user.id);
  const id = Number(ins.lastInsertRowid);
  setTimeout(() => { try { q.run(file ? "UPDATE wakala_ai_jobs SET status = 'done', file = ?, updated_at = datetime('now') WHERE id = ?" : "UPDATE wakala_ai_jobs SET status = 'failed', error = 'عرض', updated_at = datetime('now') WHERE id = ?", ...(file ? [file, id] : [id])); } catch {} }, kind === 'image' ? 7000 : 12000).unref();
  return id;
}
module.exports = function (r, wallet) {
  W = wallet;
  for (const [tab, kind] of [['photos', 'image'], ['videos', 'video']]) {
    r.get('/wakala/dashboard/' + tab, (req, res) => {
      const c = C.ctxFor(req);
      if (!c) return res.redirect(req.user ? '/wakala/dashboard' : '/wakala/login');
      C.noStore(res);
      res.send(C.page(req, c, tab, kind === 'image' ? 'الصور' : 'الفيديوهات', view(req, c, kind)));
    });
  }
  const need = (req, res) => { const c = C.ctxFor(req); if (!c || !c.st) { res.status(403).json({ ok: false, error: 'ليست لديك صلاحية الوصول' }); return null; } return c; };
  const prep = (req, c) => {
    const b = req.body || {}, kind = b.kind === 'video' ? 'video' : 'image';
    if (!C.clip(b.prompt, 2000)) throw new Error('صِف ما تريده أولًا');
    let src = '';
    if (b.src) { const k = path.basename(String(b.src)); const im = C.imagesOf(c.st).find(x => x.key === k && x.ext === 'jpg'); if (!im) throw new Error('الصورة غير موجودة'); src = absUrl(req, im.url); }
    if (kind === 'video' && !src) throw new Error('اختر صورة لإنشاء الفيديو منها');
    return { kind, input: inputFor(kind, b, src) };
  };
  r.post('/wakala/dash/api/media/estimate', express.json({ limit: '20kb' }), async (req, res) => {
    const c = need(req, res); if (!c) return;
    try {
      const { kind, input } = prep(req, c);
      if (c.d && c.d.demo) { const price = kind === 'image' ? 350 : 2400; return res.json({ ok: true, price, priceTxt: W.dh(price), enough: true, balance: W.dh(DEMO_BAL) }); }
      const usd = await estimate(kind, input);
      const price = W.priceFor(usd);
      res.json({ ok: true, price, priceTxt: W.dh(price), enough: W.canAfford(c.p.id, price), balance: W.dh(W.balance(c.p.id)) });
    } catch (e) { res.status(400).json({ ok: false, error: e.message }); }
  });
  r.post('/wakala/dash/api/media/run', express.json({ limit: '20kb' }), async (req, res) => {
    const c = need(req, res); if (!c) return;
    try {
      if (c.d && c.d.demo) return res.json({ ok: true, job: demoJob(req, c) });
      if (!HF.ready()) throw new Error('هذه الخدمة غير مفعّلة حاليًا');
      if (q.get("SELECT COUNT(*) n FROM wakala_ai_jobs WHERE project_id = ? AND status = 'running'", c.p.id).n >= 3) throw new Error('لديك 3 أعمال قيد الإنشاء، يُرجى الانتظار حتى تكتمل');
      const { kind, input } = prep(req, c);
      const usd = await estimate(kind, input), price = W.priceFor(usd);
      // الثمن اللي شاف الكليان: إلا تبدل بزاف كنوقفو
      if (req.body.price && price > Number(req.body.price) * 1.05 + 100) return res.status(409).json({ ok: false, error: 'تغيّرت التكلفة، يُرجى إعادة حسابها' });
      const ins = q.run('INSERT INTO wakala_ai_jobs(project_id, kind, prompt, input, est_usd, price, by_user) VALUES (?,?,?,?,?,?,?)', c.p.id, kind, input.prompt, JSON.stringify(input), usd, price, req.user.id);
      const id = Number(ins.lastInsertRowid);
      if (!W.charge(c.p.id, { service: `${kind === 'image' ? 'صورة' : 'فيديو'} بالذكاء الاصطناعي #${id}`, realUsd: usd, cents: price, by: req.user.id })) {
        q.run("UPDATE wakala_ai_jobs SET status = 'failed', error = 'الرصيد غير كافٍ', price = 0 WHERE id = ?", id);
        return res.status(402).json({ ok: false, error: 'رصيدك غير كافٍ. يُرجى شحن الرصيد.' });
      }
      runJob(id, kind, input, c.st);
      res.json({ ok: true, job: id });
    } catch (e) { res.status(400).json({ ok: false, error: e.message }); }
  });
  r.get('/wakala/dash/api/media/job/:id', (req, res) => {
    const j = q.get('SELECT * FROM wakala_ai_jobs WHERE id = ?', Number(req.params.id) || 0);
    const c = j && C.ctxFor(req, j.project_id);
    if (!c) return res.status(404).json({ ok: false });
    res.json({ ok: true, status: j.status, html: jobCard(c, j, (c.d && c.d.products) || []) });
  });
  // التصويرة اللي تصاوبات كتولي التصويرة ديال منتوج
  r.post('/wakala/dash/api/media/assign', express.json({ limit: '10kb' }), (req, res) => {
    const c = need(req, res); if (!c) return;
    const j = q.get("SELECT * FROM wakala_ai_jobs WHERE id = ? AND project_id = ? AND status = 'done' AND kind = 'image'", Number(req.body.job) || 0, c.p.id);
    const p = (c.d.products || []).find(x => x.id === req.body.pid);
    if (!j || !p) return res.status(404).json({ ok: false, error: 'العنصر غير موجود' });
    const k = j.file.replace(/\.jpg$/, '');
    p.img = k; if (Array.isArray(p.gal)) p.gal = [k, ...p.gal.filter(x => x !== k)].slice(0, 8); delete p.cut;
    C.saveStore(c.st, c.d, 'صورة بالذكاء الاصطناعي للمنتج: ' + C.tget(p.name, 'ar'), req.user.id);
    res.json({ ok: true });
  });
};
module.exports.estimate = estimate;
module.exports.inputFor = inputFor;
