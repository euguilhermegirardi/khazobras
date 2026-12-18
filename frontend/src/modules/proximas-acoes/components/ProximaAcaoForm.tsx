import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { ErroAlert } from '@/components/ErroAlert';
import { FormField } from '@/components/FormField';
import { Button } from '@/components/ui/button';
import { DialogFooter } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { Textarea } from '@/components/ui/textarea';
import { useEnvioUnico } from '@/hooks/useEnvioUnico';
import type { ProximaAcao } from '@/interfaces/proximasAcoes';
import { ApiError } from '@/services/apiClient';
import { toMensagemErro, type MensagemErro } from '@/utils/erros';
import { mapServerErrors } from '@/utils/serverErrors';
import { ACAO_DESCRICAO_MAX, ACAO_RESPONSAVEL_MAX, PRAZO_MAXIMO, PRAZO_MINIMO, STATUS_OPCOES } from '../constants';
import { useAtualizarProximaAcao, useCriarProximaAcao } from '../hooks';
import {
  PROXIMA_ACAO_CAMPOS_SERVIDOR,
  PROXIMA_ACAO_FORM_VAZIO,
  proximaAcaoFormSchema,
  type ProximaAcaoCampo,
  type ProximaAcaoFormValues,
  toProximaAcaoBody,
  toProximaAcaoFormValues,
} from '../proximaAcaoForm';

interface ProximaAcaoFormProps {
  obraId: string;
  /** Ação em edição; sem ela, cria uma nova. */
  acao: ProximaAcao | null;
  onCancel: () => void;
  onSaved: (mensagem: string) => void;
}

const MENSAGEM_FALHA = 'Não foi possível salvar a ação. Tente novamente.';
const NAO_ENCONTRADO = 'Ação não encontrada: ela pode ter sido removida. Feche e confira a lista.';

/** Formulário da ação (criar ou editar). Só existe com o diálogo aberto. */
export const ProximaAcaoForm = ({ obraId, acao, onCancel, onSaved }: ProximaAcaoFormProps) => {
  // Estados
  const [formError, setFormError] = useState<MensagemErro | null>(null);
  // Hooks
  const envio = useEnvioUnico();
  const criar = useCriarProximaAcao(obraId);
  const atualizar = useAtualizarProximaAcao(obraId);
  const {
    register,
    handleSubmit,
    setError,
    setFocus,
    formState: { errors },
  } = useForm<ProximaAcaoFormValues>({
    resolver: zodResolver(proximaAcaoFormSchema),
    defaultValues: acao ? toProximaAcaoFormValues(acao) : PROXIMA_ACAO_FORM_VAZIO,
  });

  // Constants derivadas
  const ocupado = criar.isPending || atualizar.isPending || envio.enviando;

  // Functions
  const handleServerError = (error: unknown) => {
    const { campos, gerais } = mapServerErrors(
      error instanceof ApiError ? error.fieldErrors : undefined,
      PROXIMA_ACAO_CAMPOS_SERVIDOR,
    );
    for (const [campo, message] of Object.entries(campos)) {
      setError(campo as ProximaAcaoCampo, { type: 'server', message });
    }
    const primeiro = Object.keys(campos)[0];
    if (primeiro) setFocus(primeiro as ProximaAcaoCampo);
    if (gerais.length > 0) setFormError({ message: gerais.join(' ') });
    else if (primeiro) setFormError(null);
    else setFormError(toMensagemErro(error, MENSAGEM_FALHA, NAO_ENCONTRADO));
  };

  const onSubmit = handleSubmit((values) =>
    envio.executar(async () => {
      setFormError(null);
      try {
        const body = toProximaAcaoBody(values);
        if (acao) await atualizar.mutateAsync({ id: acao.id, body });
        else await criar.mutateAsync(body);
        envio.concluir();
        onSaved(acao ? 'Ação atualizada.' : 'Ação adicionada.');
      } catch (error) {
        handleServerError(error);
      }
    }),
  );

  // Return
  return (
    <form onSubmit={(e) => void onSubmit(e)} noValidate className="grid gap-3.5">
      {formError && <ErroAlert erro={formError} />}

      <FormField id="acao-descricao" label="Descrição" error={errors.descricao?.message}>
        {(c) => (
          <Textarea
            {...c}
            rows={3}
            aria-required
            maxLength={ACAO_DESCRICAO_MAX}
            placeholder="Ex.: Pedir cimento para a laje do 2º andar"
            {...register('descricao')}
          />
        )}
      </FormField>

      <FormField id="acao-responsavel" label="Responsável" error={errors.responsavel?.message} hint="Opcional.">
        {(c) => (
          <Input
            {...c}
            autoComplete="off"
            maxLength={ACAO_RESPONSAVEL_MAX}
            placeholder="Ex.: Fornecedor Silva"
            {...register('responsavel')}
          />
        )}
      </FormField>

      <div className="grid gap-3.5 sm:grid-cols-2">
        <FormField id="acao-prazo" label="Prazo" error={errors.prazo?.message} hint="Opcional.">
          {(c) => <Input {...c} type="date" min={PRAZO_MINIMO} max={PRAZO_MAXIMO} {...register('prazo')} />}
        </FormField>

        <FormField id="acao-status" label="Status" error={errors.status?.message}>
          {(c) => (
            <NativeSelect {...c} aria-required {...register('status')}>
              {STATUS_OPCOES.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </NativeSelect>
          )}
        </FormField>
      </div>

      <DialogFooter className="mt-1">
        <Button type="button" variant="outline" onClick={onCancel} disabled={ocupado}>
          Cancelar
        </Button>
        <Button type="submit" disabled={ocupado}>
          {ocupado ? 'Salvando…' : acao ? 'Salvar alterações' : 'Adicionar ação'}
        </Button>
      </DialogFooter>
    </form>
  );
};
