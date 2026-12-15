import { ErrorState } from '@/components/ErrorState';
import { Skeleton } from '@/components/ui/skeleton';
import { useEmpresa } from '../hooks';
import { EmpresaForm } from './EmpresaForm';
import { EquipeCard } from './EquipeCard';

const MENSAGEM_ERRO = 'Não foi possível carregar os dados da empresa.';

/** Aba Empresa: dados da empresa e, abaixo, a equipe fixa (cada bloco com seus quatro estados). */
export const EmpresaAba = () => {
  // Hooks
  const { data, isPending, isError, error, refetch } = useEmpresa();

  // Functions
  const handleRetry = () => void refetch();

  // Return
  return (
    <div className="flex flex-col gap-3.5">
      {isPending && (
        <div role="status" className="flex flex-col gap-3">
          <span className="sr-only">Carregando dados da empresa…</span>
          <Skeleton className="h-64 rounded-xl" />
        </div>
      )}
      {isError && <ErrorState error={error} fallbackMessage={MENSAGEM_ERRO} onRetry={handleRetry} />}
      {data && <EmpresaForm empresa={data} />}
      <EquipeCard />
    </div>
  );
};
