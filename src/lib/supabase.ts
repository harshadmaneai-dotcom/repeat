import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const url = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim();
const publishableKey = (
  (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined) ??
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)
)?.trim();

/** Cloud accounts and sync are optional: without credentials Repeat stays purely local. */
export const isCloudConfigured = Boolean(url && publishableKey);

export const supabaseUrl = url ?? "";
export const supabaseKey = publishableKey ?? "";

export const supabase: SupabaseClient | null = isCloudConfigured
  ? createClient(url!, publishableKey!, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
        storageKey: "repeat.auth"
      }
    })
  : null;

export function requireSupabase(): SupabaseClient {
  if (!supabase) throw new Error("Cloud accounts are not configured in this build.");
  return supabase;
}
