'use strict';
// عرض صفحة الهبوط العامة (4 أساليب) + أكواد البيكسلات
const { h } = require('./ui');
const { setting, q } = require('./db');
const { FIXED } = require('./lpcontent');

const STYLES = {
  luxury: { name: 'فاخر', desc: 'ألوان داكنة وذهبية، مناسب للعبايات والقفاطين والقطع الراقية' },
  minimal: { name: 'بسيط', desc: 'أبيض ونظيف، الصور هي البطل' },
  offer: { name: 'عروض', desc: 'ألوان قوية وثمن مشطوب، مناسب للتخفيضات والقطعتين' },
  story: { name: 'قصة', desc: 'يبدأ بموقف يومي ثم يقدّم الموديل، مناسب للفيديوهات' },
  rose: { name: 'وردي ناعم', desc: 'ألوان وردية هادئة وأزرار مدوّرة، مناسب للقطع الناعمة' },
  olive: { name: 'زيتوني', desc: 'أخضر هادئ وطبيعي، مناسب للقطع اليومية والقطنية' },
  navy: { name: 'كحلي', desc: 'كحلي وكريمي رسمي، الصورة على اليسار' },
  burgundy: { name: 'عنابي', desc: 'لون النبيذ مع خط عريض، مناسب للمعاطف والشتاء' },
  sand: { name: 'رملي', desc: 'ألوان الرمل والطين، صور بشكل قوس مغربي' },
  mono: { name: 'أبيض وأسود', desc: 'تباين قوي وزوايا حادة وعناوين كبيرة' },
  velvet: { name: 'مخملي', desc: 'بنفسجي غامق وفخم، العنوان في الوسط' },
  sky: { name: 'سماوي', desc: 'أزرق فاتح ومريح، بطاقات بظلال خفيفة' },
};
// أسماء الألوان والمقاسات بالفرنسية في صفحة فرنسية (المتغيرات محفوظة بالعربية)
const FR_WORDS = { 'أسود': 'Noir', 'أبيض': 'Blanc', 'أحمر': 'Rouge', 'عنابي': 'Bordeaux', 'كحلي': 'Bleu marine', 'رمادي': 'Gris', 'بيج': 'Beige', 'قهوي': 'Café', 'بني': 'Marron',
  'أخضر': 'Vert', 'خاكي': 'Kaki', 'أنتراسيت': 'Anthracite', 'وردي': 'Rose', 'بنفسجي': 'Violet', 'كاميل': 'Camel', 'خردلي': 'Moutarde', 'إيكرو': 'Écru', 'كريمي': 'Crème',
  'حجري': 'Pierre', 'رمادي بني': 'Taupe', 'بني رمادي': 'Taupe', 'بيج رمادي': 'Grège', 'أخضر زمردي': 'Émeraude', 'مقاس واحد': 'Taille unique' };
const frWord = s => FR_WORDS[String(s).trim()] || s;
const LANGS = { ar: 'العربية الفصحى', darija: 'الدارجة المغربية', fr: 'Français' };

const T = {
  ar: { cod: 'الدفع عند الاستلام', ship: 'توصيل إلى جميع المدن', name: 'الاسم الكامل', phone: 'رقم الهاتف', city: 'المدينة', address: 'العنوان', variant: 'المقاس واللون', qty: 'الكمية', one: 'قطعة واحدة', two: 'قطعتان', order: 'اطلب الآن', faq: 'أسئلة متكررة', total: 'المجموع', choose: 'اختر', soldout: 'هذا الموديل غير متوفر حالياً', thanks: 'شكراً، تم تسجيل طلبك', thanksSub: 'سنتصل بك قريباً لتأكيد الطلب قبل الإرسال.', ref: 'رقم الطلب', back: 'الرجوع إلى الصفحة', formTitle: 'املأ معلوماتك للطلب', err: 'تحقق من المعلومات', videos: 'شاهد الموديل', cityAddr: 'المدينة والعنوان', addrPh: 'المدينة، الحي، الزنقة', sizeQ: 'لا تعرفين مقاسك؟', height: 'الطول (سم)', weight: 'الوزن (كلغ)', calc: 'احسبي مقاسي', sizeRes: 'المقاس المقترح لك:', sizeNote: 'اقتراح تقريبي، ونؤكده معك عند الاتصال.', sizeOne: 'هذا الموديل بمقاس واحد ويناسبك.', sizeOut: 'قد لا يناسبك هذا الموديل، وسنؤكد معك عند الاتصال.', sizeAsk: 'سنساعدك على اختيار المقاس عند الاتصال.', sizeBad: 'اكتبي الطول والوزن' },
  darija: { cod: 'الخلاص ملّي توصلك', ship: 'التوصيل لكاع المدن', name: 'الإسم الكامل', phone: 'رقم التيليفون', city: 'المدينة', address: 'العنوان', variant: 'المقاس واللون', qty: 'الكمية', one: 'حبة وحدة', two: 'جوج حبات', order: 'طلب دابا', faq: 'أسئلة كتطرح بزاف', total: 'المجموع', choose: 'ختار', soldout: 'هاد الموديل ما كاينش دابا', thanks: 'شكراً، الطلب ديالك تسجل', thanksSub: 'غادي نعيطو ليك قريب باش نأكدو الطلب قبل ما نصيفطوه.', ref: 'رقم الطلب', back: 'رجع للصفحة', formTitle: 'عمّر المعلومات ديالك باش تطلب', err: 'شوف المعلومات', videos: 'شوف الموديل', cityAddr: 'المدينة والعنوان', addrPh: 'المدينة، الحي، الزنقة', sizeQ: 'ما عرفتيش المقاس ديالك؟', height: 'الطول (سم)', weight: 'الوزن (كلغ)', calc: 'حسبي المقاس ديالي', sizeRes: 'المقاس اللي كيناسبك:', sizeNote: 'اقتراح تقريبي، وكنأكدوه معاك فالمكالمة.', sizeOne: 'هاد الموديل مقاس واحد وكيناسبك.', sizeOut: 'يمكن هاد الموديل ما يناسبكش، غادي نأكدو معاك فالمكالمة.', sizeAsk: 'غادي نعاونوك تختاري المقاس فالمكالمة.', sizeBad: 'كتبي الطول والوزن' },
  fr: { cod: 'Paiement à la livraison', ship: 'Livraison partout au Maroc', name: 'Nom complet', phone: 'Téléphone', city: 'Ville', address: 'Adresse', variant: 'Taille et couleur', qty: 'Quantité', one: '1 pièce', two: '2 pièces', order: 'Commander', faq: 'Questions fréquentes', total: 'Total', choose: 'Choisir', soldout: 'Ce modèle est indisponible pour le moment', thanks: 'Merci, votre commande est enregistrée', thanksSub: 'Nous vous appelons bientôt pour confirmer avant l’envoi.', ref: 'N° de commande', back: 'Retour à la page', formTitle: 'Vos informations', err: 'Vérifiez les informations', videos: 'Voir le modèle', cityAddr: 'Ville et adresse', addrPh: 'Ville, quartier, rue', sizeQ: 'Vous ne connaissez pas votre taille ?', height: 'Taille (cm)', weight: 'Poids (kg)', calc: 'Calculer ma taille', sizeRes: 'Taille conseillée :', sizeNote: 'Estimation, confirmée avec vous lors de l’appel.', sizeOne: 'Ce modèle en taille unique vous convient.', sizeOut: 'Ce modèle risque de ne pas vous convenir, nous confirmerons à l’appel.', sizeAsk: 'Nous vous aiderons à choisir votre taille lors de l’appel.', sizeBad: 'Indiquez votre taille et votre poids' },
};

const safeId = s => /^[A-Za-z0-9_\-./]{2,80}$/.test(String(s || '')) ? String(s) : null;

