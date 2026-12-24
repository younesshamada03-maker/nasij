'use strict';
// سيتات كراء الطوموبيلات ديال الوكالة (أول واحد: Faouzi Cars): /wakala/s/:slug إلا كان data.kind === 'cars'
// الحجز (الطوموبيل، الاستلام، الإرجاع، التواريخ) كيتسجل فـ wakala_orders (kind 'booking') وكيبان فلوحة الإدارة ديال الستور.
// الثمن كيتحسب فالسيرفر (الأيام × ثمن النهار). Purchase ديال البيكسل كيتطلق غير فصفحة الشكر، مرة وحدة.
const express = require('express');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { q } = require('../db');
const ST = require('./wakala-store');
const C1 = require('../wakala/cars-v1');

const r = express.Router();
const LANGS = ['ar', 'fr', 'en'];
const carsOf = req => {
  const s = ST.getStore(req.params.slug);
  if (!s || s.d.kind !== 'cars') return null;
  if (s.status !== 'live' && !(req.user && req.user.role === 'admin')) return null;
  s.L = s.d.langs.includes(req.query.l) && LANGS.includes(req.query.l) ? req.query.l : 'ar';
  return s;
};

r.get('/wakala/s/:slug', (req, res, next) => {
  const s = carsOf(req); if (!s) return next();
  res.send(C1.shell(s, C1.U(s, 'title'), C1.home(s), { stage: true }));
});
r.get('/wakala/s/:slug/c/:id', (req, res, next) => {
  const s = carsOf(req); if (!s) return next();
  const c = s.d.cars.find(x => x.id === req.params.id); if (!c) return next();
  res.send(C1.shell(s, `${c.name} · ${s.d.brand.name}`, C1.carPage(s, c), { self: `/wakala/s/${s.slug}/c/${c.id}`, bookHref: '#book' }));
});
r.get('/wakala/s/:slug/merci/:token', (req, res, next) => {
  const s = carsOf(req); if (!s) return next();
  const o = q.get("SELECT * FROM wakala_orders WHERE token = ? AND store_id = ? AND kind = 'booking'", String(req.params.token).slice(0, 40), s.id);
  if (!o) return next();
  if (o.lang && LANGS.includes(o.lang) && !req.query.l) s.L = o.lang;
  let items = []; try { items = JSON.parse(o.items); } catch {}
  res.send(C1.shell(s, C1.U(s, 'thanks'), C1.merci(s, o, items), {}));
});

const clip = (v, n) => String(v == null ? '' : v).trim().slice(0, n);
const hits = new Map();
const DT = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})$/;
function placeName(s, v, L) {
  if (v === 'city') return C1.U(s, 'place_city');
  if (v === 'agency') return C1.U(s, 'place_agency') + ' · ' + C1.tr(s, s.d.brand.city);
  const a = s.d.airports.find(x => 'ap:' + x.code === v);
  return a ? `${C1.tr(s, a.n)} (${a.code})` : '';
}
r.post('/wakala/s/:slug/rent', express.json({ limit: '10kb' }), (req, res, next) => {
  const s = carsOf(req); if (!s) return next();
  const b = req.body || {};
  if (LANGS.includes(b.l)) s.L = b.l;
  if (b.website) return res.json({ ok: true, url: `/wakala/s/${s.slug}` });
  const ip = String(req.headers['x-forwarded-for'] || req.ip || '').split(',')[0];
  const now = Date.now(), h = (hits.get(ip) || []).filter(x => now - x < 3600e3);
  if (h.length >= 15) return res.status(429).json({ ok: false, error: C1.U(s, 'err') });
  h.push(now); hits.set(ip, h);
  const name = clip(b.name, 80), phone = clip(b.phone, 20).replace(/[^\d+ ]/g, '');
  if (name.length < 2 || phone.replace(/\D/g, '').length < 8) return res.status(400).json({ ok: false, error: C1.U(s, 'need') });
  const car = s.d.cars.find(x => x.id === clip(b.car, 30));
  const m1 = DT.exec(clip(b.from, 16)), m2 = DT.exec(clip(b.to, 16));
  if (!car || !m1 || !m2) return res.status(400).json({ ok: false, error: C1.U(s, 'dates') });
  const t1 = Date.parse(m1[1] + 'T' + m1[2] + ':00Z'), t2 = Date.parse(m2[1] + 'T' + m2[2] + ':00Z');
  if (!(t2 > t1) || t2 - t1 > 90 * 864e5) return res.status(400).json({ ok: false, error: C1.U(s, 'dates') });
  const pick = placeName(s, clip(b.pick, 12)), drop = clip(b.drop, 12) === 'same' ? pick : placeName(s, clip(b.drop, 12));
  if (!pick || !drop) return res.status(400).json({ ok: false, error: C1.U(s, 'err') });
  const days = Math.max(1, Math.ceil((t2 - t1) / 864e5)), total = days * car.price;
  const flight = clip(b.flight, 20), addr = clip(b.addr, 200), note = clip(b.note, 300);
  const token = crypto.randomBytes(12).toString('hex');
  const items = [{ pid: car.id, name: car.name, size: `${days} ${C1.U(s, 'days')}`, qty: days, price: car.price }];
  const info = [`${C1.U(s, 'pick')}: ${pick} · ${m1[1]} ${m1[2]}`, `${C1.U(s, 'drop')}: ${drop} · ${m2[1]} ${m2[2]}`, flight && `✈ ${flight}`, addr, note].filter(Boolean).join(' · ');
  q.run("INSERT INTO wakala_orders(store_id, kind, token, items, subtotal, delivery, total, name, phone, city, address, country, note, lang) VALUES (?, 'booking', ?, ?, ?, 0, ?, ?, ?, ?, ?, '', ?, ?)",
    s.id, token, JSON.stringify(items), total, total, name, phone, pick, addr, info, s.L);
  try { require('../logic').notifyRole('admin', 'طلب كراء جديد فسيت الطوموبيلات', `${s.slug}: ${name} · ${car.name} · ${days} أيام`, '/admin/wakala/store/' + s.id); } catch {}
  console.log('wakala rent', JSON.stringify({ store: s.slug, car: car.id, days }));
  const o = q.get('SELECT id FROM wakala_orders WHERE token = ?', token);
  res.json({ ok: true, id: o && o.id, url: `/wakala/s/${s.slug}/merci/${token}${s.L === 'ar' ? '' : '?l=' + s.L}` });
});

