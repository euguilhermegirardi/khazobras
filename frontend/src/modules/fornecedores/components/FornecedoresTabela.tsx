import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import type { Fornecedor } from '@/interfaces/fornecedores';
import { FORNECEDOR_ATIVO_BADGE, FORNECEDOR_ATIVO_LABEL } from '../constants';

interface FornecedoresTabelaProps {
  fornecedores: Fornecedor[];
  onEditar: (fornecedor: Fornecedor) => void;
  onRemover: (fornecedor: Fornecedor) => void;
}

/** Cadastro de fornecedores (protótipo: fornecedores.png, tabela "Cadastro de fornecedores"). */
export const FornecedoresTabela = ({ fornecedores, onEditar, onRemover }: FornecedoresTabelaProps) => (
  <Table className="table-fixed [&_td]:px-2 [&_th]:px-2">
    {/* Categoria, contato, CNPJ/CPF (até 20 caracteres), Status ("Inativo") e Ações (Editar + Remover) fixos; o nome
        usa o resto e trunca com title. */}
    <colgroup>
      <col />
      <col className="w-36" />
      <col className="w-48" />
      <col className="w-44" />
      <col className="w-24" />
      <col className="w-40" />
    </colgroup>
    <TableHeader>
      <TableRow className="hover:bg-transparent">
        <TableHead>Fornecedor</TableHead>
        <TableHead>Categoria</TableHead>
        <TableHead>Contato</TableHead>
        <TableHead>CNPJ/CPF</TableHead>
        <TableHead>Status</TableHead>
        <TableHead className="text-right">Ações</TableHead>
      </TableRow>
    </TableHeader>
    <TableBody>
      {fornecedores.map((fornecedor) => {
        const situacao = fornecedor.ativo ? 'ativo' : 'inativo';
        return (
          <TableRow key={fornecedor.id}>
            <TableCell className="truncate font-medium" title={fornecedor.nome}>
              {fornecedor.nome}
            </TableCell>
            <TableCell className="truncate text-muted-foreground" title={fornecedor.categoria ?? undefined}>
              {fornecedor.categoria ?? '—'}
            </TableCell>
            <TableCell className="truncate text-muted-foreground" title={fornecedor.contato ?? undefined}>
              {fornecedor.contato ?? '—'}
            </TableCell>
            <TableCell className="truncate text-muted-foreground tabular-nums" title={fornecedor.cnpjCpf ?? undefined}>
              {fornecedor.cnpjCpf ?? '—'}
            </TableCell>
            <TableCell>
              <Badge variant={FORNECEDOR_ATIVO_BADGE[situacao]}>{FORNECEDOR_ATIVO_LABEL[situacao]}</Badge>
            </TableCell>
            <TableCell>
              <div className="flex justify-end gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  aria-label={`Editar ${fornecedor.nome}`}
                  onClick={() => onEditar(fornecedor)}
                >
                  Editar
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  aria-label={`Remover ${fornecedor.nome}`}
                  onClick={() => onRemover(fornecedor)}
                >
                  Remover
                </Button>
              </div>
            </TableCell>
          </TableRow>
        );
      })}
    </TableBody>
  </Table>
);
