'use strict';
// استقبال الطلبيات من السطورات + تحديثات شركة التوصيل
const express = require('express');
const { q, setting, audit } = require('../db');
const L = require('../logic');
const I = require('../integrations');

const r = express.Router();

// الطلبيات من YouCan و Shopify و WooCommerce و Xpage أو أي Webhook
r.all('/hooks/store/:token', (req, res) => {
  const store = q.get('SELECT * FROM stores WHERE token = ?', req.params.token);
  if (!store) return res.status(404).json({ ok: false, error: 'unknown store link' });
  if (req.method === 'GET' || req.method === 'HEAD') return res.json({ ok: true, store: store.name, message: 'الرابط يعمل. أرسلوا الطلبيات عبر POST.' });
  if (!store.active) return res.status(403).json({ ok: false, error: 'store link disabled' });
  q.run("UPDATE stores SET last_hit_at = datetime('now') WHERE id = ?", store.id);
  const body = req.body || {};
  // WooCommerce كيصيفط ping فاش كتزيد الـ webhook
  if (body.webhook_id && Object.keys(body).length <= 2) return res.json({ ok: true, ping: true });
  const list = Array.isArray(body) ? body : Array.isArray(body.orders) ? body.orders : [body];
  const results = [];
  for (const one of list.slice(0, 200)) {
    try {
      const p = I.parseStorePayload(store.platform, one);
      if (!p.phone && !p.items.length) { results.push({ ok: false, error: 'no phone or items' }); continue; }
      const out = L.createOrder({
        ...p, marketer_id: store.marketer_id, store_id: store.id, source: store.platform,
        self_confirmed: !!store.self_confirm || !!p.confirmed, raw_payload: JSON.stringify(one),
      });
      results.push({ ok: true, ref: out.ref, duplicate: !!out.duplicate });
    } catch (e) { results.push({ ok: false, error: e.message }); }
  }
  res.json(list.length === 1 && !Array.isArray(body) && !body.orders ? results[0] : { ok: true, results });
});

// شركة التوصيل: تحديث الحالة فاللحظة
r.all('/hooks/delivery/:secret', (req, res) => {
  const want = Buffer.from(String(setting('delivery_webhook_secret') || '')), got = Buffer.from(String(req.params.secret || ''));
  if (!want.length || want.length !== got.length || !require('node:crypto').timingSafeEqual(want, got)) return res.status(404).json({ ok: false });
  if (req.method === 'GET' || req.method === 'HEAD') return res.json({ ok: true });
  const body = req.body || {};
  const list = Array.isArray(body) ? body : Array.isArray(body.data) ? body.data : Array.isArray(body.parcels) ? body.parcels : [body.data && typeof body.data === 'object' ? { ...body, ...body.data } : body];
  const pick = (o, keys) => { for (const k of keys) if (o[k] !== undefined && o[k] !== null && o[k] !== '') return String(o[k]); return ''; };
  const results = list.slice(0, 500).map(o => {
    const tracking = pick(o, ['tracking_number', 'tracking', 'code', 'barcode', 'parcel_code', 'colis', 'awb']);
    const ref = pick(o, ['ref', 'reference', 'order_ref', 'external_id', 'order_id']);
    const status = pick(o, ['status', 'state', 'statut', 'etat', 'status_name', 'last_status']);
    if (!status) return { ok: false, error: 'no status' };
    return I.applyCarrierUpdate({ tracking, ref, status });
  });
  audit('delivery', 'webhook', { n: results.length, ok: results.filter(x => x.ok).length });
  res.json(results.length === 1 ? results[0] : { ok: true, results });
});

module.exports = r;
