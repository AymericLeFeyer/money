# CLAUDE.md — Money

Synthèse de la compta d’AyLabs à partir du **grand livre exporté d’Indy** (seule source de vérité : pas de connexion banque ni PayPal ; PayPal est ressaisi dans Indy). Node 24 TypeScript (type stripping), `node:http`, `node:sqlite`, zod ; interface React 19 + Vite + Tailwind 4 + Vibe Design (même base que `~/Git/news`).

## Données
- **Jamais de vrai grand livre dans le dépôt (public)** : la base vit dans le volume `money-data`. Tests et captures : données inventées (`test/fixture.ts`).
- `shared/ledger.ts` : lecture du CSV (blocs par compte, « Totaux du poste », « Totaux du grand livre »), montants en centimes, classement (rôle d’un compte par préfixe, source d’une recette et tiers par libellé).
- `server/db.ts` `importLedger` : remplace les écritures de la période couverte (année entière si le fichier part des à-nouveaux du 1er janvier, sinon de la 1re à la dernière date). Id d’écriture = hash (compte, date, libellé, montants, rang parmi les jumelles) → réimport idempotent.
- `server/routes.ts` : un fichier dont les sommes ne collent pas aux totaux d’Indy est refusé (422) sans rien toucher.
- `server/summary.ts` : la synthèse d’une année + le contrôle (sommes en base contre « Totaux du poste » du dernier import). `recentAverage` (tuile « Par mois ») : recettes 706 hors à-nouveaux des 3 derniers mois civils complets ÷ 3, mois en cours exclu ; pour une autre année que l’année en cours, ses 3 derniers mois.

## QG
Routes `/api/agent/*` (jeton `MONEY_TOKEN`, 24 caractères au moins) : le moteur du QG (Mac) y envoie le dernier export déposé dans `~/Documents/Indy`, le Comptable lit `/api/agent/summary`. Onglet **Bilan** : l'Analyste écrit le bilan de l'année par `PUT /api/agent/bilan` (schéma `BILAN` de `server/routes.ts` : titre, résumé, jauge en euros, kpis, sections à puces avec ton), table `bilans` (une ligne par année, contenu jamais dans le dépôt), lu par `GET /api/bilan`. Seules ces routes passent Pangolin sans connexion.
- **Creator Studio** lit `GET /api/entries?from&to` **sans jeton**, par l'IP locale (`http://192.168.68.87:3310`, derrière le VPN, sans passer par Pangolin) : il garde les `kind: 'recette'` hors à-nouveaux, rangées par `source`. Ne retirer ni renommer aucun des champs d'une écriture (`id, date, label, counterparty, kind, source, debit, credit, opening`) ; test « Creator Studio » de `test/money.test.ts`. `MONEY_READ_TOKEN` (lecture seule sur les GET `/api/agent/*`, 403 sur l'import et toute écriture) reste disponible mais le studio ne s'en sert plus.
- **« À relier »** : dépense orpheline ou d'origine incomprise. Table `annotations` (id d'écriture → `to_link`, note), que l'import ne touche jamais : l'id stable raccroche la marque au réimport. `PUT /api/entries/:id/annotation` (et `/api/agent/...` avec le jeton complet), `GET /api/entries?relier=1`, `GET /api/agent/a-relier`, compteur `summary.aRelier` (écritures marquées de l'année) ; badge, filtre et bouton dans Écritures, compteur sur « Dépenses par poste ».

## Déploiement
Commit sur main puis `~/.claude/bin/ship ~/Git/money` (pipeline Release → stack Dockhand `money`, port 3310). Tests : `npm test`, `npm run typecheck`.
