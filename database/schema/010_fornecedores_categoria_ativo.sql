-- 010_fornecedores_categoria_ativo.sql
-- Fornecedores (SPEC secao 6 item 15), 1.0.0: cadastro de fornecedores de material com categoria e ativo/inativo.
-- Uso interno (Admin/Master). Pedidos e NFs de fornecedor NAO existem no modelo (backlog 1.1).
-- Idempotente (IF NOT EXISTS); sem seed; linhas existentes ficam ativas e sem categoria.
-- Aplicar: psql -d khazobras_db -f database/schema/010_fornecedores_categoria_ativo.sql

ALTER TABLE fornecedores ADD COLUMN IF NOT EXISTS categoria VARCHAR(100);
ALTER TABLE fornecedores ADD COLUMN IF NOT EXISTS ativo BOOLEAN NOT NULL DEFAULT TRUE;

-- Apoio a checagem de CNPJ/CPF repetido (comparacao so por digitos, feita pela API). Indice comum, NAO unico:
-- bases que ja tenham documentos repetidos nao quebram o script; o 409 e garantido pela aplicacao.
CREATE INDEX IF NOT EXISTS idx_fornecedores_cnpj_cpf_digitos
    ON fornecedores ((regexp_replace(cnpj_cpf, '[^0-9]', '', 'g')))
    WHERE cnpj_cpf IS NOT NULL;