// البذرة: src/wakala/seed/faouzi-cars.json كتعاود تتسجل غير إلا تبدلات (sha256)
const SEEDS = [{ file: 'faouzi-cars.json', key: 'wakala_cars_faouzi', name: 'Faouzi Cars', city: 'الرباط',
  desc: 'وكالة كراء الطوموبيلات Faouzi Cars (إنستغرام faouzi__cars): التسليم فجميع مطارات المغرب 24/24. خامس كليان حقيقي للوكالة (نسخة تجريبية، معاينة خاصة).' }];
setTimeout(() => {
  const { setting, setSetting } = require('../db');
  for (const sd of SEEDS) {
    try {
      const file = path.join(__dirname, '..', 'wakala', 'seed', sd.file);
      if (!fs.existsSync(file)) continue;
      const raw = fs.readFileSync(file), data = JSON.parse(raw);
      const ver = crypto.createHash('sha256').update(raw).digest('hex').slice(0, 12);
      if (setting(sd.key) !== ver) {
        let p = q.get('SELECT id FROM wakala_projects WHERE business_name = ? ORDER BY id LIMIT 1', sd.name);
        if (!p) {
          const adminU = q.get("SELECT id FROM users WHERE role = 'admin' ORDER BY id LIMIT 1");
          if (!adminU) continue;
          q.run("INSERT INTO wakala_projects(user_id, niche, business_name, city, phone, description, stage) VALUES (?,?,?,?,?,?,'store')", adminU.id, 'serv', sd.name, sd.city, data.brand.phone || '', sd.desc);
          p = q.get('SELECT id FROM wakala_projects WHERE business_name = ? ORDER BY id DESC LIMIT 1', sd.name);
        }
        const ex = q.get('SELECT * FROM wakala_stores WHERE project_id = ?', p.id);
        if (ex) { try { const old = JSON.parse(ex.data); data.pixels = old.pixels || {}; if (old.brand && old.brand.whatsapp) data.brand.whatsapp = old.brand.whatsapp; } catch {} }
        const st = ST.upsertStore(p.id, data, 'claude-chat 2026-12-24 (cars c1, معاينة خاصة)', 'live');
        q.run("UPDATE wakala_stores SET status = 'live' WHERE id = ?", st.id);
        setSetting(sd.key, ver);
        console.log('wakala cars seeded', st.slug, 'project', p.id, ver);
      }
      for (const m of [data.media, data.media2]) if (m && m.url) ST.fetchMedia(data.slug, m).catch(e => console.error('wakala cars media', e.message));
    } catch (e) { console.error('wakala cars seed', sd.file, e.message); }
  }
}, 9500);

module.exports = { router: r };
