// Toutes les écritures de l'année, filtrées par compte ou par libellé : de quoi retrouver une ligne d'Indy.
// Une dépense orpheline ou d'origine incomprise se marque « à relier », avec une note : la marque survit aux réimports.
import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { Link2, Link2Off } from 'lucide-react';
import { toast } from 'sonner';
import { Empty, Notice, PageHeader, Panel, Segmented } from 'vibe-design';
import type { AnnotatedEntry } from '@shared/types';
import { useAnnotate, useEntries, useSummary } from '@/lib/queries';
import { useYear } from '@/lib/year';
import { eur, frDate } from '@/lib/format';
import { YearPicker } from '@/components/YearPicker';

export function Ecritures() {
  const [year] = useYear();
  const [params, setParams] = useSearchParams();
  const account = params.get('compte') ?? '';
  const relier = params.get('relier') === '1';
  const [q, setQ] = useState('');
  const { data: s } = useSummary(year);
  const { data: entries, error } = useEntries(s?.year ?? year, account, q.trim(), relier);
  const annotate = useAnnotate();
  const toggle = (e: AnnotatedEntry) => {
    const on = !e.annotation?.toLink;
    let note = e.annotation?.note ?? '';
    if (on) {
      const n = window.prompt(`« ${e.label} » à relier : une note ? (d’où vient-elle, ce qui manque…)`, note);
      if (n === null) return;
      note = n.trim().slice(0, 500);
    }
    annotate.mutate({ id: e.id, toLink: on, note }, {
      onSuccess: () => toast.success(on ? 'Écriture marquée « à relier »' : 'Écriture reliée : marque retirée'),
      onError: (err) => toast.error(err.message),
    });
  };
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
        <Segmented label="Filtre « à relier »" size="md" value={relier ? 'relier' : 'tout'}
          options={[{ value: 'tout', label: 'Toutes' }, { value: 'relier', label: `À relier${s?.aRelier.count ? ` · ${s.aRelier.count}` : ''}`, icon: Link2 }]}
          onChange={(v) => setParams((p) => { if (v === 'relier') p.set('relier', '1'); else p.delete('relier'); return p; })} />
      </div>
      {error && <Notice tone="warn">{error.message}</Notice>}
      <Panel title={`${entries?.length ?? '…'} écritures`} right={entries && <span className="num text-xs text-muted">débit {eur(debit)} · crédit {eur(credit)}</span>}>
        {!entries ? <Empty>Chargement…</Empty> : !entries.length ? <Empty>{relier ? 'Aucune écriture à relier.' : 'Aucune écriture.'}</Empty> : (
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
                    <td className="max-w-[28rem] px-2 text-text">
                      <div className="flex items-center gap-2">
                        <button type="button" className="shrink-0 text-faint transition hover:text-hud disabled:opacity-40" disabled={annotate.isPending} onClick={() => toggle(e)}
                          title={e.annotation?.toLink ? 'Reliée : retirer la marque « à relier »' : 'Marquer « à relier » (dépense orpheline ou incomprise)'}
                          aria-label={e.annotation?.toLink ? 'Retirer « à relier »' : 'Marquer « à relier »'}>
                          {e.annotation?.toLink ? <Link2Off size={14} /> : <Link2 size={14} />}
                        </button>
                        <span className="truncate" title={e.label}>{e.label}</span>
                        {e.annotation?.toLink && <span className="shrink-0 rounded border border-warn/50 bg-warn/10 px-1.5 py-px text-[10px] uppercase tracking-wide text-warn">à relier</span>}
                      </div>
                      {e.annotation?.note && <div className="truncate pl-[22px] text-xs text-muted" title={e.annotation.note}>{e.annotation.note}</div>}
                    </td>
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
