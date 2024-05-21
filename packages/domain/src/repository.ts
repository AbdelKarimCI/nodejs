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

export class InMemoryDatabase {
  private snapshot: DomainSnapshot;

  constructor(initialSnapshot: DomainSnapshot = demoSnapshot) {
    this.snapshot = cloneSnapshot(initialSnapshot);
  }

  reset(snapshot: DomainSnapshot): void {
    this.snapshot = cloneSnapshot(snapshot);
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
    return buildAnalyticsSummary(this.snapshot, normalized);
  }

  listClients(): Client[] {
    return this.getSnapshot().clients;
  }

  getClient(id: string): Client | undefined {
    return this.listClients().find((client) => client.id === id);
  }

  listProducts(): Product[] {
    return this.getSnapshot().products;
  }

  getProduct(id: string): Product | undefined {
    return this.listProducts().find((product) => product.id === id);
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
    return cloneClientEntity(client);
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
    return cloneClientEntity(client);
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
    return { ...product };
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
    return { ...product };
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
    return buildInvoiceDetail(invoice, this.snapshot);
  }

  updateInvoice(id: string, changes: InvoiceUpdateInput): InvoiceDetail {
    const updates = invoiceUpdateSchema.parse(changes);
    if (!hasMeaningfulValue(updates)) {
      throw new Error("Aucune modification fournie pour la facture.");
    }

    const invoice = this.ensureInvoice(id);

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
    return buildInvoiceDetail(invoice, this.snapshot);
  }

  deleteInvoice(id: string): void {
    const invoice = this.snapshot.invoices.find((item) => item.id === id);
    if (!invoice) {
      throw new Error(`Facture ${id} introuvable.`);
    }
    this.snapshot.invoices = this.snapshot.invoices.filter(
      (item) => item.id !== id
    );
  }

  addInvoiceLine(invoiceId: string, input: InvoiceLineInput): InvoiceDetail {
    const invoice = this.ensureInvoice(invoiceId);
    const payload = invoiceLineInputSchema.parse(input);
    this.ensureProduct(payload.productId);
    if (payload.taxRateId) {
      this.ensureTaxRate(payload.taxRateId);
    }

    invoice.lineItems.push({
      id: randomUUID(),
      productId: payload.productId,
      quantity: payload.quantity,
      unitPrice: payload.unitPrice,
      discountRate: payload.discountRate,
      taxRateId: payload.taxRateId,
      description: payload.description
    });

    invoice.updatedAt = new Date().toISOString();
    return buildInvoiceDetail(invoice, this.snapshot);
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
    const line = this.ensureInvoiceLine(invoice, lineId);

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
    return buildInvoiceDetail(invoice, this.snapshot);
  }

  removeInvoiceLine(invoiceId: string, lineId: string): InvoiceDetail {
    const invoice = this.ensureInvoice(invoiceId);
    if (invoice.lineItems.length === 1) {
      throw new Error(
        "Une facture doit conserver au moins une ligne de détail."
      );
    }

    const exists = invoice.lineItems.some((line) => line.id === lineId);
    if (!exists) {
      throw new Error(`Ligne ${lineId} introuvable pour la facture ${invoiceId}.`);
    }

    invoice.lineItems = invoice.lineItems.filter((line) => line.id !== lineId);
    invoice.updatedAt = new Date().toISOString();
    return buildInvoiceDetail(invoice, this.snapshot);
  }

  updateInvoiceStatus(
    id: string,
    status: InvoiceStatus,
    paymentStatus?: PaymentStatus
  ): InvoiceDetail {
    const invoice = this.ensureInvoice(id);
    invoice.status = status;
    invoice.paymentStatus = paymentStatus ?? invoice.paymentStatus;
    invoice.updatedAt = new Date().toISOString();
    return buildInvoiceDetail(invoice, this.snapshot);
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
