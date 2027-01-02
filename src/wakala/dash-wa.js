'use strict';
// وكيل واتساب ديال الكليان (دابا LYNE MEDICAL):
//  - كيجاوب الناس اللي كيكتبو للرقم ديال الكليان على WhatsApp Business، كيفهم المشروع ديالهم (سؤال بسؤال)،
//    كيقترح مواعيد خاوية وكيحجز، وكيسجل الطلب فـ «العملاء المحتملون» بالمرحلة ديالو.
//  - كل نهار كيوجد تقرير (الزيارات ديال السيت، الطلبات، اللي تأكدو فالواتساب، المواعيد، شكون يعيط ليه)
//    وكيصيفطو للرقم الشخصي ديال الكليان.
// الإرسال الحقيقي كيبدا غير ملي يتزاد WAKALA_WA_TOKEN فـ Render ويتحط رقم الهاتف (phone_number_id) فالإعدادات.
// قبل الربط: كلشي كيتحضّر وكيبان فالداشبورد، وما كيتصيفط والو. الوضع الموجَّه (بلا Claude) مجاني.
const express = require('express');
const crypto = require('node:crypto');
const { db, q, audit } = require('../db');
const { h } = require('../ui');
const C = require('./dash-core');

db.exec(`CREATE TABLE IF NOT EXISTS wakala_wa_cfg (
  project_id INTEGER PRIMARY KEY, phone_id TEXT, display TEXT, owner_phone TEXT, owner_name TEXT,
  report_on INTEGER NOT NULL DEFAULT 1, report_hour INTEGER NOT NULL DEFAULT 19, report_tpl TEXT,
  agent_on INTEGER NOT NULL DEFAULT 1, slots TEXT, updated_at TEXT
);
CREATE TABLE IF NOT EXISTS wakala_wa_conv (
  id INTEGER PRIMARY KEY AUTOINCREMENT, project_id INTEGER NOT NULL, phone TEXT NOT NULL, name TEXT,
  order_id INTEGER, mode TEXT NOT NULL DEFAULT 'bot', step TEXT NOT NULL DEFAULT 'start', data TEXT NOT NULL DEFAULT '{}',
  lang TEXT NOT NULL DEFAULT 'fr', sim INTEGER NOT NULL DEFAULT 0, unread INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')), last_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS wakala_wa_conv_p ON wakala_wa_conv(project_id, last_at);
CREATE TABLE IF NOT EXISTS wakala_wa_msgs (
  id INTEGER PRIMARY KEY AUTOINCREMENT, conv_id INTEGER NOT NULL REFERENCES wakala_wa_conv(id) ON DELETE CASCADE,
  dir TEXT NOT NULL, body TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'sent', by TEXT NOT NULL DEFAULT 'bot', ext TEXT,
  at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS wakala_wa_msgs_c ON wakala_wa_msgs(conv_id, id);
CREATE TABLE IF NOT EXISTS wakala_rdv (
  id INTEGER PRIMARY KEY AUTOINCREMENT, project_id INTEGER NOT NULL, conv_id INTEGER, order_id INTEGER,
  name TEXT, phone TEXT, at TEXT NOT NULL, mode TEXT NOT NULL DEFAULT 'showroom', status TEXT NOT NULL DEFAULT 'booked',
  note TEXT, source TEXT NOT NULL DEFAULT 'whatsapp', sim INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS wakala_rdv_p ON wakala_rdv(project_id, at);
CREATE TABLE IF NOT EXISTS wakala_wa_reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT, project_id INTEGER NOT NULL, day TEXT NOT NULL, body TEXT NOT NULL,
  status TEXT NOT NULL, error TEXT, at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE UNIQUE INDEX IF NOT EXISTS wakala_wa_reports_d ON wakala_wa_reports(project_id, day);
CREATE TABLE IF NOT EXISTS wakala_visits (
  store_id INTEGER NOT NULL, day TEXT NOT NULL, views INTEGER NOT NULL DEFAULT 0, uniq INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (store_id, day)
);`);

const env = k => (process.env[k] || '').trim();
const GV = 'v21.0';
// الوقت ديال المغرب (UTC+1)
const local = (d = new Date()) => new Date(d.getTime() + 3600e3);
const dayL = (d = new Date()) => local(d).toISOString().slice(0, 10);
const hourL = () => local().getUTCHours();
const clip = C.clip;
const isDemo = c => !!(c && c.d && c.d.demo);

// ═════════ الزيارات ديال السيت (عداد خفيف، بلا كوكيز) ═════════
const seen = { day: '', set: new Set() };
function visit(store, req) {
  try {
    if (/bot|crawl|spider|preview|facebookexternalhit|whatsapp/i.test(req.get('user-agent') || '')) return;
    const day = dayL();
    if (seen.day !== day) { seen.day = day; seen.set.clear(); }
    const ip = String(req.headers['x-forwarded-for'] || req.ip || '').split(',')[0].trim();
    const k = crypto.createHash('sha1').update(store.id + '|' + ip + '|' + (req.get('user-agent') || '')).digest('hex').slice(0, 16);
    const fresh = !seen.set.has(k); if (fresh) seen.set.add(k);
    q.run('INSERT INTO wakala_visits(store_id, day, views, uniq) VALUES (?,?,1,?) ON CONFLICT(store_id, day) DO UPDATE SET views = views + 1, uniq = uniq + ?', store.id, day, fresh ? 1 : 0, fresh ? 1 : 0);
  } catch {}
}

// ═════════ الإعدادات ═════════
const DEF_SLOTS = { days: [1, 2, 3, 4, 5, 6], hours: ['10:00', '11:30', '15:00', '16:30'], modes: ['showroom', 'visio'] };
function cfgOf(pid) {
  const r = q.get('SELECT * FROM wakala_wa_cfg WHERE project_id = ?', pid) || { project_id: pid, report_on: 1, report_hour: 19, agent_on: 1 };
  r.slotsO = Object.assign({}, DEF_SLOTS, C.json(r.slots, {}) || {});
  return r;
}
const connected = cfg => !!(env('WAKALA_WA_TOKEN') && cfg && cfg.phone_id);
const waNum = p => { let d = String(p || '').replace(/\D/g, ''); if (d.startsWith('00')) d = d.slice(2); if (d.startsWith('0')) d = '212' + d.slice(1); return d; };

