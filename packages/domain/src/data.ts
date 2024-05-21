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
      createdAt: "2022-01-12T08:00:00.000Z",
      updatedAt: "2024-04-10T09:15:00.000Z"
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
      createdAt: "2022-02-03T09:30:00.000Z",
      updatedAt: "2024-03-21T11:00:00.000Z"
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
        country: "Royaume-Uni"
      },
      shippingAddress: {
        street: "221B Baker Street",
        postalCode: "NW1 6XE",
        city: "London",
        country: "Royaume-Uni"
      },
      isActive: true,
      createdAt: "2022-03-14T10:00:00.000Z",
      updatedAt: "2024-04-05T14:40:00.000Z"
    },
    {
      id: "cli-004",
      code: "CL-ATLAS",
      companyName: "Atlas Logistics",
      contact: {
        fullName: "Youssef Benali",
        email: "youssef.benali@atlas.example",
        phone: "+212 5 22 00 04 04",
        language: "fr"
      },
      billingAddress: {
        street: "Avenue Hassan II",
        postalCode: "20000",
        city: "Casablanca",
        country: "Maroc"
      },
      shippingAddress: {
        street: "Avenue Hassan II",
        postalCode: "20000",
        city: "Casablanca",
        country: "Maroc"
      },
      isActive: true,
      createdAt: "2023-02-20T09:00:00.000Z",
      updatedAt: "2024-03-15T08:30:00.000Z"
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
      label: "VAT Royaume-Uni 20%",
      percentage: 0.2,
      country: "Royaume-Uni"
    },
    {
      id: "tax-ma-standard",
      label: "TVA Maroc 20%",
      percentage: 0.2,
      country: "Maroc"
    }
  ],
  products: [
    {
      id: "prd-001",
      sku: "SVC-ATELIER",
      name: "Atelier de déploiement",
      unitPrice: 980,
      currency: "EUR",
      taxRateId: "tax-fr-standard",
      isActive: true,
      createdAt: "2022-01-20T09:00:00.000Z",
      updatedAt: "2024-02-12T13:00:00.000Z"
    },
    {
      id: "prd-002",
      sku: "SVC-FORMATION",
      name: "Formation facturation avancée",
      unitPrice: 1450,
      currency: "EUR",
      taxRateId: "tax-fr-standard",
      isActive: true,
      createdAt: "2022-02-11T12:00:00.000Z",
      updatedAt: "2024-03-05T08:45:00.000Z"
    },
    {
      id: "prd-003",
      sku: "LIC-BILLING",
      name: "Licence plateforme facturation (1 an)",
      unitPrice: 2100,
      currency: "EUR",
      taxRateId: "tax-uk-standard",
      isActive: true,
      createdAt: "2022-04-24T15:00:00.000Z",
      updatedAt: "2024-01-18T15:42:00.000Z"
    },
    {
      id: "prd-004",
      sku: "SVC-TUNISIE",
      name: "Coaching fiscalité Tunisie",
      unitPrice: 1800,
      currency: "TND",
      taxRateId: "tax-tn-standard",
      isActive: true,
      createdAt: "2023-05-11T09:00:00.000Z",
      updatedAt: "2024-03-22T11:10:00.000Z"
    }
  ],
  invoices: [
    {
      id: "inv-2024-001",
      code: "FAC-2024-001",
      clientId: "cli-001",
      issueDate: "2024-03-15",
      dueDate: "2024-04-14",
      currency: "EUR",
      status: "sent" as InvoiceStatus,
      paymentStatus: "partial" as PaymentStatus,
      lineItems: [
        {
          id: "line-2024-001-1",
          productId: "prd-001",
          quantity: 2,
          unitPrice: 970,
          description: "Atelier sur site Paris",
          discountRate: 0.05
        },
        {
          id: "line-2024-001-2",
          productId: "prd-002",
          quantity: 1,
          unitPrice: 1450,
          description: "Formation équipe finance"
        }
      ],
      notes: "30% versé à la commande.",
      createdAt: "2024-03-15T08:30:00.000Z",
      updatedAt: "2024-04-02T09:45:00.000Z"
    },
    {
      id: "inv-2024-002",
      code: "FAC-2024-002",
      clientId: "cli-002",
      issueDate: "2024-04-05",
      dueDate: "2024-05-05",
      currency: "TND",
      status: "draft" as InvoiceStatus,
      paymentStatus: "unpaid" as PaymentStatus,
      lineItems: [
        {
          id: "line-2024-002-1",
          productId: "prd-004",
          quantity: 3,
          unitPrice: 1800,
          description: "Accompagnement TVA locale",
          taxRateId: "tax-tn-standard"
        }
      ],
      notes: "Inclure la version arabe de la documentation.",
      createdAt: "2024-04-05T10:00:00.000Z",
      updatedAt: "2024-04-05T10:00:00.000Z"
    },
    {
      id: "inv-2024-003",
      code: "FAC-2024-003",
      clientId: "cli-003",
      issueDate: "2024-02-20",
      dueDate: "2024-03-21",
      currency: "EUR",
      status: "overdue" as InvoiceStatus,
      paymentStatus: "unpaid" as PaymentStatus,
      lineItems: [
        {
          id: "line-2024-003-1",
          productId: "prd-003",
          quantity: 1,
          unitPrice: 2000,
          description: "Renouvellement licence premium",
          discountRate: 0.1
        }
      ],
      createdAt: "2024-02-20T09:15:00.000Z",
      updatedAt: "2024-04-10T08:20:00.000Z"
    },
    {
      id: "inv-2023-010",
      code: "FAC-2023-010",
      clientId: "cli-001",
      issueDate: "2023-11-15",
      dueDate: "2023-12-15",
      currency: "EUR",
      status: "paid" as InvoiceStatus,
      paymentStatus: "paid" as PaymentStatus,
      lineItems: [
        {
          id: "line-2023-010-1",
          productId: "prd-003",
          quantity: 1,
          unitPrice: 1900,
          description: "Licence plateforme 2023"
        }
      ],
      createdAt: "2023-11-15T10:00:00.000Z",
      updatedAt: "2024-01-05T09:00:00.000Z"
    },
    {
      id: "inv-2023-011",
      code: "FAC-2023-011",
      clientId: "cli-004",
      issueDate: "2023-12-02",
      dueDate: "2024-01-02",
      currency: "EUR",
      status: "paid" as InvoiceStatus,
      paymentStatus: "paid" as PaymentStatus,
      lineItems: [
        {
          id: "line-2023-011-1",
          productId: "prd-001",
          quantity: 1,
          unitPrice: 980,
          description: "Atelier Casablanca"
        },
        {
          id: "line-2023-011-2",
          productId: "prd-002",
          quantity: 1,
          unitPrice: 1400,
          discountRate: 0.1,
          description: "Formation équipe Atlas"
        }
      ],
      createdAt: "2023-12-02T09:00:00.000Z",
      updatedAt: "2024-01-10T08:15:00.000Z"
    }
  ]
};

export const demoSnapshot: DomainSnapshot = snapshot;
