// Le grand livre exporté d'Indy : lecture du CSV et classement des écritures. Pur (ni base ni réseau) : testé seul.
//
// Format (export « Grand livre » d'Indy) : séparateur `;`, montants à virgule, un bloc par compte :
//   512001;Banque 1;Debit;Credit;Solde              ← en-tête du compte
//   06/01/2026;Libellé;0,00;193,00;354,01           ← écritures (date, libellé, débit, crédit, solde cumulé)
//   Totaux du poste sur la periode;;10612,15;9938,15;674,00
//   ;;;;                                            ← séparateur entre deux blocs
//   Totaux du grand livre sur la periode;;22865,78;22865,78;0,00   ← à la toute fin
// Tous les montants sont gardés en centimes (entiers) : aucune erreur d'arrondi dans les sommes.

export interface ParsedEntry {
  account: string; date: string; label: string; debit: number; credit: number;
  /** rang de l'écriture parmi ses jumelles exactes (même compte, date, libellé, montants) : 0, 1, 2… */
  dup: number;
}
export interface AccountTotals { account: string; label: string; debit: number; credit: number; lines: number }
export interface ParsedLedger {
  entries: ParsedEntry[];
  /** les totaux « Totaux du poste » écrits par Indy, compte par compte */
  accounts: AccountTotals[];
  /** « Totaux du grand livre » écrits par Indy */
  total: { debit: number; credit: number } | null;
  /** première et dernière date des écritures (AAAA-MM-JJ) */
  from: string; to: string;
}
export interface Check { account: string; label: string; indy: { debit: number; credit: number }; computed: { debit: number; credit: number }; ok: boolean }

export class LedgerError extends Error {}

/** « 1 234,56 », « -547,01 », « 1.234,56 » → centimes. */
export function cents(raw: string): number {
  let s = raw.replace(/[\s  €]/g, '');
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  if (!/^-?\d+(\.\d+)?$/.test(s)) throw new LedgerError(`Montant illisible : « ${raw} »`);
  return Math.round(Number(s) * 100);
}

const HEADER = /^(\d{3,10});(.*);D[ée]bit;Cr[ée]dit;Solde\s*$/i;
const DATE = /^(\d{2})\/(\d{2})\/(\d{4})$/;

/** Lit le CSV du grand livre. Lève une LedgerError lisible (avec le numéro de ligne) si le fichier n'en est pas un. */
export function parseLedger(text: string): ParsedLedger {
  const lines = text.replace(/^﻿/, '').split(/\r?\n/);
  const entries: ParsedEntry[] = [];
  const accounts: AccountTotals[] = [];
  const seen = new Map<string, number>();
  let cur: { account: string; label: string; lines: number } | null = null;
  let total: ParsedLedger['total'] = null;
  let from = '', to = '';
  lines.forEach((line, i) => {
    const where = `ligne ${i + 1}`;
    if (!line.replace(/;/g, '').trim()) return; // ligne vide ou « ;;;; »
    const h = HEADER.exec(line);
    if (h) {
      if (cur) throw new LedgerError(`${where} : le compte ${cur.account} n’a pas de ligne « Totaux du poste »`);
      cur = { account: h[1]!, label: h[2]!.trim(), lines: 0 };
      return;
    }
    const f = line.split(';');
    if (/^Totaux du poste/i.test(f[0]!)) {
      if (!cur) throw new LedgerError(`${where} : « Totaux du poste » sans compte au-dessus`);
      accounts.push({ account: cur.account, label: cur.label, debit: cents(f.at(-3)!), credit: cents(f.at(-2)!), lines: cur.lines });
      cur = null;
      return;
    }
    if (/^Totaux du grand livre/i.test(f[0]!)) { total = { debit: cents(f.at(-3)!), credit: cents(f.at(-2)!) }; return; }
    const d = DATE.exec(f[0]!.trim());
    if (!d || f.length < 5) throw new LedgerError(`${where} : ligne inattendue pour un grand livre d’Indy (« ${line.slice(0, 60)} »)`);
    if (!cur) throw new LedgerError(`${where} : écriture hors d’un compte`);
    const date = `${d[3]}-${d[2]}-${d[1]}`;
    // le libellé peut contenir des « ; » : les trois derniers champs sont toujours débit, crédit, solde
    const label = f.slice(1, -3).join(';').replace(/\s+/g, ' ').trim();
    const debit = cents(f.at(-3)!), credit = cents(f.at(-2)!);
    const key = [cur.account, date, label, debit, credit].join('|');
    const dup = seen.get(key) ?? 0;
    seen.set(key, dup + 1);
    entries.push({ account: cur.account, date, label, debit, credit, dup });
    cur.lines++;
    if (!from || date < from) from = date;
    if (!to || date > to) to = date;
  });
  if (cur) throw new LedgerError(`Fichier coupé : le compte ${(cur as { account: string }).account} n’a pas de ligne « Totaux du poste »`);
  if (!accounts.length) throw new LedgerError('Ce fichier n’est pas un grand livre d’Indy (aucun compte trouvé). Exporte « Grand livre » au format CSV.');
  if (!entries.length) throw new LedgerError('Grand livre vide : aucune écriture.');
  return { entries, accounts, total, from, to };
}

