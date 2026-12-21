'use strict';
// التقدم الحي ديال الوكلاء: JSON + بث مباشر (SSE) + الجواب على السؤال + عاود + وقف
const express = require('express');
const { q } = require('../db');
const E = require('../engine');
const { redirectMsg } = require('../ui');

const r = express.Router();
const mine = (req, id) => {
  const run = E.get(Number(id) || 0);
  if (!run || !req.user) return null;
  if (run.owner_id !== req.user.id && req.user.role !== 'admin') return null;
  return run;
};
const back = (req, run) => {
  const ref = String(req.headers.referer || '');
  try { const u = new URL(ref); if (u.host === req.headers.host) return u.pathname; } catch {}
  return run.ref_type === 'launch' ? `/m/launches/${run.ref_id}` : run.ref_type === 'project' ? `/m/studio/run/${run.id}` : '/';
};

r.get('/runs/:id/json', (req, res) => {
  const run = mine(req, req.params.id);
  if (!run) return res.status(404).json({ error: 'ما كايناش' });
  res.json({ ...E.view(run), events: E.events(run.id, Number(req.query.after) || 0) });
});

// بث مباشر: كل حدث جديد كيوصل للمتصفح فالحين (كنقراو الداتابيز كل ثانية، خفيف)
r.get('/runs/:id/stream', (req, res) => {
  const run = mine(req, req.params.id);
  if (!run) return res.status(404).end();
  res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
  let after = Number(req.headers['last-event-id']) || Number(req.query.after) || 0;
  let lastState = '';
  const push = () => {
    const cur = E.get(run.id);
    if (!cur) return;
    for (const ev of E.events(run.id, after)) { after = ev.id; res.write(`id: ${ev.id}\nevent: ev\ndata: ${JSON.stringify(ev)}\n\n`); }
    const v = E.view(cur), st = JSON.stringify(v);
    if (st !== lastState) { lastState = st; res.write(`event: state\ndata: ${st}\n\n`); }
    if (['done', 'failed', 'cancelled'].includes(cur.status)) res.write(': end\n\n');
  };
  push();
  const t = setInterval(push, 1000);
  const ka = setInterval(() => res.write(': ping\n\n'), 20000);
  req.on('close', () => { clearInterval(t); clearInterval(ka); });
});

r.post('/runs/:id/answer', (req, res) => {
  const run = mine(req, req.params.id);
  if (!run) return res.status(404).end();
  try { E.answer(run.id, run.owner_id, String(req.body.value || '')); res.redirect(303, back(req, run)); }
  catch (e) { redirectMsg(res, back(req, run), e.message, true); }
});
r.post('/runs/:id/retry', (req, res) => {
  const run = mine(req, req.params.id);
  if (!run) return res.status(404).end();
  try {
    E.retry(run.id, req.user.id, req.user.role === 'admin');
    if (run.ref_type === 'launch') q.run("UPDATE launches SET status = 'generating', note = NULL WHERE id = ?", run.ref_id);
    redirectMsg(res, back(req, run), 'عاودنا من الخطوة اللي وقفات.');
  } catch (e) { redirectMsg(res, back(req, run), e.message, true); }
});
r.post('/runs/:id/cancel', (req, res) => {
  const run = mine(req, req.params.id);
  if (!run) return res.status(404).end();
  E.cancel(run.id, run.owner_id);
  if (run.ref_type === 'launch') q.run("UPDATE launches SET status = 'failed', note = 'وقفتي هاد الإطلاق.' WHERE id = ?", run.ref_id);
  redirectMsg(res, back(req, run), 'وقفناها.');
});

module.exports = r;
