'use strict';
// وكيل واتساب (لوحة الفريق) + الوكلاء الأذكياء للمسوّق (العرض الإضافي و Autopilot الإعلانات)
const express = require('express');
const { q, setting, setSetting, audit } = require('../db');
const { requireRole } = require('../auth');
const { h, layout, date, table, stat, csrfInput, redirectMsg, statusBadge, badge } = require('../ui');
const L = require('../logic');
const WA = require('../waagent');
const AP = require('../autopilot');

const MODES = { off: 'متوقف', review: 'مراجعة: الوكيل يكتب والفريق يوافق على كل رسالة', auto: 'تلقائي: يرسل وحده' };
const MSG_ST = { draft: ['مسودة تنتظر الموافقة', 'warn'], queued: ['في الطابور', 'info'], sent: ['أُرسلت', 'ok'], failed: ['فشلت', 'err'], skipped: ['أُلغيت', ''], not_connected: ['لم تُرسل: واتساب غير مربوط', 'warn'], received: ['من الزبون', 'info'] };
const KIND = { confirm: 'تأكيد', remind: 'تذكير', shipped: 'متابعة التوصيل', recovery: 'استرجاع طلب متروك', reply: 'رد', text: 'رسالة' };
const msgBadge = s => { const [l, t] = MSG_ST[s] || [s, '']; return `<span class="badge ${t}">${h(l)}</span>`; };

// ═════════ لوحة الفريق: /wa ═════════
const team = express.Router();
team.use(requireRole('agent', 'admin'));

function connBox(req) {
  const ready = L.whatsappReady(), md = WA.mode();
  return `<div class="card"><h3>حالة الوكيل</h3>
    <div class="stats">${stat('الوضع', h(MODES[md].split(':')[0]))}${stat('WhatsApp Business API', ready ? 'مربوط' : 'غير مربوط', ready ? '' : 'الرسائل تُحضَّر ولا تُرسل', ready ? 'brand' : '')}</div>
    ${!ready ? `<p class="muted">يمكنك تجربة كل شيء الآن: الوكيل يكتب الرسائل، والأفعال على الطلبية (التأكيد، الإلغاء، القطعة الثانية) تُنفَّذ عند الموافقة. الإرسال الحقيقي يبدأ عندما تربط الإدارة WhatsApp Business API.</p>` : ''}
    ${req.user.role === 'admin' ? '<a class="btn ghost sm" href="/admin/wa">إعدادات الوكيل</a>' : ''}</div>`;
}

team.get('/', (req, res) => {
  const f = req.query.f || 'all';
  const where = f === 'human' ? 't.needs_human = 1' : f === 'drafts' ? "EXISTS (SELECT 1 FROM wa_messages m WHERE m.thread_id = t.id AND m.status = 'draft')" : '1=1';
  const rows = q.all(`SELECT t.*, o.ref, o.customer_name, o.status ost, l.name lname,
      (SELECT COUNT(*) FROM wa_messages m WHERE m.thread_id = t.id AND m.status = 'draft') drafts,
      (SELECT body FROM wa_messages m WHERE m.thread_id = t.id ORDER BY id DESC LIMIT 1) last
    FROM wa_threads t LEFT JOIN orders o ON o.id = t.order_id LEFT JOIN wa_leads l ON l.id = t.lead_id
    WHERE ${where} ORDER BY t.needs_human DESC, drafts > 0 DESC, t.id DESC LIMIT 100`);
  const c = q.get(`SELECT COUNT(*) n, SUM(needs_human) hum, (SELECT COUNT(*) FROM wa_messages WHERE status = 'draft') dr,
      (SELECT COUNT(*) FROM wa_messages WHERE dir = 'out' AND status = 'sent' AND created_at >= date('now')) sent FROM wa_threads`);
  const tab = (k, l) => `<a class="btn ${f === k ? '' : 'ghost'} sm" href="/wa?f=${k}">${l}</a>`;
  res.send(layout(req, 'وكيل واتساب', `
  ${connBox(req)}
  <div class="stats">${stat('المحادثات', c.n || 0)}${stat('تحتاج شخصاً', c.hum || 0, '', c.hum ? 'brand' : '')}${stat('مسودات تنتظر', c.dr || 0)}${stat('أُرسلت اليوم', c.sent || 0)}</div>
  <div class="actions">${tab('all', 'الكل')}${tab('human', 'تحتاج شخصاً')}${tab('drafts', 'مسودات')}
    <form method="post" action="/wa/tick" class="inline">${csrfInput(req)}<button class="btn ghost sm">شغّل الوكيل الآن</button></form></div>
  <div class="card">${table(['المحادثة', 'الزبون', 'الطلبية', 'آخر رسالة', ''], rows.map(t => [
    `<a href="/wa/${t.id}">${t.order_id ? h(KIND[t.stage] || t.stage) : 'استرجاع'}</a>${t.needs_human ? ' <span class="badge err">يحتاج شخصاً</span>' : ''}${t.opted_out ? ' <span class="badge">طلب التوقف</span>' : ''}`,
    `${h(t.customer_name || t.lname || '—')}<br><small dir="ltr">${h(t.phone)}</small>`,
    t.ref ? `<span dir="ltr">${h(t.ref)}</span> ${statusBadge(t.ost)}` : '—',
    `<small>${h(String(t.last || '').slice(0, 90))}</small>`,
    t.drafts ? `<a class="btn sm" href="/wa/${t.id}">${t.drafts} للمراجعة</a>` : `<a class="btn ghost sm" href="/wa/${t.id}">فتح</a>`]), 'لا توجد محادثات بعد. عندما يكون الوكيل مفعّلاً، تظهر هنا رسالة تأكيد لكل طلبية جديدة.')}</div>`));
});

