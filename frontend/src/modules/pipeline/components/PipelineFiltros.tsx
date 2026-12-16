import { FormField } from '@/components/FormField';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { ETAPA_OPCOES, ETAPA_TODAS, PIPELINE_BUSCA_MAX } from '../constants';

interface PipelineFiltrosProps {
  busca: string;
  /** Valor do request ou `ETAPA_TODAS`. */
  etapa: string;
  onBuscaChange: (busca: string) => void;
  onEtapaChange: (etapa: string) => void;
}

/** Busca pelo nome do cliente potencial e filtro por etapa. */
export const PipelineFiltros = ({ busca, etapa, onBuscaChange, onEtapaChange }: PipelineFiltrosProps) => (
  <div className="grid gap-3.5 sm:grid-cols-[minmax(0,1fr)_13rem]">
    <FormField id="pipeline-busca" label="Buscar">
      {(c) => (
        <Input
          {...c}
          type="search"
          autoComplete="off"
          maxLength={PIPELINE_BUSCA_MAX}
          placeholder="Nome do cliente potencial"
          value={busca}
          onChange={(e) => onBuscaChange(e.target.value)}
        />
      )}
    </FormField>
    <FormField id="pipeline-filtro-etapa" label="Etapa">
      {(c) => (
        <NativeSelect {...c} value={etapa} onChange={(e) => onEtapaChange(e.target.value)}>
          <option value={ETAPA_TODAS}>Todas as etapas</option>
          {ETAPA_OPCOES.map((opcao) => (
            <option key={opcao.value} value={opcao.value}>
              {opcao.label}
            </option>
          ))}
        </NativeSelect>
      )}
    </FormField>
  </div>
);
