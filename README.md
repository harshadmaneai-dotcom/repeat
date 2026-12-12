# Kivo

**Consistency beats intensity.** A consistency tracker for water, meals, meditation, reading, exercise and any
custom discipline — local-first, with optional accounts and cloud sync.

Live: **https://kivo-daily.vercel.app** (landing page) · **https://kivo-daily.vercel.app/app/** (web app)

## Run it

```bash
bun install
bun run dev          # http://127.0.0.1:5173
bun run build        # typecheck + production build in dist/
bun run preview      # serve the built app
bun run test         # Vitest: dates, target history, streaks, per-discipline math, timers
```

`bun run icons` regenerates every icon — PWA, favicons, landing assets, Android launcher icons and the Windows
installer icon — from `assets/logo.webp` through `scripts/generate-icons.mjs`.

## Accounts and sync

Kivo writes to the device first. Accounts add a second copy of the same data, per user.

- **Local-first always.** Everything lands in IndexedDB before anything touches the network, so the app keeps
  working with no connection, no account, or no backend.
- **Per-account databases.** Each signed-in user gets their own local database (`repeat-db-<userId>`), and
  guests get `repeat-db`. Two people can share one phone without ever seeing each other's history.
- **Sync.** `src/lib/sync.ts` pulls the account's rows, merges the newer version of each row by `updatedAt`,
  then uploads local rows changed since the last push. Deletions are recorded locally as tombstones and
  replayed against the cloud, so a deleted entry does not come back on the next pull. It runs on sign-in,
  when the app becomes visible, every 90 seconds, and from Settings → Account → Sync now.
- **Offline guest mode.** "Continue without an account" keeps the original local-only experience.

Configuration lives in `.env` (git-ignored) and is read from `VITE_SUPABASE_URL` and
`VITE_SUPABASE_PUBLISHABLE_KEY`. Without both, the app builds as a local-only tracker and never shows the
account screen. See `.env.example`.

### Backend

Supabase project `repeat` (`fehlzryyfnetvnniarjy`, `ap-south-1`):

| Table | Rows |
| --- | --- |
| `profiles` | one row per account, created by an `auth.users` trigger |
| `disciplines` | targets and `target_history` JSONB per user |
| `activities` | the single activity log behind calendar, timeline and stats |
| `water_presets`, `books`, `chapters`, `settings` | the rest of the local model |

Every table is keyed by `(user_id, id)` and protected by row level security:
`using (auth.uid() = user_id) with check (auth.uid() = user_id)`. The browser only ever holds the
publishable key; the RLS policies — not client code — are what separate accounts.

Email/password accounts are supported and need no email confirmation. A `before insert` trigger on
`auth.users` (`confirm_new_user_email`, migration `auto_confirm_new_users`) sets `email_confirmed_at`
at insert time, so `/auth/v1/signup` returns a session and the new account is usable at once.

### Keeping the project awake

Free Supabase projects pause after a week of low database activity. Two mechanisms cover that, and the
scheduled one also works while no app is open.

**1. The `keep-alive` Edge Function (`supabase/functions/keep-alive/index.ts`).** It runs one harmless
read — `select id from public.profiles limit 1` — through PostgREST and returns `{ ok, at, rows, ms }`.
It never writes, returns no user data, and holds no privileged key: it reuses the caller's publishable
(anon) key, so row level security still applies. The service-role key is not in the repo, not in the
function and not in the app bundle. Every run writes one JSON line to the function log
(`{"event":"keep_alive"...}`), and failures log at `error` level and return HTTP 500/502.

**2. The `keep-alive-daily` cron job.** Migration `20261212120000_keep_alive_cron.sql` enables `pg_cron`
and `pg_net` and schedules `net.http_post` against the function every day at 03:00 UTC. The function has
`verify_jwt = true`, so the gateway rejects calls without the project key (HTTP 401).

Check it:

```sql
select jobid, jobname, schedule, active from cron.job;
select jobname, status, return_message, start_time
  from cron.job_run_details d join cron.job j using (jobid)
  order by start_time desc limit 10;
```

After editing the function, redeploy it with `supabase functions deploy keep-alive` (or the Supabase MCP
`deploy_edge_function` tool). The `supabase/` folder is the source of truth for both.

Caveats worth knowing: Supabase does not publish a fixed request count — the docs say "typically a few
user requests to the database each day over the previous week is enough", so a daily job is the minimum.
Change `'0 3 * * *'` to `'0 */6 * * *'` in the migration for more headroom. And if the project does get
paused, the cron job stops too, so an external scheduler (GitHub Actions on a schedule, or any uptime
pinger) that calls the same function URL is the only fully independent fallback.

**In-app heartbeat.** `src/lib/heartbeat.ts` sends a small `GET /auth/v1/health` request (the publishable
key as `apikey`) every four minutes while the app is open and visible, and again on `visibilitychange`.
It touches no user rows. `SessionProvider` starts it on mount when cloud credentials exist; Settings →
Account shows the last ping.

## What is inside