team.post('/tick', async (req, res) => {
  const r = await WA.tick();
  redirectMsg(res, '/wa', r.skipped ? 'الوكيل متوقف. فعّله من الإعدادات أولاً.' : `تأكيد: ${r.confirm} · تذكير: ${r.remind} · توصيل: ${r.shipped} · استرجاع: ${r.recovery} · أُرسلت: ${r.sent}`, !!r.skipped);
});

function threadOf(id) { return q.get('SELECT * FROM wa_threads WHERE id = ?', id); }

team.get('/:id', (req, res) => {
  const t = threadOf(req.params.id);
  if (!t) return res.status(404).end();
  const o = t.order_id && q.get('SELECT * FROM orders WHERE id = ?', t.order_id);
  const msgs = q.all('SELECT * FROM wa_messages WHERE thread_id = ? ORDER BY id', t.id);
  const bubble = m => `<div class="wa-msg ${m.dir}">
    <div class="wa-meta">${m.dir === 'in' ? 'الزبون' : h(KIND[m.kind] || 'رد')} · <small>${date(m.created_at)}</small> ${msgBadge(m.status)}${m.simulated ? ' <span class="badge">تجربة</span>' : ''}</div>
    ${m.status === 'draft' ? `<form method="post" action="/wa/msg/${m.id}/send" class="form">${csrfInput(req)}
        <textarea name="body" rows="4" maxlength="1500">${h(m.body)}</textarea>
        ${m.action ? `<p class="muted">عند الموافقة: ${h(actionLabel(JSON.parse(m.action)))}</p>` : ''}
        <div class="actions"><button class="btn sm">موافقة وإرسال</button><button class="btn ghost sm" formaction="/wa/msg/${m.id}/skip">إلغاء الرسالة</button></div></form>`
      : `<p>${h(m.body)}</p>${m.error ? `<small class="muted">${h(m.error)}</small>` : ''}${['failed', 'not_connected'].includes(m.status) ? `<form method="post" action="/wa/msg/${m.id}/send" class="inline">${csrfInput(req)}<input type="hidden" name="body" value="${h(m.body)}"><button class="btn ghost sm">إعادة المحاولة</button></form>` : ''}`}
  </div>`;
  res.send(layout(req, 'محادثة واتساب', `
  <div class="actions"><a class="btn ghost sm" href="/wa">الرجوع</a>${o ? `<a class="btn ghost sm" href="/agent/${o.id}">الطلبية <span dir="ltr">${h(o.ref)}</span></a> ${statusBadge(o.status)}` : ''}</div>
  <div class="card"><div class="wa-head"><strong>${h(o ? o.customer_name : 'زبون')}</strong> <span dir="ltr" class="muted">${h(t.phone)}</span> · اللغة: ${h({ darija: 'الدارجة', ar: 'العربية', fr: 'الفرنسية' }[t.lang] || t.lang)}
    ${t.needs_human ? `<form method="post" action="/wa/${t.id}/done" class="inline">${csrfInput(req)}<button class="btn ghost sm">تمت المعالجة</button></form>` : ''}</div>
    <div class="wa-chat">${msgs.map(bubble).join('') || '<div class="empty">لا توجد رسائل.</div>'}</div></div>
  ${t.opted_out ? '<div class="flash">طلب هذا الزبون ألا يتلقى رسائل، فلن يرسل له الوكيل أي شيء.</div>' : `
  <div class="card"><h3>رد من الفريق</h3><form method="post" action="/wa/${t.id}/reply" class="form">${csrfInput(req)}
    <textarea name="body" rows="3" maxlength="1500" required placeholder="اكتب الرد كما سيصل للزبون"></textarea>
    <div class="actions"><button class="btn">إرسال الرد</button></div></form></div>`}
  ${req.user.role === 'admin' ? `<div class="card"><h3>تجربة: رسالة كأنها من الزبون</h3><p class="muted">لا تُرسل أي شيء للزبون. تفيد لتجربة فهم الوكيل (مثلاً «نعم» أو «جوج» أو «فين وصلات»).</p>
    <form method="post" action="/wa/${t.id}/simulate" class="form">${csrfInput(req)}<div class="grid2"><input name="body" required maxlength="300" placeholder="نعم"><button class="btn ghost">جرّب</button></div></form></div>` : ''}`));
});

