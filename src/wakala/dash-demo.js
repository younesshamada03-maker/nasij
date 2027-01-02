'use strict';
// نسخة العرض (démo) ديال LYNE MEDICAL: نفس السيت ونفس الداشبورد، ببيانات تجريبية واقعية
// باش نوريو الخدمة كاملة «كأنها لايف»: Instagram وHiggsfield ورصد المنافسين وواتساب باينين مربوطين.
// كلشي فالعرض كيبقى داخل: ما كيتصيفط حتى ميساج، ما كيتنشر والو، وما كيتخلص حتى كريدي.
// كاينة علامة صغيرة «démo» فالداشبورد وفالسيت باش ما يتخلطش مع الأرقام الحقيقية.
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { q, setting, setSetting } = require('../db');
const C = require('./dash-core');

const SLUG = 'lyne-medical-demo';
const DEMO_VER = '4';
const iso = ms => new Date(ms).toISOString().slice(0, 19).replace('T', ' ');
// دقائق من نص الليل ديال المغرب: الأشياء ديال «اليوم» كيبقاو فاليوم ولو تعاود العرض بكري
const sinceMid = () => { const l = new Date(Date.now() + 3600e3); return l.getUTCHours() * 60 + l.getUTCMinutes(); };
const today = min => min < 360 ? Math.max(2, Math.round(min * Math.min(1, (sinceMid() - 3) / 360))) : min;
const ago = (min) => iso(Date.now() - today(min) * 60e3);
const tok = () => crypto.randomBytes(12).toString('hex');

