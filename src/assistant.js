'use strict';
// Claude داخل Tajer AI BKlika: شات لكل مسوّق، بنفس أدوات موصل Claude الخارجي.
// الخطوات التي تصرف أو تنشر لا تُنفَّذ من الشات مباشرة: تظهر للمسوّق كزر تأكيد، وتُنفَّذ فقط بعد ضغطه.
const { q, setting, audit } = require('./db');
const AI = require('./ai');
const S = require('./storage');

const MAX_STEPS = 15;
const BUSY_MS = 4 * 60e3;
const SKIP = new Set(['get_playbook']);

// أسماء الأدوات كما تظهر للمسوّق في الشات
const LABEL = {
  whoami: 'قراءة حسابك', get_ad_rules: 'قراءة قواعد الإعلانات', list_models: 'البحث في الموديلات', get_model: 'قراءة تفاصيل الموديل',
  list_talent_photos: 'قراءة صور العارضات', import_media: 'إضافة ملف', list_media: 'قراءة ملفاتك', create_landing_page: 'إنشاء صفحة',
  update_landing_page: 'تعديل الصفحة', get_landing_page: 'قراءة الصفحة', list_landing_pages: 'قراءة صفحاتك', publish_landing_page: 'نشر الصفحة',
  pause_landing_page: 'إيقاف الصفحة', claim_subdomain: 'حجز رابط', list_pixels: 'قراءة البيكسلات', add_pixel: 'إضافة بيكسل', remove_pixel: 'حذف بيكسل',
  list_orders: 'قراءة الطلبيات', get_stats: 'قراءة الإحصائيات', log_ad_report: 'تسجيل نتائج إعلان', list_ad_reports: 'قراءة تقارير الإعلانات',
  send_whatsapp_update: 'إرسال ملخص واتساب', quote_launch: 'حساب التكلفة', launch_model: 'إطلاق الموديل', list_launches: 'قراءة إطلاقاتك', get_launch: 'قراءة الإطلاق',
};

let _tools = null;
function toolDefs() {
  if (!_tools) {
    const { TOOLS } = require('./mcp-marketer');
    _tools = TOOLS.filter(t => !SKIP.has(t.name));
  }
  return _tools;
}
const toolMap = () => Object.fromEntries(toolDefs().map(t => [t.name, t]));

function reqFor(base) {
  try { const u = new URL(base); return { protocol: u.protocol.replace(':', ''), get: () => u.host, csrf: '' }; } catch { return { protocol: 'http', get: () => 'localhost' }; }
}

// ملخص التأكيد يُكتب من المعطيات نفسها، وليس من كلام Claude
function confirmSummary(name, a, u) {
  if (name === 'launch_model') {
    const LN = require('./launch');
    const p = q.get('SELECT name FROM products WHERE id = ?', Number(a.product_id) || 0);
    const photos = LN.PHOTO_CHOICES.includes(Number(a.photos)) ? Number(a.photos) : 5;
    const videos = LN.VIDEO_CHOICES.includes(Number(a.videos)) ? Number(a.videos) : 1;
    const qt = LN.quote(photos, videos);
    const parts = [`إطلاق «${p ? p.name : 'موديل #' + a.product_id}» باسم المتجر «${String(a.store_name || '').slice(0, 40)}» بثمن ${Number(a.price) || 0} ${qt.currency}`,
      `${photos} صور و${videos || 'بدون'} فيديو جديدة خاصة بك`,
      qt.billing === 'marketer' ? `التكلفة ${qt.total} ${qt.currency} من رصيدك` : 'التكلفة على المنصة',
      a.auto_publish === false ? 'بدون نشر تلقائي' : 'نشر الصفحة تلقائياً عندما تجهز الصور'];
    if (a.ad_platform === 'meta') parts.push(`تحضير إعلان Meta متوقف بميزانية يومية ${Number(a.ad_budget) || 10}`);
    return parts.join('، ');
  }
  if (name === 'publish_landing_page') {
    const lp = q.get('SELECT title FROM landing_pages WHERE id = ? AND marketer_id = ?', Number(a.id) || 0, u.id);
    return `نشر الصفحة «${lp ? lp.title : '#' + a.id}» للعموم`;
  }
  return name;
}
const CONFIRM = new Set(['launch_model', 'publish_landing_page']);

