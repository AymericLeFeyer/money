// L'import hebdomadaire : déposer le grand livre, voir ce qui a changé, et le contrôle contre les totaux d'Indy.
import { CheckCircle2, XCircle } from 'lucide-react';
import { Notice, PageHeader, Panel } from 'vibe-design';
import { useImports, useSummary } from '@/lib/queries';
import { eur, frDate } from '@/lib/format';
import { ImportZone, importMessage } from '@/components/ImportZone';

export function Import() {
  const { data: imports } = useImports();
  const { data: s } = useSummary(null);
  return (
    <div className="flex flex-col gap-5">
      <PageHeader kicker="Chaque semaine" title="Importer le grand livre" />
      <Notice>
        Dans Indy : <b>Comptabilité › Grand livre</b>, période = l’année en cours (du 1er janvier à aujourd’hui), export <b>CSV</b>.
        Dépose le fichier ci-dessous (ou dans <code>~/Documents/Indy</code> : le QG l’envoie tout seul). Indy reste la seule source de vérité :
        les écritures de l’année sont remplacées par celles du fichier, une correction faite dans Indy se retrouve donc ici.
      </Notice>
      <ImportZone />

      {s && s.checks.length > 0 && (
        <Panel title={`Contrôle ${s.year} : sommes en base contre « Totaux du poste » d’Indy`} accent="var(--good)">
          <div className="-mx-4 overflow-x-auto">
            <table className="w-full min-w-[560px] text-sm">
              <thead><tr className="label text-left">
                <th className="px-4 py-1.5 font-normal">Compte</th><th className="px-2 text-right font-normal">Débit</th>
                <th className="px-2 text-right font-normal">Crédit</th><th className="px-4 text-right font-normal">Solde</th><th className="pr-4" />
              </tr></thead>
              <tbody>
                {s.checks.map((c) => (
                  <tr key={c.account} className="border-t border-line-soft">
                    <td className="px-4 py-1.5"><span className="text-xs text-muted">{c.account}</span> <span className="text-text">{c.label}</span></td>
                    <td className="num px-2 text-right">{eur(c.computed.debit)}</td>
                    <td className="num px-2 text-right">{eur(c.computed.credit)}</td>
                    <td className="num px-4 text-right">{eur(c.computed.debit - c.computed.credit)}</td>
                    <td className="pr-4" title={c.ok ? 'Identique à Indy' : `Indy : débit ${eur(c.indy.debit)}, crédit ${eur(c.indy.credit)}`}>
                      {c.ok ? <CheckCircle2 size={15} className="text-good" /> : <XCircle size={15} className="text-bad" />}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}

      <Panel title="Imports">
        {!imports?.length ? <p className="text-sm text-muted">Aucun import pour l’instant.</p> : (
          <ul className="flex flex-col">
            {imports.map((i) => (
              <li key={i.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 border-t border-line-soft py-2 text-sm first:border-0">
                <span className="num text-muted">{new Date(i.at).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' })}</span>
                <span className="text-text">{i.fileName}</span>
                <span className="text-xs text-faint">{i.by === 'qg' ? 'envoyé par le QG' : 'déposé ici'} · {frDate(i.from)} → {frDate(i.to)}</span>
                <span className="w-full text-xs text-muted">
                  {importMessage(i)}{i.partial ? ' Export partiel : seule sa période a été remplacée.' : ''}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
