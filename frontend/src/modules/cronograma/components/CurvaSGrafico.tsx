import {
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { CurvaSPonto } from '@/interfaces/curvaS';
import { formatMonthYearShort } from '@/utils/dates';
import {
  ALTURA_GRAFICO,
  COR_HOJE,
  COR_PLANEJADO,
  COR_REAL,
  LARGURA_INICIAL_GRAFICO,
  NOME_PLANEJADO,
  NOME_REAL,
  TRACEJADO_REAL,
} from '../constants';
import { formatPercentualCurva, rotuloDoPonto, ticksDoEixo } from '../curvaS';

interface CurvaSGraficoProps {
  pontos: CurvaSPonto[];
  /** Data da linha vertical "Hoje"; `null` quando hoje está fora do intervalo da série. */
  hoje: string | null;
  resumo: string;
}

const TICK = { fill: 'var(--muted-foreground)', fontSize: 11 };
const EIXO = { stroke: 'var(--border)' };
const TICKS_Y = [0, 25, 50, 75, 100];
const DOMINIO_Y: [number, number] = [0, 100];
const TOOLTIP_BOX = {
  backgroundColor: 'var(--card)',
  border: '1px solid var(--border)',
  borderRadius: 8,
  color: 'var(--card-foreground)',
  fontSize: 12,
};

/**
 * Duas linhas (planejado cheia, real estimado tracejada) e a vertical de hoje. O real é `null` depois de hoje e a
 * linha simplesmente para. Sem 3D, grade horizontal leve, cores só por token; a tabela alternativa fica ao lado.
 */
export const CurvaSGrafico = ({ pontos, hoje, resumo }: CurvaSGraficoProps) => (
  <div role="img" aria-label={resumo} style={{ height: ALTURA_GRAFICO }}>
    <ResponsiveContainer
      width="100%"
      height={ALTURA_GRAFICO}
      initialDimension={{ width: LARGURA_INICIAL_GRAFICO, height: ALTURA_GRAFICO }}
    >
      <ComposedChart data={pontos} margin={{ top: 8, right: 28, bottom: 0, left: 0 }} accessibilityLayer={false}>
        <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 3" />
        <XAxis
          dataKey="data"
          ticks={ticksDoEixo(pontos)}
          interval={0}
          tick={TICK}
          axisLine={EIXO}
          tickLine={false}
          tickFormatter={(data: string) => formatMonthYearShort(data)}
        />
        <YAxis
          domain={DOMINIO_Y}
          ticks={TICKS_Y}
          tick={TICK}
          axisLine={false}
          tickLine={false}
          width={44}
          tickFormatter={(valor: number) => `${valor}%`}
        />
        <Tooltip
          contentStyle={TOOLTIP_BOX}
          labelStyle={{ color: 'var(--card-foreground)', fontWeight: 500 }}
          labelFormatter={(data) => rotuloDoPonto(String(data))}
          formatter={(valor) => formatPercentualCurva(Number(valor))}
        />
        {hoje && <ReferenceLine x={hoje} stroke={COR_HOJE} strokeWidth={2} ifOverflow="visible" />}
        <Line
          dataKey="planejado"
          name={NOME_PLANEJADO}
          type="monotone"
          stroke={COR_PLANEJADO}
          strokeWidth={2}
          dot={false}
          isAnimationActive={false}
        />
        <Line
          dataKey="real"
          name={NOME_REAL}
          type="monotone"
          stroke={COR_REAL}
          strokeWidth={2}
          strokeDasharray={TRACEJADO_REAL}
          dot={false}
          connectNulls={false}
          isAnimationActive={false}
        />
      </ComposedChart>
    </ResponsiveContainer>
  </div>
);
