import { Bar, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { RentabilidadeSerieMesGrafico } from '@/interfaces/rentabilidade';
import { formatCurrency, formatCurrencyCompact } from '@/utils/format';
import {
  ALTURA_GRAFICO,
  COR_CUSTO,
  COR_MARGEM,
  COR_RECEITA,
  LARGURA_INICIAL_GRAFICO,
  MARGEM_DIREITA_GRAFICO,
  NOME_CUSTO,
  NOME_MARGEM_ACUMULADA,
  NOME_RECEITA,
} from '../constants';
import { resumoDoGrafico } from '../indicadores';

interface SerieMensalGraficoProps {
  serie: RentabilidadeSerieMesGrafico[];
  modo: 'mensal' | 'acumulado';
}

/** Até aqui todo mês tem rótulo no eixo X (cabe em 1280); acima, passo fixo de ~10 rótulos. */
const MESES_TODOS_ROTULOS = 12;
const ROTULOS_MAXIMOS = 10;
const TICK = { fill: 'var(--muted-foreground)', fontSize: 11 };
const EIXO = { stroke: 'var(--border)' };
const MARGEM_GRAFICO = { top: 8, right: MARGEM_DIREITA_GRAFICO, bottom: 0, left: 0 };
const TOOLTIP_BOX = {
  backgroundColor: 'var(--card)',
  border: '1px solid var(--border)',
  borderRadius: 8,
  color: 'var(--card-foreground)',
  fontSize: 12,
};

const intervaloDoEixo = (meses: number): number =>
  meses <= MESES_TODOS_ROTULOS ? 0 : Math.ceil(meses / ROTULOS_MAXIMOS) - 1;

const dot = (cor: string) => ({ r: 3, fill: cor, stroke: 'var(--card)', strokeWidth: 1.5 });

/**
 * Mensal: barras lado a lado (receita medida e custo real do mês). Acumulado: duas linhas com ponto mais a margem
 * acumulada. Sem 3D, grade horizontal leve, cores só por token. `role="img"` com resumo; a aba Tabela é a alternativa.
 */
export const SerieMensalGrafico = ({ serie, modo }: SerieMensalGraficoProps) => (
  <div role="img" aria-label={resumoDoGrafico(serie)} style={{ height: ALTURA_GRAFICO }}>
    <ResponsiveContainer
      width="100%"
      height={ALTURA_GRAFICO}
      initialDimension={{ width: LARGURA_INICIAL_GRAFICO, height: ALTURA_GRAFICO }}
    >
      <ComposedChart data={serie} margin={MARGEM_GRAFICO} accessibilityLayer={false}>
        <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 3" />
        <XAxis dataKey="rotulo" tick={TICK} axisLine={EIXO} tickLine={false} interval={intervaloDoEixo(serie.length)} />
        <YAxis
          tick={TICK}
          axisLine={false}
          tickLine={false}
          width={68}
          tickCount={5}
          tickFormatter={(valor: number) => formatCurrencyCompact(valor)}
        />
        <Tooltip
          cursor={{ fill: 'var(--muted)', opacity: 0.6 }}
          contentStyle={TOOLTIP_BOX}
          labelStyle={{ color: 'var(--card-foreground)', fontWeight: 500 }}
          formatter={(valor) => formatCurrency(Number(valor))}
        />
        {modo === 'mensal' ? (
          <>
            <Bar
              dataKey="receitaMedida"
              name={NOME_RECEITA}
              fill={COR_RECEITA}
              maxBarSize={28}
              radius={[3, 3, 0, 0]}
              isAnimationActive={false}
            />
            <Bar
              dataKey="custoReal"
              name={NOME_CUSTO}
              fill={COR_CUSTO}
              maxBarSize={28}
              radius={[3, 3, 0, 0]}
              isAnimationActive={false}
            />
          </>
        ) : (
          <>
            <Line
              dataKey="receitaMedidaAcumulada"
              name={NOME_RECEITA}
              type="monotone"
              stroke={COR_RECEITA}
              strokeWidth={2}
              dot={dot(COR_RECEITA)}
              isAnimationActive={false}
            />
            <Line
              dataKey="custoRealAcumulado"
              name={NOME_CUSTO}
              type="monotone"
              stroke={COR_CUSTO}
              strokeWidth={2}
              dot={dot(COR_CUSTO)}
              isAnimationActive={false}
            />
            <Line
              dataKey="margemAcumulada"
              name={NOME_MARGEM_ACUMULADA}
              type="monotone"
              stroke={COR_MARGEM}
              strokeWidth={2}
              dot={dot(COR_MARGEM)}
              isAnimationActive={false}
            />
          </>
        )}
      </ComposedChart>
    </ResponsiveContainer>
  </div>
);
