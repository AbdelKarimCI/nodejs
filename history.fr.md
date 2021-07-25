# Historique du dépôt

## 2021-07-25 - Publication de la suite multi-applications
- Monorepo npm workspaces avec package `@billing/domain` (TypeScript 4.3, Zod 3.7, données Client/Produit/Facture).
- API Express 4.17 (routes `/clients`, `/products`, `/invoices`, validation Zod, CORS, logs HTTP Morgan).
- Interface web React 17 + Vite 2 (tableau de bord, listes dynamiques, fallback dataset embarqué).
- CLI `billing` (Commander 7, Chalk 4, Ora 5) pour gérer clients, factures et statuts.
- Application desktop Electron 13 chargée sur l'UI web + canal IPC pour exposer le domaine offline.
