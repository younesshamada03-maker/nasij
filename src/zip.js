'use strict';
// ملف ZIP بسيط (بدون ضغط) يكتب الملفات واحداً تلو الآخر دون تحميلها كاملة في الذاكرة
const fs = require('node:fs');

const TABLE = new Int32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; return c; });
function crcFile(path) {
  return new Promise((res, rej) => {
    let crc = -1;
    fs.createReadStream(path).on('data', b => { for (let i = 0; i < b.length; i++) crc = TABLE[(crc ^ b[i]) & 0xff] ^ (crc >>> 8); })
      .on('end', () => res((crc ^ -1) >>> 0)).on('error', rej);
  });
}

async function streamZip(res, files) {
  const central = [];
  let offset = 0;
  const write = buf => new Promise(r => { offset += buf.length; res.write(buf) ? r() : res.once('drain', r); });
  const now = new Date();
  const dosTime = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  const dosDate = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  const dos = (dosDate << 16 | dosTime) >>> 0;
  for (const f of files) {
    const name = Buffer.from(f.name, 'utf8');
    const size = fs.statSync(f.path).size;
    const crc = await crcFile(f.path);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(0x0800, 6); local.writeUInt16LE(0, 8);
    local.writeUInt32LE(dos, 10); local.writeUInt32LE(crc, 14); local.writeUInt32LE(size, 18); local.writeUInt32LE(size, 22);
    local.writeUInt16LE(name.length, 26); local.writeUInt16LE(0, 28);
    const start = offset;
    await write(Buffer.concat([local, name]));
    for await (const chunk of fs.createReadStream(f.path)) await write(chunk);
    const c = Buffer.alloc(46);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(0x0800, 8); c.writeUInt16LE(0, 10);
    c.writeUInt32LE(dos, 12); c.writeUInt32LE(crc, 16); c.writeUInt32LE(size, 20); c.writeUInt32LE(size, 24); c.writeUInt16LE(name.length, 28);
    c.writeUInt32LE(start, 42);
    central.push(Buffer.concat([c, name]));
  }
  const cd = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(offset, 16);
  const tailStart = offset;
  await write(cd);
  end.writeUInt32LE(tailStart, 16);
  await write(end);
  res.end();
}

module.exports = { streamZip };
