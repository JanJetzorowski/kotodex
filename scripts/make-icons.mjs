// Generates the PWA icons (PNG) without any image library: dark tile, red disc, open ensō ring.
// Run: npm run icons
import { mkdirSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const OUT = new URL('../public/icons/', import.meta.url);
mkdirSync(OUT, { recursive: true });

const BG_TOP = [0x1d, 0x1d, 0x29];
const BG_BOTTOM = [0x10, 0x10, 0x16];
const RED = [0xff, 0x5a, 0x6e];
const WHITE = [0xf2, 0xf2, 0xf6];

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(size, pixel) {
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      const [r, g, b, a] = pixel(x, y);
      const o = y * (size * 4 + 1) + 1 + x * 4;
      raw[o] = r; raw[o + 1] = g; raw[o + 2] = b; raw[o + 3] = a;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0)),
  ]);
}
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

/** Colour at normalised coords (0..1); scale < 1 shrinks the motif (maskable safe zone). */
function sample(u, v, scale) {
  let col = mix(BG_TOP, BG_BOTTOM, v);
  const dx = (u - 0.5) / scale, dy = (v - 0.5) / scale;
  const r = Math.hypot(dx, dy);
  const ang = (Math.atan2(dy, dx) * 180) / Math.PI; // -180..180, 0 = right, -90 = top
  if (r < 0.25) col = RED;
  const inGap = ang > -75 && ang < -30;
  if (r > 0.33 && r < 0.385 && !inGap) col = WHITE;
  return col;
}

function render(size, scale) {
  const SS = 4;
  return png(size, (x, y) => {
    let acc = [0, 0, 0];
    for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
      const c = sample((x + (sx + 0.5) / SS) / size, (y + (sy + 0.5) / SS) / size, scale);
      acc = acc.map((v, i) => v + c[i]);
    }
    return [...acc.map((v) => Math.round(v / (SS * SS))), 255];
  });
}

const files = {
  'icon-192.png': render(192, 1),
  'icon-512.png': render(512, 1),
  'icon-maskable-512.png': render(512, 0.8),
  'apple-touch-icon.png': render(180, 1),
};
for (const [name, buf] of Object.entries(files)) writeFileSync(new URL(name, OUT), buf);

// Ring arc endpoints for the SVG favicon (same geometry, radius 0.3575 of 64px).
const R = 0.3575 * 64, C = 32;
const p = (deg) => [C + R * Math.cos((deg * Math.PI) / 180), C + R * Math.sin((deg * Math.PI) / 180)].map((n) => n.toFixed(2));
const [x1, y1] = p(-30), [x2, y2] = p(-75);
writeFileSync(new URL('favicon.svg', OUT), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1d1d29"/><stop offset="1" stop-color="#101016"/></linearGradient></defs>
  <rect width="64" height="64" rx="14" fill="url(#g)"/>
  <circle cx="32" cy="32" r="16" fill="#ff5a6e"/>
  <path d="M${x1} ${y1} A${R.toFixed(2)} ${R.toFixed(2)} 0 1 1 ${x2} ${y2}" fill="none" stroke="#f2f2f6" stroke-width="3.5"/>
</svg>
`);
console.log('icons written:', Object.keys(files).join(', '), '+ favicon.svg');
