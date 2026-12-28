'use strict';
// صفحات الهبوط العامة + الملفات العامة + الدومينات الخاصة بالمسوّقين
// هذه المسارات بدون جلسة (الزبون لا يملك حساباً) ولها حماية خاصة بها: حقل فخ + حد للطلبات من نفس العنوان.
const express = require('express');
const crypto = require('node:crypto');
const path = require('node:path');
const fs = require('node:fs');
const { q, setting } = require('../db');
const L = require('../logic');
const S = require('../storage');
const LP = require('../lp');
const B = require('../beauty');

const r = express.Router();
const form = express.urlencoded({ extended: false, limit: '50kb' });

// ───────── الملفات العامة ─────────
r.get('/media/a/:key', (req, res) => {
  const a = q.get('SELECT * FROM assets WHERE key = ?', String(req.params.key));
  if (!a || a.source === 'consent') return res.status(404).end();
  if (a.file) {
    const fp = path.join(S.UP, path.basename(a.file));
    if (fs.existsSync(fp)) return res.sendFile(fp, { maxAge: '30d', headers: { 'Access-Control-Allow-Origin': '*' } });
  }
  if (a.url) return res.redirect(a.url);
  res.status(404).end();
});
r.get('/media/c/:id/:sig', (req, res) => {
  if (S.sign('c' + req.params.id) !== req.params.sig) return res.status(404).end();
  const c = q.get('SELECT * FROM creatives WHERE id = ?', req.params.id);
  if (!c) return res.status(404).end();
  const fp = path.join(S.UP, path.basename(c.file));
  if (!fs.existsSync(fp)) return res.status(404).end();
  res.sendFile(fp, { maxAge: '30d', headers: { 'Access-Control-Allow-Origin': '*' } });
});

// ───────── تحميل صفحة ─────────
function resolveMedia(lp, req) {
  const items = JSON.parse(lp.media_json || '[]');
  const out = [];
  for (const m of items) {
    if (m.a) {
      const a = q.get('SELECT * FROM assets WHERE id = ?', m.a);
      if (a) out.push({ type: a.kind === 'video' ? 'video' : 'image', src: S.assetSrc(a), abs: S.assetUrl(a, req) });
    } else if (m.c) {
      const c = q.get('SELECT * FROM creatives WHERE id = ? AND product_id = ?', m.c, lp.product_id);
      if (c) out.push({ type: c.kind === 'video' ? 'video' : 'image', src: S.creativeSrc(c.id), abs: S.creativeUrl(c.id, req) });
    }
  }
  return out;
}
function loadLp(where, ...params) {
  const lp = q.get(`SELECT * FROM landing_pages WHERE ${where}`, ...params);
  if (!lp) return null;
  const product = q.get('SELECT * FROM products WHERE id = ?', lp.product_id);
  const owner = q.get('SELECT status FROM users WHERE id = ?', lp.marketer_id);
  if (!product || !owner || owner.status !== 'active') return null;
  return { lp, product };
}
function pageData(lp, product, req) {
  const sellable = product.status === 'active';
  return {
    lp, product,
    content: JSON.parse(lp.content_json || '{}'),
    media: resolveMedia(lp, req),
    variants: sellable ? q.all('SELECT * FROM variants WHERE product_id = ? ORDER BY id', product.id) : [],
    cities: q.all('SELECT name FROM cities WHERE active = 1 ORDER BY name'),
    pixels: q.all('SELECT * FROM pixels WHERE marketer_id = ? AND active = 1', lp.marketer_id),
    waLead: setting('wa_lead_capture') === '1' && setting('wa_agent_mode') !== 'off',
    storeUrl: (() => { const u = q.get('SELECT store_slug, store_on FROM users WHERE id = ?', lp.marketer_id); return u && u.store_on && u.store_slug ? `/store/${u.store_slug}` : ''; })(),
  };
}
function sendPage(res, html) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.send(html);
}

