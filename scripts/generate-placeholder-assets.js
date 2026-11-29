#!/usr/bin/env node
/**
 * Writes simple brand placeholder PNGs (obsidian tile + emerald/violet ring)
 * so `expo prebuild` works before real artwork exists. Pure Node, no deps.
 *   node scripts/generate-placeholder-assets.js
 */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const OUT = path.join(__dirname, '..', 'assets', 'images');

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(size, pixel) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y += 1) {
    raw[y * (size * 4 + 1)] = 0;
    for (let x = 0; x < size; x += 1) {
      const [r, g, b, a] = pixel(x / size, y / size);
      const i = y * (size * 4 + 1) + 1 + x * 4;
      raw[i] = r; raw[i + 1] = g; raw[i + 2] = b; raw[i + 3] = a;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}
const lerp = (a, b, t) => Math.round(a + (b - a) * t);
const violet = [139, 92, 246];
const emerald = [16, 185, 129];
const obsidian = [11, 15, 25];

// Ring whose color sweeps violet → emerald around the circle; `bg` null = transparent.
function ring({ bg, outer = 0.34, inner = 0.22, mono = null }) {
  return (u, v) => {
    const dx = u - 0.5;
    const dy = v - 0.5;
    const d = Math.sqrt(dx * dx + dy * dy);
    const edge = 0.004;
    const coverage = Math.min(1, Math.max(0, (outer - d) / edge)) * Math.min(1, Math.max(0, (d - inner) / edge));
    const t = Math.abs(Math.atan2(dy, dx)) / Math.PI;
    const fg = mono ?? [lerp(violet[0], emerald[0], t), lerp(violet[1], emerald[1], t), lerp(violet[2], emerald[2], t)];
    if (!bg) return [...fg, Math.round(255 * coverage)];
    return [lerp(bg[0], fg[0], coverage), lerp(bg[1], fg[1], coverage), lerp(bg[2], fg[2], coverage), 255];
  };
}

fs.mkdirSync(OUT, { recursive: true });
const files = {
  'icon.png': [1024, ring({ bg: obsidian })],
  'adaptive-icon.png': [1024, ring({ bg: null, outer: 0.26, inner: 0.17 })],
  'splash-icon.png': [512, ring({ bg: null })],
  'notification-icon.png': [96, ring({ bg: null, outer: 0.42, inner: 0.26, mono: [255, 255, 255] })],
  'favicon.png': [48, ring({ bg: obsidian, outer: 0.4, inner: 0.24 })],
};
for (const [name, [size, fn]] of Object.entries(files)) {
  fs.writeFileSync(path.join(OUT, name), png(size, fn));
  console.log('wrote', path.join('assets/images', name));
}
