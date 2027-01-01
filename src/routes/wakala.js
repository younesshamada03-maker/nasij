'use strict';
// وكالة AI: واجهة بوحدها (/wakala) فنفس السيرفر ونفس قاعدة البيانات ديال تاجر.
// الكليان كيتسجل هنا (role = client, kind = wakala)، كيعرّف بمشروعو بالأوديو والتصاور، كيجاوب على الأسئلة، وكيطلب التعديلات.
// الإدارة كتشوف كلشي فـ /admin/wakala (نفس لوحة تاجر).
const express = require('express');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const multer = require('multer');
const { db, q, DATA_DIR, audit } = require('../db');
const { hashPassword, verifyPassword, createSession, destroySession, requireRole } = require('../auth');
const { h, layout, table, csrfInput, redirectMsg } = require('../ui');
const L = require('../logic');
const DASH = () => require('./wakala-dash');

db.exec(SCHEMA());
function SCHEMA() {
  return `
CREATE TABLE IF NOT EXISTS wakala_projects (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  niche TEXT NOT NULL DEFAULT '',
  business_name TEXT NOT NULL,
  city TEXT, phone TEXT, description TEXT,
  questions TEXT NOT NULL DEFAULT '[]',
  answers TEXT NOT NULL DEFAULT '{}',
  stage TEXT NOT NULL DEFAULT 'intake',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS wakala_files (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL REFERENCES wakala_projects(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  file TEXT NOT NULL,
  mime TEXT,
  size INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS wakala_changes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL REFERENCES wakala_projects(id) ON DELETE CASCADE,
  message TEXT,
  file_id INTEGER REFERENCES wakala_files(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS wakala_projects_user ON wakala_projects(user_id);`;
}

for (const [c, t] of [['research', 'TEXT'], ['research_status', 'TEXT'], ['research_error', 'TEXT'], ['analysis', 'TEXT'], ['analysis_status', 'TEXT'], ['analysis_error', 'TEXT'], ['transcript', 'TEXT'], ['transcript_status', 'TEXT']]) {
  try { db.exec(`ALTER TABLE wakala_projects ADD COLUMN ${c} ${t}`); } catch {}
}

const UP = path.join(DATA_DIR, 'uploads', 'wakala');
fs.mkdirSync(UP, { recursive: true });
const MIME_OK = /^(image|audio)\/|^video\/webm$/;
const upload = multer({
  storage: multer.diskStorage({
    destination: UP,
    filename: (r_, f, cb) => cb(null, `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${require('../safefile').extFor(f.mimetype)}`),
  }),
  limits: { fileSize: 25 * 1024 * 1024, files: 13 },
  fileFilter: (r_, f, cb) => cb(null, MIME_OK.test(f.mimetype) && require('../safefile').okMime(f.mimetype)),
});
const STAGES = { intake: 'عرّف بمشروعك', questions: 'أسئلة الـ AI', research: 'البحث على الأقوى', store: 'الستور', pages: 'الصفحات والتصاور', posts: 'بوسطات إنستغرام', videos: 'فيديوهات فيرال', done: 'سالا' };
const NICHES = { shop: 'محل تجاري ولا متجر', doc: 'طبيب ولا عيادة', cafe: 'مقهى ولا مطعم', hotel: 'أوطيل ولا رياض', serv: 'شركة خدمات', coop: 'تعاونية' };
const isWakala = u => u && u.role === 'client';
const json = (s, d) => { try { return JSON.parse(s); } catch { return d; } };
const clip = (s, n) => String(s ?? '').trim().slice(0, n);
const VER = '5';

// ═════════ الفهم: الأوديو ← كتبة، ومن بعد Claude كيفهم المشروع ويوجد الأسئلة ═════════
const sttOn = () => !!(process.env.ELEVENLABS_API_KEY || '').trim();
const aiOn = () => !!(process.env.ANTHROPIC_API_KEY || '').trim();
const running = new Set();

