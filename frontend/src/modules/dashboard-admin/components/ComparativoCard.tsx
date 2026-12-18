import { Scale, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { ErrorState } from '@/components/ErrorState';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useValorComAtraso } from '@/hooks/useValorComAtraso';
import type { ComparativoFiltros as Filtros, ComparativoStatusRequest } from '@/interfaces/dashboardAdmin';
import { BUSCA_DEBOUNCE_MS, STATUS_TODOS } from '../constants';
import { useComparativo } from '../hooks';
import { AvisosIndicadores } from './AvisosIndicadores';
import { ComparativoFiltros } from './ComparativoFiltros';
import { ComparativoTabela } from './ComparativoTabela';

const MENSAGEM_ERRO = 'Não foi possível carregar o comparativo.';

/** Filtros, aviso de fórmulas provisórias, aviso de lista truncada e a tabela com uma linha por obra. */
export const ComparativoCard = () => {
  // Estados
  const [busca, setBusca] = useState('');
  const [status, setStatus] = useState(STATUS_TODOS);
  // Hooks
  const buscaAplicada = useValorComAtraso(busca.trim(), BUSCA_DEBOUNCE_MS);
  const filtros: Filtros = {
    ...(buscaAplicada !== '' && { busca: buscaAplicada }),
    ...(status !== STATUS_TODOS && { status: status as ComparativoStatusRequest }),
  };
  const { data, isPending, isError, error, refetch } = useComparativo(filtros);

  // Constants derivadas
  const filtrando = Object.keys(filtros).length > 0;

  // Functions
  const handleRetry = () => void refetch();

  const handleLimpar = () => {
    setBusca('');
    setStatus(STATUS_TODOS);
  };

  // Return
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <Scale aria-hidden />
          Obras
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {data && (
          <AvisosIndicadores formulasProvisorias={data.formulasProvisorias} rotuloFormulas={data.rotuloFormulas} />
        )}
        {data?.truncado && (
          <Alert variant="warning" role="status">
            <TriangleAlert aria-hidden />
            <AlertDescription>
              Mostrando só as primeiras {data.limite} obras, por nome. Use a busca ou o status para refinar.
            </AlertDescription>
          </Alert>
        )}

        <ComparativoFiltros busca={busca} status={status} onBuscaChange={setBusca} onStatusChange={setStatus} />

        {isPending && (
          <div role="status" className="flex flex-col gap-2">
            <span className="sr-only">Carregando comparativo…</span>
            <Skeleton className="h-9" />
            <Skeleton className="h-9" />
            <Skeleton className="h-9" />
          </div>
        )}

        {isError && <ErrorState error={error} fallbackMessage={MENSAGEM_ERRO} onRetry={handleRetry} />}

        {!isError && data && data.items.length === 0 && !filtrando && (
          <div className="rounded-xl border border-dashed bg-card p-7 text-center text-muted-foreground">
            <p className="text-[13px] font-medium text-foreground">Nenhuma obra cadastrada</p>
            <p className="mt-1 text-[13px]">Quando houver obras, o comparativo aparece aqui.</p>
          </div>
        )}

        {!isError && data && data.items.length === 0 && filtrando && (
          <div className="rounded-xl border border-dashed bg-card p-7 text-center text-muted-foreground">
            <p className="text-[13px] font-medium text-foreground">Nenhuma obra com esses filtros</p>
            <p className="mt-1 text-[13px]">Mude a busca ou o status para ver outras obras.</p>
            <Button type="button" size="sm" variant="outline" className="mt-3" onClick={handleLimpar}>
              Limpar filtros
            </Button>
          </div>
        )}

        {!isError && data && data.items.length > 0 && <ComparativoTabela obras={data.items} />}
      </CardContent>
    </Card>
  );
};
