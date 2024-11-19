import { app, BrowserWindow, ipcMain } from "electron";
import path from "path";
import url from "url";

import {
  DomainEntityKind,
  DomainEvent,
  DomainEventAction,
  InMemoryDatabase,
  buildInvoiceDetail,
  clientInputSchema,
  clientUpdateSchema,
  demoSnapshot,
  invoiceInputSchema,
  invoiceLineInputSchema,
  invoiceLineUpdateSchema,
  invoiceUpdateSchema,
  productInputSchema,
  productUpdateSchema
} from "@billing/domain";

const db = new InMemoryDatabase(demoSnapshot);
const subscriptions = new Map<string, () => void>();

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

ipcMain.handle("domain:clients:list", () => db.listClients());

ipcMain.handle(
  "domain:clients:search",
  (_event, args: { query?: string; limit?: number } | undefined) => {
    const term = (args?.query ?? "").trim();
    const limit = Math.min(Math.max(args?.limit ?? 50, 1), 200);
    return db.searchClients(term).slice(0, limit);
  }
);

ipcMain.handle("domain:clients:create", (_event, payload) => {
  const input = clientInputSchema.parse(payload);
  return db.createClient(input);
});

ipcMain.handle(
  "domain:clients:update",
  (_event, args: { id: string; patch: unknown }) => {
    const input = clientUpdateSchema.parse(args.patch);
    return db.updateClient(args.id, input);
  }
);

ipcMain.handle("domain:clients:delete", (_event, id: string) => {
  db.deleteClient(id);
});

ipcMain.handle("domain:products:list", () => db.listProducts());

ipcMain.handle(
  "domain:products:search",
  (_event, args: { query?: string; limit?: number } | undefined) => {
    const term = (args?.query ?? "").trim();
    const limit = Math.min(Math.max(args?.limit ?? 50, 1), 200);
    return db.searchProducts(term).slice(0, limit);
  }
);

ipcMain.handle("domain:products:create", (_event, payload) => {
  const input = productInputSchema.parse(payload);
  return db.createProduct(input);
});

ipcMain.handle(
  "domain:products:update",
  (_event, args: { id: string; patch: unknown }) => {
    const input = productUpdateSchema.parse(args.patch);
    return db.updateProduct(args.id, input);
  }
);

ipcMain.handle("domain:products:delete", (_event, id: string) => {
  db.deleteProduct(id);
});

ipcMain.handle("domain:tax:list", () => db.listTaxRates());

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

ipcMain.handle(
  "domain:invoice:search",
  (_event, args: { query?: string; limit?: number } | undefined) => {
    const term = (args?.query ?? "").trim();
    const limit = Math.min(Math.max(args?.limit ?? 50, 1), 200);
    return db.searchInvoices(term).slice(0, limit);
  }
);

ipcMain.handle(
  "domain:invoice:update",
  (_event, args: { id: string; patch: unknown }) => {
    const input = invoiceUpdateSchema.parse(args.patch);
    return db.updateInvoice(args.id, input);
  }
);

ipcMain.handle("domain:invoice:delete", (_event, id: string) => {
  db.deleteInvoice(id);
});

ipcMain.handle(
  "domain:invoice:line:add",
  (_event, args: { id: string; payload: unknown }) => {
    const input = invoiceLineInputSchema.parse(args.payload);
    return db.addInvoiceLine(args.id, input);
  }
);

ipcMain.handle(
  "domain:invoice:line:update",
  (_event, args: { id: string; lineId: string; patch: unknown }) => {
    const input = invoiceLineUpdateSchema.parse(args.patch);
    return db.updateInvoiceLine(args.id, args.lineId, input);
  }
);

ipcMain.handle(
  "domain:invoice:line:remove",
  (_event, args: { id: string; lineId: string }) => {
    return db.removeInvoiceLine(args.id, args.lineId);
  }
);

ipcMain.handle(
  "domain:analytics:summary",
  (_event, args: { asOf?: string } | undefined) => {
    const reference = args?.asOf ?? new Date();
    return db.getAnalyticsSummary(reference);
  }
);

ipcMain.handle(
  "domain:audit:list",
  (
    _event,
    args:
      | {
          entity?: DomainEntityKind;
          action?: DomainEventAction;
          scopeId?: string;
          since?: string;
          limit?: number;
        }
      | undefined
  ) => {
    const limit = Math.min(Math.max(args?.limit ?? 50, 1), 200);
    return db.listAuditLog({
      entity: args?.entity,
      action: args?.action,
      scopeId: args?.scopeId,
      since: args?.since,
      limit
    });
  }
);

ipcMain.on(
  "domain:events:subscribe",
  (
    event,
    args: {
      requestId: string;
      entity?: DomainEntityKind;
      action?: DomainEventAction;
      scopeId?: string;
      replay?: number;
    }
  ) => {
    const { requestId, entity, action, scopeId } = args;
    const replay = Math.min(Math.max(args.replay ?? 0, 0), 200);

    const listener = (domainEvent: DomainEvent) => {
      if (entity && domainEvent.entity !== entity) {
        return;
      }
      if (action && domainEvent.action !== action) {
        return;
      }
      if (scopeId && domainEvent.scopeId !== scopeId) {
        return;
      }
      event.sender.send("domain:events:push", {
        requestId,
        event: domainEvent
      });
    };

    subscriptions.get(requestId)?.();

    const unsubscribe = db.subscribe(listener, { replay });
    const cleanup = () => {
      unsubscribe();
      event.sender.removeListener("destroyed", cleanup);
      subscriptions.delete(requestId);
    };

    event.sender.once("destroyed", cleanup);
    subscriptions.set(requestId, cleanup);
    event.sender.send("domain:events:ready", { requestId });
  }
);

ipcMain.on(
  "domain:events:unsubscribe",
  (_event, args: { requestId: string }) => {
    const cleanup = subscriptions.get(args.requestId);
    if (cleanup) {
      cleanup();
    }
  }
);
