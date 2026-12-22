'use strict';
// محتوى صفحة الهبوط الكامل (نفس بنية الصفحات اللي كتبيع): التنظيف، والنص الاحتياطي، ونقطة الجودة.
const { setting } = require('./db');

const clip = (v, n) => String(v ?? '').trim().slice(0, n);
const arr = v => (Array.isArray(v) ? v : []);
const strs = (v, max, len) => (Array.isArray(v) ? v : String(v || '').split('\n')).map(x => clip(x, len)).filter(Boolean).slice(0, max);

// تنظيف كل الحقول. يُستعمل مع الذكاء الاصطناعي، وموصل Claude، والمحرر.
function clean(c, prev = {}) {
  const o = { ...prev };
  const has = k => c[k] !== undefined;
  for (const [k, n] of [['name', 60], ['headline', 120], ['subheadline', 200], ['description', 3000], ['cta', 40], ['urgency', 160], ['brand', 40], ['pains_title', 120], ['size_note', 200], ['guarantee', 240], ['final_title', 120]]) if (has(k)) o[k] = clip(c[k], n);
  if (has('bullets')) o.bullets = strs(c.bullets, 8, 160);
  if (has('marquee')) o.marquee = strs(c.marquee, 8, 40);
  if (has('faq')) o.faq = arr(c.faq).map(f => ({ q: clip(f && f.q, 200), a: clip(f && f.a, 600) })).filter(f => f.q).slice(0, 8);
  if (has('fears')) o.fears = arr(c.fears).map(f => ({ q: clip(f && f.q, 160), a: clip(f && f.a, 400) })).filter(f => f.q && f.a).slice(0, 5);
  if (has('pains')) o.pains = arr(c.pains).map(p => ({ t: clip(p && p.t, 80), d: clip(p && p.d, 220) })).filter(p => p.t).slice(0, 4);
  if (has('details')) o.details = arr(c.details).map(d => ({ k: clip(d && d.k, 40), v: clip(d && d.v, 80) })).filter(d => d.k && d.v).slice(0, 8);
  if (has('compare')) o.compare = arr(c.compare).map(d => ({ k: clip(d && d.k, 60), us: clip(d && d.us, 80), them: clip(d && d.them, 80) })).filter(d => d.k && d.us).slice(0, 6);
  if (has('angles')) o.angles = arr(c.angles).map(a => ({ title: clip(a && a.title, 90), pain: clip(a && a.pain, 240), gets: strs(a && a.gets, 4, 120), line: clip(a && a.line, 160) })).filter(a => a.title && a.gets.length).slice(0, 3);
  if (has('sticky')) o.sticky = c.sticky === true || c.sticky === '1';
  if (has('animate')) o.animate = c.animate === true || c.animate === '1';
  return o;
}

// تحويل نص المحرر (سطر لكل عنصر، والأجزاء مفصولة بـ |) إلى حقول
const pipe = s => String(s || '').split('\n').map(l => l.split('|').map(x => x.trim())).filter(p => p[0]);
function fromForm(b) {
  return {
    headline: b.headline, subheadline: b.subheadline, description: b.description, cta: b.cta, urgency: b.urgency, brand: b.brand,
    bullets: b.bullets, marquee: b.marquee, pains_title: b.pains_title, size_note: b.size_note, guarantee: b.guarantee, final_title: b.final_title,
    faq: pipe(b.faq).map(([q, ...a]) => ({ q, a: a.join(' | ') })),
    fears: pipe(b.fears).map(([q, ...a]) => ({ q, a: a.join(' | ') })),
    pains: pipe(b.pains).map(([t, d]) => ({ t, d })),
    details: pipe(b.details).map(([k, v]) => ({ k, v })),
    compare: pipe(b.compare).map(([k, us, them]) => ({ k, us, them })),
    angles: pipe(b.angles).map(([title, pain, gets, line]) => ({ title, pain, gets: String(gets || '').split(/[؛;]/), line })),
    sticky: b.sticky === '1', animate: b.animate === '1',
  };
}
function toForm(c) {
  const j = (a, f) => arr(a).map(f).join('\n');
  return {
    faq: j(c.faq, f => `${f.q} | ${f.a}`), fears: j(c.fears, f => `${f.q} | ${f.a}`), pains: j(c.pains, p => `${p.t} | ${p.d}`),
    details: j(c.details, d => `${d.k} | ${d.v}`), compare: j(c.compare, d => `${d.k} | ${d.us} | ${d.them}`),
    angles: j(c.angles, a => `${a.title} | ${a.pain} | ${a.gets.join('؛ ')} | ${a.line || ''}`),
    bullets: arr(c.bullets).join('\n'), marquee: arr(c.marquee).join('\n'),
  };
}

