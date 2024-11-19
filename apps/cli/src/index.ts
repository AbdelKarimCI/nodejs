#!/usr/bin/env node
import { setTimeout as delay } from "node:timers/promises";
import chalk from "chalk";
import { Command } from "commander";
import ora from "ora";

import {
  CurrencyCode,
  AnalyticsSummary,
  DomainEntityKind,
  DomainEvent,
  DomainEventAction,
  InMemoryDatabase,
  InvoiceDetail,
  InvoiceStatus,
  LanguageCode,
  PaymentStatus,
  buildInvoiceDetail
} from "@billing/domain";

const db = new InMemoryDatabase();
const program = new Command();

const formatCurrency = (amount: number, currency: CurrencyCode = "EUR") =>
  new Intl.NumberFormat("fr-FR", {
    style: "currency",
    currency
  }).format(amount);

const formatDate = (input: string) =>
  new Date(input).toLocaleDateString("fr-FR");

const formatPercent = (value: number) =>
  new Intl.NumberFormat("fr-FR", {
    style: "percent",
    minimumFractionDigits: 1,
    maximumFractionDigits: 1
  }).format(value);

const run =
  <T extends unknown[]>(action: (...args: T) => void | Promise<void>) =>
  async (...args: T) => {
    try {
      await action(...args);
    } catch (error) {
      console.error(
        chalk.red(error instanceof Error ? error.message : String(error))
      );
      process.exitCode = 1;
    }
  };

const clientSummaryCurrency = (
  details: InvoiceDetail[]
): CurrencyCode => details[0]?.currency ?? "EUR";

const parseNumber = (value: string, label: string) => {
  const parsed = Number(value);
  if (Number.isNaN(parsed)) {
    throw new Error(`${label} doit être un nombre.`);
  }
  return parsed;
};

const parseIntOption = (
  value: string,
  label: string,
  options: { min?: number; max?: number } = {}
) => {
  const parsed = Number.parseInt(value, 10);
  if (Number.isNaN(parsed)) {
    throw new Error(`${label} doit être un entier.`);
  }
  if (Number.isFinite(parsed)) {
    if (options.min !== undefined && parsed < options.min) {
      throw new Error(
        `${label} doit être supérieur ou égal à ${options.min}.`
      );
    }
    if (options.max !== undefined && parsed > options.max) {
      throw new Error(
        `${label} doit être inférieur ou égal à ${options.max}.`
      );
    }
  }
  return parsed;
};

const eventTimeFormat = new Intl.DateTimeFormat("fr-FR", {
  dateStyle: "short",
  timeStyle: "medium"
});

const domainEntityValues: DomainEntityKind[] = [
  "client",
  "product",
  "invoice",
  "invoice-line",
  "snapshot",
  "analytics"
];

const domainActionValues: DomainEventAction[] = [
  "created",
  "updated",
  "deleted",
  "status-changed",
  "line-added",
  "line-updated",
  "line-removed",
  "snapshot-imported",
  "analytics-generated"
];

const parseEntityOption = (value?: string): DomainEntityKind | undefined => {
  if (!value) {
    return undefined;
  }
  const normalized = value.toLowerCase() as DomainEntityKind;
  if (!domainEntityValues.includes(normalized)) {
    throw new Error(
      `Entité inconnue "${value}". Valeurs possibles: ${domainEntityValues.join(
        ", "
      )}.`
    );
  }
  return normalized;
};

const parseActionOption = (value?: string): DomainEventAction | undefined => {
  if (!value) {
    return undefined;
  }
  const normalized = value.toLowerCase() as DomainEventAction;
  if (!domainActionValues.includes(normalized)) {
    throw new Error(
      `Action inconnue "${value}". Valeurs possibles: ${domainActionValues.join(
        ", "
      )}.`
    );
  }
  return normalized;
};

const asRecord = (value: unknown): Record<string, unknown> | null =>
  value && typeof value === "object" ? (value as Record<string, unknown>) : null;

