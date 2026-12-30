'use strict';
// صفحة الإعلانات ديال البائع (/m/ads) بحال الديمو: ربط Meta و TikTok عبر Adeli، حملات موقفة من الإطلاقات، و«طلق» بيد البائع.
const express = require('express');
const { q } = require('../db');
const { requireRole } = require('../auth');
const { h, layout, icon, csrfInput, redirectMsg, money } = require('../ui');
const AD = require('../adeli');
const S = require('../storage');

const r = express.Router();
r.use(requireRole('marketer'));
const clean = m => String(m || '').replace(/Adeli\s*/gi, '');
const PF = { meta: ['Meta', 'mt', 'M'], tiktok: ['TikTok', 'tt', 'TT'] };
const ST = { paused: ['موقفة', 'amber'], active: ['خدامة', 'green'], draft: ['مسودة', 'gray'], failed: ['ما توجداتش', 'red'] };

r.get('/', (req, res) => {
  const u = req.user, on = AD.ready(), L = AD.links(u.id);
  const camps = q.all("SELECT * FROM ad_campaigns WHERE marketer_id = ? AND platform IN ('meta','tiktok') ORDER BY id DESC LIMIT 30", u.id);
  const lns = q.all("SELECT l.id, l.store_name, l.lp_id, p.name pname FROM launches l JOIN products p ON p.id = l.product_id WHERE l.marketer_id = ? AND l.lp_id IS NOT NULL ORDER BY l.id DESC LIMIT 12", u.id);
  const conn = Object.entries(PF).map(([k, [name, cls, ab]]) => {
    const l = L[k], ok = l && l.status === 'connected';
    return `<div class="dkrow"><span class="pfm ${cls}">${ab}</span><div class="t"><b>${name} Ads</b><span>${ok ? h(l.ad_account_name || l.ad_account_id || 'مربوط') : l && l.status === 'pending' ? 'الربط بادي، كمل فـ ' + name : 'ماشي مربوط'}</span></div>
      ${ok ? '<span class="badge b-green">مربوط</span>' : on ? `<form method="post" action="/m/ads/connect/${k}">${csrfInput(req)}<button class="btn sm">ربط ${name}</button></form>` : '<span class="badge b-gray">مازال ما مربوط</span>'}</div>`;
  }).join('');
  const anyConn = Object.values(L).some(l => l.status === 'connected');
  const body = `<div class="dkh">
  ${on ? '' : `<div class="dkoff">${icon('mega', 'sm')}<span>الإعلانات مازال ما مربوطين فالمنصة. ملي يتربطو، كتربط الحساب الإعلاني ديالك فـ Meta ولا TikTok هنا، والحملات كيتوجدو موقفين حتى تقول «طلق».</span></div>`}
  <div class="dk2">
   <div class="dkcard"><h3>${icon('link', 'sm')} الحسابات الإعلانية ديالك</h3>${conn}<p class="muted" style="margin:.6rem 0 0;font-size:13px">الحساب الإعلاني ديالك كيبقا ديالك: نتا اللي كتربطو، والصرف كيتخلص منو نيشان.</p></div>
   <div class="dkcard"><h3>${icon('gear', 'sm')} القواعد ديالك</h3><div class="dkrules"><span>CPM<b>&lt; 3$</b></span><span>CPC<b>≤ 0.25$</b></span><span>CTR<b>&gt; 1%</b></span><span>CPA<b>Purchase</b></span></div>
    <p class="muted" style="margin:.6rem 0 0;font-size:13px">الـ Purchase كيتحسب غير فصفحة الشكر. الحملة كتتوجد موقفة، وما كتصرف حتى درهم حتى تبرك «طلق».</p></div>
  </div>
  <div class="dkcard"><h3>${icon('mega', 'sm')} الحملات</h3>
   ${camps.length ? camps.map(c => { const [stl, col] = ST[c.status] || [c.status, 'gray']; const ext = JSON.parse(c.external_json || '{}');
     return `<div class="dkrow"><span class="pfm ${PF[c.platform][1]}">${PF[c.platform][2]}</span><div class="t"><b>${h(c.name)}</b><span>${money(c.daily_budget)} فالنهار${c.error ? ' · ' + h(c.error) : ''}</span></div><span class="badge b-${col}">${stl}</span>
       ${on && ext.objects && c.status === 'paused' ? `<form method="post" action="/m/ads/${c.id}/status" onsubmit="return confirm('غادي تبدا الحملة تصرف ${h(String(c.daily_budget))} فالنهار من الحساب الإعلاني ديالك. نطلقوها؟')">${csrfInput(req)}<input type="hidden" name="to" value="ACTIVE"><button class="btn sm ai">طلق</button></form>` : ''}
       ${on && ext.objects && c.status === 'active' ? `<form method="post" action="/m/ads/${c.id}/status">${csrfInput(req)}<input type="hidden" name="to" value="PAUSED"><button class="btn ghost sm">وقف</button></form>` : ''}</div>`; }).join('')
     : '<p class="muted" style="margin:0">مازال ما كاين حتى حملة.</p>'}
  </div>
  <div class="dkcard"><h3>${icon('spark', 'sm')} وجد حملة موقفة من إطلاق</h3>
   ${lns.length ? `<form method="post" action="/m/ads/create" class="form">${csrfInput(req)}
     <label>الإطلاق<select name="launch">${lns.map(l => `<option value="${l.id}">${h(l.store_name)} · ${h(l.pname)}</option>`).join('')}</select></label>
     <label>المنصة<select name="platform"><option value="meta">Meta (فيسبوك وإنستغرام)</option><option value="tiktok">TikTok</option></select></label>
     <label>الميزانية فالنهار (بعملة الحساب الإعلاني)<input name="budget" type="number" min="1" step="1" value="10" required></label>
     <button class="btn" ${on && anyConn ? '' : 'disabled'}>وجد الحملة موقفة</button>
     ${on && !anyConn ? '<small class="muted">ربط حساب إعلاني هو اللول.</small>' : ''}</form>` : '<p class="muted" style="margin:0">طلق موديل هو اللول، ومن بعد كتوجد ليه الحملة من هنا.</p>'}
  </div></div>`;
  res.send(layout(req, 'الإعلانات', body));
});

