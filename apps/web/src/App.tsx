import { useEffect, useMemo, useState } from "react";

import {
  DomainSnapshot,
  InvoiceDetail,
  buildInvoiceDetail,
  demoSnapshot
} from "@billing/domain";

type TabKey = "dashboard" | "clients" | "products" | "invoices";

const apiUrl = import.meta.env.VITE_API_URL ?? "http://localhost:3001";

const formatCurrency = (amount: number, currency = "EUR") =>
  new Intl.NumberFormat("fr-FR", {
    style: "currency",
    currency
  }).format(amount);

const formatDate = (input: string) =>
  new Date(input).toLocaleDateString("fr-FR");

export default function App() {
  const [snapshot, setSnapshot] = useState<DomainSnapshot>(demoSnapshot);
  const [activeTab, setActiveTab] = useState<TabKey>("dashboard");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [source, setSource] = useState<"demo" | "api">("demo");

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const [clientsRes, productsRes, invoicesRes] = await Promise.all([
          fetch(`${apiUrl}/clients`),
          fetch(`${apiUrl}/products`),
          fetch(`${apiUrl}/invoices`)
        ]);

        if (
          !clientsRes.ok ||
          !productsRes.ok ||
          !invoicesRes.ok ||
          cancelled
        ) {
          throw new Error("API indisponible, utilisation du dataset embarqué.");
        }

        const clients = await clientsRes.json();
        const products = await productsRes.json();
        const invoices = await invoicesRes.json();

        if (!cancelled) {
          setSnapshot({
            clients,
            products,
            invoices,
            taxRates: demoSnapshot.taxRates
          });
          setSource("api");
        }
      } catch (fetchError) {
        if (!cancelled) {
          setSnapshot(demoSnapshot);
          setSource("demo");
          setError(
            fetchError instanceof Error ? fetchError.message : String(fetchError)
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    load();
    return () => {
      cancelled = true;
    };
  }, []);

  const invoices = useMemo<InvoiceDetail[]>(
    () => snapshot.invoices.map((invoice) => buildInvoiceDetail(invoice, snapshot)),
    [snapshot]
  );

  const totals = useMemo(() => {
    return invoices.reduce(
      (acc, invoice) => {
        acc.net += invoice.totals.netTotal;
        acc.tax += invoice.totals.taxTotal;
        acc.gross += invoice.totals.grossTotal;
        if (invoice.status === "overdue") {
          acc.overdue += 1;
        }
        if (invoice.paymentStatus !== "paid") {
          acc.unpaidGross += invoice.totals.grossTotal;
        }
        return acc;
      },
      { net: 0, tax: 0, gross: 0, overdue: 0, unpaidGross: 0 }
    );
  }, [invoices]);

  const overdueInvoices = invoices.filter(
    (invoice) => invoice.status === "overdue" || invoice.paymentStatus !== "paid"
  );

  return (
    <div className="app-shell">
      <header className="app-header">
        <div>
          <h1>Facturation Node.js</h1>
          <p>
            Suite (React 17 + Vite 2 + Express 4) – Source:{" "}
            <span className={source === "api" ? "badge badge-online" : "badge"}>
              {source === "api" ? "API live" : "Dataset embarqué"}
            </span>
          </p>
        </div>
        <small className="app-version">Version {__APP_VERSION__}</small>
      </header>

      <nav className="app-nav">
        {(["dashboard", "clients", "products", "invoices"] as TabKey[]).map(
          (tab) => (
            <button
              key={tab}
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
          <span className="loader" aria-hidden />
          <span>Chargement des données…</span>
        </div>
      )}

      {error && (
        <div className="app-status error">
          <span>⚠️ {error}</span>
        </div>
      )}

      <main className="app-content">
        {activeTab === "dashboard" && (
          <section className="cards">
            <article>
              <h2>Chiffre d&apos;affaires</h2>
              <p>{formatCurrency(totals.gross)}</p>
              <small>HT {formatCurrency(totals.net)}</small>
            </article>
            <article>
              <h2>Factures ouvertes</h2>
              <p>{overdueInvoices.length}</p>
              <small>
                {formatCurrency(totals.unpaidGross)} à encaisser ({totals.overdue}{" "}
                en retard)
              </small>
            </article>
            <article>
              <h2>Clients actifs</h2>
              <p>{snapshot.clients.length}</p>
              <small>Dernier: {formatDate(snapshot.clients[0]?.updatedAt ?? new Date().toISOString())}</small>
            </article>
          </section>
        )}

        {activeTab === "clients" && (
          <section className="list">
            {snapshot.clients.map((client) => {
              const clientInvoices = invoices.filter(
                (invoice) => invoice.clientId === client.id
              );
              const total = clientInvoices.reduce(
                (acc, invoice) => acc + invoice.totals.grossTotal,
                0
              );
              return (
                <article key={client.id}>
                  <header>
                    <h3>{client.companyName}</h3>
                    <span className="badge">{client.code}</span>
                  </header>
                  <p>{client.contact.fullName}</p>
                  <p className="muted">
                    {client.billingAddress.street}, {client.billingAddress.postalCode}{" "}
                    {client.billingAddress.city}
                  </p>
                  <footer>
                    <span>{clientInvoices.length} facture(s)</span>
                    <strong>{formatCurrency(total)}</strong>
                  </footer>
                </article>
              );
            })}
          </section>
        )}

        {activeTab === "products" && (
          <section className="list grid">
            {snapshot.products.map((product) => (
              <article key={product.id}>
                <header>
                  <h3>{product.name}</h3>
                  <span className="badge">{product.sku}</span>
                </header>
                <p>{formatCurrency(product.unitPrice, product.currency)}</p>
                <p className="muted">
                  TVA:{" "}
                  {
                    snapshot.taxRates.find((rate) => rate.id === product.taxRateId)
                      ?.label
                  }
                </p>
                <footer>
                  <small>Créé le {formatDate(product.createdAt)}</small>
                </footer>
              </article>
            ))}
          </section>
        )}

        {activeTab === "invoices" && (
          <section className="table-wrapper">
            <table>
              <thead>
                <tr>
                  <th>Facture</th>
                  <th>Client</th>
                  <th>Emission</th>
                  <th>Échéance</th>
                  <th>Montant TTC</th>
                  <th>Statut</th>
                </tr>
              </thead>
              <tbody>
                {invoices.map((invoice) => (
                  <tr key={invoice.id}>
                    <td>{invoice.code}</td>
                    <td>{invoice.client.companyName}</td>
                    <td>{formatDate(invoice.issueDate)}</td>
                    <td>{formatDate(invoice.dueDate)}</td>
                    <td>{formatCurrency(invoice.totals.grossTotal, invoice.currency)}</td>
                    <td>
                      <span className={`tag tag-${invoice.status}`}>
                        {invoice.status} / {invoice.paymentStatus}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}
      </main>
    </div>
  );
}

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
  }
};
