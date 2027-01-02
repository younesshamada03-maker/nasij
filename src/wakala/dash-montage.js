'use strict';
// الجزء 9: المونتاج. الكليان (ولا المساعد) كيختار صور وفيديوهات بالترتيب، وكيتجمعو ففيديو واحد
// (Reels 9:16، مربع 1:1 ولا عريض 16:9) بانتقالات خفيفة ونص فوق الفيديو. كيتصاوب فالسيرفر بـ ffmpeg
// وما كيخلص حتى كريدي (لا Higgsfield لا Claude).
const express = require('express');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { db, q, audit } = require('../db');
const { h } = require('../ui');
const C = require('./dash-core');

db.exec(`CREATE TABLE IF NOT EXISTS wakala_montages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL REFERENCES wakala_projects(id) ON DELETE CASCADE,
  spec TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'queued', file TEXT, error TEXT, by_user INTEGER, by_agent INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT
);
CREATE INDEX IF NOT EXISTS wakala_montages_p ON wakala_montages(project_id, id);`);
// إلا تعاود تشغيل السيرفر وسط التركيب
try { q.run("UPDATE wakala_montages SET status = 'failed', error = 'توقف التركيب، يُرجى إعادة المحاولة' WHERE status IN ('queued','running')"); } catch {}

function ffBin() {
  try { const p = require('ffmpeg-static'); if (p && fs.existsSync(p)) return p; } catch {}
  return 'ffmpeg';
}
const FORMATS = { reel: [720, 1280, 'Reels / Story (9:16)'], square: [1080, 1080, 'مربع (1:1)'], wide: [1280, 720, 'عريض (16:9)'] };
const MAX_ITEMS = 12, MAX_TOTAL = 90, MAX_UPLOAD = 60 * 1024 * 1024;
const STATUS = { queued: ['في الانتظار…', 'mute'], running: ['جارٍ التركيب…', 'mute'], done: ['جاهز', 'ok'], failed: ['تعذّر التركيب', 'bad'] };
const dirOf = c => path.join(C.IMG, path.basename(c.st.slug));

// كل الصور والفيديوهات اللي يقدر يدخل فالمونتاج
function mediaChoices(c) {
  const out = [];
  if (!c.st) return out;
  const dir = dirOf(c);
  const vids = new Set();
  try { for (const j of q.all("SELECT file FROM wakala_ai_jobs WHERE project_id = ? AND kind = 'video' AND status = 'done' ORDER BY id DESC LIMIT 20", c.p.id)) if (j.file) vids.add(j.file); } catch {}
  if (fs.existsSync(dir)) for (const f of fs.readdirSync(dir)) if (/^(clip|montage)-[\w-]+\.mp4$/.test(f)) vids.add(f);
  for (const f of [...vids].sort().reverse()) if (fs.existsSync(path.join(dir, f))) out.push({ kind: 'video', file: f, url: `/wakala/s/${c.st.slug}/m/${encodeURIComponent(f)}` });
  for (const im of C.imagesOf(c.st).filter(x => x.ext === 'jpg').slice(0, 120)) out.push({ kind: 'image', file: im.file, url: im.url });
  return out;
}
function cleanSpec(c, spec) {
  const fmt = FORMATS[spec.format] ? spec.format : 'reel';
  const dir = dirOf(c);
  const items = [];
  let total = 0;
  for (const it of (Array.isArray(spec.items) ? spec.items : []).slice(0, MAX_ITEMS)) {
    const kind = it.kind === 'video' ? 'video' : 'image';
    let f = path.basename(String(it.file || ''));
    if (kind === 'image' && f && !/\.jpg$/.test(f)) f = f.replace(/\.(webp|jpeg)$/, '') + '.jpg';
    if (!(kind === 'image' ? /\.jpg$/ : /\.mp4$/).test(f) || !fs.existsSync(path.join(dir, f))) continue;
    const sec = Math.min(kind === 'image' ? 8 : 20, Math.max(1, Number(it.seconds) || (kind === 'image' ? 3 : 8)));
    const start = kind === 'video' ? Math.max(0, Math.min(600, Number(it.start) || 0)) : 0;
    if (total + sec > MAX_TOTAL) break;
    total += sec;
    items.push({ kind, file: f, seconds: sec, start });
  }
  if (!items.length) throw new Error('اختر صورة أو فيديو واحدًا على الأقل');
  return { format: fmt, items, audio: !!spec.audio, title: C.clip(spec.title, 120), overlay: /^ov-[a-f0-9]{16}\.png$/.test(spec.overlay || '') ? spec.overlay : '' };
}

