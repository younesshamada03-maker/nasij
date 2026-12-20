'use strict';
// صفحة المسوّق: ربط Claude ديالو بـ Tajer AI BKlika (موصل MCP + المهارة) + ملخص واتساب كل ساعة
const express = require('express');
const path = require('node:path');
const fs = require('node:fs');
const { q, audit } = require('../db');
const { requireRole } = require('../auth');
const { h, layout, date, table, csrfInput, redirectMsg, badge } = require('../ui');
const L = require('../logic');
const S = require('../storage');
const M = require('../mcp-marketer');
const { streamZip } = require('../zip');

const r = express.Router();
r.use(requireRole('marketer'));

function listSkillFiles() {
  const out = [];
  const walk = dir => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const fp = path.join(dir, e.name);
      if (e.isDirectory()) walk(fp);
      else if (e.isFile()) out.push({ path: fp, name: 'nasij-khedma/' + path.relative(M.SKILL_DIR, fp).split(path.sep).join('/') });
    }
  };
  if (fs.existsSync(M.SKILL_DIR)) walk(M.SKILL_DIR);
  return out;
}

function page(req, newUrl) {
  const base = S.publicBase(req);
  const u = q.get('SELECT phone, wa_hourly, wa_last_digest FROM users WHERE id = ?', req.user.id);
  const tokens = q.all('SELECT * FROM mcp_tokens WHERE user_id = ? AND revoked_at IS NULL ORDER BY id DESC', req.user.id);
  const waOk = L.whatsappReady();
  return layout(req, 'Claude ديالك', `
  <div class="card">
    <h3>اربط Claude ديالك بـ Tajer AI BKlika</h3>
    <p>عندما تربط حسابك في Claude بـ Tajer AI BKlika، يستطيع Claude أن يختار معك الموديلات، يجهّز الصور والفيديوهات، يبني صفحة الهبوط، يضيف البيكسل، يتابع الإعلانات، ويرسل لك ملخصاً كل ساعة. لا ينشر ولا يصرف ولا يطلق إعلاناً إلا بعد موافقتك في المحادثة.</p>
    <ol class="steps">
      <li>اضغط «إنشاء رابط جديد» تحت، وانسخ الرابط الذي يظهر (يظهر مرة واحدة فقط).</li>
      <li>في Claude: الإعدادات ← Connectors ← Add custom connector، الصق الرابط وسمّه «Tajer AI BKlika».</li>
      <li>حمّل ملف المهارة وأضفه في Claude: الإعدادات ← Capabilities ← Skills ← Upload skill.</li>
      <li>اربط في Claude نفسه حساباتك: Apify (للبحث عن الترندات)، Higgsfield (للصور والفيديو)، Meta أو TikTok للإعلانات.</li>
      <li>افتح محادثة جديدة واكتب: <b>دير خدمتك</b></li>
    </ol>
    ${newUrl ? `<div class="flash ok"><b>الرابط الجديد (انسخه الآن، لن يظهر مرة أخرى):</b>
      <div class="copyrow"><input readonly dir="ltr" value="${h(newUrl)}"><button type="button" class="btn sm" data-copy="${h(newUrl)}">نسخ</button></div>
      <small>هذا الرابط يعطي Claude صلاحية العمل على حسابك. لا تشاركه مع أحد. يمكنك إيقافه في أي وقت.</small></div>` : ''}
    <div class="actions">
      <form method="post" action="/m/claude/token" class="inline">${csrfInput(req)}<input name="label" maxlength="40" placeholder="اسم الرابط (مثلاً: Claude ديالي)"><button class="btn">إنشاء رابط جديد</button></form>
      <a class="btn ghost" href="/m/claude/skill.zip">تحميل المهارة (nasij-khedma.zip)</a>
    </div>
    <p class="muted">إذا كان Claude Code عندك، يمكن إضافة المهارة كـ plugin من مستودع GitHub الخاص بالمنصة.</p>
  </div>

  <div class="card"><h3>الروابط المفعّلة</h3>
    ${tokens.length ? table(['الاسم', 'ينتهي بـ', 'آخر استعمال', 'أُنشئ', ''], tokens.map(t => [h(t.label || '—'), `<code dir="ltr">…${h(t.hint)}</code>`, t.last_used_at ? date(t.last_used_at) : '—', date(t.created_at),
      `<form method="post" action="/m/claude/token/${t.id}/revoke" class="inline">${csrfInput(req)}<button class="btn ghost sm" data-confirm="سيتوقف Claude عن الوصول بهذا الرابط. متأكد؟">إيقاف</button></form>`]))
      : '<div class="empty">لا يوجد رابط مفعّل بعد.</div>'}
  </div>

  <div class="card"><h3>ملخص على واتساب كل ساعة</h3>
    ${waOk ? '' : `<div class="flash err">إرسال واتساب غير مفعّل في المنصة بعد. يمكنك حفظ رقمك الآن، والإرسال يبدأ عندما تفعّله الإدارة.</div>`}
    <form method="post" action="/m/claude/wa" class="form">${csrfInput(req)}
      <div class="grid2"><label>رقم واتساب<input name="phone" inputmode="tel" dir="ltr" maxlength="20" placeholder="06XXXXXXXX" value="${h(u.phone || '')}"></label>
      <label class="check"><input type="checkbox" name="wa_hourly" value="1" ${u.wa_hourly ? 'checked' : ''}> أرسل لي ملخصاً كل ساعة (الطلبيات، التأكيد، التسليم، آخر تقييم للإعلانات)</label></div>
      <div class="actions"><button class="btn">حفظ</button>${u.wa_last_digest ? `<span class="muted">آخر ملخص: ${date(u.wa_last_digest)}</span>` : ''}</div>
    </form>
    <details><summary>شكل الملخص الآن</summary><pre class="pre">${h(L.hourlyDigestText(req.user.id))}</pre></details>
  </div>`);
}

