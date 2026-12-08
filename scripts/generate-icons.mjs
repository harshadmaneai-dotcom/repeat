import { deflateSync } from "node:zlib";
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = resolve(root, "public/icons");
mkdirSync(outDir, { recursive: true });

const crcTable = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const typeBuffer = Buffer.from(type, "ascii");
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuffer, data])));
  return Buffer.concat([length, typeBuffer, data, crc]);
}

function encodePng(width, height, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y += 1) {
    raw[y * (stride + 1)] = 0;
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0))
  ]);
}

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (edge0, edge1, x) => {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
};

function drawIcon(size, { maskable = false } = {}) {
  const buffer = Buffer.alloc(size * size * 4);
  const radius = maskable ? 0 : size * 0.23;
  const scale = maskable ? 0.86 : 1;
  const ringRadius = size * 0.3 * scale;
  const thickness = Math.max(2, size * 0.062 * scale);
  const dotRadius = size * 0.095 * scale;
  const cx = size / 2;
  const cy = size / 2;
  const startAngle = -Math.PI / 2;
  const sweep = Math.PI * 1.62;

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const px = x + 0.5;
      const py = y + 0.5;
      let alpha = 255;
      if (radius > 0) {
        const dx = Math.max(Math.abs(px - cx) - (size / 2 - radius), 0);
        const dy = Math.max(Math.abs(py - cy) - (size / 2 - radius), 0);
        alpha = Math.round(255 * (1 - smooth(radius - 1, radius + 1, Math.hypot(dx, dy))));
      }
      const glow = Math.max(0, 1 - Math.hypot(px - size * 0.8, py - size * 0.16) / (size * 0.85));
      let r = mix(21, 9, glow);
      let g = mix(21, 64, glow);
      let b = mix(24, 52, glow);
      const dist = Math.hypot(px - cx, py - cy);
      const angle = Math.atan2(py - cy, px - cx);
      let delta = angle - startAngle;
      while (delta < 0) delta += Math.PI * 2;
      const onArc = delta <= sweep ? 1 : 0;
      const ring = onArc * (1 - smooth(thickness / 2 - 1.2, thickness / 2 + 1.2, Math.abs(dist - ringRadius)));
      const dot = 1 - smooth(dotRadius - 1.2, dotRadius + 1.2, dist);
      const teal = Math.max(ring, dot);
      if (teal > 0) {
        r = mix(r, 46, teal);
        g = mix(g, 230, teal);
        b = mix(b, 182, teal);
      }
      const index = (y * size + x) * 4;
      buffer[index] = Math.round(r);
      buffer[index + 1] = Math.round(g);
      buffer[index + 2] = Math.round(b);
      buffer[index + 3] = alpha;
    }
  }
  return encodePng(size, size, buffer);
}

const targets = [
  ["icon-512.png", 512, {}],
  ["icon-192.png", 192, {}],
  ["apple-touch-icon.png", 180, {}],
  ["icon-maskable-512.png", 512, { maskable: true }]
];

for (const [name, size, options] of targets) {
  writeFileSync(resolve(outDir, name), drawIcon(size, options));
  console.log(`wrote public/icons/${name}`);
}