async function transcribe(p) {
  const f = q.get("SELECT * FROM wakala_files WHERE project_id = ? AND kind = 'audio' ORDER BY id LIMIT 1", p.id);
  if (!f) return null;
  if (!sttOn()) { q.run("UPDATE wakala_projects SET transcript_status = 'nokey' WHERE id = ?", p.id); return null; }
  try {
    const buf = fs.readFileSync(path.join(UP, path.basename(f.file)));
    const fd = new FormData();
    fd.append('model_id', 'scribe_v2');
    fd.append('language_code', 'ar');
    fd.append('file', new Blob([buf], { type: f.mime || 'audio/webm' }), path.basename(f.file));
    const r = await fetch('https://api.elevenlabs.io/v1/speech-to-text', { method: 'POST', headers: { 'xi-api-key': process.env.ELEVENLABS_API_KEY.trim() }, body: fd, signal: AbortSignal.timeout(120e3) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error((j.detail && (j.detail.message || j.detail.status || JSON.stringify(j.detail))) || ('HTTP ' + r.status));
    const text = String(j.text || '').trim();
    q.run("UPDATE wakala_projects SET transcript = ?, transcript_status = 'done' WHERE id = ?", text, p.id);
    return text;
  } catch (e) {
    console.error('wakala stt', p.id, e.message);
    q.run("UPDATE wakala_projects SET transcript_status = 'failed' WHERE id = ?", p.id);
    return null;
  }
}

const SYSTEM = `أنت المساعد ديال "وكالة AI"، وكالة إعلانات مغربية كتصاوب للكليان سيت ولا ستور، تصاور، بوسطات وفيديوهات.
الكليان كيعرّف بمشروعو بالأوديو (كيتحول لكتبة)، بالكتبة وبالتصاور. خدمتك: تفهم المشروع مزيان وتوجد 3 حتى 5 ديال الأسئلة اللي ناقصين باش نبنيو ليه السيت ديالو.
القواعد:
- كتب بالدارجة المغربية بحروف عربية، جمل قصيرة وواضحة، بحال إلا كتهضر مع الكليان.
- اعتمد غير على داكشي اللي عطاك الكليان (الكتبة، الأوديو، التصاور). ما تخترعش معلومات. إلا شي حاجة ما واضحاش، سول عليها.
- المجال اللي ختار الكليان فالفورم غير تلميح، يقدر يكون غالط. إلا الأوديو ولا التصاور كيقولو حاجة أخرى، تبع الأوديو والتصاور.
- الأسئلة خاصهم يكونو على هاد المشروع بالضبط (ماشي أسئلة عامة)، وكل سؤال كيعاون باش نبنيو السيت، الصفحات، التصاور ولا الإعلانات.
- ما تسولش على شي حاجة الكليان سبق قالها.
جاوب بـ JSON واحد فقط بلا حتى كتبة قبلو ولا من بعدو، بهاد الشكل:
{"understood":"جوج حتى 4 جمل: شنو فهمنا على المشروع","business_type":"نوع النشاط فكلمات قليلة","sells":["شنو كيبيع ولا كيقدم"],"city":"المدينة إلا قالها، ولا خاوي","audience":"شكون الكليان ديالو إلا واضح، ولا خاوي","goal":"شنو بغا من الوكالة","niche":"واحد من: shop, doc, cafe, hotel, serv, coop","questions":["3 حتى 5 أسئلة"]}`;

function imagesOf(p) {
  const out = [];
  for (const f of q.all("SELECT * FROM wakala_files WHERE project_id = ? AND kind = 'photo' ORDER BY id LIMIT 12", p.id)) {
    if (out.length >= 6) break;
    if (!/^image\/(jpeg|png|gif|webp)$/.test(f.mime || '') || !f.size || f.size > 3.7 * 1024 * 1024) continue;
    try { out.push({ type: 'image', source: { type: 'base64', media_type: f.mime, data: fs.readFileSync(path.join(UP, path.basename(f.file))).toString('base64') } }); } catch {}
  }
  return out;
}

async function analyze(id) {
  if (running.has(id)) return;
  running.add(id);
  try {
    let p = q.get('SELECT * FROM wakala_projects WHERE id = ?', id);
    if (!p) return;
    if (!aiOn()) { q.run("UPDATE wakala_projects SET analysis_status = 'nokey' WHERE id = ?", id); return; }
    q.run("UPDATE wakala_projects SET analysis_status = 'pending', analysis_error = NULL WHERE id = ?", id);
    const hasAudio = !!q.get("SELECT id FROM wakala_files WHERE project_id = ? AND kind = 'audio'", id) || p.transcript_status === 'browser';
    const transcript = (p.transcript_status === 'done' || p.transcript_status === 'browser') ? p.transcript : await transcribe(p);
    const imgs = imagesOf(p);
    const nPhotos = q.get("SELECT COUNT(*) n FROM wakala_files WHERE project_id = ? AND kind = 'photo'", id).n;
    const text = [
      `سمية المشروع: ${p.business_name}`,
      `المدينة (من الفورم): ${p.city || '—'}`,
      `المجال اللي ختار فالفورم (تلميح فقط): ${NICHES[p.niche] || '—'}`,
      `الكتبة ديال الكليان: ${p.description || '—'}`,
      hasAudio ? (transcript ? `الأوديو ديال الكليان (محول لكتبة، ممكن فيه غلطات صغار): ${transcript}` : 'الكليان سجل أوديو ولكن ما قدرناش نحولوه لكتبة. ما تعتمدش عليه، وسول على المعلومات المهمة.') : 'الكليان ما سجلش أوديو.',
      nPhotos ? `الكليان زاد ${nPhotos} تصاور${imgs.length ? `، هادو ${imgs.length} منهم` : ' (ما قدرناش نقراوهم)'}.` : 'الكليان ما زادش تصاور.',
    ].join('\n');
    const res = await require('../ai').client().messages.create({
      model: require('../db').setting('ai_text_model') || 'claude-opus-5-5', max_tokens: 1500, system: SYSTEM,
      messages: [{ role: 'user', content: [...imgs, { type: 'text', text }] }],
    }, { timeout: 120e3 });
    const raw = res.content.filter(b => b.type === 'text').map(b => b.text).join('');
    const m = raw.match(/\{[\s\S]*\}/);
    if (!m) throw new Error('الجواب ماشي JSON');
    const a = JSON.parse(m[0]);
    const qs = (Array.isArray(a.questions) ? a.questions : []).filter(x => typeof x === 'string' && x.trim()).slice(0, 5).map(x => x.trim().slice(0, 300));
    if (qs.length < 3) throw new Error('ما خرجوش أسئلة كافيين');
    const out = { understood: clip(a.understood, 1200), business_type: clip(a.business_type, 120), sells: (Array.isArray(a.sells) ? a.sells : []).slice(0, 8).map(x => clip(x, 120)).filter(Boolean),
      city: clip(a.city, 80), audience: clip(a.audience, 300), goal: clip(a.goal, 300), niche: NICHES[a.niche] ? a.niche : '', heard_audio: !!transcript, photos_seen: imgs.length };
    p = q.get('SELECT * FROM wakala_projects WHERE id = ?', id);
    const keepAnswers = Object.keys(json(p.answers, {})).length ? p.answers : '{}';
    q.run("UPDATE wakala_projects SET analysis = ?, analysis_status = 'done', questions = ?, answers = ?, niche = CASE WHEN ? != '' THEN ? ELSE niche END, updated_at = datetime('now') WHERE id = ?",
      JSON.stringify(out), JSON.stringify(qs), keepAnswers, out.niche, out.niche, id);
    console.log('wakala analyzed', JSON.stringify({ id, niche: out.niche, model: res.model, photos_seen: imgs.length, heard: !!transcript, type: out.business_type, sells: out.sells, city: out.city, audience: out.audience, goal: out.goal, understood: out.understood, questions: qs }));
  } catch (e) {
    console.error('wakala analyze', id, e.message);
    q.run("UPDATE wakala_projects SET analysis_status = 'failed', analysis_error = ? WHERE id = ?", String(e.message || e).slice(0, 300), id);
  } finally { running.delete(id); }
}

// ═════════ الخطوة 3: البحث على أقوى المنافسين (Claude + البحث فالويب) ═════════
// كيتخلص: 10 دولار لكل 1000 بحث + التوكنز. مسدود حتى كتحلو الإدارة (setting wakala_research_on = 1)
const researchOn = () => aiOn() && require('../db').setting('wakala_research_on') === '1';
const R_SYSTEM = `أنت باحث فالتسويق ديال "وكالة AI". عندك مشروع ديال كليان مغربي. خدمتك تقلب فالويب على أقوى المنافسين فنفس المجال:
- الأوائل فـ Google فالمغرب لنفس النوع ديال النشاط والمدينة إلا كانت.
- وبائعين ولا سيتات قوية بزاف فدول أخرى (فرنسا، الإمارات، السعودية، تركيا، أمريكا...) فنفس المنتوج ولا الخدمة.
استعمل البحث، وحل السيتات المهمة باش تشوف بعينيك الديزاين، العروض، التصاور، الأزرار والطلب ولا الحجز.
القواعد:
- غير السيتات اللي لقيتي فعلا فالبحث، بالرابط ديالها الصحيح. ما تخترعش سميات ولا روابط ولا أرقام.
- إلا ما لقيتيش شي حاجة، قولها.
- ما تذكرش سميات المنصات اللي مبني بيها السيت (بحال Shopify ولا YouCan ولا xPage)، قول غير "ستور أونلاين".
- كتب بالدارجة المغربية بحروف عربية، جمل قصيرة وواضحة.
فالأخير جاوب بـ JSON واحد فقط بلا حتى كتبة قبلو ولا من بعدو:
{"summary":"جوج حتى 3 جمل: شنو لقينا فهاد المجال","competitors":[{"name":"","url":"https://...","country":"","strong":"علاش قوي (الديزاين، العروض، التصاور، الطلب...)","take":["شنو غادي ناخدو منو للكليان"]}],"plan":{"style":"الستايل اللي كنقترحو للسيت","sections":["الأقسام ديال السيت بالترتيب"],"offers":["عروض ولا باكات كنقترحو"],"extras":["حوايج ما عندهمش المنافسين وغادي نزيدوهم"]}}
خاص يكونو بين 3 و 5 ديال المنافسين، فيهم على الأقل واحد من برا المغرب.`;

async function research(id, force = false) {
  const key = 'r' + id;
  if (running.has(key)) return;
  running.add(key);
  try {
    const p = q.get('SELECT * FROM wakala_projects WHERE id = ?', id);
    if (!p) return;
    if (!researchOn() && !(force && aiOn())) { q.run("UPDATE wakala_projects SET research_status = 'off' WHERE id = ?", id); return; }
    q.run("UPDATE wakala_projects SET research_status = 'pending', research_error = NULL WHERE id = ?", id);
    const a = json(p.analysis, {}) || {};
    const qs = json(p.questions, []), ans = json(p.answers, {});
    const text = [
      `المشروع: ${p.business_name}`, `المدينة: ${a.city || p.city || '—'}`, `النشاط: ${a.business_type || NICHES[p.niche] || '—'}`,
      `كيبيع ولا كيقدم: ${(a.sells || []).join('، ') || '—'}`, `شنو فهمنا: ${a.understood || p.description || '—'}`,
      `الأسئلة والأجوبة:\n${qs.map((x, i) => `- ${x}\n  ${ans[i] || '—'}`).join('\n')}`,
    ].join('\n');
    const messages = [{ role: 'user', content: text }];
    const tools = [{ type: 'web_search_20260318', name: 'web_search', max_uses: 8 }, { type: 'web_fetch_20260318', name: 'web_fetch', max_uses: 5 }];
    let res, searches = 0;
    for (let turn = 0; turn < 4; turn++) {
      res = await require('../ai').client().messages.create({
        model: require('../db').setting('ai_text_model') || 'claude-opus-5-5', max_tokens: 8000, system: R_SYSTEM, tools, messages,
      }, { timeout: 300e3 });
      searches += (res.usage && res.usage.server_tool_use && res.usage.server_tool_use.web_search_requests) || 0;
      if (res.stop_reason !== 'pause_turn') break;
      messages.push({ role: 'assistant', content: res.content });
    }
    if (res.stop_reason === 'refusal') throw new Error('رفض النموذج');
    const raw = res.content.filter(b => b.type === 'text').map(b => b.text).join('');
    const m = raw.match(/\{[\s\S]*\}/);
    if (!m) throw new Error('الجواب ماشي JSON');
    const r = JSON.parse(m[0]);
    const comps = (Array.isArray(r.competitors) ? r.competitors : []).filter(c => c && /^https?:\/\//.test(String(c.url || ''))).slice(0, 5).map(c => ({
      name: clip(c.name, 120), url: clip(c.url, 400), country: clip(c.country, 60), strong: clip(c.strong, 600), take: (Array.isArray(c.take) ? c.take : []).slice(0, 5).map(x => clip(x, 240)) }));
    if (!comps.length) throw new Error('ما لقيناش منافسين');
    const pl = r.plan || {};
    const arr = (v, n) => (Array.isArray(v) ? v : []).slice(0, n).map(x => clip(x, 240)).filter(Boolean);
    const noPlat = x => String(x || '').replace(/\b(shopify|youcan|xpage|woocommerce|wix)\b/gi, 'ستور أونلاين');
    for (const c of comps) { c.strong = noPlat(c.strong); c.take = c.take.map(noPlat); }
    r.summary = noPlat(r.summary);
    const out = { summary: clip(r.summary, 900), competitors: comps, plan: { style: clip(pl.style, 400), sections: arr(pl.sections, 10), offers: arr(pl.offers, 6), extras: arr(pl.extras, 6) }, searches, at: new Date().toISOString() };
    q.run("UPDATE wakala_projects SET research = ?, research_status = 'done', updated_at = datetime('now') WHERE id = ?", JSON.stringify(out), id);
    console.log('wakala researched', JSON.stringify({ id, model: res.model, searches, usage: res.usage && { in: res.usage.input_tokens, out: res.usage.output_tokens }, ...out }));
  } catch (e) {
    console.error('wakala research', id, e.message);
    q.run("UPDATE wakala_projects SET research_status = 'failed', research_error = ? WHERE id = ?", String(e.message || e).slice(0, 300), id);
  } finally { running.delete(key); }
}

