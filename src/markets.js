'use strict';
// الأسواق: المغرب ودول الخليج. كل منتج عندو سوق، والثمن ديالو بعملة ذلك السوق.
// الحسابات (الرصيد والسحب) كتبقى بالدرهم المغربي: كنحوّلو بسعر الصرف وقت إنشاء الطلبية.
const { q } = require('./db');

const VERTICALS = {
  clothing: 'ملابس',
  cosmetics: 'تجميل وعناية',
  food: 'منتجات غذائية',
  crafts: 'صناعة تقليدية',
  home: 'منزل',
  other: 'أخرى',
};

function all(activeOnly = false) {
  return q.all(`SELECT * FROM markets ${activeOnly ? 'WHERE active = 1' : ''} ORDER BY sort, code`);
}
function get(code) {
  return q.get('SELECT * FROM markets WHERE code = ?', String(code || 'MA').toUpperCase()) || q.get("SELECT * FROM markets WHERE code = 'MA'");
}
function symbol(code, lang) {
  const m = get(code);
  return lang === 'fr' ? m.symbol_fr : m.symbol;
}
// رقم الهاتف بالصيغة المحلية (بلا رمز الدولة)
function localPhone(phone, code) {
  const m = get(code);
  let p = String(phone || '').replace(/[^\d+]/g, '');
  if (p.startsWith('+')) p = p.slice(1);
  if (p.startsWith('00')) p = p.slice(2);
  if (p.startsWith(m.phone_cc)) p = p.slice(m.phone_cc.length);
  if (m.code === 'MA' && /^[5-7]\d{8}$/.test(p)) p = '0' + p;
  if (['AE', 'SA'].includes(m.code) && /^5\d{8}$/.test(p)) p = '0' + p;
  return p;
}
function phoneOk(phone, code) {
  return new RegExp(get(code).phone_re).test(localPhone(phone, code));
}
// الرقم الدولي بلا + (للبيكسل والواتساب)
function intlPhone(phone, code) {
  const m = get(code);
  return m.phone_cc + localPhone(phone, code).replace(/^0/, '');
}
function cities(code) {
  return q.all('SELECT * FROM cities WHERE active = 1 AND market = ? ORDER BY name', String(code || 'MA').toUpperCase());
}
function placeholder(code) {
  return ({ MA: '06 00 00 00 00', AE: '05X XXX XXXX', SA: '05X XXX XXXX', KW: 'XXXX XXXX', QA: 'XXXX XXXX', OM: 'XXXX XXXX', BH: 'XXXX XXXX' })[get(code).code] || '';
}

module.exports = { VERTICALS, all, get, symbol, localPhone, phoneOk, intlPhone, cities, placeholder };
