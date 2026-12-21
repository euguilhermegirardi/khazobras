import * as React from 'react';
import * as CheckboxPrimitive from '@radix-ui/react-checkbox';
import { CheckIcon } from 'lucide-react';
import { cn } from '@/utils/cn';

// Base: shadcn/ui Checkbox (new-york-v4), escrito à mão a partir do @radix-ui/react-checkbox (instalado pelo npm)
// porque ui.shadcn.com é bloqueado neste ambiente. Reconciliar com `npx shadcn@latest add checkbox`.
// Tokens do tema: marcado = `bg-primary`; borda desmarcada = `border-input` (>= 3:1 contra bg-card e bg-background nos
// dois temas, WCAG 1.4.11; o token foi corrigido globalmente, ver src/test/contraste.test.ts).
function Checkbox({ className, ...props }: React.ComponentProps<typeof CheckboxPrimitive.Root>) {
  return (
    <CheckboxPrimitive.Root
      data-slot="checkbox"
      className={cn(
        'peer size-4 shrink-0 rounded-[4px] border border-input bg-card outline-none transition-shadow focus-visible:ring-[3px] focus-visible:ring-ring/70 disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:border-primary data-[state=checked]:bg-primary data-[state=checked]:text-primary-foreground',
        className,
      )}
      {...props}
    >
      <CheckboxPrimitive.Indicator
        data-slot="checkbox-indicator"
        className="flex items-center justify-center text-current"
      >
        <CheckIcon className="size-3.5" />
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  );
}

export { Checkbox };
