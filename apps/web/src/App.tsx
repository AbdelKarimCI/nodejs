import {
  ChangeEvent,
  FormEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState
} from "react";

import {
  AnalyticsSummary,
  Client,
  ClientInput,
  ClientUpdateInput,
  CurrencyCode,
  DomainEntityKind,
  DomainEvent,
  DomainEventAction,
  InvoiceDetail,
  InvoiceInput,
  InvoiceLineInput,
  InvoiceLineUpdateInput,
  InvoiceStatus,
  InvoiceUpdateInput,
  LanguageCode,
  PaymentStatus,
  Product,
  ProductInput,
  ProductUpdateInput,
  TaxRate,
  buildAnalyticsSummary,
  buildInvoiceDetail,
  demoSnapshot
} from "@billing/domain";

type TabKey =
  | "dashboard"
  | "clients"
  | "products"
  | "invoices"
  | "audit"
  | "events";
type DataSourceMode = "api" | "desktop";

type AuditQueryInput = {
  entity?: DomainEntityKind;
  action?: DomainEventAction;
  scopeId?: string;
  since?: string;
  limit?: number;
};

type EventSubscriptionFilters = {
  entity?: DomainEntityKind;
  action?: DomainEventAction;
  scopeId?: string;
  replay?: number;
};

interface BillingUtilities {
  searchClients(term: string, limit?: number): Promise<Client[]>;
  searchProducts(term: string, limit?: number): Promise<Product[]>;
  searchInvoices(term: string, limit?: number): Promise<InvoiceDetail[]>;
  listAuditLog(query: AuditQueryInput): Promise<DomainEvent[]>;
  subscribeToEvents?: (
    filters: EventSubscriptionFilters,
    handler: (event: DomainEvent) => void
  ) => Promise<() => void>;
}

const domainEntityOptions: DomainEntityKind[] = [
  "client",
  "product",
  "invoice",
  "invoice-line",
  "snapshot",
  "analytics"
];

const domainActionOptions: DomainEventAction[] = [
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

const domainEntityLabels: Record<DomainEntityKind, string> = {
  client: "Client",
  product: "Produit",
  invoice: "Facture",
  "invoice-line": "Ligne de facture",
  snapshot: "Snapshot",
  analytics: "Analytique"
};

const eventTimeFormatter = new Intl.DateTimeFormat("fr-FR", {
  dateStyle: "short",
  timeStyle: "medium"
});

const asRecord = (value: unknown): Record<string, unknown> | null =>
  value && typeof value === "object" ? (value as Record<string, unknown>) : null;

const describeDomainEvent = (event: DomainEvent): string => {
  const payload = asRecord(event.payload);
  const context = asRecord(event.context);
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
        typeof product?.name === "string"
          ? product.name
          : typeof payload?.productId === "string"
          ? payload.productId
          : "Ligne";
      const quantity =
        typeof payload?.quantity === "number" ? payload.quantity : undefined;
      return quantity ? `${productName} x${quantity}` : productName;
    }
    case "snapshot": {
      const reason = context?.reason;
      return typeof reason === "string" ? reason : "Jeu de données importé";
    }
    case "analytics": {
      const reference =
        typeof context?.referenceDate === "string"
          ? (context.referenceDate as string)
          : "";
      return reference ? `Référence ${reference}` : "Calcul analytique";
    }
    default:
      return "";
  }
};

const formatEventTimestamp = (iso: string): string =>
  eventTimeFormatter.format(new Date(iso));

interface BillingDataSource {
  listClients(): Promise<Client[]>;
  createClient(input: ClientInput): Promise<Client>;
  updateClient(id: string, input: ClientUpdateInput): Promise<Client>;
  deleteClient(id: string): Promise<void>;
  listProducts(): Promise<Product[]>;
  createProduct(input: ProductInput): Promise<Product>;
  updateProduct(id: string, input: ProductUpdateInput): Promise<Product>;
  deleteProduct(id: string): Promise<void>;
  listTaxRates(): Promise<TaxRate[]>;
  listInvoices(): Promise<InvoiceDetail[]>;
  getAnalyticsSummary(asOf?: string): Promise<AnalyticsSummary>;
  createInvoice(input: InvoiceInput): Promise<InvoiceDetail>;
  updateInvoice(id: string, input: InvoiceUpdateInput): Promise<InvoiceDetail>;
  deleteInvoice(id: string): Promise<void>;
  addInvoiceLine(id: string, input: InvoiceLineInput): Promise<InvoiceDetail>;
  updateInvoiceLine(
    id: string,
    lineId: string,
    input: InvoiceLineUpdateInput
  ): Promise<InvoiceDetail>;
  removeInvoiceLine(id: string, lineId: string): Promise<InvoiceDetail>;
  searchClients(term: string, limit?: number): Promise<Client[]>;
  searchProducts(term: string, limit?: number): Promise<Product[]>;
  searchInvoices(term: string, limit?: number): Promise<InvoiceDetail[]>;
  listAuditLog(query: AuditQueryInput): Promise<DomainEvent[]>;
  subscribeToEvents?(
    filters: EventSubscriptionFilters,
    handler: (event: DomainEvent) => void
  ): Promise<() => void>;
}

interface BillingActions {
  createClient(input: ClientInput): Promise<void>;
  updateClient(id: string, input: ClientUpdateInput): Promise<void>;
  deleteClient(id: string): Promise<void>;
  createProduct(input: ProductInput): Promise<void>;
  updateProduct(id: string, input: ProductUpdateInput): Promise<void>;
  deleteProduct(id: string): Promise<void>;
  createInvoice(input: InvoiceInput): Promise<void>;
  updateInvoice(id: string, input: InvoiceUpdateInput): Promise<void>;
  deleteInvoice(id: string): Promise<void>;
  addInvoiceLine(id: string, input: InvoiceLineInput): Promise<void>;
  updateInvoiceLine(
    id: string,
    lineId: string,
    input: InvoiceLineUpdateInput
  ): Promise<void>;
  removeInvoiceLine(id: string, lineId: string): Promise<void>;
}

const apiBaseUrl =
  import.meta.env.VITE_API_URL ?? "http://localhost:3001";

const languages: LanguageCode[] = ["fr", "en", "ar"];
const currencies: CurrencyCode[] = ["EUR", "USD", "TND"];

const formatCurrencyValue = (amount: number, currency: CurrencyCode = "EUR") =>
  new Intl.NumberFormat("fr-FR", {
    style: "currency",
    currency
  }).format(amount);

const formatDate = (input: string) =>
  new Date(input).toLocaleDateString("fr-FR");

const formatPercentValue = (value: number) =>
  new Intl.NumberFormat("fr-FR", {
    style: "percent",
    minimumFractionDigits: 1,
    maximumFractionDigits: 1
  }).format(value);

const todayIso = () => new Date().toISOString().slice(0, 10);

const addDays = (date: string, days: number) => {
  const base = new Date(date);
  base.setDate(base.getDate() + days);
  return base.toISOString().slice(0, 10);
};

const toErrorMessage = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

