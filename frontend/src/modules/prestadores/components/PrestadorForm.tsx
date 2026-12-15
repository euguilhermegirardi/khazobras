import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { ErroAlert } from '@/components/ErroAlert';
import { FormField } from '@/components/FormField';
import { Button } from '@/components/ui/button';
import { DialogFooter } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { useEnvioUnico } from '@/hooks/useEnvioUnico';
import type { Prestador } from '@/interfaces/prestadores';
import { ApiError } from '@/services/apiClient';
import { toMensagemErro, type MensagemErro } from '@/utils/erros';
import { mapServerErrors } from '@/utils/serverErrors';
import { useAtualizarPrestador, useCriarPrestador } from '../hooks';
import {
  PRESTADOR_CAMPOS_SERVIDOR,
  PRESTADOR_FORM_VAZIO,
  prestadorFormSchema,
  type PrestadorCampo,
  type PrestadorFormValues,
  toPrestadorBody,
  toPrestadorFormValues,
} from '../prestadorForm';

interface PrestadorFormProps {
  obraId: string;
  /** Prestador em edição; sem ele, cria um novo. */
  prestador: Prestador | null;
  onCancel: () => void;
  onSaved: (mensagem: string) => void;
}

const MENSAGEM_FALHA = 'Não foi possível salvar o prestador. Tente novamente.';
const NAO_ENCONTRADO = 'Prestador não encontrado: ele pode ter sido removido. Feche e confira a lista.';

/** Formulário de prestador (criar ou editar). Só existe com o diálogo aberto. */
export const PrestadorForm = ({ obraId, prestador, onCancel, onSaved }: PrestadorFormProps) => {
  // Estados
  const [formError, setFormError] = useState<MensagemErro | null>(null);
  // Hooks
  const envio = useEnvioUnico();
  const criar = useCriarPrestador(obraId);
  const atualizar = useAtualizarPrestador(obraId);
  const {
    register,
    handleSubmit,
    setError,
    setFocus,
    formState: { errors },
  } = useForm<PrestadorFormValues>({
    resolver: zodResolver(prestadorFormSchema),
    defaultValues: prestador ? toPrestadorFormValues(prestador) : PRESTADOR_FORM_VAZIO,
  });

  // Constants derivadas
  const ocupado = criar.isPending || atualizar.isPending || envio.enviando;

  // Functions
  const handleServerError = (error: unknown) => {
    const { campos, gerais } = mapServerErrors(
      error instanceof ApiError ? error.fieldErrors : undefined,
      PRESTADOR_CAMPOS_SERVIDOR,
    );
    for (const [campo, message] of Object.entries(campos)) {
      setError(campo as PrestadorCampo, { type: 'server', message });
    }
    const primeiro = Object.keys(campos)[0];
    if (primeiro) setFocus(primeiro as PrestadorCampo);
    if (gerais.length > 0) setFormError({ message: gerais.join(' ') });
    else if (primeiro) setFormError(null);
    else setFormError(toMensagemErro(error, MENSAGEM_FALHA, NAO_ENCONTRADO));
  };

  const onSubmit = handleSubmit((values) =>
    envio.executar(async () => {
      setFormError(null);
      try {
        const body = toPrestadorBody(values);
        if (prestador) await atualizar.mutateAsync({ id: prestador.id, body });
        else await criar.mutateAsync(body);
        envio.concluir();
        onSaved(prestador ? 'Prestador atualizado.' : 'Prestador adicionado.');
      } catch (error) {
        handleServerError(error);
      }
    }),
  );

  // Return
  return (
    <form onSubmit={(e) => void onSubmit(e)} noValidate className="grid gap-3.5">
      {formError && <ErroAlert erro={formError} />}

      <FormField id="prestador-nome" label="Nome" error={errors.nome?.message}>
        {(c) => <Input {...c} autoComplete="off" aria-required {...register('nome')} />}
      </FormField>

      <div className="grid gap-3.5 sm:grid-cols-2">
        <FormField id="prestador-funcao" label="Função" error={errors.funcao?.message}>
          {(c) => <Input {...c} autoComplete="off" placeholder="Ex.: Pedreiro" {...register('funcao')} />}
        </FormField>
        <FormField
          id="prestador-valor"
          label="Valor do contrato (R$)"
          error={errors.valorContrato?.message}
          hint="Opcional. Ex.: 15000,50"
        >
          {(c) => <Input {...c} inputMode="decimal" autoComplete="off" {...register('valorContrato')} />}
        </FormField>
      </div>

      <DialogFooter className="mt-1">
        <Button type="button" variant="outline" onClick={onCancel} disabled={ocupado}>
          Cancelar
        </Button>
        <Button type="submit" disabled={ocupado}>
          {ocupado ? 'Salvando…' : prestador ? 'Salvar alterações' : 'Adicionar prestador'}
        </Button>
      </DialogFooter>
    </form>
  );
};
