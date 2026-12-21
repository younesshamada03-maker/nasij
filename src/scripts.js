'use strict';
// وكيل السكريبت (Claude): كياخد الفيديو الوينر (النص ديالو ولا الشرح اللي عطيتي) + ملف المشروع،
// وكيكتب سكريبت بالدارجة بنفس الفكرة والترتيب، بالنوع اللي طلبتي بالضبط (توعوي، فيرال، بيع) بلا زيادات.
// كيحيد بوحدو أي كلمة ولا ادعاء كيجيب رفض الإعلان ولا سد الحساب، وكيقول شنو حيد.
const { db, q, audit } = require('./db');
const E = require('./engine');
const AI = require('./ai');

db.exec(`
CREATE TABLE IF NOT EXISTS scripts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  run_id INTEGER REFERENCES runs(id) ON DELETE SET NULL,
  owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  project_id INTEGER REFERENCES projects(id) ON DELETE CASCADE,
  research_item_id INTEGER,
  type TEXT NOT NULL,
  seconds INTEGER NOT NULL,
  lang TEXT NOT NULL,
  json TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
`);

const TYPES = {
  awareness: ['توعوي', 'كيعلم الناس على المنتج ولا الموضوع (الفوائد، كيفاش كيتصاوب، الجودة). بلا عرض وبلا «اطلب دابا». فالأخير غير السمية ديال الماركة.'],
  viral: ['فيرال (أورغانيك)', 'كيتشارك ويتسجل: hook قوي فالثانية الأولى، معلومة مفاجئة، إيقاع سريع. بلا بيع مباشر. فالأخير سؤال ولا دعوة للتعليق.'],
  sales: ['إعلان بيع', 'كيبيع: hook، المشكل، الحل (المنتج)، الدليل الحقيقي من ملف المشروع، العرض والثمن، دعوة واضحة للطلب.'],
};
const LANG = { darija: 'الدارجة المغربية بحروف عربية', ar: 'العربية الفصحى البسيطة', fr: 'الفرنسية', en: 'الإنجليزية' };

const SYSTEM = `أنت كاتب سكريبتات إعلانات فيديو قصيرة (TikTok و Reels) خبير فالسوق المغربي والخليجي.
قواعد ما كتخرجش عليهم:
- كتكتب بالضبط النوع اللي طلب الزبون، بلا ما تزيد شي حاجة من نوع آخر.
- كتعاود الفكرة والترتيب ديال الفيديو المرجعي بكلامك، ما كتنسخش الجمل ديالو حرف بحرف.
- ما كتخترعش أرقام ولا آراء زبناء ولا شهادات ولا عدادات وهمية. كتستعمل غير المعلومات اللي فملف المشروع.
- كتحيد أي حاجة كتجيب رفض الإعلان ولا سد الحساب: وعود صحية ولا طبية (كيداوي، كينقص السكر، كيبرا)، قبل/بعد على الجسم، كلام على عيوب الشخص (واش عندك كذا؟)، أرقام مضمونة، كلمات بحال «مجاني 100%» بلا شروط، محتوى للكبار. وكتقول شنو حيدتي ف"removed".
- الأسلوب العلمي والحسي مسموح (المكونات، كيفاش كيتصاوب، المذاق، الإحساس)، بشرط ما تولي ادعاء طبي.
- كتجاوب بكائن JSON واحد فقط.`;

