// Les types échangés entre le serveur et l'interface. Montants en centimes.
import type { AccountKind, Check } from './ledger.ts';

export interface Entry {
  id: string; account: string; accountLabel: string; kind: AccountKind; date: string; label: string;
  debit: number; credit: number; counterparty: string; source: string | null; opening: boolean;
}

/** Annotation d'Aymeric sur une écriture, gardée d'un import à l'autre (id d'écriture stable). */
export interface Annotation { toLink: boolean; note: string; at: string }
/** Une écriture vue par l'interface : avec son annotation. */
export type AnnotatedEntry = Entry & { annotation: Annotation | null };

export interface ImportResult {
  id: string; at: string; fileName: string; from: string; to: string; replaced: { from: string; to: string };
  entries: number; added: number; removed: number; unchanged: boolean; partial: boolean; checks: Check[];
  by: 'interface' | 'qg';
}

export interface Line { key: string; label: string; amount: number; count: number; color?: string; date?: string; detail?: Line[] }

export interface Month {
  month: string; // AAAA-MM
  recettes: number; autresProduits: number; charges: number; urssaf: number; prelevements: number;
  /** entrées et sorties d'argent sur la banque pro (hors à-nouveaux) */
  bankIn: number; bankOut: number;
  /** solde de la banque à la fin du mois */
  bank: number;
  /** recettes par source (id → centimes) */
  sources: Record<string, number>;
}

export interface Summary {
  year: string; years: string[]; from: string | null; to: string | null;
  lastImport: ImportResult | null;
  totals: {
    recettes: number; autresProduits: number; charges: number; urssaf: number; prelevements: number;
    /** résultat = recettes + autres produits − charges − URSSAF */
    resultat: number;
    bank: number; bankOpening: number;
    /** compte de l'exploitant (108000) : ce qu'Aymeric a apporté de sa poche (débit) moins ce qu'il a repris */
    exploitant: number;
    /** part des cotisations URSSAF sur les recettes (en %) */
    urssafRate: number;
  };
  sources: Line[];
  charges: Line[];
  urssaf: Line[];
  prelevements: Line[];
  autresProduits: Line[];
  months: Month[];
  /** argent gagné par mois en moyenne : recettes des 3 derniers mois civils complets (mois en cours exclu) ÷ 3, mois AAAA-MM */
  recentAverage: { from: string; to: string; months: number; total: number; monthly: number };
  /** écritures de l'année (hors à-nouveaux) marquées « à relier » : nombre et montant */
  aRelier: { count: number; amount: number };
  /** comptes du grand livre : sommes en base comparées aux « Totaux du poste » du dernier import */
  checks: Check[];
}

/** Le bilan de l'année écrit par l'Analyste du QG (PUT /api/agent/bilan). Montants de la jauge en euros. */
export interface Bilan {
  year: string; title: string; summary: string; author: string; at: string;
  gauge?: { label: string; current: number; target: number; hint: string };
  kpis: { label: string; value: string; hint: string }[];
  sections: { title: string; tone: 'info' | 'good' | 'warn' | 'bad'; text: string; items: string[] }[];
}
