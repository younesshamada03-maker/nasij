'use strict';
// سيت العيادة، النسخة 2 (data.theme === 'clinic2'): 3 لغات (?l=fr / ?l=en)، ديزاين حبر وبورسلين، سنّة 3D كتفرق لطبقاتها مع السكرول.
// الأقسام: المسرح (الهيرو + التشريح)، جملة كتضوي مع السكرول، «شنو كتلاحظ؟»، فهرس العلاجات، التقنيات، الحالات الحقيقية،
// علاش كنأخرو، الطبيبة، الزيارة الأولى، الريلز، الأسئلة، والحجز فـ 3 خطوات.
// التصاور ph-* مؤقتة (من سيتات عيادات أخرى، معاينة خاصة noindex) ومكتوب عليها «صورة مؤقتة»، u-* و amb-* توضيحية (Unsplash).
// s.L كيتحط فالراوتر قبل ما نرسمو (اللغة ديال الطلب).
const V2 = require('./store-v2');
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const DIR = { ar: 'rtl', fr: 'ltr', en: 'ltr' };
const LN = { ar: 'ع', fr: 'FR', en: 'EN' }, LF = { ar: 'العربية', fr: 'Français', en: 'English' };
const TOOTH = 'M30 8c-9 0-16 6-16 16 0 9 4 15 6 24 2 9 2 20 7 24 4 3 7-2 8-9 1-6 2-11 5-11s4 5 5 11c1 7 4 12 8 9 5-4 5-15 7-24 2-9 6-15 6-24 0-10-7-16-16-16-5 0-7 2-10 2s-5-2-10-2Z';
const tooth = cls => `<svg class="${cls || 'tg'}" viewBox="0 0 80 80" aria-hidden="true"><path d="${TOOTH}"/></svg>`;

function ctx(s) {
  const d = s.d, L = d.langs.includes(s.L) ? s.L : 'ar';
  const t = x => (x == null ? '' : typeof x === 'string' ? x : (x[L] != null ? x[L] : x.ar));
  const U = k => t(d.ui[k]);
  const base = `/wakala/s/${s.slug}`, lq = L === 'ar' ? '' : '?l=' + L;
  const href = (p, h) => `${base}${p || ''}${lq}${h ? '#' + h : ''}`;
  const tbd = `<span class="tbd">${esc(U('tbd'))}</span>`;
  const svc = p => p.i18n[L] || p.i18n.ar;
  function img(key, alt, cls, eager) {
    const u = V2.mediaUrl(s, key + '.jpg');
    const ph = /^ph-/.test(key), il = /^(u|amb)-/.test(key);
    const tag = ph ? `<span class="badge b-ph">${esc(U('ph'))}</span>` : il ? `<span class="badge">${esc(U('ill'))}</span>` : '';
    const im = u ? `<img src="${u}" alt="${esc(alt)}"${eager ? ' fetchpriority="high"' : ' loading="lazy"'} decoding="async" draggable="false">` : `<span class="noimg" role="img" aria-label="${esc(alt)}"></span>`;
    return `<figure class="pic ${ph ? 'is-ph ' : ''}${cls || ''}">${im}${tag}</figure>`;
  }
  return { s, d, L, t, U, base, lq, href, tbd, svc, img, dir: DIR[L] };
}

function ba(c, k, cs, eager) {
  const { t, U } = c;
  return `<div class="ba" style="--ar:${esc(k.ratio || '4/5')}" data-ba>
  <div class="ba-b">${c.img(k.before, U('before') + ': ' + t(k).t, '', eager)}</div>
  <div class="ba-a">${c.img(k.after, U('after') + ': ' + t(k).t, '', eager)}</div>
  <span class="ba-l ba-lb">${esc(U('before'))}</span><span class="ba-l ba-la">${esc(U('after'))}</span>
  <span class="ba-h" aria-hidden="true"><i></i></span>
  <input class="ba-r" type="range" min="0" max="100" value="50" aria-label="${esc(U('drag'))}: ${esc(t(k).t)}">
</div>`;
}

