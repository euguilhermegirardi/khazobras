import { Badge } from '@/components/ui/badge';
import type { CondicaoTrabalho } from '@/interfaces/rdo';
import { CONDICAO_BADGE, CONDICAO_LABEL } from '../constants';

interface RdoCondicaoBadgeProps {
  condicao: CondicaoTrabalho;
}

/** Condição de trabalho: Normal verde, Parcial âmbar, Paralisado vermelho. */
export const RdoCondicaoBadge = ({ condicao }: RdoCondicaoBadgeProps) => (
  <Badge variant={CONDICAO_BADGE[condicao]}>{CONDICAO_LABEL[condicao]}</Badge>
);
