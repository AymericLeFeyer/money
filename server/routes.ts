// L'API : synthèse, écritures, imports pour l'interface ; les mêmes pour le QG sous /api/agent/* (jeton Bearer).
import crypto from 'node:crypto';
import { z } from 'zod';
import { route, parse, HttpError } from './http.ts';
import { bilanYears, getBilan, importLedger, listEntries, listImports, saveBilan } from './db.ts';
import { summary } from './summary.ts';
import { LedgerError, parseLedger } from '../shared/ledger.ts';
import type { ImportResult } from '../shared/types.ts';

const YEAR = z.string().regex(/^\d{4}$/, 'Année attendue sur 4 chiffres').optional();
const DATE = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date attendue au format AAAA-MM-JJ').optional();
const IMPORT = z.object({
  fileName: z.string().trim().max(200).default('grand-livre.csv'),
  content: z.string().min(1, 'Fichier vide'),
});

function doImport(body: unknown, by: ImportResult['by']): ImportResult {
  const { fileName, content } = parse(IMPORT, body);
  const sha = crypto.createHash('sha256').update(content).digest('hex');
  let p;
  try { p = parseLedger(content); } catch (e) { if (e instanceof LedgerError) throw new HttpError(422, e.message); throw e; }
  // un fichier dont les sommes ne retombent pas sur les « Totaux du poste » d'Indy n'entre pas : il est abîmé ou mal lu
  const bad = p.accounts.filter((a) => {
    const mine = p.entries.filter((e) => e.account === a.account);
    return mine.reduce((s, e) => s + e.debit, 0) !== a.debit || mine.reduce((s, e) => s + e.credit, 0) !== a.credit;
  });
  if (bad.length) throw new HttpError(422, `Les sommes ne collent pas aux totaux d’Indy pour ${bad.map((a) => `${a.account} (${a.label})`).join(', ')} : fichier refusé, rien n’a changé.`);
  if (p.total) {
    const d = p.entries.reduce((s, e) => s + e.debit, 0), c = p.entries.reduce((s, e) => s + e.credit, 0);
    if (d !== p.total.debit || c !== p.total.credit) throw new HttpError(422, 'Les sommes ne collent pas aux « Totaux du grand livre » d’Indy : fichier refusé, rien n’a changé.');
  }
  return importLedger(p, fileName, sha, by);
}

const LINE = z.string().trim().min(1).max(600);
export const BILAN = z.object({
  year: z.string().regex(/^\d{4}$/, 'Année attendue sur 4 chiffres'),
  title: z.string().trim().min(1).max(140),
  summary: z.string().trim().max(1200).default(''),
  author: z.string().trim().max(60).default('L’Analyste'),
  gauge: z.object({ label: z.string().trim().max(120), current: z.number().min(0), target: z.number().positive(), hint: z.string().trim().max(200).default('') }).optional(),
  kpis: z.array(z.object({ label: z.string().trim().min(1).max(60), value: z.string().trim().min(1).max(40), hint: z.string().trim().max(160).default('') })).max(12).default([]),
  sections: z.array(z.object({
    title: z.string().trim().min(1).max(120),
    tone: z.enum(['info', 'good', 'warn', 'bad']).default('info'),
    text: z.string().trim().max(1500).default(''),
    items: z.array(LINE).max(20).default([]),
  })).max(12).default([]),
});

const entriesQuery = (q: URLSearchParams) => {
  const year = parse(YEAR, q.get('year') ?? undefined, 'year');
  return {
    from: parse(DATE, q.get('from') ?? undefined, 'from') ?? (year ? `${year}-01-01` : undefined),
    to: parse(DATE, q.get('to') ?? undefined, 'to') ?? (year ? `${year}-12-31` : undefined),
    account: q.get('account')?.replace(/\D/g, '') || undefined,
    q: q.get('q')?.slice(0, 100) || undefined,
  };
};

// ── interface ──
route('GET', '/api/summary', ({ query }) => summary(parse(YEAR, query.get('year') ?? undefined, 'year')));
route('GET', '/api/entries', ({ query }) => listEntries(entriesQuery(query)));
route('GET', '/api/imports', () => listImports());
route('POST', '/api/import', ({ body }) => doImport(body, 'interface'));

// ── le QG : le moteur dépose l'export d'Indy trouvé sur le Mac, le Comptable lit la synthèse ──
route('POST', '/api/agent/import', ({ body }) => doImport(body, 'qg'));
route('GET', '/api/agent/summary', ({ query }) => summary(parse(YEAR, query.get('year') ?? undefined, 'year')));
route('GET', '/api/agent/entries', ({ query }) => listEntries(entriesQuery(query)));

// ── le bilan de l'année : l'Analyste l'écrit, l'interface le lit ──
route('GET', '/api/bilan', ({ query }) => ({ years: bilanYears(), bilan: getBilan(parse(YEAR, query.get('year') ?? undefined, 'year')) }));
route('GET', '/api/agent/bilan', ({ query }) => ({ years: bilanYears(), bilan: getBilan(parse(YEAR, query.get('year') ?? undefined, 'year')) }));
route('PUT', '/api/agent/bilan', ({ body }) => saveBilan(parse(BILAN, body)));
