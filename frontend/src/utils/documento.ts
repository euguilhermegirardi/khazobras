// Espaço literal (não \s): quebra de linha e tabulação não são pontuação (espelha o backend, `DocumentoRegras`).
const SEPARADORES_DOCUMENTO = /[.\-/ ]/g;

/** Quebra de linha, NUL e demais controles (C0 e DEL): o backend os recusa em todos os textos. */
export function temCaractereDeControle(texto: string): boolean {
  return Array.from(texto).some((c) => {
    const codigo = c.charCodeAt(0);
    return codigo < 32 || codigo === 127;
  });
}

/** CPF (11) ou CNPJ (14) com ou sem `.`, `-`, `/` e espaços; só o formato, sem dígito verificador. */
export function documentoPlausivel(documento: string): boolean {
  const digitos = documento.replace(SEPARADORES_DOCUMENTO, '');
  return /^\d+$/.test(digitos) && (digitos.length === 11 || digitos.length === 14);
}
