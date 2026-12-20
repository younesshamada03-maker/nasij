'use strict';
// Autopilot ديال الإعلانات: كيشوف النتائج فالوقت اللي حدد المسوّق، كيقارنهم بقواعد المنصة وبالربح ديال المنتج،
// وكيقترح: توقيف الإعلان الخاسر ولا العيان، رفع الميزانية للرابح داخل الحد، ونصوص جديدة للإعلان العيان.
// القاعدة: رفع الميزانية والنصوص الجديدة ديما كيتسناو موافقة المسوّق. التوقيف كيتنفذ بوحدو غير إلا المسوّق فعّل «التوقيف التلقائي».
// التنفيذ الحقيقي حالياً على Meta (حملات المنصة). TikTok وSnapchat: اقتراحات فقط من التقارير.
const { q, setting, audit } = require('./db');
const L = require('./logic');

const env = k => (process.env[k] || '').trim();
const gv = () => setting('ads_meta_api_version') || 'v21.0';

function cfg(uid) {
  q.run('INSERT OR IGNORE INTO autopilot(marketer_id) VALUES (?)', uid);
  return q.get('SELECT * FROM autopilot WHERE marketer_id = ?', uid);
}
function rules() {
  const n = k => Number(setting(k)) || 0;
  return { cpc_max: n('ad_cpc_max'), ctr_min: n('ad_ctr_min'), cpm_max: n('ad_cpm_max'), min_imp: n('ad_min_impressions') || 1000, freq_max: 3.5 };
}

async function graph(method, p, params, token) {
  const base = setting('ads_meta_api_url') || `https://graph.facebook.com/${gv()}`;
  const u = new URL(`${base}/${p}`);
  const opt = { method, headers: { Authorization: `Bearer ${token}` } };
  if (method === 'GET') for (const [k, v] of Object.entries(params || {})) u.searchParams.set(k, typeof v === 'object' ? JSON.stringify(v) : String(v));
  else { opt.headers['Content-Type'] = 'application/json'; opt.body = JSON.stringify(params || {}); }
  const r = await fetch(u, opt);
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error((j.error && j.error.message) || `Meta ${r.status}`);
  return j;
}
function tokenFor(uid) {
  const ADS = require('./ads');
  const ready = ADS.metaReady(uid);
  return ready ? ADS.decrypt(ready.acc.token_enc) : null;
}
function purchasesOf(row) {
  const a = (row.actions || []).find(x => ['purchase', 'offsite_conversion.fb_pixel_purchase', 'omni_purchase'].includes(x.action_type));
  return a ? Number(a.value) || 0 : 0;
}

// أقصى ثمن مسموح للطلبية: كيحددو المسوّق بعملة حساب الإعلانات (0 = نخدمو غير بقواعد CPC وCTR وCPM)
function maxCpaFor(uid, camp, c) { return Number(c.max_cpa) > 0 ? Number(c.max_cpa) : 0; }

function propose(uid, camp, a) {
  // ما نعاودوش نفس الاقتراح إلا باقي كيتسنى
  if (q.get("SELECT id FROM autopilot_actions WHERE marketer_id = ? AND target = ? AND kind = ? AND status = 'proposed'", uid, a.target, a.kind)) return null;
  const r = q.run('INSERT INTO autopilot_actions(marketer_id, campaign_id, kind, target, label, before_val, after_val, reason, data_json) VALUES (?,?,?,?,?,?,?,?,?)',
    uid, camp ? camp.id : null, a.kind, a.target, a.label || null, a.before != null ? String(a.before) : null, a.after != null ? String(a.after) : null, a.reason, a.data ? JSON.stringify(a.data) : null);
  return Number(r.lastInsertRowid);
}

