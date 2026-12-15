const { app, BrowserWindow, ipcMain, shell } = require("electron");
const path = require("node:path");
const fs = require("node:fs");
const fsp = require("node:fs/promises");
const crypto = require("node:crypto");
const https = require("node:https");
const http = require("node:http");
const { spawn } = require("node:child_process");

const DEV_URL = process.env.REPEAT_DEV_URL;
// Packaged builds read the hosted feed, the same one the Android app uses.
const MANIFEST_URL =
  process.env.REPEAT_UPDATE_MANIFEST_URL || "https://kivo-daily.vercel.app/app/releases/manifest.json";
let mainWindow = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1180,
    height: 840,
    minWidth: 380,
    minHeight: 620,
    backgroundColor: "#151517",
    title: "Kivo",
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith("https://")) void shell.openExternal(url);
    return { action: "deny" };
  });

  if (DEV_URL) {
    void mainWindow.loadURL(DEV_URL);
  } else {
    void mainWindow.loadFile(path.join(__dirname, "..", "dist", "index.html"));
  }
}

function fetchBuffer(url, redirects = 0) {
  return new Promise((resolve, reject) => {
    if (redirects > 5) {
      reject(new Error("Too many redirects while downloading the update."));
      return;
    }
    const client = url.startsWith("https:") ? https : http;
    const request = client.get(url, { headers: { "user-agent": "Kivo-Updater" } }, (response) => {
      if (response.statusCode && response.statusCode >= 300 && response.statusCode < 400 && response.headers.location) {
        const next = new URL(response.headers.location, url).toString();
        response.resume();
        fetchBuffer(next, redirects + 1).then(resolve, reject);
        return;
      }
      if (response.statusCode !== 200) {
        reject(new Error(`Update download failed with HTTP ${response.statusCode}.`));
        response.resume();
        return;
      }
      const chunks = [];
      response.on("data", (chunk) => chunks.push(chunk));
      response.on("end", () => resolve(Buffer.concat(chunks)));
      response.on("error", reject);
    });
    request.on("error", reject);
    request.setTimeout(120000, () => request.destroy(new Error("The update download timed out.")));
  });
}

async function readManifest() {
  if (MANIFEST_URL) {
    const raw = await fetchBuffer(MANIFEST_URL);
    return JSON.parse(raw.toString("utf8"));
  }
  const local = path.join(app.getAppPath(), "dist", "releases", "manifest.json");
  const raw = await fsp.readFile(local, "utf8");
  return JSON.parse(raw);
}

function compareVersions(a, b) {
  const left = String(a).replace(/^v/i, "").split(/[.+-]/).map((part) => Number.parseInt(part, 10) || 0);
  const right = String(b).replace(/^v/i, "").split(/[.+-]/).map((part) => Number.parseInt(part, 10) || 0);
  for (let index = 0; index < Math.max(left.length, right.length); index += 1) {
    const diff = (left[index] || 0) - (right[index] || 0);
    if (diff !== 0) return diff > 0 ? 1 : -1;
  }
  return 0;
}

ipcMain.handle("repeat:version", () => app.getVersion());

ipcMain.handle("repeat:check", async () => {
  const manifest = await readManifest();
  const entry = (manifest.platforms && manifest.platforms.desktop) || manifest.latest;
  if (!entry || !entry.version) throw new Error("The release manifest has no desktop release.");
  return {
    available: compareVersions(entry.version, app.getVersion()) > 0,
    version: entry.version,
    notes: Array.isArray(entry.notes) ? entry.notes : [],
    url: entry.url,
    sha256: entry.sha256
  };
});

/** Single-quoted PowerShell literal, safe for paths with spaces or quotes. */
function psLiteral(value) {
  return `'${String(value).replace(/'/g, "''")}'`;
}

/**
 * The old NSIS uninstaller returns a non-zero code on some installs even when it
 * removes Kivo. The new installer treats that code as "Kivo cannot be closed" and
 * gives up, which is why in-app updates from 1.0.10 did nothing. This helper waits
 * for Kivo to exit, runs the old uninstaller itself (ignoring its exit code), then
 * runs the new installer and starts the new version.
 */
