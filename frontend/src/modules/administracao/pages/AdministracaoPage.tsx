import { PageSection } from '@/components/PageSection';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { EmpresaAba } from '../components/EmpresaAba';
import { SegurancaForm } from '../components/SegurancaForm';

const TITULO = 'Administração';
const DESCRICAO = 'Dados da empresa, equipe fixa e a sua senha de acesso.';

/**
 * Administração (SPEC §6 item 21), Admin e Master. Fornecedores e Tabela de preços do protótipo são outras telas.
 * O Radix desmonta a aba inativa: trocar de aba descarta o formulário de senha.
 */
export const AdministracaoPage = () => (
  <PageSection title={TITULO} description={DESCRICAO}>
    <Tabs defaultValue="empresa">
      <TabsList aria-label="Seções da administração">
        <TabsTrigger value="empresa">Empresa</TabsTrigger>
        <TabsTrigger value="seguranca">Segurança</TabsTrigger>
      </TabsList>
      <TabsContent value="empresa">
        <EmpresaAba />
      </TabsContent>
      <TabsContent value="seguranca">
        <SegurancaForm />
      </TabsContent>
    </Tabs>
  </PageSection>
);
