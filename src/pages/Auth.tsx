import { useState } from "react";
import { ArrowRight, Loader2, Mail, ShieldCheck } from "lucide-react";
import { useSession } from "../lib/auth";
import { Button } from "../components/ui/button";
import { ErrorText, Field, Input } from "../components/ui/field";
import { Card } from "../components/ui/card";
import { cn } from "../lib/utils";

type Mode = "signin" | "signup";

export function AuthPage() {
  const { signIn, signUp, continueOffline, resetPassword, cloudEnabled } = useSession();
  const [mode, setMode] = useState<Mode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setNotice(null);
    if (!email.trim() || !password) {
      setError("Enter your email and a password.");
      return;
    }
    if (mode === "signup" && password.length < 6) {
      setError("Use at least 6 characters for your password.");
      return;
    }
    setBusy(true);
    try {
      if (mode === "signin") {
        await signIn(email, password);
      } else {
        const result = await signUp(email, password);
        if (result.needsConfirmation) {
          setNotice("Your account is created. Sign in with the same email and password.");
          setMode("signin");
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "That did not work. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const forgot = async () => {
    setError(null);
    setNotice(null);
    if (!email.trim()) {
      setError("Enter your email first, then tap reset.");
      return;
    }
    try {
      await resetPassword(email);
      setNotice("If that email has an account, a reset link is on its way.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "The reset link could not be sent.");
    }
  };

  return (
    <div className="relative flex min-h-dvh items-center justify-center px-4 py-10">
      <div className="app-bg" aria-hidden="true" />
      <div className="w-full max-w-[420px]">
        <div className="mb-7 flex flex-col items-center text-center">
          <img
            src={`${import.meta.env.BASE_URL}icons/icon-192.png`}
            alt="Kivo"
            width={56}
            height={56}
            className="h-14 w-14 rounded-[20px] shadow-[0_18px_50px_-18px_rgba(126,90,255,0.95)]"
          />
          <h1 className="mt-4 text-[26px] font-semibold tracking-[-0.02em] text-white">Kivo</h1>
          <p className="mt-1 text-[12.5px] text-white/40">Consistency beats intensity.</p>
        </div>

        <Card className="p-5">
          <div className="mb-4 grid grid-cols-2 gap-1 rounded-2xl bg-black/25 p-1 large-text:grid-cols-1">
            {(["signin", "signup"] as const).map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => {
                  setMode(value);
                  setError(null);
                  setNotice(null);
                }}
                className={cn(
                  "rounded-xl px-2 py-2 text-[12.5px] font-medium leading-snug transition-colors",
                  mode === value ? "bg-white/[0.09] text-white" : "text-white/40 hover:text-white/70"
                )}
              >
                {value === "signin" ? "Sign in" : "Create account"}
              </button>
            ))}
          </div>

          <form onSubmit={(event) => void submit(event)} className="space-y-3">
            <Field label="Email">
              <Input
                type="email"
                autoFocus
                inputMode="email"
                autoComplete="email"
                placeholder="you@example.com"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
            </Field>
            <Field label="Password" hint={mode === "signup" ? "At least 6 characters." : undefined}>
              <Input
                type="password"
                autoComplete={mode === "signup" ? "new-password" : "current-password"}
                placeholder="••••••••"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
            </Field>
            <ErrorText>{error}</ErrorText>
            {notice ? <p className="text-[11.5px] leading-5 text-[#c4a2fb]">{notice}</p> : null}
            <Button type="submit" className="w-full" disabled={busy || !cloudEnabled}>
              {busy ? <Loader2 size={15} className="animate-spin" /> : <ArrowRight size={15} />}
              {busy ? (mode === "signin" ? "Signing in…" : "Creating account…") : mode === "signin" ? "Sign in" : "Create account"}
            </Button>
          </form>

          {mode === "signin" ? (
            <button type="button" onClick={() => void forgot()} className="mt-3 w-full text-[11.5px] text-white/35 hover:text-white/60">
              Forgot your password?
            </button>
          ) : (
            <p className="mt-3 text-center text-[11px] text-white/30">No email confirmation. You go straight in.</p>
          )}

          {!cloudEnabled ? (
            <p className="mt-3 rounded-xl bg-[#f26f4a]/10 px-3 py-2 text-[11px] leading-5 text-[#ff9d82]">
              Accounts are not configured in this build, so only offline tracking is available.
            </p>
          ) : null}
        </Card>

        <div className="mt-4 rounded-2xl border border-white/[0.06] bg-white/[0.02] p-4">
          <div className="flex items-start gap-2.5">
            <ShieldCheck size={15} className="mt-0.5 shrink-0 text-[#b98cff]" />
            <p className="text-[11.5px] leading-5 text-white/40">
              Each account keeps its own data. Kivo still writes to this device first, so it works offline and
              syncs when you are back online.
            </p>
          </div>
          <Button variant="outline" size="sm" className="mt-3 w-full" onClick={continueOffline}>
            <Mail size={13} /> Continue without an account
          </Button>
        </div>
      </div>
    </div>
  );
}
