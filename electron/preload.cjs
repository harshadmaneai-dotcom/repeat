const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("repeat", {
  platform: "desktop",
  getVersion: () => ipcRenderer.invoke("repeat:version"),
  checkForUpdates: () => ipcRenderer.invoke("repeat:check"),
  downloadAndRunUpdate: (payload) => ipcRenderer.invoke("repeat:install", payload)
});
