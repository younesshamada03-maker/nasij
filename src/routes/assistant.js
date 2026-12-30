'use strict';
// صفحة الشات مع Claude داخل Tajer AI BKlika
const express = require('express');
const { q, setting } = require('../db');
const { requireRole } = require('../auth');
const { h, layout, csrfInput, redirectMsg } = require('../ui');
const AI = require('../ai');
const S = require('../storage');
const A = require('../assistant');

const r = express.Router();
r.use(requireRole('marketer'));

const SUGGEST = ['طلق ليا موديل جديد', 'شنو أحسن الموديلات المجربين هاد السيمانة؟', 'كيف داير الطلبيات ديالي فآخر 7 أيام؟', 'واش الإعلانات ديالي داخل القواعد؟'];

// نص Claude: نهرّب كل شيء، ثم نسمح فقط بالخط العريض والروابط الداخلية أو https
function fmt(t) {
  let s = h(t);
  s = s.replace(/\*\*([^*\n]{1,200})\*\*/g, '<b>$1</b>');
  s = s.replace(/(^|[\s(])((?:https:\/\/|\/m\/|\/p\/)[^\s<)]{1,300})/g, (m, pre, u) => `${pre}<a href="${u}" target="_blank" rel="noopener" dir="ltr">${u.length > 60 ? u.slice(0, 57) + '…' : u}</a>`);
  return s.replace(/\n/g, '<br>');
}

function bubbles(rows) {
  const out = [];
  for (const row of rows) {
    const content = JSON.parse(row.content_json);
    if (row.role === 'user') {
      for (const b of content) {
        if (b.type !== 'text') continue;
        if (b.text.startsWith('[ضغط المسوّق')) out.push(`<div class="msg sys">${b.text.includes('«تأكيد»') ? '✓ أكّدت' : '✕ ألغيت'}: ${h(b.text.replace(/^\[ضغط المسوّق «[^»]+» على: /, '').replace(/\].*$/s, ''))}</div>`);
        else out.push(`<div class="msg me">${fmt(b.text)}</div>`);
      }
    } else {
      const tools = content.filter(b => b.type === 'tool_use').map(b => A.LABEL[b.name] || 'عمل');
      const text = content.filter(b => b.type === 'text' && b.text.trim()).map(b => fmt(b.text)).join('<br><br>');
      if (tools.length) out.push(`<div class="msg tool">${[...new Set(tools)].map(t => `<span>⚙ ${h(t)}</span>`).join('')}</div>`);
      if (text) out.push(`<div class="msg ai">${text}</div>`);
    }
  }
  return out.join('');
}

