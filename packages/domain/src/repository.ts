import { v4 as uuid } from "uuid";
import { z } from "zod";

import {
  Client,
  CurrencyCode,
  DomainSnapshot,
  Invoice,
  InvoiceDetail,
  InvoiceLine,
  InvoiceStatus,
  PaymentStatus,
  Product
} from "./entities";
import { demoSnapshot } from "./data";
import { buildInvoiceDetail } from "./services/invoiceService";

export const invoiceLineInputSchema = z.object({
  productId: z.string().min(1),
  quantity: z.number().positive(),
  unitPrice: z.number().positive(),
  discountRate: z.number().min(0).max(0.9).optional(),
  taxRateId: z.string().optional(),
  description: z.string().optional()
});

export const invoiceInputSchema = z.object({
  clientId: z.string().min(1),
  issueDate: z.string().min(1),
  dueDate: z.string().min(1),
  currency: z.custom<CurrencyCode>(),
  lineItems: z.array(invoiceLineInputSchema).min(1),
  notes: z.string().optional()
});

export type InvoiceInput = z.infer<typeof invoiceInputSchema>;
export type InvoiceLineInput = z.infer<typeof invoiceLineInputSchema>;

const cloneSnapshot = (snapshot: DomainSnapshot): DomainSnapshot => ({
  clients: snapshot.clients.map((client) => ({ ...client })),
  products: snapshot.products.map((product) => ({ ...product })),
  taxRates: snapshot.taxRates.map((rate) => ({ ...rate })),
  invoices: snapshot.invoices.map((invoice) => ({
    ...invoice,
    lineItems: invoice.lineItems.map((line) => ({ ...line }))
  }))
});

export class InMemoryDatabase {
  private snapshot: DomainSnapshot;

  constructor(initialSnapshot: DomainSnapshot = demoSnapshot) {
    this.snapshot = cloneSnapshot(initialSnapshot);
  }

  getSnapshot(): DomainSnapshot {
    return cloneSnapshot(this.snapshot);
  }

  listClients(): Client[] {
    return [...this.snapshot.clients];
  }

  listProducts(): Product[] {
    return [...this.snapshot.products];
  }

  listInvoices(): Invoice[] {
    return [...this.snapshot.invoices];
  }

  getInvoiceDetail(id: string): InvoiceDetail | undefined {
    const invoice = this.snapshot.invoices.find((item) => item.id === id);
    return invoice ? buildInvoiceDetail(invoice, this.snapshot) : undefined;
  }

  createInvoice(input: InvoiceInput): InvoiceDetail {
    const payload = invoiceInputSchema.parse(input);
    const now = new Date().toISOString();
    const invoiceId = uuid();
    const invoiceCode = `FAC-${new Date(payload.issueDate)
      .toISOString()
      .slice(0, 7)
      .replace("-", "")}-${invoiceId.slice(0, 4).toUpperCase()}`;

    const lineItems: InvoiceLine[] = payload.lineItems.map((line) => ({
      id: uuid(),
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

  updateInvoiceStatus(
    id: string,
    status: InvoiceStatus,
    paymentStatus?: PaymentStatus
  ): InvoiceDetail {
    const invoice = this.snapshot.invoices.find((item) => item.id === id);
    if (!invoice) {
      throw new Error(`Facture ${id} introuvable`);
    }

    invoice.status = status;
    invoice.paymentStatus = paymentStatus ?? invoice.paymentStatus;
    invoice.updatedAt = new Date().toISOString();

    return buildInvoiceDetail(invoice, this.snapshot);
  }

  seedClient(client: Client) {
    this.snapshot.clients = this.snapshot.clients
      .filter((existing) => existing.id !== client.id)
      .concat({ ...client });
  }

  seedProduct(product: Product) {
    this.snapshot.products = this.snapshot.products
      .filter((existing) => existing.id !== product.id)
      .concat({ ...product });
  }
}
