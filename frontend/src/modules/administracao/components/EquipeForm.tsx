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
import type { EquipeMembro } from '@/interfaces/administracao';
import { ApiError } from '@/services/apiClient';
import { toMensagemErro, type MensagemErro } from '@/utils/erros';
import { mapServerErrors } from '@/utils/serverErrors';
import { EQUIPE_STATUS_OPCOES } from '../constants';
import {
  EQUIPE_CAMPOS_SERVIDOR,
  EQUIPE_FORM_VAZIO,
  equipeFormSchema,
  type EquipeCampo,
  type EquipeFormValues,
  toEquipeBody,
  toEquipeFormValues,
} from '../equipeForm';
import { useAtualizarEquipeMembro, useCriarEquipeMembro } from '../hooks';

interface EquipeFormProps {
  /** Colaborador em edição; sem ele, cria um novo. */
  membro: EquipeMembro | null;
  onCancel: () => void;
  onSaved: (mensagem: string) => void;
}

const MENSAGEM_FALHA = 'Não foi possível salvar o colaborador. Tente novamente.';
const NAO_ENCONTRADO = 'Colaborador não encontrado: ele pode ter sido removido. Feche e confira a lista.';

/** Formulário de colaborador (criar ou editar). Só existe com o diálogo aberto. */
export const EquipeForm = ({ membro, onCancel, onSaved }: EquipeFormProps) => {
  // Estados
  const [formError, setFormError] = useState<MensagemErro | null>(null);
  // Hooks
  const envio = useEnvioUnico();
  const criar = useCriarEquipeMembro();
  const atualizar = useAtualizarEquipeMembro();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<EquipeFormValues>({
    resolver: zodResolver(equipeFormSchema),
    defaultValues: membro ? toEquipeFormValues(membro) : EQUIPE_FORM_VAZIO,
  });

  // Constants derivadas
  const ocupado = criar.isPending || atualizar.isPending || envio.enviando;

  // Functions
  const handleServerError = (error: unknown) => {
    const { campos, gerais } = mapServerErrors(
      error instanceof ApiError ? error.fieldErrors : undefined,
      EQUIPE_CAMPOS_SERVIDOR,
    );
    for (const [campo, message] of Object.entries(campos)) {
      setError(campo as EquipeCampo, { type: 'server', message });
    }
    const temErroDeCampo = Object.keys(campos).length > 0;
    if (gerais.length > 0) setFormError({ message: gerais.join(' ') });
    else if (temErroDeCampo) setFormError(null);
    else setFormError(toMensagemErro(error, MENSAGEM_FALHA, NAO_ENCONTRADO));
  };

  const onSubmit = handleSubmit((values) =>
    envio.executar(async () => {
      setFormError(null);
      try {
        const body = toEquipeBody(values);
        if (membro) await atualizar.mutateAsync({ id: membro.id, body });
        else await criar.mutateAsync(body);
        envio.concluir();
        onSaved(membro ? 'Colaborador atualizado.' : 'Colaborador adicionado.');
      } catch (error) {
        handleServerError(error);
      }
    }),
  );

  // Return
  return (
    <form onSubmit={(e) => void onSubmit(e)} noValidate className="grid gap-3.5">
      {formError && <ErroAlert erro={formError} />}

      <FormField id="equipe-nome" label="Nome" error={errors.nome?.message}>
        {(c) => <Input {...c} autoComplete="off" aria-required {...register('nome')} />}
      </FormField>

      <div className="grid gap-3.5 sm:grid-cols-2">
        <FormField id="equipe-funcao" label="Função" error={errors.funcao?.message}>
          {(c) => <Input {...c} autoComplete="off" placeholder="Ex.: Pedreiro" {...register('funcao')} />}
        </FormField>
        <FormField id="equipe-contato" label="Contato" error={errors.contato?.message}>
          {(c) => <Input {...c} autoComplete="off" placeholder="Telefone ou e-mail" {...register('contato')} />}
        </FormField>
      </div>

      <div className="grid gap-3.5 sm:grid-cols-2">
        <FormField
          id="equipe-valor"
          label="Valor da diária (R$)"
          error={errors.valorDiaria?.message}
          hint="Opcional. Use vírgula para os centavos (ex.: 200,50)."
        >
          {(c) => (
            <Input {...c} inputMode="decimal" autoComplete="off" placeholder="0,00" {...register('valorDiaria')} />
          )}
        </FormField>
        <FormField id="equipe-status" label="Status" error={errors.status?.message}>
          {(c) => (
            <NativeSelect {...c} {...register('status')}>
              {EQUIPE_STATUS_OPCOES.map((opcao) => (
                <option key={opcao.value} value={opcao.value}>
                  {opcao.label}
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
          {ocupado ? 'Salvando…' : membro ? 'Salvar alterações' : 'Adicionar colaborador'}
        </Button>
      </DialogFooter>
    </form>
  );
};