// ───────── حماية بسيطة من الطلبيات المزيفة ─────────
const hits = new Map();
// يُحسب فقط الطلب الناجح، حتى لا يُمنع زبون أخطأ في كتابة رقمه
const RATE_MAX = Number(process.env.LP_ORDERS_PER_IP_HOUR) || 6, RATE_WIN = 3600e3;
function rateOk(ip) {
  const now = Date.now();
  const arr = (hits.get(ip) || []).filter(t => now - t < RATE_WIN);
  hits.set(ip, arr);
  return arr.length < RATE_MAX;
}
function rateHit(ip) {
  const now = Date.now();
  hits.get(ip).push(now);
  if (hits.size > 20000) for (const [k, v] of hits) if (!v.length || now - v[v.length - 1] > RATE_WIN) hits.delete(k);
}
const thanksSig = ref => crypto.createHmac('sha256', setting('api_token')).update('thx' + ref).digest('hex').slice(0, 16);

// ───────── إرسال الحدث من الخادم (Meta Conversions API / TikTok Events API / Snapchat Conversions API) ─────────
const sha = s => crypto.createHash('sha256').update(String(s).trim().toLowerCase()).digest('hex');
function intlPhone(p, market = 'MA') { return require('../markets').intlPhone(p, market); }
async function serverEvents({ pixels, order, lp, product, req }) {
  const url = `${S.publicBase(req)}${req.originalUrl.replace(/\/order$/, '')}`;
  const ua = req.get('user-agent') || '', ip = req.ip;
  const cookies = Object.fromEntries((req.headers.cookie || '').split(';').map(c => c.trim().split('=')).filter(x => x[0]));
  // معرّفات النقر من رابط الإعلان (محفوظة في utm عند الطلب)
  let qs = new URLSearchParams(); try { qs = new URLSearchParams(String((req.body || {}).utm || '')); } catch {}
  const fbc = cookies._fbc || (qs.get('fbclid') ? `fb.1.${Date.now()}.${qs.get('fbclid')}` : undefined);
  for (const p of pixels) {
    if (!p.capi_token || !LP.safeId(p.pixel_id)) continue;
    try {
      if (p.platform === 'meta') {
        await fetch(`https://graph.facebook.com/${setting('ads_meta_api_version')}/${encodeURIComponent(p.pixel_id)}/events?access_token=${encodeURIComponent(p.capi_token)}`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ data: [{
            event_name: p.event === 'lead' ? 'Lead' : 'Purchase', event_time: Math.floor(Date.now() / 1000), event_id: order.ref,
            action_source: 'website', event_source_url: url,
            user_data: { ph: [sha(intlPhone(order.phone, order.market))], ct: [sha(order.city || '')], country: [sha(String(order.market || 'MA').toLowerCase())], client_ip_address: ip, client_user_agent: ua, fbp: cookies._fbp, fbc },
            custom_data: { value: order.total_price, currency: order.currency || 'MAD', content_ids: [String(product.code || product.id)], content_type: 'product' },
          }] }),
        });
      }
      if (p.platform === 'tiktok') {
        await fetch('https://business-api.tiktok.com/open_api/v1.3/event/track/', {
          method: 'POST', headers: { 'Content-Type': 'application/json', 'Access-Token': p.capi_token },
          body: JSON.stringify({ event_source: 'web', event_source_id: p.pixel_id, data: [{
            event: p.event === 'lead' ? 'SubmitForm' : 'CompletePayment', event_time: Math.floor(Date.now() / 1000), event_id: order.ref,
            user: { phone: sha('+' + intlPhone(order.phone, order.market)), ip, user_agent: ua, ttp: cookies._ttp, ...(qs.get('ttclid') ? { ttclid: qs.get('ttclid') } : {}) },
            page: { url }, properties: { value: order.total_price, currency: order.currency || 'MAD', contents: [{ content_id: String(product.code || product.id), content_type: 'product' }] },
          }] }),
        });
      }
      if (p.platform === 'snapchat') {
        await fetch(`https://tr.snapchat.com/v3/${encodeURIComponent(p.pixel_id)}/events?access_token=${encodeURIComponent(p.capi_token)}`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ data: [{
            event_name: p.event === 'lead' ? 'SIGN_UP' : 'PURCHASE', action_source: 'WEB', event_time: Math.floor(Date.now() / 1000), event_id: order.ref, event_source_url: url,
            user_data: { ph: [sha(intlPhone(order.phone, order.market))], client_ip_address: ip, client_user_agent: ua, ...(cookies._scid ? { sc_cookie1: cookies._scid } : {}), ...(qs.get('ScCid') ? { sc_click_id: qs.get('ScCid') } : {}) },
            custom_data: { value: order.total_price, currency: order.currency || 'MAD', order_id: order.ref, contents: [{ id: String(product.code || product.id), quantity: 1 }] },
          }] }),
        });
      }
    } catch (e) { console.error('server event', p.platform, e.message); }
  }
}

