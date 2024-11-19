import cors from "cors";
import express, { NextFunction, Request, Response } from "express";
import morgan from "morgan";
import { z } from "zod";

import {
  DomainEntityKind,
  DomainEvent,
  DomainEventAction,
  InMemoryDatabase,
  InvoiceStatus,
  PaymentStatus,
  buildInvoiceDetail,
  clientInputSchema,
  clientUpdateSchema,
  demoSnapshot,
  findClientInvoices,
  invoiceInputSchema,
  invoiceLineInputSchema,
  invoiceLineUpdateSchema,
  invoiceUpdateSchema,
  productInputSchema,
  productUpdateSchema
} from "@billing/domain";

const db = new InMemoryDatabase(demoSnapshot);

const statusUpdateSchema = z.object({
  status: z.custom<InvoiceStatus>(),
  paymentStatus: z.custom<PaymentStatus>().optional()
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

const domainEntitySet = new Set(domainEntityValues);
const domainActionSet = new Set(domainActionValues);

const firstQueryValue = (value: unknown): string | undefined => {
  if (Array.isArray(value)) {
    return value[0];
  }
  if (typeof value === "string") {
    return value;
  }
  return undefined;
};

const parseEntityFilter = (
  value: unknown
): DomainEntityKind | undefined => {
  const raw = firstQueryValue(value);
  if (!raw) {
    return undefined;
  }
  if (domainEntitySet.has(raw as DomainEntityKind)) {
    return raw as DomainEntityKind;
  }
  throw new Error(`Entité d'événement inconnue: ${raw}`);
};

const parseActionFilter = (
  value: unknown
): DomainEventAction | undefined => {
  const raw = firstQueryValue(value);
  if (!raw) {
    return undefined;
  }
  if (domainActionSet.has(raw as DomainEventAction)) {
    return raw as DomainEventAction;
  }
  throw new Error(`Action d'événement inconnue: ${raw}`);
};

const parseIntegerParam = (
  label: string,
  value: unknown,
  defaultValue: number,
  options: { min?: number; max?: number } = {}
): number => {
  const raw = firstQueryValue(value);
  if (raw === undefined || raw === "") {
    return defaultValue;
  }
  const parsed = Number.parseInt(raw, 10);
  if (Number.isNaN(parsed)) {
    throw new Error(`Paramètre ${label} invalide (nombre attendu).`);
  }
  if (options.min !== undefined && parsed < options.min) {
    throw new Error(
      `Paramètre ${label} doit être supérieur ou égal à ${options.min}.`
    );
  }
  if (options.max !== undefined && parsed > options.max) {
    throw new Error(
      `Paramètre ${label} doit être inférieur ou égal à ${options.max}.`
    );
  }
  return parsed;
};

const parseStringParam = (value: unknown, defaultValue = ""): string => {
  const raw = firstQueryValue(value);
  if (raw === undefined) {
    return defaultValue;
  }
  return raw.trim();
};

const parseSinceParam = (value: unknown): string | undefined => {
  const raw = parseStringParam(value);
  if (!raw) {
    return undefined;
  }
  const candidate = new Date(raw);
  if (Number.isNaN(candidate.getTime())) {
    throw new Error("Paramètre since invalide (date ISO attendue).");
  }
  return candidate.toISOString();
};

type HttpError = {
  status: number;
  message: string;
  issues?: Array<{ path: string; message: string }>;
};

const mapError = (error: unknown): HttpError => {
  if (error instanceof z.ZodError) {
    return {
      status: 422,
      message: "Payload invalide",
      issues: error.issues.map((issue) => ({
        path: issue.path.join("."),
        message: issue.message
      }))
    };
  }

  if (error instanceof Error) {
    const base = {
      message: error.message
    };
    if (/introuvable/i.test(error.message)) {
      return { status: 404, ...base };
    }
    if (/impossible/i.test(error.message) || /déjà utilisé/i.test(error.message)) {
      return { status: 409, ...base };
    }
    if (/référence invalide/i.test(error.message)) {
      return { status: 422, ...base };
    }
    return { status: 400, ...base };
  }

  return {
    status: 500,
    message: "Erreur inconnue"
  };
};

export const createApp = () => {
  const app = express();

  app.use(cors());
  app.use(express.json());
  app.use(morgan("dev"));

  app.get("/health", (_req, res) => {
    res.json({
      status: "ok",
      uptime: process.uptime(),
      timestamp: new Date().toISOString()
    });
  });

  app.get("/events/stream", (req, res, next) => {
    try {
      const replay = parseIntegerParam("replay", req.query.replay, 10, {
        min: 0,
        max: 200
      });
      const entity = parseEntityFilter(req.query.entity);
      const action = parseActionFilter(req.query.action);
      const scopeIdValue = parseStringParam(req.query.scopeId);
      const scopeId = scopeIdValue ? scopeIdValue : undefined;

      res.setHeader("Content-Type", "text/event-stream");
      res.setHeader("Cache-Control", "no-cache");
      res.setHeader("Connection", "keep-alive");
      const anyRes = res as Response & { flushHeaders?: () => void };
      if (typeof anyRes.flushHeaders === "function") {
        anyRes.flushHeaders();
      }
      res.write("retry: 5000\n");
      res.write(`data: ${JSON.stringify({ type: "ready" })}\n\n`);

      const filters = { entity, action, scopeId };
      const sendEvent = (event: DomainEvent) => {
        if (filters.entity && event.entity !== filters.entity) {
          return;
        }
        if (filters.action && event.action !== filters.action) {
          return;
        }
        if (filters.scopeId && event.scopeId !== filters.scopeId) {
          return;
        }
        const payload = {
          ...event,
          type: `${event.entity}.${event.action}`
        };
        res.write(`id: ${event.id}\n`);
        res.write(`data: ${JSON.stringify(payload)}\n\n`);
      };

      const controller = new AbortController();
      const unsubscribe = db.subscribe(sendEvent, {
        signal: controller.signal,
        replay
      });

      const keepAlive = setInterval(() => {
        res.write(": keep-alive\n\n");
      }, 25000);

      req.on("close", () => {
        clearInterval(keepAlive);
        controller.abort();
        unsubscribe();
      });
    } catch (error) {
      next(error);
    }
  });

  app.get("/audit", (req, res, next) => {
    try {
      const entity = parseEntityFilter(req.query.entity);
      const action = parseActionFilter(req.query.action);
      const scopeIdValue = parseStringParam(req.query.scopeId);
      const scopeId = scopeIdValue ? scopeIdValue : undefined;
      const since = parseSinceParam(req.query.since);
      const limit = parseIntegerParam("limit", req.query.limit, 50, {
        min: 1,
        max: 200
      });

      const events = db.listAuditLog({
        entity,
        action,
        scopeId,
        since,
        limit
      });

      res.json(events);
    } catch (error) {
      next(error);
    }
  });

  app.get("/audit/:entity/:id", (req, res, next) => {
    try {
      const entity = parseEntityFilter(req.params.entity);
      if (!entity) {
        throw new Error("Entité d'événement requise dans l'URL.");
      }
      const scopeId = req.params.id;
      const action = parseActionFilter(req.query.action);
      const since = parseSinceParam(req.query.since);
      const limit = parseIntegerParam("limit", req.query.limit, 50, {
        min: 1,
        max: 200
      });

      const events = db.listAuditLog({
        entity,
        scopeId,
        action,
        since,
        limit
      });
      res.json(events);
    } catch (error) {
      next(error);
    }
  });

  app.get("/clients", (_req, res) => {
    res.json(db.listClients());
  });

  app.get("/clients/search", (req, res, next) => {
    try {
      const term = parseStringParam(req.query.q);
      const limit = parseIntegerParam("limit", req.query.limit, 50, {
        min: 1,
        max: 200
      });
      const results = db.searchClients(term).slice(0, limit);
      res.json(results);
    } catch (error) {
      next(error);
    }
  });

  app.post("/clients", (req, res, next) => {
    try {
      const payload = clientInputSchema.parse(req.body);
      const client = db.createClient(payload);
      res.status(201).json(client);
    } catch (error) {
      next(error);
    }
  });

  app.get("/clients/:id", (req, res) => {
    const client = db.getClient(req.params.id);
    if (!client) {
      res.status(404).json({ message: "Client introuvable" });
      return;
    }
    res.json(client);
  });

  app.patch("/clients/:id", (req, res, next) => {
    try {
      const payload = clientUpdateSchema.parse(req.body);
      const client = db.updateClient(req.params.id, payload);
      res.json(client);
    } catch (error) {
      next(error);
    }
  });

  app.delete("/clients/:id", (req, res, next) => {
    try {
      db.deleteClient(req.params.id);
      res.status(204).send();
    } catch (error) {
      next(error);
    }
  });

  app.get("/clients/:id/invoices", (req, res) => {
    const client = db.getClient(req.params.id);
    if (!client) {
      res.status(404).json({ message: "Client introuvable" });
      return;
    }

    res.json(findClientInvoices(client.id, db.getSnapshot()));
  });

  app.get("/products", (_req, res) => {
    res.json(db.listProducts());
  });

  app.get("/products/search", (req, res, next) => {
    try {
      const term = parseStringParam(req.query.q);
      const limit = parseIntegerParam("limit", req.query.limit, 50, {
        min: 1,
        max: 200
      });
      const results = db.searchProducts(term).slice(0, limit);
      res.json(results);
    } catch (error) {
      next(error);
    }
  });

  app.post("/products", (req, res, next) => {
    try {
      const payload = productInputSchema.parse(req.body);
      const product = db.createProduct(payload);
      res.status(201).json(product);
    } catch (error) {
      next(error);
    }
  });

  app.get("/products/:id", (req, res) => {
    const product = db.getProduct(req.params.id);
    if (!product) {
      res.status(404).json({ message: "Produit introuvable" });
      return;
    }
    res.json(product);
  });

  app.patch("/products/:id", (req, res, next) => {
    try {
      const payload = productUpdateSchema.parse(req.body);
      const product = db.updateProduct(req.params.id, payload);
      res.json(product);
    } catch (error) {
      next(error);
    }
  });

  app.delete("/products/:id", (req, res, next) => {
    try {
      db.deleteProduct(req.params.id);
      res.status(204).send();
    } catch (error) {
      next(error);
    }
  });

  app.get("/tax-rates", (_req, res) => {
    res.json(db.listTaxRates());
  });

  app.get("/analytics/summary", (req, res, next) => {
    try {
      const { asOf } = req.query;
      const summary = db.getAnalyticsSummary(
        typeof asOf === "string" && asOf.length > 0 ? asOf : new Date()
      );
      res.json(summary);
    } catch (error) {
      next(error);
    }
  });

  app.get("/invoices", (req, res) => {
    const snapshot = db.getSnapshot();
    const { status, client } = req.query;

    const invoices = snapshot.invoices
      .filter((invoice) => {
        if (status && invoice.status !== String(status)) {
          return false;
        }
        if (client && invoice.clientId !== String(client)) {
          return false;
        }
        return true;
      })
      .map((invoice) => buildInvoiceDetail(invoice, snapshot));

    res.json(invoices);
  });

  app.get("/invoices/search", (req, res, next) => {
    try {
      const term = parseStringParam(req.query.q);
      const limit = parseIntegerParam("limit", req.query.limit, 50, {
        min: 1,
        max: 200
      });
      const results = db.searchInvoices(term).slice(0, limit);
      res.json(results);
    } catch (error) {
      next(error);
    }
  });

  app.get("/invoices/:id/audit", (req, res, next) => {
    try {
      const limit = parseIntegerParam("limit", req.query.limit, 50, {
        min: 1,
        max: 200
      });
      const action = parseActionFilter(req.query.action);
      const since = parseSinceParam(req.query.since);
      const invoiceEvents = db.listAuditLog({
        entity: "invoice",
        scopeId: req.params.id,
        action,
        since,
        limit
      });
      const lineEvents = db
        .listAuditLog({
          entity: "invoice-line",
          action: action && action.startsWith("line-") ? action : undefined,
          limit: limit * 2,
          since
        })
        .filter(
          (event) => event.context?.invoiceId === req.params.id
        )
        .slice(0, limit);

      res.json({
        invoice: invoiceEvents,
        lines:
          action && action.startsWith("line-")
            ? lineEvents.filter((event) => event.action === action)
            : lineEvents
      });
    } catch (error) {
      next(error);
    }
  });

  app.get("/invoices/:id", (req, res) => {
    const detail = db.getInvoiceDetail(req.params.id);
    if (!detail) {
      res.status(404).json({ message: "Facture introuvable" });
      return;
    }

    res.json(detail);
  });

  app.post("/invoices", (req, res, next) => {
    try {
      const payload = invoiceInputSchema.parse(req.body);
      const detail = db.createInvoice(payload);
      res.status(201).json(detail);
    } catch (error) {
      next(error);
    }
  });

  app.patch("/invoices/:id", (req, res, next) => {
    try {
      const payload = invoiceUpdateSchema.parse(req.body);
      const detail = db.updateInvoice(req.params.id, payload);
      res.json(detail);
    } catch (error) {
      next(error);
    }
  });

  app.delete("/invoices/:id", (req, res, next) => {
    try {
      db.deleteInvoice(req.params.id);
      res.status(204).send();
    } catch (error) {
      next(error);
    }
  });

  app.post("/invoices/:id/lines", (req, res, next) => {
    try {
      const payload = invoiceLineInputSchema.parse(req.body);
      const detail = db.addInvoiceLine(req.params.id, payload);
      res.status(201).json(detail);
    } catch (error) {
      next(error);
    }
  });

  app.patch("/invoices/:id/lines/:lineId", (req, res, next) => {
    try {
      const payload = invoiceLineUpdateSchema.parse(req.body);
      const detail = db.updateInvoiceLine(req.params.id, req.params.lineId, payload);
      res.json(detail);
    } catch (error) {
      next(error);
    }
  });

  app.delete("/invoices/:id/lines/:lineId", (req, res, next) => {
    try {
      const detail = db.removeInvoiceLine(req.params.id, req.params.lineId);
      res.json(detail);
    } catch (error) {
      next(error);
    }
  });

  app.patch("/invoices/:id/status", (req, res, next) => {
    try {
      const payload = statusUpdateSchema.parse(req.body);
      const detail = db.updateInvoiceStatus(
        req.params.id,
        payload.status,
        payload.paymentStatus
      );
      res.json(detail);
    } catch (error) {
      next(error);
    }
  });

  app.use(
    (
      error: unknown,
      _req: Request,
      res: Response,
      _next: NextFunction
    ): void => {
      const mapped = mapError(error);
      res.status(mapped.status).json({
        message: mapped.message,
        issues: mapped.issues
      });
    }
  );

  return app;
};


