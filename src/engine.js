'use strict';
// محرك الوكلاء: كل ضغطة = تشغيلة وحدة (run) مقسومة لخطوات (steps).
// - كل خطوة كتتسجل فالداتابيز، وإلا طاحت كتعاود بوحدها (حتى max_attempts) ومن بعد كنوقفو بسبب واضح.
// - التقدم اللي كيشوفو الزبون جاي من الأحداث الحقيقية (run_events)، ماشي من عداد مزيف.
// - نفس المفتاح (idem_key) فـ 10 دقايق = نفس التشغيلة، باش ما يتخلصش جوج مرات.
// - الخطوة تقدر تسول الزبون (ask) وتتسنى الجواب، ولا تقول «رجع ليا من بعد» (wait) للمهام اللي كتاخد الوقت.
// - كلشي async وخفيف: الطلب ديال الزبون ما كيتسناش التوليد، والسيرفر ما كيتبلوكاش.
const crypto = require('node:crypto');
const { db, q, tx } = require('./db');

db.exec(`
CREATE TABLE IF NOT EXISTS runs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  title TEXT,
  status TEXT NOT NULL DEFAULT 'queued',
  idem_key TEXT,
  input_json TEXT NOT NULL DEFAULT '{}',
  ctx_json TEXT NOT NULL DEFAULT '{}',
  ask_json TEXT,
  ref_type TEXT, ref_id INTEGER,
  cost_estimate REAL NOT NULL DEFAULT 0,
  error TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  finished_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_runs_owner ON runs(owner_id, id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_runs_idem ON runs(owner_id, idem_key);
CREATE TABLE IF NOT EXISTS run_steps (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  run_id INTEGER NOT NULL REFERENCES runs(id) ON DELETE CASCADE,
  idx INTEGER NOT NULL,
  key TEXT NOT NULL,
  label TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  attempts INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 3,
  next_at TEXT NOT NULL DEFAULT (datetime('now')),
  lease_until TEXT,
  detail TEXT,
  error TEXT,
  started_at TEXT, finished_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_run_steps_due ON run_steps(status, next_at);
CREATE TABLE IF NOT EXISTS run_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  run_id INTEGER NOT NULL REFERENCES runs(id) ON DELETE CASCADE,
  step_key TEXT,
  kind TEXT NOT NULL DEFAULT 'info',
  text TEXT NOT NULL,
  data_json TEXT,
  at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_run_events_run ON run_events(run_id, id);
`);

const KINDS = {};
const nowSql = () => new Date().toISOString().replace('T', ' ').slice(0, 19);
const inSec = s => new Date(Date.now() + s * 1000).toISOString().replace('T', ' ').slice(0, 19);

// define('launch', { title, steps: [{ key, label, run: async ctx => output, attempts }], onDone, onFail })
function define(kind, spec) { KINDS[kind] = spec; }

function event(runId, kind, text, stepKey = null, data = null) {
  q.run('INSERT INTO run_events(run_id, step_key, kind, text, data_json) VALUES (?,?,?,?,?)', runId, stepKey, kind, String(text).slice(0, 600), data ? JSON.stringify(data) : null);
  q.run("UPDATE runs SET updated_at = datetime('now') WHERE id = ?", runId);
}

