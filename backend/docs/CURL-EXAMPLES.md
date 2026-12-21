# KhazObras API — Exemplos Curl

Exemplos prontos para copiar/colar na terminal. Substitua `<variáveis>` conforme necessário.

**Base URL:** `http://localhost:5285` (local)  
**Produção:** `https://khazobras.example.com` (será atualizada)

---

## 1. Autenticação

### Login (obter JWT token)
```bash
curl -X POST http://localhost:5285/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "user@example.com",
    "password": "senha123"
  }' | jq .
```

**Resposta esperada:**
```json
{
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "expiresAt": "2026-10-12T18:00:00Z",
  "userId": "550e8400-e29b-41d4-a716-446655440000",
  "name": "João Silva",
  "email": "user@example.com",
  "role": "Client"
}
```

**Salvar token em variável de ambiente:**
```bash
TOKEN=$(curl -X POST http://localhost:5285/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"user@example.com","password":"senha123"}' | jq -r '.token')

echo "Token: $TOKEN"
```

---

## 2. Verificar Saúde da API

```bash
curl -X GET http://localhost:5285/healthcheck | jq .
```

**Resposta esperada:**
```json
{
  "status": "healthy",
  "database": "connected",
  "version": "1.0.0"
}
```

---

## 3. Usuários

### Obter dados do usuário autenticado
```bash
curl -X GET http://localhost:5285/users/me \
  -H "Authorization: Bearer $TOKEN" | jq .
```

### Listar todos os usuários (Master)
```bash
curl -X GET http://localhost:5285/users \
  -H "Authorization: Bearer $TOKEN" | jq .
```

### Criar novo usuário (Master)
```bash
curl -X POST http://localhost:5285/users \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Maria Silva",
    "email": "maria@example.com",
    "password": "senha_segura_123",
    "role": "Admin"
  }' | jq .
```

### Vincular usuário a obra (Master)
```bash
curl -X POST http://localhost:5285/users/<USER_ID>/obras/<OBRA_ID> \
  -H "Authorization: Bearer $TOKEN"
```

---

## 4. Obras

### Criar obra
```bash
curl -X POST http://localhost:5285/obras \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "nome": "Residência João Silva",
    "endereco": "Rua das Flores, 123, São Paulo, SP",
    "clienteNome": "João e Maria Silva",
    "valorContratado": 500000.00,
    "dataInicio": "2026-10-15",
    "dataPrevisaoTermino": "2027-06-30"
  }' | jq .
```
`clienteNome` é opcional (até 150 caracteres), só informativo: **não dá acesso** à obra (o vínculo é feito pelo Master em Gestão de usuários).

### Editar obra (Admin/Master; substituição completa; status em snake_case: em_andamento, concluida, pausada; `clienteNome` omitido limpa o cliente)
```bash
curl -X PUT http://localhost:5285/obras/<OBRA_ID> \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "nome": "Residência João Silva",
    "endereco": "Rua das Flores, 123, São Paulo, SP",
    "clienteNome": "João e Maria Silva",
    "valorContratado": 520000.00,
    "dataInicio": "2026-10-15",
    "dataPrevisaoTermino": "2027-08-31",
    "status": "pausada"
  }' | jq .
```

### Listar obras (paginado)
```bash
curl -X GET "http://localhost:5285/obras?pageIndex=0&pageSize=10" \
  -H "Authorization: Bearer $TOKEN" | jq .
```

### Obter obra por ID
```bash
curl -X GET http://localhost:5285/obras/<OBRA_ID> \
  -H "Authorization: Bearer $TOKEN" | jq .
```

### Salvar obra_id em variável
```bash
OBRA_ID=$(curl -X POST http://localhost:5285/obras \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"nome":"Test","endereco":"Test","dataInicio":"2026-10-15","dataPrevisaoTermino":"2027-06-30","valorContratado":100000}' | jq -r '.id')

echo "Obra criada: $OBRA_ID"
```

---

## 5. Etapas

### Criar etapa
```bash
curl -X POST http://localhost:5285/etapas \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "obraId": "<OBRA_ID>",
    "name": "Fundação e Estrutura",
    "dataInicio": "2026-10-15",
    "dataTermino": "2026-12-30",
    "orcado": 100000.00
  }' | jq .
```

### Listar etapas de uma obra
```bash
curl -X GET "http://localhost:5285/etapas?obraId=<OBRA_ID>" \
  -H "Authorization: Bearer $TOKEN" | jq .
```

