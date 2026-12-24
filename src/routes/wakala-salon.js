'use strict';
// مواقع الصالونات ديال الوكالة (أول واحد: Glams by Meryama، فاس): /wakala/s/:slug إلا كان data.kind === 'salon'
// بلا سلة: الكليانة كتختار الخدمة والنهار والساعة، الموعد كيتسجل فـ wakala_orders (kind = 'booking')
// وكيبان فلوحة الإدارة ديال الستور. Purchase ديال البيكسل كيتطلق غير فصفحة الشكر، مرة وحدة.
const express = require('express');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { q } = require('../db');
const ST = require('./wakala-store');
const S1 = require('../wakala/salon-v1');
const S2 = require('../wakala/salon-v2');
const TH = s => (s.d.theme === 's2' ? S2 : S1);

const r = express.Router();
const salonOf = req => { const s = ST.getStore(req.params.slug); return s && s.d.kind === 'salon' && s.status === 'live' ? s : null; };

r.get('/wakala/s/:slug', (req, res, next) => {
  const s = salonOf(req); if (!s) return next();
  res.send(TH(s).home(s, req.query.svc ? String(req.query.svc).slice(0, 40) : ''));
});
r.get('/wakala/s/:slug/merci/:token', (req, res, next) => {
  const s = salonOf(req); if (!s) return next();
  const o = q.get("SELECT * FROM wakala_orders WHERE token = ? AND store_id = ? AND kind = 'booking'", String(req.params.token).slice(0, 40), s.id);
  if (!o) return next();
  res.send(TH(s).merci(s, o));
});

const clip = (v, n) => String(v == null ? '' : v).trim().slice(0, n);
const hits = new Map();
r.post('/wakala/s/:slug/book', express.json({ limit: '10kb' }), (req, res, next) => {
  const s = salonOf(req); if (!s) return next();
  const b = req.body || {};
  if (b.website) return res.json({ ok: true, url: `/wakala/s/${s.slug}` });
  const ip = String(req.headers['x-forwarded-for'] || req.ip || '').split(',')[0];
  const now = Date.now(), h = (hits.get(ip) || []).filter(x => now - x < 3600e3);
  if (h.length >= 15) return res.status(429).json({ ok: false, error: 'محاولات كثيرة، حاولي بعد قليل' });
  h.push(now); hits.set(ip, h);
  const name = clip(b.name, 80), phone = clip(b.phone, 20).replace(/[^\d+ ]/g, '');
  if (name.length < 2 || phone.replace(/\D/g, '').length < 8) return res.status(400).json({ ok: false, error: 'اكتبي الاسم ورقم الهاتف' });
  const svc = S1.findService(s.d, clip(b.svc, 40));
  if (!svc) return res.status(400).json({ ok: false, error: 'اختاري الخدمة' });
  const day = clip(b.day, 10), time = clip(b.time, 5);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !S1.slots(s.d).includes(time)) return res.status(400).json({ ok: false, error: 'اختاري اليوم والساعة' });
  const style = clip(b.style, 60), note = clip(b.note, 300);
  const token = crypto.randomBytes(12).toString('hex');
  const items = [{ pid: svc.id, name: svc.cat + ' · ' + svc.name, size: style || '—', qty: 1, price: 0 }];
  q.run("INSERT INTO wakala_orders(store_id, kind, token, items, subtotal, delivery, total, name, phone, city, address, country, note, lang) VALUES (?, 'booking', ?, ?, 0, 0, 0, ?, ?, ?, '', '', ?, 'ar')",
    s.id, token, JSON.stringify(items), name, phone, s.d.brand.city || '', `الموعد: ${day} على ${time}${note ? ' · ' + note : ''}`);
  try { require('../logic').notifyRole('admin', 'طلب موعد جديد فسيت الصالون', `${s.slug}: ${name} · ${svc.name} · ${day} ${time}`, '/admin/wakala/store/' + s.id); } catch {}
  console.log('wakala booking', JSON.stringify({ store: s.slug, svc: svc.id, when: day + ' ' + time }));
  res.json({ ok: true, url: `/wakala/s/${s.slug}/merci/${token}` });
});

// البذور: كل ملف فـ src/wakala/seed كيتعاود يتسجل غير إلا تبدل (sha256). النسخة 2 مشروع بوحدها (لينك بوحدو) وكتستعمل نفس الميديا ديال النسخة 1 (media_slug)
const SEEDS = [
  { file: 'glams-bymeryama.json', key: 'wakala_salon_glams', name: 'Glams by Meryama', src: 'salon v1' },
  { file: 'glams-bymeryama-v2.json', key: 'wakala_salon_glams_v2', name: 'Glams by Meryama (نسخة 2)', src: 'salon v2 (معاينة خاصة)' },
];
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
          q.run("INSERT INTO wakala_projects(user_id, niche, business_name, city, phone, description, stage) VALUES (?,?,?,?,?,?,'store')", adminU.id, 'serv', sd.name, 'فاس', data.brand.phone || '',
            'صالون تجميل بفاس (champs de course): رموش، أظافر، ماكياج، شعر وعناية. رابع كليان حقيقي للوكالة (نسخة تجريبية).');
          p = q.get('SELECT id FROM wakala_projects WHERE business_name = ? ORDER BY id DESC LIMIT 1', sd.name);
        }
        const ex = q.get('SELECT * FROM wakala_stores WHERE project_id = ?', p.id);
        if (ex) { try { const old = JSON.parse(ex.data); data.pixels = old.pixels || {}; if (old.brand && old.brand.whatsapp) data.brand.whatsapp = old.brand.whatsapp; } catch {} }
        const st = ST.upsertStore(p.id, data, 'claude-chat 2026-12-24 (' + sd.src + ')', 'live');
        q.run("UPDATE wakala_stores SET status = 'live' WHERE id = ?", st.id);
        setSetting(sd.key, ver);
        console.log('wakala salon seeded', st.slug, 'project', p.id, ver);
      }
      const into = data.media_slug || data.slug;
      for (const m of [data.media, data.media2, data.media3]) if (m && m.url && ST.fetchMedia && !(data.media_slug && m !== data.media3)) ST.fetchMedia(into, m).catch(e => console.error('wakala salon media', e.message));
    } catch (e) { console.error('wakala salon seed', sd.file, e.message); }
  }
}, 9000);

module.exports = { router: r };
