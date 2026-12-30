'use strict';
// الرئيسية ديال البائع بحال الديمو: الـ agent AI كيرحب، الأرقام الحقيقية، والطريق لأول بيعة.
// كل رقم هنا من الداتا الحقيقية ديال الحساب، ما كاين حتى رقم ديال المثال.
const express = require('express');
const { q } = require('../db');
const { requireRole } = require('../auth');
const { h, layout, money, icon, statusBadge } = require('../ui');
const L = require('../logic');

const r = express.Router();
r.use(requireRole('marketer'));

r.get('/home', (req, res) => {
  const u = req.user, id = u.id;
  const I = require('../i18n'); const X = (a, d, e) => I.x(req, a, d, e);
  const CS = require('../storage').creativeSrc;
  const c = q.get(`SELECT COUNT(*) total, SUM(status IN ('confirmed','packed','shipped','delivered')) confirmed,
    SUM(status='delivered') delivered FROM orders WHERE marketer_id = ?`, id);
  const profit = Math.max(0, L.balance(id)) + q.get("SELECT COALESCE(SUM(amount),0) s FROM payouts WHERE user_id = ? AND status = 'paid'", id).s;
  const launches = q.get('SELECT COUNT(*) n FROM launches WHERE marketer_id = ?', id).n;
  const lps = q.get('SELECT COUNT(*) n FROM landing_pages WHERE marketer_id = ?', id).n;
  const pixels = q.get('SELECT COUNT(*) n FROM pixels WHERE marketer_id = ?', id).n;
  const camps = q.get("SELECT COUNT(*) n FROM ad_campaigns WHERE marketer_id = ?", id).n;
  const paid = q.get("SELECT COUNT(*) n FROM payouts WHERE user_id = ? AND status = 'paid'", id).n;
  const first = String(u.name || '').trim().split(/\s+/)[0] || '';
  const steps = [
    [X('الحساب', 'الحساب', 'Account'), true, '/m/setup'],
    [X('اختيار الموديل', 'اختيار الموديل', 'Pick a product'), launches > 0, '/m/catalog'],
    [X('الصور وصفحة البيع', 'التصاور وصفحة البيع', 'Photos & sales page'), lps > 0, '/m/launches'],
    [X('البيكسل والفيديوهات', 'البيكسل والفيديوهات', 'Pixel & videos'), pixels > 0, '/m/pixels'],
    [X('إطلاق الإعلانات', 'تطلاق الإعلانات', 'Launch ads'), camps > 0, '/m/launches'],
    [X('أول تحويل', 'أول خلاص', 'First payout'), paid > 0, '/wallet'],
  ];
  const cur = steps.findIndex(s => !s[1]);
  const road = steps.map(([t, done, href], i) => `<a href="${href}" class="${done ? 'd' : i === cur ? 'cur' : ''}"><i>${done ? '✓' : i + 1}</i>${h(t)}</a>`).join('');
  const recent = q.all(`SELECT o.*, (SELECT p.name FROM order_items oi JOIN products p ON p.id = oi.product_id WHERE oi.order_id = o.id LIMIT 1) pname,
    (SELECT cr.id FROM order_items oi JOIN creatives cr ON cr.product_id = oi.product_id AND cr.kind = 'image' WHERE oi.order_id = o.id ORDER BY cr.id LIMIT 1) img
    FROM orders o WHERE o.marketer_id = ? ORDER BY o.id DESC LIMIT 5`, id);
  const picks = q.all(`SELECT p.id, p.name, p.wholesale_price, p.suggested_price, (SELECT id FROM creatives c WHERE c.product_id = p.id AND c.kind = 'image' ORDER BY id LIMIT 1) img
    FROM products p WHERE p.status = 'active' AND p.owner_type = 'factory' AND EXISTS (SELECT 1 FROM creatives c2 WHERE c2.product_id = p.id AND c2.kind = 'image') ORDER BY p.tested DESC, p.id DESC LIMIT 4`);
  const kpi = (t, v, cls = '') => `<div class="kpi"><small>${h(t)}</small><b class="${cls}">${v}</b></div>`;
  const body = `<div class="dkh">
  <div class="welcome"><div class="orb live">${icon('spark')}</div>
    <h2>${X(`مرحبًا ${h(first)}، أنا وكيلك الذكي`, `مرحبا ${h(first)}، أنا الـ <bdi>agent AI</bdi> ديالك`, `Hi ${h(first)}, I’m your AI agent`)}</h2>
    <p>${h(X('سأرافقك من أول موديل حتى أول تحويل. اختر موديلًا، وأنا أتكفل بالصور وصفحة البيع والفيديوهات.', 'غادي نكون معاك من أول موديل حتى أول خلاص. ختار موديل، وأنا نتكلف بالتصاور وصفحة البيع والفيديوهات.', 'I’ll be with you from your first product to your first payout. Pick a product and I’ll handle the photos, the sales page and the videos.'))}</p>
    <a class="btn" href="/m/catalog">${h(launches ? X('أطلق موديلًا آخر', 'طلق موديل آخر', 'Launch another product') : X('اختر موديلك الأول', 'ختار أول موديل', 'Pick your first product'))} ${icon('spark', 'sm')}</a> <a class="btn ghost" href="/m/assistant">${h(X('تحدث مع الوكيل', 'هضر مع الوكيل', 'Talk to the agent'))}</a></div>
  <div class="dkk">${kpi(X('الطلبات', 'الطلبيات', 'Orders'), c.total || 0)}${kpi(X('المؤكدة', 'المأكدة', 'Confirmed'), c.confirmed || 0)}${kpi(X('الموصلة', 'اللي توصلات', 'Delivered'), c.delivered || 0)}${kpi(X('أرباحك', 'الربح ديالك', 'Your profit'), money(profit), 'ok')}</div>
  <div class="dk2">
    <div class="dkcard"><h3>${icon('box', 'sm')} ${h(X('آخر الطلبات', 'آخر الطلبيات', 'Latest orders'))}</h3>
      ${recent.length ? recent.map(o => `<a class="dkrow" href="/m/orders/${o.id}" style="color:inherit;text-decoration:none">${o.img ? `<img src="${CS(o.img)}" alt="" loading="lazy">` : ''}<div class="t"><b>${h(o.customer_name || '')} · ${h(o.city || '')}</b><span>${h(o.pname || o.ref)}</span></div>${statusBadge(o.status)}</a>`).join('')
        : `<p class="muted" style="margin:0">${h(X('لا توجد طلبات بعد. أول طلب يظهر هنا مباشرة.', 'مازال ما كاين حتى طلبية. أول طلبية كتبان هنا ديريكت.', 'No orders yet. Your first order shows up here right away.'))}</p>`}</div>
    <div class="dkcard"><h3>${icon('spark', 'sm')} ${h(X('طريقك إلى أول مبيعة', 'الطريق ديالك لأول بيعة', 'Your road to the first sale'))}</h3><div class="chk">${road}</div></div>
  </div>
  ${picks.length ? `<div class="dkcard"><h3>${icon('tag', 'sm')} ${h(X('موديلات جاهزة للإطلاق', 'موديلات واجدين تطلقهم', 'Products ready to launch'))}</h3>
    ${picks.map(p => `<a class="dkrow" href="/m/launch/${p.id}" style="color:inherit;text-decoration:none">${p.img ? `<img src="${CS(p.img)}" alt="" loading="lazy">` : ''}<div class="t"><b>${h(p.name)}</b><span>${h(X('جملة', 'الجملة', 'Wholesale'))} ${money(p.wholesale_price)}${p.suggested_price ? ` · ${h(X('البيع المقترح', 'البيع المقترح', 'Suggested'))} ${money(p.suggested_price)}` : ''}</span></div><span class="btn sm">${h(X('أطلق', 'طلق', 'Launch'))}</span></a>`).join('')}</div>` : ''}
  </div>`;
  res.send(layout(req, 'الرئيسية', body));
});

module.exports = r;
