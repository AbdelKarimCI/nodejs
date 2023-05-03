# Suite de facturation Node.js

Plateforme Node.js multi-applications couvrant tous les besoins de facturation autour des entités **Client**, **Produit**, **Facture** et **Détail de facture**. La suite démontre l’écosystème JavaScript/TypeScript moderne via une API REST, une interface web réactive, une CLI experte et un client desktop Electron.

## Panorama technologique (mise à jour 2024)
- **Node.js 20** & **TypeScript 5.0** (cible ES2021, build incrémental `tsc -b`).
- **Express 4.18** + **Zod 3.21** pour un CRUD complet validé côté serveur (clients, produits, factures, lignes).
- **React 18** + **Vite 4** pour l’interface web (rendu concurrent, formulaires CRUD, auto-détection Desktop/API).
- **Commander 10**, **Chalk 4**, **Ora 5** pour une CLI scriptable couvrant toutes les opérations.
- **Electron 24** (Chromium 112 / Node 18) servant l’UI web et exposant un pont IPC riche (`window.billingApi`) pour un usage offline.
- Monorepo **npm workspaces** partageant le package `@billing/domain` (dépôt mémoire, schémas Zod, calculs métiers).

## Structure du dépôt
```
.
├── packages/
│   └── domain/      # Modèles, validations Zod, dépôt mémoire complet, jeux de données
└── apps/
    ├── api/         # API Express (CRUD complet + gestion des lignes de facture)
    ├── web/         # Front-end React/Vite (tableau de bord + formulaires CRUD)
    ├── cli/         # Outil en ligne de commande `billing`
    └── desktop/     # Shell Electron et pont IPC vers le domaine partagé
```

## Prérequis
- Node.js **>= 20.0.0** et npm **>= 9** (support natif workspaces).
- (Optionnel) Yarn 1.22 ou pnpm 8 si vous préférez un autre gestionnaire.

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
npm run cli -- --help # Aide de la CLI (toutes les commandes CRUD)
npm run desktop:dev   # Lance Electron (nécessite web:dev ou un build)
```

## API REST (`apps/api`)
- Endpoints CRUD complets :
  - `GET/POST/PATCH/DELETE /clients`, `/products`, `/invoices`
  - `POST/PATCH/DELETE /invoices/:id/lines/:lineId` pour les détails de facture
  - `GET /tax-rates` (alimentation formulaires)
- Validation via Zod 3.21, réponses structurées (422 pour validation, 404/409 pour règles métier).
- CORS activé, logs HTTP (`morgan`) et endpoint santé (`/health`).

## Interface web (`apps/web`)
- React 18 + Vite 4 (`createRoot`, StrictMode, hot reload).
- Tableau de bord (CA, factures ouvertes, suivi clients) et formulaires CRUD pour clients, produits, factures et lignes.
- Chargement automatique depuis l’API (`VITE_API_URL`, défaut `http://localhost:3001`) ou fallback dataset/bridge Electron (`window.billingApi`).
- UI modernisée (boutons, panneaux, formulaires responsives) sans dépendances externes supplémentaires.

## CLI (`apps/cli`)
Commandes illustratives (préfixer par `npm run cli --` si lancé via npm) :
```bash
billing clients --with-invoices
billing client:add --code CL-NEW --company "NewCo" --contact "Jane Doe" \
  --email jane@example.com --street "12 rue" --postal 75000 --city Paris --country France
billing product:update prd-001 --price 990 --inactive
billing invoice:create --client cli-001 --product prd-003 --quantity 2 --notes "Licence annuelle"
billing invoice:line:add inv-2024-001 --product prd-002 --quantity 1 --price 450
```
- Couverture intégrale : création/mise à jour/suppression de clients, produits, factures et lignes ; changement de statut/paiement.
- Sorties colorées (Chalk), spinners Ora, messages d’erreur lisibles.

## Desktop (`apps/desktop`)
- Electron 24 (Chromium 112). Charge la webapp Vite (dev ou build) et expose un pont IPC :
  - `domain:clients|products|invoices:*` pour toutes les opérations CRUD.
  - `domain:tax:list` pour les sélecteurs de TVA.
- `preload.ts` publie `window.billingApi`, automatiquement détecté par l’UI web.

## Package de domaine (`packages/domain`)
- `InMemoryDatabase` enrichi : CRUD clients/produits/factures/lignes, validations Zod, règles d’unicité, garde-fous lors des suppressions.
- Fonctions métier (`buildInvoiceDetail`, `computeLineAmounts`, agrégations client).
- Jeu de données multilingue (FR/EN/AR) prêt à l’emploi pour démos/tests.

## Historique
Consultez `history.fr.md`, `history.en.md` et `history.ar.md` pour le journal détaillé des évolutions.
