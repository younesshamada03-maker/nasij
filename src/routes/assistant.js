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

const SUGGEST = ['أطلق موديلاً جديداً', 'ما هي أفضل الموديلات المجرّبة هذا الأسبوع؟', 'كيف هي طلبياتي في آخر 7 أيام؟', 'هل إعلاناتي داخل القواعد؟'];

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
  res.send(layout(req, 'Claude', `
  <div class="chat card">
    <div class="chat-h"><div><b>Claude داخل ${h(setting('platform_name'))}</b><small class="muted">يطلق الموديلات، يولّد الصور، يصاوب الصفحة ويتابع الإعلانات. لا يصرف ولا ينشر إلا بعد ضغطك على «تأكيد».</small></div>
      ${rows.length ? `<form method="post" action="/m/assistant/new">${csrfInput(req)}<button class="btn ghost sm">محادثة جديدة</button></form>` : ''}</div>
    <div class="chat-log">
      ${rows.length ? bubbles(rows) : `<div class="chat-empty"><b>مرحباً ${h(u.name)}</b><p>اكتب لـ Claude بالدارجة أو العربية أو الفرنسية، مثلاً:</p></div>`}
      ${pend.map(p => `<div class="msg confirm"><b>هل تؤكد هذه الخطوة؟</b><p>${h(p.summary)}</p>
        <form method="post" action="/m/assistant/confirm/${p.id}" class="inline">${csrfInput(req)}<button class="btn sm" name="op" value="yes">تأكيد</button><button class="btn ghost sm" name="op" value="no">إلغاء</button></form></div>`).join('')}
      ${busy ? '<div class="msg ai typing"><i></i><i></i><i></i></div>' : ''}
      ${u.chat_error ? `<div class="msg sys err">${h(u.chat_error)}</div>` : ''}
    </div>
    ${!rows.length && on ? `<div class="chips-row">${SUGGEST.map(s => `<form method="post" action="/m/assistant">${csrfInput(req)}<input type="hidden" name="text" value="${h(s)}"><button class="chip-btn">${h(s)}</button></form>`).join('')}</div>` : ''}
    ${on ? `<form method="post" action="/m/assistant" class="chat-in">${csrfInput(req)}
      <textarea name="text" rows="1" maxlength="4000" required placeholder="اكتب لـ Claude…" ${busy ? 'disabled' : ''}></textarea>
      <button class="btn" ${busy ? 'disabled' : ''}>إرسال</button></form>
      ${price ? `<small class="muted">كل رسالة تُخصم من رصيدك: ${price} ${h(setting('currency'))}.</small>` : ''}`
    : '<div class="hint">Claude داخل المنصة غير مفعّل بعد. تضيفه الإدارة بمفتاح Anthropic في إعدادات الخادم.</div>'}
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