const PEOPLE = [
  // [الاسم، الهاتف، المدينة، الملف، المشروع، الموعد، الكراسي، الفئة، من/إلى، المصدر، دقائق مضت، المرحلة]
  ['Dr Salma Benali', '0600110201', 'Casablanca', 'Jeune dentiste', 'Ouvrir un cabinet', '3 à 6 mois', 2, 'Standard', [401000, 520000], 'الحاسبة + الاستمارة', 95, 'new'],
  ['Dr Mehdi El Idrissi', '0600110202', 'Rabat', 'Dentiste installé', 'Rénover / équiper', 'Moins de 3 mois', 3, 'Premium', [690000, 880000], 'المستشار الذكي', 170, 'new'],
  ['Dr Kawtar Alaoui', '0600110203', 'Tanger', 'Jeune dentiste', 'Ouvrir un cabinet', '3 à 6 mois', 1, 'Standard', [198000, 253000], 'Instagram', 260, 'contacted'],
  ['Dr Omar Bennis', '0600110204', 'Marrakech', 'Investisseur / clinique', 'Ouvrir un centre', 'Plus de 6 mois', 6, 'Premium', [1650000, 2100000], 'الحاسبة + الاستمارة', 60 * 26, 'meeting'],
  ['Dr Nadia Chraibi', '0600110205', 'Casablanca', 'Dentiste installé', 'Financer du matériel', 'Moins de 3 mois', 2, 'Standard', [240000, 310000], 'الحاسبة + الاستمارة', 60 * 30, 'quote'],
  ['Dr Hicham Lahlou', '0600110206', 'Fès', 'Jeune dentiste', 'Ouvrir un cabinet', '3 à 6 mois', 2, 'Standard', [401000, 520000], 'Instagram', 60 * 50, 'contacted'],
  ['Dr Sara Fassi', '0600110207', 'Agadir', 'Jeune dentiste', 'Ouvrir un cabinet', 'Plus de 6 mois', 1, 'Standard', [198000, 253000], 'الحاسبة + الاستمارة', 60 * 75, 'lost'],
  ['Dr Reda Berrada', '0600110208', 'Casablanca', 'Dentiste installé', 'Rénover / équiper', '3 à 6 mois', 3, 'Premium', [690000, 880000], 'المستشار الذكي', 60 * 96, 'quote'],
  ['Dr Ghita Skalli', '0600110209', 'Kénitra', 'Jeune dentiste', 'Ouvrir un cabinet', 'Moins de 3 mois', 2, 'Standard', [401000, 520000], 'الحاسبة + الاستمارة', 60 * 120, 'signed'],
  ['Dr Anas Sefrioui', '0600110210', 'Meknès', 'Jeune dentiste', 'Ouvrir un cabinet', '3 à 6 mois', 1, 'Standard', [198000, 253000], 'Instagram', 60 * 150, 'meeting'],
  ['Dr Leila Kettani', '0600110211', 'Rabat', 'Investisseur / clinique', 'Ouvrir un centre', 'Plus de 6 mois', 4, 'Premium', [1100000, 1400000], 'الحاسبة + الاستمارة', 60 * 190, 'signed'],
  ['Dr Amine Zniber', '0600110212', 'Oujda', 'Dentiste installé', 'Financer du matériel', '3 à 6 mois', 2, 'Standard', [240000, 310000], 'المستشار الذكي', 60 * 230, 'lost'],
];
// محادثات واتساب: الجمل ديال الطبيب، والوكيل كيجاوب بوحدو (نفس الوكيل الحقيقي)
const CHATS = [
  ['Dr Youssef Amrani', '+212600110301', 50, ['Bonjour, je suis jeune diplômé et je veux ouvrir mon cabinet', '1', '1', 'Casablanca, 2 fauteuils', 'Combien ça coûte à peu près ?', '2', '1', '2']],
  ['Dr Imane Tazi', '+212600110302', 140, ['Salam, j\'ai vu votre page Instagram', '2', '2', 'Marrakech, 3 fauteuils', '1', '2', '1']],
  ['Dr Karim Ouazzani', '+212600110303', 210, ['السلام عليكم، بغيت نحل عيادة', '1', '1', 'الرباط، كرسيين', '2', '3', '2']],
  ['Dr Houda Mernissi', '+212600110304', 320, ['Bonjour, est-ce que vous faites le financement ?', '2', '3', 'Tétouan, 1 fauteuil', '1']],
  ['Dr Yassine Hajji', '+212600110305', 35, ['Bonjour', '1', '1', 'Salé, 1 fauteuil', 'Je préfère parler à un conseiller']],
];
const IG = [
  ['eq-unit', 'Du local nu au premier patient. Nous accompagnons les jeunes dentistes à chaque étape : étude, plans 3D, équipement, financement et lancement. Étude de projet gratuite, lien en bio. #dentiste #cabinetdentaire #maroc', 4],
  ['design-3d', 'Avant les travaux, votre cabinet en 3D : circulation patient, zones stériles, ergonomie du fauteuil. Vous validez chaque détail avant le premier coup de marteau. #architecturemedicale #dentistemaroc', 9],
  ['eq-cbct', 'CBCT, panoramique, scanner intra-oral : nous choisissons avec vous l\'équipement adapté à votre pratique et à votre budget, avec installation et formation. #imageriedentaire #cbct', 15],
  ['finance', 'Financer son cabinet au Maroc : programme Intelaka, leasing, crédit équipement. Nous montons votre dossier bancaire de A à Z. #financement #jeunedentiste', 22],
];
const WATCH = [
  ['Concurrent 1 (exemple)', 'concurrent_exemple_1', 'Agencement de cabinets · Casablanca', [['Nouveau showroom inauguré à Casablanca, venez découvrir nos fauteuils en démonstration.', 412, 38, 0, 2], ['Offre de lancement : -10 % sur les packs radiologie jusqu\'à fin janvier.', 289, 61, 0, 5], ['Visite d\'un cabinet livré à Rabat, avant / après en vidéo.', 0, 44, 9800, 8]]],
  ['Concurrent 2 (exemple)', 'concurrent_exemple_2', 'Distributeur d\'équipement dentaire', [['Webinaire gratuit : comment financer son premier cabinet.', 198, 27, 0, 1], ['Nouvelle gamme d\'autoclaves classe B disponible.', 121, 9, 0, 6], ['Témoignage vidéo d\'une jeune dentiste installée à Fès.', 0, 53, 14300, 11]]],
  ['Concurrent 3 (exemple)', 'concurrent_exemple_3', 'Clé en main cliniques · Marrakech', [['Reel : 3 erreurs à éviter quand on choisit son local.', 0, 86, 22100, 3], ['Journée portes ouvertes le samedi, inscriptions par DM.', 164, 22, 0, 7]]],
];

