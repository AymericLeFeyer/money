import { Segmented } from 'vibe-design';
import { useYear } from '@/lib/year';

export function YearPicker({ years, current }: { years: string[]; current: string }) {
  const [, setYear] = useYear();
  if (years.length < 2) return null;
  return <Segmented label="Année" options={years.map((y) => ({ value: y, label: y }))} value={current} onChange={(v) => setYear(String(v))} />;
}
