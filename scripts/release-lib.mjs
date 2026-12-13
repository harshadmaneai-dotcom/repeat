// Pure helpers for scripts/release.mjs. No filesystem, no network: easy to unit test.

export function parseVersion(version) {
  return String(version)
    .replace(/^v/i, "")
    .split(/[.+-]/)
    .map((part) => Number.parseInt(part, 10) || 0);
}

export function compareVersions(a, b) {
  const left = parseVersion(a);
  const right = parseVersion(b);
  for (let index = 0; index < Math.max(left.length, right.length); index += 1) {
    const diff = (left[index] ?? 0) - (right[index] ?? 0);
    if (diff !== 0) return diff > 0 ? 1 : -1;
  }
  return 0;
}

export function normalizeVersion(version) {
  return String(version).trim().replace(/^v/i, "");
}

export function bumpPatch(version) {
  const parts = parseVersion(version);
  while (parts.length < 3) parts.push(0);
  parts[0] = parts[0] ?? 0;
  parts[1] = parts[1] ?? 0;
  parts[2] = (parts[2] ?? 0) + 1;
  return parts.slice(0, 3).join(".");
}

export function highestVersion(versions) {
  return versions
    .map(normalizeVersion)
    .filter((version) => /^\d+(\.\d+)*$/.test(version))
    .sort(compareVersions)
    .pop() ?? null;
}

/**
 * Versions already used are recorded as `v*` tags. A retry of a failed release
 * finds its tag on HEAD and reuses that number; a new commit gets the next patch.
 */
export function chooseVersion({ tags = [], packageVersion, manifestVersion = null, headTags = [], override = null }) {
  if (override) return { version: normalizeVersion(override), reused: false, reason: "RELEASE_VERSION override" };
  const head = highestVersion(headTags);
  if (head) return { version: head, reused: true, reason: `tag v${head} already points at this commit` };
  const base = highestVersion([packageVersion, manifestVersion, ...tags].filter(Boolean)) ?? "0.0.0";
  return { version: bumpPatch(base), reused: false, reason: `next patch after ${base}` };
}

export function readGradleVersion(gradleText) {
  const code = gradleText.match(/versionCode\s+(\d+)/);
  const name = gradleText.match(/versionName\s+"([^"]+)"/);
  if (!code || !name) throw new Error("android/app/build.gradle has no versionCode / versionName.");
  return { versionCode: Number(code[1]), versionName: name[1] };
}

/** Bump the Android version code by one and set the release version name. */
export function bumpGradle(gradleText, { version, fromVersionCode = null, versionCode = null }) {
  const current = readGradleVersion(gradleText);
  const nextCode = versionCode ?? (fromVersionCode ?? current.versionCode) + 1;
  return gradleText
    .replace(/versionCode\s+\d+/, `versionCode ${nextCode}`)
    .replace(/versionName\s+"[^"]+"/, `versionName "${version}"`);
}

export function buildManifest(previous, { version, releasedAt, notes, minimumVersion = "1.0.0", android, desktop, web }) {
  const channel = previous?.channel ?? "stable";
  return {
    app: "repeat",
    channel,
    latest: { version, releasedAt, minVersion: previous?.latest?.minVersion ?? minimumVersion, notes },
    platforms: {
      ...(android ? { android: { version, releasedAt, versionCode: android.versionCode, url: android.url, sha256: android.sha256, size: android.size, notes } } : {}),
      ...(desktop ? { desktop: { version, releasedAt, url: desktop.url, sha256: desktop.sha256, size: desktop.size, notes } } : {}),
      ...(web ? { web: { version, releasedAt, notes } } : {})
    }
  };
}

/** Release notes from commit subjects, newest first, plus the data-safety line. */
export function notesFromCommits(subjects, limit = 5) {
  const seen = new Set();
  const notes = [];
  for (const subject of subjects) {
    const text = String(subject).trim();
    if (!text) continue;
    if (/^chore\(release\)/i.test(text) || /^merge /i.test(text) || text.includes("[skip release]")) continue;
    const line = text.replace(/\s+/g, " ").replace(/\.$/, "");
    const key = line.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    notes.push(line.endsWith(".") ? line : `${line}.`);
    if (notes.length >= limit) break;
  }
  if (notes.length === 0) notes.push("Small fixes and improvements.");
  notes.push("Your existing data is kept. Updates install over the old app.");
  return notes;
}

export function formatReleaseDate(date = new Date()) {
  const day = String(date.getUTCDate());
  const month = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][date.getUTCMonth()];
  return `${day} ${month} ${date.getUTCFullYear()}`;
}

/**
 * The landing page repeats the version in download links, the "What's new"
 * chip, the release date and the notes list. Replace only those spots.
 */
export function rewriteLanding(html, { oldVersion, newVersion, notes, date }) {
  if (!html.includes(oldVersion)) {
    throw new Error(`landing/index.html does not mention ${oldVersion}; refusing to rewrite it.`);
  }
  let out = html.replaceAll(oldVersion, newVersion);
  out = out.replace(/(<span class="chip">What's new · v[^<]+<\/span>\s*<span class="chip">)[^<]*(<\/span>)/, `$1${date}$2`);
  out = out.replace(
    /(<ul style="margin: 10px 0 0; padding-left: 18px; font-size: 13px; line-height: 1\.7; color: rgba\(244, 244, 245, 0\.5\)">)[\s\S]*?(<\/ul>)/,
    `$1\n${notes.map((note) => `                  <li>${note}</li>`).join("\n")}\n                $2`
  );
  return out;
}

export function latestYmlVersion(text) {
  const match = String(text).match(/^version:\s*(\S+)/m);
  return match ? normalizeVersion(match[1]) : null;
}
