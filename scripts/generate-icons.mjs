import sharp from "sharp";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Generates every Repeat icon from the single source artwork in assets/logo.webp:
 * PWA icons, favicons, the landing page assets, the Android launcher icons and the
 * Electron installer icon. Run with `bun run icons`.
 *
 * The mark is a violet ribbon on a transparent background, so every tile is the app's
 * own dark surface with the mark centred. That keeps the icon readable on light and
 * dark launchers.
 */

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const source = resolve(root, "assets/logo.webp");
const pwaDir = resolve(root, "public/icons");
const landingDir = resolve(root, "landing/assets");
const androidRes = resolve(root, "android/app/src/main/res");
const electronDir = resolve(root, "build");

const BG = "#151517";

for (const dir of [pwaDir, landingDir, androidRes, electronDir]) mkdirSync(dir, { recursive: true });

/** Trim the empty margin, keep the alpha channel, and normalise to one square master. */
const master = await sharp(source).trim({ threshold: 10 }).png().toBuffer({ resolveWithObject: true });
console.log(`artwork ${master.info.width}x${master.info.height} → tile ${BG}`);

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

/** The mark, inset on the dark tile so the ribbon never touches the edge. */
async function mark(size, ratio) {
  const inner = Math.round(size * ratio);
  return sharp(master.data)
    .resize(inner, inner, { fit: "inside", background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png()
    .toBuffer();
}

/** Rounded tile with transparency at the corners. */
async function tile(size, ratio = 0.78) {
  return sharp({ create: { width: size, height: size, channels: 4, background: BG } })
    .composite([
      { input: await mark(size, ratio), gravity: "center" },
      { input: roundedMask(size, 0.225), blend: "dest-in" }
    ])
    .png()
    .toBuffer();
}

/** Full-bleed square for launcher masks: no rounding, more breathing room. */
async function padded(size, ratio = 0.62) {
  return sharp({ create: { width: size, height: size, channels: 4, background: BG } })
    .composite([{ input: await mark(size, ratio), gravity: "center" }])
    .png()
    .toBuffer();
}

async function circular(size, ratio = 0.72) {
  return sharp({ create: { width: size, height: size, channels: 4, background: BG } })
    .composite([
      { input: await mark(size, ratio), gravity: "center" },
      { input: circleMask(size), blend: "dest-in" }
    ])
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

/**
 * Guard against a blank tile: the mark must cover a good part of every icon. A
 * silent failure here used to ship an empty dark square as the app icon.
 */
async function assertMark(path) {
  const { data, info } = await sharp(path).raw().toBuffer({ resolveWithObject: true });
  let markPixels = 0;
  for (let i = 0; i < data.length; i += info.channels) {
    if (data[i + 3] < 8) continue;
    const diff = Math.abs(data[i] - 21) + Math.abs(data[i + 1] - 21) + Math.abs(data[i + 2] - 23);
    if (diff > 6) markPixels += 1;
  }
  const share = markPixels / (info.width * info.height);
  if (share < 0.1) throw new Error(`${path.slice(root.length + 1)} has no visible mark (${(share * 100).toFixed(1)}%)`);
  console.log(`ok ${path.slice(root.length + 1)} (${(share * 100).toFixed(0)}% mark)`);
}

/* ---------- PWA + browser ---------- */
await write(resolve(pwaDir, "icon-512.png"), await tile(512));
await write(resolve(pwaDir, "icon-192.png"), await tile(192));
await write(resolve(pwaDir, "apple-touch-icon.png"), await tile(180));
await write(resolve(pwaDir, "icon-maskable-512.png"), await padded(512));

const faviconFrames = [];
for (const size of [16, 32, 48, 64]) {
  const data = await tile(size, 0.84);
  faviconFrames.push({ size, data });
  if (size === 16 || size === 32) await write(resolve(pwaDir, `favicon-${size}.png`), data);
}
await write(resolve(pwaDir, "favicon.ico"), ico(faviconFrames));

/* ---------- landing page ---------- */
await write(resolve(landingDir, "app-icon.png"), await tile(512));
await write(resolve(landingDir, "apple-touch-icon.png"), await tile(180));
await write(resolve(landingDir, "favicon.ico"), ico(faviconFrames));
await write(resolve(landingDir, "favicon-32.png"), await tile(32, 0.84));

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
for (const size of [16, 32, 48, 64, 128, 256]) installerFrames.push({ size, data: await tile(size, 0.82) });
const installerIco = ico(installerFrames);
await write(resolve(electronDir, "icon.ico"), installerIco);
/* NSIS reads these two by default; without them the setup .exe shows no logo. */
await write(resolve(electronDir, "installerIcon.ico"), installerIco);
await write(resolve(electronDir, "installerHeaderIcon.ico"), installerIco);

/* ---------- Verify every shipped icon carries the mark ---------- */
for (const path of [
  resolve(pwaDir, "icon-512.png"),
  resolve(pwaDir, "icon-192.png"),
  resolve(pwaDir, "apple-touch-icon.png"),
  resolve(pwaDir, "icon-maskable-512.png"),
  resolve(pwaDir, "favicon-32.png"),
  resolve(landingDir, "app-icon.png"),
  resolve(landingDir, "favicon-32.png"),
  resolve(androidRes, "mipmap-xxxhdpi/ic_launcher.png"),
  resolve(androidRes, "mipmap-xxxhdpi/ic_launcher_round.png"),
  resolve(androidRes, "mipmap-xxxhdpi/ic_launcher_foreground.png"),
  resolve(electronDir, "icon.png")
]) await assertMark(path);