// ───────── البيكسلات ─────────
function pixelHead(pixels) {
  const out = [];
  const gtagIds = [];
  for (const p of pixels) {
    const id = safeId(p.pixel_id); if (!id) continue;
    if (p.platform === 'meta') out.push(`<script>!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init',${JSON.stringify(id)});fbq('track','PageView');</script>`);
    if (p.platform === 'tiktok') out.push(`<script>!function(w,d,t){w.TiktokAnalyticsObject=t;var ttq=w[t]=w[t]||[];ttq.methods=["page","track","identify","instances","debug","on","off","once","ready","alias","group","enableCookie","disableCookie","holdConsent","revokeConsent","grantConsent"],ttq.setAndDefer=function(t,e){t[e]=function(){t.push([e].concat(Array.prototype.slice.call(arguments,0)))}};for(var i=0;i<ttq.methods.length;i++)ttq.setAndDefer(ttq,ttq.methods[i]);ttq.instance=function(t){for(var e=ttq._i[t]||[],n=0;n<ttq.methods.length;n++)ttq.setAndDefer(e,ttq.methods[n]);return e},ttq.load=function(e,n){var r="https://analytics.tiktok.com/i18n/pixel/events.js";ttq._i=ttq._i||{},ttq._i[e]=[],ttq._i[e]._u=r,ttq._t=ttq._t||{},ttq._t[e]=+new Date,ttq._o=ttq._o||{},ttq._o[e]=n||{};var o=d.createElement("script");o.type="text/javascript",o.async=!0,o.src=r+"?sdkid="+e+"&lib="+t;var a=d.getElementsByTagName("script")[0];a.parentNode.insertBefore(o,a)};ttq.load(${JSON.stringify(id)});ttq.page();}(window,document,'ttq');</script>`);
    if (p.platform === 'snapchat') out.push(`<script>(function(e,t,n){if(e.snaptr)return;var a=e.snaptr=function(){a.handleRequest?a.handleRequest.apply(a,arguments):a.queue.push(arguments)};a.queue=[];var s='script';var r=t.createElement(s);r.async=!0;r.src=n;var u=t.getElementsByTagName(s)[0];u.parentNode.insertBefore(r,u);})(window,document,'https://sc-static.net/scevent.min.js');snaptr('init',${JSON.stringify(id)},{});snaptr('track','PAGE_VIEW');</script>`);
    if (p.platform === 'google_ads' || p.platform === 'ga4') gtagIds.push(id);
  }
  if (gtagIds.length) out.push(`<script async src="https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(gtagIds[0])}"></script><script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('js',new Date());${gtagIds.map(i => `gtag('config',${JSON.stringify(i)});`).join('')}</script>`);
  return out.join('\n');
}
// حدث من الصفحة: view | checkout | purchase
function pixelEvent(pixels, ev, { value = 0, currency = 'MAD', eventId = '', contentId = '' } = {}) {
  const js = [];
  const v = Number(value) || 0;
  for (const p of pixels) {
    const id = safeId(p.pixel_id); if (!id) continue;
    const lead = p.event === 'lead';
    if (p.platform === 'meta') {
      const name = ev === 'view' ? 'ViewContent' : ev === 'checkout' ? 'InitiateCheckout' : lead ? 'Lead' : 'Purchase';
      js.push(`fbq('track',${JSON.stringify(name)},{value:${v},currency:${JSON.stringify(currency)},content_ids:[${JSON.stringify(String(contentId))}],content_type:'product'}${eventId ? `,{eventID:${JSON.stringify(eventId)}}` : ''});`);
    }
    if (p.platform === 'tiktok') {
      const name = ev === 'view' ? 'ViewContent' : ev === 'checkout' ? 'InitiateCheckout' : lead ? 'SubmitForm' : 'CompletePayment';
      js.push(`ttq.track(${JSON.stringify(name)},{value:${v},currency:${JSON.stringify(currency)},contents:[{content_id:${JSON.stringify(String(contentId))},content_type:'product'}]}${eventId ? `,{event_id:${JSON.stringify(eventId)}}` : ''});`);
    }
    if (p.platform === 'snapchat') {
      const name = ev === 'view' ? 'VIEW_CONTENT' : ev === 'checkout' ? 'START_CHECKOUT' : lead ? 'SIGN_UP' : 'PURCHASE';
      js.push(`snaptr('track',${JSON.stringify(name)},{price:${v},currency:${JSON.stringify(currency)}${eventId ? `,client_dedup_id:${JSON.stringify(eventId)}${ev === 'purchase' ? `,transaction_id:${JSON.stringify(eventId)}` : ''}` : ''}});`);
    }
    if (p.platform === 'google_ads' && ev === 'purchase' && safeId(p.label)) js.push(`gtag('event','conversion',{send_to:${JSON.stringify(id + '/' + p.label)},value:${v},currency:${JSON.stringify(currency)},transaction_id:${JSON.stringify(eventId)}});`);
    if (p.platform === 'ga4') {
      const name = ev === 'view' ? 'view_item' : ev === 'checkout' ? 'begin_checkout' : lead ? 'generate_lead' : 'purchase';
      js.push(`gtag('event',${JSON.stringify(name)},{value:${v},currency:${JSON.stringify(currency)}${eventId ? `,transaction_id:${JSON.stringify(eventId)}` : ''}});`);
    }
  }
  return js.map(s => `try{${s}}catch(e){}`).join('');
}