// يبدأ تشغيلة. الفحص المسبق (preflight) كيتدار قبل أي خصم، وإلا فشل كيرمي خطأ واضح.
async function start({ ownerId, kind, input = {}, idemKey = null, title = null, ref = null, costEstimate = 0 }) {
  const spec = KINDS[kind];
  if (!spec) throw new Error('نوع غير معروف');
  if (idemKey) {
    const ex = q.get("SELECT * FROM runs WHERE owner_id = ? AND idem_key = ? AND created_at > datetime('now','-10 minutes')", ownerId, idemKey);
    if (ex) return ex;
  }
  if (spec.preflight) {
    const problems = (await spec.preflight(input)).filter(p => !p.ok);
    if (problems.length) {
      const e = new Error(problems.map(p => p.msg).join(' · '));
      e.preflight = problems;
      throw e;
    }
  }
  const id = tx(() => {
    if (idemKey) q.run("DELETE FROM runs WHERE owner_id = ? AND idem_key = ? AND created_at <= datetime('now','-10 minutes')", ownerId, idemKey);
    const rid = Number(q.run('INSERT INTO runs(owner_id, kind, title, idem_key, input_json, ref_type, ref_id, cost_estimate) VALUES (?,?,?,?,?,?,?,?)',
      ownerId, kind, title || spec.title || kind, idemKey, JSON.stringify(input), ref ? ref.type : null, ref ? ref.id : null, costEstimate).lastInsertRowid);
    spec.steps.forEach((s, i) => q.run('INSERT INTO run_steps(run_id, idx, key, label, max_attempts) VALUES (?,?,?,?,?)', rid, i, s.key, s.label, s.attempts || 3));
    return rid;
  });
  event(id, 'info', 'بدينا. كل خطوة غادي تبان هنا ملي تبدا وملي تسالي.');
  setImmediate(() => tick().catch(e => console.error('engine', e)));
  return get(id);
}

const get = id => q.get('SELECT * FROM runs WHERE id = ?', id);
const steps = id => q.all('SELECT * FROM run_steps WHERE run_id = ? ORDER BY idx', id);
const events = (id, after = 0) => q.all('SELECT id, step_key, kind, text, data_json, at FROM run_events WHERE run_id = ? AND id > ? ORDER BY id LIMIT 200', id, after);

function view(run) {
  const st = steps(run.id);
  return {
    id: run.id, kind: run.kind, title: run.title, status: run.status, error: run.error,
    ask: run.ask_json ? JSON.parse(run.ask_json) : null,
    steps: st.map(s => ({ key: s.key, label: s.label, status: s.status, detail: s.detail, error: s.error, attempts: s.attempts })),
    done: st.filter(s => s.status === 'done' || s.status === 'skipped').length, total: st.length,
  };
}

function mergeCtx(runId, patch) {
  const r = get(runId);
  const ctx = { ...JSON.parse(r.ctx_json || '{}'), ...patch };
  q.run('UPDATE runs SET ctx_json = ? WHERE id = ?', JSON.stringify(ctx), runId);
  return ctx;
}

// الجواب ديال الزبون على سؤال الخطوة
function answer(runId, ownerId, values) {
  const r = q.get('SELECT * FROM runs WHERE id = ? AND owner_id = ?', runId, ownerId);
  if (!r || r.status !== 'waiting_input' || !r.ask_json) throw new Error('ما كاين حتى سؤال كيتسنى الجواب');
  const ask = JSON.parse(r.ask_json);
  const answers = { ...(JSON.parse(r.ctx_json || '{}').answers || {}), [ask.id]: values };
  mergeCtx(runId, { answers });
  tx(() => {
    q.run("UPDATE runs SET status = 'running', ask_json = NULL, updated_at = datetime('now') WHERE id = ?", runId);
    q.run("UPDATE run_steps SET status = 'pending', next_at = datetime('now') WHERE run_id = ? AND status = 'waiting'", runId);
  });
  event(runId, 'ok', 'توصلنا بالجواب ديالك، كنكملو.', ask.step);
  setImmediate(() => tick().catch(e => console.error('engine', e)));
}

