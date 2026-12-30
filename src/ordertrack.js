// بطاقتين فصفحة الطلبية: وكيل التأكيد (محادثة الواتساب) وتتبع التوصيل
const { q } = require('./db');
const { h, date } = require('./ui');

const STEPS = [['new', 'دخلات'], ['confirmed', 'تأكدات'], ['packed', 'تغلفات'], ['shipped', 'فالطريق'], ['delivered', 'توصلات']];
const RANK = { new: 0, no_answer: 0, postponed: 0, needs_mapping: 0, out_of_stock: 0, confirmed: 1, packed: 2, shipped: 3, delivered: 4, returned: 3, cancelled: 0 };

function confirmCard(o) {
  const L = require('./logic');
  const t = q.get('SELECT * FROM wa_threads WHERE order_id = ? ORDER BY id DESC LIMIT 1', o.id);
  const msgs = t ? q.all("SELECT dir, body, status, created_at FROM wa_messages WHERE thread_id = ? ORDER BY id", t.id) : [];
  const ready = L.whatsappReady();
  const head = `<div class="ot-h"><span class="ot-ic">✓</span><div><b>وكيل التأكيد</b><small>${ready ? 'كيأكد مع الزبون فالواتساب' : 'مازال ما مربوط'}</small></div></div>`;
  if (!msgs.length) return `<div class="card ot">${head}<p class="muted">${ready ? 'مازال ما كاين حتى ميساج مع هاد الزبون.' : 'وكيل التأكيد بالواتساب مازال ما مربوط. هاد الطلبية كيأكدها الفريق.'}</p></div>`;
  const st = { sent: 'تصيفط', draft: 'مسودة', failed: 'ما تصيفطش', not_connected: 'ما تصيفطش، الواتساب مازال ما مربوط', received: '' };
  return `<div class="card ot">${head}<div class="ot-chat">${msgs.map(m => `<div class="ot-m ${m.dir === 'in' ? 'in' : 'out'}">${h(m.body)}<small>${date(m.created_at)}${m.dir === 'out' && st[m.status] ? ' · ' + st[m.status] : ''}</small></div>`).join('')}</div>
  ${t.needs_human ? '<p class="ot-warn">الزبون محتاج يهضر مع واحد من الفريق.</p>' : ''}</div>`;
}

function trackCard(o) {
  const I = require('./integrations');
  const r = RANK[o.status] ?? 0;
  const ev = {};
  for (const e of q.all('SELECT status, created_at FROM order_events WHERE order_id = ? ORDER BY id', o.id)) if (e.status && !ev[e.status]) ev[e.status] = e.created_at;
  ev.new = ev.new || o.created_at;
  const stop = o.status === 'cancelled' ? 'تلغات' : o.status === 'returned' ? 'رجعات' : '';
  return `<div class="card ot"><div class="ot-h"><span class="ot-ic">⇢</span><div><b>تتبع التوصيل</b><small>${I.deliveryConfigured() ? 'مربوط مع شركة التوصيل' : 'التتبع المباشر مع شركة التوصيل مازال ما مربوط'}</small></div></div>
  <ol class="ot-steps">${STEPS.map(([k, l], i) => `<li class="${i <= r && !(stop === 'تلغات' && i > 0) ? 'done' : ''}${i === r && !stop ? ' cur' : ''}"><span></span><b>${l}</b>${ev[k] ? `<small>${date(ev[k])}</small>` : ''}</li>`).join('')}</ol>
  ${stop ? `<p class="ot-warn">الطلبية ${stop}.</p>` : ''}
  <div class="ot-kv"><span>رقم التتبع</span><b dir="ltr">${h(o.tracking_number) || '—'}</b>${o.carrier_status ? `<span>حالة الشركة</span><b>${h(o.carrier_status)}</b>` : ''}</div></div>`;
}

module.exports = { confirmCard, trackCard };
