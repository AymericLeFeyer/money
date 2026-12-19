// L'année mois par mois : recettes empilées par source au-dessus de l'axe, charges et URSSAF en dessous,
// et le solde de la banque pro en ligne. Survol d'un mois : le détail.
import { useTip, useWidth } from 'vibe-design';
import { ALL_SOURCES } from '@shared/ledger';
import type { Month } from '@shared/types';
import { eur, eur0, monthLong, monthShort } from '@/lib/format';

const CHARGES = '#8d99ae', URSSAF = '#e9c46a', BANK = 'var(--hud)';
const H = 260, PAD = { top: 14, bottom: 22, left: 8, right: 8 };

export function MonthlyChart({ months }: { months: Month[] }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const tip = useTip();
  if (!months.length) return null;
  const up = Math.max(1, ...months.map((m) => m.recettes), ...months.map((m) => m.bank));
  const down = Math.max(1, ...months.map((m) => m.charges + m.urssaf));
  const inner = H - PAD.top - PAD.bottom;
  const zero = PAD.top + inner * (up / (up + down));
  const scale = inner / (up + down);
  const w = Math.max(0, width - PAD.left - PAD.right);
  const slot = w / months.length, bar = Math.min(34, slot * 0.62);
  const x = (i: number) => PAD.left + slot * i + slot / 2;
  const bankPts = months.map((m, i) => `${x(i)},${zero - Math.max(0, m.bank) * scale}`).join(' ');

  const body = (m: Month) => (
    <div className="flex min-w-48 flex-col gap-0.5">
      <div className="label !text-text first-letter:uppercase">{monthLong(m.month)}</div>
      {ALL_SOURCES.filter((s) => m.sources[s.id]).map((s) => (
        <Row key={s.id} color={s.color} label={s.label} v={m.sources[s.id]!} />
      ))}
      <Row label="Recettes" v={m.recettes} strong />
      {m.charges > 0 && <Row color={CHARGES} label="Charges" v={-m.charges} />}
      {m.urssaf > 0 && <Row color={URSSAF} label="URSSAF" v={-m.urssaf} />}
      {m.prelevements > 0 && <Row label="Prélèvements perso" v={-m.prelevements} />}
      <Row color={BANK} label="Banque fin de mois" v={m.bank} strong />
    </div>
  );

  return (
    <div ref={ref} className="w-full">
      <div ref={tip.box} className="relative" onPointerLeave={tip.hide}>
        {width > 0 && (
          <svg width={width} height={H} role="img" aria-label="Recettes, charges et solde de la banque, mois par mois">
            <line x1={PAD.left} x2={width - PAD.right} y1={zero} y2={zero} stroke="var(--line)" />
            {months.map((m, i) => {
              let top = zero;
              const stack = ALL_SOURCES.filter((s) => m.sources[s.id]! > 0).map((s) => {
                const h = m.sources[s.id]! * scale; top -= h;
                return <rect key={s.id} x={x(i) - bar / 2} y={top} width={bar} height={h} fill={s.color} opacity={0.85} />;
              });
              const ch = m.charges * scale, ur = m.urssaf * scale;
              return (
                <g key={m.month}>
                  {stack}
                  <rect x={x(i) - bar / 2} y={zero} width={bar} height={ch} fill={CHARGES} opacity={0.75} />
                  <rect x={x(i) - bar / 2} y={zero + ch} width={bar} height={ur} fill={URSSAF} opacity={0.85} />
                  <text x={x(i)} y={H - 6} textAnchor="middle" className="fill-muted text-[10px]">{monthShort(m.month)}</text>
                  <rect x={x(i) - slot / 2} y={0} width={slot} height={H} fill="transparent" onPointerMove={(e) => tip.show(e, body(m))} />
                </g>
              );
            })}
            <polyline points={bankPts} fill="none" stroke={BANK} strokeWidth={2} pointerEvents="none" />
            {months.map((m, i) => <circle key={m.month} cx={x(i)} cy={zero - Math.max(0, m.bank) * scale} r={2.5} fill={BANK} pointerEvents="none" />)}
          </svg>
        )}
        {tip.node}
      </div>
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
        {ALL_SOURCES.filter((s) => months.some((m) => m.sources[s.id])).map((s) => <Key key={s.id} color={s.color} label={s.label} />)}
        <Key color={CHARGES} label="Charges" /><Key color={URSSAF} label="URSSAF" /><Key color={BANK} label="Solde banque" line />
        <span className="ml-auto">Recettes au-dessus de l’axe, dépenses en dessous · max {eur0(up)}</span>
      </div>
    </div>
  );
}

function Row({ label, v, color, strong }: { label: string; v: number; color?: string; strong?: boolean }) {
  return (
    <div className={`flex items-center gap-2 ${strong ? 'font-semibold text-text' : 'text-muted'}`}>
      {color ? <span className="h-2 w-2 rounded-sm" style={{ background: color }} /> : <span className="w-2" />}
      <span>{label}</span><span className="num ml-auto pl-4">{eur(v)}</span>
    </div>
  );
}
const Key = ({ color, label, line }: { color: string; label: string; line?: boolean }) => (
  <span className="flex items-center gap-1.5"><span className={line ? 'h-0.5 w-3' : 'h-2 w-2 rounded-sm'} style={{ background: color }} />{label}</span>
);
