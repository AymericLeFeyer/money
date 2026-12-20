// Le cadre de Vibe Design et les pages.
import { useEffect } from 'react';
import { Route, Routes, useLocation } from 'react-router';
import { LayoutDashboard, ListOrdered, Target, Upload } from 'lucide-react';
import { AppShell, SidebarSection, StatusRow, type NavItem } from 'vibe-design';
import { useSummary } from '@/lib/queries';
import { ageDays, eur } from '@/lib/format';
import { Synthese } from '@/pages/Synthese';
import { Ecritures } from '@/pages/Ecritures';
import { Import } from '@/pages/Import';
import { Bilan } from '@/pages/Bilan';

const nav: NavItem[] = [
  { to: '/', label: 'Synthèse', icon: LayoutDashboard, end: true },
  { to: '/bilan', label: 'Bilan', icon: Target },
  { to: '/ecritures', label: 'Écritures', icon: ListOrdered },
  { to: '/import', label: 'Importer', icon: Upload },
];

export function App() {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  const { data: s } = useSummary(null);
  const age = s?.lastImport ? ageDays(s.lastImport.at) : null;
  const ko = s?.checks.filter((c) => !c.ok).length ?? 0;
  const status = (
    <SidebarSection title="État">
      <StatusRow label="Dernier import" value={!s ? '…' : age === null ? 'aucun' : age === 0 ? 'aujourd’hui' : `il y a ${age} j`}
        tone={age === null ? 'off' : age > 7 ? 'warn' : 'good'} />
      <StatusRow label="Banque pro" value={s ? eur(s.totals.bank) : '…'} tone="info" />
      <StatusRow label="Contrôle Indy" value={!s?.checks.length ? '—' : ko ? `${ko} écart${ko > 1 ? 's' : ''}` : 'au centime'}
        tone={!s?.checks.length ? 'off' : ko ? 'warn' : 'good'} />
    </SidebarSection>
  );
  return (
    <AppShell brand={{ name: 'Money', tagline: 'la compta d’AyLabs', icon: '/icon.svg' }} nav={nav} sidebar={status}>
      <Routes>
        <Route path="/" element={<Synthese />} />
        <Route path="/bilan" element={<Bilan />} />
        <Route path="/ecritures" element={<Ecritures />} />
        <Route path="/import" element={<Import />} />
        <Route path="*" element={<Synthese />} />
      </Routes>
    </AppShell>
  );
}