### Obter etapa por ID
```bash
curl -X GET http://localhost:5285/etapas/<ETAPA_ID> \
  -H "Authorization: Bearer $TOKEN" | jq .
```

---

## 6. Medições (Fluxo Completo)

### Criar medição (estado: pending_approval)
```bash
curl -X POST http://localhost:5285/medicoes \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "obraId": "<OBRA_ID>",
    "etapaId": "<ETAPA_ID>",
    "mesReferencia": "2026-10",
    "valor": 50000.00,
    "descricao": "Medição de 50% da fundação"
  }' | jq .
```

### Listar medições de uma obra
```bash
curl -X GET "http://localhost:5285/medicoes?obraId=<OBRA_ID>&pageIndex=0&pageSize=10" \
  -H "Authorization: Bearer $TOKEN" | jq .
```

### Obter medição por ID
```bash
curl -X GET http://localhost:5285/medicoes/<MEDICAO_ID> \
  -H "Authorization: Bearer $TOKEN" | jq .
```

### Aprovar medição (Client) — transição: pending_approval → approved
```bash
curl -X POST http://localhost:5285/medicoes/<MEDICAO_ID>/approve \
  -H "Authorization: Bearer $TOKEN" | jq .
```

### Emitir nota fiscal (Admin/Master) — transição: approved → invoice_issued
```bash
curl -X POST http://localhost:5285/medicoes/<MEDICAO_ID>/invoice \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "numeroNota": "NF-2026-001",
    "dataEmissao": "2026-10-12"
  }' | jq .
```

---

## 7. Financeiro

### Criar lançamento financeiro
```bash
curl -X POST http://localhost:5285/financeiro/lancamentos \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "obraId": "<OBRA_ID>",
    "tipo": "despesa",
    "descricao": "Compra de materiais de construção",
    "valor": 25000.00,
    "data": "2026-10-12",
    "categoria": "materiais"
  }' | jq .
```

### Listar lançamentos de uma obra
```bash
curl -X GET "http://localhost:5285/financeiro/lancamentos?obraId=<OBRA_ID>&pageIndex=0&pageSize=10" \
  -H "Authorization: Bearer $TOKEN" | jq .
```

### Obter lançamento por ID
```bash
curl -X GET http://localhost:5285/financeiro/lancamentos/<LANCAMENTO_ID> \
  -H "Authorization: Bearer $TOKEN" | jq .
```

### Anexar arquivo a lançamento (máx 10MB)
```bash
curl -X POST http://localhost:5285/financeiro/lancamentos/<LANCAMENTO_ID>/anexo \
  -H "Authorization: Bearer $TOKEN" \
  -F "file=@nota_fiscal.pdf"
```

### Baixar arquivo de lançamento
```bash
curl -X GET http://localhost:5285/financeiro/lancamentos/<LANCAMENTO_ID>/anexo \
  -H "Authorization: Bearer $TOKEN" \
  -o nota_fiscal.pdf
```

---

## 8. Relatórios Fotográficos

### Criar relatório fotográfico
```bash
curl -X POST http://localhost:5285/relatorios-fotograficos \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "obraId": "<OBRA_ID>",
    "data": "2026-10-12",
    "descricao": "Progresso da fundação - 50% concluído"
  }' | jq .
```

### Listar relatórios fotográficos de uma obra
```bash
curl -X GET "http://localhost:5285/relatorios-fotograficos?obraId=<OBRA_ID>" \
  -H "Authorization: Bearer $TOKEN" | jq .
```

### Obter relatório fotográfico por ID
```bash
curl -X GET http://localhost:5285/relatorios-fotograficos/<RELATORIO_ID> \
  -H "Authorization: Bearer $TOKEN" | jq .
```

### Adicionar foto a relatório
```bash
curl -X POST http://localhost:5285/relatorios-fotograficos/<RELATORIO_ID>/fotos \
  -H "Authorization: Bearer $TOKEN" \
  -F "file=@foto_fundacao.png"
```

---

## 9. Relatórios Mensais

### Criar relatório mensal (estado: draft)
```bash
curl -X POST http://localhost:5285/relatorios-mensais \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "obraId": "<OBRA_ID>",
    "competencia": "2026-10-01",
    "conteudo": "Progresso de 50% na fundação"
  }' | jq .
```

### Listar relatórios mensais de uma obra
```bash
curl -X GET "http://localhost:5285/obras/<OBRA_ID>/relatorios-mensais?onlyPublished=false" \
  -H "Authorization: Bearer $TOKEN" | jq .
```

