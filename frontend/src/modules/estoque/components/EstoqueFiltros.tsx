import { FormField } from '@/components/FormField';
import { Input } from '@/components/ui/input';
import { ESTOQUE_BUSCA_MAX } from '../constants';

interface EstoqueFiltrosProps {
  busca: string;
  onBuscaChange: (busca: string) => void;
}

/** Busca por texto (nome ou unidade). */
export const EstoqueFiltros = ({ busca, onBuscaChange }: EstoqueFiltrosProps) => (
  <div className="grid gap-3.5 sm:grid-cols-[minmax(0,1fr)]">
    <FormField id="estoque-busca" label="Buscar">
      {(c) => (
        <Input
          {...c}
          type="search"
          autoComplete="off"
          maxLength={ESTOQUE_BUSCA_MAX}
          placeholder="Nome ou unidade"
          value={busca}
          onChange={(e) => onBuscaChange(e.target.value)}
        />
      )}
    </FormField>
  </div>
);