/** Compare les sommes recalculées aux « Totaux du poste » d'Indy : un écart = fichier abîmé ou mal lu. */
export function checkLedger(p: ParsedLedger): Check[] {
  return p.accounts.map((a) => {
    const mine = p.entries.filter((e) => e.account === a.account);
    const computed = { debit: mine.reduce((s, e) => s + e.debit, 0), credit: mine.reduce((s, e) => s + e.credit, 0) };
    return { account: a.account, label: a.label, indy: { debit: a.debit, credit: a.credit }, computed, ok: computed.debit === a.debit && computed.credit === a.credit };
  });
}

// ── classement ──

export type AccountKind = 'banque' | 'prelevements' | 'exploitant' | 'urssaf' | 'charge' | 'recette' | 'autre_produit' | 'autre';
/** Le rôle d'un compte, d'après le plan comptable (préfixe du numéro). */
export function accountKind(code: string): AccountKind {
  if (/^51/.test(code) || /^53/.test(code)) return 'banque';
  if (code.startsWith('1081')) return 'prelevements';
  if (code.startsWith('108')) return 'exploitant';
  if (code.startsWith('646')) return 'urssaf';
  if (code.startsWith('6')) return 'charge';
  if (code.startsWith('706')) return 'recette';
  if (code.startsWith('7')) return 'autre_produit';
  return 'autre';
}

/** Écriture d'à-nouveaux (ouverture de l'exercice) : solde de départ, pas un mouvement de l'année. */
export const isOpening = (label: string) => /a-nouveaux|à-nouveaux|a nouveaux|report à nouveau/i.test(label);

export interface SourceDef { id: string; label: string; color: string; test: RegExp }
/** Les sources de recettes, reconnues au libellé (dans l'ordre : la première qui colle gagne). */
export const SOURCES: SourceDef[] = [
  { id: 'adsense', label: 'Google AdSense (YouTube)', color: '#ef476f', test: /google ireland|^GG\d/i },
  { id: 'amazon', label: 'Amazon Associates', color: '#f4a261', test: /amazon/i },
  { id: 'domadoo', label: 'Domadoo', color: '#2ec4b6', test: /domadoo/i },
  { id: 'paypal', label: 'PayPal', color: '#4c6ef5', test: /paypal/i },
  { id: 'affiliations', label: 'Autres affiliations', color: '#06d6a0', test: /tune,? inc|impact\.com|awin|effiliation|kwanko/i },
];
export const CLIENTS: SourceDef = { id: 'clients', label: 'Clients et partenaires', color: '#9b5de5', test: /.^/ };
export const ALL_SOURCES = [...SOURCES, CLIENTS];

const titleCase = (s: string) => s.toLowerCase().replace(/(^|[\s'-])(\p{L})/gu, (_, a: string, b: string) => a + b.toUpperCase());

/** Le tiers d'une écriture (client, fournisseur) : ce qui suit le dernier « - » d'un libellé de banque, nettoyé. */
export function counterparty(label: string): string {
  const known: [RegExp, string][] = [
    [/google ireland|^GG\d/i, 'Google AdSense'], [/google.*ads|ads\d{6,}/i, 'Google Ads'], [/amazon/i, 'Amazon'],
    [/paypal/i, 'PayPal'], [/urssaf/i, 'URSSAF'], [/indy/i, 'Indy'], [/discord/i, 'Discord'], [/domadoo/i, 'Domadoo'],
    [/tune,? inc|proton/i, 'Proton (Tune)'], [/virement vers|salaire/i, 'Aymeric (perso)'],
  ];
  for (const [re, name] of known) if (re.test(label)) return name;
  const after = label.includes(' - ') ? label.slice(label.lastIndexOf(' - ') + 3) : label;
  return titleCase(after.replace(/\s+/g, ' ').trim()) || label;
}

/** La source d'une recette (compte 706…). */
export function sourceOf(label: string): SourceDef {
  return SOURCES.find((s) => s.test.test(label)) ?? CLIENTS;
}

const MONTH_CODES: Record<string, string> = { JANV: 'janv.', JAN: 'janv.', FEV: 'févr.', FEVR: 'févr.', MARS: 'mars', MAR: 'mars', AVR: 'avr.', MAI: 'mai', JUIN: 'juin', JUIL: 'juil.', AOUT: 'août', SEPT: 'sept.', SEP: 'sept.', OCT: 'oct.', NOV: 'nov.', DEC: 'déc.' };
/** « UR 3170… NOV 2575… - URSSAF » → « Cotisations de nov. 2025 » (le mois déclaré, pas celui du prélèvement). */
export function urssafLabel(label: string): string {
  const m = /^UR\s+\d+\s+([A-Z]+?)\s*(\d{2})\d/i.exec(label);
  const month = m && MONTH_CODES[m[1]!.toUpperCase()];
  return month ? `Cotisations ${/^[aeiouyéè]/.test(month) ? 'd’' : 'de '}${month} 20${m[2]}` : label;
}
/** Un prélèvement personnel : salaire ou virement vers le compte perso. */
export const prelevementLabel = (label: string) => (/salaire/i.test(label) ? 'Salaire' : /virement/i.test(label) ? 'Virement vers le compte perso' : label);