const createApiDataSource = (baseUrl: string): BillingDataSource => {
  const request = async <T>(
    path: string,
    init?: RequestInit,
    expectBody = true
  ): Promise<T> => {
    const headers =
      init && "body" in init && init.body
        ? {
            "Content-Type": "application/json",
            ...(init.headers ?? {})
          }
        : init?.headers;

    const response = await fetch(`${baseUrl}${path}`, {
      ...init,
      headers
    });

    if (!response.ok) {
      const contentType = response.headers.get("content-type");
      const payload =
        contentType && contentType.includes("application/json")
          ? await response.json().catch(() => null)
          : null;
      const message =
        (payload && (payload.message as string | undefined)) ??
        response.statusText;
      throw new Error(message);
    }

    if (!expectBody || response.status === 204) {
      return undefined as unknown as T;
    }

    return (await response.json()) as T;
  };

  const buildQueryString = (
    params: Record<string, string | number | undefined>
  ) => {
    const search = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value === undefined || value === "") {
        return;
      }
      search.set(key, String(value));
    });
    const query = search.toString();
    return query ? `?${query}` : "";
  };

  return {
    listClients: () => request<Client[]>("/clients"),
    createClient: (input) =>
      request<Client>("/clients", {
        method: "POST",
        body: JSON.stringify(input)
      }),
    updateClient: (id, input) =>
      request<Client>(`/clients/${id}`, {
        method: "PATCH",
        body: JSON.stringify(input)
      }),
    deleteClient: (id) =>
      request<void>(`/clients/${id}`, { method: "DELETE" }, false),
    listProducts: () => request<Product[]>("/products"),
    createProduct: (input) =>
      request<Product>("/products", {
        method: "POST",
        body: JSON.stringify(input)
      }),
    updateProduct: (id, input) =>
      request<Product>(`/products/${id}`, {
        method: "PATCH",
        body: JSON.stringify(input)
      }),
    deleteProduct: (id) =>
      request<void>(`/products/${id}`, { method: "DELETE" }, false),
    listTaxRates: () => request<TaxRate[]>("/tax-rates"),
    listInvoices: () => request<InvoiceDetail[]>("/invoices"),
    getAnalyticsSummary: (asOf) =>
      request<AnalyticsSummary>(
        `/analytics/summary${
          asOf ? `?asOf=${encodeURIComponent(asOf)}` : ""
        }`
      ),
    createInvoice: (input) =>
      request<InvoiceDetail>("/invoices", {
        method: "POST",
        body: JSON.stringify(input)
      }),
    updateInvoice: (id, input) =>
      request<InvoiceDetail>(`/invoices/${id}`, {
        method: "PATCH",
        body: JSON.stringify(input)
      }),
    deleteInvoice: (id) =>
      request<void>(`/invoices/${id}`, { method: "DELETE" }, false),
    addInvoiceLine: (id, input) =>
      request<InvoiceDetail>(`/invoices/${id}/lines`, {
        method: "POST",
        body: JSON.stringify(input)
      }),
    updateInvoiceLine: (id, lineId, input) =>
      request<InvoiceDetail>(`/invoices/${id}/lines/${lineId}`, {
        method: "PATCH",
        body: JSON.stringify(input)
      }),
    removeInvoiceLine: (id, lineId) =>
      request<InvoiceDetail>(`/invoices/${id}/lines/${lineId}`, {
        method: "DELETE"
      }),
    searchClients: (term, limit = 50) =>
      request<Client[]>(
        `/clients/search${buildQueryString({ q: term.trim(), limit })}`
      ),
    searchProducts: (term, limit = 50) =>
      request<Product[]>(
        `/products/search${buildQueryString({ q: term.trim(), limit })}`
      ),
    searchInvoices: (term, limit = 50) =>
      request<InvoiceDetail[]>(
        `/invoices/search${buildQueryString({ q: term.trim(), limit })}`
      ),
    listAuditLog: (query) =>
      request<DomainEvent[]>(
        `/audit${buildQueryString({
          entity: query.entity,
          action: query.action,
          scopeId: query.scopeId,
          since: query.since,
          limit: query.limit ?? 50
        })}`
      ),
    subscribeToEvents: async (filters, handler) => {
      const params = buildQueryString({
        entity: filters.entity,
        action: filters.action,
        scopeId: filters.scopeId,
        replay: filters.replay ?? 0
      });
      const source = new EventSource(`${baseUrl}/events/stream${params}`);
      source.onmessage = (event: MessageEvent<string>) => {
        try {
          const payload = JSON.parse(event.data) as DomainEvent;
          handler(payload);
        } catch (error) {
          // eslint-disable-next-line no-console
          console.warn("Impossible de décoder l'événement SSE", error);
        }
      };
      source.onerror = () => {
        source.close();
      };
      return () => {
        source.onmessage = null;
        source.onerror = null;
        source.close();
      };
    }
  };
};

const createDesktopDataSource = (
  api: NonNullable<typeof window.billingApi>
): BillingDataSource => ({
  listClients: () => api.listClients(),
  createClient: (input) => api.createClient(input),
  updateClient: (id, input) => api.updateClient(id, input),
  deleteClient: (id) => api.deleteClient(id),
  listProducts: () => api.listProducts(),
  createProduct: (input) => api.createProduct(input),
  updateProduct: (id, input) => api.updateProduct(id, input),
  deleteProduct: (id) => api.deleteProduct(id),
  listTaxRates: () => api.listTaxRates(),
  listInvoices: () => api.listInvoices(),
  getAnalyticsSummary: (asOf) => api.analyticsSummary(asOf),
  createInvoice: (input) => api.createInvoice(input),
  updateInvoice: (id, input) => api.updateInvoice(id, input),
  deleteInvoice: (id) => api.deleteInvoice(id),
  addInvoiceLine: (id, input) => api.addInvoiceLine(id, input),
  updateInvoiceLine: (id, lineId, input) =>
    api.updateInvoiceLine(id, lineId, input),
  removeInvoiceLine: (id, lineId) => api.removeInvoiceLine(id, lineId),
  searchClients: (term, limit = 50) => api.searchClients(term, limit),
  searchProducts: (term, limit = 50) => api.searchProducts(term, limit),
  searchInvoices: (term, limit = 50) => api.searchInvoices(term, limit),
  listAuditLog: (query) => api.auditLog(query),
  subscribeToEvents: async (filters, handler) => {
    if (!api.subscribeEvents) {
      throw new Error("Flux temps réel indisponible dans le shell desktop.");
    }
    const subscription = api.subscribeEvents(filters, handler);
    if (subscription.ready && typeof subscription.ready.then === "function") {
      try {
        await subscription.ready;
      } catch {
        // ignore initialisation errors
      }
    }
    return () => {
      subscription.unsubscribe();
    };
  }
});

const useBillingData = () => {
  const { dataSource, mode } = useMemo(() => {
    if (typeof window !== "undefined" && window.billingApi) {
      return {
        mode: "desktop" as DataSourceMode,
        dataSource: createDesktopDataSource(window.billingApi)
      };
    }

    return {
      mode: "api" as DataSourceMode,
      dataSource: createApiDataSource(apiBaseUrl)
    };
  }, []);

  const fallbackInvoices = useMemo(
    () =>
      demoSnapshot.invoices.map((invoice) =>
        buildInvoiceDetail(invoice, demoSnapshot)
      ),
    []
  );
  const fallbackAnalytics = useMemo(
    () => buildAnalyticsSummary(demoSnapshot, new Date()),
    []
  );

  const [clients, setClients] = useState<Client[]>(demoSnapshot.clients);
  const [products, setProducts] = useState<Product[]>(demoSnapshot.products);
  const [invoices, setInvoices] =
    useState<InvoiceDetail[]>(fallbackInvoices);
  const [taxRates, setTaxRates] = useState<TaxRate[]>(demoSnapshot.taxRates);
  const [analytics, setAnalytics] =
    useState<AnalyticsSummary>(fallbackAnalytics);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [source, setSource] = useState<"api" | "desktop" | "demo">(mode);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const [
        clientsData,
        productsData,
        invoicesData,
        taxRatesData,
        analyticsData
      ] =
        await Promise.all([
          dataSource.listClients(),
          dataSource.listProducts(),
          dataSource.listInvoices(),
          dataSource.listTaxRates(),
          dataSource.getAnalyticsSummary()
        ]);

      setClients(clientsData);
      setProducts(productsData);
      setInvoices(invoicesData);
      setTaxRates(taxRatesData);
      setAnalytics(analyticsData);
      setSource(mode);
      setError(null);
    } catch (err) {
      setError(toErrorMessage(err));
      setClients(demoSnapshot.clients);
      setProducts(demoSnapshot.products);
      setInvoices(fallbackInvoices);
      setTaxRates(demoSnapshot.taxRates);
      setAnalytics(fallbackAnalytics);
      setSource("demo");
    } finally {
      setLoading(false);
    }
  }, [dataSource, fallbackAnalytics, fallbackInvoices, mode]);

  useEffect(() => {
    refresh().catch(() => undefined);
  }, [refresh]);

  const mutate = useCallback(
    async <T,>(fn: (ds: BillingDataSource) => Promise<T>) => {
      try {
        const result = await fn(dataSource);
        await refresh();
        return result;
      } catch (err) {
        setError(toErrorMessage(err));
        throw err;
      }
    },
    [dataSource, refresh]
  );

  const actions = useMemo<BillingActions>(
    () => ({
      createClient: (input) => mutate((ds) => ds.createClient(input)),
      updateClient: (id, input) => mutate((ds) => ds.updateClient(id, input)),
      deleteClient: (id) => mutate((ds) => ds.deleteClient(id)),
      createProduct: (input) => mutate((ds) => ds.createProduct(input)),
      updateProduct: (id, input) => mutate((ds) => ds.updateProduct(id, input)),
      deleteProduct: (id) => mutate((ds) => ds.deleteProduct(id)),
      createInvoice: (input) => mutate((ds) => ds.createInvoice(input)),
      updateInvoice: (id, input) => mutate((ds) => ds.updateInvoice(id, input)),
      deleteInvoice: (id) => mutate((ds) => ds.deleteInvoice(id)),
      addInvoiceLine: (id, input) =>
        mutate((ds) => ds.addInvoiceLine(id, input)),
      updateInvoiceLine: (id, lineId, input) =>
        mutate((ds) => ds.updateInvoiceLine(id, lineId, input)),
      removeInvoiceLine: (id, lineId) =>
        mutate((ds) => ds.removeInvoiceLine(id, lineId))
    }),
    [mutate]
  );

  const utilities = useMemo<BillingUtilities>(() => {
    const base: BillingUtilities = {
      searchClients: (term, limit) =>
        dataSource.searchClients(term, limit),
      searchProducts: (term, limit) =>
        dataSource.searchProducts(term, limit),
      searchInvoices: (term, limit) =>
        dataSource.searchInvoices(term, limit),
      listAuditLog: (query) => dataSource.listAuditLog(query)
    };

    if (dataSource.subscribeToEvents) {
      return {
        ...base,
        subscribeToEvents: (filters, handler) =>
          dataSource.subscribeToEvents!(filters, handler)
      };
    }

    return base;
  }, [dataSource]);

  return {
    clients,
    products,
    invoices,
    taxRates,
    analytics,
    loading,
    error,
    source,
    actions,
    utilities
  };
};

