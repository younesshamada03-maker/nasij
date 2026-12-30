'use strict';
// النسخة الاحتياطية ديال قاعدة البيانات:
// - كل نهار: نسخة نظيفة (VACUUM INTO) فـ DATA_DIR/backups، كنخليو آخر 3.
// - إلا كان BACKUP_S3_BUCKET (bucket خاص، ماشي عمومي) فـ Render: النسخة كتطلع حتى لتماك، برا السيرفر.
// - الإدارة تقدر تحمل نسخة دابا من /admin/backup.
const fs = require('node:fs');
const path = require('node:path');
const { db, DATA_DIR, setSetting, audit } = require('./db');

const DIR = path.join(DATA_DIR, 'backups');
const KEEP = 3;

function snapshot(file) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  if (fs.existsSync(file)) fs.unlinkSync(file);
  db.exec(`VACUUM INTO '${file.replace(/'/g, "''")}'`);
  return file;
}

function prune() {
  const files = fs.readdirSync(DIR).filter(f => /^platform-\d{4}-\d{2}-\d{2}\.db$/.test(f)).sort();
  for (const f of files.slice(0, Math.max(0, files.length - KEEP))) fs.unlinkSync(path.join(DIR, f));
}

async function offsite(file) {
  const bucket = (process.env.BACKUP_S3_BUCKET || '').trim();
  if (!bucket) return null;
  const S = require('./storage');
  if (!S.s3Enabled()) return null;
  const prev = process.env.S3_BUCKET;
  process.env.S3_BUCKET = bucket;
  try { await S.s3Put(`backups/${path.basename(file)}`, fs.readFileSync(file), 'application/octet-stream'); return bucket; }
  finally { process.env.S3_BUCKET = prev; }
}

async function daily() {
  const file = path.join(DIR, `platform-${new Date().toISOString().slice(0, 10)}.db`);
  try {
    snapshot(file);
    prune();
    let where = 'السيرفر';
    try { if (await offsite(file)) where = 'السيرفر + التخزين برا'; } catch (e) { console.error('backup offsite', e.message); }
    const size = fs.statSync(file).size;
    setSetting('last_backup', JSON.stringify({ at: new Date().toISOString(), file: path.basename(file), size, where }));
    audit('system', 'backup', JSON.stringify({ file: path.basename(file), size, where }));
  } catch (e) { console.error('backup', e.message); }
}

// نسخة ملي كيطلع السيرفر (يعني قبل ما الكود الجديد يخدم بالداتا): كنخليو آخر 3
function bootSnapshot() {
  try {
    const f = path.join(DIR, `deploy-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.db`);
    snapshot(f);
    const files = fs.readdirSync(DIR).filter(x => /^deploy-.*\.db$/.test(x)).sort();
    for (const x of files.slice(0, Math.max(0, files.length - KEEP))) fs.unlinkSync(path.join(DIR, x));
    audit('system', 'backup', JSON.stringify({ file: path.basename(f), size: fs.statSync(f).size, where: 'deploy' }));
  } catch (e) { console.error('backup boot', e.message); }
}

function start() {
  bootSnapshot();
  setTimeout(daily, 60e3).unref?.();
  setInterval(daily, 24 * 3600e3).unref?.();
}

module.exports = { start, bootSnapshot, daily, snapshot, DIR };
