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
import type { Fornecedor } from '@/interfaces/fornecedores';
import { ApiError } from '@/services/apiClient';
import { toMensagemErro, type MensagemErro } from '@/utils/erros';
import { mapServerErrors } from '@/utils/serverErrors';
import { FORNECEDOR_ATIVO_LABEL } from '../constants';
import {
  FORNECEDOR_CAMPOS_SERVIDOR,
  FORNECEDOR_FORM_VAZIO,
  fornecedorFormSchema,
  type FornecedorCampo,
  type FornecedorFormValues,
  toFornecedorBody,
  toFornecedorFormValues,
} from '../fornecedorForm';
import { useAtualizarFornecedor, useCriarFornecedor } from '../hooks';

interface FornecedorFormProps {
  /** Fornecedor em edição; sem ele, cria um novo. */
  fornecedor: Fornecedor | null;
  /** Sugestões de categoria (as já usadas no cadastro). */
  categorias: string[];
  onCancel: () => void;
  onSaved: (mensagem: string) => void;
}

const MENSAGEM_FALHA = 'Não foi possível salvar o fornecedor. Tente novamente.';
const NAO_ENCONTRADO = 'Fornecedor não encontrado: ele pode ter sido removido. Feche e confira a lista.';
const LISTA_CATEGORIAS_ID = 'fornecedor-categorias';

/** Formulário de fornecedor (criar ou editar). Só existe com o diálogo aberto. */
export const FornecedorForm = ({ fornecedor, categorias, onCancel, onSaved }: FornecedorFormProps) => {
  // Estados
  const [formError, setFormError] = useState<MensagemErro | null>(null);
  // Hooks
  const envio = useEnvioUnico();
  const criar = useCriarFornecedor();
  const atualizar = useAtualizarFornecedor();
  const {
    register,
    handleSubmit,
    setError,
    setFocus,
    formState: { errors },
  } = useForm<FornecedorFormValues>({
    resolver: zodResolver(fornecedorFormSchema),
    defaultValues: fornecedor ? toFornecedorFormValues(fornecedor) : FORNECEDOR_FORM_VAZIO,
  });

  // Constants derivadas
  const ocupado = criar.isPending || atualizar.isPending || envio.enviando;

  // Functions
  const handleServerError = (error: unknown) => {
    const { campos, gerais } = mapServerErrors(
      error instanceof ApiError ? error.fieldErrors : undefined,
      FORNECEDOR_CAMPOS_SERVIDOR,
    );
    // 409: CNPJ/CPF já cadastrado em outro fornecedor. A mensagem da API não revela qual.
    if (error instanceof ApiError && error.kind === 'conflict') campos.cnpjCpf = error.message;
    for (const [campo, message] of Object.entries(campos)) {
      setError(campo as FornecedorCampo, { type: 'server', message });
    }
    const primeiro = Object.keys(campos)[0];
    if (primeiro) setFocus(primeiro as FornecedorCampo);
    if (gerais.length > 0) setFormError({ message: gerais.join(' ') });
    else if (primeiro) setFormError(null);
    else setFormError(toMensagemErro(error, MENSAGEM_FALHA, NAO_ENCONTRADO));
  };

  const onSubmit = handleSubmit((values) =>
    envio.executar(async () => {
      setFormError(null);
      try {
        const body = toFornecedorBody(values);
        if (fornecedor) await atualizar.mutateAsync({ id: fornecedor.id, body });
        else await criar.mutateAsync(body);
        envio.concluir();
        onSaved(fornecedor ? 'Fornecedor atualizado.' : 'Fornecedor adicionado.');
      } catch (error) {
        handleServerError(error);
      }
    }),
  );

  // Return
  return (
    <form onSubmit={(e) => void onSubmit(e)} noValidate className="grid gap-3.5">
      {formError && <ErroAlert erro={formError} />}

      <FormField id="fornecedor-nome" label="Nome" error={errors.nome?.message}>
        {(c) => <Input {...c} autoComplete="off" aria-required {...register('nome')} />}
      </FormField>

      <div className="grid gap-3.5 sm:grid-cols-2">
        <FormField
          id="fornecedor-cnpj"
          label="CNPJ/CPF"
          error={errors.cnpjCpf?.message}
          hint="Opcional. Com ou sem pontos e traço."
        >
          {(c) => <Input {...c} inputMode="numeric" autoComplete="off" {...register('cnpjCpf')} />}
        </FormField>
        <FormField id="fornecedor-contato" label="Contato" error={errors.contato?.message}>
          {(c) => <Input {...c} autoComplete="off" placeholder="Telefone ou e-mail" {...register('contato')} />}
        </FormField>
      </div>

      <div className="grid gap-3.5 sm:grid-cols-2">
        <FormField id="fornecedor-categoria" label="Categoria" error={errors.categoria?.message}>
          {(c) => (
            <>
              <Input
                {...c}
                list={LISTA_CATEGORIAS_ID}
                autoComplete="off"
                placeholder="Ex.: Cimento"
                {...register('categoria')}
              />
              <datalist id={LISTA_CATEGORIAS_ID}>
                {categorias.map((categoria) => (
                  <option key={categoria} value={categoria}>
                    {categoria}
                  </option>
                ))}
              </datalist>
            </>
          )}
        </FormField>
        <FormField id="fornecedor-situacao" label="Situação" error={errors.situacao?.message}>
          {(c) => (
            <NativeSelect {...c} {...register('situacao')}>
              <option value="ativo">{FORNECEDOR_ATIVO_LABEL.ativo}</option>
              <option value="inativo">{FORNECEDOR_ATIVO_LABEL.inativo}</option>
            </NativeSelect>
          )}
        </FormField>
      </div>

      <DialogFooter className="mt-1">
        <Button type="button" variant="outline" onClick={onCancel} disabled={ocupado}>
          Cancelar
        </Button>
        <Button type="submit" disabled={ocupado}>
          {ocupado ? 'Salvando…' : fornecedor ? 'Salvar alterações' : 'Adicionar fornecedor'}
        </Button>
      </DialogFooter>
    </form>
  );
};
