import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { ErroAlert } from '@/components/ErroAlert';
import { FormField } from '@/components/FormField';
import { Button } from '@/components/ui/button';
import { DialogFooter } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { useEnvioUnico } from '@/hooks/useEnvioUnico';
import type { Oportunidade } from '@/interfaces/pipeline';
import { ApiError } from '@/services/apiClient';
import { toMensagemErro, type MensagemErro } from '@/utils/erros';
import { mapServerErrors } from '@/utils/serverErrors';
import { ETAPA_OPCOES, etapaParaRequest, PIPELINE_NOME_MAX } from '../constants';
import { useAtualizarOportunidade, useCriarOportunidade } from '../hooks';
import {
  OPORTUNIDADE_CAMPOS_SERVIDOR,
  OPORTUNIDADE_FORM_VAZIO,
  oportunidadeFormSchema,
  type OportunidadeCampo,
  type OportunidadeFormValues,
  toOportunidadeBody,
  toOportunidadeFormValues,
} from '../oportunidadeForm';

interface OportunidadeFormProps {
  /** Oportunidade em edição; sem ela, cria uma nova. */
  oportunidade: Oportunidade | null;
  onCancel: () => void;
  onSaved: (mensagem: string) => void;
}

const MENSAGEM_FALHA = 'Não foi possível salvar a oportunidade. Tente novamente.';
const NAO_ENCONTRADO = 'Oportunidade não encontrada: ela pode ter sido removida. Feche e confira a lista.';

/** Formulário da oportunidade (criar ou editar). Só existe com o diálogo aberto. */
export const OportunidadeForm = ({ oportunidade, onCancel, onSaved }: OportunidadeFormProps) => {
  // Estados
  const [formError, setFormError] = useState<MensagemErro | null>(null);
  // Hooks
  const envio = useEnvioUnico();
  const criar = useCriarOportunidade();
  const atualizar = useAtualizarOportunidade();
  const {
    register,
    handleSubmit,
    setError,
    setFocus,
    formState: { errors },
  } = useForm<OportunidadeFormValues>({
    resolver: zodResolver(oportunidadeFormSchema),
    defaultValues: oportunidade ? toOportunidadeFormValues(oportunidade) : OPORTUNIDADE_FORM_VAZIO,
  });

  // Constants derivadas
  const ocupado = criar.isPending || atualizar.isPending || envio.enviando;
  // Dado antigo com etapa fora das seis: o usuário precisa escolher uma para salvar.
  const etapaDesconhecida = oportunidade !== null && etapaParaRequest(oportunidade.etapaFunil) === null;

  // Functions
  const handleServerError = (error: unknown) => {
    const { campos, gerais } = mapServerErrors(
      error instanceof ApiError ? error.fieldErrors : undefined,
      OPORTUNIDADE_CAMPOS_SERVIDOR,
    );
    for (const [campo, message] of Object.entries(campos)) {
      setError(campo as OportunidadeCampo, { type: 'server', message });
    }
    const primeiro = Object.keys(campos)[0];
    if (primeiro) setFocus(primeiro as OportunidadeCampo);
    if (gerais.length > 0) setFormError({ message: gerais.join(' ') });
    else if (primeiro) setFormError(null);
    else setFormError(toMensagemErro(error, MENSAGEM_FALHA, NAO_ENCONTRADO));
  };

  const onSubmit = handleSubmit((values) =>
    envio.executar(async () => {
      setFormError(null);
      try {
        const body = toOportunidadeBody(values);
        if (oportunidade) await atualizar.mutateAsync({ id: oportunidade.id, body });
        else await criar.mutateAsync(body);
        envio.concluir();
        onSaved(oportunidade ? 'Oportunidade atualizada.' : 'Oportunidade adicionada.');
      } catch (error) {
        handleServerError(error);
      }
    }),
  );

  // Return
  return (
    <form onSubmit={(e) => void onSubmit(e)} noValidate className="grid gap-3.5">
      {formError && <ErroAlert erro={formError} />}

      <FormField id="pipeline-nome" label="Cliente potencial" error={errors.nomeClientePotencial?.message}>
        {(c) => (
          <Input
            {...c}
            autoComplete="off"
            aria-required
            maxLength={PIPELINE_NOME_MAX}
            placeholder="Ex.: Reforma Silva"
            {...register('nomeClientePotencial')}
          />
        )}
      </FormField>

      <FormField id="pipeline-etapa" label="Etapa" error={errors.etapaFunil?.message}>
        {(c) => (
          <NativeSelect {...c} aria-required {...register('etapaFunil')}>
            {etapaDesconhecida && <option value="">Escolha a etapa</option>}
            {ETAPA_OPCOES.map((etapa) => (
              <option key={etapa.value} value={etapa.value}>
                {etapa.label}
              </option>
            ))}
          </NativeSelect>
        )}
      </FormField>

      <div className="grid gap-3.5 sm:grid-cols-2">
        <FormField
          id="pipeline-valor"
          label="Valor estimado (R$)"
          error={errors.valorEstimado?.message}
          hint="Opcional. Ex.: 150000,50"
        >
          {(c) => <Input {...c} inputMode="decimal" autoComplete="off" {...register('valorEstimado')} />}
        </FormField>

        <FormField
          id="pipeline-probabilidade"
          label="Probabilidade (%)"
          error={errors.probabilidade?.message}
          hint="Opcional, de 0 a 100."
        >
          {(c) => <Input {...c} inputMode="decimal" autoComplete="off" {...register('probabilidade')} />}
        </FormField>
      </div>

      <DialogFooter className="mt-1">
        <Button type="button" variant="outline" onClick={onCancel} disabled={ocupado}>
          Cancelar
        </Button>
        <Button type="submit" disabled={ocupado}>
          {ocupado ? 'Salvando…' : oportunidade ? 'Salvar alterações' : 'Adicionar oportunidade'}
        </Button>
      </DialogFooter>
    </form>
  );
};
