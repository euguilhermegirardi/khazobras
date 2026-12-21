import { Plus, Trash2 } from 'lucide-react';
import { type Control, type FieldErrors, useFieldArray, useWatch, type UseFormRegister } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { RDO_EQUIPE_MAX, RDO_QUANTIDADE_MAX } from '../constants';
import { somarEquipe, type RdoFormValues } from '../rdoForm';

interface RdoEquipeCamposProps {
  control: Control<RdoFormValues>;
  register: UseFormRegister<RdoFormValues>;
  errors: FieldErrors<RdoFormValues>;
  disabled: boolean;
}

/** Equipe presente: lista dinâmica de função + quantidade, com o total de pessoas calculado ao vivo. */
export const RdoEquipeCampos = ({ control, register, errors, disabled }: RdoEquipeCamposProps) => {
  // Hooks
  const { fields, append, remove } = useFieldArray({ control, name: 'equipe' });
  const equipe = useWatch({ control, name: 'equipe' });

  // Constants derivadas
  const total = somarEquipe(equipe ?? []);
  const cheia = fields.length >= RDO_EQUIPE_MAX;
  const erroGeral = errors.equipe?.root?.message ?? errors.equipe?.message;

  // Functions
  const handleAdicionar = () => append({ funcao: '', quantidade: '' }, { shouldFocus: true });

  // Return
  return (
    <fieldset className="flex flex-col gap-2" disabled={disabled}>
      <legend className="mb-1 text-[11px] font-medium text-muted-foreground">Equipe presente</legend>

      {fields.length === 0 && (
        <p className="text-[13px] text-muted-foreground">
          Nenhuma função adicionada. Use “Adicionar função” para registrar quem esteve na obra.
        </p>
      )}

      {fields.map((campo, i) => {
        const erroFuncao = errors.equipe?.[i]?.funcao?.message;
        const erroQuantidade = errors.equipe?.[i]?.quantidade?.message;
        return (
          <div key={campo.id} className="grid grid-cols-[minmax(0,1fr)_7rem_auto] items-start gap-2">
            <div className="flex min-w-0 flex-col gap-1">
              <Input
                aria-label={`Função da linha ${i + 1}`}
                aria-invalid={Boolean(erroFuncao)}
                aria-describedby={erroFuncao ? `rdo-equipe-${i}-funcao-erro` : undefined}
                autoComplete="off"
                placeholder="Ex.: Pedreiro"
                {...register(`equipe.${i}.funcao`)}
              />
              {erroFuncao && (
                <p id={`rdo-equipe-${i}-funcao-erro`} className="text-[11px] text-danger">
                  {erroFuncao}
                </p>
              )}
            </div>
            <div className="flex min-w-0 flex-col gap-1">
              <Input
                aria-label={`Quantidade da linha ${i + 1}`}
                aria-invalid={Boolean(erroQuantidade)}
                aria-describedby={erroQuantidade ? `rdo-equipe-${i}-quantidade-erro` : undefined}
                inputMode="numeric"
                autoComplete="off"
                placeholder="Pessoas"
                className="text-right tabular-nums"
                {...register(`equipe.${i}.quantidade`)}
              />
              {erroQuantidade && (
                <p id={`rdo-equipe-${i}-quantidade-erro`} className="text-[11px] text-danger">
                  {erroQuantidade}
                </p>
              )}
            </div>
            <Button
              type="button"
              size="icon"
              variant="outline"
              aria-label={`Remover a linha ${i + 1} da equipe`}
              onClick={() => remove(i)}
            >
              <Trash2 aria-hidden />
            </Button>
          </div>
        );
      })}

      {erroGeral && <p className="text-[11px] text-danger">{erroGeral}</p>}

      <div className="flex items-center justify-between gap-3">
        <Button type="button" size="sm" variant="outline" onClick={handleAdicionar} disabled={cheia}>
          <Plus aria-hidden />
          Adicionar função
        </Button>
        <p className="text-[13px]" aria-live="polite">
          <span className="text-muted-foreground">Total de pessoas: </span>
          <strong className="font-medium tabular-nums">{total}</strong>
        </p>
      </div>
      <p className="text-[11px] text-muted-foreground">
        {cheia
          ? `Limite de ${RDO_EQUIPE_MAX} funções atingido.`
          : `Até ${RDO_EQUIPE_MAX} funções, cada uma uma só vez, com 1 a ${RDO_QUANTIDADE_MAX} pessoas.`}
      </p>
    </fieldset>
  );
};
