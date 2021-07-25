# Suite de facturation Node.js

Plateforme Node.js multi-applications couvrant les besoins de facturation autour des entités **Client**, **Produit**, **Facture** et **Détail de facture**. L'objectif est de démontrer l'écosystème JavaScript/TypeScript au travers d'applications web, API REST, console et desktop.

## Panorama technologique
- **TypeScript 4.3.5** pour un typage strict du domaine partagé
- **Express 4.17** + **Zod 3.7** pour l'API REST et la validation
- **React 17.0.2** + **Vite 2.4** pour l'interface web moderne
- **Commander 7.2** + **Chalk 4** + **Ora 5** pour la CLI interactive
- **Electron 13.1** pour le client bureau multi-plateformes
- Monorepo **npm workspaces** avec références TypeScript (`tsc -b`) et partage du package `@billing/domain`

## Structure du dépôt
```
.
├── packages/
│   └── domain/            # Modèles, jeux de données, services et dépôt mémoire
├── apps/
│   ├── api/               # API Express (CRUD facture, clients, produits)
│   ├── web/               # Front-end React + Vite (tableau de bord, listing, rapports)
│   ├── cli/               # Outil en ligne de commande `billing`
│   └── desktop/           # Shell Electron s'appuyant sur l'interface web
└── README.md
```

## Prérequis
- Node.js >= 14.17 (LTS) et npm >= 7 pour le support des workspaces.
- (Optionnel) Yarn 1.22 si vous préférez `yarn workspaces`.

## Installation
```bash
cd nodejs
npm install
```

> 📝 Sur Windows, exécuter l'installation depuis un terminal où `npm` est disponible (PowerShell ou CMD avec Node.js installé).

## Scripts principaux
```bash
npm run build        # Compile toutes les cibles TypeScript (package + apps)
npm run api:dev      # Démarre l'API Express en mode développement (http://localhost:3001)
npm run web:dev      # Lance l'interface web React/Vite (http://localhost:3000)
npm run cli -- --help
npm run desktop:dev  # Lance Electron en utilisant l'UI Vite (nécessite web:dev)
```

### API REST (`apps/api`)
- Endpoints clés : `GET/POST /invoices`, `PATCH /invoices/:id/status`, `GET /clients/:id/invoices`
- Validation `zod` et erreurs structurées (400 avec détails)
- Logs HTTP via `morgan`, CORS activé pour l'UI Web

### Interface web (`apps/web`)
- Vite 2 + React 17 (JSX transform)
- Tableau de bord dynamique (chiffre d'affaires, factures en retard, clients actifs)
- Listes Clients/Produits/Factures basées sur le domaine partagé
- Tentative de chargement des données via l'API (`VITE_API_URL`, défaut `http://localhost:3001`) avec repli dataset embarqué

### CLI (`apps/cli`)
```bash
npm run cli -- clients              # Liste des clients
npm run cli -- invoices --status sent
npm run cli -- invoice:create --client cli-001 --product prd-003 --quantity 2
npm run cli -- invoice:status <id> --status paid --payment paid
```
- Sorties colorées (`chalk`), spinner (`ora`) et validations automatique (création facture)

### Desktop (`apps/desktop`)
- Electron 13 (Chromium 91 / Node 14.16)
- Charge l'UI web (Vite dev server ou build statique)
- Pont IPC (`window.billingApi`) exposant le domaine en mémoire pour des intégrations futures (ex. automatisation offline)

## Jeu de données embarqué
Le package `@billing/domain` fournit :
- Clients multilingues (FR/EN/AR) avec adresses et coordonnées
- Produits/services, taux de TVA nationaux (France/Tunisie/Royaume-Uni)
- Factures exemples avec lignes détaillées, statuts et montants
- Services utilitaires : calcul des totaux, génération de facture, mises à jour de statut

## Tests & extensions
- Ajouter des tests (`mocha`) sur `packages/domain` pour valider les calculs de TVA/discount
- Brancher une base persistante (PostgreSQL, MongoDB) en remplaçant `InMemoryDatabase`
- Intégrer l'API à un front tiers (Angular, Vue) en réutilisant le package de domaine

## Historique
Voir `history.fr.md`, `history.en.md` et `history.ar.md` pour une chronologie détaillée.
