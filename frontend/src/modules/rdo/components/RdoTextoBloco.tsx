interface RdoTextoBlocoProps {
  titulo: string;
  /** `null` = não preenchido: aparece "Não informado". */
  texto: string | null;
}

/** Texto livre do RDO somente leitura, com as quebras de linha preservadas (sempre como texto, nunca HTML). */
export const RdoTextoBloco = ({ titulo, texto }: RdoTextoBlocoProps) => (
  <div className="flex flex-col gap-1">
    <h3 className="text-[11px] font-medium text-muted-foreground">{titulo}</h3>
    {texto ? (
      <p className="text-[13px] break-words whitespace-pre-wrap">{texto}</p>
    ) : (
      <p className="text-[13px] text-muted-foreground">Não informado</p>
    )}
  </div>
);
