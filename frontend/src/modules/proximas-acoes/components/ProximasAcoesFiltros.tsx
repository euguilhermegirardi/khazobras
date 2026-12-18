import { FormField } from '@/components/FormField';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { ACAO_BUSCA_MAX, STATUS_OPCOES, STATUS_TODOS } from '../constants';

interface ProximasAcoesFiltrosProps {
  busca: string;
  /** Valor do request ou `STATUS_TODOS`. */
  status: string;
  onBuscaChange: (busca: string) => void;
  onStatusChange: (status: string) => void;
}

/** Busca na descrição e no responsável, e filtro por status. */
export const ProximasAcoesFiltros = ({ busca, status, onBuscaChange, onStatusChange }: ProximasAcoesFiltrosProps) => (
  <div className="grid gap-3.5 sm:grid-cols-[minmax(0,1fr)_13rem]">
    <FormField id="acoes-busca" label="Buscar">
      {(c) => (
        <Input
          {...c}
          type="search"
          autoComplete="off"
          maxLength={ACAO_BUSCA_MAX}
          placeholder="Descrição ou responsável"
          value={busca}
          onChange={(e) => onBuscaChange(e.target.value)}
        />
      )}
    </FormField>
    <FormField id="acoes-filtro-status" label="Status">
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
