'use strict';
// كل حساب بائع جديد كيلقا الـ agent AI ديالو واجد: الشات ديالو (/m/assistant) كيبدا برسالة ترحيب، وكيوصلو إشعار.
// المحادثة ديال كل بائع بوحدها (chat_messages.marketer_id)، يعني كل حساب عندو الوكيل ديالو.
const L = require('./logic');
function onSignup(u) {
  if (!u || u.role !== 'marketer') return;
  L.notify(u.id, 'الـ agent AI ديالك واجد', 'غادي يعاونك تطلق أول موديل: التصاور، صفحة البيع والفيديو. ما كيصرف والو حتى توافق.', '/m/assistant');
}
module.exports = { onSignup };
