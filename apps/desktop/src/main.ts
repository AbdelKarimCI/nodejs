import { app, BrowserWindow, ipcMain } from "electron";
import path from "path";
import url from "url";

import {
  InMemoryDatabase,
  buildInvoiceDetail,
  demoSnapshot,
  invoiceInputSchema
} from "@billing/domain";

const db = new InMemoryDatabase(demoSnapshot);

const getStartUrl = () => {
  if (process.env.DESKTOP_URL) {
    return process.env.DESKTOP_URL;
  }

  if (app.isPackaged) {
    return url.format({
      pathname: path.resolve(__dirname, "../../web/dist/index.html"),
      protocol: "file:",
      slashes: true
    });
  }

  return "http://localhost:3000";
};

const createWindow = async () => {
  const mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    webPreferences: {
      preload: path.resolve(__dirname, "preload.js")
    },
    title: "Facturation Node.js – Desktop"
  });

  const entryUrl = getStartUrl();

  if (entryUrl.startsWith("http")) {
    await mainWindow.loadURL(entryUrl);
  } else {
    await mainWindow.loadFile(entryUrl.replace("file://", ""));
  }

  if (!app.isPackaged) {
    mainWindow.webContents.openDevTools({ mode: "detach" });
  }
};

app.whenReady().then(createWindow);

app.on("activate", () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow().catch((error) => {
      // eslint-disable-next-line no-console
      console.error("Erreur lors de la création de la fenêtre Electron", error);
    });
  }
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});

ipcMain.handle("domain:snapshot", () => db.getSnapshot());

ipcMain.handle("domain:invoice:create", (_event, payload) => {
  const input = invoiceInputSchema.parse(payload);
  return db.createInvoice(input);
});

ipcMain.handle("domain:invoice:get", (_event, id: string) =>
  db.getInvoiceDetail(id)
);

ipcMain.handle("domain:invoice:list", () => {
  const snapshot = db.getSnapshot();
  return snapshot.invoices.map((invoice) =>
    buildInvoiceDetail(invoice, snapshot)
  );
});
