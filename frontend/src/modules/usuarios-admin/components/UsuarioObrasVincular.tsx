import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { NativeSelect } from '@/components/ui/native-select';
import { Skeleton } from '@/components/ui/skeleton';
import { ErrorState } from '@/components/ErrorState';
import { OBRAS_SELETOR_LIMITE, useObrasParaSeletor } from '@/hooks/useObrasParaSeletor';
import type { UsuarioObra } from '@/interfaces/usuario';

interface UsuarioObrasVincularProps {
  /** Obras já vinculadas (ficam fora do seletor). */
  vinculadas: UsuarioObra[];
  ocupado: boolean;
  onVincular: (obraId: string) => void;
}

const ID_SELETOR = 'usuario-vincular-obra';

/** Seletor das obras ainda não vinculadas + botão "Vincular". */
export const UsuarioObrasVincular = ({ vinculadas, ocupado, onVincular }: UsuarioObrasVincularProps) => {
  // Estados
  const [obraId, setObraId] = useState('');
  // Hooks
  const { data, isPending, isError, error, refetch } = useObrasParaSeletor();

  // Constants derivadas
  const jaVinculadas = new Set(vinculadas.map((obra) => obra.id));
  const disponiveis = (data?.items ?? []).filter((obra) => !jaVinculadas.has(obra.id));
  const truncado = (data?.totalItems ?? 0) > OBRAS_SELETOR_LIMITE;

  // Functions
  const handleRetry = () => void refetch();

  const handleVincular = () => {
    if (obraId === '') return;
    onVincular(obraId);
    setObraId('');
  };

  // Retornos breves
  if (isPending) {
    return (
      <div role="status">
        <span className="sr-only">Carregando obras…</span>
        <Skeleton className="h-8 rounded-md" />
      </div>
    );
  }

  if (isError) {
    return <ErrorState error={error} fallbackMessage="Não foi possível carregar as obras." onRetry={handleRetry} />;
  }

  if (disponiveis.length === 0) {
    return <p className="text-[13px] text-muted-foreground">Não há outras obras para vincular.</p>;
  }

  // Return
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={ID_SELETOR} className="text-[11px] font-medium text-muted-foreground">
        Vincular a uma obra
      </label>
      <div className="flex items-center gap-2">
        <NativeSelect id={ID_SELETOR} value={obraId} onChange={(e) => setObraId(e.target.value)} disabled={ocupado}>
          <option value="">Selecione uma obra</option>
          {disponiveis.map((obra) => (
            <option key={obra.id} value={obra.id}>
              {obra.nome}
            </option>
          ))}
        </NativeSelect>
        <Button type="button" size="sm" onClick={handleVincular} disabled={ocupado || obraId === ''}>
          Vincular
        </Button>
      </div>
      {truncado && (
        <p className="text-[11px] text-muted-foreground">
          Mostrando as primeiras {OBRAS_SELETOR_LIMITE} obras de {data?.totalItems}.
        </p>
      )}
    </div>
  );
};