function run(args, cwd) {
  return new Promise((res, rej) => {
    const p = spawn(ffBin(), ['-hide_banner', '-loglevel', 'error', '-y', ...args], { cwd });
    let err = '';
    p.stderr.on('data', d => { err = (err + d).slice(-2000); });
    const t = setTimeout(() => p.kill('SIGKILL'), 240e3);
    p.on('error', e => { clearTimeout(t); rej(e); });
    p.on('close', code => { clearTimeout(t); code === 0 ? res() : rej(new Error(err.trim().split('\n').pop() || 'ffmpeg ' + code)); });
  });
}
const running = new Set();
async function render(c, id) {
  if (running.has(id)) return;
  running.add(id);
  const row = q.get('SELECT * FROM wakala_montages WHERE id = ?', id);
  const spec = C.json(row && row.spec, null);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wkm-'));
  try {
    if (!spec) throw new Error('المواصفات غير صحيحة');
    q.run("UPDATE wakala_montages SET status = 'running', updated_at = datetime('now') WHERE id = ?", id);
    const [W, H] = FORMATS[spec.format] || FORMATS.reel, dir = dirOf(c);
    const vf = d => `scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},setsar=1,fps=30,format=yuv420p,fade=t=in:st=0:d=0.35,fade=t=out:st=${Math.max(0, d - 0.35).toFixed(2)}:d=0.35`;
    const enc = ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-c:a', 'aac', '-b:a', '128k', '-ar', '44100', '-ac', '2', '-shortest', '-movflags', '+faststart'];
    const parts = [];
    for (let i = 0; i < spec.items.length; i++) {
      const it = spec.items[i], src = path.join(dir, it.file), out = path.join(tmp, `p${i}.mp4`);
      const sil = ['-f', 'lavfi', '-t', String(it.seconds), '-i', 'anullsrc=channel_layout=stereo:sample_rate=44100'];
      if (it.kind === 'image') await run(['-loop', '1', '-t', String(it.seconds), '-i', src, ...sil, '-vf', vf(it.seconds), '-map', '0:v', '-map', '1:a', ...enc, out], tmp);
      else {
        const inp = ['-ss', String(it.start || 0), '-t', String(it.seconds), '-i', src, ...sil, '-vf', vf(it.seconds)];
        if (spec.audio) {
          try { await run([...inp, '-map', '0:v', '-map', '0:a:0', ...enc, out], tmp); } catch { await run([...inp, '-map', '0:v', '-map', '1:a', ...enc, out], tmp); }
        } else await run([...inp, '-map', '0:v', '-map', '1:a', ...enc, out], tmp);
      }
      parts.push(`file 'p${i}.mp4'`);
    }
    fs.writeFileSync(path.join(tmp, 'list.txt'), parts.join('\n'));
    const file = `montage-${id}-${crypto.randomBytes(3).toString('hex')}.mp4`;
    const joined = path.join(tmp, 'joined.mp4');
    await run(['-f', 'concat', '-safe', '0', '-i', 'list.txt', '-c', 'copy', '-movflags', '+faststart', joined], tmp);
    const ov = spec.overlay && path.join(dir, '.overlays', spec.overlay);
    if (ov && fs.existsSync(ov)) await run(['-i', joined, '-i', ov, '-filter_complex', `[1:v]scale=${W}:${H}[o];[0:v][o]overlay=0:0,format=yuv420p`, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-c:a', 'copy', '-movflags', '+faststart', path.join(dir, file)], tmp);
    else fs.copyFileSync(joined, path.join(dir, file));
    q.run("UPDATE wakala_montages SET status = 'done', file = ?, error = NULL, updated_at = datetime('now') WHERE id = ?", file, id);
  } catch (e) {
    console.error('wakala montage', e.message);
    q.run("UPDATE wakala_montages SET status = 'failed', error = ?, updated_at = datetime('now') WHERE id = ?", C.clip(e.message, 300), id);
  } finally {
    running.delete(id);
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}
// طابور بسيط: مونتاج واحد فالمرة باش السيرفر ما يثقلش
let chain = Promise.resolve();
function start(c, spec, uid, byAgent) {
  const s = cleanSpec(c, spec);
  const busy = q.get("SELECT COUNT(*) n FROM wakala_montages WHERE project_id = ? AND status IN ('queued','running')", c.p.id).n;
  if (busy >= 3) throw new Error('لديك مونتاجات قيد التركيب، انتظر حتى تنتهي');
  const id = Number(q.run('INSERT INTO wakala_montages(project_id, spec, by_user, by_agent) VALUES (?,?,?,?)', c.p.id, JSON.stringify(s), uid || null, byAgent ? 1 : 0).lastInsertRowid);
  chain = chain.then(() => render(c, id)).catch(() => {});
  audit(uid, 'wakala_montage', { project: c.p.id, id });
  return id;
}

function view(req, c) {
  const rows = q.all('SELECT * FROM wakala_montages WHERE project_id = ? ORDER BY id DESC LIMIT 30', c.p.id);
  const media = mediaChoices(c);
  return `
<section class="dhead"><div><p class="kick">${h(c.p.business_name)}</p><h1>المونتاج</h1><p class="mute">اختر الصور والفيديوهات بالترتيب الذي تريده، ثم اضغط «تركيب الفيديو». يمكنك أيضًا أن تطلبه من المساعد. المونتاج مجاني ولا يُخصم من رصيدك.</p></div></section>
${!c.st ? '<p class="card mute">لم يُنشأ موقعك بعد.</p>' : `<form class="card" data-mt-new>
  <h2>فيديو جديد</h2>
  <fieldset class="srcpick"><legend>الصور والفيديوهات (حسب ترتيب الاختيار، حتى ${MAX_ITEMS})</legend>
    <div class="srcs" data-mt-srcs>${media.map(m => `<label class="src">${m.kind === 'video' ? `<video src="${h(m.url)}#t=0.8" muted playsinline preload="metadata"></video><i>فيديو</i>` : `<img src="${h(m.url)}" alt="" loading="lazy">`}<input type="checkbox" data-kind="${m.kind}" value="${h(m.file)}"><b class="ord" aria-hidden="true"></b>${/^clip-/.test(m.file) ? `<button type="button" class="srcdel" data-clipdel="${h(m.file)}" aria-label="حذف هذا الفيديو المرفوع">✕</button>` : ''}</label>`).join('') || '<p class="mute">لا توجد صور بعد.</p>'}</div>
    <label class="btn line sm up">＋ رفع فيديو من جهازك<input type="file" data-mt-up accept="video/mp4,video/quicktime" hidden></label>
  </fieldset>
  <div class="grid2">
    <label class="f">المقاس<select name="format">${Object.entries(FORMATS).map(([k, v]) => `<option value="${k}">${h(v[2])}</option>`).join('')}</select></label>
    <label class="f">مدة كل صورة (ثوانٍ)<input name="img_sec" type="number" min="1" max="8" step="0.5" value="3" dir="ltr"></label>
    <label class="f">أقصى مدة لكل فيديو (ثوانٍ)<input name="vid_sec" type="number" min="1" max="20" step="1" value="8" dir="ltr"></label>
    <label class="f chk"><input type="checkbox" name="audio"> الإبقاء على صوت الفيديوهات</label>
  </div>
  <label class="f">نص فوق الفيديو (اختياري)<input name="title" maxlength="120" dir="auto" placeholder="مثال: افتح عيادتك في 3 أشهر"></label>
  <label class="f">مكان النص<select name="pos"><option value="top">أعلى الفيديو</option><option value="center">الوسط</option><option value="bottom">أسفل الفيديو</option></select></label>
  <p class="mute small" data-mt-sum>لم تختر أي عنصر بعد.</p>
  <button class="btn">تركيب الفيديو (مجاني)</button>
</form>`}
<h2 class="sech">الفيديوهات المركّبة</h2>
<section class="camps">${rows.map(x => {
  const s = STATUS[x.status] || [x.status, 'mute'], sp = C.json(x.spec, {}) || {};
  const u = x.file ? `/wakala/s/${c.st.slug}/m/${encodeURIComponent(x.file)}` : '';
  return `<article class="card camp mtr" data-mt="${x.id}">
  ${u ? `<video src="${h(u)}#t=0.8" controls playsinline preload="metadata"></video>` : ''}
  <div class="row"><span class="st ${s[1]}">${h(s[0])}</span><small class="mute">${x.by_agent ? 'من المساعد · ' : ''}${h((FORMATS[sp.format] || FORMATS.reel)[2])} · ${(sp.items || []).length} عناصر · ${h(String(x.created_at).slice(0, 16))}</small></div>
  ${x.error ? `<p class="alert">${h(x.error)}</p>` : ''}
  ${u ? `<div class="row"><a class="btn line sm" href="${h(u)}" download>تنزيل</a><a class="btn ghost sm" href="/wakala/dashboard/instagram?p=${c.p.id}">نشره على Instagram</a></div>` : ''}${x.status === 'done' || x.status === 'failed' ? `<button type="button" class="btn ghost sm danger" data-mtdel>حذف</button>` : ''}</article>`;
}).join('') || '<p class="mute">لا توجد فيديوهات بعد.</p>'}</section>`;
}

module.exports = function (r) {
  r.get('/wakala/dashboard/montage', (req, res) => {
    const c = C.ctxFor(req);
    if (!c) return res.redirect(req.user ? '/wakala/dashboard' : '/wakala/login');
    C.noStore(res);
    res.send(C.page(req, c, 'montage', 'المونتاج', view(req, c)));
  });
  const need = (req, res) => { const c = C.ctxFor(req); if (!c || !c.st) { res.status(403).json({ ok: false, error: 'ليست لديك صلاحية الوصول' }); return null; } return c; };
  // رفع فيديو من التيليفون ولا البيسي
  r.post('/wakala/dash/api/montage/upload', express.raw({ type: ['video/mp4', 'video/quicktime', 'application/octet-stream'], limit: MAX_UPLOAD }), (req, res) => {
    const c = need(req, res); if (!c) return;
    const b = req.body;
    if (!Buffer.isBuffer(b) || b.length < 1000) return res.status(400).json({ ok: false, error: 'الملف فارغ' });
    if (b.slice(4, 8).toString('latin1') !== 'ftyp') return res.status(400).json({ ok: false, error: 'الصيغة غير مدعومة، ارفع فيديو MP4 أو MOV' });
    const file = `clip-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}.mp4`;
    fs.mkdirSync(dirOf(c), { recursive: true });
    fs.writeFileSync(path.join(dirOf(c), file), b);
    res.json({ ok: true, file, url: `/wakala/s/${c.st.slug}/m/${encodeURIComponent(file)}` });
  });
  // النص فوق الفيديو كيترسم فالمتصفح (باش العربية تبان مزيان) وكيوصل PNG
  r.post('/wakala/dash/api/montage/new', express.json({ limit: '4mb' }), (req, res) => {
    const c = need(req, res); if (!c) return;
    const b = req.body || {};
    let overlay = '';
    const m = /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/.exec(String(b.overlay || ''));
    if (m) {
      const buf = Buffer.from(m[1], 'base64');
      if (buf.length < 3.5e6 && buf.slice(1, 4).toString('latin1') === 'PNG') {
        overlay = `ov-${crypto.randomBytes(8).toString('hex')}.png`;
        fs.mkdirSync(path.join(dirOf(c), '.overlays'), { recursive: true });
        fs.writeFileSync(path.join(dirOf(c), '.overlays', overlay), buf);
      }
    }
    try { res.json({ ok: true, id: start(c, { ...b, overlay }, req.user.id, false) }); }
    catch (e) { res.status(400).json({ ok: false, error: e.message }); }
  });
  // حذف فيديو مرفوع (clip-*) من المكتبة
  r.post('/wakala/dash/api/montage/clip/delete', (req, res) => {
    const c = need(req, res); if (!c) return;
    const f = path.basename(String((req.body || {}).file || ''));
    if (!/^clip-[\w-]+\.mp4$/.test(f)) return res.status(400).json({ ok: false, error: 'ملف غير صالح' });
    try { fs.unlinkSync(path.join(dirOf(c), f)); } catch {}
    res.json({ ok: true });
  });
  // حذف فيديو مركّب
  r.post('/wakala/dash/api/montage/:id/delete', (req, res) => {
    const c = need(req, res); if (!c) return;
    const row = q.get('SELECT id, status, file FROM wakala_montages WHERE id = ? AND project_id = ?', Number(req.params.id) || 0, c.p.id);
    if (!row) return res.status(404).json({ ok: false, error: 'غير موجود' });
    if (row.status === 'queued' || row.status === 'running') return res.status(400).json({ ok: false, error: 'انتظر حتى ينتهي التركيب' });
    if (row.file && /^montage-[\w-]+\.mp4$/.test(row.file)) { try { fs.unlinkSync(path.join(dirOf(c), row.file)); } catch {} }
    q.run('DELETE FROM wakala_montages WHERE id = ?', row.id);
    res.json({ ok: true });
  });
  r.get('/wakala/dash/api/montage/:id', (req, res) => {
    const c = C.ctxFor(req);
    const row = c && q.get('SELECT id, status, file, error FROM wakala_montages WHERE id = ? AND project_id = ?', Number(req.params.id) || 0, c.p.id);
    if (!row) return res.status(404).json({ ok: false });
    res.json({ ok: true, ...row });
  });
};
module.exports.start = start;
module.exports.mediaChoices = mediaChoices;
module.exports.FORMATS = FORMATS;