const describeEvent = (event: DomainEvent): string => {
  const payload = asRecord(event.payload);
  switch (event.entity) {
    case "client": {
      const company = typeof payload?.companyName === "string" ? payload.companyName : "";
      const code = typeof payload?.code === "string" ? payload.code : "";
      return [company, code && `(${code})`].filter(Boolean).join(" ");
    }
    case "product": {
      const name = typeof payload?.name === "string" ? payload.name : "";
      const sku = typeof payload?.sku === "string" ? payload.sku : "";
      return [name, sku && `(${sku})`].filter(Boolean).join(" ");
    }
    case "invoice": {
      const code = typeof payload?.code === "string" ? payload.code : "";
      const status = typeof payload?.status === "string" ? payload.status : "";
      const payment =
        typeof payload?.paymentStatus === "string" ? payload.paymentStatus : "";
      return [code, status && `${status}/${payment}`].filter(Boolean).join(" ");
    }
    case "invoice-line": {
      const product = asRecord(payload?.product);
      const productName =
        typeof payload?.productId === "string"
          ? payload.productId
          : undefined;
      const label =
        typeof product?.name === "string"
          ? product.name
          : productName ?? "ligne";
      const quantity =
        typeof payload?.quantity === "number" ? payload.quantity : undefined;
      return quantity ? `${label} x${quantity}` : label;
    }
    case "snapshot": {
      const reason = event.context?.reason;
      return typeof reason === "string" ? reason : "snapshot importée";
    }
    case "analytics": {
      const reference =
        typeof event.context?.referenceDate === "string"
          ? event.context.referenceDate
          : "";
      return reference ? `réf ${reference}` : "calcul analytique";
    }
    default:
      return "";
  }
};

const formatEventLine = (event: DomainEvent): string => {
  const timestamp = eventTimeFormat.format(new Date(event.timestamp));
  const base = `${chalk.gray(`[${timestamp}]`)} ${chalk.cyan(
    event.entity.padEnd(12, " ")
  )} ${chalk.green(event.action.padEnd(15, " "))}`;
  const scope = event.scopeId ? ` ${chalk.yellow(`#${event.scopeId}`)}` : "";
  const contextHint =
    event.context && event.context.reason
      ? ` ${chalk.magenta(event.context.reason)}`
      : "";
  const summary = describeEvent(event);
  const details = summary ? ` - ${summary}` : "";
  return `${base}${scope}${contextHint}${details}`.trim();
};

const printInvoice = (detail: InvoiceDetail) => {
  console.log(
    `${chalk.cyan(detail.code)} - ${detail.client.companyName} (${detail.status}/${detail.paymentStatus})`
  );
  console.log(
    `  Émission: ${formatDate(detail.issueDate)} | Échéance: ${formatDate(
      detail.dueDate
    )}`
  );
  detail.lines.forEach((line) => {
    console.log(
      `  • ${line.product.name} x${line.quantity} -> ${formatCurrency(
        line.grossAmount,
        detail.currency
      )}${line.description ? ` (${line.description})` : ""}`
    );
  });
  console.log(
    `  Total HT: ${formatCurrency(detail.totals.netTotal, detail.currency)} | TVA: ${formatCurrency(
      detail.totals.taxTotal,
      detail.currency
    )} | TTC: ${formatCurrency(detail.totals.grossTotal, detail.currency)}`
  );
};

