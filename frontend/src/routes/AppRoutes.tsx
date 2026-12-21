import { Navigate, Route, Routes } from 'react-router-dom';
import { homePathFor } from '@/auth/homePath';
import { useAuth } from '@/auth/useAuth';
import { LoginPage } from '@/modules/auth/LoginPage';
import { ADMIN_ROLES, CLIENT_ROLES, MASTER_ROLES } from '@/auth/roles';
import { AdministracaoPage } from '@/modules/administracao/pages/AdministracaoPage';
import { ContratosPage } from '@/modules/contratos/pages/ContratosPage';
import { ContratosAdminPage } from '@/modules/contratos-admin/pages/ContratosAdminPage';
import { CronogramaPage } from '@/modules/cronograma/pages/CronogramaPage';
import { DashboardClientePage } from '@/modules/dashboard/pages/DashboardClientePage';
import { ComparativoPage } from '@/modules/dashboard-admin/pages/ComparativoPage';
import { DashboardAdminPage } from '@/modules/dashboard-admin/pages/DashboardAdminPage';
import { EstoquePage } from '@/modules/estoque/pages/EstoquePage';
import { FornecedoresPage } from '@/modules/fornecedores/pages/FornecedoresPage';
import { GanttEditavelPage } from '@/modules/etapas-admin/pages/GanttEditavelPage';
import { FechamentoDetalhePage } from '@/modules/fechamento/pages/FechamentoDetalhePage';
import { FechamentoPage } from '@/modules/fechamento/pages/FechamentoPage';
import { FinanceiroAdminPage } from '@/modules/financeiro-admin/pages/FinanceiroAdminPage';
import { FinanceiroPage } from '@/modules/financeiro/pages/FinanceiroPage';
import { HistoricoPage } from '@/modules/historico/pages/HistoricoPage';
import { KpisPage } from '@/modules/kpis/pages/KpisPage';
import { MedicaoAdminDetalhePage } from '@/modules/medicoes-admin/pages/MedicaoAdminDetalhePage';
import { MedicoesAdminPage } from '@/modules/medicoes-admin/pages/MedicoesAdminPage';
import { NotificacoesBell } from '@/modules/notificacoes/components/NotificacoesBell';
import { NotificarClientePage } from '@/modules/notificar-cliente/pages/NotificarClientePage';
import { ObraHubAdminPage } from '@/modules/obras/pages/ObraHubAdminPage';
import { ObraHubPage } from '@/modules/obras/pages/ObraHubPage';
import { PipelinePage } from '@/modules/pipeline/pages/PipelinePage';
import { PrestadoresPage } from '@/modules/prestadores/pages/PrestadoresPage';
import { ProjetosPage } from '@/modules/projetos/pages/ProjetosPage';
import { ProximasAcoesPage } from '@/modules/proximas-acoes/pages/ProximasAcoesPage';
import { ProjetosAdminPage } from '@/modules/projetos-admin/pages/ProjetosAdminPage';
import { RdoAdminPage } from '@/modules/rdo/pages/RdoAdminPage';
import { RentabilidadePage } from '@/modules/rentabilidade/pages/RentabilidadePage';
import { RelatorioFotograficoPage } from '@/modules/relatorio-fotografico/pages/RelatorioFotograficoPage';
import { RelatorioFotograficoDetalheAdminPage } from '@/modules/relatorio-fotografico-admin/pages/RelatorioFotograficoDetalheAdminPage';
import { RelatoriosFotograficosAdminPage } from '@/modules/relatorio-fotografico-admin/pages/RelatoriosFotograficosAdminPage';
import { RelatorioAdminDetalhePage } from '@/modules/relatorio-mensal-admin/pages/RelatorioAdminDetalhePage';
import { RelatorioAdminListaPage } from '@/modules/relatorio-mensal-admin/pages/RelatorioAdminListaPage';
import { RelatorioAdminNovoPage } from '@/modules/relatorio-mensal-admin/pages/RelatorioAdminNovoPage';
import { GerarRelatorioConsolidado } from '@/modules/relatorio-consolidado/components/GerarRelatorioConsolidado';
import { RelatorioMensalPage } from '@/modules/relatorio-mensal/pages/RelatorioMensalPage';
import { UsuariosAdminPage } from '@/modules/usuarios-admin/pages/UsuariosAdminPage';
import { AdminLayout, ClientLayout } from '@/layouts/RoleLayouts';
import { ForbiddenPage, NotFoundPage } from './pages';
import { ProtectedRoute } from './ProtectedRoute';

const RootRedirect = () => {
  const { session } = useAuth();
  return <Navigate to={session ? homePathFor(session.role) : '/login'} replace />;
};

