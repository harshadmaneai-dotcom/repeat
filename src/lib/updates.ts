import { registerPlugin } from "@capacitor/core";
import { App } from "@capacitor/app";
import { registerSW } from "virtual:pwa-register";
import { getPlatform } from "./platform";

export interface ReleaseEntry {
  version: string;
  releasedAt: string;
  notes: string[];
  minVersion?: string;
  url?: string;
  sha256?: string;
  size?: number;
  versionCode?: number;
}

export interface ReleaseManifest {
  app: "repeat";
  channel: string;
  latest: ReleaseEntry;
  platforms: {
    android?: ReleaseEntry;
    desktop?: ReleaseEntry;
    web?: ReleaseEntry;
  };
}

export interface UpdateCheck {
  platform: ReturnType<typeof getPlatform>;
  currentVersion: string;
  latestVersion: string;
  available: boolean;
  notes: string[];
  minimumVersion: string | null;
  download: { url: string; sha256: string; fileName: string; version: string } | null;
  error: string | null;
}

export interface InstallResult {
  status: "started" | "failed" | "unsupported";
  message: string;
}

interface AndroidUpdateInfo {
  versionName: string;
  versionCode: number;
  packageName: string;
}

interface RepeatUpdaterPlugin {
  getInstalledInfo(): Promise<AndroidUpdateInfo>;
  downloadAndInstall(options: { url: string; sha256: string; fileName: string }): Promise<{ status: "started" | "failed"; message: string }>;
}

const RepeatUpdater = registerPlugin<RepeatUpdaterPlugin>("RepeatUpdater");

const MANIFEST_URL = import.meta.env.VITE_UPDATE_MANIFEST_URL || `${import.meta.env.BASE_URL}releases/manifest.json`;

export function compareVersions(a: string, b: string): number {
  const normalize = (version: string) => version.replace(/^v/i, "").split(/[.+-]/).map((part) => Number.parseInt(part, 10) || 0);
  const left = normalize(a);
  const right = normalize(b);
  for (let index = 0; index < Math.max(left.length, right.length); index += 1) {
    const diff = (left[index] ?? 0) - (right[index] ?? 0);
    if (diff !== 0) return diff > 0 ? 1 : -1;
  }
  return 0;
}

export async function fetchManifest(): Promise<ReleaseManifest> {
  const response = await fetch(`${MANIFEST_URL}?t=${Date.now()}`, { cache: "no-store" });
  if (!response.ok) throw new Error(`The release manifest could not be loaded (${response.status}).`);
  const data = (await response.json()) as ReleaseManifest;
  if (data?.app !== "repeat" || !data.latest?.version || !data.platforms) {
    throw new Error("The release manifest is not valid.");
  }
  return data;
}

export async function getCurrentVersion(): Promise<string> {
  const platform = getPlatform();
  if (platform === "desktop" && window.repeat) {
    try {
      return await window.repeat.getVersion();
    } catch {
      return __APP_VERSION__;
    }
  }
  if (platform === "android") {
    try {
      const info = await RepeatUpdater.getInstalledInfo();
      return info.versionName;
    } catch {
      try {
        const info = await App.getInfo();
        return info.version;
      } catch {
        return __APP_VERSION__;
      }
    }
  }
  return __APP_VERSION__;
}

export function entryForPlatform(manifest: ReleaseManifest) {
  const platform = getPlatform();
  if (platform === "android") return manifest.platforms.android ?? manifest.latest;
  if (platform === "desktop") return manifest.platforms.desktop ?? manifest.latest;
  if (platform === "ios") return manifest.latest;
  return manifest.platforms.web ?? manifest.latest;
}

export async function checkForUpdates(): Promise<UpdateCheck> {
  const platform = getPlatform();
  const currentVersion = await getCurrentVersion();
  if (platform === "desktop" && window.repeat) {
    try {
      const info = await window.repeat.checkForUpdates();
      const available = info.available && compareVersions(info.version, currentVersion) > 0;
      return {
        platform,
        currentVersion,
        latestVersion: info.version,
        available,
        notes: info.notes ?? [],
        minimumVersion: null,
        download:
          available && info.url && info.sha256
            ? { url: info.url, sha256: info.sha256, fileName: `Repeat-Setup-${info.version}.exe`, version: info.version }
            : null,
        error: null
      };
    } catch (error) {
      return {
        platform,
        currentVersion,
        latestVersion: currentVersion,
        available: false,
        notes: [],
        minimumVersion: null,
        download: null,
        error: error instanceof Error ? error.message : "Could not check for updates."
      };
    }
  }
  try {
    const manifest = await fetchManifest();
    const entry = entryForPlatform(manifest);
    const available = compareVersions(entry.version, currentVersion) > 0;
    const download =
      (platform === "android" || platform === "desktop") && entry.url && entry.sha256
        ? {
            url: entry.url,
            sha256: entry.sha256,
            fileName: platform === "android" ? `repeat-${entry.version}.apk` : `Repeat-Setup-${entry.version}.exe`,
            version: entry.version
          }
        : null;
    return {
      platform,
      currentVersion,
      latestVersion: entry.version,
      available,
      notes: entry.notes ?? [],
      minimumVersion: entry.minVersion ?? null,
      download,
      error: null
    };
  } catch (error) {
    return {
      platform,
      currentVersion,
      latestVersion: currentVersion,
      available: false,
      notes: [],
      minimumVersion: null,
      download: null,
      error: error instanceof Error ? error.message : "Could not check for updates."
    };
  }
}

export async function runUpdate(download: NonNullable<UpdateCheck["download"]>): Promise<InstallResult> {
  const platform = getPlatform();
  if (platform === "android") {
    try {
      const result = await RepeatUpdater.downloadAndInstall(download);
      return { status: result.status, message: result.message };
    } catch (error) {
      return { status: "failed", message: error instanceof Error ? error.message : "The update could not be started." };
    }
  }
  if (platform === "desktop" && window.repeat) {
    try {
      const result = await window.repeat.downloadAndRunUpdate(download);
      return { status: result.ok ? "started" : "failed", message: result.message };
    } catch (error) {
      return { status: "failed", message: error instanceof Error ? error.message : "The update could not be started." };
    }
  }
  return { status: "unsupported", message: "This platform updates through the browser." };
}

export function initWebUpdates(onNeedRefresh: () => void) {
  if (getPlatform() !== "web") return null;
  const updateSW = registerSW({
    immediate: true,
    onNeedRefresh: () => onNeedRefresh()
  });
  return {
    apply: async () => {
      await updateSW(true);
    }
  };
}