// ───────── المدينة من خانة «المدينة والعنوان» ─────────
// كنقلبو على اسم مدينة مفعّلة فالنص (بالعربية أو بالحروف اللاتينية). إلا ما لقيناهاش، كتبقى خاوية وموظف التأكيد كيكتبها فالمكالمة.
const CITY_ALIASES = { 'الدار البيضاء': ['البيضاء', 'كازا', 'casablanca', 'casa'], 'الرباط': ['rabat'], 'فاس': ['fes', 'fès', 'fez'], 'مراكش': ['marrakech', 'marrakesh'],
  'طنجة': ['tanger', 'tangier', 'tanja'], 'أكادير': ['اكادير', 'agadir'], 'وجدة': ['oujda'], 'مكناس': ['meknes', 'meknès'], 'تطوان': ['tetouan', 'tétouan'], 'القنيطرة': ['kenitra', 'kénitra'],
  'سلا': ['sale', 'salé'], 'آسفي': ['اسفي', 'safi'], 'الجديدة': ['el jadida', 'eljadida'], 'الناظور': ['nador'], 'بني ملال': ['beni mellal', 'béni mellal'], 'تمارة': ['temara', 'témara'],
  'المحمدية': ['mohammedia'], 'خريبكة': ['khouribga'], 'العيون': ['laayoune', 'laâyoune'], 'سطات': ['settat'], 'العرائش': ['larache'], 'تازة': ['taza'], 'الصويرة': ['essaouira'] };
function detectCity(text) {
  const t = ' ' + String(text || '').toLowerCase().replace(/[،,.\-–]/g, ' ').replace(/\s+/g, ' ') + ' ';
  const names = q.all("SELECT name FROM cities WHERE active = 1 AND market = 'MA'").map(c => c.name); // غير مدن المغرب: «حي الرياض» ماشي الرياض ديال السعودية
  const MA = require('../cities-ma').aliases();
  const all = [...new Set([...names, ...Object.keys(CITY_ALIASES), ...Object.keys(MA)])].sort((a, b) => b.length - a.length);
  for (const n of all) for (const w of [n, ...(CITY_ALIASES[n] || []), ...(MA[n] || [])]) if (t.includes(' ' + w.toLowerCase() + ' ')) return n;
  return '';
}

