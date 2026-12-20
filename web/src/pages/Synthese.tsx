// L'accueil : l'année en chiffres, tirée du grand livre d'Indy (seule source de vérité).
import { Link } from 'react-router';
import { Empty, Notice, PageHeader, Panel, Stat } from 'vibe-design';
import { useSummary } from '@/lib/queries';
import { useYear } from '@/lib/year';
import { ageDays, eur, eur0, frDate, monthShort } from '@/lib/format';
import { Breakdown } from '@/components/Breakdown';
import { MonthlyChart } from '@/components/MonthlyChart';
import { ImportZone } from '@/components/ImportZone';
import { YearPicker } from '@/components/YearPicker';

export function Synthese() {
  const [year] = useYear();
  const { data: s, error } = useSummary(year);
  if (error) return <Notice tone="warn">{error.message}</Notice>;
  if (!s) return <Empty>Chargement…</Empty>;
  if (!s.lastImport) {
    return (
      <div className="flex flex-col gap-5">
        <PageHeader kicker="La compta d’AyLabs" title="Money" />
        <Notice>Money lit le grand livre d’Indy : dans Indy, Comptabilité › Grand livre, exporte l’année en CSV, puis dépose le fichier ici.</Notice>
        <ImportZone />
      </div>
    );
  }
  const t = s.totals;
  const age = ageDays(s.lastImport.at);
  const ko = s.checks.filter((c) => !c.ok);
  const avg = s.recentAverage;
  return (
    <div className="flex flex-col gap-5">
      <PageHeader kicker={`Grand livre d’Indy${s.to ? ` · écritures jusqu’au ${frDate(s.to)}` : ''}`} title={`Synthèse ${s.year}`}
        right={<YearPicker years={s.years} current={s.year} />} />

      {age > 7 && <Notice tone="warn" action={<Link to="/import" className="btn">Importer</Link>}>Dernier import il y a {age} jours : exporte le grand livre d’Indy et dépose-le dans Money.</Notice>}
      {ko.length > 0 && <Notice tone="warn" action={<Link to="/import" className="btn">Voir</Link>}>Écart avec les totaux d’Indy sur {ko.map((c) => c.label).join(', ')}.</Notice>}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 2xl:grid-cols-7">
        <Stat label="Recettes" value={eur0(t.recettes)} color="#06d6a0" sub={`${s.sources.reduce((n, l) => n + l.count, 0)} encaissements`} />
        <Stat label="Par mois" value={eur0(avg.monthly)} color="#06d6a0"
          sub={`moyenne ${monthShort(avg.from)} – ${monthShort(avg.to)}${avg.from.slice(0, 4) !== avg.to.slice(0, 4) ? ` ${avg.to.slice(0, 4)}` : ''}`} />
        <Stat label="Dépenses" value={eur0(t.charges)} color="#8d99ae" sub="frais, loyers, abonnements…" />
        <Stat label="URSSAF" value={eur0(t.urssaf)} color="#e9c46a" sub={`${String(t.urssafRate).replace('.', ',')} % des recettes`} />
        <Stat label="Résultat" value={eur0(t.resultat)} color="var(--hud)" sub={`dont ${eur0(t.autresProduits)} de produits reçus`} />
        <Stat label="Prélèvements perso" value={eur0(t.prelevements)} color="#ef476f" sub="virements vers ton compte" />
        <Stat label="Banque pro" value={eur(t.bank)} color="var(--hud)" sub={`${eur0(t.bankOpening)} au 1er janvier`} />
      </div>

      <Panel title="Mois par mois" accent="var(--hud)">
        <MonthlyChart months={s.months} />
      </Panel>

      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title="Recettes par source" accent="#06d6a0" right={<span className="num text-sm text-muted">{eur(t.recettes)}</span>}>
          <Breakdown lines={s.sources} />
        </Panel>
        <Panel title="Dépenses par poste" accent="#8d99ae" right={
          <span className="flex items-center gap-2">
            {s.aRelier.count > 0 && (
              <Link to={`/ecritures?annee=${s.year}&relier=1`} title={`${eur(s.aRelier.amount)} de dépenses à relier`}
                className="rounded border border-warn/50 bg-warn/10 px-1.5 py-px text-[11px] text-warn hover:underline">
                {s.aRelier.count} à relier
              </Link>
            )}
            <span className="num text-sm text-muted">{eur(t.charges)}</span>
          </span>}>
          <Breakdown lines={s.charges} color="#8d99ae" empty="Aucune dépense cette année." />
        </Panel>
        <Panel title="Cotisations URSSAF" accent="#e9c46a" right={<span className="num text-sm text-muted">{eur(t.urssaf)}</span>}>
          <Breakdown lines={s.urssaf} empty="Aucune cotisation cette année." />
        </Panel>
        <Panel title="Prélèvements personnels" accent="#ef476f" right={<span className="num text-sm text-muted">{eur(t.prelevements)}</span>}>
          <Breakdown lines={s.prelevements} empty="Aucun prélèvement cette année." />
        </Panel>
        <Panel title="Autres produits" accent="#9b5de5" right={<span className="num text-sm text-muted">{eur(t.autresProduits)}</span>}>
          <p className="mb-2 text-xs text-muted">Produits reçus pour les tests (compte 710), passés par le compte de l’exploitant : ils comptent dans le résultat, pas dans la banque.</p>
          <Breakdown lines={s.autresProduits} color="#9b5de5" empty="Rien cette année." />
        </Panel>
        <Panel title="Hors banque pro" accent="var(--faint)" right={<span className="num text-sm text-muted">{eur(t.exploitant)}</span>}>
          <p className="text-sm text-muted">
            Compte de l’exploitant (108000) : ce qui est passé par ton compte perso plutôt que par la banque pro (produits reçus,
            recettes versées ailleurs). C’est pour ça que recettes − dépenses ≠ variation de la banque.
          </p>
          <p className="mt-3 text-xs text-faint">
            Contrôle : {s.checks.length - ko.length}/{s.checks.length} postes identiques au centime aux « Totaux du poste » d’Indy.{' '}
            <Link to={`/ecritures?annee=${s.year}`} className="text-hud hover:underline">Voir les écritures</Link>
          </p>
        </Panel>
      </div>
    </div>
  );
}
