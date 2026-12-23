'use strict';
// البرومبت اللي كيبني بيه Claude الستور ديال الكليان من الفهم + البحث.
// نفس البرومبت تجرب بـ Claude فالشات (تعاونية أركان تارودانت، 2026-12-23) باش السيت يعطي نفس النتيجة.
const STORE_SCHEMA = `{
 "slug": "حروف لاتينية صغيرة و - فقط",
 "langs": ["ar", "fr", "en"],
 "currency": "MAD",
 "brand": {"name": T, "place": T, "whatsapp": "رقم الكليان إلا عطاه، ولا خاوي", "phone": "", "email": ""},
 "topbar": T,
 "hero": {"kicker": T, "title": T, "sub": T, "img": "hero", "ctas": [{"pid": "id ديال منتوج", "label": T}]},
 "trust": [{"n": "رقم ولا كلمة قصيرة", "t": T}],
 "story": {"title": T, "body": T, "img": "story", "points": [T]},
 "products": [{"id": "", "kind": "single|pack", "cat": "food|beauty|pack", "name": T, "short": T, "desc": T,
   "benefits": [T], "use": [T], "sizes": [{"l": T, "price": 0, "old": 0}], "img": "", "includes": ["id"],
   "label": {"maker": T, "batch": T, "origin": T}}],
 "process": {"title": T, "img": "process", "steps": [{"t": T, "d": T}]},
 "uses": {"title": T, "items": [{"t": T, "d": T}]},
 "delivery": {"free_from": 0, "fee": 0, "ma": T, "abroad": T, "cod": T},
 "wholesale": {"title": T, "body": T, "img": "wholesale"},
 "subscription": {"title": T, "body": T},
 "faq": [{"q": T, "a": T}],
 "sample": ["شنو فالستور مثال حتى يأكدو الكليان (الأثمنة، التوصيل...)"]
}
T = {"ar": "", "fr": "", "en": ""}`;

function storePrompt(p, analysis, research) {
  return `نتا مصمم ستورات وكاتب إعلانات فوكالة إعلانية مغربية. بني الستور ديال هاد الكليان من الفهم ديال المشروع والبحث على المنافسين.

الكليان: ${p.business_name} · ${p.city || ''}
اللي قال الكليان: ${p.description || p.transcript || ''}
الأجوبة ديال الكليان: ${p.answers || '{}'}
الفهم: ${JSON.stringify(analysis || {})}
البحث على المنافسين والخطة: ${JSON.stringify(research || {})}

القواعد:
- تبع الخطة ديال البحث: الأقسام، العروض والزيادات اللي ما عندهمش المنافسين. خد اللي قوي عند المنافسين (الثمن فالزر، الباكات، التوصيل فابور من مبلغ، القصة) بلا ما تنقل الكتبة ديالهم.
- العربية بالدارجة المغربية الواضحة (الواجهة جملة قصيرة كتوقف)، والفرنسية والإنجليزية طبيعيين للكليان اللي برا.
- ما تخترعش حوايج على الكليان كأنهم صحاح: الأثمنة، التوصيل فابور من شحال، الأسماء، الشهادات، آراء الكليان. إلا ما عطاهمش الكليان، حط أثمنة معقولة ديال السوق وكتبهم فـ "sample" باش يأكدهم. ما تكتبش آراء الكليان مخترعين.
- ما تذكرش حتى شي بلاتفورم ديال الستورات.
- كل منتوج: وصف كيبيع، 3-4 فوائد، كيفاش يستعمل، أحجام بالثمن، والليبل (شكون صاوبو، الدفعة، الأصل).
- باكات من المنتوجات اللي كيكملو بعضياتهم، بثمن أقل من المجموع (old = المجموع).
- رجع غير JSON بهاد الشكل:
${STORE_SCHEMA}`;
}

module.exports = { storePrompt, STORE_SCHEMA, MODEL_NOTE: 'claude-opus-5-5 (setting ai_text_model), max_tokens 16000, بلا أدوات' };