interface ClientsSectionProps {
  clients: Client[];
  onCreate: (input: ClientInput) => Promise<void>;
  onUpdate: (id: string, input: ClientUpdateInput) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

const ClientsSection = ({
  clients,
  onCreate,
  onUpdate,
  onDelete
}: ClientsSectionProps) => {
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Client | null>(null);

  const toggleCreate = () => {
    setEditing(null);
    setFormOpen((value) => !value);
  };

  const handleEdit = (client: Client) => {
    setEditing(client);
    setFormOpen(true);
  };

  const handleDelete = async (client: Client) => {
    if (!window.confirm(`Supprimer ${client.companyName} ?`)) {
      return;
    }
    try {
      await onDelete(client.id);
    } catch {
      // error handled upstream
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);

    const code = String(data.get("code") ?? "").trim();
    const companyName = String(data.get("company") ?? "").trim();
    const contactName = String(data.get("contact") ?? "").trim();
    const email = String(data.get("email") ?? "").trim();
    const phone = String(data.get("phone") ?? "").trim();
    const language = (data.get("language") as LanguageCode) ?? "fr";
    const street = String(data.get("street") ?? "").trim();
    const postal = String(data.get("postal") ?? "").trim();
    const city = String(data.get("city") ?? "").trim();
    const country = String(data.get("country") ?? "").trim();
    const shippingStreet = String(data.get("shipStreet") ?? "").trim();
    const shippingPostal = String(data.get("shipPostal") ?? "").trim();
    const shippingCity = String(data.get("shipCity") ?? "").trim();
    const shippingCountry = String(data.get("shipCountry") ?? "").trim();
    const clearShipping = data.get("clearShipping") === "on";
    const isActive = data.get("isActive") === "on";
    const shippingProvided =
      shippingStreet || shippingPostal || shippingCity || shippingCountry;

    try {
      if (editing) {
        const payload: ClientUpdateInput = {
          code,
          companyName,
          contact: {
            fullName: contactName,
            email,
            phone: phone || undefined,
            language
          },
          billingAddress: {
            street,
            postalCode: postal,
            city,
            country
          },
          isActive
        };

        if (clearShipping) {
          payload.shippingAddress = null;
        } else if (shippingProvided) {
          payload.shippingAddress = {
            street: shippingStreet,
            postalCode: shippingPostal,
            city: shippingCity,
            country: shippingCountry
          };
        }

        await onUpdate(editing.id, payload);
      } else {
        const payload: ClientInput = {
          code,
          companyName,
          contact: {
            fullName: contactName,
            email,
            phone: phone || undefined,
            language
          },
          billingAddress: {
            street,
            postalCode: postal,
            city,
            country
          },
          shippingAddress: shippingProvided
            ? {
                street: shippingStreet,
                postalCode: shippingPostal,
                city: shippingCity,
                country: shippingCountry
              }
            : undefined,
          isActive
        };

        await onCreate(payload);
      }

      form.reset();
      setEditing(null);
      setFormOpen(false);
    } catch {
      // handled upstream
    }
  };

  return (
    <section className="section">
      <div className="section-header">
        <h2>Clients</h2>
        <button className="btn" type="button" onClick={toggleCreate}>
          {formOpen && !editing ? "Fermer le formulaire" : "Ajouter un client"}
        </button>
      </div>

      {formOpen && (
        <form className="form-grid" onSubmit={handleSubmit}>
          <h3>{editing ? "Modifier un client" : "Nouveau client"}</h3>
          <label>
            Code
            <input
              name="code"
              defaultValue={editing?.code ?? ""}
              required
            />
          </label>
          <label>
            Raison sociale
            <input
              name="company"
              defaultValue={editing?.companyName ?? ""}
              required
            />
          </label>
          <label>
            Nom du contact
            <input
              name="contact"
              defaultValue={editing?.contact.fullName ?? ""}
              required
            />
          </label>
          <label>
            Email
            <input
              type="email"
              name="email"
              defaultValue={editing?.contact.email ?? ""}
              required
            />
          </label>
          <label>
            Téléphone
            <input name="phone" defaultValue={editing?.contact.phone ?? ""} />
          </label>
          <label>
            Langue
            <select
              name="language"
              defaultValue={editing?.contact.language ?? "fr"}
            >
              {languages.map((lang) => (
                <option key={lang} value={lang}>
                  {lang.toUpperCase()}
                </option>
              ))}
            </select>
          </label>
          <label>
            Rue (facturation)
            <input
              name="street"
              defaultValue={editing?.billingAddress.street ?? ""}
              required
            />
          </label>
          <label>
            Code postal
            <input
              name="postal"
              defaultValue={editing?.billingAddress.postalCode ?? ""}
              required
            />
          </label>
          <label>
            Ville
            <input
              name="city"
              defaultValue={editing?.billingAddress.city ?? ""}
              required
            />
          </label>
          <label>
            Pays
            <input
              name="country"
              defaultValue={editing?.billingAddress.country ?? ""}
              required
            />
          </label>
          <label>
            Rue (livraison)
            <input
              name="shipStreet"
              defaultValue={editing?.shippingAddress?.street ?? ""}
            />
          </label>
          <label>
            Code postal (livraison)
            <input
              name="shipPostal"
              defaultValue={editing?.shippingAddress?.postalCode ?? ""}
            />
          </label>
          <label>
            Ville (livraison)
            <input
              name="shipCity"
              defaultValue={editing?.shippingAddress?.city ?? ""}
            />
          </label>
          <label>
            Pays (livraison)
            <input
              name="shipCountry"
              defaultValue={editing?.shippingAddress?.country ?? ""}
            />
          </label>
          {editing && (
            <label className="checkbox">
              <input type="checkbox" name="clearShipping" />
              Supprimer l&apos;adresse de livraison
            </label>
          )}
          <label className="checkbox">
            <input
              type="checkbox"
              name="isActive"
              defaultChecked={editing ? editing.isActive : true}
            />
            Client actif
          </label>
          <div className="form-actions">
            <button className="btn primary" type="submit">
              {editing ? "Enregistrer" : "Créer"}
            </button>
            <button
              className="btn"
              type="button"
              onClick={() => {
                setEditing(null);
                setFormOpen(false);
              }}
            >
              Annuler
            </button>
          </div>
        </form>
      )}

      <div className="list">
        {clients.map((client) => (
          <article key={client.id}>
            <header>
              <h3>{client.companyName}</h3>
              <span className="badge">{client.code}</span>
            </header>
            <p>{client.contact.fullName}</p>
            <p className="muted">
              {client.billingAddress.street},{" "}
              {client.billingAddress.postalCode}{" "}
              {client.billingAddress.city}
            </p>
            <footer>
              <span>
                {client.isActive ? "Actif" : "Inactif"} ·{" "}
                {formatDate(client.updatedAt)}
              </span>
              <div className="actions">
                <button
                  className="btn"
                  type="button"
                  onClick={() => handleEdit(client)}
                >
                  Modifier
                </button>
                <button
                  className="btn danger"
                  type="button"
                  onClick={() => handleDelete(client)}
                >
                  Supprimer
                </button>
              </div>
            </footer>
          </article>
        ))}
      </div>
    </section>
  );
};

interface ProductsSectionProps {
  products: Product[];
  taxRates: TaxRate[];
  onCreate: (input: ProductInput) => Promise<void>;
  onUpdate: (id: string, input: ProductUpdateInput) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

const ProductsSection = ({
  products,
  taxRates,
  onCreate,
  onUpdate,
  onDelete
}: ProductsSectionProps) => {
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);

