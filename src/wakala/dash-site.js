'use strict';
// الجزء 3: التحكم الكامل فالسيت: المنتوجات والأثمنة، الكتبة، التصاور، الألوان، والرجوع لنسخة قديمة.
const express = require('express');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { q } = require('../db');
const { h } = require('../ui');
const C = require('./dash-core');

const LN = { ar: 'العربية', fr: 'Français', en: 'English', de: 'Deutsch', es: 'Español', ko: '한국어', zh: '中文', ru: 'Русский' };
const SECS = [['products', 'المنتجات والأسعار'], ['texts', 'النصوص'], ['photos', 'الصور'], ['design', 'الألوان'], ['history', 'سجل التعديلات']];
const imgType = b => (b[0] === 0xff && b[1] === 0xd8 ? 'jpg' : b[0] === 0x89 && b[1] === 0x50 ? 'png' : b.slice(0, 4).toString() === 'RIFF' && b.slice(8, 12).toString() === 'WEBP' ? 'webp' : null);

// كتحط التصويرة فالديسك ديال السيت. jpg ولا png كيتسجلو .jpg (المتصفح كيعرف النوع من الملف)، webp كتبقى webp
function putImage(st, key, buf) {
  const t = imgType(buf);
  if (!t) throw new Error('يجب أن يكون الملف صورة بصيغة JPG أو PNG أو WEBP');
  const dir = path.join(C.IMG, path.basename(st.slug));
  fs.mkdirSync(path.join(dir, '.old'), { recursive: true });
  const k = path.basename(String(key)).replace(/[^\w.-]/g, '').slice(0, 60);
  const hasJpg = fs.existsSync(path.join(dir, k + '.jpg')), hasWebp = fs.existsSync(path.join(dir, k + '.webp'));
  const ext = hasWebp && !hasJpg ? 'webp' : 'jpg';
  if (ext === 'webp' && t !== 'webp') throw new Error('هذه الصورة بلا خلفية، لذا يجب أن تكون بصيغة WEBP. أرسل ملف WEBP أو غيّر الصورة الرئيسية للمنتج.');
  const f = path.join(dir, `${k}.${ext}`);
  if (fs.existsSync(f)) fs.copyFileSync(f, path.join(dir, '.old', `${k}-${Date.now()}.${ext}`));
  fs.writeFileSync(f, buf);
  return { key: k, ext };
}
const newKey = () => 'u-' + crypto.randomBytes(5).toString('hex');

function langBar(c, sec, L) {
  const langs = (c.d && c.d.langs) || ['ar'];
  if (langs.length < 2) return '';
  return `<div class="row seg" role="group" aria-label="اللغة">${langs.map(x => `<a class="chipb${x === L ? ' on' : ''}" href="?p=${c.p.id}&sec=${sec}&L=${x}">${LN[x] || x}</a>`).join('')}</div>`;
}