const printAnalyticsSummary = (summary: AnalyticsSummary) => {
  console.log(chalk.bold("=== Statistiques globales ==="));
  summary.totals.forEach((totals) => {
    console.log(
      `  ${totals.currency} : CA ${formatCurrency(
        totals.gross,
        totals.currency
      )} (HT ${formatCurrency(totals.net, totals.currency)}, TVA ${formatCurrency(
        totals.tax,
        totals.currency
      )})`
    );
  });

  if (summary.yearToDate.length > 0) {
    console.log(chalk.bold("\nAnnée en cours"));
    summary.yearToDate.forEach((entry) => {
      const growth =
        entry.growthRate === null ? "n/a" : formatPercent(entry.growthRate);
      console.log(
        `  ${entry.currency} : ${formatCurrency(
          entry.gross,
          entry.currency
        )} (variation ${growth})`
      );
    });
  }

  console.log(chalk.bold("\nEncours & retards"));
  console.log(
    `  ${summary.outstanding.openInvoices} facture(s) ouvertes, ${summary.outstanding.overdueInvoices} en retard`
  );
  summary.outstanding.totals.forEach((totals) => {
    console.log(
      `  ${totals.currency} : ${formatCurrency(
        totals.gross,
        totals.currency
      )} à encaisser`
    );
  });

  if (summary.outstanding.nextDue.length > 0) {
    console.log(chalk.bold("\nProchaines échéances"));
    summary.outstanding.nextDue.forEach((item) => {
      const label =
        item.daysUntilDue < 0
          ? `${Math.abs(item.daysUntilDue)} j de retard`
          : `${item.daysUntilDue} j restants`;
      console.log(
        `  ${item.code} · ${item.clientName} · ${formatDate(
          item.dueDate
        )} · ${formatCurrency(item.gross, item.currency)} (${label})`
      );
    });
  }

  if (summary.topClients.length > 0) {
    console.log(chalk.bold("\nTop clients"));
    summary.topClients.forEach((client, index) => {
      console.log(
        `  ${index + 1}. ${client.companyName} · ${formatCurrency(
          client.gross,
          client.currency
        )} (${client.invoiceCount} facture${client.invoiceCount > 1 ? "s" : ""})`
      );
    });
  }

  if (summary.revenueByMonth.length > 0) {
    console.log(chalk.bold("\nRevenus mensuels"));
    summary.revenueByMonth
      .slice(-6)
      .forEach((point) => {
        console.log(
          `  ${point.label} (${point.currency}) · ${formatCurrency(
            point.gross,
            point.currency
          )}`
        );
      });
  }
};

program
  .name("billing")
  .description("Console facturation (clients, produits, factures)")
  .version("1.2.0");

program
  .command("clients")
  .description("Liste les clients")
  .option("--with-invoices", "Affiche les factures et les totaux agrégés.")
  .action(
    run((options: { withInvoices?: boolean }) => {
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
            `${chalk.bold(client.companyName)} (${client.code}) - ${formatCurrency(
              totals.gross,
              clientSummaryCurrency(invoices)
            )} (${invoices.length} facture${invoices.length > 1 ? "s" : ""})`
          );
        });
        return;
      }

      snapshot.clients.forEach((client) => {
        console.log(
          `${chalk.bold(client.companyName)} (${client.code}) - ${
            client.contact.fullName
          }${client.isActive ? "" : chalk.yellow(" (inactif)")}`
        );
      });
    })
  );

program
  .command("reports")
  .description(
    "Affiche un résumé analytique (CA, encours, top clients, timeline)."
  )
  .option("--as-of <date>", "Date de référence (YYYY-MM-DD)")
  .action(
    run((options: { asOf?: string }) => {
      const reference = options.asOf ? new Date(options.asOf) : new Date();
      if (Number.isNaN(reference.getTime())) {
        throw new Error("Date de référence invalide.");
      }
      const summary = db.getAnalyticsSummary(reference);
      printAnalyticsSummary(summary);
    })
  );

