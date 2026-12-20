import { COR_CUSTO, COR_MARGEM, COR_RECEITA, NOME_CUSTO, NOME_MARGEM_ACUMULADA, NOME_RECEITA } from '../constants';

interface SerieMensalLegendaProps {
  modo: 'mensal' | 'acumulado';
}

const ITENS_MENSAL = [
  { nome: NOME_RECEITA, cor: COR_RECEITA },
  { nome: NOME_CUSTO, cor: COR_CUSTO },
];
const ITENS_ACUMULADO = [...ITENS_MENSAL, { nome: NOME_MARGEM_ACUMULADA, cor: COR_MARGEM }];

/** Legenda à mão com as mesmas constantes de cor e a mesma forma do gráfico (quadrado nas barras, linha com ponto). */
export const SerieMensalLegenda = ({ modo }: SerieMensalLegendaProps) => (
  <ul aria-label="Legenda do gráfico" className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
    {(modo === 'mensal' ? ITENS_MENSAL : ITENS_ACUMULADO).map((item) => (
      <li key={item.nome} className="flex items-center gap-1.5">
        {modo === 'mensal' ? (
          <span aria-hidden className="size-2.5 rounded-sm" style={{ backgroundColor: item.cor }} />
        ) : (
          <span aria-hidden className="relative flex h-2.5 w-4 items-center">
            <span className="h-0.5 w-full rounded-full" style={{ backgroundColor: item.cor }} />
            <span
              className="absolute left-1/2 size-2 -translate-x-1/2 rounded-full"
              style={{ backgroundColor: item.cor }}
            />
          </span>
        )}
        {item.nome}
      </li>
    ))}
  </ul>
);