// تقرير صغير فالـ logs ملي كيبدا السيرفر: آخر المشاريع، واللي ما تفهمش كيتعاود
setTimeout(() => {
  try {
    for (const p of q.all('SELECT * FROM wakala_projects ORDER BY id DESC LIMIT 5')) {
      const nPh = q.get("SELECT COUNT(*) n FROM wakala_files WHERE project_id = ? AND kind = 'photo'", p.id).n;
      const an = json(p.analysis, null);
      console.log('wakala project', JSON.stringify({ id: p.id, name: p.business_name, niche: p.niche, stage: p.stage, analysis: p.analysis_status, desc: String(p.description || '').slice(0, 200), transcript: String(p.transcript || '').slice(0, 200), photos: nPh, type: an && an.business_type, understood: an && an.understood, questions: json(p.questions, []) }));
      if (p.analysis_status !== 'done') analyze(p.id);
    }
    // تجربة وحدة بالكتبة ديال صاحب المشروع الأول وبالتصاور ديالو، فمشروع تجربة عند الإدارة (المشروع ديالو ما كيتقاسش)
    const { setting, setSetting } = require('../db');
    const src = q.get('SELECT * FROM wakala_projects WHERE id = 1');
    const adm = q.get("SELECT id FROM users WHERE role = 'admin' ORDER BY id LIMIT 1");
    if (src && adm && setting('wakala_test_text_1') !== 'done') {
      setSetting('wakala_test_text_1', 'done');
      const tid = Number(q.run("INSERT INTO wakala_projects(user_id, niche, business_name, city, description, questions, stage) VALUES (?,?,?,?,?,'[]','questions')",
        adm.id, '', 'تجربة Claude: ' + src.business_name, '', 'انا محل تجاري ف دار بيضء و تا نبيع دوك الموديلات لي سيفطت ليك ت الحوايج').lastInsertRowid);
      q.run("INSERT INTO wakala_files(project_id, kind, file, mime, size) SELECT ?, kind, file, mime, size FROM wakala_files WHERE project_id = ? AND kind = 'photo'", tid, src.id);
      console.log('wakala test project', tid);
      analyze(tid);
    }
    // تجربة لكل نوع ديال الكليان (مشاريع تجربة عند الإدارة)
    if (adm && setting('wakala_test_types_1') !== 'done') {
      setSetting('wakala_test_types_1', 'done');
      const T = [
        ['doc', 'عيادة الدكتورة سلمى', 'الرباط', 'أنا الدكتورة سلمى، عندي عيادة ديال طب الأسنان فالرباط، أكدال. كندير تبييض الأسنان، التقويم وزراعة الأسنان. بغيت سيت فين الناس يشوفو الخدمات ويحجزو موعد.'],
        ['cafe', 'دار الأتاي', 'مراكش', 'عندنا مقهى ومطعم صغير فمراكش، فجليز، سميتو دار الأتاي. كنقدمو الفطور المغربي، الطاجين والعصاير. بغينا سيت فيه المنيو، والناس يطلبو ليفريزون ولا يحجزو طابلة.'],
        ['hotel', 'رياض النور', 'فاس', 'عندي رياض فالمدينة القديمة ديال فاس، فيه 8 ديال البيوت، سميتو رياض النور. الضيوف كيجيو أكثر من فرنسا وإسبانيا. بغيت سيت باش يحجزو عندي نيشان بلا Booking.'],
        ['serv', 'نقاء طنجة للتنظيف', 'طنجة', 'عندنا شركة ديال التنظيف فطنجة، كننقيو الشقق، المكاتب، ومن بعد البني. عندنا فريق ديال 6 ديال الخدامين. بغينا سيت باش الكليان يطلبو devis.'],
        ['coop', 'تعاونية أركان تارودانت', 'تارودانت', 'حنا تعاونية ديال العيالات فتارودانت، كنصاوبو زيت الأركان، الأملو والعسل. بغينا ستور باش نبيعو فالمغرب وبرا.'],
      ];
      for (const [niche, name, city, desc] of T) {
        const tid = Number(q.run("INSERT INTO wakala_projects(user_id, niche, business_name, city, description, questions, stage) VALUES (?,?,?,?,?,'[]','questions')",
          adm.id, niche, 'تجربة Claude: ' + name, city, desc).lastInsertRowid);
        console.log('wakala test project', tid, niche);
        analyze(tid);
      }
    }
    q.run("UPDATE wakala_projects SET research = replace(research, 'ستور Shopify', 'ستور أونلاين') WHERE research LIKE '%Shopify%'");
    // بحث حقيقي واحد على التعاونية ديال التجربة (وافق عليه صاحب المشروع 2026-12-23 20:33)
    if (setting('wakala_research_coop_1') !== 'done') {
      const co = q.get("SELECT id FROM wakala_projects WHERE niche = 'coop' AND business_name LIKE 'تجربة Claude:%' AND analysis_status = 'done' ORDER BY id LIMIT 1");
      if (co) { setSetting('wakala_research_coop_1', 'done'); console.log('wakala research run', co.id); research(co.id, true); }
    }
  } catch (e) { console.error('wakala report', e.message); }
}, 5000).unref();

