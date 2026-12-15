import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { ErroAlert } from '@/components/ErroAlert';
import { FormField } from '@/components/FormField';
import { Button } from '@/components/ui/button';
import { DialogFooter } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { useEnvioUnico } from '@/hooks/useEnvioUnico';
import { ApiError } from '@/services/apiClient';
import { toMensagemErro, type MensagemErro } from '@/utils/erros';
import { mapServerErrors } from '@/utils/serverErrors';
import { EMAIL_MAX, NOME_MAX, ROLE_OPCOES } from '../constants';
import { useCriarUsuario } from '../hooks';
import {
  USUARIO_CAMPOS_SERVIDOR,
  USUARIO_FORM_VAZIO,
  type UsuarioCampo,
  usuarioFormSchema,
  type UsuarioFormValues,
  toUsuarioBody,
} from '../usuarioForm';

interface UsuarioNovoFormProps {
  onCancel: () => void;
  onSaved: (mensagem: string) => void;
}

const MENSAGEM_FALHA = 'Não foi possível criar o usuário. Tente novamente.';
const MENSAGEM_EMAIL_EM_USO = 'Já existe um usuário com esse e-mail.';
const DICA_SENHA = 'Mínimo de 8 caracteres, com letra maiúscula, letra minúscula e número.';

/** Formulário de criação de usuário. Só existe com o diálogo aberto: fechar descarta tudo, inclusive a senha digitada. */
export const UsuarioNovoForm = ({ onCancel, onSaved }: UsuarioNovoFormProps) => {
  // Estados
  const [formError, setFormError] = useState<MensagemErro | null>(null);
  // Hooks
  const envio = useEnvioUnico();
  const criar = useCriarUsuario();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<UsuarioFormValues>({ resolver: zodResolver(usuarioFormSchema), defaultValues: USUARIO_FORM_VAZIO });

  // Constants derivadas
  const ocupado = criar.isPending || envio.enviando;

  // Functions
  const handleServerError = (error: unknown) => {
    // 409: e-mail repetido (o único conflito do POST). Texto fixo, com acento.
    if (error instanceof ApiError && error.kind === 'conflict') {
      setError('email', { type: 'server', message: MENSAGEM_EMAIL_EM_USO });
      setFormError(null);
      return;
    }
    const { campos, gerais } = mapServerErrors(
      error instanceof ApiError ? error.fieldErrors : undefined,
      USUARIO_CAMPOS_SERVIDOR,
    );
    for (const [campo, message] of Object.entries(campos)) {
      setError(campo as UsuarioCampo, { type: 'server', message });
    }
    const temErroDeCampo = Object.keys(campos).length > 0;
    if (gerais.length > 0) setFormError({ message: gerais.join(' ') });
    else if (temErroDeCampo) setFormError(null);
    // Nunca ecoa dados do formulário: só a mensagem da API ou a padrão.
    else setFormError(toMensagemErro(error, MENSAGEM_FALHA));
  };

  const onSubmit = handleSubmit((values) =>
    envio.executar(async () => {
      setFormError(null);
      try {
        await criar.mutateAsync(toUsuarioBody(values));
        envio.concluir();
        onSaved('Usuário criado.');
      } catch (error) {
        handleServerError(error);
      }
    }),
  );

  // Return
  return (
    <form onSubmit={(e) => void onSubmit(e)} noValidate className="grid gap-3.5">
      {formError && <ErroAlert erro={formError} />}

      <FormField id="usuario-nome" label="Nome" error={errors.name?.message}>
        {(c) => <Input {...c} maxLength={NOME_MAX} autoComplete="off" {...register('name')} />}
      </FormField>

      <FormField id="usuario-email" label="E-mail" error={errors.email?.message}>
        {(c) => <Input {...c} type="email" maxLength={EMAIL_MAX} autoComplete="off" {...register('email')} />}
      </FormField>

      <FormField id="usuario-senha" label="Senha" error={errors.password?.message} hint={DICA_SENHA}>
        {(c) => <Input {...c} type="password" autoComplete="new-password" {...register('password')} />}
      </FormField>

      <FormField id="usuario-perfil" label="Perfil" error={errors.role?.message}>
        {(c) => (
          <NativeSelect {...c} {...register('role')}>
            {ROLE_OPCOES.map((opcao) => (
              <option key={opcao.value} value={opcao.value}>
                {opcao.label}
              </option>
            ))}
          </NativeSelect>
        )}
      </FormField>

      <DialogFooter className="mt-1">
        <Button type="button" variant="outline" onClick={onCancel} disabled={ocupado}>
          Cancelar
        </Button>
        <Button type="submit" disabled={ocupado}>
          {ocupado ? 'Criando…' : 'Criar usuário'}
        </Button>
      </DialogFooter>
    </form>
  );
};