function productsView(c, L) {
  const ps = c.d.products || [];
  const cats = c.d.cats || [];
  const card = (p, i) => `<article class="card prod" data-pid="${h(p.id)}">
  <div class="pimg">${C.imgUrlOf(c.st, p.img) ? `<img src="${C.imgUrlOf(c.st, p.img)}" alt="" loading="lazy">` : '<span class="ph" aria-hidden="true"></span>'}
    <label class="btn ghost sm up">تغيير الصورة<input type="file" accept="image/jpeg,image/png,image/webp" data-prod-photo hidden></label></div>
  <div class="pform">
    <label class="f">اسم المنتج<input data-k="name" maxlength="140" value="${h(C.pget(p, 'name', L))}"></label>
    ${C.phas(p, 'short', L) ? `<label class="f">الوصف القصير<textarea data-k="short" rows="2" maxlength="600">${h(C.pget(p, 'short', L))}</textarea></label>` : ''}
    ${(() => { const k = ['body', 'desc', 'long'].find(x => C.phas(p, x, L)); return k ? `<label class="f">الوصف الكامل<textarea data-k="${k}" rows="4" maxlength="4000">${h(C.pget(p, k, L))}</textarea></label>` : ''; })()}
    <fieldset class="sizes"><legend>الأحجام والأسعار (بالدرهم)</legend>
      <div class="szr szh" aria-hidden="true"><span>الحجم</span><span>السعر</span><span>قبل التخفيض</span><span></span></div>
      ${(p.sizes || []).map((z, j) => `<div class="szr" data-si="${j}"><input aria-label="الحجم" data-z="l" dir="auto" maxlength="60" value="${h(C.tget(z.l, L))}"><input aria-label="السعر" data-z="price" type="number" min="0" step="1" dir="ltr" value="${h(z.price ?? '')}"><input aria-label="السعر قبل التخفيض" data-z="old" type="number" min="0" step="1" dir="ltr" placeholder="—" value="${h(z.old ?? '')}"><button type="button" class="btn line sm" data-z-del aria-label="حذف هذا الحجم">×</button></div>`).join('')}
      <button type="button" class="btn line sm" data-z-add>+ إضافة حجم</button>
    </fieldset>
    <div class="row"><button type="button" class="btn sm" data-save-prod>حفظ التعديلات</button>
      <button type="button" class="btn line sm" data-move="-1" ${i === 0 ? 'disabled' : ''} aria-label="نقل إلى الأعلى">↑</button><button type="button" class="btn line sm" data-move="1" ${i === ps.length - 1 ? 'disabled' : ''} aria-label="نقل إلى الأسفل">↓</button>
      <a class="btn line sm" href="/wakala/s/${h(c.st.slug)}/p/${encodeURIComponent(p.id)}" target="_blank" rel="noopener">معاينة</a>
      <button type="button" class="btn line sm danger" data-del-prod>حذف</button></div>
  </div></article>`;
  return `<section class="card"><h2>إضافة منتج جديد</h2>
  <form class="addp" data-add-prod><label class="f">اسم المنتج<input name="name" required maxlength="140"></label>
  <div class="grid2"><label class="f">الحجم<input name="size" maxlength="60" placeholder="مثال: 250 غ"></label><label class="f">السعر (بالدرهم)<input name="price" type="number" min="0" required dir="ltr"></label></div>
  ${cats.length ? `<label class="f">القسم<select name="cat">${cats.map(x => `<option value="${h(x.id)}">${h(C.tget(x.name || x.t || x.title || x.id, L))}</option>`).join('')}</select></label>` : ''}
  <label class="f">صورة المنتج<input type="file" name="photo" accept="image/jpeg,image/png,image/webp"></label>
  <button class="btn">إضافة المنتج</button></form></section>
  <p class="mute">عدد المنتجات: ${ps.length}. تُعدَّل النصوص باللغة المختارة في الأعلى.</p>
  <section class="plist">${ps.map(card).join('')}</section>`;
}

function textsView(c, L) {
  const fs_ = C.textFields(c.d);
  const groups = {};
  for (const f of fs_) (groups[f.path.split('.')[0]] = groups[f.path.split('.')[0]] || []).push(f);
  return Object.entries(groups).map(([k, list]) => `<details class="card tgrp"><summary><b>${h(C.secName(k))}</b> <small>${list.length}</small></summary>
  ${list.map(f => f.kind === 'num'
    ? `<div class="tf" data-path="${h(f.path)}"><label class="f"><span class="pth" title="${h(f.path)}">${h(C.fieldLabel(f.path))}</span><input type="number" dir="ltr" data-num value="${h(f.v)}"></label><button type="button" class="btn ghost sm" data-save-text>حفظ</button></div>`
    : `<div class="tf" data-path="${h(f.path)}"><label class="f"><span class="pth" title="${h(f.path)}">${h(C.fieldLabel(f.path))}</span>${C.tget(f.v, L).length > 80 ? `<textarea rows="3" maxlength="6000">${h(C.tget(f.v, L))}</textarea>` : `<input maxlength="600" value="${h(C.tget(f.v, L))}">`}</label><button type="button" class="btn ghost sm" data-save-text>حفظ</button></div>`).join('')}
</details>`).join('') || '<p class="card mute">لا توجد نصوص قابلة للتعديل.</p>';
}

