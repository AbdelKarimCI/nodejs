import { randomUUID } from "node:crypto";
import { z } from "zod";

import {
  Address,
  Client,
  DomainSnapshot,
  Invoice,
  InvoiceDetail,
  InvoiceLine,
  InvoiceStatus,
  PaymentStatus,
  Product,
  TaxRate
} from "./entities";
import { demoSnapshot } from "./data";
import {
  AnalyticsSummary,
  buildAnalyticsSummary
} from "./services/analyticsService";
import { buildInvoiceDetail } from "./services/invoiceService";

export type DomainEntityKind =
  | "client"
  | "product"
  | "invoice"
  | "invoice-line"
  | "snapshot"
  | "analytics";

export type DomainEventAction =
  | "created"
  | "updated"
  | "deleted"
  | "status-changed"
  | "line-added"
  | "line-updated"
  | "line-removed"
  | "snapshot-imported"
  | "analytics-generated";

export interface DomainEvent<T = unknown> {
  id: string;
  entity: DomainEntityKind;
  action: DomainEventAction;
  timestamp: string;
  scopeId?: string;
  payload: T;
  previous?: unknown;
  context?: Record<string, unknown>;
}

export type DomainEventListener = (event: DomainEvent) => void;

export interface AuditQuery {
  entity?: DomainEntityKind;
  action?: DomainEventAction;
  scopeId?: string;
  since?: string;
  limit?: number;
}

const MAX_AUDIT_ENTRIES = 500;

const languageSchema = z.enum(["fr", "en", "ar"]);
const currencySchema = z.enum(["EUR", "USD", "TND"]);

const addressSchema = z.object({
  street: z.string().min(1, "Rue requise."),
  postalCode: z.string().min(1, "Code postal requis."),
  city: z.string().min(1, "Ville requise."),
  country: z.string().min(1, "Pays requis.")
});

const addressUpdateSchema = addressSchema.partial();

const contactSchema = z.object({
  fullName: z.string().min(1, "Nom complet requis."),
  email: z.string().email("Email invalide."),
  phone: z.string().min(3, "Téléphone trop court.").optional(),
  language: languageSchema
});

const contactUpdateSchema = contactSchema.partial();

export const clientInputSchema = z.object({
  code: z.string().min(2, "Code client trop court."),
  companyName: z.string().min(1, "Raison sociale requise."),
  contact: contactSchema,
  billingAddress: addressSchema,
  shippingAddress: addressSchema.optional(),
  isActive: z.boolean().default(true)
});

export const clientUpdateSchema = z.object({
  code: z.string().min(2).optional(),
  companyName: z.string().min(1).optional(),
  contact: contactUpdateSchema.optional(),
  billingAddress: addressUpdateSchema.optional(),
  shippingAddress: addressUpdateSchema.nullable().optional(),
  isActive: z.boolean().optional()
});

export const productInputSchema = z.object({
  sku: z.string().min(1, "SKU requis."),
  name: z.string().min(1, "Nom requis."),
  unitPrice: z.number().positive("Prix unitaire doit être positif."),
  currency: currencySchema,
  taxRateId: z.string().min(1, "TVA requise."),
  isActive: z.boolean().default(true)
});

export const productUpdateSchema = z.object({
  sku: z.string().min(1).optional(),
  name: z.string().min(1).optional(),
  unitPrice: z.number().positive().optional(),
  currency: currencySchema.optional(),
  taxRateId: z.string().min(1).optional(),
  isActive: z.boolean().optional()
});

export const invoiceLineInputSchema = z.object({
  productId: z.string().min(1),
  quantity: z.number().positive(),
  unitPrice: z.number().positive(),
  discountRate: z.number().min(0).max(0.9).optional(),
  taxRateId: z.string().min(1).optional(),
  description: z.string().optional()
});

export const invoiceLineUpdateSchema = z.object({
  productId: z.string().min(1).optional(),
  quantity: z.number().positive().optional(),
  unitPrice: z.number().positive().optional(),
  discountRate: z.number().min(0).max(0.9).optional(),
  taxRateId: z.string().min(1).nullable().optional(),
  description: z.string().optional()
});

export const invoiceInputSchema = z.object({
  clientId: z.string().min(1),
  issueDate: z.string().min(1),
  dueDate: z.string().min(1),
  currency: currencySchema,
  lineItems: z.array(invoiceLineInputSchema).min(1),
  notes: z.string().optional()
});

