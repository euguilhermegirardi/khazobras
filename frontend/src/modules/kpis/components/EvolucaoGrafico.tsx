import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { KpisMesGrafico } from '@/interfaces/kpis';
import {
  ALTURA_GRAFICO,
  COR_CPI,
  COR_SPI,
  LARGURA_INICIAL_GRAFICO,
  MARGEM_DIREITA_GRAFICO,
  NOME_CPI,
  NOME_REFERENCIA,
  NOME_SPI,
} from '../constants';
import { formatIndiceOuNd, resumoDoGrafico, ROTULO_HOJE } from '../indicadores';

interface EvolucaoGraficoProps {
  serie: KpisMesGrafico[];
}

/** Até aqui todo ponto tem rótulo no eixo X (cabe em 1280); acima, passo fixo de ~10 rótulos. */
const PONTOS_TODOS_ROTULOS = 12;
const ROTULOS_MAXIMOS = 10;
const TICK = { fill: 'var(--muted-foreground)', fontSize: 11 };
const EIXO = { stroke: 'var(--border)' };
const MARGEM_GRAFICO = { top: 8, right: MARGEM_DIREITA_GRAFICO, bottom: 0, left: 0 };
const DOMINIO_Y: [string, string] = ['auto', 'auto'];
const TOOLTIP_BOX = {
  backgroundColor: 'var(--card)',
  border: '1px solid var(--border)',
  borderRadius: 8,
  color: 'var(--card-foreground)',
  fontSize: 12,
};

const intervaloDoEixo = (pontos: number): number =>
  pontos <= PONTOS_TODOS_ROTULOS ? 0 : Math.ceil(pontos / ROTULOS_MAXIMOS) - 1;

const dot = (cor: string) => ({ r: 3, fill: cor, stroke: 'var(--card)', strokeWidth: 1.5 });

/**
 * Linhas de SPI e CPI por mês com referência em 1,00. Valor nulo cria lacuna (sem `connectNulls`). O ponto de hoje
 * ganha um marcador maior e uma linha vertical tracejada. `role="img"` com resumo; a aba Tabela é a alternativa.
 */
export const EvolucaoGrafico = ({ serie }: EvolucaoGraficoProps) => {
  // Constants derivadas
  const hoje = serie.find((p) => p.ehHoje);

  // Return
  return (
    <div role="img" aria-label={resumoDoGrafico(serie)} style={{ height: ALTURA_GRAFICO }}>
      <ResponsiveContainer
        width="100%"
        height={ALTURA_GRAFICO}
        initialDimension={{ width: LARGURA_INICIAL_GRAFICO, height: ALTURA_GRAFICO }}
      >
        <LineChart data={serie} margin={MARGEM_GRAFICO} accessibilityLayer={false}>
          <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 3" />
          <XAxis
            dataKey="rotulo"
            tick={TICK}
            axisLine={EIXO}
            tickLine={false}
            interval={intervaloDoEixo(serie.length)}
          />
          <YAxis
            tick={TICK}
            axisLine={false}
            tickLine={false}
            width={44}
            domain={DOMINIO_Y}
            tickCount={5}
            tickFormatter={(valor: number) => formatIndiceOuNd(valor)}
          />
          <Tooltip
            cursor={{ stroke: 'var(--border)' }}
            contentStyle={TOOLTIP_BOX}
            labelStyle={{ color: 'var(--card-foreground)', fontWeight: 500 }}
            formatter={(valor) => formatIndiceOuNd(typeof valor === 'number' ? valor : null)}
          />
          <ReferenceLine
            y={1}
            name={NOME_REFERENCIA}
            stroke="var(--muted-foreground)"
            strokeDasharray="4 4"
            ifOverflow="extendDomain"
          />
          {hoje && <ReferenceLine x={ROTULO_HOJE} stroke="var(--border)" strokeDasharray="2 3" />}
          <Line
            dataKey="spi"
            name={NOME_SPI}
            type="monotone"
            stroke={COR_SPI}
            strokeWidth={2}
            dot={dot(COR_SPI)}
            isAnimationActive={false}
          />
          <Line
            dataKey="cpi"
            name={NOME_CPI}
            type="monotone"
            stroke={COR_CPI}
            strokeWidth={2}
            dot={dot(COR_CPI)}
            isAnimationActive={false}
          />
          {hoje && hoje.spi !== null && (
            <ReferenceDot
              x={ROTULO_HOJE}
              y={hoje.spi}
              r={6}
              fill={COR_SPI}
              stroke="var(--card)"
              strokeWidth={2}
              ifOverflow="visible"
            />
          )}
          {hoje && hoje.cpi !== null && (
            <ReferenceDot
              x={ROTULO_HOJE}
              y={hoje.cpi}
              r={6}
              fill={COR_CPI}
              stroke="var(--card)"
              strokeWidth={2}
              ifOverflow="visible"
            />
          )}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
};