// ───────── نقطة الجودة ─────────
// كل نقطة مرتبطة بحاجة كتأثر فالبيع. الصفحة ما كتنشرش تحت lp_min_score.
function score(lp, c, media) {
  const imgs = media.filter(m => (m.type || m.t) === 'image').length, vids = media.filter(m => (m.type || m.t) === 'video').length;
  const hl = String(c.headline || '').length;
  const checks = [
    [imgs >= 4, 15, `4 صور على الأقل (عندك ${imgs})`],
    [vids >= 1, 10, 'فيديو قصير واحد على الأقل'],
    [hl >= 15 && hl <= 90, 10, 'عنوان واضح كيقول الفايدة (بين 15 و90 حرف)'],
    [!!c.subheadline, 5, 'سطر تحت العنوان'],
    [arr(c.bullets).length >= 4, 10, '4 مميزات على الأقل'],
    [arr(c.angles).length >= 2, 10, 'زاويتين ديال البيع على الأقل (مناسبات أو مشاكل)'],
    [arr(c.pains).length >= 3, 5, 'قسم «المواقف» فيه 3 حالات على الأقل'],
    [arr(c.details).length >= 3, 5, '3 تفاصيل على الأقل (القماش، الطول، الغسيل…)'],
    [arr(c.faq).length >= 4, 10, '4 أسئلة متكررة على الأقل'],
    [arr(c.fears).length >= 2, 5, 'جواب على مخاوف الزبونة (المقاس، اللون…)'],
    [!!lp.offer2_price, 5, 'عرض ديال جوج حبات'],
    [!!c.brand, 5, 'اسم المتجر فوق الصفحة'],
    [String(c.description || '').length >= 120, 5, 'وصف فيه 120 حرف على الأقل'],
  ];
  const total = checks.reduce((s, [ok, w]) => s + (ok ? w : 0), 0);
  const min = Number(setting('lp_min_score')) || 70;
  return { score: total, min, ok: total >= min, missing: checks.filter(([ok]) => !ok).map(([, w, t]) => ({ points: w, tip: t })) };
}
// النقطة من صف قاعدة البيانات مباشرة
function scoreLp(lp) {
  let c = {}; try { c = JSON.parse(lp.content_json || '{}'); } catch {}
  return score(lp, c, JSON.parse(lp.media_json || '[]'));
}
function assertPublishable(lp) {
  const s = scoreLp(lp);
  if (!s.ok) throw new Error(`الصفحة ما وصلاتش للجودة: ${s.score}/100 والحد ${s.min}. ناقص: ${s.missing.slice(0, 3).map(m => m.tip).join('، ')}`);
  return s;
}

// ───────── نصوص ثابتة حسب اللغة ─────────
const FIXED = {
  ar: { trust: [['الدفع عند الاستلام', 'لا تدفع شيئاً الآن'], ['توصيل لكل المدن', 'عادة من 24 إلى 72 ساعة'], ['مكالمة تأكيد', 'نتصل بك قبل الإرسال لتأكيد المقاس']],
    steps: [['اطلب من الفورم', 'اختر المقاس واللون واكتب معلوماتك'], ['نتصل بك', 'نؤكد معك المقاس والعنوان قبل الإرسال'], ['استلم وادفع', 'تدفع لعامل التوصيل عند الاستلام']],
    guarantee: 'لا تدفع أي شيء الآن. تدفع فقط عندما تصلك الطلبية، ونتصل بك قبل الإرسال لنتأكد من المقاس.',
    h: { pains: 'لماذا ستحبينه', details: 'المواصفات', sizes: 'المقاسات والألوان المتوفرة', steps: 'اطلبي في 3 خطوات', fears: 'أجوبة قبل أن تطلبي', compare: 'الفرق واضح', us: 'هذا المنتج', them: 'العادي', final: 'اطلبي الآن وادفعي عند الاستلام', save: 'وفّري', gets: 'ستحصلين على', gallery: 'الصور', videos: 'شاهديه على الطبيعة' } },
  darija: { trust: [['الخلاص ملّي توصلك', 'ما كتخلصي والو دابا'], ['التوصيل لكاع المدن', 'غالباً من 24 حتى 72 ساعة'], ['كنعيطو ليك', 'قبل ما نصيفطو، كنأكدو معاك المقاس']],
    steps: [['طلبي من الفورم', 'ختاري المقاس واللون وكتبي المعلومات ديالك'], ['كنعيطو ليك', 'كنأكدو معاك المقاس والعنوان قبل ما نصيفطو'], ['توصلك وتخلصي', 'كتخلصي للموزع ملّي توصلك']],
    guarantee: 'ما كتخلصي والو دابا. كتخلصي غير ملّي توصلك الطلبية، وكنعيطو ليك قبل ما نصيفطو باش نتأكدو من المقاس.',
    h: { pains: 'واش عمرك وقعتي فهاد الموقف؟', details: 'التفاصيل', sizes: 'المقاسات والألوان اللي كاينين', steps: 'كيفاش تطلبي؟', fears: 'عندك شي سؤال فبالك؟', compare: 'علاش هاد الموديل؟', us: 'هاد الموديل', them: 'العادي', final: 'واجدة تطلبيها؟', save: 'وفّري', gets: 'مع هاد الموديل', gallery: 'تصاور الموديل', videos: 'شوفيه وهو ملبوس' } },
  fr: { trust: [['Paiement à la livraison', 'Rien à payer maintenant'], ['Livraison partout', 'En général 24 à 72 h'], ['Appel de confirmation', 'On confirme la taille avant l’envoi']],
    steps: [['Commandez via le formulaire', 'Choisissez la taille et la couleur'], ['On vous appelle', 'Pour confirmer la taille et l’adresse'], ['Recevez et payez', 'Vous payez le livreur à la réception']],
    guarantee: 'Rien à payer maintenant. Vous payez à la réception, et on vous appelle avant l’envoi pour confirmer la taille.',
    h: { pains: 'Pourquoi vous allez l’adorer', details: 'Caractéristiques', sizes: 'Tailles et couleurs disponibles', steps: 'Commandez en 3 étapes', fears: 'Vos questions', compare: 'La différence', us: 'Ce produit', them: 'Classique', final: 'Commandez maintenant, payez à la livraison', save: 'Économisez', gets: 'Ce que vous obtenez', gallery: 'Photos', videos: 'Porté, en vrai' } },
};