// فحص حملة وحدة على Meta
async function checkMeta(uid, camp, c, token) {
  const ext = JSON.parse(camp.external_json || '{}');
  if (!ext.adset_id || !(ext.ads || []).length) return [];
  const R = rules(), maxCpa = maxCpaFor(uid, camp, c), out = [];
  const adset = await graph('GET', ext.adset_id, { fields: 'daily_budget,effective_status,name' }, token);
  for (const adId of ext.ads) {
    const ad = await graph('GET', adId, { fields: 'name,effective_status' }, token);
    if (ad.effective_status !== 'ACTIVE') continue;
    const ins = await graph('GET', `${adId}/insights`, { fields: 'spend,impressions,clicks,ctr,cpc,cpm,frequency,actions', date_preset: 'last_3d' }, token);
    const row = (ins.data || [])[0] || {};
    const imp = Number(row.impressions) || 0, spend = Number(row.spend) || 0, ctr = Number(row.ctr) || 0, cpm = Number(row.cpm) || 0, freq = Number(row.frequency) || 0;
    const buys = purchasesOf(row), cpa = buys ? spend / buys : null;
    const m = { spend, imp, ctr, cpm, freq, buys, cpa };
    q.run('INSERT INTO ad_reports(marketer_id, lp_id, platform, campaign_ref, ad_name, spend, impressions, clicks, purchases, cpc, ctr, cpm, verdict, note) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
      uid, camp.lp_id, 'meta', ext.campaign_id || null, ad.name || adId, spend, imp, Number(row.clicks) || 0, buys, Number(row.cpc) || null, ctr, cpm, 'autopilot', 'قراءة Autopilot');
    if (imp < R.min_imp) continue;
    const label = ad.name || adId;
    if (maxCpa > 0 && !buys && spend >= 1.5 * maxCpa) out.push({ kind: 'pause_ad', target: adId, label, reason: `صرف ${spend.toFixed(2)} دون أي طلبية (الحد ${maxCpa})`, data: m });
    else if (maxCpa > 0 && cpa && cpa > maxCpa) out.push({ kind: 'pause_ad', target: adId, label, reason: `تكلفة الطلبية ${cpa.toFixed(2)} أعلى من الحد ${maxCpa}`, data: m });
    else if (freq > R.freq_max && R.ctr_min && ctr < R.ctr_min) {
      out.push({ kind: 'pause_ad', target: adId, label, reason: `الإعلان أُنهك: شاهده كل شخص ${freq.toFixed(1)} مرات ونزل CTR إلى ${ctr.toFixed(2)}%`, data: m });
      out.push({ kind: 'new_copy', target: `copy:${camp.id}`, label: camp.name, reason: 'الإعلان أُنهك: نصوص جديدة لتغيير الكرييتيف', data: { campaign: camp.id } });
    } else if (R.ctr_min && ctr < R.ctr_min && R.cpm_max && cpm > R.cpm_max) out.push({ kind: 'pause_ad', target: adId, label, reason: `CTR ${ctr.toFixed(2)}% و CPM ${cpm.toFixed(2)} خارج القواعد`, data: m });
    else if (maxCpa > 0 && buys >= 2 && cpa <= 0.7 * maxCpa && adset.effective_status === 'ACTIVE') {
      const cur = Number(adset.daily_budget) / 100, raise = Math.round(cur * (1 + (c.raise_pct || 20) / 100) * 100) / 100;
      const after = c.max_budget > 0 ? Math.min(raise, c.max_budget) : raise;
      if (after > cur) out.push({ kind: 'raise_budget', target: ext.adset_id, label: adset.name || camp.name, before: cur, after, reason: `رابح: ${buys} طلبيات بتكلفة ${cpa.toFixed(2)} للطلبية (الحد ${maxCpa})`, data: m });
    }
  }
  return out;
}

// اقتراحات من تقارير Claude (TikTok وSnapchat ولا الحملات اللي ما تصاوباتش من المنصة): غير اقتراحات
function fromReports(uid) {
  const out = [];
  const reps = q.all(`SELECT * FROM ad_reports WHERE marketer_id = ? AND platform != 'meta' AND verdict = 'outside_rules' AND created_at >= datetime('now', '-6 hours') ORDER BY id DESC LIMIT 20`, uid);
  for (const r of reps) out.push({ kind: 'manual_pause', target: `${r.platform}:${r.campaign_ref || r.ad_name || r.id}`, label: r.ad_name || r.campaign_ref || r.platform, reason: `${r.platform}: الإعلان خارج القواعد (CPC ${r.cpc ?? '—'}، CTR ${r.ctr ?? '—'}%). أوقفه من مدير الإعلانات.`, data: { report: r.id } });
  return out;
}

