import { FormField } from '@/components/FormField';
import { Input } from '@/components/ui/input';
import { PRESTADOR_BUSCA_MAX } from '../constants';

interface PrestadoresFiltrosProps {
  busca: string;
  onBuscaChange: (busca: string) => void;
}

/** Busca por texto (nome ou função). */
export const PrestadoresFiltros = ({ busca, onBuscaChange }: PrestadoresFiltrosProps) => (
  <div className="grid gap-3.5 sm:grid-cols-[minmax(0,1fr)]">
    <FormField id="prestadores-busca" label="Buscar">
      {(c) => (
        <Input
          {...c}
          type="search"
          autoComplete="off"
          maxLength={PRESTADOR_BUSCA_MAX}
          placeholder="Nome ou função"
          value={busca}
          onChange={(e) => onBuscaChange(e.target.value)}
        />
      )}
    </FormField>
  </div>
);
