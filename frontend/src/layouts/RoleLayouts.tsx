import type { ReactNode } from 'react';
import { ADMIN_NAV, CLIENT_NAV } from './navigation';
import { AppShell } from './shell/AppShell';

interface ClientLayoutProps {
  /** Ações extras do topbar; quem monta as rotas decide (layouts/ não importa de modules/). */
  topbarActions?: ReactNode;
}

// Itens da sidebar: layouts/navigation.ts (cada tela nova adiciona o seu, na ordem do SPEC §5/§6).
export const ClientLayout = ({ topbarActions }: ClientLayoutProps) => (
  <AppShell nav={CLIENT_NAV} obraRoute="/cliente/obras/:obraId/*" topbarActions={topbarActions} />
);
export const AdminLayout = () => <AppShell nav={ADMIN_NAV} obraRoute="/admin/obras/:obraId/*" />;
