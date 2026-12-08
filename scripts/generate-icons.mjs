import sharp from "sharp";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Generates every Repeat icon from the single source artwork in assets/logo.webp:
 * PWA icons, favicons, the landing page assets, the Android launcher icons and the
 * Electron installer icon. Run with `bun run icons`.
 */

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const source = resolve(root, "assets/logo.webp");
const pwaDir = resolve(root, "public/icons");
const landingDir = resolve(root, "landing/assets");
const androidRes = resolve(root, "android/app/src/main/res");
const electronDir = resolve(root, "build");

for (const dir of [pwaDir, landingDir, androidRes, electronDir]) mkdirSync(dir, { recursive: true });

/** Trim the transparent margin around the artwork, then normalise it to one square master. */
const trimmed = await sharp(source).trim({ threshold: 10 }).toBuffer({ resolveWithObject: true });
const art = await sharp(trimmed.data)
  .resize(1024, 1024, { fit: "cover" })
  .removeAlpha()
  .png()
  .toBuffer();

/** Background colour read from just inside the artwork's edge, so corners match seamlessly. */
const { data: edge } = await sharp(art)
  .extract({ left: 512, top: Math.round(1024 * 0.06), width: 1, height: 1 })
  .raw()
  .toBuffer({ resolveWithObject: true });
const bg = `#${[edge[0], edge[1], edge[2]].map((value) => value.toString(16).padStart(2, "0")).join("")}`;
console.log(`artwork ${trimmed.info.width}x${trimmed.info.height} → background ${bg}`);

const roundedMask = (size, radiusRatio) =>
  Buffer.from(
    `<svg width="${size}" height="${size}" xmlns="http://www.w3.org/2000/svg">` +
      `<rect width="${size}" height="${size}" rx="${size * radiusRatio}" ry="${size * radiusRatio}" fill="#fff"/></svg>`
  );

const circleMask = (size) =>
  Buffer.from(
    `<svg width="${size}" height="${size}" xmlns="http://www.w3.org/2000/svg">` +
      `<circle cx="${size / 2}" cy="${size / 2}" r="${size / 2}" fill="#fff"/></svg>`
  );

/** Rounded corners with transparency, for use on light surfaces. */
async function transparentIcon(size) {
  return sharp(art)
    .resize(size, size)
    .composite([{ input: roundedMask(size, 0.225), blend: "dest-in" }])
    .png()
    .toBuffer();
}

/** Square tile whose corners are filled with the artwork's own colour (adapts to any mask). */
async function tile(size) {
  const rounded = await transparentIcon(size);
  return sharp({ create: { width: size, height: size, channels: 4, background: bg } })
    .composite([{ input: rounded }])
    .png()
    .toBuffer();
}

/** Artwork inset on a matching background, so launcher masks never clip the arrows. */
async function padded(size, ratio = 0.84) {
  const inner = Math.round(size * ratio);
  const scaled = await tile(inner);
  return sharp({ create: { width: size, height: size, channels: 4, background: bg } })
    .composite([{ input: scaled, top: Math.round((size - inner) / 2), left: Math.round((size - inner) / 2) }])
    .png()
    .toBuffer();
}

async function circular(size) {
  const rounded = await transparentIcon(size);
  return sharp({ create: { width: size, height: size, channels: 4, background: bg } })
    .composite([{ input: rounded, blend: "over" }, { input: circleMask(size), blend: "dest-in" }])
    .png()
    .toBuffer();
}

/** ICO container holding PNG frames; browsers and Windows both read this. */
function ico(frames) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(frames.length, 4);
  const entries = [];
  let offset = 6 + frames.length * 16;
  for (const frame of frames) {
    const entry = Buffer.alloc(16);
    entry[0] = frame.size >= 256 ? 0 : frame.size;
    entry[1] = frame.size >= 256 ? 0 : frame.size;
    entry[2] = 0;
    entry[3] = 0;
    entry.writeUInt16LE(1, 4);
    entry.writeUInt16LE(32, 6);
    entry.writeUInt32LE(frame.data.length, 8);
    entry.writeUInt32LE(offset, 12);
    entries.push(entry);
    offset += frame.data.length;
  }
  return Buffer.concat([header, ...entries, ...frames.map((frame) => frame.data)]);
}

const write = async (path, buffer) => {
  writeFileSync(path, buffer);
  console.log(`wrote ${path.slice(root.length + 1)}`);
};

/* ---------- PWA + browser ---------- */
await write(resolve(pwaDir, "icon-512.png"), await tile(512));
await write(resolve(pwaDir, "icon-192.png"), await tile(192));
await write(resolve(pwaDir, "apple-touch-icon.png"), await tile(180));
await write(resolve(pwaDir, "icon-maskable-512.png"), await padded(512));

const faviconFrames = [];
for (const size of [16, 32, 48, 64]) {
  const data = await tile(size);
  faviconFrames.push({ size, data });
  if (size === 16 || size === 32) await write(resolve(pwaDir, `favicon-${size}.png`), data);
}
await write(resolve(pwaDir, "favicon.ico"), ico(faviconFrames));

/* ---------- landing page ---------- */
await write(resolve(landingDir, "app-icon.png"), await tile(512));
await write(resolve(landingDir, "apple-touch-icon.png"), await tile(180));
await write(resolve(landingDir, "favicon.ico"), ico(faviconFrames));
await write(resolve(landingDir, "favicon-32.png"), await tile(32));

/* ---------- Android launcher ---------- */
const densities = [
  ["mdpi", 48, 108],
  ["hdpi", 72, 162],
  ["xhdpi", 96, 216],
  ["xxhdpi", 144, 324],
  ["xxxhdpi", 192, 432]
];
for (const [density, legacy, adaptive] of densities) {
  const dir = resolve(androidRes, `mipmap-${density}`);
  await write(resolve(dir, "ic_launcher.png"), await tile(legacy));
  await write(resolve(dir, "ic_launcher_round.png"), await circular(legacy));
  await write(resolve(dir, "ic_launcher_foreground.png"), await padded(adaptive));
}

/* ---------- Electron / Windows installer ---------- */
await write(resolve(electronDir, "icon.png"), await tile(512));
const installerFrames = [];
for (const size of [16, 32, 48, 64, 128, 256]) installerFrames.push({ size, data: await tile(size) });
await write(resolve(electronDir, "icon.ico"), ico(installerFrames));
