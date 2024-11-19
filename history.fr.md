# Historique du dépôt

## 2024-11-19 - Node.js 23, audit unifié et flux temps réel
- Migration vers Node.js 23, TypeScript 5.6, Vite 5.4 et Electron 32 (alignement API/Web/Desktop).
- Domaine `@billing/domain` : journal d'audit (500 entrées), API `listAuditLog`, `subscribe` (AbortSignal, replay), recherches plein-texte sur clients/produits/factures.
- API REST : nouveaux endpoints `/clients|products|invoices/search`, `/audit`, `/invoices/:id/audit`, `/events/stream` (SSE JSON + filtres entity/action/scopeId/replay).
- Interface web : onglets **Audit** et **Événements** (filtres, statut de connexion, liste en direct) + intégration desktop fallback.
- CLI : commandes `billing audit` et `billing watch` (filtrage, durée, affichage formaté), réutilisation du bus d'événements.
- Desktop : ajout `domain:*:search`, `domain:audit:list`, `domain:events:subscribe` pour offrir les mêmes capacités offline.

## 2024-05-21 - Migration Node.js 22 et analytics temps réel
- Mise à niveau vers Node.js 22, TypeScript 5.4, Vite 5, Express 4.19 et Electron 30.
- Domaine `@billing/domain` : adoption de crypto.randomUUID, service `buildAnalyticsSummary`, dataset 2023-2024 et validations Zod 3.22.
- API REST : endpoint /analytics/summary, meilleur mapping d'erreurs (422 sur date invalide) et parité CRUD.
- Interface web : tableau de bord enrichi (croissance YTD, encours multi-devise, top clients, échéances, timeline) et styles modernisés.
- CLI : nouvelle commande 
eports pour générer les indicateurs CA/encours/tendances.
- Desktop : pont IPC domain:analytics:summary et passage à Electron 30.

## 2024-05-03 - Mise à niveau Node.js 20 et couverture CRUD complète
- Migration vers Node.js 20, TypeScript 5.0, React 18/Vite 4, Express 4.18 et Electron 24.
- Domaine `@billing/domain` enrichi : CRUD clients/produits/factures/détails, validations Zod 3.21, règles d'unicité.
- API REST : nouveaux endpoints `POST/PATCH/DELETE` pour clients & produits, gestion des lignes (`/invoices/:id/lines`), réponses 422/404/409 selon les erreurs.
- Interface web : formulaires de création/édition/suppression, panneau de détail facture, bascule automatique API ↔ desktop.
- CLI : commandes `client:add|update|remove`, `product:add|update|remove`, `invoice:update|delete`, `invoice:line:add|update|remove`, messages colorés.
- Desktop : pont IPC complet (`domain:*`) exposant toutes les opérations CRUD aux applications embarquées.

## 2021-07-25 - Publication de la suite multi-applications
- Monorepo npm workspaces avec package `@billing/domain` (TypeScript 4.3, Zod 3.7, données Client/Produit/Facture).
- API Express 4.17 (routes `/clients`, `/products`, `/invoices`, validation Zod, CORS, logs HTTP Morgan).
- Interface web React 17 + Vite 2 (tableau de bord, listes dynamiques, fallback dataset embarqué).
- CLI `billing` (Commander 7, Chalk 4, Ora 5) pour gérer clients, factures et statuts.
- Application desktop Electron 13 chargée sur l'UI web + canal IPC pour exposer le domaine offline.
