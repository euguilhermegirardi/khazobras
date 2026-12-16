import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { ErroAlert } from '@/components/ErroAlert';
import { FormField } from '@/components/FormField';
import { Button } from '@/components/ui/button';
import { DialogFooter } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { useEnvioUnico } from '@/hooks/useEnvioUnico';
import type { EstoqueItem } from '@/interfaces/estoque';
import { ApiError } from '@/services/apiClient';
import { toMensagemErro, type MensagemErro } from '@/utils/erros';
import { mapServerErrors } from '@/utils/serverErrors';
import { ESTOQUE_NOME_MAX, ESTOQUE_UNIDADE_MAX, UNIDADES_SUGERIDAS } from '../constants';
import {
  ESTOQUE_ITEM_CAMPOS_SERVIDOR,
  ESTOQUE_ITEM_FORM_VAZIO,
  estoqueItemFormSchema,
  type EstoqueItemCampo,
  type EstoqueItemFormValues,
  toEstoqueItemBody,
  toEstoqueItemFormValues,
} from '../estoqueItemForm';
import { useAtualizarEstoqueItem, useCriarEstoqueItem } from '../hooks';

interface EstoqueItemFormProps {
  obraId: string;
  /** Item em edição; sem ele, cria um novo. */
  item: EstoqueItem | null;
  onCancel: () => void;
  onSaved: (mensagem: string) => void;
}

const MENSAGEM_FALHA = 'Não foi possível salvar o item. Tente novamente.';
const NAO_ENCONTRADO = 'Item não encontrado: ele pode ter sido removido. Feche e confira a lista.';
const LISTA_UNIDADES_ID = 'estoque-unidades-sugeridas';

/** Formulário do item de estoque (criar ou editar nome e unidade). Só existe com o diálogo aberto. */
export const EstoqueItemForm = ({ obraId, item, onCancel, onSaved }: EstoqueItemFormProps) => {
  // Estados
  const [formError, setFormError] = useState<MensagemErro | null>(null);
  // Hooks
  const envio = useEnvioUnico();
  const criar = useCriarEstoqueItem(obraId);
  const atualizar = useAtualizarEstoqueItem(obraId);
  const {
    register,
    handleSubmit,
    setError,
    setFocus,
    formState: { errors },
  } = useForm<EstoqueItemFormValues>({
    resolver: zodResolver(estoqueItemFormSchema),
    defaultValues: item ? toEstoqueItemFormValues(item) : ESTOQUE_ITEM_FORM_VAZIO,
  });

  // Constants derivadas
  const ocupado = criar.isPending || atualizar.isPending || envio.enviando;

  // Functions
  const handleServerError = (error: unknown) => {
    const { campos, gerais } = mapServerErrors(
      error instanceof ApiError ? error.fieldErrors : undefined,
      ESTOQUE_ITEM_CAMPOS_SERVIDOR,
    );
    for (const [campo, message] of Object.entries(campos)) {
      setError(campo as EstoqueItemCampo, { type: 'server', message });
    }
    const primeiro = Object.keys(campos)[0];
    if (primeiro) setFocus(primeiro as EstoqueItemCampo);
    if (gerais.length > 0) setFormError({ message: gerais.join(' ') });
    else if (primeiro) setFormError(null);
    else setFormError(toMensagemErro(error, MENSAGEM_FALHA, NAO_ENCONTRADO));
  };

  const onSubmit = handleSubmit((values) =>
    envio.executar(async () => {
      setFormError(null);
      try {
        const body = toEstoqueItemBody(values);
        if (item) await atualizar.mutateAsync({ id: item.id, body });
        else await criar.mutateAsync(body);
        envio.concluir();
        onSaved(item ? 'Item atualizado.' : 'Item adicionado. Registre uma entrada para lançar o saldo.');
      } catch (error) {
        handleServerError(error);
      }
    }),
  );

  // Return
  return (
    <form onSubmit={(e) => void onSubmit(e)} noValidate className="grid gap-3.5">
      {formError && <ErroAlert erro={formError} />}

      <FormField id="estoque-item-nome" label="Nome" error={errors.nome?.message}>
        {(c) => (
          <Input
            {...c}
            autoComplete="off"
            aria-required
            maxLength={ESTOQUE_NOME_MAX}
            placeholder="Ex.: Cimento CP-II"
            {...register('nome')}
          />
        )}
      </FormField>

      <FormField
        id="estoque-item-unidade"
        label="Unidade"
        error={errors.unidade?.message}
        hint="Escolha uma sugestão ou escreva a sua (ex.: saco, kg, m²)."
      >
        {(c) => (
          <>
            <Input
              {...c}
              list={LISTA_UNIDADES_ID}
              autoComplete="off"
              aria-required
              maxLength={ESTOQUE_UNIDADE_MAX}
              {...register('unidade')}
            />
            <datalist id={LISTA_UNIDADES_ID}>
              {UNIDADES_SUGERIDAS.map((unidade) => (
                <option key={unidade} value={unidade}>
                  {unidade}
                </option>
              ))}
            </datalist>
          </>
        )}
      </FormField>

      {!item && (
        <p className="text-[12px] text-muted-foreground">
          O saldo do item começa em 0. Depois de adicionar, use &quot;Registrar movimentação&quot; para lançar uma
          entrada.
        </p>
      )}

      <DialogFooter className="mt-1">
        <Button type="button" variant="outline" onClick={onCancel} disabled={ocupado}>
          Cancelar
        </Button>
        <Button type="submit" disabled={ocupado}>
          {ocupado ? 'Salvando…' : item ? 'Salvar alterações' : 'Adicionar item'}
        </Button>
      </DialogFooter>
    </form>
  );
};
