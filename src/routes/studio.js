'use strict';
// الوكالة ديال AI: ملف المشروع + الوكلاء (كل واحد كيخدم بوحدو، ومن بعد زر 1-Click كيربطهم)
const express = require('express');
const crypto = require('node:crypto');
const { q } = require('../db');
const { requireRole } = require('../auth');
const { h, layout, csrfInput, redirectMsg } = require('../ui');
const E = require('../engine');
const RS = require('../research');
const RV = require('../runview');
const SC = require('../scripts');

const r = express.Router();
r.use(requireRole('marketer'));
const idem = () => `<input type="hidden" name="idem" value="${crypto.randomBytes(12).toString('hex')}">`;

// الوكلاء بالترتيب ديال البناء. ready = كيخدم دابا
const AGENTS = [
  ['research', '🔎', 'وكيل البحث', 'كيلقى الإعلانات والفيديوهات اللي خدامة دابا فالمجال ديالك، و3 ديال السيتات ديال المنافسين.', true],
  ['script', '🧠', 'وكيل السكريبت', 'كيكتب السكريبت بالدارجة من الفيديو الوينر، بالنوع اللي كتختار: توعوي، فيرال، ولا بيع.', true],
  ['images', '🖼️', 'وكيل التصاور', 'كيصاوب تصاور جداد ديال المنتج ديالك، للإنستغرام وللسيت.', false],
  ['voice', '🎙️', 'وكيل الصوت', 'كيقرا السكريبت بصوت طبيعي، ولا بالصوت ديالك إلا بغيتي.', false],
  ['video', '🎬', 'وكيل الفيديو', 'كيعاود الفيديو الوينر بلغتك والمنتج ديالك، بنفس النوع اللي طلبتي بلا زيادات.', false],
  ['page', '🧩', 'وكيل صفحة البيع', 'كيصاوب صفحة البيع ولا المتجر من أحسن السيتات اللي لقا وكيركب البيكسل.', false],
  ['ads', '🚀', 'وكيل الإعلانات', 'كيوجد الإعلان فحسابك، وما كيتشعلش حتى توافق نتا بالميزانية.', false],
  ['inbox', '💬', 'وكيل واتساب', 'كيجاوب الزبناء ويأكد الطلبيات.', false],
  ['advisor', '👑', 'المستشار', 'كيتحكم فالوكلاء كاملين وكيصيفط ليك تقرير كل نهار.', false],
];

function shell(req, title, body) { return layout(req, title, `<div class="studio">${body}</div>`); }
const field = (n, label, v, opt = {}) => `<label>${h(label)}${opt.hint ? ` <small class="muted">${h(opt.hint)}</small>` : ''}${opt.area
  ? `<textarea name="${n}" rows="${opt.rows || 3}" maxlength="${opt.max || 1500}" placeholder="${h(opt.ph || '')}">${h(v || '')}</textarea>`
  : `<input name="${n}" value="${h(v || '')}" maxlength="${opt.max || 300}" placeholder="${h(opt.ph || '')}"${opt.req ? ' required' : ''}${opt.dir ? ` dir="${opt.dir}"` : ''}>`}</label>`;

r.get('/studio', (req, res) => {
  const ps = RS.projectsOf(req.user.id);
  const runs = q.all("SELECT * FROM runs WHERE owner_id = ? AND kind IN ('research','script') ORDER BY id DESC LIMIT 8", req.user.id);
  res.send(shell(req, 'الوكالة ديال AI', `
  <div class="card st-hero"><h2>الفريق ديالك ديال الذكاء الاصطناعي</h2>
    <p class="muted">كل وكيل كيخدم بوحدو ونجربوه حتى يخدم مزيان، ومن بعد زر وحد كيخدمهم كاملين بالترتيب.</p>
    <div class="ag-grid">${AGENTS.map(([k, ic, n, d, ok]) => `<div class="ag ${ok ? 'on' : ''}"><span class="ag-ic">${ic}</span><b>${h(n)}</b><small>${h(d)}</small><em>${ok ? 'واجد' : 'كيتبنى'}</em></div>`).join('')}</div></div>
  <div class="card"><div class="card-h"><h3>المشاريع ديالك</h3><a class="btn sm" href="/m/studio/project/new">مشروع جديد</a></div>
    ${ps.length ? ps.map(p => `<div class="sub-card"><div class="card-h"><b>${h(p.name)}</b><small class="muted">${h(RS.WINGS[p.wing] || '')}${p.niche ? ' · ' + h(p.niche) : ''}</small></div>
      <div class="actions"><a class="btn sm" href="/m/studio/research?project=${p.id}">🔎 قلب على الوينرز</a><a class="btn ghost sm" href="/m/studio/project/${p.id}">تعديل الملف</a></div></div>`).join('')
      : '<p class="muted">عمر ملف المشروع مرة وحدة (السمية، المجال، الثمن، المدن، الواتساب)، والوكلاء كاملين كيخدمو منو.</p>'}</div>
  ${runs.length ? `<div class="card"><h3>آخر الخدمات</h3>${runs.map(x => `<div class="sub-card"><div class="card-h"><a href="/m/studio/run/${x.id}"><b>${h(x.title)}</b></a><small class="muted">${h({ done: 'سالات', failed: 'وقفات', running: 'خدامة', queued: 'فالطابور', waiting_input: 'كتسنى الجواب ديالك', cancelled: 'توقفات' }[x.status] || x.status)}</small></div></div>`).join('')}</div>` : ''}`));
});

