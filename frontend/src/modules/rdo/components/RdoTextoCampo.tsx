import type { UseFormRegisterReturn } from 'react-hook-form';
import { FormField } from '@/components/FormField';
import { Textarea } from '@/components/ui/textarea';

interface RdoTextoCampoProps {
  id: string;
  label: string;
  error?: string;
  /** Texto de ajuda (some quando há erro). */
  hint?: string;
  /** Marca o campo como obrigatório para leitores de tela. */
  obrigatorio?: boolean;
  /** Limite do backend, para o contador. */
  max: number;
  /** Tamanho atual do texto (com espaços nas pontas, como o usuário vê). */
  tamanho: number;
  rows?: number;
  registro: UseFormRegisterReturn;
}

/** Textarea do RDO com contador de caracteres ("120 de 4000"). */
export const RdoTextoCampo = ({
  id,
  label,
  error,
  hint,
  obrigatorio = false,
  max,
  tamanho,
  rows = 4,
  registro,
}: RdoTextoCampoProps) => (
  <div className="flex flex-col gap-1">
    <FormField id={id} label={label} error={error} hint={hint}>
      {(c) => <Textarea {...c} rows={rows} aria-required={obrigatorio || undefined} {...registro} />}
    </FormField>
    <p
      className={tamanho > max ? 'text-right text-[11px] text-danger' : 'text-right text-[11px] text-muted-foreground'}
    >
      {tamanho} de {max} caracteres
    </p>
  </div>
);