// ═════════ الصفحات ═════════
const r = express.Router();
const STATIC = path.join(__dirname, '..', '..', 'public', 'wakala');
const page = fs.readFileSync(path.join(STATIC, 'index.html'), 'utf8');

function shell(req, title, inner) {
  return `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${h(title)} · وكالة AI</title><meta name="robots" content="noindex">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;700&family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/static/wakala/style.css?v=${VER}"></head><body class="authp">
<div class="glow" aria-hidden="true"></div>
<header class="top"><div class="navp"><a class="logo" href="/wakala">${LOGO}وكالة AI</a><div class="end"><a class="btn line sm" href="/wakala">الصفحة الأولى</a></div></div></header>
<main class="wrap auth">${inner}</main></body></html>`;
}
const LOGO = '<svg viewBox="0 0 16 26" aria-hidden="true"><rect x="0" y="9" width="3" height="8" rx="1.5"/><rect x="4.3" y="4" width="3" height="18" rx="1.5"/><rect x="8.6" y="0" width="3" height="26" rx="1.5"/><rect x="12.9" y="7" width="3" height="12" rx="1.5"/></svg>';
const msg = req => req.query.err ? `<p class="alert" role="alert">${h(req.query.err)}</p>` : req.query.ok ? `<p class="okmsg">${h(req.query.ok)}</p>` : '';

