import { FormField } from '@/components/FormField';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import type { OpcoesAuditoria } from '@/interfaces/auditoria';
import { ANO_MAXIMO, ANO_MINIMO, FILTRO_TODAS, HISTORICO_BUSCA_MAX, rotuloAcao, rotuloEntidade } from '../constants';
import type { CampoFiltro, CampoFormulario } from '../filtros';

interface HistoricoFiltrosProps {
  busca: string;
  /** Código da ação ou `FILTRO_TODAS`. */
  acao: string;
  entidade: string;
  de: string;
  ate: string;
  /** Sem as opções (carregando ou falha) os seletores mostram só "Todas". */
  opcoes: OpcoesAuditoria | undefined;
  /** Erro por campo (validação local ou 400 do servidor). */
  erros: Partial<Record<CampoFiltro, string>>;
  /** Algum filtro preenchido: mostra "Limpar filtros". */
  filtrando: boolean;
  onChange: (campo: CampoFormulario, valor: string) => void;
  onLimpar: () => void;
}

interface Opcao {
  codigo: string;
  rotulo: string;
}

/** Código como valor e texto em português como rótulo, em ordem alfabética do rótulo. */
const toOpcoes = (codigos: string[], rotulo: (codigo: string) => string): Opcao[] =>
  codigos
    .map((codigo) => ({ codigo, rotulo: rotulo(codigo) }))
    .sort((a, b) => a.rotulo.localeCompare(b.rotulo, 'pt-BR') || a.codigo.localeCompare(b.codigo));

const DATA_MIN = `${ANO_MINIMO}-01-01`;
const DATA_MAX = `${ANO_MAXIMO}-12-31`;

/** Busca, ação, entidade e período do log, mais "Limpar filtros". */
export const HistoricoFiltros = ({
  busca,
  acao,
  entidade,
  de,
  ate,
  opcoes,
  erros,
  filtrando,
  onChange,
  onLimpar,
}: HistoricoFiltrosProps) => {
  // Constants derivadas
  const acoes = toOpcoes(opcoes?.acoes ?? [], rotuloAcao);
  const entidades = toOpcoes(opcoes?.entidades ?? [], rotuloEntidade);

  // Return
  return (
    <div className="flex flex-col gap-3.5">
      <div className="grid gap-3.5 sm:grid-cols-[minmax(0,1fr)_15rem_15rem]">
        <FormField id="historico-busca" label="Buscar" error={erros.busca}>
          {(c) => (
            <Input
              {...c}
              type="search"
              autoComplete="off"
              maxLength={HISTORICO_BUSCA_MAX}
              placeholder="Ação, entidade, nome ou e-mail do autor"
              value={busca}
              onChange={(e) => onChange('busca', e.target.value)}
            />
          )}
        </FormField>
        <FormField id="historico-acao" label="Ação">
          {(c) => (
            <NativeSelect {...c} value={acao} onChange={(e) => onChange('acao', e.target.value)}>
              <option value={FILTRO_TODAS}>Todas as ações</option>
              {acoes.map((opcao) => (
                <option key={opcao.codigo} value={opcao.codigo}>
                  {opcao.rotulo}
                </option>
              ))}
            </NativeSelect>
          )}
        </FormField>
        <FormField id="historico-entidade" label="Entidade">
          {(c) => (
            <NativeSelect {...c} value={entidade} onChange={(e) => onChange('entidade', e.target.value)}>
              <option value={FILTRO_TODAS}>Todas as entidades</option>
              {entidades.map((opcao) => (
                <option key={opcao.codigo} value={opcao.codigo}>
                  {opcao.rotulo}
                </option>
              ))}
            </NativeSelect>
          )}
        </FormField>
      </div>

      <div className="grid items-start gap-3.5 sm:grid-cols-[11rem_11rem_minmax(0,1fr)]">
        <FormField id="historico-de" label="De" error={erros.de}>
          {(c) => (
            <Input
              {...c}
              type="date"
              min={DATA_MIN}
              max={DATA_MAX}
              value={de}
              onChange={(e) => onChange('de', e.target.value)}
            />
          )}
        </FormField>
        <FormField id="historico-ate" label="Até" error={erros.ate}>
          {(c) => (
            <Input
              {...c}
              type="date"
              min={DATA_MIN}
              max={DATA_MAX}
              value={ate}
              onChange={(e) => onChange('ate', e.target.value)}
            />
          )}
        </FormField>
        {filtrando && (
          <div className="flex justify-end sm:pt-[1.1rem]">
            <Button type="button" variant="outline" size="sm" onClick={onLimpar}>
              Limpar filtros
            </Button>
          </div>
        )}
      </div>

      <p className="text-[11px] text-muted-foreground">
        O período usa o dia em UTC; a tabela mostra o horário do seu navegador.
      </p>
    </div>
  );
};