r.get('/assistant', (req, res) => {
  const u = q.get('SELECT * FROM users WHERE id = ?', req.user.id);
  const conv = u.chat_conv || 1;
  const rows = q.all('SELECT role, content_json FROM chat_messages WHERE marketer_id = ? AND conv = ? ORDER BY id', u.id, conv);
  const pend = q.all("SELECT * FROM chat_pending WHERE marketer_id = ? AND conv = ? AND status = 'pending' ORDER BY id", u.id, conv);
  const busy = A.isBusy(u);
  const on = AI.textEnabled() && setting('ai_chat_enabled') !== '0';
  const price = AI.priceFor('chat');
  const first = String(u.name || '').trim().split(/\s+/)[0] || '';
  // الكانفا (PC): آخر صفحة بيع ديال البائع، بحال الديمو
  const lp = q.get('SELECT id, slug FROM landing_pages WHERE marketer_id = ? ORDER BY id DESC LIMIT 1', u.id);
  const ic = n => require('../ui').icon(n, 'sm');
  const welcome = `<div class="msg ai">مرحبا ${h(first)} 👋 أنا الـ <bdi>agent AI</bdi> ديالك، واجد ليك من نهار حليتي الحساب.<br><br>نقدر نطلق ليك موديل (التصاور، صفحة البيع، الفيديو)، نشوف الطلبيات والأرباح ديالك، ونراقب الإعلانات بالقواعد. ما كنصرف حتى درهم وما كنطلق حتى حاجة حتى توافق نتا.</div>`;
  res.send(layout(req, 'الـ agent AI', `
  <div class="agentv${lp ? '' : ' nocv'}">
  <div class="chat card">
    <div class="chat-h"><div class="ag-h"><span class="orb${busy ? ' live' : ''}">${ic('spark')}</span><div><b>الـ <bdi>agent AI</bdi> ديالك</b>${on ? '<small class="ag-on">متصل · خدام ليك</small>' : '<small class="ag-off">مازال ما مربوط</small>'}</div></div>
      ${rows.length ? `<form method="post" action="/m/assistant/new">${csrfInput(req)}<button class="btn ghost sm">محادثة جديدة</button></form>` : ''}</div>
    <div class="chat-log">
      ${welcome}
      ${rows.length ? bubbles(rows) : ''}
      ${pend.map(p => `<div class="msg confirm"><b>واش نكمل هاد الخطوة؟</b><p>${h(p.summary)}</p>
        <form method="post" action="/m/assistant/confirm/${p.id}" class="inline">${csrfInput(req)}<button class="btn sm" name="op" value="yes">تأكيد</button><button class="btn ghost sm" name="op" value="no">إلغاء</button></form></div>`).join('')}
      ${busy ? '<div class="msg ai typing"><i></i><i></i><i></i></div>' : ''}
      ${u.chat_error ? `<div class="msg sys err">${h(u.chat_error)}</div>` : ''}
    </div>
    ${!rows.length && on ? `<div class="chips-row">${SUGGEST.map(s => `<form method="post" action="/m/assistant">${csrfInput(req)}<input type="hidden" name="text" value="${h(s)}"><button class="chip-btn">${h(s)}</button></form>`).join('')}</div>` : ''}
    ${on ? `<form method="post" action="/m/assistant" class="chat-in">${csrfInput(req)}
      <textarea name="text" rows="1" maxlength="4000" required placeholder="كتب الطلب ديالك للوكيل…" ${busy ? 'disabled' : ''}></textarea>
      <button class="btn ai" ${busy ? 'disabled' : ''} aria-label="صيفط">${ic('spark')} صيفط</button></form>
      ${price ? `<small class="muted ag-price">كل رسالة كتنقص من الرصيد ديالك: ${price} ${h(setting('currency'))}.</small>` : ''}`
    : '<div class="dkoff ag-offmsg">الوكيل واجد للحساب ديالك، ولكن الشات مازال ما مربوط فالمنصة. ملي يتربط، كتكتب ليه هنا وهو يخدم.</div>'}
  </div>
  ${lp ? `<div class="canvas"><div class="cbar"><i></i><i></i><i></i><span class="url">${h(lp.slug ? lp.slug : 'lp-' + lp.id)}</span><a class="btn ghost sm" href="/m/lp/${lp.id}">فتح</a></div><iframe src="/m/lp/${lp.id}/preview" loading="lazy" title="صفحة البيع"></iframe></div>` : ''}
  </div>`, { head: busy ? '<meta http-equiv="refresh" content="3">' : '' }));
});

r.post('/assistant', (req, res) => {
  const u = q.get('SELECT * FROM users WHERE id = ?', req.user.id);
  try { A.send(u, req.body.text, S.publicBase(req)); res.redirect('/m/assistant'); }
  catch (e) { redirectMsg(res, '/m/assistant', e.message, true); }
});
r.post('/assistant/confirm/:id', async (req, res) => {
  const u = q.get('SELECT * FROM users WHERE id = ?', req.user.id);
  try { await A.decide(u, Number(req.params.id), req.body.op === 'yes', S.publicBase(req)); res.redirect('/m/assistant'); }
  catch (e) { redirectMsg(res, '/m/assistant', e.message, true); }
});
r.post('/assistant/new', (req, res) => {
  A.newConv(q.get('SELECT * FROM users WHERE id = ?', req.user.id));
  res.redirect('/m/assistant');
});

module.exports = r;