### Obter relatório mensal por ID
```bash
curl -X GET http://localhost:5285/relatorios-mensais/<RELATORIO_MENSAL_ID> \
  -H "Authorization: Bearer $TOKEN" | jq .
```

### Editar rascunho
```bash
curl -X PUT http://localhost:5285/relatorios-mensais/<RELATORIO_MENSAL_ID> \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{ "competencia": "2026-10-01", "conteudo": "Texto novo" }' | jq .
```

### Excluir rascunho
```bash
curl -X DELETE http://localhost:5285/relatorios-mensais/<RELATORIO_MENSAL_ID> \
  -H "Authorization: Bearer $TOKEN"
```

### Histórico do relatório
```bash
curl -X GET http://localhost:5285/relatorios-mensais/<RELATORIO_MENSAL_ID>/historico \
  -H "Authorization: Bearer $TOKEN" | jq .
```

### Publicar relatório mensal — transição: draft → published
```bash
curl -X POST http://localhost:5285/relatorios-mensais/<RELATORIO_MENSAL_ID>/publish \
  -H "Authorization: Bearer $TOKEN" | jq .
```

---

## 10. Projetos/Documentos

### Anexar documento a obra
```bash
curl -X POST http://localhost:5285/projetos/documentos \
  -H "Authorization: Bearer $TOKEN" \
  -F "file=@planta_arquitera.pdf" \
  -F "obraId=<OBRA_ID>" \
  -F "tipo=planta_arquitetura"
```

### Listar documentos de uma obra
```bash
curl -X GET "http://localhost:5285/projetos/documentos?obraId=<OBRA_ID>" \
  -H "Authorization: Bearer $TOKEN" | jq .
```

### Baixar documento
```bash
curl -X GET http://localhost:5285/projetos/documentos/<DOCUMENTO_ID> \
  -H "Authorization: Bearer $TOKEN" \
  -o planta_arquitera.pdf
```

---

## 11. Fornecedores

### Criar fornecedor
```bash
curl -X POST http://localhost:5285/fornecedores \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Areia e Agregados LTDA",
    "email": "contato@areiaagg.com.br",
    "telefone": "11 3456-7890",
    "endereco": "Rua Industrial, 500, São Paulo, SP"
  }' | jq .
```

### Listar fornecedores
```bash
curl -X GET http://localhost:5285/fornecedores \
  -H "Authorization: Bearer $TOKEN" | jq .
```

### Obter fornecedor por ID
```bash
curl -X GET http://localhost:5285/fornecedores/<FORNECEDOR_ID> \
  -H "Authorization: Bearer $TOKEN" | jq .
```

---

## 12. Prestadores

### Cadastrar prestador na obra
```bash
curl -X POST http://localhost:5285/obras/<OBRA_ID>/prestadores \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{ "nome": "Carlos Pedreiro", "funcao": "Pedreiro", "valorContrato": 15000.50 }' | jq .
```

### Listar prestadores de uma obra (busca opcional)
```bash
curl -X GET "http://localhost:5285/obras/<OBRA_ID>/prestadores?busca=pedreiro" \
  -H "Authorization: Bearer $TOKEN" | jq .
```

### Obter prestador por ID
```bash
curl -X GET http://localhost:5285/obras/<OBRA_ID>/prestadores/<PRESTADOR_ID> \
  -H "Authorization: Bearer $TOKEN" | jq .
```

### Atualizar prestador (substituição completa)
```bash
curl -X PUT http://localhost:5285/obras/<OBRA_ID>/prestadores/<PRESTADOR_ID> \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{ "nome": "Carlos Pedreiro", "funcao": "Mestre de obras", "valorContrato": 20000 }' | jq .
```

### Remover prestador
```bash
curl -X DELETE http://localhost:5285/obras/<OBRA_ID>/prestadores/<PRESTADOR_ID> \
  -H "Authorization: Bearer $TOKEN"
```

---

## 13. Estoque

### Criar item de estoque na obra (saldo começa em 0)
```bash
curl -X POST http://localhost:5285/obras/<OBRA_ID>/estoque/itens \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{ "nome": "Cimento CP-II", "unidade": "saco" }' | jq .
```

### Listar itens de estoque de uma obra (busca opcional)
```bash
curl -X GET "http://localhost:5285/obras/<OBRA_ID>/estoque/itens?busca=cimento" \
  -H "Authorization: Bearer $TOKEN" | jq .
```

