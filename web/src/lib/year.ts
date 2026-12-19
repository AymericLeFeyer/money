// L'année affichée, dans l'adresse (?annee=2026) : partagée par toutes les pages.
import { useSearchParams } from 'react-router';
export function useYear(): [string | null, (y: string) => void] {
  const [params, setParams] = useSearchParams();
  const y = params.get('annee');
  return [y && /^\d{4}$/.test(y) ? y : null, (v) => setParams((p) => { p.set('annee', v); return p; })];
}
