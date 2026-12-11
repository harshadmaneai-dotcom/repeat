import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { databaseName, setStoredUserKey, storedUserKey } from "./db";
import { isCloudConfigured, supabase } from "./supabase";
import { syncNow } from "./sync";
import { startHeartbeat } from "./heartbeat";

export type SessionStatus = "loading" | "needs-auth" | "ready";

interface SessionContextValue {
  status: SessionStatus;
  user: User | null;
  email: string | null;
  cloudEnabled: boolean;
  guest: boolean;
  database: string;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string) => Promise<{ needsConfirmation: boolean }>;
  signOut: () => Promise<void>;
  continueOffline: () => void;
  openSignIn: () => void;
  resetPassword: (email: string) => Promise<void>;
}

const GUEST_KEY = "repeat.guest";
const SessionContext = createContext<SessionContextValue | null>(null);

function guestChosen(): boolean {
  try {
    return localStorage.getItem(GUEST_KEY) === "1";
  } catch {
    return false;
  }
}

function setGuestChosen(value: boolean): void {
  try {
    if (value) localStorage.setItem(GUEST_KEY, "1");
    else localStorage.removeItem(GUEST_KEY);
  } catch {
    /* ignore */
  }
}

/** Switching accounts swaps the local database, so a reload keeps every page consistent. */
function adoptAccount(userId: string | null): void {
  setStoredUserKey(userId);
  if (databaseName(userId) !== databaseName()) {
    window.location.reload();
    return;
  }
  window.location.reload();
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [booted, setBooted] = useState(!isCloudConfigured);
  const [guest, setGuest] = useState(guestChosen);
  const settingsRef = useRef({ guest: guestChosen() });

  useEffect(() => {
    settingsRef.current.guest = guest;
  }, [guest]);

  useEffect(() => {
    const client = supabase;
    if (!client) return;
    let cancelled = false;

    void client.auth.getSession().then(({ data }) => {
      if (cancelled) return;
      setSession(data.session ?? null);
      setBooted(true);
      const stored = storedUserKey();
      if (data.session?.user && stored !== data.session.user.id) {
        setStoredUserKey(data.session.user.id);
        window.location.reload();
      }
    });

    const { data: subscription } = client.auth.onAuthStateChange((event, next) => {
      setSession(next);
      if (event === "SIGNED_IN" && next?.user) {
        setGuestChosen(false);
        setGuest(false);
        setStoredUserKey(next.user.id);
        if (databaseName(next.user.id) !== databaseName()) window.location.reload();
      }
      if (event === "SIGNED_OUT") {
        setStoredUserKey(null);
        setGuestChosen(false);
        setGuest(false);
      }
    });

    return () => {
      cancelled = true;
      subscription.subscription.unsubscribe();
    };
  }, []);

  const signedIn = Boolean(session?.user);

  useEffect(() => {
    if (!signedIn) return;
    let stopped = false;
    const run = () => {
      if (stopped || document.visibilityState === "hidden") return;
      void syncNow().catch(() => undefined);
    };
    run();
    const timer = window.setInterval(run, 90_000);
    const onVisible = () => {
      if (document.visibilityState === "visible") run();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stopped = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [signedIn]);

  // Keeps the hosted backend from pausing after a quiet week, signed in or not.
  useEffect(() => {
    if (!isCloudConfigured) return;
    return startHeartbeat();
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    if (!supabase) throw new Error("Cloud accounts are not configured in this build.");
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (error) throw new Error(error.message);
  }, []);

  const signUp = useCallback(async (email: string, password: string) => {
    if (!supabase) throw new Error("Cloud accounts are not configured in this build.");
    const address = email.trim();
    const { data, error } = await supabase.auth.signUp({ email: address, password });
    if (error) throw new Error(error.message);
    if (data.session) return { needsConfirmation: false };
    // A server with email confirmation on returns no session. The account is still
    // created, so try to sign in at once and skip the confirmation step.
    const { error: retryError } = await supabase.auth.signInWithPassword({ email: address, password });
    return { needsConfirmation: Boolean(retryError) };
  }, []);

  const signOut = useCallback(async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
    adoptAccount(null);
  }, []);

  const continueOffline = useCallback(() => {
    setGuestChosen(true);
    setGuest(true);
  }, []);

  const openSignIn = useCallback(() => {
    setGuestChosen(false);
    setGuest(false);
    setStoredUserKey(null);
    window.location.reload();
  }, []);

  const resetPassword = useCallback(async (email: string) => {
    if (!supabase) throw new Error("Cloud accounts are not configured in this build.");
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: window.location.origin
    });
    if (error) throw new Error(error.message);
  }, []);

  const status: SessionStatus = !booted
    ? "loading"
    : signedIn || guest || !isCloudConfigured
      ? "ready"
      : "needs-auth";

  const value = useMemo<SessionContextValue>(
    () => ({
      status,
      user: session?.user ?? null,
      email: session?.user?.email ?? null,
      cloudEnabled: isCloudConfigured,
      guest: guest && !signedIn,
      database: databaseName(),
      signIn,
      signUp,
      signOut,
      continueOffline,
      openSignIn,
      resetPassword
    }),
    [status, session?.user, guest, signedIn, signIn, signUp, signOut, continueOffline, openSignIn, resetPassword]
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionContextValue {
  const value = useContext(SessionContext);
  if (!value) throw new Error("useSession must be used inside SessionProvider");
  return value;
}