// عاود من الخطوة اللي طاحت (ما كيتعاودش اللي سالا)
function retry(runId, ownerId, isAdmin = false) {
  const r = q.get('SELECT * FROM runs WHERE id = ?', runId);
  if (!r || (!isAdmin && r.owner_id !== ownerId)) throw new Error('التشغيلة ما كايناش');
  if (!['failed', 'cancelled'].includes(r.status)) throw new Error('هاد التشغيلة ما طاحتش');
  // الخطوات اللي طاحت كتبدا من جديد: كنمسحو النتائج الناقصة ديالها (resetKeys)
  const spec = KINDS[r.kind] || { steps: [] };
  const bad = q.all("SELECT key FROM run_steps WHERE run_id = ? AND status IN ('failed','cancelled')", runId).map(x => x.key);
  const ctx = JSON.parse(r.ctx_json || '{}');
  for (const k of bad) for (const rk of ((spec.steps.find(s => s.key === k) || {}).resetKeys || [])) delete ctx[rk];
  q.run('UPDATE runs SET ctx_json = ? WHERE id = ?', JSON.stringify(ctx), runId);
  tx(() => {
    q.run("UPDATE run_steps SET status = 'pending', attempts = 0, error = NULL, next_at = datetime('now') WHERE run_id = ? AND status IN ('failed','cancelled')", runId);
    q.run("UPDATE runs SET status = 'running', error = NULL, finished_at = NULL, updated_at = datetime('now') WHERE id = ?", runId);
  });
  event(runId, 'info', 'عاودنا من الخطوة اللي وقفات.');
  setImmediate(() => tick().catch(e => console.error('engine', e)));
}

function cancel(runId, ownerId) {
  const r = q.get('SELECT * FROM runs WHERE id = ? AND owner_id = ?', runId, ownerId);
  if (!r || ['done', 'failed', 'cancelled'].includes(r.status)) return;
  tx(() => {
    q.run("UPDATE run_steps SET status = 'cancelled' WHERE run_id = ? AND status IN ('pending','running','waiting')", runId);
    q.run("UPDATE runs SET status = 'cancelled', ask_json = NULL, finished_at = datetime('now') WHERE id = ?", runId);
  });
  event(runId, 'error', 'وقفتي هاد التشغيلة.');
}

