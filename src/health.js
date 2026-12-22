'use strict';
// صحة الأدوات بصح (ماشي غير واش المفتاح مكتوب):
// - Claude: كنجربو المفتاح بعد التوكنز (مجاني). الرصيد كيبان غير من أول طلب حقيقي، داكشي علاش كنحفظو آخر خطأ.
// - Higgsfield: ما عندوش طلب مجاني ديال الرصيد، كنحفظو آخر رد (402 = الرصيد خاوي).
// - Apify: كنقراو الاستهلاك والحد ديال الشهر (مجاني).
// النتيجة كتبقى 5 دقايق، والأخطاء الحقيقية كتبدلها فالحين.
const { setting } = require('./db');

const env = k => (process.env[k] || '').trim();
const cache = {};
const last = {}; // آخر مشكل حقيقي تسجل من الخدمة: { provider: { msg, at } }

const PROVIDERS = {
  claude: { name: 'Claude (النص والسكريبت)', key: 'ANTHROPIC_API_KEY' },
  higgsfield: { name: 'Higgsfield (التصاور والفيديو)', key: 'HIGGSFIELD_API_KEY' },
  apify: { name: 'Apify (البحث والسكرابينغ)', key: 'APIFY_TOKEN' },
};

// كنفهمو الخطأ ونقولوه بكلام واضح
function plain(provider, raw) {
  const t = String(raw || '');
  const n = PROVIDERS[provider] ? PROVIDERS[provider].name.split(' ')[0] : provider;
  if (/credit balance is too low|insufficient|not[ _]enough[ _]credits|no[ _]credits|\(402\)|\b402\b|balance|top.?up|payment required|quota/i.test(t)) return provider === 'higgsfield' ? 'المفتاح ديال Higgsfield مقبول، ولكن الرصيد ديال Higgsfield API خاوي. شحنو من console.higgsfield.ai (هادا رصيد ديال API، ماشي الاشتراك ديال الموقع ديالهم)، ومن بعد ضغط «عاود هاد الخطوة».' : `الرصيد ديال ${n} API خاوي. خاصو يتشحن باش تخدم هاد الخطوة.`;
  if (/\(401\)|\b401\b|\(403\)|\b403\b|invalid.{0,15}(key|x-api-key|token|credentials)|authentication|unauthori|forbidden/i.test(t)) {
    if (provider === 'higgsfield') { const c = require('./ai').hfCreds(); if (!c.secret) return 'المفتاح ديال Higgsfield ناقص: خاصو Key ID و Secret بجوج. فـ Render حط HF_CREDENTIALS هاكا: KeyID:Secret (بالنقطتين بيناتهم).'; }
    const d = (t.match(/"detail"\s*:\s*"([^"]{1,80})"/) || [])[1];
    return `المفتاح ديال ${n} فإعدادات Render ما مقبولش${d ? ` (${n} قال: ${d})` : ''}. خاصو يتبدل.`;
  }
  if (/verif/i.test(t)) return `حساب ${n} كيطلب التحقق من الهوية قبل ما يخدم.`;
  if (/\(429\)|\b429\b|rate.?limit|overloaded|\(529\)/i.test(t)) return `${n} عامر دابا. غادي نعاودو بوحدنا.`;
  if (/ETIMEDOUT|ECONNRESET|fetch failed|ENOTFOUND|socket/i.test(t)) return `ما قدرناش نوصلو لـ ${n} دابا. غادي نعاودو بوحدنا.`;
  return `${n}: ${t.slice(0, 200)}`;
}
// واش هاد الخطأ ما غاديش يتصلح بالإعادة (رصيد، مفتاح، تحقق)
const fatal = raw => /credit balance|insufficient|not[ _]enough[ _]credits|\b402\b|\b401\b|\b403\b|invalid.{0,15}(key|token|credentials)|authentication|unauthori|forbidden|verif|payment required/i.test(String(raw || ''));

function report(provider, raw) {
  last[provider] = { msg: plain(provider, raw), raw: String(raw || '').slice(0, 300), at: Date.now(), fatal: fatal(raw) };
  delete cache[provider];
}
function clear(provider) { delete last[provider]; delete cache[provider]; }

