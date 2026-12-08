# Repeat

**Consistency beats intensity.** A local-first personal consistency tracker for water, meals, meditation, reading, exercise and any custom discipline.

Everything lives on your device in IndexedDB. No accounts, no backend, no analytics.

## Run it

```bash
bun install
bun run dev          # http://127.0.0.1:5173
bun run build        # typecheck + production build in dist/
bun run preview      # serve the built app
bun run test         # Vitest: dates, target history, streaks, per-discipline math, timers
```

`bun run icons` regenerates the PWA icons from `scripts/generate-icons.mjs` (no image dependencies).

## What is inside

- **Today** — streak header, a glow card per discipline, quick log and today's timeline.
- **Disciplines** — five editable built-ins plus custom disciplines with five tracking modes (`numeric`, `event`, `duration`, `timer`, `custom`).
- **Calendar** — day / week / month views with chronological timelines, gaps, and editable entries.
- **Statistics** — consistency heatmap (adapted component in `src/components/ui/activity-heatmap.tsx`) and per-discipline stats.
- **Settings** — target editing, week start, JSON backup, CSV export, validated restore, update checker.

### Data rules

- `activities` is the only source for calendar, timeline and stats.
- Every activity stores a UTC timestamp plus a `localDate` computed in the device timezone at write time, so day bucketing never drifts.
- Changing a target **appends** a revision to `discipline.targetHistory`. Past days are scored against the revision that was active then.
- Timer elapsed time is derived from stored timestamps (`sessionStartedAt`, `runStartedAt`, `accumulatedMs`), so backgrounding, locking or reloading does not lose or inflate time.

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

`REQUEST_INSTALL_PACKAGES` is declared; the first update asks the user to allow installs from Repeat. The WebView profile is untouched, so data survives.

```bash
bun run build
bun run android:sync    # copies dist/ into the Android project
bun run android:open    # Android Studio
bun run android:build   # assembleRelease (needs JDK + Android SDK)
```

Add the signed APK URL, its SHA-256 and `versionCode` to `platforms.android` in the manifest when releasing. Data is never migrated by deleting the database.

### Desktop (Electron)

`electron/main.cjs` loads `dist/index.html`, serves version info and performs updates over IPC: downloads the installer, verifies SHA-256, launches it and quits so the installer can replace the app. `deleteAppDataOnUninstall` is `false`, so uninstalling keeps user data unless explicitly removed.

```bash
bun run electron:dev
bun run electron:build   # NSIS installer in release/
```

Set `REPEAT_UPDATE_MANIFEST_URL` to the hosted manifest when packaging; without it the app reads the bundled `dist/releases/manifest.json`. Add `platforms.desktop` with `url` + `sha256` for desktop updates.

## Platform notes

- The PWA installs from the browser menu and works offline after the first visit.
- The Android project is scaffolded and the update plugin is implemented, but **no APK was compiled or installed in this environment** because the Android SDK/Gradle toolchain is absent here. Run `bun run android:build` on a machine with the SDK.
- Electron packaging was not executed in this environment either; the build config is in `package.json`.