- **Today** — streak header, a glow card per discipline, quick log and today's timeline.
- **Disciplines** — seven editable built-ins plus custom disciplines with six tracking modes (`numeric`, `event`, `duration`, `timer`, `custom`, `moment`).
- **Sleep** — `wake` and `sleep` are `moment` disciplines: each log is a timestamp, and the Sleep page pairs each wake-up with the bedtime before it (a bedtime after midnight belongs to the night that follows) to compute duration, averages and a 14-night chart.
- **Backdating** — every log control carries the same picker (`DateTimeField`): one-tap chips for the last six days (Today, Yesterday, then each date), a month calendar and an hour/minute stepper. A chip keeps the time you already chose, so an entry for yesterday is one tap. Quick log, meals, water, meditation, reading and generic disciplines all accept a past time, so a breakfast at 9:00 and a lunch at 12:00 can be entered at 14:00. The chosen time is what the activity stores, so calendar, timeline and stats agree.
- **Date format** — every date reads DD MMM YYYY (for example 11 Dec 2026), and a moment shows as `11 Dec 2026 · 5:24 PM`. The native browser field was replaced because it follows the device locale.
- **Calendar** — day / week / month views with chronological timelines, gaps, and editable entries.
- **Statistics** — consistency heatmap (adapted component in `src/components/ui/activity-heatmap.tsx`) and per-discipline stats.
- **Settings** — account and sync, target editing, week start, JSON backup, CSV export, validated restore, update checker.

### Data rules

- `activities` is the only source for calendar, timeline and stats.
- Every activity stores a UTC timestamp plus a `localDate` computed in the device timezone at write time, so day bucketing never drifts.
- Changing a target **appends** a revision to `discipline.targetHistory`. Past days are scored against the revision that was active then.
- Timer elapsed time is derived from stored timestamps (`sessionStartedAt`, `runStartedAt`, `accumulatedMs`), so backgrounding, locking or reloading does not lose or inflate time.

## Landing page and downloads

`landing/` is a static site deployed to Vercel as project `repeat`:

```
landing/index.html          marketing page, features, FAQ, download section
landing/downloads/          the published APK and Windows installer
landing/app/                a built copy of the web app served at /app/
```

`landing/app` is a copy of `dist/`; refresh it after a build:

```bash
bun run build && rm -rf landing/app && cp -r dist landing/app
cd landing && vercel deploy --prod --yes --project kivo
```

The Android download points at `downloads/kivo-1.0.7.apk`, the desktop download at
`downloads/Kivo-Setup-1.0.7.exe`. When you ship a new build, add the new file rather
than overwriting the old one, and bump the version in `package.json`, `android/app/build.gradle`,
`public/releases/manifest.json` and the links in `landing/index.html`.

## Updates

`public/releases/manifest.json` is the single release feed (`app`, `latest`, `platforms.{android,desktop,web}`). The app reads it through `src/lib/updates.ts`; nothing in the UI hardcodes release URLs.

### Web / PWA

`vite-plugin-pwa` precaches the app. A new service worker surfaces the in-app update banner; reloading applies it. No cache clearing touches IndexedDB.

### Android (Capacitor)

The Android project is checked in under `android/`. `RepeatUpdaterPlugin.java`:

1. checks `PackageManager` for the installed version,
2. downloads the APK over HTTPS with `HttpURLConnection`,
3. verifies SHA-256,
4. checks the APK package name and signing certificate match the installed app,
5. opens it through `FileProvider` + the package installer,
6. re-checks the installed version when the installer returns before reporting success.

`REQUEST_INSTALL_PACKAGES` is declared; the first update asks the user to allow installs from Kivo. The WebView profile is untouched, so data survives.

```bash
bun run build
bun run android:sync    # copies dist/ into the Android project
bun run android:build   # assembleRelease
```

Release signing reads `keystore.properties` plus `.keystore/repeat-release.jks` (both git-ignored). Keep that
keystore: Android only accepts updates signed with the same key. The APK lands in
`android/app/build/outputs/apk/release/app-release.apk`.

Add the hosted APK URL, its SHA-256 and `versionCode` to `platforms.android` in the manifest when releasing.
Data is never migrated by deleting the database.

### Desktop (Electron)

`electron/main.cjs` loads `dist/index.html`, serves version info and performs updates over IPC: downloads the installer, verifies SHA-256, launches it and quits so the installer can replace the app. `deleteAppDataOnUninstall` is `false`, so uninstalling keeps user data unless explicitly removed.

```bash
bun run electron:dev
bun run electron:build   # NSIS installer in release/
```

Set `REPEAT_UPDATE_MANIFEST_URL` to the hosted manifest when packaging; without it the app reads the bundled `dist/releases/manifest.json`. `platforms.desktop` carries the installer `url`, `sha256` and `size` for desktop updates.

```bash
./node_modules/.bin/electron-builder --win   # release/Kivo-Setup-1.0.7.exe
cp release/Kivo-Setup-1.0.7.exe landing/downloads/
shasum -a 256 landing/downloads/Kivo-Setup-1.0.7.exe
```

Then add the hash to `public/releases/manifest.json` → `platforms.desktop` and rebuild so `landing/app` carries it.

## Platform notes

- The PWA installs from the browser menu and works offline after the first visit.
- The Android release APK is built locally with the Android SDK in `.android-sdk/` (git-ignored) and a
  project-local signing key. It is not distributed through a store.
- Electron packaging needs a Windows desktop session; the build config is in `package.json`.