export const invoiceUpdateSchema = z.object({
  clientId: z.string().min(1).optional(),
  issueDate: z.string().min(1).optional(),
  dueDate: z.string().min(1).optional(),
  currency: currencySchema.optional(),
  status: z.custom<InvoiceStatus>().optional(),
  paymentStatus: z.custom<PaymentStatus>().optional(),
  notes: z.string().nullable().optional()
});

export type ClientInput = z.infer<typeof clientInputSchema>;
export type ClientUpdateInput = z.infer<typeof clientUpdateSchema>;
export type ProductInput = z.infer<typeof productInputSchema>;
export type ProductUpdateInput = z.infer<typeof productUpdateSchema>;
export type InvoiceInput = z.infer<typeof invoiceInputSchema>;
export type InvoiceUpdateInput = z.infer<typeof invoiceUpdateSchema>;
export type InvoiceLineInput = z.infer<typeof invoiceLineInputSchema>;
export type InvoiceLineUpdateInput = z.infer<typeof invoiceLineUpdateSchema>;

const hasMeaningfulValue = (value: unknown): boolean => {
  if (value === undefined) {
    return false;
  }
  if (value === null) {
    return true;
  }
  if (Array.isArray(value)) {
    return value.length > 0 && value.some(hasMeaningfulValue);
  }
  if (typeof value === "object") {
    return Object.values(value as Record<string, unknown>).some(
      hasMeaningfulValue
    );
  }
  return true;
};

const cloneAddress = (address: Address): Address => structuredClone(address);

const cloneClientEntity = (client: Client): Client => structuredClone(client);

const cloneSnapshot = (snapshot: DomainSnapshot): DomainSnapshot =>
  structuredClone(snapshot);

const buildInvoiceCode = (issueDate: string, invoiceId: string): string => {
  const normalized = new Date(issueDate).toISOString().slice(0, 7).replace("-", "");
  return `FAC-${normalized}-${invoiceId.slice(0, 4).toUpperCase()}`;
};

const normaliseText = (value: string): string =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

export class InMemoryDatabase {
  private snapshot: DomainSnapshot;
  private auditLog: DomainEvent[] = [];
  private readonly listeners = new Set<DomainEventListener>();

  private cloneEventValue<T>(value: T): T {
    return structuredClone(value);
  }

  private recordEvent<T>(
    event: Omit<DomainEvent<T>, "id" | "timestamp"> &
      Partial<Pick<DomainEvent<T>, "timestamp">>
  ): void {
    const entry: DomainEvent<T> = {
      ...event,
      id: randomUUID(),
      timestamp: event.timestamp ?? new Date().toISOString(),
      payload: this.cloneEventValue(event.payload),
      previous:
        event.previous === undefined
          ? undefined
          : this.cloneEventValue(event.previous),
      context: event.context
        ? this.cloneEventValue(event.context)
        : undefined
    };
    if (event.scopeId) {
      entry.scopeId = event.scopeId;
    }

    this.auditLog = [...this.auditLog, entry];
    if (this.auditLog.length > MAX_AUDIT_ENTRIES) {
      this.auditLog = this.auditLog.slice(-MAX_AUDIT_ENTRIES);
    }

    for (const listener of this.listeners) {
      const cloned = this.cloneEventValue(entry) as DomainEvent;
      queueMicrotask(() => listener(cloned));
    }
  }

  constructor(initialSnapshot: DomainSnapshot = demoSnapshot) {
    this.reset(initialSnapshot, "initialisation");
  }

  subscribe(
    listener: DomainEventListener,
    options?: { signal?: AbortSignal; replay?: number }
  ): () => void {
    const unsubscribe = () => {
      this.listeners.delete(listener);
    };

    if (options?.signal?.aborted) {
      return unsubscribe;
    }

    this.listeners.add(listener);

    if (options?.signal) {
      options.signal.addEventListener("abort", unsubscribe, { once: true });
    }

    if (options?.replay && options.replay > 0) {
      const history = this.listAuditLog({ limit: options.replay }).reverse();
      for (const event of history) {
        queueMicrotask(() => listener(this.cloneEventValue(event)));
      }
    }

    return unsubscribe;
  }