// كنتخدمو خطوة وحدة
async function runStep(run, step) {
  const spec = KINDS[run.kind];
  const def = spec && spec.steps.find(s => s.key === step.key);
  if (!def) { q.run("UPDATE run_steps SET status = 'failed', error = 'خطوة غير معروفة' WHERE id = ?", step.id); return; }
  const first = !step.started_at;
  q.run("UPDATE run_steps SET status = 'running', attempts = attempts + 1, lease_until = ?, started_at = COALESCE(started_at, datetime('now')) WHERE id = ?", inSec(300), step.id);
  q.run("UPDATE runs SET status = 'running', updated_at = datetime('now') WHERE id = ? AND status = 'queued'", run.id);
  if (first) event(run.id, 'progress', `جاري: ${step.label}…`, step.key);
  const ctx = {
    run: get(run.id), input: JSON.parse(run.input_json || '{}'), get data() { return JSON.parse(get(run.id).ctx_json || '{}'); },
    save: patch => mergeCtx(run.id, patch),
    log: (text, data) => event(run.id, 'info', text, step.key, data),
    detail: text => q.run('UPDATE run_steps SET detail = ? WHERE id = ?', String(text).slice(0, 200), step.id),
    answer: id => (JSON.parse(get(run.id).ctx_json || '{}').answers || {})[id],
    attempt: step.attempts + 1,
  };
  let out;
  try { out = await def.run(ctx); }
  catch (e) {
    const msg = String((e && e.message) || e).slice(0, 400);
    const cur = q.get('SELECT attempts, max_attempts FROM run_steps WHERE id = ?', step.id);
    const final = e.final || cur.attempts >= cur.max_attempts;
    if (!final) {
      const wait = Math.min(120, 10 * 2 ** (cur.attempts - 1));
      q.run("UPDATE run_steps SET status = 'pending', next_at = ?, lease_until = NULL, error = ? WHERE id = ?", inSec(wait), msg, step.id);
      event(run.id, 'info', `${step.label}: ما خدماتش هاد المرة (${msg}). غادي نعاودو بوحدنا من هنا ${wait} ثانية.`, step.key);
      return;
    }
    tx(() => {
      q.run("UPDATE run_steps SET status = 'failed', lease_until = NULL, error = ?, finished_at = datetime('now') WHERE id = ?", msg, step.id);
      q.run("UPDATE runs SET status = 'failed', error = ?, finished_at = datetime('now') WHERE id = ?", `${step.label}: ${msg}`, run.id);
    });
    event(run.id, 'error', `${step.label}: وقفات. السبب: ${msg}`, step.key);
    if (spec.onFail) { try { await spec.onFail(get(run.id), step, msg); } catch (x) { console.error('engine onFail', x); } }
    return;
  }
  out = out || {};
  if (out.ask) {
    tx(() => {
      q.run("UPDATE run_steps SET status = 'waiting', lease_until = NULL, attempts = attempts - 1 WHERE id = ?", step.id);
      q.run("UPDATE runs SET status = 'waiting_input', ask_json = ? WHERE id = ?", JSON.stringify({ ...out.ask, step: step.key }), run.id);
    });
    event(run.id, 'ask', out.ask.question, step.key);
    return;
  }
  if (out.wait) {
    // مهمة خارجية باقا خدامة: نرجعو ليها من بعد بلا ما نحسبوها محاولة فاشلة
    // كتبقى «جاري» قدام الزبون، والعامل كيرجع ليها ملي يسالي الوقت (lease)
    q.run("UPDATE run_steps SET status = 'running', next_at = ?, lease_until = ?, attempts = attempts - 1 WHERE id = ?", inSec(out.wait), inSec(out.wait), step.id);
    if (out.detail) q.run('UPDATE run_steps SET detail = ? WHERE id = ?', String(out.detail).slice(0, 200), step.id);
    return;
  }
  q.run(`UPDATE run_steps SET status = ?, lease_until = NULL, error = NULL, detail = COALESCE(?, detail), finished_at = datetime('now') WHERE id = ?`, out.skip ? 'skipped' : 'done', out.detail || null, step.id);
  event(run.id, out.skip ? 'info' : 'ok', out.say || (out.skip ? `${step.label}: ما محتاجينهاش هاد المرة.` : `سالات: ${step.label}`), step.key);
  const left = q.get("SELECT COUNT(*) c FROM run_steps WHERE run_id = ? AND status NOT IN ('done','skipped')", run.id).c;
  if (!left) {
    q.run("UPDATE runs SET status = 'done', finished_at = datetime('now') WHERE id = ?", run.id);
    event(run.id, 'ok', 'كلشي واجد.');
    if (spec.onDone) { try { await spec.onDone(get(run.id)); } catch (x) { console.error('engine onDone', x); } }
  }
}

// العامل: كياخد الخطوة الجاية لكل تشغيلة (بالترتيب)، كيخدم بزاف ديال التشغيلات فنفس الوقت
let busy = false;
const MAX_PARALLEL = 4;
async function tick() {
  if (busy) return;
  busy = true;
  try {
    const now = nowSql();
    // خطوة واحدة لكل تشغيلة: أول خطوة ما ساليتش، إلا كانت مستحقة
    const due = q.all(`SELECT s.* FROM run_steps s JOIN runs r ON r.id = s.run_id
      WHERE r.status IN ('queued','running')
        AND s.idx = (SELECT MIN(idx) FROM run_steps x WHERE x.run_id = s.run_id AND x.status NOT IN ('done','skipped'))
        AND ((s.status = 'pending' AND s.next_at <= ?) OR (s.status = 'running' AND s.lease_until < ?))
      ORDER BY s.next_at LIMIT ?`, now, now, MAX_PARALLEL);
    await Promise.all(due.map(s => runStep(get(s.run_id), s).catch(e => console.error('engine step', e))));
  } finally { busy = false; }
}
function startWorker() { setInterval(() => tick().catch(e => console.error('engine', e)), 3000).unref(); }

module.exports = { define, start, get, steps, events, view, answer, retry, cancel, tick, startWorker, event, KINDS };