function wipe(pid, sid) {
  for (const [sql, a] of [
    ['DELETE FROM wakala_wa_msgs WHERE conv_id IN (SELECT id FROM wakala_wa_conv WHERE project_id = ?)', pid], ['DELETE FROM wakala_wa_conv WHERE project_id = ?', pid],
    ['DELETE FROM wakala_rdv WHERE project_id = ?', pid], ['DELETE FROM wakala_wa_reports WHERE project_id = ?', pid], ['DELETE FROM wakala_wa_cfg WHERE project_id = ?', pid],
    ['DELETE FROM wakala_crm_events WHERE project_id = ?', pid], ['DELETE FROM wakala_crm_leads WHERE project_id = ?', pid], ['DELETE FROM wakala_crm_projects WHERE project_id = ?', pid], ['DELETE FROM wakala_crm_quotes WHERE project_id = ?', pid],
    ['DELETE FROM wakala_ig_posts WHERE project_id = ?', pid], ["DELETE FROM wakala_ad_accounts WHERE project_id = ? AND platform = 'instagram'", pid], ['DELETE FROM wakala_ai_jobs WHERE project_id = ?', pid],
    ['DELETE FROM wakala_watch_items WHERE project_id = ?', pid], ['DELETE FROM wakala_watch WHERE project_id = ?', pid],
    ['DELETE FROM wakala_orders WHERE store_id = ?', sid], ['DELETE FROM wakala_visits WHERE store_id = ?', sid],
  ]) { try { q.run(sql, a); } catch (e) { console.error('demo wipe', e.message); } }
}

