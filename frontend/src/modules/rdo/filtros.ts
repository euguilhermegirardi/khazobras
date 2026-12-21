import { isDataValida } from '@/utils/dates';
import { RDO_ANO_MAXIMO, RDO_ANO_MINIMO } from './constants';

export interface ErrosPeriodo {
  dataInicio?: string;
  dataFim?: string;
}

const MENSAGEM_ANO = `Informe uma data entre ${RDO_ANO_MINIMO} e ${RDO_ANO_MAXIMO}.`;
const MENSAGEM_ORDEM = 'A data final não pode ser anterior à inicial.';

const dataAceita = (texto: string): boolean => {
  if (!isDataValida(texto)) return false;
  const ano = Number(texto.slice(0, 4));
  return ano >= RDO_ANO_MINIMO && ano <= RDO_ANO_MAXIMO;
};

/** Valida o período antes de chamar a API (mesmas regras do backend). Texto vazio = filtro ausente. */
export const validarPeriodo = (dataInicio: string, dataFim: string): ErrosPeriodo => {
  const erros: ErrosPeriodo = {};
  if (dataInicio && !dataAceita(dataInicio)) erros.dataInicio = MENSAGEM_ANO;
  if (dataFim && !dataAceita(dataFim)) erros.dataFim = MENSAGEM_ANO;
  if (!erros.dataInicio && !erros.dataFim && dataInicio && dataFim && dataFim < dataInicio)
    erros.dataFim = MENSAGEM_ORDEM;
  return erros;
};
