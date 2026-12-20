// La base SQLite : les écritures du grand livre et l'historique des imports. Migrations à la suite, jamais modifiées.
// Données financières d'Aymeric : la base vit dans le volume money-data, jamais dans le dépôt.
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { DB_FILE } from './config.ts';
import { accountKind, checkLedger, counterparty, isOpening, sourceOf, type ParsedLedger } from '../shared/ledger.ts';
import type { Annotation, Entry, ImportResult } from '../shared/types.ts';

export const db = new DatabaseSync(DB_FILE);
db.exec('PRAGMA journal_mode = WAL;');

const MIGRATIONS = [
  `CREATE TABLE entries (
     id TEXT PRIMARY KEY, account TEXT NOT NULL, account_label TEXT NOT NULL, date TEXT NOT NULL, label TEXT NOT NULL,
     debit INTEGER NOT NULL, credit INTEGER NOT NULL, import_id TEXT NOT NULL
   );
   CREATE INDEX idx_entries_date ON entries (date);
   CREATE TABLE imports (
     id TEXT PRIMARY KEY, at TEXT NOT NULL, file_name TEXT NOT NULL, sha256 TEXT NOT NULL, data TEXT NOT NULL
   );`,
  `CREATE TABLE bilans (year TEXT PRIMARY KEY, at TEXT NOT NULL, data TEXT NOT NULL);`,
  // annotations d'Aymeric par id d'écriture : l'import ne touche pas cette table, et l'id stable les raccroche au réimport
  `CREATE TABLE annotations (entry_id TEXT PRIMARY KEY, to_link INTEGER NOT NULL DEFAULT 0, note TEXT NOT NULL DEFAULT '', at TEXT NOT NULL);`,
];
const version = (db.prepare('PRAGMA user_version').get() as { user_version: number }).user_version;
for (let v = version; v < MIGRATIONS.length; v++) {
  db.exec('BEGIN');
  try { db.exec(MIGRATIONS[v]!); db.exec(`PRAGMA user_version = ${v + 1}`); db.exec('COMMIT'); } catch (e) { db.exec('ROLLBACK'); throw e; }
}

/**
 * Identifiant stable d'une écriture : compte, date, libellé, montants et rang parmi ses jumelles exactes.
 * Le même export renvoyé la semaine suivante redonne les mêmes identifiants : c'est ce qui rend le réimport sans doublon.
 */
export const entryId = (e: { account: string; date: string; label: string; debit: number; credit: number; dup: number }) =>
  crypto.createHash('sha1').update([e.account, e.date, e.label, e.debit, e.credit, e.dup].join('\u001f')).digest('hex').slice(0, 20);

interface EntryRow { id: string; account: string; account_label: string; date: string; label: string; debit: number; credit: number }
const toEntry = (r: EntryRow): Entry => {
  const kind = accountKind(r.account);
  return {
    id: r.id, account: r.account, accountLabel: r.account_label, kind, date: r.date, label: r.label, debit: r.debit, credit: r.credit,
    counterparty: counterparty(r.label), source: kind === 'recette' ? sourceOf(r.label).id : null, opening: isOpening(r.label),
  };
};

export interface EntryFilter { from?: string; to?: string; account?: string; q?: string }
export function listEntries(f: EntryFilter = {}): Entry[] {
  const w: string[] = []; const p: string[] = [];
  if (f.from) { w.push('date >= ?'); p.push(f.from); }
  if (f.to) { w.push('date <= ?'); p.push(f.to); }
  if (f.account) { w.push('account = ?'); p.push(f.account); }
  if (f.q) { w.push('label LIKE ?'); p.push(`%${f.q.replace(/[%_]/g, '')}%`); }
  const rows = db.prepare(`SELECT * FROM entries ${w.length ? 'WHERE ' + w.join(' AND ') : ''} ORDER BY date, account, rowid`).all(...p) as unknown as EntryRow[];
  return rows.map(toEntry);
}

export function years(): string[] {
  return (db.prepare(`SELECT DISTINCT substr(date, 1, 4) AS y FROM entries ORDER BY y DESC`).all() as { y: string }[]).map((r) => r.y);
}

export function listImports(limit = 50): ImportResult[] {
  return (db.prepare('SELECT data FROM imports ORDER BY at DESC LIMIT ?').all(limit) as { data: string }[]).map((r) => JSON.parse(r.data) as ImportResult);
}
export const lastImport = (): ImportResult | null => listImports(1)[0] ?? null;

/**
 * Importe un grand livre déjà lu et vérifié. Indy est la seule source de vérité : les écritures de la période couverte
 * sont remplacées par celles du fichier (une écriture corrigée ou supprimée dans Indy l'est ici aussi), le reste ne bouge pas.
 * Période couverte : l'année entière quand l'export part des à-nouveaux du 1er janvier (export de l'exercice), sinon
 * de la première à la dernière date du fichier.
 */