function system(u) {
  return `أنت Claude داخل منصة «${setting('platform_name')}» للأفيلييت في الملابس بالمغرب (الدفع عند الاستلام). تعمل لحساب المسوّق ${u.name} فقط، وأدواتك لا ترى إلا بياناته.
مهمتك: تساعده يختار الموديلات، يطلقها (صور وفيديوهات جديدة خاصة به + صفحة هبوط + نشر + إعلان متوقف)، ويتابع الطلبيات والإعلانات.
- الإطلاق الكامل بأداة launch_model. قبلها: اقرأ الموديل، اسأل فقط عن الناقص (اسم المتجر والثمن)، واحسب التكلفة بـ quote_launch.
- launch_model و publish_landing_page لا تُنفَّذ مباشرة: المنصة تعرض على المسوّق زر تأكيد. بعد ما تناديها، قل له في سطر أن يضغط «تأكيد» وتوقف.
- صور الفتيات فقط من list_talent_photos (وقّعن موافقة)، وإلا عارضة مولّدة بالذكاء الاصطناعي.
- لا تخترع آراء زبائن ولا أرقام مبيعات ولا عدّادات وهمية. الإعلانات تُنشأ متوقفة، وأي تغيير في الميزانية يحتاج موافقته. قواعد الإعلانات من get_ad_rules.
- أجب بنفس لغة المسوّق (الدارجة أو العربية أو الفرنسية)، بجمل قصيرة وواضحة بلا مصطلحات تقنية. لا تذكر أسماء الأدوات.
اليوم: ${new Date().toISOString().slice(0, 10)}. العملة: ${setting('currency')}.`;
}

function history(uid, conv) {
  const rows = q.all('SELECT role, content_json FROM chat_messages WHERE marketer_id = ? AND conv = ? ORDER BY id', uid, conv);
  const out = [];
  for (const r of rows) {
    const content = JSON.parse(r.content_json);
    const last = out[out.length - 1];
    if (last && last.role === r.role) last.content = [...last.content, ...content];
    else out.push({ role: r.role, content });
  }
  return out;
}
function save(uid, conv, role, content, usage) {
  q.run('INSERT INTO chat_messages(marketer_id, conv, role, content_json, usage_json) VALUES (?,?,?,?,?)', uid, conv, role, JSON.stringify(content), usage ? JSON.stringify(usage) : null);
}
const isBusy = u => !!(u.chat_busy && Date.now() - Date.parse(u.chat_busy.replace(' ', 'T') + 'Z') < BUSY_MS);

