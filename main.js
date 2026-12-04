const { app, BrowserWindow, ipcMain, shell, Menu } = require("electron");
const fs = require("fs");
const path = require("path");

function getOrdersFilePath() {
  return path.join(app.getPath("userData"), "orders.json");
}

function readOrdersFromDisk() {
  const filePath = getOrdersFilePath();
  try {
    if (!fs.existsSync(filePath)) {
      return [];
    }
    const raw = fs.readFileSync(filePath, "utf8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    console.error("Error reading orders.json:", err);
    return [];
  }
}

function writeOrdersToDisk(orders) {
  const filePath = getOrdersFilePath();
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const tmpPath = `${filePath}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(orders, null, 2), "utf8");
  fs.renameSync(tmpPath, filePath);
  return true;
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1240,
    height: 820,
    minWidth: 780,
    minHeight: 560,
    title: "ArtPedidos — Gestor de Pedidos de Arte",
    backgroundColor: "#faf7f2",
    icon: path.join(__dirname, "assets", "icon.png"),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  Menu.setApplicationMenu(null);
  win.loadFile(path.join(__dirname, "index.html"));

  // Open external links (such as WhatsApp) in the system default browser
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith("https://") || url.startsWith("http://")) {
      shell.openExternal(url);
    }
    return { action: "deny" };
  });
}

app.whenReady().then(() => {
  ipcMain.handle("orders:load", () => readOrdersFromDisk());
  ipcMain.handle("orders:save", (_event, orders) => writeOrdersToDisk(orders));
  ipcMain.handle("orders:dataPath", () => getOrdersFilePath());
  ipcMain.handle("orders:openDataFolder", () => {
    const filePath = getOrdersFilePath();
    if (!fs.existsSync(filePath)) {
      writeOrdersToDisk([]);
    }
    shell.showItemInFolder(filePath);
  });

  createWindow();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});
