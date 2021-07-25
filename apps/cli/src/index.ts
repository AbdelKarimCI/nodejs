#!/usr/bin/env node
import chalk from "chalk";
import { Command } from "commander";
import ora from "ora";

import {
  InMemoryDatabase,
  InvoiceStatus,
  PaymentStatus,
  buildInvoiceDetail
} from "@billing/domain";

const db = new InMemoryDatabase();
const program = new Command();

const formatCurrency = (amount: number, currency = "EUR") =>
  new Intl.NumberFormat("fr-FR", {
    style: "currency",
    currency
  }).format(amount);

program
  .name("billing")
  .description("Console facturation (clients, produits, factures)")
  .version("1.0.0");

program
  .command("clients")
  .description("Liste les clients")
  .option("--with-invoices", "Affiche les factures et les totaux agrégés.")
  .action((options: { withInvoices?: boolean }) => {
    const snapshot = db.getSnapshot();
    if (options.withInvoices) {
      snapshot.clients.forEach((client) => {
        const invoices = snapshot.invoices
          .filter((invoice) => invoice.clientId === client.id)
          .map((invoice) => buildInvoiceDetail(invoice, snapshot));
        const totals = invoices.reduce(
          (acc, detail) => {
            acc.net += detail.totals.netTotal;
            acc.tax += detail.totals.taxTotal;
            acc.gross += detail.totals.grossTotal;
            return acc;
          },
          { net: 0, tax: 0, gross: 0 }
        );
        console.log(
          `${chalk.bold(client.companyName)} (${client.code}) – ${formatCurrency(
            totals.gross,
            clientSummaryCurrency(invoices)
          )} (${invoices.length} facture${invoices.length > 1 ? "s" : ""})`
        );
      });
      return;
    }

    snapshot.clients.forEach((client) => {
      console.log(
        `${chalk.bold(client.companyName)} (${client.code}) – ${
          client.contact.fullName
        }`
      );
    });
  });

program
  .command("products")
  .description("Liste les produits")
  .action(() => {
    db.listProducts().forEach((product) => {
      console.log(
        `${chalk.green(product.name)} (${product.sku}) – ${formatCurrency(
          product.unitPrice,
          product.currency
        )}`
      );
    });
  });

program
  .command("invoices")
  .description("Liste les factures")
  .option("--status <status>", "Filtre par statut", (value) => value as InvoiceStatus)
  .option("--client <clientId>", "Filtre par client")
  .action((options: { status?: InvoiceStatus; client?: string }) => {
    const snapshot = db.getSnapshot();
    const invoices = snapshot.invoices.filter((invoice) => {
      if (options.status && invoice.status !== options.status) {
        return false;
      }
      if (options.client && invoice.clientId !== options.client) {
        return false;
      }
      return true;
    });

    invoices.forEach((invoice) => {
      const detail = buildInvoiceDetail(invoice, snapshot);
      console.log(
        `${chalk.cyan(detail.code)} – ${
          detail.client.companyName
        } – ${formatCurrency(detail.totals.grossTotal, detail.currency)} – ${
          detail.status
        }/${detail.paymentStatus}`
      );
    });

    if (invoices.length === 0) {
      console.log(chalk.yellow("Aucune facture trouvée."));
    }
  });

program
  .command("invoice:create")
  .description("Crée une facture simple (un produit) pour un client.")
  .requiredOption("--client <clientId>", "Identifiant client (ex: cli-001)")
  .requiredOption("--product <productId>", "Identifiant produit (ex: prd-001)")
  .option("--quantity <qty>", "Quantité vendue", (value) => Number(value), 1)
  .option("--price <price>", "Prix unitaire (sinon prix catalogue)", (value) =>
    Number(value)
  )
  .option("--discount <rate>", "Remise (0-0.9)", (value) => Number(value))
  .option("--due-in <days>", "Echéance en jours (défaut 30)", (value) => Number(value), 30)
  .option("--notes <text>", "Notes internes")
  .action(
    async (options: {
      client: string;
      product: string;
      quantity: number;
      price?: number;
      discount?: number;
      dueIn: number;
      notes?: string;
    }) => {
      const spinner = ora("Création de la facture...").start();
      try {
        const snapshot = db.getSnapshot();
        const product = snapshot.products.find(
          (item) => item.id === options.product
        );
        if (!product) {
          throw new Error(`Produit ${options.product} introuvable`);
        }

        const client = snapshot.clients.find(
          (item) => item.id === options.client
        );
        if (!client) {
          throw new Error(`Client ${options.client} introuvable`);
        }

        const issueDate = new Date();
        const dueDate = new Date(issueDate);
        dueDate.setDate(issueDate.getDate() + (options.dueIn ?? 30));

        const detail = db.createInvoice({
          clientId: client.id,
          issueDate: issueDate.toISOString().slice(0, 10),
          dueDate: dueDate.toISOString().slice(0, 10),
          currency: product.currency,
          lineItems: [
            {
              productId: product.id,
              quantity: options.quantity,
              unitPrice: options.price ?? product.unitPrice,
              discountRate: options.discount
            }
          ],
          notes: options.notes
        });

        spinner.succeed(
          `Facture ${detail.code} créée pour ${client.companyName} (${formatCurrency(
            detail.totals.grossTotal,
            detail.currency
          )}).`
        );
      } catch (error) {
        spinner.fail(
          error instanceof Error ? error.message : "Erreur inconnue."
        );
        process.exitCode = 1;
      }
    }
  );

program
  .command("invoice:status <invoiceId>")
  .description("Met à jour le statut d'une facture.")
  .requiredOption("--status <status>", "Nouveau statut (draft|sent|overdue|paid|cancelled)")
  .option(
    "--payment <status>",
    "Statut de paiement (unpaid|partial|paid)",
    (value) => value as PaymentStatus
  )
  .action(
    (invoiceId: string, options: { status: InvoiceStatus; payment?: PaymentStatus }) => {
      try {
        const detail = db.updateInvoiceStatus(
          invoiceId,
          options.status,
          options.payment
        );
        console.log(
          `${chalk.cyan(detail.code)} – ${detail.status}/${detail.paymentStatus}`
        );
      } catch (error) {
        console.error(
          chalk.red(error instanceof Error ? error.message : "Erreur inconnue.")
        );
        process.exitCode = 1;
      }
    }
  );

program.parseAsync(process.argv);

function clientSummaryCurrency(details: ReturnType<typeof buildInvoiceDetail>[]) {
  return details[0]?.currency ?? "EUR";
}