### Obter item
```bash
curl -X GET http://localhost:5285/obras/<OBRA_ID>/estoque/itens/<ITEM_ID> \
  -H "Authorization: Bearer $TOKEN" | jq .
```

### Atualizar item (nome e unidade; não altera o saldo)
```bash
curl -X PUT http://localhost:5285/obras/<OBRA_ID>/estoque/itens/<ITEM_ID> \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{ "nome": "Cimento CP-III", "unidade": "kg" }' | jq .
```

### Remover item (409 se tem movimentações)
```bash
curl -X DELETE http://localhost:5285/obras/<OBRA_ID>/estoque/itens/<ITEM_ID> \
  -H "Authorization: Bearer $TOKEN"
```

### Registrar movimentação de estoque (devolve a movimentação e o saldo novo)
```bash
curl -X POST http://localhost:5285/obras/<OBRA_ID>/estoque/itens/<ITEM_ID>/movimentacoes \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{ "tipo": "saida", "quantidade": 25.5, "data": "2026-12-16" }' | jq .
```

### Histórico de movimentações do item (500 mais recentes)
```bash
curl -X GET http://localhost:5285/obras/<OBRA_ID>/estoque/itens/<ITEM_ID>/movimentacoes \
  -H "Authorization: Bearer $TOKEN" | jq .
```

---

## 13b. Próximas ações

Requer o script `database/schema/011_proximas_acoes.sql` aplicado. Status no request em snake_case (`pendente`, `em_andamento`,
`concluida`); na resposta em PascalCase. `atrasada` é calculada pela API (prazo < hoje em São Paulo e status diferente de concluída).

### Cadastrar ação (só `descricao` é obrigatória; status padrão `pendente`)
```bash
curl -X POST http://localhost:5285/obras/<OBRA_ID>/proximas-acoes \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{ "descricao": "Pedir cimento", "responsavel": "Fornecedor Silva", "prazo": "2026-12-20" }' | jq .
```

### Listar ações da obra (busca e status opcionais; concluídas por último, depois prazo crescente)
```bash
curl -X GET "http://localhost:5285/obras/<OBRA_ID>/proximas-acoes?busca=cimento&status=pendente" \
  -H "Authorization: Bearer $TOKEN" | jq .
```

### Obter ação
```bash
curl -X GET http://localhost:5285/obras/<OBRA_ID>/proximas-acoes/<ACAO_ID> \
  -H "Authorization: Bearer $TOKEN" | jq .
```

### Atualizar ação (substituição completa: status obrigatório; responsável e prazo ausentes limpam o campo)
```bash
curl -X PUT http://localhost:5285/obras/<OBRA_ID>/proximas-acoes/<ACAO_ID> \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{ "descricao": "Pedir cimento CP-II", "responsavel": "Fornecedor Silva", "prazo": "2026-12-22", "status": "concluida" }' | jq .
```

### Remover ação (definitivo, 204)
```bash
curl -X DELETE http://localhost:5285/obras/<OBRA_ID>/proximas-acoes/<ACAO_ID> \
  -H "Authorization: Bearer $TOKEN"
```

---

## 14. Pipeline

Etapas: `lead`, `contato`, `proposta`, `negociacao`, `ganho`, `perdido` (request em minúsculas; resposta em PascalCase).

### Cadastrar oportunidade
```bash
curl -X POST http://localhost:5285/pipeline \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "nomeClientePotencial": "Reforma Silva",
    "valorEstimado": 150000.50,
    "probabilidade": 60,
    "etapaFunil": "proposta"
  }' | jq .
```

### Listar oportunidades (busca e etapa opcionais; mais recentes primeiro)
```bash
curl -X GET "http://localhost:5285/pipeline?busca=silva&etapa=proposta" \
  -H "Authorization: Bearer $TOKEN" | jq .
```

### Obter oportunidade
```bash
curl -X GET http://localhost:5285/pipeline/<PIPELINE_ID> \
  -H "Authorization: Bearer $TOKEN" | jq .
```

### Atualizar / mover de etapa (substituição completa)
```bash
curl -X PUT http://localhost:5285/pipeline/<PIPELINE_ID> \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "nomeClientePotencial": "Reforma Silva",
    "valorEstimado": 150000.50,
    "probabilidade": 80,
    "etapaFunil": "negociacao"
  }' | jq .
```