function shell(s, title, body, extra) {
  const c = ctx(s), { d, L, U, t, href } = c, b = d.brand;
  const ig = b.instagram ? `https://www.instagram.com/${encodeURIComponent(b.instagram)}/` : '';
  const self = (extra && extra.self) || '';
  const langs = d.langs.map(x => `<a href="/wakala/s/${s.slug}${self}${x === 'ar' ? '' : '?l=' + x}" hreflang="${x}" lang="${x}" title="${LF[x]}"${x === L ? ' aria-current="true"' : ''}>${LN[x]}</a>`).join('');
  const nav = U('nav'), ids = ['care', 'tech', 'cases', 'doctor', 'faq'];
  const cfg = {
    slug: s.slug, L, slots: d.slots, closed: d.closed || [0],
    svcs: d.products.map(p => ({ id: p.id, name: c.svc(p).name })),
    t: ['days', 'months', 'at', 'e_svc', 'e_when', 'e_name', 'e_phone', 'e_net', 'next', 'send'].reduce((o, k) => (o[k] = U(k), o), {}),
  };
  const pageTitle = s._title ? `${s._title} · ${t(b.names)}` : U('title');
  return `<!doctype html><html lang="${L}" dir="${c.dir}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${esc(pageTitle)}</title><meta name="robots" content="noindex, nofollow"><meta name="theme-color" content="#0f1a22">
<meta name="description" content="${esc(U('sub'))}">
<link rel="preload" href="/static/wakala/fonts/Alexandria-${L === 'ar' ? 'arabic' : 'latin'}.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/static/wakala/fonts/alexandria.css?v=1"><link rel="stylesheet" href="/static/wakala/fonts/instrument.css?v=1">
<link rel="stylesheet" href="/static/wakala/clinic2.css?v=3"></head>
<body class="c2 l-${L}">
<div class="pre" aria-hidden="true"><svg viewBox="0 0 80 80"><path d="${TOOTH}"/></svg></div>
<a class="skip" href="#main">${L === 'ar' ? 'انتقل إلى المحتوى' : L === 'fr' ? 'Aller au contenu' : 'Skip to content'}</a>
<header class="hd"><div class="wrap hd-in">
  <a class="logo" href="${href('')}">${tooth('lg')}<span><b>${esc(t(b.names))}</b><small dir="ltr">${esc(b.latin)}</small></span></a>
  <nav class="hd-nav" aria-label="menu">${nav.map((n, i) => `<a href="${href('', ids[i])}">${esc(n)}</a>`).join('')}</nav>
  <div class="hd-end"><nav class="langs" aria-label="language">${langs}</nav>
  <a class="bt sm" href="${href('', 'book')}" data-ev="Contact">${esc(U('book'))}</a></div>
</div></header>
<main id="main">${body}</main>
<footer class="ft"><div class="wrap ft-in">
  <div class="ft-brand">${tooth('lg')}<b>${esc(t(b.names))}</b><p dir="ltr">${esc(b.latin)}</p><p>${esc(U('kicker'))}</p></div>
  <div><h3>${esc(U('ft_addr'))}</h3><p>${b.address ? esc(t(b.address)) : c.tbd}</p><h3>${esc(U('ft_hours'))}</h3><p>${b.hours ? esc(t(b.hours)) : c.tbd}</p>${b.map ? `<a href="${esc(b.map)}" target="_blank" rel="noopener">Google Maps</a>` : ''}</div>
  <div><h3>${esc(U('ft_contact'))}</h3>${b.phone ? `<a href="tel:${esc(b.phone)}" dir="ltr">${esc(b.phone)}</a>` : `<p>${esc(U('ft_phone'))}: ${c.tbd}</p>`}${b.whatsapp ? `<a href="https://wa.me/${esc(b.whatsapp)}" target="_blank" rel="noopener" data-ev="Contact">WhatsApp</a>` : ''}${ig ? `<a href="${ig}" target="_blank" rel="noopener" dir="ltr">@${esc(b.instagram)}</a>` : ''}</div>
  <div><h3>${esc(U('tr_h'))}</h3>${d.products.map(p => `<a href="${href('/p/' + p.id)}">${esc(c.svc(p).name)}</a>`).join('')}</div>
</div><p class="wrap ft-note">${esc(U('ft_note'))}</p></footer>
<script>window.WKC2=${JSON.stringify(cfg).replace(/</g, '\\u003c')};</script>
${extra && extra.js ? `<script>${extra.js}</script>` : ''}
<script src="/static/wakala/clinic2.js?v=2" defer></script></body></html>`;
}

