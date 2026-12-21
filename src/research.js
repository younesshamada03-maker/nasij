'use strict';
// ملف المشروع + وكيل البحث.
// ملف المشروع كيتعمر مرة وحدة، وكل وكيل كيخدم منو.
// وكيل البحث (Apify): كيلقى الإعلانات اللي خدامة دابا فـ Meta Ad Library (مكررة وجداد)،
// والفيديوهات اللي طلعات فـ TikTok هاد الأيام، و3 سيتات ديال المنافسين من روابط الإعلانات.
// كنحفظو غير الروابط والأرقام كمرجع للوكلاء، وما كنعاودوش ننشرو حتى حاجة ديال ناس آخرين.
const { db, q, setting, audit } = require('./db');
const E = require('./engine');
const AI = require('./ai');
const H = require('./health');
const R = require('./radar');

db.exec(`
CREATE TABLE IF NOT EXISTS projects (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  wing TEXT NOT NULL DEFAULT 'agency',
  name TEXT NOT NULL,
  niche TEXT,
  description TEXT,
  offer TEXT,
  price TEXT,
  cities TEXT,
  whatsapp TEXT,
  website TEXT,
  instagram TEXT,
  tone TEXT,
  lang TEXT NOT NULL DEFAULT 'darija',
  colors TEXT,
  keywords TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_projects_owner ON projects(owner_id);
CREATE TABLE IF NOT EXISTS research_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  run_id INTEGER NOT NULL REFERENCES runs(id) ON DELETE CASCADE,
  project_id INTEGER REFERENCES projects(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  source TEXT NOT NULL,
  title TEXT,
  text TEXT,
  url TEXT,
  thumb TEXT,
  video TEXT,
  site TEXT,
  views INTEGER, likes INTEGER, dups INTEGER, age_days REAL,
  score INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_research_run ON research_items(run_id);
`);

const env = k => (process.env[k] || '').trim();
const WINGS = { agency: 'صاحب مشروع أو خدمة', coop: 'تعاونية ولا منتج طبيعي', affiliate: 'تاجر أفيلييت (الكتالوغ)' };
const MARKETS = { US: 'أمريكا', GB: 'بريطانيا', FR: 'فرنسا', TR: 'تركيا', AE: 'الإمارات', SA: 'السعودية', MA: 'المغرب' };
// تقدير الثمن قبل الضغط (Apify كيحسب على كل نتيجة)
const COST = { meta: () => R.COST_PER_AD, tiktok: () => Number(setting('tiktok_cost_per_item')) || 0.005 };
const PER_KW = 20, MAX_KW = 4;

function estimate({ keywords = MAX_KW, metaPer = PER_KW, tiktokPer = PER_KW } = {}) {
  // TikTok: 0.0037 للنتيجة + 0.0013 لفلتر التاريخ (الخطة المجانية ديال Apify)، و0.001 لكل تشغيل
  const usd = keywords * metaPer * COST.meta() + keywords * tiktokPer * COST.tiktok() + 0.002;
  return Math.round(usd * 100) / 100;
}
const projectsOf = uid => q.all('SELECT * FROM projects WHERE owner_id = ? ORDER BY id DESC', uid);
const projectOf = (uid, id) => q.get('SELECT * FROM projects WHERE id = ? AND owner_id = ?', Number(id) || 0, uid);

function saveProject(uid, b, id = null) {
  const f = k => String(b[k] || '').trim().slice(0, k === 'description' || k === 'offer' ? 1500 : 300) || null;
  if (!f('name')) throw new Error('كتب سمية المشروع');
  const wing = WINGS[b.wing] ? b.wing : 'agency';
  const vals = [wing, f('name'), f('niche'), f('description'), f('offer'), f('price'), f('cities'), f('whatsapp'), f('website'), f('instagram'), f('tone'), ['darija', 'ar', 'fr', 'en'].includes(b.lang) ? b.lang : 'darija', f('colors'), f('keywords')];
  if (id) {
    const p = projectOf(uid, id); if (!p) throw new Error('المشروع ما كاينش');
    q.run(`UPDATE projects SET wing=?, name=?, niche=?, description=?, offer=?, price=?, cities=?, whatsapp=?, website=?, instagram=?, tone=?, lang=?, colors=?, keywords=?, updated_at=datetime('now') WHERE id = ?`, ...vals, p.id);
    return p.id;
  }
  const nid = Number(q.run(`INSERT INTO projects(wing, name, niche, description, offer, price, cities, whatsapp, website, instagram, tone, lang, colors, keywords, owner_id) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`, ...vals, uid).lastInsertRowid);
  audit(uid, 'project_created', { id: nid });
  return nid;
}