function projectForm(req, p = {}) {
  return `<form method="post" class="card form">${csrfInput(req)}
    <h3>${p.id ? 'تعديل ملف المشروع' : 'ملف مشروع جديد'}</h3>
    <label>نوع المشروع<select name="wing">${Object.entries(RS.WINGS).map(([k, v]) => `<option value="${k}"${p.wing === k ? ' selected' : ''}>${h(v)}</option>`).join('')}</select></label>
    <div class="grid2">${field('name', 'سمية المشروع', p.name, { req: true, ph: 'مثلا: تعاونية الزعفران ديال تالوين' })}${field('niche', 'المجال', p.niche, { ph: 'مثلا: زعفران، زيت الزيتون، كلينيك ديال الأسنان' })}</div>
    ${field('description', 'شنو كتبيع ولا شنو كتقدم', p.description, { area: true, ph: 'المنتج ولا الخدمة، شنو كيميزك، لمن كتبيع' })}
    ${field('offer', 'العرض', p.offer, { area: true, rows: 2, ph: 'مثلا: علبة 2 غرام بـ 120 درهم، والتوصيل فابور فوق 2 علب' })}
    <div class="grid2">${field('price', 'الثمن', p.price)}${field('cities', 'المدن اللي كتوصل ليها', p.cities, { ph: 'كل المغرب' })}</div>
    <div class="grid2">${field('whatsapp', 'رقم الواتساب', p.whatsapp, { dir: 'ltr' })}${field('website', 'السيت ديالك (إلا كاين)', p.website, { dir: 'ltr' })}</div>
    <div class="grid2">${field('instagram', 'الإنستغرام (إلا كاين)', p.instagram, { dir: 'ltr' })}${field('colors', 'الألوان ديال الماركة', p.colors, { ph: 'مثلا: ذهبي وأبيض' })}</div>
    <div class="grid2">${field('tone', 'طريقة الهضرة مع الزبناء', p.tone, { ph: 'مثلا: قريبة وصادقة، بلا مبالغة' })}
      <label>اللغة ديال الإعلانات<select name="lang">${[['darija', 'الدارجة'], ['ar', 'العربية'], ['fr', 'الفرنسية'], ['en', 'الإنجليزية']].map(([k, v]) => `<option value="${k}"${(p.lang || 'darija') === k ? ' selected' : ''}>${v}</option>`).join('')}</select></label></div>
    ${field('keywords', 'كلمات البحث (اختياري)', p.keywords, { hint: 'إلا خليتيها خاوية، Claude كيختارها', ph: 'saffron coffee, saffron benefits' })}
    <button class="btn">حفظ الملف</button></form>`;
}
r.get('/studio/project/new', (req, res) => res.send(shell(req, 'مشروع جديد', projectForm(req))));
r.post('/studio/project/new', (req, res) => {
  try { RS.saveProject(req.user.id, req.body); redirectMsg(res, '/m/studio', 'الملف تحفظ. دابا تقدر تخدم الوكلاء.'); }
  catch (e) { redirectMsg(res, '/m/studio/project/new', e.message, true); }
});
r.get('/studio/project/:id', (req, res) => {
  const p = RS.projectOf(req.user.id, req.params.id);
  if (!p) return redirectMsg(res, '/m/studio', 'المشروع ما كاينش', true);
  res.send(shell(req, p.name, projectForm(req, p)));
});
r.post('/studio/project/:id', (req, res) => {
  try { RS.saveProject(req.user.id, req.body, req.params.id); redirectMsg(res, '/m/studio', 'الملف تحفظ.'); }
  catch (e) { redirectMsg(res, `/m/studio/project/${req.params.id}`, e.message, true); }
});

