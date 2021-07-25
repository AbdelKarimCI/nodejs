import { contextBridge, ipcRenderer } from "electron";

contextBridge.exposeInMainWorld("billingApi", {
  snapshot: () => ipcRenderer.invoke("domain:snapshot"),
  listInvoices: () => ipcRenderer.invoke("domain:invoice:list"),
  getInvoice: (id: string) => ipcRenderer.invoke("domain:invoice:get", id),
  createInvoice: (payload: unknown) =>
    ipcRenderer.invoke("domain:invoice:create", payload)
});
