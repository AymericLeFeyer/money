import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { AnnotatedEntry, Annotation, ImportResult, Summary } from '@shared/types';
import { api } from './api';

export const useSummary = (year: string | null) =>
  useQuery({ queryKey: ['summary', year], queryFn: () => api<Summary>(`/api/summary${year ? `?year=${year}` : ''}`) });
export const useEntries = (year: string | null, account: string, q: string, relier = false) =>
  useQuery({
    queryKey: ['entries', year, account, q, relier],
    queryFn: () => api<AnnotatedEntry[]>(`/api/entries?${new URLSearchParams({ ...(year ? { year } : {}), ...(account ? { account } : {}), ...(q ? { q } : {}), ...(relier ? { relier: '1' } : {}) })}`),
  });

/** Marque ou démarque une écriture « à relier », avec une note. */
export function useAnnotate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...b }: { id: string; toLink: boolean; note: string }) =>
      api<{ id: string; annotation: Annotation | null }>(`/api/entries/${id}/annotation`, 'PUT', b),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['entries'] }); qc.invalidateQueries({ queryKey: ['summary'] }); },
  });
}
export const useImports = () => useQuery({ queryKey: ['imports'], queryFn: () => api<ImportResult[]>('/api/imports') });

export function useImport() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (b: { fileName: string; content: string }) => api<ImportResult>('/api/import', 'POST', b),
    onSuccess: () => qc.invalidateQueries(),
  });
}

/** Lit un fichier déposé : UTF-8, ou Windows-1252 si des caractères ne passent pas (export Excel). */
export async function readCsv(file: File): Promise<string> {
  const buf = await file.arrayBuffer();
  const utf8 = new TextDecoder('utf-8').decode(buf);
  return utf8.includes('�') ? new TextDecoder('windows-1252').decode(buf) : utf8;
}
export const useBilan = (year: string | null) =>
  useQuery({ queryKey: ['bilan', year], queryFn: () => api<{ years: string[]; bilan: import('@shared/types').Bilan | null }>(`/api/bilan${year ? `?year=${year}` : ''}`) });
