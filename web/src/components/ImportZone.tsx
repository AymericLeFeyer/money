// Dépose le grand livre exporté d'Indy (CSV) : glisser-déposer ou choix du fichier. Réimporter le même fichier ne change rien.
import { useRef, useState } from 'react';
import { Upload } from 'lucide-react';
import { toast } from 'sonner';
import { cx } from 'vibe-design';
import type { ImportResult } from '@shared/types';
import { readCsv, useImport } from '@/lib/queries';

export function importMessage(r: ImportResult): string {
  if (r.unchanged) return `Rien de neuf : les ${r.entries} écritures étaient déjà là.`;
  return `${r.entries} écritures lues : ${r.added} nouvelle${r.added > 1 ? 's' : ''}${r.removed ? `, ${r.removed} retirée${r.removed > 1 ? 's' : ''} (corrigées ou supprimées dans Indy)` : ''}.`;
}

export function ImportZone({ onDone }: { onDone?: (r: ImportResult) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const imp = useImport();
  const send = async (file: File | undefined) => {
    if (!file) return;
    try {
      const r = await imp.mutateAsync({ fileName: file.name, content: await readCsv(file) });
      toast.success(importMessage(r));
      onDone?.(r);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      if (input.current) input.current.value = '';
    }
  };
  return (
    <label
      onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); void send(e.dataTransfer.files[0]); }}
      className={cx('flex cursor-pointer flex-col items-center gap-2 rounded-xl border border-dashed px-4 py-8 text-center transition',
        over ? 'border-hud bg-hud-soft' : 'border-line hover:border-hud/60 hover:bg-panel-2', imp.isPending && 'pointer-events-none opacity-60')}>
      <Upload size={26} className="text-hud" />
      <span className="font-medium text-text">{imp.isPending ? 'Import en cours…' : 'Dépose ici le grand livre exporté d’Indy'}</span>
      <span className="text-xs text-muted">CSV « grand-livre_AAAA.csv » · chaque semaine, le même export de l’année : rien n’est compté deux fois</span>
      <input ref={input} type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => void send(e.target.files?.[0])} />
    </label>
  );
}
