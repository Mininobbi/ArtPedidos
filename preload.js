const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("desktopAPI", {
  isDesktop: true,
  loadOrders: () => ipcRenderer.invoke("orders:load"),
  saveOrders: (orders) => ipcRenderer.invoke("orders:save", orders),
  getDataPath: () => ipcRenderer.invoke("orders:dataPath"),
  openDataFolder: () => ipcRenderer.invoke("orders:openDataFolder"),
});
