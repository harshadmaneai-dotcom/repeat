import * as React from "react";
import { createPortal } from "react-dom";
import { AlertTriangle, Check } from "lucide-react";
import { cn } from "../../lib/utils";

type ToastTone = "success" | "error";

interface ToastMessage {
  id: number;
  text: string;
  tone: ToastTone;
}

const ToastContext = React.createContext<(text: string, tone?: ToastTone) => void>(() => {});

/** Say what just happened. The message is always on screen, never below the fold. */
export function useToast() {
  return React.useContext(ToastContext);
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toast, setToast] = React.useState<ToastMessage | null>(null);
  const timer = React.useRef<number | null>(null);

  const show = React.useCallback((text: string, tone: ToastTone = "success") => {
    if (timer.current) window.clearTimeout(timer.current);
    const id = Date.now();
    setToast({ id, text, tone });
    timer.current = window.setTimeout(() => {
      setToast((current) => (current?.id === id ? null : current));
    }, 3000);
  }, []);

  React.useEffect(
    () => () => {
      if (timer.current) window.clearTimeout(timer.current);
    },
    []
  );

  return (
    <ToastContext.Provider value={show}>
      {children}
      {toast
        ? createPortal(
            <div className="pointer-events-none fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom,0px)+var(--bottom-nav-height,4.75rem)+0.75rem)] z-40 flex justify-center px-4 lg:bottom-6">
              <button
                type="button"
                onClick={() => setToast(null)}
                aria-live="polite"
                className={cn(
                  "pointer-events-auto flex max-w-sm items-center gap-2 rounded-2xl border px-3.5 py-2.5 text-left text-[12.5px] font-medium leading-5 shadow-[0_18px_50px_-20px_rgba(0,0,0,0.95)] backdrop-blur-xl animate-pop",
                  toast.tone === "error"
                    ? "border-[#f26f4a]/35 bg-[#3a201c]/95 text-[#ffb09a]"
                    : "border-[#2ee6b6]/30 bg-[#12241f]/95 text-[#a9f4dd]"
                )}
              >
                {toast.tone === "error" ? (
                  <AlertTriangle size={14} className="shrink-0 text-[#ff9d82]" />
                ) : (
                  <Check size={14} className="shrink-0 text-[#6df3d2]" />
                )}
                <span>{toast.text}</span>
              </button>
            </div>,
            document.body
          )
        : null}
    </ToastContext.Provider>
  );
}
