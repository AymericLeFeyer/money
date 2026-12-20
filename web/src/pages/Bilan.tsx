// Le bilan de l'année : écrit par l'Analyste du QG (recap, objectif, ce qui cloche, le plan), lu ici tel quel.
import { Fragment, type ReactNode } from 'react';
import { Empty, Notice, PageHeader, Panel, Stat } from 'vibe-design';
import { useBilan } from '@/lib/queries';
import { useYear } from '@/lib/year';
import { eur0, frDate } from '@/lib/format';
import { YearPicker } from '@/components/YearPicker';

const TONE = { info: 'var(--hud)', good: '#06d6a0', warn: '#e9c46a', bad: '#ef476f' } as const;

/** **gras** seulement : le reste reste du texte. */
const rich = (s: string): ReactNode => s.split(/(\*\*[^*]+\*\*)/).map((p, i) =>
  p.startsWith('**') && p.endsWith('**') ? <strong key={i}>{p.slice(2, -2)}</strong> : <Fragment key={i}>{p}</Fragment>);

export function Bilan() {
  const [year] = useYear();
  const { data, error } = useBilan(year);
  if (error) return <Notice tone="warn">{error.message}</Notice>;
  if (!data) return <Empty>Chargement…</Empty>;
  const b = data.bilan;
  if (!b) {
    return (
      <div className="flex flex-col gap-5">
        <PageHeader kicker="Écrit par l’Analyste du QG" title="Bilan" />
        <Notice>Pas encore de bilan{year ? ` pour ${year}` : ''} : demande-le à l’Analyste dans le QG.</Notice>
      </div>
    );
  }
  const g = b.gauge, pct = g ? Math.min(100, Math.round((g.current / g.target) * 100)) : 0;
  return (
    <div className="flex flex-col gap-5">
      <PageHeader kicker={`${b.author} · mis à jour le ${frDate(b.at.slice(0, 10))}`} title={b.title}
        right={data.years.length > 1 ? <YearPicker years={data.years} current={b.year} /> : undefined} />

      {b.summary && <p className="text-base leading-relaxed opacity-90">{rich(b.summary)}</p>}

      {g && (
        <Panel title={g.label} accent={pct >= 100 ? TONE.good : TONE.warn}>
          <div className="flex flex-col gap-2">
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-2xl font-semibold">{eur0(g.current * 100)} <span className="text-sm opacity-60">/ {eur0(g.target * 100)}</span></span>
              <span className="text-lg font-semibold">{pct} %</span>
            </div>
            <div className="h-3 w-full overflow-hidden rounded-full" style={{ background: 'color-mix(in srgb, currentColor 12%, transparent)' }}>
              <div className="h-full rounded-full" style={{ width: `${pct}%`, background: pct >= 100 ? TONE.good : TONE.warn }} />
            </div>
            {g.hint && <span className="text-sm opacity-70">{rich(g.hint)}</span>}
          </div>
        </Panel>
      )}

      {b.kpis.length > 0 && (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          {b.kpis.map((k) => <Stat key={k.label} label={k.label} value={k.value} color="var(--hud)" sub={k.hint || undefined} />)}
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        {b.sections.map((s) => (
          <Panel key={s.title} title={s.title} accent={TONE[s.tone]}>
            <div className="flex flex-col gap-2 text-sm leading-relaxed">
              {s.text && <p>{rich(s.text)}</p>}
              {s.items.length > 0 && <ul className="flex list-disc flex-col gap-1.5 pl-5">{s.items.map((it, i) => <li key={i}>{rich(it)}</li>)}</ul>}
            </div>
          </Panel>
        ))}
      </div>
    </div>
  );
}
