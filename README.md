# Suite de facturation Node.js

Plateforme Node.js multi-applications sur Node.js 22 couvrant les besoins de facturation autour des entités **Client**, **Produit**, **Facture** et **Détail de facture**. La suite illustre l'écosystème JavaScript/TypeScript moderne via une API REST Express, une interface web React, une CLI experte et un client desktop Electron, désormais enrichis d'analyses temps réel.

## Panorama technologique
- **Node.js 22** & **TypeScript 5.4** (cible ES2022/ES2023, build incrémental `tsc -b`, workspaces npm).
- Package partagé **@billing/domain** : validations Zod 3.22, générateur d'identifiants (crypto.randomUUID), service analytique (`buildAnalyticsSummary`) et calculs métiers réutilisables.
- **Express 4.19** + **Zod** pour un CRUD complet (clients, produits, factures, lignes) et un endpoint /analytics/summary produisant des totaux multi-devises, top clients et échéances.
- **React 18** + **Vite 5** pour l'interface web (tableau de bord enrichi : croissance YTD, top clients, timeline mensuelle, intégration automatique API/Desktop/dataset).
- **Commander 11**, **Chalk 4**, **Ora 5** pour la CLI `billing`, incluant la nouvelle commande 
eports résumant CA, encours et tendances.
- **Electron 30** (Chromium 122 / Node 22) chargeant la webapp et exposant window.billingApi (CRUD + analytics) pour un usage offline.

## Structure du dépôt
```
.
├── packages/
│   └── domain/      # Modèles, validations Zod, dépôt mémoire et services métiers/analytics
└── apps/
    ├── api/         # API Express (CRUD complet + reporting)
    ├── web/         # Front-end React/Vite (dashboard analytics + formulaires CRUD)
    ├── cli/         # Outil en ligne de commande `billing`
    └── desktop/     # Shell Electron et pont IPC vers le domaine partagé
```

## Prérequis
- Node.js **>= 22.0.0** et npm **>= 10** (workspaces activés par défaut).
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
npm run cli -- --help # Aide de la CLI (CRUD + reports)
npm run desktop:dev   # Lance Electron (nécessite web:dev ou un build)
```

## API REST (`apps/api`)
- Endpoints CRUD :
  - `GET/POST/PATCH/DELETE /clients`, `/products`, `/invoices`
  - `POST/PATCH/DELETE /invoices/:id/lines/:lineId` pour la gestion fine des détails
  - `GET /tax-rates` pour alimenter les formulaires
  - `GET /analytics/summary[?asOf=YYYY-MM-DD]` pour récupérer CA, encours, top clients et revenus mensuels.
- Validation stricte via Zod 3.22, réponses structurées (422 pour validation, 404/409 pour règles métier, 422 sur date invalide).
- CORS activé, logs HTTP (`morgan`) et endpoint santé (`/health`).

## Interface web (`apps/web`)
- React 18 + Vite 5 (`createRoot`, StrictMode, HMR).
- Tableau de bord remanié : croissance YTD, encours par devise, top clients, échéances à surveiller, timeline mensuelle.
- Formulaires CRUD complets pour clients, produits, factures et lignes, avec bascule auto API ↔ Desktop ↔ dataset embarqué (window.billingApi).
- Styles modernisés (CSS natif) et mise en avant des nouvelles données analytiques.

## CLI (`apps/cli`)
Commandes illustratives (préfixer par 
pm run cli -- si lancé via npm) :
```bash
billing clients --with-invoices
billing product:update prd-001 --price 990 --inactive
billing invoice:line:add inv-2024-001 --product prd-002 --quantity 1 --price 450
billing reports --as-of 2024-05-15
```
- Couverture intégrale : création/mise à jour/suppression de clients, produits, factures et lignes ; statut & paiement ; reporting (`reports`).
- Sorties colorées (Chalk), spinners Ora, messages d'erreur lisibles.

## Desktop (`apps/desktop`)
- Electron 30 charge la webapp Vite (dev ou build) et expose un pont IPC complet :
  - `domain:clients|products|invoices:*`, domain:tax:list
  - `domain:analytics:summary` pour refléter le tableau de bord offline.
- `preload.ts` publie `window.billingApi`, détecté automatiquement par l'UI web.

## Package de domaine (`packages/domain`)
- `InMemoryDatabase` : CRUD complet, règles d'unicité, calculs (`buildInvoiceDetail`).
- Nouveau service `buildAnalyticsSummary` : totaux multi-devises, croissance annuelle, échéancier, top clients, timeline mensuelle.
- Données de démonstration 2023-2024 (FR/EN/AR) prêtes pour tests et présentations.

## Historique
Consultez `history.fr.md`, `history.en.md` et `history.ar.md` pour le journal détaillé des évolutions.
