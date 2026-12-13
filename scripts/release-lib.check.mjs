import test from "node:test";
import assert from "node:assert/strict";
import {
  bumpGradle,
  bumpPatch,
  buildManifest,
  chooseVersion,
  compareVersions,
  formatReleaseDate,
  latestYmlVersion,
  notesFromCommits,
  readGradleVersion,
  rewriteLanding
} from "./release-lib.mjs";

test("compareVersions orders numeric parts", () => {
  assert.equal(compareVersions("1.0.10", "1.0.9"), 1);
  assert.equal(compareVersions("v1.0.10", "1.0.10"), 0);
  assert.equal(compareVersions("1.1.0", "1.0.99"), 1);
});

test("bumpPatch adds one to the patch part", () => {
  assert.equal(bumpPatch("1.0.10"), "1.0.11");
  assert.equal(bumpPatch("2.3"), "2.3.1");
});

test("chooseVersion reuses the tag on HEAD so a retry keeps its version", () => {
  const chosen = chooseVersion({
    tags: ["1.0.10", "1.0.11"],
    packageVersion: "1.0.10",
    manifestVersion: "1.0.10",
    headTags: ["1.0.11"]
  });
  assert.deepEqual(chosen, { version: "1.0.11", reused: true, reason: "tag v1.0.11 already points at this commit" });
});

test("chooseVersion raises a patch when the commit is new", () => {
  const chosen = chooseVersion({ tags: ["1.0.10"], packageVersion: "1.0.10", manifestVersion: "1.0.10", headTags: [] });
  assert.equal(chosen.version, "1.0.11");
  assert.equal(chosen.reused, false);
});

test("bumpGradle increments versionCode and sets versionName", () => {
  const gradle = `defaultConfig {\n        versionCode 11\n        versionName "1.0.10"\n}`;
  const next = bumpGradle(gradle, { version: "1.0.11" });
  assert.deepEqual(readGradleVersion(next), { versionCode: 12, versionName: "1.0.11" });
});

test("buildManifest keeps the channel and writes all platforms", () => {
  const previous = { channel: "stable", latest: { minVersion: "1.0.0" } };
  const manifest = buildManifest(previous, {
    version: "1.0.11",
    releasedAt: "2026-12-13",
    notes: ["Fix the timer."],
    android: { versionCode: 12, url: "https://example.test/kivo-1.0.11.apk", sha256: "a", size: 1 },
    desktop: { url: "https://example.test/Kivo-Setup-1.0.11.exe", sha256: "b", size: 2 },
    web: true
  });
  assert.equal(manifest.app, "repeat");
  assert.equal(manifest.channel, "stable");
  assert.equal(manifest.latest.version, "1.0.11");
  assert.equal(manifest.platforms.android.versionCode, 12);
  assert.equal(manifest.platforms.desktop.version, "1.0.11");
  assert.equal(manifest.platforms.web.version, "1.0.11");
});

test("notesFromCommits drops release commits and adds the data line", () => {
  const notes = notesFromCommits([
    "chore(release): v1.0.10 [skip release]",
    "Count the meditation timer down and ring when it ends",
    "Count the meditation timer down and ring when it ends",
    "Fix quick log"
  ]);
  assert.deepEqual(notes, [
    "Count the meditation timer down and ring when it ends.",
    "Fix quick log.",
    "Your existing data is kept. Updates install over the old app."
  ]);
});

test("rewriteLanding updates links, date and notes only", () => {
  const html = `<a href="downloads/kivo-1.0.10.apk">Download APK · v1.0.10</a>
<span class="chip">What's new · v1.0.10</span>
<span class="chip">12 Dec 2026</span>
<ul style="margin: 10px 0 0; padding-left: 18px; font-size: 13px; line-height: 1.7; color: rgba(244, 244, 245, 0.5)">
  <li>Old note.</li>
</ul>
<p>v1.0.8 stays</p>`;
  const out = rewriteLanding(html, {
    oldVersion: "1.0.10",
    newVersion: "1.0.11",
    notes: ["New note."],
    date: "13 Dec 2026"
  });
  assert.match(out, /kivo-1\.0\.11\.apk/);
  assert.match(out, /What's new · v1\.0\.11<\/span>\s*<span class="chip">13 Dec 2026/);
  assert.match(out, /<li>New note\.<\/li>/);
  assert.ok(!out.includes("Old note"));
  assert.match(out, /v1\.0\.8 stays/);
});

test("rewriteLanding refuses an unknown old version", () => {
  assert.throws(() => rewriteLanding("<p>nothing here</p>", { oldVersion: "9.9.9", newVersion: "9.9.10", notes: [], date: "" }), /does not mention/);
});

test("latestYmlVersion reads electron-builder output", () => {
  assert.equal(latestYmlVersion("version: 1.0.11\nfiles:\n  - url: Kivo-Setup-1.0.11.exe\n"), "1.0.11");
  assert.equal(latestYmlVersion("files: []"), null);
});

test("formatReleaseDate is a short UTC date", () => {
  assert.equal(formatReleaseDate(new Date("2026-12-13T10:00:00Z")), "13 Dec 2026");
});
