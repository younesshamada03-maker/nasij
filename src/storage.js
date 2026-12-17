'use strict';
// التخزين: الصور والفيديوهات الكبيرة تُخزَّن خارج الخادم عندما تكون مفاتيح S3 موجودة
// (Cloudflare R2 أو Amazon S3 أو Backblaze B2 أو أي خدمة متوافقة مع S3).
// بدونها تُحفظ على قرص الخادم (DATA_DIR/uploads).
// المتغيرات: S3_ENDPOINT, S3_BUCKET, S3_ACCESS_KEY, S3_SECRET, S3_REGION (اختياري), S3_PUBLIC_URL (رابط عام للملفات)
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { q, DATA_DIR, setting } = require('./db');

const UP = path.join(DATA_DIR, 'uploads');
const env = k => (process.env[k] || '').trim();

function s3Enabled() { return !!(env('S3_ENDPOINT') && env('S3_BUCKET') && env('S3_ACCESS_KEY') && env('S3_SECRET')); }

const sha256 = b => crypto.createHash('sha256').update(b).digest('hex');
const hmac = (k, d) => crypto.createHmac('sha256', k).update(d).digest();

// رفع ملف إلى S3 بتوقيع AWS Signature V4 (بدون مكتبات خارجية)
async function s3Put(key, body, contentType) {
  const endpoint = new URL(env('S3_ENDPOINT'));
  const bucket = env('S3_BUCKET'), region = env('S3_REGION') || 'auto';
  const host = endpoint.host;
  const encKey = key.split('/').map(encodeURIComponent).join('/');
  const canonicalUri = `/${bucket}/${encKey}`;
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const day = amzDate.slice(0, 8);
  const payloadHash = sha256(body);
  const headers = { host, 'x-amz-content-sha256': payloadHash, 'x-amz-date': amzDate, 'content-type': contentType || 'application/octet-stream' };
  const signed = Object.keys(headers).sort();
  const canonical = ['PUT', canonicalUri, '', signed.map(k => `${k}:${headers[k]}\n`).join(''), signed.join(';'), payloadHash].join('\n');
  const scope = `${day}/${region}/s3/aws4_request`;
  const toSign = ['AWS4-HMAC-SHA256', amzDate, scope, sha256(canonical)].join('\n');
  let k = hmac('AWS4' + env('S3_SECRET'), day);
  k = hmac(k, region); k = hmac(k, 's3'); k = hmac(k, 'aws4_request');
  const sig = crypto.createHmac('sha256', k).update(toSign).digest('hex');
  const auth = `AWS4-HMAC-SHA256 Credential=${env('S3_ACCESS_KEY')}/${scope}, SignedHeaders=${signed.join(';')}, Signature=${sig}`;
  const res = await fetch(`${endpoint.protocol}//${host}${canonicalUri}`, { method: 'PUT', headers: { ...headers, Authorization: auth }, body });
  if (!res.ok) throw new Error(`فشل رفع الملف إلى التخزين (${res.status})`);
  const pub = env('S3_PUBLIC_URL').replace(/\/$/, '');
  return pub ? `${pub}/${encKey}` : null;
}

function extFor(mime, name) {
  const fromName = path.extname(name || '').toLowerCase();
  if (/^\.[a-z0-9]{2,5}$/.test(fromName)) return fromName;
  return ({ 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'image/gif': '.gif', 'video/mp4': '.mp4', 'video/quicktime': '.mov', 'video/webm': '.webm' })[mime] || '';
}

// يحفظ ملفاً ويُرجع سجل asset. body: Buffer أو مسار ملف محلي
async function saveAsset({ ownerId, kind, source = 'upload', body, filePath, mime, originalName }) {
  const key = crypto.randomBytes(16).toString('hex');
  const name = `${key}${extFor(mime, originalName)}`;
  let file = null, url = null, size = 0;
  if (s3Enabled()) {
    const buf = body || fs.readFileSync(filePath);
    size = buf.length;
    url = await s3Put(`media/${name}`, buf, mime);
    if (!url) { fs.writeFileSync(path.join(UP, name), buf); file = name; } // بدون رابط عام نحتفظ بنسخة محلية
    if (filePath) fs.rmSync(filePath, { force: true });
  } else if (filePath) {
    fs.renameSync(filePath, path.join(UP, name)); file = name; size = fs.statSync(path.join(UP, name)).size;
  } else {
    fs.writeFileSync(path.join(UP, name), body); file = name; size = body.length;
  }
  const r = q.run('INSERT INTO assets(owner_id, key, kind, source, file, url, mime, size, original_name) VALUES (?,?,?,?,?,?,?,?,?)',
    ownerId || null, key, kind, source, file, url, mime || '', size, originalName || '');
  return q.get('SELECT * FROM assets WHERE id = ?', Number(r.lastInsertRowid));
}

// تحميل ملف من رابط خارجي (نتيجة الذكاء الاصطناعي) وحفظه عندنا
async function saveFromUrl({ ownerId, kind, source, url }) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`تعذر تحميل الملف الناتج (${res.status})`);
  const len = Number(res.headers.get('content-length') || 0);
  if (len > 500 * 1024 * 1024) throw new Error('الملف الناتج كبير جداً');
  const buf = Buffer.from(await res.arrayBuffer());
  const mime = (res.headers.get('content-type') || '').split(';')[0];
  return saveAsset({ ownerId, kind, source, body: buf, mime, originalName: path.basename(new URL(url).pathname) });
}

// ───────── روابط عامة ─────────
function secret() { return setting('api_token') + '|media'; }
function sign(s) { return crypto.createHmac('sha256', secret()).update(String(s)).digest('hex').slice(0, 24); }
function publicBase(req) {
  const p = env('PUBLIC_URL').replace(/\/$/, '');
  if (p) return p;
  return req ? `${req.protocol}://${req.get('host')}` : '';
}
// رابط عام لملف من مكتبة المنتج (creatives) — موقّع حتى لا تُفتح ملفات منتجات أخرى بالتخمين
function creativeUrl(id, req) { return `${publicBase(req)}/media/c/${id}/${sign('c' + id)}`; }
function assetUrl(a, req) {
  if (!a) return '';
  if (a.url) return a.url;
  return `${publicBase(req)}/media/a/${a.key}`;
}
// مسار نسبي للعرض داخل الصفحة نفسها
function assetSrc(a) { return a ? (a.url || `/media/a/${a.key}`) : ''; }
function creativeSrc(id) { return `/media/c/${id}/${sign('c' + id)}`; }

module.exports = { s3Enabled, saveAsset, saveFromUrl, sign, creativeUrl, assetUrl, assetSrc, creativeSrc, publicBase, UP };