r.post('/connect/:pf', async (req, res) => {
  if (!PF[req.params.pf]) return res.redirect('/m/ads');
  try { res.redirect(await AD.startConnect(req.user, req.params.pf, `${S.publicBase(req)}/m/ads/return/${req.params.pf}`)); }
  catch (e) { redirectMsg(res, '/m/ads', e.code === 'not_connected' ? 'الإعلانات مازال ما مربوطين' : 'ما قدرناش نبداو الربط دابا: ' + clean(e.message), true); }
});
r.get('/return/:pf', async (req, res) => {
  if (!PF[req.params.pf]) return res.redirect('/m/ads');
  try { const x = await AD.finishConnect(req.user, req.params.pf); redirectMsg(res, '/m/ads', x.ok ? 'الحساب الإعلاني تربط' : 'الربط ما تكملش، عاود', !x.ok); }
  catch (e) { redirectMsg(res, '/m/ads', 'الربط ما تكملش: ' + clean(e.message), true); }
});

r.post('/create', async (req, res) => {
  const u = req.user, pf = PF[req.body.platform] ? req.body.platform : 'meta';
  const ln = q.get('SELECT * FROM launches WHERE id = ? AND marketer_id = ?', Number(req.body.launch), u.id);
  if (!ln || !ln.lp_id) return redirectMsg(res, '/m/ads', 'اختار إطلاق فيه صفحة بيع', true);
  const sm = require('../launch').summary(ln, req);
  const base = S.publicBase(req), abs = s => (s && s.startsWith('/') ? base + s : s);
  const vid = sm.media.find(m => m.kind === 'video'), img = sm.media.find(m => m.kind !== 'video');
  if (!sm.lp || !sm.lp.url) return redirectMsg(res, '/m/ads', 'صفحة البيع ديال هاد الإطلاق مازال ما واجداش', true);
  if (pf === 'tiktok' && !vid) return redirectMsg(res, '/m/ads', 'TikTok خاصو فيديو عمودي فالإطلاق', true);
  const budget = Math.max(1, Math.round(Number(req.body.budget) || 0));
  const p = q.get('SELECT name FROM products WHERE id = ?', ln.product_id);
  const name = `${ln.store_name} · ${p ? p.name : ''}`.slice(0, 120);
  const copy = q.get('SELECT primary_text, headline FROM ad_campaigns WHERE id = ?', ln.ad_campaign_id || 0) || {};
  const cid = Number(q.run('INSERT INTO ad_campaigns(marketer_id, lp_id, platform, name, daily_budget, primary_text, headline, status) VALUES (?,?,?,?,?,?,?,?)',
    u.id, ln.lp_id, pf, name, budget, copy.primary_text || null, copy.headline || (p && p.name) || null, 'draft').lastInsertRowid);
  try {
    const out = await AD.createPaused(u, pf, { name, dailyBudget: budget, video: abs(vid && vid.src), image: abs(img && img.src), cover: abs(img && img.src), text: copy.primary_text || name, headline: copy.headline || (p && p.name), url: sm.lp && sm.lp.url });
    q.run("UPDATE ad_campaigns SET status = 'paused', external_json = ?, error = NULL WHERE id = ?", JSON.stringify({ objects: out.objects || null, record: (out.campaign && out.campaign.id) || null }), cid);
    redirectMsg(res, '/m/ads', 'الحملة توجدات موقفة، وما كتصرف والو حتى تبرك «طلق»');
  } catch (e) {
    q.run("UPDATE ad_campaigns SET status = 'failed', error = ? WHERE id = ?", clean(e.message).slice(0, 200), cid);
    redirectMsg(res, '/m/ads', 'الحملة ما توجداتش: ' + clean(e.message), true);
  }
});

r.post('/:id/status', async (req, res) => {
  const c = q.get('SELECT * FROM ad_campaigns WHERE id = ? AND marketer_id = ?', Number(req.params.id), req.user.id);
  const to = req.body.to === 'ACTIVE' ? 'ACTIVE' : 'PAUSED';
  const ext = c && JSON.parse(c.external_json || '{}');
  if (!c || !ext.objects) return res.redirect('/m/ads');
  try {
    // Meta: كنشعلو الحملة. TikTok: كنشعلو الإعلان (Adeli كيشعل الحملة كاملة من الإعلان مع campaignRecordId)
    const tt = c.platform === 'tiktok';
    await AD.setStatus(req.user, c.platform, { objectId: tt ? ext.objects.adId : ext.objects.campaignId, level: tt ? 'ad' : 'campaign', recordId: ext.record, status: to });
    q.run('UPDATE ad_campaigns SET status = ? WHERE id = ?', to === 'ACTIVE' ? 'active' : 'paused', c.id);
    redirectMsg(res, '/m/ads', to === 'ACTIVE' ? 'الحملة تطلقات' : 'الحملة توقفات');
  } catch (e) { redirectMsg(res, '/m/ads', 'ما تبدلاتش: ' + clean(e.message), true); }
});

module.exports = r;
