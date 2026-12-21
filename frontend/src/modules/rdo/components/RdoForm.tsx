import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { ErroAlert } from '@/components/ErroAlert';
import { FormField } from '@/components/FormField';
import { Button } from '@/components/ui/button';
import { DialogFooter } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { useEnvioUnico } from '@/hooks/useEnvioUnico';
import type { Rdo } from '@/interfaces/rdo';
import { ApiError } from '@/services/apiClient';
import { toDateOnly } from '@/utils/dates';
import { toMensagemErro, type MensagemErro } from '@/utils/erros';
import { mapServerErrors } from '@/utils/serverErrors';
import {
  CLIMA_LABEL,
  CLIMA_REQUEST,
  CLIMAS,
  CONDICAO_LABEL,
  CONDICAO_REQUEST,
  CONDICOES,
  RDO_ANO_MINIMO,
  RDO_OBSERVACOES_MAX,
  RDO_OCORRENCIAS_MAX,
  RDO_SERVICOS_MAX,
} from '../constants';
import { useAtualizarRdo, useCriarRdo } from '../hooks';
import {
  RDO_CAMPOS_SERVIDOR,
  RDO_FORM_VAZIO,
  rdoFormSchema,
  type RdoCampo,
  type RdoFormValues,
  separarErrosDeEquipe,
  toRdoBody,
  toRdoFormValues,
} from '../rdoForm';
import { RdoEquipeCampos } from './RdoEquipeCampos';
import { RdoTextoCampo } from './RdoTextoCampo';

interface RdoFormProps {
  obraId: string;
  /** RDO em edição (detalhe já carregado); sem ele, cria um novo. */
  rdo: Rdo | null;
  onCancel: () => void;
  onSaved: (mensagem: string) => void;
}

const MENSAGEM_FALHA = 'Não foi possível salvar o RDO. Tente novamente.';
const NAO_ENCONTRADO = 'RDO não encontrado: ele pode ter sido removido. Feche e confira a lista.';
const DATA_MIN = `${RDO_ANO_MINIMO}-01-01`;

