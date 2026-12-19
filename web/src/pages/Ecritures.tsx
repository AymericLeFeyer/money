// Toutes les écritures de l'année, filtrées par compte ou par libellé : de quoi retrouver une ligne d'Indy.
import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { Empty, Notice, PageHeader, Panel } from 'vibe-design';
import { useEntries, useSummary } from '@/lib/queries';
import { useYear } from '@/lib/year';
import { eur, frDate } from '@/lib/format';
import { YearPicker } from '@/components/YearPicker';

export function Ecritures() {
  const [year] = useYear();
  const [params, setParams] = useSearchParams();
  const account = params.get('compte') ?? '';
  const [q, setQ] = useState('');
  const { data: s } = useSummary(year);
  const { data: entries, error } = useEntries(s?.year ?? year, account, q.trim());
  const accounts = s?.checks ?? [];
  const debit = entries?.reduce((n, e) => n + e.debit, 0) ?? 0, credit = entries?.reduce((n, e) => n + e.credit, 0) ?? 0;
  return (
    <div className="flex flex-col gap-5">
      <PageHeader kicker="Grand livre d’Indy" title={`Écritures ${s?.year ?? ''}`} right={s && <YearPicker years={s.years} current={s.year} />} />
      <div className="flex flex-wrap gap-2">
        <select className="h-9" value={account} aria-label="Compte"
          onChange={(e) => setParams((p) => { if (e.target.value) p.set('compte', e.target.value); else p.delete('compte'); return p; })}>
          <option value="">Tous les comptes</option>
          {accounts.map((a) => <option key={a.account} value={a.account}>{a.account} · {a.label}</option>)}
        </select>
        <input className="h-9 min-w-56 flex-1" placeholder="Chercher un libellé (Domadoo, URSSAF…)" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {error && <Notice tone="warn">{error.message}</Notice>}
      <Panel title={`${entries?.length ?? '…'} écritures`} right={entries && <span className="num text-xs text-muted">débit {eur(debit)} · crédit {eur(credit)}</span>}>
        {!entries ? <Empty>Chargement…</Empty> : !entries.length ? <Empty>Aucune écriture.</Empty> : (
          <div className="-mx-4 overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead><tr className="label text-left">
                <th className="px-4 py-1.5 font-normal">Date</th><th className="px-2 font-normal">Compte</th><th className="px-2 font-normal">Libellé</th>
                <th className="px-2 text-right font-normal">Débit</th><th className="px-4 text-right font-normal">Crédit</th>
              </tr></thead>
              <tbody>
                {entries.map((e) => (
                  <tr key={e.id} className="border-t border-line-soft">
                    <td className="num whitespace-nowrap px-4 py-1.5 text-muted">{frDate(e.date)}</td>
                    <td className="whitespace-nowrap px-2 text-xs text-muted" title={e.accountLabel}>{e.account}</td>
                    <td className="max-w-[28rem] truncate px-2 text-text" title={e.label}>{e.label}</td>
                    <td className="num whitespace-nowrap px-2 text-right">{e.debit ? eur(e.debit) : ''}</td>
                    <td className="num whitespace-nowrap px-4 text-right">{e.credit ? eur(e.credit) : ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}
