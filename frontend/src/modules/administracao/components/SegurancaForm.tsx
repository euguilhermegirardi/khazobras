import { zodResolver } from '@hookform/resolvers/zod';
import { CircleCheck, Info, KeyRound } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { ErroAlert } from '@/components/ErroAlert';
import { FormField } from '@/components/FormField';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useEnvioUnico } from '@/hooks/useEnvioUnico';
import { ApiError } from '@/services/apiClient';
import { toMensagemErro, type MensagemErro } from '@/utils/erros';
import { mapServerErrors } from '@/utils/serverErrors';
import { MENSAGEM_SENHA_ATUAL_INCORRETA } from '../constants';
import { useTrocarSenha } from '../hooks';
import {
  SENHA_CAMPOS_SERVIDOR,
  SENHA_FORM_VAZIO,
  senhaFormSchema,
  type SenhaFormValues,
  toTrocarSenhaBody,
} from '../senhaForm';
import { SenhaInput } from './SenhaInput';

const MENSAGEM_FALHA = 'Não foi possível alterar a senha. Tente novamente.';
const MENSAGEM_CONTA_INATIVA = 'Sua conta está desativada e não pode alterar a senha. Fale com um Master.';
const DICA_NOVA_SENHA = 'Mínimo de 8 caracteres, com letra maiúscula, letra minúscula e número.';

/**
 * Alterar a própria senha. As três senhas só existem no estado do formulário: nunca vão para log, storage,
 * query string nem mensagem de erro, e são zeradas depois do sucesso.
 */
export const SegurancaForm = () => {
  // Estados
  const [formError, setFormError] = useState<MensagemErro | null>(null);
  const [alterada, setAlterada] = useState(false);
  // Hooks
  const envio = useEnvioUnico();
  const trocar = useTrocarSenha();
  const {
    register,
    handleSubmit,
    setError,
    setFocus,
    reset,
    formState: { errors },
  } = useForm<SenhaFormValues>({ resolver: zodResolver(senhaFormSchema), defaultValues: SENHA_FORM_VAZIO });

  // Constants derivadas
  const ocupado = trocar.isPending || envio.enviando;

  // Functions
  const handleServerError = (error: unknown) => {
    // 401 já deslogou no apiClient; aqui chegam 400 (senha atual errada ou regra), 403 (conta inativa) e o resto.
    if (error instanceof ApiError && error.kind === 'forbidden') {
      setFormError({ message: MENSAGEM_CONTA_INATIVA });
      return;
    }
    if (error instanceof ApiError && error.kind === 'validation') {
      const { campos, gerais } = mapServerErrors(error.fieldErrors, SENHA_CAMPOS_SERVIDOR);
      for (const [campo, message] of Object.entries(campos)) {
        setError(campo as 'senhaAtual' | 'novaSenha', { type: 'server', message });
      }
      if (!error.fieldErrors && error.message === MENSAGEM_SENHA_ATUAL_INCORRETA) {
        setError('senhaAtual', { type: 'server', message: MENSAGEM_SENHA_ATUAL_INCORRETA });
        setFocus('senhaAtual');
        setFormError(null);
        return;
      }
      if (gerais.length > 0) setFormError({ message: gerais.join(' ') });
      else if (Object.keys(campos).length > 0) setFormError(null);
      else setFormError({ message: error.message });
      return;
    }
    // Nunca ecoa dados do formulário: só a mensagem da API ou a padrão.
    setFormError(toMensagemErro(error, MENSAGEM_FALHA));
  };

  const onSubmit = handleSubmit((values) =>
    envio.executar(async () => {
      setFormError(null);
      setAlterada(false);
      try {
        await trocar.mutateAsync(toTrocarSenhaBody(values));
        reset(SENHA_FORM_VAZIO);
        setAlterada(true);
      } catch (error) {
        handleServerError(error);
      }
    }),
  );

  // Return
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <KeyRound aria-hidden />
          Alterar minha senha
        </CardTitle>
      </CardHeader>
      <CardContent>
        <form
          onSubmit={(e) => void onSubmit(e)}
          noValidate
          className="grid max-w-md gap-3.5"
          aria-label="Alterar minha senha"
        >
          <Alert variant="info" role="status">
            <Info aria-hidden />
            <AlertDescription>
              Ao trocar a senha, as sessões que já estão abertas (inclusive em outros aparelhos) continuam válidas até
              expirarem, em até 8 horas. A nova senha vale a partir do próximo login.
            </AlertDescription>
          </Alert>
          {alterada && (
            <Alert variant="success" role="status">
              <CircleCheck aria-hidden />
              <AlertDescription>Senha alterada com sucesso.</AlertDescription>
            </Alert>
          )}
          {formError && <ErroAlert erro={formError} />}

          <FormField id="senha-atual" label="Senha atual" error={errors.senhaAtual?.message}>
            {(c) => (
              <SenhaInput {...c} rotulo="senha atual" autoComplete="current-password" {...register('senhaAtual')} />
            )}
          </FormField>

          <FormField id="senha-nova" label="Nova senha" error={errors.novaSenha?.message} hint={DICA_NOVA_SENHA}>
            {(c) => <SenhaInput {...c} rotulo="nova senha" autoComplete="new-password" {...register('novaSenha')} />}
          </FormField>

          <FormField id="senha-confirmacao" label="Confirmar nova senha" error={errors.confirmacao?.message}>
            {(c) => (
              <SenhaInput
                {...c}
                rotulo="confirmação da nova senha"
                autoComplete="new-password"
                {...register('confirmacao')}
              />
            )}
          </FormField>

          <div>
            <Button type="submit" disabled={ocupado}>
              {ocupado ? 'Alterando…' : 'Alterar senha'}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
};
