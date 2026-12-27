'use strict';
// الملفات اللي كيطلعو الناس: غير التصاور والفيديو والصوت المعروفين.
// الامتداد كيتاخد من النوع المقبول، ماشي من سمية الملف، باش حتى ملف ما يتسماش .html ولا .svg.
const EXT = {
  'image/jpeg': '.jpg', 'image/jpg': '.jpg', 'image/pjpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'image/gif': '.gif',
  'image/heic': '.heic', 'image/heif': '.heif',
  'video/mp4': '.mp4', 'video/quicktime': '.mov', 'video/webm': '.webm', 'video/3gpp': '.3gp', 'video/x-m4v': '.m4v',
  'audio/mpeg': '.mp3', 'audio/mp4': '.m4a', 'audio/x-m4a': '.m4a', 'audio/aac': '.aac', 'audio/ogg': '.ogg', 'audio/webm': '.weba', 'audio/wav': '.wav', 'audio/x-wav': '.wav',
  'application/pdf': '.pdf',
};
const SAFE_EXT = new Set(Object.values(EXT).concat(['.jpeg']));
const extFor = mime => EXT[String(mime || '').toLowerCase()] || '';
// filter: نوع مقبول وغير من العائلات المسموحة
const okMime = (mime, re) => !!extFor(mime) && (!re || re.test(String(mime)));
module.exports = { extFor, okMime, SAFE_EXT };
