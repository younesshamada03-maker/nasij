'use strict';
// كلمات كتخلي الإعلان يترفض ولا كتعطي وعد كاذب (ضغط الوقت، الكمية، الضمان، الأرقام المبالغ فيها).
// كنحيدوها من النص قبل ما يتنشر، وكنرجعو اللائحة ديال اللي تحيد باش البائع يعرف.
const RULES = [
  [/الكمية\s+(?:محدودة|قليلة)|ستوك\s+قليل|باقي\s+غير\s+\d+\s*(?:قطع|حبات|قطعة)?|بقات\s+غير\s+\d+/g, 'الكمية محدودة'],
  [/(?:عرض|تخفيض)?\s*(?:لمدة\s+)?محدود(?:ة)?(?:\s+جدا)?/g, 'محدود'],
  [/آخر\s+فرصة|اخر\s+فرصة|ما\s*تفوتش\s+الفرصة|قبل\s+ما\s+يسالي|قبل\s+نفاد\s+الكمية|حتى\s+نفاد\s+الكمية/g, 'آخر فرصة'],
  [/(?:غير\s+|فقط\s+)?(?:اليوم|هاد\s+النهار)\s+(?:فقط|بركا)|العرض\s+كيسالي\s+\S+/g, 'اليوم فقط'],
  [/مضمون(?:ة)?\s*100\s*%?|100\s*%\s*مضمون(?:ة)?|ضمان\s+100\s*%?|نتائج\s+مضمونة/g, 'مضمون 100%'],
  [/الأرخص\s+ف(?:ي)?\s*المغرب|أرخص\s+ثمن\s+ف(?:ي)?\s*السوق|أحسن\s+ثمن\s+ف(?:ي)?\s*المغرب/g, 'الأرخص فالمغرب'],
  [/الأول\s+ف(?:ي)?\s*المغرب|رقم\s+1\s+ف(?:ي)?\s*المغرب|n°?\s*1\s+au\s+maroc/gi, 'رقم 1 فالمغرب'],
  [/\+?\s*\d[\d\s.,]*\s*(?:زبونة|زبون|زبناء|كليان|طلبية)\s+(?:راضية|راضيين|شراو|طلبو)/g, 'عدد زبناء'],
  [/(?:\d+\s*)?عداد\s+تنازلي|countdown/gi, 'عداد'],
  [/كيخليك\s+تنقصي\s+الوزن|ينقص\s+الوزن|تنحيف|كيخفي\s+الكرش/g, 'وعد بالتنحيف'],
];

function cleanText(t, removed) {
  const s = String(t ?? '');
  // كنحيدو الجملة (ولا الجزء ديالها) اللي فيها الكلمة، باش ما تبقاش جملة مقطوعة
  const parts = s.split(/(?<=[.!؟?\n،,])/);
  const kept = parts.filter(part => {
    let bad = false;
    for (const [re, name] of RULES) { re.lastIndex = 0; if (re.test(part)) { removed.add(name); bad = true; } re.lastIndex = 0; }
    return !bad;
  });
  return kept.join('').replace(/[ \t]{2,}/g, ' ').replace(/[\s،,]+$/g, '').replace(/^[\s،,.!-]+/g, '').trim();
}

// كيمشي على كاع النصوص اللي فالمحتوى (كائن ولا لائحة)
function cleanDeep(v, removed = new Set()) {
  if (typeof v === 'string') return cleanText(v, removed);
  if (Array.isArray(v)) return v.map(x => cleanDeep(x, removed)).filter(x => x !== '');
  if (v && typeof v === 'object') { const o = {}; for (const [k, x] of Object.entries(v)) o[k] = cleanDeep(x, removed); return o; }
  return v;
}

function clean(v) {
  const removed = new Set();
  const out = cleanDeep(v, removed);
  return { out, removed: [...removed] };
}

module.exports = { clean, cleanText };
