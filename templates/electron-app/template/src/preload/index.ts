import { contextBridge, ipcRenderer } from "electron";
import { electronAPI } from "@electron-toolkit/preload";

// Expose safe IPC to the renderer process
const api = {
  ping: () => ipcRenderer.send("ping"),
};

if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld("electron", electronAPI);
    contextBridge.exposeInMainWorld("api", api);
  } catch (error) {
    console.error(error);
  }
} else {
  // @ts-ignore (for non-isolated contexts)
  window.electron = electronAPI;
  // @ts-ignore
  window.api = api;
}