function photosView(c) {
  const imgs = C.imagesOf(c.st).filter(x => !/^\./.test(x.file));
  return `<p class="mute">عدد الصور في الموقع: ${imgs.length}. زر «تغيير» يستبدل الصورة في جميع الصفحات. الصور بلا خلفية تتطلب ملفًا بصيغة WEBP.</p>
  <section class="pgrid">${imgs.map(x => `<figure class="card pic" data-key="${h(x.key)}"><img src="${h(x.url)}" alt="" loading="lazy"><figcaption><small dir="ltr">${h(x.file)}</small>
  <label class="btn ghost sm up">بدل<input type="file" accept="${x.ext === 'webp' ? 'image/webp' : 'image/jpeg,image/png'}" data-replace-photo hidden></label></figcaption></figure>`).join('')}</section>`;
}

// أسماء واضحة للألوان بلاصة أسماء المتغيرات التقنية
const CLR = { bg: 'خلفية الصفحة', paper: 'خلفية البطاقات', card: 'خلفية البطاقات', solid: 'اللون الثابت', ink: 'لون النص الرئيسي', tx: 'لون النص الرئيسي', mute: 'لون النص الثانوي', txm: 'لون النص الثانوي', mu: 'لون النص الثانوي', onm: 'النص الثانوي فوق الألوان', on: 'النص فوق الألوان', line: 'لون الحدود', white: 'الأبيض', snow: 'الأبيض الدافئ', cream: 'الكريمي', bone: 'العاجي', pearl: 'اللؤلؤي', sand: 'الرملي', deep: 'اللون الداكن', glow: 'لون التوهج', ac: 'لون الإبراز', p: 'اللون الأساسي', xe: 'لون إضافي',
  saf: 'لون الزعفران', saffron: 'لون الزعفران', cro: 'البنفسجي (زهرة الزعفران)', gold: 'الذهبي', kernel: 'لون لب الجوز', clay: 'لون الطين', oil: 'لون الزيت', leaf: 'الأخضر', moss: 'أخضر الطحالب', sage: 'الأخضر الهادئ', amber: 'الكهرماني', por: 'لون البورسلين', rose: 'الوردي', pink: 'الوردي', blush: 'الوردي الفاتح', berry: 'لون التوت', lilac: 'الليلكي', lav: 'الخزامي', mauve: 'البنفسجي الفاتح', rg: 'الذهبي الوردي', steel: 'الرمادي الفولاذي', slate: 'الرمادي الداكن', mint: 'النعناعي', teal: 'الأزرق المخضر', cedar: 'لون خشب الأرز', honey: 'لون العسل', rock: 'لون الصخر' };
function clrLabel(n) {
  const k = String(n).replace(/^--/, ''), m = k.match(/^([a-z]+?)-?(\d*)$/);
  const base = m ? m[1] : k, num = m && m[2] ? Number(m[2]) : 0;
  const t = CLR[base] || CLR[k];
  if (!t) return k;
  return num > 1 ? t + ' (درجة ' + num + ')' : t;
}

function designView(c) {
  const vars = C.colorVars(c.d), cur = (c.d.design && c.d.design.vars) || {};
  if (!vars.length) return '<p class="card mute">لا يتيح هذا التصميم تعديل الألوان من هنا. يمكنك طلب التعديل من المساعد Claude.</p>';
  return `<section class="card"><p class="mute">اختر الألوان ثم اضغط «حفظ الألوان»، وستظهر النتيجة مباشرة في الموقع.</p>
  <form data-design class="cgrid">${vars.map(v => `<label class="cv"><input type="color" name="${h(v.name)}" value="${h(cur[v.name] || v.def)}" data-def="${h(v.def)}"><span title="${h(v.name)}">${h(clrLabel(v.name))}</span></label>`).join('')}
  <div class="row full"><button class="btn">حفظ الألوان</button><button type="button" class="btn line" data-design-reset>استعادة الألوان الأصلية</button><a class="btn line" href="/wakala/s/${h(c.st.slug)}" target="_blank" rel="noopener">معاينة الموقع</a></div></form></section>`;
}

