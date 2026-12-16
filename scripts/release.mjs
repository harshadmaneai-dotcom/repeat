#!/usr/bin/env node
/**
 * Kivo release runner.
 *
 * One command turns the commit that is checked out into a published release:
 * checks, web build, Android APK, Windows installer, hashes, the release feed
 * the in-app Update button reads, and the Vercel deploy that serves it.
 *
 * Trigger: a push (merge) to `main`. See .github/workflows/release.yml.
 *
 * Usage:
 *   node scripts/release.mjs --plan        # show the version and steps, do nothing
 *   node scripts/release.mjs               # full release (also runs in CI)
 *   node scripts/release.mjs --no-deploy   # build and package, do not publish
 *
 * Environment:
 *   VERCEL_TOKEN        token for `vercel deploy` (required to publish)
 *   VERCEL_SCOPE        Vercel team slug (default aurex-ai-harshad)
 *   VERCEL_ORG_ID       Vercel team id (falls back to landing/.vercel/project.json)
 *   VERCEL_PROJECT_ID   Vercel project id (same fallback)
 *   PUBLIC_BASE_URL     public site (default https://kivo-daily.vercel.app)
 *   RELEASE_NOTES       newline separated notes for the update banner
 *   RELEASE_VERSION     pin the version (normally allocated from git tags)
 *   GH_TOKEN            lets the workflow push the tag and version commit
 */
import { execFileSync, spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  bumpGradle,
  buildManifest,
  chooseVersion,
  compareVersions,
  formatReleaseDate,
  highestVersion,
  latestYmlVersion,
  notesFromCommits,
  normalizeVersion,
  readGradleVersion,
  rewriteLanding
} from "./release-lib.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = new Set(process.argv.slice(2));
const PLAN = args.has("--plan");
const SKIP_DEPLOY = args.has("--no-deploy") || process.env.SKIP_DEPLOY === "1";
const SKIP_ANDROID = args.has("--skip-android");
const SKIP_DESKTOP = args.has("--skip-desktop");
const IS_WINDOWS = process.platform === "win32";
const PUBLIC_BASE_URL = (process.env.PUBLIC_BASE_URL || "https://kivo-daily.vercel.app").replace(/\/$/, "");
const SCOPE = process.env.VERCEL_SCOPE || "aurex-ai-harshad";
const LANDING = path.join(root, "landing");
const DOWNLOADS = path.join(LANDING, "downloads");
const RELEASES = path.join(root, "public", "releases");

const log = (message) => console.log(`[release] ${message}`);
const fail = (message) => {
  console.error(`[release] FAILED: ${message}`);
  process.exit(1);
};

const read = (relative) => fs.readFileSync(path.join(root, relative), "utf8");
const write = (relative, content) => fs.writeFileSync(path.join(root, relative), content);

function git(...gitArgs) {
  return execFileSync("git", gitArgs, { cwd: root, encoding: "utf8" }).trim();
}

function run(command, commandArgs, options = {}) {
  log(`$ ${command} ${commandArgs.join(" ")}`);
  // Only the shell wrappers need cmd.exe; real executables are spawned directly
  // so paths with spaces stay one argument.
  const useShell = options.shell ?? (IS_WINDOWS && /^(cmd|vercel|npx|bunx)$/i.test(command));
  const result = spawnSync(command, commandArgs, {
    cwd: options.cwd ?? root,
    stdio: options.capture ? "pipe" : "inherit",
    encoding: "utf8",
    shell: useShell
  });
  if (result.status !== 0) {
    const detail = (result.stderr || result.stdout || "").trim().split("\n").slice(-8).join("\n");
    fail(`${command} ${commandArgs.join(" ")} exited ${result.status}${detail ? `\n${detail}` : ""}`);
  }
  return (result.stdout || "").trim();
}

const sha256 = (file) => crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");

function tags(prefix = "v") {
  return git("tag", "--list", `${prefix}*`).split(/\s+/).filter(Boolean).map(normalizeVersion);
}