program
  .command("audit")
  .description("Affiche le journal d'audit du domaine.")
  .option("-e, --entity <entity>", "Filtre entité (client, product, invoice, invoice-line, snapshot, analytics)")
  .option("-a, --action <action>", "Filtre action (created, updated, ...)")
  .option("-s, --scope <id>", "Identifiant précis (clientId, invoiceId, ...)")
  .option("--since <iso>", "À partir d'une date ISO (YYYY-MM-DD)")
  .option("-l, --limit <number>", "Nombre maximum d'événements (défaut 20)", "20")
  .option("--json", "Affiche le JSON brut des événements")
  .action(
    run(
      (options: {
        entity?: string;
        action?: string;
        scope?: string;
        since?: string;
        limit: string;
        json?: boolean;
      }) => {
        const entity = parseEntityOption(options.entity);
        const action = parseActionOption(options.action);
        const scopeId = options.scope?.trim() || undefined;
        const limit = parseIntOption(options.limit, "limit", {
          min: 1,
          max: 200
        });
        const since =
          options.since && options.since.length > 0
            ? (() => {
                const parsed = new Date(options.since);
                if (Number.isNaN(parsed.getTime())) {
                  throw new Error("Paramètre since invalide (date ISO).");
                }
                return parsed.toISOString();
              })()
            : undefined;

        const events = db.listAuditLog({
          entity,
          action,
          scopeId,
          since,
          limit
        });

        if (options.json) {
          console.log(JSON.stringify(events, null, 2));
          return;
        }

        if (events.length === 0) {
          console.log(
            chalk.gray("Aucun événement enregistré pour ces filtres.")
          );
          return;
        }

        events.forEach((event) => {
          console.log(formatEventLine(event));
        });
      }
    )
  );

program
  .command("watch")
  .description("Observe les événements du domaine en temps réel.")
  .option("-e, --entity <entity>", "Filtre entité (client, invoice, ...)")
  .option("-a, --action <action>", "Filtre action (created, updated, ...)")
  .option("-s, --scope <id>", "Identifiant précis (clientId, invoiceId, ...)")
  .option("-r, --replay <count>", "Historique rejoué au démarrage", "5")
  .option(
    "-d, --duration <seconds>",
    "Durée maximale d'écoute (0 = infini)",
    "60"
  )
  .option("--json", "Affiche chaque événement sous forme JSON")
  .action(
    run(
      async (options: {
        entity?: string;
        action?: string;
        scope?: string;
        replay: string;
        duration: string;
        json?: boolean;
      }) => {
        const entity = parseEntityOption(options.entity);
        const action = parseActionOption(options.action);
        const scopeId = options.scope?.trim() || undefined;
        const replay = parseIntOption(options.replay, "replay", {
          min: 0,
          max: 200
        });
        const durationSeconds = parseIntOption(options.duration, "duration", {
          min: 0,
          max: 3600
        });

        const manualController = new AbortController();
        process.once("SIGINT", () => {
          manualController.abort();
        });

        const signals: AbortSignal[] = [manualController.signal];
        if (durationSeconds > 0) {
          signals.push(AbortSignal.timeout(durationSeconds * 1000));
        }

        const signal =
          signals.length === 1
            ? signals[0]
            : typeof AbortSignal.any === "function"
            ? AbortSignal.any(signals)
            : (() => {
                const controller = new AbortController();
                signals.forEach((sig) =>
                  sig.addEventListener(
                    "abort",
                    () => controller.abort(sig.reason),
                    { once: true }
                  )
                );
                return controller.signal;
              })();

        const spinner = options.json
          ? null
          : ora("Écoute des événements du domaine...").start();

        const events: DomainEvent[] = [];

        const unsubscribe = db.subscribe(
          (event) => {
            events.push(event);
            if (options.json) {
              console.log(JSON.stringify(event));
              return;
            }
            if (spinner) {
              spinner.stop();
            }
            console.log(formatEventLine(event));
            if (spinner) {
              spinner.start();
            }
          },
          {
            signal,
            replay
          }
        );

        if (spinner) {
          spinner.start();
        }

        await new Promise<void>((resolve) => {
          signal.addEventListener(
            "abort",
            () => {
              resolve();
            },
            { once: true }
          );
        });

        unsubscribe();

        if (spinner) {
          spinner.stop();
        }

        if (!options.json) {
          if (manualController.signal.aborted) {
            console.log(chalk.gray("Arrêt manuel (Ctrl+C)."));
          } else if (durationSeconds > 0) {
            console.log(
              chalk.gray(
                `Arrêt automatique après ${durationSeconds} seconde(s).`
              )
            );
          }
          console.log(
            chalk.gray(`Total événements reçus: ${events.length}`)
          );
        }

        await delay(50);
      }
    )
  );

