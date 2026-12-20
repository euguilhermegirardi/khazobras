import { KpiCard } from '@/components/KpiCard';
import type { KpisResponse } from '@/interfaces/kpis';
import { formatCurrency } from '@/utils/format';
import {
  cpiRotulo,
  desvioPrazoDica,
  desvioPrazoTexto,
  desvioTone,
  formatIndiceOuNd,
  indiceTone,
  spiRotulo,
} from '../indicadores';

interface KpisIndicadoresProps {
  kpis: KpisResponse;
}

const MENOS = '\u2212';

/** Linha principal: SPI, CPI, desvio de prazo e desvio de custo (4 colunas). */
export const KpisIndicadores = ({ kpis }: KpisIndicadoresProps) => {
  // Constants derivadas
  const { prazo, custo } = kpis;
  const desvioCusto = custo.desvioCusto;
  const sinal = desvioCusto > 0 ? '+' : '';
  const valorDesvioCusto = `${sinal}${formatCurrency(desvioCusto).replace('-', MENOS)}`;

  // Return
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <KpiCard
        label="SPI (prazo)"
        value={formatIndiceOuNd(prazo.spi)}
        hint={spiRotulo(prazo.spi)}
        tone={indiceTone(prazo.spi)}
      />
      <KpiCard
        label="CPI (custo)"
        value={formatIndiceOuNd(custo.cpi)}
        hint={cpiRotulo(custo.cpi)}
        tone={indiceTone(custo.cpi)}
      />
      <KpiCard
        label="Desvio de prazo"
        value={desvioPrazoTexto(prazo.desvioPrazoDias)}
        hint={desvioPrazoDica(prazo.desvioPrazoDias)}
        tone={prazo.desvioPrazoDias === null ? 'neutral' : desvioTone(prazo.desvioPrazoDias)}
      />
      <KpiCard
        label="Desvio de custo"
        value={valorDesvioCusto}
        hint={
          desvioCusto > 0
            ? 'Acima do previsto para o avanço'
            : desvioCusto < 0
              ? 'Abaixo do previsto para o avanço'
              : 'Custo real = valor agregado'
        }
        tone={desvioTone(desvioCusto)}
      />
    </div>
  );
};
