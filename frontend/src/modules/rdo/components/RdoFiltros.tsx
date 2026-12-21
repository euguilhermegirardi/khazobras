import { FormField } from '@/components/FormField';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { RDO_ANO_MAXIMO, RDO_ANO_MINIMO } from '../constants';
import type { ErrosPeriodo } from '../filtros';

interface RdoFiltrosProps {
  dataInicio: string;
  dataFim: string;
  erros: ErrosPeriodo;
  /** Algum campo preenchido: mostra "Limpar". */
  filtrando: boolean;
  onChange: (campo: 'dataInicio' | 'dataFim', valor: string) => void;
  onLimpar: () => void;
}

const DATA_MIN = `${RDO_ANO_MINIMO}-01-01`;
const DATA_MAX = `${RDO_ANO_MAXIMO}-12-31`;

/** Período da lista (inclusivo nos dois lados), mais "Limpar". */
export const RdoFiltros = ({ dataInicio, dataFim, erros, filtrando, onChange, onLimpar }: RdoFiltrosProps) => (
  <div className="grid items-start gap-3.5 sm:grid-cols-[11rem_11rem_minmax(0,1fr)]">
    <FormField id="rdo-filtro-inicio" label="De" error={erros.dataInicio}>
      {(c) => (
        <Input
          {...c}
          type="date"
          min={DATA_MIN}
          max={DATA_MAX}
          value={dataInicio}
          onChange={(e) => onChange('dataInicio', e.target.value)}
        />
      )}
    </FormField>
    <FormField id="rdo-filtro-fim" label="Até" error={erros.dataFim}>
      {(c) => (
        <Input
          {...c}
          type="date"
          min={DATA_MIN}
          max={DATA_MAX}
          value={dataFim}
          onChange={(e) => onChange('dataFim', e.target.value)}
        />
      )}
    </FormField>
    {filtrando && (
      <div className="flex justify-end sm:pt-[1.1rem]">
        <Button type="button" variant="outline" size="sm" onClick={onLimpar}>
          Limpar
        </Button>
      </div>
    )}
  </div>
);
