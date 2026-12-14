import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import type { Usuario } from '@/interfaces/usuario';
import { formatTimestamp } from '@/utils/dates';
import { ROLE_BADGE, ROLE_LABEL } from '../constants';

interface UsuariosTabelaProps {
  usuarios: Usuario[];
  onObras: (usuario: Usuario) => void;
  onAlterarAtivo: (usuario: Usuario) => void;
}

/** Lista de usuários (protótipo: docs/design/capturas/admin.png, tabela de equipe). */
export const UsuariosTabela = ({ usuarios, onObras, onAlterarAtivo }: UsuariosTabelaProps) => (
  <Table className="table-fixed [&_td]:px-2 [&_th]:px-2">
    {/* Perfil ("Administrador" ~105px), Situação, Criado em (dd/mm/aaaa) e Ações (Obras + Desativar) fixos;
        nome e e-mail dividem o resto e truncam com title. */}
    <colgroup>
      <col />
      <col />
      <col className="w-32" />
      <col className="w-24" />
      <col className="w-28" />
      <col className="w-48" />
    </colgroup>
    <TableHeader>
      <TableRow className="hover:bg-transparent">
        <TableHead>Nome</TableHead>
        <TableHead>E-mail</TableHead>
        <TableHead>Perfil</TableHead>
        <TableHead>Situação</TableHead>
        <TableHead>Criado em</TableHead>
        <TableHead className="text-right">Ações</TableHead>
      </TableRow>
    </TableHeader>
    <TableBody>
      {usuarios.map((usuario) => (
        <TableRow key={usuario.id}>
          <TableCell className="truncate font-medium" title={usuario.name}>
            {usuario.name}
          </TableCell>
          <TableCell className="truncate text-muted-foreground" title={usuario.email}>
            {usuario.email}
          </TableCell>
          <TableCell>
            <Badge variant={ROLE_BADGE[usuario.role]}>{ROLE_LABEL[usuario.role]}</Badge>
          </TableCell>
          <TableCell>
            <Badge variant={usuario.isActive ? 'success' : 'neutral'}>{usuario.isActive ? 'Ativo' : 'Inativo'}</Badge>
          </TableCell>
          <TableCell className="whitespace-nowrap text-muted-foreground">
            {formatTimestamp(usuario.createdAt)}
          </TableCell>
          <TableCell>
            <div className="flex justify-end gap-1.5">
              {usuario.role === 'Client' && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  aria-label={`Obras de ${usuario.name}`}
                  onClick={() => onObras(usuario)}
                >
                  Obras
                </Button>
              )}
              <Button
                type="button"
                size="sm"
                variant="outline"
                aria-label={`${usuario.isActive ? 'Desativar' : 'Reativar'} ${usuario.name}`}
                onClick={() => onAlterarAtivo(usuario)}
              >
                {usuario.isActive ? 'Desativar' : 'Reativar'}
              </Button>
            </div>
          </TableCell>
        </TableRow>
      ))}
    </TableBody>
  </Table>
);
