export type LanguageCode = "fr" | "en" | "ar";

export interface Address {
  street: string;
  postalCode: string;
  city: string;
  country: string;
}

export interface Contact {
  fullName: string;
  email: string;
  phone?: string;
  language: LanguageCode;
}

export interface Client {
  id: string;
  code: string;
  companyName: string;
  contact: Contact;
  billingAddress: Address;
  shippingAddress?: Address;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface TaxRate {
  id: string;
  label: string;
  percentage: number;
  country: string;
}

export interface Product {
  id: string;
  sku: string;
  name: string;
  unitPrice: number;
  currency: CurrencyCode;
  taxRateId: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export type CurrencyCode = "EUR" | "USD" | "TND";

export interface InvoiceLine {
  id: string;
  productId: string;
  quantity: number;
  unitPrice: number;
  discountRate?: number;
  taxRateId?: string;
  description?: string;
}

export type InvoiceStatus = "draft" | "sent" | "overdue" | "paid" | "cancelled";
export type PaymentStatus = "unpaid" | "partial" | "paid";

export interface Invoice {
  id: string;
  code: string;
  clientId: string;
  issueDate: string;
  dueDate: string;
  currency: CurrencyCode;
  status: InvoiceStatus;
  paymentStatus: PaymentStatus;
  lineItems: InvoiceLine[];
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface DetailedInvoiceLine extends InvoiceLine {
  product: Product;
  taxRate: TaxRate;
  netAmount: number;
  taxAmount: number;
  grossAmount: number;
}

export interface InvoiceTotals {
  netTotal: number;
  taxTotal: number;
  grossTotal: number;
}

export interface InvoiceDetail extends Invoice {
  client: Client;
  lines: DetailedInvoiceLine[];
  totals: InvoiceTotals;
}

export interface DomainSnapshot {
  clients: Client[];
  products: Product[];
  taxRates: TaxRate[];
  invoices: Invoice[];
}
