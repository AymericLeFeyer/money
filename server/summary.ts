// La synthèse d'une année : ce que montre l'accueil et ce que lit le Comptable du QG. Tout est recalculé depuis les écritures.
import { annotations, listEntries, listImports, years as listYears, lastImport } from './db.ts';
import { ALL_SOURCES, prelevementLabel, urssafLabel } from '../shared/ledger.ts';
import type { Check } from '../shared/ledger.ts';
import type { Entry, Line, Month, Summary } from '../shared/types.ts';

const sum = (xs: Entry[], f: (e: Entry) => number) => xs.reduce((s, e) => s + f(e), 0);
const credit = (e: Entry) => e.credit - e.debit;
const debit = (e: Entry) => e.debit - e.credit;

/** Regroupe des écritures (clé → libellé, montant, nombre), les plus grosses d'abord. */
function group(xs: Entry[], key: (e: Entry) => string, label: (e: Entry) => string, amount: (e: Entry) => number): Line[] {
  const m = new Map<string, Line>();
  for (const e of xs) {
    const k = key(e);
    const l = m.get(k) ?? { key: k, label: label(e), amount: 0, count: 0 };
    l.amount += amount(e); l.count++;
    m.set(k, l);
  }
  return [...m.values()].sort((a, b) => b.amount - a.amount);
}
const each = (xs: Entry[], amount: (e: Entry) => number, label: (s: string) => string): Line[] =>
  xs.map((e) => ({ key: e.id, label: label(e.label), amount: amount(e), count: 1, date: e.date }));

/**
 * Les 3 derniers mois civils complets, mois en cours exclu (AAAA-MM). Pour une autre année que l'année en cours : ses 3 derniers mois.
 * La fenêtre peut chevaucher deux années (en janvier : oct.–déc. de l'année d'avant).
 */
export function lastFullMonths(year: string, today = new Date(), n = 3): string[] {
  const y = Number(year);
  const cur = today.getFullYear();
  // dernier mois complet : le mois d'avant le mois en cours pour l'année en cours, sinon décembre de l'année affichée
  let yy = y, mm = y === cur ? today.getMonth() : 12; // getMonth() : 0 = janvier, donc « mois d'avant » en 1-12
  const out: string[] = [];
  for (let i = 0; i < n; i++) {
    if (mm === 0) { yy--; mm = 12; }
    out.unshift(`${yy}-${String(mm).padStart(2, '0')}`);
    mm--;
  }
  return out;
}

/** Argent gagné par mois en moyenne : recettes encaissées (hors à-nouveaux et produits reçus) des 3 derniers mois complets, divisées par 3. */
export function recentAverage(year: string, today = new Date()): Summary['recentAverage'] {
  const months = lastFullMonths(year, today);
  const from = months[0]!, to = months.at(-1)!;
  const xs = listEntries({ from: `${from}-01`, to: `${to}-31` }).filter((e) => e.kind === 'recette' && !e.opening);
  const total = sum(xs, credit);
  return { from, to, months: months.length, total, monthly: Math.round(total / months.length) };
}

