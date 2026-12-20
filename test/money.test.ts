import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { createServer } from '../server/app.ts';
import { checkLedger, cents, parseLedger, sourceOf, urssafLabel } from '../shared/ledger.ts';
import type { ImportResult, Summary } from '../shared/types.ts';
import { LEDGER_2030 } from './fixture.ts';

process.env.MONEY_TOKEN = 'jeton-de-test-assez-long-pour-passer';
const server = createServer().listen(0);
const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
test.after(() => server.close());

async function call(method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
  const r = await fetch(base + path, { method, headers: { 'content-type': 'application/json', ...headers }, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json();
  if (!r.ok) throw Object.assign(new Error((j as { error: string }).error), { status: r.status });
  return j;
}

test('montants à la française en centimes', () => {
  assert.equal(cents('1 200,50'), 120050);
  assert.equal(cents('-547,01'), -54701);
  assert.equal(cents('1.234,56'), 123456);
  assert.throws(() => cents('abc'));
});

test('lecture du grand livre : comptes, totaux, jumelles', () => {
  const p = parseLedger(LEDGER_2030);
  assert.equal(p.accounts.length, 7);
  assert.equal(p.entries.length, 20);
  assert.deepEqual([p.from, p.to], ['2030-01-01', '2030-03-25']);
  assert.ok(checkLedger(p).every((c) => c.ok));
  const domadoo = p.entries.filter((e) => e.account === '706001' && /DOMADOO/.test(e.label));
  assert.deepEqual(domadoo.map((e) => e.dup), [0, 1]);
  assert.equal(sourceOf('GG1 - Google Ireland Limited').id, 'adsense');
  assert.equal(sourceOf('FA-1 - CLIENT EXEMPLE').id, 'clients');
  assert.equal(urssafLabel('UR 999 AOUT26123456 - URSSAF'), 'Cotisations d’août 2026');
  assert.throws(() => parseLedger('nom;prenom\nx;y'), /ligne inattendue|grand livre/);
});

test('import, synthèse juste, réimport sans doublon', async () => {
  const first = await call('POST', '/api/import', { fileName: 'grand-livre_2030.csv', content: LEDGER_2030 }) as ImportResult;
  assert.equal(first.added, 20);
  assert.equal(first.partial, false);
  const again = await call('POST', '/api/import', { fileName: 'grand-livre_2030.csv', content: LEDGER_2030 }) as ImportResult;
  assert.equal(again.unchanged, true);

  const s = await call('GET', '/api/summary?year=2030') as Summary;
  assert.equal(s.totals.recettes, 190560);
  assert.equal(s.totals.charges, 999);
  assert.equal(s.totals.urssaf, 5000);
  assert.equal(s.totals.prelevements, 30000);
  assert.equal(s.totals.autresProduits, 25000);
  assert.equal(s.totals.bank, 164561);
  assert.equal(s.totals.bankOpening, 10000);
  assert.equal(s.totals.exploitant, 25000);
  assert.equal(s.totals.resultat, 190560 + 25000 - 999 - 5000);
  assert.deepEqual(s.sources.map((l) => [l.key, l.amount]), [['adsense', 120050], ['clients', 50000], ['domadoo', 16000], ['paypal', 4510]]);
  assert.equal(s.months.length, 3);
  assert.equal(s.months.at(-1)!.bank, 164561);
  assert.ok(s.checks.length === 7 && s.checks.every((c) => c.ok));
  assert.equal(s.urssaf[0]!.label, 'Cotisations de déc. 2029');
});

test('Indy fait foi : une écriture retirée du nouvel export disparaît', async () => {
  const fixed = LEDGER_2030
    .replace('20/02/2030;INSTANT TRANSFER - PAYPAL;45,10;0,00;1455,60\n', '')
    .replace('Totaux du poste sur la periode;;2005,60;359,99;1645,61', 'Totaux du poste sur la periode;;1960,50;359,99;1600,51')
    .replace('20/02/2030;INSTANT TRANSFER - PAYPAL;0,00;45,10;-1405,60\n', '')
    .replace('Totaux du poste sur la periode;;0,00;1905,60;-1905,60', 'Totaux du poste sur la periode;;0,00;1860,50;-1860,50')
    .replace('Totaux du grand livre sur la periode;;2615,59;2615,59;0,00', 'Totaux du grand livre sur la periode;;2570,49;2570,49;0,00');
  const r = await call('POST', '/api/import', { fileName: 'grand-livre_2030.csv', content: fixed }) as ImportResult;
  assert.deepEqual([r.added, r.removed], [0, 2]);
  const s = await call('GET', '/api/summary?year=2030') as Summary;
  assert.equal(s.totals.recettes, 186050);
  assert.ok(s.checks.every((c) => c.ok));
});

test('un fichier dont les sommes ne collent pas est refusé sans rien toucher', async () => {
  const broken = LEDGER_2030.replace('22/01/2030;GG1TEST - Google Ireland Limited;0,00;1 200,50', '22/01/2030;GG1TEST - Google Ireland Limited;0,00;1 000,50');
  await assert.rejects(call('POST', '/api/import', { content: broken }), /ne collent pas/);
  const s = await call('GET', '/api/summary?year=2030') as Summary;
  assert.equal(s.totals.recettes, 186050);
});

test('routes du QG : jeton obligatoire', async () => {
  await assert.rejects(call('GET', '/api/agent/summary'), /Jeton du QG/);
  const s = await call('GET', '/api/agent/summary', undefined, { authorization: `Bearer ${process.env.MONEY_TOKEN}` }) as Summary;
  assert.equal(s.year, '2030');
  const r = await call('POST', '/api/agent/import', { fileName: 'x.csv', content: LEDGER_2030 }, { authorization: `Bearer ${process.env.MONEY_TOKEN}` }) as ImportResult;
  assert.equal(r.by, 'qg');
});

test('bilan : l’Analyste l’écrit avec le jeton, l’interface le lit, le dernier remplace le précédent', async () => {
  const auth = { authorization: `Bearer ${process.env.MONEY_TOKEN}` };
  const vide = await call('GET', '/api/bilan?year=2031') as { bilan: unknown };
  assert.equal(vide.bilan, null);
  const b = { year: '2031', title: 'Bilan 2031', summary: 'Une **bonne** année.', gauge: { label: 'Objectif', current: 1500, target: 2000 },
    kpis: [{ label: 'Vues', value: '1 M' }], sections: [{ title: 'Plan', tone: 'good', items: ['Faire plus'] }] };
  await call('PUT', '/api/agent/bilan', b, auth);
  await call('PUT', '/api/agent/bilan', { ...b, title: 'Bilan 2031 v2' }, auth);
  const r = await call('GET', '/api/bilan?year=2031') as { years: string[]; bilan: { title: string; sections: { tone: string }[] } };
  assert.equal(r.bilan.title, 'Bilan 2031 v2');
  assert.deepEqual(r.years, ['2031']);
  assert.equal(r.bilan.sections[0]!.tone, 'good');
});
