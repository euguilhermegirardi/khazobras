import {
  BellRing,
  Building2,
  CalendarDays,
  Camera,
  ChartNoAxesGantt,
  ClipboardList,
  FileSignature,
  FileText,
  FolderOpen,
  Funnel,
  Gauge,
  HardHat,
  History,
  LayoutDashboard,
  LayoutGrid,
  ListChecks,
  type LucideIcon,
  Package,
  Ruler,
  Scale,
  Settings,
  TrendingUp,
  Truck,
  Users,
  Wallet,
} from 'lucide-react';
import { MASTER_ROLES } from '@/auth/roles';
import type { Role } from '@/interfaces/auth';

/**
 * Itens da sidebar por visão. Ordem e nomes: SPEC §5 (cliente) e §6 (admin).
 * Cada tela nova adiciona o seu item aqui, na posição do SPEC (só telas que já existem).
 * Estrutura visual (blocos obra/empresa): docs/design/capturas/dashboard.png.
 */
export interface NavItem {
  label: string;
  /** Caminho; `:obraId` é trocado pela obra aberta. */
  to: string;
  icon: LucideIcon;
  /** Marca ativo só no caminho exato (para a "home" de um bloco). */
  end?: boolean;
  /** Papéis que veem o item; sem a lista, todos os papéis da visão. Só reflete o backend, não é controle de acesso. */
  roles?: readonly Role[];
}

export interface NavConfig {
  /** Item fixo do topo (Hub). */
  hub: NavItem;
  /** Bloco azul: telas da obra aberta (só aparece com uma obra aberta). */
  obra: NavItem[];
  /** Bloco verde: gestão da empresa (só admin/master). */
  empresa: NavItem[];
}

export const CLIENT_NAV: NavConfig = {
  hub: { label: 'Minhas obras', to: '/cliente', icon: LayoutGrid, end: true },
  obra: [
    { label: 'Dashboard', to: '/cliente/obras/:obraId', icon: LayoutDashboard, end: true },
    { label: 'Cronograma', to: '/cliente/obras/:obraId/cronograma', icon: CalendarDays },
    { label: 'Fechamento', to: '/cliente/obras/:obraId/fechamento', icon: Ruler },
    { label: 'Financeiro', to: '/cliente/obras/:obraId/financeiro', icon: Wallet },
    { label: 'Contratos', to: '/cliente/obras/:obraId/contratos', icon: FileSignature },
    { label: 'Relatório fotográfico', to: '/cliente/obras/:obraId/relatorio-fotografico', icon: Camera },
    { label: 'Relatório mensal', to: '/cliente/obras/:obraId/relatorio-mensal', icon: FileText },
    { label: 'Projetos', to: '/cliente/obras/:obraId/projetos', icon: FolderOpen },
  ],
  empresa: [],
};

export const ADMIN_NAV: NavConfig = {
  hub: { label: 'Meus projetos', to: '/admin', icon: LayoutGrid, end: true },
  obra: [
    { label: 'Dashboard', to: '/admin/obras/:obraId', icon: LayoutDashboard, end: true },
    { label: 'Próximas ações', to: '/admin/obras/:obraId/proximas-acoes', icon: ListChecks },
    { label: 'Cronograma', to: '/admin/obras/:obraId/cronograma', icon: CalendarDays },
    { label: 'Gantt editável', to: '/admin/obras/:obraId/gantt', icon: ChartNoAxesGantt },
    { label: 'RDO', to: '/admin/obras/:obraId/rdo', icon: ClipboardList },
    { label: 'Medições', to: '/admin/obras/:obraId/medicoes', icon: Ruler },
    { label: 'Financeiro', to: '/admin/obras/:obraId/financeiro', icon: Wallet },
    { label: 'Contratos', to: '/admin/obras/:obraId/contratos', icon: FileSignature },
    { label: 'Rentabilidade', to: '/admin/obras/:obraId/rentabilidade', icon: TrendingUp },
    { label: 'KPIs', to: '/admin/obras/:obraId/kpis', icon: Gauge },
    { label: 'Relatório fotográfico', to: '/admin/obras/:obraId/relatorio-fotografico', icon: Camera },
    { label: 'Projetos', to: '/admin/obras/:obraId/projetos', icon: FolderOpen },
    { label: 'Relatório ao cliente', to: '/admin/obras/:obraId/relatorio-ao-cliente', icon: FileText },
    { label: 'Notificar cliente', to: '/admin/obras/:obraId/notificar-cliente', icon: BellRing },
    { label: 'Estoque', to: '/admin/obras/:obraId/estoque', icon: Package },
    { label: 'Prestadores', to: '/admin/obras/:obraId/prestadores', icon: HardHat },
  ],
  // Ordem do SPEC §6: Comparativo entre obras (parte do item 2, Dashboard), Fornecedores 15, Pipeline 18, Gestão de usuários 20, Administração 21, Histórico 22
  // (Estoque 16 e Prestadores 17 ficam no bloco da obra).
  // Fornecedores, Pipeline e Administração são de Admin e Master; Gestão de usuários e Histórico, só do Master.
  empresa: [
    { label: 'Comparativo entre obras', to: '/admin/comparativo', icon: Scale },
    { label: 'Fornecedores', to: '/admin/fornecedores', icon: Truck },
    { label: 'Pipeline', to: '/admin/pipeline', icon: Funnel },
    { label: 'Gestão de usuários', to: '/admin/usuarios', icon: Users, roles: MASTER_ROLES },
    { label: 'Administração', to: '/admin/administracao', icon: Settings },
    { label: 'Histórico', to: '/admin/historico', icon: History, roles: MASTER_ROLES },
  ],
};

export const EMPRESA = { nome: 'Khaz Engenharia', sub: 'Gestão geral', icon: Building2 };
