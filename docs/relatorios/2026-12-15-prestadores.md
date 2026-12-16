---
data: 2026-12-15
tela: Prestadores (Admin/Master, por obra)
branch: feat/prestadores
resultado: entregue
pr: -
duracao_min: -
rodadas_correcao: 0
falhas_tester: 0
falhas_design: 0
achados_seguranca: 1
contestacoes: 0
motivo_parada: -
suite: verde
e2e: passou
---

# Relatório da manhã — Prestadores (2026-12-15)

Ciclo feito de dia, na sessão principal (não foi noturno).

## Em uma linha
PR pronto para revisar, **sem script SQL novo, mas com o backend nunca compilado**: rode `dotnet build` e `dotnet test` no Mac antes de mesclar.

## Precisa de você
- **Rodar no Mac** `dotnet build backend/KhazObras.slnx` e `dotnet test backend/tests/KhazObras.Security.Tests`. O ambiente do ciclo não tem `dotnet`; o security-reviewer leu o backend como compilador, sem achar erro provável. O SQL real (`obra_id` no WHERE de toda consulta por id, busca com `ILIKE ... ESCAPE`, `RETURNING`) não tem teste contra Postgres: vale um teste manual (criar, buscar por `%` e por `_`, editar, remover; tentar abrir um prestador pela rota de outra obra e ver o 404).
- **Mudança de contrato (sem consumidor):** `POST /prestadores` e `GET /prestadores/{id}` foram removidas; todas as rotas agora são aninhadas na obra. O front e os testes não as usavam; `API.md`, `CURL-EXAMPLES.md` e a coleção Postman foram atualizados.
- **Lacuna preexistente corrigida (regra 4):** as três rotas antigas de Prestadores não chamavam `EnsureAccessAsync`, não filtravam `obra_id` no SQL e não tinham validação nem auditoria.
- **Atenção, próxima unidade:** o security-reviewer encontrou a mesma lacuna no **Estoque** (medium, preexistente, fora deste diff): `POST /estoque/itens`, `GET /obras/{obraId}/estoque/itens` e `POST /estoque/itens/{itemId}/movimentacoes`. Hoje sem impacto (Admin e Master acessam toda obra), mas bloqueia o ciclo do Estoque; é o primeiro passo da unidade 16.
- **Decisão: contraste de tokens globais (PR separado?).** Continuam como estavam: `--input` (borda de controles 1,41:1 claro / 1,55:1 escuro), botão primário no escuro (3,59:1; hover 2,11:1), `--destructive`/`--danger` no escuro (3,93:1 e 4,25:1) e anel de foco da sidebar e do botão primário (≈2,1 a 2,3:1). Recomendo um PR só disso antes de publicar no Render.
- **Ainda sem resposta (anteriores):** checar `is_active` a cada requisição; `--reativar` no `ResetMasterPassword`; limite de reenvio e histórico em Notificar cliente; confirmar o corte das categorias da Administração e o de pedidos/NFs em Fornecedores. Scripts 009 e 010 precisam estar aplicados no Mac.

## O que foi entregue
- **Backend** (sem script novo; colunas do 006): `GET /obras/{obraId}/prestadores?busca=` (array simples por nome; busca literal em nome e função), `GET /obras/{obraId}/prestadores/{id}`, `POST` (201 + Location), `PUT` (substituição completa; 404 antes do corpo), `DELETE` (204; exclusão definitiva, nenhuma tabela referencia `prestadores`). Todas `AdminOrMaster` (Client 403, sem token 401), com a ordem obra 404 → `EnsureAccessAsync` (403) → SQL com `AND obra_id = @ObraId` → corpo 400; id de prestador de outra obra = 404. Auditoria `prestador_criado/atualizado/removido` só com o id; token de usuário inexistente = 401 antes de gravar. `valorContrato` não aparece em nenhuma rota de cliente.
- **Tela** `/admin/obras/:obraId/prestadores` (Admin e Master; 10º e último item do bloco da obra): cartão "Total contratado" (soma de `valorContrato` da lista inteira da obra, nulos fora, valor que não muda ao buscar, "N prestadores"), busca com debounce de 300 ms, tabela (prestador, função, valor à direita; larguras fixas com truncamento e `title`), diálogo de criar e editar (RHF + Zod espelhando o backend; 400 por campo), confirmação de remover (exclusão definitiva) e estados de carregando, vazio, vazio por busca, erro e obra inexistente/sem acesso (Alert com link "Voltar às obras").
- Capturas em `docs/relatorios/capturas/prestadores/` (claro e escuro, 1440 e 1280, e todos os estados); não versionadas.
- Testes: suíte unitária 1827 verdes (109 arquivos); e2e 3 de 3 desta unidade; testes HTTP do backend escritos e **não rodados aqui**.

## Como foi o loop
| Rodada | Quem achou | Falha (tipo) | Como foi corrigida |
|---|---|---|---|
| 0 | tester | nenhuma (GREEN) | - |
| 0 | design-reviewer | nenhuma (GREEN; tokens globais mantidos por decisão) | - |
| 0 | security-reviewer | 1 low (front sem `encodeURIComponent`) + 1 medium preexistente do Estoque, fora do diff | no backlog do PLAN-09 |

## Decisões que os agentes tomaram sozinhos
- Sem referência visual de Prestadores: a tela segue o padrão de Fornecedores e Administração. A tela entrega nome, função, valor do contrato e total contratado; contato, status e pagamentos por prestador ficam para a 1.1 (exigem schema novo).
- `obraId` no corpo deixou de existir (se vier, é ignorado e vale o da rota).
- O total contratado é somado no front, em centavos (0,1 + 0,2 = 0,30), porque a lista não é paginada.
- O campo de valor não aceita separador de milhar (`parseDecimal`); a dica diz "Ex.: 15000,50".
- Nenhum Admin recebe 403 por obra hoje (o `ObraAccessService` libera toda obra existente); o teste `Admin_e_master_passam_em_toda_obra_existente` documenta isso como caso positivo.
- Dois testes de menu (Notificar cliente 9º de 10; lista de Gestão de usuários) tiveram a expectativa atualizada (spec mudou).

## Sinais para o harness
- O security-reviewer separou muito bem "preexistente de outro módulo" de "introduzido": vale o contrato do delivery-cycle dizer explicitamente que um medium preexistente fora do diff não bloqueia o ciclo, mas entra como primeiro passo do ciclo do módulo dono.
- O hook de commit exigiu o PLAN-09 em cada commit que mexe em módulo ou rota; o builder acrescentou uma edição pequena no segundo commit.
- A suíte do front passou de 370 s: rodar em segundo plano.
