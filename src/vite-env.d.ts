/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

declare const __APP_VERSION__: string;

interface Window {
  repeat?: {
    platform: "desktop";
    getVersion: () => Promise<string>;
    checkForUpdates: () => Promise<{ available: boolean; version: string; notes: string[]; url?: string; sha256?: string }>;
    downloadAndRunUpdate: (payload: { url: string; sha256: string; fileName: string }) => Promise<{ ok: boolean; message: string }>;
  };
}
