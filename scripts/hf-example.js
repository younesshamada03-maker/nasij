'use strict';
// مثال: node scripts/hf-example.js
// كيقرا HF_CREDENTIALS من البيئة (ولا من .env.local إلا كان موجود، وهو مستثنى من Git). ما كيطبعش المفتاح.
const fs = require('node:fs'), path = require('node:path');
const envFile = path.join(__dirname, '..', '.env.local');
if (fs.existsSync(envFile) && typeof process.loadEnvFile === 'function') process.loadEnvFile(envFile);
const { seedanceTest, SEEDANCE_TEST } = require('../src/hfsdk');
(async () => {
  console.log('Higgsfield:', SEEDANCE_TEST.endpoint, JSON.stringify(SEEDANCE_TEST.input));
  const r = await seedanceTest();
  if (r.ok) { console.log('completed', r.request_id); console.log('video url:', r.url); }
  else { console.error('NOT completed:', r.status, r.request_id || '', r.msg); process.exitCode = 1; }
})();
