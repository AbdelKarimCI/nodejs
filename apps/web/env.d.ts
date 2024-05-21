/// <reference types="vite/client" />

import type {
  AnalyticsSummary,
  Client,
  ClientInput,
  ClientUpdateInput,
  DomainSnapshot,
  InvoiceDetail,
  InvoiceInput,
  InvoiceLineInput,
  InvoiceLineUpdateInput,
  InvoiceUpdateInput,
  Product,
  ProductInput,
  ProductUpdateInput,
  TaxRate
} from "@billing/domain";

declare const __APP_VERSION__: string;

declare global {
  interface Window {
    billingApi?: {
      snapshot: () => Promise<DomainSnapshot>;
      listClients: () => Promise<Client[]>;
      createClient: (payload: ClientInput) => Promise<Client>;
      updateClient: (
        id: string,
        payload: ClientUpdateInput
      ) => Promise<Client>;
      deleteClient: (id: string) => Promise<void>;
      listProducts: () => Promise<Product[]>;
      createProduct: (payload: ProductInput) => Promise<Product>;
      updateProduct: (
        id: string,
        payload: ProductUpdateInput
      ) => Promise<Product>;
      deleteProduct: (id: string) => Promise<void>;
      listTaxRates: () => Promise<TaxRate[]>;
      listInvoices: () => Promise<InvoiceDetail[]>;
      getInvoice: (id: string) => Promise<InvoiceDetail | undefined>;
      createInvoice: (payload: InvoiceInput) => Promise<InvoiceDetail>;
      updateInvoice: (
        id: string,
        payload: InvoiceUpdateInput
      ) => Promise<InvoiceDetail>;
      deleteInvoice: (id: string) => Promise<void>;
      addInvoiceLine: (
        id: string,
        payload: InvoiceLineInput
      ) => Promise<InvoiceDetail>;
      updateInvoiceLine: (
        id: string,
        lineId: string,
        payload: InvoiceLineUpdateInput
      ) => Promise<InvoiceDetail>;
      removeInvoiceLine: (
        id: string,
        lineId: string
      ) => Promise<InvoiceDetail>;
      analyticsSummary: (asOf?: string) => Promise<AnalyticsSummary>;
    };
  }
}
