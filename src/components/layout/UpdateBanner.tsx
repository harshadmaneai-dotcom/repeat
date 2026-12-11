import { useEffect, useRef, useState } from "react";
import { RefreshCw, X } from "lucide-react";
import { initWebUpdates } from "../../lib/updates";
import { Button } from "../ui/button";

export function UpdateBanner() {
  const [ready, setReady] = useState(false);
  const applyRef = useRef<null | (() => Promise<void>)>(null);
  const [applying, setApplying] = useState(false);

  useEffect(() => {
    const handle = initWebUpdates(() => setReady(true));
    if (handle) applyRef.current = handle.apply;
    return () => {
      applyRef.current = null;
    };
  }, []);

  if (!ready) return null;

  return (
    <div className="fixed inset-x-4 bottom-20 z-40 animate-sheet sm:left-auto sm:right-6 sm:w-[340px] lg:bottom-6">
      <div className="flex items-start gap-3 rounded-2xl border border-[#7a2ff2]/30 bg-[#1e1a2b]/95 p-3.5 shadow-[0_24px_60px_-20px_rgba(0,0,0,0.8)] backdrop-blur-xl">
        <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#7a2ff2]/15 text-[#c4a2fb]">
          <RefreshCw size={15} />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-medium text-white">A new version of Repeat is ready</p>
          <p className="mt-0.5 text-[11.5px] leading-4 text-white/45">Your data stays on this device.</p>
          <div className="mt-2.5 flex gap-2">
            <Button
              size="sm"
              disabled={applying}
              onClick={async () => {
                setApplying(true);
                try {
                  await applyRef.current?.();
                } finally {
                  setApplying(false);
                }
              }}
            >
              {applying ? "Updating…" : "Reload now"}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setReady(false)}>
              Later
            </Button>
          </div>
        </div>
        <button type="button" aria-label="Dismiss update notice" onClick={() => setReady(false)} className="-mr-1 -mt-1 text-white/30 hover:text-white/70">
          <X size={14} />
        </button>
      </div>
    </div>
  );
}