program
  .command("client:add")
  .description("Crée un client")
  .requiredOption("--code <code>", "Code client unique (ex: CL-ACME)")
  .requiredOption("--company <name>", "Raison sociale de l'entreprise")
  .requiredOption("--contact <name>", "Nom complet du contact principal")
  .requiredOption("--email <email>", "Email du contact")
  .option("--phone <phone>", "Téléphone du contact")
  .option("--language <code>", "Langue (fr|en|ar)", "fr")
  .requiredOption("--street <value>", "Adresse de facturation : rue")
  .requiredOption("--postal <value>", "Adresse de facturation : code postal")
  .requiredOption("--city <value>", "Adresse de facturation : ville")
  .requiredOption("--country <value>", "Adresse de facturation : pays")
  .option("--ship-street <value>", "Adresse de livraison : rue")
  .option("--ship-postal <value>", "Adresse de livraison : code postal")
  .option("--ship-city <value>", "Adresse de livraison : ville")
  .option("--ship-country <value>", "Adresse de livraison : pays")
  .option("--inactive", "Crée le client en tant qu'inactif")
  .action(
    run((options: {
      code: string;
      company: string;
      contact: string;
      email: string;
      phone?: string;
      language: LanguageCode;
      street: string;
      postal: string;
      city: string;
      country: string;
      shipStreet?: string;
      shipPostal?: string;
      shipCity?: string;
      shipCountry?: string;
      inactive?: boolean;
    }) => {
      const shipping = [
        options.shipStreet,
        options.shipPostal,
        options.shipCity,
        options.shipCountry
      ];
      const providedShipping = shipping.filter(Boolean).length;
      if (providedShipping > 0 && providedShipping < 4) {
        throw new Error(
          "Adresse de livraison incomplète. Fournir les 4 champs (street, postal, city, country)."
        );
      }

      const client = db.createClient({
        code: options.code,
        companyName: options.company,
        contact: {
          fullName: options.contact,
          email: options.email,
          phone: options.phone,
          language: options.language
        },
        billingAddress: {
          street: options.street,
          postalCode: options.postal,
          city: options.city,
          country: options.country
        },
        shippingAddress:
          providedShipping === 4
            ? {
                street: options.shipStreet!,
                postalCode: options.shipPostal!,
                city: options.shipCity!,
                country: options.shipCountry!
              }
            : undefined,
        isActive: !options.inactive
      });

      console.log(
        chalk.green(
          `Client ${client.companyName} créé (${client.id}).`
        )
      );
    })
  );

