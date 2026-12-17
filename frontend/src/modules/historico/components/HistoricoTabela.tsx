import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import type { RegistroAuditoria } from '@/interfaces/auditoria';
import { formatDateTime } from '@/utils/dates';
import { autorDe } from '../autor';
import { rotuloAcao, rotuloEntidade } from '../constants';

interface HistoricoTabelaProps {
  registros: RegistroAuditoria[];
  onDetalhes: (registro: RegistroAuditoria) => void;
}

/** Registros do log, mais recentes primeiro. Data e hora no fuso do navegador. */
export const HistoricoTabela = ({ registros, onDetalhes }: HistoricoTabelaProps) => (
  <Table className="table-fixed [&_td]:px-2 [&_th]:px-2">
    {/* Data e hora (dd/mm/aaaa hh:mm), ação (rótulos de até ~36 caracteres), entidade e o botão fixos; quem fez
        (nome + e-mail) usa o resto e trunca com title. */}
    <colgroup>
      <col className="w-36" />
      <col />
      <col className="w-64" />
      <col className="w-48" />
      <col className="w-32" />
    </colgroup>
    <TableHeader>
      <TableRow className="hover:bg-transparent">
        <TableHead>Data e hora</TableHead>
        <TableHead>Quem</TableHead>
        <TableHead>Ação</TableHead>
        <TableHead>Entidade</TableHead>
        <TableHead className="text-right">Detalhes</TableHead>
      </TableRow>
    </TableHeader>
    <TableBody>
      {registros.map((registro) => {
        const autor = autorDe(registro);
        const acao = rotuloAcao(registro.acao);
        const entidade = rotuloEntidade(registro.entidade);
        return (
          <TableRow key={registro.id} className="h-[57px]">
            <TableCell className="whitespace-nowrap text-muted-foreground">
              {formatDateTime(registro.createdAt)}
            </TableCell>
            <TableCell>
              <p className={autor.real ? 'truncate font-medium' : 'truncate text-muted-foreground'} title={autor.nome}>
                {autor.nome}
              </p>
              {autor.email && (
                <p className="truncate text-xs text-muted-foreground" title={autor.email}>
                  {autor.email}
                </p>
              )}
            </TableCell>
            <TableCell className="truncate" title={acao}>
              {acao}
            </TableCell>
            <TableCell className="truncate text-muted-foreground" title={entidade}>
              {entidade}
            </TableCell>
            <TableCell>
              <div className="flex justify-end">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  aria-label={`Ver detalhes: ${acao}, ${formatDateTime(registro.createdAt)}`}
                  onClick={() => onDetalhes(registro)}
                >
                  Ver detalhes
                </Button>
              </div>
            </TableCell>
          </TableRow>
        );
      })}
    </TableBody>
  </Table>
);
