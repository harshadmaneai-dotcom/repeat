/// <reference lib="deno.ns" />
// keep-alive — a tiny, harmless read against an existing table.
//
// Why: Supabase pauses Free plan projects that show too little database
// activity over a week. This function runs one PostgREST read on
// `public.profiles` and nothing else. It never writes, never returns user
// data, and holds no privileged keys: it reuses the caller's publishable
// (anon) key, so row level security still applies and the service-role key
// stays out of the code and out of the browser entirely.
//
// It is called every 24 hours by the `keep-alive-daily` pg_cron job
// (supabase/migrations/20261212120000_keep_alive_cron.sql).

const SUPABASE_URL = (Deno.env.get("SUPABASE_URL") ?? "").replace(/\/+$/, "");

/** Existing table with a row per account. A `select ... limit 1` is enough. */
const READ_TABLE = "profiles";

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" }
  });
}

function log(level: "info" | "error", fields: Record<string, unknown>): void {
  const line = JSON.stringify({ event: "keep_alive", ...fields });
  if (level === "error") console.error(line);
  else console.log(line);
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204 });
  if (req.method !== "GET" && req.method !== "POST") {
    return json({ ok: false, error: "Method not allowed." }, 405);
  }

  const at = new Date().toISOString();
  const started = performance.now();
  const bearer = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  const token = bearer || (req.headers.get("apikey") ?? "").trim() || (Deno.env.get("SUPABASE_ANON_KEY") ?? "");

  if (!SUPABASE_URL || !token) {
    log("error", { ok: false, at, reason: "missing_config", url: Boolean(SUPABASE_URL), token: Boolean(token) });
    return json({ ok: false, at, error: "Server configuration is incomplete." }, 500);
  }

  try {
    const response = await fetch(`${SUPABASE_URL}/rest/v1/${READ_TABLE}?select=id&limit=1`, {
      headers: { apikey: token, Authorization: `Bearer ${token}`, Accept: "application/json" },
      cache: "no-store"
    });

    let rows = 0;
    if (response.ok) {
      const data: unknown = await response.json();
      rows = Array.isArray(data) ? data.length : 0;
    } else {
      log("error", { ok: false, at, table: READ_TABLE, status: response.status, body: await response.text() });
    }

    const ms = Math.round(performance.now() - started);
    if (response.ok) {
      log("info", { ok: true, at, table: READ_TABLE, status: response.status, rows, ms });
    }

    return json(
      { ok: response.ok, at, table: READ_TABLE, status: response.status, rows, ms },
      response.ok ? 200 : 502
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    log("error", { ok: false, at, table: READ_TABLE, error: message });
    return json({ ok: false, at, error: message }, 500);
  }
});