r.get('/wakala', (req, res) => {
  const me = req.user ? { id: req.user.id, name: req.user.name, role: req.user.role, company: req.user.company || '' } : null;
  res.setHeader('Cache-Control', 'no-store');
  res.send(page
    .replace('<!--CSRF-->', `<meta name="csrf" content="${h(req.csrf || '')}">`)
    .replace('<!--ME-->', `<script id="me" type="application/json">${JSON.stringify(me).replace(/</g, '\\u003c')}</script>`)
    .replace(/\{\{V\}\}/g, VER));
});
r.get('/wakala/', (req, res) => res.redirect('/wakala'));

r.get('/wakala/join', (req, res) => {
  if (isWakala(req.user)) return res.redirect('/wakala#app');
  res.send(shell(req, 'صاوب حساب', `<section class="card authc"><h1>صاوب الحساب ديالك</h1><p class="sub">حساب مجاني باش تعرّف بمشروعك وتتبع الخدمة ديالك.</p>${msg(req)}
<form method="post" action="/wakala/join">${csrfInput(req)}
<label class="f">سميتك<input name="name" required maxlength="80" autocomplete="name"></label>
<label class="f">سمية المشروع<input name="company" required maxlength="80"></label>
<label class="f">التليفون<input name="phone" required dir="ltr" inputmode="tel" maxlength="20" autocomplete="tel" placeholder="0600000000"></label>
<label class="f"><span>الإيميل <small>(اختياري)</small></span><input type="email" name="email" dir="ltr" maxlength="120" autocomplete="email"></label>
<label class="f"><span>كلمة السر <small>(8 حروف على الأقل)</small></span><input type="password" name="password" minlength="8" required autocomplete="new-password"></label>
<button class="btn block">صاوب الحساب</button></form>
<p class="alt">عندك حساب؟ <a href="/wakala/login">دخل</a></p></section>`));
});
r.post('/wakala/join', (req, res) => {
  const b = req.body || {};
  const back = '/wakala/join';
  const name = clip(b.name, 80), company = clip(b.company, 80);
  const email = clip(b.email, 120).toLowerCase() || null;
  if (!name || !company || !b.phone || String(b.password || '').length < 8) return redirectMsg(res, back, 'عمّر كاع الخانات، وكلمة السر 8 حروف على الأقل', true);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return redirectMsg(res, back, 'الإيميل ماشي صحيح', true);
  const phone = L.normPhone(b.phone);
  if (!/\d{6,}/.test(phone)) return redirectMsg(res, back, 'رقم التليفون ماشي صحيح', true);
  if (q.get('SELECT id FROM users WHERE (email IS NOT NULL AND email = ? COLLATE NOCASE) OR phone = ?', email || '', phone))
    return redirectMsg(res, back, 'هاد الإيميل ولا التليفون مستعمل. دخل بالحساب ديالك.', true);
  const ins = q.run("INSERT INTO users(role, kind, country, name, company, phone, email, password_hash, status) VALUES ('client','wakala','MA',?,?,?,?,?,'active')",
    name, company, phone, email, hashPassword(b.password));
  L.notifyRole('admin', 'كليان جديد فالوكالة', `${name} · ${company}`, '/admin/wakala');
  if (req.user) destroySession(req, res);
  createSession(res, Number(ins.lastInsertRowid), req.secure);
  res.redirect(303, '/wakala#app');
});

r.get('/wakala/login', (req, res) => {
  if (isWakala(req.user)) return res.redirect(DASH().hasDash(req.user) ? '/wakala/dashboard' : '/wakala#app');
  res.send(shell(req, 'دخول', `<section class="card authc"><h1>دخل للحساب ديالك</h1><p class="sub">تابع المشروع ديالك وطلب التعديلات.</p>${msg(req)}
<form method="post" action="/wakala/login">${csrfInput(req)}
<label class="f">التليفون ولا الإيميل<input name="login" required dir="ltr" autocomplete="username"></label>
<label class="f">كلمة السر<input type="password" name="password" required autocomplete="current-password"></label>
<button class="btn block">دخول</button></form>
<p class="alt">ما عندكش حساب؟ <a href="/wakala/join">صاوب حساب</a></p></section>`));
});
const tries = new Map();
r.post('/wakala/login', (req, res) => {
  const nx = /^\/wakala\/s\/[\w-]{1,80}\/admin$/.test(String((req.body || {}).next || '')) ? String(req.body.next) : '';
  const back = nx ? nx + '/login' : '/wakala/login';
  const t = tries.get(req.ip) || { n: 0, at: Date.now() };
  if (Date.now() - t.at > 15 * 60e3) { t.n = 0; t.at = Date.now(); }
  if (t.n >= 10) return nx ? res.redirect(303, back + '?err=' + encodeURIComponent('محاولات كثيرة، أعد المحاولة بعد 15 دقيقة')) : redirectMsg(res, '/wakala/login', 'محاولات بزاف، عاود من بعد 15 دقيقة', true);
  const login = clip((req.body || {}).login, 120);
  const ph = /\d/.test(login) && !login.includes('@') ? L.normPhone(login) : '';
  const u = q.get('SELECT * FROM users WHERE email = ? COLLATE NOCASE', login) || (ph ? q.get('SELECT * FROM users WHERE phone = ?', ph) : null);
  if (!u || !verifyPassword(req.body.password, u.password_hash)) { t.n++; tries.set(req.ip, t); return nx ? res.redirect(303, back + '?err=' + encodeURIComponent('المعلومات غير صحيحة')) : redirectMsg(res, '/wakala/login', 'المعلومات غالطة', true); }
  if (u.status !== 'active') return nx ? res.redirect(303, back + '?err=' + encodeURIComponent('الحساب موقوف')) : redirectMsg(res, '/wakala/login', 'الحساب موقوف، تواصل مع الوكالة', true);
  tries.delete(req.ip);
  if (req.user) destroySession(req, res);
  createSession(res, u.id, req.secure);
  if (nx) return res.redirect(303, nx);
  res.redirect(303, u.role === 'client' ? (DASH().hasDash(u) ? '/wakala/dashboard' : '/wakala#app') : u.role === 'admin' ? '/admin/wakala' : '/');
});
r.post('/wakala/logout', (req, res) => { destroySession(req, res); const nx = /^\/wakala\/s\/[\w-]{1,80}\/admin$/.test(String((req.body || {}).next || '')) ? String(req.body.next) : ''; res.redirect(303, nx ? nx + '/login' : '/wakala'); });

