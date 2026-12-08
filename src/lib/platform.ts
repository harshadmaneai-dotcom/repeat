import { Capacitor } from "@capacitor/core";

export type AppPlatform = "android" | "ios" | "desktop" | "web";

export function getPlatform(): AppPlatform {
  if (typeof window === "undefined") return "web";
  if (window.repeat) return "desktop";
  const native = Capacitor.getPlatform();
  if (native === "android") return "android";
  if (native === "ios") return "ios";
  return "web";
}

export function isNativeApp(): boolean {
  const platform = getPlatform();
  return platform === "android" || platform === "ios";
}

export function isStandaloneWeb(): boolean {
  if (typeof window === "undefined") return false;
  const media = window.matchMedia("(display-mode: standalone)");
  return media.matches || Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
}

export function platformLabel(): string {
  const platform = getPlatform();
  if (platform === "android") return "Android";
  if (platform === "desktop") return "Windows desktop";
  if (platform === "ios") return "iOS";
  return isStandaloneWeb() ? "Installed web app" : "Web browser";
}
