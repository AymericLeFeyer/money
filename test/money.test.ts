import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { createServer } from '../server/app.ts';
import { checkLedger, cents, parseLedger, sourceOf, urssafLabel } from '../shared/ledger.ts';
import type { AnnotatedEntry, Entry, ImportResult, Summary } from '../shared/types.ts';
import { LEDGER_2030 } from './fixture.ts';
import { lastFullMonths, recentAverage, summary } from '../server/summary.ts';

process.env.MONEY_TOKEN = 'jeton-de-test-assez-long-pour-passer';
process.env.MONEY_READ_TOKEN = 'jeton-lecture-seule-assez-long-aussi';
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

test('par mois sur les 3 derniers mois complets : recettes seules, mois en cours exclu', async () => {
  await call('POST', '/api/import', { fileName: 'grand-livre_2030.csv', content: LEDGER_2030 });
  // janv. 1 200,50 · févr. 80 + 80 + 45,10 · mars 500 ; le robot reçu (710) ne compte pas
  assert.deepEqual(lastFullMonths('2030', new Date(2030, 3, 15)), ['2030-01', '2030-02', '2030-03']);
  assert.deepEqual(recentAverage('2030', new Date(2030, 3, 15)), { from: '2030-01', to: '2030-03', months: 3, total: 190560, monthly: 63520 });
  // mi-mars : mars en cours exclu, la fenêtre déborde sur déc. 2029 (vide)
  assert.deepEqual(recentAverage('2030', new Date(2030, 2, 10)), { from: '2029-12', to: '2030-02', months: 3, total: 140560, monthly: 46853 });
  // en janvier : oct.–déc. de l'année d'avant
  assert.deepEqual(lastFullMonths('2030', new Date(2030, 0, 5)), ['2029-10', '2029-11', '2029-12']);
  // une année passée : ses 3 derniers mois
  assert.deepEqual(lastFullMonths('2030', new Date(2031, 5, 1)), ['2030-10', '2030-11', '2030-12']);
  assert.equal(summary('2030', new Date(2030, 3, 1)).recentAverage.monthly, 63520);
});

test('par mois : bornes de mois (décembre, 31 janvier, 1er du mois)', () => {
  // en décembre, l'année en cours : janvier à novembre possibles, décembre exclu
  assert.deepEqual(lastFullMonths('2030', new Date(2030, 11, 20)), ['2030-09', '2030-10', '2030-11']);
  // le 31 décembre à 23 h 59 reste décembre (exclu) ; le 1er janvier bascule sur l'année d'avant
  assert.deepEqual(lastFullMonths('2030', new Date(2030, 11, 31, 23, 59)), ['2030-09', '2030-10', '2030-11']);
  assert.deepEqual(lastFullMonths('2030', new Date(2030, 0, 1)), ['2029-10', '2029-11', '2029-12']);
  // février : la fenêtre enjambe l'année (nov., déc., janv.)
  assert.deepEqual(lastFullMonths('2030', new Date(2030, 1, 1)), ['2029-11', '2029-12', '2030-01']);
  // le 31 d'un mois à 30 jours : « -31 » en borne haute ne déborde pas sur le mois suivant (comparaison de textes)
  assert.equal(recentAverage('2030', new Date(2030, 4, 31)).to, '2030-04');
});

