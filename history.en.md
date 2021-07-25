# Repository timeline

## 2021-07-25 - Multi-application billing suite released
- npm workspaces monorepo with the shared `@billing/domain` package (TypeScript 4.3, Zod 3.7, sample data and services).
- Express 4.17 REST API (clients/products/invoices endpoints, Zod validation, CORS, Morgan logs).
- React 17 + Vite 2 dashboard (metrics, listings, API fallback to embedded dataset).
- `billing` CLI (Commander 7, Chalk 4, Ora 5) to list clients, create invoices and update statuses.
- Electron 13 desktop shell reusing the web UI with IPC bridge for offline domain access.
