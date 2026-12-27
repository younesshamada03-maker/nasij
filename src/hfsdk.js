'use strict';
// Higgsfield بالـ SDK الرسمي (@higgsfield/client/v2). المفتاح كيتقرا من HF_CREDENTIALS (KeyID:Secret)
// فإعدادات Render، وما كيتكتب حتى فشي بلاصة (لا لوغ، لا قاعدة البيانات، لا الصفحة).
const { createHiggsfieldClient } = require('@higgsfield/client/v2');

function credentials() {
  const v = String(process.env.HF_CREDENTIALS || '').trim();
  if (v) return v;
  return require('./ai').hfCreds().key; // الاحتياط: HIGGSFIELD_API_KEY (+ HIGGSFIELD_API_SECRET)
}
const ready = () => credentials().includes(':');

function client() {
  if (!ready()) throw new Error('ما كاينش HF_CREDENTIALS فـ Render بصيغة KeyID:Secret.');
  const base = require('./db').setting('hf_api_base') || 'https://api.higgsfield.ai';
  return createHiggsfieldClient({ credentials: credentials(), baseURL: base.replace(/\/$/, ''), maxPollTime: 20 * 60e3, pollInterval: 4000 }, { autoLoadSchemas: false, loadSchemasOnInit: false });
}

// النتيجة دايما: { ok, status, url, request_id, msg } بلا ما نقولو «نجح» إلا جا رابط الفيديو
async function run(endpoint, input) {
  let r;
  try { r = await client().subscribe(endpoint, { input, withPolling: true }); }
  catch (e) {
    const name = e && e.constructor ? e.constructor.name : 'Error';
    const msg = name === 'AuthenticationError' ? 'Higgsfield رفض المفتاح (AuthenticationError). تأكد من HF_CREDENTIALS = KeyID:Secret.'
      : name === 'NotEnoughCreditsError' || /not[ _]enough[ _]credits/i.test(String(e && e.message)) ? 'المفتاح مقبول، ولكن الرصيد ديال Higgsfield API خاوي. شحنو من console.higgsfield.ai (ماشي الاشتراك ديال الموقع ديالهم).'
      : name === 'TimeoutError' ? 'الطلب طوّل بزاف عند Higgsfield وما ساليش.'
      : `${name}: ${String(e && e.message || e).slice(0, 200)}`;
    return { ok: false, status: 'error', url: null, request_id: null, msg };
  }
  const url = (r.video && r.video.url) || (r.images && r.images[0] && r.images[0].url) || null;
  if (r.status === 'completed' && url) return { ok: true, status: r.status, url, request_id: r.request_id, msg: 'واجد' };
  const why = { nsfw: 'Higgsfield رفض المحتوى (moderation).', failed: 'الطلب فشل عند Higgsfield.', canceled: 'الطلب تلغى.', cancelled: 'الطلب تلغى.' }[r.status]
    || `الحالة: ${r.status}${r.status === 'completed' ? ' بلا رابط' : ''}`;
  return { ok: false, status: r.status, url: null, request_id: r.request_id || null, msg: why };
}

const SEEDANCE_TEST = { endpoint: 'bytedance/seedance-2.5/text-to-video', input: { prompt: 'A cinematic scene at sunset', duration: 5, resolution: '720p', aspect_ratio: '16:9' } };
const seedanceTest = () => run(SEEDANCE_TEST.endpoint, SEEDANCE_TEST.input);

module.exports = { ready, run, credentials, seedanceTest, SEEDANCE_TEST };