// تعليمات الذكاء الاصطناعي لنفس البنية
const AI_SPEC = `أرجع JSON بهذه المفاتيح فقط:
name: سمية قصيرة للمنتج بالدارجة (2 حتى 4 كلمات، بحال «معطف طويل مبطن»)، بلا سمية الموديل الأجنبية.
headline: عنوان قصير كيقول الفايدة للزبونة (ماشي سمية الموديل بوحدها)، من 15 حتى 80 حرف.
subheadline: سطر واحد.
bullets: 5 مميزات قصيرة.
marquee: 5 كلمات أو جمل قصيرة جداً للشريط المتحرك.
pains_title: عنوان قسم المواقف.
pains: 3 أو 4 مواقف يومية حقيقية كتعيشها الزبونة {t: عنوان قصير, d: جملة}.
angles: 2 أو 3 زوايا بيع مختلفة (مثلاً: مناسبة، مشكل، طريقة لبس) {title, pain: المشكل قبل, gets: 3 فوائد قصيرة, line: جملة ختام}.
details: 3 حتى 6 تفاصيل من وصف المصنع فقط {k, v} (القماش، الطول، الغسيل…). ما تخترعش.
size_note: نصيحة صادقة على المقاس.
fears: 2 أو 3 مخاوف ديال الزبونة مع الجواب {q, a} (المقاس، اللون، الجودة).
compare: 3 حتى 5 سطور {k, us, them} غير على حوايج صحيحة من الوصف، ولا لائحة فارغة.
description: فقرة أو جوج.
faq: 4 أو 5 أسئلة {q, a}.
final_title: عنوان آخر الصفحة.
cta: نص زر الطلب (كلمتان أو ثلاث).
urgency: سطر صادق قصير أو نص فارغ.
أسلوب الكتابة (مهم): اكتب كيما كيكتب بائع شاطر كيبيع هاد النوع ديال المنتجات، ماشي إنشاء ولا شعر.
- كل جملة خاصها تقول فايدة ملموسة أو معلومة حقيقية (القماش، الطول، المقاس، كيفاش كيتلبس، فين كيتلبس). احذف أي جملة عامة بحال «الأناقة في أبهى صورها».
- العنوان: الفايدة الأولى + اللي كيفرق هاد المنتج، بكلمات بسيطة. الجمل قصيرة.
- المميزات: كل ميزة كتبدا بالفايدة، ومن بعد التفصيل.
- الوصف: من 2 حتى 4 جمل قصيرة: شنو هو، شنو كيفرقو، فين وكيفاش كيتستعمل.
- العناوين ديال الأقسام كتشد الانتباه وكتبيع (مثلاً «علاش غادي تعجبك»)، ماشي عناوين عامة.
- إلا كانت اللغة دارجة: كتب بالدارجة المغربية ديال البيع فالإنستغرام والتيك توك (بحال «كتجي»، «غادي تبان»، «ملّي توصلك»)، ماشي فصحى وماشي ترجمة حرفية.
- سمّي المنتج بالنوع ديالو اللي كيبان فالتصاور والوصف (إلا كان معطف قول معطف)، وما تخلطش مع منتج آخر.
- ممنوع الكلمات التركية والفارسية والإنجليزية وسميات الموديلات الأجنبية (بحال kaban، pelerin، «برغاما»، «إيزابيل»): كتب كلشي بكلمات مغربية مفهومة. سمية الموديل من المعمل ما تبانش فالنص.
- كيخدم لأي منتج (حوايج، تجميل، دار…): غير خلي المعلومات من وصف المصنع.
القواعد: ما تخترعش آراء زبائن ولا أرقام مبيعات ولا تقييمات ولا عدّادات ولا ندرة وهمية، وما تقولش «الأكثر مبيعاً».`;

module.exports = { clean, fromForm, toForm, score, scoreLp, assertPublishable, FIXED, AI_SPEC };