### Remover oportunidade (definitivo)
```bash
curl -X DELETE http://localhost:5285/pipeline/<PIPELINE_ID> \
  -H "Authorization: Bearer $TOKEN"
```

---

## 14b. Dashboard Admin (custo real e margem: só Admin/Master)

As fórmulas de SPI, CPI e margem são **provisórias** (`formulasProvisorias: true` na resposta). Client recebe 403.

### Dashboard admin da obra
```bash
curl -X GET http://localhost:5285/obras/<OBRA_ID>/dashboard-admin \
  -H "Authorization: Bearer $TOKEN" | jq .
```

### Comparativo entre obras (status e busca opcionais; até 200 obras, ordenadas por nome)
```bash
curl -X GET "http://localhost:5285/dashboard/comparativo?status=em_andamento&busca=aurora" \
  -H "Authorization: Bearer $TOKEN" | jq .
```

`status`: `em_andamento`, `concluida` ou `pausada` (outro valor = 400). `busca`: texto literal no nome (até 150 caracteres).

### Curva S da obra (só Admin/Master; sem parâmetros; real estimado, fórmulas provisórias)
```bash
curl -X GET http://localhost:5285/obras/<OBRA_ID>/curva-s \
  -H "Authorization: Bearer $TOKEN" | jq .
```

Série mensal (dia 1 de cada mês + ponto de hoje, até 120 pontos). `real` é `null` depois de hoje. Obra sem etapas = 200 com `pontos: []`.

### Rentabilidade da obra (só Admin/Master; sem parâmetros; custo real e margem, fórmulas provisórias)
```bash
curl -X GET http://localhost:5285/obras/<OBRA_ID>/rentabilidade \
  -H "Authorization: Bearer $TOKEN" | jq .
```

Receita (contratado, medido, faturado, recebido), custo por categoria, margem (real e de caixa), projeção no término e série mensal
(até 120 meses). Campos `null` = sem dado (ex.: `valorRecebido` sem pagamentos; projeção com avanço 0). Client recebe 403.

### KPIs da obra (só Admin/Master; sem parâmetros; SPI/CPI, prazo e custo, fórmulas provisórias)
```bash
curl -X GET http://localhost:5285/obras/<OBRA_ID>/kpis \
  -H "Authorization: Bearer $TOKEN" | jq .
```

`prazo` (avanço planejado x real, SPI, fim projetado e desvio em dias; positivo = atraso), `custo` (valor agregado, custo real, CPI, desvio) e
`serieMensal` (dia 1 de cada mês + ponto de hoje, até 120 pontos). A evolução do passado é **estimada** (sem histórico de avanço); só o ponto
de hoje é exato. Campos `null` = n/d. Indicadores de qualidade (NCFs, acidentes, checklists) não existem. Client recebe 403.

---

## 15. Notificações

### Criar notificação
```bash
curl -X POST http://localhost:5285/notificacoes \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "userId": "<USER_ID>",
    "obraId": "<OBRA_ID>",
    "modulos": ["medicoes", "financeiro"],
    "canal": "email",
    "assunto": "Medição aprovada"
  }' | jq .
```

### Listar minhas notificações
```bash
curl -X GET "http://localhost:5285/notificacoes/minhas?pageIndex=0&pageSize=10" \
  -H "Authorization: Bearer $TOKEN" | jq .
```

### Marcar notificação como lida
```bash
curl -X POST http://localhost:5285/notificacoes/<NOTIFICACAO_ID>/read \
  -H "Authorization: Bearer $TOKEN" | jq .
```

---

## 16. Auditoria

Todas as rotas de auditoria são **somente Master** (Admin e Cliente recebem 403).

### Listar o log (Master), mais recente primeiro
```bash
curl -X GET "http://localhost:5285/auditoria?pageIndex=0&pageSize=20" \
  -H "Authorization: Bearer $TOKEN" | jq .
```

### Filtrar por ação, entidade, autor, período (UTC, inclusivo) e busca literal
```bash
curl -G "http://localhost:5285/auditoria" \
  --data-urlencode "acao=obra_criada" \
  --data-urlencode "entidade=obra" \
  --data-urlencode "userId=<USER_ID>" \
  --data-urlencode "de=2026-12-01" \
  --data-urlencode "ate=2026-12-31" \
  --data-urlencode "busca=maria" \
  -H "Authorization: Bearer $TOKEN" | jq .
```

### Opções dos filtros (ações e entidades distintas)
```bash
curl -X GET "http://localhost:5285/auditoria/opcoes" \
  -H "Authorization: Bearer $TOKEN" | jq .
```

