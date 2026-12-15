import { zodResolver } from '@hookform/resolvers/zod';
import { Building2, CircleCheck, Info } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { ErroAlert } from '@/components/ErroAlert';
import { FormField } from '@/components/FormField';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useEnvioUnico } from '@/hooks/useEnvioUnico';
import type { Empresa } from '@/interfaces/administracao';
import { ApiError } from '@/services/apiClient';
import { toMensagemErro, type MensagemErro } from '@/utils/erros';
import { mapServerErrors } from '@/utils/serverErrors';
import {
  EMPRESA_CAMPOS_SERVIDOR,
  empresaFormSchema,
  type EmpresaCampo,
  type EmpresaFormValues,
  toEmpresaBody,
  toEmpresaFormValues,
} from '../empresaForm';
import { useSalvarEmpresa } from '../hooks';

interface EmpresaFormProps {
  empresa: Empresa;
}

const MENSAGEM_FALHA = 'Não foi possível salvar os dados da empresa. Tente novamente.';

/** Dados da empresa (protótipo: admin.png, card "Dados da empresa"). Empresa nova (`updatedAt: null`) começa vazia. */
export const EmpresaForm = ({ empresa }: EmpresaFormProps) => {
  // Estados
  const [formError, setFormError] = useState<MensagemErro | null>(null);
  const [salvo, setSalvo] = useState(false);
  // Hooks
  const envio = useEnvioUnico();
  const salvar = useSalvarEmpresa();
  const {
    register,
    handleSubmit,
    setError,
    reset,
    formState: { errors },
  } = useForm<EmpresaFormValues>({
    resolver: zodResolver(empresaFormSchema),
    defaultValues: toEmpresaFormValues(empresa),
  });

  // Constants derivadas
  const naoCadastrada = empresa.updatedAt === null;
  const ocupado = salvar.isPending || envio.enviando;

  // Functions
  const handleServerError = (error: unknown) => {
    const { campos, gerais } = mapServerErrors(
      error instanceof ApiError ? error.fieldErrors : undefined,
      EMPRESA_CAMPOS_SERVIDOR,
    );
    for (const [campo, message] of Object.entries(campos)) {
      setError(campo as EmpresaCampo, { type: 'server', message });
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
      setSalvo(false);
      try {
        const salva = await salvar.mutateAsync(toEmpresaBody(values));
        reset(toEmpresaFormValues(salva));
        setSalvo(true);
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
          <Building2 aria-hidden />
          Dados da empresa
        </CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={(e) => void onSubmit(e)} noValidate className="grid gap-3.5" aria-label="Dados da empresa">
          {naoCadastrada && (
            <Alert variant="info" role="status">
              <Info aria-hidden />
              <AlertDescription>
                Os dados da empresa ainda não foram cadastrados. Preencha o nome (obrigatório) e salve.
              </AlertDescription>
            </Alert>
          )}
          {salvo && (
            <Alert variant="success" role="status">
              <CircleCheck aria-hidden />
              <AlertDescription>Dados da empresa salvos.</AlertDescription>
            </Alert>
          )}
          {formError && <ErroAlert erro={formError} />}

          <div className="grid gap-3.5 lg:grid-cols-2">
            <FormField id="empresa-nome" label="Nome da empresa" error={errors.nome?.message}>
              {(c) => <Input {...c} autoComplete="off" aria-required {...register('nome')} />}
            </FormField>
            <FormField id="empresa-cnpj" label="CNPJ / CPF" error={errors.cnpjCpf?.message}>
              {(c) => <Input {...c} autoComplete="off" placeholder="00.000.000/0000-00" {...register('cnpjCpf')} />}
            </FormField>
            <FormField
              id="empresa-engenheiro"
              label="Engenheiro responsável"
              error={errors.engenheiroResponsavel?.message}
            >
              {(c) => <Input {...c} autoComplete="off" {...register('engenheiroResponsavel')} />}
            </FormField>
            <FormField id="empresa-crea" label="CREA" error={errors.crea?.message}>
              {(c) => <Input {...c} autoComplete="off" {...register('crea')} />}
            </FormField>
            <FormField id="empresa-telefone" label="Telefone" error={errors.telefone?.message}>
              {(c) => (
                <Input {...c} type="tel" autoComplete="off" placeholder="(00) 0000-0000" {...register('telefone')} />
              )}
            </FormField>
            <FormField id="empresa-email" label="E-mail" error={errors.email?.message}>
              {(c) => (
                <Input
                  {...c}
                  type="email"
                  autoComplete="off"
                  placeholder="contato@empresa.com.br"
                  {...register('email')}
                />
              )}
            </FormField>
          </div>
          <FormField id="empresa-endereco" label="Endereço da empresa" error={errors.endereco?.message}>
            {(c) => <Input {...c} autoComplete="off" placeholder="Rua, número, cidade-UF" {...register('endereco')} />}
          </FormField>

          <div>
            <Button type="submit" disabled={ocupado}>
              {ocupado ? 'Salvando…' : 'Salvar dados da empresa'}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
};