  listAuditLog(query: AuditQuery = {}): DomainEvent[] {
    const { entity, action, scopeId, since, limit = 50 } = query;
    let sinceDate: Date | null = null;

    if (since) {
      const candidate = new Date(since);
      if (Number.isNaN(candidate.getTime())) {
        throw new Error("Filtre since invalide pour l'audit.");
      }
      sinceDate = candidate;
    }

    return this.auditLog
      .filter((event) => {
        if (entity && event.entity !== entity) {
          return false;
        }
        if (action && event.action !== action) {
          return false;
        }
        if (scopeId && event.scopeId !== scopeId) {
          return false;
        }
        if (sinceDate && new Date(event.timestamp) < sinceDate) {
          return false;
        }
        return true;
      })
      .slice(-limit)
      .reverse()
      .map((event) => this.cloneEventValue(event));
  }

  reset(snapshot: DomainSnapshot, reason = "reset"): void {
    this.snapshot = cloneSnapshot(snapshot);
    this.auditLog = [];
    this.recordEvent({
      entity: "snapshot",
      action: "snapshot-imported",
      payload: this.getSnapshot(),
      context: { reason }
    });
  }

  getSnapshot(): DomainSnapshot {
    return cloneSnapshot(this.snapshot);
  }

  getAnalyticsSummary(referenceDate: Date | string = new Date()): AnalyticsSummary {
    const normalized =
      typeof referenceDate === "string"
        ? new Date(referenceDate)
        : new Date(referenceDate);
    if (Number.isNaN(normalized.getTime())) {
      throw new Error("Date de référence invalide pour l'analyse.");
    }
    const summary = buildAnalyticsSummary(this.snapshot, normalized);
    this.recordEvent({
      entity: "analytics",
      action: "analytics-generated",
      payload: summary,
      context: { referenceDate: normalized.toISOString() }
    });
    return summary;
  }

  listClients(): Client[] {
    return this.getSnapshot().clients;
  }

  getClient(id: string): Client | undefined {
    return this.listClients().find((client) => client.id === id);
  }

  searchClients(term: string): Client[] {
    const normalized = normaliseText(term.trim());
    if (!normalized) {
      return this.listClients();
    }

    return this.listClients().filter((client) => {
      const haystack = [
        client.code,
        client.companyName,
        client.contact.fullName,
        client.contact.email,
        client.contact.phone ?? "",
        client.billingAddress.city,
        client.billingAddress.country
      ];

      return haystack.some((value) =>
        normaliseText(String(value)).includes(normalized)
      );
    });
  }

  listProducts(): Product[] {
    return this.getSnapshot().products;
  }

  getProduct(id: string): Product | undefined {
    return this.listProducts().find((product) => product.id === id);
  }

  searchProducts(term: string): Product[] {
    const normalized = normaliseText(term.trim());
    if (!normalized) {
      return this.listProducts();
    }

    return this.listProducts().filter((product) => {
      const haystack = [
        product.sku,
        product.name,
        product.currency,
        product.isActive ? "actif" : "inactif"
      ];
      return haystack.some((value) =>
        normaliseText(String(value)).includes(normalized)
      );
    });
  }

  listTaxRates(): TaxRate[] {
    return this.getSnapshot().taxRates;
  }

  listInvoices(): Invoice[] {
    return this.getSnapshot().invoices;
  }

  getInvoice(id: string): Invoice | undefined {
    const invoice = this.snapshot.invoices.find((item) => item.id === id);
    return invoice ? { ...invoice } : undefined;
  }

  getInvoiceDetail(id: string): InvoiceDetail | undefined {
    const invoice = this.snapshot.invoices.find((item) => item.id === id);
    return invoice ? buildInvoiceDetail(invoice, this.snapshot) : undefined;
  }

  searchInvoices(term: string): InvoiceDetail[] {
    const normalized = normaliseText(term.trim());
    const source = normalized
      ? this.snapshot.invoices.filter((invoice) => {
          const client = this.snapshot.clients.find(
            (item) => item.id === invoice.clientId
          );
          const productMatches = invoice.lineItems.some((line) => {
            const product = this.snapshot.products.find(
              (item) => item.id === line.productId
            );
            return product
              ? normaliseText(product.name).includes(normalized) ||
                  normaliseText(product.sku).includes(normalized)
              : false;
          });

          const fields = [
            invoice.code,
            invoice.id,
            invoice.status,
            invoice.paymentStatus,
            invoice.currency,
            invoice.notes ?? "",
            client?.companyName ?? "",
            client?.contact.fullName ?? "",
            client?.code ?? ""
          ];

          return (
            productMatches ||
            fields.some((value) =>
              normaliseText(String(value)).includes(normalized)
            )
          );
        })
      : this.snapshot.invoices;

    return source.map((invoice) => buildInvoiceDetail(invoice, this.snapshot));
  }