// une année future (fixture datée de 2030) : ses 3 derniers mois aussi, pas ceux d'aujourd'hui
test('par mois : année future = fenêtre de cette année-là', () => {
  assert.deepEqual(lastFullMonths('2040', new Date(2030, 5, 1)), ['2040-10', '2040-11', '2040-12']);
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

test('jeton de lecture seule : GET du QG oui, import et écritures non', async () => {
  const read = { authorization: `Bearer ${process.env.MONEY_READ_TOKEN}` };
  const s = await call('GET', '/api/agent/summary?year=2030', undefined, read) as Summary;
  assert.equal(s.year, '2030');
  const entries = await call('GET', '/api/agent/entries?from=2030-01-01&to=2030-12-31', undefined, read) as Entry[];
  assert.ok(entries.length > 0);
  // la forme lue par Creator Studio ne bouge pas : pas d'annotation dans /api/agent/entries
  assert.deepEqual(Object.keys(entries[0]!).sort(), ['account', 'accountLabel', 'counterparty', 'credit', 'date', 'debit', 'id', 'kind', 'label', 'opening', 'source']);
  await assert.rejects(call('POST', '/api/agent/import', { content: LEDGER_2030 }, read), (e: { status: number }) => e.status === 403);
  await assert.rejects(call('PUT', '/api/agent/bilan', { year: '2032', title: 'x' }, read), (e: { status: number }) => e.status === 403);
  await assert.rejects(call('PUT', `/api/agent/entries/${entries[0]!.id}/annotation`, { toLink: true }, read), (e: { status: number }) => e.status === 403);
  await assert.rejects(call('GET', '/api/agent/summary', undefined, { authorization: 'Bearer pas-le-bon-jeton-du-tout-non' }), (e: { status: number }) => e.status === 401);
});

test('Creator Studio : les rentrées par source se lisent sans jeton sur /api/entries', async () => {
  // le studio appelle Money par l'IP locale, sans en-tête : la route de l'interface lui suffit
  const r = await fetch(`${base}/api/entries?from=2030-01-01&to=2030-12-31`, { headers: { accept: 'application/json' } });
  assert.equal(r.status, 200);
  const entries = await r.json() as AnnotatedEntry[];
  // forme lue par le studio (MoneyClient) : ces champs ne bougent pas, l'annotation en plus ne le gêne pas
  for (const k of ['id', 'date', 'label', 'counterparty', 'kind', 'source', 'debit', 'credit', 'opening']) assert.ok(k in entries[0]!, k);
  const byKey = new Map<string, number>();
  for (const e of entries) if (e.kind === 'recette' && !e.opening) byKey.set(e.source ?? 'clients', (byKey.get(e.source ?? 'clients') ?? 0) + e.credit - e.debit);
  // mêmes montants par source que la synthèse
  assert.deepEqual([...byKey].sort(), [['adsense', 120050], ['clients', 50000], ['domadoo', 16000], ['paypal', 4510]]);
});

test('à relier : marque et note par écriture, gardées au réimport, comptées sur les dépenses', async () => {
  const all = await call('GET', '/api/entries?year=2030') as AnnotatedEntry[];
  const discord = all.find((e) => e.account === '613600')!;
  assert.equal(discord.annotation, null);
  const r = await call('PUT', `/api/entries/${discord.id}/annotation`, { toLink: true, note: 'Abonnement de qui ?' }) as { annotation: { toLink: boolean; note: string } };
  assert.deepEqual([r.annotation.toLink, r.annotation.note], [true, 'Abonnement de qui ?']);

  let s = await call('GET', '/api/summary?year=2030') as Summary;
  assert.deepEqual(s.aRelier, { count: 1, amount: 999 });
  const marked = await call('GET', '/api/entries?year=2030&relier=1') as AnnotatedEntry[];
  assert.deepEqual(marked.map((e) => e.id), [discord.id]);

  // l'id est stable : la marque survit au réimport du même export
  await call('POST', '/api/import', { fileName: 'grand-livre_2030.csv', content: LEDGER_2030 });
  const again = await call('GET', '/api/entries?year=2030&relier=1') as AnnotatedEntry[];
  assert.equal(again[0]?.annotation?.note, 'Abonnement de qui ?');
  const qg = await call('GET', '/api/agent/a-relier?year=2030', undefined, { authorization: `Bearer ${process.env.MONEY_TOKEN}` }) as AnnotatedEntry[];
  assert.deepEqual(qg.map((e) => e.id), [discord.id]);

  // démarquée : plus comptée, la note reste ; démarquée sans note : plus rien
  await call('PUT', `/api/entries/${discord.id}/annotation`, { toLink: false, note: 'Discord de la chaîne' });
  s = await call('GET', '/api/summary?year=2030') as Summary;
  assert.deepEqual(s.aRelier, { count: 0, amount: 0 });
  assert.equal((await call('GET', '/api/entries?year=2030') as AnnotatedEntry[]).find((e) => e.id === discord.id)!.annotation?.note, 'Discord de la chaîne');
  const gone = await call('PUT', `/api/entries/${discord.id}/annotation`, { toLink: false }) as { annotation: unknown };
  assert.equal(gone.annotation, null);

  await assert.rejects(call('PUT', '/api/entries/0123456789abcdef0123/annotation', { toLink: true }), (e: { status: number }) => e.status === 404);
  await assert.rejects(call('PUT', `/api/entries/${discord.id}/annotation`, { note: 'x' }), (e: { status: number }) => e.status === 400);
});

test('jetons : vide, mal formé, seul le jeton de lecture configuré, jeton trop court', async () => {
  const full = process.env.MONEY_TOKEN, read = process.env.MONEY_READ_TOKEN;
  const status = async (method: string, path: string, headers: Record<string, string>) =>
    (await fetch(base + path, { method, headers: { 'content-type': 'application/json', ...headers }, body: ['GET', 'HEAD'].includes(method) ? undefined : '{}' })).status;
  try {
    for (const authorization of ['Bearer ', 'Bearer', 'Basic ' + read, read!, `Bearer ${read}x`, `Bearer ${read!.slice(0, -1)}`]) {
      assert.equal(await status('GET', '/api/agent/summary', { authorization }), 401, authorization);
    }
    assert.equal(await status('GET', '/api/agent/summary', {}), 401);
    // HEAD avec le jeton de lecture n'écrit rien (pas de route : 404, jamais 200 sur une écriture)
    assert.notEqual(await status('HEAD', '/api/agent/import', { authorization: `Bearer ${read}` }), 200);
    // OPTIONS / DELETE avec le jeton de lecture : 403
    assert.equal(await status('DELETE', '/api/agent/summary', { authorization: `Bearer ${read}` }), 403);
    // seul le jeton de lecture configuré : lecture oui, écriture 403
    delete process.env.MONEY_TOKEN;
    assert.equal(await status('GET', '/api/agent/summary', { authorization: `Bearer ${read}` }), 200);
    assert.equal(await status('POST', '/api/agent/import', { authorization: `Bearer ${read}` }), 403);
    assert.equal(await status('GET', '/api/agent/summary', { authorization: `Bearer ${full}` }), 401);
    // jeton de lecture trop court : ignoré, et sans jeton complet les routes sont fermées
    process.env.MONEY_READ_TOKEN = 'court';
    assert.equal(await status('GET', '/api/agent/summary', { authorization: 'Bearer court' }), 503);
    // jeton de lecture vide ou d'espaces avec « Bearer » vide : jamais accepté
    process.env.MONEY_READ_TOKEN = '   ';
    process.env.MONEY_TOKEN = full;
    assert.equal(await status('GET', '/api/agent/summary', { authorization: 'Bearer ' }), 401);
    // jeton de lecture absent : le jeton complet marche seul
    delete process.env.MONEY_READ_TOKEN;
    assert.equal(await status('GET', '/api/agent/summary', { authorization: `Bearer ${full}` }), 200);
  } finally { process.env.MONEY_TOKEN = full; process.env.MONEY_READ_TOKEN = read; }
});

test('à relier : écriture qui disparaît ou change de libellé au réimport', async () => {
  const full = { authorization: `Bearer ${process.env.MONEY_TOKEN}` };
  const find = async () => (await call('GET', '/api/entries?year=2030') as AnnotatedEntry[]).find((e) => e.account === '613600')!;
  const e0 = await find();
  await call('PUT', `/api/agent/entries/${e0.id}/annotation`, { toLink: true, note: 'x'.repeat(500) }, full);
  await assert.rejects(call('PUT', `/api/entries/${e0.id}/annotation`, { toLink: true, note: 'x'.repeat(501) }), (e: { status: number }) => e.status === 400);
  await assert.rejects(call('PUT', `/api/entries/${e0.id}/annotation`, { toLink: 'oui' }), (e: { status: number }) => e.status === 400);
  await assert.rejects(call('PUT', '/api/entries/..%2F..%2Fx/annotation', { toLink: true }), (e: { status: number }) => e.status === 404);
  // le jeton complet voit l'annotation côté QG ; la forme de /api/agent/entries reste sans annotation
  const raw = await call('GET', '/api/agent/entries?year=2030', undefined, full) as Record<string, unknown>[];
  assert.ok(raw.every((e) => !('annotation' in e)));

  // libellé corrigé dans Indy : nouvel id, la marque ne suit pas (et plus rien n'est compté)
  const renamed = LEDGER_2030.replaceAll('DISCORD* NITROMONTHLY', 'DISCORD* NITRO');
  await call('POST', '/api/import', { fileName: 'grand-livre_2030.csv', content: renamed });
  let s = await call('GET', '/api/summary?year=2030') as Summary;
  assert.deepEqual(s.aRelier, { count: 0, amount: 0 });
  assert.deepEqual(await call('GET', '/api/agent/a-relier?year=2030', undefined, full), []);
  // l'annotation orpheline ne peut plus être marquée
  await assert.rejects(call('PUT', `/api/entries/${e0.id}/annotation`, { toLink: true }), (e: { status: number }) => e.status === 404);
  // l'ancien libellé revient : la marque revient avec lui
  await call('POST', '/api/import', { fileName: 'grand-livre_2030.csv', content: LEDGER_2030 });
  s = await call('GET', '/api/summary?year=2030') as Summary;
  assert.deepEqual(s.aRelier, { count: 1, amount: 999 });
  // orpheline à nouveau : on peut la retirer, et elle ne revient plus
  await call('POST', '/api/import', { fileName: 'grand-livre_2030.csv', content: renamed });
  const cleared = await call('PUT', `/api/entries/${e0.id}/annotation`, { toLink: false }) as { annotation: unknown };
  assert.equal(cleared.annotation, null);
  await call('POST', '/api/import', { fileName: 'grand-livre_2030.csv', content: LEDGER_2030 });
  s = await call('GET', '/api/summary?year=2030') as Summary;
  assert.deepEqual(s.aRelier, { count: 0, amount: 0 });
});