r.get('/claude', (req, res) => res.send(page(req)));

r.post('/claude/token', (req, res) => {
  const active = q.get('SELECT COUNT(*) c FROM mcp_tokens WHERE user_id = ? AND revoked_at IS NULL', req.user.id).c;
  if (active >= 5) return redirectMsg(res, '/m/claude', 'عندك 5 روابط مفعّلة. أوقف واحداً أولاً.', true);
  const token = M.createToken(req.user.id, String(req.body.label || '').trim().slice(0, 40));
  audit(req.user.id, 'mcp_token_create', '');
  res.set('Cache-Control', 'no-store');
  res.send(page(req, `${S.publicBase(req)}/mcp/m/${token}`));
});

r.post('/claude/token/:id/revoke', (req, res) => {
  const rr = q.run("UPDATE mcp_tokens SET revoked_at = datetime('now') WHERE id = ? AND user_id = ? AND revoked_at IS NULL", req.params.id, req.user.id);
  if (rr.changes) audit(req.user.id, 'mcp_token_revoke', String(req.params.id));
  redirectMsg(res, '/m/claude', rr.changes ? 'تم إيقاف الرابط' : 'الرابط غير موجود', !rr.changes);
});

r.post('/claude/wa', (req, res) => {
  const raw = String(req.body.phone || '').trim();
  const on = req.body.wa_hourly === '1';
  if (raw && !L.waNumber(raw)) return redirectMsg(res, '/m/claude', 'رقم الهاتف غير صحيح', true);
  if (on && !raw) return redirectMsg(res, '/m/claude', 'أدخل رقم واتساب أولاً', true);
  q.run('UPDATE users SET phone = ?, wa_hourly = ? WHERE id = ?', raw || null, on ? 1 : 0, req.user.id);
  redirectMsg(res, '/m/claude', on ? 'تم الحفظ. الملخص يصل كل ساعة عندما يكون واتساب مفعّلاً في المنصة.' : 'تم الحفظ');
});

r.get('/claude/skill.zip', async (req, res) => {
  const files = listSkillFiles();
  if (!files.length) return res.status(404).send('المهارة غير موجودة');
  res.setHeader('Content-Type', 'application/zip');
  res.setHeader('Content-Disposition', 'attachment; filename="nasij-khedma.zip"');
  await streamZip(res, files);
});

module.exports = r;
