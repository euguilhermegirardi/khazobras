---
data: 2026-12-18
tela: Próximas ações (Admin e Master)
branch: feat/proximas-acoes
resultado: entregue
pr: -
duracao_min: -
rodadas_correcao: 0
falhas_tester: 0
falhas_design: 0
achados_seguranca: 2
contestacoes: 0
motivo_parada: -
suite: verde
e2e: passou
---

# Relatório da manhã — Próximas ações (2026-12-18)

Ciclo feito de dia, na sessão principal. Tester, design-reviewer e security-reviewer fecharam GREEN na primeira rodada, sem correção do builder. Houve um tropeço de processo: a branch nasceu da `main` sem o `pull`, ficou sem o Dashboard admin e precisou de merge com a `main` (ver "Sinais para o harness").

## Em uma linha
PR pronto para revisar, **com script SQL novo (011) que você precisa aplicar no Mac** e **backend nunca compilado**: rode `dotnet build` e `dotnet test` antes de mesclar.

## Precisa de você
- **Aplicar o script 011 no Mac, antes de usar a tela:** `psql -d khazobras_db -f database/schema/011_proximas_acoes.sql` (cria `proximas_acoes`; idempotente, sem seed, não mexe em dados existentes).
- **Rodar no Mac** `dotnet build backend/KhazObras.slnx` e `dotnet test backend/tests/KhazObras.Security.Tests`. O ambiente não tem `dotnet`; a revisão de segurança foi estática. O SQL real (`ILIKE ... ESCAPE`, `AND obra_id` no UPDATE e DELETE, `LIMIT 500`) não é coberto por teste automático. Teste manual sugerido: abrir `/admin/obras/<obra>/proximas-acoes` como Admin e Master, criar uma ação com prazo ontem (deve sair "Atrasada"), trocar o status na linha, buscar com `%` e `_`, excluir.
- **Decisão de produto (cor do badge):** "Pendente" ficou **cinza**, e o mapa geral do design usa âmbar para Pendente. Foi uma escolha minha para separar de "aguardando". Manter cinza ou voltar ao âmbar?
- **Escopo que eu defini (o SPEC só cita o nome da tela):** campos ação (até 300), responsável em texto livre (até 120), prazo opcional e status (pendente, em andamento, concluída). Sem vínculo do responsável com usuário ou prestador, sem histórico de mudanças e sem aviso ao cliente. Diga se o engenheiro quer algo mais.
- **Numeração dos scripts:** o índice de `log_auditoria` proposto no backlog do Histórico/Log passa a ser o script 012.
- **Antes de publicar:** `npm audit` (4 vulnerabilidades no `npm ci`); scripts 009 e 010 aplicados no Mac.
- **Ainda sem resposta (anteriores):** fórmulas de SPI/CPI/margem com o engenheiro; PR só dos tokens globais de contraste (recomendado antes do Render); `is_active` a cada requisição; `--reativar` no `ResetMasterPassword`; limite de reenvio em Notificar cliente; cortes de Administração e Fornecedores; auditar login sem gravar e-mail.

## O que foi entregue
- **Script `011_proximas_acoes.sql`:** tabela `proximas_acoes` com FK para `obras` (cascade), `status` texto com CHECK (`pendente`, `em_andamento`, `concluida`) e índice por `(obra_id, status, prazo)`.
- **Backend** (todas aninhadas em `/obras/{obraId}/proximas-acoes`, `AdminOrMaster`; sem token 401, Client 403, obra inexistente 404, ação de outra obra 404; **sem rota de cliente**):
  - `GET ?busca=&status=` (array simples, teto 500; concluídas por último, depois prazo crescente com os sem prazo no fim; busca literal com `ILIKE ... ESCAPE`).
  - `GET /{id}`, `POST` (201), `PUT /{id}` (substituição completa) e `DELETE /{id}` (204, definitivo).
  - `atrasada` calculada no serviço (prazo anterior a hoje em São Paulo e status diferente de concluída). Prazo igual a hoje não está atrasado; sem prazo nunca atrasa.
  - Auditoria `proxima_acao_criada/atualizada/removida`, só com o id; os códigos entraram no dicionário do Histórico/Log.
  - Testes HTTP em `Http/ProximasAcoesTests.cs`, fake em `Fakes/`, rotas na lista de `WriteEndpointsAuthorizationTests`; API.md, CURL-EXAMPLES e coleção Postman atualizados.