async function runTool(u, conv, block, base) {
  const t = toolMap()[block.name];
  if (!t) return { text: 'أداة غير معروفة', err: true };
  const a = block.input || {};
  if (CONFIRM.has(block.name)) {
    const args = { ...a }; delete args.marketer_approved; delete args.client_approved;
    let summary;
    try { summary = confirmSummary(block.name, args, u); } catch (e) { return { text: 'خطأ: ' + e.message, err: true }; }
    q.run("UPDATE chat_pending SET status = 'replaced' WHERE marketer_id = ? AND status = 'pending'", u.id);
    q.run('INSERT INTO chat_pending(marketer_id, conv, tool, args_json, summary) VALUES (?,?,?,?,?)', u.id, conv, block.name, JSON.stringify(args), summary);
    return { text: `عُرض على المسوّق زر تأكيد بهذا الملخص: ${summary}. لم يُنفَّذ شيء بعد. قل له أن يضغط «تأكيد» أو «إلغاء»، ولا تنادِ الأداة مرة أخرى.` };
  }
  try {
    const data = await t.run(a, u, reqFor(base));
    if (/^(create|update|pause|claim|add|remove|import|log|send)/.test(block.name)) audit(u.id, 'chat:' + block.name, JSON.stringify(a).replace(/"data_base64":"[^"]*"/, '"data_base64":"…"').slice(0, 400));
    return { text: JSON.stringify(data).slice(0, 20000) };
  } catch (e) { return { text: 'خطأ: ' + e.message, err: true }; }
}

// دورة واحدة: من آخر رسالة للمسوّق حتى يرد Claude
async function runTurn(uid, base) {
  const u = q.get('SELECT * FROM users WHERE id = ?', uid);
  const conv = u.chat_conv || 1;
  q.run("UPDATE users SET chat_busy = datetime('now'), chat_error = NULL WHERE id = ?", uid);
  try {
    const tools = toolDefs().map(t => ({ name: t.name, description: t.description, input_schema: t.inputSchema }));
    for (let step = 0; step < MAX_STEPS; step++) {
      const res = await AI.client().beta.messages.create({
        model: setting('ai_chat_model') || 'claude-opus-5-5',
        max_tokens: 8000,
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        output_config: { effort: 'medium' },
        cache_control: { type: 'ephemeral' },
        system: system(u), tools, messages: history(uid, conv),
      });
      if (res.stop_reason === 'refusal' && !res.content.some(b => b.type === 'text' && b.text)) {
        q.run("UPDATE users SET chat_error = 'لم يستطع Claude الرد على هذا الطلب. جرّب صياغة أخرى.' WHERE id = ?", uid);
        return;
      }
      save(uid, conv, 'assistant', res.content, res.usage);
      if (res.stop_reason === 'pause_turn') continue;
      const uses = res.content.filter(b => b.type === 'tool_use');
      if (res.stop_reason !== 'tool_use' || !uses.length) return;
      const results = [];
      for (const b of uses) {
        const out = await runTool(u, conv, b, base);
        results.push({ type: 'tool_result', tool_use_id: b.id, content: out.text, ...(out.err ? { is_error: true } : {}) });
      }
      save(uid, conv, 'user', results);
    }
    q.run("UPDATE users SET chat_error = 'توقف Claude بعد خطوات كثيرة. اكتب له «كمل» إذا أردت.' WHERE id = ?", uid);
  } catch (e) {
    console.error('assistant', e);
    q.run('UPDATE users SET chat_error = ? WHERE id = ?', `تعذر الاتصال بـ Claude: ${String(e.message).slice(0, 160)}`, uid);
  } finally {
    q.run('UPDATE users SET chat_busy = NULL WHERE id = ?', uid);
  }
}

function send(u, text, base) {
  if (!AI.textEnabled() || setting('ai_chat_enabled') === '0') throw new Error('Claude داخل المنصة غير مفعّل بعد. تضيفه الإدارة بمفتاح Anthropic.');
  if (isBusy(u)) throw new Error('Claude ما زال يرد على رسالتك السابقة');
  text = String(text || '').trim().slice(0, 4000);
  if (!text) throw new Error('اكتب رسالتك');
  AI.charge(u.id, 'chat', 'رسالة إلى Claude');
  save(u.id, u.chat_conv || 1, 'user', [{ type: 'text', text }]);
  q.run("UPDATE users SET chat_busy = datetime('now') WHERE id = ?", u.id);
  setImmediate(() => runTurn(u.id, base).catch(e => console.error('assistant', e)));
}

async function decide(u, id, yes, base) {
  const p = q.get("SELECT * FROM chat_pending WHERE id = ? AND marketer_id = ? AND status = 'pending'", id, u.id);
  if (!p) throw new Error('هذا التأكيد لم يعد صالحاً');
  if (isBusy(u)) throw new Error('انتظر حتى يكمل Claude رده');
  q.run('UPDATE chat_pending SET status = ? WHERE id = ?', yes ? 'done' : 'declined', p.id);
  let note;
  if (yes) {
    const t = toolMap()[p.tool];
    const args = { ...JSON.parse(p.args_json), marketer_approved: true, client_approved: true };
    try {
      const data = await t.run(args, u, reqFor(base));
      audit(u.id, 'chat_confirmed:' + p.tool, p.summary.slice(0, 300));
      note = `[ضغط المسوّق «تأكيد» على: ${p.summary}] تم التنفيذ. النتيجة: ${JSON.stringify(data).slice(0, 6000)}`;
    } catch (e) { note = `[ضغط المسوّق «تأكيد» على: ${p.summary}] لكن التنفيذ فشل: ${e.message}`; }
  } else note = `[ضغط المسوّق «إلغاء» على: ${p.summary}] لم يُنفَّذ شيء.`;
  save(u.id, p.conv, 'user', [{ type: 'text', text: note }]);
  q.run("UPDATE users SET chat_busy = datetime('now') WHERE id = ?", u.id);
  setImmediate(() => runTurn(u.id, base).catch(e => console.error('assistant', e)));
}

function newConv(u) {
  q.run("UPDATE chat_pending SET status = 'replaced' WHERE marketer_id = ? AND status = 'pending'", u.id);
  q.run('UPDATE users SET chat_conv = COALESCE(chat_conv, 1) + 1, chat_error = NULL WHERE id = ?', u.id);
}

module.exports = { LABEL, send, decide, newConv, isBusy, runTurn };
