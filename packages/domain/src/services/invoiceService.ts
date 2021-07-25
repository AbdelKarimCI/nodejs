import {
  Client,
  DetailedInvoiceLine,
  DomainSnapshot,
  Invoice,
  InvoiceDetail,
  InvoiceLine,
  InvoiceTotals,
  Product,
  TaxRate
} from "../entities";

export interface InvoiceComputationOptions {
  products?: Product[];
  taxRates?: TaxRate[];
}

const toFixed2 = (value: number): number =>
  Math.round((value + Number.EPSILON) * 100) / 100;

const resolveProduct = (line: InvoiceLine, products: Product[]): Product => {
  const product =
    products.find((item) => item.id === line.productId) ??
    (() => {
      throw new Error(`Produit introuvable pour la ligne ${line.id}`);
    })();
  return product;
};

const resolveTaxRate = (
  line: InvoiceLine,
  product: Product,
  taxRates: TaxRate[]
): TaxRate => {
  const taxId = line.taxRateId ?? product.taxRateId;
  const rate =
    taxRates.find((item) => item.id === taxId) ??
    (() => {
      throw new Error(`TVA introuvable pour la ligne ${line.id}`);
    })();
  return rate;
};

export const computeLineAmounts = (
  line: InvoiceLine,
  products: Product[],
  taxRates: TaxRate[]
): DetailedInvoiceLine => {
  const product = resolveProduct(line, products);
  const taxRate = resolveTaxRate(line, product, taxRates);
  const quantity = line.quantity;
  const discount = line.discountRate ?? 0;
  const effectiveUnitPrice = line.unitPrice * (1 - discount);
  const netAmount = quantity * effectiveUnitPrice;
  const taxAmount = netAmount * taxRate.percentage;
  const grossAmount = netAmount + taxAmount;

  return {
    ...line,
    product,
    taxRate,
    netAmount: toFixed2(netAmount),
    taxAmount: toFixed2(taxAmount),
    grossAmount: toFixed2(grossAmount)
  };
};

export const computeInvoiceTotals = (
  invoice: Invoice,
  options: InvoiceComputationOptions
): InvoiceTotals => {
  if (!options.products || !options.taxRates) {
    throw new Error(
      "Produits et taux de taxe requis pour le calcul des totaux de facture."
    );
  }

  const lines = invoice.lineItems.map((line) =>
    computeLineAmounts(line, options.products!, options.taxRates!)
  );

  const netTotal = lines.reduce((acc, line) => acc + line.netAmount, 0);
  const taxTotal = lines.reduce((acc, line) => acc + line.taxAmount, 0);

  return {
    netTotal: toFixed2(netTotal),
    taxTotal: toFixed2(taxTotal),
    grossTotal: toFixed2(netTotal + taxTotal)
  };
};

export const buildInvoiceDetail = (
  invoice: Invoice,
  snapshot: DomainSnapshot
): InvoiceDetail => {
  const client =
    snapshot.clients.find((item) => item.id === invoice.clientId) ??
    (() => {
      throw new Error(
        `Client ${invoice.clientId} introuvable pour la facture ${invoice.id}`
      );
    })();

  const lines = invoice.lineItems.map((line) =>
    computeLineAmounts(line, snapshot.products, snapshot.taxRates)
  );

  const totals = lines.reduce(
    (acc, line) => {
      acc.netTotal += line.netAmount;
      acc.taxTotal += line.taxAmount;
      acc.grossTotal += line.grossAmount;
      return acc;
    },
    { netTotal: 0, taxTotal: 0, grossTotal: 0 }
  );

  return {
    ...invoice,
    client,
    lines,
    totals: {
      netTotal: toFixed2(totals.netTotal),
      taxTotal: toFixed2(totals.taxTotal),
      grossTotal: toFixed2(totals.grossTotal)
    }
  };
};

export const findClientInvoices = (
  clientId: string,
  snapshot: DomainSnapshot
): InvoiceDetail[] =>
  snapshot.invoices
    .filter((invoice) => invoice.clientId === clientId)
    .map((invoice) => buildInvoiceDetail(invoice, snapshot));

export const summarizeClient = (
  client: Client,
  snapshot: DomainSnapshot
) => {
  const invoices = findClientInvoices(client.id, snapshot);
  const totals = invoices.reduce(
    (acc, detail) => {
      acc.net += detail.totals.netTotal;
      acc.tax += detail.totals.taxTotal;
      acc.gross += detail.totals.grossTotal;
      return acc;
    },
    { net: 0, tax: 0, gross: 0 }
  );

  return {
    client,
    invoices,
    totals: {
      net: toFixed2(totals.net),
      tax: toFixed2(totals.tax),
      gross: toFixed2(totals.gross)
    }
  };
};
