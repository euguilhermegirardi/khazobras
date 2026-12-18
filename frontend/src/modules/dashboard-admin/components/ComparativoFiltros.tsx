import { FormField } from '@/components/FormField';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { COMPARATIVO_BUSCA_MAX, STATUS_OPCOES, STATUS_TODOS } from '../constants';

interface ComparativoFiltrosProps {
  busca: string;
  /** Valor do request ou `STATUS_TODOS`. */
  status: string;
  onBuscaChange: (busca: string) => void;
  onStatusChange: (status: string) => void;
}

/** Busca pelo nome da obra e filtro por status. */
export const ComparativoFiltros = ({ busca, status, onBuscaChange, onStatusChange }: ComparativoFiltrosProps) => (
  <div className="grid gap-3.5 sm:grid-cols-[minmax(0,1fr)_13rem]">
    <FormField id="comparativo-busca" label="Buscar">
      {(c) => (
        <Input
          {...c}
          type="search"
          autoComplete="off"
          maxLength={COMPARATIVO_BUSCA_MAX}
          placeholder="Nome da obra"
          value={busca}
          onChange={(e) => onBuscaChange(e.target.value)}
        />
      )}
    </FormField>
    <FormField id="comparativo-filtro-status" label="Status">
      {(c) => (
        <NativeSelect {...c} value={status} onChange={(e) => onStatusChange(e.target.value)}>
          <option value={STATUS_TODOS}>Todos os status</option>
          {STATUS_OPCOES.map((opcao) => (
            <option key={opcao.value} value={opcao.value}>
              {opcao.label}
            </option>
          ))}
        </NativeSelect>
      )}
    </FormField>
  </div>
);
