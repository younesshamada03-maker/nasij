'use strict';
// أجزاء واجهة مشتركة بين الأدوار
const { q, setting } = require('./db');
const { h, money, omoney, date, statusBadge, badge, PRODUCT_STATUS, csrfInput, table } = require('./ui');
const { orderItems, orderBreakdown, TRANSITIONS, sourceLabel } = require('./logic');

function cityOptions(selected) {
  const cities = q.all('SELECT name FROM cities WHERE active = 1 ORDER BY name');
  return `<option value="">— اختر المدينة —</option>` + cities.map(c => `<option${c.name === selected ? ' selected' : ''}>${h(c.name)}</option>`).join('') +
    (selected && !cities.find(c => c.name === selected) ? `<option selected>${h(selected)}</option>` : '');
}

function productCover(p) {
  const c = q.get("SELECT id FROM creatives WHERE product_id = ? AND kind = 'image' ORDER BY id LIMIT 1", p.id);
  return c ? `<img class="cover" src="/files/${c.id}?inline=1" alt="" loading="lazy">` : `<div class="cover ph">${h((p.name || '?').slice(0, 2))}</div>`;
}

function variantsSummary(pid) {
  const vs = q.all('SELECT * FROM variants WHERE product_id = ? ORDER BY color, size', pid);
  if (!vs.length) return '<span class="muted">لا توجد مقاسات</span>';
  return `<div class="chips">${vs.map(v => `<span class="chip ${v.stock <= 0 ? 'out' : ''}" title="SKU: ${h(v.sku)}">${h([v.size, v.color].filter(Boolean).join(' · ') || 'موحد')} <b>${v.stock <= 0 ? 'نفد' : v.stock}</b></span>`).join('')}</div>`;
}

// نموذج المنتج (للمصنع والإدارة والمسوّق لموديله الخاص)

