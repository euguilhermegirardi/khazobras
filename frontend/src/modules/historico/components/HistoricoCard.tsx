import { CircleAlert, History } from 'lucide-react';
import { useState } from 'react';
import { ErrorState } from '@/components/ErrorState';
import { Pagination } from '@/components/Pagination';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useValorComAtraso } from '@/hooks/useValorComAtraso';
import type { AuditoriaFiltros, RegistroAuditoria } from '@/interfaces/auditoria';
import { ApiError } from '@/services/apiClient';
import { BUSCA_DEBOUNCE_MS, FILTRO_TODAS, HISTORICO_PAGE_SIZE } from '../constants';
import { separarErros, validarPeriodo, type CampoFormulario } from '../filtros';
import { useAuditoria, useOpcoesAuditoria } from '../hooks';
import { HistoricoDetalhesDialog } from './HistoricoDetalhesDialog';
import { HistoricoFiltros } from './HistoricoFiltros';
import { HistoricoTabela } from './HistoricoTabela';

const MENSAGEM_ERRO = 'Não foi possível carregar o histórico.';
const MENSAGEM_SEM_PERMISSAO = 'Você não tem permissão para ver o histórico. Ele é exclusivo do usuário Master.';
const MENSAGEM_OPCOES =
  'Não foi possível carregar as opções de ação e entidade. Os filtros por ação e entidade ficam indisponíveis por enquanto; a busca e o período continuam funcionando.';

/** Página atual vale só para a combinação de filtros em que foi escolhida: mudou o filtro, volta à página 0. */
interface Pagina {
  chave: string;
  index: number;
}

