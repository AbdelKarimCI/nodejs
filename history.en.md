# Repository timeline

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