function historyView(c) {
  const revs = q.all('SELECT r.id, r.note, r.created_at, u.name FROM wakala_store_revs r LEFT JOIN users u ON u.id = r.by_user WHERE r.store_id = ? ORDER BY r.id DESC LIMIT 40', c.st.id);
  return `<section class="card"><p class="mute">نحتفظ بنسخة من الموقع قبل كل تعديل. زر «استعادة» يُرجع الموقع إلى حالته قبل ذلك التعديل.</p>
  ${revs.length ? `<ul class="moves">${revs.map(x => `<li><span class="k">#${x.id}</span><span class="what">قبل: ${h(x.note || 'تعديل')}<small>${h(String(x.created_at).slice(0, 16))}${x.name ? ' · ' + h(x.name) : ''}</small></span><button type="button" class="btn line sm" data-revert="${x.id}">استعادة</button></li>`).join('')}</ul>` : '<p class="mute">لا توجد تعديلات بعد.</p>'}</section>`;
}

module.exports = function (r) {
  r.get('/wakala/dashboard/site', (req, res) => {
    const c = C.ctxFor(req);
    if (!c) return res.redirect(req.user ? '/wakala/dashboard' : '/wakala/login');
    C.noStore(res);
    if (!c.st) return res.send(C.page(req, c, 'site', 'الموقع', '<section class="card"><h1>الموقع</h1><p class="mute">لم يُنشأ موقعك بعد.</p></section>'));
    const sec = SECS.find(x => x[0] === req.query.sec) ? req.query.sec : (c.d.products && c.d.products.length ? 'products' : 'texts');
    const langs = c.d.langs || ['ar'];
    const L = langs.includes(req.query.L) ? req.query.L : langs[0];
    const body = sec === 'products' ? (c.d.products && c.d.products.length ? productsView(c, L) : '<p class="card mute">لا يحتوي هذا الموقع على قائمة منتجات. تجد الخدمات والأسعار في قسم «النصوص».</p>')
      : sec === 'texts' ? textsView(c, L) : sec === 'photos' ? photosView(c) : sec === 'design' ? designView(c) : historyView(c);
    res.send(C.page(req, c, 'site', 'الموقع', `
<section class="dhead"><div><p class="kick">${h(c.p.business_name)}</p><h1>إدارة الموقع</h1><p class="links"><a href="/wakala/s/${h(c.st.slug)}" target="_blank" rel="noopener">معاينة الموقع ↗</a></p></div>${['products', 'texts'].includes(sec) ? langBar(c, sec, L) : ''}</section>
<nav class="row seg" aria-label="أقسام الموقع">${SECS.map(([k, v]) => `<a class="chipb${k === sec ? ' on' : ''}" href="?p=${c.p.id}&sec=${k}${['products', 'texts'].includes(k) ? '&L=' + L : ''}">${v}</a>`).join('')}</nav>
<div class="site-sec" data-sec="${h(sec)}" data-l="${h(L)}">${body}</div>`));
  });

  const need = (req, res) => {
    const c = C.ctxFor(req);
    if (!c || !c.st) { res.status(403).json({ ok: false, error: 'ليست لديك صلاحية الوصول' }); return null; }
    return c;
  };
  const langOf = (c, L) => ((c.d.langs || ['ar']).includes(L) ? L : (c.d.langs || ['ar'])[0]);
  const J = express.json({ limit: '200kb' });

  r.post('/wakala/dash/api/site/product', J, (req, res) => {
    const c = need(req, res); if (!c) return;
    const b = req.body || {}, L = langOf(c, b.L), langs = c.d.langs || ['ar'];
    const p = (c.d.products || []).find(x => x.id === b.pid);
    if (!p) return res.status(404).json({ ok: false, error: 'المنتج غير موجود' });
    for (const k of ['name', 'short', 'body', 'desc', 'long']) if (typeof b[k] === 'string' && (C.phas(p, k, L) || k === 'name')) C.pset(p, k, L, C.clip(b[k], k === 'name' ? 140 : 4000), langs);
    if (Array.isArray(b.sizes)) {
      const old = p.sizes || [];
      const sizes = b.sizes.slice(0, 12).map((z, j) => {
        const base = old[j] ? { ...old[j] } : {};
        const tmp = { l: base.l != null ? base.l : '' }; C.tset(tmp, 'l', L, C.clip(z.l, 60), langs); base.l = tmp.l;
        base.price = Math.max(0, Math.round(Number(z.price) || 0));
        if (z.old !== '' && z.old != null && Number(z.old) > 0) base.old = Math.round(Number(z.old)); else if ('old' in base) base.old = null;
        return base;
      }).filter(z => C.tget(z.l, L) || z.price);
      if (!sizes.length) return res.status(400).json({ ok: false, error: 'أضف حجمًا واحدًا على الأقل مع سعره' });
      p.sizes = sizes;
    }
    C.saveStore(c.st, c.d, 'تعديل المنتج: ' + C.tget(p.name, L), req.user.id);
    res.json({ ok: true });
  });
  r.post('/wakala/dash/api/site/product/add', J, (req, res) => {
    const c = need(req, res); if (!c) return;
    const b = req.body || {}, L = langOf(c, b.L), langs = c.d.langs || ['ar'];
    const name = C.clip(b.name, 140), price = Math.max(0, Math.round(Number(b.price) || 0));
    if (!name || !price) return res.status(400).json({ ok: false, error: 'اسم المنتج وسعره مطلوبان' });
    c.d.products = c.d.products || [];
    const p = C.newProduct(c.d, { name, L, cat: b.cat });
    const z = { l: C.mlFor(c.d, C.clip(b.size, 60) || '1'), price };
    p.sizes = [z];
    if (b.photo_key) p.img = String(b.photo_key).replace(/[^\w-]/g, '').slice(0, 60);
    c.d.products.push(p);
    C.saveStore(c.st, c.d, 'إضافة منتج: ' + name, req.user.id);
    res.json({ ok: true, pid: p.id });
  });
  r.post('/wakala/dash/api/site/product/delete', J, (req, res) => {
    const c = need(req, res); if (!c) return;
    const i = (c.d.products || []).findIndex(x => x.id === (req.body || {}).pid);
    if (i < 0) return res.status(404).json({ ok: false, error: 'المنتج غير موجود' });
    if (c.d.products.length < 2) return res.status(400).json({ ok: false, error: 'يجب أن يبقى منتج واحد على الأقل' });
    const [p] = c.d.products.splice(i, 1);
    C.saveStore(c.st, c.d, 'حذف منتج: ' + C.tget(p.name, 'ar'), req.user.id);
    res.json({ ok: true });
  });
  r.post('/wakala/dash/api/site/product/move', J, (req, res) => {
    const c = need(req, res); if (!c) return;
    const ps = c.d.products || [], i = ps.findIndex(x => x.id === (req.body || {}).pid), j = i + (Number(req.body.dir) > 0 ? 1 : -1);
    if (i < 0 || j < 0 || j >= ps.length) return res.status(400).json({ ok: false, error: 'لا يمكن تنفيذ هذا الإجراء' });
    [ps[i], ps[j]] = [ps[j], ps[i]];
    C.saveStore(c.st, c.d, 'إعادة ترتيب المنتجات', req.user.id);
    res.json({ ok: true });
  });
  // تصويرة: ?key= كتبدل تصويرة موجودة، ?pid= كتحط تصويرة جديدة للمنتوج، بلاش = تصويرة جديدة (كترجع key)
  r.post('/wakala/dash/api/site/photo', express.raw({ type: ['image/*', 'application/octet-stream'], limit: '12mb' }), (req, res) => {
    const c = need(req, res); if (!c) return;
    const buf = Buffer.isBuffer(req.body) ? req.body : null;
    if (!buf || buf.length < 100) return res.status(400).json({ ok: false, error: 'لم تصل الصورة، أعد المحاولة' });
    try {
      if (req.query.key) {
        const k = path.basename(String(req.query.key));
        if (!C.imagesOf(c.st).find(x => x.key === k)) return res.status(404).json({ ok: false, error: 'الصورة غير موجودة' });
        putImage(c.st, k, buf);
        // نسخة فارغة فالـ revs باش يبان التبديل فالنسخ (التصويرة القديمة محفوظة فـ .old)
        C.saveStore(c.st, c.d, 'تغيير الصورة ' + k, req.user.id);
        return res.json({ ok: true, key: k });
      }
      const k = newKey(); putImage(c.st, k, buf);
      if (req.query.pid) {
        const p = (c.d.products || []).find(x => x.id === req.query.pid);
        if (!p) return res.status(404).json({ ok: false, error: 'المنتج غير موجود' });
        p.img = k; if (Array.isArray(p.gal)) p.gal = [k, ...p.gal.filter(x => x !== k)].slice(0, 8); delete p.cut;
        C.saveStore(c.st, c.d, 'صورة جديدة للمنتج: ' + C.tget(p.name, 'ar'), req.user.id);
      }
      res.json({ ok: true, key: k });
    } catch (e) { res.status(400).json({ ok: false, error: e.message }); }
  });
  r.post('/wakala/dash/api/site/text', J, (req, res) => {
    const c = need(req, res); if (!c) return;
    const b = req.body || {}, L = langOf(c, b.L);
    const f = C.textFields(c.d).find(x => x.path === b.path);
    if (!f) return res.status(404).json({ ok: false, error: 'النص غير موجود' });
    const [par, key] = C.parentOf(c.d, f.path);
    if (f.kind === 'num') { const n = Number(b.value); if (!Number.isFinite(n) || n < 0) return res.status(400).json({ ok: false, error: 'الرقم غير صحيح' }); par[key] = Math.round(n * 100) / 100; }
    else C.tset(par, key, L, C.clip(b.value, 6000), c.d.langs || ['ar']);
    C.saveStore(c.st, c.d, 'تعديل النص: ' + f.path, req.user.id);
    res.json({ ok: true });
  });
  r.post('/wakala/dash/api/site/design', J, (req, res) => {
    const c = need(req, res); if (!c) return;
    const allowed = new Set(C.colorVars(c.d).map(v => v.name)), vars = {};
    for (const [k, v] of Object.entries((req.body || {}).vars || {})) if (allowed.has(k) && /^#[0-9a-fA-F]{6}$/.test(v)) vars[k] = v.toLowerCase();
    c.d.design = { ...(c.d.design || {}), vars };
    C.saveStore(c.st, c.d, 'تعديل الألوان', req.user.id);
    res.json({ ok: true });
  });
  r.post('/wakala/dash/api/site/revert', J, (req, res) => {
    const c = need(req, res); if (!c) return;
    const rev = q.get('SELECT * FROM wakala_store_revs WHERE id = ? AND store_id = ?', Number((req.body || {}).rev) || 0, c.st.id);
    if (!rev) return res.status(404).json({ ok: false, error: 'النسخة غير موجودة' });
    C.saveStore(c.st, C.json(rev.data, {}), `قبل استعادة النسخة #${rev.id}`, req.user.id);
    res.json({ ok: true });
  });
};
module.exports.putImage = putImage;
module.exports.newKey = newKey;
module.exports.imgType = imgType;