r.get('/studio/research', (req, res) => {
  const ps = RS.projectsOf(req.user.id);
  if (!ps.length) return redirectMsg(res, '/m/studio/project/new', 'عمر ملف المشروع الأول');
  const sel = Number(req.query.project) || ps[0].id;
  res.send(shell(req, 'وكيل البحث', `
  <form method="post" action="/m/studio/research" class="card form" data-once>${csrfInput(req)}${idem()}
    <h3>🔎 وكيل البحث</h3>
    <p class="muted">كيقلب فـ Meta Ad Library على الإعلانات اللي خدامة دابا ومكررة، وفـ TikTok على الفيديوهات اللي طلعات هاد الأيام، وكيختار 3 ديال السيتات ديال المنافسين.</p>
    <label>المشروع<select name="project_id">${ps.map(p => `<option value="${p.id}"${p.id === sel ? ' selected' : ''}>${h(p.name)}</option>`).join('')}</select></label>
    <div class="grid2"><label>السوق<select name="market">${Object.entries(RS.MARKETS).map(([k, v]) => `<option value="${k}"${k === 'US' ? ' selected' : ''}>${h(v)}</option>`).join('')}</select></label>
      <label>الفيديوهات ديال آخر<select name="days"><option value="3" selected>3 أيام</option><option value="7">7 أيام</option><option value="14">14 يوم</option></select></label></div>
    ${field('keywords', 'كلمات البحث (اختياري)', '', { hint: 'خليها خاوية باش Claude يختارها من الملف', ph: 'saffron coffee, saffron benefits' })}
    <div class="hint">هاد البحث كيكلف تقريبا <b>${RS.estimate()} دولار</b> من رصيد Apify ديالك (4 كلمات، 20 نتيجة لكل كلمة فـ Meta و TikTok). ما كيتخصم والو حتى تضغط.</div>
    <button class="btn">ابدا البحث</button></form>`));
});
r.post('/studio/research', async (req, res) => {
  try { const run = await RS.startResearch(req.user, req.body); res.redirect(303, `/m/studio/run/${run.id}`); }
  catch (e) { redirectMsg(res, `/m/studio/research?project=${Number(req.body.project_id) || ''}`, e.message, true); }
});