// المسرح: الهيرو هو أول لوحة، من بعد 4 لوحات للطبقات. السنّة sticky وكتتفرق مع السكرول.
function stage(c) {
  const { U, t, d } = c, lay = d.ui.layers.map(t);
  const h1 = U('h1').split('\n').map(x => `<span class="ln"><span>${esc(x)}</span></span>`).join('');
  return `<section class="stage" id="top" data-stage>
  <div class="st-sticky"><div class="st-bg" aria-hidden="true"></div><canvas class="st-cv" data-t3 aria-label="${esc(U('an_h'))}"></canvas>
    <ol class="st-dots" aria-hidden="true">${[0, 1, 2, 3, 4].map(i => `<li${i ? '' : ' class="on"'}></li>`).join('')}</ol></div>
  <div class="st-panels">
    <div class="sp sp-hero" data-step="0"><div class="sp-in">
      <p class="kick">${esc(U('kicker'))}</p><h1>${h1}</h1><p class="lead">${esc(U('sub'))}</p>
      <div class="ctas"><a class="bt big" href="#book" data-ev="Contact">${esc(U('book'))}</a><a class="bt ghost" href="#cases">${esc(U('cta2'))}</a></div>
      <p class="hint"><span class="hint-l" aria-hidden="true"></span>${esc(U('scroll'))}</p></div></div>
    ${lay.map((l, i) => `<div class="sp" data-step="${i + 1}"><div class="sp-in">${i === 0 ? `<p class="kick">${esc(U('an_h'))}</p>` : ''}
      <p class="sp-k"><span>${i + 1}</span>/4</p><h2>${esc(l[0])}</h2><p class="lead">${esc(l[1])}</p>${i === 0 ? `<p class="mute">${esc(U('an_p'))}</p>` : ''}</div></div>`).join('')}
  </div>
</section>`;
}

function mani(c) {
  const w = c.U('mani').split(/\s+/).map(x => `<span>${esc(x)}</span>`).join(' ');
  return `<section class="mani" data-mani><div class="wrap"><p class="mani-t">${w}</p></div></section>`;
}

function symptoms(c) {
  const { d, t, U } = c;
  return `<section class="sec sy" id="notice"><div class="wrap sy-in">
  <div class="sy-head"><h2>${esc(U('sy_h'))}</h2><p class="lead">${esc(U('sy_p'))}</p></div>
  <div class="sy-chips" role="group" aria-label="${esc(U('sy_h'))}">${d.symptoms.map((x, i) => `<button type="button" class="chip" data-sy="${esc(x.svc)}" aria-pressed="false">${esc(t(x))}</button>`).join('')}</div>
  <div class="sy-out" aria-live="polite"><p class="sy-none">${esc(U('sy_none'))}</p>
  ${d.products.map(p => { const v = c.svc(p); return `<article class="sy-card" data-for="${esc(p.id)}" hidden><p class="kick">${esc(U('sy_go'))}</p><h3>${esc(v.name)}</h3><p>${esc(v.short)}</p>
    <p class="mute">${esc(U('dur'))}: ${esc(v.dur)}</p><div class="ctas"><a class="bt" href="#book" data-pick="${esc(p.id)}" data-ev="Contact">${esc(U('book_this'))}</a><a class="bt ghost" href="${c.href('/p/' + p.id)}">${esc(U('more'))}</a></div></article>`; }).join('')}</div>
</div></section>`;
}

