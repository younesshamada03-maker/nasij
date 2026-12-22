// رقم نسخة للملفات الثابتة حتى لا يبقى المتصفح على CSS/JS قديم بعد كل تحديث
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const h = crypto.createHash('md5');
for (const f of ['style.css', 'app.js', 'home.css', 'home.js', 'home-aff.css']) { try { h.update(fs.readFileSync(path.join(__dirname, '..', 'public', f))); } catch {} }
module.exports = h.digest('hex').slice(0, 8);