function steps() {
  return [
    { key: 'source', label: 'كنقرا الفيديو المرجعي وملف المشروع', attempts: 1, run: async ctx => {
      const it = ctx.input.item_id && q.get('SELECT * FROM research_items WHERE id = ?', ctx.input.item_id);
      const ref = [it && it.title, it && it.text, ctx.input.notes].filter(Boolean).join('\n').trim();
      if (!ref) {
        const a = ctx.answer('ref');
        if (a) { ctx.save({ ref: String(a) }); return { say: 'خدمنا بالشرح اللي عطيتي.' }; }
        return { ask: { id: 'ref', question: 'ما عنديش النص ديال الفيديو المرجعي. رجع للصفحة ولصق شنو كيقول الفيديو فخانة «شنو كيقول الفيديو»، ولا كمل بالمجال ديال المشروع.', options: [['من ملف المشروع', 'كمل بالمجال ديال المشروع']] } };
      }
      ctx.save({ ref: ref.slice(0, 3000) });
      return { say: it ? `المرجع: ${String(it.title || '').slice(0, 80)}` : 'خدمنا بالشرح اللي عطيتي.' };
    } },
    { key: 'write', label: 'كنكتب السكريبت بالدارجة', attempts: 3, run: async ctx => {
      const p = q.get('SELECT * FROM projects WHERE id = ?', ctx.input.project_id);
      const [tName, tRule] = TYPES[ctx.input.type];
      const prompt = `ملف المشروع:
السمية: ${p.name}
المجال: ${p.niche || '—'}
الوصف: ${p.description || '—'}
العرض: ${p.offer || '—'}
الثمن: ${p.price || '—'}
المدن: ${p.cities || '—'}
طريقة الهضرة: ${p.tone || 'قريبة وصادقة'}

الفيديو المرجعي (الفكرة والترتيب):
${ctx.data.ref}

النوع المطلوب: ${tName}. ${tRule}
الطول: ${ctx.input.seconds} ثانية.
اللغة: ${LANG[ctx.input.lang] || LANG.darija}.

أعطيني:
- 3 ديال البدايات (hooks) مختلفين، كل واحد جملة قصيرة كتقال فالثانية الأولى.
- السكريبت الكامل مقسوم لمشاهد. فكل مشهد: الثواني، شنو كيبان فالصورة (بالإنجليزية باش نصاوبوه بالذكاء الاصطناعي)، الكتابة اللي فوق الفيديو، والجملة اللي كتقال (voice over).
- الخاتمة حسب النوع.
JSON بهاد الشكل: {"title":"...","hooks":["...","...","..."],"scenes":[{"t":"0-3","visual":"...","on_screen":"...","voice":"..."}],"ending":"...","caption":"...","hashtags":["..."],"removed":["شنو حيدتي وعلاش"]}`;
      const j = await AI.askJson(prompt, 4000, SYSTEM);
      if (!Array.isArray(j.scenes) || !j.scenes.length) throw new Error('السكريبت رجع ناقص');
      const id = Number(q.run('INSERT INTO scripts(run_id, owner_id, project_id, research_item_id, type, seconds, lang, json) VALUES (?,?,?,?,?,?,?,?)',
        ctx.run.id, ctx.run.owner_id, p.id, ctx.input.item_id || null, ctx.input.type, ctx.input.seconds, ctx.input.lang, JSON.stringify(j)).lastInsertRowid);
      ctx.save({ script_id: id });
      const rm = (j.removed || []).filter(Boolean);
      return { detail: `${j.scenes.length} مشاهد · 3 بدايات`, say: `السكريبت واجد (${j.scenes.length} مشاهد).${rm.length ? ` حيدت ${rm.length} حوايج باش ما يترفضش الإعلان.` : ''}` };
    } },
  ];
}
E.define('script', { title: 'وكيل السكريبت', steps: steps() });

async function startScript(user, b) {
  const p = q.get('SELECT * FROM projects WHERE id = ? AND owner_id = ?', Number(b.project_id) || 0, user.id);
  if (!p) throw new Error('ختار المشروع');
  if (!TYPES[b.type]) throw new Error('ختار نوع الفيديو: توعوي، فيرال، ولا إعلان بيع');
  const H = require('./health');
  const c = await H.check('claude');
  if (!c.ok) throw new Error(c.msg);
  const item = b.item_id ? q.get('SELECT ri.* FROM research_items ri JOIN runs r ON r.id = ri.run_id WHERE ri.id = ? AND r.owner_id = ?', Number(b.item_id), user.id) : null;
  const seconds = [15, 30, 45, 60].includes(Number(b.seconds)) ? Number(b.seconds) : 30;
  return E.start({ ownerId: user.id, kind: 'script', idemKey: String(b.idem || '').slice(0, 64) || null, title: `سكريبت ${TYPES[b.type][0]} · ${p.name}`, ref: { type: 'project', id: p.id },
    input: { project_id: p.id, item_id: item ? item.id : null, type: b.type, seconds, lang: LANG[b.lang] ? b.lang : (p.lang || 'darija'), notes: String(b.notes || '').slice(0, 3000) } });
}
const ofRun = runId => { const s = q.get('SELECT * FROM scripts WHERE run_id = ?', runId); return s ? { ...s, data: JSON.parse(s.json) } : null; };

module.exports = { TYPES, LANG, startScript, ofRun };