async function seed(force) {
  const st = q.get('SELECT * FROM wakala_stores WHERE slug = ?', SLUG);
  if (!st) return false;
  const d = C.json(st.data, {}); if (!d.demo) return false;
  const key = 'wakala_demo_data_' + SLUG;
  if (!force && setting(key) === DEMO_VER) return true;
  const pid = st.project_id, sid = st.id;
  require('./dash-wa'); require('./dash-watch'); require('./dash-social'); require('./dash-media');
  wipe(pid, sid);
  // الإعدادات ديال واتساب (عرض)
  q.run("INSERT INTO wakala_wa_cfg(project_id, display, owner_phone, owner_name, report_on, report_hour, agent_on) VALUES (?,?,?,?,1,19,1)", pid, '+212 6 64 41 11 28', '+212 6 00 00 00 00', 'Hamza');
  // الطلبات ديال السيت
  for (const p of PEOPLE) {
    const [name, phone, city, who, what, when, chairs, lvl, [lo, hi], src, min, stage] = p;
    const sim = `Généraliste · Nombre de fauteuils: ${chairs} · ${lvl} · CBCT · ${lo.toLocaleString('fr-FR').replace(/\u202f/g, ' ')}–${hi.toLocaleString('fr-FR').replace(/\u202f/g, ' ')} DH`;
    const note = [`الملف: ${who}`, `المشروع: ${what}`, `الموعد: ${when}`, src !== 'Instagram' && src !== 'المستشار الذكي' ? `الحاسبة: ${sim}` : '', `المصدر: ${src}`].filter(Boolean).join(' · ');
    const r = q.run("INSERT INTO wakala_orders(store_id, kind, token, items, subtotal, delivery, total, name, phone, city, address, country, note, lang, created_at) VALUES (?,?,?,?,0,0,0,?,?,?,'','',?,'fr',?)",
      sid, 'lead', tok(), JSON.stringify([{ pid: 'lead', size: when, si: 0, qty: 1, price: 0, name: what }]), name, phone, city, note, ago(min));
    const oid = Number(r.lastInsertRowid);
    if (min < 360) q.run('UPDATE wakala_orders SET created_at = ? WHERE id = ?', ago(min), oid);
    const nx = stage === 'contacted' ? new Date(Date.now() + 864e5).toISOString().slice(0, 10) : stage === 'quote' ? new Date().toISOString().slice(0, 10) : null;
    q.run('INSERT INTO wakala_crm_leads(order_id, project_id, stage, value, next_at, next_note, updated_at) VALUES (?,?,?,?,?,?,?)', oid, pid, stage, lo, nx,
      stage === 'contacted' ? 'Envoyer l’étude budgétaire' : stage === 'quote' ? 'Relancer le devis par téléphone' : null, ago(Math.max(5, min - 30)));
    if (stage !== 'new') q.run('INSERT INTO wakala_crm_events(project_id, order_id, kind, text, at) VALUES (?,?,?,?,?)', pid, oid, 'stage', 'تغيّرت المرحلة: طلب جديد ← تم التواصل', ago(min - 20));
    if (['meeting', 'quote', 'signed'].includes(stage)) q.run('INSERT INTO wakala_crm_events(project_id, order_id, kind, text, at) VALUES (?,?,?,?,?)', pid, oid, 'note', 'Appel de découverte : projet validé, envoi des plans 2D et de l’étude budgétaire.', ago(min - 60));
  }
  // مشاريع العيادات
  const NOTES = ['Local de 95 m² validé, bail signé.', 'Autorisation du Conseil de l’Ordre déposée.', 'SARL AU créée.', 'Plans 3D validés par le docteur.', 'Fauteuils et CBCT commandés.', 'Accord bancaire Intelaka reçu.', 'Installation et formation de l’équipe.', 'Assistante et secrétaire recrutées.', 'Campagne de lancement Instagram.'];
  const PH_AR = ['اختيار المحل', 'التراخيص الإدارية', 'الشكل القانوني', 'التصميم والتهيئة', 'معدات الأسنان', 'التمويل', 'التركيب والتكوين', 'توظيف الفريق', 'استراتيجية التسويق'];
  const PROJ = [['Cabinet Dr Ghita Skalli · Kénitra', 'Dr Ghita Skalli', '0600110209', 'Kénitra', 2, 480000, 6, 95, 60], ['Centre dentaire Dr Leila Kettani · Rabat Agdal', 'Dr Leila Kettani', '0600110211', 'Rabat', 4, 1250000, 3, 120, 150], ['Cabinet Dr Imane Tazi · Marrakech Guéliz', 'Dr Imane Tazi', '0600110302', 'Marrakech', 3, 720000, 8, 160, 20]];
  for (const [name, doc, phone, city, chairs, budget, done, startAgo, toGo] of PROJ) {
    const ph = NOTES.map((n, i) => i < done ? { done: true, date: iso(Date.now() - (startAgo - i * (startAgo / 9)) * 864e5).slice(0, 10), note: n } : { done: false, date: '', note: '' });
    const lead = q.get('SELECT id FROM wakala_orders WHERE store_id = ? AND name = ?', sid, doc);
    const r = q.run("INSERT INTO wakala_crm_projects(project_id, order_id, name, doctor, phone, city, chairs, budget, start_at, target_at, phases, status, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,'active',?)",
      pid, lead ? lead.id : null, name, doc, phone, city, chairs, budget, iso(Date.now() - startAgo * 864e5).slice(0, 10), iso(Date.now() + toGo * 864e5).slice(0, 10), JSON.stringify(ph), ago(startAgo * 1440));
    const cp = Number(r.lastInsertRowid);
    for (let i = 0; i < done; i++) q.run('INSERT INTO wakala_crm_events(project_id, cproject_id, kind, text, at) VALUES (?,?,?,?,?)', pid, cp, 'phase', 'أُنجزت مرحلة: ' + PH_AR[i] + ' · ' + NOTES[i].replace(/\.$/, ''), ph[i].date + ' 10:00:00');
  }
  // عروض الأسعار
  const QT = [['Dr Ghita Skalli', '0600110209', 'Kénitra', [['Étude de projet & business plan', 1, 15000], ['Fauteuil / unité dentaire', 2, 85000], ['Autoclave & stérilisation', 1, 42000], ['Mobilier de cabinet', 1, 60000]], 5, 'accepted', 60 * 24 * 100],
    ['Dr Nadia Chraibi', '0600110205', 'Casablanca', [['Fauteuil / unité dentaire', 2, 85000], ['Dossier de financement bancaire', 1, 8000]], 0, 'sent', 60 * 20],
    ['Dr Reda Berrada', '0600110208', 'Casablanca', [['Panoramique / CBCT', 1, 240000], ['Scanner intra-oral', 1, 180000], ['Travaux d’aménagement (m²)', 110, 2800]], 3, 'sent', 60 * 70],
    ['Dr Leila Kettani', '0600110211', 'Rabat', [['Étude de projet & business plan', 1, 25000], ['Plans 2D / rendus 3D', 1, 18000], ['Fauteuil / unité dentaire', 4, 82000], ['Panoramique / CBCT', 1, 240000]], 6, 'accepted', 60 * 24 * 140]];
  let n = 0;
  for (const [client, phone, city, lines, disc, status, min] of QT) {
    n++;
    const lead = q.get('SELECT id FROM wakala_orders WHERE store_id = ? AND name = ?', sid, client);
    q.run('INSERT INTO wakala_crm_quotes(project_id, order_id, number, client, client_phone, client_city, lines, discount, tva, valid_days, notes, status, created_at) VALUES (?,?,?,?,?,?,?,?,20,30,?,?,?)',
      pid, lead ? lead.id : null, `DV-${new Date().getFullYear()}-${String(n).padStart(3, '0')}`, client, phone, city, JSON.stringify(lines.map(([label, qty, unit]) => ({ label, qty, unit }))), disc, 'Livraison et installation sous 6 semaines après commande. Acompte de 30 % à la commande.', status, ago(min));
  }
  // واتساب: نفس الوكيل الحقيقي كيجاوب (بلا إرسال)، من بعد كنرجعو الوقت للور
  const WA = require('./dash-wa');
  const ctx = { p: { id: pid }, st: { id: sid, slug: SLUG }, d };
  for (const [name, phone, minAgo, lines] of CHATS) {
    for (const t of lines) await WA.incoming(ctx, { phone, name, text: t, sim: true });
    const conv = q.get('SELECT * FROM wakala_wa_conv WHERE project_id = ? AND phone = ?', pid, phone);
    const msgs = q.all('SELECT id FROM wakala_wa_msgs WHERE conv_id = ? ORDER BY id', conv.id);
    const start = Math.min(Date.now() - today(minAgo) * 60e3, Date.now() - msgs.length * 35e3 - 60e3);
    msgs.forEach((m, i) => q.run("UPDATE wakala_wa_msgs SET at = ?, status = CASE dir WHEN 'in' THEN 'received' ELSE 'sent' END WHERE id = ?", iso(start + i * 35e3), m.id));
    const end = iso(start + msgs.length * 35e3);
    q.run('UPDATE wakala_wa_conv SET sim = 0, created_at = ?, last_at = ?, unread = CASE mode WHEN \'human\' THEN 1 ELSE 0 END WHERE id = ?', iso(start), end, conv.id);
    q.run('UPDATE wakala_rdv SET sim = 0, created_at = ? WHERE conv_id = ?', end, conv.id);
    if (conv.order_id) { q.run('UPDATE wakala_orders SET created_at = ? WHERE id = ?', iso(start + 4 * 35e3), conv.order_id); q.run('UPDATE wakala_crm_events SET at = ? WHERE order_id = ?', end, conv.order_id); }
  }
  // مواعيد جاية ماشي من واتساب (من الهاتف ولا السيت)
  const slots = WA.freeSlots(pid, 6).slice(3);
  [['Dr Omar Bennis', '0600110204', 'showroom', 'Centre 6 fauteuils · Marrakech'], ['Dr Anas Sefrioui', '0600110210', 'visio', 'Cabinet 1 fauteuil · Meknès']].forEach(([name, phone, mode, note], i) => {
    if (!slots[i]) return;
    const o = q.get('SELECT id FROM wakala_orders WHERE store_id = ? AND name = ?', sid, name);
    q.run("INSERT INTO wakala_rdv(project_id, order_id, name, phone, at, mode, status, note, source, created_at) VALUES (?,?,?,?,?,?,'confirmed',?,'site',?)", pid, o ? o.id : null, name, phone, slots[i], mode, note, ago(60 * 30));
  });
  // الزيارات ديال السيت (14 يوم)
  const vis = [64, 71, 58, 83, 92, 77, 69, 88, 104, 97, 81, 113, 126, 74];
  vis.forEach((u, i) => { const day = new Date(Date.now() + 3600e3 - (13 - i) * 864e5).toISOString().slice(0, 10); q.run('INSERT OR REPLACE INTO wakala_visits(store_id, day, views, uniq) VALUES (?,?,?,?)', sid, day, Math.round(u * 2.6), u); });
  // التقارير اللي فاتو
  for (let i = 1; i <= 5; i++) {
    const day = new Date(Date.now() + 3600e3 - i * 864e5).toISOString().slice(0, 10);
    q.run('INSERT OR IGNORE INTO wakala_wa_reports(project_id, day, body, status, at) VALUES (?,?,?,?,?)', pid, day, WA.reportFor(ctx, day, true).text, 'demo', day + ' 18:00:00');
  }
  // Instagram (مربوط للعرض) + منشورات
  try { q.run("INSERT INTO wakala_ad_accounts(project_id, platform, token_enc, account_id, account_name, page_name) VALUES (?, 'instagram', 'demo', 'demo', 'lynemedical', 'LYNE MEDICAL')", pid); } catch (e) { console.error('demo ig acct', e.message); }
  for (const [img, cap, days] of IG) q.run("INSERT INTO wakala_ig_posts(project_id, kind, file, caption, status, ext, created_at) VALUES (?,?,?,?, 'published', ?, ?)", pid, 'image', img + '.jpg', cap, JSON.stringify({ demo: 1 }), ago(days * 1440));
  q.run("INSERT INTO wakala_ig_posts(project_id, kind, file, caption, status, by_agent, created_at) VALUES (?,?,?,?, 'draft', 1, ?)", pid, 'image', 'eq-scan.jpg', 'Le scanner intra-oral remplace l’empreinte classique : plus rapide pour le patient, plus précis pour le laboratoire. Nous l’intégrons dans votre cabinet dès l’ouverture. #scannerintraoral #dentisterienumerique', ago(40));
  // الصور ديال Higgsfield (عرض)
  for (const [f, p, m] of [['eq-unit.jpg', 'Fauteuil dentaire dans un cabinet lumineux, lumière naturelle du jour', 60 * 30], ['design-3d.jpg', 'Rendu 3D du cabinet, vue d’ensemble réception et salle de soins', 60 * 52], ['eq-steri.jpg', 'Salle de stérilisation propre, autoclave en avant-plan', 60 * 75]])
    q.run("INSERT INTO wakala_ai_jobs(project_id, kind, status, prompt, input, est_usd, price, file, created_at) VALUES (?, 'image', 'done', ?, '{\"demo\":1}', 0, 350, ?, ?)", pid, p, f, ago(m));
  // رصد المنافسين (أمثلة، ماشي منافسين حقيقيين)
  for (const [name, ig, note, items] of WATCH) {
    const r = q.run("INSERT INTO wakala_watch(project_id, name, ig, note, fetched_at) VALUES (?,?,?,?,?)", pid, name, ig, note, ago(90));
    const w = Number(r.lastInsertRowid);
    for (const [text, likes, comments, views, days] of items) q.run('INSERT INTO wakala_watch_items(watch_id, project_id, kind, text, likes, comments, views, posted_at) VALUES (?,?,?,?,?,?,?,?)', w, pid, views ? 'video' : 'post', text, likes || null, comments, views || null, ago(days * 1440));
  }
  setSetting(key, DEMO_VER);
  console.log('wakala demo seeded', SLUG, 'project', pid);
  return true;
}

const isDemo = c => !!(c && c.d && c.d.demo);
module.exports = { seed, SLUG, isDemo };