- **Tela** `modules/proximas-acoes`, rota `/admin/obras/:obraId/proximas-acoes`, item "Próximas ações" no bloco da obra logo após "Dashboard": 4 KPIs (total, em aberto, atrasadas, concluídas), tabela com linha de 57 px, badge por status ("Atrasada" em vermelho com prioridade), troca de status direto na linha, busca com atraso de 300 ms, filtro de status, diálogos de criar, editar e excluir (RHF + Zod espelhando o backend) e estados de carregando, erro, vazio, vazio por filtro e aviso de teto de 500. Client é barrado em `/sem-permissao` sem chamar a API.
- Capturas em `docs/relatorios/capturas/proximas-acoes/` (claro e escuro 1440, claro 1280); não versionadas.
- Testes: suíte unitária **2439 verdes**; e2e **129 de 129**; testes HTTP do backend (`ProximasAcoesTests`) escritos e **não rodados aqui**.

## Como foi o loop
| Rodada | Quem achou | Falha (tipo) | Como foi corrigida |
|---|---|---|---|
| 0 | tester | nenhuma (GREEN) | - |
| 0 | design-reviewer | nenhuma (GREEN); badge Pendente cinza legível nos dois temas | - |
| 0 | security-reviewer | 2 baixos (ver backlog) | no backlog do PLAN-09 |
| merge | tester (árvore mesclada com a `main`) | nenhuma de feature (GREEN); 1 expectativa de e2e: o e2e de Próximas ações não mockava `GET /obras/a1/dashboard-admin`, a nova página inicial da obra | handler acrescentado no próprio e2e (a asserção `semMock == []` continua) |

Números finais, na árvore mesclada com a `main`: suíte unitária **2439 verdes** (147 arquivos) e e2e **129 de 129**. Antes do merge: 2359 e 125.

O tester, no primeiro passe, corrigiu e2e antigos que quebravam por causa da feature (contagem do bloco da obra de 11 para 12 itens em estoque e prestadores) e um e2e de Fornecedores que já estava desatualizado pela entrada do Pipeline no menu.

## Decisões que os agentes tomaram sozinhos
- `PUT` é substituição completa: `status` obrigatório, e `responsavel` ou `prazo` ausentes limpam o campo; `POST` aceita `status` ausente (padrão pendente).
- Transição de status livre em qualquer direção (sem 409); prazo no passado é aceito; caractere de controle dá 400, também na busca.
- Sem `RelogioSaoPaulo` no repositório, o serviço usa o `TimeProvider` com offset fixo UTC-3, como o `DashboardClienteService`. O script usa `uuid_generate_v4()`, como os scripts 001 a 010.
- `modules/historico/constants.ts` e seu teste ganharam os códigos novos de auditoria (senão a varredura "dicionário vs backend" falharia).
- Testes de menu de Estoque, Prestadores, Notificar cliente e Gestão de usuários tiveram só a expectativa ajustada (11 para 12 itens no bloco da obra).

## Sinais para o harness
- **`git pull` antes de criar a branch.** Troquei para a `main` sem atualizar e a branch nasceu sem o PR anterior; o erro só apareceu quando fui editar o plano e não achei o backlog do Dashboard admin. Custo: merge com 3 conflitos pequenos e uma rodada extra de tester. Vale o `delivery-cycle` do Trellis mandar `git pull --ff-only` da base antes de `checkout -b`, e conferir o hash da base com `git ls-remote`.
- Duas unidades seguidas mexendo em `ADMIN_NAV`, `AppRoutes.tsx` e no Registro do plano geram conflito previsível: o merge do Registro é sempre "manter as duas linhas" e o `living-doc-log.mjs --write` refaz a linha da branch.
- Reviewers somente leitura (segurança, design) rodam em paralelo com o tester; o builder só entra depois que o tester termina (escritores serializados).
- O design-reviewer não captura diálogos nem estados de erro com o script atual; um script de estados por tela continua pendente.
