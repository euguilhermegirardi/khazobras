import { Eye, EyeOff } from 'lucide-react';
import { type ComponentProps, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

interface SenhaInputProps extends Omit<ComponentProps<typeof Input>, 'type'> {
  /** Nome do campo, para o rótulo do botão ("Mostrar nova senha"). */
  rotulo: string;
}

/** Campo de senha com mostrar/ocultar. Começa oculto; o estado é só visual e nunca guarda o valor. */
export const SenhaInput = ({ rotulo, ...props }: SenhaInputProps) => {
  // Estados
  const [visivel, setVisivel] = useState(false);

  // Functions
  const handleToggle = () => setVisivel((atual) => !atual);

  // Return
  return (
    <div className="flex items-center gap-1.5">
      <Input {...props} type={visivel ? 'text' : 'password'} />
      <Button
        type="button"
        size="icon"
        variant="outline"
        aria-label={`${visivel ? 'Ocultar' : 'Mostrar'} ${rotulo}`}
        onClick={handleToggle}
      >
        {visivel ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
      </Button>
    </div>
  );
};