// السوق ونوع المنتج وطريقة التوصيل (المغرب أو الخليج، مخزون أو دروبشيبينغ)
function marketFields(p, role, req) {
  const MK = require('./markets');
  const markets = MK.all().filter(m => m.active || m.code === p.market);
  const cur = p.market || (req && req.user && req.user.country) || 'MA';
  const mkSel = markets.length > 1 || role === 'admin' ? `<label>السوق <small>(الأثمنة بعملة هذا السوق)</small><select name="market">${MK.all().map(m => `<option value="${m.code}"${cur === m.code ? ' selected' : ''}>${h(m.name)} · ${h(m.symbol)}${m.active ? '' : ' (غير مفعّل)'}</option>`).join('')}</select></label>` : '';
  const vert = `<label>نوع المنتج<select name="vertical">${Object.entries(MK.VERTICALS).map(([k, l]) => `<option value="${k}"${(p.vertical || 'clothing') === k ? ' selected' : ''}>${h(l)}</option>`).join('')}</select></label>`;
  const ds = role === 'admin' ? `
    <label>طريقة التوصيل<select name="fulfillment"><option value="stock"${p.fulfillment !== 'dropship' ? ' selected' : ''}>من المخزون (المخزن أو المصنع)</option><option value="dropship"${p.fulfillment === 'dropship' ? ' selected' : ''}>دروبشيبينغ (المورّد يرسل)</option></select></label>
    <label>المورّد <small>(للدروبشيبينغ)</small><input name="supplier" value="${h(p.supplier)}" placeholder="CJ، مصنع في دبي…"></label>
    <label>رابط المنتج عند المورّد<input name="supplier_url" value="${h(p.supplier_url)}" dir="ltr"></label>
    <label>كود المورّد<input name="supplier_sku" value="${h(p.supplier_sku)}" dir="ltr"></label>
    <label>ثمن المورّد<input type="number" step="0.01" min="0" name="supplier_cost" value="${h(p.supplier_cost)}"></label>
    <label>عملة المورّد<input name="supplier_currency" value="${h(p.supplier_currency || '')}" placeholder="USD" dir="ltr"></label>` : '';
  return mkSel + vert + ds;
}
function productForm(req, p = {}, { action, role }) {
  const own = role === 'marketer';
  const aiOn = require('./ai').textEnabled();
  return `<form method="post" action="${action}${p.id ? '' : `?_csrf=${encodeURIComponent(req.csrf || '')}`}" class="card form"${p.id ? '' : ' enctype="multipart/form-data"'}>
  ${csrfInput(req)}
  ${p.id && role === 'factory' ? '' : `<div class="aifill" data-aifill${p.id ? ` data-product="${p.id}"` : ''}>
    <b>خلّي الذكاء الاصطناعي يعمّر الخانات</b>
    <small class="muted">${p.id ? 'كيقرا التصاور ديال الموديل' : 'زيد التصاور'}، وهضر ولا كتب على الموديل فميساج واحد: القماش، الألوان، المقاسات، شحال من حبة، الثمن. الـ AI كيعمّر الخانات بوحدو.</small>
    <div class="aitalk"><textarea data-ai-text rows="3" placeholder="مثلاً: هاد الموديل واجد، فيه 100 حبة بالأسود والبيج، 5 المقاسات من S حتى XXL بالتساوي، الثمن ديالي 120 درهم"></textarea><button type="button" class="aimic" data-ai-mic hidden aria-label="سجّل بالصوت"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="9" y="3" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg></button></div>
    ${p.id ? '' : '<div class="aiph"><b>🖼️ تصاور الموديل</b> <small class="muted">(الـ AI كيقراهم، وكيتسجلو مع الموديل)</small><br><label class="fpick lt"><input type="file" name="photos" accept="image/*" multiple data-ai-photos onchange="this.parentNode.querySelector(\'span\').textContent=this.files.length?\'✓ \'+this.files.length+\' تصاور مختارين\':\'🖼️ ختار التصاور\'"><span>🖼️ ختار التصاور</span></label></div>'}
    <div class="row-btns"><button type="button" class="btn sm" data-ai data-ai-go${aiOn ? '' : ' disabled'}>عمّر الخانات</button><small class="muted" data-ai-msg>${aiOn ? '' : 'متوقف حتى تضيف الإدارة مفتاح Anthropic.'}</small></div>
  </div>`}
  <div class="grid2">
    <label>اسم المنتج<input name="name" required value="${h(p.name)}"></label>
    ${role === 'factory' ? `<input type="hidden" name="code" value="${h(p.code)}">` : `<label>كود المنتج <small>(يُستعمل لربط الطلبيات، يولد تلقائياً إذا تركته فارغاً)</small><input name="code" value="${h(p.code)}" dir="ltr"></label>`}
    <label>الصنف<input name="category" value="${h(p.category)}" placeholder="فساتين، قمصان، عبايات…" list="cats"></label>
    ${role === 'factory' ? `<input type="hidden" name="vertical" value="${h(p.vertical || 'clothing')}">` : marketFields(p, role, req)}
    ${own ? `<label>ثمن البيع المقترح<input type="number" step="0.01" min="0" name="suggested_price" value="${h(p.suggested_price)}"></label>` : `
    <label>${role === 'factory' ? 'الثمن ديالك للحبة (درهم)' : 'ثمن المصنع للقطعة <small>(المبلغ الذي يأخذه المصنع)</small>'}<input type="number" step="0.01" min="0" name="factory_price" required value="${h(p.factory_price)}"></label>
    ${role === 'factory' ? `<input type="hidden" name="factory_profit" value="${h(p.factory_profit || 0)}">` : `<label>ربح المصنع في القطعة<input type="number" step="0.01" min="0" name="factory_profit" value="${h(p.factory_profit)}"></label>`}`}
    ${role === 'admin' ? `
    <label>ثمن الجملة للمسوّقين <small>(فيه ربح المنصة)</small><input type="number" step="0.01" min="0" name="wholesale_price" value="${h(p.wholesale_price)}"></label>
    <label>ثمن البيع المقترح<input type="number" step="0.01" min="0" name="suggested_price" value="${h(p.suggested_price)}"></label>
    <label>رسوم الخدمة عن كل قطعة مباعة <small>(للمنتجات الخاصة بالمسوّقين)</small><input type="number" step="0.01" min="0" name="service_fee" value="${h(p.service_fee)}"></label>
    <label>الحالة<select name="status">${Object.entries(PRODUCT_STATUS).map(([k, [l]]) => `<option value="${k}"${p.status === k ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
    <label class="check"><input type="checkbox" name="tested" value="1"${p.tested ? ' checked' : ''}> منتج مُجرَّب</label>
    <label>ملاحظات التجربة<input name="test_notes" value="${h(p.test_notes)}" placeholder="مثلاً: CPA 25 درهم على تيك توك"></label>` : ''}
  </div>
  <label>الوصف<textarea name="description" rows="3">${h(p.description)}</textarea></label>
  ${p.id ? '' : `
  <fieldset class="variants-new">
    <legend>المقاسات والألوان</legend>
    <p class="muted">اكتب المقاسات والألوان مفصولة بفاصلة، ثم اضغط "توليد الجدول" وحدد الكمية لكل مقاس ولون.</p>
    <div class="grid2">
      <label>المقاسات<input id="vsizes" placeholder="S, M, L, XL" dir="ltr"></label>
      <label>الألوان<input id="vcolors" placeholder="أسود، أبيض، بيج"></label>
    </div>
    <button type="button" class="btn ghost sm" data-gen-variants>توليد الجدول</button>
    <div id="vgrid"></div>
  </fieldset>`}
  <datalist id="cats">${q.all('SELECT DISTINCT category FROM products WHERE category IS NOT NULL AND LENGTH(category) > 0').map(c => `<option>${h(c.category)}</option>`).join('')}</datalist>
  <div class="actions"><button class="btn">${p.id ? 'حفظ التعديلات' : (own ? 'إرسال المنتج للمراجعة' : 'إضافة المنتج')}</button></div>
</form>`;
}

// صفحة «زيد موديل» ديال المعمل: غير الخانات اللي كيحتاج، بستايل عالم الـ AI
function factoryForm(req) {
  const aiOn = require('./ai').textEnabled();
  return `<div class="aiw fac">
  <div class="fac-hero"><span class="fac-orb">✦</span><div><h2>زيد موديل جديد فدقيقة</h2><p>هضر ولا كتب على الموديل، والذكاء الاصطناعي كيعمّر كلشي بوحدو.</p></div></div>
  <ol class="fac-steps"><li class="on"><i>1</i>هضر ولا كتب</li><li><i>2</i>الـ AI كيعمّر</li><li><i>3</i>صيفط للإدارة</li></ol>
  <form method="post" action="/f/products/new?_csrf=${encodeURIComponent(req.csrf || '')}" enctype="multipart/form-data" class="fac-form" data-fac>
  ${csrfInput(req)}<input type="hidden" name="vertical" value="clothing">
  <section class="card airw fac-ai" data-aifill>
    <h3>✦ قول للذكاء الاصطناعي على الموديل</h3>
    <p class="muted">فميساج واحد: الألوان، المقاسات، شحال من حبة، والقماش إلا بغيتي.</p>
    <div class="aitalk"><textarea data-ai-text rows="3" placeholder="مثلاً: هاد الموديل واجد، فيه 100 حبة بالأسود والبيج، 5 المقاسات من S حتى XXL بالتساوي"></textarea>
      <button type="button" class="aimic fac-mic" data-ai-mic hidden aria-label="هضر"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="9" y="3" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg></button></div>
    <div class="fac-ph"><label class="fpick"><input type="file" name="photos" accept="image/*" multiple data-ai-photos><span>🖼️ ختار تصاور الموديل</span></label><div class="fac-thumbs" data-thumbs></div></div>
    <div class="fac-go"><button type="button" class="btn" data-ai data-ai-go${aiOn ? '' : ' disabled'}>عمّر الخانات</button><small data-ai-msg>${aiOn ? '' : 'الخدمة متوقفة دابا، عمّر الخانات بيدك.'}</small></div>
  </section>
  <section class="card fac-card"><h3>📝 المعلومات ديال الموديل</h3>
    <div class="grid2">
      <label>سمية الموديل<input name="name" required></label>
      <label>الصنف<input name="category" placeholder="أطقم، فساتين، عبايات…" list="cats"></label>
      <label>الثمن ديالك للحبة (درهم)<input type="number" step="0.01" min="0" name="factory_price" required inputmode="decimal"></label>
    </div>
    <label>الوصف<textarea name="description" rows="4"></textarea></label>
  </section>
  <section class="card fac-card"><h3>📏 المقاسات والألوان والكمية</h3>
    <div class="grid2 fac-v">
      <label>المقاسات<input id="vsizes" placeholder="S, M, L, XL, XXL" dir="ltr"></label>
      <label>الألوان<input id="vcolors" placeholder="أسود، بني، رمادي"></label>
      <label>شحال من حبة فالمجموع<input type="number" min="0" id="vtotal" inputmode="numeric" placeholder="100"></label>
    </div>
    <button type="button" class="btn ghost" data-gen-variants>⚡ صاوب الجدول وقسم الكمية</button>
    <div id="vgrid" data-matrix></div>
  </section>
  <datalist id="cats">${q.all('SELECT DISTINCT category FROM products WHERE category IS NOT NULL AND LENGTH(category) > 0').map(c => `<option>${h(c.category)}</option>`).join('')}</datalist>
  <div class="fac-send"><button class="btn fac-big">✓ صيفط الموديل للإدارة</button><small class="muted">الإدارة كتراجع الموديل وكتقبلو، ومن بعد كيبان للبائعين فالكاتالوغ.</small></div>
  </form></div>`;
}

// جدول الستوك ديال المعمل: الألوان × المقاسات، كل خانة شحال من حبة
function stockMatrix(req, pid, action) {
  const vs = q.all('SELECT * FROM variants WHERE product_id = ? ORDER BY id', pid);
  const SZ = ['XS', 'S', 'M', 'L', 'XL', 'XXL', '2XL', '3XL', '4XL'];
  const sizes = [...new Set(vs.map(v => v.size || ''))].sort((a, b) => { const i = SZ.indexOf(String(a).toUpperCase()), j = SZ.indexOf(String(b).toUpperCase()); return (i < 0 ? 99 : i) - (j < 0 ? 99 : j) || String(a).localeCompare(String(b), undefined, { numeric: true }); });
  const colors = [...new Set(vs.map(v => v.color || ''))];
  const cell = (c, z) => { const v = vs.find(x => (x.color || '') === c && (x.size || '') === z); return v ? `<td><input type="number" min="0" name="stock_${v.id}" value="${v.stock}" inputmode="numeric" aria-label="${h(c)} ${h(z)}"${v.stock <= 0 ? ' class="zero"' : ''}></td>` : '<td>—</td>'; };
  const tot = vs.reduce((a, v) => a + v.stock, 0);
  return `<form method="post" action="${action}" class="card fac-card">${csrfInput(req)}
  <h3>📦 الستوك: شحال بقا من حبة</h3>
  ${vs.length ? `<div class="fac-mx"><table><thead><tr><th></th>${sizes.map(z => `<th dir="ltr">${h(z || '—')}</th>`).join('')}</tr></thead><tbody>${colors.map(c => `<tr><th>${h(c || '—')}</th>${sizes.map(z => cell(c, z)).join('')}</tr>`).join('')}</tbody></table></div>
  <p class="fac-sum">المجموع: ${tot} حبة</p>` : '<p class="muted">مازال ما زدتي حتى مقاس.</p>'}
  <details class="fac-add"><summary>➕ زيد مقاس ولا لون جديد</summary><div class="grid2"><label>المقاس<input name="new_size" dir="ltr"></label><label>اللون<input name="new_color"></label><label>شحال من حبة<input type="number" min="0" name="new_stock" inputmode="numeric"></label></div></details>
  <div class="actions"><button class="btn">حفظ الستوك</button></div>
</form>`;
}

function variantsEditor(req, pid, action, { canStock = true } = {}) {
  const vs = q.all('SELECT * FROM variants WHERE product_id = ? ORDER BY color, size', pid);
  return `<form method="post" action="${action}" class="card">
  ${csrfInput(req)}
  <h3>المقاسات والألوان والمخزون</h3>
  <div class="tbl-wrap"><table class="tbl compact"><thead><tr><th>المقاس</th><th>اللون</th><th>SKU</th><th>المخزون</th><th>حذف</th></tr></thead><tbody>
  ${vs.map(v => `<tr class="${v.stock <= 0 ? 'row-out' : ''}">
    <td data-l="المقاس"><input name="size_${v.id}" value="${h(v.size)}"></td>
    <td data-l="اللون"><input name="color_${v.id}" value="${h(v.color)}"></td>
    <td data-l="SKU"><input name="sku_${v.id}" value="${h(v.sku)}" dir="ltr"></td>
    <td data-l="المخزون"><input type="number" min="0" name="stock_${v.id}" value="${v.stock}"${canStock ? '' : ' readonly'}>${v.stock <= 0 ? ' <span class="badge b-red">نفد</span>' : ''}</td>
    <td data-l="حذف"><input type="checkbox" name="del_${v.id}" value="1"></td></tr>`).join('')}
  <tr><td data-l="مقاس جديد"><input name="new_size" placeholder="مقاس جديد"></td><td data-l="لون"><input name="new_color" placeholder="لون"></td><td data-l="SKU"><input name="new_sku" placeholder="تلقائي" dir="ltr"></td><td data-l="المخزون"><input type="number" min="0" name="new_stock" placeholder="0" inputmode="numeric"></td><td></td></tr>
  </tbody></table></div>
  <div class="actions"><button class="btn">حفظ المخزون</button></div>
</form>`;
}

function creativesBlock(req, pid, { canUpload, uploadAction, canDelete }) {
  const cs = q.all('SELECT * FROM creatives WHERE product_id = ? ORDER BY id DESC', pid);
  return `<div class="card">
  <h3>الصور والفيديوهات (المواد الإعلانية)</h3>
  ${cs.length ? `<div class="media-grid">${cs.map(c => `<div class="media">
      ${c.kind === 'image' ? `<img src="/files/${c.id}?inline=1" alt="" loading="lazy">` : `<video src="/files/${c.id}?inline=1" preload="metadata" controls playsinline></video>`}
      <div class="media-a">${c.lang ? `<span class="badge b-gray">${{ darija: 'كتابة بالدارجة', ar: 'كتابة بالعربية', fr: 'كتابة بالفرنسية' }[c.lang] || ''}</span>` : ''}<a class="btn sm" href="/files/${c.id}" download>تحميل</a>
      ${canDelete ? `<form method="post" action="/creatives/${c.id}/delete">${csrfInput(req)}<button class="btn ghost sm danger" data-confirm="حذف الملف؟">حذف</button></form>` : ''}</div></div>`).join('')}</div>
    <a class="btn ghost sm" href="/products/${pid}/creatives.zip">تحميل الكل (ZIP)</a>` : '<div class="empty">لا توجد ملفات بعد.</div>'}
  ${canUpload ? `<form method="post" action="${uploadAction}?_csrf=${h(req.csrf)}" enctype="multipart/form-data" class="upload">
    <label class="fpick lt"><input type="file" name="files" multiple accept="image/*,video/*" required onchange="this.parentNode.querySelector('span').textContent=this.files.length?'✓ '+this.files.length+' ملفات مختارين':'🖼️ ختار التصاور ولا الفيديوهات'"><span>🖼️ ختار التصاور ولا الفيديوهات</span></label>
    <select name="lang" aria-label="لغة الكتابة داخل الملفات"><option value="">بدون كتابة (لكل اللغات)</option><option value="darija">فيها كتابة بالدارجة</option><option value="ar">فيها كتابة بالعربية</option><option value="fr">فيها كتابة بالفرنسية</option></select>
    <button class="btn sm">رفع</button><small class="muted">صور أو فيديوهات، حتى 200 ميغا للملف. إذا كان في الفيديو كتابة، اختر لغتها: يظهر فقط في الصفحات بنفس اللغة.</small></form>` : ''}
</div>`;
}

// عرض طلبية كاملة مع الأزرار حسب الدور
function orderView(req, o, { role }) {
  const items = orderItems(o.id);
  const b = orderBreakdown(o, items);
  const events = q.all('SELECT e.*, u.name uname FROM order_events e LEFT JOIN users u ON u.id = e.user_id WHERE order_id = ? ORDER BY e.id DESC', o.id);
  const marketer = q.get('SELECT name, phone FROM users WHERE id = ?', o.marketer_id);
  const store = o.store_id ? q.get('SELECT name, platform FROM stores WHERE id = ?', o.store_id) : null;
  const next = TRANSITIONS[o.status] || [];
  const canEdit = ['admin', 'agent'].includes(role) && ['new', 'no_answer', 'postponed', 'out_of_stock', 'needs_mapping', 'confirmed'].includes(o.status) ||
    (role === 'marketer' && ['new', 'needs_mapping', 'out_of_stock'].includes(o.status));
  const itemRows = items.map(i => [
    i.product_id ? `<b>${h(i.pname)}</b><br><small class="muted">${h(i.pcode)}</small>` : `<span class="badge b-red">غير مربوط</span> ${h(i.raw_title || '')}`,
    h([i.size, i.color].filter(Boolean).join(' / ') || '—') + (i.sku ? `<br><small dir="ltr">${h(i.sku)}</small>` : (i.raw_sku ? `<br><small dir="ltr">${h(i.raw_sku)}</small>` : '')),
    i.qty, money(i.unit_price), role === 'factory' ? money(i.factory_price) : money(i.wholesale_price || i.service_fee),
    i.variant_id ? (i.stock <= 0 ? '<span class="badge b-red">نفد</span>' : i.stock) : '—',
  ]);
  const showMoney = role !== 'agent' && role !== 'warehouse' && role !== 'factory';
  return `
<div class="order-head card">
  <div><small class="muted">رقم الطلبية</small><h2 dir="ltr">${h(o.ref)}</h2>${statusBadge(o.status)} ${o.self_confirmed ? '<span class="badge b-teal">مؤكدة من المسوق</span>' : ''}</div>
  <div class="kv">
    <div><small>المصدر</small><b>${h(sourceLabel(o.source))}${store ? ' · ' + h(store.name) : ''}</b></div>
    <div><small>المسوّق</small><b>${h(marketer?.name)}</b></div>
    <div><small>تاريخ الدخول</small><b>${date(o.created_at)}</b></div>
    <div><small>رقم التتبع</small><b dir="ltr">${h(o.tracking_number) || '—'}</b>${o.carrier_status ? `<br><small>${h(o.carrier_status)}</small>` : ''}</div>
    ${o.attempts ? `<div><small>محاولات الاتصال</small><b>${o.attempts}</b></div>` : ''}
    ${o.postponed_to ? `<div><small>مؤجلة إلى</small><b>${date(o.postponed_to)}</b></div>` : ''}
  </div>
</div>
${items.some(i => i.product_id && ['lab', 'validated', 'producing'].includes((q.get('SELECT stage FROM products WHERE id = ?', i.product_id) || {}).stage)) ? `<div class="card hint"><b>طلب مسبق:</b> هاد الموديل مازال فالمختبر. قول للزبونة أن التوصيل ${h(require('./db').setting('lab_delivery'))}.</div>` : ''}
<div class="cols">
  <div class="card">
    <h3>معلومات الزبون</h3>
    ${canEdit ? `<form method="post" action="/orders/${o.id}/edit" class="form">${csrfInput(req)}
      <div class="grid2">
        <label>الاسم<input name="customer_name" value="${h(o.customer_name)}"></label>
        <label>الهاتف<input name="phone" value="${h(o.phone)}" dir="ltr" inputmode="tel"></label>
        <label>المدينة<select name="city">${cityOptions(o.city)}</select></label>
        <label>ثمن البيع الإجمالي<input type="number" step="0.01" name="total_price" value="${h(o.total_price)}"></label>
      </div>
      <label>العنوان<textarea name="address" rows="2">${h(o.address)}</textarea></label>
      <label>ملاحظات<textarea name="notes" rows="2">${h(o.notes)}</textarea></label>
      <button class="btn ghost sm">حفظ المعلومات</button></form>` : `
      <div class="kv"><div><small>الاسم</small><b>${h(o.customer_name)}</b></div>
      <div><small>الهاتف</small><b dir="ltr">${h(o.phone)}</b></div>
      <div><small>المدينة</small><b>${h(o.city)}</b></div>
      <div><small>العنوان</small><b>${h(o.address)}</b></div>
      ${o.notes ? `<div><small>ملاحظات</small><b>${h(o.notes)}</b></div>` : ''}</div>`}
    ${['agent', 'admin'].includes(role) && o.phone ? `<div class="actions"><a class="btn" href="tel:${h(o.phone)}">اتصال</a><a class="btn ghost" target="_blank" rel="noopener" href="https://wa.me/${h(o.phone.replace(/^0/, '212'))}">واتساب</a></div>` : ''}
  </div>
  <div class="card">
    <h3>المنتجات</h3>
    ${table(['المنتج', 'المقاس / اللون', 'الكمية', 'ثمن البيع', role === 'factory' ? 'ثمن المصنع' : 'ثمن الجملة', 'المخزون'], itemRows)}
    ${canEdit && items.some(i => !i.product_id) ? `<form method="post" action="/orders/${o.id}/map" class="form inline">${csrfInput(req)}
      <label>ربط بالـ SKU الصحيح<input name="sku" dir="ltr" placeholder="SKU من صفحة المنتجات" required></label><button class="btn sm">ربط</button></form>` : ''}
    ${showMoney ? `<div class="sum">
      <div><span>ثمن البيع</span><b>${money(b.sale)}</b></div>
      <div><span>ثمن الجملة / رسوم الخدمة</span><b>− ${money(b.wholesale + b.service)}</b></div>
      <div><span>ثمن التوصيل (${h(o.city || '—')})</span><b>− ${money(b.delivery)}</b></div>
      <div class="tot"><span>ربح المسوّق ${o.status === 'delivered' ? '' : '(متوقع عند التسليم)'}</span><b>${money(b.marketerProfit)}</b></div>
      <small class="muted">المرتجع مجاني: لا يُقتطع شيء من المسوّق.</small></div>` : ''}
  </div>
</div>
${['admin', 'agent'].includes(role) && next.length ? `<div class="card">
  <h3>تغيير الحالة</h3>
  <form method="post" action="/orders/${o.id}/status" class="form status-form">${csrfInput(req)}
    <div class="status-btns">${next.map(s => `<button name="status" value="${s}" class="btn st-${s}">${statusBadge(s).replace(/<[^>]+>/g, '')}</button>`).join('')}</div>
    <div class="grid2"><label>ملاحظة<input name="note" placeholder="اختياري"></label>
    <label>تأجيل إلى (للطلبيات المؤجلة)<input type="datetime-local" name="postponed_to"></label></div>
  </form></div>` : ''}
${['marketer', 'admin'].includes(role) ? `<div class="ot-row">${require('./ordertrack').confirmCard(o)}${require('./ordertrack').trackCard(o)}</div>` : ''}
${role === 'admin' && ['shipped'].includes(o.status) ? `<div class="card"><h3>تحديث من شركة التوصيل (يدوي)</h3>
  <form method="post" action="/orders/${o.id}/carrier" class="form inline">${csrfInput(req)}<label>حالة الشركة<input name="carrier_status" placeholder="Livré / Retour / En cours"></label><button class="btn sm">تطبيق</button></form></div>` : ''}
<div class="card"><h3>سجل الطلبية</h3>
  <ul class="timeline">${events.map(e => `<li>${statusBadge(e.status)} <span>${h(e.note)}</span><small>${date(e.created_at)}${e.uname ? ' · ' + h(e.uname) : ''}</small></li>`).join('')}</ul></div>`;
}

function ordersTable(rows, base, { showMarketer = false } = {}) {
  return table(['الطلبية', 'الزبون', 'المدينة', 'الثمن', 'الحالة', ...(showMarketer ? ['المسوّق'] : []), 'التاريخ'],
    rows.map(o => [`<a href="${base}/${o.id}" dir="ltr">${h(o.ref)}</a>`, `${h(o.customer_name)}<br><small dir="ltr" class="muted">${h(o.phone)}</small>`, h(o.city), omoney(o), statusBadge(o.status),
      ...(showMarketer ? [h(o.mname)] : []), `<small>${date(o.created_at)}</small>`]), 'لا توجد طلبيات.');
}

function statusFilter(req, base) {
  const { STATUS } = require('./ui');
  const cur = req.query.status || '';
  return `<form class="filters" method="get" action="${base}">
    <select name="status" onchange="this.form.submit()"><option value="">كل الحالات</option>${Object.entries(STATUS).map(([k, [l]]) => `<option value="${k}"${cur === k ? ' selected' : ''}>${l}</option>`).join('')}</select>
    <input name="s" value="${h(req.query.s)}" placeholder="بحث: الاسم، الهاتف، الرقم">
    <button class="btn ghost sm">بحث</button></form>`;
}

// حاسبة الربح ونقطة التعادل لموديل: التأكيد والتسليم من الطلبيات الحقيقية ديال الموديل إلا كانو كافيين
function productRates(pid) {
  const r = q.get(`SELECT COUNT(DISTINCT o.id) n, COUNT(DISTINCT CASE WHEN o.status IN ('confirmed','packed','shipped','delivered','returned') THEN o.id END) cf,
    COUNT(DISTINCT CASE WHEN o.status = 'delivered' THEN o.id END) d, COUNT(DISTINCT CASE WHEN o.status = 'returned' THEN o.id END) rt
    FROM orders o JOIN order_items i ON i.order_id = o.id WHERE i.product_id = ? AND o.status NOT IN ('new','needs_mapping','out_of_stock')`, pid) || {};
  const fin = (r.d || 0) + (r.rt || 0);
  return { conf: r.n >= 10 ? Math.round(100 * r.cf / r.n) : null, deliv: fin >= 5 ? Math.round(100 * r.d / fin) : null, n: r.n || 0, fin };
}
function profitCalc(p, cost, { price } = {}) {
  const R = productRates(p.id), conf = R.conf ?? 60, deliv = R.deliv ?? 70;
  const gulfM = p.market && p.market !== 'MA';
  const fee = gulfM ? Math.round((q.get('SELECT AVG(delivery_fee) f FROM cities WHERE active = 1 AND delivery_fee > 0 AND market = ?', p.market) || {}).f || 15) : Number(setting('default_delivery_fee')) || Math.round((q.get("SELECT AVG(delivery_fee) f FROM cities WHERE active = 1 AND delivery_fee > 0 AND market = 'MA'") || {}).f || 35);
  const pr = price || p.suggested_price || Math.round((cost + fee) * 1.6);
  return `<div class="pcalc" data-pcalc>
    <h3>شحال غادي تربح؟</h3>
    <div class="grid3">
      <label>ثمن البيع<input type="number" min="0" data-k="price" value="${h(pr)}"></label>
      <label>ثمن الجملة<input type="number" min="0" data-k="cost" value="${h(cost)}"></label>
      <label>التوصيل<input type="number" min="0" data-k="del" value="${h(fee)}"></label>
      <label>نسبة التأكيد %<input type="number" min="1" max="100" data-k="conf" value="${conf}"></label>
      <label>نسبة التسليم %<input type="number" min="1" max="100" data-k="deliv" value="${deliv}"></label>
      <label>ثمن الإعلان لكل طلب<input type="number" min="0" step="0.5" data-k="cpa" value="20"></label>
    </div>
    <small class="muted">${R.conf !== null ? `التأكيد من ${R.n} طلبية حقيقية ديال هاد الموديل.` : 'التأكيد تقدير حتى يكونو 10 طلبيات ديال هاد الموديل.'} ${R.deliv !== null ? `التسليم من ${R.fin} طلبية سالات.` : 'التسليم تقدير حتى يسالو 5 طلبيات.'} الرجوع بلاش.</small>
    <div data-pcalc-out></div></div>`;
}

// جاهزية قبل إطلاق كبير (مؤثرة ولا إعلان كبير): المخزون، فريق التأكيد، التوصيل، الصفحة
function readiness(productId, expected, lp) {
  const R = productRates(productId), conf = (R.conf ?? 60) / 100;
  const stock = (q.get('SELECT COALESCE(SUM(stock),0) s FROM variants WHERE product_id = ?', productId) || {}).s || 0;
  const need = Math.ceil(expected * conf);
  const agents = (q.get("SELECT COUNT(*) n FROM users WHERE role = 'agent' AND status = 'active'") || {}).n || 0;
  const cap = agents * (Number(setting('agent_daily_capacity')) || 120);
  const backlog = (q.get("SELECT COUNT(*) n FROM orders WHERE status IN ('new','no_answer','postponed')") || {}).n || 0;
  const noFee = (q.get('SELECT COUNT(*) n FROM cities WHERE active = 1 AND delivery_fee = 0') || {}).n || 0;
  const min = Number(setting('lp_min_score')) || 70, sc = lp ? require('./lpcontent').scoreLp(lp).score : 0;
  return [
    { ok: stock >= need, t: 'المخزون', d: `كاين ${stock} قطعة، والمتوقع ${need} طلبية مؤكدة (${Math.round(conf * 100)}% من ${expected}).${stock >= need ? '' : ` خاص ${need - stock} قطعة زايدة من المصنع.`}` },
    { ok: cap >= expected + backlog, t: 'فريق التأكيد', d: `${agents} موظف · ${cap} مكالمة فاليوم، والمتوقع ${expected} طلب + ${backlog} كيتسناو دابا.${cap >= expected + backlog ? '' : ' خاص تزيدو موظفين ولا تقسمو الإطلاق على يومين.'}` },
    { ok: !noFee, t: 'التوصيل', d: noFee ? `${noFee} مدينة بلا ثمن توصيل.` : 'كل المدن عندها ثمن التوصيل.' },
    { ok: !!lp && lp.status === 'published' && sc >= min, t: 'الصفحة', d: !lp ? 'ما كاينة حتى صفحة.' : lp.status !== 'published' ? 'الصفحة باقي ما تنشرات.' : `منشورة · الجودة ${sc}/100.` },
  ];
}
function readinessHtml(checks) {
  return `<ul class="ready">${checks.map(c => `<li class="${c.ok ? 'ok' : 'no'}"><b>${c.ok ? '✓' : '!'} ${h(c.t)}</b><span>${h(c.d)}</span></li>`).join('')}</ul>`;
}

// تبويبات الطلبيات عند الإدارة: الكل، التأكيد، التغليف، فالطريق، المرتجعات
function ordersTabs(req) {
  if (!req.user || req.user.role !== 'admin') return '';
  const st = req.query.status || '';
  const tabs = [['/admin/orders', '', 'الكل'], ['/agent', '', 'التأكيد'], ['/warehouse', '', 'التغليف'], ['/admin/orders', 'shipped', 'فالطريق'], ['/warehouse/returns', '', 'المرتجعات']];
  return `<div class="seg tabs">${tabs.map(([href, s, l]) => `<a class="${req.path === href && st === s ? 'on' : ''}" href="${href}${s ? '?status=' + s : ''}">${l}</a>`).join('')}</div>`;
}
module.exports = { factoryForm, stockMatrix, ordersTabs, readiness, readinessHtml, productRates, profitCalc, cityOptions, productCover, variantsSummary, productForm, variantsEditor, creativesBlock, orderView, ordersTable, statusFilter };
