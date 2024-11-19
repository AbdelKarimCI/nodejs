import { contextBridge, ipcRenderer } from "electron";

contextBridge.exposeInMainWorld("billingApi", {
  snapshot: () => ipcRenderer.invoke("domain:snapshot"),
  listClients: () => ipcRenderer.invoke("domain:clients:list"),
  searchClients: (query: string, limit?: number) =>
    ipcRenderer.invoke("domain:clients:search", { query, limit }),
  createClient: (payload: unknown) =>
    ipcRenderer.invoke("domain:clients:create", payload),
  updateClient: (id: string, patch: unknown) =>
    ipcRenderer.invoke("domain:clients:update", { id, patch }),
  deleteClient: (id: string) =>
    ipcRenderer.invoke("domain:clients:delete", id),
  listProducts: () => ipcRenderer.invoke("domain:products:list"),
  searchProducts: (query: string, limit?: number) =>
    ipcRenderer.invoke("domain:products:search", { query, limit }),
  createProduct: (payload: unknown) =>
    ipcRenderer.invoke("domain:products:create", payload),
  updateProduct: (id: string, patch: unknown) =>
    ipcRenderer.invoke("domain:products:update", { id, patch }),
  deleteProduct: (id: string) =>
    ipcRenderer.invoke("domain:products:delete", id),
  listTaxRates: () => ipcRenderer.invoke("domain:tax:list"),
  listInvoices: () => ipcRenderer.invoke("domain:invoice:list"),
  searchInvoices: (query: string, limit?: number) =>
    ipcRenderer.invoke("domain:invoice:search", { query, limit }),
  getInvoice: (id: string) => ipcRenderer.invoke("domain:invoice:get", id),
  createInvoice: (payload: unknown) =>
    ipcRenderer.invoke("domain:invoice:create", payload),
  updateInvoice: (id: string, patch: unknown) =>
    ipcRenderer.invoke("domain:invoice:update", { id, patch }),
  deleteInvoice: (id: string) =>
    ipcRenderer.invoke("domain:invoice:delete", id),
  addInvoiceLine: (id: string, payload: unknown) =>
    ipcRenderer.invoke("domain:invoice:line:add", { id, payload }),
  updateInvoiceLine: (id: string, lineId: string, patch: unknown) =>
    ipcRenderer.invoke("domain:invoice:line:update", { id, lineId, patch }),
  removeInvoiceLine: (id: string, lineId: string) =>
    ipcRenderer.invoke("domain:invoice:line:remove", { id, lineId }),
  analyticsSummary: (asOf?: string) =>
    ipcRenderer.invoke("domain:analytics:summary", { asOf }),
  auditLog: (filters: {
    entity?: string;
    action?: string;
    scopeId?: string;
    since?: string;
    limit?: number;
  }) => ipcRenderer.invoke("domain:audit:list", filters),
  subscribeEvents: (
    filters: {
      entity?: string;
      action?: string;
      scopeId?: string;
      replay?: number;
    },
    handler: (event: unknown) => void
  ) => {
    const requestId = `evt-${Date.now().toString(36)}-${Math.random()
      .toString(16)
      .slice(2)}`;
    const pushListener = (
      _event: Electron.IpcRendererEvent,
      payload: { requestId: string; event: unknown }
    ) => {
      if (payload.requestId === requestId) {
        handler(payload.event);
      }
    };
    let readyListener: ((event: Electron.IpcRendererEvent, payload: { requestId: string }) => void) | null =
      null;

    const ready = new Promise<void>((resolve) => {
      readyListener = (
        _event: Electron.IpcRendererEvent,
        payload: { requestId: string }
      ) => {
        if (payload.requestId === requestId) {
          if (readyListener) {
            ipcRenderer.removeListener(
              "domain:events:ready",
              readyListener
            );
          }
          resolve();
        }
      };
      ipcRenderer.on("domain:events:ready", readyListener);
    });

    ipcRenderer.on("domain:events:push", pushListener);
    ipcRenderer.send("domain:events:subscribe", {
      requestId,
      ...filters
    });

    const unsubscribe = () => {
      ipcRenderer.send("domain:events:unsubscribe", { requestId });
      ipcRenderer.removeListener("domain:events:push", pushListener);
      if (readyListener) {
        ipcRenderer.removeListener("domain:events:ready", readyListener);
      }
    };

    return { ready, unsubscribe };
  }
});
