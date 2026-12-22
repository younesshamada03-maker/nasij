'use strict';
// شاشة الانتظار ديال الإطلاق: 4 خطوات، الخطوة الحالية كبيرة ومتحركة، التصاور كيبانو وحدة بوحدة،
// الصفحة كتبنى فإطار تلفون، الفيديو، ومن بعد الرابط والنسخ والتحميل. كتقرا live.json كل 2 ثواني.
const { q } = require('./db');
const { h, csrfInput } = require('./ui');
const E = require('./engine');
const LN = require('./launch');

const STEPS = [
  ['images', 'الصور', 'كنصاوبو تصاور جداد ديال الموديل'],
  ['copy', 'صفحة البيع', 'كنكتبو النص وكنبنيو الصفحة'],
  ['videos', 'فيديو الإعلان', 'كنحركو التصويرة لفيديو عمودي'],
  ['publish', 'النشر والبيكسل', 'كننشرو الصفحة وكنربطو البيكسل'],
];
const WAIT = { pending: 'كتسنى دورها', running: 'خدامين عليها', waiting: 'كتسنى الجواب ديالك', done: 'سالات', skipped: 'ما محتاجينهاش', failed: 'وقفات', cancelled: 'توقفات' };

function liveData(req, ln) {
  const S = t => require('./ui').sellerSafe(req, t);
  const run = ln.engine_run_id && E.get(ln.engine_run_id);
  const v = run ? E.view(run) : { status: 'done', steps: [], ask: null, error: null };
  const s = LN.summary(ln, req);
  const lp = ln.lp_id && q.get('SELECT id, status, content_json, updated_at FROM landing_pages WHERE id = ?', ln.lp_id);
  const byKey = Object.fromEntries(v.steps.map(x => [x.key, x]));
  const steps = STEPS.map(([k, label]) => {
    const st = byKey[k] || { status: run ? 'pending' : 'done' };
    return { key: k, label, status: st.status, detail: S(st.detail || ''), error: st.status === 'failed' ? S(st.error || '') : '' };
  });
  const cur = steps.find(x => ['running', 'waiting', 'failed'].includes(x.status)) || steps.find(x => x.status === 'pending') || null;
  const evs = run ? E.events(run.id).slice(-14) : [];
  const vt = LN.VIDEO_TYPES[ln.video_type] || LN.VIDEO_TYPES.sales;
  return {
    id: ln.id, run: run ? run.id : null, status: v.status, launch_status: ln.status,
    current: cur ? cur.key : null, steps,
    photos_total: s.media_source === 'library' ? s.media.filter(m => m.kind === 'image').length : ln.photos, images: s.media.filter(m => m.kind === 'image').map(m => m.src), lib: s.media_source === 'library',
    videos_total: ln.videos, video: (s.media.find(m => m.kind === 'video') || {}).src || null, video_type: vt.label,
    lp: lp ? { id: lp.id, status: lp.status, url: s.lp.url, preview: `/m/lp/${lp.id}/preview`, ready: !!(byKey.copy && ['done', 'skipped'].includes(byKey.copy.status)) || !run, v: lp.updated_at } : null,
    caption: ln.ad_caption || '', headline: ln.ad_headline || '',
    pixels: q.all('SELECT DISTINCT platform FROM pixels WHERE marketer_id = ? AND active = 1', ln.marketer_id).map(x => x.platform),
    feed: evs.slice().reverse().map(e => ({ at: String(e.at).slice(11, 16), text: S(e.text), kind: e.kind })),
    error: S(v.error || ln.note || ''), ask: v.ask,
  };
}

const frame = (src, i) => `<div class="lv-fr${src ? ' in' : ''}" style="--d:${i}">${src ? `<img src="${h(src)}" alt="">` : '<span class="lv-shim"></span><em>' + (i < 3 ? 'إعلان ' + (i + 1) : 'الصفحة ' + (i - 2)) + '</em>'}</div>`;