  createClient(input: ClientInput): Client {
    const payload = clientInputSchema.parse(input);
    if (
      this.snapshot.clients.some((client) => client.code === payload.code)
    ) {
      throw new Error(`Le code client ${payload.code} est déjà utilisé.`);
    }

    const now = new Date().toISOString();
    const client: Client = {
      id: randomUUID(),
      code: payload.code,
      companyName: payload.companyName,
      contact: { ...payload.contact },
      billingAddress: cloneAddress(payload.billingAddress),
      shippingAddress: payload.shippingAddress
        ? cloneAddress(payload.shippingAddress)
        : undefined,
      isActive: payload.isActive ?? true,
      createdAt: now,
      updatedAt: now
    };

    this.snapshot.clients = [client, ...this.snapshot.clients];
    const created = cloneClientEntity(client);
    this.recordEvent({
      entity: "client",
      action: "created",
      payload: created,
      scopeId: created.id,
      context: { code: created.code }
    });
    return created;
  }

  updateClient(id: string, changes: ClientUpdateInput): Client {
    const updates = clientUpdateSchema.parse(changes);
    if (!hasMeaningfulValue(updates)) {
      throw new Error("Aucune modification fournie pour le client.");
    }

    const client = this.snapshot.clients.find((item) => item.id === id);
    if (!client) {
      throw new Error(`Client ${id} introuvable.`);
    }
    const previousState = cloneClientEntity(client);

    if (
      updates.code &&
      updates.code !== client.code &&
      this.snapshot.clients.some((item) => item.code === updates.code)
    ) {
      throw new Error(`Le code client ${updates.code} est déjà utilisé.`);
    }

    if (updates.code) {
      client.code = updates.code;
    }
    if (updates.companyName) {
      client.companyName = updates.companyName;
    }
    if (updates.isActive !== undefined) {
      client.isActive = updates.isActive;
    }
    if (updates.contact) {
      client.contact = { ...client.contact, ...updates.contact };
    }
    if (updates.billingAddress) {
      client.billingAddress = {
        ...client.billingAddress,
        ...updates.billingAddress
      };
    }
    if (updates.shippingAddress !== undefined) {
      if (updates.shippingAddress === null) {
        delete client.shippingAddress;
      } else {
        const existing = client.shippingAddress ?? client.billingAddress;
        client.shippingAddress = {
          ...existing,
          ...updates.shippingAddress
        };
      }
    }

    client.updatedAt = new Date().toISOString();
    const updated = cloneClientEntity(client);
    this.recordEvent({
      entity: "client",
      action: "updated",
      payload: updated,
      previous: previousState,
      scopeId: updated.id,
      context: { code: updated.code }
    });
    return updated;
  }

  deleteClient(id: string): void {
    const client = this.snapshot.clients.find((item) => item.id === id);
    if (!client) {
      throw new Error(`Client ${id} introuvable.`);
    }

    const hasInvoices = this.snapshot.invoices.some(
      (invoice) => invoice.clientId === id
    );
    if (hasInvoices) {
      throw new Error(
        "Suppression impossible : des factures sont encore liées à ce client."
      );
    }

    this.snapshot.clients = this.snapshot.clients.filter(
      (item) => item.id !== id
    );
    const removed = cloneClientEntity(client);
    this.recordEvent({
      entity: "client",
      action: "deleted",
      payload: removed,
      scopeId: removed.id,
      context: { code: removed.code }
    });
  }

  createProduct(input: ProductInput): Product {
    const payload = productInputSchema.parse(input);
    if (
      this.snapshot.products.some((product) => product.sku === payload.sku)
    ) {
      throw new Error(`Le SKU produit ${payload.sku} est déjà utilisé.`);
    }

    this.ensureTaxRate(payload.taxRateId);

    const now = new Date().toISOString();
    const product: Product = {
      id: randomUUID(),
      sku: payload.sku,
      name: payload.name,
      unitPrice: payload.unitPrice,
      currency: payload.currency,
      taxRateId: payload.taxRateId,
      isActive: payload.isActive ?? true,
      createdAt: now,
      updatedAt: now
    };

    this.snapshot.products = [product, ...this.snapshot.products];
    const created = { ...product };
    this.recordEvent({
      entity: "product",
      action: "created",
      payload: created,
      scopeId: created.id,
      context: { sku: created.sku }
    });
    return created;
  }