function writeUpdateHelper({ installer, installDir, logFile }) {
  const script = `$ErrorActionPreference = 'Stop'
$log = ${psLiteral(logFile)}
function Write-Log([string] $text) {
  try { Add-Content -LiteralPath $log -Value ("{0} {1}" -f (Get-Date -Format s), $text) } catch { }
}
$installer = ${psLiteral(installer)}
$installDir = ${psLiteral(installDir)}
try {
  Write-Log 'waiting for Kivo to close'
  for ($i = 0; $i -lt 120; $i++) {
    if (-not (Get-Process -Name 'Kivo' -ErrorAction SilentlyContinue)) { break }
    Start-Sleep -Milliseconds 500
  }
  Start-Sleep -Milliseconds 700

  $uninstaller = Join-Path $installDir 'Uninstall Kivo.exe'
  if (Test-Path $uninstaller) {
    # Run in place, as a plain silent uninstall. A temp copy or the --updated
    # flag makes some old uninstallers return exit code 2.
    $old = Start-Process -FilePath $uninstaller -ArgumentList '/S','/KEEP_APP_DATA','/currentuser' -Wait -PassThru
    Write-Log ("old uninstaller exit " + $old.ExitCode)
  }

  $exe = Join-Path $installDir 'Kivo.exe'
  for ($i = 0; $i -lt 120; $i++) {
    if (-not (Test-Path $exe)) { break }
    Start-Sleep -Milliseconds 500
  }
  if (Test-Path $exe) {
    Write-Log 'app files remain; removing the old folder'
    Remove-Item -LiteralPath $installDir -Recurse -Force -ErrorAction SilentlyContinue
  }
  Get-ChildItem 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall' -ErrorAction SilentlyContinue | ForEach-Object {
    $row = Get-ItemProperty $_.PSPath -ErrorAction SilentlyContinue
    if ($row.DisplayName -like 'Kivo*') { Remove-Item -LiteralPath $_.PSPath -Recurse -Force -ErrorAction SilentlyContinue }
  }

  Write-Log 'starting the new installer'
  $new = Start-Process -FilePath $installer -ArgumentList '/S' -Wait -PassThru
  Write-Log ("installer exit " + $new.ExitCode)
  if (Test-Path $exe) {
    Start-Process -FilePath $exe
    Write-Log 'started the new version'
  } else {
    Write-Log 'the installer did not create Kivo.exe; opening it for a manual install'
    Start-Process -FilePath $installer
  }
} catch {
  Write-Log ("update failed: " + $_.Exception.Message)
  if (Test-Path $installer) { try { Start-Process -FilePath $installer } catch { } }
}
`;
  const scriptPath = path.join(app.getPath("temp"), `kivo-update-${Date.now()}.ps1`);
  fs.writeFileSync(scriptPath, script, "utf8");
  return scriptPath;
}

ipcMain.handle("repeat:install", async (_event, payload) => {
  try {
    if (process.platform !== "win32") {
      return { ok: false, message: "Desktop updates install through the Windows installer." };
    }
    if (!payload || typeof payload.url !== "string" || typeof payload.sha256 !== "string" || !payload.sha256) {
      return { ok: false, message: "The update is missing a download URL or checksum." };
    }
    const fileName = path.basename(String(payload.fileName || "Kivo-Setup.exe")).replace(/[^\w.-]/g, "_");
    if (!fileName.toLowerCase().endsWith(".exe")) {
      return { ok: false, message: "Desktop updates must be a Windows installer." };
    }
    const target = path.join(app.getPath("temp"), fileName);
    const buffer = await fetchBuffer(payload.url);
    const digest = crypto.createHash("sha256").update(buffer).digest("hex");
    if (digest.toLowerCase() !== payload.sha256.toLowerCase()) {
      return { ok: false, message: "The download did not match its checksum. Nothing was installed." };
    }
    await fsp.writeFile(target, buffer);

    const logFile = path.join(app.getPath("temp"), "kivo-update.log");
    const scriptPath = writeUpdateHelper({
      installer: target,
      installDir: path.dirname(app.getPath("exe")),
      logFile
    });
    // A detached PowerShell started directly can exit without running the
    // script on some Windows setups. "start" launches it as its own process,
    // so it survives this app closing.
    const helper = spawn(
      "cmd.exe",
      ["/d", "/c", "start", "", "powershell.exe", "-NoProfile", "-ExecutionPolicy", "Bypass", "-WindowStyle", "Hidden", "-File", scriptPath],
      { detached: true, stdio: "ignore", windowsHide: true }
    );
    helper.unref();
    // The helper waits for this process to exit before it touches any app files.
    setTimeout(() => app.quit(), 1200);
    return {
      ok: true,
      message: "Kivo will close, install the new version and start again. Your data stays. If it does not restart, open " + logFile + "."
    };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "The update could not be installed." };
  }
});

const single = app.requestSingleInstanceLock();
if (!single) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });
  app.whenReady().then(() => {
    createWindow();
    app.on("activate", () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });
  app.on("window-all-closed", () => {
    if (process.platform !== "darwin") app.quit();
  });
}