const fmt = n => (n == null ? '' : Number(n) >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : Number(n) >= 1e3 ? Math.round(n / 1e3) + 'K' : String(n));
function resultsHtml(run) {
  const it = RS.items(run.id);
  if (!it.length) return '';
  const vids = it.filter(x => x.kind === 'video'), ads = it.filter(x => x.kind === 'ad'), sites = it.filter(x => x.kind === 'site');
  const card = x => `<div class="rs-it"><a class="rs-th" href="${h(x.url)}" target="_blank" rel="noopener noreferrer">${x.thumb ? `<img src="${h(x.thumb)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : '<i>▶</i>'}</a>
    <span class="rs-tx"><b>${h((x.title || '').slice(0, 90))}</b><small>${x.views != null ? `${fmt(x.views)} مشاهدة · ` : ''}${x.dups ? `مكرر ${x.dups} مرات · ` : ''}${x.age_days != null ? `قبل ${x.age_days} يوم` : ''}</small>
    <span class="rs-act"><a href="${h(x.url)}" target="_blank" rel="noopener noreferrer">شوف</a><a href="/m/studio/script?project=${x.project_id}&item=${x.id}">🧠 اكتب سكريبت بحالو</a></span></span></div>`;
  return `<div class="card"><h3>🎬 الفيديوهات اللي طلعات (${vids.length})</h3><div class="rs-grid">${vids.map(card).join('') || '<p class="muted">والو.</p>'}</div></div>
  <div class="card"><h3>📣 الإعلانات اللي خدامة (${ads.length})</h3><div class="rs-grid">${ads.map(card).join('') || '<p class="muted">والو.</p>'}</div></div>
  <div class="card"><h3>🌐 السيتات ديال المنافسين (${sites.length})</h3>${sites.map(x => `<div class="sub-card"><a href="${h(x.url)}" target="_blank" rel="noopener noreferrer" dir="ltr">${h(x.site)}</a></div>`).join('') || '<p class="muted">والو.</p>'}</div>
  <p class="muted">هادشي مرجع للوكلاء الجايين (السكريبت، الفيديو، صفحة البيع). ما كنعاودوش ننشرو حتى حاجة ديال ناس آخرين.</p>`;
}
r.get('/studio/run/:id', (req, res) => {
  const run = E.get(Number(req.params.id) || 0);
  if (!run || run.owner_id !== req.user.id) return redirectMsg(res, '/m/studio', 'ما كايناش', true);
  res.send(shell(req, run.title, `${RV.panel(req, run)}${run.kind === 'script' ? scriptHtml(run) : resultsHtml(run)}<p><a class="btn ghost sm" href="/m/studio">رجوع للوكالة</a></p>`));
});


// ═════ وكيل السكريبت ═════
r.get('/studio/script', (req, res) => {
  const ps = RS.projectsOf(req.user.id);
  if (!ps.length) return redirectMsg(res, '/m/studio/project/new', 'عمر ملف المشروع الأول');
  const it = req.query.item ? q.get('SELECT ri.* FROM research_items ri JOIN runs r ON r.id = ri.run_id WHERE ri.id = ? AND r.owner_id = ?', Number(req.query.item), req.user.id) : null;
  const sel = Number(req.query.project) || (it && it.project_id) || ps[0].id;
  res.send(shell(req, 'وكيل السكريبت', `
  <form method="post" action="/m/studio/script" class="card form" data-once>${csrfInput(req)}${idem()}${it ? `<input type="hidden" name="item_id" value="${it.id}">` : ''}
    <h3>🧠 وكيل السكريبت</h3>
    ${it ? `<div class="sub-card"><small class="muted">الفيديو المرجعي</small><p>${h((it.title || '').slice(0, 220))}</p><a href="${h(it.url)}" target="_blank" rel="noopener noreferrer">شوف الفيديو</a></div>` : ''}
    <label>المشروع<select name="project_id">${ps.map(p => `<option value="${p.id}"${p.id === sel ? ' selected' : ''}>${h(p.name)}</option>`).join('')}</select></label>
    <fieldset class="seg"><legend>نوع الفيديو (كنكتب هادا بالضبط، بلا زيادات)</legend>
      ${Object.entries(SC.TYPES).map(([k, [n, d]], i) => `<label class="seg-o"><input type="radio" name="type" value="${k}"${i ? '' : ' required'}><b>${h(n)}</b><small>${h(d)}</small></label>`).join('')}</fieldset>
    <div class="grid2"><label>الطول<select name="seconds"><option value="15">15 ثانية</option><option value="30" selected>30 ثانية</option><option value="45">45 ثانية</option><option value="60">60 ثانية</option></select></label>
      <label>اللغة<select name="lang">${Object.entries(SC.LANG).map(([k, v]) => `<option value="${k}">${h(v)}</option>`).join('')}</select></label></div>
    ${field('notes', 'شنو كيقول الفيديو المرجعي (اختياري)', '', { area: true, rows: 4, ph: 'لصق هنا الكلام ديال الفيديو ولا اشرح الفكرة ديالو، مثلا: كيهضر على شعرة زعفران فالقهوة الصباح وشنو كتدير فالدماغ' })}
    <div class="hint">السكريبت كيكلف تقريبا 0.02 حتى 0.1 دولار من رصيد Claude API. ما كيتخصم والو حتى تضغط.</div>
    <button class="btn">اكتب السكريبت</button></form>`));
});
r.post('/studio/script', async (req, res) => {
  try { const run = await SC.startScript(req.user, req.body); res.redirect(303, `/m/studio/run/${run.id}`); }
  catch (e) { redirectMsg(res, `/m/studio/script?project=${Number(req.body.project_id) || ''}${req.body.item_id ? '&item=' + Number(req.body.item_id) : ''}`, e.message, true); }
});
function scriptHtml(run) {
  const s = SC.ofRun(run.id);
  if (!s) return '';
  const d = s.data;
  return `<div class="card sc"><h3>${h(d.title || 'السكريبت')}</h3>
    <small class="muted">${h((SC.TYPES[s.type] || [''])[0])} · ${s.seconds} ثانية</small>
    <h4>3 ديال البدايات (جربهم كاملين فالإعلانات)</h4><ol class="sc-hooks">${(d.hooks || []).map(x => `<li>${h(x)}</li>`).join('')}</ol>
    <h4>المشاهد</h4><div class="sc-scenes">${(d.scenes || []).map(x => `<div class="sc-s"><time dir="ltr">${h(x.t || '')}</time><div><b>${h(x.voice || '')}</b>${x.on_screen ? `<small>فوق الفيديو: ${h(x.on_screen)}</small>` : ''}<small class="muted" dir="ltr">${h(x.visual || '')}</small></div></div>`).join('')}</div>
    ${d.ending ? `<h4>الخاتمة</h4><p>${h(d.ending)}</p>` : ''}
    ${d.caption ? `<h4>النص ديال البوست</h4><p>${h(d.caption)} ${(d.hashtags || []).map(t => h('#' + String(t).replace(/^#/, ''))).join(' ')}</p>` : ''}
    ${(d.removed || []).length ? `<div class="hint"><b>حيدت هادشي باش ما يترفضش الإعلان:</b><ul>${d.removed.map(x => `<li>${h(x)}</li>`).join('')}</ul></div>` : ''}
    <p class="muted">راجع السكريبت قبل ما نصاوبو الصوت والفيديو.</p></div>`;
}

module.exports = r;