function actionLabel(a) {
  return { confirm: 'تأكيد الطلبية', cancel: 'إلغاء الطلبية', add_one: 'إضافة قطعة ثانية بالخصم', address: `تحديث العنوان: ${a.address || ''}` }[a.type] || a.type;
}

team.post('/msg/:id/send', async (req, res) => {
  const m = q.get('SELECT * FROM wa_messages WHERE id = ?', req.params.id);
  if (!m) return res.status(404).end();
  const body = String(req.body.body || '').trim().slice(0, 1500);
  if (body && body !== m.body) q.run('UPDATE wa_messages SET body = ? WHERE id = ?', body, m.id);
  const r = await WA.deliver(m.id, req.user.id);
  audit(req.user.id, 'wa_send', String(m.id));
  const msg = r.ok ? 'أُرسلت الرسالة' : r.status === 'not_configured' ? 'تمت الموافقة وطُبّق الفعل على الطلبية، لكن الرسالة لم تُرسل لأن WhatsApp Business API غير مربوط' : `لم تُرسل: ${r.error || r.status}`;
  redirectMsg(res, `/wa/${m.thread_id}`, msg, !r.ok && r.status !== 'not_configured');
});
team.post('/msg/:id/skip', (req, res) => {
  const m = q.get('SELECT * FROM wa_messages WHERE id = ?', req.params.id);
  if (!m) return res.status(404).end();
  q.run("UPDATE wa_messages SET status = 'skipped', error = 'ألغاها الفريق', by_user = ? WHERE id = ? AND status IN ('draft','queued','failed','not_connected')", req.user.id, m.id);
  redirectMsg(res, `/wa/${m.thread_id}`, 'أُلغيت الرسالة');
});
team.post('/:id/reply', async (req, res) => {
  const t = threadOf(req.params.id);
  const body = String(req.body.body || '').trim().slice(0, 1500);
  if (!t || !body) return redirectMsg(res, '/wa', 'الرسالة فارغة', true);
  const id = Number(q.run("INSERT INTO wa_messages(thread_id, dir, kind, body, status, by_user) VALUES (?,?,?,?,?,?)", t.id, 'out', 'reply', body, 'queued', req.user.id).lastInsertRowid);
  const r = await WA.deliver(id, req.user.id);
  q.run('UPDATE wa_threads SET needs_human = 0 WHERE id = ?', t.id);
  redirectMsg(res, `/wa/${t.id}`, r.ok ? 'أُرسل الرد' : r.status === 'not_configured' ? 'حُفظ الرد، لكنه لم يُرسل لأن WhatsApp Business API غير مربوط' : `لم يُرسل: ${r.error || r.status}`, !r.ok && r.status !== 'not_configured');
});
team.post('/:id/done', (req, res) => {
  q.run('UPDATE wa_threads SET needs_human = 0 WHERE id = ?', req.params.id);
  redirectMsg(res, `/wa/${req.params.id}`, 'تمت المعالجة');
});
team.post('/:id/simulate', requireRole('admin'), async (req, res) => {
  const t = threadOf(req.params.id);
  if (!t) return res.status(404).end();
  const r = await WA.incoming(t.phone, String(req.body.body || '').slice(0, 300), { simulated: true });
  redirectMsg(res, `/wa/${t.id}`, r.ok ? `فهم الوكيل: ${r.intent || 'حُفظت فقط (الوكيل متوقف)'}` : r.status, !r.ok);
});

