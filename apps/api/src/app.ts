import cors from "cors";
import express, { NextFunction, Request, Response } from "express";
import morgan from "morgan";
import { z } from "zod";

import {
  InMemoryDatabase,
  InvoiceStatus,
  PaymentStatus,
  buildInvoiceDetail,
  demoSnapshot,
  findClientInvoices,
  invoiceInputSchema
} from "@billing/domain";

const db = new InMemoryDatabase(demoSnapshot);

const statusUpdateSchema = z.object({
  status: z.custom<InvoiceStatus>(),
  paymentStatus: z.custom<PaymentStatus>().optional()
});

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

  app.get("/clients/:id", (req, res) => {
    const client = db.listClients().find((item) => item.id === req.params.id);
    if (!client) {
      res.status(404).json({ message: "Client introuvable" });
      return;
    }

    res.json(client);
  });

  app.get("/clients/:id/invoices", (req, res) => {
    const client = db.listClients().find((item) => item.id === req.params.id);
    if (!client) {
      res.status(404).json({ message: "Client introuvable" });
      return;
    }

    res.json(findClientInvoices(client.id, db.getSnapshot()));
  });

  app.get("/products", (_req, res) => {
    res.json(db.listProducts());
  });

  app.get("/invoices", (req, res) => {
    const snapshot = db.getSnapshot();
    const { status } = req.query;

    const invoices = snapshot.invoices
      .filter((invoice) =>
        status ? invoice.status === String(status) : true
      )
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
      const statusCode =
        error instanceof z.ZodError || error instanceof Error ? 400 : 500;
      const message =
        error instanceof z.ZodError
          ? "Payload invalide"
          : error instanceof Error
          ? error.message
          : "Erreur inconnue";

      res.status(statusCode).json({
        message,
        issues:
          error instanceof z.ZodError
            ? error.issues.map((issue) => ({
                path: issue.path.join("."),
                message: issue.message
              }))
            : undefined
      });
    }
  );

  return app;
};
