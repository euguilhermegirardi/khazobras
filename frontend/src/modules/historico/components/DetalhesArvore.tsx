import { Badge } from '@/components/ui/badge';
import type { DetalheNo } from '@/interfaces/auditoria';

interface DetalhesArvoreProps {
  nos: DetalheNo[];
  /** Profundidade do bloco (0 = primeiro nível); desconta o recuo da coluna de rótulos. */
  nivel?: number;
}

// Recuo de cada nível aninhado: ml-1 (4px) + borda (1px) + pl-3 (12px).
const RECUO_PX = 17;

/** `detalhes` do registro em pares rótulo/valor; objetos aninhados recuados e listas como itens. Tudo é texto. */
export const DetalhesArvore = ({ nos, nivel = 0 }: DetalhesArvoreProps) => {
  // Valores ficam no mesmo x em todos os níveis: a coluna de rótulos encolhe o quanto o bloco recuou.
  const colunas = { gridTemplateColumns: `max(4rem, calc(9rem - ${nivel * RECUO_PX}px)) minmax(0, 1fr)` };
  return (
    <dl className="flex flex-col gap-1.5 text-[13px]">
      {nos.map((no) => {
        if (no.tipo === 'valor') {
          return (
            <div key={no.id} className="grid gap-x-3" style={colunas}>
              <dt className="min-w-0 break-words text-muted-foreground">{no.rotulo}</dt>
              <dd className="break-words">{no.oculto ? <Badge variant="neutral">{no.texto}</Badge> : no.texto}</dd>
            </div>
          );
        }
        if (no.tipo === 'lista' && no.itens.every((item) => item.tipo === 'valor')) {
          return (
            <div key={no.id} className="grid gap-x-3" style={colunas}>
              <dt className="min-w-0 break-words text-muted-foreground">{no.rotulo}</dt>
              <dd>
                {no.itens.length === 0 ? (
                  '—'
                ) : (
                  <ul className="list-disc pl-4">
                    {no.itens.map((item) => (
                      <li key={item.id} className="break-words">
                        {item.tipo === 'valor' && item.oculto ? <Badge variant="neutral">{item.texto}</Badge> : null}
                        {item.tipo === 'valor' && !item.oculto ? item.texto : null}
                      </li>
                    ))}
                  </ul>
                )}
              </dd>
            </div>
          );
        }
        const filhos = no.tipo === 'grupo' ? no.filhos : no.itens;
        return (
          <div key={no.id}>
            <dt className="min-w-0 break-words text-muted-foreground">{no.rotulo}</dt>
            <dd className="mt-1 ml-1 border-l pl-3">
              {filhos.length === 0 ? '—' : <DetalhesArvore nos={filhos} nivel={nivel + 1} />}
            </dd>
          </div>
        );
      })}
    </dl>
  );
};
