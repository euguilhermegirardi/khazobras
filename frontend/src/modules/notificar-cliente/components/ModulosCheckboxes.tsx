import { Checkbox } from '@/components/ui/checkbox';
import { MODULOS_NOTIFICAVEIS } from '../constants';

interface ModulosCheckboxesProps {
  selecionados: string[];
  onToggle: (chave: string, marcado: boolean) => void;
  disabled?: boolean;
}

/** Os 8 módulos do cliente, com os mesmos nomes da sidebar dele. */
export const ModulosCheckboxes = ({ selecionados, onToggle, disabled = false }: ModulosCheckboxesProps) => (
  <div role="group" aria-label="Módulos atualizados" className="grid gap-x-6 gap-y-2.5 sm:grid-cols-2 lg:grid-cols-4">
    {MODULOS_NOTIFICAVEIS.map(({ chave, label }) => {
      const id = `modulo-${chave}`;
      return (
        <div key={chave} className="flex items-center gap-2">
          <Checkbox
            id={id}
            checked={selecionados.includes(chave)}
            disabled={disabled}
            onCheckedChange={(valor) => onToggle(chave, valor === true)}
          />
          <label htmlFor={id} className="cursor-pointer text-[13px] select-none">
            {label}
          </label>
        </div>
      );
    })}
  </div>
);