export function importLedger(p: ParsedLedger, fileName: string, sha256: string, by: ImportResult['by']): ImportResult {
  const checks = checkLedger(p);
  const fullYears = p.entries.some((e) => isOpening(e.label) && e.date.endsWith('-01-01'));
  const replaced = fullYears ? { from: `${p.from.slice(0, 4)}-01-01`, to: `${p.to.slice(0, 4)}-12-31` } : { from: p.from, to: p.to };
  const before = new Set((db.prepare('SELECT id FROM entries WHERE date BETWEEN ? AND ?').all(replaced.from, replaced.to) as { id: string }[]).map((r) => r.id));
  const labels = new Map(p.accounts.map((a) => [a.account, a.label]));
  const id = crypto.randomUUID();
  const rows = p.entries.map((e) => ({ ...e, id: entryId(e), accountLabel: labels.get(e.account) ?? e.account }));
  const after = new Set(rows.map((r) => r.id));
  const added = rows.filter((r) => !before.has(r.id)).length;
  const removed = [...before].filter((x) => !after.has(x)).length;
  const result: ImportResult = {
    id, at: new Date().toISOString(), fileName, from: p.from, to: p.to, replaced, entries: rows.length, added, removed,
    unchanged: added === 0 && removed === 0, partial: !fullYears, checks, by,
  };
  db.exec('BEGIN');
  try {
    db.prepare('DELETE FROM entries WHERE date BETWEEN ? AND ?').run(replaced.from, replaced.to);
    const ins = db.prepare('INSERT INTO entries (id, account, account_label, date, label, debit, credit, import_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
    for (const r of rows) ins.run(r.id, r.account, r.accountLabel, r.date, r.label, r.debit, r.credit, id);
    db.prepare('INSERT INTO imports (id, at, file_name, sha256, data) VALUES (?, ?, ?, ?, ?)').run(id, result.at, fileName, sha256, JSON.stringify(result));
    db.exec('COMMIT');
  } catch (e) { db.exec('ROLLBACK'); throw e; }
  return result;
}

// ── Le bilan de l'année, écrit par l'Analyste du QG (contenu libre, jamais dans le dépôt) ──
export function saveBilan<T extends { year: string }>(b: T): T & { at: string } {
  const out = { ...b, at: new Date().toISOString() };
  db.prepare('INSERT INTO bilans (year, at, data) VALUES (?, ?, ?) ON CONFLICT(year) DO UPDATE SET at = excluded.at, data = excluded.data').run(b.year, out.at, JSON.stringify(out));
  return out;
}
export function getBilan(year?: string): unknown {
  const r = (year ? db.prepare('SELECT data FROM bilans WHERE year = ?').get(year) : db.prepare('SELECT data FROM bilans ORDER BY year DESC LIMIT 1').get()) as { data: string } | undefined;
  return r ? JSON.parse(r.data) : null;
}
export const bilanYears = (): string[] => (db.prepare('SELECT year FROM bilans ORDER BY year DESC').all() as { year: string }[]).map((r) => r.year);

// ── Les annotations : « à relier » (dépense orpheline ou d'origine incomprise) et une note, par écriture ──
interface AnnotationRow { entry_id: string; to_link: number; note: string; at: string }
const toAnnotation = (r: AnnotationRow): Annotation => ({ toLink: r.to_link === 1, note: r.note, at: r.at });

export const entryExists = (id: string): boolean => !!db.prepare('SELECT 1 FROM entries WHERE id = ?').get(id);
/** Une annotation dont l'écriture a disparu d'Indy (supprimée, libellé corrigé) : gardée, mais on peut encore la retirer. */
export const annotationExists = (id: string): boolean => !!db.prepare('SELECT 1 FROM annotations WHERE entry_id = ?').get(id);

/** Marque ou démarque une écriture ; démarquée et sans note, l'annotation disparaît. */
export function setAnnotation(id: string, a: { toLink: boolean; note: string }): Annotation | null {
  if (!a.toLink && !a.note) { db.prepare('DELETE FROM annotations WHERE entry_id = ?').run(id); return null; }
  const at = new Date().toISOString();
  db.prepare(`INSERT INTO annotations (entry_id, to_link, note, at) VALUES (?, ?, ?, ?)
    ON CONFLICT(entry_id) DO UPDATE SET to_link = excluded.to_link, note = excluded.note, at = excluded.at`).run(id, a.toLink ? 1 : 0, a.note, at);
  return { toLink: a.toLink, note: a.note, at };
}

export function annotations(): Map<string, Annotation> {
  return new Map((db.prepare('SELECT * FROM annotations').all() as unknown as AnnotationRow[]).map((r) => [r.entry_id, toAnnotation(r)]));
}

/** Les écritures avec leur annotation (interface, et liste « à relier » du QG). */
export function listAnnotatedEntries(f: EntryFilter & { toLink?: boolean } = {}): (Entry & { annotation: Annotation | null })[] {
  const notes = annotations();
  const out = listEntries(f).map((e) => ({ ...e, annotation: notes.get(e.id) ?? null }));
  return f.toLink ? out.filter((e) => e.annotation?.toLink) : out;
}