async function checkClaude() {
  if (!env('ANTHROPIC_API_KEY')) return { ok: false, msg: 'ما كاينش ANTHROPIC_API_KEY فإعدادات Render.' };
  try {
    await require('./ai').client().messages.countTokens({ model: setting('ai_text_model') || 'claude-opus-5-5', messages: [{ role: 'user', content: 'ping' }] }, { timeout: 10000, maxRetries: 0 });
  } catch (e) { return { ok: false, msg: plain('claude', `${e.status ? `(${e.status}) ` : ''}${e.message}`) }; }
  const l = last.claude;
  if (l && l.fatal && Date.now() - l.at < 30 * 60e3) return { ok: false, msg: l.msg, note: 'المفتاح صحيح، ولكن آخر طلب حقيقي رجع هاد الخطأ.' };
  return { ok: true, msg: 'المفتاح صحيح.' };
}
async function checkHiggsfield() {
  if (!env('HF_CREDENTIALS') && !env('HIGGSFIELD_API_KEY')) return { ok: false, msg: 'ما كاينش HF_CREDENTIALS فإعدادات Render.' };
  // طلب مجاني: حالة مهمة ما كايناش. 401/403 = المفتاح غالط، أي جواب آخر = المفتاح مقبول
  try {
    const AI = require('./ai');
    const res = await fetch(setting('hf_api_base').replace(/\/$/, '') + setting('hf_status_path').replace('{id}', 'health-check-0'), { headers: AI.hfHeaders(), signal: AbortSignal.timeout(10000) });
    if (res.status === 401 || res.status === 403) return { ok: false, msg: plain('higgsfield', `(${res.status})`) };
  } catch (e) { return { ok: false, msg: plain('higgsfield', e.message) }; }
  const l = last.higgsfield;
  if (l && l.fatal && Date.now() - l.at < 30 * 60e3) return { ok: false, msg: l.msg, note: 'آخر تصويرة رجعات هاد الخطأ. إلا شحنتي، ضغط «عاود الفحص».' };
  return { ok: true, msg: 'المفتاح مقبول. الرصيد كيبان غير من أول تصويرة (Higgsfield ما عندوش طلب مجاني للرصيد).' };
}
async function checkApify() {
  if (!env('APIFY_TOKEN')) return { ok: false, msg: 'ما كاينش APIFY_TOKEN فإعدادات Render.' };
  try {
    const res = await fetch((env('APIFY_API_BASE') || 'https://api.apify.com/v2') + '/users/me/limits', { headers: { Authorization: `Bearer ${env('APIFY_TOKEN')}` }, signal: AbortSignal.timeout(10000) });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, msg: plain('apify', `(${res.status}) ${JSON.stringify(j).slice(0, 150)}`) };
    const d = j.data || {};
    const used = Number(d.current && d.current.monthlyUsageUsd) || 0;
    const max = Number(d.limits && d.limits.maxMonthlyUsageUsd) || 0;
    if (max && used >= max) return { ok: false, msg: `Apify: سالا الحد ديال هاد الشهر (${used.toFixed(2)} من ${max} دولار).` };
    return { ok: true, msg: max ? `المستعمل هاد الشهر ${used.toFixed(2)} من ${max} دولار.` : 'المفتاح صحيح.' };
  } catch (e) { return { ok: false, msg: plain('apify', e.message) }; }
}
const CHECK = { claude: checkClaude, higgsfield: checkHiggsfield, apify: checkApify };

async function check(provider, { fresh = false } = {}) {
  const c = cache[provider];
  if (!fresh && c && Date.now() - c.at < 5 * 60e3) return c.res;
  const res = { provider, name: PROVIDERS[provider].name, ...(await CHECK[provider]()) };
  cache[provider] = { at: Date.now(), res };
  return res;
}
const checkAll = opts => Promise.all(Object.keys(PROVIDERS).map(p => check(p, opts)));

// تجربة حقيقية صغيرة لـ Claude (كلمة وحدة، أقل من 0.001 دولار) باش نعرفو واش كاين الرصيد والتحقق
async function testClaude() {
  if (!env('ANTHROPIC_API_KEY')) return { ok: false, msg: 'ما كاينش ANTHROPIC_API_KEY فإعدادات Render.' };
  try {
    await require('./ai').client().messages.create({ model: setting('ai_text_model') || 'claude-opus-5-5', max_tokens: 16, messages: [{ role: 'user', content: 'Reply with: ok' }] });
    clear('claude');
    return { ok: true, msg: 'Claude جاوب. المفتاح والرصيد والتحقق كلشي مزيان.' };
  } catch (e) {
    const raw = `${e.status ? `(${e.status}) ` : ''}${e.message}`;
    report('claude', raw);
    return { ok: false, msg: plain('claude', raw) };
  }
}

module.exports = { testClaude, PROVIDERS, plain, fatal, report, clear, check, checkAll, last };