program
  .command("client:update <clientId>")
  .description("Met à jour un client (champs optionnels)")
  .option("--code <code>", "Nouveau code client")
  .option("--company <name>", "Nouvelle raison sociale")
  .option("--contact <name>", "Nouveau nom complet du contact")
  .option("--email <email>", "Nouvel email du contact")
  .option("--phone <phone>", "Téléphone du contact")
  .option("--language <code>", "Langue (fr|en|ar)")
  .option("--street <value>", "Adresse de facturation : rue")
  .option("--postal <value>", "Adresse de facturation : code postal")
  .option("--city <value>", "Adresse de facturation : ville")
  .option("--country <value>", "Adresse de facturation : pays")
  .option("--ship-street <value>", "Adresse de livraison : rue")
  .option("--ship-postal <value>", "Adresse de livraison : code postal")
  .option("--ship-city <value>", "Adresse de livraison : ville")
  .option("--ship-country <value>", "Adresse de livraison : pays")
  .option("--clear-shipping", "Supprime l'adresse de livraison")
  .option("--active", "Active le client")
  .option("--inactive", "Désactive le client")
  .action(
    run((clientId: string, options: Record<string, unknown>) => {
      const contact: Record<string, unknown> = {};
      if (options.contact) {
        contact.fullName = options.contact;
      }
      if (options.email) {
        contact.email = options.email;
      }
      if (options.phone) {
        contact.phone = options.phone;
      }
      if (options.language) {
        contact.language = options.language;
      }

      const billing: Record<string, unknown> = {};
      if (options.street) billing.street = options.street;
      if (options.postal) billing.postalCode = options.postal;
      if (options.city) billing.city = options.city;
      if (options.country) billing.country = options.country;

      const payload: Record<string, unknown> = {};

      if (options.code) payload.code = options.code;
      if (options.company) payload.companyName = options.company;
      if (Object.keys(contact).length > 0) payload.contact = contact;
      if (Object.keys(billing).length > 0) payload.billingAddress = billing;

      const shippingFields = [
        options["shipStreet"],
        options["shipPostal"],
        options["shipCity"],
        options["shipCountry"]
      ];

      const providedShipping = shippingFields.filter(Boolean).length;
      if (options.clearShipping) {
        payload.shippingAddress = null;
      } else if (providedShipping > 0) {
        payload.shippingAddress = {
          ...(options["shipStreet"] ? { street: options["shipStreet"] } : {}),
          ...(options["shipPostal"] ? { postalCode: options["shipPostal"] } : {}),
          ...(options["shipCity"] ? { city: options["shipCity"] } : {}),
          ...(options["shipCountry"] ? { country: options["shipCountry"] } : {})
        };
      }

      if (options.active) {
        payload.isActive = true;
      } else if (options.inactive) {
        payload.isActive = false;
      }

      const client = db.updateClient(clientId, payload);
      console.log(
        chalk.green(`Client ${client.companyName} mis à jour (${client.id}).`)
      );
    })
  );

program
  .command("client:remove <clientId>")
  .description("Supprime un client (échec si des factures existent)")
  .action(
    run((clientId: string) => {
      db.deleteClient(clientId);
      console.log(chalk.green(`Client ${clientId} supprimé.`));
    })
  );

program
  .command("products")
  .description("Liste les produits")
  .option("--all", "Inclut les produits inactifs")
  .action(
    run((options: { all?: boolean }) => {
      db.listProducts()
        .filter((product) => (options.all ? true : product.isActive))
        .forEach((product) => {
          console.log(
            `${product.isActive ? chalk.green(product.name) : chalk.yellow(product.name)} (${product.sku}) - ${formatCurrency(
              product.unitPrice,
              product.currency
            )} | TVA ${product.taxRateId}`
          );
        });
    })
  );

program
  .command("product:add")
  .description("Crée un produit")
  .requiredOption("--sku <sku>", "SKU unique du produit")
  .requiredOption("--name <name>", "Nom du produit")
  .requiredOption("--price <price>", "Prix unitaire (nombre)")
  .requiredOption("--currency <code>", "Devise (EUR|USD|TND)")
  .requiredOption("--tax <taxRateId>", "Identifiant du taux de taxe")
  .option("--inactive", "Crée le produit en tant qu'inactif")
  .action(
    run((options: {
      sku: string;
      name: string;
      price: string;
      currency: CurrencyCode;
      tax: string;
      inactive?: boolean;
    }) => {
      const unitPrice = parseNumber(options.price, "Le prix");
      const product = db.createProduct({
        sku: options.sku,
        name: options.name,
        unitPrice,
        currency: options.currency,
        taxRateId: options.tax,
        isActive: !options.inactive
      });

      console.log(
        chalk.green(`Produit ${product.name} créé (${product.id}).`)
      );
    })
  );

