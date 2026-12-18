import { Bar, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { SerieMensalAdminGrafico } from '@/interfaces/dashboardAdmin';
import { formatCurrency, formatCurrencyCompact } from '@/utils/format';
import { ALTURA_GRAFICO, COR_CUSTO, COR_MEDIDO, LARGURA_INICIAL_GRAFICO, NOME_CUSTO, NOME_MEDIDO } from '../constants';
import { resumoDoGrafico } from '../indicadores';

interface SerieMensalGraficoProps {
  serie: SerieMensalAdminGrafico[];
  modo: 'mensal' | 'acumulado';
}

/** Até aqui todo mês tem rótulo no eixo X (cabe em 1280); acima, passo fixo de ~10 rótulos. */
const MESES_TODOS_ROTULOS = 12;
const ROTULOS_MAXIMOS = 10;
const TICK = { fill: 'var(--muted-foreground)', fontSize: 11 };
const EIXO = { stroke: 'var(--border)' };
const TOOLTIP_BOX = {
  backgroundColor: 'var(--card)',
  border: '1px solid var(--border)',
  borderRadius: 8,
  color: 'var(--card-foreground)',
  fontSize: 12,
};

const intervaloDoEixo = (meses: number): number =>
  meses <= MESES_TODOS_ROTULOS ? 0 : Math.ceil(meses / ROTULOS_MAXIMOS) - 1;

/**
 * Mensal: barras lado a lado (valor medido e custo real do mês). Acumulado: duas linhas com ponto. Sem 3D, grade
 * horizontal leve, cores só por token. `role="img"` com resumo; a tabela alternativa fica fora deste bloco.
 */
export const SerieMensalGrafico = ({ serie, modo }: SerieMensalGraficoProps) => (
  <div role="img" aria-label={resumoDoGrafico(serie)} style={{ height: ALTURA_GRAFICO }}>
    <ResponsiveContainer
      width="100%"
      height={ALTURA_GRAFICO}
      initialDimension={{ width: LARGURA_INICIAL_GRAFICO, height: ALTURA_GRAFICO }}
    >
      <ComposedChart data={serie} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} accessibilityLayer={false}>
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
              dataKey="valorMedido"
              name={NOME_MEDIDO}
              fill={COR_MEDIDO}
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
              dataKey="valorMedidoAcumulado"
              name={NOME_MEDIDO}
              type="monotone"
              stroke={COR_MEDIDO}
              strokeWidth={2}
              dot={{ r: 3, fill: COR_MEDIDO, stroke: 'var(--card)', strokeWidth: 1.5 }}
              isAnimationActive={false}
            />
            <Line
              dataKey="custoRealAcumulado"
              name={NOME_CUSTO}
              type="monotone"
              stroke={COR_CUSTO}
              strokeWidth={2}
              dot={{ r: 3, fill: COR_CUSTO, stroke: 'var(--card)', strokeWidth: 1.5 }}
              isAnimationActive={false}
            />
          </>
        )}
      </ComposedChart>
    </ResponsiveContainer>
  </div>
);