// ───────── الصفحة ─────────
const CSS = `
*{box-sizing:border-box}html{-webkit-text-size-adjust:100%}body{margin:0;font-family:var(--f);background:var(--bg);color:var(--tx);line-height:1.65;font-size:16px}
img,video{max-width:100%;display:block}a{color:inherit}
.wrap{max-width:1080px;margin:0 auto;padding:0 16px}
.bar{background:var(--bar);color:var(--barTx);text-align:center;font-size:.88rem;padding:.45rem 1rem;font-weight:600}
.hero{display:grid;grid-template-columns:1.05fr 1fr;gap:28px;padding:22px 0 10px;align-items:start}
.gal{position:sticky;top:12px}.gal .main{border-radius:var(--r);overflow:hidden;background:var(--card);aspect-ratio:4/5}.gal .main img,.gal .main video{width:100%;height:100%;object-fit:cover}
.thumbs{display:flex;gap:8px;margin-top:8px;overflow-x:auto;padding-bottom:4px}.thumbs button{border:2px solid transparent;padding:0;border-radius:10px;overflow:hidden;width:64px;height:80px;flex:none;cursor:pointer;background:var(--card)}.thumbs button.on{border-color:var(--ac)}.thumbs img{width:100%;height:100%;object-fit:cover}
h1{font-size:clamp(1.6rem,4vw,2.4rem);line-height:1.25;margin:.2rem 0 .4rem;font-weight:700}
.sub{color:var(--mu);margin:0 0 .8rem;font-size:1.05rem}
.price{display:flex;align-items:baseline;gap:.7rem;margin:.4rem 0 1rem}.price b{font-size:2rem;color:var(--pr)}.price s{color:var(--mu);font-size:1.15rem}.price .off{background:var(--ac);color:var(--acTx);border-radius:30px;padding:.1rem .6rem;font-size:.85rem;font-weight:700}
.badges{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 1rem}.badges span{background:var(--chip);border-radius:30px;padding:.3rem .8rem;font-size:.88rem;font-weight:600}
ul.bul{list-style:none;padding:0;margin:0 0 1rem}ul.bul li{padding:.35rem 0;display:flex;gap:.55rem}ul.bul li:before{content:"✓";color:var(--ac);font-weight:700}
.form{background:var(--card);border:1px solid var(--ln);border-radius:var(--r);padding:16px;box-shadow:var(--sh)}
.form h3{margin:0 0 .7rem;font-size:1.08rem}
.form label{display:block;font-weight:600;font-size:.9rem;margin:0 0 .65rem}
.form input,.form select,.form textarea{display:block;width:100%;margin-top:.25rem;font:inherit;font-size:16px;padding:.72rem .8rem;border:1px solid var(--ln);border-radius:12px;background:var(--inBg);color:var(--tx)}
.form input:focus,.form select:focus{outline:2px solid var(--ac);border-color:var(--ac)}
.qty{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:0 0 .7rem}.qty label{margin:0;border:1px solid var(--ln);border-radius:12px;padding:.6rem;cursor:pointer;display:flex;gap:.5rem;align-items:center;justify-content:space-between}.qty input{width:auto;margin:0}.qty label:has(input:checked){border-color:var(--ac);box-shadow:0 0 0 1px var(--ac)}
.tot{display:flex;justify-content:space-between;font-weight:700;margin:.3rem 0 .8rem}
.btn{display:block;width:100%;border:0;border-radius:14px;padding:1rem;font:inherit;font-weight:700;font-size:1.12rem;background:var(--btn);color:var(--btnTx);cursor:pointer;box-shadow:var(--bsh)}
.btn:active{transform:translateY(1px)}.btn[disabled]{opacity:.6}
.hp{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);clip-path:inset(50%);white-space:nowrap;opacity:0;pointer-events:none}
.sec{padding:26px 0}.sec h2{font-size:1.35rem;margin:0 0 .8rem}
.desc{white-space:pre-line;color:var(--tx2)}
.vids{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:12px}.vids video{width:100%;border-radius:var(--r);background:#000;aspect-ratio:9/16;object-fit:cover}
.pics{display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:10px}.pics img{width:100%;border-radius:var(--r);aspect-ratio:4/5;object-fit:cover}
details{background:var(--card);border:1px solid var(--ln);border-radius:12px;padding:.8rem 1rem;margin-bottom:8px}summary{font-weight:600;cursor:pointer}
.story{font-size:1.1rem;background:var(--card);border-radius:var(--r);padding:18px;border:1px solid var(--ln)}
.err{background:#fee2e2;color:#991b1b;border-radius:10px;padding:.6rem .8rem;margin-bottom:.7rem;font-weight:600}
.foot{text-align:center;color:var(--mu);font-size:.82rem;padding:28px 0 40px}
.thx{max-width:520px;margin:12vh auto;text-align:center;padding:0 16px}.thx .ok{font-size:3rem}
.walead{display:flex;gap:.45rem;align-items:flex-start;font-size:.82rem;color:#555;margin:.2rem 0 .4rem;line-height:1.4}.walead input{width:auto;min-height:0;margin-top:.15rem}
.brand{display:flex;align-items:center;justify-content:center;padding:.8rem 16px .2rem;font-weight:800;letter-spacing:.06em;font-size:1.15rem;color:var(--pr)}
.sticky{position:fixed;inset-inline:0;bottom:0;z-index:50;display:flex;align-items:center;gap:12px;justify-content:space-between;padding:10px 16px calc(10px + env(safe-area-inset-bottom));background:var(--card);border-top:1px solid var(--ln);box-shadow:0 -10px 30px -18px rgba(0,0,0,.45);transform:translateY(110%);transition:transform .35s ease}
.sticky.on{transform:none}.sticky b{font-size:1.2rem;color:var(--pr);white-space:nowrap}
.sticky .btn{text-align:center;text-decoration:none;width:auto;flex:1;max-width:340px;padding:.8rem 1rem;animation:pulse 2.2s ease-in-out infinite}
body.has-sticky .foot{padding-bottom:110px}
@keyframes pulse{0%,100%{transform:scale(1)}50%{transform:scale(1.035)}}
.js .rv{opacity:0;transform:translateY(18px);transition:opacity .6s ease,transform .6s ease}.js .rv.in{opacity:1;transform:none}
@media (prefers-reduced-motion:reduce){.js .rv{opacity:1;transform:none;transition:none}.sticky .btn{animation:none}.sticky{transition:none}}
@media (min-width:821px){.sticky{justify-content:center}}
@media (max-width:820px){.hero{grid-template-columns:1fr;gap:14px;padding-top:12px}.gal{position:static}}
`;
const CSS2 = `
.buy{min-width:0}
.hero>*,.hero .gal,.hero .buy{min-width:0}
.clips{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;max-width:880px;margin:0 auto}
.clips.n1{grid-template-columns:minmax(0,1fr);max-width:340px}.clips.n3 video:first-child{grid-column:1/-1;max-width:340px;justify-self:center}
.clips video{width:100%;min-width:0;aspect-ratio:9/16;object-fit:cover;border-radius:16px;background:#000;display:block}
@media(min-width:760px){.clips.n3,.clips.n4{grid-template-columns:repeat(4,minmax(0,1fr))}.clips.n3{grid-template-columns:repeat(3,minmax(0,1fr));max-width:720px}.clips.n3 video:first-child{grid-column:auto;max-width:none}}
.offers{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:0 0 .6rem}
.form>select,.form>input,.form .row2 input,.form .szp input{display:block;width:100%;min-width:0;font:inherit;font-size:16px;padding:.62rem .75rem;border:1px solid var(--ln);border-radius:12px;background:var(--inBg);color:var(--tx);margin:0 0 .5rem}
.form .row2{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
.form .one input{display:block;width:100%;min-width:0;font:inherit;font-size:16px;padding:.72rem .8rem;border:1px solid var(--ln);border-radius:12px;background:var(--inBg);color:var(--tx);margin:0 0 .55rem}
.vpick{margin:0 0 .6rem}.vrow{margin:0 0 .55rem}.vl{display:block;font-weight:700;font-size:.92rem;margin:0 0 .3rem}
.vbtns{display:flex;flex-wrap:wrap;gap:6px}.vb{position:relative;cursor:pointer;margin:0}
.vb input{position:absolute;opacity:0;width:1px;height:1px;pointer-events:none}
.vb span{display:block;min-width:46px;text-align:center;padding:.5rem .8rem;border:1.5px solid var(--ln);border-radius:10px;background:var(--inBg);color:var(--tx);font-weight:600;font-size:.95rem}
.vb input:checked+span{border-color:var(--ac);background:var(--ac);color:#fff}
.vb input:focus-visible+span{outline:2px solid var(--ac);outline-offset:2px}
.vb.off span{opacity:.4;text-decoration:line-through;cursor:not-allowed}
.form .btn[type=submit]{width:100%;margin-top:.2rem;font-size:1rem;padding-inline:.6rem}
.szq{background:none;border:0;padding:0 0 .5rem;margin:-.2rem 0 0;color:var(--ac);font:inherit;font-size:.88rem;font-weight:700;text-decoration:underline;cursor:pointer}
.szp{background:var(--chip);border-radius:12px;padding:.6rem;margin:0 0 .6rem}.szp .btn{width:100%;padding:.55rem}.szr{margin:.5rem 0 0;font-size:.9rem;font-weight:600}.szr:empty{display:none}
.gnote{display:flex;gap:.45rem;align-items:center;justify-content:center;margin:.6rem 0 0;font-size:.82rem;color:var(--tx2)}.gnote .gi{width:20px;height:20px;font-size:.72rem}
.ofr{display:flex!important;flex-direction:column;align-items:flex-start;gap:.15rem;position:relative;margin:0!important;border:1.5px solid var(--ln);border-radius:14px;padding:.55rem .65rem;min-width:0;cursor:pointer;background:var(--inBg)}
.ofr input{position:absolute;opacity:0;pointer-events:none}
.ofr .o-n{flex:1;display:flex;flex-direction:column;gap:.1rem}.ofr em{font-style:normal;font-size:.72rem;font-weight:700;color:var(--acTx);background:var(--ac);border-radius:30px;padding:.05rem .55rem;align-self:flex-start}
.ofr .o-n{font-size:.88rem;font-weight:600;flex:none!important;flex-direction:row!important;flex-wrap:wrap;align-items:center;gap:.3rem!important}.ofr .o-p{display:flex;flex-direction:row;align-items:baseline;gap:.35rem;flex-wrap:wrap;line-height:1.3}.ofr .o-p b{font-size:1.1rem}.ofr .o-p s{color:var(--mu);font-size:.82rem}
.ofr:has(input:checked){border-color:var(--ac);box-shadow:0 0 0 2px var(--ac) inset}
.gbox{display:flex;gap:.6rem;align-items:flex-start;margin-top:.8rem;background:var(--chip);border-radius:12px;padding:.7rem .8rem}.gbox p{margin:0;font-size:.88rem;color:var(--tx2)}
.gi{flex:none;width:24px;height:24px;border-radius:50%;background:var(--ac);color:var(--acTx);display:grid;place-items:center;font-weight:700;font-size:.85rem}
.trust{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin-top:12px}.trust div{background:var(--card);border:1px solid var(--ln);border-radius:12px;padding:.6rem;text-align:center;display:flex;flex-direction:column;gap:.15rem}.trust b{font-size:.86rem}.trust small{color:var(--mu);font-size:.74rem;line-height:1.4}
.mq{overflow:hidden;background:var(--bar);color:var(--barTx);padding:.7rem 0;margin:20px 0 6px;direction:ltr}
.mq-t{display:flex;width:max-content;animation:mq 26s linear infinite}.mq span{padding:0 1.4rem;font-weight:700;white-space:nowrap;direction:rtl}.mq span:before{content:"✦";margin-inline-end:1.4rem;opacity:.7}html[lang=fr] .mq span{direction:ltr}
@keyframes mq{to{transform:translateX(-50%)}}
h2.ctr{text-align:center;font-size:clamp(1.3rem,3vw,1.75rem);margin-bottom:1rem}
.pains,.steps,.fears{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:12px}
.pain,.steps>div,.fears>div{background:var(--card);border:1px solid var(--ln);border-radius:var(--r);padding:16px;display:flex;flex-direction:column;gap:.3rem}
.pain p,.steps p,.fears p{margin:0;color:var(--tx2);font-size:.94rem}
.pn{width:32px;height:32px;border-radius:50%;display:grid;place-items:center;background:var(--chip);color:var(--pr);font-weight:800}
.ang{display:grid;grid-template-columns:1fr 1.1fr;gap:28px;align-items:center}.ang.rev .ang-m{order:2}
.ang-m img{width:100%;aspect-ratio:4/5;object-fit:cover;border-radius:var(--r)}
.ang h2{font-size:clamp(1.3rem,3vw,1.7rem)}.ang h4{margin:.9rem 0 .3rem}
.pbox{display:flex;gap:.6rem;background:rgba(220,38,38,.08);border:1px solid rgba(220,38,38,.25);border-radius:12px;padding:.7rem .85rem}.pbox span{color:#dc2626;font-weight:800}.pbox p{margin:0;color:var(--tx2)}
.aline{font-weight:700;color:var(--pr);margin:.6rem 0 0}
.tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px}.tiles div{background:var(--card);border:1px solid var(--ln);border-radius:12px;padding:.8rem;text-align:center;display:flex;flex-direction:column}.tiles small{color:var(--mu)}
.sizes{margin-top:16px;background:var(--card);border:1px solid var(--ln);border-radius:var(--r);padding:16px}.sizes h4{margin:0 0 .6rem}
.chips{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:8px}.chips span{border:1.5px solid var(--ln);border-radius:10px;padding:.35rem .8rem;font-weight:600}
.note{margin:.4rem 0 0;color:var(--tx2);font-size:.92rem}
.cmp{background:var(--card);border:1px solid var(--ln);border-radius:var(--r);overflow:hidden}
.cmp-r{display:grid;grid-template-columns:1.1fr 1fr 1fr;gap:8px;padding:.7rem .9rem;border-top:1px solid var(--ln);align-items:center;font-size:.92rem}.cmp-r:first-child{border-top:0}
.cmp-h{background:var(--chip)}.cmp .y{color:var(--pr)}.cmp .n{color:var(--mu);font-weight:500}
.fin{display:grid;grid-template-columns:.8fr 1.2fr;gap:24px;align-items:center;background:var(--card);border:1px solid var(--ln);border-radius:var(--r);padding:18px;margin:26px 0}
.fin img{width:100%;aspect-ratio:4/5;object-fit:cover;border-radius:calc(var(--r) - 4px)}.fin h2{font-size:clamp(1.4rem,3.5vw,2rem)}.fin .btn{text-align:center;text-decoration:none}
@media (max-width:820px){
  .ang,.fin{grid-template-columns:1fr;gap:14px}.ang.rev .ang-m{order:0}
  .ang-m img{aspect-ratio:1/1}.fin img{aspect-ratio:16/10}
  .trust{gap:6px}.trust div{padding:.5rem .35rem}
  .cmp-r{font-size:.84rem;padding:.6rem}
}
@media (prefers-reduced-motion:reduce){.mq-t{animation:none}}
.sec{padding:34px 0}.sec h2{font-size:1.5rem;font-weight:800;letter-spacing:-.01em;text-align:center;margin:0 0 1.1rem}
.hero h1{letter-spacing:-.015em}
@media(min-width:821px){.sec{padding:52px 0}.sec h2{font-size:2rem}.hero{gap:44px;padding-top:30px}.pics{grid-template-columns:repeat(3,minmax(0,1fr));gap:14px}}
`;
const THEME = {
  luxury: '--bg:#0f0d0b;--card:#1a1613;--tx:#f5efe6;--tx2:#d9cfc0;--mu:#a89b88;--ln:#3a322a;--ac:#c9a45c;--acTx:#1a1613;--pr:#e3c27d;--chip:#2a231d;--bar:#c9a45c;--barTx:#1a1613;--btn:linear-gradient(135deg,#e3c27d,#b48a3f);--btnTx:#1a1613;--inBg:#120f0d;--r:16px;--sh:0 10px 40px -20px #000;--bsh:0 10px 30px -12px rgba(201,164,92,.6);--f:"Noto Kufi Arabic","IBM Plex Sans Arabic",system-ui,sans-serif',
  minimal: '--bg:#ffffff;--card:#fafafa;--tx:#111;--tx2:#333;--mu:#777;--ln:#e8e8e8;--ac:#111;--acTx:#fff;--pr:#111;--chip:#f2f2f2;--bar:#111;--barTx:#fff;--btn:#111;--btnTx:#fff;--inBg:#fff;--r:10px;--sh:none;--bsh:none;--f:"IBM Plex Sans Arabic",system-ui,sans-serif',
  offer: '--bg:#fff7ed;--card:#fff;--tx:#1c1917;--tx2:#292524;--mu:#78716c;--ln:#fed7aa;--ac:#ea580c;--acTx:#fff;--pr:#dc2626;--chip:#ffedd5;--bar:#dc2626;--barTx:#fff;--btn:linear-gradient(135deg,#f97316,#dc2626);--btnTx:#fff;--inBg:#fff;--r:16px;--sh:0 12px 30px -18px rgba(234,88,12,.5);--bsh:0 12px 28px -10px rgba(220,38,38,.55);--f:"Cairo","IBM Plex Sans Arabic",system-ui,sans-serif',
  story: '--bg:#f6f3ef;--card:#fff;--tx:#2b2622;--tx2:#4a423b;--mu:#8a7f74;--ln:#e7dfd5;--ac:#b5654a;--acTx:#fff;--pr:#8f3f28;--chip:#efe6dc;--bar:#2b2622;--barTx:#f6f3ef;--btn:#b5654a;--btnTx:#fff;--inBg:#fff;--r:20px;--sh:0 10px 30px -22px rgba(0,0,0,.35);--bsh:0 10px 24px -12px rgba(181,101,74,.55);--f:"Amiri","IBM Plex Sans Arabic",system-ui,serif',
  rose: '--bg:#fff5f7;--card:#fff;--tx:#3b1d2a;--tx2:#5b3343;--mu:#9a6b7c;--ln:#f6d5df;--ac:#e11d74;--acTx:#fff;--pr:#be185d;--chip:#fde4ec;--bar:#f9c6d6;--barTx:#7a1240;--btn:linear-gradient(135deg,#f472b6,#e11d74);--btnTx:#fff;--inBg:#fff;--r:26px;--sh:0 14px 34px -22px rgba(225,29,116,.45);--bsh:0 12px 26px -12px rgba(225,29,116,.55);--f:"Tajawal","IBM Plex Sans Arabic",system-ui,sans-serif',
  olive: '--bg:#f4f5ef;--card:#fff;--tx:#23291c;--tx2:#3b4430;--mu:#6f7861;--ln:#dfe3d3;--ac:#B45309;--acTx:#fff;--pr:#4d6a2a;--chip:#e7ebdb;--bar:#7C4A03;--barTx:#f4f5ef;--btn:#B45309;--btnTx:#fff;--inBg:#fff;--r:14px;--sh:0 10px 28px -22px rgba(63,83,38,.5);--bsh:0 10px 22px -12px rgba(95,122,58,.55);--f:"Almarai","IBM Plex Sans Arabic",system-ui,sans-serif',
  navy: '--bg:#fbf8f1;--card:#fff;--tx:#14213d;--tx2:#25335a;--mu:#6b7591;--ln:#e5e0d2;--ac:#14213d;--acTx:#fbf8f1;--pr:#14213d;--chip:#efeadb;--bar:#14213d;--barTx:#f3e9cf;--btn:#14213d;--btnTx:#fbf8f1;--inBg:#fff;--r:8px;--sh:0 10px 28px -22px rgba(20,33,61,.5);--bsh:0 10px 22px -12px rgba(20,33,61,.55);--f:"Readex Pro","IBM Plex Sans Arabic",system-ui,sans-serif',
  burgundy: '--bg:#1f0b10;--card:#2b1218;--tx:#fbeef0;--tx2:#ecd3d8;--mu:#c09aa2;--ln:#4a2029;--ac:#e9b8a0;--acTx:#2b1218;--pr:#f3c9b3;--chip:#3a1820;--bar:#7a1f30;--barTx:#fbeef0;--btn:linear-gradient(135deg,#a3263d,#6d1424);--btnTx:#fff;--inBg:#1a090d;--r:12px;--sh:0 12px 34px -20px #000;--bsh:0 12px 28px -10px rgba(163,38,61,.6);--f:"Reem Kufi","IBM Plex Sans Arabic",system-ui,sans-serif',
  sand: '--bg:#f7efe3;--card:#fffaf2;--tx:#3a2a1c;--tx2:#5a4330;--mu:#94785d;--ln:#ead9c2;--ac:#c2683d;--acTx:#fff;--pr:#a24f28;--chip:#f0e1cb;--bar:#c2683d;--barTx:#fff7ec;--btn:#c2683d;--btnTx:#fff;--inBg:#fffaf2;--r:18px;--sh:0 12px 30px -22px rgba(162,79,40,.45);--bsh:0 10px 24px -12px rgba(194,104,61,.6);--f:"Changa","IBM Plex Sans Arabic",system-ui,sans-serif',
  mono: '--bg:#ffffff;--card:#f5f5f5;--tx:#000;--tx2:#111;--mu:#555;--ln:#000;--ac:#000;--acTx:#fff;--pr:#000;--chip:#ececec;--bar:#000;--barTx:#fff;--btn:#000;--btnTx:#fff;--inBg:#fff;--r:0px;--sh:none;--bsh:none;--f:"Rubik","IBM Plex Sans Arabic",system-ui,sans-serif',
  velvet: '--bg:#17111f;--card:#221a2e;--tx:#f3edfb;--tx2:#ddd2ee;--mu:#a998c0;--ln:#3a2e4c;--ac:#c4a1f0;--acTx:#1b1326;--pr:#d8bdfb;--chip:#2c223b;--bar:#4b2f73;--barTx:#f3edfb;--btn:linear-gradient(135deg,#9b6ddc,#5b3a96);--btnTx:#fff;--inBg:#130e1a;--r:20px;--sh:0 12px 34px -20px #000;--bsh:0 12px 28px -10px rgba(155,109,220,.55);--f:"El Messiri","IBM Plex Sans Arabic",system-ui,sans-serif',
  sky: '--bg:#f1f7fc;--card:#fff;--tx:#0f2a3f;--tx2:#23435c;--mu:#62809a;--ln:#d6e6f2;--ac:#1d7fc4;--acTx:#fff;--pr:#155f94;--chip:#e2eff9;--bar:#1d7fc4;--barTx:#fff;--btn:linear-gradient(135deg,#38a3e8,#1d6fb0);--btnTx:#fff;--inBg:#fff;--r:18px;--sh:0 14px 34px -22px rgba(29,127,196,.5);--bsh:0 12px 26px -12px rgba(29,127,196,.55);--f:"Baloo Bhaijaan 2","IBM Plex Sans Arabic",system-ui,sans-serif',
};
const FONT = {
  luxury: 'Noto+Kufi+Arabic:wght@400;600;700', minimal: 'IBM+Plex+Sans+Arabic:wght@400;600;700', offer: 'Cairo:wght@400;600;800', story: 'Amiri:wght@400;700&family=IBM+Plex+Sans+Arabic:wght@400;600',
  rose: 'Tajawal:wght@400;500;700;800', olive: 'Almarai:wght@400;700;800', navy: 'Readex+Pro:wght@400;500;700', burgundy: 'Reem+Kufi:wght@400;600;700&family=IBM+Plex+Sans+Arabic:wght@400;600',
  sand: 'Changa:wght@400;600;700', mono: 'Rubik:wght@400;600;800', velvet: 'El+Messiri:wght@400;600;700', sky: 'Baloo+Bhaijaan+2:wght@400;600;700',
};
// لمسات شكل خاصة بكل أسلوب (فوق الألوان والخط)
const STYLE_CSS = {
  rose: '.buy .price b{background:var(--chip);padding:.1rem .7rem;border-radius:999px}.btn,.cta,button[type=submit]{border-radius:999px!important}.gal .main{border-radius:32px}',
  olive: '.gal .main{border:6px solid #fff;box-shadow:0 0 0 1px var(--ln)}h1{letter-spacing:-.01em}',
  navy: '@media(min-width:821px){.hero .gal{order:2}}h1{border-bottom:3px solid var(--ac);padding-bottom:.4rem;display:inline-block}',
  burgundy: 'h1,h2{font-family:"Reem Kufi",var(--f)}h1{font-size:clamp(1.9rem,5vw,2.9rem)}.sec{border-top:1px solid var(--ln)}',
  sand: '.gal .main{border-radius:999px 999px var(--r) var(--r);aspect-ratio:3/4}.clips video{border-radius:999px 999px 16px 16px}',
  mono: 'h1{font-size:clamp(2rem,6vw,3.2rem);font-weight:800;line-height:1.1}h2{font-weight:800}.gal .main{border:2px solid #000}.thumbs button{border-radius:0}.thumbs button.on{border-color:#000}',
  velvet: '.buy{text-align:center}.buy .price{justify-content:center}.bul{text-align:start}h1{background:linear-gradient(90deg,#f3edfb,#c4a1f0);-webkit-background-clip:text;background-clip:text;color:transparent}',
  sky: '.buy{background:var(--card);border-radius:var(--r);padding:18px;box-shadow:var(--sh)}.gal .main{box-shadow:var(--sh)}',
};