// ───────── استقبال الطلبية ─────────
// بداية الفورم: كنسجلو الرقم غير إلا الزبون وافق يتوصل برسالة واتساب إلا ما كملش الطلب
function handleLead(found, req, res) {
  const { lp } = found, b = req.body || {};
  if (lp.status !== 'published' || setting('wa_lead_capture') !== '1' || !rateOk(req.ip)) return res.status(204).end();
  const phone = L.normPhone(b.phone);
  if (!/^0[5-7]\d{8}$/.test(phone)) return res.status(204).end();
  if (!q.get("SELECT id FROM wa_leads WHERE lp_id = ? AND phone = ? AND created_at > datetime('now','-1 day')", lp.id, phone))
    q.run('INSERT INTO wa_leads(lp_id, name, phone, variant_id, consent) VALUES (?,?,?,?,1)', lp.id, String(b.name || '').slice(0, 80), phone, Number(b.variant) || null);
  res.status(204).end();
}
function handleOrder(found, req, res, base) {
  if (found.lp.style === 'beauty') return handleBeautyOrder(found, req, res, base);
  const { lp, product } = found;
  const b = req.body || {};
  const data = pageData(lp, product, req);
  const t = LP.T[lp.lang] || LP.T.ar;
  const again = msg => res.status(400).send(LP.renderLp({ ...data, actionPath: `${base}/order`, error: msg, form: b }));
  if (lp.status !== 'published') return res.status(404).end();
  if (b.website) return res.redirect(303, base); // حقل الفخ: روبوت
  if (!rateOk(req.ip)) return again(lp.lang === 'fr' ? 'Trop de commandes, réessayez plus tard.' : 'عدد كبير من الطلبات من نفس الجهاز، حاول لاحقاً.');
  const name = String(b.name || '').trim().slice(0, 80);
  const MKT = require('../markets'), mk = MKT.get(product.market), gulf = mk.code !== 'MA';
  const phone = gulf ? (MKT.localPhone(b.phone, mk.code) || L.normPhone(b.phone)) : L.normPhone(b.phone);
  const city = String(b.city || '').trim() || (gulf ? '' : detectCity(b.address));
  const address = String(b.address || '').trim().slice(0, 200);
  const qty = b.qty === '2' && lp.offer2_price ? 2 : 1;
  // بلا جافاسكريبت: كنلقاو اللون والمقاس اللي تختارو
  let v = q.get('SELECT * FROM variants WHERE id = ? AND product_id = ?', Number(b.variant) || 0, product.id);
  if (!v && (b.vsize || b.vcolor)) v = q.all('SELECT * FROM variants WHERE product_id = ?', product.id).find(x => (!b.vsize || String(x.size || '') === String(b.vsize)) && (!b.vcolor || String(x.color || '') === String(b.vcolor)));
  const E = LP.EB[lp.lang] || LP.EB.ar;
  if (!v) return again(E.vE);
  // الرقم: غير الأرقام، وأي رقم كيدوز (حتى إلا كان غالط، كيتصلح فالمكالمة)
  if (!String(phone || '').replace(/\D/g, '')) return again(E.phE);
  if (!name) return again(E.nameE);
  if (gulf && !city) return again(E.cityE);
  if (address.length < 5) return again(E.adE);
  // نفس الرقم ونفس الصفحة خلال 30 دقيقة: نعتبرها نفس الطلبية
  const dup = q.get("SELECT ref FROM orders WHERE lp_id = ? AND phone = ? AND created_at > datetime('now','-30 minutes')", lp.id, phone);
  if (dup) return res.redirect(303, `${base}/thanks/${dup.ref}?k=${thanksSig(dup.ref)}`);
  const total = qty === 2 ? lp.offer2_price : lp.price;
  const o = L.createOrder({
    marketer_id: lp.marketer_id, source: 'landing', customer_name: name, phone, city, address,
    notes: `صفحة هبوط: ${lp.slug}`, total_price: total,
    items: [{ variant_id: v.id, qty, unit_price: Math.round(100 * total / qty) / 100, title: product.name }],
    raw_payload: JSON.stringify({ lp: lp.slug, utm: String(b.utm || '').slice(0, 500), ip: req.ip, ua: (req.get('user-agent') || '').slice(0, 300) }),
  });
  rateHit(req.ip);
  q.run('UPDATE orders SET lp_id = ? WHERE id = ?', lp.id, o.id);
  q.run('UPDATE landing_pages SET orders_count = orders_count + 1 WHERE id = ?', lp.id);
  const order = q.get('SELECT * FROM orders WHERE id = ?', o.id);
  serverEvents({ pixels: data.pixels, order, lp, product, req }).catch(() => {});
  res.redirect(303, `${base}/thanks/${order.ref}?k=${thanksSig(order.ref)}`);
}
// ───────── طلب الكوسميتيك (fetch من الصفحة، ولا فورم عادي) ─────────
function handleBeautyOrder(found, req, res, base) {
  const { lp, product } = found, b = req.body || {};
  const ajax = String(req.headers.accept || '').includes('application/json');
  const fail = (msg, code = 400) => ajax ? res.status(code).json({ error: msg }) : res.status(code).send(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><p style="font-family:sans-serif;text-align:center;margin-top:20vh">${msg}<br><a href="${base}">رجوع</a></p>`);
  const done = ref => { const go = `${base}/thanks/${ref}?k=${thanksSig(ref)}`; return ajax ? res.json({ ok: true, go }) : res.redirect(303, go); };
  if (lp.status !== 'published' || product.status !== 'active') return fail('هاد العرض ما بقاش متوفر', 404);
  if (b.website) return ajax ? res.json({ ok: true, go: base }) : res.redirect(303, base);
  if (!rateOk(req.ip)) return fail('عدد كبير من الطلبات من نفس الجهاز، حاول من بعد.', 429);
  const name = String(b.name || '').trim().slice(0, 80);
  const phone = L.normPhone(b.phone);
  const city = String(b.city || '').trim().slice(0, 60);
  if (name.length < 2) return fail('كتب الاسم الكامل');
  if (!/^\d{6,}$/.test(phone)) return fail('كتب رقم الهاتف (غير الأرقام)');
  if (!city) return fail('اختار المدينة');
  const dup = q.get("SELECT ref FROM orders WHERE lp_id = ? AND phone = ? AND created_at > datetime('now','-30 minutes')", lp.id, phone);
  if (dup) return done(dup.ref);
  const it = B.orderItems(lp, product, b.offer);
  if (!it.items.length) return fail('هاد العرض ما بقاش متوفر', 404);
  const o = L.createOrder({
    marketer_id: lp.marketer_id, source: 'landing', customer_name: name, phone, city, address: String(b.address || city).trim().slice(0, 200),
    notes: `صفحة الكوسميتيك: ${lp.slug}`, total_price: it.total, items: it.items,
    raw_payload: JSON.stringify({ lp: lp.slug, offer: parseInt(b.offer) || 0, utm: String(b.utm || '').slice(0, 500), ip: req.ip, ua: (req.get('user-agent') || '').slice(0, 300) }),
  });
  rateHit(req.ip);
  // التوصيل ديال المورد كيتنقص ملي توصل، وثمن الطلب كيتنقص على كل طلب (حتى اللي ما توصلش): نفس الحساب فالداشبورد وفـ «الفلوس»
  q.run('UPDATE orders SET lp_id = ?, delivery_fee = ? WHERE id = ?', lp.id, B.num('beauty_del'), o.id);
  if (B.num('beauty_lead')) q.run("INSERT INTO ledger(user_id, order_id, kind, amount, gross, fees, note) VALUES (?,?,'lead_fee',?,0,?,?)", lp.marketer_id, o.id, -B.num('beauty_lead'), B.num('beauty_lead'), `ثمن الطلب ${o.ref}`);
  q.run('UPDATE landing_pages SET orders_count = orders_count + 1 WHERE id = ?', lp.id);
  const order = q.get('SELECT * FROM orders WHERE id = ?', o.id);
  serverEvents({ pixels: q.all('SELECT * FROM pixels WHERE marketer_id = ? AND active = 1', lp.marketer_id), order, lp, product, req }).catch(() => {});
  // الشيت: كيتصيفط من بعد 3 دقايق (باش المنتج الزايد فصفحة الشكر يدخل فنفس السطر)
  done(order.ref);
}
// المنتج الزايد فصفحة الشكر: كيتزاد لنفس الطلب إلا باقي ما تأكدش
function handleBeautyUpsell(found, req, res) {
  const ref = String(req.params.ref);
  if (req.query.k !== thanksSig(ref)) return res.status(403).json({ error: 'no' });
  const order = q.get('SELECT * FROM orders WHERE ref = ? AND lp_id = ?', ref, found.lp.id);
  if (!order) return res.status(404).json({ error: 'no' });
  if (/"upsell":1/.test(order.raw_payload || '')) return res.json({ ok: true });
  if (!['new', 'no_answer', 'postponed'].includes(order.status)) return res.status(409).json({ error: 'الطلب تأكد، عيط لينا باش نزيدوه' });
  const u = B.upsellItem(found.lp, found.product);
  if (!u) return res.status(404).json({ error: 'no' });
  const pr = u.pair;
  const ni = q.run(`INSERT INTO order_items(order_id, product_id, variant_id, raw_sku, raw_title, qty, unit_price, wholesale_price, factory_price, service_fee) VALUES (?,?,?,?,?,?,?,?,?,0)`,
    order.id, pr.id, u.variant_id, pr.code, pr.name, 1, u.unit_price, pr.wholesale_price, pr.factory_price);
  let raw = {}; try { raw = JSON.parse(order.raw_payload || '{}'); } catch {}
  raw.upsell = 1;
  q.run("UPDATE orders SET total_price = total_price + ?, raw_payload = ?, updated_at = datetime('now') WHERE id = ?", u.unit_price, JSON.stringify(raw), order.id);
  L.event(order.id, order.status, `تزاد للطلب: ${pr.name} (${u.unit_price} د) من صفحة الشكر`);
  if (order.sheet_sent) B.pushSheet(order.id, Number(ni.lastInsertRowid)).catch(() => {});
  res.json({ ok: true, total: order.total_price + u.unit_price });
}
function handleThanks(found, req, res, base) {
  const ref = String(req.params.ref);
  if (req.query.k !== thanksSig(ref)) return res.redirect(base);
  const order = q.get('SELECT * FROM orders WHERE ref = ? AND lp_id = ?', ref, found.lp.id);
  if (!order) return res.redirect(base);
  if (found.lp.style === 'beauty') {
    const up = q.get('SELECT COUNT(*) c FROM order_items WHERE order_id = ?', order.id).c;
    return sendPage(res, B.lpPage({ lp: found.lp, product: found.product, pixels: q.all('SELECT * FROM pixels WHERE marketer_id = ? AND active = 1', found.lp.marketer_id), base,
      thanks: { ref: order.ref, name: order.customer_name, phone: order.phone, total: order.total_price, upsell: `${base}/upsell/${order.ref}?k=${thanksSig(order.ref)}`, upDone: !!order.raw_payload && /"upsell":1/.test(order.raw_payload), items: up } }));
  }
  sendPage(res, LP.renderThanks({ lp: found.lp, product: found.product, order, pixels: q.all('SELECT * FROM pixels WHERE marketer_id = ? AND active = 1', found.lp.marketer_id), backPath: base }));
}
function handleView(found, req, res, base) {
  const { lp, product } = found;
  if (lp.status !== 'published') return res.status(404).send('<!doctype html><meta charset="utf-8"><p style="font-family:sans-serif;text-align:center;margin-top:20vh">هذه الصفحة غير متاحة حالياً</p>');
  q.run('UPDATE landing_pages SET views = views + 1 WHERE id = ?', lp.id);
  if (lp.style === 'beauty') return sendPage(res, B.lpPage({ lp, product, pixels: q.all('SELECT * FROM pixels WHERE marketer_id = ? AND active = 1', lp.marketer_id), base }));
  sendPage(res, LP.renderLp({ ...pageData(lp, product, req), actionPath: `${base}/order` }));
}

// ───────── دومين المسوّق أو الدومين الفرعي ─────────
// يُفحص قبل كل شيء: إذا كان الاسم في جدول الدومينات ومؤكداً، نعرض صفحات ذلك المسوّق فقط
r.use((req, res, next) => {
  const host = String(req.hostname || '').toLowerCase();
  if (!host || host === 'localhost') return next();
  const d = q.get('SELECT * FROM domains WHERE host = ? AND verified = 1', host);
  if (!d) return next();
  if (req.path.startsWith('/media/') || req.path.startsWith('/static/') || req.path === '/healthz') return next();
  const parts = req.path.split('/').filter(Boolean);
  let found;
  if (!parts.length) {
    found = loadLp("marketer_id = ? AND status = 'published' AND (domain_id = ? OR domain_id IS NULL) ORDER BY (domain_id = ?) DESC, updated_at DESC LIMIT 1", d.marketer_id, d.id, d.id);
    if (!found) return res.status(404).send('<!doctype html><meta charset="utf-8"><p style="font-family:sans-serif;text-align:center;margin-top:20vh">لا توجد صفحة منشورة بعد</p>');
    return res.redirect(302, '/' + found.lp.slug);
  }
  found = loadLp('slug = ? AND marketer_id = ?', parts[0], d.marketer_id);
  if (!found) return res.status(404).send('<!doctype html><meta charset="utf-8"><p style="font-family:sans-serif;text-align:center;margin-top:20vh">الصفحة غير موجودة</p>');
  const base = '/' + found.lp.slug;
  if (parts.length === 1 && req.method === 'GET') return handleView(found, req, res, base);
  if (parts[1] === 'order' && req.method === 'POST') return form(req, res, () => handleOrder(found, req, res, base));
  if (parts[1] === 'lead' && req.method === 'POST') return form(req, res, () => handleLead(found, req, res));
  if (parts[1] === 'upsell' && parts[2] && req.method === 'POST' && found.lp.style === 'beauty') { req.params = { ref: parts[2] }; return handleBeautyUpsell(found, req, res); }
  if (parts[1] === 'thanks' && parts[2] && req.method === 'GET') { req.params = { ref: parts[2] }; return handleThanks(found, req, res, base); }
  res.status(404).end();
});

// ───────── على دومين المنصة: /p/:slug ─────────
r.get('/p/:slug', (req, res) => {
  const found = loadLp('slug = ?', req.params.slug);
  if (!found) return res.status(404).send('<!doctype html><meta charset="utf-8"><p style="font-family:sans-serif;text-align:center;margin-top:20vh">الصفحة غير موجودة</p>');
  handleView(found, req, res, `/p/${found.lp.slug}`);
});
r.post('/p/:slug/lead', form, (req, res) => {
  const found = loadLp('slug = ?', req.params.slug);
  if (!found) return res.status(404).end();
  handleLead(found, req, res);
});
r.post('/p/:slug/order', form, (req, res) => {
  const found = loadLp('slug = ?', req.params.slug);
  if (!found) return res.status(404).end();
  handleOrder(found, req, res, `/p/${found.lp.slug}`);
});
r.post('/p/:slug/upsell/:ref', (req, res) => {
  const found = loadLp("slug = ? AND style = 'beauty'", req.params.slug);
  if (!found) return res.status(404).end();
  handleBeautyUpsell(found, req, res);
});
r.get('/p/:slug/thanks/:ref', (req, res) => {
  const found = loadLp('slug = ?', req.params.slug);
  if (!found) return res.status(404).end();
  handleThanks(found, req, res, `/p/${found.lp.slug}`);
});

module.exports = { router: r, pageData, loadLp, resolveMedia };