program
  .command("product:update <productId>")
  .description("Met à jour un produit (champs optionnels)")
  .option("--sku <sku>", "Nouveau SKU")
  .option("--name <name>", "Nouveau nom")
  .option("--price <price>", "Nouveau prix unitaire")
  .option("--currency <code>", "Devise (EUR|USD|TND)")
  .option("--tax <taxRateId>", "Taux de taxe")
  .option("--active", "Active le produit")
  .option("--inactive", "Désactive le produit")
  .action(
    run((productId: string, options: Record<string, string | undefined>) => {
      const payload: Record<string, unknown> = {};
      if (options.sku) payload.sku = options.sku;
      if (options.name) payload.name = options.name;
      if (options.price) payload.unitPrice = parseNumber(options.price, "Le prix");
      if (options.currency) payload.currency = options.currency;
      if (options.tax) payload.taxRateId = options.tax;
      if (options.active) payload.isActive = true;
      if (options.inactive) payload.isActive = false;

      const product = db.updateProduct(productId, payload);
      console.log(
        chalk.green(`Produit ${product.name} mis à jour (${product.id}).`)
      );
    })
  );

program
  .command("product:remove <productId>")
  .description("Supprime un produit (impossible s'il est utilisé)")
  .action(
    run((productId: string) => {
      db.deleteProduct(productId);
      console.log(chalk.green(`Produit ${productId} supprimé.`));
    })
  );

program
  .command("tax:list")
  .description("Liste les taux de taxe disponibles")
  .action(
    run(() => {
      db.listTaxRates().forEach((rate) => {
        console.log(`${rate.id} - ${rate.label} (${rate.percentage * 100}%)`);
      });
    })
  );

program
  .command("invoices")
  .description("Liste les factures")
  .option("--status <status>", "Filtre par statut", (value) => value as InvoiceStatus)
  .option("--client <clientId>", "Filtre par client")
  .action(
    run((options: { status?: InvoiceStatus; client?: string }) => {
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
          `${chalk.cyan(detail.code)} - ${
            detail.client.companyName
          } - ${formatCurrency(detail.totals.grossTotal, detail.currency)} - ${
            detail.status
          }/${detail.paymentStatus}`
        );
      });

      if (invoices.length === 0) {
        console.log(chalk.yellow("Aucune facture trouvée."));
      }
    })
  );

program
  .command("invoice:show <invoiceId>")
  .description("Affiche le détail d'une facture")
  .action(
    run((invoiceId: string) => {
      const detail = db.getInvoiceDetail(invoiceId);
      if (!detail) {
        throw new Error(`Facture ${invoiceId} introuvable.`);
      }
      printInvoice(detail);
    })
  );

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
  .option("--tax <taxRateId>", "Identifiant TVA (sinon celui du produit)")
  .option("--due-in <days>", "Échéance en jours (défaut 30)", (value) => Number(value), 30)
  .option("--notes <text>", "Notes internes")
  .action(
    run(
      async (options: {
        client: string;
        product: string;
        quantity: number;
        price?: number;
        discount?: number;
        tax?: string;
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
                discountRate: options.discount,
                taxRateId: options.tax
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
          throw error;
        }
      }
    )
  );

program
  .command("invoice:update <invoiceId>")
  .description("Met à jour les métadonnées d'une facture")
  .option("--client <clientId>", "Nouveau client")
  .option("--issue-date <date>", "Date d'émission (YYYY-MM-DD)")
  .option("--due-date <date>", "Date d'échéance (YYYY-MM-DD)")
  .option("--currency <code>", "Devise (EUR|USD|TND)")
  .option("--status <status>", "Statut (draft|sent|overdue|paid|cancelled)")
  .option("--payment <status>", "Paiement (unpaid|partial|paid)")
  .option("--notes <text>", "Notes internes")
  .option("--clear-notes", "Supprime les notes")
  .action(
    run((invoiceId: string, options: Record<string, string | boolean | undefined>) => {
      const payload: Record<string, unknown> = {};
      if (options.client) payload.clientId = options.client;
      if (options["issue-date"]) payload.issueDate = options["issue-date"];
      if (options["due-date"]) payload.dueDate = options["due-date"];
      if (options.currency) payload.currency = options.currency;
      if (options.status) payload.status = options.status;
      if (options.payment) payload.paymentStatus = options.payment;
      if (options["clear-notes"]) {
        payload.notes = null;
      } else if (options.notes) {
        payload.notes = options.notes;
      }

      const detail = db.updateInvoice(invoiceId, payload);
      printInvoice(detail);
    })
  );

