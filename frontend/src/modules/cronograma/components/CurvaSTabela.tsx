import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import type { CurvaSPonto } from '@/interfaces/curvaS';
import { formatPercentualCurva, rotuloDoPonto } from '../curvaS';

interface CurvaSTabelaProps {
  pontos: CurvaSPonto[];
  hoje: string;
}

/** Alternativa acessível ao gráfico: mesmos números, uma linha por ponto da série. */
export const CurvaSTabela = ({ pontos, hoje }: CurvaSTabelaProps) => (
  <div className="max-h-[280px] overflow-y-auto">
    <Table>
      <TableCaption className="sr-only">Avanço planejado e real estimado por data</TableCaption>
      <TableHeader>
        <TableRow>
          <TableHead scope="col">Data</TableHead>
          <TableHead scope="col" className="text-right">
            Planejado
          </TableHead>
          <TableHead scope="col" className="text-right">
            Real estimado
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {pontos.map((ponto) => (
          <TableRow key={ponto.data}>
            <TableCell>
              {rotuloDoPonto(ponto.data)}
              {ponto.data === hoje && <span className="ml-1.5 text-[11px] text-muted-foreground">(hoje)</span>}
            </TableCell>
            <TableCell className="text-right">{formatPercentualCurva(ponto.planejado)}</TableCell>
            <TableCell className="text-right">{formatPercentualCurva(ponto.real)}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  </div>
);
