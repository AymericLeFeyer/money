# CLAUDE.md — Money

Synthèse de la compta d’AyLabs à partir du **grand livre exporté d’Indy** (seule source de vérité : pas de connexion banque ni PayPal ; PayPal est ressaisi dans Indy). Node 24 TypeScript (type stripping), `node:http`, `node:sqlite`, zod ; interface React 19 + Vite + Tailwind 4 + Vibe Design (même base que `~/Git/news`).

## Données
- **Jamais de vrai grand livre dans le dépôt (public)** : la base vit dans le volume `money-data`. Tests et captures : données inventées (`test/fixture.ts`).
- `shared/ledger.ts` : lecture du CSV (blocs par compte, « Totaux du poste », « Totaux du grand livre »), montants en centimes, classement (rôle d’un compte par préfixe, source d’une recette et tiers par libellé).
- `server/db.ts` `importLedger` : remplace les écritures de la période couverte (année entière si le fichier part des à-nouveaux du 1er janvier, sinon de la 1re à la dernière date). Id d’écriture = hash (compte, date, libellé, montants, rang parmi les jumelles) → réimport idempotent.
- `server/routes.ts` : un fichier dont les sommes ne collent pas aux totaux d’Indy est refusé (422) sans rien toucher.
- `server/summary.ts` : la synthèse d’une année + le contrôle (sommes en base contre « Totaux du poste » du dernier import).

## QG
Routes `/api/agent/*` (jeton `MONEY_TOKEN`, 24 caractères au moins) : le moteur du QG (Mac) y envoie le dernier export déposé dans `~/Documents/Indy`, le Comptable lit `/api/agent/summary`. Onglet **Bilan** : l'Analyste écrit le bilan de l'année par `PUT /api/agent/bilan` (schéma `BILAN` de `server/routes.ts` : titre, résumé, jauge en euros, kpis, sections à puces avec ton), table `bilans` (une ligne par année, contenu jamais dans le dépôt), lu par `GET /api/bilan`. Seules ces routes passent Pangolin sans connexion.

## Déploiement
Commit sur main puis `~/.claude/bin/ship ~/Git/money` (pipeline Release → stack Dockhand `money`, port 3310). Tests : `npm test`, `npm run typecheck`.
