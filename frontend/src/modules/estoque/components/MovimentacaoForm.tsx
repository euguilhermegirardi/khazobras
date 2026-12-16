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
import type { EstoqueItem } from '@/interfaces/estoque';
import { ApiError } from '@/services/apiClient';
import { toDateOnly } from '@/utils/dates';
import { toMensagemErro, type MensagemErro } from '@/utils/erros';
import { formatQuantity } from '@/utils/format';
import { mapServerErrors } from '@/utils/serverErrors';
import { MOVIMENTACAO_DATA_MIN, MOVIMENTACAO_TIPO_OPCOES } from '../constants';
import { useRegistrarMovimentacao } from '../hooks';
import {
  MOVIMENTACAO_CAMPOS_SERVIDOR,
  movimentacaoFormSchema,
  movimentacaoFormVazio,
  type MovimentacaoCampo,
  type MovimentacaoFormValues,
  toMovimentacaoBody,
} from '../movimentacaoForm';

interface MovimentacaoFormProps {
  obraId: string;
  item: EstoqueItem;
  onCancel: () => void;
  onSaved: (mensagem: string) => void;
}

const MENSAGEM_FALHA = 'Não foi possível registrar a movimentação. Tente novamente.';
const NAO_ENCONTRADO = 'Item não encontrado: ele pode ter sido removido. Feche e confira a lista.';

/** Formulário de movimentação (entrada ou saída) de um item. Só existe com o diálogo aberto. */
export const MovimentacaoForm = ({ obraId, item, onCancel, onSaved }: MovimentacaoFormProps) => {
  // Estados
  const [formError, setFormError] = useState<MensagemErro | null>(null);
  // Hoje no fuso local, fixado na abertura: limite da data (sem futuro).
  const [hoje] = useState(() => toDateOnly(new Date()));
  // Hooks
  const envio = useEnvioUnico();
  const registrar = useRegistrarMovimentacao(obraId, item.id);
  const {
    register,
    handleSubmit,
    setError,
    setFocus,
    formState: { errors },
  } = useForm<MovimentacaoFormValues>({
    resolver: zodResolver(movimentacaoFormSchema),
    defaultValues: movimentacaoFormVazio(),
  });

  // Constants derivadas
  const ocupado = registrar.isPending || envio.enviando;

  // Functions
  const handleServerError = (error: unknown) => {
    // 409: saída maior que o saldo ou saldo acima do limite. A mensagem da API vai no campo da quantidade.
    if (error instanceof ApiError && error.kind === 'conflict') {
      setError('quantidade', { type: 'server', message: error.message });
      setFocus('quantidade');
      setFormError(null);
      return;
    }
    const { campos, gerais } = mapServerErrors(
      error instanceof ApiError ? error.fieldErrors : undefined,
      MOVIMENTACAO_CAMPOS_SERVIDOR,
    );
    for (const [campo, message] of Object.entries(campos)) {
      setError(campo as MovimentacaoCampo, { type: 'server', message });
    }
    const primeiro = Object.keys(campos)[0];
    if (primeiro) setFocus(primeiro as MovimentacaoCampo);
    if (gerais.length > 0) setFormError({ message: gerais.join(' ') });
    else if (primeiro) setFormError(null);
    else setFormError(toMensagemErro(error, MENSAGEM_FALHA, NAO_ENCONTRADO));
  };

  const onSubmit = handleSubmit((values) =>
    envio.executar(async () => {
      setFormError(null);
      try {
        const resultado = await registrar.mutateAsync(toMovimentacaoBody(values));
        envio.concluir();
        const rotulo = values.tipo === 'entrada' ? 'Entrada registrada' : 'Saída registrada';
        onSaved(`${rotulo}. Saldo: ${formatQuantity(resultado.quantidadeAtual)} ${item.unidade}`);
      } catch (error) {
        handleServerError(error);
      }
    }),
  );

  // Return
  return (
    <form onSubmit={(e) => void onSubmit(e)} noValidate className="grid gap-3.5">
      <p className="rounded-md bg-muted px-3 py-2 text-[13px]">
        Saldo atual de <span className="font-medium">{item.nome}</span>:{' '}
        <span className="font-semibold tabular-nums">
          {formatQuantity(item.quantidadeAtual)} {item.unidade}
        </span>
      </p>

      {formError && <ErroAlert erro={formError} />}

      <div className="grid gap-3.5 sm:grid-cols-2">
        <FormField id="movimentacao-tipo" label="Tipo" error={errors.tipo?.message}>
          {(c) => (
            <NativeSelect {...c} {...register('tipo')}>
              {MOVIMENTACAO_TIPO_OPCOES.map((opcao) => (
                <option key={opcao.value} value={opcao.value}>
                  {opcao.label}
                </option>
              ))}
            </NativeSelect>
          )}
        </FormField>
        <FormField id="movimentacao-data" label="Data" error={errors.data?.message}>
          {(c) => (
            <Input {...c} type="date" min={MOVIMENTACAO_DATA_MIN} max={hoje} aria-required {...register('data')} />
          )}
        </FormField>
      </div>

      <FormField
        id="movimentacao-quantidade"
        label={`Quantidade (${item.unidade})`}
        error={errors.quantidade?.message}
        hint="Até 2 casas decimais. Ex.: 25,5"
      >
        {(c) => <Input {...c} inputMode="decimal" autoComplete="off" aria-required {...register('quantidade')} />}
      </FormField>

      <DialogFooter className="mt-1">
        <Button type="button" variant="outline" onClick={onCancel} disabled={ocupado}>
          Cancelar
        </Button>
        <Button type="submit" disabled={ocupado}>
          {ocupado ? 'Registrando…' : 'Registrar'}
        </Button>
      </DialogFooter>
    </form>
  );
};
