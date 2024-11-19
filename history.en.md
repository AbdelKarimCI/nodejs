# Repository timeline

## 2024-11-19 - Node.js 23, unified audit & live events
- Upgraded to Node.js 23, TypeScript 5.6, Vite 5.4 and Electron 32 across the suite.
- `@billing/domain`: circular audit log (500 entries), `listAuditLog`, `subscribe` (filters, replay, AbortSignal) and full-text `search*` helpers.
- REST API: new `/clients|products|invoices/search`, `/audit`, `/invoices/:id/audit` endpoints plus `/events/stream` SSE (JSON payload with type metadata).
- Web UI: new **Audit** and **Live events** tabs (filters, connection status, desktop fallback) alongside the analytics dashboard.
- CLI: added `billing audit` and `billing watch` commands with formatted output, replay and duration controls.
- Desktop: IPC bridge now exposes search endpoints, audit listing and realtime subscriptions for offline mode.

## 2024-05-21 - Node.js 22 upgrade and real-time analytics
- Upgraded to Node.js 22, TypeScript 5.4, Vite 5, Express 4.19 and Electron 30.
- `@billing/domain`: switched to crypto.randomUUID, shipped `buildAnalyticsSummary`, refreshed 2023-2024 sample data and Zod 3.22 validation.
- REST API: new /analytics/summary endpoint, improved error mapping (422 on invalid reference date) and full CRUD parity.
- Web UI: redesigned dashboard with YTD growth, multi-currency outstanding, top customers, due-date watchlist and monthly timeline.
- CLI: added `reports` command delivering KPI snapshots (revenue, outstanding, trends).
- Desktop: IPC bridge exposes domain:analytics:summary and now targets Electron 30.

## 2024-05-03 - Node.js 20 upgrade and full CRUD coverage
- Migrated to Node.js 20, TypeScript 5.0, React 18/Vite 4, Express 4.18 and Electron 24.
- `@billing/domain` gains full CRUD for clients/products/invoices/lines with Zod 3.21 validation and business safeguards.
- REST API now exposes `POST/PATCH/DELETE` for clients & products plus invoice line management endpoints and typed 422/404/409 responses.
- Web UI adds create/update/delete forms, invoice detail panel and automatic API vs desktop data source detection.
- CLI expands with `client:add|update|remove`, `product:add|update|remove`, `invoice:update|delete`, `invoice:line:*` commands and improved feedback.
- Desktop bridge (`window.billingApi`) now covers every CRUD action for offline use.

## 2021-07-25 - Multi-application billing suite released
- npm workspaces monorepo with the shared `@billing/domain` package (TypeScript 4.3, Zod 3.7, sample data and services).
- Express 4.17 REST API (clients/products/invoices endpoints, Zod validation, CORS, Morgan logs).
- React 17 + Vite 2 dashboard (metrics, listings, API fallback to embedded dataset).
- `billing` CLI (Commander 7, Chalk 4, Ora 5) to list clients, create invoices and update statuses.
- Electron 13 desktop shell reusing the web UI with IPC bridge for offline domain access.