  updateProduct(id: string, changes: ProductUpdateInput): Product {
    const updates = productUpdateSchema.parse(changes);
    if (!hasMeaningfulValue(updates)) {
      throw new Error("Aucune modification fournie pour le produit.");
    }

    const product = this.snapshot.products.find((item) => item.id === id);
    if (!product) {
      throw new Error(`Produit ${id} introuvable.`);
    }
    const previousState = { ...product };

    if (
      updates.sku &&
      updates.sku !== product.sku &&
      this.snapshot.products.some((item) => item.sku === updates.sku)
    ) {
      throw new Error(`Le SKU ${updates.sku} est déjà utilisé.`);
    }

    if (updates.sku) {
      product.sku = updates.sku;
    }
    if (updates.name) {
      product.name = updates.name;
    }
    if (updates.unitPrice !== undefined) {
      product.unitPrice = updates.unitPrice;
    }
    if (updates.currency) {
      product.currency = updates.currency;
    }
    if (updates.taxRateId) {
      this.ensureTaxRate(updates.taxRateId);
      product.taxRateId = updates.taxRateId;
    }
    if (updates.isActive !== undefined) {
      product.isActive = updates.isActive;
    }

    product.updatedAt = new Date().toISOString();
    const updated = { ...product };
    this.recordEvent({
      entity: "product",
      action: "updated",
      payload: updated,
      previous: previousState,
      scopeId: updated.id,
      context: { sku: updated.sku }
    });
    return updated;
  }

  deleteProduct(id: string): void {
    const product = this.snapshot.products.find((item) => item.id === id);
    if (!product) {
      throw new Error(`Produit ${id} introuvable.`);
    }

    const used = this.snapshot.invoices.some((invoice) =>
      invoice.lineItems.some((line) => line.productId === id)
    );
    if (used) {
      throw new Error(
        "Suppression impossible : des lignes de facture utilisent ce produit."
      );
    }

    this.snapshot.products = this.snapshot.products.filter(
      (item) => item.id !== id
    );
    const removed = { ...product };
    this.recordEvent({
      entity: "product",
      action: "deleted",
      payload: removed,
      scopeId: removed.id,
      context: { sku: removed.sku }
    });
  }

  createInvoice(input: InvoiceInput): InvoiceDetail {
    const payload = invoiceInputSchema.parse(input);
    this.ensureClient(payload.clientId);
    payload.lineItems.forEach((line) => {
      this.ensureProduct(line.productId);
      if (line.taxRateId) {
        this.ensureTaxRate(line.taxRateId);
      }
    });

    const now = new Date().toISOString();
    const invoiceId = randomUUID();
    const invoiceCode = buildInvoiceCode(payload.issueDate, invoiceId);

    const lineItems: InvoiceLine[] = payload.lineItems.map((line) => ({
      id: randomUUID(),
      productId: line.productId,
      quantity: line.quantity,
      unitPrice: line.unitPrice,
      discountRate: line.discountRate,
      taxRateId: line.taxRateId,
      description: line.description
    }));

    const invoice: Invoice = {
      id: invoiceId,
      code: invoiceCode,
      clientId: payload.clientId,
      issueDate: payload.issueDate,
      dueDate: payload.dueDate,
      currency: payload.currency,
      status: "draft",
      paymentStatus: "unpaid",
      lineItems,
      notes: payload.notes,
      createdAt: now,
      updatedAt: now
    };

    this.snapshot.invoices = [invoice, ...this.snapshot.invoices];
    const detail = buildInvoiceDetail(invoice, this.snapshot);
    this.recordEvent({
      entity: "invoice",
      action: "created",
      payload: detail,
      scopeId: detail.id,
      context: { clientId: detail.client.id, currency: detail.currency }
    });
    return detail;
  }