### Log de uma entidade específica (`detalhes` como texto, mascarado)
```bash
curl -X GET "http://localhost:5285/auditoria/obra/<OBRA_ID>" \
  -H "Authorization: Bearer $TOKEN" | jq .
```

---

## Script Completo de Fluxo

Exemplo de automação de um fluxo completo (login → criar obra → criar etapa → criar medição → aprovar → faturar):

```bash
#!/bin/bash

BASE_URL="http://localhost:5285"
EMAIL="user@example.com"
PASSWORD="senha123"

# 1. Login
echo "1. Fazendo login..."
LOGIN_RESPONSE=$(curl -s -X POST $BASE_URL/auth/login \
  -H "Content-Type: application/json" \
  -d "{\"email\":\"$EMAIL\",\"password\":\"$PASSWORD\"}")

TOKEN=$(echo $LOGIN_RESPONSE | jq -r '.token')
echo "Token obtido: ${TOKEN:0:20}..."

# 2. Criar obra
echo -e "\n2. Criando obra..."
OBRA_RESPONSE=$(curl -s -X POST $BASE_URL/obras \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "nome": "Residência Automática",
    "endereco": "Rua Teste, 123",
    "valorContratado": 500000.00,
    "dataInicio": "2026-10-15",
    "dataPrevisaoTermino": "2027-06-30"
  }')

OBRA_ID=$(echo $OBRA_RESPONSE | jq -r '.id')
echo "Obra criada: $OBRA_ID"

# 3. Criar etapa
echo -e "\n3. Criando etapa..."
ETAPA_RESPONSE=$(curl -s -X POST $BASE_URL/etapas \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d "{
    \"obraId\": \"$OBRA_ID\",
    \"name\": \"Fundação\",
    \"dataInicio\": \"2026-10-15\",
    \"dataTermino\": \"2026-12-30\",
    \"orcado\": 100000.00
  }")

ETAPA_ID=$(echo $ETAPA_RESPONSE | jq -r '.id')
echo "Etapa criada: $ETAPA_ID"

# 4. Criar medição
echo -e "\n4. Criando medição..."
MEDICAO_RESPONSE=$(curl -s -X POST $BASE_URL/medicoes \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d "{
    \"obraId\": \"$OBRA_ID\",
    \"etapaId\": \"$ETAPA_ID\",
    \"mesReferencia\": \"2026-10\",
    \"valor\": 50000.00,
    \"descricao\": \"Medição de teste\"
  }")

MEDICAO_ID=$(echo $MEDICAO_RESPONSE | jq -r '.id')
echo "Medição criada: $MEDICAO_ID (status: PendingApproval)"

# 5. Aprovar medição
echo -e "\n5. Aprovando medição..."
APPROVE_RESPONSE=$(curl -s -X POST $BASE_URL/medicoes/$MEDICAO_ID/approve \
  -H "Authorization: Bearer $TOKEN")

echo "Medição aprovada (novo status: Approved)"

# 6. Emitir nota fiscal
echo -e "\n6. Emitindo nota fiscal..."
INVOICE_RESPONSE=$(curl -s -X POST $BASE_URL/medicoes/$MEDICAO_ID/invoice \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "numeroNota": "NF-2026-001",
    "dataEmissao": "2026-10-12"
  }')

echo "Nota fiscal emitida (novo status: InvoiceIssued)"
echo -e "\n=== Fluxo completo finalizado com sucesso! ==="
```

**Salvar como `workflow.sh` e executar:**
```bash
chmod +x workflow.sh
./workflow.sh
```

---

## Dicas e Troubleshooting

### Instalar jq (JSON parsing)
```bash
# macOS
brew install jq

# Ubuntu/Debian
sudo apt-get install jq

# Windows (com WSL)
sudo apt-get install jq
```

### Erro: `401 Unauthorized`
Token expirado ou não fornecido. Faça login novamente e obtenha um novo token.

### Erro: `403 Forbidden`
Sem permissão (role insuficiente ou acesso negado à obra). Verifique:
- Seu role (Client, Admin, Master)
- Seu acesso à obra (vinculação via user_obras)

### Erro: `404 Not Found`
Recurso não existe. Verifique o ID.

### Erro: `400 Bad Request`
Validação falhou. Verifique o JSON enviado e tipos de dados.

---

**Atualizado em:** 2026-10-12  
**Total de Exemplos:** 40+ curls + 1 script de automação
