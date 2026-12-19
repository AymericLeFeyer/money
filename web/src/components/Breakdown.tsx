// Une répartition : une ligne par poste (barre proportionnelle), un clic déplie le détail (par tiers ou par écriture).
import { useState } from 'react';
import { ChevronRight } from 'lucide-react';
import type { Line } from '@shared/types';
import { eur, frDate } from '@/lib/format';

export function Breakdown({ lines, color = 'var(--hud)', empty = 'Rien cette année.' }: { lines: Line[]; color?: string; empty?: string }) {
  const [open, setOpen] = useState<string | null>(null);
  if (!lines.length) return <p className="text-sm text-muted">{empty}</p>;
  const total = lines.reduce((s, l) => s + l.amount, 0);
  const max = Math.max(...lines.map((l) => Math.abs(l.amount)), 1);
  return (
    <ul className="flex flex-col gap-1">
      {lines.map((l) => {
        const can = !!l.detail?.length && !(l.detail.length === 1 && l.detail[0]!.label === l.label);
        const isOpen = open === l.key && can;
        return (
          <li key={l.key}>
            <button type="button" disabled={!can} onClick={() => setOpen(isOpen ? null : l.key)}
              className="group flex w-full flex-col gap-1 rounded-md px-2 py-1.5 text-left transition enabled:hover:bg-panel-2">
              <span className="flex w-full items-center gap-2 text-sm">
                {can && <ChevronRight size={13} className={`shrink-0 text-muted transition ${isOpen ? 'rotate-90' : ''}`} />}
                {l.date && <span className="num w-24 shrink-0 text-xs text-muted">{frDate(l.date)}</span>}
                <span className="min-w-0 flex-1 truncate text-text" title={l.label}>{l.label}</span>
                {l.count > 1 && <span className="text-xs text-faint">{l.count}×</span>}
                <span className="num shrink-0 font-medium text-text">{eur(l.amount)}</span>
                {!l.date && total > 0 && <span className="num w-10 shrink-0 text-right text-xs text-muted">{Math.round((l.amount / total) * 100)} %</span>}
              </span>
              {!l.date && (
                <span className="h-1.5 w-full overflow-hidden rounded-full bg-line-soft">
                  <span className="block h-full rounded-full" style={{ width: `${(Math.abs(l.amount) / max) * 100}%`, background: l.color ?? color }} />
                </span>
              )}
            </button>
            {isOpen && (
              <ul className="mb-1 ml-6 flex flex-col border-l border-line pl-3">
                {l.detail!.map((d) => (
                  <li key={d.key} className="flex items-center gap-2 py-0.5 text-xs">
                    <span className="min-w-0 flex-1 truncate text-muted" title={d.label}>{d.label}</span>
                    {d.count > 1 && <span className="text-faint">{d.count}×</span>}
                    <span className="num text-text">{eur(d.amount)}</span>
                  </li>
                ))}
              </ul>
            )}
          </li>
        );
      })}
    </ul>
  );
}