  updateInvoice(id: string, changes: InvoiceUpdateInput): InvoiceDetail {
    const updates = invoiceUpdateSchema.parse(changes);
    if (!hasMeaningfulValue(updates)) {
      throw new Error("Aucune modification fournie pour la facture.");
    }

    const invoice = this.ensureInvoice(id);
    const previousDetail = buildInvoiceDetail(
      structuredClone(invoice),
      this.snapshot
    );

    if (updates.clientId) {
      this.ensureClient(updates.clientId);
      invoice.clientId = updates.clientId;
    }
    if (updates.issueDate) {
      invoice.issueDate = updates.issueDate;
      invoice.code = buildInvoiceCode(updates.issueDate, invoice.id);
    }
    if (updates.dueDate) {
      invoice.dueDate = updates.dueDate;
    }
    if (updates.currency) {
      invoice.currency = updates.currency;
    }
    if (updates.status) {
      invoice.status = updates.status;
    }
    if (updates.paymentStatus) {
      invoice.paymentStatus = updates.paymentStatus;
    }
    if (updates.notes !== undefined) {
      invoice.notes = updates.notes ?? undefined;
    }

    invoice.updatedAt = new Date().toISOString();
    const detail = buildInvoiceDetail(invoice, this.snapshot);
    this.recordEvent({
      entity: "invoice",
      action: "updated",
      payload: detail,
      previous: previousDetail,
      scopeId: detail.id,
      context: {
        status: detail.status,
        paymentStatus: detail.paymentStatus
      }
    });
    return detail;
  }

  deleteInvoice(id: string): void {
    const invoice = this.snapshot.invoices.find((item) => item.id === id);
    if (!invoice) {
      throw new Error(`Facture ${id} introuvable.`);
    }
    const detail = buildInvoiceDetail(invoice, this.snapshot);
    this.snapshot.invoices = this.snapshot.invoices.filter(
      (item) => item.id !== id
    );
    this.recordEvent({
      entity: "invoice",
      action: "deleted",
      payload: detail,
      scopeId: detail.id,
      context: { clientId: detail.client.id }
    });
  }

  addInvoiceLine(invoiceId: string, input: InvoiceLineInput): InvoiceDetail {
    const invoice = this.ensureInvoice(invoiceId);
    const payload = invoiceLineInputSchema.parse(input);
    this.ensureProduct(payload.productId);
    if (payload.taxRateId) {
      this.ensureTaxRate(payload.taxRateId);
    }

    const beforeDetail = buildInvoiceDetail(
      structuredClone(invoice),
      this.snapshot
    );
    const lineId = randomUUID();

    invoice.lineItems.push({
      id: lineId,
      productId: payload.productId,
      quantity: payload.quantity,
      unitPrice: payload.unitPrice,
      discountRate: payload.discountRate,
      taxRateId: payload.taxRateId,
      description: payload.description
    });

    invoice.updatedAt = new Date().toISOString();
    const detail = buildInvoiceDetail(invoice, this.snapshot);
    const addedLine =
      detail.lines.find((line) => line.id === lineId) ?? undefined;

    if (addedLine) {
      this.recordEvent({
        entity: "invoice-line",
        action: "line-added",
        payload: addedLine,
        scopeId: addedLine.id,
        context: { invoiceId }
      });
    }

    this.recordEvent({
      entity: "invoice",
      action: "line-added",
      payload: detail,
      previous: beforeDetail,
      scopeId: detail.id,
      context: { lineId }
    });

    return detail;
  }

  updateInvoiceLine(
    invoiceId: string,
    lineId: string,
    changes: InvoiceLineUpdateInput
  ): InvoiceDetail {
    const updates = invoiceLineUpdateSchema.parse(changes);
    if (!hasMeaningfulValue(updates)) {
      throw new Error("Aucune modification fournie pour la ligne de facture.");
    }

    const invoice = this.ensureInvoice(invoiceId);
    const beforeDetail = buildInvoiceDetail(
      structuredClone(invoice),
      this.snapshot
    );
    const line = this.ensureInvoiceLine(invoice, lineId);
    const previousLine = { ...line };

    if (updates.productId) {
      this.ensureProduct(updates.productId);
      line.productId = updates.productId;
    }
    if (updates.quantity !== undefined) {
      line.quantity = updates.quantity;
    }
    if (updates.unitPrice !== undefined) {
      line.unitPrice = updates.unitPrice;
    }
    if (updates.discountRate !== undefined) {
      line.discountRate = updates.discountRate;
    }
    if (updates.taxRateId !== undefined) {
      if (updates.taxRateId === null) {
        delete line.taxRateId;
      } else {
        this.ensureTaxRate(updates.taxRateId);
        line.taxRateId = updates.taxRateId;
      }
    }
    if (updates.description !== undefined) {
      line.description = updates.description;
    }

    invoice.updatedAt = new Date().toISOString();
    const detail = buildInvoiceDetail(invoice, this.snapshot);
    const updatedLine =
      detail.lines.find((item) => item.id === lineId) ?? undefined;

    if (updatedLine) {
      this.recordEvent({
        entity: "invoice-line",
        action: "line-updated",
        payload: updatedLine,
        previous: previousLine,
        scopeId: updatedLine.id,
        context: { invoiceId }
      });
    }

    this.recordEvent({
      entity: "invoice",
      action: "line-updated",
      payload: detail,
      previous: beforeDetail,
      scopeId: detail.id,
      context: { lineId }
    });

    return detail;
  }

