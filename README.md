<div align="center">

<img src="web/public/icon.svg" alt="" width="72" />

# Money

**La compta d’AyLabs en un coup d’œil, tirée du grand livre d’Indy.**<br/>
Chaque semaine, on dépose l’export « Grand livre » d’Indy (CSV) : Money en tire les recettes par source, les dépenses par poste, l’URSSAF, les prélèvements perso, le solde de la banque pro et l’évolution mois par mois. Indy reste la seule source de vérité.

[![Image Docker](https://github.com/aymericlefeyer/money/actions/workflows/release.yml/badge.svg?branch=main)](https://github.com/aymericlefeyer/money/actions/workflows/release.yml)
![Node ≥ 24](https://img.shields.io/badge/node-%E2%89%A5%2024-417e38?logo=nodedotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-2b4593?logo=typescript&logoColor=white)
[![Vibe Design](https://img.shields.io/badge/Vibe%20Design-1.9.0-0ea5e9)](https://github.com/AymericLeFeyer/vibe-design)

<br/>

<img src=".github/assets/accueil.jpg" alt="La synthèse de l’année : tuiles, mois par mois, recettes par source et dépenses par poste (données inventées)" width="900" />

</div>

## Ce que fait Money

- **Import tel quel** du CSV « Grand livre » d’Indy (`;`, montants à virgule, un bloc par compte, lignes « Totaux du poste »).
- **Contrôle au centime** : un fichier dont les sommes ne retombent pas sur les « Totaux du poste » et « Totaux du grand livre » d’Indy est refusé ; après import, chaque compte est recomparé aux totaux d’Indy.
- **Réimport sans doublon** : chaque semaine on renvoie l’export de l’année ; les écritures de l’année sont remplacées par celles du fichier (une correction ou une suppression faite dans Indy se retrouve ici), et un même fichier renvoyé ne change rien.
- **Synthèse** : recettes par source (Google AdSense, Amazon Associates, Domadoo, PayPal, autres affiliations, clients), dépenses par poste (compte 6…), cotisations URSSAF (646), prélèvements perso (108100), produits reçus (710), ce qui passe hors banque pro (108000), solde de la banque (512…), mois par mois.
- **Écritures** : toutes les lignes, filtrées par compte ou par libellé.

Les données ne vivent que dans la base SQLite du volume `money-data` : **aucun grand livre dans ce dépôt** (les tests utilisent un grand livre inventé).

## API

| Route | Rôle |
|---|---|
| `GET /api/summary?year=` | la synthèse d’une année |
| `GET /api/entries?year=&account=&q=&relier=1` | les écritures, avec leur annotation (`relier=1` : seulement celles « à relier ») |
| `PUT /api/entries/:id/annotation {toLink, note}` | marquer ou démarquer une écriture « à relier », avec une note |
| `GET /api/imports` · `POST /api/import {fileName, content}` | historique, import depuis l’interface |
| `POST /api/agent/import` · `GET /api/agent/summary` · `GET /api/agent/entries` | les mêmes pour le QG, jeton `Authorization: Bearer $MONEY_TOKEN` |
| `GET /api/agent/a-relier?year=` · `PUT /api/agent/entries/:id/annotation` | les écritures « à relier » et leur note ; marquer depuis le QG |

`MONEY_READ_TOKEN` (24 caractères au moins) : jeton de **lecture seule** pour Creator Studio, accepté sur les `GET /api/agent/*`, refusé (403) sur l’import et toute écriture ; il doit différer de `MONEY_TOKEN` (égal, il vaudrait le jeton complet). Creator Studio, lui, n’en a pas besoin : il lit `GET /api/entries?from&to` sans jeton, par l’IP locale de Money (derrière le VPN).

## Lancer

```bash
npm ci
npm run build && npm start   # http://localhost:3310
npm test && npm run typecheck
```

Déploiement : image GHCR construite par `.github/workflows/release.yml`, stack Dockhand `money` (port 3310), publiée par Pangolin sur `money.lefeyer.fr`.
