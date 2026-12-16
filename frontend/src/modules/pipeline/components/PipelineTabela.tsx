import { Button } from '@/components/ui/button';
import { NativeSelect } from '@/components/ui/native-select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import type { Oportunidade, PipelineEtapaRequest } from '@/interfaces/pipeline';
import { formatCurrency, formatPercent } from '@/utils/format';
import { ETAPA_OPCOES, etapaParaRequest } from '../constants';

interface PipelineTabelaProps {
  oportunidades: Oportunidade[];
  /** Trava os seletores de etapa enquanto um movimento está em andamento. */
  movendo: boolean;
  onMover: (oportunidade: Oportunidade, etapa: PipelineEtapaRequest) => void;
  onEditar: (oportunidade: Oportunidade) => void;
  onRemover: (oportunidade: Oportunidade) => void;
}

/** Oportunidades do funil (mais recentes primeiro). A coluna Etapa é o seletor que move a oportunidade. */
export const PipelineTabela = ({ oportunidades, movendo, onMover, onEditar, onRemover }: PipelineTabelaProps) => (
  <Table className="table-fixed [&_td]:px-2 [&_th]:px-2">
    {/* Etapa (seletor com "Negociação" ou o texto de uma etapa antiga), valor (até R$ 999.999.999.999,99),
        probabilidade ("100%") e Ações (Editar + Remover) fixos; o nome usa o resto e trunca com title. */}
    <colgroup>
      <col />
      <col className="w-44" />
      <col className="w-48" />
      <col className="w-28" />
      <col className="w-40" />
    </colgroup>
    <TableHeader>
      <TableRow className="hover:bg-transparent">
        <TableHead>Cliente potencial</TableHead>
        <TableHead>Etapa</TableHead>
        <TableHead className="text-right">Valor estimado</TableHead>
        <TableHead className="text-right">Probabilidade</TableHead>
        <TableHead className="text-right">Ações</TableHead>
      </TableRow>
    </TableHeader>
    <TableBody>
      {oportunidades.map((oportunidade) => {
        const etapa = etapaParaRequest(oportunidade.etapaFunil);
        const nome = oportunidade.nomeClientePotencial;
        return (
          <TableRow key={oportunidade.id}>
            <TableCell className="truncate font-medium" title={nome}>
              {nome}
            </TableCell>
            <TableCell>
              <NativeSelect
                aria-label={`Etapa de ${nome}`}
                value={etapa ?? oportunidade.etapaFunil}
                disabled={movendo}
                onChange={(e) => onMover(oportunidade, e.target.value as PipelineEtapaRequest)}
              >
                {etapa === null && (
                  <option value={oportunidade.etapaFunil} disabled>
                    {oportunidade.etapaFunil} (fora do funil)
                  </option>
                )}
                {ETAPA_OPCOES.map((opcao) => (
                  <option key={opcao.value} value={opcao.value}>
                    {opcao.label}
                  </option>
                ))}
              </NativeSelect>
            </TableCell>
            <TableCell className="text-right tabular-nums">
              {oportunidade.valorEstimado === null ? '—' : formatCurrency(oportunidade.valorEstimado)}
            </TableCell>
            <TableCell className="text-right text-muted-foreground tabular-nums">
              {oportunidade.probabilidade === null ? '—' : formatPercent(oportunidade.probabilidade)}
            </TableCell>
            <TableCell>
              <div className="flex justify-end gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  aria-label={`Editar ${nome}`}
                  onClick={() => onEditar(oportunidade)}
                >
                  Editar
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  aria-label={`Remover ${nome}`}
                  onClick={() => onRemover(oportunidade)}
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
