import { FormField } from '@/components/FormField';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import type { FornecedorSituacaoFiltro } from '@/interfaces/fornecedores';
import { CATEGORIA_TODAS, FORNECEDOR_BUSCA_MAX, FORNECEDOR_SITUACAO_OPCOES } from '../constants';

interface FornecedoresFiltrosProps {
  busca: string;
  situacao: FornecedorSituacaoFiltro;
  categoria: string;
  /** Categorias já usadas no cadastro inteiro. */
  categorias: string[];
  onBuscaChange: (busca: string) => void;
  onSituacaoChange: (situacao: FornecedorSituacaoFiltro) => void;
  onCategoriaChange: (categoria: string) => void;
}

/** Busca por texto, situação e categoria. */
export const FornecedoresFiltros = ({
  busca,
  situacao,
  categoria,
  categorias,
  onBuscaChange,
  onSituacaoChange,
  onCategoriaChange,
}: FornecedoresFiltrosProps) => {
  // Constants derivadas (a categoria escolhida continua como opção mesmo que deixe de existir no cadastro)
  const opcoes =
    categoria !== CATEGORIA_TODAS && !categorias.includes(categoria) ? [...categorias, categoria] : categorias;

  // Return
  return (
    <div className="grid gap-3.5 sm:grid-cols-[minmax(0,1fr)_11rem_13rem]">
      <FormField id="fornecedores-busca" label="Buscar">
        {(c) => (
          <Input
            {...c}
            type="search"
            autoComplete="off"
            maxLength={FORNECEDOR_BUSCA_MAX}
            placeholder="Nome, contato ou CNPJ/CPF"
            value={busca}
            onChange={(e) => onBuscaChange(e.target.value)}
          />
        )}
      </FormField>
      <FormField id="fornecedores-situacao" label="Situação">
        {(c) => (
          <NativeSelect
            {...c}
            value={situacao}
            onChange={(e) => onSituacaoChange(e.target.value as FornecedorSituacaoFiltro)}
          >
            {FORNECEDOR_SITUACAO_OPCOES.map((opcao) => (
              <option key={opcao.value} value={opcao.value}>
                {opcao.label}
              </option>
            ))}
          </NativeSelect>
        )}
      </FormField>
      <FormField id="fornecedores-categoria" label="Categoria">
        {(c) => (
          <NativeSelect {...c} value={categoria} onChange={(e) => onCategoriaChange(e.target.value)}>
            <option value={CATEGORIA_TODAS}>Todas</option>
            {opcoes.map((opcao) => (
              <option key={opcao} value={opcao}>
                {opcao}
              </option>
            ))}
          </NativeSelect>
        )}
      </FormField>
    </div>
  );
};