async function apify(actor, body, limitNote) {
  if (!env('APIFY_TOKEN')) { const e = new Error('ما كاينش APIFY_TOKEN فإعدادات Render. خاصو يتزاد باش وكيل البحث يخدم.'); e.final = true; throw e; }
  const res = await fetch(`${env('APIFY_API_BASE') || 'https://api.apify.com/v2'}/acts/${encodeURIComponent(actor)}/run-sync-get-dataset-items?timeout=280&clean=true`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${env('APIFY_TOKEN')}` }, body: JSON.stringify(body),
  });
  if (!res.ok) {
    const t = await res.text().catch(() => '');
    const raw = `(${res.status}) ${t.slice(0, 200)}`;
    H.report('apify', raw);
    const e = new Error(H.plain('apify', raw)); e.final = H.fatal(raw); throw e;
  }
  const items = await res.json().catch(() => []);
  return Array.isArray(items) ? items : [];
}

const pick = (o, ...keys) => { for (const k of keys) { const v = k.split('.').reduce((x, y) => (x == null ? x : x[y]), o); if (v != null && v !== '') return v; } return null; };
const httpsOnly = u => (typeof u === 'string' && /^https:\/\//.test(u) ? u : null);
function siteOf(u) { try { const x = new URL(u); return /(facebook|instagram|fb|wa\.me|whatsapp|tiktok|google|linktr|t\.me)/i.test(x.hostname) ? null : x.hostname.replace(/^www\./, ''); } catch { return null; } }

function normTikTok(v) {
  const created = Number(pick(v, 'createTime')) || Date.parse(pick(v, 'createTimeISO') || '') / 1000 || 0;
  return {
    title: String(pick(v, 'text', 'desc') || '').slice(0, 300),
    url: httpsOnly(pick(v, 'webVideoUrl', 'url')),
    thumb: httpsOnly(pick(v, 'videoMeta.coverUrl', 'covers.default', 'coverUrl')),
    views: Number(pick(v, 'playCount', 'stats.playCount')) || 0,
    likes: Number(pick(v, 'diggCount', 'stats.diggCount')) || 0,
    age: created ? (Date.now() / 1000 - created) / 86400 : null,
    author: String(pick(v, 'authorMeta.name', 'author.uniqueId') || ''),
  };
}

function steps() {
  return [
    { key: 'plan', label: 'كنفهم المشروع ديالك ونختار كلمات البحث', attempts: 3, run: async ctx => {
      const p = q.get('SELECT * FROM projects WHERE id = ?', ctx.input.project_id);
      const own = String(ctx.input.keywords || p.keywords || '').split(/[\n,،]+/).map(s => s.trim()).filter(Boolean);
      if (own.length) { ctx.save({ keywords: own.slice(0, MAX_KW) }); return { say: `غادي نقلبو بـ: ${own.slice(0, MAX_KW).join('، ')}` }; }
      const ans = ctx.answer('kw');
      if (ans) { const k = String(ans).split(/[\n,،]+/).map(s => s.trim()).filter(Boolean).slice(0, MAX_KW); ctx.save({ keywords: k }); return { say: `غادي نقلبو بـ: ${k.join('، ')}` }; }
      try {
        const j = await AI.askJson(`مشروع: ${p.name}\nالمجال: ${p.niche || '—'}\nالوصف: ${p.description || '—'}\nالسوق اللي غادي نقلبو فيه: ${MARKETS[ctx.input.market] || ctx.input.market}
أعطيني ${MAX_KW} كلمات بحث قصيرة باللغة ديال داك السوق (للإنجليزية فأمريكا)، كيستعملوها الناس اللي كيبيعو نفس الحاجة فالإعلانات وفـ TikTok. JSON فقط: {"keywords":["..."]}`, 600,
        'أنت باحث سوق. أجب بكائن JSON واحد فقط.');
        const k = (j.keywords || []).map(s => String(s).trim()).filter(Boolean).slice(0, MAX_KW);
        if (!k.length) throw new Error('ما رجعش كلمات');
        ctx.save({ keywords: k });
        return { say: `Claude اختار: ${k.join('، ')}` };
      } catch (e) {
        if (!e.final && ctx.attempt < 3) throw e;
        return { ask: { id: 'kw', question: `${e.message} كتب ليا كلمات البحث بيدك (مفصولين بفاصلة) فالخانة ديال المشروع، ولا ضغط «كمل» باش نقلبو بالمجال ديال المشروع.`, options: [[p.niche || p.name, 'كمل بالمجال ديال المشروع']] } };
      }
    } },
    { key: 'meta', label: 'كنقلب على الإعلانات اللي خدامة دابا فـ Meta', attempts: 2, run: async ctx => {
      const k = ctx.data.keywords, days = ctx.input.days;
      const items = await apify(setting('radar_actor') || 'apify~facebook-ads-scraper', {
        startUrls: k.map(w => ({ url: R.libraryUrl(ctx.input.market, w), userData: { keyword: w } })),
        resultsLimit: PER_KW, activeStatus: 'active', sorting: 'relevancy_monthly_grouped', onlyAdsNewerThan: `${days} days`,
      });
      const niche = { max_age_days: days, min_duplicates: 2 };
      const ads = items.map(R.normalize).map(a => ({ ...a, ...R.score(a, niche) })).filter(a => a.id).sort((x, y) => y.score - x.score).slice(0, 15);
      for (const a of ads) q.run(`INSERT INTO research_items(run_id, project_id, kind, source, title, text, url, thumb, video, site, dups, age_days, score) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        ctx.run.id, ctx.input.project_id, 'ad', 'meta', a.page || a.title, a.body, `https://www.facebook.com/ads/library/?id=${encodeURIComponent(a.id)}`, a.images[0] || null, a.video || null, siteOf(a.store), a.dups, a.age, a.score);
      return { detail: `${ads.length} إعلان`, say: ads.length ? `لقينا ${ads.length} إعلان خدام، أحسنهم مكرر ${ads[0].dups} مرات.` : 'ما لقينا حتى إعلان جديد بهاد الكلمات فهاد الأيام.' };
    } },
    { key: 'tiktok', label: 'كنقلب على الفيديوهات اللي طلعات فـ TikTok هاد الأيام', attempts: 2, run: async ctx => {
      const k = ctx.data.keywords, days = ctx.input.days;
      const items = await apify(setting('tiktok_actor') || 'clockworks~tiktok-scraper', { searchQueries: k, resultsPerPage: PER_KW, searchSection: '/video', videoSearchDateFilter: days <= 7 ? 'PAST_WEEK' : 'PAST_MONTH', shouldDownloadVideos: false, shouldDownloadCovers: false });
      const vids = items.map(normTikTok).filter(v => v.url && v.age != null && v.age <= days).sort((x, y) => y.views - x.views).slice(0, 15);
      for (const v of vids) q.run(`INSERT INTO research_items(run_id, project_id, kind, source, title, url, thumb, views, likes, age_days, score) VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
        ctx.run.id, ctx.input.project_id, 'video', 'tiktok', v.title, v.url, v.thumb, v.views, v.likes, Math.round(v.age * 10) / 10, null);
      return { detail: `${vids.length} فيديو`, say: vids.length ? `لقينا ${vids.length} فيديو فآخر ${days} أيام، الأول فيه ${vids[0].views.toLocaleString('en')} مشاهدة.` : `ما لقينا حتى فيديو طلع فآخر ${days} أيام بهاد الكلمات.` };
    } },
    { key: 'sites', label: 'كنختارو 3 ديال السيتات ديال المنافسين', attempts: 1, run: async ctx => {
      const rows = q.all("SELECT site, MAX(score) s, SUM(dups) d FROM research_items WHERE run_id = ? AND site IS NOT NULL GROUP BY site ORDER BY s DESC, d DESC LIMIT 3", ctx.run.id);
      for (const r of rows) q.run('INSERT INTO research_items(run_id, project_id, kind, source, title, url, site, score) VALUES (?,?,?,?,?,?,?,?)', ctx.run.id, ctx.input.project_id, 'site', 'meta', r.site, `https://${r.site}`, r.site, r.s);
      return { detail: `${rows.length} سيت`, say: rows.length ? `السيتات: ${rows.map(r => r.site).join('، ')}` : 'ما لقيناش سيتات (الإعلانات كتمشي لإنستغرام ولا واتساب).' };
    } },
  ];
}
E.define('research', { title: 'وكيل البحث', steps: steps() });

async function startResearch(user, b) {
  const p = projectOf(user.id, b.project_id);
  if (!p) throw new Error('ختار المشروع');
  const ap = await H.check('apify', { fresh: true });
  if (!ap.ok) throw new Error(ap.msg);
  const market = MARKETS[b.market] ? b.market : 'US';
  const days = [3, 7, 14].includes(Number(b.days)) ? Number(b.days) : 3;
  return E.start({ ownerId: user.id, kind: 'research', idemKey: String(b.idem || '').slice(0, 64) || null, title: `البحث · ${p.name}`, ref: { type: 'project', id: p.id },
    costEstimate: estimate(), input: { project_id: p.id, market, days, keywords: String(b.keywords || '').slice(0, 300) } });
}
const items = runId => q.all('SELECT * FROM research_items WHERE run_id = ? ORDER BY kind, COALESCE(views, 0) DESC, COALESCE(score, 0) DESC', runId);

module.exports = { WINGS, MARKETS, estimate, projectsOf, projectOf, saveProject, startResearch, items, normTikTok };
