// Draws the app icon (thief face with a gold loot moon) without any image library.
import zlib from 'node:zlib';
import fs from 'node:fs';
const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (b) => { let c = 0xffffffff; for (const v of b) c = crcT[(c ^ v) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (t, d) => { const l = Buffer.alloc(4), c = Buffer.alloc(4), td = Buffer.concat([Buffer.from(t), d]); l.writeUInt32BE(d.length); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
const el = (x, y, cx, cy, rx, ry) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 < 1;
function color(x, y) {
  if (el(x, y, .4, .475, .035, .035) || el(x, y, .6, .475, .035, .035)) return [20, 20, 32];
  if (el(x, y, .4, .47, .075, .06) || el(x, y, .6, .47, .075, .06)) return [255, 255, 255];
  if (el(x, y, .5, .5, .24, .26)) { if (y < .37) return y > .325 ? [216, 50, 63] : [44, 46, 62]; if (y < .56) return [27, 28, 38]; return [240, 196, 154]; }
  if (el(x, y, .5, .98, .36, .27)) return Math.floor(y * 22) % 2 ? [232, 230, 238] : [34, 35, 47];
  if (el(x, y, .5, .47, .37, .37)) return [255, 212, 94];
  return [22 + 40 * (1 - y), 18 + 8 * (1 - y), 44 + 40 * (1 - y)];
}
for (const n of [192, 512]) {
  const raw = Buffer.alloc(n * (n * 3 + 1));
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const s = [0, 0, 0]; for (const dx of [.2, .5, .8]) for (const dy of [.2, .5, .8]) color((x + dx) / n, (y + dy) / n).forEach((v, i) => (s[i] += v / 9)); for (let i = 0; i < 3; i++) raw[y * (n * 3 + 1) + 1 + x * 3 + i] = s[i]; }
  const h = Buffer.alloc(13); h.writeUInt32BE(n); h.writeUInt32BE(n, 4); h[8] = 8; h[9] = 2;
  fs.writeFileSync(new URL(`../web/icon-${n}.png`, import.meta.url), Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', h), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]));
}
