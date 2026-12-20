import { COR_CPI, COR_SPI, NOME_CPI, NOME_REFERENCIA, NOME_SPI } from '../constants';

const ITENS = [
  { nome: NOME_SPI, cor: COR_SPI },
  { nome: NOME_CPI, cor: COR_CPI },
];

/** Legenda à mão com as mesmas constantes de cor e a mesma forma do gráfico (linha com ponto). A referência 1,00 é tracejada. */
export const EvolucaoLegenda = () => (
  <ul aria-label="Legenda do gráfico" className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
    {ITENS.map((item) => (
      <li key={item.nome} className="flex items-center gap-1.5">
        <span aria-hidden className="relative flex h-2.5 w-4 items-center">
          <span className="h-0.5 w-full rounded-full" style={{ backgroundColor: item.cor }} />
          <span
            className="absolute left-1/2 size-2 -translate-x-1/2 rounded-full"
            style={{ backgroundColor: item.cor }}
          />
        </span>
        {item.nome}
      </li>
    ))}
    <li className="flex items-center gap-1.5">
      <span aria-hidden className="h-0 w-4 border-t border-dashed border-muted-foreground" />
      {NOME_REFERENCIA}
    </li>
  </ul>
);
