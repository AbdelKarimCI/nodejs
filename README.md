# Suite de facturation Node.js

Plateforme Node.js multi-applications bâtie sur Node.js 23 couvrant les besoins de facturation autour des entités **Client**, **Produit**, **Facture** et **Détail de facture**. L'ensemble démontre l'écosystème JavaScript/TypeScript moderne via une API REST Express, une interface web React, une CLI experte et un client desktop Electron, désormais complétés par un audit unifié et un flux d'événements temps réel.

## Panorama technologique
- **Node.js 23** & **TypeScript 5.6** (cible ES2023+, builds incrémentaux `tsc -b`, workspaces npm).
- Package partagé **@billing/domain** : validations Zod 3.22, dépôt en mémoire, analytics (`buildAnalyticsSummary`) et **journal d'audit avec bus d'événements** (subscribe, replay, filtrage).
- **Express 4.19** + **Zod** pour un CRUD complet et de nouvelles routes : `/clients|products|invoices/search`, `/audit`, `/events/stream` (SSE) en plus de `/analytics/summary`, `/tax-rates`.
- **React 18** + **Vite 5** : tableau de bord enrichi, nouveaux onglets **Audit** et **Temps réel** avec recherche, SSE et fallback desktop.
- **Commander 11**, **Chalk 4**, **Ora 5** pour la CLI `billing`, incluant les nouvelles commandes `audit` (journal filtré) et `watch` (abonnement temps réel).
- **Electron 32** (Chromium 124 / Node 23) charge la webapp et expose `window.billingApi` (CRUD, recherche, analytics, audit, évènements) pour un usage offline.

## Structure du dépôt
```
.
├── packages/
│   └── domain/      # Modèles, validations Zod, dépôt mémoire, audit & analytics
└── apps/
    ├── api/         # API Express (CRUD + analytics + audit + SSE)
    ├── web/         # Front-end React/Vite (dashboard, CRUD, audit & temps réel)
    ├── cli/         # Outil en ligne de commande `billing`
    └── desktop/     # Shell Electron et pont IPC vers le domaine partagé
```

## Prérequis
- Node.js **>= 23.0.0** et npm **>= 10** (workspaces activés par défaut).
- (Optionnel) pnpm 8 ou Yarn 1.22 si vous préférez un autre gestionnaire.

## Installation
```bash
cd nodejs
npm install
```

## Scripts principaux
```bash
npm run build         # Compile tous les paquets et applications
npm run api:dev       # API Express sur http://localhost:3001
npm run web:dev       # UI React/Vite sur http://localhost:3000
npm run cli -- --help # Aide de la CLI (CRUD, audit, événements)
npm run desktop:dev   # Lance Electron (nécessite web:dev ou un build)
```

## API REST (`apps/api`)
- Endpoints CRUD complets :
  - `GET/POST/PATCH/DELETE /clients`, `/products`, `/invoices`
  - `POST/PATCH/DELETE /invoices/:id/lines/:lineId`
  - `GET /clients|products|invoices/search?q=...&limit=...`
  - `GET /tax-rates`
  - `GET /analytics/summary[?asOf=YYYY-MM-DD]`
- Journalisation & temps réel :
  - `GET /audit[?entity&action&scopeId&since&limit]`
  - `GET /events/stream` (Server-Sent Events) avec filtres `entity`, `action`, `scopeId`, `replay`
- Validation stricte via Zod 3.22, réponses structurées (422, 404, 409). CORS activé, logs HTTP (`morgan`), endpoint santé (`/health`).

## Interface web (`apps/web`)
- React 18 + Vite 5 (`createRoot`, StrictMode, HMR).
- Tableau de bord : croissance YTD, encours par devise, top clients, échéances, timeline mensuelle.
- CRUD complet clients/produits/factures/détails avec bascule automatique **API ↔ Desktop ↔ dataset embarqué** (`window.billingApi`).
- Nouveaux onglets :
  - **Audit** : filtres entité/action/scope/date, affichage structuré du journal.
  - **Événements temps réel** : abonnement SSE ou IPC avec replay, statut de connexion et liste des changements.

## CLI (`apps/cli`)
Commandes illustratives (préfixer par `npm run cli -- …` si lancé via npm) :
```bash
billing clients --with-invoices
billing audit --entity invoice --limit 10
billing watch --entity invoice --replay 5 --duration 120
billing product:update prd-001 --price 990 --inactive
billing invoice:line:add inv-2024-001 --product prd-002 --quantity 1 --price 450
billing reports --as-of 2024-11-19
```
- Couverture complète : CRUD clients/produits/factures/lignes, statut & paiement, reporting (`reports`), nouveaux **`audit`** (filtres limit/étiquette/scope) et **`watch`** (flux temps réel, filtres, timeout, Ctrl+C).
- Sorties colorées (Chalk), spinners Ora, gestion d'erreur lisible.

## Desktop (`apps/desktop`)
- Electron 32 charge la webapp Vite (dev ou build) et expose un pont IPC :
  - `domain:clients|products|invoices:*`, `domain:tax:list`
  - `domain:analytics:summary`, `domain:audit:list`
  - `domain:clients|products|invoice:search`
  - `domain:events:subscribe` / `domain:events:unsubscribe` (replay, filtres)
- `preload.ts` publie `window.billingApi` (CRUD + recherche + analytics + audit + événements) consommé automatiquement par l'UI web.

## Package de domaine (`packages/domain`)
- `InMemoryDatabase` : CRUD complet, règles d'unicité, calculs (`buildInvoiceDetail`), recherche plein-texte, analytics (`buildAnalyticsSummary`).
- **Audit & temps réel** : journal circulaire (500 entrées), `listAuditLog`, `subscribe` (filtres, replay, AbortSignal), propagation dans API/CLI/Web/Desktop.
- Données de démonstration 2023‑2024 (FR/EN/AR) prêtes pour tests et présentations.

## Historique
Consultez `history.fr.md`, `history.en.md` et `history.ar.md` pour le journal détaillé des évolutions.
