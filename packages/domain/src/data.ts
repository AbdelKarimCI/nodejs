import { DomainSnapshot, InvoiceStatus, PaymentStatus } from "./entities";

const snapshot: DomainSnapshot = {
  clients: [
    {
      id: "cli-001",
      code: "CL-ACME",
      companyName: "ACME Industries",
      contact: {
        fullName: "Alice Martin",
        email: "alice.martin@acme.example",
        phone: "+33 1 71 00 00 01",
        language: "fr"
      },
      billingAddress: {
        street: "12 rue de la Paix",
        postalCode: "75002",
        city: "Paris",
        country: "France"
      },
      shippingAddress: {
        street: "12 rue de la Paix",
        postalCode: "75002",
        city: "Paris",
        country: "France"
      },
      isActive: true,
      createdAt: "2021-01-12T08:00:00.000Z",
      updatedAt: "2021-06-01T09:15:00.000Z"
    },
    {
      id: "cli-002",
      code: "CL-NAJAH",
      companyName: "El Najah SARL",
      contact: {
        fullName: "Karim Jlassi",
        email: "karim.jlassi@elnajah.example",
        phone: "+216 71 000 002",
        language: "ar"
      },
      billingAddress: {
        street: "Rue Ibn Khaldoun",
        postalCode: "1000",
        city: "Tunis",
        country: "Tunisie"
      },
      shippingAddress: {
        street: "Lotissement Ennassim",
        postalCode: "2083",
        city: "Ariana",
        country: "Tunisie"
      },
      isActive: true,
      createdAt: "2021-02-03T09:30:00.000Z",
      updatedAt: "2021-06-21T11:00:00.000Z"
    },
    {
      id: "cli-003",
      code: "CL-ORBIT",
      companyName: "Orbit Consulting",
      contact: {
        fullName: "Emma Wilson",
        email: "emma.wilson@orbit.example",
        phone: "+44 20 7123 0003",
        language: "en"
      },
      billingAddress: {
        street: "221B Baker Street",
        postalCode: "NW1 6XE",
        city: "London",
        country: "United Kingdom"
      },
      shippingAddress: {
        street: "221B Baker Street",
        postalCode: "NW1 6XE",
        city: "London",
        country: "United Kingdom"
      },
      isActive: true,
      createdAt: "2021-03-14T10:00:00.000Z",
      updatedAt: "2021-07-02T14:40:00.000Z"
    }
  ],
  taxRates: [
    {
      id: "tax-fr-standard",
      label: "TVA France 20%",
      percentage: 0.2,
      country: "France"
    },
    {
      id: "tax-tn-standard",
      label: "TVA Tunisie 19%",
      percentage: 0.19,
      country: "Tunisie"
    },
    {
      id: "tax-uk-standard",
      label: "VAT UK 20%",
      percentage: 0.2,
      country: "United Kingdom"
    }
  ],
  products: [
    {
      id: "prd-001",
      sku: "SVC-ATELIER",
      name: "Atelier de d\u00e9ploiement",
      unitPrice: 950,
      currency: "EUR",
      taxRateId: "tax-fr-standard",
      isActive: true,
      createdAt: "2021-01-20T09:00:00.000Z",
      updatedAt: "2021-06-12T13:00:00.000Z"
    },
    {
      id: "prd-002",
      sku: "SVC-FORMATION",
      name: "Formation facturation avanc\u00e9e",
      unitPrice: 1200,
      currency: "EUR",
      taxRateId: "tax-fr-standard",
      isActive: true,
      createdAt: "2021-02-11T12:00:00.000Z",
      updatedAt: "2021-06-05T08:45:00.000Z"
    },
    {
      id: "prd-003",
      sku: "LIC-BILLING",
      name: "Licence plateforme facturation (1 an)",
      unitPrice: 1800,
      currency: "EUR",
      taxRateId: "tax-uk-standard",
      isActive: true,
      createdAt: "2021-02-24T15:00:00.000Z",
      updatedAt: "2021-07-01T15:42:00.000Z"
    }
  ],
  invoices: [
    {
      id: "inv-2021-001",
      code: "FAC-2021-001",
      clientId: "cli-001",
      issueDate: "2021-06-10",
      dueDate: "2021-07-10",
      currency: "EUR",
      status: "sent" as InvoiceStatus,
      paymentStatus: "partial" as PaymentStatus,
      lineItems: [
        {
          id: "line-001",
          productId: "prd-001",
          quantity: 2,
          unitPrice: 900,
          description: "Atelier sur site",
          discountRate: 0.05
        },
        {
          id: "line-002",
          productId: "prd-002",
          quantity: 1,
          unitPrice: 1200,
          description: "Journ\u00e9e de formation \u00e0 Paris"
        }
      ],
      notes: "R\u00e8glement 30% d\u00e9j\u00e0 per\u00e7u par virement.",
      createdAt: "2021-06-10T09:10:00.000Z",
      updatedAt: "2021-06-20T10:00:00.000Z"
    },
    {
      id: "inv-2021-002",
      code: "FAC-2021-002",
      clientId: "cli-002",
      issueDate: "2021-06-28",
      dueDate: "2021-07-28",
      currency: "EUR",
      status: "draft" as InvoiceStatus,
      paymentStatus: "unpaid" as PaymentStatus,
      lineItems: [
        {
          id: "line-003",
          productId: "prd-001",
          quantity: 1,
          unitPrice: 950,
          description: "Atelier de lancement \u00e0 Tunis",
          taxRateId: "tax-tn-standard"
        },
        {
          id: "line-004",
          productId: "prd-003",
          quantity: 1,
          unitPrice: 1750,
          description: "Licence plateforme (tarif pr\u00e9f\u00e9rentiel)",
          discountRate: 0.1
        }
      ],
      notes: "Contient la licence annuelle promotionnelle.",
      createdAt: "2021-06-28T13:30:00.000Z",
      updatedAt: "2021-06-28T13:30:00.000Z"
    },
    {
      id: "inv-2021-003",
      code: "FAC-2021-003",
      clientId: "cli-003",
      issueDate: "2021-07-02",
      dueDate: "2021-08-01",
      currency: "EUR",
      status: "sent" as InvoiceStatus,
      paymentStatus: "unpaid" as PaymentStatus,
      lineItems: [
        {
          id: "line-005",
          productId: "prd-003",
          quantity: 1,
          unitPrice: 1800,
          description: "Licence Europe (support anglais inclus)"
        }
      ],
      createdAt: "2021-07-02T16:00:00.000Z",
      updatedAt: "2021-07-02T16:00:00.000Z"
    }
  ]
};

export const demoSnapshot: DomainSnapshot = snapshot;
