'use strict';
// لوحة التقدم الحي: الخطوات + شنو كيدير الوكيل دابا + السؤال إلا كاين + عاود/وقف
const { h, csrfInput } = require('./ui');
const E = require('./engine');

const ICON = { done: '✓', skipped: '–', running: '', pending: '', waiting: '?', failed: '!', cancelled: '–' };
const ST = { done: 'سالات', skipped: 'ما محتاجينهاش', running: 'جاري…', pending: 'كتسنى دورها', waiting: 'كتسنى الجواب ديالك', failed: 'وقفات', cancelled: 'توقفات' };

function stepsHtml(v) {
  return v.steps.map(s => `<li class="rs ${s.status}" data-key="${h(s.key)}"><i>${ICON[s.status] || ''}</i><div><b>${h(s.label)}</b><small>${h(s.status === 'failed' && s.error ? s.error : (s.detail || ST[s.status] || ''))}</small></div></li>`).join('');
}
function askHtml(req, v) {
  if (!v.ask) return '';
  return `<form method="post" action="/runs/${v.id}/answer" class="rask">${csrfInput(req)}<p>${h(v.ask.question)}</p>
    <div class="actions">${(v.ask.options || []).map(([val, label], i) => `<button class="btn${i ? ' ghost' : ''}" name="value" value="${h(val)}">${h(label)}</button>`).join('')}</div></form>`;
}
function feedHtml(evs) {
  return evs.slice(-30).map(e => `<li class="ev ${h(e.kind)}"><time>${h(String(e.at).slice(11, 16))}</time><span>${h(e.text)}</span></li>`).join('');
}

function panel(req, run) {
  if (!run) return '';
  const v = E.view(run);
  const evs = E.events(run.id);
  const live = !['done', 'failed', 'cancelled'].includes(v.status);
  const pct = v.total ? Math.round(100 * v.done / v.total) : 0;
  return `<div class="card rpanel ${h(v.status)}" data-run="${v.id}" data-after="${evs.length ? evs[evs.length - 1].id : 0}">
    <div class="card-h"><h3><span class="rdot"></span>الوكيل خدام على: ${h(v.title || '')}</h3><small class="muted rcount">${v.done}/${v.total}</small></div>
    <div class="rbar"><i style="width:${pct}%"></i></div>
    <div class="rask-w">${askHtml(req, v)}</div>
    <div class="rgrid">
      <ol class="rsteps">${stepsHtml(v)}</ol>
      <div class="rfeedw"><small class="muted">شنو كيدير دابا</small><ul class="rfeed">${feedHtml(evs)}</ul></div>
    </div>
    <div class="ractions">
      ${v.status === 'failed' || v.status === 'cancelled' ? `<form method="post" action="/runs/${v.id}/retry" class="inline">${csrfInput(req)}<button class="btn">عاود من فين وقفات</button></form>` : ''}
      ${live ? `<form method="post" action="/runs/${v.id}/cancel" class="inline">${csrfInput(req)}<button class="btn ghost sm" data-confirm="غادي نوقفو هاد الخدمة. متأكد؟">وقف</button></form>` : ''}
    </div>
    ${v.status === 'failed' && v.error ? `<div class="hint bad">${h(v.error)}</div>` : ''}
  </div>`;
}

module.exports = { panel, stepsHtml, feedHtml, askHtml };