// ═════════ API ديال الكليان ═════════
const api = express.Router();
api.use((req, res, next) => {
  if (!isWakala(req.user)) return res.status(401).json({ ok: false, error: 'دخل للحساب ديالك أولا' });
  next();
});
const own = (req, id) => q.get('SELECT * FROM wakala_projects WHERE id = ? AND user_id = ?', Number(id) || 0, req.user.id);
const fileUrl = f => `/wakala/file/${f.id}`;
function projectOut(p) {
  const files = q.all('SELECT id, kind, mime FROM wakala_files WHERE project_id = ? ORDER BY id', p.id);
  return {
    id: p.id, niche: p.niche, business_name: p.business_name, city: p.city, phone: p.phone, description: p.description,
    questions: json(p.questions, []), answers: json(p.answers, {}), stage: p.stage, created_at: p.created_at,
    has_audio: files.some(f => f.kind === 'audio'), photos: files.filter(f => f.kind === 'photo').length,
    changes: q.get('SELECT COUNT(*) n FROM wakala_changes WHERE project_id = ?', p.id).n,
    analysis: json(p.analysis, null), analysis_status: running.has(p.id) ? 'pending' : (p.analysis_status || null),
    research: json(p.research, null), research_status: running.has('r' + p.id) ? 'pending' : (p.research_status || (researchOn() ? null : 'off')),
    transcript_status: p.transcript_status || null, has_speech: p.transcript_status === 'browser' && !!p.transcript,
    store: (() => { try { const st = q.get("SELECT slug FROM wakala_stores WHERE project_id = ? AND status = 'live'", p.id); return st ? '/wakala/s/' + st.slug : null; } catch { return null; } })(),
  };
}
const dropFiles = list => (list || []).forEach(f => fs.rm(f.path, () => {}));

api.get('/state', (req, res) => {
  const p = q.get('SELECT * FROM wakala_projects WHERE user_id = ? ORDER BY id DESC LIMIT 1', req.user.id);
  // المشاريع اللي ما تفهماتش (قدام ولا تقطع السيرفر): كنعاودو
  if (p && (!p.analysis_status || p.analysis_status === 'pending') && !running.has(p.id)) analyze(p.id);
  res.json({ ok: true, project: p ? projectOut(q.get('SELECT * FROM wakala_projects WHERE id = ?', p.id)) : null });
});
api.post('/project', upload.fields([{ name: 'audio', maxCount: 1 }, { name: 'photos', maxCount: 12 }]), (req, res) => {
  const b = req.body || {}, fl = req.files || {};
  const all = [...(fl.audio || []), ...(fl.photos || [])];
  const name = clip(b.business_name, 120);
  if (!name) { dropFiles(all); return res.status(400).json({ ok: false, error: 'كتب سمية المشروع' }); }
  const said = clip(b.transcript, 8000);
  if (!all.length && !clip(b.description, 4000) && !said) return res.status(400).json({ ok: false, error: 'سجل أوديو، زيد تصاور ولا كتب شي حاجة على مشروعك' });
  const qs = json(b.questions, []).filter(x => typeof x === 'string').slice(0, 6).map(x => x.slice(0, 300));
  const ins = q.run("INSERT INTO wakala_projects(user_id, niche, business_name, city, phone, description, questions, stage) VALUES (?,?,?,?,?,?,?,'questions')",
    req.user.id, NICHES[b.niche] ? b.niche : '', name, clip(b.city, 80), clip(b.phone, 20), clip(b.description, 4000), JSON.stringify(qs));
  const id = Number(ins.lastInsertRowid);
  if (said) q.run("UPDATE wakala_projects SET transcript = ?, transcript_status = 'browser' WHERE id = ?", said, id);
  for (const f of fl.audio || []) q.run('INSERT INTO wakala_files(project_id, kind, file, mime, size) VALUES (?,?,?,?,?)', id, 'audio', f.filename, f.mimetype, f.size);
  for (const f of fl.photos || []) q.run('INSERT INTO wakala_files(project_id, kind, file, mime, size) VALUES (?,?,?,?,?)', id, 'photo', f.filename, f.mimetype, f.size);
  L.notifyRole('admin', 'مشروع جديد فالوكالة', `${name} · ${req.user.name}`, '/admin/wakala/' + id);
  analyze(id);
  res.json({ ok: true, project: projectOut(own(req, id)) });
});
api.post('/analyze', express.json({ limit: '10kb' }), (req, res) => {
  const p = own(req, (req.body || {}).id);
  if (!p) return res.status(404).json({ ok: false, error: 'المشروع ما لقيناهش' });
  if (p.analysis_status === 'failed' || p.analysis_status === 'nokey' || !p.analysis_status) analyze(p.id);
  res.json({ ok: true, project: projectOut(own(req, p.id)) });
});
api.post('/research', express.json({ limit: '10kb' }), (req, res) => {
  const p = own(req, (req.body || {}).id);
  if (!p) return res.status(404).json({ ok: false, error: 'المشروع ما لقيناهش' });
  if (p.analysis_status !== 'done') return res.status(400).json({ ok: false, error: 'خاص الفهم ديال المشروع يسالي أولا' });
  if (p.research_status !== 'done' && p.research_status !== 'pending') research(p.id);
  res.json({ ok: true, project: projectOut(own(req, p.id)) });
});
api.post('/answers', express.json({ limit: '200kb' }), (req, res) => {
  const p = own(req, (req.body || {}).id);
  if (!p) return res.status(404).json({ ok: false, error: 'المشروع ما لقيناهش' });
  const a = {}; for (const [k, v] of Object.entries((req.body || {}).answers || {}).slice(0, 10)) a[String(k).slice(0, 4)] = clip(v, 2000);
  q.run("UPDATE wakala_projects SET answers = ?, stage = CASE WHEN stage IN ('intake','questions') THEN 'research' ELSE stage END, updated_at = datetime('now') WHERE id = ?", JSON.stringify(a), p.id);
  res.json({ ok: true, project: projectOut(own(req, p.id)) });
});
api.post('/change', upload.single('audio'), (req, res) => {
  const p = own(req, (req.body || {}).id);
  if (!p) { dropFiles(req.file ? [req.file] : []); return res.status(404).json({ ok: false, error: 'المشروع ما لقيناهش' }); }
  const m = clip((req.body || {}).message, 2000);
  if (!m && !req.file) return res.status(400).json({ ok: false, error: 'كتب الطلب ولا سجل أوديو' });
  let fid = null;
  if (req.file) fid = Number(q.run('INSERT INTO wakala_files(project_id, kind, file, mime, size) VALUES (?,?,?,?,?)', p.id, 'change', req.file.filename, req.file.mimetype, req.file.size).lastInsertRowid);
  q.run('INSERT INTO wakala_changes(project_id, message, file_id) VALUES (?,?,?)', p.id, m || null, fid);
  L.notifyRole('admin', 'طلب تعديل فالوكالة', `${p.business_name}: ${m || 'رسالة صوتية'}`.slice(0, 140), '/admin/wakala/' + p.id);
  res.json({ ok: true });
});
api.use((err, req, res, next) => res.status(400).json({ ok: false, error: err.code === 'LIMIT_FILE_SIZE' ? 'ملف كبير بزاف (أكثر من 25 ميغا)' : 'ما تسجلش، عاود جرب' }));
r.use('/wakala/api', api);