function remoteSlug() {
  const url = git("remote", "get-url", "origin");
  const match = url.match(/github\.com[:/]([^/]+)\/([^/.]+?)(\.git)?$/);
  return match ? `${match[1]}/${match[2]}` : null;
}

function pushRef(refspec) {
  const token = process.env.GH_TOKEN || process.env.GITHUB_TOKEN;
  const slug = remoteSlug();
  const remote = token && slug ? `https://x-access-token:${token}@github.com/${slug}.git` : "origin";
  git("push", remote, refspec);
}

async function hostFile(url) {
  const response = await fetch(url, { cache: "no-store" });
  if (!response.ok) throw new Error(`${url} returned HTTP ${response.status}`);
  return Buffer.from(await response.arrayBuffer());
}

async function waitForHostedFile(url, expectedSha, attempts = 8) {
  let lastError = "";
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      const body = await hostFile(url);
      const digest = crypto.createHash("sha256").update(body).digest("hex");
      if (digest !== expectedSha) throw new Error(`sha256 mismatch (hosted ${digest}, built ${expectedSha})`);
      return;
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
      await new Promise((resolve) => setTimeout(resolve, 5000));
    }
  }
  throw new Error(`${url} did not verify: ${lastError}`);
}

function buildTool(name) {
  const base = path.join(root, ".android-sdk", "build-tools");
  if (!fs.existsSync(base)) return null;
  for (const version of fs.readdirSync(base).sort()) {
    const candidate = path.join(base, version, IS_WINDOWS ? `${name}.exe` : name);
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
}

function verifyApk(file, version, versionCode) {
  const badging = buildTool("aapt2");
  if (!badging) {
    log("aapt2 not found; APK metadata was not checked");
    return;
  }
  const output = run(badging, ["dump", "badging", file], { capture: true });
  if (!output.includes(`versionName='${version}'`)) fail(`the APK versionName is not ${version}`);
  if (!output.includes(`versionCode='${versionCode}'`)) fail(`the APK versionCode is not ${versionCode}`);
  if (!output.includes("package: name='app.repeat.tracker'")) fail("the APK package name is not app.repeat.tracker");
  log(`APK metadata is ${version} (code ${versionCode}), package app.repeat.tracker`);

  const signer = buildTool("apksigner");
  if (signer) {
    const certs = run(signer, ["verify", "--print-certs", file], { capture: true });
    const digest = certs.match(/SHA-256 digest:\s*([0-9a-f]+)/i);
    log(`APK signer certificate SHA-256: ${digest ? digest[1] : "verified"}`);
  }
}

function vercelIds() {
  if (process.env.VERCEL_ORG_ID && process.env.VERCEL_PROJECT_ID) {
    return { orgId: process.env.VERCEL_ORG_ID, projectId: process.env.VERCEL_PROJECT_ID };
  }
  const file = path.join(LANDING, ".vercel", "project.json");
  if (!fs.existsSync(file)) fail("no Vercel project link. Set VERCEL_ORG_ID/VERCEL_PROJECT_ID, or run `vercel link --project kivo` in landing/.");
  const link = JSON.parse(fs.readFileSync(file, "utf8"));
  return { orgId: link.orgId, projectId: link.projectId };
}

async function deploy() {
  const ids = vercelIds();
  // CI passes a token; a local run uses the signed-in Vercel CLI.
  // No --archive: Vercel then skips files it already has, so a deploy only
  // uploads the new release files instead of the whole downloads folder.
  const args = ["deploy", "--prod", "--yes", "--scope", SCOPE];
  if (process.env.VERCEL_TOKEN) args.push("--token", process.env.VERCEL_TOKEN);
  const output = run("vercel", args, {
    cwd: LANDING,
    capture: true,
    shell: true,
    env: { VERCEL_ORG_ID: ids.orgId, VERCEL_PROJECT_ID: ids.projectId }
  });
  const url = output.split("\n").map((line) => line.trim()).filter((line) => line.startsWith("https://")).pop();
  if (!url) throw new Error("vercel deploy did not print a deployment URL.");
  return url;
}

async function main() {
  log(`repository ${root}`);
  const branch = process.env.CI ? "main" : git("rev-parse", "--abbrev-ref", "HEAD");
  log(`commit ${git("rev-parse", "--short", "HEAD")} on ${branch}`);

  if (!PLAN && branch !== "main" && process.env.ALLOW_BRANCH !== "1") {
    fail(`releases are built from main, not ${branch}. Merge to main first, or set ALLOW_BRANCH=1.`);
  }

  const dirty = git("status", "--porcelain").split("\n").filter(Boolean);
  if (!PLAN && dirty.length > 0 && process.env.ALLOW_DIRTY !== "1") {
    fail(`the working tree has uncommitted changes. Commit or stash them, then release:\n${dirty.join("\n")}`);
  }

  const currentPackage = JSON.parse(read("package.json"));
  const previousManifest = JSON.parse(read("public/releases/manifest.json"));
  const releasedTags = tags();
  const choice = chooseVersion({
    tags: releasedTags,
    packageVersion: currentPackage.version,
    manifestVersion: previousManifest.latest?.version,
    headTags: git("tag", "--points-at", "HEAD").split(/\s+/).filter(Boolean).map(normalizeVersion),
    override: process.env.RELEASE_VERSION || null
  });
  const version = choice.version;
  const releasedAt = new Date().toISOString().slice(0, 10);
  const gradleText = read("android/app/build.gradle");
  const gradleBefore = readGradleVersion(gradleText);
  const versionCode = gradleBefore.versionName === version ? gradleBefore.versionCode : gradleBefore.versionCode + 1;
  const apkName = `kivo-${version}.apk`;
  const exeName = `Kivo-Setup-${version}.exe`;
  const apkUrl = `${PUBLIC_BASE_URL}/downloads/${apkName}`;
  const exeUrl = `${PUBLIC_BASE_URL}/downloads/${exeName}`;

  const base = highestVersion(releasedTags.filter((tag) => compareVersions(tag, version) < 0));
  // With no tag history yet, the last change to the feed marks the last release.
  const lastFeedCommit = execFileSync("git", ["log", "-1", "--format=%H", "--", "public/releases/manifest.json"], {
    cwd: root,
    encoding: "utf8"
  }).trim();
  const range = base ? `v${base}..HEAD` : lastFeedCommit ? `${lastFeedCommit}..HEAD` : "-10";
  const subjects = git("log", "--pretty=%s", range).split("\n");
  const notes = process.env.RELEASE_NOTES
    ? [...process.env.RELEASE_NOTES.split(/\\n|\r?\n/).map((line) => line.trim()).filter(Boolean), "Your existing data is kept. Updates install over the old app."]
    : notesFromCommits(subjects, 5);

  log(`version ${version} (${choice.reason}), Android versionCode ${versionCode}`);
  log("trigger is a push to main; local changes and feature branches stay unreleased");

  if (PLAN) {
    log(`would build web, ${SKIP_ANDROID ? "skip Android" : apkName}, ${SKIP_DESKTOP ? "skip desktop" : exeName}`);
    log(`would publish ${apkUrl} and ${exeUrl}`);
    log(`notes: ${notes.join(" | ")}`);
    return;
  }

  if (!SKIP_DEPLOY && previousManifest.latest?.version === version) {
    try {
      const hosted = JSON.parse((await hostFile(`${PUBLIC_BASE_URL}/app/releases/manifest.json`)).toString("utf8"));
      if (hosted.latest?.version === version) {
        log(`v${version} is already published by the Update feed; nothing to do`);
        return;
      }
    } catch {
      log("could not read the hosted feed; continuing");
    }
  }

  // Versions first, so the built bundles report the version being released.
  write("package.json", `${JSON.stringify({ ...currentPackage, version }, null, 2)}\n`);
  write("android/app/build.gradle", bumpGradle(gradleText, { version, versionCode }));
  log(`set package.json and build.gradle to ${version} (Android code ${versionCode})`);

  // The tag records the version before any build, so a retry reuses it.
  git("tag", "-f", `v${version}`);
  if (process.env.CI) {
    pushRef(`v${version}`);
    log(`pushed v${version} so a retry of this release keeps the same number`);
  }

  log("typecheck");
  run("bun", ["run", "typecheck"]);
  log("tests");
  run("bun", ["run", "test"]);
  log("web build from the release commit");
  run("bun", ["run", "build"]);

  // An Android build without VITE_UPDATE_MANIFEST_URL checks its bundled feed
  // and would never see this release, so refuse to publish one.
  const feedUrl = `${PUBLIC_BASE_URL}/app/releases/manifest.json`;
  const bundles = fs.readdirSync(path.join(root, "dist", "assets")).filter((name) => name.endsWith(".js"));
  const hasFeed = bundles.some((name) => fs.readFileSync(path.join(root, "dist", "assets", name), "utf8").includes(feedUrl));
  if (!hasFeed) fail(`the build does not point at ${feedUrl}. Set VITE_UPDATE_MANIFEST_URL before building.`);
  log(`built bundle points at ${feedUrl}`);

  if (!SKIP_ANDROID) {
    log("capacitor sync");
    run("bun", ["x", "cap", "sync", "android"]);
    log("Android release build (signed by .keystore/repeat-release.jks)");
    // cmd does not always search the working directory, so pass the full wrapper path.
    if (IS_WINDOWS) run("cmd", ["/c", JSON.stringify(path.join(root, "android", "gradlew.bat")), "assembleRelease"], { cwd: path.join(root, "android") });
    else run("./gradlew", ["assembleRelease"], { cwd: path.join(root, "android") });
  }

  if (!SKIP_DESKTOP) {
    log("Windows installer build");
    run("bun", ["x", "electron-builder", "--win"]);
  }

  fs.mkdirSync(DOWNLOADS, { recursive: true });
  const built = {};
  if (!SKIP_ANDROID) {
    const source = path.join(root, "android/app/build/outputs/apk/release/app-release.apk");
    if (!fs.existsSync(source)) fail("the Android build produced no APK");
    const target = path.join(DOWNLOADS, apkName);
    fs.copyFileSync(source, target);
    verifyApk(target, version, versionCode);
    built.android = { path: target, sha256: sha256(target), size: fs.statSync(target).size };
    log(`APK ${apkName} ${(built.android.size / 1e6).toFixed(1)} MB sha256 ${built.android.sha256.slice(0, 12)}…`);
  }
  if (!SKIP_DESKTOP) {
    const source = path.join(root, "release", exeName);
    if (!fs.existsSync(source)) fail(`electron-builder did not write release/${exeName}`);
    if (!fs.existsSync(`${source}.blockmap`)) fail(`release/${exeName}.blockmap is missing`);
    const yml = path.join(root, "release", "latest.yml");
    if (!fs.existsSync(yml)) fail("release/latest.yml is missing");
    const ymlVersion = latestYmlVersion(fs.readFileSync(yml, "utf8"));
    if (ymlVersion !== version) fail(`release/latest.yml says ${ymlVersion}, expected ${version}`);
    const target = path.join(DOWNLOADS, exeName);
    fs.copyFileSync(source, target);
    built.desktop = { path: target, sha256: sha256(target), size: fs.statSync(target).size };
    log(`installer ${exeName} ${(built.desktop.size / 1e6).toFixed(1)} MB sha256 ${built.desktop.sha256.slice(0, 12)}…`);
  }

  if (SKIP_DEPLOY) {
    log("--no-deploy: artifacts are in landing/downloads; the feed and the site were not changed");
    return;
  }

  // Phase 1 publishes only the new files. The live feed still offers the old
  // version, so a failed or slow upload cannot break the Update button.
  log("deploying the new files while the previous feed stays live");
  log(`deployed ${await deploy()}`);
  for (const artifact of [built.android, built.desktop].filter(Boolean)) {
    const url = artifact === built.android ? apkUrl : exeUrl;
    await waitForHostedFile(url, artifact.sha256);
    log(`verified ${url}`);
  }

  const manifest = buildManifest(previousManifest, {
    version,
    releasedAt,
    notes,
    android: built.android ? { versionCode, url: apkUrl, sha256: built.android.sha256, size: built.android.size } : undefined,
    desktop: built.desktop ? { url: exeUrl, sha256: built.desktop.sha256, size: built.desktop.size } : undefined,
    web: true
  });
  write("public/releases/manifest.json", `${JSON.stringify(manifest, null, 2)}\n`);
  // The web build was made before the manifest changed, so refresh the copy
  // that ships inside the app bundle. Without this the hosted feed stays old.
  fs.mkdirSync(path.join(root, "dist", "releases"), { recursive: true });
  fs.copyFileSync(path.join(RELEASES, "manifest.json"), path.join(root, "dist", "releases", "manifest.json"));

  const oldVersion = previousManifest.latest?.version ?? version;
  write(
    "landing/index.html",
    rewriteLanding(read("landing/index.html"), {
      oldVersion,
      newVersion: version,
      notes,
      date: formatReleaseDate()
    })
  );

  fs.rmSync(path.join(LANDING, "app"), { recursive: true, force: true });
  fs.cpSync(path.join(root, "dist"), path.join(LANDING, "app"), { recursive: true });
  log("copied dist/ to landing/app/");

  log("deploying the web app and the new feed");
  log(`deployed ${await deploy()}`);

  // A fresh deploy can take a few seconds to reach the production domain.
  let hostedFeed = null;
  for (let attempt = 1; attempt <= 8; attempt += 1) {
    try {
      const feed = JSON.parse((await hostFile(`${PUBLIC_BASE_URL}/app/releases/manifest.json`)).toString("utf8"));
      if (feed.latest?.version === version) {
        hostedFeed = feed;
        break;
      }
      log(`hosted feed still says ${feed.latest?.version}; retrying (${attempt}/8)`);
    } catch (error) {
      log(`feed read failed (${attempt}/8): ${error instanceof Error ? error.message : String(error)}`);
    }
    await new Promise((resolve) => setTimeout(resolve, 5000));
  }
  if (!hostedFeed) fail(`the hosted feed did not offer ${version} after 8 tries`);
  if (built.android && hostedFeed.platforms?.android?.sha256 !== built.android.sha256) fail("the hosted Android checksum differs");
  if (built.desktop && hostedFeed.platforms?.desktop?.sha256 !== built.desktop.sha256) fail("the hosted desktop checksum differs");
  for (const artifact of [built.android, built.desktop].filter(Boolean)) {
    await waitForHostedFile(artifact === built.android ? apkUrl : exeUrl, artifact.sha256, 3);
  }
  const webIndex = (await hostFile(`${PUBLIC_BASE_URL}/app/`)).toString("utf8");
  if (!webIndex.includes('id="root"')) fail("the web app did not deploy");
  const hostedApk = built.android ? await hostFile(apkUrl) : null;
  if (hostedApk && !hostedApk.includes("AndroidManifest.xml")) fail("the hosted APK is not an APK");
  log(`the Update feed now offers ${version}: ${PUBLIC_BASE_URL}/app/releases/manifest.json`);

  log("committing the version bump and the new feed");
  git("config", "user.name", process.env.GIT_AUTHOR_NAME || "Kivo Release");
  git("config", "user.email", process.env.GIT_AUTHOR_EMAIL || "release@kivo.local");
  const releaseFiles = ["package.json", "android/app/build.gradle", "public/releases/manifest.json", "landing/index.html", "landing/app"];
  if (!SKIP_ANDROID) releaseFiles.push(`landing/downloads/${apkName}`);
  git("add", "-A", ...releaseFiles);
  const status = git("status", "--porcelain");
  if (status) {
    git("commit", "-m", `chore(release): v${version} [skip release]`);
    pushRef(`HEAD:${branch}`);
  } else {
    log("nothing to commit");
  }
  git("tag", "-f", `v${version}`);
  pushRef(`v${version}`);
  log(`released v${version}: ${apkUrl} and ${exeUrl}`);
}

main().catch((error) => fail(error instanceof Error ? error.message : String(error)));