program
  .command("invoice:delete <invoiceId>")
  .description("Supprime une facture")
  .action(
    run((invoiceId: string) => {
      db.deleteInvoice(invoiceId);
      console.log(chalk.green(`Facture ${invoiceId} supprimée.`));
    })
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
    run(
      (invoiceId: string, options: { status: InvoiceStatus; payment?: PaymentStatus }) => {
        const detail = db.updateInvoiceStatus(
          invoiceId,
          options.status,
          options.payment
        );
        console.log(
          `${chalk.cyan(detail.code)} - ${detail.status}/${detail.paymentStatus}`
        );
      }
    )
  );

program
  .command("invoice:line:add <invoiceId>")
  .description("Ajoute une ligne à une facture")
  .requiredOption("--product <productId>", "Identifiant produit")
  .requiredOption("--quantity <qty>", "Quantité", (value) => Number(value))
  .requiredOption("--price <price>", "Prix unitaire", (value) => Number(value))
  .option("--discount <rate>", "Remise (0-0.9)", (value) => Number(value))
  .option("--tax <taxRateId>", "Identifiant TVA (sinon celui du produit)")
  .option("--description <text>", "Description de la ligne")
  .action(
    run((invoiceId: string, options: Record<string, unknown>) => {
      const payload = {
        productId: options.product as string,
        quantity: Number(options.quantity),
        unitPrice: Number(options.price),
        discountRate:
          options.discount !== undefined ? Number(options.discount) : undefined,
        taxRateId: options.tax as string | undefined,
        description: options.description as string | undefined
      };
      const detail = db.addInvoiceLine(invoiceId, payload);
      printInvoice(detail);
    })
  );

program
  .command("invoice:line:update <invoiceId> <lineId>")
  .description("Met à jour une ligne de facture")
  .option("--product <productId>", "Identifiant produit")
  .option("--quantity <qty>", "Quantité", (value) => Number(value))
  .option("--price <price>", "Prix unitaire", (value) => Number(value))
  .option("--discount <rate>", "Remise (0-0.9)", (value) => Number(value))
  .option("--tax <taxRateId>", "Identifiant TVA ou vide pour supprimer")
  .option("--clear-tax", "Supprime le taux de taxe personnalisé")
  .option("--description <text>", "Description de la ligne")
  .action(
    run(
      (
        invoiceId: string,
        lineId: string,
        options: Record<string, string | number | boolean | undefined>
      ) => {
        const payload: Record<string, unknown> = {};
        if (options.product) payload.productId = options.product;
        if (options.quantity !== undefined)
          payload.quantity = Number(options.quantity);
        if (options.price !== undefined) payload.unitPrice = Number(options.price);
        if (options.discount !== undefined)
          payload.discountRate = Number(options.discount);
        if (options["clear-tax"]) {
          payload.taxRateId = null;
        } else if (options.tax) {
          payload.taxRateId = options.tax;
        }
        if (options.description !== undefined) {
          payload.description = options.description;
        }

        const detail = db.updateInvoiceLine(invoiceId, lineId, payload);
        printInvoice(detail);
      }
    )
  );

program
  .command("invoice:line:remove <invoiceId> <lineId>")
  .description("Supprime une ligne de facture")
  .action(
    run((invoiceId: string, lineId: string) => {
      const detail = db.removeInvoiceLine(invoiceId, lineId);
      printInvoice(detail);
    })
  );

program.parseAsync(process.argv);
