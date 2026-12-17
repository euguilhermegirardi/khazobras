import { Badge } from '@/components/ui/badge';
import type { DetalheNo } from '@/interfaces/auditoria';

interface DetalhesArvoreProps {
  nos: DetalheNo[];
}

/** `detalhes` do registro em pares rótulo/valor; objetos aninhados recuados e listas como itens. Tudo é texto. */
export const DetalhesArvore = ({ nos }: DetalhesArvoreProps) => (
  <dl className="flex flex-col gap-1.5 text-[13px]">
    {nos.map((no) => {
      if (no.tipo === 'valor') {
        return (
          <div key={no.id} className="grid grid-cols-[9rem_minmax(0,1fr)] gap-x-3">
            <dt className="text-muted-foreground">{no.rotulo}</dt>
            <dd className="break-words">{no.oculto ? <Badge variant="neutral">{no.texto}</Badge> : no.texto}</dd>
          </div>
        );
      }
      if (no.tipo === 'lista' && no.itens.every((item) => item.tipo === 'valor')) {
        return (
          <div key={no.id} className="grid grid-cols-[9rem_minmax(0,1fr)] gap-x-3">
            <dt className="text-muted-foreground">{no.rotulo}</dt>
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
          <dt className="text-muted-foreground">{no.rotulo}</dt>
          <dd className="mt-1 ml-1 border-l pl-3">{filhos.length === 0 ? '—' : <DetalhesArvore nos={filhos} />}</dd>
        </div>
      );
    })}
  </dl>
);