function care(c) {
  const { d, U } = c;
  return `<section class="sec dark tr" id="care"><div class="wrap">
  <div class="sec-head"><h2 class="big">${esc(U('tr_h'))}</h2><p class="lead">${esc(U('tr_p'))}</p></div>
  <ul class="tr-list">${d.products.map(p => { const v = c.svc(p); return `<li class="tr-i" data-img="${esc(p.img)}">
    <button type="button" class="tr-h" aria-expanded="false"><span class="tr-n">${esc(v.name)}</span><span class="tr-s">${esc(v.short)}</span><span class="tr-x" aria-hidden="true"></span></button>
    <div class="tr-b" hidden><div class="tr-g">${c.img(p.img, v.name, 'tr-pic')}
      <div><h4>${esc(U('signs'))}</h4><ul class="dots">${v.signs.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>
      <div><h4>${esc(U('how'))}</h4><ol class="steps">${v.steps.map(x => `<li>${esc(x)}</li>`).join('')}</ol><p class="mute">${esc(U('dur'))}: ${esc(v.dur)}</p>
      <div class="ctas"><a class="bt" href="#book" data-pick="${esc(p.id)}" data-ev="Contact">${esc(U('book_this'))}</a><a class="bt ghost" href="${c.href('/p/' + p.id)}">${esc(U('more'))}</a></div></div></div></div></li>`; }).join('')}</ul>
  <div class="tr-pv" aria-hidden="true">${d.products.map(p => { const u = V2.mediaUrl(c.s, p.img + '.jpg'); return u ? `<img data-k="${esc(p.img)}" src="${u}" alt="" loading="lazy" class="${/^ph-/.test(p.img) ? 'is-ph' : ''}">` : ''; }).join('')}</div>
</div></section>`;
}

function tech(c) {
  const { d, t, U } = c;
  return `<section class="sec te" id="tech"><div class="wrap">
  <div class="sec-head row"><div><h2 class="big">${esc(U('te_h'))}</h2><p class="lead">${esc(U('te_p'))}</p></div>
    <div class="rail-nav"><button type="button" class="rn" data-rail="-1" aria-label="prev"><i></i></button><button type="button" class="rn nx" data-rail="1" aria-label="next"><i></i></button></div></div>
  <div class="rail" data-railbox>${d.tech.map(x => { const v = t(x); return `<article class="te-c">${c.img(x.img, v.t)}
    ${x.clinic ? `<p class="te-at">${esc(U('at_clinic'))}</p>` : ''}<h3>${esc(v.t)}</h3><p>${esc(v.d)}</p></article>`; }).join('')}</div>
</div></section>`;
}

function cases(c) {
  const { d, t, U } = c;
  return `<section class="sec dark ca" id="cases"><div class="wrap">
  <div class="sec-head"><h2 class="big">${esc(U('ca_h')).replace('\n', '<br>')}</h2><p class="lead">${esc(U('ca_p'))}</p></div>
  <div class="ca-grid">${d.cases.map((k, i) => { const v = t(k), p = d.products.find(x => x.id === k.svc); return `<article class="ca-c">${ba(c, k)}
    <div class="ca-t"><p class="kick">${esc(U('real'))}</p><h3>${esc(v.t)}</h3><p>${esc(v.d)}</p>
    <div class="ca-w">${c.img(k.work, U('during') + ': ' + v.t, 'ca-wi')}<span>${esc(U('during'))}</span></div>
    ${p ? `<a class="lnk" href="${c.href('/p/' + p.id)}">${esc(c.svc(p).name)}</a>` : ''}</div></article>`; }).join('')}</div>
</div></section>`;
}

function delay(c) {
  const { d, t, U } = c;
  return `<section class="sec de" id="why"><div class="wrap de-in">
  <div class="de-head"><h2 class="big">${esc(U('de_h'))}</h2><p class="lead">${esc(U('de_p'))}</p>
    <div class="stat"><b>${esc(U('stat_n'))}</b><p>${esc(U('stat_t'))}</p><a href="${esc(d.who)}" target="_blank" rel="noopener">${esc(U('stat_s'))}</a></div></div>
  <ul class="de-list">${d.delay.map(x => { const v = t(x); return `<li><p class="de-s"><small>${esc(U('we_say'))}</small>«${esc(v.s.replace(/[.。]$/, ''))}»</p><p class="de-a"><small>${esc(U('truth'))}</small>${esc(v.a)}</p></li>`; }).join('')}</ul>
</div></section>`;
}

function doctor(c) {
  const { d, t, U } = c, b = d.brand;
  return `<section class="sec dr" id="doctor"><div class="wrap dr-in">
  ${c.img('doctor', t(b.names), 'dr-pic')}
  <div class="dr-t"><p class="kick">${esc(U('dr_k'))}</p><h2 class="dr-name">${esc(t(b.names))}<small dir="ltr">${esc(b.latin)}</small></h2>
    <blockquote>${esc(U('dr_q'))}</blockquote><p class="lead">${esc(U('dr_p'))}</p>
    <dl class="facts"><div><dt>${esc(U('dr_dip'))}</dt><dd>${b.diplomas ? esc(t(b.diplomas)) : c.tbd}</dd></div><div><dt>${esc(U('dr_yrs'))}</dt><dd>${b.years ? esc(t(b.years)) : c.tbd}</dd></div><div><dt>${esc(U('dr_lang'))}</dt><dd>${esc(U('langs_v'))}</dd></div></dl></div>
</div></section>`;
}

function journey(c) {
  const { d, t, U } = c;
  return `<section class="sec dark jr"><div class="wrap">
  <div class="sec-head"><h2 class="big">${esc(U('jr_h'))}</h2></div>
  <ol class="jr-list">${d.journey.map(x => { const v = t(x); return `<li><h3>${esc(v.t)}</h3><p>${esc(v.d)}</p></li>`; }).join('')}</ol>
  <ul class="comfort">${U('comfort').map(x => `<li>${tooth('ct')}<span>${esc(x)}</span></li>`).join('')}</ul>
  <div class="jr-amb">${d.amb.map(k => c.img(k, '', 'amb')).join('')}</div>
</div></section>`;
}

function reels(c) {
  const { d, t, U, s } = c;
  return `<section class="sec dark rl"><div class="wrap">
  <div class="sec-head"><h2 class="big">${esc(U('rl_h'))}</h2><p class="lead">${esc(U('rl_p'))}</p></div>
  <div class="rl-row">${d.reels.map(r => { const v = V2.mediaUrl(s, r.key + '.mp4'), p = V2.mediaUrl(s, r.key + '.jpg'); return v ? `<figure class="reel"><video muted playsinline loop preload="none" poster="${p}" data-src="${v}" aria-label="${esc(t(r))}"></video><figcaption>${esc(t(r))}</figcaption></figure>` : ''; }).join('')}</div>
</div></section>`;
}

function faq(c) {
  const { d, t, U } = c;
  return `<section class="sec fq" id="faq"><div class="wrap fq-in"><h2 class="big">${esc(U('faq_h'))}</h2>
  <div class="fq-list">${d.faq.map(x => { const v = t(x); return `<details><summary>${esc(v.q)}<i aria-hidden="true"></i></summary><p>${esc(v.a)}</p></details>`; }).join('')}</div></div></section>`;
}

function book(c, pre) {
  const { d, U } = c, st = U('st');
  return `<section class="sec dark bk" id="book"><div class="wrap bk-in">
  <div class="bk-head"><h2 class="huge">${esc(U('bk_h'))}</h2><p class="lead">${esc(U('bk_p'))}</p>
    <ol class="bk-prog" aria-hidden="true">${st.map((x, i) => `<li${i ? '' : ' class="on"'}><span>${i + 1}</span>${esc(x)}</li>`).join('')}</ol></div>
  <form class="bk-f" data-book novalidate>
    <fieldset data-s="1"><legend>${esc(U('q1'))}</legend><div class="opts">${d.products.map(p => { const v = c.svc(p); return `<label class="opt"><input type="radio" name="service" value="${esc(p.id)}"${pre === p.id ? ' checked' : ''}><span><b>${esc(v.name)}</b><small>${esc(v.dur)}</small></span></label>`; }).join('')}</div>
      <div class="bk-nav"><button type="button" class="bt" data-next>${esc(U('next'))}</button></div></fieldset>
    <fieldset data-s="2" hidden><legend>${esc(U('q2'))}</legend><div class="days" data-days></div><div class="slots" data-slots></div>
      <div class="bk-nav"><button type="button" class="bt ghost" data-prev>${esc(U('prev'))}</button><button type="button" class="bt" data-next>${esc(U('next'))}</button></div></fieldset>
    <fieldset data-s="3" hidden><legend>${esc(U('q3'))}</legend><p class="bk-sum" data-sum></p>
      <label class="fld"><span>${esc(U('name'))}</span><input name="name" autocomplete="name" required maxlength="80"></label>
      <label class="fld"><span>${esc(U('phone'))}</span><input name="phone" type="tel" inputmode="tel" autocomplete="tel" dir="ltr" required maxlength="20"></label>
      <label class="fld"><span>${esc(U('note'))}</span><textarea name="note" rows="3" maxlength="300" placeholder="${esc(U('note_ph'))}"></textarea></label>
      <input type="text" name="website" tabindex="-1" autocomplete="off" class="hp" aria-hidden="true">
      <div class="bk-nav"><button type="button" class="bt ghost" data-prev>${esc(U('prev'))}</button><button type="submit" class="bt big">${esc(U('send'))}</button></div></fieldset>
    <p class="err" role="alert" data-err></p>
  </form>
</div></section>`;
}

function home(s) {
  const c = ctx(s);
  return stage(c) + mani(c) + symptoms(c) + care(c) + tech(c) + cases(c) + delay(c) + doctor(c) + journey(c) + reels(c) + faq(c) + book(c);
}

// صفحة العلاج بوحدو
function product(s, p) {
  const c = ctx(s), { d, U } = c, v = c.svc(p), k = d.cases.find(x => x.svc === p.id);
  s._title = v.name;
  return `<section class="svc dark"><div class="wrap svc-in">
  <div class="svc-t"><nav class="crumbs"><a href="${c.href('')}">${esc(c.t(d.brand.names))}</a><span>/</span><a href="${c.href('', 'care')}">${esc(U('tr_h'))}</a></nav>
    <h1 class="huge">${esc(v.name)}</h1><p class="lead">${esc(v.long)}</p>
    <div class="svc-g"><div><h4>${esc(U('signs'))}</h4><ul class="dots">${v.signs.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>
    <div><h4>${esc(U('how'))}</h4><ol class="steps">${v.steps.map(x => `<li>${esc(x)}</li>`).join('')}</ol></div></div>
    <p class="mute">${esc(U('dur'))}: ${esc(v.dur)}</p><div class="ctas"><a class="bt big" href="#book" data-pick="${esc(p.id)}" data-ev="Contact">${esc(U('book_this'))}</a></div></div>
  <div class="svc-v">${k ? ba(c, k, 0, true) + `<p class="cap">${esc(U('real'))}: ${esc(c.t(k).t)}.</p>` : c.img(p.img, v.name, 'svc-pic', true)}</div>
</div></section>${faq(c)}${book(c, p.id)}`;
}

function merci(s, o, items) {
  s.L = o.lang;
  const c = ctx(s), { U, d } = c, it = items[0] || {}, b = d.brand, p = d.products.find(x => x.id === it.pid);
  return `<section class="merci dark"><div class="wrap narrow merci-in">
  <div class="seal" aria-hidden="true">${tooth('seal-t')}<svg class="seal-c" viewBox="0 0 100 100"><path d="M30 52l13 13 27-29"/></svg></div>
  <h1 class="big">${esc(U('ty_h'))}</h1><p class="lead">${esc(U('ty_p')).replace('{n}', esc(o.name)).replace('{p}', `<bdi dir="ltr">${esc(o.phone)}</bdi>`)}</p>
  <dl class="facts"><div><dt>${esc(U('ty_svc'))}</dt><dd>${esc(p ? c.svc(p).name : it.name || '')}</dd></div><div><dt>${esc(U('ty_when'))}</dt><dd dir="ltr">${esc(it.size || '')}</dd></div><div><dt>${esc(U('ty_no'))}</dt><dd>${o.id}</dd></div></dl>
  ${b.whatsapp ? `<p><a class="bt" href="https://wa.me/${esc(b.whatsapp)}" target="_blank" rel="noopener" data-ev="Contact">WhatsApp</a></p>` : ''}
  <p><a class="bt ghost" href="${c.href('')}">${esc(U('back'))}</a></p></div></section>`;
}

module.exports = { shell, home, product, merci };