// ═════════ إعدادات الوكيل: /admin/wa ═════════
const admin = express.Router();
admin.use(requireRole('admin'));
admin.get('/', (req, res) => {
  const s = k => h(setting(k) || '');
  const base = String(process.env.PUBLIC_URL || setting('public_url') || '').replace(/\/$/, '') || 'https://YOUR-DOMAIN';
  const envOk = k => process.env[k] ? '<span class="badge ok">موجود</span>' : '<span class="badge warn">غير موجود</span>';
  res.send(layout(req, 'إعدادات وكيل واتساب', `
  <div class="card"><h3>طريقة العمل</h3><form method="post" action="/admin/wa" class="form">${csrfInput(req)}
    ${Object.entries(MODES).map(([k, l]) => `<label class="check"><input type="radio" name="wa_agent_mode" value="${k}" ${WA.mode() === k ? 'checked' : ''}> ${h(l)}</label>`).join('')}
    <div class="grid2"><label>بداية ساعات الراحة (لا إرسال)<input type="number" name="wa_quiet_start" min="0" max="23" value="${s('wa_quiet_start')}"></label>
      <label>نهاية ساعات الراحة<input type="number" name="wa_quiet_end" min="0" max="23" value="${s('wa_quiet_end')}"></label></div>
    <label>أقصى عدد رسائل نرسلها لكل زبون<input type="number" name="wa_max_out" min="1" max="20" value="${s('wa_max_out')}"></label>
    <label class="check"><input type="checkbox" name="wa_lead_capture" value="1" ${setting('wa_lead_capture') === '1' ? 'checked' : ''}> استرجاع الطلبات المتروكة: خانة موافقة غير مُعلَّمة في نموذج صفحة الهبوط، ورسالة واحدة بعد 30 دقيقة لمن وافق فقط</label>
    <h4>أسماء النماذج المعتمدة من Meta</h4>
    <p class="muted">الرسائل التي نبدأ بها نحن (التأكيد، المتابعة، الاسترجاع) تحتاج نموذجاً معتمداً في WhatsApp Manager. الردود داخل 24 ساعة من آخر رسالة للزبون لا تحتاجه.</p>
    <div class="grid2"><label>نموذج التأكيد<input name="wa_tpl_confirm" dir="ltr" value="${s('wa_tpl_confirm')}" placeholder="order_confirm"></label>
      <label>نموذج المتابعة<input name="wa_tpl_followup" dir="ltr" value="${s('wa_tpl_followup')}" placeholder="order_shipped"></label>
      <label>نموذج الاسترجاع<input name="wa_tpl_recovery" dir="ltr" value="${s('wa_tpl_recovery')}" placeholder="cart_recovery"></label></div>
    <div class="actions"><button class="btn">حفظ</button><a class="btn ghost" href="/wa">المحادثات</a></div></form></div>
  <div class="card"><h3>ما يلزم ليعمل مباشرة</h3>
    ${table(['الخطوة', 'أين', 'الحالة'], [
      ['رقم واتساب للأعمال (Phone number ID) و Access Token', '<a href="/admin/settings">الإعدادات والربط</a>', L.whatsappReady() ? '<span class="badge ok">مربوط</span>' : '<span class="badge warn">غير مربوط</span>'],
      ['النماذج المعتمدة الثلاثة', 'WhatsApp Manager ثم الخانات أعلاه', setting('wa_tpl_confirm') ? '<span class="badge ok">مضافة</span>' : '<span class="badge warn">ناقصة</span>'],
      ['WHATSAPP_VERIFY_TOKEN', 'Render ← Environment (كلمة تختارها أنت)', envOk('WHATSAPP_VERIFY_TOKEN')],
      ['WHATSAPP_APP_SECRET (أو META_APP_SECRET)', 'Render ← Environment (من إعدادات تطبيق Meta)', process.env.WHATSAPP_APP_SECRET || process.env.META_APP_SECRET ? '<span class="badge ok">موجود</span>' : '<span class="badge warn">غير موجود</span>'],
      ['رابط Webhook في تطبيق Meta (حقل messages)', `<code dir="ltr">${h(base)}/webhooks/whatsapp</code>`, '—'],
    ])}</div>`));
});
admin.post('/', (req, res) => {
  const b = req.body;
  if (MODES[b.wa_agent_mode]) setSetting('wa_agent_mode', b.wa_agent_mode);
  for (const k of ['wa_quiet_start', 'wa_quiet_end']) if (b[k] !== undefined) setSetting(k, String(Math.min(23, Math.max(0, parseInt(b[k]) || 0))));
  if (b.wa_max_out !== undefined) setSetting('wa_max_out', String(Math.min(20, Math.max(1, parseInt(b.wa_max_out) || 6))));
  for (const k of ['wa_tpl_confirm', 'wa_tpl_followup', 'wa_tpl_recovery']) setSetting(k, String(b[k] || '').trim().replace(/[^\w.-]/g, '').slice(0, 60));
  setSetting('wa_lead_capture', b.wa_lead_capture === '1' ? '1' : '0');
  audit(req.user.id, 'wa_settings', b.wa_agent_mode || '');
  redirectMsg(res, '/admin/wa', 'حُفظت الإعدادات');
});

