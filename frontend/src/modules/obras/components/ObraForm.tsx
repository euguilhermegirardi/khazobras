import { zodResolver } from '@hookform/resolvers/zod';
import { TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { ErroAlert } from '@/components/ErroAlert';
import { FormField } from '@/components/FormField';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { DialogFooter } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { useEnvioUnico } from '@/hooks/useEnvioUnico';
import type { Obra } from '@/interfaces/obra';
import { ApiError } from '@/services/apiClient';
import { toMensagemErro, type MensagemErro } from '@/utils/erros';
import { mapServerErrors } from '@/utils/serverErrors';
import { OBRA_CLIENTE_MAX, OBRA_ENDERECO_MAX, OBRA_NOME_MAX, OBRA_STATUS_OPCOES } from '../constants';
import { useAtualizarObra, useCriarObra } from '../hooks';
import {
  OBRA_CAMPOS_SERVIDOR,
  OBRA_FORM_VAZIO,
  obraFormSchema,
  type ObraCampo,
  type ObraFormValues,
  toObraBody,
  toObraFormValues,
  toObraUpdateBody,
  valorReduzido,
} from '../obraForm';

interface ObraFormProps {
  /** Obra em edição; sem ela, cria uma nova. */
  obra: Obra | null;
  onCancel: () => void;
  onSaved: (mensagem: string) => void;
}

const MENSAGEM_FALHA = 'Não foi possível salvar a obra. Tente novamente.';
const NAO_ENCONTRADO = 'Obra não encontrada: ela pode ter sido removida. Feche e confira a lista.';
const AJUDA_CLIENTE =
  'Só informativo. Para dar acesso à obra a um cliente, o Master faz o vínculo em Gestão de usuários.';
const AVISO_REDUCAO =
  'Reduzir o valor contratado muda os percentuais e saldos de todas as telas da obra; confira antes de salvar.';

/** Formulário de obra (criar ou editar). Só existe com o diálogo aberto. */
export const ObraForm = ({ obra, onCancel, onSaved }: ObraFormProps) => {
  // Estados
  const [formError, setFormError] = useState<MensagemErro | null>(null);
  const [falhou, setFalhou] = useState(false);
  // Hooks
  const envio = useEnvioUnico();
  const criar = useCriarObra();
  const atualizar = useAtualizarObra();
  const {
    register,
    handleSubmit,
    setError,
    setFocus,
    control,
    formState: { errors },
  } = useForm<ObraFormValues>({
    resolver: zodResolver(obraFormSchema),
    defaultValues: obra ? toObraFormValues(obra) : OBRA_FORM_VAZIO,
  });
  const valorDigitado = useWatch({ control, name: 'valorContratado' });

  // Constants derivadas
  const ocupado = criar.isPending || atualizar.isPending || envio.enviando;
  const mostrarAvisoReducao = obra !== null && valorReduzido(obra.valorContratado, valorDigitado);

  // Functions
  const handleServerError = (error: unknown) => {
    const { campos, gerais } = mapServerErrors(
      error instanceof ApiError ? error.fieldErrors : undefined,
      OBRA_CAMPOS_SERVIDOR,
    );
    for (const [campo, message] of Object.entries(campos)) {
      setError(campo as ObraCampo, { type: 'server', message });
    }
    const primeiro = Object.keys(campos)[0];
    if (primeiro) setFocus(primeiro as ObraCampo);
    if (gerais.length > 0) setFormError({ message: gerais.join(' ') });
    else if (primeiro) setFormError(null);
    // Nunca ecoa dados do formulário: só a mensagem da API (403, 500 com requestId) ou a padrão.
    else {
      setFormError(toMensagemErro(error, MENSAGEM_FALHA, NAO_ENCONTRADO));
      setFalhou(true);
    }
  };

  const onSubmit = handleSubmit((values) =>
    envio.executar(async () => {
      setFormError(null);
      setFalhou(false);
      try {
        if (obra) await atualizar.mutateAsync({ id: obra.id, body: toObraUpdateBody(values) });
        else await criar.mutateAsync(toObraBody(values));
        envio.concluir();
        onSaved(obra ? 'Obra atualizada.' : 'Obra criada.');
      } catch (error) {
        handleServerError(error);
      }
    }),
  );

  const rotuloEnviar = obra ? 'Salvar alterações' : 'Criar obra';

  // Return
  return (
    <form onSubmit={(e) => void onSubmit(e)} noValidate className="grid gap-3.5">
      {formError && <ErroAlert erro={formError} />}

      <FormField id="obra-nome" label="Nome" error={errors.nome?.message}>
        {(c) => <Input {...c} maxLength={OBRA_NOME_MAX} autoComplete="off" aria-required {...register('nome')} />}
      </FormField>

      <FormField id="obra-endereco" label="Endereço" error={errors.endereco?.message} hint="Opcional.">
        {(c) => <Input {...c} maxLength={OBRA_ENDERECO_MAX} autoComplete="off" {...register('endereco')} />}
      </FormField>

      <FormField
        id="obra-cliente"
        label="Cliente (nome do contratante)"
        error={errors.clienteNome?.message}
        hint={AJUDA_CLIENTE}
      >
        {(c) => <Input {...c} maxLength={OBRA_CLIENTE_MAX} autoComplete="off" {...register('clienteNome')} />}
      </FormField>

      <div className="grid gap-3.5 sm:grid-cols-2">
        <FormField
          id="obra-valor"
          label="Valor contratado (R$)"
          error={errors.valorContratado?.message}
          hint="Em reais, com até 2 casas. Ex.: 1.500.000,00"
        >
          {(c) => (
            <Input {...c} inputMode="decimal" autoComplete="off" aria-required {...register('valorContratado')} />
          )}
        </FormField>
        {obra && (
          <FormField id="obra-status" label="Situação" error={errors.status?.message}>
            {(c) => (
              <NativeSelect {...c} {...register('status')}>
                {OBRA_STATUS_OPCOES.map((opcao) => (
                  <option key={opcao.value} value={opcao.value}>
                    {opcao.label}
                  </option>
                ))}
              </NativeSelect>
            )}
          </FormField>
        )}
      </div>

      {mostrarAvisoReducao && (
        <Alert variant="warning">
          <TriangleAlert aria-hidden />
          <AlertDescription>
            <p>{AVISO_REDUCAO}</p>
          </AlertDescription>
        </Alert>
      )}

      <div className="grid gap-3.5 sm:grid-cols-2">
        <FormField id="obra-inicio" label="Início" error={errors.dataInicio?.message} hint="Opcional.">
          {(c) => <Input {...c} type="date" {...register('dataInicio')} />}
        </FormField>
        <FormField
          id="obra-termino"
          label="Previsão de término"
          error={errors.dataPrevisaoTermino?.message}
          hint="Opcional. Não pode ser anterior ao início."
        >
          {(c) => <Input {...c} type="date" {...register('dataPrevisaoTermino')} />}
        </FormField>
      </div>

      <DialogFooter className="mt-1">
        <Button type="button" variant="outline" onClick={onCancel} disabled={ocupado}>
          Cancelar
        </Button>
        <Button type="submit" disabled={ocupado}>
          {ocupado ? 'Salvando…' : falhou ? 'Tentar novamente' : rotuloEnviar}
        </Button>
      </DialogFooter>
    </form>
  );
};