export function summary(year?: string, today = new Date()): Summary {
  const ys = listYears();
  const y = year && /^\d{4}$/.test(year) ? year : ys[0] ?? String(new Date().getFullYear());
  const all = listEntries({ from: `${y}-01-01`, to: `${y}-12-31` });
  const of = (k: Entry['kind']) => all.filter((e) => e.kind === k);
  const moves = (k: Entry['kind']) => of(k).filter((e) => !e.opening);

  const recettes = moves('recette'), autres = moves('autre_produit'), charges = moves('charge'), urssaf = moves('urssaf');
  const prelev = moves('prelevements'), bank = of('banque'), exploitant = moves('exploitant');
  const t = {
    recettes: sum(recettes, credit), autresProduits: sum(autres, credit), charges: sum(charges, debit), urssaf: sum(urssaf, debit),
    prelevements: sum(prelev, debit), bank: sum(bank, debit), bankOpening: sum(bank.filter((e) => e.opening), debit),
    exploitant: sum(exploitant, debit), resultat: 0, urssafRate: 0,
  };
  t.resultat = t.recettes + t.autresProduits - t.charges - t.urssaf;
  t.urssafRate = t.recettes > 0 ? Math.round((t.urssaf / t.recettes) * 1000) / 10 : 0;

  const sources: Line[] = ALL_SOURCES.map((s) => {
    const mine = recettes.filter((e) => e.source === s.id);
    return { key: s.id, label: s.label, color: s.color, amount: sum(mine, credit), count: mine.length, detail: group(mine, (e) => e.counterparty, (e) => e.counterparty, credit) };
  }).filter((l) => l.count > 0).sort((a, b) => b.amount - a.amount);

  const chargeLines = group(charges, (e) => e.account, (e) => e.accountLabel, debit)
    .map((l) => ({ ...l, detail: group(charges.filter((e) => e.account === l.key), (e) => e.counterparty, (e) => e.counterparty, debit) }));
  const autresLines = group(autres, (e) => e.account, (e) => e.accountLabel, credit)
    .map((l) => ({ ...l, detail: group(autres.filter((e) => e.account === l.key), (e) => e.label, (e) => e.label, credit) }));

  // mois par mois, de janvier au dernier mois qui a une écriture
  const last = all.reduce((m, e) => (e.date > m ? e.date : m), '');
  const months: Month[] = [];
  let running = 0;
  for (let i = 1; last && i <= Number(last.slice(5, 7)); i++) {
    const month = `${y}-${String(i).padStart(2, '0')}`;
    const inMonth = (xs: Entry[]) => xs.filter((e) => e.date.startsWith(month));
    const b = inMonth(bank);
    running += sum(b, debit);
    const r = inMonth(recettes);
    months.push({
      month, recettes: sum(r, credit), autresProduits: sum(inMonth(autres), credit), charges: sum(inMonth(charges), debit),
      urssaf: sum(inMonth(urssaf), debit), prelevements: sum(inMonth(prelev), debit),
      bankIn: sum(b.filter((e) => !e.opening), (e) => e.debit), bankOut: sum(b.filter((e) => !e.opening), (e) => e.credit), bank: running,
      sources: Object.fromEntries(ALL_SOURCES.map((s) => [s.id, sum(r.filter((e) => e.source === s.id), credit)])),
    });
  }

  const notes = annotations();
  // toutes les écritures marquées de l'année (dépense, ligne de banque…), comme le filtre « à relier »
  const toLink = all.filter((e) => !e.opening && notes.get(e.id)?.toLink);

  return {
    year: y, years: ys.length ? ys : [y], from: all[0]?.date ?? null, to: last || null, lastImport: lastImport(),
    totals: t, sources, charges: chargeLines, autresProduits: autresLines,
    urssaf: each(urssaf, debit, urssafLabel), prelevements: each(prelev, debit, prelevementLabel), months, recentAverage: recentAverage(y, today), aRelier: { count: toLink.length, amount: sum(toLink, (e) => Math.abs(e.debit - e.credit)) }, checks: checks(y),
  };
}

/**
 * Le contrôle : pour le dernier import qui couvre l'année, les sommes en base de chaque compte, sur la période du fichier,
 * comparées aux « Totaux du poste » écrits par Indy. Tout juste = les chiffres affichés sont ceux d'Indy, au centime.
 */
export function checks(year: string): Check[] {
  const imp = listImports(200).find((i) => i.from <= `${year}-12-31` && i.to >= `${year}-01-01`);
  if (!imp) return [];
  const xs = listEntries({ from: imp.from, to: imp.to });
  return imp.checks.map((c) => {
    const mine = xs.filter((e) => e.account === c.account);
    const computed = { debit: sum(mine, (e) => e.debit), credit: sum(mine, (e) => e.credit) };
    return { ...c, computed, ok: computed.debit === c.indy.debit && computed.credit === c.indy.credit };
  });
}