/** Log de auditoria (somente Master): filtros, tabela paginada e diálogo de detalhes. Nenhuma escrita. */
export const HistoricoCard = () => {
  // Estados
  const [busca, setBusca] = useState('');
  const [acao, setAcao] = useState(FILTRO_TODAS);
  const [entidade, setEntidade] = useState(FILTRO_TODAS);
  const [de, setDe] = useState('');
  const [ate, setAte] = useState('');
  const [pagina, setPagina] = useState<Pagina>({ chave: '', index: 0 });
  const [detalhando, setDetalhando] = useState<RegistroAuditoria | null>(null);
  // Hooks
  const buscaAplicada = useValorComAtraso(busca.trim(), BUSCA_DEBOUNCE_MS);
  const errosPeriodo = validarPeriodo(de, ate);
  const periodoValido = !errosPeriodo.de && !errosPeriodo.ate;
  const filtros: AuditoriaFiltros = {
    ...(buscaAplicada !== '' && { busca: buscaAplicada }),
    ...(acao !== FILTRO_TODAS && { acao }),
    ...(entidade !== FILTRO_TODAS && { entidade }),
    ...(de !== '' && { de }),
    ...(ate !== '' && { ate }),
  };
  const chave = JSON.stringify(filtros);
  const pageIndex = pagina.chave === chave ? pagina.index : 0;
  const opcoes = useOpcoesAuditoria();
  const { data, isPending, isError, error, isPlaceholderData, refetch } = useAuditoria(
    filtros,
    pageIndex,
    periodoValido,
  );

  // Constants derivadas
  const filtrando =
    busca.trim() !== '' || acao !== FILTRO_TODAS || entidade !== FILTRO_TODAS || de !== '' || ate !== '';
  const filtrandoAplicado = Object.keys(filtros).length > 0;
  const erroApi = isError && periodoValido ? error : null;
  const erro400 = erroApi instanceof ApiError && erroApi.kind === 'validation' ? erroApi : null;
  const errosServidor = erro400 ? separarErros(erro400.fieldErrors) : { campos: {}, gerais: [] };
  const errosCampos = { ...errosServidor.campos, ...errosPeriodo };
  const semPermissao = erroApi instanceof ApiError && erroApi.kind === 'forbidden';
  const alertaGeral = erro400 ? (errosServidor.gerais.length > 0 ? errosServidor.gerais : [erro400.message]) : [];
  // Um 400 que só tem erro de campo já aparece no campo; o alerta geral fica para o que não casou.
  const mostrarAlertaGeral =
    erro400 !== null && (errosServidor.gerais.length > 0 || Object.keys(errosServidor.campos).length === 0);

  // Functions
  const handleRetry = () => void refetch();

  const handleChange = (campo: CampoFormulario, valor: string) => {
    if (campo === 'busca') setBusca(valor);
    else if (campo === 'acao') setAcao(valor);
    else if (campo === 'entidade') setEntidade(valor);
    else if (campo === 'de') setDe(valor);
    else setAte(valor);
  };

  const handleLimpar = () => {
    setBusca('');
    setAcao(FILTRO_TODAS);
    setEntidade(FILTRO_TODAS);
    setDe('');
    setAte('');
  };

  const handlePagina = (index: number) => setPagina({ chave, index });

  const handleDetalhes = (registro: RegistroAuditoria) => setDetalhando(registro);
  const handleCloseDetalhes = () => setDetalhando(null);

  // Return
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <History aria-hidden />
          Registros de auditoria
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3.5">
        {opcoes.isError && (
          <Alert variant="warning">
            <CircleAlert aria-hidden />
            <AlertDescription>{MENSAGEM_OPCOES}</AlertDescription>
          </Alert>
        )}

        <HistoricoFiltros
          busca={busca}
          acao={acao}
          entidade={entidade}
          de={de}
          ate={ate}
          opcoes={opcoes.data}
          erros={errosCampos}
          filtrando={filtrando}
          onChange={handleChange}
          onLimpar={handleLimpar}
        />

        {!periodoValido && (
          <p className="text-[13px] text-muted-foreground">Corrija o período para ver os registros.</p>
        )}

        {periodoValido && isPending && !isError && (
          <div role="status" className="flex flex-col gap-2">
            <span className="sr-only">Carregando histórico…</span>
            <Skeleton className="h-9" />
            <Skeleton className="h-9" />
            <Skeleton className="h-9" />
            <Skeleton className="h-9" />
          </div>
        )}

        {semPermissao && (
          <Alert variant="danger">
            <CircleAlert aria-hidden />
            <AlertDescription>{MENSAGEM_SEM_PERMISSAO}</AlertDescription>
          </Alert>
        )}

        {mostrarAlertaGeral && (
          <Alert variant="danger">
            <CircleAlert aria-hidden />
            <AlertDescription>
              {alertaGeral.map((mensagem) => (
                <p key={mensagem}>{mensagem}</p>
              ))}
            </AlertDescription>
          </Alert>
        )}

        {erroApi && !semPermissao && !erro400 && (
          <ErrorState error={erroApi} fallbackMessage={MENSAGEM_ERRO} onRetry={handleRetry} />
        )}

        {periodoValido &&
          !isError &&
          data &&
          data.items.length === 0 &&
          data.totalItems === 0 &&
          !filtrandoAplicado && (
            <div className="rounded-xl border border-dashed bg-card p-7 text-center text-muted-foreground">
              <p className="text-[13px] font-medium text-foreground">Nenhum registro no histórico</p>
              <p className="mt-1 text-[13px]">As ações feitas no sistema vão aparecer aqui.</p>
            </div>
          )}

        {periodoValido && !isError && data && data.items.length === 0 && data.totalItems === 0 && filtrandoAplicado && (
          <div className="rounded-xl border border-dashed bg-card p-7 text-center text-muted-foreground">
            <p className="text-[13px] font-medium text-foreground">Nenhum registro com esses filtros</p>
            <p className="mt-1 text-[13px]">Mude a busca, a ação, a entidade ou o período, ou use “Limpar filtros”.</p>
          </div>
        )}

        {periodoValido && !isError && data && (data.items.length > 0 || data.totalItems > 0) && (
          <div aria-busy={isPlaceholderData} className={isPlaceholderData ? 'opacity-60' : undefined}>
            <HistoricoTabela registros={data.items} onDetalhes={handleDetalhes} />
            <Pagination
              label="Paginação do histórico"
              pageIndex={pageIndex}
              pageSize={HISTORICO_PAGE_SIZE}
              totalItems={data.totalItems}
              totalText={`${data.totalItems} ${data.totalItems === 1 ? 'registro' : 'registros'}`}
              busy={isPlaceholderData}
              onChange={handlePagina}
            />
          </div>
        )}
      </CardContent>

      {detalhando && <HistoricoDetalhesDialog registro={detalhando} onClose={handleCloseDetalhes} />}
    </Card>
  );
};