function renderLp({ lp, product, content, media, variants, cities, pixels, actionPath, error, form = {}, preview = false, storeUrl = '', waLead = false }) {
  const t = T[lp.lang] || T.ar;
  const F0 = FIXED[lp.lang] || FIXED.ar, H = F0.h;
  const pre = ['lab', 'validated', 'producing'].includes(product.stage);
  const dl = setting('lab_delivery') || '';
  const PRE = { ar: ['طلب مسبق', `التوصيل ${dl}`, `هذا الموديل جديد ويُخاط حسب الطلب. التوصيل ${dl}، وتدفع فقط عند الاستلام.`],
    darija: ['طلب مسبق', `التوصيل ${dl}`, `هاد الموديل جديد وكيتخيط على حساب الطلب. التوصيل ${dl}، وكتخلصي غير ملّي يوصلك.`],
    fr: ['Précommande', `Livraison ${dl.replace('من', '').replace('حتى', '-').replace('أيام', 'jours')}`, 'Modèle nouveau, fabriqué à la commande. Paiement à la livraison.'] }[lp.lang] || [];
  const PRE_A = () => PRE[2];
  const F = pre ? { ...F0, trust: [F0.trust[0], [PRE[0], PRE[1]], F0.trust[2]], guarantee: PRE[2] } : F0;
  const dir = lp.lang === 'fr' ? 'ltr' : 'rtl';
  const MK = require('./markets').get(product.market), gulf = MK.code !== 'MA';
  const cur = gulf ? (lp.lang === 'fr' ? MK.symbol_fr : MK.symbol) : (lp.lang === 'fr' && setting('currency') === 'درهم' ? 'DH' : setting('currency'));
  const W = lp.lang === 'fr' ? frWord : x => x;
  const c = content;
  const images = media.filter(m => m.type === 'image');
  const videos = media.filter(m => m.type === 'video');
  const inStock = variants.filter(v => v.stock > 0);
  const off = lp.compare_price && lp.compare_price > lp.price ? Math.round(100 * (1 - lp.price / lp.compare_price)) : 0;
  const style = THEME[lp.style] ? lp.style : 'luxury';
  const vLabel = v => [v.size, v.color].filter(Boolean).map(W).join(' · ') || c.name || product.name;
  const main = images[0] || videos[0];
  const mainHtml = !main ? '' : main.type === 'image'
    ? `<img src="${h(main.src)}" alt="${h(c.name || product.name)}" id="mainImg" fetchpriority="high">`
    : `<video src="${h(main.src)}" muted playsinline autoplay loop preload="metadata"></video>`;
  const anim = c.animate !== false; const rv = anim ? ' rv' : '';
  const arr = v => (Array.isArray(v) ? v : []);
  const img = i => images.length ? images[i % images.length] : null;
  const bullets = arr(c.bullets).map(b => `<li>${h(b)}</li>`).join('');
  const faq = (pre ? [{ q: lp.lang === 'fr' ? 'Quand vais-je recevoir ma commande ?' : lp.lang === 'darija' ? 'إيمتا توصلني الطلبية؟' : 'متى تصلني الطلبية؟', a: PRE_A() }] : []).concat(arr(c.faq)).map(f => `<details><summary>${h(f.q)}</summary><p>${h(f.a)}</p></details>`).join('');
  const save2 = lp.offer2_price ? Math.round(2 * lp.price - lp.offer2_price) : 0;
  const pick2 = !!lp.offer2_price && form.qty !== '1';
  const SZ = ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', '2XL', '3XL', '4XL'];
  const sizes = [...new Set(inStock.map(v => W(v.size)).filter(Boolean))].sort((a, b) => { const i = SZ.indexOf(String(a).toUpperCase()), j = SZ.indexOf(String(b).toUpperCase()); return (i < 0 ? 99 : i) - (j < 0 ? 99 : j) || String(a).localeCompare(String(b), undefined, { numeric: true }); }), colors = [...new Set(inStock.map(v => v.color).filter(Boolean))].map(W);

  // المقاس واللون: أزرار بوحدهم، واللي سالا كيبان رمادي وما كيتختارش
  function pickerHtml() {
    const all = variants.filter(v => v.size || v.color);
    if (!all.length) return inStock[0] ? `<input type="hidden" name="variant" value="${inStock[0].id}">` : '';
    const sizesAll = [...new Set(all.map(v => W(v.size)).filter(Boolean))].sort((a, b) => { const i = SZ.indexOf(String(a).toUpperCase()), j = SZ.indexOf(String(b).toUpperCase()); return (i < 0 ? 99 : i) - (j < 0 ? 99 : j) || String(a).localeCompare(String(b), undefined, { numeric: true }); });
    const colorsAll = [...new Set(all.map(v => W(v.color)).filter(Boolean))];
    const map = all.map(v => ({ id: v.id, s: W(v.size) || '', c: W(v.color) || '', ok: v.stock > 0 }));
    const sel = map.find(m => String(m.id) === String(form.variant)) || (map.filter(m => m.ok).length === 1 ? map.find(m => m.ok) : null);
    const has = (k, val) => map.some(m => m[k] === val && m.ok);
    const row = (k, name, label, vals) => vals.length ? `<div class="vrow"><span class="vl">${h(label)}</span><div class="vbtns">${vals.map(x => `<label class="vb${has(k, x) ? '' : ' off'}"><input type="radio" name="${name}" value="${h(x)}"${sel && sel[k] === x ? ' checked' : ''}${has(k, x) ? '' : ' disabled'}><span>${h(x)}</span></label>`).join('')}</div></div>` : '';
    const L = lp.lang === 'fr' ? ['Taille', 'Couleur', 'Épuisé'] : lp.lang === 'darija' ? ['المقاس', 'اللون', 'سالا'] : ['المقاس', 'اللون', 'نفد'];
    return `<div class="vpick" id="vpick" data-map='${h(JSON.stringify(map))}' data-out="${h(L[2])}">${row('s', 'vsize', L[0], sizesAll)}${row('c', 'vcolor', L[1], colorsAll)}<input type="hidden" name="variant" id="vid" value="${sel ? sel.id : ''}"></div>
    <script>(function(){var b=document.getElementById('vpick'),m=JSON.parse(b.getAttribute('data-map')),o=document.getElementById('vid');function pick(){var s=(b.querySelector('[name=vsize]:checked')||{}).value||'',c=(b.querySelector('[name=vcolor]:checked')||{}).value||'';var hs=!!b.querySelector('[name=vsize]'),hc=!!b.querySelector('[name=vcolor]');b.querySelectorAll('[name=vcolor]').forEach(function(i){var ok=m.some(function(x){return x.c===i.value&&x.ok&&(!s||!hs||x.s===s)});i.disabled=!ok;i.parentNode.classList.toggle('off',!ok);if(!ok&&i.checked){i.checked=false;c=''}});b.querySelectorAll('[name=vsize]').forEach(function(i){var ok=m.some(function(x){return x.s===i.value&&x.ok});i.disabled=!ok;i.parentNode.classList.toggle('off',!ok)});var en=[].filter.call(b.querySelectorAll('[name=vcolor]'),function(i){return !i.disabled});if(!c&&en.length===1&&(s||!hs)){en[0].checked=true;c=en[0].value}var v=m.find(function(x){return x.ok&&(!hs||x.s===s)&&(!hc||x.c===c)});o.value=v&&(!hs||s)&&(!hc||c)?v.id:''}b.addEventListener('change',pick);pick()})()</script>`;
  }
  const formHtml = inStock.length ? `
  <form class="form" id="order" method="post" action="${h(actionPath)}" novalidate>
    <h3>${h(t.formTitle)}</h3>
    ${error ? `<div class="err">${h(error)}</div>` : ''}
    <div class="hp" aria-hidden="true" style="position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);opacity:0"><input name="website" tabindex="-1" autocomplete="off" aria-label="-"></div>
    <input type="hidden" name="utm" id="utm" value="${h(form.utm || '')}">
    ${lp.offer2_price ? `<div class="offers">
      <label class="ofr"><input type="radio" name="qty" value="1" ${pick2 ? '' : 'checked'}><span class="o-n">${h(t.one)}</span><span class="o-p"><b>${lp.price} ${h(cur)}</b></span></label>
      <label class="ofr"><input type="radio" name="qty" value="2" ${pick2 ? 'checked' : ''}><span class="o-n">${h(t.two)}${save2 > 0 ? `<em>${h(H.save)} ${save2} ${h(cur)}</em>` : ''}</span><span class="o-p"><b>${lp.offer2_price} ${h(cur)}</b>${save2 > 0 ? `<s>${2 * lp.price} ${h(cur)}</s>` : ''}</span></label>
    </div>` : '<input type="hidden" name="qty" value="1">'}
    ${pickerHtml()}
    ${sizes.length && (product.vertical || 'clothing') === 'clothing' ? `<button type="button" class="szq" id="szq">${h(t.sizeQ)}</button>
    <div class="szp" id="szp" hidden><div class="row2"><input type="number" inputmode="numeric" id="szh" min="120" max="210" placeholder="${h(t.height)}" aria-label="${h(t.height)}"><input type="number" inputmode="numeric" id="szw" min="30" max="200" placeholder="${h(t.weight)}" aria-label="${h(t.weight)}"></div>
      <button type="button" class="btn ghost" id="szc">${h(t.calc)}</button><p class="szr" id="szr" aria-live="polite"></p></div>` : ''}
    <div class="one"><input name="name" required maxlength="80" autocomplete="name" placeholder="${h(t.name)}" aria-label="${h(t.name)}" value="${h(form.name || '')}">
    <input name="phone" required inputmode="tel" autocomplete="tel" maxlength="20" placeholder="${h(gulf ? require('./markets').placeholder(MK.code) : t.phone)}" aria-label="${h(t.phone)}" dir="ltr" value="${h(form.phone || '')}"></div>
    ${gulf ? `<select name="city" required aria-label="${h(lp.lang === 'fr' ? 'Ville' : 'المدينة')}"><option value="">${h(lp.lang === 'fr' ? 'Ville' : 'المدينة')}…</option>${require('./markets').cities(MK.code).map(ci => `<option${form.city === ci.name ? ' selected' : ''}>${h(ci.name)}</option>`).join('')}</select>` : ''}
    <input name="address" required maxlength="200" autocomplete="street-address" placeholder="${h(gulf ? (lp.lang === 'fr' ? 'Quartier, rue, bâtiment' : 'المنطقة، الشارع، رقم المبنى') : t.addrPh)}" aria-label="${h(t.cityAddr)}" value="${h(form.address || '')}">
    ${waLead && !gulf ? `<label class="walead"><input type="checkbox" name="wa_ok" value="1" id="waok"> ${h(lp.lang === 'fr' ? 'Recevoir un message WhatsApp si je ne termine pas ma commande' : lp.lang === 'darija' ? 'صيفطو ليا رسالة فواتساب إلا ما كملتش الطلب' : 'أرسلوا لي رسالة واتساب إن لم أكمل الطلب')}</label>
    <script>(function(){var f=document.getElementById('order'),c=document.getElementById('waok'),sent=0;function go(){if(sent||!c.checked)return;var E=f.elements,p=E.phone.value.replace(/\D/g,'');if(p.length<10)return;sent=1;var d=new URLSearchParams({name:E.name.value,phone:E.phone.value,variant:(E.variant||{}).value||''});fetch(${JSON.stringify(String(actionPath).replace(/\/order$/, '/lead'))},{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:d,keepalive:true}).catch(function(){})}f.elements.phone.addEventListener('blur',go);c.addEventListener('change',go)})()</script>` : ''}
    <button class="btn" type="submit">${h(c.cta || t.order)} · <span id="tot">${pick2 ? lp.offer2_price : lp.price} ${h(cur)}</span></button>
    <p class="gnote"><span class="gi">✓</span>${h(F.trust[0][0])} · ${h(F.trust[2][0])}</p>
  </form>` : `<div class="form"><p>${h(t.soldout)}</p></div>`;
  const trust = `<div class="trust">${F.trust.map(([a, b]) => `<div><b>${h(a)}</b><small>${h(b)}</small></div>`).join('')}</div>`;

  const marquee = arr(c.marquee).length ? `<div class="mq" aria-hidden="true"><div class="mq-t">${[0, 1].map(() => arr(c.marquee).map(x => `<span>${h(x)}</span>`).join('')).join('')}</div></div>` : '';
  const pains = arr(c.pains).length ? `<section class="sec${rv}"><h2 class="ctr">${h(c.pains_title || H.pains)}</h2><div class="pains">${arr(c.pains).map((p, i) => `<div class="pain"><span class="pn">${i + 1}</span><b>${h(p.t)}</b><p>${h(p.d)}</p></div>`).join('')}</div></section>` : '';
  const angleList = arr(c.angles).map((a, i) => {
    const im = img(i + 1);
    return `<section class="sec ang${i % 2 ? ' rev' : ''}${rv}">${im ? `<div class="ang-m"><img src="${h(im.src)}" alt="" loading="lazy"></div>` : ''}<div class="ang-t">
      <h2>${h(a.title)}</h2>${a.pain ? `<div class="pbox"><span>✕</span><p>${h(a.pain)}</p></div>` : ''}
      <h4>${h(H.gets)}</h4><ul class="bul">${a.gets.map(g => `<li>${h(g)}</li>`).join('')}</ul>${a.line ? `<p class="aline">${h(a.line)}</p>` : ''}</div></section>`;
  });
  const angles = angleList.slice(0, 1).join(''), anglesRest = angleList.slice(1).join('');
  const details = arr(c.details).length || sizes.length || colors.length ? `<section class="sec${rv}"><h2 class="ctr">${h(H.details)}</h2>
    ${arr(c.details).length ? `<div class="tiles">${arr(c.details).map(d => `<div><small>${h(d.k)}</small><b>${h(d.v)}</b></div>`).join('')}</div>` : ''}
    ${sizes.length || colors.length ? `<div class="sizes"><h4>${h(H.sizes)}</h4>${sizes.length ? `<div class="chips">${sizes.map(s => `<span>${h(s)}</span>`).join('')}</div>` : ''}${colors.length ? `<div class="chips">${colors.map(s => `<span>${h(s)}</span>`).join('')}</div>` : ''}${c.size_note ? `<p class="note">${h(c.size_note)}</p>` : ''}</div>` : ''}
  </section>` : '';
  const steps = `<section class="sec${rv}"><h2 class="ctr">${h(H.steps)}</h2><div class="steps">${F.steps.map(([a, b], i) => `<div><span class="pn">${i + 1}</span><b>${h(a)}</b><p>${h(b)}</p></div>`).join('')}</div></section>`;
  const fears = arr(c.fears).length ? `<section class="sec${rv}"><h2 class="ctr">${h(H.fears)}</h2><div class="fears">${arr(c.fears).map(f => `<div><b>${h(f.q)}</b><p>${h(f.a)}</p></div>`).join('')}</div></section>` : '';
  const compare = arr(c.compare).length ? `<section class="sec${rv}"><h2 class="ctr">${h(H.compare)}</h2><div class="cmp"><div class="cmp-r cmp-h"><span></span><b>${h(H.us)}</b><b>${h(H.them)}</b></div>${arr(c.compare).map(r => `<div class="cmp-r"><span>${h(r.k)}</span><b class="y">✓ ${h(r.us)}</b><b class="n">${h(r.them || '—')}</b></div>`).join('')}</div></section>` : '';
  // Short clips go in the middle of the page, large enough to see how the model looks worn.
  const vid = m => `<video src="${h(m.src)}"${m.poster ? ` poster="${h(m.poster)}"` : ''} muted playsinline loop ${anim ? 'data-auto' : 'controls'} preload="metadata"></video>`;
  const vids = videos.length ? `<section class="sec${rv}"><h2 class="ctr">${h(c.videos_title || H.videos || '')}</h2><div class="clips n${Math.min(videos.length, 4)}">${videos.slice(0, 4).map(vid).join('')}</div></section>` : '';
  const fin = img(images.length > 2 ? 2 : 0);
  const sticky = !!c.sticky && inStock.length;

  return `<!doctype html><html lang="${lp.lang === 'fr' ? 'fr' : 'ar'}" dir="${dir}"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${h(c.headline || product.name)}</title>
<meta name="description" content="${h(c.subheadline || '')}">
<meta property="og:title" content="${h(c.headline || product.name)}">${images[0] ? `<meta property="og:image" content="${h(images[0].abs || images[0].src)}">` : ''}
${preview ? '<meta name="robots" content="noindex">' : ''}
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=${FONT[style]}&display=swap">
<style>:root{${THEME[style]}}${CSS}${CSS2}${STYLE_CSS[style] || ''}</style>
${anim ? '<script>document.documentElement.classList.add("js")</script>' : ''}
${preview ? '' : pixelHead(pixels)}
</head><body class="st-${style}${sticky ? ' has-sticky' : ''}">
${preview ? '<div class="bar" style="background:#111;color:#a3e635">معاينة — البيكسلات لا تعمل هنا ولا تُسجَّل الطلبيات</div>' : ''}
<div class="bar">${pre ? `${h(PRE[0])} · ${h(PRE[1])} · ${h(t.cod)}` : `${h(t.cod)} · ${h(t.ship)}`}${c.urgency ? ' · ' + h(c.urgency) : ''}</div>
${c.brand ? (storeUrl ? `<a class="brand" href="${h(storeUrl)}" style="text-decoration:none;color:inherit;display:block">${h(c.brand)}</a>` : `<div class="brand">${h(c.brand)}</div>`) : ''}
<div class="wrap">
  <section class="hero">
    <div class="gal">
      <div class="main">${mainHtml}</div>
      ${images.length > 1 ? `<div class="thumbs">${images.slice(0, 10).map((m, i) => `<button type="button" class="${i ? '' : 'on'}" data-src="${h(m.src)}"><img src="${h(m.src)}" alt="" loading="lazy"></button>`).join('')}</div>` : ''}
    </div>
    <div class="buy">
      <h1>${h(c.headline || product.name)}</h1>
      ${c.subheadline ? `<p class="sub">${h(c.subheadline)}</p>` : ''}
      <div class="price"><b>${lp.price} ${h(cur)}</b>${off ? `<s>${lp.compare_price} ${h(cur)}</s><span class="off">-${off}%</span>` : ''}</div>
      ${bullets ? `<ul class="bul">${bullets}</ul>` : ''}
      ${formHtml}
      ${trust}
    </div>
  </section>
</div>
${marquee}
<div class="wrap">
  ${style === 'story' && c.description ? `<section class="sec${rv}"><div class="story desc">${h(c.description)}</div></section>` : ''}
  ${pains}
  ${angles}
  ${vids}
  ${anglesRest}
  ${details}
  ${images.length > 3 ? `<section class="sec${rv}"><h2 class="ctr">${h(H.gallery)}</h2><div class="pics">${images.slice(1, 13).map(m => `<img src="${h(m.src)}" alt="" loading="lazy">`).join('')}</div></section>` : ''}
  ${steps}
  ${fears}
  ${compare}
  ${style !== 'story' && c.description ? `<section class="sec${rv}"><p class="desc">${h(c.description)}</p></section>` : ''}
  ${faq ? `<section class="sec${rv}"><h2 class="ctr">${h(t.faq)}</h2>${faq}</section>` : ''}
  ${inStock.length ? `<section class="sec fin${rv}">${fin ? `<img src="${h(fin.src)}" alt="" loading="lazy">` : ''}<div><h2>${h(c.final_title || H.final)}</h2><p class="sub">${h(c.guarantee || F.guarantee)}</p><a class="btn" href="#order" data-go>${h(c.cta || t.order)}</a></div></section>` : ''}
  <div class="foot">${h(t.cod)} · ${h(t.ship)}</div>
</div>
${sticky ? `<div class="sticky" id="stk" aria-hidden="true"><b>${lp.price} ${h(cur)}</b><a class="btn" href="#order" data-go>${h(c.cta || t.order)}</a></div>` : ''}
<script>
(function(){
  var io=('IntersectionObserver' in window);
  if(io){var ro=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){e.target.classList.add('in');ro.unobserve(e.target)}})},{threshold:.12});document.querySelectorAll('.rv').forEach(function(el){ro.observe(el)});
    var vo=new IntersectionObserver(function(es){es.forEach(function(e){var v=e.target;if(e.isIntersecting){var p=v.play();if(p&&p.catch)p.catch(function(){})}else v.pause()})},{threshold:.4});document.querySelectorAll('video[data-auto]').forEach(function(v){vo.observe(v)});
  }else{document.querySelectorAll('.rv').forEach(function(el){el.classList.add('in')});document.querySelectorAll('video[data-auto]').forEach(function(v){v.controls=true})}
  var of=document.getElementById('order');
  function goForm(e){if(!of)return;e.preventDefault();of.scrollIntoView({behavior:'smooth',block:'start'});var n=of.querySelector('input[name=name]');if(n)setTimeout(function(){n.focus({preventScroll:true})},500)}
  document.querySelectorAll('[data-go]').forEach(function(a){a.addEventListener('click',goForm)});
  var stk=document.getElementById('stk');
  if(stk&&of){var formIn=true,past=false;
    function upd(){var on=past&&!formIn;stk.classList.toggle('on',on);stk.setAttribute('aria-hidden',on?'false':'true')}
    if(io){new IntersectionObserver(function(es){formIn=es[0].isIntersecting;past=past||(!formIn&&window.scrollY>200);upd()},{threshold:0}).observe(of)}
    window.addEventListener('scroll',function(){if(window.scrollY>200)past=true;upd()},{passive:true});
  }
  var cur=${JSON.stringify(' ' + cur)},p1=${Number(lp.price)},p2=${Number(lp.offer2_price) || 0};
  document.querySelectorAll('.thumbs button').forEach(function(b){b.onclick=function(){var m=document.getElementById('mainImg');if(m)m.src=b.dataset.src;document.querySelectorAll('.thumbs button').forEach(function(x){x.classList.remove('on')});b.classList.add('on')}});
  var f=of;if(!f)return;
  var u=document.getElementById('utm');if(u&&!u.value)u.value=location.search.slice(1,500);
  function tot(){var q=(f.querySelector('input[name=qty]:checked')||f.querySelector('input[name=qty]'));document.getElementById('tot').textContent=((q&&q.value==='2'&&p2)?p2:p1)+cur}
  f.addEventListener('change',tot);tot();
  var VS=${JSON.stringify(inStock.map(v => ({ id: v.id, s: W(v.size || ''), c: v.color || '' })))},TX=${JSON.stringify({ res: t.sizeRes, note: t.sizeNote, one: t.sizeOne, out: t.sizeOut, ask: t.sizeAsk, bad: t.sizeBad })};
  var szq=document.getElementById('szq');if(szq){szq.onclick=function(){var p=document.getElementById('szp');p.hidden=!p.hidden};
    document.getElementById('szc').onclick=function(){var hh=+document.getElementById('szh').value,ww=+document.getElementById('szw').value,r=document.getElementById('szr');
      if(!(hh>=120&&hh<=210&&ww>=30&&ww<=200)){r.textContent=TX.bad;return}
      var eu=ww<=48?34:ww<=54?36:ww<=60?38:ww<=66?40:ww<=73?42:ww<=80?44:ww<=88?46:ww<=96?48:50;if(hh>=176&&eu<50)eu+=2;
      var L={34:'XS',36:'S',38:'M',40:'L',42:'XL',44:'XXL',46:'3XL',48:'4XL'},labels=[],sel=f.querySelector('select[name=variant]');
      VS.forEach(function(v){if(v.s&&labels.indexOf(v.s)<0)labels.push(v.s)});
      var pick=null,state='ask';
      labels.forEach(function(l){var m=String(l).match(/^(\d{2})\s*-\s*(\d{2})$/);if(m){if(eu>=+m[1]&&eu<=+m[2]){pick=l;state='ok'}else if(state==='ask')state='out'}});
      if(!pick){var nums=labels.filter(function(l){return /^\d{2}$/.test(l)}).map(Number).sort(function(a,b){return a-b});for(var i=0;i<nums.length;i++)if(nums[i]>=eu){pick=String(nums[i]);state='ok';break}if(!pick&&nums.length)state='out'}
      if(!pick&&L[eu]&&labels.indexOf(L[eu])>=0){pick=L[eu];state='ok'}
      if(!pick&&labels.length===1&&!/\d/.test(labels[0]))state='one';
      if(pick){var cur=sel&&VS.filter(function(v){return String(v.id)===sel.value})[0],col=cur?cur.c:'',m2=VS.filter(function(v){return v.s===pick&&(!col||v.c===col)})[0]||VS.filter(function(v){return v.s===pick})[0];if(sel&&m2){sel.value=m2.id;sel.dispatchEvent(new Event('change',{bubbles:true}))}
        r.textContent=labels.length===1?TX.one:TX.res+' '+pick+'. '+TX.note}else r.textContent=state==='one'?TX.one:state==='out'?TX.out:TX.ask}}
  var started=false;f.addEventListener('focusin',function(){if(started)return;started=true;${preview ? '' : pixelEvent(pixels, 'checkout', { value: lp.price, currency: MK.currency, contentId: product.code || product.id })}});
  f.addEventListener('submit',function(e){var ok=true;f.querySelectorAll('[required]').forEach(function(i){if(!String(i.value).trim()){ok=false;i.style.borderColor='#dc2626'}else i.style.borderColor=''});var ph=f.querySelector('[name=phone]');if(ph&&!/^(\\+?212|0)[5-7][0-9 ]{8,11}$/.test(ph.value.replace(/[\\s.-]/g,''))){ok=false;ph.style.borderColor='#dc2626'}if(!ok){e.preventDefault();alert(${JSON.stringify(t.err)});return}f.querySelector('button[type=submit]').disabled=true});
})();
${preview ? '' : pixelEvent(pixels, 'view', { value: lp.price, currency: MK.currency, contentId: product.code || product.id })}
</script>
</body></html>`;
}

