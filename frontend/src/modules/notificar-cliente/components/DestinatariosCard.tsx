import { TriangleAlert, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ErrorState } from '@/components/ErrorState';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import type { Destinatario } from '@/interfaces/notificarCliente';

interface DestinatariosCardProps {
  destinatarios: Destinatario[] | undefined;
  isPending: boolean;
  isError: boolean;
  error: unknown;
  onRetry: () => void;
  /** Só o Master acessa Gestão de usuários: o Admin vê o texto sem o link. */
  podeVincular: boolean;
}

const MENSAGEM_ERRO = 'Não foi possível carregar quem vai receber o aviso.';

/** Quadro "Quem vai receber": nomes dos clientes ativos vinculados à obra (sem e-mail). */
export const DestinatariosCard = ({
  destinatarios,
  isPending,
  isError,
  error,
  onRetry,
  podeVincular,
}: DestinatariosCardProps) => {
  // Return
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-1.5">
          <Users className="size-3.5" aria-hidden />
          Quem vai receber
        </CardTitle>
      </CardHeader>
      <CardContent>
        {isPending && (
          <div role="status">
            <span className="sr-only">Carregando destinatários…</span>
            <Skeleton className="h-6 w-2/3" />
          </div>
        )}

        {isError && <ErrorState error={error} fallbackMessage={MENSAGEM_ERRO} onRetry={onRetry} />}

        {destinatarios && destinatarios.length === 0 && (
          <Alert variant="warning">
            <TriangleAlert aria-hidden />
            <AlertDescription>
              <p className="font-medium">Esta obra ainda não tem cliente vinculado.</p>
              <p>
                Vincule o cliente à obra em{' '}
                {podeVincular ? (
                  <Link to="/admin/usuarios" className="font-medium underline underline-offset-2">
                    Gestão de usuários
                  </Link>
                ) : (
                  'Gestão de usuários (peça a um Master)'
                )}{' '}
                para poder enviar o aviso.
              </p>
            </AlertDescription>
          </Alert>
        )}

        {destinatarios && destinatarios.length > 0 && (
          <ul aria-label="Clientes que vão receber o aviso" className="flex flex-wrap gap-2">
            {destinatarios.map((d) => (
              <li key={d.id}>
                <Badge variant="info">{d.nome}</Badge>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
};
