import cors from "cors";
import express, { NextFunction, Request, Response } from "express";
import morgan from "morgan";
import { z } from "zod";

import {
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

  app.get("/clients", (_req, res) => {
    res.json(db.listClients());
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