// ═════════ الوكلاء الأذكياء للمسوّق: /m/agents ═════════
const mk = express.Router();
mk.use(requireRole('marketer'));
const AKIND = { pause_ad: 'إيقاف إعلان', raise_budget: 'رفع الميزانية', new_copy: 'نصوص جديدة للإعلان', manual_pause: 'إيقاف يدوي (TikTok أو Snapchat)' };
const AST = { proposed: ['ينتظر موافقتك', 'warn'], done: ['نُفّذ', 'ok'], noted: ['سجّلته', 'ok'], rejected: ['رفضته', ''], failed: ['فشل', 'err'] };
mk.get('/', (req, res) => {
  const uid = req.user.id, c = AP.cfg(uid), R = AP.rules();
  const u = q.get('SELECT wa_upsell_pct FROM users WHERE id = ?', uid);
  const acts = q.all('SELECT a.*, c.name cname FROM autopilot_actions a LEFT JOIN ad_campaigns c ON c.id = a.campaign_id WHERE a.marketer_id = ? ORDER BY a.status = \'proposed\' DESC, a.id DESC LIMIT 40', uid);
  const wa = q.get("SELECT COUNT(*) n, SUM(o.status NOT IN ('new','no_answer','postponed','cancelled')) ok FROM wa_threads t LEFT JOIN orders o ON o.id = t.order_id WHERE t.marketer_id = ?", uid);
  const metaCamps = q.get("SELECT COUNT(*) c FROM ad_campaigns WHERE marketer_id = ? AND platform = 'meta' AND status = 'created'", uid).c;
  const val = a => a.kind === 'raise_budget' ? `${h(a.before_val)} ← <strong>${h(a.after_val)}</strong> يومياً` : a.kind === 'new_copy' && a.after_val ? (() => { try { const j = JSON.parse(a.after_val); return `<small>${h(j.headline)}<br>${h(String(j.primary_text).slice(0, 120))}</small>`; } catch { return ''; } })() : '';
  res.send(layout(req, 'الوكلاء الأذكياء', `
  <div class="card"><h3>وكيل واتساب لزبنائك</h3>
    <p class="muted">يرسل لكل طلبية جديدة من صفحاتك رسالة تأكيد بلغة الزبون، ويجيب على «أين طلبيتي»، ويتابع عند خروج الطلبية للتوصيل. الوضع الحالي في المنصة: <strong>${h(MODES[WA.mode()].split(':')[0])}</strong>${L.whatsappReady() ? '' : '، وواتساب غير مربوط بعد فلا تُرسل أي رسالة'}.</p>
    <div class="stats">${stat('محادثات طلبياتك', wa.n || 0)}${stat('تأكدت أو خرجت', wa.ok || 0)}</div>
    <form method="post" action="/m/agents/upsell" class="form">${csrfInput(req)}
      <label>خصم القطعة الثانية في رسالة التأكيد (%) · 0 = بدون عرض<input type="number" name="pct" min="0" max="50" step="1" value="${Number(u.wa_upsell_pct) || 0}"></label>
      <p class="muted">الخصم يُقتطع من ربحك أنت في القطعة الثانية. لا يُضاف إلا إذا كان المقاس واللون متوفرين.</p>
      <div class="actions"><button class="btn">حفظ</button></div></form></div>

  ${process.env.WINGS === 'all' ? `<div class="card"><h3>Autopilot الإعلانات</h3>
    <p class="muted">يقرأ نتائج حملاتك في Meta على فترات، ويقارنها بقواعد المنصة (CPC ≤ ${R.cpc_max || '—'}، CTR ≥ ${R.ctr_min || '—'}%، CPM ≤ ${R.cpm_max || '—'}، بعد ${R.min_imp} ظهور على الأقل) وبالحد الذي تضعه لتكلفة الطلبية. ثم يقترح: إيقاف إعلان خاسر أو متعب، رفع ميزانية الرابح، ونصوصاً جديدة. رفع الميزانية والنصوص لا يُنفَّذ إلا بموافقتك.</p>
    ${metaCamps ? '' : '<div class="flash">لا توجد بعد حملة Meta أنشأتها المنصة. لـ TikTok و Snapchat يعطي اقتراحات فقط من تقارير Claude.</div>'}
    <form method="post" action="/m/agents/autopilot" class="form">${csrfInput(req)}
      <label class="check"><input type="checkbox" name="enabled" value="1" ${c.enabled ? 'checked' : ''}> تشغيل Autopilot</label>
      <div class="grid2"><label>يراجع كل (دقيقة)<input type="number" name="every_min" min="30" max="1440" value="${c.every_min}"></label>
        <label>أقصى تكلفة للطلبية (بعملة حساب الإعلانات) · 0 = القواعد فقط<input type="number" name="max_cpa" min="0" step="0.1" value="${c.max_cpa}"></label>
        <label>نسبة رفع الميزانية للرابح (%)<input type="number" name="raise_pct" min="5" max="50" value="${c.raise_pct}"></label>
        <label>أقصى ميزانية يومية للمجموعة · 0 = بدون حد<input type="number" name="max_budget" min="0" step="1" value="${c.max_budget}"></label></div>
      <label class="check"><input type="checkbox" name="auto_pause" value="1" ${c.auto_pause ? 'checked' : ''}> أوقف الإعلانات الخاسرة وحدك دون انتظار موافقتي (الإيقاف فقط، أبداً ليس رفع الميزانية)</label>
      <div class="actions"><button class="btn">حفظ</button><button class="btn ghost" formaction="/m/agents/autopilot/run">راجع الآن</button>
        ${c.last_run ? `<span class="muted">آخر مراجعة: ${date(c.last_run)}${c.last_note ? ' · ' + h(c.last_note) : ''}</span>` : ''}</div></form></div>

  <div class="card"><h3>قرارات Autopilot</h3>${table(['القرار', 'على', 'السبب', 'التغيير', 'الحالة', ''], acts.map(a => [
    h(AKIND[a.kind] || a.kind), h(a.label || a.cname || '—'), `<small>${h(a.reason)}</small>${a.error ? `<br><small class="muted">${h(a.error)}</small>` : ''}`, val(a),
    `<span class="badge ${(AST[a.status] || [])[1] || ''}">${h((AST[a.status] || [a.status])[0])}</span>`,
    a.status === 'proposed' ? `<form method="post" action="/m/agents/action/${a.id}" class="inline">${csrfInput(req)}<button class="btn sm" name="do" value="yes"${a.kind === 'raise_budget' ? ` data-confirm="سترتفع الميزانية اليومية إلى ${h(a.after_val)}. موافق؟"` : ''}>${a.kind === 'manual_pause' ? 'أوقفته' : 'موافقة'}</button> <button class="btn ghost sm" name="do" value="no">رفض</button></form>` : '']), 'لا توجد قرارات بعد.')}</div>` : ''}`));
});
mk.post('/upsell', (req, res) => {
  const pct = Math.min(50, Math.max(0, Math.round(Number(req.body.pct) || 0)));
  q.run('UPDATE users SET wa_upsell_pct = ? WHERE id = ?', pct, req.user.id);
  redirectMsg(res, '/m/agents', pct ? `عرض القطعة الثانية: خصم ${pct}%` : 'أوقفت عرض القطعة الثانية');
});
function saveAp(req) {
  const b = req.body, n = (k, lo, hi, d) => Math.min(hi, Math.max(lo, Number(b[k]) || d));
  AP.cfg(req.user.id);
  q.run('UPDATE autopilot SET enabled = ?, every_min = ?, max_cpa = ?, raise_pct = ?, max_budget = ?, auto_pause = ? WHERE marketer_id = ?',
    b.enabled === '1' ? 1 : 0, n('every_min', 30, 1440, 60), Math.max(0, Number(b.max_cpa) || 0), n('raise_pct', 5, 50, 20), Math.max(0, Number(b.max_budget) || 0), b.auto_pause === '1' ? 1 : 0, req.user.id);
}
mk.post('/autopilot', (req, res) => { saveAp(req); audit(req.user.id, 'autopilot_settings', req.body.enabled === '1' ? 'on' : 'off'); redirectMsg(res, '/m/agents', 'حُفظت إعدادات Autopilot'); });
mk.post('/autopilot/run', async (req, res) => {
  saveAp(req);
  const c = AP.cfg(req.user.id);
  if (!c.enabled) return redirectMsg(res, '/m/agents', 'فعّل Autopilot أولاً', true);
  const r = await AP.runFor(req.user.id);
  redirectMsg(res, '/m/agents', r.note || 'تمت المراجعة');
});
mk.post('/action/:id', async (req, res) => {
  if (req.body.do === 'no') { AP.reject(Number(req.params.id), req.user.id); return redirectMsg(res, '/m/agents', 'رفضت القرار'); }
  const r = await AP.execute(Number(req.params.id), req.user.id);
  redirectMsg(res, '/m/agents', r.ok ? 'نُفّذ القرار' : `لم يُنفَّذ: ${r.error}`, !r.ok);
});

// ═════════ Webhook ديال Meta (بدون جلسة، الجسم خام للتحقق من التوقيع) ═════════
const hook = express.Router();
hook.get('/webhooks/whatsapp', (req, res) => {
  const tok = (process.env.WHATSAPP_VERIFY_TOKEN || '').trim();
  if (tok && req.query['hub.mode'] === 'subscribe' && req.query['hub.verify_token'] === tok) return res.type('text/plain').send(String(req.query['hub.challenge'] || ''));
  res.sendStatus(403);
});
hook.post('/webhooks/whatsapp', express.raw({ type: '*/*', limit: '1mb' }), async (req, res) => {
  const raw = Buffer.isBuffer(req.body) ? req.body : Buffer.from('');
  if (!WA.verifySignature(raw, req.get('x-hub-signature-256'))) return res.sendStatus(401);
  res.sendStatus(200);
  try { await WA.webhook(JSON.parse(raw.toString('utf8') || '{}')); } catch (e) { console.error('wa webhook', e); }
});

module.exports = { team, admin, mk, hook };
