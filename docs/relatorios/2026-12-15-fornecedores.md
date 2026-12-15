---
data: 2026-12-15
tela: Fornecedores (Admin/Master)
branch: feat/fornecedores
resultado: entregue
pr: -
duracao_min: -
rodadas_correcao: 0
falhas_tester: 0
falhas_design: 0
achados_seguranca: 4
contestacoes: 0
motivo_parada: -
suite: verde
e2e: passou
---

# Relatório da manhã — Fornecedores (2026-12-15)

Ciclo feito de dia, na sessão principal (não foi noturno).

## Em uma linha
PR pronto para revisar, **mas há script SQL novo (010) e o backend nunca foi compilado**: aplique o 010 e rode `dotnet build` e `dotnet test` no Mac antes de mesclar.

## Precisa de você
- **Aplicar o script no Mac:** `psql -d khazobras_db -f database/schema/010_fornecedores_categoria_ativo.sql` (acrescenta `categoria` e `ativo` a `fornecedores` e um índice de apoio; idempotente, não apaga nada). Se o 009 da Administração ainda não foi aplicado, aplique antes.
- **Rodar no Mac** `dotnet build backend/KhazObras.slnx` e `dotnet test backend/tests/KhazObras.Security.Tests`. O ambiente do ciclo não tem `dotnet`; o security-reviewer leu o backend como compilador, sem achar erro provável. O SQL real (busca com `ILIKE ... ESCAPE`, comparação de CNPJ/CPF por dígitos, índice de expressão) não tem teste contra Postgres: vale um teste manual (buscar por `%` e por `_`, cadastrar dois fornecedores com o mesmo CNPJ e ver o 409, desativar e reativar, remover).
- **Decisão de escopo que tomei (confirme):** a tela de referência mostra pedidos, NFs a vencer, "último pedido", "total pago" e a aba Prestadores. Não existe modelo de dados para pedidos/NFs, então a 1.0.0 entrega só o cadastro (nome, CNPJ/CPF, contato, categoria, ativo/inativo, busca e filtros) e o cartão "Fornecedores ativos". O resto vai para a 1.1 e Prestadores é a próxima unidade (item 17).
- **Mudança global para você olhar:** o `GlobalExceptionHandler` passou a devolver 400 (não 500) para JSON quebrado ou tipo errado em qualquer rota (em Development; em produção o framework já responde 400 sem corpo). O security-reviewer não achou vazamento; falta só um teste que fixe o corpo (backlog).
- **Decisão: contraste de tokens globais (PR separado?).** Continuam como estavam: `--input` (borda de controles 1,41:1 claro / 1,55:1 escuro), botão primário no escuro (3,59:1; hover 2,11:1) e `--destructive`/`--danger` no escuro (3,93:1 e 4,25:1). A tela de Fornecedores também sofre. Recomendo um PR só disso antes de publicar no Render.
- **Ainda sem resposta (anteriores):** checar `is_active` a cada requisição; `--reativar` no `ResetMasterPassword`; limite de reenvio e histórico em Notificar cliente; confirmar o corte das categorias da Administração.

## O que foi entregue
- **Backend** (script 010): `GET /fornecedores?busca=&ativo=&categoria=` (lista simples ordenada por nome; busca literal em nome, contato e CNPJ/CPF), `GET /fornecedores/{id}`, `POST` (201; 409 se o CNPJ/CPF já existe, comparando só dígitos), `PUT /fornecedores/{id}` (substituição completa, `ativo` obrigatório; 404 antes do corpo; é também a única forma de ativar/desativar), `DELETE` (204; exclusão definitiva auditada). Todos `AdminOrMaster`, com auditoria só com o id, e token de usuário inexistente = 401 antes de gravar. O `POST` que já existia não tinha validação, auditoria nem checagem de ator: agora tem. Contrato em `backend/docs/API.md`.
- **Tela** `/admin/fornecedores` (Admin e Master; primeiro item do bloco da empresa, antes de Gestão de usuários e Administração): cartão "Fornecedores ativos", busca com debounce de 300 ms, filtros de situação e categoria, tabela com larguras fixas e truncamento com `title`, diálogo de criar/editar (RHF + Zod espelhando o backend; 400 por campo; 409 no campo CNPJ/CPF), confirmação antes de remover (avisa que é definitivo e sugere "Inativo"), estados de carregando, vazio, vazio por filtro e erro.
- **Utils compartilhadas:** a regra de CNPJ/CPF e de caracteres de controle saiu de `modules/administracao` para `src/utils/documento.ts` (e, no backend, para `DocumentoRegras`), sem mudar comportamento; novo hook `useValorComAtraso`.
- Capturas em `docs/relatorios/capturas/fornecedores/` (claro e escuro, 1440 e 1280, e todos os estados); não versionadas.
- Testes: suíte unitária 1742 verdes (102 arquivos); e2e 3 de 3 desta unidade; cerca de 100 testes HTTP do backend escritos e **não rodados aqui**.

## Como foi o loop
| Rodada | Quem achou | Falha (tipo) | Como foi corrigida |
|---|---|---|---|
| 0 | tester | nenhuma (GREEN) | - |
| 0 | design-reviewer | nenhuma (GREEN; tokens globais mantidos por decisão) | - |
| 0 | security-reviewer | 4 achados baixos, nenhum bloqueante | no backlog do PLAN-09 |

## Decisões que os agentes tomaram sozinhos
- Ativar/desativar só pelo campo "Situação" do formulário (sem ação de linha nem `PATCH`), para o `PUT` sair sempre com o registro completo; se outro usuário editar no meio tempo, o `PUT` sobrescreve.
- Duplicidade de CNPJ/CPF checada na aplicação, sem índice único (para o script não quebrar com repetidos já existentes); há uma corrida possível entre duas requisições simultâneas, documentada.
- Lista simples, sem paginação (dezenas de fornecedores).
- Filtro de categoria é um select com as categorias já usadas; as opções e o cartão de ativos vêm da lista sem filtros, numa só requisição. No formulário, categoria é texto livre com sugestões.
- "Situação" padrão é "Todos", que omite `ativo` (nunca se envia `?ativo=` vazio).
- Remoção é definitiva; hoje nenhuma tabela referencia `fornecedores`. Quando a 1.1 criar pedidos/NFs com chave para fornecedor, remover com vínculo deve virar 409 "desative em vez de remover".
- Um teste antigo de Gestão de usuários teve a expectativa de menu atualizada (spec mudou: Fornecedores entrou no bloco da empresa).

## Sinais para o harness
- O hook de commit exigiu o PLAN-09 no segundo commit da tela também; o builder acrescentou um bullet de decisão para o diff ser real. Vale o hook aceitar commit que só toca testes e mocks (já aceita) e tratar commits de continuação da mesma branch sem exigir novo diff.
- O security-reviewer notou que os testes do escape da busca passam com o fake mesmo sem escape: teste de repositório com fake não prova SQL. Vale uma regra no `postgres-dapper.md`: SQL com `LIKE`/`ILIKE` e `ESCAPE` precisa de teste de integração ou de teste direto da função de escape.
- A suíte do front leva cerca de 250 s: rodar em segundo plano.
