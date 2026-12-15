import { useEffect, useRef, useState } from "react";
import { Check, RefreshCw, X } from "lucide-react";
import { checkForUpdates, initWebUpdates, runUpdate, type UpdateCheck } from "../../lib/updates";
import { getPlatform } from "../../lib/platform";
import { Button } from "../ui/button";

type BannerState = { kind: "web" } | { kind: "native"; update: UpdateCheck };
type Phase = "idle" | "checking" | "current" | "failed";

/**
 * A quiet update notice. The web build reacts to a new service worker; the desktop
 * and Android builds ask the release feed on launch, so nobody has to hunt in Settings.
 */
export function UpdateBanner() {
  const [state, setState] = useState<BannerState | null>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [failure, setFailure] = useState<string | null>(null);
  const [applying, setApplying] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const webApplyRef = useRef<null | (() => Promise<void>)>(null);

  const check = async (alive: () => boolean) => {
    setPhase("checking");
    const result = await checkForUpdates();
    if (!alive()) return;
    if (result.available && result.download) {
      setPhase("idle");
      setState({ kind: "native", update: result });
      return;
    }
    if (result.error) {
      setFailure(result.error);
      setPhase("failed");
      return;
    }
    setPhase("current");
  };

  useEffect(() => {
    const platform = getPlatform();
    if (platform === "web") {
      const handle = initWebUpdates(() => setState({ kind: "web" }));
      if (handle) webApplyRef.current = handle.apply;
      return () => {
        webApplyRef.current = null;
      };
    }
    if (platform !== "desktop" && platform !== "android") return;

    // Wait a moment, so the first screen settles before a request goes out.
    let cancelled = false;
    const timer = window.setTimeout(() => {
      void check(() => !cancelled);
    }, 2000);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, []);

  // The "up to date" note is a short confirmation, not a permanent banner.
  useEffect(() => {
    if (phase !== "current") return;
    const timer = window.setTimeout(() => setPhase("idle"), 6000);
    return () => window.clearTimeout(timer);
  }, [phase]);

  if (state) {
    const version = state.kind === "native" ? state.update.latestVersion : null;

    const apply = async () => {
      setApplying(true);
      setMessage(null);
      try {
        if (state.kind === "web") {
          await webApplyRef.current?.();
          return;
        }
        const download = state.update.download;
        if (!download) return;
        const result = await runUpdate(download);
        setMessage(result.message);
        if (result.status === "started") setState(null);
      } catch (error) {
        setMessage(error instanceof Error ? error.message : "The update could not be started.");
      } finally {
        setApplying(false);
      }
    };

    return (
      <div className="fixed inset-x-4 bottom-[calc(env(safe-area-inset-bottom,0px)+var(--bottom-nav-height,4.75rem)+0.75rem)] z-40 animate-sheet sm:left-auto sm:right-6 sm:w-[min(340px,calc(100vw-3rem))] lg:bottom-6">
        <div className="flex items-start gap-3 rounded-2xl border border-[#7a2ff2]/30 bg-[#1e1a2b]/95 p-3.5 shadow-[0_24px_60px_-20px_rgba(0,0,0,0.8)] backdrop-blur-xl">
          <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#7a2ff2]/15 text-[#c4a2fb]">
            <RefreshCw size={15} />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[13px] font-medium text-white">
              {version ? `Kivo ${version} is ready` : "A new version of Kivo is ready"}
            </p>
            <p className="mt-0.5 text-[11.5px] leading-4 text-white/45">
              {message ?? "Your data stays on this device."}
            </p>
            <div className="mt-2.5 flex flex-wrap gap-2">
              <Button size="sm" disabled={applying} onClick={() => void apply()}>
                {applying ? "Updating…" : "Update now"}
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setState(null)}>
                Later
              </Button>
            </div>
          </div>
          <button
            type="button"
            aria-label="Dismiss update notice"
            onClick={() => setState(null)}
            className="-mr-1 -mt-1 text-white/30 hover:text-white/70"
          >
            <X size={14} />
          </button>
        </div>
      </div>
    );
  }

  if (phase === "idle") return null;

  return (
    <div className="fixed inset-x-4 bottom-[calc(env(safe-area-inset-bottom,0px)+var(--bottom-nav-height,4.75rem)+0.75rem)] z-40 sm:left-auto sm:right-6 sm:w-[min(340px,calc(100vw-3rem))] lg:bottom-6">
      <div className="flex items-center gap-2.5 rounded-2xl border border-white/[0.08] bg-[#1b1b1f]/95 px-3.5 py-2.5 text-[11.5px] leading-4 text-white/55 shadow-[0_18px_40px_-22px_rgba(0,0,0,0.8)] backdrop-blur-xl">
        {phase === "checking" ? (
          <>
            <RefreshCw size={13} className="animate-spin text-[#c4a2fb]" />
            <span>Checking for updates…</span>
          </>
        ) : null}
        {phase === "current" ? (
          <>
            <Check size={13} className="text-[#6df3d2]" />
            <span>Kivo is up to date.</span>
          </>
        ) : null}
        {phase === "failed" ? (
          <>
            <span className="min-w-0 flex-1 text-[#ff9d82]">{failure ?? "The update check failed."}</span>
            <button
              type="button"
              onClick={() => void check(() => true)}
              className="shrink-0 rounded-full bg-white/[0.08] px-2.5 py-1 text-[10.5px] font-medium text-white/70 hover:bg-white/[0.14] hover:text-white"
            >
              Retry
            </button>
          </>
        ) : null}
      </div>
    </div>
  );
}