  const toggleCreate = () => {
    setEditing(null);
    setFormOpen((value) => !value);
  };

  const handleEdit = (product: Product) => {
    setEditing(product);
    setFormOpen(true);
  };

  const handleDelete = async (product: Product) => {
    if (!window.confirm(`Supprimer ${product.name} ?`)) {
      return;
    }
    try {
      await onDelete(product.id);
    } catch {
      // handled upstream
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);

    const sku = String(data.get("sku") ?? "").trim();
    const name = String(data.get("name") ?? "").trim();
    const unitPrice = Number(data.get("unitPrice") ?? 0);
    const currency = (data.get("currency") as CurrencyCode) ?? "EUR";
    const taxRateId = String(data.get("taxRateId") ?? "").trim();
    const isActive = data.get("isActive") === "on";

    try {
      if (editing) {
        const payload: ProductUpdateInput = {
          sku,
          name,
          unitPrice,
          currency,
          taxRateId,
          isActive
        };
        await onUpdate(editing.id, payload);
      } else {
        const payload: ProductInput = {
          sku,
          name,
          unitPrice,
          currency,
          taxRateId,
          isActive
        };
        await onCreate(payload);
      }

      form.reset();
      setEditing(null);
      setFormOpen(false);
    } catch {
      // handled upstream
    }
  };

  return (
    <section className="section">
      <div className="section-header">
        <h2>Produits</h2>
        <button className="btn" type="button" onClick={toggleCreate}>
          {formOpen && !editing ? "Fermer le formulaire" : "Ajouter un produit"}
        </button>
      </div>

      {formOpen && (
        <form className="form-grid" onSubmit={handleSubmit}>
          <h3>{editing ? "Modifier un produit" : "Nouveau produit"}</h3>
          <label>
            SKU
            <input name="sku" defaultValue={editing?.sku ?? ""} required />
          </label>
          <label>
            Nom
            <input name="name" defaultValue={editing?.name ?? ""} required />
          </label>
          <label>
            Prix unitaire
            <input
              type="number"
              min="0"
              step="0.01"
              name="unitPrice"
              defaultValue={editing?.unitPrice ?? 0}
              required
            />
          </label>
          <label>
            Devise
            <select
              name="currency"
              defaultValue={editing?.currency ?? "EUR"}
            >
              {currencies.map((currency) => (
                <option key={currency} value={currency}>
                  {currency}
                </option>
              ))}
            </select>
          </label>
          <label>
            TVA
            <select
              name="taxRateId"
              defaultValue={editing?.taxRateId ?? ""}
              required
            >
              <option value="" disabled>
                Sélectionner...
              </option>
              {taxRates.map((rate) => (
                <option key={rate.id} value={rate.id}>
                  {rate.label}
                </option>
              ))}
            </select>
          </label>
          <label className="checkbox">
            <input
              type="checkbox"
              name="isActive"
              defaultChecked={editing ? editing.isActive : true}
            />
            Produit actif
          </label>
          <div className="form-actions">
            <button className="btn primary" type="submit">
              {editing ? "Enregistrer" : "Créer"}
            </button>
            <button
              className="btn"
              type="button"
              onClick={() => {
                setEditing(null);
                setFormOpen(false);
              }}
            >
              Annuler
            </button>
          </div>
        </form>
      )}

      <div className="list grid">
        {products.map((product) => (
          <article key={product.id}>
            <header>
              <h3>{product.name}</h3>
              <span className="badge">{product.sku}</span>
            </header>
            <p>
              {formatCurrencyValue(product.unitPrice, product.currency)} · TVA{" "}
              {product.taxRateId}
            </p>
            <p className="muted">
              {product.isActive ? "Actif" : "Inactif"} ·{" "}
              {formatDate(product.updatedAt)}
            </p>
            <footer>
              <div className="actions">
                <button
                  className="btn"
                  type="button"
                  onClick={() => handleEdit(product)}
                >
                  Modifier
                </button>
                <button
                  className="btn danger"
                  type="button"
                  onClick={() => handleDelete(product)}
                >
                  Supprimer
                </button>
              </div>
            </footer>
          </article>
        ))}
      </div>
    </section>
  );
};

interface InvoicesSectionProps {
  invoices: InvoiceDetail[];
  clients: Client[];
  products: Product[];
  taxRates: TaxRate[];
  selectedInvoice: InvoiceDetail | null;
  onSelectInvoice: (id: string | null) => void;
  actions: Pick<
    BillingActions,
    | "createInvoice"
    | "deleteInvoice"
    | "updateInvoice"
    | "addInvoiceLine"
    | "updateInvoiceLine"
    | "removeInvoiceLine"
  >;
}

const InvoicesSection = ({
  invoices,
  clients,
  products,
  taxRates,
  selectedInvoice,
  onSelectInvoice,
  actions
}: InvoicesSectionProps) => {
  const [createFormOpen, setCreateFormOpen] = useState(false);
  const [createClientId, setCreateClientId] = useState("");
  const [createProductId, setCreateProductId] = useState("");
  const [createIssueDate, setCreateIssueDate] = useState(todayIso());
  const [createDueDate, setCreateDueDate] = useState(addDays(todayIso(), 30));
  const [createQuantity, setCreateQuantity] = useState(1);
  const [createUnitPrice, setCreateUnitPrice] = useState("");
  const [createDiscount, setCreateDiscount] = useState("");
  const [createTaxRateId, setCreateTaxRateId] = useState("");
  const [createNotes, setCreateNotes] = useState("");
  const [editingLineId, setEditingLineId] = useState<string | null>(null);

  useEffect(() => {
    setEditingLineId(null);
  }, [selectedInvoice?.id]);

  useEffect(() => {
    if (!createProductId) {
      return;
    }
    const product = products.find((item) => item.id === createProductId);
    if (product) {
      setCreateUnitPrice(String(product.unitPrice));
      setCreateTaxRateId("");
    }
  }, [createProductId, products]);

  const handleCreateInvoice = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const client = clients.find((item) => item.id === createClientId);
    const product = products.find((item) => item.id === createProductId);
    if (!client || !product) {
      window.alert("Veuillez sélectionner un client et un produit.");
      return;
    }

    const quantity = Number(createQuantity || 1);
    const unitPrice =
      createUnitPrice.trim().length > 0
        ? Number(createUnitPrice)
        : product.unitPrice;
    const discount =
      createDiscount.trim().length > 0 ? Number(createDiscount) : undefined;

    try {
      await actions.createInvoice({
        clientId: client.id,
        issueDate: createIssueDate,
        dueDate: createDueDate,
        currency: product.currency,
        lineItems: [
          {
            productId: product.id,
            quantity,
            unitPrice,
            discountRate: discount,
            taxRateId: createTaxRateId || undefined
          }
        ],
        notes: createNotes.trim() ? createNotes : undefined
      });

      setCreateClientId("");
      setCreateProductId("");
      setCreateQuantity(1);
      setCreateUnitPrice("");
      setCreateDiscount("");
      setCreateTaxRateId("");
      setCreateNotes("");
      setCreateIssueDate(todayIso());
      setCreateDueDate(addDays(todayIso(), 30));
      setCreateFormOpen(false);
    } catch {
      // handled upstream
    }
  };