function panel(req, ln) {
  const d = liveData(req, ln);
  const st = k => d.steps.find(x => x.key === k);
  const cls = k => { const x = st(k); return `${x.status}${d.current === k ? ' now' : ''}`; };
  const nStep = d.current ? STEPS.findIndex(x => x[0] === d.current) : -1;
  const curT = nStep >= 0 ? STEPS[nStep] : null;
  const link = d.lp ? d.lp.url : '';
  return `<div class="lv" data-live="/m/launches/${d.id}/live.json" data-status="${h(d.status)}">
  <ol class="lv-bar">${STEPS.map(([k, label], i) => `<li class="${cls(k)}" data-k="${k}"><i>${i + 1}</i><span>${h(label)}</span></li>`).join('')}</ol>
  <div class="lv-now${d.status === 'done' ? ' fin' : ''}" data-now><span class="lv-pulse"></span><div><b data-now-t>${h(d.status === 'done' ? 'الإطلاق واجد' : curT ? curT[1] : '')}</b><small data-now-d>${h(d.status === 'done' ? 'الصفحة والفيديو والنص واجدين تحت.' : curT ? curT[2] : '')}</small></div></div>
  <div class="lv-ask" data-ask>${d.ask ? askHtml(req, d) : ''}</div>
  <div class="lv-err" data-err ${d.status === 'failed' ? '' : 'hidden'}><p data-err-t>${h(d.error)}</p>
    ${d.run ? `<form method="post" action="/runs/${d.run}/retry">${csrfInput(req)}<button class="btn" data-ai>عاود هاد الخطوة</button></form>` : ''}</div>
  <div class="lv-stage">
    <section class="lv-card ${cls('images')}" data-card="images"><header><i>1</i><h3>الصور</h3><small data-det>${h(st('images').detail || WAIT[st('images').status])}</small></header>
      <div class="lv-frames" data-frames>${Array.from({ length: Math.max(d.photos_total, d.images.length) }, (_, i) => frame(d.images[i], i)).join('')}</div></section>
    <section class="lv-card ${cls('copy')}" data-card="copy"><header><i>2</i><h3>صفحة البيع</h3><small data-det>${h(st('copy').detail || WAIT[st('copy').status])}</small></header>
      <div class="lv-phone"><div class="lv-notch"></div><div class="lv-scr">
        <div class="lv-sk" ${d.lp && d.lp.ready ? 'hidden' : ''}><i class="a"></i><i class="b"></i><i class="c"></i><i class="c s"></i><i class="d"></i><i class="e"></i></div>
        ${d.lp && d.lp.ready ? `<iframe src="${h(d.lp.preview)}" title="صفحة البيع" loading="lazy" data-v="${h(d.lp.v)}"></iframe>` : `<iframe hidden title="صفحة البيع" data-src="${d.lp ? h(d.lp.preview) : ''}"></iframe>`}
      </div></div></section>
    <section class="lv-card ${cls('videos')}" data-card="videos"><header><i>3</i><h3>فيديو الإعلان</h3><small data-det>${h(d.videos_total ? (st('videos').detail || WAIT[st('videos').status]) : 'بلا فيديو')}</small></header>
      <div class="lv-vid${d.video ? ' in' : ''}" data-vid>${d.video ? `<video src="${h(d.video)}#t=0.1" controls muted playsinline loop preload="metadata"></video>` : '<span class="lv-shim"></span><em>9:16</em>'}</div>
      <small class="muted">${h(d.video_type)}</small></section>
    <section class="lv-card ${cls('publish')}" data-card="publish"><header><i>4</i><h3>النشر والبيكسل</h3><small data-det>${h(st('publish').detail || WAIT[st('publish').status])}</small></header>
      <div class="lv-pub" data-pub ${d.status === 'done' ? '' : 'hidden'}>
        ${d.lp && d.lp.status !== 'published' ? `<div class="hint">${h(d.error || 'الصفحة واجدة ولكن ما زال ما تنشراتش.')}</div>
          <div class="actions"><form method="post" action="/m/launches/${d.id}/publish" class="inline">${csrfInput(req)}<button class="btn">نشر الصفحة</button></form><a class="btn ghost" href="/m/lp/${d.lp.id}">بدّل النص والثمن</a></div>` : ''}
        ${link && d.lp.status === 'published' ? `<div class="copyrow lnk"><input readonly value="${h(link)}" dir="ltr"><button type="button" class="btn sm" data-copy="${h(link)}">نسخ</button><a class="btn ghost sm" href="${h(link)}" target="_blank" rel="noopener">فتح</a></div>` : ''}
        <div class="actions" data-dl>${d.video ? `<a class="btn ghost" href="${h(d.video)}" download>حمّل الفيديو</a>` : ''}</div>
        <label class="lv-cap">نص الإعلان<textarea readonly rows="4" data-cap>${h(d.caption)}</textarea></label>
        <button type="button" class="btn ghost sm" data-copy-from="[data-cap]">نسخ النص</button>
        <p class="muted" data-px>${d.pixels.length ? `البيكسل خدام فالصفحة: ${h(d.pixels.join('، '))}` : 'ما زال ما زدتيش البيكسل. زيدو من <a href="/m/setup">الحساب</a> قبل ما تطلق الإعلان.'}</p>
      </div></section>
  </div>
  ${d.lp && d.status === 'done' ? require('./routes/growth').aiRewriteBox(req, { id: d.lp.id }, `/m/launches/${d.id}`) : ''}
  <div class="lv-feedw"><small class="muted">شنو كيوقع دابا</small><ul class="lv-feed" data-feed>${d.feed.map(e => `<li><time>${h(e.at)}</time><span>${h(e.text)}</span></li>`).join('')}</ul>
    <small class="muted">تقدر تسد التلفون. الخدمة كتكمل بوحدها، وملي ترجع تلقاها هنا.</small></div>
</div>`;
}

function askHtml(req, d) {
  return `<form method="post" action="/runs/${d.run}/answer" class="rask">${csrfInput(req)}<p>${h(d.ask.question)}</p>
    <div class="actions">${(d.ask.options || []).map(([val, label], i) => `<button class="btn${i ? ' ghost' : ''}" name="value" value="${h(val)}">${h(label)}</button>`).join('')}</div></form>`;
}

module.exports = { liveData, panel, STEPS, WAIT };