/** Formulário do RDO (registrar ou editar). Só existe com o diálogo aberto. */
export const RdoForm = ({ obraId, rdo, onCancel, onSaved }: RdoFormProps) => {
  // Estados
  const [formError, setFormError] = useState<MensagemErro | null>(null);
  // O "hoje" de quando o formulário abriu: limite da data e da validação.
  const [hoje] = useState(() => new Date());
  // Hooks
  const envio = useEnvioUnico();
  const criar = useCriarRdo(obraId);
  const atualizar = useAtualizarRdo(obraId);
  const {
    register,
    handleSubmit,
    setError,
    setFocus,
    control,
    formState: { errors },
  } = useForm<RdoFormValues>({
    resolver: zodResolver(rdoFormSchema(hoje)),
    defaultValues: rdo ? toRdoFormValues(rdo) : RDO_FORM_VAZIO(hoje),
  });

  const servicos = useWatch({ control, name: 'servicosExecutados' });
  const ocorrencias = useWatch({ control, name: 'ocorrencias' });
  const observacoes = useWatch({ control, name: 'observacoes' });

  // Constants derivadas
  const ocupado = criar.isPending || atualizar.isPending || envio.enviando;
  const hojeTexto = toDateOnly(hoje);

  // Functions
  const handleServerError = (error: unknown) => {
    if (error instanceof ApiError && error.kind === 'conflict') {
      // 409: já existe RDO desta obra nesta data.
      setError('data', { type: 'server', message: error.message });
      setFocus('data');
      setFormError(null);
      return;
    }
    const { linhas, resto } = separarErrosDeEquipe(error instanceof ApiError ? error.fieldErrors : undefined);
    const { campos, gerais } = mapServerErrors(resto, RDO_CAMPOS_SERVIDOR);
    for (const [campo, message] of Object.entries(campos)) {
      setError(campo as RdoCampo, { type: 'server', message });
    }
    let linhasComErro = 0;
    for (const [indice, porCampo] of Object.entries(linhas)) {
      if (porCampo.funcao) setError(`equipe.${Number(indice)}.funcao`, { type: 'server', message: porCampo.funcao });
      if (porCampo.quantidade)
        setError(`equipe.${Number(indice)}.quantidade`, { type: 'server', message: porCampo.quantidade });
      linhasComErro += 1;
    }
    const primeiro = Object.keys(campos)[0];
    if (primeiro) setFocus(primeiro as RdoCampo);
    const mapeado = primeiro !== undefined || linhasComErro > 0;
    if (gerais.length > 0) setFormError({ message: gerais.join(' ') });
    else if (mapeado) setFormError(null);
    else setFormError(toMensagemErro(error, MENSAGEM_FALHA, NAO_ENCONTRADO));
  };

  const onSubmit = handleSubmit((values) =>
    envio.executar(async () => {
      setFormError(null);
      try {
        const body = toRdoBody(values);
        if (rdo) await atualizar.mutateAsync({ id: rdo.id, body });
        else await criar.mutateAsync(body);
        envio.concluir();
        onSaved(rdo ? 'RDO atualizado.' : 'RDO registrado.');
      } catch (error) {
        handleServerError(error);
      }
    }),
  );

  // Return
  return (
    <form onSubmit={(e) => void onSubmit(e)} noValidate className="grid gap-3.5">
      {formError && <ErroAlert erro={formError} />}

      <div className="grid gap-3.5 sm:grid-cols-[11rem_minmax(0,1fr)]">
        <FormField id="rdo-data" label="Data" error={errors.data?.message}>
          {(c) => <Input {...c} type="date" min={DATA_MIN} max={hojeTexto} aria-required {...register('data')} />}
        </FormField>
        <FormField id="rdo-condicao" label="Condição de trabalho" error={errors.condicaoTrabalho?.message}>
          {(c) => (
            <NativeSelect {...c} aria-required {...register('condicaoTrabalho')}>
              <option value="">Selecione</option>
              {CONDICOES.map((condicao) => (
                <option key={condicao} value={CONDICAO_REQUEST[condicao]}>
                  {CONDICAO_LABEL[condicao]}
                </option>
              ))}
            </NativeSelect>
          )}
        </FormField>
      </div>

      <div className="grid gap-3.5 sm:grid-cols-2">
        <FormField id="rdo-clima-manha" label="Clima da manhã" error={errors.climaManha?.message}>
          {(c) => (
            <NativeSelect {...c} aria-required {...register('climaManha')}>
              <option value="">Selecione</option>
              {CLIMAS.map((clima) => (
                <option key={clima} value={CLIMA_REQUEST[clima]}>
                  {CLIMA_LABEL[clima]}
                </option>
              ))}
            </NativeSelect>
          )}
        </FormField>
        <FormField id="rdo-clima-tarde" label="Clima da tarde" error={errors.climaTarde?.message}>
          {(c) => (
            <NativeSelect {...c} aria-required {...register('climaTarde')}>
              <option value="">Selecione</option>
              {CLIMAS.map((clima) => (
                <option key={clima} value={CLIMA_REQUEST[clima]}>
                  {CLIMA_LABEL[clima]}
                </option>
              ))}
            </NativeSelect>
          )}
        </FormField>
      </div>

      <RdoEquipeCampos control={control} register={register} errors={errors} disabled={ocupado} />

      <RdoTextoCampo
        id="rdo-servicos"
        label="Serviços executados"
        error={errors.servicosExecutados?.message}
        obrigatorio
        max={RDO_SERVICOS_MAX}
        tamanho={servicos.length}
        rows={5}
        registro={register('servicosExecutados')}
      />
      <RdoTextoCampo
        id="rdo-ocorrencias"
        label="Ocorrências (opcional)"
        error={errors.ocorrencias?.message}
        hint="Acidentes, atrasos, falta de material, visitas, paralisações."
        max={RDO_OCORRENCIAS_MAX}
        tamanho={ocorrencias.length}
        rows={3}
        registro={register('ocorrencias')}
      />
      <RdoTextoCampo
        id="rdo-observacoes"
        label="Observações (opcional)"
        error={errors.observacoes?.message}
        max={RDO_OBSERVACOES_MAX}
        tamanho={observacoes.length}
        rows={3}
        registro={register('observacoes')}
      />

      <DialogFooter className="mt-1">
        <Button type="button" variant="outline" onClick={onCancel} disabled={ocupado}>
          Cancelar
        </Button>
        <Button type="submit" disabled={ocupado}>
          {ocupado ? 'Salvando…' : rdo ? 'Salvar alterações' : 'Registrar RDO'}
        </Button>
      </DialogFooter>
    </form>
  );
};