  const handleDeleteInvoice = async (invoice: InvoiceDetail) => {
    if (!window.confirm(`Supprimer la facture ${invoice.code} ?`)) {
      return;
    }
    try {
      await actions.deleteInvoice(invoice.id);
      if (selectedInvoice?.id === invoice.id) {
        onSelectInvoice(null);
      }
    } catch {
      // handled upstream
    }
  };

  const handleUpdateInvoice = async (
    event: FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();
    if (!selectedInvoice) {
      return;
    }
    const data = new FormData(event.currentTarget);
    const notes = String(data.get("notes") ?? "");

    const payload: InvoiceUpdateInput = {
      issueDate: String(data.get("issueDate") ?? "") || undefined,
      dueDate: String(data.get("dueDate") ?? "") || undefined,
      status: data.get("status") as InvoiceStatus,
      paymentStatus: data.get("paymentStatus") as PaymentStatus,
      notes: notes.trim() === "" ? null : notes.trim()
    };

    try {
      await actions.updateInvoice(selectedInvoice.id, payload);
    } catch {
      // handled upstream
    }
  };

  const handleAddLine = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedInvoice) {
      return;
    }
    const data = new FormData(event.currentTarget);
    const productId = String(data.get("productId") ?? "");
    const quantity = Number(data.get("quantity") ?? 1);
    const unitPrice = Number(data.get("unitPrice") ?? 0);
    const discount =
      data.get("discount") !== null
        ? Number(data.get("discount"))
        : undefined;
    const taxRateId = String(data.get("taxRateId") ?? "");
    const description = String(data.get("description") ?? "").trim();

    try {
      await actions.addInvoiceLine(selectedInvoice.id, {
        productId,
        quantity,
        unitPrice,
        discountRate: discount,
        taxRateId: taxRateId || undefined,
        description: description || undefined
      });
      event.currentTarget.reset();
    } catch {
      // handled upstream
    }
  };

  const handleUpdateLine = async (
    event: FormEvent<HTMLFormElement>,
    lineId: string
  ) => {
    event.preventDefault();
    if (!selectedInvoice) {
      return;
    }
    const data = new FormData(event.currentTarget);
    const payload: InvoiceLineUpdateInput = {};

    const productId = String(data.get("productId") ?? "");
    const quantity = data.get("quantity");
    const unitPrice = data.get("unitPrice");
    const discount = data.get("discount");
    const taxRateId = data.get("taxRateId");
    const clearTax = data.get("clearTax") === "on";
    const description = String(data.get("description") ?? "").trim();

    if (productId) payload.productId = productId;
    if (quantity) payload.quantity = Number(quantity);
    if (unitPrice) payload.unitPrice = Number(unitPrice);
    if (discount) payload.discountRate = Number(discount);
    if (clearTax) {
      payload.taxRateId = null;
    } else if (taxRateId) {
      payload.taxRateId = String(taxRateId);
    }
    if (description) {
      payload.description = description;
    }

    try {
      await actions.updateInvoiceLine(selectedInvoice.id, lineId, payload);
      setEditingLineId(null);
    } catch {
      // handled upstream
    }
  };

  const handleRemoveLine = async (lineId: string) => {
    if (!selectedInvoice) {
      return;
    }
    if (!window.confirm("Supprimer cette ligne ?")) {
      return;
    }
    try {
      await actions.removeInvoiceLine(selectedInvoice.id, lineId);
    } catch {
      // handled upstream
    }
  };

  return (
    <section className="section">
      <div className="section-header">
        <h2>Factures</h2>
        <button
          className="btn"
          type="button"
          onClick={() => setCreateFormOpen((value) => !value)}
        >
          {createFormOpen ? "Fermer le formulaire" : "Nouvelle facture"}
        </button>
      </div>

      {createFormOpen && (
        <form className="form-grid" onSubmit={handleCreateInvoice}>
          <h3>Créer une facture</h3>
          <label>
            Client
            <select
              required
              value={createClientId}
              onChange={(event) => setCreateClientId(event.target.value)}
            >
              <option value="">Sélectionner...</option>
              {clients.map((client) => (
                <option key={client.id} value={client.id}>
                  {client.companyName}
                </option>
              ))}
            </select>
          </label>
          <label>
            Produit
            <select
              required
              value={createProductId}
              onChange={(event) => setCreateProductId(event.target.value)}
            >
              <option value="">Sélectionner...</option>
              {products.map((product) => (
                <option key={product.id} value={product.id}>
                  {product.name} ({formatCurrencyValue(product.unitPrice, product.currency)})
                </option>
              ))}
            </select>
          </label>
          <label>
            Date d&apos;émission
            <input
              type="date"
              value={createIssueDate}
              onChange={(event) => {
                const value = event.target.value;
                setCreateIssueDate(value);
                setCreateDueDate(addDays(value, 30));
              }}
              required
            />
          </label>
          <label>
            Date d&apos;échéance
            <input
              type="date"
              value={createDueDate}
              onChange={(event) => setCreateDueDate(event.target.value)}
              required
            />
          </label>
          <label>
            Quantité
            <input
              type="number"
              min="1"
              value={createQuantity}
              onChange={(event) =>
                setCreateQuantity(Number(event.target.value) || 1)
              }
            />
          </label>
          <label>
            Prix unitaire
            <input
              type="number"
              min="0"
              step="0.01"
              value={createUnitPrice}
              onChange={(event) => setCreateUnitPrice(event.target.value)}
            />
          </label>
          <label>
            Remise (0-0.9)
            <input
              type="number"
              min="0"
              max="0.9"
              step="0.05"
              value={createDiscount}
              onChange={(event) => setCreateDiscount(event.target.value)}
            />
          </label>
          <label>
            TVA personnalisée
            <select
              value={createTaxRateId}
              onChange={(event) => setCreateTaxRateId(event.target.value)}
            >
              <option value="">Automatique</option>
              {taxRates.map((rate) => (
                <option key={rate.id} value={rate.id}>
                  {rate.label}
                </option>
              ))}
            </select>
          </label>
          <label className="span-2">
            Notes
            <textarea
              rows={3}
              value={createNotes}
              onChange={(event) => setCreateNotes(event.target.value)}
            />
          </label>
          <div className="form-actions">
            <button className="btn primary" type="submit">
              Créer la facture
            </button>
            <button
              className="btn"
              type="button"
              onClick={() => setCreateFormOpen(false)}
            >
              Annuler
            </button>
          </div>
        </form>
      )}

      <section className="table-wrapper">
        <table>
          <thead>
            <tr>
              <th>Facture</th>
              <th>Client</th>
              <th>Émission</th>
              <th>Échéance</th>
              <th>Montant TTC</th>
              <th>Statut</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {invoices.map((invoice) => (
              <tr key={invoice.id}>
                <td>{invoice.code}</td>
                <td>{invoice.client.companyName}</td>
                <td>{formatDate(invoice.issueDate)}</td>
                <td>{formatDate(invoice.dueDate)}</td>
                <td>
                  {formatCurrencyValue(
                    invoice.totals.grossTotal,
                    invoice.currency
                  )}
                </td>
                <td>
                  <span className={`tag tag-${invoice.status}`}>
                    {invoice.status} / {invoice.paymentStatus}
                  </span>
                </td>
                <td>
                  <div className="table-actions">
                    <button
                      className="btn"
                      type="button"
                      onClick={() =>
                        onSelectInvoice(
                          selectedInvoice?.id === invoice.id
                            ? null
                            : invoice.id
                        )
                      }
                    >
                      Détails
                    </button>
                    <button
                      className="btn danger"
                      type="button"
                      onClick={() => handleDeleteInvoice(invoice)}
                    >
                      Supprimer
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {selectedInvoice && (
        <section className="panel">
          <header className="panel-header">
            <div>
              <h3>{selectedInvoice.code}</h3>
              <small>
                {selectedInvoice.client.companyName} ·{" "}
                {formatCurrencyValue(
                  selectedInvoice.totals.grossTotal,
                  selectedInvoice.currency
                )}
              </small>
            </div>
            <span className={`tag tag-${selectedInvoice.status}`}>
              {selectedInvoice.status} / {selectedInvoice.paymentStatus}
            </span>
          </header>

          <form className="form-inline" onSubmit={handleUpdateInvoice}>
            <label>
              Émission
              <input
                type="date"
                name="issueDate"
                defaultValue={selectedInvoice.issueDate}
              />
            </label>
            <label>
              Échéance
              <input
                type="date"
                name="dueDate"
                defaultValue={selectedInvoice.dueDate}
              />
            </label>
            <label>
              Statut
              <select name="status" defaultValue={selectedInvoice.status}>
                {["draft", "sent", "overdue", "paid", "cancelled"].map(
                  (status) => (
                    <option key={status} value={status}>
                      {status}
                    </option>
                  )
                )}
              </select>
            </label>
            <label>
              Paiement
              <select
                name="paymentStatus"
                defaultValue={selectedInvoice.paymentStatus}
              >
                {["unpaid", "partial", "paid"].map((status) => (
                  <option key={status} value={status}>
                    {status}
                  </option>
                ))}
              </select>
            </label>
            <label className="span-2">
              Notes
              <textarea
                name="notes"
                rows={2}
                defaultValue={selectedInvoice.notes ?? ""}
              />
            </label>
            <div className="form-actions">
              <button className="btn primary" type="submit">
                Mettre à jour
              </button>
            </div>
          </form>

          <h4>Lignes de facturation</h4>
          <div className="table-wrapper nested">
            <table>
              <thead>
                <tr>
                  <th>Produit</th>
                  <th>Quantité</th>
                  <th>PU HT</th>
                  <th>Montant TTC</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {selectedInvoice.lines.map((line) => (
                  <tr key={line.id}>
                    <td>{line.product.name}</td>
                    <td>{line.quantity}</td>
                    <td>
                      {formatCurrencyValue(
                        line.unitPrice,
                        selectedInvoice.currency
                      )}
                    </td>
                    <td>
                      {formatCurrencyValue(
                        line.grossAmount,
                        selectedInvoice.currency
                      )}
                    </td>
                    <td>
                      <div className="table-actions">
                        <button
                          className="btn"
                          type="button"
                          onClick={() =>
                            setEditingLineId(
                              editingLineId === line.id ? null : line.id
                            )
                          }
                        >
                          Modifier
                        </button>
                        <button
                          className="btn danger"
                          type="button"
                          onClick={() => handleRemoveLine(line.id)}
                        >
                          Supprimer
                        </button>
                      </div>
                      {editingLineId === line.id && (
                        <form
                          className="form-inline nested"
                          onSubmit={(event) =>
                            handleUpdateLine(event, line.id)
                          }
                        >
                          <label>
                            Produit
                            <select name="productId" defaultValue={line.productId}>
                              {products.map((product) => (
                                <option key={product.id} value={product.id}>
                                  {product.name}
                                </option>
                              ))}
                            </select>
                          </label>
                          <label>
                            Quantité
                            <input
                              type="number"
                              name="quantity"
                              min="1"
                              step="1"
                              defaultValue={line.quantity}
                            />
                          </label>
                          <label>
                            Prix unitaire
                            <input
                              type="number"
                              name="unitPrice"
                              min="0"
                              step="0.01"
                              defaultValue={line.unitPrice}
                            />
                          </label>
                          <label>
                            Remise
                            <input
                              type="number"
                              name="discount"
                              min="0"
                              max="0.9"
                              step="0.05"
                              defaultValue={
                                line.discountRate !== undefined
                                  ? line.discountRate
                                  : ""
                              }
                            />
                          </label>
                          <label>
                            TVA
                            <select
                              name="taxRateId"
                              defaultValue={line.taxRate?.id ?? ""}
                            >
                              <option value="">Automatique</option>
                              {taxRates.map((rate) => (
                                <option key={rate.id} value={rate.id}>
                                  {rate.label}
                                </option>
                              ))}
                            </select>
                          </label>
                          <label className="checkbox">
                            <input type="checkbox" name="clearTax" />
                            Supprimer la TVA personnalisée
                          </label>
                          <label className="span-2">
                            Description
                            <input
                              name="description"
                              defaultValue={line.description ?? ""}
                            />
                          </label>
                          <div className="form-actions">
                            <button className="btn primary" type="submit">
                              Mettre à jour la ligne
                            </button>
                            <button
                              className="btn"
                              type="button"
                              onClick={() => setEditingLineId(null)}
                            >
                              Annuler
                            </button>
                          </div>
                        </form>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <details className="details">
            <summary>Ajouter une ligne</summary>
            <form className="form-inline" onSubmit={handleAddLine}>
              <label>
                Produit
                <select name="productId" required defaultValue="">
                  <option value="">Sélectionner...</option>
                  {products.map((product) => (
                    <option key={product.id} value={product.id}>
                      {product.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Quantité
                <input
                  type="number"
                  name="quantity"
                  min="1"
                  step="1"
                  defaultValue={1}
                />
              </label>
              <label>
                Prix unitaire
                <input
                  type="number"
                  name="unitPrice"
                  min="0"
                  step="0.01"
                  required
                />
              </label>
              <label>
                Remise
                <input
                  type="number"
                  name="discount"
                  min="0"
                  max="0.9"
                  step="0.05"
                />
              </label>
              <label>
                TVA
                <select name="taxRateId" defaultValue="">
                  <option value="">Automatique</option>
                  {taxRates.map((rate) => (
                    <option key={rate.id} value={rate.id}>
                      {rate.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="span-2">
                Description
                <input name="description" />
              </label>
              <div className="form-actions">
                <button className="btn primary" type="submit">
                  Ajouter
                </button>
              </div>
            </form>
          </details>
        </section>
      )}
    </section>
  );
};

interface DashboardSectionProps {
  clients: Client[];
  analytics: AnalyticsSummary;
}

const DashboardSection = ({
  clients,
  analytics
}: DashboardSectionProps) => {
  const totalsByCurrency = useMemo(
    () => [...analytics.totals].toSorted((a, b) => b.gross - a.gross),
    [analytics]
  );

  const mainTotals = totalsByCurrency[0] ?? null;

  const outstandingTotals = useMemo(
    () => [...analytics.outstanding.totals].toSorted((a, b) => b.gross - a.gross),
    [analytics]
  );

  const ytdEntry = useMemo(() => {
    if (analytics.yearToDate.length === 0) {
      return null;
    }
    if (!mainTotals) {
      return analytics.yearToDate[0];
    }
    return (
      analytics.yearToDate.find(
        (entry) => entry.currency === mainTotals.currency
      ) ?? analytics.yearToDate[0]
    );
  }, [analytics, mainTotals]);

  const topClients = useMemo(
    () => analytics.topClients.slice(0, 3),
    [analytics]
  );

  const upcoming = useMemo(
    () => analytics.outstanding.nextDue.slice(0, 4),
    [analytics]
  );

  const revenueTimeline = useMemo(
    () => analytics.revenueByMonth.slice(-6),
    [analytics]
  );

  const latestClient = useMemo(() => {
    if (clients.length === 0) {
      return null;
    }
    return clients
      .toSorted(
        (a, b) =>
          new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
      )[0];
  }, [clients]);

  return (
    <section className="dashboard-section">
      <div className="cards">
        <article>
          <h2>Chiffre d&apos;affaires (12 mois)</h2>
          <p>
            {mainTotals
              ? formatCurrencyValue(mainTotals.gross, mainTotals.currency)
              : "—"}
          </p>
          <small>
            {totalsByCurrency.length === 0 ? (
              <span className="metric-line">Aucune donnée disponible.</span>
            ) : (
              totalsByCurrency.map((totals) => (
                <span className="metric-line" key={totals.currency}>
                  {totals.currency} · HT{" "}
                  {formatCurrencyValue(totals.net, totals.currency)} · TVA{" "}
                  {formatCurrencyValue(totals.tax, totals.currency)}
                </span>
              ))
            )}
          </small>
        </article>
        <article>
          <h2>Encours</h2>
          <p>{analytics.outstanding.openInvoices}</p>
          <small>
            <span className="metric-line">
              {analytics.outstanding.overdueInvoices} en retard
            </span>
            {outstandingTotals.length === 0 ? (
              <span className="metric-line">Encours à zéro.</span>
            ) : (
              outstandingTotals.map((totals) => (
                <span className="metric-line" key={totals.currency}>
                  {formatCurrencyValue(totals.gross, totals.currency)}
                </span>
              ))
            )}
          </small>
        </article>
        <article>
          <h2>Croissance YTD</h2>
          <p>
            {ytdEntry
              ? ytdEntry.growthRate === null
                ? "n/a"
                : formatPercentValue(ytdEntry.growthRate)
              : "n/a"}
          </p>
          <small>
            <span className="metric-line">
              {ytdEntry
                ? `CA ${formatCurrencyValue(
                    ytdEntry.gross,
                    ytdEntry.currency
                  )}`
                : "Pas de données sur l'année en cours."}
            </span>
            <span className="metric-line">
              {latestClient
                ? `Dernier client mis à jour : ${formatDate(
                    latestClient.updatedAt
                  )}`
                : "Aucun client référencé."}
            </span>
            <span className="metric-line">
              {clients.length} client(s) actifs
            </span>
          </small>
        </article>
      </div>

      <div className="dashboard-panels">
        <section className="panel">
          <h3>Top clients</h3>
          <ul>
            {topClients.length === 0 ? (
              <li>Pas encore de facturation.</li>
            ) : (
              topClients.map((client) => (
                <li key={client.clientId}>
                  <div>
                    <strong>{client.companyName}</strong>
                    <small>
                      {client.invoiceCount} facture
                      {client.invoiceCount > 1 ? "s" : ""} · dernière le{" "}
                      {formatDate(client.lastInvoiceDate)}
                    </small>
                  </div>
                  <span>
                    {formatCurrencyValue(client.gross, client.currency)}
                  </span>
                </li>
              ))
            )}
          </ul>
        </section>
        <section className="panel">
          <h3>Prochaines échéances</h3>
          <ul>
            {upcoming.length === 0 ? (
              <li>Aucune échéance imminente.</li>
            ) : (
              upcoming.map((item) => (
                <li key={item.invoiceId}>
                  <div>
                    <strong>{item.code}</strong>
                    <small>
                      {item.clientName} · {formatDate(item.dueDate)}
                    </small>
                  </div>
                  <span className={item.daysUntilDue < 0 ? "late" : ""}>
                    {formatCurrencyValue(item.gross, item.currency)} ·{" "}
                    {item.daysUntilDue < 0
                      ? `${Math.abs(item.daysUntilDue)} j de retard`
                      : `${item.daysUntilDue} j restants`}
                  </span>
                </li>
              ))
            )}
          </ul>
        </section>
        <section className="panel panel-wide">
          <h3>Revenus mensuels</h3>
          <ul className="timeline">
            {revenueTimeline.length === 0 ? (
              <li>Pas d&apos;historique.</li>
            ) : (
              revenueTimeline.map((point) => (
                <li key={`${point.isoMonth}-${point.currency}`}>
                  <span>{point.label}</span>
                  <strong>
                    {formatCurrencyValue(point.gross, point.currency)}
                  </strong>
                </li>
              ))
            )}
          </ul>
        </section>
      </div>
    </section>
  );
};

export default function App() {
  const {
    clients,
    products,
    invoices,
    taxRates,
    analytics,
    loading,
    error,
    source,
    actions,
    utilities
  } = useBillingData();
  const [activeTab, setActiveTab] = useState<TabKey>("dashboard");
  const [selectedInvoiceId, setSelectedInvoiceId] = useState<string | null>(null);

  useEffect(() => {
    if (
      selectedInvoiceId &&
      !invoices.some((invoice) => invoice.id === selectedInvoiceId)
    ) {
      setSelectedInvoiceId(null);
    }
  }, [invoices, selectedInvoiceId]);

  const selectedInvoice = useMemo(
    () =>
      selectedInvoiceId
        ? invoices.find((invoice) => invoice.id === selectedInvoiceId) ?? null
        : null,
    [invoices, selectedInvoiceId]
  );

  return (
    <div className="app-shell">
      <header className="app-header">
        <div>
          <h1>Facturation Node.js</h1>
          <p>
            Suite (React 18 + Express) · Source{" "}
            <span
              className={
                source === "api" || source === "desktop"
                  ? "badge badge-online"
                  : "badge"
              }
            >
              {source === "api"
                ? "API"
                : source === "desktop"
                ? "Desktop"
                : "Dataset embarqué"}
            </span>
          </p>
        </div>
        <small className="app-version">Version {__APP_VERSION__}</small>
      </header>

      <nav className="app-nav">
        {(
          ["dashboard", "clients", "products", "invoices", "audit", "events"] as TabKey[]
        ).map(
          (tab) => (
            <button
              key={tab}
              type="button"
              className={tab === activeTab ? "active" : ""}
              onClick={() => setActiveTab(tab)}
            >
              {labelForTab(tab)}
            </button>
          )
        )}
      </nav>

      {loading && (
        <div className="app-status">
          <span className="loader" />
          Chargement en cours...
        </div>
      )}
      {error && (
        <div className="app-status error">
          Une erreur est survenue : {error}
        </div>
      )}

      <main className="app-content">
        {activeTab === "dashboard" && (
          <DashboardSection clients={clients} analytics={analytics} />
        )}

        {activeTab === "clients" && (
          <ClientsSection
            clients={clients}
            onCreate={actions.createClient}
            onUpdate={actions.updateClient}
            onDelete={actions.deleteClient}
          />
        )}

        {activeTab === "products" && (
          <ProductsSection
            products={products}
            taxRates={taxRates}
            onCreate={actions.createProduct}
            onUpdate={actions.updateProduct}
            onDelete={actions.deleteProduct}
          />
        )}

        {activeTab === "invoices" && (
          <InvoicesSection
            invoices={invoices}
            clients={clients}
            products={products}
            taxRates={taxRates}
            selectedInvoice={selectedInvoice}
            onSelectInvoice={setSelectedInvoiceId}
            actions={{
              createInvoice: actions.createInvoice,
              deleteInvoice: actions.deleteInvoice,
              updateInvoice: actions.updateInvoice,
              addInvoiceLine: actions.addInvoiceLine,
              updateInvoiceLine: actions.updateInvoiceLine,
              removeInvoiceLine: actions.removeInvoiceLine
            }}
          />
        )}

        {activeTab === "audit" && (
          <AuditSection utilities={utilities} />
        )}

        {activeTab === "events" && (
          <EventsSection
            utilities={utilities}
            mode={source}
          />
        )}
      </main>
    </div>
  );
}

interface AuditSectionProps {
  utilities: BillingUtilities;
}

const AuditSection = ({ utilities }: AuditSectionProps) => {
  const [entity, setEntity] = useState<"" | DomainEntityKind>("");
  const [action, setAction] = useState<"" | DomainEventAction>("");
  const [scopeId, setScopeId] = useState("");
  const [since, setSince] = useState("");
  const [limit, setLimit] = useState(20);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [events, setEvents] = useState<DomainEvent[]>([]);

  const loadAudit = useCallback(async () => {
    setLoading(true);
    try {
      const result = await utilities.listAuditLog({
        entity: entity || undefined,
        action: action || undefined,
        scopeId: scopeId.trim() || undefined,
        since: since || undefined,
        limit
      });
      setEvents(result);
      setError(null);
    } catch (err) {
      setError(toErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [utilities, entity, action, scopeId, since, limit]);

  useEffect(() => {
    loadAudit().catch(() => undefined);
  }, [loadAudit]);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    loadAudit().catch(() => undefined);
  };

  const handleLimitChange = (event: ChangeEvent<HTMLInputElement>) => {
    const parsed = Number.parseInt(event.target.value, 10);
    if (Number.isNaN(parsed)) {
      setLimit(20);
      return;
    }
    setLimit(Math.min(Math.max(parsed, 1), 200));
  };

  return (
    <section className="section">
      <div className="section-header">
        <h2>Audit du domaine</h2>
        <p className="section-subtitle">
          Filtrez et consultez les événements majeurs de la facturation.
        </p>
      </div>

      <form className="audit-filters" onSubmit={handleSubmit}>
        <label>
          Entité
          <select
            value={entity}
            onChange={(event) =>
              setEntity(event.target.value as "" | DomainEntityKind)
            }
          >
            <option value="">Toutes</option>
            {domainEntityOptions.map((option) => (
              <option key={option} value={option}>
                {domainEntityLabels[option]}
              </option>
            ))}
          </select>
        </label>
        <label>
          Action
          <select
            value={action}
            onChange={(event) =>
              setAction(event.target.value as "" | DomainEventAction)
            }
          >
            <option value="">Toutes</option>
            {domainActionOptions.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </label>
        <label>
          Identifiant
          <input
            type="text"
            value={scopeId}
            placeholder="client-001, inv-002..."
            onChange={(event) => setScopeId(event.target.value)}
          />
        </label>
        <label>
          Depuis
          <input
            type="date"
            value={since}
            onChange={(event) => setSince(event.target.value)}
          />
        </label>
        <label>
          Limite
          <input
            type="number"
            min={1}
            max={200}
            value={limit}
            onChange={handleLimitChange}
          />
        </label>
        <button type="submit" className="btn">
          Actualiser
        </button>
      </form>

      {error && <div className="app-status error">{error}</div>}

      {loading ? (
        <div className="app-status">
          <span className="loader" />
          Chargement des événements...
        </div>
      ) : (
        <div className="audit-results">
          {events.length === 0 ? (
            <p className="muted">
              Aucun événement ne correspond aux filtres sélectionnés.
            </p>
          ) : (
            <ul className="event-list">
              {events.map((event) => (
                <li key={`${event.id}-${event.timestamp}`} className="event-item">
                  <div className="event-header">
                    <span className="event-timestamp">
                      {formatEventTimestamp(event.timestamp)}
                    </span>
                    <span className="event-entity">
                      {domainEntityLabels[event.entity]}
                    </span>
                    <span className="event-action">{event.action}</span>
                    {event.scopeId && (
                      <span className="event-scope">#{event.scopeId}</span>
                    )}
                  </div>
                  <p className="event-summary">
                    {describeDomainEvent(event) || "Pas de détail disponible."}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
};

interface EventsSectionProps {
  utilities: BillingUtilities;
  mode: "api" | "desktop" | "demo";
}

const EventsSection = ({ utilities, mode }: EventsSectionProps) => {
  const [entity, setEntity] = useState<"" | DomainEntityKind>("");
  const [action, setAction] = useState<"" | DomainEventAction>("");
  const [scopeId, setScopeId] = useState("");
  const [replay, setReplay] = useState(10);
  const [events, setEvents] = useState<DomainEvent[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<
    "idle" | "connecting" | "connected" | "error" | "unsupported"
  >(utilities.subscribeToEvents ? "idle" : "unsupported");
  const subscriptionRef = useRef<(() => void) | null>(null);

  const stop = useCallback(() => {
    subscriptionRef.current?.();
    subscriptionRef.current = null;
    setStatus(utilities.subscribeToEvents ? "idle" : "unsupported");
  }, [utilities.subscribeToEvents]);

  const start = useCallback(async () => {
    if (!utilities.subscribeToEvents) {
      setStatus("unsupported");
      return;
    }
    subscriptionRef.current?.();
    setEvents([]);
    setError(null);
    setStatus("connecting");
    try {
      const unsubscribe = await utilities.subscribeToEvents(
        {
          entity: entity || undefined,
          action: action || undefined,
          scopeId: scopeId.trim() || undefined,
          replay
        },
        (event) => {
          setEvents((previous) => {
            const next = [event, ...previous];
            const unique = next.filter(
              (item, index, array) =>
                array.findIndex((candidate) => candidate.id === item.id) === index
            );
            return unique.slice(0, 200);
          });
        }
      );
      subscriptionRef.current = unsubscribe;
      setStatus("connected");
    } catch (err) {
      setStatus("error");
      setError(toErrorMessage(err));
    }
  }, [utilities, entity, action, scopeId, replay]);

  useEffect(
    () => () => {
      subscriptionRef.current?.();
    },
    []
  );

  const handleReplayChange = (event: ChangeEvent<HTMLInputElement>) => {
    const parsed = Number.parseInt(event.target.value, 10);
    if (Number.isNaN(parsed)) {
      setReplay(0);
      return;
    }
    setReplay(Math.min(Math.max(parsed, 0), 200));
  };

  const statusLabel = (() => {
    switch (status) {
      case "idle":
        return "Flux en attente de connexion.";
      case "connecting":
        return "Connexion en cours...";
      case "connected":
        return "Flux connecté.";
      case "error":
        return "Erreur lors de la connexion au flux.";
      case "unsupported":
      default:
        return mode === "demo"
          ? "Flux indisponible en mode démonstration."
          : "Flux temps réel indisponible.";
    }
  })();

  return (
    <section className="section">
      <div className="section-header">
        <h2>Événements en temps réel</h2>
        <p className="section-subtitle">
          Source courante :{" "}
          <strong>
            {mode === "api"
              ? "API"
              : mode === "desktop"
              ? "Desktop"
              : "Dataset embarqué"}
          </strong>
        </p>
      </div>

      <form className="audit-filters" onSubmit={(event) => event.preventDefault()}>
        <label>
          Entité
          <select
            value={entity}
            onChange={(event) =>
              setEntity(event.target.value as "" | DomainEntityKind)
            }
          >
            <option value="">Toutes</option>
            {domainEntityOptions.map((option) => (
              <option key={option} value={option}>
                {domainEntityLabels[option]}
              </option>
            ))}
          </select>
        </label>
        <label>
          Action
          <select
            value={action}
            onChange={(event) =>
              setAction(event.target.value as "" | DomainEventAction)
            }
          >
            <option value="">Toutes</option>
            {domainActionOptions.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </label>
        <label>
          Identifiant
          <input
            type="text"
            value={scopeId}
            placeholder="client-001, inv-002..."
            onChange={(event) => setScopeId(event.target.value)}
          />
        </label>
        <label>
          Replay
          <input
            type="number"
            min={0}
            max={200}
            value={replay}
            onChange={handleReplayChange}
          />
        </label>
        <div className="event-actions">
          <button
            type="button"
            className="btn"
            onClick={start}
            disabled={
              status === "connecting" ||
              status === "connected" ||
              status === "unsupported"
            }
          >
            Démarrer
          </button>
          <button
            type="button"
            className="btn secondary"
            onClick={stop}
            disabled={status !== "connecting" && status !== "connected"}
          >
            Arrêter
          </button>
        </div>
      </form>

      <div className={`event-status event-status-${status}`}>
        {statusLabel}
      </div>
      {error && <div className="app-status error">{error}</div>}

      <div className="audit-results">
        {events.length === 0 ? (
          <p className="muted">
            Aucun événement reçu pour les filtres sélectionnés.
          </p>
        ) : (
          <ul className="event-list">
            {events.map((event) => (
              <li key={`${event.id}-${event.timestamp}`} className="event-item">
                <div className="event-header">
                  <span className="event-timestamp">
                    {formatEventTimestamp(event.timestamp)}
                  </span>
                  <span className="event-entity">
                    {domainEntityLabels[event.entity]}
                  </span>
                  <span className="event-action">{event.action}</span>
                  {event.scopeId && (
                    <span className="event-scope">#{event.scopeId}</span>
                  )}
                </div>
                <p className="event-summary">
                  {describeDomainEvent(event) || "Pas de détail disponible."}
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
};

const labelForTab = (tab: TabKey) => {
  switch (tab) {
    case "dashboard":
      return "Tableau de bord";
    case "clients":
      return "Clients";
    case "products":
      return "Produits";
    case "invoices":
      return "Factures";
    case "audit":
      return "Audit";
    case "events":
      return "Temps réel";
    default:
      return tab;
  }
};