// صفحة الشكر: كتشكر الكليانة، كتعاود ليها الطلبية، وكتوجدها للمكالمة ديال التأكيد باش يطلع التأكيد
const THX = {
  darija: { hi: n => `شكرا ${n}!`, hi0: 'شكرا بزاف!', got: 'الطلبية ديالك وصلاتنا', call: 'غادي نعيطو ليك قريب باش نأكدو معاك المقاس والعنوان.', ans: 'جاوبي على التيليفون ملي نعيطو، باش نصيفطو ليك الطلبية بلا تأخير.', ph: 'غادي نعيطو على هاد الرقم:', wrong: 'إلا كان الرقم غالط، دوزي الطلب من جديد بالرقم الصحيح.', sum: 'الطلبية ديالك', size: 'المقاس واللون', qty: 'الكمية', tot: 'المجموع', pay: 'كتخلصي ملّي توصلك الطلبية، ماشي دابا.', love: b => `شكرا على الثقة ديالك ف${b}. فرحانين بيك، ونتمناو يعجبك بزاف.`, ref: 'رقم الطلبية', back: 'رجعي للصفحة' },
  ar: { hi: n => `شكراً ${n}!`, hi0: 'شكراً جزيلاً!', got: 'وصلنا طلبك', call: 'سنتصل بك قريباً لتأكيد المقاس والعنوان.', ans: 'أجيبي على الهاتف عند اتصالنا حتى نرسل طلبك دون تأخير.', ph: 'سنتصل على هذا الرقم:', wrong: 'إذا كان الرقم خاطئاً، أعيدي الطلب بالرقم الصحيح.', sum: 'طلبك', size: 'المقاس واللون', qty: 'الكمية', tot: 'المجموع', pay: 'الدفع عند استلام الطلب، وليس الآن.', love: b => `شكراً لثقتك في ${b}. سعداء بك ونتمنى أن يعجبك.`, ref: 'رقم الطلب', back: 'العودة إلى الصفحة' },
  fr: { hi: n => `Merci ${n} !`, hi0: 'Merci beaucoup !', got: 'Votre commande est bien reçue', call: 'Nous vous appelons bientôt pour confirmer la taille et l’adresse.', ans: 'Répondez à notre appel pour que votre commande parte sans retard.', ph: 'Nous appellerons ce numéro :', wrong: 'Si le numéro est faux, refaites la commande avec le bon numéro.', sum: 'Votre commande', size: 'Taille et couleur', qty: 'Quantité', tot: 'Total', pay: 'Vous payez à la livraison, pas maintenant.', love: b => `Merci pour votre confiance en ${b}. Nous espérons qu’il vous plaira.`, ref: 'N° de commande', back: 'Retour à la page' },
};
const THX_CSS = `.thx2{max-width:560px;margin:0 auto;padding:28px 16px 48px}
.thx2 .ok{width:64px;height:64px;border-radius:50%;display:grid;place-items:center;margin:0 auto 12px;background:var(--btn);color:var(--btnTx);font-size:2rem;font-weight:800}
.thx2 h1{text-align:center;margin:0;font-size:1.7rem}.thx2 .got{text-align:center;color:var(--tx2);margin:.3rem 0 1.2rem;font-weight:600}
.thx2 .call{border:2px solid var(--ac);border-radius:var(--r);padding:16px;margin-bottom:14px;background:var(--card)}
.thx2 .call b{display:block;font-size:1.08rem;margin-bottom:.35rem}.thx2 .call p{margin:.25rem 0;color:var(--tx2)}
.thx2 .ph{display:inline-block;font-size:1.25rem;font-weight:800;letter-spacing:.04em;margin:.3rem 0;color:var(--tx)}
.thx2 .wrong{font-size:.86rem;color:var(--mu)}
.thx2 .sum{border:1px solid var(--ln);border-radius:var(--r);padding:14px 16px;background:var(--card);margin-bottom:14px}
.thx2 .sum h2{font-size:1rem;margin:0 0 .5rem}.thx2 .row{display:flex;justify-content:space-between;gap:12px;padding:.45rem 0;border-bottom:1px dashed var(--ln)}
.thx2 .row:last-of-type{border:0}.thx2 .row span{color:var(--tx2)}.thx2 .tot b{font-size:1.15rem;color:var(--pr)}
.thx2 .pay{margin:.6rem 0 0;font-weight:600}.thx2 .love{text-align:center;color:var(--tx2);margin:18px 0 10px}
.thx2 .ref{text-align:center;color:var(--mu);font-size:.86rem}.thx2 .back{text-align:center;margin-top:10px}`;
function renderThanks({ lp, product, order, pixels, backPath }) {
  const t = T[lp.lang] || T.ar, x = THX[lp.lang] || THX.darija;
  const style = THEME[lp.style] ? lp.style : 'luxury';
  let c = {}; try { c = JSON.parse(lp.content_json || '{}'); } catch {}
  const pname = c.name || product.name;
  const cur = order.currency && order.currency !== 'MAD' ? require('./markets').symbol(order.market, lp.lang) : lp.lang === 'fr' && setting('currency') === 'درهم' ? 'DH' : setting('currency');
  const items = q.all('SELECT i.qty, v.size, v.color FROM order_items i LEFT JOIN variants v ON v.id = i.variant_id WHERE i.order_id = ?', order.id);
  const qty = items.reduce((a, i) => a + (i.qty || 1), 0) || 1;
  const vs = [...new Set(items.map(i => [i.size, i.color].filter(Boolean).join(' · ')).filter(Boolean))].join('، ');
  const first = String(order.customer_name || '').trim().split(/\s+/)[0];
  const brand = c.brand || lp.title || '';
  return `<!doctype html><html lang="${lp.lang === 'fr' ? 'fr' : 'ar'}" dir="${lp.lang === 'fr' ? 'ltr' : 'rtl'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>${h(t.thanks)}</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=${FONT[style]}&display=swap">
<style>:root{${THEME[style]}}${CSS}${THX_CSS}</style>${pixelHead(pixels)}</head><body>
${c.brand ? `<div class="brand">${h(c.brand)}</div>` : ''}
<main class="thx2">
  <div class="ok">✓</div>
  <h1>${h(first ? x.hi(first) : x.hi0)}</h1>
  <p class="got">${h(x.got)}</p>
  <section class="call"><b>📞 ${h(x.call)}</b><p>${h(x.ans)}</p>${order.phone ? `<p>${h(x.ph)}<br><span class="ph" dir="ltr">${h(order.phone)}</span></p><p class="wrong">${h(x.wrong)}</p>` : ''}</section>
  <section class="sum"><h2>${h(x.sum)}</h2>
    <div class="row"><span>${h(pname)}</span><b></b></div>
    ${vs ? `<div class="row"><span>${h(x.size)}</span><b>${h(vs)}</b></div>` : ''}
    <div class="row"><span>${h(x.qty)}</span><b>${qty}</b></div>
    <div class="row tot"><span>${h(x.tot)}</span><b>${order.total_price} ${h(cur)}</b></div>
    <p class="pay">${h(x.pay)}</p></section>
  ${brand ? `<p class="love">${h(x.love(brand))}</p>` : ''}
  <p class="ref">${h(x.ref)}: <b dir="ltr">${h(order.ref)}</b></p>
  <p class="back"><a href="${h(backPath)}">${h(x.back)}</a></p>
</main>
<script>${pixelEvent(pixels, 'purchase', { value: order.total_price, currency: order.currency || 'MAD', eventId: order.ref, contentId: product.code || product.id })}</script>
</body></html>`;
}

module.exports = { STYLES, LANGS, T, renderLp, renderThanks, pixelHead, pixelEvent, safeId };