export const AppRoutes = () => {
  return (
    <Routes>
      <Route path="/" element={<RootRedirect />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/sem-permissao" element={<ForbiddenPage />} />

      {/* Visao CLIENTE (SPEC §5) */}
      <Route element={<ProtectedRoute allow={CLIENT_ROLES} />}>
        <Route element={<ClientLayout topbarActions={<NotificacoesBell />} />}>
          <Route
            path="/cliente"
            element={
              <ObraHubPage
                obraPath={(id) => `/cliente/obras/${id}`}
                title="Suas obras"
                emptyMessage="Nenhuma obra vinculada à sua conta ainda. Fale com a Khaz Engenharia."
              />
            }
          />
          <Route path="/cliente/obras/:obraId" element={<DashboardClientePage />} />
          <Route path="/cliente/obras/:obraId/cronograma" element={<CronogramaPage />} />
          <Route
            path="/cliente/obras/:obraId/fechamento"
            element={<FechamentoPage medicaoPath={(obraId, id) => `/cliente/obras/${obraId}/fechamento/${id}`} />}
          />
          <Route
            path="/cliente/obras/:obraId/fechamento/:medicaoId"
            element={<FechamentoDetalhePage listaPath={(obraId) => `/cliente/obras/${obraId}/fechamento`} />}
          />
          <Route path="/cliente/obras/:obraId/financeiro" element={<FinanceiroPage />} />
          <Route path="/cliente/obras/:obraId/contratos" element={<ContratosPage />} />
          <Route path="/cliente/obras/:obraId/projetos" element={<ProjetosPage />} />
          <Route path="/cliente/obras/:obraId/relatorio-fotografico" element={<RelatorioFotograficoPage />} />
          <Route path="/cliente/obras/:obraId/relatorio-mensal" element={<RelatorioMensalPage />} />
        </Route>
      </Route>

      {/* Visao ADMIN / MASTER (SPEC §6) */}
      <Route element={<ProtectedRoute allow={ADMIN_ROLES} />}>
        <Route element={<AdminLayout />}>
          <Route
            path="/admin"
            element={
              <ObraHubAdminPage
                obraPath={(id) => `/admin/obras/${id}`}
                title="Meus projetos"
                description="Selecione uma obra para trabalhar."
                emptyMessage="Nenhuma obra cadastrada ainda."
              />
            }
          />
          <Route
            path="/admin/obras/:obraId"
            element={<DashboardAdminPage renderAcoes={(obraId) => <GerarRelatorioConsolidado obraId={obraId} />} />}
          />
          <Route path="/admin/obras/:obraId/proximas-acoes" element={<ProximasAcoesPage />} />
          <Route path="/admin/obras/:obraId/cronograma" element={<CronogramaPage mostrarCurvaS />} />
          <Route path="/admin/obras/:obraId/gantt" element={<GanttEditavelPage />} />
          {/* RDO (SPEC §6 item 6): Admin e Master; o backend exige AdminOrMaster. Nunca na visão cliente. */}
          <Route path="/admin/obras/:obraId/rdo" element={<RdoAdminPage />} />
          <Route path="/admin/obras/:obraId/medicoes" element={<MedicoesAdminPage />} />
          <Route path="/admin/obras/:obraId/medicoes/:medicaoId" element={<MedicaoAdminDetalhePage />} />
          <Route path="/admin/obras/:obraId/financeiro" element={<FinanceiroAdminPage />} />
          <Route path="/admin/obras/:obraId/contratos" element={<ContratosAdminPage />} />
          {/* Rentabilidade (SPEC §6 item 10): Admin e Master; o backend exige AdminOrMaster. Nunca na visão cliente. */}
          <Route path="/admin/obras/:obraId/rentabilidade" element={<RentabilidadePage />} />
          {/* KPIs (SPEC §6 item 19): Admin e Master; o backend exige AdminOrMaster. Nunca na visão cliente. */}
          <Route path="/admin/obras/:obraId/kpis" element={<KpisPage />} />
          <Route path="/admin/obras/:obraId/relatorio-fotografico" element={<RelatoriosFotograficosAdminPage />} />
          <Route
            path="/admin/obras/:obraId/relatorio-fotografico/:relatorioId"
            element={<RelatorioFotograficoDetalheAdminPage />}
          />
          <Route path="/admin/obras/:obraId/projetos" element={<ProjetosAdminPage />} />
          <Route path="/admin/obras/:obraId/relatorio-ao-cliente" element={<RelatorioAdminListaPage />} />
          <Route path="/admin/obras/:obraId/relatorio-ao-cliente/novo" element={<RelatorioAdminNovoPage />} />
          <Route
            path="/admin/obras/:obraId/relatorio-ao-cliente/:relatorioId"
            element={<RelatorioAdminDetalhePage />}
          />
          <Route path="/admin/obras/:obraId/notificar-cliente" element={<NotificarClientePage />} />
          <Route path="/admin/obras/:obraId/estoque" element={<EstoquePage />} />
          <Route path="/admin/obras/:obraId/prestadores" element={<PrestadoresPage />} />

          {/* Empresa (SPEC §6 item 2, Comparativo entre obras): Admin e Master. O backend exige AdminOrMaster. */}
          <Route path="/admin/comparativo" element={<ComparativoPage />} />

          {/* Empresa (SPEC §6 item 15): Admin e Master. O backend exige AdminOrMaster. */}
          <Route path="/admin/fornecedores" element={<FornecedoresPage />} />

          {/* Empresa (SPEC §6 item 18): Admin e Master. O backend exige AdminOrMaster. */}
          <Route path="/admin/pipeline" element={<PipelinePage />} />

          {/* Empresa (SPEC §6 item 21): Admin e Master. O backend exige AdminOrMaster. */}
          <Route path="/admin/administracao" element={<AdministracaoPage />} />

          {/* Só Master (SPEC §6 item 20): Admin cai em /sem-permissao. O backend também exige MasterOnly. */}
          <Route element={<ProtectedRoute allow={MASTER_ROLES} />}>
            <Route path="/admin/usuarios" element={<UsuariosAdminPage />} />
            {/* Histórico/Log (SPEC §6 item 22): só Master; o backend também exige MasterOnly. */}
            <Route path="/admin/historico" element={<HistoricoPage />} />
          </Route>
        </Route>
      </Route>

      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
};