async function runFor(uid) {
  const c = cfg(uid);
  if (!c.enabled) return { skipped: 'off' };
  const token = tokenFor(uid);
  const camps = q.all("SELECT * FROM ad_campaigns WHERE marketer_id = ? AND platform = 'meta' AND status = 'created'", uid);
  let props = [], errors = [];
  if (token) for (const camp of camps) { try { props.push(...(await checkMeta(uid, camp, c, token)).map(a => [camp, a])); } catch (e) { errors.push(`${camp.name}: ${e.message}`); } }
  props.push(...fromReports(uid).map(a => [null, a]));
  let made = 0, done = 0;
  for (const [camp, a] of props) {
    const id = propose(uid, camp, a);
    if (!id) continue; made++;
    if (a.kind === 'pause_ad' && c.auto_pause) { const r = await execute(id, uid, { auto: true }); if (r.ok) done++; }
  }
  const note = !token && camps.length ? 'حساب Meta غير مربوط، قرأتُ التقارير فقط' : errors.length ? errors.join(' · ').slice(0, 300) : `${made} اقتراح جديد${done ? `، و ${done} إيقاف تلقائي` : ''}`;
  q.run("UPDATE autopilot SET last_run = datetime('now'), last_note = ? WHERE marketer_id = ?", note, uid);
  if (made - done > 0) L.notify(uid, 'Autopilot لديه اقتراحات', `${made - done} قرار ينتظر موافقتك`, '/m/agents');
  return { made, done, errors, note };
}

// تنفيذ قرار: بموافقة المسوّق، ولا تلقائياً غير للتوقيف إلا فعّلو
async function execute(actionId, uid, { auto = false } = {}) {
  const a = q.get("SELECT * FROM autopilot_actions WHERE id = ? AND marketer_id = ? AND status = 'proposed'", actionId, uid);
  if (!a) return { ok: false, error: 'هذا القرار لم يعد ينتظر' };
  if (auto && a.kind !== 'pause_ad') return { ok: false, error: 'التنفيذ التلقائي للإيقاف فقط' };
  try {
    if (a.kind === 'pause_ad' || a.kind === 'raise_budget') {
      const token = tokenFor(uid);
      if (!token) throw new Error('حساب Meta غير مربوط');
      if (a.kind === 'pause_ad') await graph('POST', a.target, { status: 'PAUSED' }, token);
      else {
        const c = cfg(uid), after = Number(a.after_val);
        if (c.max_budget > 0 && after > c.max_budget) throw new Error('أعلى من الحد الأقصى للميزانية');
        await graph('POST', a.target, { daily_budget: Math.round(after * 100) }, token);
        if (a.campaign_id) q.run('UPDATE ad_campaigns SET daily_budget = ? WHERE id = ?', after, a.campaign_id);
      }
    } else if (a.kind === 'new_copy') {
      const camp = q.get('SELECT * FROM ad_campaigns WHERE id = ? AND marketer_id = ?', a.campaign_id, uid);
      const lp = camp && q.get('SELECT * FROM landing_pages WHERE id = ?', camp.lp_id);
      const p = lp && q.get('SELECT * FROM products WHERE id = ?', lp.product_id);
      if (!p) throw new Error('الحملة أو الصفحة لم تعد موجودة');
      const copy = await require('./ai').generateAdCopy({ marketerId: uid, product: p, lang: lp.lang, platform: camp.platform });
      q.run('UPDATE autopilot_actions SET after_val = ? WHERE id = ?', JSON.stringify({ primary_text: copy.primary_text, headline: copy.headline }), a.id);
      q.run('UPDATE ad_campaigns SET primary_text = ?, headline = ? WHERE id = ?', copy.primary_text, copy.headline, camp.id);
    }
    q.run(`UPDATE autopilot_actions SET status = ?, decided_at = datetime('now') WHERE id = ?`, a.kind === 'manual_pause' ? 'noted' : 'done', a.id);
    audit(uid, 'autopilot_' + a.kind, { action: a.id, auto });
    return { ok: true };
  } catch (e) {
    q.run("UPDATE autopilot_actions SET status = 'failed', error = ?, decided_at = datetime('now') WHERE id = ?", String(e.message).slice(0, 300), a.id);
    return { ok: false, error: e.message };
  }
}
function reject(actionId, uid) {
  return q.run("UPDATE autopilot_actions SET status = 'rejected', decided_at = datetime('now') WHERE id = ? AND marketer_id = ? AND status = 'proposed'", actionId, uid).changes;
}

async function tick() {
  const due = q.all(`SELECT marketer_id FROM autopilot WHERE enabled = 1 AND (last_run IS NULL OR last_run <= datetime('now', '-' || every_min || ' minutes'))`);
  for (const d of due) await runFor(d.marketer_id).catch(e => q.run("UPDATE autopilot SET last_run = datetime('now'), last_note = ? WHERE marketer_id = ?", String(e.message).slice(0, 300), d.marketer_id));
  return due.length;
}
function start() { setInterval(() => tick().catch(e => console.error('autopilot', e)), 5 * 60e3).unref(); }

module.exports = { cfg, runFor, execute, reject, tick, start, rules, metaApiOk: () => !!(env('META_APP_ID') && env('META_APP_SECRET')) };
