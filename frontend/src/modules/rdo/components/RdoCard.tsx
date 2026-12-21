import { CircleAlert, ClipboardList } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ErrorState } from '@/components/ErrorState';
import { Pagination } from '@/components/Pagination';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import type { RdoFiltros, RdoResumo } from '@/interfaces/rdo';
import { ApiError } from '@/services/apiClient';
import { RDO_PAGE_SIZE } from '../constants';
import { validarPeriodo } from '../filtros';
import { useRdoLista } from '../hooks';
import { RdoFiltros as RdoFiltrosCampos } from './RdoFiltros';
import { RdoTabela } from './RdoTabela';

interface RdoCardProps {
  obraId: string;
  onVer: (rdo: RdoResumo) => void;
  onEditar: (rdo: RdoResumo) => void;
  onRemover: (rdo: RdoResumo) => void;
}

/** A página atual vale só para o período em que foi escolhida: mudou o filtro, volta à página 0. */
interface Pagina {
  chave: string;
  index: number;
}

const MENSAGEM_ERRO = 'Não foi possível carregar os RDOs.';
const MENSAGEM_OBRA = 'Obra não encontrada ou sem acesso para o seu perfil.';

/** RDOs da obra: período, lista paginada (20 por página) e as ações de cada linha. */
export const RdoCard = ({ obraId, onVer, onEditar, onRemover }: RdoCardProps) => {
  // Estados
  const [dataInicio, setDataInicio] = useState('');
  const [dataFim, setDataFim] = useState('');
  const [pagina, setPagina] = useState<Pagina>({ chave: '', index: 0 });
  // Hooks
  const errosPeriodo = validarPeriodo(dataInicio, dataFim);
  const periodoValido = !errosPeriodo.dataInicio && !errosPeriodo.dataFim;
  const filtros: RdoFiltros = {
    ...(dataInicio !== '' && { dataInicio }),
    ...(dataFim !== '' && { dataFim }),
  };
  const chave = JSON.stringify(filtros);
  const pageIndex = pagina.chave === chave ? pagina.index : 0;
  const { data, isPending, isError, error, isPlaceholderData, refetch } = useRdoLista(
    obraId,
    filtros,
    pageIndex,
    periodoValido,
  );

  // Constants derivadas
  const filtrando = dataInicio !== '' || dataFim !== '';
  const filtrandoAplicado = Object.keys(filtros).length > 0;
  const erroApi = isError && periodoValido ? error : null;
  const erroDeObra = erroApi instanceof ApiError && (erroApi.kind === 'not_found' || erroApi.kind === 'forbidden');
  const erro400 = erroApi instanceof ApiError && erroApi.kind === 'validation' ? erroApi : null;
  const semDados = !isError && data !== undefined && data.totalItems === 0;

  // Functions
  const handleRetry = () => void refetch();
  const handleChange = (campo: 'dataInicio' | 'dataFim', valor: string) => {
    if (campo === 'dataInicio') setDataInicio(valor);
    else setDataFim(valor);
  };
  const handleLimpar = () => {
    setDataInicio('');
    setDataFim('');
  };
  const handlePagina = (index: number) => setPagina({ chave, index });

  // Return
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <ClipboardList aria-hidden />
          Diários registrados
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3.5">
        <RdoFiltrosCampos
          dataInicio={dataInicio}
          dataFim={dataFim}
          erros={errosPeriodo}
          filtrando={filtrando}
          onChange={handleChange}
          onLimpar={handleLimpar}
        />

        {!periodoValido && <p className="text-[13px] text-muted-foreground">Corrija o período para ver os RDOs.</p>}

        {periodoValido && isPending && (
          <div role="status" className="flex flex-col gap-2">
            <span className="sr-only">Carregando RDOs…</span>
            <Skeleton className="h-12" />
            <Skeleton className="h-12" />
            <Skeleton className="h-12" />
            <Skeleton className="h-12" />
          </div>
        )}

        {erroDeObra && (
          <Alert variant="danger">
            <CircleAlert aria-hidden />
            <AlertDescription>
              {MENSAGEM_OBRA}{' '}
              <Link to="/admin" className="font-medium underline underline-offset-2">
                Voltar às obras
              </Link>
            </AlertDescription>
          </Alert>
        )}

        {erro400 && (
          <Alert variant="danger">
            <CircleAlert aria-hidden />
            <AlertDescription>{erro400.message}</AlertDescription>
          </Alert>
        )}

        {erroApi && !erroDeObra && !erro400 && (
          <ErrorState error={erroApi} fallbackMessage={MENSAGEM_ERRO} onRetry={handleRetry} />
        )}

        {periodoValido && semDados && !filtrandoAplicado && (
          <div className="rounded-xl border border-dashed bg-card p-7 text-center text-muted-foreground">
            <p className="text-[13px] font-medium text-foreground">Nenhum RDO registrado</p>
            <p className="mt-1 text-[13px]">Use “Novo RDO” para registrar o clima, a equipe e os serviços do dia.</p>
          </div>
        )}

        {periodoValido && semDados && filtrandoAplicado && (
          <div className="rounded-xl border border-dashed bg-card p-7 text-center text-muted-foreground">
            <p className="text-[13px] font-medium text-foreground">Nenhum RDO neste período</p>
            <p className="mt-1 text-[13px]">Mude as datas ou use “Limpar” para ver todos os RDOs.</p>
          </div>
        )}

        {periodoValido && !isError && data && data.totalItems > 0 && (
          <div aria-busy={isPlaceholderData} className={isPlaceholderData ? 'opacity-60' : undefined}>
            {data.items.length > 0 ? (
              <RdoTabela rdos={data.items} onVer={onVer} onEditar={onEditar} onRemover={onRemover} />
            ) : (
              <p className="py-4 text-center text-[13px] text-muted-foreground">
                Esta página ficou vazia. Volte para a página anterior.
              </p>
            )}
            <Pagination
              label="Paginação dos RDOs"
              pageIndex={pageIndex}
              pageSize={RDO_PAGE_SIZE}
              totalItems={data.totalItems}
              totalText={`${data.totalItems} ${data.totalItems === 1 ? 'RDO' : 'RDOs'}`}
              busy={isPlaceholderData}
              onChange={handlePagina}
            />
          </div>
        )}
      </CardContent>
    </Card>
  );
};