async function sendText(cfg, to, body) {
  if (!connected(cfg)) return { status: 'not_connected' };
  try {
    const r = await fetch(`https://graph.facebook.com/${GV}/${encodeURIComponent(cfg.phone_id)}/messages`, {
      method: 'POST', headers: { Authorization: 'Bearer ' + env('WAKALA_WA_TOKEN'), 'Content-Type': 'application/json' },
      body: JSON.stringify({ messaging_product: 'whatsapp', to: waNum(to), type: 'text', text: { preview_url: false, body: String(body).slice(0, 4000) } }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return { status: 'failed', error: (j.error && j.error.message) || 'HTTP ' + r.status };
    return { status: 'sent', ext: j.messages && j.messages[0] && j.messages[0].id };
  } catch (e) { return { status: 'failed', error: e.message }; }
}
// التقرير كيمشي للرقم الشخصي: برا نافذة 24 ساعة خاصو قالب (template) مقبول عند Meta
async function sendReport(cfg, to, body) {
  if (!connected(cfg)) return { status: 'not_connected' };
  if (!cfg.report_tpl) return sendText(cfg, to, body);
  try {
    const flat = String(body).replace(/\s*\n+\s*/g, ' · ').slice(0, 1000);
    const r = await fetch(`https://graph.facebook.com/${GV}/${encodeURIComponent(cfg.phone_id)}/messages`, {
      method: 'POST', headers: { Authorization: 'Bearer ' + env('WAKALA_WA_TOKEN'), 'Content-Type': 'application/json' },
      body: JSON.stringify({ messaging_product: 'whatsapp', to: waNum(to), type: 'template', template: { name: cfg.report_tpl, language: { code: 'fr' }, components: [{ type: 'body', parameters: [{ type: 'text', text: flat }] }] } }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return { status: 'failed', error: (j.error && j.error.message) || 'HTTP ' + r.status };
    return { status: 'sent' };
  } catch (e) { return { status: 'failed', error: e.message }; }
}

// ═════════ المواعيد الخاوية ═════════
const JF = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const MF = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const JA = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const MA = ['يناير', 'فبراير', 'مارس', 'أبريل', 'ماي', 'يونيو', 'يوليوز', 'غشت', 'شتنبر', 'أكتوبر', 'نونبر', 'دجنبر'];
function fmtAt(at, L) {
  const d = new Date(String(at).replace(' ', 'T') + ':00Z'), t = String(at).slice(11, 16);
  return L === 'ar' ? `${JA[d.getUTCDay()]} ${d.getUTCDate()} ${MA[d.getUTCMonth()]} على الساعة ${t}` : `${JF[d.getUTCDay()]} ${d.getUTCDate()} ${MF[d.getUTCMonth()]} à ${t.replace(':', 'h')}`;
}
function freeSlots(pid, n = 3) {
  const cfg = cfgOf(pid), S = cfg.slotsO, out = [];
  const taken = new Set(q.all("SELECT at FROM wakala_rdv WHERE project_id = ? AND status IN ('booked','confirmed') AND at >= ?", pid, dayL()).map(r => r.at));
  const base = local();
  for (let i = 1; i < 21 && out.length < n; i++) {
    const d = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate() + i));
    if (!S.days.includes(d.getUTCDay())) continue;
    // موعد واحد فكل نهار، وساعة مختلفة من نهار لنهار باش يكون الاختيار متنوع
    for (let k = 0; k < S.hours.length; k++) {
      const hh = S.hours[(i + k) % S.hours.length], at = d.toISOString().slice(0, 10) + ' ' + hh;
      if (!taken.has(at)) { out.push(at); break; }
    }
  }
  return out;
}

const untitle = n => String(n || '').trim().replace(/^(dr\.?|docteur|pr\.?|د\.?|الدكتور|الدكتورة)\s+/i, '').trim();
// ═════════ الوكيل الموجَّه (مجاني، بلا Claude) ═════════
const T = {
  fr: {
    hi: n => `Bonjour${n ? ' ' + n : ''}, ici l'assistant de LYNE MEDICAL. Je vous aide à préparer votre projet de cabinet dentaire, et je peux vous réserver un rendez-vous avec un expert.`,
    q_who: 'Vous êtes :\n1. Jeune dentiste\n2. Dentiste déjà installé\n3. Investisseur ou clinique',
    q_what: 'Quel est votre projet ?\n1. Ouvrir un cabinet\n2. Rénover ou rééquiper\n3. Financer du matériel',
    q_city: 'Dans quelle ville, et combien de fauteuils prévoyez-vous ?',
    q_when: 'Pour quand souhaitez-vous démarrer ?\n1. Moins de 3 mois\n2. 3 à 6 mois\n3. Plus de 6 mois',
    offer: s => `Merci. Un expert LYNE peut vous présenter une étude gratuite de votre projet (budget, plan, financement).\nProchains créneaux disponibles :\n${s.map((x, i) => `${i + 1}. ${fmtAt(x, 'fr')}`).join('\n')}\nRépondez par 1, 2 ou 3.`,
    q_mode: 'Vous préférez :\n1. Au showroom à Casablanca\n2. En visio',
    done: (at, m) => `C'est confirmé : rendez-vous ${fmtAt(at, 'fr')}, ${m === 'visio' ? 'en visio (notre équipe vous envoie le lien ici)' : 'au showroom LYNE MEDICAL à Casablanca'}. À bientôt !`,
    q_name: 'Pour votre fiche, quel est votre nom complet ?',
    price: 'À titre indicatif, un cabinet généraliste avec 1 fauteuil en gamme standard revient entre 198 000 et 253 000 DH. L\'étude gratuite vous donne le budget exact de votre projet.',
    fin: 'Oui, nous montons votre dossier de financement bancaire (par exemple programme Intelaka) et nous vous accompagnons jusqu\'à l\'accord. L\'expert vous explique les options pendant le rendez-vous.',
    human: 'Bien noté, un conseiller LYNE vous répond personnellement ici très vite.',
    after: 'Votre rendez-vous est bien noté. Si vous avez une question, écrivez-la ici, un conseiller vous répond.',
    again: 'Je n\'ai pas bien compris. Répondez simplement par le numéro de votre choix.',
    slot_bad: 'Répondez par 1, 2 ou 3 pour choisir votre créneau.',
    noslot: 'Un conseiller vous propose un créneau ici même très vite.',
  },
  ar: {
    hi: n => `مرحبًا${n ? ' ' + n : ''}، معك مساعد LYNE MEDICAL. أساعدك في تحضير مشروع عيادة الأسنان، ويمكنني حجز موعد لك مع خبير.`,
    q_who: 'هل أنت:\n1. طبيب أسنان شاب\n2. طبيب أسنان لديه عيادة\n3. مستثمر أو مصحة',
    q_what: 'ما مشروعك؟\n1. فتح عيادة\n2. تجديد أو تجهيز\n3. تمويل المعدات',
    q_city: 'في أي مدينة، وكم كرسيًا تخطط له؟',
    q_when: 'متى تريد البدء؟\n1. أقل من 3 أشهر\n2. من 3 إلى 6 أشهر\n3. أكثر من 6 أشهر',
    offer: s => `شكرًا. يمكن لخبير من LYNE أن يقدم لك دراسة مجانية لمشروعك (الميزانية، التصميم، التمويل).\nالمواعيد المتاحة:\n${s.map((x, i) => `${i + 1}. ${fmtAt(x, 'ar')}`).join('\n')}\nأجب بـ 1 أو 2 أو 3.`,
    q_mode: 'تفضّل:\n1. في المعرض بالدار البيضاء\n2. عن بعد (فيديو)',
    done: (at, m) => `تم التأكيد: موعدك ${fmtAt(at, 'ar')}، ${m === 'visio' ? 'عن بعد (يرسل لك فريقنا الرابط هنا)' : 'في معرض LYNE MEDICAL بالدار البيضاء'}. إلى اللقاء!`,
    q_name: 'ما اسمك الكامل لنسجّله في ملفك؟',
    price: 'كتقدير أولي، عيادة عامة بكرسي واحد من الفئة العادية تكلف بين 198 000 و253 000 درهم. الدراسة المجانية تعطيك الميزانية الدقيقة لمشروعك.',
    fin: 'نعم، نحضّر ملف التمويل البنكي (مثل برنامج انطلاقة) ونرافقك حتى الموافقة. يشرح لك الخبير الخيارات خلال الموعد.',
    human: 'تم، سيجيبك أحد مستشاري LYNE شخصيًا هنا في أقرب وقت.',
    after: 'موعدك مسجّل. إذا كان لديك سؤال فاكتبه هنا وسيجيبك أحد المستشارين.',
    again: 'لم أفهم جيدًا. أجب فقط برقم اختيارك.',
    slot_bad: 'أجب بـ 1 أو 2 أو 3 لاختيار الموعد.',
    noslot: 'سيقترح عليك أحد المستشارين موعدًا هنا قريبًا.',
  },
};
const WHO = { fr: ['Jeune dentiste', 'Dentiste installé', 'Investisseur / clinique'], ar: ['طبيب أسنان شاب', 'طبيب أسنان لديه عيادة', 'مستثمر أو مصحة'] };
const WHAT = { fr: ['Ouvrir un cabinet', 'Rénover / équiper', 'Financer du matériel'], ar: ['فتح عيادة', 'تجديد أو تجهيز', 'تمويل المعدات'] };
const WHEN = { fr: ['Moins de 3 mois', '3 à 6 mois', 'Plus de 6 mois'], ar: ['أقل من 3 أشهر', 'من 3 إلى 6 أشهر', 'أكثر من 6 أشهر'] };
const arabic = s => /[\u0600-\u06FF]/.test(s);
const pick = (txt, words) => {
  const m = /^\s*([1-3])\b/.exec(txt); if (m) return Number(m[1]) - 1;
  const s = txt.toLowerCase();
  for (let i = 0; i < words.length; i++) if (words[i].some(w => s.includes(w))) return i;
  return -1;
};
const K_WHO = [['jeune', 'débutant', 'diplôm', 'شاب', 'تخرج', 'جديد'], ['install', 'déjà', 'mon cabinet', 'عندي عيادة', 'لدي عيادة'], ['invest', 'clinique', 'مستثمر', 'مصحة', 'كلينيك']];
const K_WHAT = [['ouvr', 'créer', 'nouveau cabinet', 'فتح', 'نحل', 'افتح'], ['rénov', 'équip', 'changer', 'تجديد', 'تجهيز'], ['financ', 'crédit', 'matériel', 'تمويل', 'قرض']];
const K_WHEN = [['moins', 'vite', 'urgent', '1 mois', '2 mois', 'أقل', 'قريب'], ['3 à 6', '4 mois', '5 mois', '6 mois', 'من 3'], ['plus', '2027', '2028', 'an', 'أكثر', 'عام']];
const isPrice = s => /\b(prix|combien|co[uû]t|tarif|budget)\b|ثمن|بشحال|تكلفة|كم يكلف|الثمن/i.test(s);
const isFin = s => /financ|crédit|credit|intelaka|banque|تمويل|قرض|انطلاقة|بنك/i.test(s);
const isHuman = s => /humain|conseiller|quelqu'un|appel|appelez|rappel|شخص|مستشار|عيطو|اتصلو|اتصلوا/i.test(s);

function addMsg(conv, dir, body, by, status = 'sent', ext = null) {
  q.run('INSERT INTO wakala_wa_msgs(conv_id, dir, body, status, by, ext) VALUES (?,?,?,?,?,?)', conv.id, dir, clip(body, 4000), status, by, ext);
  q.run("UPDATE wakala_wa_conv SET last_at = datetime('now'), unread = unread + ? WHERE id = ?", dir === 'in' ? 1 : 0, conv.id);
}
function convFor(pid, phone, name, sim) {
  let c = q.get('SELECT * FROM wakala_wa_conv WHERE project_id = ? AND phone = ? AND sim = ?', pid, phone, sim ? 1 : 0);
  if (!c) {
    const r = q.run('INSERT INTO wakala_wa_conv(project_id, phone, name, sim) VALUES (?,?,?,?)', pid, phone, clip(name, 80) || null, sim ? 1 : 0);
    c = q.get('SELECT * FROM wakala_wa_conv WHERE id = ?', Number(r.lastInsertRowid));
  } else if (name && !c.name) { q.run('UPDATE wakala_wa_conv SET name = ? WHERE id = ?', clip(name, 80), c.id); c.name = clip(name, 80); }
  return c;
}
// الطلب فـ «العملاء المحتملون» (نفس الجدول ديال طلبات السيت، المصدر: واتساب)
function syncLead(ctx, conv, data, stage) {
  if (!ctx.st) return null;
  const L = conv.lang, parts = [data.who && `الملف: ${data.who}`, data.what && `المشروع: ${data.what}`, data.when && `الموعد: ${data.when}`, 'المصدر: واتساب', data.city && `المدينة والكراسي: ${data.city}`].filter(Boolean);
  let oid = conv.order_id;
  if (!oid) {
    const token = crypto.randomBytes(12).toString('hex');
    const r = q.run('INSERT INTO wakala_orders(store_id, kind, token, items, subtotal, delivery, total, name, phone, city, address, country, note, lang) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
      ctx.st.id, 'lead', token, JSON.stringify([{ pid: 'lead', size: data.when || '', si: 0, qty: 1, price: 0, name: data.what || 'WhatsApp' }]), 0, 0, 0, clip(data.name || conv.name || 'WhatsApp', 80), clip(conv.phone, 20), clip((data.city || '').split(/[,،]/)[0], 60), '', '', parts.join(' · '), L);
    oid = Number(r.lastInsertRowid);
    q.run('UPDATE wakala_wa_conv SET order_id = ? WHERE id = ?', oid, conv.id); conv.order_id = oid;
    q.run('INSERT OR IGNORE INTO wakala_crm_leads(order_id, project_id) VALUES (?,?)', oid, ctx.p.id);
  } else q.run('UPDATE wakala_orders SET note = ?, name = ? WHERE id = ?', parts.join(' · '), clip(data.name || conv.name || 'WhatsApp', 80), oid);
  if (stage) {
    const cur = q.get('SELECT stage FROM wakala_crm_leads WHERE order_id = ?', oid);
    const rank = ['new', 'contacted', 'meeting', 'quote', 'signed'];
    if (!cur || rank.indexOf(stage) > rank.indexOf(cur.stage)) {
      q.run("UPDATE wakala_crm_leads SET stage = ?, updated_at = datetime('now') WHERE order_id = ?", stage, oid);
      q.run('INSERT INTO wakala_crm_events(project_id, order_id, kind, text) VALUES (?,?,?,?)', ctx.p.id, oid, 'stage', stage === 'contacted' ? 'تأكّد الطلب عبر واتساب (الوكيل)' : 'حجز موعدًا عبر واتساب (الوكيل)');
    }
  }
  return oid;
}

// كيرجع لائحة ديال الأجوبة (نصوص) وكيبدّل الحالة ديال المحادثة
function brain(ctx, conv, text) {
  const data = C.json(conv.data, {}) || {};
  if (conv.step === 'start') conv.lang = arabic(text) ? 'ar' : 'fr';
  const L = conv.lang === 'ar' ? 'ar' : 'fr', t = T[L], out = [];
  const set = (step) => { conv.step = step; };
  if (conv.mode === 'human') return [];
  if (isHuman(text) && conv.step !== 'start') { conv.mode = 'human'; data.human = 1; out.push(t.human); conv.data = JSON.stringify(data); return out; }
  const extra = [];
  if (isPrice(text) && conv.step !== 'start') extra.push(t.price);
  if (isFin(text) && conv.step !== 'start') extra.push(t.fin);
  switch (conv.step) {
    case 'start': out.push(t.hi(conv.name ? untitle(conv.name).split(' ')[0] : ''));
      if (isPrice(text)) out.push(t.price); if (isFin(text)) out.push(t.fin);
      out.push(t.q_who); set('who'); break;
    case 'who': { const i = pick(text, K_WHO); if (i < 0) { out.push(...extra, extra.length ? t.q_who : t.again + '\n' + t.q_who); break; } data.who = WHO[L][i]; out.push(...extra, t.q_what); set('what'); break; }
    case 'what': { const i = pick(text, K_WHAT); if (i < 0) { out.push(...extra, extra.length ? t.q_what : t.again + '\n' + t.q_what); break; } data.what = WHAT[L][i]; out.push(...extra, t.q_city); set('city'); break; }
    case 'city': data.city = clip(text, 80); out.push(...extra, t.q_when); set('when'); break;
    case 'when': { const i = pick(text, K_WHEN); if (i < 0) { out.push(...extra, extra.length ? t.q_when : t.again + '\n' + t.q_when); break; } data.when = WHEN[L][i];
      syncLead(ctx, conv, data, 'contacted');
      const s = freeSlots(ctx.p.id); data.slots = s;
      if (!s.length) { out.push(t.noslot); conv.mode = 'human'; set('done'); break; }
      out.push(...extra, t.offer(s)); set('slot'); break; }
    case 'slot': { const m = /^\s*([1-3])\b/.exec(text); const s = data.slots || [];
      if (!m || !s[Number(m[1]) - 1]) { out.push(...extra, t.slot_bad); break; }
      data.at = s[Number(m[1]) - 1]; out.push(t.q_mode); set('mode'); break; }
    case 'mode': { const i = pick(text, [['showroom', 'casa', 'sur place', 'معرض', 'حضوري', 'البيضاء'], ['visio', 'vidéo', 'video', 'zoom', 'meet', 'فيديو', 'بعد']]);
      if (i < 0) { out.push(t.again + '\n' + t.q_mode); break; }
      data.mode = i === 1 ? 'visio' : 'showroom';
      // نتأكدو بلي الموعد مازال خاوي
      if (q.get("SELECT 1 FROM wakala_rdv WHERE project_id = ? AND at = ? AND status IN ('booked','confirmed')", ctx.p.id, data.at)) {
        const s = freeSlots(ctx.p.id); data.slots = s; out.push(t.offer(s)); set('slot'); break;
      }
      const oid = syncLead(ctx, conv, data, 'meeting');
      q.run('INSERT INTO wakala_rdv(project_id, conv_id, order_id, name, phone, at, mode, note, sim) VALUES (?,?,?,?,?,?,?,?,?)', ctx.p.id, conv.id, oid, clip(data.name || conv.name, 80), conv.phone, data.at, data.mode, [data.who, data.what, data.city, data.when].filter(Boolean).join(' · '), conv.sim);
      if (oid) q.run('UPDATE wakala_crm_leads SET next_at = ?, next_note = ? WHERE order_id = ?', data.at.slice(0, 10), (data.mode === 'visio' ? 'موعد عن بعد ' : 'موعد في المعرض ') + data.at.slice(11), oid);
      out.push(t.done(data.at, data.mode));
      if (!conv.name && !data.name) { out.push(t.q_name); set('name'); } else set('done');
      break; }
    case 'name': data.name = clip(text, 80); q.run('UPDATE wakala_wa_conv SET name = ? WHERE id = ?', data.name, conv.id); conv.name = data.name;
      syncLead(ctx, conv, data, null); q.run('UPDATE wakala_rdv SET name = ? WHERE conv_id = ?', data.name, conv.id);
      { const nm = untitle(data.name) || data.name; out.push(L === 'ar' ? `شكرًا ${nm}، تم تسجيل ملفك.` : `Merci ${nm}, votre fiche est enregistrée.`); } set('done'); break;
    default: if (extra.length) out.push(...extra); else { out.push(t.after); conv.mode = 'human'; }
  }
  conv.data = JSON.stringify(data);
  return out;
}

// رسالة جاية من الزبون (حقيقية ولا تجربة)
async function incoming(ctx, { phone, name, text, sim }) {
  const conv = convFor(ctx.p.id, String(phone).slice(0, 24), name, sim);
  addMsg(conv, 'in', text, 'client', 'received');
  const cfg = cfgOf(ctx.p.id);
  if (!cfg.agent_on && !sim) { q.run("UPDATE wakala_wa_conv SET mode = 'human' WHERE id = ?", conv.id); return { conv, replies: [] }; }
  const replies = brain(ctx, conv, clip(text, 1000));
  q.run('UPDATE wakala_wa_conv SET step = ?, data = ?, lang = ?, mode = ? WHERE id = ?', conv.step, conv.data, conv.lang, conv.mode, conv.id);
  for (const r of replies) {
    const s = sim ? { status: 'simulated' } : await sendText(cfg, conv.phone, r);
    addMsg(conv, 'out', r, 'bot', s.status, s.ext || null);
  }
  return { conv, replies };
}

// ═════════ التقرير اليومي ═════════
function reportFor(ctx, day = dayL(), withSim = false) {
  const pid = ctx.p.id, S = withSim ? '' : ' AND sim = 0';
  const v = ctx.st ? (q.get('SELECT views, uniq FROM wakala_visits WHERE store_id = ? AND day = ?', ctx.st.id, day) || { views: 0, uniq: 0 }) : { views: 0, uniq: 0 };
  // الوقت مسجل بـ UTC: النهار ديال المغرب من 23:00 ديال البارح حتى 23:00
  const from = new Date(Date.parse(day + 'T00:00:00Z') - 3600e3).toISOString().slice(0, 19).replace('T', ' ');
  const to = new Date(Date.parse(day + 'T00:00:00Z') + 23 * 3600e3).toISOString().slice(0, 19).replace('T', ' ');
  const leads = ctx.st ? q.all("SELECT o.id, o.name, o.phone, o.note FROM wakala_orders o WHERE o.store_id = ? AND o.kind = 'lead' AND o.created_at >= ? AND o.created_at < ?", ctx.st.id, from, to) : [];
  const convs = q.all(`SELECT * FROM wakala_wa_conv WHERE project_id = ?${S} AND last_at >= ? AND last_at < ?`, pid, from, to);
  const confirmed = q.all(`SELECT DISTINCT c.name, c.phone FROM wakala_wa_conv c JOIN wakala_crm_events e ON e.order_id = c.order_id WHERE c.project_id = ?${S.replace('sim', 'c.sim')} AND e.kind = 'stage' AND e.at >= ? AND e.at < ? ORDER BY c.last_at DESC`, pid, from, to);
  const rdv = q.all(`SELECT * FROM wakala_rdv WHERE project_id = ?${S} AND created_at >= ? AND created_at < ? ORDER BY at`, pid, from, to);
  const next = q.all(`SELECT * FROM wakala_rdv WHERE project_id = ?${S} AND status IN ('booked','confirmed') AND at >= ? ORDER BY at LIMIT 4`, pid, day + ' 00:00');
  const call = q.all(`SELECT o.name, o.phone, l.next_note FROM wakala_crm_leads l JOIN wakala_orders o ON o.id = l.order_id WHERE l.project_id = ? AND l.stage IN ('new','contacted') AND (l.next_at IS NULL OR l.next_at <= ?) ORDER BY o.id DESC LIMIT 5`, pid, day);
  const human = q.all(`SELECT name, phone FROM wakala_wa_conv WHERE project_id = ?${S} AND mode = 'human' AND unread > 0 ORDER BY last_at DESC LIMIT 3`, pid);
  const d = new Date(day + 'T12:00:00Z'), dd = `${JF[d.getUTCDay()]} ${d.getUTCDate()} ${MF[d.getUTCMonth()]}`;
  const nm = o => (!o.name || /^whatsapp$/i.test(o.name)) ? (o.phone || 'Sans nom') : o.name + (o.phone ? ` (${o.phone})` : '');
  const lines = [`Rapport LYNE MEDICAL · ${dd}`, '',
    `Site : ${v.uniq} visiteurs, ${v.views} pages vues`,
    `Nouvelles demandes : ${leads.length}`,
    `Conversations WhatsApp : ${convs.length}`,
    `Confirmés sur WhatsApp : ${confirmed.length}${confirmed.length ? ' · ' + confirmed.slice(0, 4).map(nm).join(', ') + (confirmed.length > 4 ? `, +${confirmed.length - 4} autre${confirmed.length > 5 ? 's' : ''}` : '') : ''}`,
    `Rendez-vous réservés aujourd'hui : ${rdv.length}`];
  if (next.length) lines.push('', 'Prochains rendez-vous :', ...next.map(r => `· ${fmtAt(r.at, 'fr')} · ${r.name || r.phone} · ${r.mode === 'visio' ? 'visio' : 'showroom'}`));
  if (call.length || human.length) lines.push('', 'À appeler :', ...human.map(x => `· ${nm(x)} · a demandé un conseiller`), ...call.filter(x => !human.some(y => y.phone === x.phone)).slice(0, 5 - human.length).map(x => `· ${nm(x)}${x.next_note ? ' · ' + x.next_note : ''}`));
  return { text: lines.join('\n'), n: { uniq: v.uniq, views: v.views, leads: leads.length, convs: convs.length, confirmed: confirmed.length, rdv: rdv.length } };
}
async function runReports() {
  const h_ = hourL(), day = dayL();
  for (const cfg of q.all('SELECT * FROM wakala_wa_cfg WHERE report_on = 1 AND owner_phone IS NOT NULL AND owner_phone != \'\'')) {
    if (h_ < (cfg.report_hour || 19)) continue;
    if (q.get('SELECT 1 FROM wakala_wa_reports WHERE project_id = ? AND day = ?', cfg.project_id, day)) continue;
    const ctx = C.ctxFor({ user: { role: 'admin' }, query: {} }, cfg.project_id); if (!ctx || isDemo(ctx)) continue;
    const r = reportFor(ctx, day);
    const s = await sendReport(cfgOf(cfg.project_id), cfg.owner_phone, r.text);
    q.run('INSERT OR IGNORE INTO wakala_wa_reports(project_id, day, body, status, error) VALUES (?,?,?,?,?)', cfg.project_id, day, r.text, s.status, s.error || null);
  }
}
setInterval(() => runReports().catch(e => console.error('wakala wa report', e.message)), 5 * 60e3).unref();

// ═════════ Webhook ديال Meta ═════════
function verifySig(raw, header) {
  const secret = env('WHATSAPP_APP_SECRET') || env('META_APP_SECRET');
  if (!secret) return false;
  const exp = 'sha256=' + crypto.createHmac('sha256', secret).update(raw).digest('hex');
  try { return !!header && crypto.timingSafeEqual(Buffer.from(exp), Buffer.from(String(header))); } catch { return false; }
}
async function webhook(body) {
  for (const e of (body.entry || [])) for (const ch of (e.changes || [])) {
    const v = ch.value || {}, pid_ = v.metadata && v.metadata.phone_number_id;
    if (!pid_) continue;
    const cfg = q.get('SELECT * FROM wakala_wa_cfg WHERE phone_id = ?', String(pid_)); if (!cfg) continue;
    const ctx = C.ctxFor({ user: { role: 'admin' }, query: {} }, cfg.project_id); if (!ctx) continue;
    const names = Object.fromEntries((v.contacts || []).map(x => [x.wa_id, x.profile && x.profile.name]));
    for (const m of (v.messages || [])) {
      const text = m.type === 'text' ? m.text && m.text.body : m.type === 'interactive' ? ((m.interactive.button_reply || m.interactive.list_reply || {}).title) : m.type === 'button' ? m.button && m.button.text : '';
      if (!text) continue;
      await incoming(ctx, { phone: '+' + m.from, name: names[m.from], text, sim: false });
    }
  }
}

// ═════════ الواجهات ═════════
const STEP_AR = { start: 'بداية', who: 'سؤال الملف', what: 'سؤال المشروع', city: 'المدينة', when: 'الموعد المفضّل', slot: 'اختيار الموعد', mode: 'حضوري أو عن بعد', name: 'الاسم', done: 'مكتمل' };
const RDV_ST = { booked: ['محجوز', 'warn'], confirmed: ['مؤكَّد', 'ok'], done: ['تم', 'ok'], cancelled: ['أُلغي', 'mute'], noshow: ['لم يحضر', 'bad'] };
const MSG_ST = { simulated: 'تجربة', not_connected: 'لم تُرسل: واتساب غير مربوط', failed: 'تعذّر الإرسال', sent: '', received: '' };
const ago = at => { const m = Math.floor((Date.now() - Date.parse(String(at).replace(' ', 'T') + 'Z')) / 60e3); return m < 1 ? 'الآن' : m < 60 ? `منذ ${m} د` : m < 1440 ? `منذ ${Math.floor(m / 60)} س` : `منذ ${Math.floor(m / 1440)} ي`; };
const timeL = at => local(new Date(String(at).replace(' ', 'T') + 'Z')).toISOString().slice(11, 16);
const bubble = m => `<div class="wab ${m.dir === 'in' ? 'in' : 'out'}"><p dir="auto">${h(m.body).replace(/\n/g, '<br>')}</p><small>${m.by === 'human' ? 'أنت · ' : m.dir === 'out' ? 'الوكيل · ' : ''}${timeL(m.at)}${MSG_ST[m.status] ? ' · ' + MSG_ST[m.status] : ''}</small></div>`;

function connCard(c, cfg) {
  const on = connected(cfg), demo = isDemo(c);
  return `<section class="card lx-conn"><div class="lx-conn-h"><span class="lx-wa-ic">${WA_IC}</span><div><h2>WhatsApp Business</h2>
  <p class="mute">${on || demo ? `الرقم المربوط: <b dir="ltr">${h(cfg.display || '')}</b>` : 'الوكيل جاهز ويمكنك تجربته الآن أسفل الصفحة. الإرسال الحقيقي يبدأ بعد ربط رقم WhatsApp Business، وسيُفعَّل قريبًا.'}</p></div>
  <span class="st ${on || demo ? 'ok' : 'mute'}">${on || demo ? 'مربوط' : 'غير مربوط'}</span></div></section>`;
}
const WA_IC = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8s-.4-.1-.6.1-.7.8-.8 1-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.8 11.9 11.9 0 0 0 4.6 4c1.7.7 2.4.8 3.2.7a2.8 2.8 0 0 0 1.8-1.3 2.3 2.3 0 0 0 .2-1.3c-.1-.1-.3-.2-.5-.3Z"/></svg>';

function waView(req, c) {
  const cfg = cfgOf(c.p.id), demo = isDemo(c), S = demo ? '' : ' AND sim = 0';
  const f = ['human', 'booked'].includes(req.query.f) ? req.query.f : 'all';
  const where = f === 'human' ? " AND mode = 'human'" : f === 'booked' ? ' AND EXISTS (SELECT 1 FROM wakala_rdv r WHERE r.conv_id = c.id)' : '';
  const convs = q.all(`SELECT c.*, (SELECT body FROM wakala_wa_msgs m WHERE m.conv_id = c.id ORDER BY id DESC LIMIT 1) last, (SELECT at FROM wakala_rdv r WHERE r.conv_id = c.id ORDER BY id DESC LIMIT 1) rdv FROM wakala_wa_conv c WHERE project_id = ?${S.replace('sim', 'c.sim')}${where} ORDER BY mode = 'human' AND unread > 0 DESC, last_at DESC LIMIT 60`, c.p.id);
  const tod = reportFor(c, dayL(), demo).n;
  const n = q.get(`SELECT COUNT(*) a, SUM(mode = 'human') hu FROM wakala_wa_conv WHERE project_id = ?${S}`, c.p.id);
  const chip = (k, l) => `<a class="lx-chip${f === k ? ' on' : ''}" href="/wakala/dashboard/whatsapp?p=${c.p.id}${k === 'all' ? '' : '&f=' + k}">${l}</a>`;
  return `
<section class="dhead reveal"><div><p class="kick">LYNE MEDICAL</p><h1>وكيل واتساب</h1><p class="mute">يجيب من يراسلك على واتساب في أي وقت، يفهم مشروعه سؤالًا بسؤال، يحجز له موعدًا خاليًا في مواعيدك، ويسجّله في «العملاء المحتملون». وكل مساء يصلك تقرير على رقمك الشخصي.</p></div></section>
${connCard(c, cfg)}
<section class="lx-kpis reveal">
  <div class="lx-kpi"><span>محادثات اليوم</span><b data-count="${tod.convs}">${tod.convs}</b><small>${n.a || 0} محادثة في المجموع</small></div>
  <div class="lx-kpi"><span>تأكّدوا عبر واتساب</span><b data-count="${tod.confirmed}">${tod.confirmed}</b><small>اليوم</small></div>
  <div class="lx-kpi"><span>مواعيد حجزها الوكيل</span><b data-count="${tod.rdv}">${tod.rdv}</b><small><a href="/wakala/dashboard/rdv?p=${c.p.id}">كل المواعيد</a></small></div>
  <div class="lx-kpi"><span>تحتاج ردّك</span><b data-count="${n.hu || 0}">${n.hu || 0}</b><small>طلبوا مستشارًا</small></div>
</section>
<div class="lx-grid2">
<section class="card reveal"><div class="lx-ch"><h2>المحادثات</h2><div class="lx-chips">${chip('all', 'الكل')}${chip('human', 'تحتاج ردّك')}${chip('booked', 'حجزوا موعدًا')}</div></div>
<ul class="lx-convs">${convs.map(x => `<li><a href="/wakala/dashboard/whatsapp/${x.id}?p=${c.p.id}"><span class="av">${h((untitle(x.name) || '؟').charAt(0).toUpperCase())}</span><span class="b"><b>${h(x.name || x.phone)}</b><small dir="auto">${h(clip(x.last || '', 90))}</small></span><span class="e"><small>${ago(x.last_at)}</small>${x.mode === 'human' ? '<i class="st warn">تحتاج ردّك</i>' : x.rdv ? '<i class="st ok">موعد</i>' : `<i class="st mute">${h(STEP_AR[x.step] || '')}</i>`}${x.sim && !demo ? '<i class="st mute">تجربة</i>' : ''}</span></a></li>`).join('') || '<li class="mute">لا توجد محادثات بعد. جرّب الوكيل من الهاتف المجاور.</li>'}</ul></section>
<aside class="card reveal lx-simw"><h2>جرّب الوكيل</h2><p class="mute">اكتب كما يكتب لك طبيب على واتساب. التجربة لا تُرسل أي رسالة${demo ? '' : ' ولا تُحسب في الإحصائيات'}.</p>
${phone('LYNE MEDICAL', `<div class="wa-msgs" data-wa-sim-msgs><p class="wa-day">اليوم</p></div><form class="wa-in" data-wa-sim><input name="t" autocomplete="off" placeholder="اكتب رسالة…" aria-label="رسالة"><button aria-label="إرسال">➤</button></form>`)}
<div class="row"><button type="button" class="btn ghost sm" data-wa-reset>محادثة جديدة</button></div></aside>
</div>
<section class="card reveal"><div class="lx-ch"><h2>التقرير اليومي على رقمك الشخصي</h2><a class="btn line sm" href="/wakala/dashboard/whatsapp/report?p=${c.p.id}">معاينة التقرير والإعدادات</a></div>
<p class="mute">${cfg.owner_phone ? `يصل كل يوم على الساعة ${cfg.report_hour || 19}:00 إلى <b dir="ltr">${h(cfg.owner_phone)}</b>.` : 'أضف رقمك الشخصي في الإعدادات ليصلك التقرير كل مساء.'}</p></section>`;
}
function phone(title, inner) {
  return `<div class="wa-phone"><div class="wa-bar"><span class="av">${LOGO_S}</span><span><b>${h(title)}</b><small>متصل</small></span></div>${inner}</div>`;
}
const LOGO_S = '<svg viewBox="0 0 64 48" aria-hidden="true"><path d="M6 4h7v34h15v6H6z"/><path d="M22 4h6l12 26L52 4h6v40h-6V16L42 38h-4L28 16v22h-6z"/></svg>';

function convView(req, c, x) {
  const msgs = q.all('SELECT * FROM wakala_wa_msgs WHERE conv_id = ? ORDER BY id', x.id);
  const data = C.json(x.data, {}) || {}, rdv = q.get('SELECT * FROM wakala_rdv WHERE conv_id = ? ORDER BY id DESC LIMIT 1', x.id);
  q.run('UPDATE wakala_wa_conv SET unread = 0 WHERE id = ?', x.id);
  const cfg = cfgOf(c.p.id), demo = isDemo(c), can = demo || (connected(cfg) && !x.sim);
  return `<p class="lx-back"><a href="/wakala/dashboard/whatsapp?p=${c.p.id}">→ وكيل واتساب</a></p>
<div class="lx-grid2 conv">
<section class="card reveal"><div class="lx-ch"><h2>${h(x.name || x.phone)}</h2><span class="st ${x.mode === 'human' ? 'warn' : 'ok'}">${x.mode === 'human' ? 'أنت من يجيب' : 'الوكيل يجيب'}</span></div>
<div class="wa-thread">${msgs.map(m => bubble(demo && m.status === 'simulated' ? Object.assign({}, m, { status: 'sent' }) : m)).join('')}</div>
<form class="wa-reply" data-wa-reply="${x.id}"${demo ? ' data-demo' : ''}><textarea name="t" rows="2" dir="auto" placeholder="${can ? 'اكتب ردّك، يُرسل باسمك من رقم LYNE' : 'الرد اليدوي يعمل بعد ربط واتساب'}" ${can ? '' : 'disabled'} aria-label="ردّك"></textarea><button class="btn" ${can ? '' : 'disabled'}>إرسال</button></form>
<div class="row"><button type="button" class="btn ghost sm" data-wa-mode="${x.id}" data-to="${x.mode === 'human' ? 'bot' : 'human'}">${x.mode === 'human' ? 'أعد المحادثة إلى الوكيل' : 'سأجيب بنفسي'}</button></div></section>
<aside class="card reveal"><h2>الملف</h2><dl class="lx-dl">
<div><dt>الهاتف</dt><dd dir="ltr">${h(x.phone)}</dd></div>
${data.who ? `<div><dt>الملف</dt><dd>${h(data.who)}</dd></div>` : ''}${data.what ? `<div><dt>المشروع</dt><dd>${h(data.what)}</dd></div>` : ''}
${data.city ? `<div><dt>المدينة والكراسي</dt><dd>${h(data.city)}</dd></div>` : ''}${data.when ? `<div><dt>موعد البدء</dt><dd>${h(data.when)}</dd></div>` : ''}
<div><dt>المرحلة</dt><dd>${h(STEP_AR[x.step] || x.step)}</dd></div></dl>
${rdv ? `<div class="lx-rdv1"><b>${h(fmtAt(rdv.at, 'ar'))}</b><small>${rdv.mode === 'visio' ? 'عن بعد' : 'في المعرض'} · ${h((RDV_ST[rdv.status] || [rdv.status])[0])}</small></div>` : ''}
<div class="row">${x.order_id ? `<a class="btn line sm" href="/wakala/dashboard/leads/${x.order_id}?p=${c.p.id}">ملف العميل</a>` : ''}<a class="btn ghost sm" href="tel:${h(x.phone)}">☎ اتصال</a></div></aside></div>`;
}

function rdvView(req, c) {
  const demo = isDemo(c), S = demo ? '' : ' AND sim = 0';
  const rows = q.all(`SELECT * FROM wakala_rdv WHERE project_id = ?${S} AND at >= ? ORDER BY at LIMIT 80`, c.p.id, dayL() + ' 00:00');
  const past = q.all(`SELECT * FROM wakala_rdv WHERE project_id = ?${S} AND at < ? ORDER BY at DESC LIMIT 20`, c.p.id, dayL() + ' 00:00');
  const byDay = {}; for (const r of rows) (byDay[r.at.slice(0, 10)] = byDay[r.at.slice(0, 10)] || []).push(r);
  const row = r => `<li class="lx-rdv" data-rdv="${r.id}"><span class="t">${h(r.at.slice(11, 16))}</span><span class="b"><b>${h(r.name || r.phone)}</b><small>${r.mode === 'visio' ? 'عن بعد' : 'في المعرض'}${r.note ? ' · ' + h(r.note) : ''}</small></span>
  <span class="e"><span class="st ${(RDV_ST[r.status] || ['', 'mute'])[1]}">${h((RDV_ST[r.status] || [r.status])[0])}</span>
  <select aria-label="حالة الموعد" data-rdv-st>${Object.entries(RDV_ST).map(([k, v]) => `<option value="${k}"${k === r.status ? ' selected' : ''}>${v[0]}</option>`).join('')}</select>
  ${r.conv_id ? `<a class="btn ghost sm" href="/wakala/dashboard/whatsapp/${r.conv_id}?p=${c.p.id}">المحادثة</a>` : ''}</span></li>`;
  const cfg = cfgOf(c.p.id);
  return `<section class="dhead reveal"><div><p class="kick">LYNE MEDICAL</p><h1>المواعيد</h1><p class="mute">المواعيد التي يحجزها وكيل واتساب تظهر هنا تلقائيًا. الأيام والساعات المتاحة للحجز: ${cfg.slotsO.hours.join('، ')}، من الإثنين إلى السبت.</p></div></section>
${Object.keys(byDay).length ? Object.entries(byDay).map(([d, list]) => `<section class="card reveal"><h2>${h(fmtAt(d + ' 00:00', 'ar').replace(/ على الساعة.*/, ''))}${d === dayL() ? ' · اليوم' : ''}</h2><ul class="lx-rdvs">${list.map(row).join('')}</ul></section>`).join('') : '<section class="card"><p class="mute">لا توجد مواعيد قادمة بعد.</p></section>'}
${past.length ? `<details class="card"><summary>مواعيد سابقة (${past.length})</summary><ul class="lx-rdvs">${past.map(row).join('')}</ul></details>` : ''}`;
}

function reportView(req, c) {
  const cfg = cfgOf(c.p.id), demo = isDemo(c), r = reportFor(c, dayL(), demo);
  const hist = q.all('SELECT * FROM wakala_wa_reports WHERE project_id = ? ORDER BY day DESC LIMIT 10', c.p.id);
  const RS = { sent: ['أُرسل', 'ok'], not_connected: ['لم يُرسل: واتساب غير مربوط', 'warn'], failed: ['تعذّر الإرسال', 'bad'], demo: ['عرض', 'mute'] };
  return `<p class="lx-back"><a href="/wakala/dashboard/whatsapp?p=${c.p.id}">→ وكيل واتساب</a></p>
<section class="dhead reveal"><div><p class="kick">LYNE MEDICAL</p><h1>التقرير اليومي</h1><p class="mute">يصل على رقمك الشخصي بالفرنسية كل يوم في الساعة التي تختارها: زيارات الموقع، الطلبات الجديدة، من تأكّد على واتساب، المواعيد المحجوزة، ومن يجب أن تتصل به.</p></div></section>
<div class="lx-grid2">
<section class="card reveal"><h2>تقرير اليوم كما سيصلك</h2>${phone('LYNE · Rapport', `<div class="wa-msgs"><p class="wa-day">اليوم</p><div class="wab in rep"><p dir="ltr">${h(r.text).replace(/\n/g, '<br>')}</p><small>${cfg.report_hour || 19}:00</small></div></div>`)}</section>
<form class="card reveal" data-wa-cfg><h2>الإعدادات</h2>
<label class="f"><span>رقمك الشخصي (يصله التقرير)</span><input name="owner_phone" dir="ltr" inputmode="tel" value="${h(cfg.owner_phone || '')}" placeholder="+212 6…"></label>
<label class="f"><span>ساعة التقرير</span><select name="report_hour">${[8, 12, 18, 19, 20, 21, 22].map(x => `<option value="${x}"${x === (cfg.report_hour || 19) ? ' selected' : ''}>${x}:00</option>`).join('')}</select></label>
<label class="f chk"><input type="checkbox" name="report_on"${cfg.report_on ? ' checked' : ''}> إرسال التقرير كل يوم</label>
<label class="f chk"><input type="checkbox" name="agent_on"${cfg.agent_on ? ' checked' : ''}> الوكيل يجيب تلقائيًا</label>
<label class="f"><span>ساعات الحجز (مفصولة بفاصلة)</span><input name="hours" dir="ltr" value="${h(cfg.slotsO.hours.join(', '))}"></label>
${c.admin ? `<fieldset class="lx-adm"><legend>للإدارة فقط</legend>
<label class="f"><span>phone_number_id (من Meta)</span><input name="phone_id" dir="ltr" value="${h(cfg.phone_id || '')}"></label>
<label class="f"><span>الرقم كما يظهر</span><input name="display" dir="ltr" value="${h(cfg.display || '')}" placeholder="+212 6…"></label>
<label class="f"><span>اسم قالب التقرير (template مقبول عند Meta)</span><input name="report_tpl" dir="ltr" value="${h(cfg.report_tpl || '')}"></label>
<p class="mute">المفتاح يوضع في Render باسم WAKALA_WA_TOKEN، ورابط الـ Webhook: <code dir="ltr">/webhooks/wakala-wa</code></p></fieldset>` : ''}
<button class="btn">حفظ</button>${c.admin && demo ? '<button type="button" class="btn ghost sm" data-demo-reset>إعادة بيانات العرض</button>' : ''}</form></div>
${hist.length ? `<section class="card"><h2>التقارير السابقة</h2><ul class="lx-reps">${hist.map(x => `<li><b>${h(x.day)}</b><span class="st ${(RS[x.status] || ['', 'mute'])[1]}">${h((RS[x.status] || [x.status])[0])}</span><details><summary>عرض</summary><p dir="ltr">${h(x.body).replace(/\n/g, '<br>')}</p></details></li>`).join('')}</ul></section>` : ''}`;
}

module.exports = function (r) {
  const page = (tab, title, fn) => (req, res) => {
    const c = C.ctxFor(req);
    if (!c) return res.redirect(req.user ? '/wakala/dashboard' : '/wakala/login');
    C.noStore(res);
    res.send(C.page(req, c, tab, title, fn(req, c)));
  };
  r.get('/wakala/dashboard/whatsapp', page('whatsapp', 'وكيل واتساب', waView));
  r.get('/wakala/dashboard/whatsapp/report', page('whatsapp', 'التقرير اليومي', reportView));
  r.get('/wakala/dashboard/whatsapp/:id', (req, res, next) => {
    const c = C.ctxFor(req); if (!c) return res.redirect(req.user ? '/wakala/dashboard' : '/wakala/login');
    const x = q.get('SELECT * FROM wakala_wa_conv WHERE id = ? AND project_id = ?', Number(req.params.id) || 0, c.p.id); if (!x) return next();
    C.noStore(res); res.send(C.page(req, c, 'whatsapp', x.name || x.phone, convView(req, c, x)));
  });
  r.get('/wakala/dashboard/rdv', page('rdv', 'المواعيد', rdvView));

  const need = (req, res) => { const c = C.ctxFor(req); if (!c || !c.st) { res.status(403).json({ ok: false, error: 'ليست لديك صلاحية الوصول' }); return null; } return c; };
  // تجربة الوكيل من الداشبورد (ما كتصيفط والو)
  r.post('/wakala/dash/api/wa/sim', express.json({ limit: '10kb' }), async (req, res) => {
    const c = need(req, res); if (!c) return;
    const b = req.body || {}, sid = /^[a-f0-9]{8}$/.test(b.sid || '') ? b.sid : crypto.randomBytes(4).toString('hex');
    const text = clip(b.t, 1000); if (!text) return res.status(400).json({ ok: false, error: 'اكتب رسالة' });
    const name = isDemo(c) ? clip(b.name, 60) : 'تجربة';
    const r_ = await incoming(c, { phone: 'sim-' + sid, name, text, sim: true });
    res.json({ ok: true, sid, replies: r_.replies });
  });
  r.post('/wakala/dash/api/wa/:id/mode', express.json({ limit: '5kb' }), (req, res) => {
    const c = need(req, res); if (!c) return;
    const to = req.body && req.body.to === 'bot' ? 'bot' : 'human';
    q.run('UPDATE wakala_wa_conv SET mode = ? WHERE id = ? AND project_id = ?', to, Number(req.params.id) || 0, c.p.id);
    res.json({ ok: true });
  });
  r.post('/wakala/dash/api/wa/:id/reply', express.json({ limit: '10kb' }), async (req, res) => {
    const c = need(req, res); if (!c) return;
    const x = q.get('SELECT * FROM wakala_wa_conv WHERE id = ? AND project_id = ?', Number(req.params.id) || 0, c.p.id);
    const text = clip(req.body && req.body.t, 4000);
    if (!x || !text) return res.status(400).json({ ok: false, error: 'اكتب ردّك' });
    if (isDemo(c)) { // نسخة العرض: كيتسجل الرد بلا ما يتصيفط والو
      addMsg(x, 'out', text, 'human', 'simulated');
      q.run("UPDATE wakala_wa_conv SET mode = 'human', unread = 0 WHERE id = ?", x.id);
      return res.json({ ok: true, demo: true });
    }
    if (x.sim) return res.status(400).json({ ok: false, error: 'هذه محادثة تجربة' });
    const s = await sendText(cfgOf(c.p.id), x.phone, text);
    if (s.status !== 'sent') return res.status(400).json({ ok: false, error: s.status === 'not_connected' ? 'واتساب غير مربوط بعد' : 'تعذّر الإرسال: ' + (s.error || '') });
    addMsg(x, 'out', text, 'human', 'sent', s.ext);
    q.run("UPDATE wakala_wa_conv SET mode = 'human', unread = 0 WHERE id = ?", x.id);
    audit(req.user.id, 'wakala.wa.reply', 'wa_conv', x.id, '');
    res.json({ ok: true });
  });
  r.post('/wakala/dash/api/wa/cfg', express.json({ limit: '10kb' }), (req, res) => {
    const c = need(req, res); if (!c) return;
    const b = req.body || {}, cur = cfgOf(c.p.id);
    const hours = String(b.hours || '').split(/[,،\s]+/).filter(x => /^\d{1,2}:\d{2}$/.test(x)).map(x => x.padStart(5, '0')).slice(0, 8);
    const slots = Object.assign({}, cur.slotsO, hours.length ? { hours } : {});
    const op = clip(b.owner_phone, 24).replace(/[^\d+ ]/g, '');
    q.run(`INSERT INTO wakala_wa_cfg(project_id, owner_phone, report_hour, report_on, agent_on, slots, phone_id, display, report_tpl, updated_at) VALUES (?,?,?,?,?,?,?,?,?,datetime('now'))
      ON CONFLICT(project_id) DO UPDATE SET owner_phone = excluded.owner_phone, report_hour = excluded.report_hour, report_on = excluded.report_on, agent_on = excluded.agent_on, slots = excluded.slots, phone_id = excluded.phone_id, display = excluded.display, report_tpl = excluded.report_tpl, updated_at = excluded.updated_at`,
      c.p.id, op || null, Math.min(23, Math.max(0, Number(b.report_hour) || 19)), b.report_on ? 1 : 0, b.agent_on ? 1 : 0, JSON.stringify(slots),
      c.admin ? clip(b.phone_id, 40) || null : cur.phone_id || null, c.admin ? clip(b.display, 30) || null : cur.display || null, c.admin ? clip(b.report_tpl, 60) || null : cur.report_tpl || null);
    audit(req.user.id, 'wakala.wa.cfg', 'wakala_project', c.p.id, '');
    res.json({ ok: true });
  });
  // العرض: الإدارة كتعاود البيانات التجريبية (باش «اليوم» يكون اليوم)
  r.post('/wakala/dash/api/demo/reset', express.json({ limit: '2kb' }), async (req, res) => {
    const c = need(req, res); if (!c) return;
    if (!c.admin || !isDemo(c)) return res.status(403).json({ ok: false, error: 'غير مسموح' });
    try { await require('./dash-demo').seed(true); res.json({ ok: true }); } catch (e) { res.status(500).json({ ok: false, error: e.message }); }
  });
  r.post('/wakala/dash/api/rdv/:id', express.json({ limit: '5kb' }), (req, res) => {
    const c = need(req, res); if (!c) return;
    const st = String((req.body || {}).status || '');
    if (!RDV_ST[st]) return res.status(400).json({ ok: false });
    const row = q.get('SELECT * FROM wakala_rdv WHERE id = ? AND project_id = ?', Number(req.params.id) || 0, c.p.id); if (!row) return res.status(404).json({ ok: false });
    q.run('UPDATE wakala_rdv SET status = ? WHERE id = ?', st, row.id);
    if (row.order_id) q.run('INSERT INTO wakala_crm_events(project_id, order_id, kind, text, by_user) VALUES (?,?,?,?,?)', c.p.id, row.order_id, 'note', `الموعد ${fmtAt(row.at, 'ar')}: ${RDV_ST[st][0]}`, req.user.id);
    res.json({ ok: true });
  });
};

// Webhook: بلا جلسة، الجسم خام باش نتأكدو من التوقيع ديال Meta
const hook = express.Router();
hook.get('/webhooks/wakala-wa', (req, res) => {
  const tok = env('WAKALA_WA_VERIFY') || env('WHATSAPP_VERIFY_TOKEN');
  if (tok && req.query['hub.mode'] === 'subscribe' && req.query['hub.verify_token'] === tok) return res.type('text/plain').send(String(req.query['hub.challenge'] || ''));
  res.sendStatus(403);
});
hook.post('/webhooks/wakala-wa', express.raw({ type: '*/*', limit: '1mb' }), async (req, res) => {
  const raw = Buffer.isBuffer(req.body) ? req.body : Buffer.from('');
  if (!verifySig(raw, req.get('x-hub-signature-256'))) return res.sendStatus(401);
  res.sendStatus(200);
  try { await webhook(JSON.parse(raw.toString('utf8') || '{}')); } catch (e) { console.error('wakala wa webhook', e.message); }
});

module.exports.hook = hook;
module.exports.visit = visit;
module.exports.incoming = incoming;
module.exports.reportFor = reportFor;
module.exports.cfgOf = cfgOf;
module.exports.freeSlots = freeSlots;
module.exports.fmtAt = fmtAt;
module.exports.dayL = dayL;
module.exports.phone = phone;
module.exports.bubble = bubble;
module.exports.WA_IC = WA_IC;
