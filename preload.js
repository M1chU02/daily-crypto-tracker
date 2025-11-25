const { contextBridge } = require("electron");

contextBridge.exposeInMainWorld("cryptoTrackerAPI", {
  // Placeholder for future IPC calls or file-based persistence
});