  removeInvoiceLine(invoiceId: string, lineId: string): InvoiceDetail {
    const invoice = this.ensureInvoice(invoiceId);
    if (invoice.lineItems.length === 1) {
      throw new Error(
        "Une facture doit conserver au moins une ligne de détail."
      );
    }

    const beforeDetail = buildInvoiceDetail(
      structuredClone(invoice),
      this.snapshot
    );
    const removedLine = beforeDetail.lines.find((line) => line.id === lineId);

    const line = this.ensureInvoiceLine(invoice, lineId);

    invoice.lineItems = invoice.lineItems.filter((item) => item.id !== lineId);
    invoice.updatedAt = new Date().toISOString();
    const detail = buildInvoiceDetail(invoice, this.snapshot);

    if (removedLine) {
      this.recordEvent({
        entity: "invoice-line",
        action: "line-removed",
        payload: removedLine,
        previous: removedLine,
        scopeId: removedLine.id,
        context: { invoiceId }
      });
    } else {
      this.recordEvent({
        entity: "invoice-line",
        action: "line-removed",
        payload: { ...line },
        scopeId: line.id,
        context: { invoiceId }
      });
    }

    this.recordEvent({
      entity: "invoice",
      action: "line-removed",
      payload: detail,
      previous: beforeDetail,
      scopeId: detail.id,
      context: { lineId }
    });

    return detail;
  }

  updateInvoiceStatus(
    id: string,
    status: InvoiceStatus,
    paymentStatus?: PaymentStatus
  ): InvoiceDetail {
    const invoice = this.ensureInvoice(id);
    const previousDetail = buildInvoiceDetail(
      structuredClone(invoice),
      this.snapshot
    );
    invoice.status = status;
    invoice.paymentStatus = paymentStatus ?? invoice.paymentStatus;
    invoice.updatedAt = new Date().toISOString();
    const detail = buildInvoiceDetail(invoice, this.snapshot);
    this.recordEvent({
      entity: "invoice",
      action: "status-changed",
      payload: detail,
      previous: previousDetail,
      scopeId: detail.id,
      context: {
        status: detail.status,
        paymentStatus: detail.paymentStatus
      }
    });
    return detail;
  }

  seedClient(client: Client) {
    this.snapshot.clients = this.snapshot.clients
      .filter((existing) => existing.id !== client.id)
      .concat(cloneClientEntity(client));
  }

  seedProduct(product: Product) {
    this.snapshot.products = this.snapshot.products
      .filter((existing) => existing.id !== product.id)
      .concat({ ...product });
  }

  private ensureClient(id: string): Client {
    const client = this.snapshot.clients.find((item) => item.id === id);
    if (!client) {
      throw new Error(`Client ${id} introuvable.`);
    }
    return client;
  }

  private ensureProduct(id: string): Product {
    const product = this.snapshot.products.find((item) => item.id === id);
    if (!product) {
      throw new Error(`Produit ${id} introuvable.`);
    }
    return product;
  }

  private ensureTaxRate(id: string): TaxRate {
    const rate = this.snapshot.taxRates.find((item) => item.id === id);
    if (!rate) {
      throw new Error(`Taux de taxe ${id} introuvable.`);
    }
    return rate;
  }

  private ensureInvoice(id: string): Invoice {
    const invoice = this.snapshot.invoices.find((item) => item.id === id);
    if (!invoice) {
      throw new Error(`Facture ${id} introuvable.`);
    }
    return invoice;
  }

  private ensureInvoiceLine(invoice: Invoice, lineId: string): InvoiceLine {
    const line = invoice.lineItems.find((item) => item.id === lineId);
    if (!line) {
      throw new Error(`Ligne ${lineId} introuvable.`);
    }
    return line;
  }
}