// الملفات: غير مول المشروع ولا الإدارة
r.get('/wakala/file/:id', (req, res) => {
  if (!req.user) return res.status(401).end();
  const f = q.get('SELECT f.*, p.user_id FROM wakala_files f JOIN wakala_projects p ON p.id = f.project_id WHERE f.id = ?', Number(req.params.id) || 0);
  if (!f || (req.user.role !== 'admin' && f.user_id !== req.user.id)) return res.status(404).end();
  res.setHeader('Cache-Control', 'private, max-age=3600');
  if (f.mime) res.type(f.mime);
  res.sendFile(path.join(UP, path.basename(f.file)));
});

// ═════════ الإدارة: نفس لوحة تاجر ═════════
const admin = express.Router();
admin.use(requireRole('admin'));
const CSS = `<style>.wk-st{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px;margin-bottom:14px}.wk-st .card{margin:0}.wk-st b{font-size:26px;display:block}
.wk-th{display:grid;grid-template-columns:repeat(auto-fill,minmax(96px,1fr));gap:8px}.wk-th img{width:100%;aspect-ratio:1;object-fit:cover;border-radius:10px;display:block}
.wk-ol{margin:6px 0;padding-inline-start:20px}.wk-ol li{margin-bottom:8px}.wk-mute{color:#6b7280;font-size:13px}audio{max-width:100%}</style>`;
admin.get('/', (req, res) => {
  const list = q.all(`SELECT p.*, u.name uname, u.phone uphone,
    (SELECT COUNT(*) FROM wakala_changes c WHERE c.project_id = p.id) nch,
    (SELECT COUNT(*) FROM wakala_files f WHERE f.project_id = p.id AND f.kind = 'audio') naud
    FROM wakala_projects p JOIN users u ON u.id = p.user_id ORDER BY p.id DESC LIMIT 300`);
  const clients = q.get("SELECT COUNT(*) n FROM users WHERE role = 'client' AND kind = 'wakala'").n;
  const rows = list.map(p => [`<a href="/admin/wakala/${p.id}"><b>${h(p.business_name)}</b></a><br><span class="wk-mute">${h(p.uname)} · <span dir="ltr">${h(p.uphone || '')}</span></span>`,
    h(NICHES[p.niche] || '—'), h(STAGES[p.stage] || p.stage), p.nch, `<span class="wk-mute">${h(p.created_at)}</span>`]);
  res.send(layout(req, 'الوكالة', `${CSS}<h1>الوكالة</h1><p class="wk-mute">الكليان اللي تسجلو من <a href="/wakala" target="_blank" rel="noopener">واجهة الوكالة</a> والمشاريع ديالهم.</p>
  <div class="wk-st"><div class="card"><b>${clients}</b>حسابات</div><div class="card"><b>${list.length}</b>مشاريع</div><div class="card"><b>${list.reduce((a, p) => a + p.nch, 0)}</b>طلبات تعديل</div></div>
  <div class="card">${table(['المشروع', 'المجال', 'فين وصل', 'تعديلات', 'تسجل'], rows, 'مازال حتى مشروع.')}</div>${DASH().adminSettingsCard(req)}`));
});
admin.get('/:id', (req, res, next) => {
  const p = q.get('SELECT p.*, u.name uname, u.phone uphone, u.email uemail FROM wakala_projects p JOIN users u ON u.id = p.user_id WHERE p.id = ?', Number(req.params.id) || 0);
  if (!p) return next();
  const files = q.all('SELECT * FROM wakala_files WHERE project_id = ? ORDER BY id', p.id);
  const changes = q.all('SELECT c.*, f.id fid FROM wakala_changes c LEFT JOIN wakala_files f ON f.id = c.file_id WHERE c.project_id = ? ORDER BY c.id DESC', p.id);
  const qs = json(p.questions, []), ans = json(p.answers, {});
  const aud = files.filter(f => f.kind === 'audio'), ph = files.filter(f => f.kind === 'photo');
  res.send(layout(req, p.business_name, `${CSS}<p><a href="/admin/wakala">← كاع المشاريع</a></p><h1>${h(p.business_name)}</h1>
  <p class="wk-mute">${h(NICHES[p.niche] || '')} · ${h(p.city || '')} · ${h(p.uname)} · <span dir="ltr">${h(p.uphone || '')}</span> ${p.uemail ? '· <span dir="ltr">' + h(p.uemail) + '</span>' : ''}</p>
  <div class="card"><form method="post" action="/admin/wakala/${p.id}/stage" class="form" style="max-width:320px">${csrfInput(req)}
  <label>المرحلة<select name="stage">${Object.entries(STAGES).map(([k, v]) => `<option value="${k}"${p.stage === k ? ' selected' : ''}>${v}</option>`).join('')}</select></label><button class="btn">حفظ</button></form>
  <form method="post" action="/admin/wakala/${p.id}/analyze" style="margin-top:10px">${csrfInput(req)}<button class="btn ghost">عاود الفهم بالـ AI</button></form></div>
  ${(() => { const a = json(p.analysis, null); return a ? `<div class="card"><h3>شنو فهم الـ AI</h3><p>${h(a.understood)}</p><p class="wk-mute">${h(a.business_type)}${a.sells && a.sells.length ? ' · ' + h(a.sells.join('، ')) : ''}${a.goal ? ' · ' + h(a.goal) : ''}</p></div>` : `<div class="card"><h3>شنو فهم الـ AI</h3><p class="wk-mute">${h({ pending: 'كيخدم…', failed: 'ما خدمش: ' + (p.analysis_error || ''), nokey: 'خاص ANTHROPIC_API_KEY' }[p.analysis_status] || 'مازال')}</p></div>`; })()}
  ${(() => { const r = json(p.research, null); return r ? `<div class="card"><h3>البحث على المنافسين</h3><p>${h(r.summary)}</p><ol class="wk-ol">${r.competitors.map(c => `<li><a href="${h(c.url)}" target="_blank" rel="noopener noreferrer">${h(c.name)}</a> <span class="wk-mute">${h(c.country)}</span><br>${h(c.strong)}</li>`).join('')}</ol></div>` : `<div class="card"><h3>البحث على المنافسين</h3><p class="wk-mute">${h({ pending: 'كيخدم…', failed: 'ما خدمش: ' + (p.research_error || ''), off: 'مسدود حتى توافق على الثمن' }[p.research_status] || 'مازال')}</p><form method="post" action="/admin/wakala/${p.id}/research">${csrfInput(req)}<button class="btn ghost">دير البحث</button></form></div>`; })()}
  ${(() => { const st = q.get('SELECT id, slug, status FROM wakala_stores WHERE project_id = ?', p.id); return st ? `<div class="card"><h3>الستور</h3><p><a href="/wakala/s/${h(st.slug)}" target="_blank" rel="noopener">/wakala/s/${h(st.slug)}</a> · ${st.status === 'live' ? 'منشور' : 'مخبي'} · ${q.get('SELECT COUNT(*) n FROM wakala_orders WHERE store_id = ?', st.id).n} طلبات</p><p><a class="btn ghost" href="/admin/wakala/store/${st.id}">التحكم فالستور والطلبات</a></p></div>` : ''; })()}
  ${DASH().adminCard(req, p)}
  ${p.description ? `<div class="card"><h3>الكتبة</h3><p>${h(p.description)}</p></div>` : ''}
  ${p.transcript ? `<div class="card"><h3>الأوديو بالكتبة</h3><p>${h(p.transcript)}</p></div>` : ''}
  ${aud.length ? `<div class="card"><h3>الأوديو</h3>${aud.map(f => `<audio controls preload="none" src="/wakala/file/${f.id}"></audio>`).join('')}</div>` : ''}
  ${ph.length ? `<div class="card"><h3>التصاور (${ph.length})</h3><div class="wk-th">${ph.map(f => `<a href="/wakala/file/${f.id}" target="_blank" rel="noopener"><img src="/wakala/file/${f.id}" alt="" loading="lazy"></a>`).join('')}</div></div>` : ''}
  ${qs.length ? `<div class="card"><h3>الأسئلة والأجوبة</h3><ol class="wk-ol">${qs.map((x, i) => `<li><span class="wk-mute">${h(x)}</span><br>${h(ans[i] || '—')}</li>`).join('')}</ol></div>` : ''}
  <div class="card"><h3>طلبات التعديل (${changes.length})</h3>${changes.length ? `<ul class="wk-ol">${changes.map(c => `<li><span class="wk-mute">${h(c.created_at)}</span><br>${c.message ? h(c.message) : ''}${c.fid ? `<audio controls preload="none" src="/wakala/file/${c.fid}"></audio>` : ''}</li>`).join('')}</ul>` : '<p class="wk-mute">والو</p>'}</div>`));
});
admin.post('/:id/analyze', (req, res) => {
  const id = Number(req.params.id) || 0;
  if (!q.get('SELECT id FROM wakala_projects WHERE id = ?', id)) return redirectMsg(res, '/admin/wakala', 'المشروع ما لقيناهش', true);
  q.run("UPDATE wakala_projects SET analysis_status = NULL WHERE id = ?", id);
  analyze(id);
  redirectMsg(res, '/admin/wakala/' + id, 'الـ AI كيعاود يفهم المشروع، جدد الصفحة من بعد شي ثواني');
});
admin.post('/:id/research', (req, res) => {
  const id = Number(req.params.id) || 0;
  if (!researchOn()) return redirectMsg(res, '/admin/wakala/' + id, 'البحث مسدود حتى توافق على الثمن', true);
  q.run("UPDATE wakala_projects SET research_status = NULL WHERE id = ?", id);
  research(id);
  redirectMsg(res, '/admin/wakala/' + id, 'البحث بدا، جدد الصفحة من بعد دقيقة ولا جوج');
});
admin.post('/:id/stage', (req, res) => {
  const id = Number(req.params.id) || 0;
  if (!STAGES[req.body.stage]) return redirectMsg(res, '/admin/wakala/' + id, 'مرحلة ماشي صحيحة', true);
  q.run("UPDATE wakala_projects SET stage = ?, updated_at = datetime('now') WHERE id = ?", req.body.stage, id);
  audit(req.user.id, 'wakala_stage', { id, stage: req.body.stage });
  redirectMsg(res, '/admin/wakala/' + id, 'تبدلات المرحلة');
});

module.exports = { router: r, admin, STAGES };
