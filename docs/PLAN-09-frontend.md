# PLAN-09 — Frontend React (plano vivo)

> Documento de passagem entre sessões (VS Code, chat, subagentes). **Toda tela concluída atualiza
> este arquivo** (tabela + registro). Referências: `SPEC.md` §5/§6, `frontend/CLAUDE.md`.

## Como atualizar (obrigatório ao fechar uma tela)

> O hook `.githooks/pre-commit` bloqueia o commit de tela/rota/endpoint/script de banco sem este arquivo
> staged. Ativar: `bash scripts/instalar-hooks.sh`. O agente atualiza; você só revisa o diff.

1. Mudar o status da tela na tabela abaixo (⬜ → 🟨 em andamento → ✅ feita).
2. Acrescentar uma linha no **Registro**: `node scripts/living-doc-log.mjs --write` gera a linha
   a partir do git; complete com "Pendente: ..." se houver. É **uma linha por branch**: rodar de novo
   substitui a anterior e preserva o "Pendente:". Antes do merge, rode de novo com tudo commitado
   (commit `docs: registro`).
3. Se descobriu lacuna de backend, acrescentar na tabela de lacunas.
4. Se tomou decisão técnica, acrescentar em **Decisões**.
5. Hook bloqueou? O agente resolve sozinho (itens 1–4 + `git add` + commit), sem esperar o usuário.

## Pendências antes da próxima tela

- [x] Biblioteca de componentes decidida: **shadcn/ui** (ver Decisões).
- [x] Navbar do cliente: moldura sidebar + topbar em `src/layouts/shell/` (itens em `src/layouts/navigation.ts`).

## Roadmap da versão 1.0.0

**Definição de pronto:** visão cliente (SPEC §5) e visão admin/master (SPEC §6) completas, publicadas no Render, com o
roteiro de aceite do fluxo central passando. Sem versão beta: a primeira entrega ao engenheiro é a `1.0.0`; correções
saem como `1.0.x`. Versionamento SemVer (`MAJOR.MINOR.PATCH`): PATCH = correção, MINOR = tela ou recurso novo
compatível, MAJOR = quebra de contrato da API. Uma tela por noite (`docs/NOITE.md`); a lacuna de backend entra antes
da tela, na mesma branch (`gap-filler`). Marque `[x]` aqui ao fechar cada item.

### Decisões que travam o escopo

- [ ] PDF consolidado (Fase 10) entra no 1.0.0? O SPEC §10 não o exclui. **Backend e tela prontos em `feat/pdf-consolidado` (item 23 do Bloco D); falta a confirmação do dono.**
- [ ] Nome neutro (SaaS) antes de dados reais? Renomear é mecânico agora e caro depois (PLAN-00, "Decisão em aberto").
- [ ] Provedor de e-mail (para "Notificar cliente"); o SPEC deixa WhatsApp para depois do V1.0.
- [ ] Fórmulas de SPI/CPI e de margem (Rentabilidade, KPIs, Curva S): confirmar com o engenheiro. **Enquanto isso, o dashboard admin usa fórmulas provisórias, isoladas em `IndicadoresObraCalculo` (trocar num lugar só); texto exato em `backend/docs/API.md` > Módulo Dashboard Admin.**
- [ ] Dados reais ou fictícios na primeira entrega (define o peso de backup e segurança).

### Visão cliente (SPEC §5)

- [x] 9 telas do navbar (Hub a Projetos, ver tabela abaixo).
- [x] Ícone de notificações no topbar (`modules/notificacoes`, usa `GET /notificacoes/minhas` e `POST /notificacoes/{id}/marcar-lida`). Ciclo completo em `feat/notificacoes-cliente` (tester e design verdes; security-reviewer sem achado na unidade; achado médio preexistente em `POST /notificacoes` vai para "Notificar cliente"). Relatório: `docs/relatorios/2026-12-14-notificacoes-cliente.md`.
- [ ] Contratos e Dashboard do cliente: fechar "testes da tela, design e segurança" que constam como pendentes na tabela.

### Visão admin/master (SPEC §6), na ordem sugerida

Bloco A: acesso e contas
- [x] 20. Gestão de usuários (somente master). **Ciclo completo em `feat/usuarios-admin` (`modules/usuarios-admin`, rota `/admin/usuarios`, item "Gestão de usuários" no bloco da empresa só para Master); tester e design verdes, security-reviewer sem achado médio ou acima (6 baixos no backlog).** Relatório: `docs/relatorios/2026-12-14-usuarios-admin.md`. Backend em `feat/usuarios-admin` (sem SQL novo; **não compilado na nuvem: rodar `dotnet build` + `dotnet test` no Mac antes de mesclar**). A tela consome (todas Master, contrato em `backend/docs/API.md` > Módulo Usuários): `GET /users` (lista), `POST /users` (201; 409 e-mail repetido; 400 senha fraca), `GET /users/{id}` (usuário + `obras: [{id, nome}]`; 404), `PATCH /users/{id}/ativo` com `{ isActive }` (204; 404; 400 sem o campo; **409** ao desativar a si mesmo ou o último Master ativo), `POST /users/{userId}/obras/{obraId}` (204 idempotente; 404 usuário/obra) e `DELETE /users/{userId}/obras/{obraId}` (204; 404 sem vínculo). Obras para o seletor de vínculo: `GET /obras`. Usuário inativo não faz login (401).
- [x] 21. Administração (dados da empresa, equipe, troca de senha). **Entregue em `feat/administracao` (`modules/administracao`, rota `/admin/administracao`, item "Administração" em `ADMIN_NAV.empresa` logo depois de "Gestão de usuários", Admin e Master); tester, design e segurança verdes (relatório `docs/relatorios/2026-12-15-administracao.md`). Decisões em "Decisões" (Administração, front). Backend pronto. Antes de usar a tela: aplicar o script 009 no Mac (`psql -d khazobras_db -f database/schema/009_empresa_equipe.sql`). Backend não compilado na nuvem: rodar `dotnet build backend/KhazObras.slnx` + `dotnet test backend/tests/KhazObras.Security.Tests` no Mac antes de mesclar.** Desbloqueado (contrato em `backend/docs/API.md` > Módulo Administração e Módulo Usuários item 8): `GET /empresa` (200 sempre; vazia = `nome: ""`, `updatedAt: null`) e `PUT /empresa` (upsert da linha única; só `nome` obrigatório; 400 por campo), `GET /equipe`, `POST /equipe` (201), `PUT /equipe/{id}` (200; 404; `status` obrigatório), `DELETE /equipe/{id}` (204; 404), todos AdminOrMaster (Client 403); `POST /users/me/senha` com `{ senhaAtual, novaSenha }` (qualquer autenticado; 204; **senha atual errada = 400 `{ message: "Senha atual incorreta." }`, nunca 401**; nova fraca/igual à atual = 400 com `errors.NovaSenha`; o JWT não é revogado). `valorDiaria` é custo interno: só Admin/Master. **Corte (a confirmar): CRUD de categorias fica fora da 1.0.0** (tabela `categorias` sem uso; o financeiro usa o enum `item_tipo`).
- [x] 14. Notificar cliente (checkbox de módulos atualizados). **Ciclo completo em `feat/notificar-cliente` (`modules/notificar-cliente`, rota `/admin/obras/:obraId/notificar-cliente`); tester e design verdes, security-reviewer sem achado médio ou acima (5 baixos no backlog). Relatório: `docs/relatorios/2026-12-14-notificar-cliente.md`. Backend não compilado na nuvem: rodar `dotnet build` + `dotnet test` no Mac antes de mesclar.** **Backend (desbloqueada):** `GET /obras/{obraId}/notificacoes/destinatarios` e `POST /obras/{obraId}/notificacoes` (ver Decisões, "Notificar cliente"). Só notificação no app; e-mail/WhatsApp pendentes de decisão do provedor. Lacuna da regra 4 em `POST /notificacoes`: **fechada** nesta branch (obra 404 → acesso 403 → corpo 400 → destinatário cliente ativo da obra 400 → INSERT; testes em `Security.Tests/Http/NotificacaoAdminTests.cs`, incluindo `marcar-lida`).

Bloco B: operação interna (backend com POST e GET; faltam PUT, PATCH e DELETE)
- [x] 15. Fornecedores. **Entregue em `feat/fornecedores` (tester, design e segurança verdes; relatório `docs/relatorios/2026-12-15-fornecedores.md`).** **Antes de usar a tela: aplicar o script 010 no Mac (`psql -d khazobras_db -f database/schema/010_fornecedores_categoria_ativo.sql`; acrescenta `categoria` e `ativo` e um índice de apoio, idempotente, não quebra com dados existentes).** **Backend pronto em `feat/fornecedores` (gap-filler), não compilado nem rodado na nuvem: rodar `dotnet build backend/KhazObras.slnx` + `dotnet test backend/tests/KhazObras.Security.Tests` no Mac antes de mesclar. Tela construída em `feat/fornecedores` (`modules/fornecedores`, rota `/admin/fornecedores`, item "Fornecedores" em `ADMIN_NAV.empresa` antes de "Gestão de usuários"; decisões em "Decisões", Fornecedores, front). ** Desbloqueado (contrato em `backend/docs/API.md` > Módulo Fornecedores; todos AdminOrMaster, Client 403, sem token 401): `GET /fornecedores?busca=&ativo=&categoria=` (lista simples ordenada por nome, sem paginação; busca literal em nome/contato/CNPJ-CPF; DTO com `categoria`, `ativo`, `updatedAt`), `GET /fornecedores/{id}` (404), `POST /fornecedores` (201 + Location; `ativo` padrão `true`; **409** se o CNPJ/CPF já existe, comparando só dígitos), `PUT /fornecedores/{id}` (substituição completa, `ativo` obrigatório; 404 antes do corpo; 409 de documento de outro registro; **é também a única forma de ativar/desativar**, a tela manda todos os campos), `DELETE /fornecedores/{id}` (204; 404; exclusão definitiva auditada, sem FK hoje). Auditoria `fornecedor_criado/atualizado/ativado/desativado/removido` (só o id). **Corte da 1.0.0 (decisão): pedidos, NFs, "último pedido", "total pago", cards de pedidos/NFs e a aba Prestadores ficam fora do Fornecedores 1.0.0 (sem modelo de dados; backlog 1.1).** A referência `docs/design/capturas/fornecedores.png` mostra esses itens: a tela entrega só o cadastro (nome, CNPJ/CPF, contato, categoria, ativo/inativo, busca e filtros). Backlog do módulo: duplicidade de CNPJ/CPF é checada na aplicação (corrida entre duas requisições simultâneas possível, sem índice único); quando a 1.1 criar pedidos/NFs com FK, remover com vínculo deve virar 409; teste de integração com Postgres real cobriria o SQL (busca com `ILIKE ... ESCAPE`, índice por dígitos). Também nesta branch: `GlobalExceptionHandler` passou a devolver 400 (não 500) para `BadHttpRequestException` (JSON quebrado/tipo errado em qualquer rota, em Development), e a regra de CNPJ/CPF da Empresa foi extraída para `DocumentoRegras` (reuso, comportamento igual).
- [x] 17. Prestadores. **Entregue em `feat/prestadores` (tester, design e segurança verdes; relatório `docs/relatorios/2026-12-15-prestadores.md`).** **Backend pronto em `feat/prestadores` (gap-filler), não compilado nem rodado na nuvem (sem `dotnet`): rodar `dotnet build backend/KhazObras.slnx` + `dotnet test backend/tests/KhazObras.Security.Tests` no Mac antes de mesclar. NÃO precisa de script SQL (usa as colunas do 006). Tela construída em `feat/prestadores` (`modules/prestadores`, rota `/admin/obras/:obraId/prestadores`, item "Prestadores" no fim do bloco da obra de `ADMIN_NAV`; decisões em "Decisões", Prestadores, front).** Desbloqueado (contrato em `backend/docs/API.md` > Módulo Prestadores; todas as rotas aninhadas na obra, AdminOrMaster, Client 403, sem token 401, obra inexistente 404): `GET /obras/{obraId}/prestadores?busca=` (array simples por nome; busca literal em nome/função), `GET /obras/{obraId}/prestadores/{id}`, `POST /obras/{obraId}/prestadores` (201 + Location), `PUT /obras/{obraId}/prestadores/{id}` (substituição completa; 404 antes do corpo), `DELETE /obras/{obraId}/prestadores/{id}` (204). DTO `{ id, obraId, nome, funcao, valorContrato, createdAt, updatedAt }`. Auditoria `prestador_criado/atualizado/removido` (só o id). **Mudança de contrato (sem consumidor): `POST /prestadores` e `GET /prestadores/{id}` foram removidas.** **Achado preexistente corrigido (regra 4):** as três rotas antigas não tinham `EnsureAccessAsync`, filtro `obra_id` no SQL, validação nem auditoria. **Corte da 1.0.0 (decisão):** a referência visual não existe (não há `prestadores.png` em `docs/design/capturas`) e o SPEC é omisso; a tela entrega nome, função, valor do contrato e **total contratado da obra** (soma de `valorContrato` calculada no front a partir da lista, que não é paginada). Contato, status e pagamentos por prestador ficam no backlog 1.1 (exigem schema novo).
- [x] 16. Estoque (itens e movimentações). **Backend e tela entregues em `feat/estoque` (tester, design e segurança GREEN). Backend não compilado nem rodado (sem `dotnet` na nuvem): rodar `dotnet build backend/KhazObras.slnx` + `dotnet test backend/tests/KhazObras.Security.Tests` no Mac antes de mesclar. NÃO precisa de script SQL (usa `estoque_itens` e `estoque_movimentacoes` do 006). Tela em `modules/estoque`, rota `/admin/obras/:obraId/estoque`, item "Estoque" no bloco da obra de `ADMIN_NAV`, antes de Prestadores; decisões em "Decisões", Estoque, front.** Desbloqueado (contrato em `backend/docs/API.md` > Módulo Estoque; todas as rotas aninhadas na obra, AdminOrMaster, Client 403, sem token 401, obra inexistente 404, item de outra obra 404): `GET /obras/{obraId}/estoque/itens?busca=` (array simples por nome; busca literal em nome/unidade), `GET /obras/{obraId}/estoque/itens/{itemId}`, `POST /obras/{obraId}/estoque/itens` (`{ nome, unidade }`, 201 + Location, saldo nasce 0), `PUT .../{itemId}` (nome e unidade, nunca o saldo; 404 antes do corpo), `DELETE .../{itemId}` (204; **409 se o item tem movimentações**), `GET .../{itemId}/movimentacoes` (array das 500 mais recentes, data desc), `POST .../{itemId}/movimentacoes` (`{ tipo: entrada|saida, quantidade, data }` → 201 `{ movimentacao, quantidadeAtual }`; **409 se a saída passa do saldo**). DTO do item `{ id, obraId, nome, unidade, quantidadeAtual, createdAt, updatedAt }`; da movimentação `{ id, itemId, tipo (Entrada|Saida), quantidade, data, createdAt }`. Auditoria `estoque_item_criado/atualizado/removido` e `estoque_movimentacao_registrada`. **Mudança de contrato (sem consumidor): `POST /estoque/itens` e `POST /estoque/itens/{id}/movimentacoes` foram removidas.** **Achado preexistente corrigido (regra 4):** as três rotas antigas não tinham `EnsureAccessAsync`, filtro `obra_id` no SQL, validação nem auditoria, e a movimentação e o saldo eram gravados em conexões separadas (sem transação) com o saldo livre para ficar negativo. **Cortes da 1.0.0 (decisão):** sem edição/estorno de movimentação (erro se corrige com a movimentação oposta), sem estoque mínimo/alertas, sem custo unitário nem vínculo com fornecedor, sem transferência entre obras (backlog 1.1).
- [x] 18. Pipeline (CRM de oportunidades). **Backend e tela entregues em `feat/pipeline` (tester, design e segurança GREEN; design em 2 rodadas). Backend não compilado nem rodado na nuvem (sem `dotnet`): rodar `dotnet build backend/KhazObras.slnx` + `dotnet test backend/tests/KhazObras.Security.Tests` no Mac antes de mesclar. NÃO precisa de script SQL (usa a tabela `pipeline` do 006). Tela em `modules/pipeline`, rota `/admin/pipeline`, item "Pipeline" em `ADMIN_NAV.empresa`, entre Fornecedores e Gestão de usuários; decisões em "Decisões", Pipeline, front.** Desbloqueado (contrato em `backend/docs/API.md` > Módulo Pipeline; todas AdminOrMaster, Client 403, sem token 401, módulo global sem obra): `GET /pipeline?busca=&etapa=` (array simples, mais recentes primeiro; busca literal no nome; `etapa` inválida = 400), `GET /pipeline/{id}` (404), `POST /pipeline` (201 + Location), `PUT /pipeline/{id}` (substituição completa; 404 antes do corpo; **é também a forma de mover entre etapas**), `DELETE /pipeline/{id}` (204; definitivo). DTO `{ id, nomeClientePotencial, valorEstimado, probabilidade, etapaFunil, createdAt, updatedAt }`; etapas `lead|contato|proposta|negociacao|ganho|perdido` no request (minúsculas) e `Lead|Contato|Proposta|Negociacao|Ganho|Perdido` na resposta; linha antiga com etapa fora da lista sai como foi guardada (a tela não tem coluna "Outras": o texto cru aparece na linha). Auditoria `pipeline_criado/atualizado/removido` (só o id). **Mudança de contrato (sem consumidor):** o corpo do POST antigo era `nomeClientePotencial/valorEstimado/probabilidade/etapaFunil` sem validação; os nomes dos campos foram mantidos, só a resposta ganhou `updatedAt` e a etapa passou a PascalCase. Decisões em "Decisões" (Pipeline, backend).
- [x] 22. Histórico/Log (listagem geral de auditoria, SPEC §6 item 22). **Backend e tela entregues em `feat/historico-log` (tester, design e segurança GREEN; design em 3 rodadas). Backend NÃO compilado nem rodado: o ambiente não tem `dotnet`; rodar `dotnet build backend/KhazObras.slnx` + `dotnet test backend/tests/KhazObras.Security.Tests` no Mac antes de mesclar. NÃO precisa de script SQL (usa `log_auditoria` do 006). Tela em `modules/historico`, rota `/admin/historico`, item "Histórico" no fim de `ADMIN_NAV.empresa`, só Master; decisões em "Decisões", Histórico/Log, front.** Desbloqueado (contrato completo em `backend/docs/API.md` > Módulo Auditoria; **todas somente Master**: sem token 401, Admin e Cliente 403 antes de validar a query e sem consultar o banco): `GET /auditoria?pageIndex=&pageSize=&acao=&entidade=&userId=&de=&ate=&busca=` (envelope `{ totalItems, pageIndex, pageSize, items }`, `pageIndex` base zero, `pageSize` 1 a 100 com padrão 20; ordem `created_at DESC, id DESC`; filtros opcionais todos no SQL e combinados com E; **400** `{ errors: { campo: [...] } }`, paginação inválida em `errors.paginacao`), `GET /auditoria/opcoes` (`{ acoes: [], entidades: [] }` distintas e ordenadas, até 500 e 200) e `GET /auditoria/{entidade}/{entidadeId}` (mantida; `detalhes` segue **texto**). Item: `{ id, userId, usuarioNome, usuarioEmail, acao, entidade, entidadeId, detalhes, createdAt }`. **A tela precisa saber:** (1) item sem autor (`userId` nulo) = mostrar **"Sistema"**; (2) `userId` com `usuarioNome` nulo = **"Usuário removido"**; (3) `detalhes` na listagem é **objeto JSON** (ou `null`) e todo valor `"***"` = **oculto** (dado sensível mascarado), nunca tentar exibir; (4) `entidadeId` pode ser nulo; (5) `de`/`ate` são **datas em UTC** (inclusivas; `ate` ≥ `de`): o dia do engenheiro (fuso de São Paulo) não coincide com o dia UTC, então a tela deve avisar ("datas em UTC") ou converter o intervalo; `createdAt` vem em UTC (`...Z`); (6) o vocabulário de ações e entidades vem de `/auditoria/opcoes` (a tela traduz os códigos, ex.: `obra_criada` → "Obra criada", e mostra o código cru se desconhecido); (7) `busca` é literal (`%` e `_` valem como texto) em ação, entidade, nome e e-mail do autor. **Auditoria plugada nesta branch** (ator = id do token, só ids, depois da escrita): `obra_criada`, `etapa_criada`, `etapa_atualizada`, `lancamento_criado`, `relatorio_fotografico_criado`. Decisões e backlog em "Decisões" (Histórico/Log, backend).

Bloco C: analítico (lacuna de backend declarada em "Lacunas": KPIs internos, Curva S, rentabilidade, comparativo)
- [x] 2. Dashboard admin, com Comparativo entre obras. **Entregue em `feat/dashboard-admin` (tester, design e segurança GREEN; design em 3 rodadas; relatório `docs/relatorios/2026-12-18-dashboard-admin.md`): `modules/dashboard-admin`; dashboard da obra em `/admin/obras/:obraId` (substitui o placeholder `AdminObraDashboardPage`, removido) e comparativo em `/admin/comparativo` (Admin e Master; Client cai em `/sem-permissao`), item "Comparativo entre obras" no INÍCIO de `ADMIN_NAV.empresa` (parte do item 2 do SPEC, antes de Fornecedores). Decisões em "Decisões" (Dashboard admin, front).** **Backend pronto em `feat/dashboard-admin` (gap-filler), NÃO compilado nem rodado (sem `dotnet` no ambiente): rodar `dotnet build backend/KhazObras.slnx` + `dotnet test backend/tests/KhazObras.Security.Tests` no Mac antes de mesclar. SEM script SQL.** Desbloqueado: a tela do dashboard da obra (rota `/admin/obras/:obraId`) e a tela de comparativo. Contrato em `backend/docs/API.md` > Módulo Dashboard Admin (ambas AdminOrMaster; Client 403, sem token 401): `GET /obras/{obraId}/dashboard-admin` (200; 404 obra inexistente) e `GET /dashboard/comparativo?status=&busca=` (200 `{ items, truncado, limite, formulasProvisorias, rotuloFormulas, geradoEm }`; 400 `status`/`busca` inválidos; até 200 obras). **Fórmulas de SPI/CPI/margem PROVISÓRIAS** (resposta com `formulasProvisorias: true` + `rotuloFormulas`: a tela deve exibir o aviso); detalhes e decisões em "Decisões" (Dashboard admin, backend).
- [x] 4. Cronograma com Curva S (SPEC §6 item 4, **exclusiva do admin**; §5: o cliente NÃO vê Curva S). **Entregue em `feat/cronograma-curva-s` (tester, design e segurança GREEN; 1 rodada de correção de design; relatório `docs/relatorios/2026-12-20-cronograma-curva-s.md`). Backend NÃO compilado nem rodado (sem `dotnet` no ambiente): rodar `dotnet build backend/KhazObras.slnx` + `dotnet test backend/tests/KhazObras.Security.Tests` no Mac antes de mesclar. SEM script SQL. Tela em `/admin/obras/:obraId/cronograma` (ver Decisões "Curva S, front").** Contrato (completo em `backend/docs/API.md` > Módulo Curva S; AdminOrMaster: sem token 401, Client 403 sem corpo, obra inexistente 404): `GET /obras/{obraId}/curva-s` (sem parâmetros de query; 200 `{ obraId, hoje, avancoPlanejado, avancoReal, desvioPontos, etapasSemDatas, avisos[], formulasProvisorias, rotuloFormulas, truncado, pontos: [{ data (yyyy-MM-dd), planejado, real }] }`). Percentuais 0–100 com 1 casa; `real` é `null` depois de hoje (a linha do real para em hoje); `planejado` é `null` em todos os pontos se nenhuma etapa tem as duas datas previstas; `avancoPlanejado`, `avancoReal` e `desvioPontos` são os de HOJE e batem com `indicadores.avancoPlanejado/avancoReal` do dashboard admin (podem ser `null`: sem etapas, ou sem etapa com datas previstas no planejado; mostrar "n/d"); obra sem etapas ou sem datas = 200 com `pontos: []` (a tela mostra o vazio, não é 404); no máximo 120 pontos (`truncado: true` = fim cortado). **A tela deve exibir `rotuloFormulas` e os `avisos`: o realizado do passado é uma ESTIMATIVA (sem histórico de avanço).** Decisões em "Decisões" (Curva S, backend).
- [x] 10. Rentabilidade (margem real, nunca visível ao cliente; SPEC §6 item 10, **por obra**, no menu da obra; o cruzamento entre obras já existe no Comparativo). **Backend pronto em `feat/rentabilidade` (gap-filler). Tela ENTREGUE em `feat/rentabilidade` (ciclo completo 20/12: tester GREEN com suíte 2528 e e2e 140/140, design GREEN, segurança GREEN; ver "Backlog de segurança/design da Rentabilidade") (`modules/rentabilidade`, rota `/admin/obras/:obraId/rentabilidade`, item no bloco da obra entre Contratos e Relatório fotográfico). Decisões em "Decisões" (Rentabilidade, front). Backend NÃO compilado nem rodado (sem `dotnet` no ambiente): rodar `dotnet build backend/KhazObras.slnx` + `dotnet test backend/tests/KhazObras.Security.Tests` no Mac antes de mesclar. SEM script SQL.** Contrato (completo em `backend/docs/API.md` > Módulo Rentabilidade; AdminOrMaster: sem token 401, Client 403 sem corpo, obra inexistente 404): `GET /obras/{obraId}/rentabilidade` (sem parâmetros de query; 200 `{ obraId, hoje, receita: { valorContratado, valorMedido, valorFaturado, valorRecebido|null, saldoAMedir }, custo: { custoReal, custoPorCategoria: [{ categoria (MaoDeObra|Material|Equipamento), valor, percentualDoCusto|null, percentualDaReceita|null }] }, margem: { margemReais, margemPercentual|null, margemDeCaixaReais|null }, projecao: { avancoReal, custoEstimadoNoTermino|null, margemProjetadaReais|null, margemProjetadaPercentual|null }, serieMensal: [{ mes (yyyy-MM-01), receitaMedida, custoReal, margem, receitaMedidaAcumulada, custoRealAcumulado, margemAcumulada }], truncado, limiteMeses (120), avisos[], formulasProvisorias, rotuloFormulas }`). Dinheiro com 2 casas, percentuais 0–100 com 1 casa; `margemReais`, `saldoAMedir` e os valores da série podem ser negativos; os `null` significam "n/d" (nunca mostrar 0). **A tela deve exibir `rotuloFormulas` e os `avisos`** (projeção instável com avanço < 10%). Decisões em "Decisões" (Rentabilidade, backend).
- [x] 19. KPIs (SPI/CPI, prazo e custo; qualidade fora da 1.0.0). **Backend pronto em `feat/kpis` (gap-filler). Tela ENTREGUE em `feat/kpis` (ciclo completo 20/12: tester GREEN com suíte 2613 e e2e 145/145, design GREEN, segurança GREEN sem achados; ver "Backlog de segurança/design dos KPIs") (`modules/kpis`, rota `/admin/obras/:obraId/kpis`, item "KPIs" no bloco da obra entre Rentabilidade e Relatório fotográfico). Decisões em "Decisões" (KPIs, front). Backend NÃO compilado nem rodado (sem `dotnet` no ambiente): rodar `dotnet build backend/KhazObras.slnx` + `dotnet test backend/tests/KhazObras.Security.Tests` no Mac antes de mesclar. SEM script SQL.** Contrato (completo em `backend/docs/API.md` > Módulo KPIs; AdminOrMaster: sem token 401, Client 403 sem corpo, obra inexistente 404): `GET /obras/{obraId}/kpis` (sem parâmetros de query; 200 `{ obraId, hoje, prazo: { avancoPlanejado, avancoReal, spi|null, desvioPontos, inicioPrevisto|null, fimPrevisto|null, fimProjetado|null, desvioPrazoDias|null }, custo: { valorContratado, valorAgregado, custoReal, cpi|null, desvioCusto }, serieMensal: [{ mes (yyyy-MM-01; o ponto de hoje traz a data de hoje), avancoPlanejado|null, avancoReal|null, spi|null, custoRealAcumulado, valorAgregado|null, cpi|null }], truncado, limiteMeses (120), avisos[], formulasProvisorias, rotuloFormulas }`). Percentuais 0–100 com 1 casa; SPI/CPI com 2 casas; dinheiro com 2 casas; `desvioPrazoDias` positivo = atraso; `desvioCusto` positivo = custo acima do previsto para o avanço; `null` = "n/d" (nunca mostrar 0). Obra sem etapas = 200 com `serieMensal: []`. **A tela deve exibir `rotuloFormulas` e os `avisos`: a evolução do passado (avanço real, valor agregado, SPI e CPI mensais) é ESTIMADA; só o ponto de hoje é exato e bate com o dashboard admin.** **Indicadores de qualidade (NCFs, acidentes, checklists, fotos de RDO) NÃO têm backend: o sistema não tem modelo de dados para eles; ficam fora do 1.0.0 (a tela não deve mostrar card de qualidade).** Decisões em "Decisões" (KPIs, backend).
- [x] 3. Próximas ações (SPEC §6 item 3: "página própria; era section do dashboard no protótipo"; tabela Ação | Responsável | Prazo | Status). **Entregue em `feat/proximas-acoes` (tester, design e segurança GREEN, sem rodada de correção; relatório `docs/relatorios/2026-12-18-proximas-acoes.md`). Backend pronto (gap-filler). Tela: `modules/proximas-acoes`, rota `/admin/obras/:obraId/proximas-acoes`, item "Próximas ações" logo depois de "Dashboard" no bloco da obra de `ADMIN_NAV`; decisões em "Decisões", Próximas ações, front. Backend NÃO compilado nem rodado: o ambiente não tem `dotnet`; rodar `dotnet build backend/KhazObras.slnx` + `dotnet test backend/tests/KhazObras.Security.Tests` no Mac antes de mesclar.** **Aplicar o script 011 no Mac antes de usar a tela: `psql -d khazobras_db -f database/schema/011_proximas_acoes.sql`; backend não compilado.** Contrato (completo em `backend/docs/API.md` > Módulo Próximas ações; todas aninhadas na obra, AdminOrMaster: sem token 401, Client 403 sem corpo, obra inexistente 404, ação de outra obra 404; **sem rota de cliente**): `GET /obras/{obraId}/proximas-acoes?busca=&status=` (array simples, teto 500; ordem: concluídas por último, depois `prazo` crescente com os sem prazo no fim, depois criação; `busca` literal em descrição/responsável até 150; `status` em snake_case `pendente|em_andamento|concluida`, inválido = 400), `GET .../{id}` (200; 404), `POST` (201 + Location; só `descricao` obrigatória; `status` padrão `pendente`), `PUT .../{id}` (**substituição completa**: `status` obrigatório; `responsavel`/`prazo` ausentes limpam; 404 antes do corpo), `DELETE .../{id}` (204; definitivo). Request: `{ descricao (obrigatória, até 300), responsavel (até 120), prazo (yyyy-MM-dd, 2000 a 2100), status }`. DTO de resposta `{ id, obraId, descricao, responsavel, prazo, status (Pendente|EmAndamento|Concluida), atrasada, createdAt, updatedAt }`; `responsavel` e `prazo` podem ser `null`. **`atrasada` vem pronta da API** (prazo < hoje em São Paulo e status ≠ Concluida; a tela não recalcula). Qualquer status pode virar outro (sem 409). Auditoria `proxima_acao_criada/atualizada/removida` (só o id). Decisões em "Decisões" (Próximas ações, backend).

Bloco D
- [x] 6. RDO (diário de obra; SPEC §6 item 6, que só cita o nome: escopo decidido pelo dono e delegado, ver "Decisões", RDO, backend). **Backend PRONTO em `feat/rdo` (gap-filler); tela ENTREGUE em `feat/rdo` (builder 20/12; ciclo completo 21/12: tester GREEN com suíte 2860 e e2e 153/153, design GREEN após 1 correção, segurança GREEN com 2 baixos; ver "Backlog do front do RDO"): `modules/rdo`, rota `/admin/obras/:obraId/rdo`, item "RDO" (`ClipboardList`) no bloco da obra entre Gantt editável e Medições; decisões em "Decisões" (RDO, front). Aplicar o script 012 no Mac antes de usar: `psql -d khazobras_db -f database/schema/012_rdo.sql`. Backend NÃO compilado nem rodado (sem `dotnet` no ambiente): rodar `dotnet build backend/KhazObras.slnx` + `dotnet test backend/tests/KhazObras.Security.Tests` no Mac antes de mesclar.** Testes em `backend/tests/KhazObras.Security.Tests/Http/RdoTests.cs` (+ `Fakes/FakeRdoRepository.cs` e as listas de `WriteEndpointsAuthorizationTests`). Contrato (completo em `backend/docs/API.md` > Módulo RDO; todas aninhadas na obra, AdminOrMaster: sem token 401, Client 403 sem corpo, obra inexistente 404, RDO de outra obra 404; **o cliente não vê o RDO**): `GET /obras/{obraId}/rdo?pageIndex=&pageSize=&dataInicio=&dataFim=` (200 `{ totalItems, pageIndex, pageSize, items }`; `pageSize` 1–100 padrão 20; período inclusivo `yyyy-MM-dd`; ordem data DESC; 400 só depois do acesso; item resumo `{ id, data, climaManha, climaTarde, condicaoTrabalho, totalPessoas, servicosExecutados (truncado em 200 no total, termina em "…"), temOcorrencias }`), `GET .../{id}` (200 detalhe `{ id, obraId, data, climaManha, climaTarde, condicaoTrabalho, equipe: [{ funcao, quantidade }], totalPessoas, servicosExecutados, ocorrencias|null, observacoes|null, criadoPor|null, createdAt, updatedAt }`), `POST` (201 + Location + detalhe), `PUT .../{id}` (**substituição completa**, 200 + detalhe; 404 antes do corpo), `DELETE .../{id}` (204; definitivo). Request (POST e PUT iguais): `{ data (yyyy-MM-dd, obrigatória, não futura em São Paulo, ≥ 2000-01-01), climaManha, climaTarde (sol|nublado|chuva|chuva_forte), condicaoTrabalho (normal|parcial|paralisado), equipe? [{ funcao 1–80, quantidade 1–999 }] (0–30 itens, funções distintas sem diferenciar maiúsculas), servicosExecutados (1–4000), ocorrencias? (≤4000), observacoes? (≤2000) }`; response em PascalCase (`Sol|Nublado|Chuva|ChuvaForte`, `Normal|Parcial|Paralisado`). **409** em data repetida na obra (POST, ou PUT mudando a data para a de outro RDO; corpo `{ message }`). 400 com `errors` por campo (`Equipe[0].Funcao`, ...). **Ações novas de auditoria (a tela de Histórico precisa de rótulos, SEM mexer no front nesta unidade):** `rdo_criado`, `rdo_atualizado` (detalhes `{ campos: [...] }`), `rdo_removido` (entidade `rdo`). Decisões em "Decisões" (RDO, backend); riscos em "Backlog de segurança de RDO".

- [x] 23. PDF consolidado final da obra (SPEC §7: "ao fim da obra, gera PDF único com todos os registros, por seção"; SPEC §2: QuestPDF). **Backend PRONTO em `feat/pdf-consolidado` (gap-filler), NÃO compilado nem rodado (sem `dotnet` nem Docker no ambiente): rodar `dotnet build backend/KhazObras.slnx` + `dotnet test backend/tests/KhazObras.Security.Tests` no Mac antes de mesclar. SEM script SQL. TELA ENTREGUE em `feat/pdf-consolidado` (builder, 21/12): botão "Gerar relatório consolidado (PDF)" no cabeçalho do Dashboard admin da obra (`/admin/obras/:obraId`), só Admin/Master, com diálogo de confirmação, estado "gerando", sucesso e erros 429/504/403/404/5xx; módulo `modules/relatorio-consolidado/`; sem rota nem item de menu novos; ciclo completo 21/12: tester GREEN com suíte 2933 e e2e 158/158, design GREEN, segurança GREEN após 2 rodadas de correção (ver "Backlog de segurança do PDF consolidado").** Contrato (usado pela tela): `GET /obras/{obraId}/relatorio-consolidado` (sem query nem corpo; **AdminOrMaster**: sem token 401, Client 403 sem corpo, obra inexistente 404; usuário do token inexistente 401). **200** `application/pdf` (corpo binário; `apiDownload` → blob; abrir em nova aba ou baixar) com `Content-Disposition: attachment; filename="relatorio-consolidado-<slug>-<yyyy-MM-dd>.pdf"` (slug só `[a-z0-9-]`, ≤ 60; a tela usa esse nome e nunca o nome da obra), `Cache-Control: no-store`, `X-Content-Type-Options: nosniff`. **429** `{ message }` + `Retry-After: 10` (já há 2 PDFs sendo gerados; a tela pode tentar de novo depois). **504** `{ message }` (passou de 60 s). Tempo: uma obra grande (60 fotos, 400 RDOs) pode levar dezenas de segundos: a tela precisa de estado de carregamento longo e botão desabilitado enquanto gera; tamanho esperado de poucos MB (fotos reduzidas a ~144 dpi), até algumas dezenas de MB no pior caso. O PDF NUNCA traz custo real nem margem (ver Decisões, "PDF consolidado, backend"); o Financeiro está FORA. Seções: capa, resumo e avanço físico, etapas, medições, contratos e pagamentos, relatórios mensais publicados, relatório fotográfico (até 60 imagens), projetos e documentos, RDO (até 400; **sem ocorrências nem observações**, só data, clima, condição, equipe e serviços). Auditoria `relatorio_consolidado_gerado` (entidade `obra`, detalhes `{ secoes, totalRdo, totalFotos }`): a tela de Histórico precisa de rótulo para essa ação. Testes: `Security.Tests/Http/RelatorioConsolidadoTests.cs` (HTTP, gerador de PDF falso), `RelatorioConsolidadoModeloTests.cs` (reflexão: o modelo não alcança custo/margem), `RelatorioConsolidadoUtilitariosTests.cs` (formato, nome de arquivo, Markdown, limitador) e `RelatorioConsolidadoPdfNativoTests.cs` (QuestPDF real, Trait `Categoria=PdfNativo`, pensado para o Mac; desligar com `--filter "Categoria!=PdfNativo"`); rota nas listas de `WriteEndpointsAuthorizationTests`. Riscos e a decisão sobre o RDO no PDF (sem ocorrências e observações) em "Backlog de segurança do PDF consolidado".

Já entregues: 1 Hub, 5 Gantt editável, 7 Medições, 8 Financeiro, 9 Contratos, 11 Relatório fotográfico, 12 Projetos, 13 Relatório ao cliente (A1 a A8 na tabela abaixo).

### Plano de execução até a 1.0.0 (definido em 14/12)

Ritmo estimado: 2 unidades por dia (uma de dia, na sessão principal; uma à noite). Previsão: 8 a 10 dias, sujeita às decisões abaixo.

- **Fase 0 (14/12):** fechar o PR do sino; usuário roda `dotnet build` e `dotnet test` no Mac; usuário cria o serviço no Render (ambiente de teste cedo).
- **Fase 1, bloco A:** 20 Gestão de usuários → 14 Notificar cliente (com a correção da regra 4) → 21 Administração.
- **Fase 2, bloco B:** 15 Fornecedores → 17 Prestadores → 16 Estoque → 18 Pipeline → 22 Histórico/Log. Cada módulo: `gap-filler` (PUT/PATCH/DELETE + teste HTTP), depois a tela.
- **Fase 3, bloco C:** 2 Dashboard admin com Comparativo → 3 Próximas ações → 4 Cronograma com Curva S → 10 Rentabilidade e 19 KPIs (dependem das fórmulas; sem resposta do engenheiro, entram marcadas como provisórias).
- **Fase 4:** 6 RDO (se obrigatório) e itens transversais (master, rate limit, versão, Postgres real, aceite, backup, CHANGELOG, tag).
- **Corte se o prazo apertar (vão para a 1.1):** PDF consolidado, RDO (se o engenheiro aceitar) e Pipeline. Não cortam: usuários, Administração, Notificar cliente, Fornecedores, Prestadores, Estoque, Dashboard admin e os transversais.
- **Do usuário, em paralelo:** perguntar ao engenheiro as fórmulas de SPI/CPI/margem e se o RDO é obrigatório (esta semana); decidir nome neutro e dados reais ou fictícios (antes do deploy real); escolher o provedor de e-mail (até o fim da Fase 2).

### Transversal (sem tela)

- [ ] Deploy no Render (Fase 11): Postgres, scripts `001` em diante, variáveis, `Cors__AllowedOrigins__0`, domínio ou URL provisória.
- [ ] Primeiro master criado fora do git e senha trocada (`tools/ResetMasterPassword`).
- [ ] `dotnet build` e `dotnet test` verdes no Mac; o ciclo noturno passa a rodar essas checagens (achado K3 da revisão do harness).
- [ ] Teste contra Postgres real: os testes HTTP usam repositório falso, então o SQL com `FOR UPDATE`, `ON CONFLICT` e `RETURNING` não é coberto.
- [ ] Roteiro de aceite do fluxo central (SPEC §8): medição criada, aprovada pelo cliente, NF emitida, pagamento registrado; cliente de uma obra não vê outra obra nem custo real.
- [ ] Backup do Postgres e do R2, com teste de restauração.
- [ ] Limite de tentativas em `/auth/login` (lacuna aceita no V1; expõe o sistema na internet).
- [ ] Mostrar a versão no app e em `/healthcheck`; alinhar `package.json` e a versão do projeto .NET. (Feito em `feat/versao-1-0-0`, aguardando merge; marcar `[x]` ao mesclar.)
- [ ] `CHANGELOG.md`, tag `v1.0.0` e GitHub Release. (`CHANGELOG.md` escrito em `feat/versao-1-0-0`; faltam tag e Release.)

## Telas do cliente (SPEC §5) — ordem sugerida

| # | Tela | Backend pronto? | Status | Branch / observação |
|---|---|---|---|---|
| 1 | Hub | ✅ `GET /obras` (cliente vê só as suas) | ✅ | `feat/hub-cliente` (na main) |
| 2 | Fechamento (medições + aprovar) | ✅ medições + `POST /medicoes/{id}/approve` só do cliente (`ClientOnly`, UPDATE condicional) | ✅ | `feat/fechamento` + `feat/backend-aprovacao-cliente` (PRs #1 e #2, na main). Lista + itens + aprovar com confirmação; 58 testes + 2 e2e. Relatório: `docs/relatorios/2026-10-16-fechamento.md` |
| 3 | Relatório mensal | ✅ `GET /obras/{id}/relatorios-mensais?onlyPublished=true` | ✅ | `feat/relatorio-mensal` (+ `feat/ajustes-relatorio-shell`). Lista dos publicados, mês mais novo primeiro, texto puro (hoje Markdown simples: ver Decisões, "Relatório ao cliente, editor Markdown"); 10 testes + 2 e2e. Visual conferido pelo Guilherme no localhost (18/10). B4/B5 resolvidas no backend, filtro `published` no SQL. Relatório: `docs/relatorios/2026-10-16-relatorio-mensal.md` |
| 4 | Relatório fotográfico | ✅ `GET /obras/{id}/relatorios-fotograficos` + `GET /fotos/{fotoId}/arquivo` (download autenticado da imagem) | ✅ | `feat/relatorio-fotografico`. Tabs Mensal/Etapa, grade de fotos via blob autenticado, ampliar; 20 testes + 2 e2e. 2 rodadas (design: overlay escuro; segurança: download preso à obra no SQL). **Backend não compilado na nuvem: `dotnet build` + `dotnet test` no Mac antes do merge.** Relatório: `docs/relatorios/2026-10-18-relatorio-fotografico.md` |
| 5 | Financeiro (somente leitura) | ✅ lançamentos `visivel_cliente` + download de comprovante (presos à obra no SQL) | ✅ | `feat/financeiro`. Só a visão Lançamentos (tabela paginada + download de comprovante); Resumo/Por categoria e parcelas dependem de Contratos. 21 testes + 3 e2e. 1 rodada (segurança: PATCH de visibilidade e detalhe presos à obra). **Backend não compilado na nuvem: `dotnet build` + `dotnet test` no Mac antes do merge.** Relatório: `docs/relatorios/2026-10-18-financeiro.md` |
| 6 | Cronograma (sem Curva S) | ✅ `GET /obras/{id}/etapas` (detalhe preso à obra no SQL) + `percentualConcluido` (script 008; edição pelo Gantt admin) | ✅ | `feat/cronograma` (empilhada sobre `feat/financeiro`). Linha do tempo mensal + 4 KPIs, com % concluído ao lado da barra (desde `feat/etapas-admin`); 18 testes + 15 da timeline + 3 e2e. 1 rodada (design: largura, respiro, cores da legenda). **Backend não compilado na nuvem.** Relatório: `docs/relatorios/2026-10-18-cronograma.md` |
| 7 | Projetos | ✅ `GET /obras/{id}/projetos` + `GET /projetos/{id}/download` (liberado ao cliente da obra, preso à obra no SQL) | ✅ | `feat/projetos` (empilhada sobre `feat/cronograma`). Cards por etapa, Visualizar (PDF/imagem, nova aba) e Baixar; 219 testes na suíte + 4 e2e. 2 rodadas (design: colunas alinhadas; segurança: só PDF/imagem abrem). **Backend não compilado na nuvem.** Relatório: `docs/relatorios/2026-10-19-projetos.md` |
| 8 | Contratos | ✅ `GET /obras/{id}/contratos` (cliente: DTO reduzido com `totalPago`/`saldoAPagar`) + `GET /contratos/{id}` (com pagamentos) | ✅ | `feat/contratos` (empilhada sobre `feat/medicoes-admin`, PR #17; mesclar depois dele; sem script SQL). Front feito: `modules/contratos`, rota `/cliente/obras/:obraId/contratos` (somente leitura). Falta: testes (tester), design e segurança. Contrato em "Decisões" (Contratos, backend e front). **Backend não compilado na nuvem: `dotnet build` + `dotnet test` no Mac** |
| 9 | Dashboard | ✅ `GET /obras/{id}/dashboard` (DTO único `DashboardClienteResponse`: avanço físico, prazo, valores contratado/medido, avanço por etapa, medido por mês) | ✅ | `feat/dashboard-cliente` (empilhada sobre `feat/contratos`, PR #18; o PR terá base `main` e dirá "mesclar depois do #18"; sem script SQL). Front feito: `modules/dashboard`, rota `/cliente/obras/:obraId` (4 KPIs + "Avanço por etapa" + gráfico "Custo acumulado — todos os meses" com Recharts; somente leitura). Falta: testes da tela (tester), design e segurança. Contrato em "Decisões" (Dashboard do cliente, backend e front). **Backend não compilado na nuvem: `dotnet build` + `dotnet test` no Mac** |

Navbar do cliente cresce uma entrada por tela entregue (ordem do SPEC §5).

## Telas admin/master (SPEC §6)

Começam depois da visão cliente. Prioridade provável: Medições (criar e emitir NF), Financeiro (edição
e flag `visivel_cliente`), Relatórios. Primeira entregue: o Gantt editável (pedido do Guilherme: etapas deixarem de ser
sempre "Não iniciada").

| # | Tela | Backend pronto? | Status | Branch / observação |
|---|---|---|---|---|
| A1 | Hub admin ("Meus projetos", SPEC §6 item 1) | ✅ `GET /obras` (admin/master: todas, paginado) | ✅ | `feat/etapas-admin`. Mesma `ObraHubPage` do cliente (props `title`/`description`/`emptyMessage`/`obraPath`), em `/admin`; clicar abre `/admin/obras/:obraId`. Paginação (50 por página) só se `totalItems > pageSize`. **Criar/editar obra: entregue em `feat/obras-admin`** (`ObraHubAdminPage` em `/admin` com "Nova obra" no cabeçalho e "Editar" em cada card, diálogo RHF + Zod; a visão do cliente segue só leitura e não importa nada novo; decisões em "Obras admin, front"; ciclo completo 20/12: tester GREEN com suíte 2788 e e2e 150/150, design GREEN, segurança GREEN com 2 baixos corrigidos; backend sem script SQL, não compilado na nuvem). **Campo "Cliente" (texto livre, `clienteNome`): backend e front entregues em `feat/cliente-na-obra` (script `013_obra_cliente_nome.sql`): campo "Cliente (nome do contratante)" no `ObraForm`, linha "Cliente: ..." no card do hub (Admin e Client) e no cabeçalho dos dashboards; contrato em Decisões, "Cliente na obra, backend", decisões do front em "Cliente na obra, front"; aguardando tester, design-reviewer e security-reviewer.** Falta: avanço % no card (SPEC). Contrato consumido (antes do campo Cliente): `POST /obras` `{ nome, endereco?, valorContratado, dataInicio?, dataPrevisaoTermino? }` → 201 + `Location`; `PUT /obras/{id}` com os mesmos campos + `status` obrigatório snake_case `em_andamento|concluida|pausada` → 200; resposta `{ id, nome, endereco, valorContratado, dataInicio, dataPrevisaoTermino, status (PascalCase), createdAt }`; 400 por campo, 401, 403 Client, 404 só no PUT/GET; só Admin/Master; sem exclusão; valor reduzido abaixo do medido é permitido, a tela avisa; contrato completo em Decisões, "Obras admin, backend". (Dashboard da obra entregue em `feat/dashboard-admin`.) Relatório: `docs/relatorios/2026-10-19-etapas-admin.md` |
| A2 | Gantt editável (SPEC §6 item 5) | ✅ `GET /obras/{id}/etapas`, `POST /etapas`, `PUT /etapas/{id}` (script 008) | ✅ | `feat/etapas-admin`, `modules/etapas-admin`, rota `/admin/obras/:obraId/gantt`. Tabela + Dialog de edição/criação (RHF + zod). Sem excluir etapa, sem "Orçado R$"/"Observação" (não existem no modelo), sem "Imprimir Gantt". 112 testes + 8 e2e; design e segurança sem bloqueio. **Aplicar o script 008 no Mac; backend não compilado na nuvem.** Relatório: `docs/relatorios/2026-10-19-etapas-admin.md` |
| A3 | Medições (SPEC §6 item 7: criar, acompanhar status, emitir NF) | ✅ `POST /medicoes`, `GET /obras/{id}/medicoes/resumo` (paginado), `GET /medicoes/{id}`, `POST /medicoes/{id}/issue-invoice` (branch `feat/medicoes-admin`; sem script SQL) | ✅ | `feat/medicoes-admin`, `modules/medicoes-admin`, rotas `/admin/obras/:obraId/medicoes` (lista) e `.../medicoes/:medicaoId` (detalhe + emitir NF). Falta: testes da tela (tester), design e segurança. **Backend não compilado na nuvem: `dotnet build` + `dotnet test` no Mac.** Contrato em "Decisões" (Medições, backend e front) |
| A4 | Contratos (SPEC §6 item 9: criar contrato, registrar pagamento) | ✅ `POST /contratos`, `GET /obras/{id}/contratos`, `GET /contratos/{id}`, `POST /contratos/{id}/pagamentos` + `GET /obras/{id}/medicoes/resumo?status=invoice_issued` (seletor) | ✅ | `feat/contratos`, `modules/contratos-admin`, rota `/admin/obras/:obraId/contratos`. Lista de cards + "+ Novo contrato" + "Registrar pagamento" (RHF + zod). Sem editar/excluir (backend não tem). Falta: testes (tester), design e segurança. Contrato em "Decisões" (Contratos, front) |
| A5 | Financeiro — edição completa (SPEC §6 item 8: lançamentos, flag `visivel_cliente`, anexos) | ✅ backend (`feat/financeiro-admin`, sem script SQL): `GET /obras/{id}/financeiro/lancamentos` (admin: todos + filtros), `GET .../financeiro/resumo`, `GET /financeiro/categorias`, `POST/PUT/DELETE /financeiro/lancamentos[/{id}]`, `PATCH` de visibilidade (unitário e em lote), `POST/DELETE` de anexo | ✅ | Front feito: `modules/financeiro-admin`, rota `/admin/obras/:obraId/financeiro` (item "Financeiro" entre Medições e Contratos). KPIs internos, tabela com seleção e lote, flag por linha, novo/editar com comprovantes, exclusão com confirmação. Falta: testes da tela (tester), design e segurança. Contrato em "Decisões" (Financeiro admin, backend e front) e em `backend/docs/API.md`. **Backend não compilado na nuvem: `dotnet build` + `dotnet test` no Mac** |
| A6 | Relatório fotográfico (SPEC §6 item 11: criar/editar relatório, upload e gestão das fotos) | ✅ backend (`feat/fotos-admin`, empilhada sobre `feat/financeiro-admin`, PR #20; o PR terá base `main` e dirá "mesclar depois do #20"; sem script SQL): `GET /obras/{id}/relatorios-fotograficos` (com `quantidadeFotos`), `POST/PUT/DELETE /relatorios-fotograficos[/{id}]`, `POST /relatorios-fotograficos/{id}/fotos`, `PATCH /fotos/{id}`, `DELETE /fotos/{id}`, `PATCH /relatorios-fotograficos/{id}/fotos/ordem` | 🟨 | Front feito: `modules/relatorio-fotografico-admin`, rotas `/admin/obras/:obraId/relatorio-fotografico` (lista) e `.../:relatorioId` (gerenciador de fotos). Falta: testes da tela (tester), design e segurança. Contrato em "Decisões" (Relatório fotográfico admin, backend e front) e em `backend/docs/API.md`. **Backend não compilado na nuvem: `dotnet build` + `dotnet test` no Mac** |
| A7 | Projetos (SPEC §6 item 12: upload e gestão dos documentos técnicos) | ✅ backend (`feat/projetos-admin`, empilhada sobre `feat/fotos-admin`; sem script SQL): `GET /obras/{id}/projetos`, `POST /obras/{id}/projetos?etapaId&tipoDocumento` (multipart), `PUT /projetos/{id}` (nome, tipoDocumento, etapaId), `DELETE /projetos/{id}`, `GET /projetos/{id}/download` | ✅ | `feat/projetos-admin`: `modules/projetos-admin`, rota `/admin/obras/:obraId/projetos`, item "Projetos" depois de Relatório fotográfico no `ADMIN_NAV.obra`. Tester, design e segurança verdes (2 rodadas de correção). Relatório: `docs/relatorios/2026-10-21-projetos-admin.md`. Contrato em "Decisões" (Projetos admin, backend) e em `backend/docs/API.md`. **Backend não compilado na nuvem: `dotnet build` + `dotnet test` no Mac** |
| A8 | Relatório ao cliente (SPEC §6 item 13: edição + histórico) | ✅ backend (`feat/relatorio-admin`, empilhada sobre `feat/projetos-admin`, PR #22; sem script SQL): `GET /obras/{id}/relatorios-mensais` (admin: todos), `POST /relatorios-mensais`, `PUT /relatorios-mensais/{id}` (competência + conteúdo, só rascunho), `DELETE /relatorios-mensais/{id}` (só rascunho), `POST /relatorios-mensais/{id}/publish`, `GET /relatorios-mensais/{id}/historico` | ✅ | `modules/relatorio-mensal-admin`, rotas `/admin/obras/:obraId/relatorio-ao-cliente` (lista), `.../novo` e `.../:relatorioId` (detalhe/edição), item "Relatório ao cliente" depois de Projetos no `ADMIN_NAV.obra`. Lista por competência com filtro de status, criar/editar rascunho com pré-visualização "Como o cliente vê", publicar e excluir com confirmação inline, painel de histórico. Tester, design e segurança verdes (1 rodada de correção). Relatório: `docs/relatorios/2026-10-21-relatorio-admin.md`. Contrato em "Decisões" (Relatório ao cliente, backend e front) e em `backend/docs/API.md`. **Backend não compilado na nuvem: `dotnet build` + `dotnet test` no Mac** |
| A9 | Gestão de usuários (SPEC §6 item 20, **só Master**) | ✅ backend (`feat/usuarios-admin`, sem script SQL): `GET/POST /users`, `GET /users/{id}`, `PATCH /users/{id}/ativo`, `POST/DELETE /users/{userId}/obras/{obraId}` | 🟨 | `modules/usuarios-admin`, rota `/admin/usuarios` (guarda `MASTER_ROLES` dentro do `AdminLayout`; Admin cai em `/sem-permissao`), item "Gestão de usuários" em `ADMIN_NAV.empresa` com `roles: ['Master']`. Lista (nome, e-mail, perfil, situação, criado em), "Novo usuário" (RHF + zod), ativar/desativar com confirmação, painel "Obras" para usuários Cliente (vincular/desvincular). Falta: testes da tela (tester), design e segurança. Decisões em "Decisões" (Gestão de usuários, front). **Backend não compilado na nuvem: `dotnet build` + `dotnet test` no Mac** |

## Lacunas de backend que bloqueiam telas

Ao implementar uma, removê-la daqui e atualizar a tabela de telas. Faltam (provavelmente com script `009_*.sql`+):

- Contratos (backlog, o módulo está pronto: ver Decisões): sem editar/excluir contrato nem pagamento (estorno/correção),
  sem upload/download do documento do contrato (`storage_key` sem uso), sem aditivos, sem paginação do detalhe, sem unicidade
  de pagamento por medição, e a auditoria é gravada depois do `INSERT`, fora da transação (como nas medições).
  Security-reviewer (20/10, baixas): `POST /contratos/{id}/pagamentos` sem idempotência (reenvio após queda de rede grava dois
  pagamentos iguais e infla o total pago; `Idempotency-Key` ou aviso no front, decisão de negócio); os testes HTTP usam
  repositório falso, então o SQL real (`INSERT ... SELECT`, filtros por obra) não é coberto por teste automático
  (integração com Postgres); `GET /obras/{id}/contratos` devolve array puro, sem paginação.
  Decisão em aberto: o KPI "Saldo a pagar" da obra soma os saldos com sinal (um contrato pago a mais abate o saldo de outro);
  confirmar com o engenheiro se o esperado é esse ou somar só os saldos positivos.
- Obras (security-reviewer 19/10, baixas): front sem validar `obraId` como GUID antes de montar a URL da API. (O limite de
  `pageIndex`/`pageSize` e o JOIN com `user_obra` na lista do cliente saíram da lista em `feat/obras-admin`; ver Decisões, "Obras admin, backend".)
  Sem exclusão de obra na 1.0.0 (cascata em tudo). Backend e tela de criar/editar obra prontos (A1).
  **Campo Cliente da obra (texto livre `clienteNome`): backend pronto em `feat/cliente-na-obra` (script 013); esta lacuna saiu da lista. Front entregue em 21/12 (mesma branch): ver Decisões, "Cliente na obra, front".**
- Auditoria: medições, contratos/pagamentos, financeiro (criar, editar, excluir, visibilidade, remover anexo), relatório fotográfico (criar, editar,
  excluir, editar/remover/reordenar foto), projetos, relatório mensal (criar, editar, excluir, publicar), obras (criar, editar) e etapas (criar, editar) gravam `log_auditoria`.
  Ainda sem auditoria (backlog do Histórico/Log, ver Decisões): `POST /auth/login`, upload de anexo do financeiro, upload de foto do relatório fotográfico e `POST /notificacoes/{id}/marcar-lida`.
- Dashboard do ADMIN: **KPIs internos (custo real, margem, SPI/CPI) e comparativo entre obras: backend pronto em
  `feat/dashboard-admin` (fórmulas provisórias; ver Decisões, "Dashboard admin, backend"); esta lacuna saiu da lista.**
  **Curva S (item 4): backend pronto em `feat/cronograma-curva-s` (estimativa provisória do real; ver Decisões, "Curva S, backend");
  esta lacuna saiu da lista.** **Rentabilidade (item 10): backend pronto em `feat/rentabilidade` (fórmulas provisórias; ver Decisões,
  "Rentabilidade, backend"); esta lacuna saiu da lista.** **KPIs de prazo e custo (item 19): backend pronto em `feat/kpis` (fórmulas
  provisórias; ver Decisões, "KPIs, backend"); esta lacuna saiu da lista.** Segue como lacuna apenas os indicadores de qualidade do
  item 19 (NCFs, acidentes, checklists, fotos de RDO): sem modelo de dados, fora do 1.0.0.
  O dashboard do CLIENTE está pronto (ver Decisões).
  Backlog do dashboard do cliente: sem integração com Postgres nos testes (os HTTP usam repositório falso, então o SQL de
  `DashboardClienteRepository` não é coberto por teste automático); `diasRestantes` usa fuso fixo UTC-3 (sem tabela de fusos).
  Security-reviewer (20/10, informativo): o peso das etapas pode ser estimado por um cliente que cruze várias leituras de
  `avancoFisicoPercentual` e `percentualConcluido` (não é custo nem margem; confirmar com o engenheiro se o peso é confidencial);
  `etapas.status` sai em snake_case, fora da convenção PascalCase do front (só consistência de contrato).
  Visual (design-reviewer): o card do gráfico fica com ~70px de espaço vazio no fim quando o card de etapas é mais alto
  (opcional: subir a altura do gráfico para ~340px).
- Medições (backlog, o resto do módulo está pronto: ver Decisões): `GET /obras/{id}/medicoes` do cliente segue array puro
  (sem paginação) e não traz unidade, qtd. contratada, medido anterior nem saldo (colunas do protótipo; não existem no
  schema); sem editar/excluir medição nem itens; sem unicidade de número de NF; a auditoria é gravada depois do UPDATE, fora
  da transação (falha ao gravar = 500 com a medição já alterada).
- Financeiro (backlog, o backend do admin está pronto: ver Decisões): sem lixeira/soft delete (exclusão é definitiva); sem
  auditoria de `POST /financeiro/lancamentos` nem de upload de anexo; sem CRUD de categorias (tabela `categorias` sem uso,
  `categoria_id` nulo; exigiria script novo); lote só por ids (sem "liberar tudo do filtro"); o limite de 10 anexos pode estourar
  em 1 sob corrida de uploads simultâneos fora do `INSERT` condicional (aceito); os testes HTTP usam repositório falso, então o SQL
  novo (filtros, resumo, lote, exclusão) não é coberto por teste automático (integração com Postgres).
  Achados baixos do security-reviewer (20/10, sem ação agora):
  - B1 corrida no limite de 10 anexos: o `COUNT` dentro do `INSERT ... SELECT` não trava nada, então dois uploads simultâneos podem
    passar de 10. Correção: `SELECT ... FOR UPDATE` do lançamento numa transação, ou `pg_advisory_xact_lock(hashtext(lancamento_id))`.
  - B2 lote de visibilidade não é totalmente tudo-ou-nada se um dos lançamentos for excluído ao mesmo tempo, e o `statusAnterior`
    da auditoria do PATCH unitário pode sair errado (leitura antes do UPDATE, sem trava). Correção: `FOR UPDATE` + transação.
  - B4 exclusão definitiva: se a auditoria falhar (gravada fora da transação, padrão do projeto), os arquivos ficam no R2 e o
    lançamento já foi apagado sem trilha. Correção: auditoria dentro da transação ou limpeza do R2 antes da auditoria.
  - B6 404 x 403 revela a existência de um id (aceito, como nos outros módulos).
  - Harness (verificar): o padrão `COUNT` dentro do `INSERT` e CTE sem `FOR UPDATE` também pode existir em outros módulos
    (Medições, Contratos); varrer quando mexer neles. **Fotos e Projetos já foram varridos** (limite e lote com
    transação + `FOR UPDATE`/`FOR NO KEY UPDATE` na linha pai). O B1 do Financeiro (10 anexos) segue aberto: aplicar o mesmo padrão lá.
- Projetos (backlog, o backend do admin está pronto: ver Decisões): sem lixeira na exclusão; sem substituir o arquivo (re-enviar e
  excluir o antigo; se um dia existir, travar a linha com `FOR UPDATE` antes de ler a chave do R2); sem versionamento/revisões; sem
  paginação (no máximo 200 por obra); **DWG já aceito no backend** (ver Decisões), **o front ainda recusa `.dwg`**: incluir `.dwg` na lista
  de tipos aceitos (`projetoRegras.ts`, `constants.ts` e os testes que hoje esperam recusa), no texto de ajuda, no ícone/rótulo da lista
  (hoje cai em "Arquivo") e manter sem "Visualizar" (o cliente só baixa; sem prévia de DWG); limite segue 10 MB; ZIP segue recusado; `.docx/.xlsx` seguem com
  checagem fraca (ZIP renomeado passa; lacuna aceita no V1); `tipoDocumento` é texto livre (sem lista fechada, decidir com o engenheiro) e
  vai na **query string** do upload (texto pode parar em log de acesso/proxy; avaliar mover para campo do multipart junto com o front);
  o tamanho do arquivo não é gravado (a lista não mostra KB/MB); a auditoria é gravada depois do `INSERT`/`UPDATE`/`DELETE`, fora da
  transação (falha = 500 com a alteração feita; no `DELETE` o R2 é limpo mesmo assim); os testes HTTP usam repositório falso, então o SQL
  novo (`FOR NO KEY UPDATE`, `UPDATE/DELETE ... RETURNING`) só roda com Postgres de verdade; a corrida do limite de 200 não é testável sem
  banco (o fake só simula o resultado); `GET /obras/{id}/projetos` de obra inexistente devolve `[]` para Admin/Master.
- Relatório fotográfico (backlog, o backend do admin está pronto: ver Decisões): sem unicidade por mês/etapa (o schema 005 não tem
  `UNIQUE`; exigiria índice novo e decisão de produto) e sem rascunho/publicação (cliente vê tudo, como o schema permite); `tipo =
  etapa` não exige `etapaId` e `tipo = mensal` não exige `competencia` (decidir com o engenheiro antes de endurecer); sem lixeira na
  exclusão; `GET /obras/{id}/relatorios-fotograficos` sem paginação (traz todas as fotos de todos os relatórios); sem miniaturas (a
  imagem inteira é baixada em cada card); upload de uma foto por requisição (o front sobe várias em sequência); o nome do arquivo
  não é gravado (só a extensão entra na chave), então o front não consegue mostrar o nome original; auditoria de criar relatório e de
  enviar foto não existe (só editar/excluir/reordenar/remover; avaliar gravar `relatorio_fotografico_criado` e `foto_enviada`);
  `descricao` e `dataFoto` do upload vão na query string (`POST /relatorios-fotograficos/{id}/fotos?descricao=...`): texto livre
  pode parar em logs de acesso/proxy; avaliar mover para campos do multipart (muda backend e front juntos); os testes HTTP usam
  repositório falso, então o SQL novo (`FOR UPDATE`, `unnest`, `UPDATE ... CASE`) só roda com Postgres de verdade.
- Relatório ao cliente (backlog, o backend do admin está pronto: ver Decisões): sem despublicar (o SPEC não pede; decisão de produto: o cliente já pode
  ter lido), sem versões do texto (o histórico é a auditoria: quem/quando/quais campos, nunca o texto anterior; guardar versões exigiria tabela
  nova `relatorios_mensais_versoes`, script 009), sem "publicado por" como coluna (sai do histórico), sem lixeira na exclusão do rascunho,
  sem notificar o cliente ao publicar (a tela "Notificar cliente" é separada), formatação só em Markdown simples (negrito, itálico, título, listas; sem link, imagem, tabela nem código, de propósito) e sem anexos/fotos
  no relatório, sem modelo de relatório; `GET /obras/{id}/relatorios-mensais` devolve array puro (no máximo um por mês, limitado pelo `UNIQUE`),
  com o texto inteiro de cada um (até 20000 caracteres); a auditoria é gravada depois da escrita, fora da transação (falha = 500 com a
  alteração feita; mesma lacuna de Medições, Contratos, Financeiro, Fotos e Projetos); os testes HTTP usam repositório falso, então o SQL novo
  (`INSERT ... SELECT ... ON CONFLICT DO NOTHING`, `UPDATE/DELETE ... WHERE status = 'draft' RETURNING`) só roda com Postgres de verdade;
  relatórios antigos com `competencia` fora do dia 1 continuam como estão (só os novos e os editados são normalizados);
  `GET /relatorios-mensais/{id}/historico` não tem paginação (até 100 registros).
- Administração (backend fechado em `feat/administracao`, script 009, **não compilado na nuvem**; backlog): categorias (CRUD) fora da 1.0.0, decisão a
  confirmar com o usuário (tabela `categorias` sem uso); histórico/versão dos dados da empresa; logotipo da empresa; tabela de preços; sem paginação nem busca em
  `GET /equipe`; equipe sem vínculo com obra nem com usuário do sistema e sem exclusão lógica (DELETE é definitivo); auditoria de `empresa_atualizada` sem `entidadeId`
  (linha sem UUID), logo não aparece em `GET /auditoria/{entidade}/{id}`; CNPJ/CPF sem dígito verificador; troca de senha sem revogar JWT, sem limite de tentativas
  e sem notificar por e-mail; o SQL real (`ON CONFLICT`, cast do enum) não é coberto por teste automático (os HTTP usam repositório falso).
- Próximas ações (backend fechado em `feat/proximas-acoes`, script 011, **não compilado na nuvem**; backlog): teste de integração com Postgres real
  (os HTTP usam repositório falso, então o SQL novo, `ILIKE ... ESCAPE`, `ORDER BY (status = 'concluida'), prazo NULLS LAST` e `LIMIT`, não é coberto
  por teste automático); responsável é texto livre, sem vínculo com prestador, fornecedor nem usuário (se virar vínculo, exige coluna/FK nova e migração do texto);
  sem histórico de mudanças de status/prazo (só a auditoria de criar, atualizar e remover, sem o texto); sem notificação ao cliente; sem paginação (teto 500);
  `atrasada` usa fuso fixo UTC-3 (como o dashboard do cliente); a auditoria é gravada depois da escrita, fora da transação (padrão do projeto); sem lixeira (DELETE é
  definitivo); sem ordenação escolhida pelo usuário; sem "criada por".
- PUT/PATCH/DELETE nos módulos que ainda não têm (Financeiro já tem) — telas admin
- Usuários (backend fechado em `feat/usuarios-admin`, **não compilado na nuvem**; backlog): sem editar nome/e-mail/perfil nem redefinir
  senha de outro usuário; sem busca/paginação em `GET /users` (array puro); `GET /users` não traz as obras (a tela chama
  `GET /users/{id}` ao abrir o usuário); sem listar usuários de uma obra; e-mail comparado sem normalizar caixa (`A@x.com` e `a@x.com`
  são usuários distintos); JWT de usuário desativado segue válido até expirar (8h, lacuna aceita do V1); auditoria fora da transação
  da escrita; o SQL real (`COUNT` de Masters, `JOIN obras`) não é coberto por teste automático (os HTTP usam repositório falso).
- Envio real de e-mail / WhatsApp nas notificações (pendente da decisão do provedor; hoje só o sino do app, canal `app`)
- ~~PDF consolidado (Fase 10)~~: backend e tela entregues em `feat/pdf-consolidado` (item 23 do Bloco D). Fora do PDF, pós-1.0.0: Financeiro (custos), gráficos, Curva S em imagem, assinatura digital, PDF salvo no R2, envio por e-mail, fotos de RDO.

## Decisões

- **PDF consolidado, front (`feat/pdf-consolidado`; builder, 21/12).**
  - **Onde:** botão "Gerar relatório consolidado (PDF)" nas `actions` do `PageSection` do Dashboard admin (`/admin/obras/:obraId`), ao lado do badge de status. Motivo: é a única tela
    "da obra" do admin que já tem área de ações no cabeçalho, o PDF resume a obra inteira (o Dashboard é a visão geral) e um botão não justifica rota nem item de menu
    (`layouts/navigation.ts` não mudou). Só aparece quando o dashboard carregou (em erro 403/404 da obra não há botão).
  - **Sem módulo importando módulo:** o botão é do módulo novo `modules/relatorio-consolidado/` (`api.ts`, `hooks.ts`, `constants.ts`, `erros.ts`, `components/`). O `DashboardAdminPage` recebe
    a prop `renderAcoes(obraId)` e quem a preenche é `routes/AppRoutes.tsx` (a rota admin; o cliente nunca monta o componente).
  - **Fluxo:** botão -> diálogo de confirmação (texto em `TEXTO_CONFIRMACAO`) -> "Gerar PDF" -> `useMutation` sobre `apiDownload` (Bearer -> blob) -> `saveBlob` (link temporário; o object URL é revogado
    depois do clique) com o nome do `Content-Disposition` (fallback `relatorio-consolidado.pdf`). Sem `apiClient` novo: `apiDownload` já aceita `AbortSignal`.
  - **Durante a geração:** botão "Gerando…" desabilitado por `useEnvioUnico` (trava síncrona; duplo clique = 1 chamada), `role="status"` com spinner e `aria-busy` no diálogo; clique fora não fecha;
    "Cancelar", Esc e o X abortam a requisição (`AbortController`), assim como desmontar o diálogo. Sucesso por `Alert` no diálogo (sem toast) e "Gerar de novo".
  - **Erros** (`erros.ts`): 429 e 504 por **status** (mensagem fixa em português simples, "Tentar novamente"); 403 e 404 sem "Tentar novamente"; 401 = o `apiClient` encerra a sessão e a tela volta ao
    login; 5xx e rede = mensagem da API com "Código para o suporte" (`requestId`) e "Tentar novamente".
  - **Texto de confirmação** cita "custos reais" e "margem" para dizer o que NÃO entra. Conferido: nenhuma varredura de código existente (`KpisClienteSemCusto`, `RentabilidadeClienteSemCusto`,
    `ObrasAdminAcesso`) procura essas palavras em arquivos de módulo (procuram `custoRealAcumulado|valorAgregado|cpi|spi` e `rentabilidade`); se uma nova varredura passar a acusar, trocar por "Não inclui valores internos de custo".
  - **Rótulo no Histórico:** `relatorio_consolidado_gerado` = "Relatório consolidado gerado" (`historico/constants.ts` e `ACOES_DO_BACKEND` do teste).
  - **Mock/e2e:** `e2e/mocks/relatorio-consolidado.json` (PDF mínimo e as falhas) e `e2e/relatorio-consolidado.e2e.ts` (o dashboard vem de `dashboard-admin.json`; com `CAPTURAS_DIR` o e2e grava as
    imagens do botão, confirmação, gerando, sucesso e erros 429/504/500, porque o `capture-screen.mjs` só devolve JSON e não serve PDF).
- **PDF consolidado, backend (`feat/pdf-consolidado`; gap-filler; backend NÃO compilado, sem `dotnet`; SEM SQL novo).** Decisões do dono, delegadas ao agente:
  - **O PDF nunca contém custo real nem margem** (nada de Rentabilidade, KPIs, custo por categoria, margem, lançamentos do Financeiro): pode ser entregue
    ao cliente. Só previsto/contratado/medido/faturado/recebido, o que o cliente já vê. **Financeiro FORA do PDF** (a flag de visibilidade do script 007 não
    foi usada; entrada do Financeiro = pós-1.0.0). O modelo (`RelatorioConsolidadoModelo`, records próprios em `Application/Relatorios`) não alcança nenhum tipo
    de custo; teste de reflexão confirma o grafo de tipos.
  - **Quem gera:** Admin e Master (`AdminOrMaster`); Client = 403. Nada é salvo no R2 (gerado na hora). `GET /obras/{obraId}/relatorio-consolidado`.
  - **Ordem:** obra 404 → `ObraAccessService` 403 → usuário do token existe (401, antes de qualquer custo e da auditoria) → vaga de geração (429) → todas as
    leituras do banco presas a `obra_id` → só então o R2 (fotos) → PDF → auditoria. Nenhum método novo de repositório (todos os de leitura já filtram `obra_id`).
  - **Reuso:** avanço físico e valores do resumo vêm do `DashboardClienteService` (mesma fórmula do dashboard do cliente, nada reimplementado); medições,
    contratos/pagamentos, relatórios mensais **publicados** (filtro `published` no SQL), relatórios fotográficos, projetos, etapas, RDO e empresa vêm dos
    repositórios existentes. Contratos e pagamentos entram porque o cliente já os vê (`ContratoClienteResponse`).
  - **Fotos:** no máximo 60 imagens (ordem: relatórios mensais por competência, depois por etapa; dentro, ordem da foto); as demais entram como lista de
    legendas com a nota "N fotos adicionais não incluídas". Baixadas do R2 pelo `IStorageService`, **em sequência**, com teto de **4 MB por foto** e **80 MB no
    total em memória**; foto que falha, passa do teto, passa de **10.000 px de lado ou 25 megapixels** (anti decompression bomb: `ImagemDimensoes.TryLer` lê só o cabeçalho PNG/JPEG/WebP, sem decodificar e sem biblioteca nativa; cabeçalho ilegível = indisponível; checado no serviço antes do QuestPDF e de novo no adaptador; **GIF nunca é embutido**, recusado pelos magic bytes `GIF87a`/`GIF89a`, porque a tela lógica do GIF não limita o tamanho do primeiro quadro; decisão do dono; limite de 25 MP = 100 MB decodificados por foto, ver `docs/DEPLOY-RENDER.md`) ou não decodifica vira "legenda + (imagem indisponível)", sem derrubar o PDF. **Decisão:** o mesmo limite NÃO foi posto no `FileUploadValidator` (não rejeitar uploads por isso, para não quebrar o fluxo existente); só o PDF recusa. O QuestPDF reduz as imagens a
    ~144 dpi, qualidade média (`DocumentSettings`). Nunca URL pública do bucket. Limitação: o upload aceita até 10 MB, então fotos entre 4 e 10 MB aparecem como
    indisponíveis; subir o teto exige reavaliar a memória do plano do Render.
  - **RDO:** todos em ordem cronológica crescente, limite de segurança de 400 (passou: os 400 mais recentes e uma nota). **Só data, clima manhã/tarde, condição, equipe
    (função, quantidade e total) e serviços executados; `ocorrencias` e `observacoes` NÃO entram** (anotações internas; o PDF pode ir ao cliente; decisão do dono em 21/12).
    Os campos nem existem no record do modelo.
  - **Concorrência e tempo:** `RelatorioConsolidadoLimitador` (SINGLETON, `SemaphoreSlim(2)`): a 3ª requisição espera até 5 s por vaga e recebe **429** com
    `Retry-After: 10`; tempo total de 60 s (consultas, fotos e PDF) estourado = **504** com mensagem em português. O PDF roda em `Task.Run`; se a requisição
    desiste por timeout, a vaga só volta quando a geração termina de fato (o QuestPDF não interrompe uma página no meio). `IStorageService` não recebe
    `CancellationToken`: o download é abandonado com `WaitAsync`, não cancelado.
  - **Nome do arquivo:** `relatorio-consolidado-<slug>-<yyyy-MM-dd>.pdf`, slug só `[a-z0-9-]` (acentos trocados por tabela própria, sem ICU), ≤ 60. O nome bruto da
    obra nunca vai ao cabeçalho. Só `filename` (ASCII); sem `filename*` por ser desnecessário.
  - **Formatação:** pt-BR fixo e feito à mão (`FormatoPtBr`: `R$ 1.234,56`, `dd/MM/yyyy`, "março de 2026"), sem depender da cultura nem do ICU do servidor. Relatório
    mensal: Markdown convertido para texto simples (`MarkdownTextoSimples`: parágrafos, listas com "•", links como "texto (url)", HTML descartado, nunca renderizado).
    Todo texto livre passa por `TextoSeguro` (sem controle nem caracteres de direção Unicode).
  - **QuestPDF:** pacote `QuestPDF` na Infrastructure (faixa `2025.7.*`, sem acesso ao NuGet ao escrever; fixar a versão resolvida depois do primeiro restore). Licença
    **Community** (gratuita abaixo de US$ 1 milhão/ano de faturamento: **o dono deve confirmar que se aplica**), configurada UMA vez no construtor estático do
    adaptador. Fonte padrão (Lato embutida). `CheckIfAllTextGlyphsAreAvailable = false`: glifo ausente vira quadrado em vez de erro. No Linux precisa de
    `libfontconfig1` + `fonts-liberation` (acrescentadas ao `backend/Dockerfile`, que **continua nunca compilado**).
  - **Auditoria:** `relatorio_consolidado_gerado` (entidade `obra`, detalhes `{ secoes: [...], totalRdo, totalFotos }`, só contagens e nomes de seção).

- **RDO, backend (`feat/rdo`; gap-filler; backend NÃO compilado, sem `dotnet`; script `012_rdo.sql` a aplicar pelo usuário).** O SPEC §6 item 6
  só cita o nome "RDO"; as decisões abaixo são do dono, delegadas ao agente:
  - Um RDO por obra e por dia, feito pelo engenheiro (Admin/Master): tabela `rdo` com `UNIQUE (obra_id, data)`. Duplicata no POST, ou no
    PUT ao mudar a data para uma já usada = **409** (checagem prévia no service + captura do SQLSTATE 23505 no repositório para a corrida).
  - **Cliente não vê o RDO** (nem leitura): todas as rotas `AdminOrMaster` (Client 403, sem token 401). Nenhum DTO de cliente alcança os DTOs do
    RDO (teste de reflexão em `RdoTests`). Não aparece em dashboard, relatório ao cliente nem notificações.
  - Vocabulário (request em snake_case, resposta em PascalCase): clima da manhã/tarde `sol|nublado|chuva|chuva_forte`; condição de trabalho
    `normal|parcial|paralisado`. Colunas `TEXT` + `CHECK` (como `proximas_acoes`; sem enum do Postgres, sem cast); `equipe` é `JSONB` com `::jsonb`.
  - Equipe: lista de `{ funcao (1 a 80, sem controle), quantidade (1 a 999) }`, 0 a 30 itens, funções distintas sem diferenciar maiúsculas.
    `totalPessoas` (soma das quantidades) é calculado no service.
  - Data obrigatória, `yyyy-MM-dd`, não futura pelo relógio de São Paulo (`RelogioSaoPaulo`) e não anterior a 2000-01-01.
  - Textos: `servicosExecutados` 1 a 4000; `ocorrencias` até 4000 e `observacoes` até 2000, opcionais (vazio/espaços = `null`); sem caracteres de controle.
  - Ordem dos checks em todas as rotas: obra 404 → `ObraAccessService` 403 → parâmetros da query (400) / RDO DESTA obra 404 (PUT/DELETE/GET) →
    corpo 400 → duplicata 409 → ator inexistente 401 antes de gravar. Todo SQL leva `AND obra_id = @ObraId`.
  - Autor: o padrão do projeto grava `created_by_user_id`; o detalhe expõe `criadoPor` (nome, `LEFT JOIN users`; `null` se não houver). Só em DTO de admin.
  - Auditoria (`rdo_criado`, `rdo_atualizado` com `{ campos: [...] }`, `rdo_removido`; só ids e nomes de campos, nunca valores), gravada depois da
    escrita, fora da transação, como nos módulos vizinhos (Próximas ações, Obras).
  - "Admin sem acesso à obra = 403" não tem teste: `ObraAccessService` libera toda obra existente para Admin/Master (o 403 vem da política `AdminOrMaster`, Client).
  - Fora do escopo: fotos no RDO (o relatório fotográfico já existe; pós-1.0.0), assinatura, PDF (próxima unidade), tela (builder).
- **Deploy: segurança (`chore/deploy-seguranca`; backend não compilado, sem `dotnet`):**
  - **OpenAPI só em desenvolvimento:** `app.MapOpenApi()` em `Program.cs` passa a ficar dentro de `if (app.Environment.IsDevelopment())`;
    em produção `/openapi/v1.json` responde 404 (não há Swagger UI nem Scalar no projeto). `/healthcheck` intacto. Teste em
    `Security.Tests/Http/OpenApiAmbienteTests.cs` (troca o ambiente com `WithWebHostBuilder(UseEnvironment)`, sem mexer na `ApiFactory`).
  - **Primeiro Master sem `INSERT` manual:** modo `--criar` em `tools/ResetMasterPassword` (`CriarMaster.cs`; `Program.cs` só despacha).
    Escolha: a **lógica** foi extraída para `PrimeiroMasterService` (Application), testável em `Security.Tests`
    (`PrimeiroMasterServiceTests`), porque a ferramenta é um console sem projeto de teste. Reusa `CreateUserRequestValidator`
    (nome ≤150, e-mail ≤255 e formato, `SenhaForte`) e o `PasswordHasherAdapter` do login. Recusa se existir **qualquer** Master (novo
    `IUserRepository.ExisteMasterAsync`, SQL `EXISTS` com cast `::user_role`; `FakeUserRepository` atualizado). Connection string só de
    `ConnectionStrings__Postgres` (sem appsettings neste modo); senha sem eco com confirmação, ou `MASTER_SENHA` sem terminal; nunca por
    argumento. Sem endpoint HTTP. **Sem auditoria:** o reset também não audita (acesso direto ao banco), e `log_auditoria` ficaria sem
    ator; limite aceito, registrado no guia. Corrida entre dois `--criar` simultâneos não é tratada (uso único, por uma pessoa).
    Guia `docs/DEPLOY-RENDER.md` seção 5 reescrita; `INSERT` manual ficou como alternativa.

- **Versão 1.0.0 (preparação, `feat/versao-1-0-0`; backend não compilado na nuvem, sem `dotnet`):** `KhazObras.Api.csproj` ganha
  `<Version>1.0.0</Version>`; `GET /healthcheck` (anônimo, igual) passa a devolver `{ status, database, version }`, com a versão lida de
  `AssemblyInformationalVersionAttribute` sem o sufixo `+commit` (reserva "desconhecida"); nada além da versão é exposto (teste em
  `Security.Tests/Http/HealthcheckVersaoTests.cs`, com conexão de banco falsa). Front: `package.json` em 1.0.0, constante de build
  `__APP_VERSION__` (vite `define`) mostrada como "v1.0.0" no rodapé da sidebar. `CHANGELOG.md` na raiz. Sem SQL e sem mudança de regra
  de acesso. Tag e Release ficam para depois do merge e do deploy.
- **Próximas ações, backend (`feat/proximas-acoes`, SPEC §6 item 3; o SPEC diz só "página própria; era section do dashboard no protótipo"; backend não compilado na nuvem, sem `dotnet`):**
  - **Tabela nova `proximas_acoes` (script `database/schema/011_proximas_acoes.sql`, idempotente, sem seed):** `id` (UUID, `uuid_generate_v4()` como os scripts 001 a 010), `obra_id` (FK `ON DELETE CASCADE`), `descricao TEXT NOT NULL`, `responsavel TEXT`, `prazo DATE`, `status TEXT NOT NULL DEFAULT 'pendente'` com `CHECK (status IN ('pendente','em_andamento','concluida'))`, `created_at`/`updated_at`; índice `(obra_id, status, prazo)`. `status` é TEXT com CHECK (não enum do Postgres), então **não há cast** nos parâmetros. O tamanho das colunas de texto (300 e 120) é regra da API (validator), não do banco.
  - **Pedido do usuário citava `gen_random_uuid()` e "siga o estilo dos scripts 005–010"; os scripts usam `uuid_generate_v4()` (extensão `uuid-ossp` do 001): segui o estilo.** Os dois funcionam no Postgres 16.
  - **`RelogioSaoPaulo` não existe no repositório** (o pedido dizia que sim). O que existe é `TimeProvider` (registrado como singleton em `Program.cs`) mais o offset fixo UTC-3 dentro do `DashboardClienteService`. `ProximaAcaoService` usa o mesmo padrão (`TimeProvider` injetado + `OffsetSaoPaulo`), sem criar uma classe nova; os testes trocam o `TimeProvider` por um relógio fixo, como `DashboardClienteTests`. Se um dia houver uma classe de relógio compartilhada, os dois serviços passam a usá-la (backlog).
  - **`atrasada`** calculada no service (`ProximaAcaoService.CalcularAtrasada`, estática e testada direto): `prazo < hoje (São Paulo)` e `status ≠ concluida`. Prazo = hoje **não** é atrasado; sem prazo nunca é atrasada. Testes de fronteira: 23h30 em São Paulo (já é o dia seguinte em UTC), 00h00 em São Paulo e madrugada UTC.
  - **Acesso:** `AdminOrMaster` em todas as rotas; ordem obra 404 → `EnsureAccessAsync` (`Results.Forbid()`) → parâmetros da query 400 (só na listagem, depois do acesso) → leitura/escrita com `AND obra_id = @ObraId` (atualizar e remover também) → corpo 400 → grava. Ação de outra obra = 404 antes do corpo. Ator do token inexistente = 401 antes de gravar. Sem rota de cliente.
  - **Listagem:** array simples, teto 500 (`LIMIT`), ordem `(status = 'concluida') ASC, prazo ASC NULLS LAST, created_at ASC, id ASC`, tudo no SQL. `busca` (até 150, sem caractere de controle = 400, que um NUL derrubaria o Postgres) literal com `ILIKE ... ESCAPE '\'` em descrição e responsável; `status` (snake_case, sem diferenciar caixa e aparado) inválido = 400; vazio = sem filtro.
  - **PUT é substituição completa** (como Fornecedores e Prestadores): `status` obrigatório, `responsavel` e `prazo` ausentes limpam o campo. **POST:** `status` opcional, padrão `pendente`. Qualquer status pode virar qualquer outro, sem 409 (reabrir uma concluída é permitido). Texto aparado; `responsavel` só com espaços vira `null`; caractere de controle (inclui tab e quebra de linha) = 400 (a descrição é de uma linha).
  - **Prazo no passado é aceito** (registrar algo já vencido é útil); intervalo 2000-01-01 a 2100-12-31. Formato inválido, com hora ou número = 400 no binding (nunca 500).
  - **Enums:** `status` em snake_case no request e PascalCase na resposta (`Pendente|EmAndamento|Concluida`), como Medições e Pipeline.
  - **Auditoria** `proxima_acao_criada/atualizada/removida` (entidade `proxima_acao`, só o id, sem `detalhes`; nunca descrição nem responsável). Aparece em `GET /auditoria/opcoes` automaticamente.
  - **Numeração de scripts:** o backlog do Histórico/Log previa um "script 011" para o índice de `log_auditoria`; passa a ser o **012** (o 011 é este).
  - **Backlog** na lista de lacunas ("Próximas ações").
- **Próximas ações, front (`feat/proximas-acoes`; o SPEC diz só "página própria"; sem captura própria: card "Próximas ações" de `referencia.html` + tabela de Fornecedores/Pipeline):**
  - **Rota e menu:** `/admin/obras/:obraId/proximas-acoes` (Admin e Master; Client cai em `/sem-permissao` pela guarda `ADMIN_ROLES`, sem chamar a API). Item no bloco da obra de `ADMIN_NAV` **logo depois do Dashboard** (o bloco passa a ter 12 itens). Ícone `ListChecks`.
  - **Tela:** KPIs no topo (total, em aberto = pendentes e em andamento, atrasadas, concluídas), calculados no front a partir da lista inteira da obra (mesma chave da lista sem filtros, então é uma só requisição; não mudam com a busca). Card "Ações da obra" com busca (debounce 300 ms, máx. 150), filtro de status, tabela Ação | Responsável | Prazo | Status | Alterar status | Ações. Linha `h-[57px]`, `table-fixed`, descrição e responsável com `truncate` + `title`. Responsável vazio = "—"; prazo vazio = "Sem prazo"; prazo `dd/MM/yyyy` por `formatDateOnly`.
  - **Badge:** Pendente cinza (`neutral`), Em andamento azul (`info`), Concluída verde (`success`); **"Atrasada" vermelho (`danger`) tem prioridade** quando `atrasada` é true (campo da API, a tela não recalcula). Isto diverge do mapa geral de status (onde Pendente é âmbar) por pedido da unidade; registrado aqui.
  - **Trocar status na linha:** `select` ("Status de <descrição>") que reenvia o PUT completo (descrição, responsável e prazo atuais + status novo), como a etapa no Pipeline; sucesso = `Alert` "Status atualizado."; falha (inclusive 404) = `ErroAlert` e a lista é relida.
  - **Diálogos:** criar/editar com RHF + Zod espelhando o validator (descrição obrigatória até 300; responsável até 120; prazo opcional `type=date` entre 2000 e 2100, **passado aceito**; status; caractere de controle recusado) e confirmação de exclusão definitiva. 400 do servidor vai para o campo. Sem toast.
  - **Estados:** carregando (Skeleton), erro (`ErrorState` com código do suporte e "Tentar novamente"), vazio, vazio por filtro ("Limpar filtros"), 403/404/400 pelo `toMensagemErro`. **Aviso (`Alert warning`) quando a lista chega a 500 itens** (teto do backend).
  - **Ordem das linhas:** a da API (concluídas por último, depois prazo crescente); a tela não reordena.
  - **Histórico:** dicionário de `modules/historico/constants.ts` ganhou `proxima_acao_criada/atualizada/removida` e a entidade `proxima_acao` (a varredura "dicionário vs backend" falhava sem eles); a lista de ações do `constants.test.ts` foi atualizada junto.
  - **Testes antigos ajustados (só expectativa de ordem/contagem do menu):** `EstoqueAcesso`, `PrestadoresAcesso`, `NotificarClienteAcesso` e `UsuariosAdminAcesso` (bloco da obra de 11 para 12 itens; índices +1).
- **Histórico/Log, backend (`feat/historico-log`, SPEC §6 item 22; o SPEC diz só "auditoria"; backend não compilado na nuvem, sem `dotnet`):**
  - **Só Master** (`MasterOnly`) nas três rotas; log global, sem obra (nada de `ObraAccessService`). A policy age antes do handler: Admin/Cliente = 403 mesmo com query inválida e sem tocar no repositório (testado com contador de leituras no fake).
  - **Todo filtro no SQL** (`LogAuditoriaRepository`, um `FromWhere` constante para a contagem e para a página; parâmetros nulos desligam o filtro, com cast explícito `::text/::uuid/::timestamptz`). `LEFT JOIN users` selecionando **só `name` e `email`**. A busca (`ILIKE ... ESCAPE '\'`) cobre ação, entidade, nome e e-mail do autor; `PadraoBusca` é público e testado direto.
  - **Datas em UTC** (decisão): `de` = 00:00 UTC do dia (inclusivo); `ate` inclusivo vira "dia seguinte 00:00 UTC, exclusivo" (`created_at < ate+1`). Ano aceito 2000 a 2100 (evita estouro de `DateOnly`). A tela deve avisar que são datas em UTC.
  - **Validação** além da pedida (decisão): `acao`/`entidade`/`busca` com caractere de controle = 400, porque um NUL derrubaria o Postgres com 500; texto vazio ou só espaços = filtro ausente; `userId` que não é GUID = 400 `errors.userId`.
  - **`GET /auditoria/opcoes`**: `SELECT DISTINCT ... ORDER BY ... LIMIT 500/200`. Um segmento contra dois da rota por entidade: não colidem (teste).
  - **Máscara na leitura** (`AuditoriaDetalhesMascara`, Application/Services), aplicada na listagem, na rota por entidade e, por consequência, no histórico do relatório mensal (que lê por `LogAuditoriaService.GetByEntidadeAsync`). Chave que **contém** um termo sensível (senha, password, passwd, hash, token, secret, chave, apikey, accesskey, storagekey, authorization, cpf, cnpj, telefone, phone, celular, email; sem caixa, ignorando tudo que não é letra/dígito) tem o **valor inteiro** trocado por `"***"`, em qualquer nível. JSON ilegível, profundo demais ou de raiz escalar = `null`, nunca texto cru. Valores monetários de `contrato_criado`/`pagamento_registrado` continuam (auditoria financeira, só Master lê).
  - **Revisão dos `RegistrarAsync` existentes (grep):** nenhum grava senha, hash, token, CPF/CNPJ, telefone nem e-mail; os payloads são ids, nomes de campos, status, `role`, `numero`/valores de contrato e pagamento, `quantidade`/`tipo` de estoque e `{ modulos, destinatarios }` de notificação. A máscara é defesa em profundidade.
  - **Contrato mantido:** `GET /auditoria/{entidade}/{id}` segue com `detalhes` como texto (agora mascarado; `null` se ilegível), valida `entidade` (até 100, sem controle = 400 `errors.entidade`) e ganhou desempate `id DESC` no `ORDER BY`.
  - **Plugado** (assinatura nova com `actorUserId`, sem mudar a ordem de checagens nem o contrato HTTP; auditoria **depois** da escrita e fora da transação, padrão do projeto): `obra_criada` (entidade `obra`, sem detalhes), `etapa_criada` e `etapa_atualizada` (entidade `etapa`, `{ obraId }`), `lancamento_criado` (entidade `financeiro_lancamento`, `{ obraId }`, sem valor), `relatorio_fotografico_criado` (entidade `relatorio_fotografico`, `{ obraId }`, sem título). `ObraService` e `EtapaService` passaram a depender de `LogAuditoriaService`; `EtapaAcessoTests` e `EtapaAtualizacaoTests` registram o fake de auditoria.
  - **Backlog:** (a) `POST /auth/login` não audita (volume alto; o ator só existe depois da senha conferida; uma falha de auditoria derrubaria o login); (b) uploads de anexo do financeiro e de foto do relatório fotográfico não auditam (R2 + banco com limpeza em caso de falha: precisa decidir a ordem); (c) `marcar-lida` não audita (ruído); (d) **índice em `created_at`**: a ordenação `created_at DESC, id DESC` não tem índice (só `user_id` e `(entidade, entidade_id)`); criar o próximo script numerado (012, já que o 011 é o de Próximas ações) (`CREATE INDEX idx_log_auditoria_created_at ON log_auditoria (created_at DESC, id DESC)`, idempotente) quando o log passar de dezenas de milhares de linhas; (e) o ator do token que não existe mais em `users` faria a FK de `log_auditoria` falhar (500) nas cinco ações novas, como já ocorre em Financeiro/Fotos/Projetos (usuários só são desativados, nunca apagados); (f) o SQL real (`ILIKE ... ESCAPE`, `LEFT JOIN`, casts `::timestamptz`/`::uuid` com parâmetro nulo, `DISTINCT ... LIMIT`) não é coberto por teste automático (os HTTP usam repositório falso); (g) sem exportação, sem filtro por intervalo de hora e sem busca dentro de `detalhes`; (h) o teste HTTP da rota por entidade com `%01` na URL não foi escrito (depende de como o TestServer decodifica o caminho); a validação é testada direto em `ValidarEntidade`.
- **Pipeline, backend (`feat/pipeline`, SPEC §6 item 18; o SPEC é omisso nos detalhes abaixo):**
  - **Módulo global** (sem obra, sem `ObraAccessService`): `GET/POST /pipeline`, `GET/PUT/DELETE /pipeline/{id}`, todas `AdminOrMaster`. Varredura do módulo: eram só `POST` e `GET`, sem
    id de recurso de obra; nenhum outro código lê a tabela `pipeline` (grep) e nenhuma rota de cliente expõe `valorEstimado`/`probabilidade`.
  - **Etapas fixas na aplicação** (`PipelineEtapas`, Domain): `lead`, `contato`, `proposta`, `negociacao`, `ganho`, `perdido`; a coluna guarda o código em minúsculas (sem script SQL,
    sem `CHECK`). Request em minúsculas (a caixa é ignorada), resposta em PascalCase (padrão do projeto para enums). **Etapa obrigatória** também no POST (sem padrão `lead`: a tela escolhe).
  - **Dado antigo fora da lista:** o GET não quebra e devolve o texto guardado; só aparece sem filtro de etapa; `PUT` com etapa válida corrige. O filtro compara com `lower(etapa_funil)`.
  - **Sem máquina de estados:** qualquer etapa vai para qualquer outra (inclusive voltar), então não há 409; mover é `PUT`.
  - **Etapa × probabilidade livres (decisão):** `ganho` não força 100 e `perdido` não força 0. Forçar esconderia um valor que o usuário digitou e o SPEC não pede; a tela pode sugerir 100/0
    ao mover, mas o backend aceita qualquer valor de 0 a 100. Reabrir se o engenheiro quiser a regra.
  - **Limites:** `valorEstimado` ≥ 0 e ≤ 999.999.999.999,99 (NUMERIC(14,2) = 12 inteiros + 2 casas; **não** 99.999.999.999.999,99, que estouraria a coluna), 2 casas; `probabilidade` 0 a 100, 2 casas;
    nome ≤ 150, aparado, sem caracteres de controle. PUT é substituição completa.
  - **Lista** sem paginação (dezenas de oportunidades), `created_at desc, id desc`; `busca` literal (`ILIKE ... ESCAPE '\'`, escapa `\`, `%`, `_`) só no nome, até 150.
  - **Exclusão definitiva** (nenhuma tabela referencia `pipeline`).
  - **Auditoria** `pipeline_criado/atualizado/removido` (entidade `pipeline`, só o id, sem detalhes); token de usuário inexistente = 401 antes de gravar. Gravada fora da transação (lacuna geral).
  - **Backlog:** o teste HTTP usa repositório falso, então o SQL (`ILIKE ... ESCAPE`, `lower(etapa_funil)`, `RETURNING`) não é coberto por teste automático; sem histórico de mudanças de etapa
    (só a auditoria), sem contato/telefone/observações, sem vínculo da oportunidade ganha com uma obra (1.1; exigiria schema novo).

- **Pipeline, front (`feat/pipeline`, SPEC §6 item 18; o SPEC é omisso nos detalhes abaixo; não há captura de referência, o padrão visual é o de Fornecedores/Estoque):**
  - **Rota e menu:** `/admin/pipeline` dentro do `AdminLayout`, Admin e Master (Client cai em `/sem-permissao` sem chamar a API). Item "Pipeline" em `ADMIN_NAV.empresa` na ordem do SPEC §6:
    Fornecedores (15), **Pipeline (18)**, Gestão de usuários (20), Administração (21). Estoque (16) e Prestadores (17) são por obra e ficam no bloco da obra, então não entram nessa comparação.
  - **Tabela, não colunas por etapa (decisão):** seis colunas de funil em 1280 px deixam ~165 px por coluna (210 de sidebar + 40 de padding), pouco para nome de até 150 caracteres, valor de até
    R$ 999.999.999.999,99 e três ações; a tabela com a etapa como seletor por linha é a mais simples e legível, reaproveita o molde de Fornecedores e dá o filtro por etapa de graça. **Sem arrastar e soltar**
    (acessibilidade e custo). Reabrir se o engenheiro quiser o quadro kanban.
  - **Mover = seletor de etapa na linha** que dispara `PUT` reenviando nome, valor e probabilidade atuais (o PUT é substituição completa: omitir os zera). Os seletores ficam travados durante o movimento;
    falha vira `Alert` acima da tabela (a linha continua onde estava; 404 mostra mensagem e a lista é relida). **Sem regra cruzada** etapa × probabilidade (igual ao backend): mover para Ganho/Perdido não mexe na probabilidade.
  - **Etapa fora das seis** (dado antigo): o seletor mostra o texto cru como opção desabilitada "<texto> (antiga)" (rótulo curto para caber na coluna Etapa de 176 px) e escolher uma etapa válida corrige; no formulário de edição o campo etapa abre vazio e obriga a escolher.
    Não há coluna "Outras" (a tabela já mostra a linha). Só aparece sem filtro de etapa (o backend não a devolve com filtro).
  - **Indicadores** (do funil inteiro, sem busca/filtro, mesma chave da lista sem filtros = uma só requisição): "Oportunidades em aberto" (lead, contato, proposta, negociação), "Valor em aberto" (soma de `valorEstimado`
    dessas em centavos inteiros; sem valor não entra) e "Ganhas" (contagem). **Probabilidade ponderada NÃO entra** (fórmula a confirmar com o engenheiro). Etapa desconhecida não conta em nenhum.
  - **Filtros:** busca por nome (debounce 300 ms, `?busca=` nunca vazio, máx. 150) e etapa (`?etapa=` só quando escolhida); "Limpar busca" zera os dois.
  - **Formulário** (RHF + Zod espelhando o validator): nome obrigatório ≤150 sem controle; valor opcional ≥0, 2 casas, ≤ 999.999.999.999,99; probabilidade opcional 0 a 100, 2 casas; vírgula ou ponto decimal (`parseDecimal`),
    sem separador de milhar; etapa por `NativeSelect` (nova começa em Lead). Vazio vai como `null`. Erros 400 em PascalCase mapeados por campo. Remoção definitiva com confirmação.
  - **Cache:** chave `['pipeline', filtros]`; toda mutação invalida o prefixo `['pipeline']` (também em falha, para refletir o servidor).
  - **Mock de captura:** `frontend/e2e/mocks/pipeline.json` (10 oportunidades: nome longo, valor vazio, valor no limite, valor 0, etapa "Em análise" desconhecida, todas as seis etapas). O mock ignora a query: não serve para ver o filtro.
  - **Backlog:** quadro kanban com arrastar e soltar, probabilidade ponderada, sugestão de 100/0 ao mover para Ganho/Perdido, vínculo da oportunidade ganha com uma obra (1.1).

- **Prestadores, backend (`feat/prestadores`, SPEC §6 item 17 e §9; o SPEC é omisso nos detalhes abaixo):**
  - **Por obra, rotas aninhadas** em `/obras/{obraId}/prestadores[/{id}]` (GET lista, GET, POST, PUT, DELETE), todas `AdminOrMaster`. Ordem em todas:
    obra 404 → `EnsureAccessAsync` (403, `Results.Forbid()`) → registro com `AND obra_id = @ObraId` (id de outra obra = 404) → corpo 400 → grava.
    Hoje `ObraAccessService` libera toda obra existente a Admin/Master, então não há teste de "Admin sem acesso" (o teste do módulo registra isso).
  - **Rotas planas removidas** (`POST /prestadores`, `GET /prestadores/{id}`): sem consumidor (grep no front e nos testes), e não podiam ficar sem checagem de obra.
    `obraId` do corpo deixou de existir (o corpo só tem `nome`, `funcao`, `valorContrato`; se vier, é ignorado).
  - **Lista sem paginação** (dezenas por obra), ordenada por nome, `?busca=` literal (ILIKE com escape de `%` e `_`) em nome e função, até 150 caracteres.
  - **Validação:** nome ≤ 150 obrigatório; função ≤ 100; sem caracteres de controle; texto aparado, vazio vira `null`; `valorContrato` ≥ 0, ≤ 999.999.999.999,99 e até 2 casas.
    PUT é substituição completa (omitido vira `null`).
  - **Exclusão definitiva** (nenhuma tabela referencia `prestadores`); quando a 1.1 criar pagamentos por prestador com FK, remover com vínculo deve virar 409.
  - **`valorContrato` é interno** (regra 7): nenhuma rota de cliente expõe prestadores; o DTO só sai em rotas Admin/Master.
  - **Auditoria** `prestador_criado/atualizado/removido` (entidade `prestador`, só o id, sem detalhes); token de usuário inexistente = 401 antes de gravar. Gravada fora da transação (lacuna geral).
  - **Backlog:** o teste HTTP usa repositório falso, então o SQL (`obra_id` no WHERE, `ILIKE ... ESCAPE`) não é coberto por teste automático (integração com Postgres, item transversal).
  - **Alerta para a unidade 16 (Estoque):** resolvido em `feat/estoque` (ver a decisão abaixo).

- **Estoque, backend (`feat/estoque`, SPEC §6 item 16 e §9; o SPEC é omisso nos detalhes abaixo):**
  - **Por obra, rotas aninhadas** em `/obras/{obraId}/estoque/itens[/{itemId}[/movimentacoes]]`, todas `AdminOrMaster`, na ordem: obra 404 → `EnsureAccessAsync`
    (403) → item com `AND obra_id = @ObraId` (outra obra = 404) → corpo 400 → saldo/vínculo 409 → grava. A movimentação não tem `obra_id`: toda consulta junta com o item.
  - **Rotas planas removidas** (`POST /estoque/itens`, `POST /estoque/itens/{id}/movimentacoes`): sem consumidor (grep no front e nos testes, só a lista de autorização).
  - **Sem quantidade inicial:** o saldo nasce 0 e só muda por movimentação (uma única fonte de verdade). Quem quer saldo inicial registra uma entrada; `quantidadeInicial` no corpo é ignorada.
  - **Movimentação + saldo na mesma conexão e transação**, com `UPDATE ... SET quantidade_atual = quantidade_atual + @Delta ... AND quantidade_atual + @Delta >= 0 RETURNING`:
    o UPDATE trava a linha, então duas saídas simultâneas não estouram o saldo. Saída acima do saldo = **409** (nada gravado); entrada que passa de `NUMERIC(12,2)` = 409 (SQLSTATE 22003 tratado).
  - **Resposta do POST de movimentação:** `201 { movimentacao, quantidadeAtual }` (o front atualiza o saldo sem reler o item).
  - **Data** de hoje (UTC) para trás, mínimo 2000-01-01; futura = 400. `quantidade` > 0, até 9.999.999.999,99, 2 casas. `tipo` `entrada|saida` (sem diferenciar caixa); resposta em PascalCase.
  - **Remoção:** item sem movimentações = 204; com movimentações = 409 (a FK é `ON DELETE CASCADE` e apagaria o histórico). `SELECT ... FOR UPDATE` do item na mesma transação evita corrida com uma movimentação nova.
  - **Movimentações imutáveis** (sem PUT/DELETE). **Histórico** limitado às 500 mais recentes (sem paginação).
  - **Unidade** é texto livre até 20 caracteres (sem enum); nome até 150; aparados; sem caracteres de controle.
  - **Auditoria** `estoque_item_criado/atualizado/removido` (entidade `estoque_item`, só o id) e `estoque_movimentacao_registrada` (entidade `estoque_movimentacao`; `detalhes` só com `{ tipo, quantidade }`).
    Token de usuário inexistente = 401 antes de gravar. Gravada fora da transação (lacuna geral).
  - **Backlog:** os testes HTTP usam repositório falso: o SQL (guarda de saldo, `FOR UPDATE`, `ILIKE ... ESCAPE`, junção com o item) e a corrida de saídas simultâneas só são provados com Postgres de verdade
    (integração, item transversal). Sem estoque mínimo/alertas, custo unitário, vínculo com fornecedor, transferência entre obras (1.1).

- **Prestadores, front (`feat/prestadores`, SPEC §6 item 17; o SPEC é omisso nos detalhes abaixo; não há captura de referência, o padrão visual é o de Fornecedores):**
  - **Escopo:** `modules/prestadores`, rota `/admin/obras/:obraId/prestadores` dentro do `AdminLayout` (Admin e Master; Cliente cai em `/sem-permissao`). `obraId`
    vem de `useParams`; todas as chamadas são `/obras/{obraId}/prestadores[/{id}]`. Tipos em `src/interfaces/prestadores.ts`. Só o cadastro (nome, função, valor).
  - **Rota e menu (`routes/AppRoutes.tsx`, `layouts/navigation.ts`):** item "Prestadores" (ícone `HardHat`) no **fim do bloco da obra** (10º item), porque o backend é por obra; a ordem relativa do SPEC (17 depois de 14)
    é mantida. Os testes de menu de Notificar cliente e Gestão de usuários que contavam 9 itens foram ajustados (spec mudou).
  - **Cartão "Total contratado":** soma de `valorContrato` da lista **inteira da obra** (sem busca; mesma chave da lista sem filtros, uma só requisição), então
    o total não muda ao buscar. Prestador sem valor não entra; o texto abaixo é "N prestadores" (todos os da lista, com ou sem valor). A soma é feita em
    centavos inteiros só para exibição (o backend não devolve total; regra de negócio com dinheiro continua no servidor).
  - **Busca:** texto com debounce de 300 ms enviado como `?busca=` já aparado; nunca `?busca=` vazio; lista anterior fica na tela enquanto a nova carrega.
    Chaves: `['obra', obraId, 'prestadores', filtros]`; toda mutação invalida o prefixo da obra.
  - **Formulário (RHF + Zod):** nome obrigatório ≤ 150; função ≤ 100; valor opcional, ≥ 0, ≤ 999.999.999.999,99, até 2 casas, vírgula ou ponto (`utils/decimal`),
    **sem separador de milhar** (ex.: `15000,50`); sem caracteres de controle; vazio vira `null`. PUT manda os três campos a partir do registro da lista.
    400 por campo (chaves PascalCase do servidor) vai ao campo, com foco no primeiro; 404 ao editar/remover mostra mensagem e a lista é relida (`onSettled`).
  - **Remover:** confirmação com aviso de exclusão definitiva (sem "inativar": não existe status). Sucesso como `Alert variant="success"` (sem toast).
  - **Obra inexistente/sem acesso (404/403 ao listar):** `Alert` de erro com "Obra não encontrada ou sem acesso para o seu perfil." e link "Voltar às obras"
    (`/admin`); o "← Minhas obras" do shell continua visível. Outros erros usam `ErrorState` (código de suporte nos 500, "Tentar novamente").
  - **Mock de captura:** `frontend/e2e/mocks/prestadores.json` (7 prestadores: nome e função longos, um sem função e sem valor, um sem valor com função, um valor de R$ 1,25 mi;
    POST/PUT/DELETE). O capturador casa só o caminho, então o mesmo mock serve com e sem `?busca=`. O shell não chama a API, então não há mocks da obra.
  - **Para o tester cobrir:** soma do cartão (nulos fora, singular/plural, não muda com a busca), busca com debounce e `?busca=` (nunca vazio), estados (carregando,
    vazio com botão, vazio por busca com "Limpar busca", erro com código de suporte, 404/403 da obra com link), criar/editar (PUT completo, vazio = `null`, vírgula
    e ponto, 3 casas e negativo recusados, limites), 400 por campo, 404 ao editar/remover, confirmação de remoção, foco devolvido ao gatilho, Client barrado, menu
    (10 itens) e o `obraId` da rota em todas as chamadas.

- **Estoque, front (`feat/estoque`, SPEC §6 item 16; o SPEC é omisso nos detalhes abaixo; não há captura de referência, o padrão visual é o de Prestadores):**
  - **Escopo:** `modules/estoque`, rota `/admin/obras/:obraId/estoque` dentro do `AdminLayout` (Admin e Master; Cliente cai em `/sem-permissao`). `obraId` vem de
    `useParams`; todas as chamadas são `/obras/{obraId}/estoque/itens[/{itemId}[/movimentacoes]]`, com `encodeURIComponent` em `obraId` e ids no `api.ts` (o módulo
    já nasce codificando; ver backlog de segurança). Tipos em `src/interfaces/estoque.ts`. Nenhum import de outro módulo.
  - **Menu (`layouts/navigation.ts`):** item "Estoque" (ícone `Package`) no bloco da obra, **antes de Prestadores** (SPEC §6: 16 antes de 17); Prestadores continua o
    último, agora o 11º item. Testes de menu de Notificar cliente, Gestão de usuários e Prestadores (unitário e e2e) que contavam 10 itens foram ajustados (spec mudou).
  - **Cartão "Itens em estoque":** contagem da lista inteira da obra (sem busca; mesma chave da lista sem filtros), não encolhe ao buscar.
  - **Tabela:** Item (trunca com `title`), Unidade, Quantidade atual (à direita, `formatQuantity` pt-BR, "0" quando zero) e quatro ações (Registrar movimentação,
    Histórico, Editar, Remover; coluna fixa de 26rem, nome com `aria-label` por item). Busca com debounce de 300 ms enviada como `?busca=` já aparada (nunca vazia).
  - **Item (RHF + Zod):** nome obrigatório ≤ 150; unidade obrigatória ≤ 20, **texto livre** com sugestões em `datalist` (un, kg, m, m², m³, saco, lata, barra, caixa);
    aparados; sem caracteres de controle. **O saldo não é editável** (nem na criação: nasce 0, com texto orientando a registrar uma entrada). Mensagem de sucesso da
    criação: "Item adicionado. Registre uma entrada para lançar o saldo."
  - **Movimentação:** tipo (`NativeSelect` Entrada/Saída; não há `radio-group` no projeto e o select nativo é acessível), quantidade (> 0, ≤ 9.999.999.999,99, até 2
    casas, vírgula ou ponto, sem milhar), data (`type="date"`, padrão hoje no fuso local, mín. 2000-01-01, sem futuro). Mostra o **saldo atual** do item no diálogo
    (lido da lista em cache, então se atualiza depois de um 409). Sucesso: o saldo da resposta (`quantidadeAtual`) é gravado direto nas listas em cache
    (`setQueriesData`), em seguida todo o prefixo `['obra', obraId, 'estoque']` é invalidado (listas e históricos), o diálogo fecha e um `Alert` mostra
    "Entrada registrada. Saldo: X un". **409** (saída acima do saldo ou saldo no limite) vai no campo quantidade com a mensagem da API; 400 por campo (chaves
    PascalCase); 404 do item mostra mensagem no diálogo e a lista é relida.
  - **Histórico:** diálogo somente leitura com data, tipo (`Badge` com texto: Entrada = `success`, Saída = `warning`; texto sempre acompanha a cor) e quantidade com
    sinal (+/−) e unidade, na ordem do backend (data desc). Aviso "Mostrando as 500 mais recentes." quando a lista chega a 500. Carregando/vazio/erro (com "Tentar
    novamente"/404). Texto explica: sem edição nem estorno; "para corrigir, registre a movimentação oposta". Chave `['obra', obraId, 'estoque', 'itens', itemId, 'movimentacoes']`.
  - **Remover:** confirmação definitiva; **409** (item com movimentações) mostra a mensagem da API dentro do diálogo, que continua aberto; 404 mostra mensagem e a
    lista é relida (`onSettled`). O texto da confirmação já avisa que itens com histórico não podem ser removidos.
  - **Obra inexistente/sem acesso (404/403 ao listar):** igual a Prestadores (Alert + link "Voltar às obras"). Sem toast: sucesso é `Alert variant="success"`.
  - **Mock de captura:** `frontend/e2e/mocks/estoque.json` (8 itens: nome longo, saldo zero, saldo no limite 9.999.999.999,99, unidades variadas; lista, POST/PUT/DELETE do
    item, GET/POST de movimentações). O capturador casa só o caminho: o mesmo mock serve com e sem `?busca=`.
  - **Para o tester cobrir:** cartão (contagem, não muda com a busca), busca com debounce e `?busca=` nunca vazio, estados (carregando, vazio com botão, vazio por
    busca com "Limpar busca", erro com código de suporte, 404/403 da obra), criar/editar (sem saldo no corpo, unidade livre, limites 150/20, controle), movimentação
    (corpo `tipo` snake_case, vírgula e ponto, 3 casas/zero/negativo/limite recusados, data futura e anterior a 2000 recusadas, saldo no diálogo, Alert com saldo,
    lista atualizada com o saldo da resposta), 409 no campo quantidade, 400 por campo, 404 do item, histórico (ordem, badge com texto, sinal, aviso de 500, vazio,
    erro com retry), remover (409 dentro do diálogo, 404), foco devolvido ao gatilho em todos os diálogos, Client barrado, menu (11 itens, Estoque antes de
    Prestadores) e `obraId`/ids codificados nas chamadas.

- **Fornecedores, front (`feat/fornecedores`, SPEC §6 item 15; o SPEC é omisso nos detalhes abaixo):**
  - **Escopo:** `modules/fornecedores`, rota `/admin/fornecedores` (Admin e Master, só a guarda do `AdminLayout`; Cliente cai em `/sem-permissao`).
    Só o cadastro: sem pedidos, NFs, último pedido, total pago nem aba Prestadores (não existem no backend). Cartão-resumo único, "Fornecedores ativos".
  - **Menu:** item "Fornecedores" (ícone `Truck`) em `ADMIN_NAV.empresa`, primeiro do bloco (SPEC §6: 15 antes de 20 e 21), sem `roles`. O teste de menu de
    Gestão de usuários que listava os itens da empresa foi ajustado (spec mudou).
  - **Filtros (todos no servidor):** busca com debounce de 300 ms (`useValorComAtraso`, em `src/hooks`) enviada como `?busca=` já aparada; situação
    Todos/Ativos/Inativos (padrão **Todos**; `todos` omite `ativo`, nunca se envia `?ativo=` nem `?busca=` vazios); categoria. Lista anterior fica na
    tela enquanto a nova carrega (`keepPreviousData`).
  - **Categoria do filtro = select** com as categorias já usadas no cadastro inteiro (sem repetir, ignorando caixa) + "Todas". Para as opções não
    encolherem quando a lista está filtrada, e para o cartão contar o cadastro todo, ambos vêm da lista **sem filtros** (`useResumoFornecedores`, mesma
    chave `['fornecedores', {}]` da lista sem filtros: uma só requisição). Chaves: `['fornecedores', filtros]`; toda mutação invalida o prefixo.
    No formulário, categoria é campo de texto livre com `datalist` das categorias existentes.
  - **Formulário (RHF + Zod):** nome obrigatório ≤ 150; CNPJ/CPF 11 ou 14 dígitos com/sem `.-/` e espaço, ≤ 20; contato ≤ 150; categoria ≤ 100; sem
    caracteres de controle; vazio vira `null`. "Situação" (select Ativo/Inativo) vai como `ativo` booleano: **ativar/desativar é só pelo formulário**, nunca
    ação de linha (evita a corrida de sobrescrita do PUT completo; o PUT usa o registro da lista e manda todos os campos). 400 por campo vai ao campo
    (foco no primeiro); **409 aparece no campo CNPJ/CPF** com a mensagem da API; 404 em editar/remover mostra mensagem e a lista é relida (`onSettled`).
  - **Remover:** confirmação com aviso de exclusão definitiva e sugestão de usar "Inativo". Sucesso como `Alert variant="success"` (sem toast).
  - **Reuso:** `temCaractereDeControle` e a regra de CNPJ/CPF (`documentoPlausivel`) subiram de `modules/administracao` para `src/utils/documento.ts`
    (sem mudar comportamento; empresa e equipe importam de lá).
  - **Mock de captura:** `frontend/e2e/mocks/fornecedores.json` (7 fornecedores: nome e contato longos, um sem categoria/contato/CNPJ, um inativo). O
    capturador casa só o caminho, então o mesmo mock serve com e sem query.
  - **Base nova:** `src/hooks/useValorComAtraso.ts` (debounce genérico) e `src/interfaces/fornecedores.ts`.
  - **Para o tester cobrir:** busca com debounce e query (`?busca=`), `todos` sem `ativo`, categoria, estados (carregando/vazio/vazio por filtro/erro com
    código de suporte), criar/editar (PUT completo com todos os campos, vazio = `null`), ativar/desativar pelo formulário, 400 por campo, 409 no campo
    CNPJ/CPF, 404 ao editar/remover, remoção com confirmação, foco devolvido ao gatilho, Client barrado, menu (ordem Fornecedores, Gestão de usuários,
    Administração) e `utils/documento.ts`.
  - **Pendências:** nenhum componente novo de `ui/` (select nativo, input e dialog já existiam).

- **Administração, front (`feat/administracao`, SPEC §6 item 21; o SPEC é omisso nos detalhes abaixo):**
  - **Escopo:** `modules/administracao`, rota `/admin/administracao` (Admin e Master, sem guarda extra além do `AdminLayout`; Cliente cai em
    `/sem-permissao`). Duas abas (`Tabs`): **Empresa** (dados da empresa + "Equipe / colaboradores fixos") e **Segurança** ("Alterar minha
    senha"). Fornecedores e Tabela de preços do protótipo (`admin.png`) são outras unidades e não entram. O Radix desmonta a aba inativa, então
    sair da aba Segurança descarta as senhas digitadas.
  - **Menu:** item "Administração" (ícone `Settings`) em `ADMIN_NAV.empresa`, sem `roles`. Consequência: o bloco verde da empresa passa a
    aparecer também para o Admin (só com "Administração"); o teste de acesso de Gestão de usuários que dizia "Admin não vê o bloco" foi ajustado.
  - **Sem biblioteca de toast:** "toast de sucesso" virou `Alert variant="success" role="status"` na própria seção (mesmo padrão de Gestão de
    usuários). Uma só mensagem por seção, limpa na próxima ação.
  - **Empresa:** RHF + Zod espelhando o validator (nome obrigatório ≤ 150; CNPJ/CPF 11 ou 14 dígitos com/sem `.-/` e espaço, ≤ 20 caracteres, sem
    dígito verificador; engenheiro ≤ 150; CREA ≤ 30; telefone ≤ 30; e-mail ≤ 255; endereço ≤ 300; sem caracteres de controle). Vazio vai como `null`.
    `GET /empresa` com `updatedAt == null` mostra aviso informativo ("ainda não foram cadastrados") e o formulário vazio, não erro. Depois do PUT
    o cache `['empresa']` recebe a resposta (`setQueryData`) e o formulário é reiniciado com ela. 400 por campo (`Nome`, `CnpjCpf`...) vai ao campo.
  - **Equipe:** tabela `table-fixed` (Nome, Função, Contato, Valor diária (R$), Status, Ações), diálogo de criar/editar (`useDevolverFoco`) e
    confirmação antes de remover (exclusão definitiva). `valorDiaria` é custo interno (só Admin/Master; nenhuma rota de cliente devolve o DTO);
    mostrado em R$ pt-BR, e `null` vira "—". O campo aceita vírgula ou ponto com até 2 casas (reaproveita `utils/decimal`) e vai como número. Request
    `ativo|inativo`, resposta `Ativo|Inativo`, com mapas separados em `constants.ts`. 404 em editar/remover mostra mensagem e a lista é relida
    (`onSettled`). Chaves: `['empresa']`, `['equipe']`.
  - **Troca de senha:** `POST /users/me/senha`; confirmação só no front. Regra da senha subiu para a base (`utils/senha.ts`; `usuarioForm` reexporta
    `errosDeSenha`). Nova ≠ atual no front (o backend também recusa). 400 `{ message: "Senha atual incorreta." }` (sem `errors`) vira erro no campo
    "Senha atual" com foco nele; **nunca desloga** (só o 401 genérico do `apiClient` desloga). 403 (conta inativa) mostra mensagem própria.
    `autoComplete` `current-password` / `new-password`; campos `type="password"` com botão mostrar/ocultar (`SenhaInput`). Senhas só no estado do
    formulário, zeradas no sucesso; `useTrocarSenha` usa `gcTime: 0` para o cache de mutações não reter `variables` (as senhas). Aviso honesto:
    sessões já abertas continuam válidas até expirarem (JWT 8h sem revogação, lacuna aceita).
  - **Mock de captura:** `frontend/e2e/mocks/administracao.json` (empresa preenchida, 3 colaboradores incl. nome longo e campos nulos).
  - **Backlog:** categorias (CRUD) ficou fora da 1.0.0; sem busca/paginação na equipe (array puro no backend); sem forçar logout nas outras sessões.
  - **Decisão confirmada pelo usuário (15/12):** o Client PODE trocar a própria senha em `POST /users/me/senha` (id do token, sempre com a senha atual).
    Registrado na regra 6 do CLAUDE.md, no item 8 do `frontend/CLAUDE.md`, no SPEC §3 e no API.md. A tela do cliente para isso NÃO existe na 1.0.0 (só a API).
    Lacuna aceita no V1: sem rate limit também nesta rota.
  - **Correções da revisão (15/12, builder):** aviso de sessões abertas com `role="status"` (era `alert`); foco da aba em `Tabs` com indicador cheio
    (`ring-ring` + `border-ring`, sem o halo a 50%); `Email`/`CnpjCpf` de `PUT /empresa` recusam caracteres de controle (pontuação do documento só com espaço
    literal, `\z` no lugar de `$`; espelhado em `empresaForm.ts`); teto de 256 caracteres da senha em `SenhaRegras.SenhaForte()` (vale para `POST /users` e troca,
    espelhado em `utils/senha.ts`); senha atual incorreta audita `senha_alteracao_falhou` (sem detalhes); `PUT /empresa` com token de usuário inexistente = 401 antes do upsert.
    **Backend não compilado nem testado (sem `dotnet` na nuvem): rodar `dotnet build` + `dotnet test` no Mac.**

- **Histórico/Log, front (`feat/historico-log`, SPEC §6 item 22; o SPEC diz só "auditoria" e não há referência visual, então segue Gestão de usuários e Pipeline):**
  - **Escopo:** `modules/historico`, rota `/admin/historico` dentro do `AdminLayout` com `ProtectedRoute allow={MASTER_ROLES}` (Admin e Cliente vão para
    `/sem-permissao` sem chamar a API; o backend também exige `MasterOnly`). Item "Histórico" (ícone `History`, `roles: MASTER_ROLES`) no fim de
    `ADMIN_NAV.empresa`, depois de Administração (ordem do SPEC: 20, 21, 22). **Somente leitura: nenhuma escrita.** Consome `GET /auditoria` e `GET /auditoria/opcoes`.
  - **Tabela:** `table-fixed` (Data e hora, Quem, Ação, Entidade, Detalhes), `pageSize` fixo em 20, `Pagination` existente, `keepPreviousData` com botões
    travados enquanto a próxima página carrega (`aria-busy`). Altura de linha uniforme de 57px (`h-[57px]`; "Sistema" e "Usuário removido" igual às de nome + e-mail). Data/hora `dd/MM/yyyy HH:mm` no **fuso do navegador** (`formatDateTime`). Quem: nome + e-mail;
    `userId` nulo = "Sistema"; `userId` com `usuarioNome` nulo = "Usuário removido" (ambos em tom secundário). Ação e entidade em português; código desconhecido
    aparece cru (`Object.hasOwn`, nunca herda do protótipo). Dicionários em `constants.ts` (`ACAO_LABEL`, `ENTIDADE_LABEL`), montados com o grep de todos os
    `RegistrarAsync` do backend (inclui `obra_criada`, `etapa_criada/atualizada`, `lancamento_criado`, `relatorio_fotografico_criado`, `senha_alterada` e
    `senha_alteracao_falhou`); ação nova do backend sem rótulo cai no código cru, sem quebrar.
  - **Detalhes:** botão "Ver detalhes" abre diálogo somente leitura (`useDevolverFoco`) com quem, ação, entidade (código cru junto quando traduzido), ID da
    entidade, ID do registro e `detalhes` em pares rótulo/valor (`detalhes.ts` monta a árvore; `DetalhesArvore` renderiza). Objeto aninhado recuado, lista de
    escalares como itens, `"***"` = selo "Oculto" (nunca tenta exibir), `null`/`{}` = "Sem detalhes registrados". Profundidade máxima 6 níveis (além disso
    "Conteúdo omitido") e 100 itens por nível. A coluna de rótulos (9rem) encolhe 17px por nível aninhado (prop `nivel`), para os valores ficarem no mesmo x em
    todos os níveis. Rótulo (`<dt>`) e valor longos sem espaço quebram dentro da própria coluna (`min-w-0 break-words`), sem vazar nem sobrepor o valor
    nem passar da borda do diálogo; o mock de captura `e2e/mocks/historico.json` traz um registro profundo (até "Conteúdo omitido") e um com chave/valor de 60+
    caracteres sem espaço. Tudo é texto React (sem `dangerouslySetInnerHTML`). Rótulos para chaves conhecidas (`obraId` → "Obra"...); chave
    desconhecida aparece como veio. **Escolha de escopo:** `valor` e `valorContratado` (auditoria financeira, o backend as mantém visíveis) saem em R$; status
    (`pending_approval`...) e perfil têm texto em português (mapa `DETALHE_VALOR_LABEL`).
  - **Filtros:** busca (debounce 300 ms, aparada, máx. 150), selects de ação e entidade alimentados por `/auditoria/opcoes` (valor = código, rótulo em
    português, em ordem alfabética do rótulo), período `De`/`Até` (`type="date"`, 2000 a 2100). Nenhum parâmetro vazio vai na query. Qualquer filtro volta à
    página 0 (a página guarda a chave dos filtros em que foi escolhida; sem `useEffect`). **`Até` anterior a `De` (ou ano fora de 2000–2100) = erro no campo
    antes de chamar a API** (`enabled: false`) e a tabela não mostra resultado. Dica fixa: "O período usa o dia em UTC; a tabela mostra o horário do seu
    navegador." Um único botão "Limpar filtros", visível enquanto houver filtro (inclusive no vazio por filtro). **Sem filtro por autor** (`userId` fica para a 1.1).
  - **Estados:** carregando (skeleton com os filtros montados), vazio, vazio por filtro, erro 500 com código de suporte e "Tentar novamente", 403 (`Alert`, sem
    nova tentativa), 400 (`busca`/`de`/`ate` no campo; o resto, como `paginacao`, em alerta geral, sem herdar do protótipo). **Falha em `/auditoria/opcoes` não
    bloqueia:** os selects ficam só com "Todas" e um `Alert` de aviso explica.
  - **Chaves:** `['auditoria', 'lista', filtros, pageIndex, 20]` e `['auditoria', 'opcoes']`. Tipos em `src/interfaces/auditoria.ts`. Nenhum import de outro módulo.
  - **Mock de captura:** `frontend/e2e/mocks/historico.json` (15 registros de 47: sem autor, usuário removido, ação e entidade desconhecidas, detalhes nulo/vazio/
    aninhado/com `"***"`, nome e e-mail muito longos, datas variadas; filtros ignorados). Capturar com `--role Master`, rota `/admin/historico`.
  - **Teste existente ajustado:** `UsuariosAdminAcesso.test.tsx` (lista de `ADMIN_NAV.empresa` ganhou o "Histórico", só Master).
  - **Backlog:** filtro por autor (`userId`), exportação, paginação por cursor se o log crescer muito (ver backlog do backend sobre o índice em `created_at`).
- **Obras admin, backend (20/12, `feat/obras-admin`, sem script SQL, backend NÃO compilado: `dotnet build` + `dotnet test` no Mac):** `PUT /obras/{id}` novo; `POST /obras`,
  `GET /obras` e `GET /obras/{id}` revisados. Campos reais da tabela `obras` (schema 002): `nome` (150), `endereco` (255, opcional), `valor_contratado` (`NUMERIC(14,2)`),
  `data_inicio` e `data_previsao_termino` (opcionais) e `status` (`obra_status`: `em_andamento`, `concluida`, `pausada`). **Não existia campo de cliente/dono da obra** (atualizado em 21/12: agora existe o texto livre `clienteNome`, ver "Cliente na obra, backend"): o vínculo
  de acesso com o cliente é `user_obra` (tela Usuários) e continua sendo. Todos os 5 campos acima são editáveis.
  - **`POST /obras`** (`AdminOrMaster`). Corpo: `{ nome, endereco?, valorContratado, dataInicio?, dataPrevisaoTermino? }` (camelCase; datas `yyyy-MM-dd`). A obra nasce
    `EmAndamento` (não há `status` no corpo). **201** + header `Location: /obras/{id}` + corpo da obra. Erros: **400** `{ errors: { campo: [...] } }`, **401** (sem token ou usuário
    do token inexistente; nada gravado), **403** (Client, sem corpo).
  - **`PUT /obras/{id}`** (`AdminOrMaster`). Corpo (substituição completa; opcional omitido = `null`): `{ nome, endereco?, valorContratado, dataInicio?, dataPrevisaoTermino?, status }`
    com **`status` obrigatório em snake_case** (`em_andamento` | `concluida` | `pausada`; PascalCase ou outro texto = 400 no campo `status`). **200** + obra atualizada. Ordem:
    obra inexistente **404** (antes do corpo) → sem acesso **403** (Client, inclusive obra alheia/inexistente, sem corpo) → **400** → grava → auditoria. **401** sem token ou ator inexistente.
  - **Resposta (POST, PUT, GET `/obras/{id}` e itens de `GET /obras`):** `{ id, nome, endereco, valorContratado, dataInicio, dataPrevisaoTermino, status, createdAt }`, com `status` em
    **PascalCase** (`EmAndamento` | `Concluida` | `Pausada`): o formulário deve mapear PascalCase (leitura) ↔ snake_case (escrita). Sem `updatedAt` na resposta.
  - **Validação (espelhar no Zod):** `nome` obrigatório 1..150; `endereco` até 255; `valorContratado` > 0, até 12 inteiros e 2 decimais (máx. 999.999.999.999,99); `dataPrevisaoTermino` >= `dataInicio`
    quando as duas existem (igual é aceito); `nome` e `endereco` sem caracteres de controle; `status` obrigatório só no PUT.
  - **Decisões onde o SPEC foi omisso:** (1) **reduzir `valorContratado` abaixo do já medido NÃO é bloqueado** (sem 409): `valorRestante` do dashboard do cliente já documenta que pode ser
    negativo, e margem/SPI/CPI recalculam; a tela deve **avisar** ("o valor é menor que o já medido") antes de salvar. Os contratos (`contratos.valor_contratado`) são outra tabela e não mudam.
    (2) Qualquer transição de status é aceita (inclusive reabrir uma obra `concluida`); mudar o status **não apaga nem altera nada** nos módulos da obra. (3) **Sem exclusão de obra**
    (`DELETE /obras/{id}` não existe; apagaria em cascata etapas, medições, financeiro, arquivos): fora da 1.0.0; para encerrar, `concluida`/`pausada`. (4) Auditoria `obra_atualizada`
    grava só os NOMES dos campos alterados (`{"campos":["nome","status"]}`), nunca os valores. (5) Usuário do token inexistente = 401 antes de gravar (a FK de `log_auditoria.user_id`
    quebraria depois do `INSERT`/`UPDATE`).
  - **Achados preexistentes corrigidos junto (varredura do módulo):** `GET /obras` aceitava `pageIndex` negativo/`pageSize` 0 ou enorme (500 no Postgres): agora **400** `{ message }` para todos os perfis
    (`pageSize` 1..100; o front já usa 50 e 100); a lista do **Client** fazia N+1 e ignorava `pageIndex`/`pageSize` (`{ pageIndex: 0, pageSize: <qtd> }`): agora é um JOIN com `user_obra`
    no SQL, paginado como a do admin, mais nova primeiro; `POST /obras` sem limite de `endereco` (255) nem de `valorContratado` (acima de `NUMERIC(14,2)` = 500 no Postgres) e sem recusar
    caractere de controle (NUL = 500); `POST /obras` com usuário do token inexistente gravava a obra e quebrava na auditoria (500): agora 401 antes de gravar. `GET /obras/{id}` e a
    leitura do cliente já seguiam o padrão (acesso antes da leitura; Client em obra alheia/inexistente = 403 igual, sem vazar).
  - **Testes:** `Http/ObrasAdminTests.cs` (401, 403 do Client em obra própria/alheia/inexistente sem vazar nome, 404 antes do corpo, 200 Admin e Master, 19 corpos inválidos, isolamento A × B,
    auditoria só com nomes de campos, ator inexistente, GET do cliente filtrado no SQL, paginação 400, reflexão: `ObraResponse` sem custo/margem), `ObraValidatorTests.cs`, rotas nas duas listas de
    `WriteEndpointsAuthorizationTests`. `AuditoriaAdminTests` agora semeia o ator (o POST confere que o usuário existe). Contrato completo em `backend/docs/API.md` (Módulo Obras).
  - **Para a tela (A1, entregue: ver "Obras admin, front" abaixo):** botão "Nova obra" (formulário sem status) e "Editar obra" (formulário com status e aviso do valor reduzido) no hub admin; invalidar `['obras', ...]` e
    `obrasSeletorKey` após salvar; 400 do servidor vai para o campo; 403/404 em alerta. Lista da obra: `useObras` já envia `pageIndex`/`pageSize` (<= 100).
- **Obras admin, front (20/12, `feat/obras-admin`, builder; SPEC §6 item 1):** `ObraHubAdminPage` (rota `/admin`) envolve a `ObraHubPage` compartilhada, que ganhou só props
  opcionais (`actions`, `notice`, `renderCardActions`, `pageIndex`/`onPageChange`); a rota do cliente continua com `ObraHubPage` pura, sem botão de escrita e sem importar o diálogo
  (a trava de acesso real é o backend, regra 6). Diálogo `ObraDialog` + `ObraForm` (RHF + Zod em `obraForm.ts`, espelhando o validator: nome 1..150, endereço ≤ 255, sem caractere de controle,
  valor > 0 com 2 casas e ≤ 999.999.999.999,99, término ≥ início). Decisões onde o SPEC foi omisso: (1) **Dois mapas do enum** em `constants.ts`: `OBRA_STATUS_REQUEST` (resposta PascalCase → corpo
  snake_case) e `OBRA_STATUS_DA_RESPOSTA` (o inverso); o select de situação só existe na edição (a obra nasce `EmAndamento`). (2) **Valor** como texto pt-BR (`1.500.000,00`, `1500000,5` ou
  `1500000.50`): `parseValorBR` só converte texto em número (nenhuma regra de negócio no front); na edição o campo abre como `1500000,00`. (3) **Aviso de redução** do valor contratado
  (`Alert` âmbar, não bloqueia): só compara o texto digitado com o valor atual. (4) **Sucesso** = `Alert` de sucesso na página ("Obra criada." / "Obra atualizada."), sem toast; depois de criar a
  lista volta à página 1 (a API ordena da mais nova para a mais antiga). (5) **Erros**: 400 por campo (`mapServerErrors`), 403/404/500 no `ErroAlert` do diálogo (500 com `requestId`; o botão
  de envio vira "Tentar novamente"). (6) **Invalidação** (`hooks.ts`): `['obras']` (hub e seletor de usuários), `['dashboard']` (comparativo) e, na edição, `['obra', obraId]` (prefixo que cobre
  detalhe, dashboard cliente/admin, KPIs, rentabilidade, curva S, cronograma, etc.); no PUT roda também em falha (404). (7) O formulário diz que o cliente é vinculado à obra em Gestão de usuários
  (a obra não tinha campo de cliente; **desde 21/12 o backend aceita `clienteNome`: trocar esse texto, ver "Cliente na obra, backend"**). (8) "Editar" fica fora do `Link` do card (botão dentro de link é inválido), numa linha abaixo do card, com `aria-label="Editar <nome>"`. Sem exclusão de obra.
  Testes: `obras/pages/ObrasAdmin.test.tsx` e `obras/obraForm.test.ts`; fixture `src/test/obrasAdmin.ts`; mock de captura `frontend/e2e/mocks/obras-admin.json`. Pendente: tester (e2e, limite de 50+ obras),
  design-reviewer (captura do diálogo aberto) e security-reviewer.
- **Cliente na obra, backend (21/12, `feat/cliente-na-obra`, COM script SQL `013_obra_cliente_nome.sql`; backend NÃO compilado nem testado, sem `dotnet` no ambiente):** pedido do dono: informar quem é o
  contratante ao criar/editar a obra. A lacuna "a obra não tem campo de cliente" (Decisões de "Obras admin, backend", item 7 do front e item (i) do backlog de Obras admin) está **resolvida no backend**;
  o front foi feito depois (ver "Cliente na obra, front"). **O script 013 precisa ser aplicado antes de usar:** `psql -d khazobras_db -f database/schema/013_obra_cliente_nome.sql` (sem ele, todo `SELECT`/`INSERT`/`UPDATE` de obra falha com coluna inexistente).
  - **Decisão de design:** coluna de **texto livre** `obras.cliente_nome VARCHAR(150) NULL` (CHECK: nunca só espaços), **só informativa** (ex.: "Construtora X Ltda", "João e Maria Silva"). **Não** cria
    nem substitui o vínculo de acesso: o vínculo cliente↔obra continua sendo `user_obra`, exclusivo do Master em Gestão de usuários, e o texto **não concede acesso a ninguém**. Sem endpoint que liste usuários
    para Admin, sem entidade Cliente, sem mudança de permissões, sem índice, sem backfill (obras existentes ficam `null`).
  - **Contrato (todos camelCase; `clienteNome` = `string | null`):**
    - `POST /obras` e `PUT /obras/{id}` (`AdminOrMaster`, ordem e status inalterados): corpo ganha `clienteNome?`. **No PUT é substituição completa como os demais opcionais: ausente, `null`, `""` ou só espaços = limpa (`null`).**
      Normalização no servidor: `Trim()`; vazio vira `null`. Validação (400 no campo `clienteNome`): até **150 caracteres depois de aparar**; sem caractere de controle (`char.IsControl`, inclui `\n` e `\t`) e sem caractere de
      direção do texto/bidi (U+200E, U+200F, U+061C, U+202A a U+202E, U+2066 a U+2069). Acentos e Unicode normal são aceitos. A resposta (201 / 200) devolve `clienteNome` já normalizado.
    - **Respostas que passam a incluir `clienteNome`:** corpo de `POST /obras` e `PUT /obras/{id}`; `GET /obras/{id}`; itens de `GET /obras` (Admin/Master e Client); `obra` do `GET /obras/{id}/dashboard` (cliente)
      e do dashboard admin (`DashboardObraResponse`). O **Client enxerga o `clienteNome` da própria obra** (é o nome do contratante, não custo nem margem); obra alheia continua 403, sem vazar.
      Resposta de obra agora: `{ id, nome, endereco, valorContratado, dataInicio, dataPrevisaoTermino, status, createdAt, clienteNome }`.
    - **Auditoria:** `obra_atualizada` inclui `"clienteNome"` em `campos` quando mudou (nunca o valor); `obra_criada` segue só com o id da obra.
    - **PDF consolidado:** a capa mostra a linha "Cliente: <nome>" quando houver (omitida se `null`); texto limpo por `TextoSeguro`; o modelo continua sem custo/margem.
  - **Para o builder:** campo "Cliente" (opcional, ≤ 150, `maxLength` 150) em `ObraForm` (criar e editar), espelhando a validação acima (sem controle/bidi); mostrar "Cliente: <nome>" no card da obra quando houver
    (omitir a linha se `null`); trocar o texto do formulário que manda vincular o cliente em Gestão de usuários por uma dica de que o campo é só informativo e **não dá acesso** (o acesso segue em Gestão de usuários).
    Tipos: `clienteNome: string | null` em `Obra` e em `DashboardObra`. Enviar `clienteNome: null` (ou omitir) para limpar no PUT.
  - **Varredura do módulo Obras:** ver "Backlog de segurança de Cliente na obra" abaixo.
- **Cliente na obra, front (21/12, `feat/cliente-na-obra`, builder; sem tester, design-reviewer nem security-reviewer ainda):**
  1. **Formulário** (`ObraForm`): campo opcional "Cliente (nome do contratante)", `maxLength` 150, entre Endereço e Valor, com a dica
     "Só informativo. Para dar acesso à obra a um cliente, o Master faz o vínculo em Gestão de usuários." (substitui o parágrafo antigo
     que mandava vincular o cliente; agora é o `hint` do campo, lido pelo leitor de tela via `aria-describedby`). Zod espelha o backend:
     aparar, vazio vira `null`, máx. 150 depois de aparar, recusa controle (C0, DEL, C1) e bidi (U+200E/F, U+061C, U+202A a U+202E,
     U+2066 a U+2069) com mensagem em português; `clientenome` entra no mapa de campos do servidor (400 em `ClienteNome` cai no campo, com foco).
     Edição abre com o valor atual (`null` vira vazio). Sem toast novo: a confirmação segue "Obra criada."/"Obra atualizada.".
  2. **Corpo:** POST e PUT sempre enviam `clienteNome` (string aparada ou `null` explícito); o PUT nunca omite o campo, para não depender
     do "ausente limpa" do backend.
  3. **Onde aparece:** card do hub (Admin, Master e Client, mesma `ObraCard`): linha "Cliente: <nome>" em `CardDescription`, `truncate` +
     `title` com o nome inteiro; sem cliente a linha não existe (nenhum espaço reservado, altura igual à de hoje). Cabeçalho do dashboard
     do cliente e do dashboard admin: sem lugar natural novo, então vai como prefixo da descrição do `PageSection` ("Cliente: <nome> · <descrição>"),
     só quando houver; `PageSection` ganhou `break-words` na descrição para o nome de 150 caracteres sem espaço não vazar. Sempre texto
     (nunca HTML). Outras telas da obra não mostram o cliente (decisão: o título e a sidebar já identificam a obra).
  4. **Invalidação:** sem mudança. A edição já invalida `['obras']` (hub e seletor), `['dashboard']` (comparativo) e `['obra', id]`
     (dashboards e demais telas da obra), que cobre todos os lugares onde o cliente aparece.
  5. **Histórico:** a auditoria `obra_atualizada` grava `campos: ["clienteNome", ...]` como **valores** de uma lista; a tela mostra os valores
     como vieram (hoje também "nome", "endereco", "valorContratado" aparecem crus), então não há tabela de tradução para estender. Nada
     alterado; se um dia traduzirem nomes de campo, incluir `clienteNome` → "Cliente".
  6. **Testes:** `obraFormValidacao.test.ts` (aparar, 150/151, controle e bidi, corpo POST/PUT com `null` explícito), `ObrasAdminCliente.test.tsx`
     (formulário, 400 no campo, editar/limpar, card com/sem cliente e com 150 caracteres, texto nunca HTML, visão do Client), dashboards do cliente e do admin
     (com/sem linha), contrato (`obra.contract.test.ts` agora lê `clienteNome` e o limite 150 do validator; o leitor de `record` ignora valores padrão `= null`).
     Mocks de captura/e2e ganharam `clienteNome` (Aurora com valor, um com 150 caracteres sem espaço e um longo com espaços em `obras-admin.json`); o e2e de obras admin cria obra com cliente e o vê no card.

### Backlog de segurança de Cliente na obra (21/12, gap-filler, tester, security-reviewer e design-reviewer; backend NÃO compilado nem testado; todos baixos)
- **Revisões finais (21/12):** tester GREEN (suíte 2966, e2e 158 após corrigir `getByLabel('Nome', { exact: true })` nas 8 ocorrências de `obras-admin.e2e.ts`, que passou a casar também com "Cliente (nome do contratante)"); security-reviewer GREEN (1 baixo); design-reviewer GREEN.
- **(LOW, security-reviewer)** Caracteres de largura zero (U+200B–U+200D, U+FEFF) e separadores U+2028/U+2029 passam na validação do `clienteNome` (nem controle, nem bidi, nem espaço para `Trim`/`btrim`): o nome pode parecer vazio na tela, no dashboard e na capa do PDF. Corrigir incluindo-os em `DocumentoRegras.SemControleNemBidi`, no regex do front (`obraForm.ts`) e no `TextoSeguro`. Admin/Master só confundem a exibição, sem ganho de acesso.
- **(LOW, tester)** Sem teste de 400 do servidor em `ClienteNome` no PUT; sem teste do cabeçalho dos dashboards com 150 caracteres sem espaço.
- **(design-reviewer, observações)** Card com cliente mede 138 px e sem cliente 118 px (sem espaço reservado, como pedido; se o dono achar a base irregular numa mesma linha da grade, usar `items-stretch` ou reservar a linha); sem contador de caracteres (como Nome e Endereço); a dica some quando há erro (padrão do `FormField`); cabeçalho do dashboard com 150 caracteres sem espaço quebra a palavra ao meio (dado patológico).
- (a) Varredura do módulo Obras contra o padrão (404 → acesso → corpo → gravação): `POST /obras` (sem id de pai), `PUT /obras/{id}`, `GET /obras/{id}` e `GET /obras` já seguem o padrão; nenhum achado médio ou alto, nada a corrigir além do campo.
- (b) `nome` e `endereco` da obra (e os demais validators do projeto: fornecedor, prestador, estoque, empresa, equipe, pipeline, próximas ações) só recusam `char.IsControl`; **caracteres bidi (U+202E etc.) passam**. Só o `clienteNome` usa o helper novo `DocumentoRegras.SemControleNemBidi`. O PDF já limpa bidi (`TextoSeguro`), então o efeito é de exibição no front. Estender o helper aos outros campos de texto livre numa rodada própria (muda o contrato de vários módulos).
- (c) `ObraService.UpdateAsync` lê a obra e depois grava (`GetByIdAsync` + `UPDATE ... RETURNING`) sem transação: dois PUTs simultâneos podem auditar `campos` calculados contra o estado anterior ao outro. Efeito só na auditoria (nomes de campos), nunca nos dados.
- (d) Limite de 150 contado em unidades UTF-16 depois de aparar; o Postgres conta caracteres (pontos de código), então o servidor é no máximo mais restritivo (emoji conta 2), nunca mais permissivo. A coluna não tem índice (sem busca por cliente na 1.0.0).
- (f) `FakeObraRepository.UpdateAsync` mutava e devolvia o mesmo objeto lido antes pelo serviço, então `CamposAlterados(antes, depois)` comparava o objeto com ele mesmo e a auditoria do PUT sairia sempre com `campos` vazio nos testes (o teste `Put_substitui_os_campos_audita...` esperaria 6 nomes). Corrigido: o fake agora troca a linha por uma nova (como o `UPDATE ... RETURNING` real). Se esse teste já passava no Mac, a análise acima estava errada e a troca é inofensiva; confirmar ao rodar `dotnet test`.
- (g) O dashboard admin ganhou `obra.clienteNome` (mesmo DTO do cliente) mas só o dashboard do cliente tem teste HTTP novo; o do admin é coberto pela reflexão e pelo repositório compartilhado. Cobrir com um teste em `DashboardAdminTests` numa próxima rodada.
- (e) Sem teste de integração com Postgres real: o SQL de `cliente_nome` (INSERT, UPDATE ... RETURNING, SELECTs, CHECK) só se verifica ao rodar contra o banco depois de aplicar o script 013.

### Backlog de segurança/design da Administração (15/12, design-reviewer e security-reviewer)
Itens (a) a (c) eram tokens globais herdados do protótipo (decisão do dono, autorizada em 20/12): **RESOLVIDOS na branch `feat/contraste-tokens`**
(números em "Backlog — Contraste: resolução global" no fim do plano; vale para todas as telas abaixo que citam "DECISÃO DO USUÁRIO").
- (a) RESOLVIDO. `--input` global: claro 1,41:1 → 3,35:1 (card) / 3,27:1 (background); escuro 1,55:1 → 3,21:1 / 3,22:1.
- (b) RESOLVIDO. Botão primário no escuro: texto `#141412` (`--primary-foreground`) sobre `--primary` `#4a96e3` = 5,94:1 (antes 3,59:1); no hover `#85b7eb` = 8,76:1 (antes 2,11:1).
- (c) RESOLVIDO. `--destructive`/`--danger` no escuro `#e24b4a` → `#ec6c6b`: sobre card 4,25 → 5,51:1; sobre muted 3,66 → 4,74:1.
- (d) Checagem central de `is_active` por requisição: `/empresa` e `/equipe` aceitam token de Admin desativado por até 8 h; só `POST /users/me/senha` confere.
  Complemento: as escritas de `/equipe` ainda não conferem se o ator do token existe (mesma causa do 500 por FK que `PUT /empresa` já trata com 401).
- (e) Visual de erro e de carregando de rede da Administração não foi capturado (o mock de captura só tem sucesso).

### Backlog de segurança/design de Fornecedores (15/12, security-reviewer e design-reviewer, todos baixos)
Os tokens globais de contraste (`--input`, `--primary` no escuro, `--destructive`/`--danger` no escuro) seguem como DECISÃO DO USUÁRIO (ver backlog da Administração, itens (a) a (c)); a tela de Fornecedores também sofre, nada foi alterado.
- (a) Teste do escape da busca: o fake usa `Contains`, então os testes de `%` e `_` passariam mesmo sem escape; só um teste de integração com Postgres cobre `ILIKE ... ESCAPE '\'` (ou tornar `PadraoBusca` `internal` e testá-la direto).
- (b) `GlobalExceptionHandler` (400 para `BadHttpRequestException`) é global: falta um teste em `Http/` que fixe o corpo `{ requestId, message }` sem eco do payload; em produção o framework responde 400 sem corpo (contrato diferente entre ambientes: decidir se produção também devolve o corpo).
- (c) Auditoria em conexão separada da escrita (se a auditoria falhar, a alteração fica sem trilha e o cliente recebe 500): padrão já existente em Equipe, Empresa, Contrato e Financeiro; corrigir no projeto todo, não só aqui.
- (d) Corrida do 409 de CNPJ/CPF (checagem só na aplicação): índice único parcial num script futuro, depois de limpar duplicados.
- (e) Fora do módulo, componentes compartilhados: anel de foco da sidebar e do botão primário sem borda própria (2,22 a 2,29:1 no claro, 1,99 a 2,11:1 no escuro); valor do `KpiCard` no escuro a 4,00:1; `ErrorState` só aparece depois de 4 tentativas (~5 s de Skeleton, `retry` global em `providers.tsx`).
- (f) Em "Limpar filtros" a busca só some do request depois do debounce de 300 ms (a tela mostra "sem resultado" nesse intervalo); a spec não define esse caso.
- (g) Colunas Categoria e Contato truncam em 1440 mesmo com folga na coluna do nome; alargar deixaria o nome com 164 px em 1280 (deixado como está).

### Backlog de segurança/design de Prestadores (15/12, security-reviewer e design-reviewer)
Os tokens globais de contraste (`--input`, `--primary` no escuro, `--destructive`/`--danger` no escuro, anel de foco da sidebar e do botão primário) seguem como DECISÃO DO USUÁRIO (ver backlog da Administração, itens (a) a (c)); a tela de Prestadores também sofre, nada foi alterado.
- (a) **Transversal do front (low):** `obraId` e ids entram no caminho da API sem `encodeURIComponent` em quase todos os módulos (só `notificar-cliente/api.ts` codifica); um link montado poderia fazer o front chamar outra rota GET com o token do Admin (escritas ainda exigem clique e confirmação). Corrigir em todos os `api.ts` de uma vez (codificar ou validar UUID).
- (b) **Estoque (unidade 16, medium preexistente, do security-reviewer): CORRIGIDO em `feat/estoque`** (rotas aninhadas com `EnsureAccessAsync`, `AND obra_id` no SQL, validação, auditoria, transação movimentação + saldo e teste HTTP; ver "Decisões", Estoque, backend). Conferido pelo security-reviewer (GREEN, 15/12 a 16/12).
- (c) `KpiCard` compartilhado: o valor em `text-info` no escuro mede 4,00:1 e, em 1280, um total acima de ~R$ 9,9 bilhões transborda o cartão (irreal numa obra); o Skeleton mal se distingue do card.
- (d) Lacuna conhecida: nenhum Admin recebe 403 por obra (o `ObraAccessService` libera toda obra existente); os testes do módulo cobrem isso como caso positivo e precisam de caso novo se a regra mudar.
- (e) Busca ILIKE com `ESCAPE` e o filtro `obra_id` só serão exercitados contra Postgres real (os testes usam repositório falso); auditoria fora da transação (padrão geral).

### Backlog de segurança/design de Estoque (16/12, tester, security-reviewer e design-reviewer, todos baixos)
Os tokens globais de contraste (`--input`, `--primary` no escuro, `--destructive`/`--danger` no escuro, anel de foco da sidebar e do botão primário, valor do `KpiCard` no escuro a 4,00:1) seguem como DECISÃO DO USUÁRIO (ver backlog da Administração); a tela de Estoque também sofre, nada foi alterado. ESTOQUE-1 (medium preexistente) está fechado e conferido.
- (a) **Testes de integração com Postgres real** (só fake hoje): duas saídas simultâneas contra o mesmo saldo (só uma passa, saldo nunca negativo); `DELETE` concorrente com `POST` de movimentação (`FOR UPDATE`); entrada que estoura `NUMERIC(12,2)` (SQLSTATE 22003, rollback, 409); `ILIKE ... ESCAPE '\'`.
- (b) Auditoria fora da transação da escrita (padrão geral do projeto; corrigir no projeto todo).
- (c) JSON quebrado ou corpo vazio em obra inexistente responde 400 do binding antes do 404 da obra (Minimal API); anotar no `API.md` ou ler o corpo manualmente.
- (d) `useRegistrarMovimentacao`: o diálogo só fecha e mostra o `Alert` depois que a releitura da lista termina (o `onSettled` devolve a promise de `invalidateQueries`); o saldo da linha já muda na hora. Com a lista lenta o botão fica em "Registrando…"; o comentário em `hooks.ts` ("sem esperar a releitura") vale só para o saldo.
- (e) O fake ordena e busca em modo ordinal (`StringComparer.Ordinal`, `Contains`), que pode divergir do SQL real em acentos e caixa; não há teste de corrida entre remover item e registrar movimentação.
- (f) Estado vazio com dois botões "Adicionar item" (cabeçalho e bloco tracejado): é o padrão de Fornecedores e Prestadores; mudar nas três telas se o usuário quiser.

### Backlog de segurança/design de Pipeline (16/12, tester, security-reviewer e design-reviewer, todos baixos)
Os tokens globais de contraste (`--input`, `--primary` no escuro, `--destructive`/`--danger` no escuro, anel de foco da sidebar e do botão primário, valor do `KpiCard` no escuro a 4,00:1, Skeleton quase igual ao fundo do card) seguem como DECISÃO DO USUÁRIO (ver backlog da Administração); a tela de Pipeline também sofre, nada foi alterado.
- (a) `GET /pipeline` aceita caracteres de controle em `busca` (parametrizado, sem risco de SQL; só inconsistência com a validação do nome).
- (b) `GET /pipeline` e `GET /pipeline/{id}` não conferem se o ator ainda existe: token válido de usuário removido lê o funil até expirar (8 h). É a lacuna aceita "JWT sem revogação".
- (c) **Testes de integração com Postgres real** (só fake hoje): `ILIKE ... ESCAPE '\'` com `%`, `_` e `\` literais; `lower(etapa_funil) = @Etapa` casando dado antigo em outra caixa; parâmetros nulos `@Busca::text`/`@Etapa::text` via Dapper/Npgsql; `UPDATE ... RETURNING`; ordenação `created_at desc, id desc`; `NUMERIC(5,2)` guardando 100,00; `DELETE`.
- (d) Foco dos botões outline ("Editar", "Remover") quase invisível: vem do `Button` compartilhado, não do Pipeline; corrigir junto com os tokens globais.
- (e) Fora do 1.0.0 (decisão de escopo): quadro por etapa (kanban), probabilidade ponderada (fórmula a confirmar com o engenheiro), sugerir 100/0 ao mover para Ganho/Perdido, vínculo da oportunidade ganha com uma obra.
- (f) Estados e diálogos não foram recapturados depois da correção de design (a rodada 1 vale: só mudaram a grade dos KPIs e o rótulo "(antiga)"); escuro em 1280 não capturado.

### Backlog de segurança/design de Histórico/Log (17/12, tester, security-reviewer e design-reviewer, todos baixos)
Os tokens globais de contraste (`--input`, `--primary` no escuro, `--destructive`/`--danger` no escuro, anel de foco da sidebar e do botão primário, valor do `KpiCard` no escuro, Skeleton; um texto da paginação a 4,25:1 no escuro, provável `muted-foreground`) seguem como DECISÃO DO USUÁRIO (ver backlog da Administração); a tela também sofre, nada foi alterado.
- (a) A máscara de `detalhes` olha só o nome da chave: dado sensível sob chave neutra passaria (hoje nenhum serviço grava assim, conferido por grep) e chaves legítimas como `chaveId` ficam mascaradas. Manter a regra "detalhes só com ids/status" num teste que percorra os serviços.
- (b) Auditoria gravada fora da transação da escrita (padrão do projeto): se falhar, o recurso fica gravado sem trilha e o cliente recebe 500. Corrigir no projeto todo.
- (c) `POST /auth/login` (sucesso e falha) não é auditado e não há rate limit (lacuna aceita do V1): força bruta não deixa rastro. Sugestão: `login_falhou`/`login_ok` sem gravar o e-mail digitado.
- (d) `POST /etapas` com `obraId` inexistente por Admin/Master provavelmente devolve 500 em vez de 404 (`EnsureAccessAsync` pula a resolução da obra para esses papéis); preexistente, fora do diff. Resolver a obra antes, com teste HTTP.
- (e) `detalhes` com profundidade perto de 64 pode estourar o `MaxDepth` do serializador (o envelope soma ~3 níveis) e dar 500 na página inteira; um limite próprio menor na máscara resolve (hoje nenhum serviço grava aninhado).
- (f) **Testes de integração com Postgres real** (só fake hoje): `ILIKE ... ESCAPE '\'`, `LEFT JOIN` com `COUNT` sobre o mesmo `WHERE`, casts `::uuid`/`::timestamptz`/`::text` com parâmetro nulo, `ExecuteScalarAsync<int>` sobre `COUNT` (bigint), `DISTINCT ... LIMIT`, fronteira de `de`/`ate` em UTC, `detalhes::text` de jsonb, `DateTime` UTC no Dapper/Npgsql; `public const` em interface (compilar).
- (g) Foco fraco dos botões outline e do X do diálogo (componentes compartilhados); dois botões "Fechar" no diálogo (padrão do Estoque); nível 5 dos detalhes com o valor 5 px deslocado (piso de 4rem).
- (h) Fora do 1.0.0: filtro por autor (`userId` já existe na API), índice em `created_at` (script 011 proposto no backlog do backend), auditar login/uploads/`marcar-lida`.
- (i) A suíte do front mostrou um aviso do MSW sobre request sem handler para `.../dashboard` (não vem do módulo; origem não investigada) e o `npm ci` aponta 4 vulnerabilidades (3 altas, 1 crítica): rodar `npm audit` antes de publicar a 1.0.0. **Resolvido em 20/12 (`chore/npm-audit`): `npm audit fix` atualizou `react-router`/`react-router-dom`, `undici` e `vite` (só `package-lock.json`); `npm audit` = 0 vulnerabilidades; suíte 2613 e e2e 145/145 verdes. Fica o aviso do build: bundle único de ~1,48 MB (428 kB gzip), sem code-splitting (otimização pós-1.0.0).**

### Backlog de segurança/design do Dashboard admin (18/12, tester, security-reviewer e design-reviewer, todos baixos)
Os tokens globais de contraste seguem como DECISÃO DO USUÁRIO (ver backlog da Administração); a tela também sofre, nada foi alterado.
- (a) `GET /dashboard/comparativo` lista todas as obras confiando só na política `AdminOrMaster` (hoje `ObraAccessService` libera tudo a Admin/Master). Se o acesso de Admin passar a ser por obra (SaaS multi-tenant em aberto), filtrar no SQL por vínculo/tenant e travar a premissa "Admin vê todas as obras" com um teste.
- (b) O SQL de `DashboardAdminRepository` (`FILTER`, `ILIKE ... ESCAPE`, `obra_id = ANY(@ObraIds)`, casts) não tem teste de integração com Postgres real (só fake); backend não compilado nesta nuvem (sem `dotnet`).
- (c) Fórmulas de SPI/CPI/margem seguem PROVISÓRIAS até o engenheiro confirmar; os cortes de cor de SPI/CPI (>= 1 verde, 0,9 a < 1 âmbar, abaixo vermelho) também são provisórios. O item do comparativo não traz `margemReais`: o tom da margem usa o sinal do percentual.
- (d) Coluna "Obra" do comparativo em 1280 px tem ~124 px (piso de 110 px): nomes longos truncam (há `title`). Com mais colunas, rever as larguras ou rolar na horizontal.
- (e) O e2e agora precisa do handler `dashboard-admin` na página inicial da obra no admin (estoque, prestadores e fornecedores foram ajustados); toda e2e nova de tela admin da obra herda isso.

### Backlog de segurança/design de Próximas ações (18/12, tester, security-reviewer e design-reviewer, todos baixos)
Os tokens globais de contraste seguem como DECISÃO DO USUÁRIO (ver backlog da Administração); a tela também sofre, nada foi alterado.
- (a) O SQL de `ProximaAcaoRepository` (`AND obra_id` no UPDATE e no DELETE, `ILIKE ... ESCAPE`, `LIMIT`) só é exercitado pelo repositório falso; um teste de integração com Postgres real (UPDATE/DELETE cruzando obras, busca com `%` e `_`) travaria a regra 9. Backend não compilado nesta nuvem (sem `dotnet`).
- (b) No `DELETE`, o ator inexistente (401) é checado antes da existência da ação nesta obra (404); no `PUT` a ordem é a inversa. Inconsistência sem efeito prático (nada grava nem vaza); alinhar chamando `ExisteAsync` antes.
- (c) Badge "Pendente" em cinza por escolha do orquestrador; o mapa geral de status do design usa âmbar para Pendente. Decisão de produto: manter cinza (distingue de "A pagar/Aguardando aprovação") ou voltar ao âmbar.
- (d) Fora da 1.0.0: vincular o responsável a prestador ou usuário, histórico de mudanças de status, notificar o cliente, reordenar manualmente. Diálogos e estados vazio/erro/carregando só foram conferidos no código pelo design-reviewer (o script de captura só gera a tela com dados).
- (e) O branch nasceu da `main` antiga e precisou de merge com o Dashboard admin (conflitos em `AppRoutes.tsx`, `fornecedores.e2e.ts` e no Registro). Antes de criar a branch de uma unidade: `git pull` na `main`.

### Backlog de segurança/design da Curva S (20/12, tester, security-reviewer e design-reviewer, todos baixos)
Os tokens globais de contraste seguem como DECISÃO DO USUÁRIO (ver backlog da Administração); a tela também sofre, nada foi alterado.
- (a) `CurvaSService` só chama `ThrowIfCancellationRequested()` no início: `IEtapaRepository.GetByObraIdAsync` não aceita `CancellationToken`. Repassar o token quando o repositório de etapas for alterado.
- (b) A curva REAL é uma estimativa (sem histórico de avanço). Uma curva real de verdade exige tabela de snapshots do % por etapa a cada `PUT /etapas/{id}` (script 012, que também seria o do índice de `log_auditoria` proposto no Histórico/Log: renumerar) e só valeria daqui para frente. Confirmar com o engenheiro se a Curva S deve ponderar por peso ou por valor previsto, e se precisa de granularidade semanal.
- (c) `GET /obras/{id}/etapas`, que o cliente também chama no Cronograma, devolve `percentualPeso` (já existia antes; peso não é custo nem margem). Decidir com o engenheiro se o peso é dado interno.
- (d) O design-reviewer só viu a aba Gráfico com dados: a aba Tabela, os estados vazio/erro/carregando e o tooltip foram conferidos só no código e nos testes. O script de captura ainda não gera esses estados.
- (e) O Gantt editável (outro módulo) não invalida `['obra', id, 'curva-s']`; a curva é refeita ao reentrar na tela.
- (f) `etapasSemDatas` da Curva S também conta etapas com avanço e sem data de início; o do dashboard admin conta só as sem datas previstas. Os números podem divergir.

### Backlog de segurança/design da Rentabilidade (20/12, tester, security-reviewer e design-reviewer, todos baixos)
Os tokens globais de contraste seguem como DECISÃO DO USUÁRIO (ver backlog da Administração); a tela também sofre, nada foi alterado.
- (a) `RentabilidadeCalculoTests` não tem casos de borda extrema (valores perto do limite de `NUMERIC(14,2)`, competência no ano 1 ou 9999, avanço de 0,01%). Pela leitura o cálculo é seguro (divisões protegidas, teto de 120 meses), mas as fórmulas são provisórias: travar com teste antes de trocá-las.
- (b) As consultas de faturado e recebido (inclusive o JOIN `pagamentos` → `contratos.obra_id`) só são exercitadas pelo repositório falso; um teste de integração com Postgres real travaria a regra 9. Backend NÃO compilado nesta nuvem (sem `dotnet`).
- (c) Fórmulas de margem, projeção e recebido (soma dos pagamentos dos contratos) a confirmar com o engenheiro; a tela exibe `rotuloFormulas` e os avisos do backend.
- (d) Design: no gráfico Acumulado o eixo Y chega a -R$ 110 mil embora a menor margem seja -R$ 15 mil, achatando a linha de margem perto do zero. O mock de captura não tem campo nulo: o "n/d" só foi conferido no código. O script de captura não clica em abas (Acumulado e Tabela foram capturados com um script avulso), nem gera os estados vazio/erro/carregando. Não foi revisada a role Master visualmente nem a aba Acumulado no escuro.
- (e) Método: regex genérica `custo real|margem|rentabilidade` sobre a página inteira volta a quebrar a cada item novo de menu; os testes "não exibe custo/margem" devem olhar só o `main` (corrigido em `MedicaoAdminDetalhe.test.tsx`; conferir os demais).

### Backlog de segurança/design dos KPIs (20/12, tester, security-reviewer e design-reviewer; sem achado de segurança)
Os tokens globais de contraste seguem como DECISÃO DO USUÁRIO (ver backlog da Administração); a tela também sofre, nada foi alterado.
- (a) Backend NÃO compilado nesta nuvem (sem `dotnet`); a revisão de segurança foi estática. As consultas reaproveitadas de `IDashboardAdminRepository.GetObraAsync` só são exercitadas pelo repositório falso: um teste de integração com Postgres real travaria a regra 9.
- (b) Fórmulas provisórias a confirmar com o engenheiro: SPI = real/planejado, CPI = EV/AC, EV = avanço real × contratado, desvio de prazo por projeção linear (limitado a ±36500 dias), cortes de cor (≥ 1 verde, 0,90 a < 1 âmbar, abaixo vermelho; produto, não do engenheiro). A evolução do passado é estimada (sem histórico de avanço); uma série real exigiria snapshots do % por etapa (script 012/013, ver Curva S).
- (c) "Indicadores de qualidade" do protótipo (NCFs, acidentes, checklists, fotos de RDO) ficaram fora da 1.0.0: não há modelo de dados. Exigem decisão de produto e tabelas novas.
- (d) Design: o script de captura só gera a aba Gráfico com o mock padrão (abas, variantes com nulos e sem etapas foram capturadas com script avulso). No claro a 1280 o texto "Sem data prevista ou sem avanço para projetar" quebra em duas linhas e o card cresce (aceito). Hover/foco só foram conferidos no código; o anel de foco grosso da aba vem do `tabs.tsx` compartilhado.
- (e) Menu da obra com 15 itens: o padrão de e2e/`*Acesso.test.tsx` por contagem e índice continua frágil (4ª unidade seguida a ajustar). Trocar por comparação da ordem relativa dos itens.

### Backlog de segurança do PDF consolidado (21/12, gap-filler, tester, design-reviewer e security-reviewer; backend NÃO compilado nem testado)

- **Tester (GREEN, suíte 2933, e2e 158/158), lacunas baixas:** nenhum teste dispara dois cliques no mesmo tick (a trava síncrona do `useEnvioUnico` não é provada; o `disabled` basta); o X do diálogo não tem teste próprio de abort (só Cancelar e Esc); nenhum teste confere que o front ignora `Retry-After` no 429.
- **Design-reviewer (GREEN):** observações: "Gerando o PDF..." (três pontos) e "Gerando…" (reticências) aparecem juntos (padronizar em `constants.ts`); o texto não avisa que fechar o diálogo durante a geração interrompe o PDF.

- **(DECIDIDO em 21/12 pelo dono, via coordenador) RDO dentro de um PDF "entregável ao cliente".** O RDO não é visível ao cliente, mas o PDF pode ir a ele: a seção RDO
  traz só data, clima da manhã e da tarde, condição de trabalho, equipe (função, quantidade e total) e serviços executados. **`Ocorrencias` e `Observacoes` foram removidas do
  modelo** (`RdoDiaConsolidado`, `ParaRdo`, adaptador), então nem existem no grafo de tipos. Testes: marcador semeado em ocorrências/observações não aparece no modelo entregue ao
  gerador (HTTP) e o record não tem propriedades com esses nomes (reflexão). **Opção futura, só com aprovação do engenheiro:** incluir "ocorrências e observações" no PDF
  (por exemplo só as marcadas como visíveis ao cliente, o que exigiria campo novo e script SQL).
- **(CORRIGIDO em 21/12, achado MEDIUM do security-reviewer) Decompression bomb em foto:** PNG/JPEG/GIF/WebP de poucos bytes e dezenas de milhares de pixels de lado passava
  pelos tetos de bytes e o SkiaSharp decodificaria tudo (largura x altura x 4 bytes), derrubando a API por falta de memória. Agora `ImagemDimensoes` (Application) lê só o
  cabeçalho e o `RelatorioConsolidadoService` (e o adaptador, em profundidade) marca como "(imagem indisponível)" o que passa de 10.000 px de lado ou 25 MP (reduzido de 40 MP no retest: 160 MB por foto estourava 512 MB) ou não tem cabeçalho
  legível, e **GIF sempre** (retest: tela 1x1 com quadro de 30000x30000 enganava a leitura). Testes: `ImagemDimensoesTests` (formatos, truncado, fronteiras 10.000 px e
  25 MP, GIF recusado, fuzz com seed fixa que nunca lança, JPEG progressivo/EXIF/preenchimento/segmento inválido/altura 0/tamanho fora do buffer) e HTTP
  `Foto_com_dimensoes_gigantes_ou_cabecalho_invalido...` e `Gif_nunca_e_embutido...`. Risco residual de memória documentado em `docs/DEPLOY-RENDER.md`
  (`MaxGeracoesSimultaneas = 1` sugerido para 512 MB, padrão inalterado). Pendência de produto:
  o upload ainda aceita essas imagens (só o PDF as recusa); limitar no `FileUploadValidator` exigiria checar se há uploads antigos grandes.
- **(security-reviewer, 21/12: GREEN no retest final, HEAD fa0e421; revisão estática)** O reteste confirmou que o GIF é recusado em todos os caminhos até o QuestPDF, que formato
  desconhecido fica indisponível (fail-closed) e que as fronteiras (25 MP, 10.000 px) batem com os testes. **Risco residual (LOW):** um JPEG progressivo ou CMYK de 25 MP guarda os
  coeficientes da imagem inteira e pode chegar a 250–300 MB decodificado; em plano de 512 MB use `MaxGeracoesSimultaneas = 1` (recomendação firme em `docs/DEPLOY-RENDER.md`) e
  baixe `MaxPixelsFoto` se a memória ainda estourar. Só Admin/Master dispara (disponibilidade, não vazamento).
- **(LOW, pendência do dono no primeiro `dotnet build`) QuestPDF em versão flutuante `2025.7.*` e sem `packages.lock.json`:** fixar a versão resolvida no primeiro restore e
  considerar `RestorePackagesWithLockFile` (restauração reproduzível, supply chain).
- **(LOW, pendência do dono no primeiro build da imagem) `backend/Dockerfile`:** `apt-get install` sem versão fixada e imagem base por tag móvel (`aspnet:10.0`); considerar
  fixar por digest.
- Fotos entre 4 MB e 10 MB (o upload aceita até 10 MB) aparecem como "(imagem indisponível)": o teto de 4 MB por foto e 80 MB por geração protege a memória do Render. Subir o
  teto exige medir a memória real; reduzir a foto antes de guardar (no upload) resolveria sem custo na geração.
- O download do R2 não é cancelável (`IStorageService` sem `CancellationToken`): num timeout o download em curso é abandonado (`WaitAsync`), não interrompido, e o PDF em
  `Task.Run` também termina sozinho. A vaga de geração só volta quando ele termina (por isso o 429 pode durar um pouco depois do 504).
- Auditoria gravada depois de gerar: se o banco cair nesse instante, a requisição vira 500 e o PDF gerado é descartado (nada é entregue sem registro).
- `GET /obras/{obraId}/relatorio-consolidado` lê várias tabelas em conexões separadas (sem snapshot): dados alterados durante a geração podem sair inconsistentes entre seções.
  Contratos fazem 1 consulta por contrato para os pagamentos (poucos contratos por obra).
- O texto longo sem espaços (um "palavrão" de milhares de caracteres numa legenda ou num RDO) pode estourar a largura da coluna no QuestPDF; os campos têm limites de 4000
  (RDO) e 20000 (relatório mensal), mas o comportamento de quebra não foi visto num PDF real.
- Versão do QuestPDF em faixa (`2025.7.*`) por falta de acesso ao NuGet: fixar a versão resolvida e conferir a API usada (`IDocument.GetSettings`, `DocumentSettings.ImageRasterDpi`,
  `Image.FromBinaryData`, `Settings.CheckIfAllTextGlyphsAreAvailable`). Se a licença Community não se aplicar ao dono, é preciso outra licença.
- Sem teste com Postgres real nem PDF real na CI: os testes HTTP usam gerador falso; só `RelatorioConsolidadoPdfNativoTests` (Trait `Categoria=PdfNativo`) usa o QuestPDF de
  verdade. Desligar: `dotnet test backend/tests/KhazObras.Security.Tests --filter "Categoria!=PdfNativo"`; rodar só ele: `--filter "Categoria=PdfNativo"`.
- A conversão de Markdown cobre o essencial (títulos, ênfase, código, links, imagens, listas, citações); tabelas e HTML aninhado saem como texto cru, e listas aninhadas perdem o recuo.
- Contagem de fotos no PDF = as 60 primeiras na ordem do relatório (mensais por competência, depois por etapa), não as "melhores"; sem seleção pelo engenheiro.

### Backlog do front do PDF consolidado (21/12, builder; sem tester, design-reviewer nem security-reviewer ainda; todos baixos)

- O `Retry-After: 10` do 429 não é lido: a mensagem diz "alguns segundos" e o botão "Tentar novamente" fica livre (o `ApiError` não expõe cabeçalhos; uma contagem regressiva exigiria estendê-lo).
- O PDF inteiro (até dezenas de MB) fica em memória como `Blob` antes do download; sem barra de progresso real (só o indicador de geração). Aceitável para a 1.0.0.
- Se o usuário fechar o diálogo depois do sucesso, nada na tela registra que o PDF foi gerado (o Histórico tem a auditoria `relatorio_consolidado_gerado`).
- Os testes não conferem o conteúdo do PDF (só o download com o nome certo): isso é do backend (`RelatorioConsolidado*Tests`) e da conferência manual 5.24 da aceitação.
- e2e `relatorio-consolidado.e2e.ts` NÃO foi executado pelo builder (sem navegador/servidor no ambiente).

### Backlog de segurança de RDO (20/12, gap-filler, autoavaliação; backend não compilado; sem security-reviewer ainda; todos baixos)

- Corpo vazio ou JSON quebrado/de tipo errado em `POST`/`PUT` volta 400 pelo binder do Minimal API **antes** do handler, ou seja, antes do 404 da
  obra e do 403 de acesso (mesmo comportamento dos módulos vizinhos; o Client já é barrado antes pela política). Sem vazamento: o 400 não revela
  nada da obra. Corrigir só se o security-reviewer pedir (exigiria ler o corpo à mão depois do acesso).
- Sem teste com Postgres real: JSONB (`::jsonb` na gravação, `equipe::text` na leitura), `LIMIT/OFFSET`, o filtro de período e a violação de
  `UNIQUE` (23505) só são exercitados pela corrida simulada no fake. Validar à mão no Mac depois de aplicar o 012.
- Escrita em duas etapas (INSERT/UPDATE e depois SELECT com `LEFT JOIN users` para devolver `criadoPor`) e auditoria depois da escrita, fora da
  transação (como nos módulos vizinhos): uma queda entre os dois passos deixa o RDO gravado sem auditoria ou sem resposta.
- "Admin sem acesso à obra = 403" sem teste: o modelo de acesso libera toda obra existente para Admin/Master.
- Sem teto de RDOs por obra além da unicidade por dia (no máximo um por dia); a listagem é paginada (≤ 100).

### Backlog do front do RDO (20/12, builder; sem tester, design-reviewer nem security-reviewer ainda; todos baixos)

- A data máxima do formulário e a validação "não futura" usam o relógio do navegador; o backend usa o de São Paulo. Quem usa o sistema fora
  desse fuso, perto da meia-noite, pode ver o servidor recusar (400 em `Data`, mostrado no campo) uma data que a tela aceitou. Sem correção
  prevista: o engenheiro trabalha em São Paulo.
- A função repetida é detectada na tela por `trim` + minúsculas do JavaScript; o backend compara sem diferenciar maiúsculas pelas regras dele.
  Se divergirem em algum caractere raro, o 400 `Equipe` cai no alerta geral do formulário (mensagem do servidor).
- Lista fixa em 20 por página, sem busca por texto nem filtro por condição ou clima (só período).
- Editar busca o detalhe a cada abertura (a lista só tem o resumo); sem o detalhe a edição não abre (erro com "Tentar novamente").
- Capturas e e2e não geradas/executadas pelo builder (sem navegador); o design-reviewer confere a tabela em 1280 (colunas fixas somam 832 px,
  estimativa de ~150 px para "Serviços executados") e o diálogo de novo RDO com equipe longa.
- (a) Design-reviewer (FAILURE 1, corrigido): na lista, "Tarde: Chuva forte" sumia (coluna Clima de 144 px e `truncate` trocava o bloco
  inteiro por reticências). Agora a coluna Clima tem `w-44` (176 px), os turnos usam `whitespace-nowrap` sem `truncate`; colunas fixas:
  128 + 176 + 112 + 80 + 144 + 224 = 864 px (sobram ~118 px para "Serviços executados" em 1280, estimativa; o design-reviewer confirma).
  Teste novo em `RdoLista.test.tsx` (Chuva forte nos dois turnos, sem `truncate` nos ancestrais). Texto do detalhe: "Diário de
  18/12/2026 (sexta-feira), somente leitura" (`formatWeekdayLong` em `utils/dates.ts`).
- (b) Observação de design: com 30 linhas de equipe o diálogo inteiro rola e o rodapé fica só no fim (comportamento do `DialogContent`
  compartilhado). Melhoria geral para depois, não só do RDO.
- (c) Segurança (security-reviewer GREEN, 2 baixos), para o backend: `equipe[].funcao` usa `DocumentoRegras.SemControle` (só
  `char.IsControl`) e aceita U+202E e U+2066–2069 (bidi, categoria Cf); corrigir com `RelatorioMensalRegras.ConteudoSemCaracteresInvalidos`,
  proibir `\n`, `\r` e `\t` e cobrir em `CorposInvalidos`. Sem limite de tamanho do corpo JSON (padrão Kestrel ~30 MB): sugerir ~64 KB
  nas rotas JSON. A auditoria da exclusão fica fora da transação (padrão dos outros módulos).
- (d) Lacunas de teste (tester), para outra rodada: 403 vindo da API (lista, POST, PUT, DELETE); 400 por campo na edição (PUT); 404 ao abrir
  o detalhe para editar; página que fica vazia depois de remover o último item; envio duplo (`useEnvioUnico`); asserção
  `api.posts toHaveLength(0)` trivial no teste de 400; ordenação provada só pelo mock.

### Backlog de segurança/design de Obras admin (20/12, tester e security-reviewer; achados baixos)
- (a) Corrigidos nesta rodada: `updateObra` agora usa `encodeURIComponent(id)` no segmento da rota (módulo conferido, não há outro segmento dinâmico); `ObraRepository.GetPagedAsync` ordena por `created_at DESC, id` (ordem estável, igual à lista do cliente), com o fake espelhando a ordem e teste `Get_obras_do_admin_tem_ordem_estavel_com_o_mesmo_created_at`. `API.md` (PUT `/obras/{id}`) ganhou a ressalva de que JSON malformado/ausente devolve 400 antes do handler (model binding), só para Admin/Master.
- (b) `Put_sem_corpo_retorna_400` agora envia `Content` vazio com `application/json` (determinístico no .NET 10; sem Content-Type poderia dar 415). Backend NÃO compilado nesta nuvem (sem `dotnet`): C# revisado à mão; rodar `dotnet test` assim que houver SDK.
- (c) Admin desativado continua escrevendo (criar/editar obra) até o JWT de 8h expirar: lacuna aceita do V1 (JWT sem revogação), registrada no CLAUDE.md raiz. O PUT já devolve 401 se o usuário do token não existe mais, mas não checa `is_active`.
- (d) `temCaractereDeControle` do formulário (front) é mais estreito que `char.IsControl` do backend: o front pode deixar passar um caractere que o backend recusa com 400. O erro por campo aparece, então o efeito é só uma ida ao servidor; alinhar a lista se virar incômodo.
- (e) `Status` em 400 no POST: o POST não tem campo `status` na tela (a obra nasce `EmAndamento`); se o backend devolver erro em `Status`, não há campo onde exibi-lo. Hoje cai na mensagem geral do formulário.
- (f) Dois testes de varredura preexistentes pegaram regressões do módulo: rótulo de `obra_atualizada` no Histórico e a palavra "rentabilidade" em comentário de `obras/hooks.ts` (regra 7). Corrigidos sem alterar as varreduras.
- (g) Design (design-reviewer, GREEN, sem falhas): em "Nova obra" o campo Valor ocupa meia largura e sobra espaço à direita (o campo Situação só existe na edição) e a dica "Ex.: 1.500.000,00" quebra em duas linhas; o título do diálogo é "Editar obra" sem o nome da obra (padrão do `FornecedorDialog`); o valor não tem prefixo "R$" nem máscara dentro do campo (só no rótulo). Datas aparecem `mm/dd/yyyy` pelo idioma do Chrome da captura, não do código. O anel de foco do "Editar" só foi conferido no código (o script de captura não chegou nele pelo Tab); os estados dos diálogos foram capturados com script avulso (o `capture-screen.mjs` só gera a tela padrão).
- (h) A ordem de `Guid` no .NET (`Sort`/`ThenBy`) difere da de `uuid` no Postgres (bytes): o teste de ordem estável valida só o desempate com o fake; a ordem exata do SQL só se verifica com Postgres real. Sem teste de integração com Postgres real (backlog geral).
- (i) `docs/ACEITACAO-1.0.0.md` item 5.1 agora manda criar a obra pela tela; o vínculo cliente↔obra continua em Gestão de usuários (a obra não tinha campo de cliente; resolvido em 21/12 com a coluna `cliente_nome`, script 013: ver "Cliente na obra, backend". O item 5.1 foi atualizado e há o item novo 5.26).

### Backlog de segurança de Deploy: segurança (20/12, security-reviewer GREEN; 3 achados baixos, revisão só estática)
- (a) Sem auditoria na criação do primeiro Master nem no reset (a ferramenta fala direto com o banco). Depois do V1: evento `master_criado`/`master_senha_redefinida` com ator nulo e origem `cli`.
- (b) Corrida entre dois `--criar` simultâneos (consulta e INSERT em conexões separadas): exige a credencial do banco; aceito. Correção futura: `pg_advisory_xact_lock` na mesma transação, ou índice único parcial (exige script SQL).
- (c) Preexistente: o reset de senha (sem `--criar`) só exige 8 caracteres, sem as regras de `SenhaForte` do `--criar`. Depois do V1: validar com `SenhaRegras` também no reset.
- (d) Corrigido: o Passo 1b do guia de deploy agora manda definir `ConnectionStrings__Postgres` de novo (o `unset` anterior fazia o reset cair no banco local).

- **Gestão de usuários, front (`feat/usuarios-admin`, SPEC §6 item 20; o SPEC é omisso nos detalhes abaixo):**
  - **Acesso:** só Master. Rota `/admin/usuarios` atrás de `ProtectedRoute allow={MASTER_ROLES}` (novo em `auth/roles.ts`) dentro do
    `AdminLayout`; Admin que digita a URL vai para `/sem-permissao`. O backend (`MasterOnly`) é quem decide; a guarda só reflete.
  - **Menu filtrado por papel (decisão nova):** `NavItem` ganhou `roles?: readonly Role[]` e o `AppShell` filtra `nav.empresa` pelo papel da
    sessão (o bloco verde some se não sobrar item). Antes o menu não filtrava por papel. Item no bloco da empresa (`ADMIN_NAV.empresa`),
    antes de "Administração" (item 21, ainda não existe). A suíte existente seguiu verde sem ajuste.
  - **Vínculo só para Cliente:** o botão "Obras" aparece só em usuários de perfil Cliente (Admin/Master já veem todas as obras). O backend é
    permissivo (aceita vincular qualquer perfil); a restrição é só de tela. Seletor lista as obras ainda não vinculadas.
  - **Seletor de obras:** `src/hooks/useObrasParaSeletor.ts` (base, para nenhum módulo importar de outro) chama `GET /obras?pageIndex=0&pageSize=100`
    (Master vê todas, paginado). Com mais de 100 obras o seletor mostra só as 100 primeiras e avisa (backlog).
  - **Ativar/desativar:** confirmação em diálogo para os dois sentidos. Desativar avisa que o usuário não consegue mais entrar e que
    sessões já abertas podem continuar até expirar (JWT 8h sem revogação, lacuna aceita). 409 (a si mesmo / último Master ativo) mostra texto
    fixo em português dentro do diálogo (as mensagens do servidor vêm sem acento; por isso não são exibidas).
  - **Novo usuário:** RHF + Zod espelhando `CreateUserRequestValidator` (nome ≤ 150, e-mail ≤ 255, senha ≥ 8 com maiúscula, minúscula e número,
    perfil master/admin/client no request). 409 vira erro no campo e-mail ("Já existe um usuário com esse e-mail."); 400 mapeia por campo.
    A senha só existe no estado do formulário (`type="password"`, `autoComplete="new-password"`), nunca em log, toast ou erro; o diálogo só
    monta o formulário aberto, então fechar descarta tudo. Aparência: `admin.png` (tabela da equipe) com `Card` + `Table` (`table-fixed`).
  - **Chaves de cache:** `['usuarios']` (lista) e `['usuarios', id]` (detalhe com obras); `['obras', 'seletor']` para o seletor.
  - **Foco ao fechar diálogo (correção do tester):** os três diálogos montam com `{estado && <Dialog open />}` sem `DialogTrigger`, então o
    Radix não tinha para onde devolver o foco (caía no `body` ao fechar com Esc). Novo hook compartilhado `src/hooks/useDevolverFoco.ts`:
    guarda o elemento focado na montagem do diálogo (o botão do clique) e o devolve em `onCloseAutoFocus` do `DialogContent`. Se o
    elemento saiu do DOM, mantém o comportamento padrão. Preferido a trocar para `DialogTrigger` porque o botão fica numa linha da tabela.
  - **Backlog:** editar nome/e-mail/perfil; redefinir senha de outro usuário; busca e paginação em `GET /users`; seletor de obras com busca
    (> 100 obras); o vínculo mostra só clientes (se o engenheiro quiser vincular Admin, liberar o botão).

- **DWG (AutoCAD) nos projetos (backend pronto, branch `feat/projetos-dwg`):** `POST /obras/{obraId}/projetos` passa a aceitar `.dwg`
  (extensão em qualquer caixa; chave no R2 `{guid}.dwg`, sem nome original). Só o upload de projetos (`FileUploadValidator.IsValidProjeto`):
  financeiro, fotos e demais módulos continuam recusando. MIME aceito **só para `.dwg`**: `application/octet-stream`, `application/acad`,
  `application/x-acad`, `application/autocad_dwg`, `application/dwg`, `image/vnd.dwg`, `drawing/dwg` ou vazio (nenhum MIME novo vale para
  outra extensão). Magic bytes: 6 primeiros bytes ASCII `AC1012/1014/1015/1018/1021/1024/1027/1032` (R13 a 2018+); recusados texto/PDF/ZIP/EXE
  renomeados, `<6` bytes e formatos antigos (`AC1.xx`, `AC1002`..`AC1009`, `MC0.0`: pré-R13, sem uso real; se o engenheiro tiver um,
  basta acrescentar a versão em `DwgVersions`). Download: `Content-Type: application/octet-stream` (escolhido em vez de `image/vnd.dwg`
  porque é genérico e nenhum navegador/SO tenta renderizar), `nosniff` e `attachment`; o objeto vai ao R2 como `application/octet-stream`.
  O `PUT` continua exigindo manter a extensão (`.dwg` não vira `.pdf` nem o contrário). Segurança: DWG é binário proprietário e pode
  conter OLE/links externos; o sistema só armazena e serve como download autenticado, nunca abre, converte nem pré-visualiza (o front só
  abre PDF/imagem por `blob.type`). Quem baixa abre no AutoCAD por conta própria (risco do arquivo, não do sistema).
  **Ponto de decisão, limite de 10 MB (não alterado):** DWG de obra completa (xrefs/imagens embutidas) costuma passar disso. Para aumentar:
  (1) `MaxSizeBytes` em `FileUploadValidator` (hoje compartilhado por todos os módulos: criar um limite próprio para projetos/DWG em
  `IsValidProjeto`); (2) o Kestrel tem `MaxRequestBodySize` padrão de ~30 MB (nada o altera no projeto): acima disso, configurar
  `MaxRequestBodySize` (ou `[RequestSizeLimit]` no endpoint) e `FormOptions.MultipartBodyLengthLimit` (padrão 128 MB); (3) impacto em
  memória: o `R2StorageService` repassa o stream (`PutObjectRequest.InputStream` no upload, `ResponseStream` no download), sem
  `MemoryStream` próprio; o ASP.NET guarda o form em memória até 64 KB e o resto em arquivo temporário em disco, então o custo é disco
  temporário e tempo de upload, não RAM por arquivo (conferir a pasta temporária e o espaço do servidor); (4) R2: PUT simples aguenta até
  5 GB, sem custo extra de requisição, só armazenamento; (5) o front muda o limite e as mensagens. Sugestão: 50 MB só para `.dwg`, se o
  engenheiro confirmar a necessidade.
- Token em `sessionStorage` (V1). Sem refresh; sessão expira em 8h.
- Componentes: **shadcn/ui** (Tailwind 4, tema por variáveis CSS em `src/index.css`), código em `src/components/ui/`.
  Instalados: Button, Card, Badge, Skeleton, Table, Tabs, Alert (+ Dialog, Input, NativeSelect). Recharts 3.10.1 (fixa, de
  25/07/2026) entrou com o Dashboard do cliente.
- Estado: TanStack Query (servidor) + `useState`/`useReducer` (local) + Context só para a sessão. Sem Zustand.
- E2E: Playwright em **Chromium** (instalado com o Fechamento, `frontend/e2e/*.e2e.ts`). Era WebKit, mas o Playwright 1.64
  não baixa navegadores no macOS 13 (Mac do usuário): lá usa o Google Chrome instalado (`channel: 'chrome'`, automático;
  `PW_CHANNEL` força). `PW_BROWSER=webkit` onde houver suporte. Na nuvem:
  `PW_CHROMIUM_PATH=/opt/pw-browsers/chromium-1194/chrome-linux/chrome`.
- **Design = protótipo do engenheiro** (`docs/design/referencia.html`, anonimizado, + `capturas/`): tema copiado em
  `src/index.css` (claro/escuro pelo sistema, cores semânticas info/success/warning/danger/neutral), moldura
  sidebar+topbar em `src/layouts/shell/` (itens em `src/layouts/navigation.ts`), componentes `table`/`tabs`/`alert` +
  `KpiCard`/`ProgressBar`. Guia: `.claude/rules/frontend-design.md`. Do protótipo vem só a aparência; conteúdo é do SPEC.
- **Só desktop web** (SPEC §10): sem layout mobile; larguras de referência 1440px e 1280px. (O guia de design
  chegou a pedir 390px por engano; corrigido após a rodada supervisionada do Fechamento.)
- Verificação visual no loop: `design-reviewer` compara a captura da tela (`scripts/capture-screen.mjs` + mocks do
  tester em `frontend/e2e/mocks/`) com a referência.
- Pendência de ambiente: o registro do shadcn (`ui.shadcn.com`) é bloqueado na sessão de nuvem; `table`/`tabs`/`alert`
  foram escritos a partir do código padrão do shadcn. Rodar agentes à noite na nuvem exige resolver isso
  (liberar o domínio ou rodar no Mac).
- **Execução noturna no Mac do usuário** (decisão out/2026; a nuvem não tem .NET/NuGet/shadcn/`gh`): `scripts/run-unattended.sh`
  via launchd roda `claude -p` com a skill `delivery-cycle` e `TRELLIS_UNATTENDED=1`, limites de tempo/turnos/custo e 1 retomada pelo
  estado em `.trellis/run/current.json`; o agente não dá push (hook `guard-unattended`), o script faz push + PR no fim.
  Fila em `noite.fila`. Guia: `docs/NOITE.md`. (Desde dez/2026 vem do Trellis; antes era `noite.sh`.)
- Entrega de tela autônoma pela skill `delivery-cycle`: builder ↔ tester em loop (tester nunca corrige produção,
  builder nunca mexe nos testes do tester), máx. 3 rodadas, escala ao usuário em divergência/sem progresso.
- Interfaces/tipos da API em `src/interfaces/`; componente só tem a interface das próprias props; um
  componente por arquivo; ordem fixa dentro do componente (`.claude/rules/frontend-componentes.md`).
- Componentes e funções internas como `const` + arrow; utilitários (`utils/`) e serviços (`services/`) como `function` (lint cobra).
- Lint explícito em `frontend/.oxlintrc.json` (oxlint), com segurança (`no-danger`, sem `localStorage`), a11y e
  fronteiras de import (módulo ↛ módulo; base ↛ modules/layouts/routes; layouts ↛ modules/routes).
- Sessão/auth em `src/auth/` (usada por várias telas); `modules/auth/` só tem a tela de login.
- Node 20.19+ (ou 22.12+) por causa do Vite 8.
- Uma branch por tela (`feat/<tela>`); nunca commitar direto na `main`.
- Atualização do plano é travada no commit (hook versionado) e o Registro é gerado do git (`scripts/living-doc-log.mjs`).
- Testes de rota passam pelo `renderApp` (helper) com MSW; endpoint não stubado derruba o teste.
- **Aprovação de medição é do cliente** (decisão do dono; SPEC §5 item 4 e §8): o engenheiro gera, o cliente revisa e
  aprova para emitir a NF. `POST /medicoes/{id}/approve` usa a política `ClientOnly` (só `Client`; Admin/Master = 403)
  e `EnsureAccessAsync` (cliente de outra obra = 403). O `UPDATE` de aprovação e o de emissão de NF agora são condicionais
  (`status = 'pending_approval'` / `'approved'`) e devolvem se afetaram linha; 0 linhas = 409 (corrige a corrida do B2).
  Testes: `Http/ApproveMedicaoAuthorizationTests`. Escrito na nuvem sem .NET; validado e mesclado pelo usuário (PR #1).
  Regra geral: `EnsureAccessAsync` libera Admin/Master em qualquer obra — ação exclusiva do cliente precisa de política de papel.
- Fechamento (cliente): rota `/cliente/obras/:obraId/fechamento` (lista) e `.../fechamento/:medicaoId` (itens + aprovar).
  Aprovação pede confirmação inline (`Alert` + botões), porque o shadcn `alert-dialog` não pôde ser instalado na nuvem
  (pendência: trocar por `AlertDialog` quando o registro estiver acessível). Status em linguagem simples: "Aguardando sua
  aprovação" / "Aprovada" / "Nota fiscal emitida". Tipo `Medicao` omite `approvedByUserId` de propósito.
- Relatório mensal (cliente): rota `/cliente/obras/:obraId/relatorio-mensal`, item "Relatório mensal" na sidebar (após
  Fechamento, enquanto Financeiro/Cronograma não existem). SPEC só diz "versão publicada, sem edição"; o `conteudo` é um
  único texto livre (não há campos estruturados como no protótipo), então a tela é uma lista de cards por mês
  (competência + data de publicação + texto com `whitespace-pre-line`, nunca HTML). Sem filtro/aba de histórico: todos
  os publicados aparecem, do mais novo ao mais antigo. A tela sempre pede `onlyPublished=true`, mas isso não é controle
  de acesso. Tipo `RelatorioMensal` omite `createdByUserId`.
- Relatório mensal, regra no backend (B4/B5): para `Client`, `GET /obras/{id}/relatorios-mensais` ignora `onlyPublished` e
  só devolve `published`; `GET /relatorios-mensais/{id}` de rascunho = 404. O cliente recebe `RelatorioMensalClienteResponse`
  (sem `createdByUserId`); Admin/Master seguem com o DTO completo e `onlyPublished` opcional. Testes:
  `Http/RelatorioMensalClienteTests`.
  Filtro `status = 'published'` também no SQL (`GetPublished...Async` no repositório, defense in depth).
  `POST /relatorios-mensais/{id}/publish` passou a chamar `EnsureAccessAsync` (regra 4).
- Relatório fotográfico, backend (18/10): `GET /fotos/{fotoId}/arquivo` (`RequireAuthorization` + `EnsureAccessAsync` pela obra do
  relatório; 401/403/404) devolve a imagem pelo R2 via API, sem URL pública. A tabela `fotos` não guarda content type nem nome:
  ambos saem da `storage_key` (`{guid}{ext}`; tipo pela extensão jpg/png/webp/gif). `FotoResponse` não expõe `storage_key`,
  então não precisou de DTO de visão cliente. `POST /relatorios-fotograficos/{id}/fotos` passou a chamar `EnsureAccessAsync`.
  O front deve buscar a imagem com o token (fetch -> blob -> object URL), pois `<img src>` não envia `Authorization`.
  Testes: `Http/FotoDownloadTests`. Escrito na nuvem sem .NET: validar com `dotnet build` e `dotnet test`.
  Correção do security-reviewer (rodada 2): o download resolve só o `obra_id` da foto (`GetObraIdByFotoIdAsync`), valida acesso e
  busca o arquivo com `WHERE f.id = @FotoId AND r.obra_id = @ObraId` (`GetFotoByIdAndObraAsync`; obra errada = 404). Upload de
  foto aceita só jpg/jpeg/png/webp/gif (400 caso contrário); chave nova `{guid}{ext}` sem nome original (chaves antigas
  `{guid}-{nome}` seguem legíveis); `Content-Disposition` fixo `foto-{fotoId}{ext}`.
- Financeiro, download de comprovante (18/10, correção do security-reviewer): `GET /financeiro/anexos/{id}/download` agora
  resolve só o `obra_id` (`GetObraIdByAnexoIdAsync`), valida `EnsureAccessAsync` e busca o anexo numa consulta única
  `WHERE a.id = @AnexoId AND l.obra_id = @ObraId AND (@SomenteVisiveisCliente = FALSE OR l.visivel_cliente)` (cliente com
  lançamento oculto = 404; só então lê do R2). Upload novo grava `{guid}{ext}` sem o nome original (`NomeArquivo` segue no
  DTO e no `Content-Disposition`). Testes: `Http/FinanceiroAnexoDownloadTests`. Escrito na nuvem sem .NET: validar com
  `dotnet build` e `dotnet test`.
- Financeiro, rodada 1 do security-reviewer (18/10): `GET /financeiro/lancamentos/{id}` e `PATCH .../visibilidade` agora
  resolvem o `obra_id` → `EnsureAccessAsync` → consulta/UPDATE presos a `id + obra_id` (+ visibilidade no SQL para o cliente;
  oculto = 404). Listagem valida `pageIndex >= 0` e `pageSize` 1..100 (400 `{ message }`), offset em `long` e anexos da página
  numa consulta só (`ANY(@Ids)`). Download de comprovante envia `X-Content-Type-Options: nosniff`. Testes:
  `Http/FinanceiroLancamentoAcessoTests`. Sem .NET na nuvem: validar com `dotnet build` e `dotnet test`.
- Projetos, backend (18/10): `GET /projetos/{id}/download` resolve `obra_id` → `EnsureAccessAsync` → `WHERE id AND obra_id` →
  só então R2; liberado ao cliente da obra (outra obra 403, inexistente 404). `Content-Type` pela extensão, `nosniff`,
  `Content-Disposition` com o nome do documento (nome vazio/com `/`, `\` ou controle → `projeto-{id}{ext}`). Upload: etapa
  informada precisa ser da mesma obra (400, antes do R2), chave nova `{guid}{ext}`. Lista ordena por `etapas.ordem` (sem etapa
  por último), depois `uploaded_at desc`, `nome`. O front busca com token (fetch → blob), como nas fotos. Testes:
  `Http/ProjetoDocumentoAcessoTests`. Sem .NET na nuvem: validar com `dotnet build` e `dotnet test`.
- **Etapas, atualização (backend pronto e tela admin feita na branch `feat/etapas-admin`: ver "Gantt editável" abaixo).**
  **Aplicar o script 008 no Mac antes de rodar a API:** `psql -d khazobras_db -f database/schema/008_etapas_percentual_concluido.sql`
  (coluna `percentual_concluido` + CHECK de status; seguro: todas as etapas existentes são `nao_iniciada`).
  `PUT /etapas/{id}` (`AdminOrMaster`): resolve `obra_id` (404) → `EnsureAccessAsync` (403) → validação (400) →
  `UPDATE ... WHERE id AND obra_id` → 200 com `EtapaResponse`. `EtapaResponse` ganhou `percentualConcluido` (avanço físico;
  o cliente vê). Regras: nome ≤150, ordem ≥1, peso e % 0..100, fim ≥ início (previsto e real); `nao_iniciada` = 0% sem datas
  reais; `em_andamento` = 0..<100% com início real e sem fim real; `concluida` = 100% com início e fim reais (100% só com
  `concluida`). `POST /etapas` segue criando 0% / `nao_iniciada`. **Sem DELETE de etapa no V1** (FKs de medições, relatórios
  fotográficos e projetos). `EtapaRepository.GetByIdAsync` (sem filtro de obra) removido. Testes: `Http/EtapaAtualizacaoTests`.
  Sem .NET na nuvem: validar com `dotnet build` e `dotnet test`.
- Etapas, varredura do módulo (18/10, antes do Cronograma): `GET /etapas/{id}` resolve `obra_id` → `EnsureAccessAsync` →
  `WHERE id = @Id AND obra_id = @ObraId`; `POST /etapas` checa acesso à obra antes de validar o corpo; a lista ordena por
  `ordem, data_inicio_prevista NULLS LAST`. `EtapaResponse` não expõe nada interno. "% concluído" segue como lacuna (sem
  schema novo). Testes: `Http/EtapaAcessoTests`. Sem .NET na nuvem: validar com `dotnet build` e `dotnet test`.
- Relatório fotográfico (cliente, front): rota `/cliente/obras/:obraId/relatorio-fotografico`, item na sidebar antes de
  "Relatório mensal" (SPEC §5: item 7 vem antes do 8). Tabs Mensal/Etapa filtram `tipo` no front (o backend devolve tudo
  num array). Mensal: título = `formatMonthYearTitle(competencia)`, ordenado por competência desc; Etapa: título = nome da
  etapa via `GET /obras/{id}/etapas` (falha ou etapa desconhecida = título do relatório; erro de etapas não derruba a tela).
  Imagens: hook de base `hooks/useAuthenticatedObjectUrl` (reusa `apiDownload`: Bearer -> blob -> object URL, revogado no
  cleanup; cache 5 min no TanStack Query), reaproveitável por Projetos e Financeiro. Foto que falha = placeholder
  "Imagem indisponível". Ampliar: `components/ImageDialog` feito à mão (role=dialog, Esc/clique fora/botão fechar, foco
  vai ao botão e volta ao gatilho), porque `@radix-ui/react-dialog` não está instalado; trocar por shadcn `dialog` quando
  o registro estiver acessível. Todas as miniaturas do relatório carregam de uma vez (sem lazy/paginação; V1).
  Tipos `Foto`/`RelatorioFotografico` (`interfaces/relatorioFotografico.ts`) e `Etapa` (`interfaces/etapa.ts`, só id/nome/ordem).
- Financeiro (cliente, front): rota `/cliente/obras/:obraId/financeiro`, item "Financeiro" (ícone `Wallet`) na sidebar logo
  depois de "Fechamento" (SPEC §5). V1 = só a visão **Lançamentos**, somente leitura (sem edição, checkbox, pagador, "Novo
  lançamento"/"Importar"). **Sem "Resumo" e sem "Por categoria"**: "Valor contratado" depende de Contratos (lacuna) e
  "Custo realizado" é custo real (regra 7); nenhum total chamado "custo" é exibido. Tabela: Data, Competência
  (`formatMonthYearTitle`), Categoria (badge neutro: Mão de obra/Material/Equipamento), Descrição, Valor (BRL, direita,
  `tabular-nums`), Comprovante (botão de clipe por anexo com `aria-label="Baixar comprovante <nome>"`; sem anexo = "—").
  Download: `apiDownload` (Bearer -> blob) + `utils/download.saveBlob` (link temporário `download`, object URL revogado);
  botão desabilitado enquanto baixa; erro aparece em `Alert` sem derrubar a tabela. Paginação do servidor (20 por página,
  `keepPreviousData`): Anterior/Próxima, "Página X de Y", "N lançamentos". Sem filtro de mês (o backend não filtra por mês;
  filtrar só a página atual enganaria). `categoria` chega em PascalCase (`ItemTipo.ToString()` => `MaoDeObra`); o mapa de
  rótulos aceita também snake_case por segurança. Tipo `LancamentoCliente` omite `createdByUserId`/`visivelCliente`.
- Cronograma (cliente, front): rota `/cliente/obras/:obraId/cronograma`, item "Cronograma" (ícone `CalendarDays`) entre
  "Dashboard" e "Fechamento" (SPEC §5). Sem Curva S, sem Gantt editável, sem exportar/importar, sem botão de escrita.
  **% concluído (atualizado em `feat/etapas-admin`, antes era "sem %"):** o backend passou a mandar `percentualConcluido`;
  a barra prevista mostra o "80%" ao lado (depois da barra; antes dela se ela termina a mais de 90% da grade; fundo `bg-card`
  para a linha de Hoje não cortar o texto) e o texto acessível da barra termina em ", 80% concluído". `percentualPeso` segue
  fora da tela do cliente. KPIs: Etapas totais, Concluídas, Em
  andamento, Não iniciadas (contagem por status exato; status desconhecido entra só no total). Linha do tempo **mensal** do
  mês da menor data ao mês da maior (previstas e reais; sem nenhuma data = só o mês de hoje), cabeçalho "Mar/26" (`formatMonthYearShort`),
  meses de largura flexível (esticam para ocupar o card; mínimo 48px, então ~12 meses cabem em 1440 e 1280 sem rolar; posições
  das barras e do "Hoje" em %), rolagem horizontal só dentro do card e só quando nem o mínimo cabe (`overflow-x-auto`), colunas
  Etapa + Situação fixas (`sticky left-0`, 336px), linhas de 64px (3 linhas de texto com respiro igual). Barra grossa = período **previsto** (data final inclusiva, mín. 6px); período **real** = segunda barra fina
  logo abaixo em `bg-foreground` (cor que não é de nenhum status; mesma classe na legenda) (só quando há início e fim reais) mais a linha de texto "Real: ..." na coluna da etapa (só início: "iniciada em",
  só fim: "concluída em"). Cor por status via token (success/info/neutral) + legenda; **situação também em texto** (Badge na
  coluna Situação) e período por extenso na coluna da etapa, então nada depende só de cor. Status desconhecido = neutro com o
  texto cru. Etapa sem as duas datas previstas: sem barra, texto "Sem datas previstas". Marcador "Hoje" (linha de 2px `bg-danger`, mesma classe na legenda) e
  "Hoje: dd/mm/aaaa" no cabeçalho do card só se o mês de hoje está na grade. Acessibilidade: barras `role="img"` com
  `aria-label` "<nome>: previsto de dd/mm/aaaa a dd/mm/aaaa, <situação>" (real: "<nome>: realizado de ... a ..."); área
  rolável é `role="region"` rotulada. Hoje é fixado na montagem da página (`useState`). Tipo `EtapaCronograma extends Etapa`
  (`interfaces/etapa.ts`); chave de cache própria `['obra', obraId, 'cronograma']`. Helpers novos em `utils/dates.ts`:
  `formatMonthYearShort`, `monthIndex`, `monthIndexToDateOnly`, `monthPosition`, `dayFractionOfMonth` (com teste).
- Projetos (cliente, front): rota `/cliente/obras/:obraId/projetos`, item "Projetos" (ícone `FolderOpen`) como último da sidebar
  (depois de "Relatório mensal", ordem do SPEC §5 item 9). Só projetos técnicos: **sem abas** Todos/Projetos/Contratos/Fotos
  (o SPEC não tem "Documentos" no navbar do cliente), sem área de upload, sem botão de escrita. Um `Card` por etapa (título =
  nome da etapa via `GET /obras/{id}/etapas`) na ordem do backend; sem etapa = card final "Documentos gerais"; etapa que não
  pôde ser nomeada (etapas falharam) = "Outros documentos" (erro de etapas não derruba a tela; enquanto carregam, a tela
  mostra o Skeleton para o título não piscar). Tabela: Nome (ícone lucide por extensão: `FileText` pdf, `Image` imagens,
  `FileSpreadsheet` xls/xlsx, `File` outros), Tipo (badge neutro com `tipoDocumento`, "—" se null), Enviado em (dd/mm/aaaa),
  Ações. Sem coluna Tamanho (o backend não devolve). Ações: **Baixar** sempre (`apiDownload` -> `utils/download.saveBlob`) e
  **Visualizar** só para PDF e imagens (decidido pela extensão de `nome`): o blob autenticado vira object URL aberto em **nova
  aba** (`window.open(url, '_blank', 'noopener')`, novo `utils/download.openBlobInNewTab`, URL revogado após 60 s). Escolhi
  nova aba (e não `ImageDialog`) para PDF e imagem usarem o mesmo caminho e o leitor nativo do navegador; nunca URL do bucket.
  `openBlobInNewTab(blob, fileName)` só abre `application/pdf` e `image/(jpeg|png|webp|gif)` pelo `blob.type`; outro tipo
  (vazio, `text/html`, `image/svg+xml`) cai em `saveBlob` (security-reviewer, rodada 2). Pop-up: mantido `window.open` com
  `noopener` após o fetch (abrir `about:blank` no clique e navegar depois exigiria dispensar `noopener`; não vale o risco
  nem a mudança de contrato). Limitação: se o navegador bloquear pop-up, nada abre (com `noopener` o `window.open` sempre devolve `null`). Altura da linha
  fixa (`h-7`) com ou sem "Visualizar". Colunas com largura fixa e igual em todos os cards (`table-fixed`: Nome 40%, Tipo 20%,
  Enviado em 15%, Ações 25% à direita), para não "dançarem" entre cards empilhados. Durante a ação os botões daquele item ficam desabilitados; erro (403 = sem permissão)
  vira `Alert` sem derrubar a lista. Tipo `ProjetoDocumento` (`interfaces/projeto.ts`). Mudança na base: `useEtapas` saiu de
  `modules/relatorio-fotografico` para `hooks/useEtapas.ts` (mesma chave `['obra', id, 'etapas']`), porque Projetos também o usa
  (módulo não importa módulo). Agrupamento puro em `modules/projetos/agrupar.ts`.
- **Medições, backend** (`feat/medicoes-admin`, 19/10; sem script SQL; escrito na nuvem sem .NET: validar com `dotnet build` e
  `dotnet test`). Resolve o B3 e prepara a tela admin A3.
  - **Padrão de acesso em todos os endpoints:** resolve só o `obra_id` (404) → `EnsureAccessAsync` (403) → leitura/escrita
    com `WHERE id AND obra_id` (inclusive os dois `UPDATE` condicionais) → validação do corpo (400) → regra de estado (409).
    `issue-invoice` passou de `RequireAuthorization()` + checagem manual para a política `AdminOrMaster` + `EnsureAccessAsync`.
    `POST /medicoes` agora checa o acesso à obra do corpo **antes** de validar. `MedicaoRepository.GetByIdAsync` (sem obra) removido.
  - **B3:** cliente recebe `MedicaoClienteResponse` (= `MedicaoResponse` sem `approvedByUserId`) em `GET /obras/{id}/medicoes`
    (continua array puro), `GET /medicoes/{id}` e `POST /medicoes/{id}/approve`. Admin/Master seguem com `MedicaoResponse`
    completo. Custo real/margem: não existem em `medicoes`/`medicao_itens`; `valorUnitario`/`valorTotal` dos itens são o
    medido/cobrado do cliente (previsto/contratado), então nada a esconder; qualquer campo novo de custo exige DTO separado.
  - **Criar** (`POST /medicoes`, `AdminOrMaster`) → 201 `MedicaoResponse` + `Location`. Body `{ obraId, etapaId?, numero,
    competencia "yyyy-MM-dd", itens: [{ tipo "mao_de_obra"|"material"|"equipamento", descricao ≤255, quantidade > 0,
    valorUnitario ≥ 0 }] }`. Validações: numero 1..100000; competência 2000..2100; 1..200 itens; quantidade e valor com no
    máximo 2 casas e dentro de NUMERIC(12,2)/(14,2); soma cabe em NUMERIC(14,2). O total (item e medição) é **calculado no
    servidor** (arredonda 2 casas), o corpo não aceita total. Obra inexistente = 404; `etapaId` de outra obra ou inexistente =
    400 `{ errors: { EtapaId: [...] } }`; número repetido na obra = 409 `{ message }` (também na corrida, pela violação do UNIQUE).
  - **Lista de acompanhamento (admin):** `GET /obras/{obraId}/medicoes/resumo?pageIndex=0&pageSize=20&status=` (`AdminOrMaster`),
    `{ totalItems, pageIndex, pageSize, items }`, mais nova primeiro, `pageIndex >= 0` e `pageSize` 1..100 (400 `{ message }`),
    `status` opcional em snake_case (`pending_approval|approved|invoice_issued`, senão 400). Item: `id, obraId, etapaId,
    etapaNome, numero, competencia, valorTotal, status (PascalCase), quantidadeItens, createdAt, approvedAt, nfIssuedAt, nfNumber`.
    O nome da etapa vem de JOIN preso à mesma obra. O detalhe com itens é `GET /medicoes/{id}`. Itens da lista do cliente
    e do admin agora vêm numa consulta só (`ANY(@Ids)`, sem N+1).
  - **Emitir NF** (`POST /medicoes/{id}/issue-invoice`, `AdminOrMaster`) body `{ nfNumber }` (obrigatório, ≤50, sem
    caracteres de controle; 400 `{ errors: { NfNumber: [...] } }`); só a partir de `approved` (senão 409 `{ message }`); 200
    `MedicaoResponse` completo.
  - **Auditoria (SPEC §8):** `MedicaoService` grava em `log_auditoria` (`LogAuditoriaService`, sem schema novo) com
    `entidade = "medicao"`, `entidade_id` = id da medição, `user_id` = usuário do token e ação `medicao_criada`,
    `medicao_aprovada` ou `medicao_nf_emitida`. `detalhes` só com `obraId`, `numero`, `statusAnterior`, `statusNovo` (sem
    valores, descrições nem número de NF). Gravada depois do `UPDATE`, fora da transação (backlog: atomicidade).
  - **Para o front:** o tipo `Medicao` do cliente continua válido (omite `approvedByUserId`; o backend agora também omite).
    Tela admin deve usar `/resumo` para a tabela e `GET /medicoes/{id}` para o detalhe; listar etapas pelo `etapaNome`.
  - Testes: `Http/MedicaoAdminTests`, `MedicaoValidatorTests`, rotas novas em `WriteEndpointsAuthorizationTests`;
    `FakeLogAuditoriaRepository` novo; `FakeMedicaoRepository` com a API presa à obra (mantém atalhos sem obra para os testes antigos).
- **Contratos, backend** (`feat/contratos`, 19/10; sem script SQL: usa as tabelas do script 004; escrito na nuvem sem .NET:
  validar com `dotnet build` e `dotnet test`). Absorve "Pagamentos" (SPEC §5 item 6, §8). Detalhe dos contratos em `backend/docs/API.md`.
  - **Padrão de acesso em todos os endpoints:** resolve só o `obra_id` (404) → `EnsureAccessAsync` (403) → leitura/escrita
    com `WHERE ... AND obra_id` → validação do corpo (400) → regra de estado (409). `POST /contratos` checa o acesso à obra do corpo
    **antes** de validar (cliente = 403 pela política `AdminOrMaster`, mesmo com corpo inválido).
  - **Endpoints:** `POST /contratos` (201 + `Location`; número único por obra = 409, inclusive na corrida pela UNIQUE),
    `GET /obras/{obraId}/contratos` (array puro), `GET /contratos/{id}` (contrato + pagamentos por data desc),
    `POST /contratos/{id}/pagamentos` (201, `Location` = contrato). Sem `PUT`/`DELETE` no V1.
  - **Cliente (DTO reduzido):** `{ id, obraId, numero, valorContratado, dataAssinatura, totalPago, saldoAPagar }`; no detalhe,
    `pagamentos: [{ id, referenteMedicaoId, referenteMedicaoNumero, valor, dataPagamento, formaPagamento }]`. Sem `createdAt`,
    `updatedAt`, `contratoId`, `storageKey`. Ele vê o que **pagou** (valor recebido pela empresa, não custo); nenhuma coluna de
    custo/margem entra nas consultas (teste varre o JSON do cliente por "custo"/"margem"). **A `storage_key` não é exposta a
    ninguém** (nem ao admin): sem upload, ela não tem uso.
  - **Totais:** `totalPago` = `SUM(pagamentos.valor)` no SQL (`LEFT JOIN` + `GROUP BY c.id`, uma consulta para a lista toda);
    `saldoAPagar` = `valorContratado - totalPago`, **pode ser negativo** (não se impede pagamento acima do contratado:
    adiantamentos/aditivos). O front deve tratar saldo negativo (ex.: "pago a mais").
  - **Pagamento:** `valor` > 0 (2 casas, ≤ NUMERIC(14,2)); `dataPagamento` de 2000 até **hoje + 1 dia (UTC)** — decisão: já foi
    recebido, então data futura é erro de digitação, e o dia a mais cobre fuso; `formaPagamento` ≤ 50 (livre, vazio = null);
    `referenteMedicaoId` opcional: precisa ser da **mesma obra** e estar `invoice_issued` (SPEC §8), senão 400
    `errors.ReferenteMedicaoId` com mensagem única (inexistente, de outra obra e sem NF são indistinguíveis). A regra também está
    no próprio `INSERT ... SELECT` (contrato da obra + medição da obra com NF), então não há janela entre checar e gravar.
    Várias parcelas por medição são aceitas.
  - **Auditoria (SPEC §8):** `LogAuditoriaService`, `user_id` = token. `contrato_criado` (`entidade "contrato"`, `detalhes`
    `{ obraId, numero, valorContratado }`) e `pagamento_registrado` (`entidade "pagamento"`, `detalhes` `{ obraId, contratoId,
    valor, referenteMedicaoId }`). Decisão: o valor entra no payload por ser auditoria financeira (diferente das medições, que só
    gravam ids/status); o log é lido só pelo Master.
  - **Para o front:** o Financeiro do cliente pode compor "Valor contratado", "Pago" e "Saldo" só com `GET /obras/{id}/contratos`
    (somar entre contratos no front) e as parcelas com `GET /contratos/{id}` (`pagamentos`); a tela Contratos (cliente) usa os
    dois. `referenteMedicaoNumero` vem das leituras (no 201 do pagamento é `null`).
  - Testes: `Http/ContratoAcessoTests`, `ContratoValidatorTests`, rotas novas em `WriteEndpointsAuthorizationTests`;
    `FakeContratoRepository` novo (espelha o SQL: preso à obra, SUM, UNIQUE e o INSERT condicional).
- **Medições (admin, front)** (`feat/medicoes-admin`, 19/10): item "Medições" (ícone `Ruler`) em `ADMIN_NAV.obra` depois de "Gantt
  editável". **Lista** `/admin/obras/:obraId/medicoes`: tabela paginada (20/página, `keepPreviousData`, `components/Pagination`)
  com Nº (link para o detalhe), Competência (`formatMonthYearTitle`), Etapa (`etapaNome` ou "—"), Itens, Valor total (BRL),
  Status (Badge: "Aguardando aprovação do cliente" warning / "Aprovada — emitir NF" success / "NF emitida" info), Nº da NF e três
  datas (criada, aprovada, NF emitida; "—" quando não há, para a altura da linha ser uniforme; células sem quebra de linha, NF
  incluída, mas o Nº da NF trunca com `title`, pois aceita até 50 caracteres; tabela `table-fixed` + `colgroup` (880px fixos com padding de 6px por célula: NF 112, Competência 128; Etapa flexível e truncada, ≥ ~118px em 1280) para caber em 1280 sem rolar, e o "← Voltar" do detalhe tem a altura do botão para o cabeçalho não pular entre status). Filtro por status
  (`NativeSelect` -> `status=`; trocar volta à página 1). **KPIs** (Total, Aguardando aprovação, Aprovadas aguardando NF, NF
  emitida) = 4 consultas a `/resumo` com `pageSize=1` lendo `totalItems` (1 sem filtro + 1 por status): é a contagem da obra
  inteira, sem baixar páginas e sem somar só a página; se uma falhar, o KPI mostra "—" e a tabela segue. **Criar**: `Dialog`
  largo (`sm:max-w-5xl`) com RHF + zod + `useFieldArray` (`medicaoForm.ts`, campos como texto; regras do
  `CreateMedicaoRequestValidator`: número 1..100000, competência `<input type="month">` 2000..2100, 1..200 itens, descrição ≤255,
  quantidade > 0 e valor ≥ 0 com até 2 casas, soma ≤ limite da coluna). Número padrão = `max(maior número da página, total) + 1`
  (a lista é por criação, não por número; é só sugestão, o 409 cai no campo número). Etapa opcional via `hooks/useEtapas`
  (falhar não bloqueia). Totais do item e geral são **só prévia** (soma em centavos inteiros; o servidor recalcula; o body não
  leva total). Erros: 400 `Itens[0].Tipo` -> `itens.0.tipo` (campo da linha), `Numero`/`Competencia`/`EtapaId` -> campo, `Itens` ->
  mensagem da lista, o resto + 403/404/500 em `Alert` (500 com `requestId`); 409 no campo número. Sucesso: fecha, `Alert` de
  sucesso, volta ao filtro "todos" página 1 e invalida lista/totais/detalhe + `['obra', id, 'medicoes']` (Fechamento do cliente).
  **Detalhe** `/admin/obras/:obraId/medicoes/:medicaoId`: cabeçalho (competência + etapa pelo nome via `useEtapas`), KPIs
  (valor, itens, status, criada em), faixa por status ("Aguardando aprovação do cliente" sem ação: **admin não aprova**;
  "Aprovada em ... Emita a NF" + botão "Emitir NF"; "NF nº X emitida em ..."), tabela de itens somente leitura. `approvedByUserId`
  não está no tipo nem é exibido. Emitir NF: `Dialog` com `nfNumber` (RHF + zod: obrigatório, ≤50, sem `\p{Cc}`), 400 `NfNumber` no
  campo, 409/403/404/500 em `Alert`; `onSettled` invalida (inclusive no 409). Sem editar/excluir medição (backend não tem).
  Medição de outra obra na URL = "não encontrada nesta obra". Base: `utils/medicaoItem.ts` (`ITEM_TIPO_LABEL`, que o Fechamento
  agora re-exporta); `interfaces/medicao.ts` ganhou `MedicaoResumo`, `CreateMedicao*Request`, `IssueInvoiceRequest` e o comentário
  de `Medicao` foi corrigido (o cliente nunca recebe `approvedByUserId`). Impacto no Fechamento: nenhum no código (o tipo já omitia
  o campo); o mock do `Fechamento.test` ainda manda o id para provar que não aparece, o que continua válido como defesa.
- **Contratos (cliente e admin, front)** (`feat/contratos`, 20/10). Item "Contratos" (ícone `FileSignature`) na sidebar do cliente
  depois de "Financeiro" (SPEC §5 item 6) e em `ADMIN_NAV.obra` depois de "Medições". Rotas `/cliente/obras/:obraId/contratos`
  (`modules/contratos`, só leitura) e `/admin/obras/:obraId/contratos` (`modules/contratos-admin`).
  - **Base compartilhada** (módulo não importa módulo): `components/ContratoCard` (número, data de assinatura ou "Data de
    assinatura não informada", dl com Valor contratado/Pago/Saldo, `ProgressBar` do pago, slot de ações e de conteúdo),
    `ContratosKpis` (Valor contratado total / Total pago / Saldo; **só renderiza com 2+ contratos**), `PagamentosSecao` (4 estados)
    e `PagamentosTabela` (Data, Valor à direita `tabular-nums`, Forma truncada com `title`, "Medição nº N" ou "—"; 4 colunas,
    `table-fixed` + `colgroup` mesmo assim, para as colunas não "dançarem" entre cards); `interfaces/contrato.ts` (tipo do
    cliente sem `createdAt`/`updatedAt`/`contratoId`; o do admin estende); `utils/contrato.ts` (`somarContratos` em centavos,
    `saldoExibicao`, `percentualPago`) e `utils/decimal.ts` (`parseDecimal` subiu de `medicoes-admin/medicaoForm`, que re-exporta).
  - **Saldo negativo** = rótulo "Pago a mais" com o valor sem sinal, em `text-danger` (KPI e card); saldo positivo "Saldo a pagar" em
    `warning`. A barra marca 100% só com saldo quitado (arredonda para baixo; 99,6% mostra 99%).
  - **Pagamentos: carga de todos os cards de uma vez** (cada card faz `GET /contratos/{id}` ao montar), em vez de expandir sob
    demanda: uma obra tem poucos contratos, é mais simples e não esconde pagamento. Erro/vazio/carregando são por card (não derruba a página).
  - **Chaves de cache:** cliente `['obra', id, 'contratos', 'lista'|'detalhe', cid]`; admin `['obra', id, 'contratos-admin', ...]`.
    Criar contrato/registrar pagamento invalida as duas famílias (sucesso fecha o diálogo e mostra `Alert` discreto).
  - **Novo contrato** (Dialog): número ≤50 sem caracteres de controle, valor > 0 com até 2 casas (aceita vírgula, ≤ NUMERIC(14,2)),
    data de assinatura opcional 2000..2100 (`<input type="date">`). 400 `errors` -> campo (`Numero`, `ValorContratado`,
    `DataAssinatura`; o resto em `Alert`), 409 -> campo número, 403/404/500 em `Alert` (500 com `requestId`).
  - **Registrar pagamento** (Dialog por contrato): valor > 0, data (padrão hoje; máximo amanhã, local; mínimo ano 2000, igual ao
    backend), forma opcional ≤50, medição opcional via `NativeSelect` ("Medição nº N — Competência — valor") de
    `GET /obras/{id}/medicoes/resumo?status=invoice_issued&pageIndex=0&pageSize=100`. **Limite:** só a 1ª página (100 mais novas);
    falha ao carregar não bloqueia (hint, "Sem medição"). 400 `ReferenteMedicaoId` -> campo da medição. Sem editar/excluir.
  - Testes antigos ajustados: nenhum (só o re-export de `parseDecimal` mantém `medicaoForm.test` válido).
- **Dashboard do cliente, backend** (`feat/dashboard-cliente`, 20/10; sem script SQL, sem schema novo). `GET /obras/{obraId}/dashboard`,
  `RequireAuthorization()`; padrão `EnsureAccessAsync` (cliente de outra obra ou obra inexistente para cliente = 403) → consultas
  presas a `obra_id` → 404 se a obra não existe (só Admin/Master chegam a esse 404). **DTO único** `DashboardClienteResponse`
  para qualquer papel (Admin/Master recebem o mesmo JSON; o DTO com KPIs internos vem em outra fase). Um round-trip ao banco:
  `QueryMultiple` com 4 consultas agregadas (obra, etapas, medições aprovadas por mês, pagamentos dos contratos), todas com
  `WHERE obra_id = @ObraId`. Auditoria: não (leitura). Formato (camelCase; datas `yyyy-MM-dd`; decimais como número JSON):
  ```json
  {
    "obra": { "id": "770e8400-...", "nome": "Residencial Aurora", "dataInicio": "2026-01-10",
              "dataPrevisaoTermino": "2026-12-31", "status": "EmAndamento" },
    "avancoFisicoPercentual": 70.0,
    "prazo": { "diasRestantes": 72, "dataPrevisaoTermino": "2026-12-31" },
    "valores": { "valorContratado": 100000.00, "valorMedidoAcumulado": 50000.00, "valorRestante": 50000.00, "totalPago": 12000.00 },
    "avancoPorEtapa": [
      { "etapaId": "aa0e8400-...", "nome": "Fundacao", "ordem": 1, "percentualConcluido": 100.00, "status": "concluida",
        "dataInicioPrevista": "2026-02-01", "dataFimPrevista": "2026-03-15" }
    ],
    "medidoPorMes": [
      { "competencia": "2026-08-01", "valorMedido": 30000.00, "valorMedidoAcumulado": 30000.00 },
      { "competencia": "2026-10-01", "valorMedido": 20000.00, "valorMedidoAcumulado": 50000.00 }
    ]
  }
  ```
  - **"Custo acumulado" para o cliente = `valores.valorMedidoAcumulado`**: soma de `valor_total` das medições `approved` +
    `invoice_issued` (o que ele já aprovou; custo para ELE), nunca o custo real da empresa. A API não tem campo, rótulo nem consulta
    de custo real/margem/lançamentos do financeiro (regra 7 do CLAUDE.md); o teste varre o JSON por `custo`, `margem`, `peso`,
    `storageKey`, ids de usuário e pelo valor de um lançamento semeado. `valorRestante = valorContratado − valorMedidoAcumulado`
    (pode ser **negativo**: o front mostra "Excedeu em R$ X"). `totalPago` = soma dos pagamentos dos contratos da obra (extra,
    para a tela; o rótulo "Custo acumulado" NÃO é o total pago).
  - **Avanço físico**: `Σ(percentualConcluido × peso) / Σ(peso)`, com peso negativo tratado como 0; se `Σ(peso) = 0`, média simples;
    sem etapas = 0; arredondado a **uma casa** (afastando de zero). Calculado no servidor (service) sobre as etapas já lidas,
    sem consulta extra. `avancoPorEtapa` **não traz o peso** (é critério interno de gestão), nem datas reais, nem `createdAt`;
    traz `etapaId`, `nome`, `ordem`, `percentualConcluido`, `status` (`nao_iniciada | em_andamento | concluida`) e as datas
    previstas; ordenado por `ordem` (desempate pela data de início prevista). Datas previstas podem ser `null`.
  - **Prazo**: `diasRestantes = dataPrevisaoTermino − hoje` (negativo = atrasado, 0 = vence hoje; `null` sem data de previsão).
    "Hoje" = data UTC do servidor − 3h (America/Sao_Paulo, sem horário de verão), via `TimeProvider` injetado
    (`TimeProvider.System` em produção; os testes trocam por relógio fixo). 02:00 UTC ainda é o dia anterior.
  - **`medidoPorMes`**: um item por mês de competência **que tem medição aprovada**, em ordem crescente, **sem preencher meses
    vazios** (nem zeros entre o primeiro e o último; o front completa a escala do gráfico se quiser). `competencia` é sempre o dia 1
    (`date_trunc('month')`: duas medições do mesmo mês somam numa linha). `valorMedidoAcumulado` é corrido até aquele mês e o do
    último item é igual a `valores.valorMedidoAcumulado`. Medição `pending_approval` e de outra obra nunca entram. Sem medição =
    lista vazia.
  - `obra.status` segue o mesmo formato do `GET /obras/{id}` (nome do enum: `EmAndamento | Concluida | Pausada`).
- **Dashboard admin, backend** (`feat/dashboard-admin`, 17/12; sem script SQL; **não compilado nem rodado**: ambiente sem `dotnet`).
  `GET /obras/{obraId}/dashboard-admin` e `GET /dashboard/comparativo`, ambas `RequireAuthorization("AdminOrMaster")` (Client 403,
  sem token 401). Contrato completo, JSON de exemplo e tabela de fórmulas em `backend/docs/API.md` > Módulo Dashboard Admin.
  - **Regra 7 (custo/margem nunca ao cliente):** DTO e rota separados (`DashboardAdminResponse`, `ComparativoResponse`); o
    `DashboardClienteResponse` não foi tocado. Testes (`Http/DashboardAdminTests.cs`): o JSON do dashboard do cliente, com lançamentos
    semeados, não tem chave com custo/margem/spi/cpi/agregado/peso nem os valores do financeiro; o grafo de tipos do DTO do cliente
    não alcança esses campos; e uma varredura dos endpoints registrados prova que só as duas rotas novas recebem o serviço admin, ambas
    com a política `AdminOrMaster`, e que nenhuma rota mistura o serviço do cliente com o do admin.
  - **Ordem da rota da obra:** `ObraService.GetByIdAsync` (404) → `EnsureAccessAsync` (403) → uma ida ao banco com 5 consultas
    agregadas, todas `WHERE obra_id`. O comparativo não tem `obraId`: acesso só pela política (`ObraAccessService` libera toda obra a
    Admin/Master hoje; se surgir restrição por obra para admin, o filtro entra no SQL do repositório).
  - **Fórmulas PROVISÓRIAS (engenheiro ainda não confirmou), todas em `IndicadoresObraCalculo`**, trocáveis num lugar só:
    avanço real = `Σ(peso × % concluído) / Σ peso` (mesma função do dashboard do cliente, que agora delega para ela; o cliente
    segue arredondando a 1 casa); avanço planejado = `Σ(peso × fração linear entre início e fim previstos) / Σ peso` (0 antes do
    início, 1 a partir do fim; etapa sem as duas datas fica fora e conta em `etapasSemDatas` + `avisos`); SPI = real/planejado
    (`null` se planejado = 0); EV = real/100 × contratado; CPI = EV/custo real (`null` se custo = 0); custo real = Σ de TODOS os
    lançamentos da obra (liberados ou não ao cliente); medido = medições `approved` + `invoice_issued`; margem R$ = medido − custo
    real; margem % = margem/medido × 100 (`null` se medido = 0); valor a medir = contratado − medido. Prazo: `diasRestantes`,
    `atrasoDias` (0 se concluída) e `desvioProjetadoDias` (ritmo constante: decorridos / (real/100) − (previsão − início), ±36500).
    `formulasProvisorias: true` + `rotuloFormulas` em toda resposta; vira `false` quando o engenheiro confirmar.
    Decimal sempre; arredonda só na borda (percentuais 1 casa, SPI/CPI 2, dinheiro 2; afastando de zero).
  - **Decisões de modelagem:** (a) `custoPorCategoria` sempre com as três categorias (`MaoDeObra`, `Material`, `Equipamento`,
    PascalCase como o Financeiro), com 0 se vazia; (b) `serieMensal` (custo e medido por mês + acumulados) preenche com 0 os meses
    sem dado entre o primeiro e o último (acima de 240 meses de intervalo não preenche, proteção contra data absurda), diferente do
    `medidoPorMes` do cliente, que não preenche; (c) etapa "atrasada" = não concluída com fim previsto anterior a hoje; (d) status do
    comparativo no request em snake_case (`em_andamento|concluida|pausada`), na resposta PascalCase; (e) comparativo não é paginado:
    até 200 obras por nome + `truncado`/`limite` (o envelope paginado do contrato HTTP não se aplica); busca literal com
    `ILIKE ... ESCAPE '\'` no SQL; sem N+1 (uma consulta para as obras e uma agregada por bloco para todas elas).
  - **Varredura do módulo Dashboard (cliente incluído):** `GET /obras/{id}/dashboard` já seguia o padrão (acesso → consultas com
    `obra_id` → 404, sem custo/margem); nenhum achado, nenhuma correção necessária além de passar a usar `IndicadoresObraCalculo` e
    `RelogioSaoPaulo` (refactor sem mudança de comportamento; testes do cliente intactos).
  - **Backlog / incertezas:** sem integração com Postgres nos testes (o SQL de `DashboardAdminRepository` não é coberto: `FILTER` não
    foi usado, mas `ANY(@ObraIds)` com `Guid[]`, `@Status::text IS NULL OR status = @Status::obra_status` e `date_trunc('month',
    coluna::timestamp)::date` precisam de um teste real no Mac); o avanço real usa todas as etapas e o planejado só as com datas
    (SPI engana com muitas etapas sem datas; o aviso cobre); sem Curva S (não é a série mensal em R$); sem filtro por obra para admin.
  - **A tela precisa saber:** exibir `rotuloFormulas` enquanto `formulasProvisorias`; `spi`, `cpi`, `margemPercentual` e
    `diasRestantes` podem ser `null` (mostrar "n/d", nunca 0); `margemReais` e `valorAMedir` podem ser negativos; `avisos` é texto
    pronto; `geradoEm` em UTC; a série para o gráfico já vem ordenada, completa e com acumulados; `etapas[].peso` é interno
    (só nesta tela); no comparativo `truncado: true` pede para refinar por status/busca.
- **Curva S, backend** (`feat/cronograma-curva-s`, 18/12; sem script SQL; **não compilado nem rodado**: ambiente sem `dotnet`).
  `GET /obras/{obraId}/curva-s`, `RequireAuthorization("AdminOrMaster")` (Client 403, sem token 401). Ordem: obra 404 →
  `EnsureAccessAsync` (403) → `IEtapaRepository.GetByObraIdAsync` (já preso a `obra_id` no SQL; sem repositório novo) → `CurvaSCalculo`.
  DTO próprio `CurvaSResponse` (só percentuais e datas; sem custo, margem nem R$). Contrato em `backend/docs/API.md` > Módulo Curva S.
  - **Sem histórico de avanço** (não há snapshot do % ao longo do tempo): o real do passado é uma **estimativa provisória**
    (`formulasProvisorias: true` + `rotuloFormulas`), por etapa: rampa linear de 0 até o `percentual_concluido` ATUAL entre o início
    (real, senão previsto, senão hoje) e o fim (real; senão previsto se 100%; senão hoje), ambos limitados a hoje. Ponderado pelo peso de
    TODAS as etapas, como o avanço real do dashboard.
  - **Ponto de hoje = dashboard por construção:** `CurvaSCalculo` reusa `IndicadoresObraCalculo` (`AvancoPlanejadoBruto`, `FracaoPlanejada`,
    `Peso` e a nova `MediaPonderada`, que o avanço real e o planejado também passaram a usar; refactor sem mudança de resultado). Como o fim da rampa
    é limitado a hoje, cada etapa vale exatamente seu % atual em hoje. Isso exigiu desvios do enunciado, todos documentados: (a) etapa com
    avanço e sem nenhuma data de início (nem real nem prevista) não pode ser datada: vale 0 antes de hoje e o % atual em hoje (degrau), e
    conta em `etapasSemDatas` (que aqui = sem as duas datas previstas OU com avanço sem data de início; o do dashboard conta só as
    sem datas previstas); (b) o real usa o denominador de TODAS as etapas (inclusive as sem datas), senão não bateria com o dashboard;
    (c) etapa com fim real e % < 100 (dado inconsistente) usa o % atual como alvo; (d) o 100% sem fim real usa o fim previsto, mas nunca
    depois de hoje.
  - **Pontos (SPEC omisso):** dia 1 de cada mês do mês da menor data (prevista ou real) até o dia 1 igual ou posterior à maior data
    PREVISTA (a borda de fechamento: se a maior data prevista é 30/12, o último ponto é 01/01 e o planejado fecha em 100; o enunciado
    dizia "mês da maior data prevista", que cortaria o planejado antes dos 100%). Sem datas previstas, o fim vem da maior data real.
    Ponto extra em hoje quando hoje está dentro do intervalo (sem duplicar o dia 1). Teto de 120 pontos: corta o fim, `truncado: true`
    e aviso. `avancoPlanejado/avancoReal/desvioPontos` de topo são sempre os de hoje, mesmo se hoje cair fora do intervalo.
    `desvioPontos` = real − planejado dos valores já arredondados. Sem etapas: 200 com `pontos: []`, não 404.
  - **Planejado `null`** (campo e pontos) quando nenhuma etapa tem as duas datas previstas, em vez de 0 como no dashboard (0 desenharia uma
    linha falsa); o dashboard segue devolvendo 0.
  - **Varredura do módulo Etapas:** `POST /etapas`, `GET/PUT /etapas/{id}` e `GET /obras/{obraId}/etapas` já seguem o padrão (acesso antes da
    validação; detalhe com `obra_id` no SQL); nenhuma correção necessária.
  - **Testes:** `CurvaSCalculoTests.cs` (cálculo, 14 casos à mão, incluindo dados inconsistentes e teto), `Http/CurvaSTests.cs` (401, 403
    sem vazar nome, 404, 200, valores, "hoje" igual ao dashboard admin, obra sem etapas, query ignorada, sem custo/margem/R$, rota só
    `AdminOrMaster`, DTO fora do grafo do cliente) e a rota nas listas de `WriteEndpointsAuthorizationTests` (403 Client e 401).
  - **Backlog / a confirmar com o engenheiro:** uma curva REAL de verdade exige histórico de avanço (tabela de snapshots do % por etapa,
    gravada a cada `PUT /etapas/{id}`: script 012, não criado nesta unidade); sem granularidade semanal (a 1.0.0 não aceita nenhum parâmetro);
    confirmar se a Curva S deve ser ponderada por peso ou por valor/custo previsto; a estimativa linear não mostra pausas nem retrabalho.
- **Rentabilidade, backend** (`feat/rentabilidade`, 20/12; sem script SQL; **não compilado nem rodado**: ambiente sem `dotnet`).
  `GET /obras/{obraId}/rentabilidade`, `RequireAuthorization("AdminOrMaster")` (Client 403, sem token 401). Ordem: obra 404 →
  `EnsureAccessAsync` (403) → consultas presas a `obra_id` → `RentabilidadeCalculo`. DTO próprio `RentabilidadeResponse` (grafo de tipos
  separado do dashboard do cliente; teste por reflexão). Contrato em `backend/docs/API.md` > Módulo Rentabilidade. Por obra (o SPEC põe o
  item no menu da obra; o cruzamento entre obras é o Comparativo).
  - **Sem duplicar:** custo, medido, etapas e obra vêm do `IDashboardAdminRepository.GetObraAsync` (a mesma leitura do dashboard admin) e
    a margem/avanço/série vêm de `IndicadoresObraCalculo`; só o faturado e o recebido têm repositório novo (`IRentabilidadeRepository`, 2
    consultas presas a `obra_id`). Por isso `valorMedido`, `custoReal`, `margemReais` e `margemPercentual` batem com o dashboard (teste).
  - **Valor contratado** = `obras.valor_contratado` (o mesmo do dashboard), não a soma de `contratos.valor_contratado`. **Medido** =
    medições `approved` + `invoice_issued` no mês de `competencia`; **faturado** = só `invoice_issued`; **recebido** = soma de `pagamentos`
    dos contratos da obra (a tabela só guarda pagamentos já recebidos; não há status) e é `null` com aviso se não houver nenhum
    pagamento (SPEC omisso: ausência de dado, não "R$ 0"). `margemDeCaixaReais` = recebido − custo real.
  - **Projeção (provisória, SPEC omisso):** custo estimado no término = custo real ÷ avanço real × 100 (`null` com avanço 0); margem
    projetada = contratado − custo estimado; % sobre o contratado (`null` se contratado = 0). Avanço < 10% (e > 0) = aviso de projeção instável;
    avanço 0 = aviso de indisponível.
  - **Custo por categoria:** sempre as 3 categorias (mesmo com 0), `percentualDoCusto` (null se custo = 0) e `percentualDaReceita` sobre o
    medido (null se medido = 0). **Série mensal:** do primeiro ao último mês com dado de custo OU medição, sem buracos, acumulados desde o
    primeiro mês; receita no mês de `medicoes.competencia`, custo no de `financeiro_lancamentos.mes_competencia`; teto de 120 meses
    (cortam-se os últimos, `truncado: true` + aviso; os totais seguem completos). Antes do teto, a regra de preenchimento é a do dashboard
    (acima de 240 meses de intervalo, só meses com dado).
  - **Testes:** `RentabilidadeCalculoTests.cs` (cálculo, à mão: cenário A, sem medição, só custo, margem negativa, recebido nulo e zero,
    avanço zero/baixo/10%, contratado 0, série com buraco, teto 120) e `Http/RentabilidadeTests.cs` (401, 403 sem vazar nome, 404, 200 Admin e
    Master, valores, isolamento entre obras, consistência com o dashboard admin, query ignorada, JSON do dashboard do cliente sem
    `custo/margem/rentabilidade/recebido/faturado`, DTO fora do grafo do cliente, rota única `AdminOrMaster`) e a rota nas listas de
    `WriteEndpointsAuthorizationTests`. **Varredura do módulo:** Dashboard admin e Curva S já seguem o padrão; nada a corrigir.
  - **Backlog / a confirmar com o engenheiro:** (a) confirmar as fórmulas de margem (sobre o medido ou sobre o contratado) e da projeção;
    (b) rentabilidade por categoria de custo × orçado exigiria orçamento por categoria, que o modelo não tem (a categoria só tem custo
    realizado); (c) sem comparação entre obras aqui (está no Comparativo); (d) recebido só soma pagamentos: não há previsão de recebimento
    nem prazo (sem fluxo de caixa futuro); (e) a leitura usa 2 idas ao banco (dashboard admin + faturado/recebido; unificar numa só se pesar), sem integração com
    Postgres nos testes (repositório falso), como nos outros módulos.
- **KPIs, backend** (`feat/kpis`, 20/12; sem script SQL; **não compilado nem rodado**: ambiente sem `dotnet`).
  `GET /obras/{obraId}/kpis`, `RequireAuthorization("AdminOrMaster")` (Client 403, sem token 401). Ordem: obra 404 → `EnsureAccessAsync`
  (403) → leitura presa a `obra_id` → `KpisCalculo`. DTO próprio `KpisResponse` (grafo de tipos separado do dashboard do cliente; teste
  por reflexão). Contrato em `backend/docs/API.md` > Módulo KPIs.
  - **Sem duplicar e sem repositório novo:** obra, etapas e custo por mês vêm do `IDashboardAdminRepository.GetObraAsync` (a mesma leitura
    do dashboard admin); SPI, CPI, EV, avanço real/planejado e desvio de prazo são as funções de `IndicadoresObraCalculo`, e os pontos
    da série são os da Curva S (`CurvaSCalculo`). Por isso o topo e o ponto de hoje batem com o dashboard admin (teste HTTP e de cálculo).
  - **Desvio de prazo (SPEC omisso, provisório):** projeção linear do ritmo: duração projetada = (hoje − início previsto) ÷ (avanço real ÷ 100);
    `fimProjetado` = fim previsto + desvio (= início previsto + duração projetada); `desvioPrazoDias` = `fimProjetado` − `fimPrevisto` em dias,
    positivo = atraso (a mesma fórmula do `desvioProjetadoDias` do dashboard, limitada a ±36500). Início e fim previstos são os da OBRA
    (`obras.data_inicio` e `data_previsao_termino`). `null` sem as duas datas, com avanço real 0, obra ainda não iniciada (início ≥ hoje),
    fim previsto ≤ início ou projeção fora do calendário (além de 9999; sem 500).
  - **Série mensal:** pontos da Curva S (dia 1 de cada mês + o ponto de hoje, com a data de hoje no campo `mes`; até 120, `truncado` + aviso).
    Avanço real do passado é ESTIMADO; EV do ponto = avanço real do ponto × contratado; SPI/CPI do ponto idem; depois de hoje avanço real,
    EV, SPI e CPI são `null`. `custoRealAcumulado` = lançamentos com competência até o mês do ponto; **do ponto de hoje em diante vale o custo
    real total** (o mesmo do dashboard; assim a série não decresce e o ponto de hoje bate). Mês sem lançamento repete o acumulado.
  - **Avisos:** obra sem etapas (200 com série vazia); etapas sem datas previstas (da Curva S); obra sem início/fim previstos; avanço real 0;
    custo real 0 (CPI indisponível); prazo não projetável; série cortada em 120.
  - **Robustez:** divisão que estoura vira `null`; soma/diferença de dinheiro satura em `decimal.MaxValue/MinValue`; datas 0001/9999 não
    estouram (teste).
  - **Fora do escopo (decisão do orquestrador):** indicadores de **qualidade** (NCFs, acidentes, checklists, fotos de RDO) não têm modelo
    de dados; entram só com schema novo (backlog 1.1).
  - **Testes:** `KpisCalculoTests.cs` (cenário normal, série, ponto de hoje = dashboard, SPI/CPI < 1 e > 1, desvio de prazo positivo/negativo/zero/nulo,
    sem datas, avanço 0, AC 0, obra não iniciada, sem etapas, série com buraco, competências somadas, teto de 120, valores extremos e anos
    0001/9999) e `Http/KpisTests.cs` (401, 403 sem corpo, 404, 200 Admin e Master, valores, isolamento entre obras com valores marcadores,
    consistência com o dashboard admin, obra vazia, teto de 120, query ignorada, JSON do dashboard do cliente sem `spi/cpi/valorAgregado/custo`,
    DTO fora do grafo do cliente, rota única `AdminOrMaster`) e a rota nas duas listas de `WriteEndpointsAuthorizationTests`.
    **Varredura do módulo:** Dashboard admin, Curva S e Rentabilidade já seguem o padrão (404 → acesso → leitura presa à obra); nada a corrigir.
  - **A confirmar com o engenheiro:** (a) fórmulas de SPI/CPI/EV; (b) a projeção de prazo linear; (c) se "qualidade" é obrigatória na 1.0.0.
- **Rentabilidade, front** (`feat/rentabilidade`, 20/12; SPEC §6 item 10 só diz "margem real, receita vs. custo, nunca visível ao
  cliente"; aparência: KPIs/cards/gráficos do `dashboard.png` e `financeiro.png`; o protótipo compara projetos, aqui é por obra).
  **Tela entregue** (checkbox do item 10 segue `[ ]` até o fim do ciclo). `interfaces/rentabilidade.ts` (espelha o DTO),
  `modules/rentabilidade/` (`api`, `hooks` com chave `['obra', obraId, 'rentabilidade']`, `constants`, `indicadores`, `components/`, `pages/RentabilidadePage`),
  fixtures em `test/rentabilidade.ts`, mock de captura `e2e/mocks/rentabilidade.json` (rota `/admin/obras/a1/rentabilidade`).
  - **Rota e menu:** `/admin/obras/:obraId/rentabilidade` (Admin e Master; Client → `/sem-permissao` sem chamar a API) e item "Rentabilidade"
    (`TrendingUp`) em `ADMIN_NAV.obra` entre "Contratos" e "Relatório fotográfico" (bloco da obra passa a 14 itens; menu do cliente não muda).
  - **Composição:** alertas (info com `rotuloFormulas`, reserva local só se vazio; warning com `avisos`, e reserva se `truncado` sem aviso) →
    8 KPIs em duas fileiras (Receita medida, Custo real, Margem R$ e %, Saldo a medir / "Medido acima do contratado" em vermelho; Contratado,
    Faturado, Recebido, Margem de caixa) → card "Receita vs. custo por mês" (abas Mensal: barras `--chart-1`/`--chart-3`; Acumulado: 2 linhas +
    margem acumulada `--chart-2`; Tabela: tabela visível de 7 colunas, `table-fixed`) → "Custo por categoria" (`ProgressBar` do
    `percentualDoCusto` + `percentualDaReceita`) e "Projeção no término" lado a lado. Margem direita do gráfico 32px.
  - **Decisões onde o SPEC é omisso:** margem verde se > 0, vermelha se < 0, cinza se 0 ou nula; `null` sempre "n/d" (nunca 0); sem movimento
    (série vazia, custo 0 e medido 0) os KPIs ficam e os três cards dão lugar a "Sem lançamentos nem medições ainda"; título da página
    fixo "Rentabilidade" (a resposta não traz o nome da obra); a aba Tabela é visível (não `sr-only` como no dashboard).
  - **Segurança:** custo real, margem, receita e recebido existem só neste módulo e em `interfaces/rentabilidade.ts`; nenhum módulo do cliente os
    importa nem chama o endpoint (teste: Client sem chamada).
  - **Testes antigos ajustados** (bloco da obra de 13 para 14 itens e índices): `EstoqueAcesso`, `PrestadoresAcesso`, `NotificarClienteAcesso`,
    `ProximasAcoesAcesso`, `UsuariosAdminAcesso` (lista completa de rótulos) e os e2e `estoque`, `prestadores`, `proximas-acoes`.
- **KPIs, front** (`feat/kpis`, 20/12; SPEC §6 item 19 só diz "KPIs (SPI/CPI, qualidade)"; aparência: `kpis.png` (4 KPIs no topo + card
  "Evolução SPI / CPI") e o card de gráfico de linhas da Curva S; **sem o card "Indicadores de qualidade"**: NCFs, acidentes, checklists e
  fotos de RDO não existem no sistema, fora da 1.0.0). **Tela entregue** (checkbox do item 19 segue `[ ]` até o fim do ciclo).
  `interfaces/kpis.ts` (espelha `KpisResponse`), `modules/kpis/` (`api`, `hooks` com chave `['obra', obraId, 'kpis']`, `constants`,
  `indicadores`, `components/`, `pages/KpisPage`), fixtures em `test/kpis.ts`, mock de captura `e2e/mocks/kpis.json` (rota `/admin/obras/a1/kpis`).
  - **Rota e menu:** `/admin/obras/:obraId/kpis` (Admin e Master; Client → `/sem-permissao` sem chamar a API) e item "KPIs" (`Gauge`) em
    `ADMIN_NAV.obra` entre "Rentabilidade" e "Relatório fotográfico" (bloco da obra passa a 15 itens; menu do cliente não muda).
  - **Composição:** alertas (info com `rotuloFormulas`, reserva local só se vazio; warning com `avisos`, e reserva se `truncado` sem aviso) →
    4 KPIs (SPI com "No prazo/Atrasado/Adiantado", CPI com "Dentro do orçamento/Acima do orçamento", Desvio de prazo em dias, Desvio de custo em R$)
    → linha de apoio de 6 cards em 3 colunas (Avanço planejado × real com p.p., Valor agregado (EV), Custo real (AC), Valor contratado, Início e
    fim previstos, Fim projetado) → card "Evolução do SPI e do CPI" (abas Gráfico: linhas SPI `--chart-1` e CPI `--chart-2`, referência tracejada
    em 1,00, linha vertical e marcador maior no ponto de hoje, nulos criam lacuna; Tabela: 7 colunas visíveis, `table-fixed`, coluna Mês flexível,
    "Hoje (dd/mm/aaaa)" na linha do ponto de hoje) e nota de rodapé "o passado é estimado; só o ponto de hoje é exato".
  - **Decisões onde o SPEC é omisso:** cortes de cor de SPI/CPI **provisórios** (do orquestrador): >= 1,00 verde, 0,90 a < 1,00 âmbar, abaixo
    vermelho, nulo cinza (constantes `CORTE_VERDE`/`CORTE_AMBAR` em `modules/kpis/constants.ts`, trocar num lugar só); desvio de prazo e de
    custo: positivo (atraso / acima do previsto) vermelho, negativo verde, zero ou nulo cinza; `null` sempre "n/d" (nunca 0); no eixo X o ponto de
    hoje se chama "Hoje" (a data de hoje vem em `mes`, não o dia 1); obra sem etapas (série vazia): os KPIs ficam e o card dá lugar a
    "Sem etapas ainda"; título fixo "KPIs"; sem toast.
  - **Segurança:** custo real, valor agregado e CPI existem só neste módulo e em `interfaces/kpis.ts`; nenhum módulo do cliente os importa nem
    chama o endpoint (testes: Client sem chamada e varredura dos fontes).
  - **Testes antigos ajustados** (bloco da obra de 14 para 15 itens e índices): `EstoqueAcesso`, `PrestadoresAcesso`, `NotificarClienteAcesso`,
    `ProximasAcoesAcesso`, `UsuariosAdminAcesso` (lista completa de rótulos), `RentabilidadePage` (vizinho seguinte de Rentabilidade agora é KPIs)
    e os e2e `estoque`, `prestadores`, `proximas-acoes` (contagem de links do bloco da obra; e2e editados, não executados pelo builder).
  - **Testes mínimos do builder** (`modules/kpis/pages/KpisPage.test.tsx`, 12): acesso por role (Client sem chamada), KPIs, `rotuloFormulas` e
    avisos, "n/d", reserva local, aba Tabela, gráfico acessível, vazio, erro 500, posição no menu e varredura dos fontes. O tester amplia (lista
    cheia de 120 meses em `*Limite.test.tsx`, e2e).
- **RDO, front** (`feat/rdo`, 20/12; SPEC §6 item 6 só cita o nome; contrato em "RDO, backend"; aparência: `rdo.png` (só a ordem no menu e o
  vazio "Nenhum RDO...") + padrão de lista com diálogo de Prestadores e período/paginação do Histórico). **Tela entregue** (checkbox do item 6
  segue `[ ]` até o fim do ciclo). `interfaces/rdo.ts` (espelha `RdoResponse`/`RdoResumoResponse`/request), `modules/rdo/` (`api` com
  `encodeURIComponent` em todo segmento, `hooks` com chaves `['obra', obraId, 'rdo', 'lista'|'detalhe', ...]`, `constants` com os mapas
  `CLIMA_REQUEST`/`CLIMA_DA_RESPOSTA` e `CONDICAO_REQUEST`/`CONDICAO_DA_RESPOSTA`, `rdoForm` (Zod), `filtros`, `components/`,
  `pages/RdoAdminPage`), fixtures em `test/rdo.ts`, mock de captura `e2e/mocks/rdo.json` (rota `/admin/obras/a1/rdo`).
  - **Rota e menu:** `/admin/obras/:obraId/rdo` (Admin e Master; Client → `/sem-permissao` sem chamar a API) e item "RDO" (`ClipboardList`) em
    `ADMIN_NAV.obra` entre "Gantt editável" e "Medições" (ordem do protótipo; bloco da obra passa a 16 itens; menu do cliente não muda).
  - **Página:** título "RDO — diário de obra", botão "Novo RDO" nas ações do `PageSection`, card "Diários registrados" com período (De/Até,
    validação fim ≥ início antes de chamar a API, "Limpar"), tabela paginada (20 por página, data mais nova primeiro): data dd/mm/aaaa + dia da
    semana curto, clima manhã/tarde com ícone + texto, condição em badge (Normal verde, Parcial âmbar, Paralisado vermelho), pessoas, resumo
    dos serviços (truncado com `title`), "Com ocorrências" (badge âmbar) ou "—", ações Ver/Editar/Remover. Estados: skeleton, vazio ("Nenhum RDO
    registrado" + dica; com filtro "Nenhum RDO neste período"), erro com "Tentar de novo" (`ErrorState`), 404/403 de obra com link ao hub.
  - **Diálogos:** Ver (`RdoDetalheDialog`, somente leitura: clima, condição, equipe em tabela com total, textos com quebra de linha preservada,
    autor, criado e atualizado); Novo/Editar (`RdoDialog` + `RdoForm`; ao editar busca o detalhe e só monta o formulário com ele; a query de
    detalhe tem `gcTime: 0` para nunca preencher o formulário com cópia velha); Remover (`RemoverRdoDialog`, "a exclusão é definitiva" e libera a
    data). Sucesso = `Alert` na página ("RDO registrado.", "RDO atualizado.", "RDO removido."), sem toast; `useDevolverFoco` nos três.
  - **Formulário** (React Hook Form + Zod espelhando o validator): Data (padrão hoje, `max` = hoje local, ≥ 2000-01-01), Condição de trabalho e
    Clima da manhã/tarde (selects com "Selecione": sem padrão para não gravar dado errado em silêncio), Equipe presente (lista dinâmica
    função 1–80 + quantidade 1–999, até 30, funções distintas sem diferenciar maiúsculas, total ao vivo, "Adicionar função" desabilitado em 30),
    Serviços executados (obrigatório, 4000, contador), Ocorrências (4000) e Observações (2000) opcionais. Texto longo recusa controle (menos
    `\n` `\t`) e direção do texto; função recusa qualquer controle. 400 do servidor mapeado aos campos, inclusive `Equipe[i].Funcao|Quantidade`
    na linha certa (o que não casar vai num alerta geral); **409 aparece no campo Data**.
  - **Histórico:** rótulos `rdo_criado`, `rdo_atualizado`, `rdo_removido` e entidade `rdo` em `historico/constants.ts` (lista do teste
    atualizada; é ação nova de verdade do backend).
  - **Cache:** escrita invalida só `['obra', obraId, 'rdo', 'lista']` (qualquer período/página); o detalhe tem `gcTime: 0` e some ao fechar
    o diálogo (reler o que está aberto só gastaria uma chamada). Troca de período volta à página 0.
  - **Segurança:** o cliente não tem rota, item de menu nem DTO do RDO; nenhum módulo de cliente importa `modules/rdo`.
  - **Testes do builder** (`modules/rdo`, 75 com os vizinhos; o tester amplia): `RdoAcesso` (Admin/Master, Client 403 sem chamada, sem login,
    menu), `RdoLista` (ordem, data/dia da semana, clima, condição, ocorrências, carregando, vazio, vazio com período, 500 com retry, 404, paginação,
    período e validação), `RdoForm` (registrar, equipe dinâmica e total, validações Zod, 400 por campo/linha, 409 na Data, 500, editar com PUT
    completo, detalhe com falha, sem cópia velha), `RdoRemoverDetalhe`, `RdoFoco`, `RdoLimite` (100 linhas e equipe de 30 funções, `lucide-react`
    stubado), `rdoForm.test.ts`. Fixtures em `test/rdo.ts`; e2e `e2e/rdo.e2e.ts` (criar com equipe e ver na lista; Master e menu; Client barrado),
    **editado e não executado pelo builder**.
  - **Testes antigos ajustados** (bloco da obra de 15 para 16 itens e índices): `EstoqueAcesso`, `PrestadoresAcesso`, `NotificarClienteAcesso`
    (índice 12 → 13), `ProximasAcoesAcesso`, `UsuariosAdminAcesso` (lista completa de rótulos) e os e2e `estoque`, `prestadores`,
    `proximas-acoes` (contagem de links do bloco da obra; e2e editados, não executados pelo builder).
- **Curva S, front** (`feat/cronograma-curva-s`, 20/12; SPEC §6 item 4 só diz "Cronograma — com Curva S"; aparência: `cronograma.png`
  para a linha do tempo e o card "Curva S" do `referencia.html` (gráfico de linhas, planejado × real), sem o seletor de linha de base).
  Rota `/admin/obras/:obraId/cronograma` (Admin e Master; Client → `/sem-permissao` sem chamar API) e item "Cronograma" (`CalendarDays`)
  em `ADMIN_NAV.obra` entre "Próximas ações" e "Gantt editável" (bloco da obra passa a 13 itens; menu do cliente não muda).
  - **Mesmo módulo, uma página:** `CronogramaPage` ganhou a prop `mostrarCurvaS` (padrão `ObraHubPage obraPath`); a rota do admin passa a
    prop, a do cliente não. O cliente nunca monta `CurvaSCard`, então nunca chama `/curva-s` nem mostra "Curva S" (teste prova). O admin usa os
    mesmos KPIs e linha do tempo do cliente: `GET /obras/{id}/etapas` não filtra por visibilidade e a linha do tempo não mostra peso.
  - **Composição (SPEC omisso):** KPIs de etapas → card "Curva S" → linha do tempo. O card tem seus avisos (faixa info com `rotuloFormulas`
    enquanto `formulasProvisorias`; faixa de atenção com `avisos`, `etapasSemDatas` e `truncado`, com texto local só se `avisos` vier vazio),
    3 KPIs de hoje (Planejado hoje, Real hoje (estimado), Desvio em p.p.: negativo `danger`, ≥ 0 `success`, nulo "n/d") e abas Gráfico/Tabela.
    Obra sem etapas: a página mostra o vazio do cronograma e não monta o card.
  - **Gráfico (Recharts, padrão copiado de `SerieMensalGrafico`, sem importar de outro módulo):** eixo X mensal ("Mar/26") só nos dias 1
    (o ponto de hoje não leva rótulo; passo fixo acima de 12 meses), eixo Y 0–100%, Planejado `--chart-1` cheia, Real estimado `--chart-3`
    tracejada (indica estimativa), linha vertical "Hoje" em `--danger` quando o ponto de hoje está na série (a mesma cor do "Hoje" da linha do
    tempo). O real `null` depois de hoje faz a linha parar. Legenda à mão com as mesmas constantes (`constants.ts`).
  - **Estados do card:** carregando (Skeleton), erro (`ErrorState` com código do suporte e "Tentar novamente", sem derrubar a página),
    vazio ("Sem etapas com datas para montar a curva"; os KPIs mostram "n/d" quando o backend manda `null`). Query `['obra', obraId, 'curva-s']`;
    o Gantt editável (outro módulo) não a invalida, mas ela é refeita ao reentrar na tela (staleTime 0).
  - **Testes antigos ajustados** (bloco da obra do admin 12 → 13 itens, índices deslocados): `ProximasAcoesAcesso`, `PrestadoresAcesso`,
    `EstoqueAcesso`, `NotificarClienteAcesso`, `UsuariosAdminAcesso`. Novo: `CronogramaAdmin.test.tsx`. Mock de captura:
    `frontend/e2e/mocks/cronograma-admin.json`.
  - **Rodada 1 de design (20/12):** o último rótulo do eixo X ("Mar/27") saía cortado ("Mar/2") porque a margem direita do `ComposedChart`
    era 16px; passou a 28px (`CurvaSGrafico`). Medido nas capturas 1440 e 1280: rótulo inteiro e sem rolagem horizontal.
- **Dashboard admin, front** (`feat/dashboard-admin`, 18/12; SPEC §6 item 2 diz só "Dashboard — inclui Comparativo entre obras", sem
  detalhes; referência visual `dashboard.png`, que mostra o comparativo como card do dashboard; aqui virou tela própria). `modules/dashboard-admin`,
  tipos em `interfaces/dashboardAdmin.ts` (só admin: custo real, margem, SPI, CPI, valor agregado e peso; nada disso entra em
  `interfaces/dashboard.ts` nem nas telas do cliente). Chaves `['obra', id, 'dashboard-admin']` e `['dashboard','comparativo', filtros]`.
  Fixtures e handlers em `src/test/dashboardAdmin.ts`; mocks de captura `frontend/e2e/mocks/dashboard-admin.json` (rota `/admin/obras/a1`) e
  `comparativo.json` (rota `/admin/comparativo`).
  - **Dashboard da obra:** título = nome da obra + badge de status. Faixas acima dos KPIs: `Alert info` com o `rotuloFormulas` do
    backend enquanto `formulasProvisorias` (texto padrão "Indicadores com fórmulas provisórias, a confirmar com o engenheiro." só como
    reserva quando vier nulo/vazio; vale também no comparativo; corrigido na rodada de fix do tester), e `Alert warning` quando `etapasSemDatas > 0` (usa o texto
    de `avisos` do backend; sem texto, um padrão). Duas fileiras de 4 KPIs: contratado, medido, a medir (negativo vira "Medido acima do
    contratado", sem sinal, danger), custo real; margem (R$, hint com o %), SPI, CPI, avanço real (hint com o planejado). `null` = "n/d", nunca 0.
    Cores de SPI/CPI (>= 1 verde, 0,9 a < 1 âmbar, < 0,9 vermelho) são decisão do builder, provisória como as fórmulas; margem
    negativa = vermelho. Abaixo: série mensal (3 colunas) e, ao lado (2), "Prazo" e "Custo por categoria"; por fim a tabela de etapas.
  - **Gráfico (Recharts, mesma versão e abordagem do cliente):** abas Mensal (barras lado a lado: valor medido `--chart-1`, custo real
    `--chart-3`) e Acumulado (duas linhas com ponto, mesmas cores); legenda feita à mão com as mesmas constantes (8d), tabela `sr-only`
    com os cinco números por mês, `role="img"` com resumo. A API já completa os meses vazios com 0 (não há `completarMeses`). Sem a série: vazio tracejado.
  - **Prazo:** início, previsão, dias restantes (vencido = "Passou há N dias", danger), atraso e desvio projetado (positivo = "Termina N
    dias depois da previsão"). **Custo por categoria:** três linhas com barra em token (`--chart-2` mão de obra, `--chart-1` material,
    `--chart-3` equipamento) e a fatia % só como desenho (exibição); todas zeradas = vazio tracejado.
  - **Etapas:** `table-fixed` com `colgroup` (peso, % concluído, % planejado, período previsto e realizado, situação); nome truncado com
    `title`; `percentualPlanejado` nulo = "—"; badge "Atrasada" (danger) tem prioridade sobre o status da etapa.
  - **Comparativo:** card com filtros (busca com debounce de 300 ms via `useValorComAtraso`, máx. 150; status em `NativeSelect`, enviado
    em snake_case) e tabela (nome, status, contratado, medido, custo real, margem %, SPI, CPI, avanço real / planejado, link "Abrir" para
    `/admin/obras/:id`). `Alert info` das fórmulas provisórias e `Alert warning` quando `truncado` ("Mostrando só as primeiras N obras").
    Estados: carregando (Skeleton), erro (`ErrorState`), vazio sem e com filtro (com "Limpar filtros"). Não paginado (o backend não pagina).
    `diasRestantes` do comparativo não é exibido (o SPEC lista só as colunas acima). Margem negativa sai em `danger` (rodada de design,
    18/12): o item do comparativo não traz `margemReais`, então o tom usa o sinal de `margemPercentual` via `margemTone` (mesma regra do KPI).
    Tabela com `table-fixed` + `colgroup` (3ª rodada de design, 18/12): em 1280 a coluna "Obra" tinha ~100px; Margem `w-[4.5rem]` e
    Avanço real/plan. `w-28` devolveram ~124px à "Obra" (medido na captura em 1280; valores em R$ e cabeçalho "Dashboard" sem corte).
  - **Testes antigos afetados:** `DashboardCliente.test.tsx` ("Admin/Master em /admin/obras/:obraId continua com o placeholder", 2 casos)
    ficou obsoleto pela decisão de substituir o placeholder: o tester troca por cobertura do dashboard admin. Os testes de ordem da sidebar
    em `PipelineAcesso` (índice do Pipeline 1 para 2) e `UsuariosAdminAcesso` (lista completa de `ADMIN_NAV.empresa`) foram ajustados só
    para incluir o novo item. Fumaça do builder em `pages/DashboardAdminFumaca.test.tsx` (3 testes).
- **Dashboard do cliente, front** (`feat/dashboard-cliente`, 20/10). `modules/dashboard`, rota `/cliente/obras/:obraId` (item
  "Dashboard" da sidebar, `end`; substitui o placeholder `ClientObraPage`, removido; o do admin `/admin/obras/:obraId` segue
  placeholder). Tipos em `interfaces/dashboard.ts` (sem campos internos). Chave `['obra', id, 'dashboard']`. Título da página = nome
  da obra (enquanto carrega, "Dashboard"). Layout `lg:grid-cols-5`: "Avanço por etapa" (2 colunas) + gráfico (3), cards esticados à mesma altura (sem `items-start`).
  - **KPIs:** Avanço físico (`58,5%`, hint "Calculado a partir das etapas"); Prazo restante (`72 dias` verde + "Previsão: dd/mm/aaaa";
    `Vence hoje` âmbar; `Prazo vencido há N dias` vermelho + "Previsão era ..."; `Sem prazo definido` neutro; os textos longos em 15px
    para caber em 1280); **Custo acumulado** = `valorMedidoAcumulado`, hint "medições aprovadas" + "Pago: R$ x"; **Valor restante** com
    "de R$ contratado". Decisão: `totalPago` vai como linha secundária do card Custo acumulado (o "de R$ contratado" já ocupa o hint do
    Valor restante), e nunca como o valor principal. Restante negativo: o rótulo vira **"Acima do contratado"** e o valor sai sem
    sinal, em danger (igual ao "Pago a mais" de Contratos); zero = verde; positivo = âmbar. Regras em `kpis.ts` (puro, testado).
  - **Avanço por etapa:** linha = `ProgressBar` (nome truncado com `title` + % à direita) + `Badge` do `utils/etapaStatus` (mesmo
    tom na barra e no badge); `h-11` em todas; ordem do backend; vazio tracejado. `ProgressBar` ganhou `truncate`/`title` no
    rótulo e `gap-2` (nome longo não encosta no %).
  - **Gráfico (Recharts, `ComposedChart`):** barras `valorMedido` (`--chart-1`) + linha com pontos `valorMedidoAcumulado`
    (`--chart-3`, âmbar: sem verde/vermelho de status, legível por daltônicos); cores em `constants.ts` e usadas também na legenda
    feita à mão (8d). Eixo X `Mar/26` (`formatMonthYearShort`); eixo Y compacto em BRL (`R$ 100 mil`, `formatCurrencyCompact` em
    `utils/format`) com teto redondo de 4 intervalos (`maximoDoEixo`, evita "R$ 95 mil/190 mil"); tooltip em BRL completo; grade só
    horizontal tracejada; sem animação; altura fixa 280px; `ResponsiveContainer` com `initialDimension`. Todo mês tem rótulo até 12
    meses; acima, `interval` numérico fixo `ceil(meses/10)-1` (espaçamento regular; 30 meses = a cada 3). Meses sem medição entre o primeiro e o último são **completados no front** (`completarMeses`:
    medido 0, acumulado mantido; sem completar se o intervalo passar de 120 meses). `role="img"` + `aria-label` (período e acumulado
    final) e **tabela `sr-only`** (Mês, Medido no mês, Acumulado) fora do `img`, para leitor de tela; sem botão "Ver tabela". 1 mês =
    uma barra e um ponto; vazio = "Ainda não há medições aprovadas".
  - **Base de teste:** `test/setup.ts` ganhou um stub mínimo de `ResizeObserver` (o `ResponsiveContainer` o exige; jsdom não tem). Sem
    layout real no jsdom: o gráfico renderiza com a `initialDimension`; teste que dependa de medida é e2e. Mock de captura em
    `e2e/mocks/dashboard.json`.
  - Erros: `ErrorState` com retry (403 = "Você não tem permissão para esta ação."; 500 com requestId). Obra sem etapas/medições não é
    erro (cada card mostra o vazio). Sem status da obra na tela (a constante de rótulo mora em `modules/obras`).
  - Testes antigos afetados: nenhum falhou (placeholder do Dashboard do cliente não tinha teste).
- Shell: "← Minhas obras" (volta ao hub) fica no `AppShell` e aparece em toda tela da obra, não só no Dashboard.
  Hover dos itens da sidebar: fundo escuro e texto claro (tokens `--sidebar-hover`, `--sidebar-hover-empresa`,
  `--sidebar-hover-foreground`), azul no bloco da obra e verde no da empresa. Pedido do Guilherme (18/10).
- Título de mês ("Setembro de 2026"): `formatMonthYearTitle` em `utils/dates.ts` (o CSS `capitalize`
  deixava "De" maiúsculo).

- **Achado da revisão humana vira ajuste no harness** (regra, skill, agente ou checklist do reviewer), não só correção
  de código. Regra que já existia e passou mesmo assim → repetir no checklist de quem executa e no critério de
  quem revisa. Primeira aplicação (18/10, Relatório mensal): filtro de status no SQL, `EnsureAccessAsync` mesmo em
  endpoint só de admin, piso de severidade do security-reviewer, navegação comum no `AppShell`, título de mês,
  hover/foco no checklist visual.

- **Estrutura de pastas = modelo "por módulos"** (escolha do Guilherme, 18/10): `src/modules/<tela>/` + base plana na
  raiz de `src/` (`components/` com `ui/` do shadcn, `interfaces/`, `utils/`, `services/`, `auth/`, `hooks/`) +
  `layouts/` (shell e navegação) + `routes/`. Substitui `app/` + `features/` + `shared/`. Fronteiras no `.oxlintrc.json`.
- **Formatação = Prettier** (escolha do Guilherme, 19/10): ponto e vírgula, aspas simples, vírgula final, 120 colunas
  (`.prettierrc.json` na raiz), só em `frontend/` e `scripts/` (Markdown e backend fora). `npm run format` /
  `npm run format:check`; o pre-commit bloqueia arquivo staged não formatado. Motivo: um `Edit` engolia o espaço em
  `AppRoutes.tsx` e lint/typecheck não pegavam. Commit só de formatação listado em `.git-blame-ignore-revs`.

- Hub admin + Gantt editável (`feat/etapas-admin`, primeira tela admin). **Hub:** `ObraHubPage` virou reutilizável por papel
  (props `obraPath`, `title`, `description`, `emptyMessage`), `useObras(pageIndex, pageSize)` com chave
  `['obras', pageIndex, pageSize]` e `keepPreviousData`; paginação genérica em `components/Pagination.tsx` (a do Financeiro,
  `LancamentosPaginacao`, continua no módulo dele). `/admin` agora é o Hub; o item "Dashboard" do bloco da empresa (que
  apontava para `/admin`) saiu (o bloco some até as telas da empresa existirem); `AdminDashboardPage` virou
  `AdminObraDashboardPage` (placeholder em `/admin/obras/:obraId`). **Nav da obra no admin:** "Dashboard" (`end`) e "Gantt
  editável" (ícone `ChartNoAxesGantt`); o "← Meus projetos" do AppShell já volta ao `/admin` (`nav.hub`). **Gantt:** tabela
  (#, Etapa, Previsto, Real, % exec. com `ProgressBar hideLabel`, Status em `Badge` pelo mapa de status, Peso, "Editar") +
  `Dialog` único para criar e editar. Edição = `PUT /etapas/{id}` com todos os campos; criação ("+ Etapa") = `POST /etapas`
  só com nome, ordem (padrão = maior + 1), peso e datas previstas (nasce 0% / `nao_iniciada`). Formulário com RHF + zod:
  campos como texto (`etapaForm.ts` converte para número/null), regras do `UpdateEtapaRequestValidator` espelhadas num
  `superRefine` (backend é a fonte); o % sugere o status (0 → não iniciada, 100 → concluída, senão em andamento) sem travar
  o select; erro 400 `{ errors: { Campo: [msg] } }` vira mensagem no campo (chave PascalCase → camelCase), o que não casa e
  403/404/500 viram `Alert` no diálogo (500 com `requestId`). Sucesso: fecha, `Alert` de sucesso discreto na página e
  invalida `['obra', id, 'gantt' | 'cronograma' | 'etapas']` (Cronograma e Projetos/Relatório fotográfico do cliente).
  Sem excluir etapa (decisão do backend). Dinheiro não entra na tela. **Base nova:** `components/ui/dialog` (Radix Dialog,
  escrito a partir do código padrão do shadcn porque o registro estava bloqueado na nuvem; dependência
  `@radix-ui/react-dialog`), `ui/input`, `ui/native-select` (`<select>` nativo), `components/FormField` (label + controle +
  erro/dica, com `aria-invalid`/`aria-describedby`), `components/Pagination`, `utils/etapaStatus.ts` (rótulos/cores de status
  e `etapaStatusInfo`, movidos do `modules/cronograma/constants.ts`, que re-exporta) e `formatPercent` em `utils/format.ts`.
  `ProgressBar` ganhou `hideLabel` (rótulo só para leitor de tela). `EtapaCronograma` ganhou `percentualConcluido` (obrigatório)
  e `interfaces/etapa.ts` os tipos `EtapaCreateRequest`/`EtapaUpdateRequest`.
  Testes antigos ajustados por causa do campo novo/da decisão mudada: fixtures de `Cronograma.test`, `timeline.test` e
  `e2e/cronograma` (+ mock), nomes acessíveis das barras (", N% concluído"), remoção do assert "cliente não vê %" e o
  `ProtectedRoute.test` (admin em `/admin` agora vê "Meus projetos").
- **Financeiro admin, backend** (`feat/financeiro-admin`, 20/10; sem script SQL; contrato completo em `backend/docs/API.md` →
  Módulo Financeiro). Pronto para a tela admin "Financeiro — edição completa" (SPEC §6 item 8):
  - **Lista admin** `GET /obras/{id}/financeiro/lancamentos`: Admin/Master recebem **todos** (liberados ou não) no DTO completo
    (`visivelCliente`, `createdByUserId`, `anexos`); cliente, só os liberados no DTO reduzido. Filtros opcionais só do admin
    (`visivelCliente=true|false`, `categoria`, `competencia=yyyy-MM`; inválido = 400 `{ message }`), todos parametrizados no SQL
    (contagem e itens); o cliente os ignora. Ordem estável: `data_lancamento DESC, created_at DESC, id`.
  - **Resumo** `GET /obras/{id}/financeiro/resumo` (`AdminOrMaster`): `totalLancado`, `totalLiberadoCliente`, `totalNaoLiberado`,
    `quantidadeLancamentos/Liberada/NaoLiberada` num SQL agregado (`WHERE obra_id`, `FILTER`). Tem custo real: cliente = 403 (teste).
  - **Edição** `PUT /financeiro/lancamentos/{id}`: resolve `obra_id` → `EnsureAccessAsync` → valida → `UPDATE ... WHERE id AND
    obra_id`. Mesmos campos do POST **sem `obraId`** (ignorado se vier); `visivelCliente` omitido mantém o atual. 200 com DTO admin.
    Auditoria `lancamento_editado` com ids e **nomes** dos campos alterados (sem valores nem texto livre; nada alterado = sem registro).
  - **Exclusão** `DELETE /financeiro/lancamentos/{id}` (204): **hard delete**, aceito porque a única FK para o lançamento é a dos
    anexos (`ON DELETE CASCADE`, schema 003). As chaves do R2 são lidas e o lançamento apagado na mesma transação; depois os
    arquivos saem do R2 (falha no R2 não vira 500: 204 + `LogWarning`, objeto órfão). Auditoria `lancamento_excluido`
    (`quantidadeAnexos`). Decisão de produto em aberto no backlog: lixeira/soft delete, que exigiria coluna nova.
  - **Visibilidade**: o PATCH unitário audita `lancamento_visibilidade_alterada` (`statusAnterior`/`statusNovo`: `oculto`|`liberado`;
    sem registro se não mudou). **Lote** `PATCH /obras/{id}/financeiro/lancamentos/visibilidade` `{ ids, visivelCliente }`: máx. 200,
    um único `UPDATE ... WHERE id = ANY(@Ids) AND obra_id = @ObraId` que só grava se a contagem bater (tudo-ou-nada, sem transação
    explícita); id inexistente ou de outra obra = o mesmo 400 `errors.Ids` genérico, sem alterar nenhum. Um registro de auditoria por
    lançamento que mudou (`lote: true`). 200 `{ atualizados, visivelCliente }`.
  - **Anexos**: upload só de Admin/Master (já era), agora resolve a obra sem carregar o lançamento, e limita a **10 por lançamento**
    (400 `{ message }`; checagem antes do R2 e de novo no `INSERT ... SELECT ... WHERE COUNT < max`; se a corrida estourar, o arquivo
    é apagado do R2). `DELETE /financeiro/anexos/{id}` (204): anexo → obra → acesso → `DELETE ... USING ... WHERE l.obra_id` → R2;
    auditoria `lancamento_anexo_removido` (na entidade do lançamento).
  - **Categorias**: `categoria` é o enum `item_tipo` (`mao_de_obra`, `material`, `equipamento`); a tabela `categorias` do SPEC §9 não é
    usada (`categoria_id` nulo) e **não mudamos schema**. `GET /financeiro/categorias` (`AdminOrMaster`) devolve `[{ valor, rotulo }]`
    para o select. Pegadinha de contrato: **entra** snake_case, **sai** PascalCase (`MaoDeObra`); o POST/PUT aceitam os dois.
  - **Varredura do módulo (violações corrigidas)**: `POST /financeiro/lancamentos` validava o corpo **antes** do acesso e, com obra
    inexistente, dava 500 (FK) → agora acesso → validação → 404 se a obra não existe; o upload carregava o lançamento inteiro antes do
    acesso (agora `ResolveLancamentoAsync` + `WHERE id AND obra_id`); o validator aceitava valor com mais de 2 casas ou acima de
    `NUMERIC(14,2)` e datas absurdas (500 no INSERT) → limites iguais aos de Medições/Contratos (datas 2000–2100); anexos e lista com
    ordem não determinística → `ORDER BY` estável.
  - Auditoria: entidade `financeiro_lancamento` (consultável por `/auditoria/financeiro_lancamento/{id}`, Master); `user_id` = token.
    Payloads só com ids, status e nomes de campos. Gravada depois do UPDATE, fora da transação (como Medições/Contratos).
  - Testes: `Http/FinanceiroAdminTests` (lista admin x cliente, filtros, resumo 403, PUT/DELETE/lote/anexos com 403 antes do corpo,
    outra obra, 404, 400, auditoria, limite de anexos, storage falhando), `FinanceiroValidatorTests`, rotas novas em
    `WriteEndpointsAuthorizationTests`; `FakeFinanceiroRepository` espelha o SQL (preso à obra, tudo-ou-nada, limite). **Escrito na
    nuvem sem .NET: `dotnet build` + `dotnet test` no Mac antes do merge** (o SQL novo só roda com Postgres de verdade: conferir à mão
    lista com filtros, resumo, lote, exclusão e remoção de anexo).
  - **Correções do security-reviewer (20/10, achados baixos)**: (B5) removido o código morto `GetByIdAsync(id)` sem filtro de obra
    do serviço, da interface e do repositório (testes migrados para `GetByIdAndObraAsync`; o fake guarda um `GetByIdAsync` só para
    os testes inspecionarem estado). (B3) upload com nome de arquivo vazio ou maior que 255 caracteres (coluna `VARCHAR(255)`) agora
    responde **400 `{ message }`** antes de enviar ao R2 (recusa em vez de truncar, para nunca gravar um nome diferente do enviado);
    se o `INSERT` do anexo lançar exceção depois do upload, o objeto é removido do R2 e a exceção é relançada. Testes em
    `Http/FinanceiroAdminTests`. Front: tratar o 400 do upload também para nome longo (mesma forma `{ message }` do limite de anexos).
- **Relatório fotográfico admin, backend** (`feat/fotos-admin`, 20/10; sem script SQL, sem schema novo; contrato completo em
  `backend/docs/API.md` → Módulo Relatórios Fotográficos). Pronto para a tela admin (SPEC §6 item 11). Escrito na nuvem sem .NET:
  `dotnet build` + `dotnet test` no Mac antes do merge.
  - **Modelo**: `relatorios_fotograficos` (tipo `mensal|etapa`, `etapa_id`, `titulo` ≤150, `competencia`) e `fotos` (`descricao` ≤255,
    `data_foto`, `ordem`). Não há rascunho/publicação nem `UNIQUE`, então **não inventamos**: cliente e admin veem o mesmo DTO e pode
    haver vários relatórios por mês/etapa (sem 409 de duplicado). Backlog nas lacunas.
  - **Lista/detalhe** (mesmo DTO para cliente e admin): `quantidadeFotos` (computada) + `fotos[{ id, dataFoto, descricao, ordem,
    createdAt }]` **sem `storage_key`** (teste varre o JSON). Ordem estável: fotos por `ordem, created_at, id`; relatórios
    `created_at DESC, id`. Fotos de todos os relatórios numa consulta só (`= ANY(@Ids)`), no lugar do N+1 de antes.
  - **Varredura do módulo (violações corrigidas)**: `GET /relatorios-fotograficos/{id}` e o upload carregavam o relatório inteiro (com
    todas as fotos) **antes** do acesso, sem filtro de obra, e o upload tinha um `IsAdminOrMaster` redundante → agora `GetObraIdByIdAsync`
    → `EnsureAccessAsync` → `WHERE id AND obra_id`; o `GetByIdAsync(id)` sem obra foi removido da interface, do repositório e do serviço
    (o fake guarda `Inspecionar`/`InspecionarFoto` só para os testes). `POST /relatorios-fotograficos` validava o corpo **antes** do
    acesso e com obra inexistente dava 500 (FK) → acesso → validação → 404 se a obra não existe; `etapaId` não era conferido (podia ser de
    outra obra) → 400 genérico `errors.EtapaId` (inexistente = outra obra); `competencia` aceitava ano absurdo → 2000–2100.
  - **Escritas novas** (todas `AdminOrMaster`, padrão 404 → 403 → 400): `PUT /relatorios-fotograficos/{id}` (tipo, etapaId, titulo,
    competencia; a obra não troca; `relatorio_fotografico_editado` com nomes de campos), `DELETE /relatorios-fotograficos/{id}`
    (hard delete: chaves lidas e relatório apagado na mesma transação, fotos por `CASCADE`, R2 depois, falha vira aviso;
    `relatorio_fotografico_excluido`), `PATCH /fotos/{id}`, `DELETE /fotos/{id}` (`foto_removida`) e
    `PATCH /relatorios-fotograficos/{id}/fotos/ordem` (`fotos_reordenadas`). Auditoria na entidade `relatorio_fotografico` com o id do
    relatório, payload só com ids/quantidade/nomes de campos (nunca título nem descrição).
  - **Upload**: limite de **100 fotos por relatório** (400 `{ message }`), nome do arquivo > 255 → 400 **antes** do R2 (o nome nem é
    gravado, mas segue o padrão dos anexos), `descricao` ≤255, `dataFoto` 2000-01-01..amanhã, `ordem` 0..100000, tudo antes do R2.
    **`ordem` omitida = fim da lista** (antes era sempre 0, o que embaralhava a ordem em uploads em sequência). `dataFoto`,
    `descricao` e `ordem` continuam na **query string** (o endpoint já era assim). Se o `INSERT` lançar depois do upload, ou o limite
    estourar na corrida, o objeto sai do R2.
  - **Concorrência (lição do B1 do Financeiro)**: `TryAddFotoAsync` e `ReordenarFotosAsync` rodam numa transação que primeiro faz
    `SELECT ... FROM relatorios_fotograficos WHERE id AND obra_id FOR UPDATE`; só então contam/inserem/atualizam. Uploads e reordenações
    do mesmo relatório se enfileiram, então o limite de 100 não estoura. O lote é `UPDATE ... FROM unnest(@Ids, @Ordens)` preso ao
    relatório e conferido pela contagem de linhas (diferente = `ROLLBACK`, tudo-ou-nada). Limite: o `DELETE` de foto não trava o
    relatório (só diminui a contagem, é seguro para o limite); uma foto apagada durante o lote faz o lote falhar com 400.
  - **Exclusão de relatório trava antes de ler as chaves** (achado do security-reviewer): `DeleteAsync` abre a transação com o mesmo
    `FOR UPDATE` do upload e só então lê as chaves das fotos e apaga (CASCADE); sem isso um upload concorrente tinha a foto apagada
    pelo CASCADE e o arquivo ficava órfão no R2. R2 continua sendo removido só após o commit. O mesmo padrão foi corrigido em
    `FinanceiroLancamentoRepository.DeleteAsync` (trava o lançamento antes de ler as chaves dos anexos). Só roda com Postgres real.
  - **PATCH de foto parcial de verdade**: o corpo é lido como `JsonElement` (`UpdateFotoRequestParser`) para distinguir campo ausente
    (mantém) de `null` (limpa descrição/data); o SQL usa `CASE WHEN @SetX THEN @X ELSE coluna END`. `ordem` não aceita `null`.
  - **Lote de ordem**: máx. 200, ids únicos, `ordem` 0..100000; só fotos **do próprio relatório**; id inexistente, de outro relatório ou de
    outra obra dão o mesmo 400 (`errors.Fotos`). A resposta traz **todas** as fotos do relatório na nova ordem. Fotos não citadas
    não mudam (pode haver `ordem` repetida; o desempate é `created_at, id`).
  - **Download** `GET /fotos/{id}/arquivo`: agora com `X-Content-Type-Options: nosniff`. Resto igual (cliente só da própria obra).
  - Testes: `Http/RelatorioFotograficoAdminTests` (lista/detalhe, criar/PUT/DELETE, upload com limite/nome/metadados/limpeza do R2,
    PATCH/DELETE de foto, lote, 403 antes do corpo, outra obra, 404, auditoria, `storage_key` fora do JSON), `RelatorioFotograficoValidatorTests`
    (validators, `FotoRegras`, parser do PATCH), rotas novas em `WriteEndpointsAuthorizationTests`; `FotoDownloadTests` ajustado ao novo
    construtor do serviço; `FakeRelatorioFotograficoRepository` espelha o SQL (preso à obra, limite, tudo-ou-nada).
  - **Validar no Mac**: aplicar nada (sem script); rodar build + testes; conferir à mão com Postgres: upload simultâneo (2 janelas) perto
    de 100 fotos, `PATCH /fotos/{id}` com `null`, lote com foto de outro relatório, `DELETE` de relatório com fotos (R2 limpo), e a lista
    com vários relatórios (uma consulta de fotos). Front: o admin deve mandar `ordem` só ao reordenar; uploads em sequência (não em paralelo
    com a mesma `ordem`).
- **Projetos admin, backend** (`feat/projetos-admin`, 21/10; sem script SQL, sem schema novo; contrato completo em
  `backend/docs/API.md` → Módulo Projetos/Documentos). Pronto para a tela admin (SPEC §6 item 12). Escrito na nuvem sem .NET:
  `dotnet build` + `dotnet test` no Mac antes do merge.
  - **Modelo** (`projetos_documentos`, script 005): `nome` ≤255 (nome exibido e do download), `tipo_documento` ≤50, `etapa_id`, `storage_key`,
    `uploaded_at`. Não há tamanho, descrição nem autor, e **não inventamos coluna**. DTO único `ProjetoDocumentoResponse` para cliente e admin
    (`id, obraId, etapaId, nome, tipoDocumento, uploadedAt`): nada interno a esconder; teste varre o JSON (sem `storageKey`, sem `obras/`).
  - **Endpoints**: `POST /obras/{obraId}/projetos` (já existia, endurecido), `PUT /projetos/{id}` (novo), `DELETE /projetos/{id}` (novo, 204),
    lista e download inalterados no contrato. Escritas só `AdminOrMaster` (policy antes de ler o corpo: cliente = 403 mesmo com arquivo ou corpo
    inválido). Padrão do PUT/DELETE: `ResolveAsync` (404) → `EnsureAccessAsync` (403) → corpo (400) → `WHERE id AND obra_id`.
  - **PUT substitui os três campos** (`nome`, `tipoDocumento`, `etapaId`; `null` limpa tipo e etapa), em vez de PATCH parcial: o front sempre tem o
    documento inteiro e não precisa de parser de JSON. O `nome` **precisa manter a extensão do arquivo** (senão 400 `errors.Nome`): o
    `Content-Type` do download sai da extensão da **chave** do R2 (imutável), nunca do nome editável, e o nome do `Content-Disposition` cai para
    `projeto-{id}{ext}` se a extensão não bater, tem barra ou controle. Etapa de outra obra/inexistente = o mesmo 400 `errors.EtapaId`.
  - **Tipos aceitos no upload** (mais estreito que o `FileUploadValidator` genérico): `.pdf`, imagens (jpg/jpeg/png/webp/gif) e `.doc/.docx/.xls/.xlsx`.
    `.txt` saiu (sem assinatura para conferir). Quem abre no navegador do cliente é só PDF/imagem (decisão do front de Projetos cliente); o resto baixa.
    DWG/ZIP ficam no backlog.
  - **Antes do R2** (corrigido na varredura: tudo isso virava 500 com arquivo órfão): obra inexistente = **404** (antes: FK → 500), limite, etapa
    da obra, nome 1..255 sem barras/controle, `tipoDocumento` ≤50, extensão permitida. Se o `INSERT` lançar, o objeto sai do R2 e a exceção é
    relançada.
  - **Concorrência**: `TryAddAsync` abre transação, trava a obra com `SELECT id FROM obras WHERE id = @ObraId FOR NO KEY UPDATE`, conta e insere.
    **Desvio consciente do `FOR UPDATE` pedido**: `FOR UPDATE` na linha da obra bloquearia, por até a duração do upload, qualquer `INSERT` em
    tabela filha (etapas, medições...) que toma `FOR KEY SHARE` na mesma linha pela FK; `FOR NO KEY UPDATE` mantém a exclusão mútua entre
    uploads de projeto e não conflita com esses `INSERT`. Limite: **200 documentos por obra** (400 `{ message }`, como fotos e anexos; não é 409,
    que fica para transição de estado). `DELETE ... RETURNING` é atômico porque a `storage_key` nunca muda (sem substituição de arquivo), então
    não precisa de `FOR UPDATE` antes de ler a chave; comentário na interface avisa quem implementar substituição. R2 só depois do commit;
    falha vira `LogWarning`. Se a auditoria do `DELETE` lançar, o arquivo ainda sai do R2 (`try/finally`) e o 500 sobe.
  - **Auditoria** (entidade `projeto_documento`, id do documento): `projeto_enviado` (`obraId`, `etapaId`), `projeto_editado` (`obraId`, `campos`),
    `projeto_excluido` (`obraId`, `etapaId`). Nunca nome nem tipo. Gravada depois da escrita, fora da transação (como Medições/Fotos).
  - **Varredura do módulo (achados corrigidos)**: upload com obra inexistente = 500 (FK); nome >255 e `tipoDocumento` >50 = 500 depois do R2 (arquivo
    órfão); `INSERT` sem limpeza do R2; sem limite por obra; `.txt` aceito; `Content-Type` do download derivado do `nome` (agora da chave);
    `ORDER BY` sem desempate (agora `, id`); upload sem auditoria. Já corretos: download e lista (acesso por obra, `WHERE id AND obra_id`,
    `nosniff`, chave sem nome original), `EnsureAccessAsync` antes de ler o arquivo, nenhum método de repositório sem filtro de obra
    (`GetByIdAsync` solto não existia). Removido o `EtapaPertenceAObraAsync` público do serviço (virou privado; o status volta no resultado).
  - **Front**: tratar 400 `{ message }` (arquivo, nome, tipo, limite, extensão) e 400 `errors.EtapaId`/`errors.Nome` (PUT e upload). Mandar o PUT
    sempre com os três campos. Upload em sequência (um por requisição), `etapaId`/`tipoDocumento` na query com `encodeURIComponent`.
  - Testes: `Http/ProjetoAdminTests` (lista admin x cliente, upload com tipos/nome/limite/etapa/obra 404/403 antes do arquivo/auditoria/R2 limpo
    no erro e na corrida, PUT com campos/null/extensão/etapa/403 antes do corpo/404, DELETE com R2 falhando e auditoria falhando, download),
    `ProjetoValidatorTests`, rotas novas em `WriteEndpointsAuthorizationTests`; `ProjetoDocumentoAcessoTests` ajustado ao novo construtor;
    `FakeProjetoDocumentoRepository` espelha o SQL (preso à obra, obra inexistente, limite). **Validar no Mac com Postgres**: dois uploads simultâneos
    perto de 200; `PUT` e `DELETE` de documento de outra obra; `DELETE` com o R2 desligado.
- **Relatório ao cliente, backend** (`feat/relatorio-admin`, 21/10; sem script SQL, sem schema novo; contrato completo em
  `backend/docs/API.md` → Módulo Relatórios Mensais). Pronto para a tela admin (SPEC §6 item 13). Escrito na nuvem sem .NET: `dotnet build` +
  `dotnet test` no Mac antes do merge.
  - **Modelo** (`relatorios_mensais`, script 005): `competencia` DATE, `conteudo` TEXT, `status` (`draft`/`published`), `published_at`,
    `created_by_user_id`, `UNIQUE (obra_id, competencia)`. **Não inventamos coluna**: não existe "publicado por" nem versões.
  - **Histórico = auditoria** (decisão mínima que cumpre "edição + histórico"): lista de relatórios por competência (com status e `publishedAt`) +
    `GET /relatorios-mensais/{id}/historico` com criado/editado/publicado (ação, usuário e nome, data e **nomes** dos campos alterados, nunca o texto).
    Versões do texto ficam no backlog (exigiriam tabela e script 009).
  - **Endpoints**: `POST /relatorios-mensais` (corrigido), `PUT /relatorios-mensais/{id}`, `DELETE /relatorios-mensais/{id}` (204),
    `GET /relatorios-mensais/{id}/historico` (novos), `publish` (corrigido); lista e detalhe inalterados no contrato (o DTO admin ganhou
    `updatedAt`). Escritas e histórico só `AdminOrMaster` (policy antes de ler o corpo: cliente = 403 mesmo com corpo inválido).
    Padrão: `ResolveAsync` (404) → `EnsureAccessAsync` (403) → corpo (400) → 409 → SQL preso a `obra_id`.
  - **Regras**: `PUT` substitui `competencia` e `conteudo`; só rascunho (publicado = 409). `publish` de publicado = 409. Excluir publicado = 409
    (não existe despublicar). `competencia` sempre vira o **dia 1** do mês (a unicidade do schema é por data exata); mês repetido na criação ou na
    edição = **409** `{ message }`. Obra inexistente no `POST` = **404** (antes: FK → 500). Conteúdo: texto puro, 1..20000 caracteres, recusa
    controle (menos `\n \r \t`; o NUL derrubaria o INSERT) e caracteres de direção do texto (U+202A–202E, U+2066–2069); o servidor não interpreta
    HTML e o front deve exibir como texto. Competência entre os anos 2000 e 2100.
  - **Concorrência**: editar, publicar e excluir são **um comando** `UPDATE/DELETE ... WHERE id AND obra_id AND status = 'draft' RETURNING`
    (atômico, sem transação nem `FOR UPDATE`: a linha é o próprio alvo). Quando não volta linha, uma consulta `WHERE id AND obra_id` separa 404
    (não existe) de 409 (existe e não é rascunho). Criar é `INSERT ... SELECT FROM obras ... ON CONFLICT (obra_id, competencia) DO NOTHING
    RETURNING id`: obra inexistente e mês repetido não viram exceção; a corrida entre dois `POST` do mesmo mês termina em 409 para o segundo.
    No `PUT` a violação do `UNIQUE` (23505) vira 409.
  - **Auditoria** (entidade `relatorio_mensal`, id do relatório): `relatorio_mensal_criado`/`_publicado`/`_excluido` (`obraId`) e
    `relatorio_mensal_editado` (`obraId`, `campos`). Nunca o texto. Gravada depois da escrita, fora da transação (como os outros módulos).
  - **Varredura do módulo (achados corrigidos)**: `POST` validava o corpo **antes** do acesso e dava 500 em obra inexistente (FK) e em mês repetido
    (`UNIQUE`); `GET /relatorios-mensais/{id}` e `publish` liam o relatório **sem filtro de obra** (`GetByIdAsync(id)`) e o detalhe do cliente fazia
    duas leituras; `publish` era `RequireAuthorization()` com checagem de papel no corpo (o cliente via 404 em vez de 403) e a transição era
    leitura + `UPDATE` sem condição de status (corrida: duas publicações, `publishedAt` sobrescrito); a lista do admin buscava tudo e filtrava
    `onlyPublished` em memória (agora SQL); sem limite de tamanho do conteúdo, sem auditoria, `ORDER BY` sem desempate (agora `, id`). Removidos
    `GetByIdAsync(id)` e `GetPublishedByIdAsync(id)` do repositório (sem filtro por obra). Já corretos: filtro `published` no SQL e DTO do cliente sem
    `createdByUserId`.
  - **Testes**: `Http/RelatorioMensalAdminTests` (403 do cliente inclusive com corpo inválido, 401, criar/404/409/400, editar/excluir/publicar com 409,
    preso à obra no service, cliente não vê rascunho nem campos internos, histórico sem texto, auditoria sem texto livre),
    `RelatorioMensalValidatorTests`, rotas novas em `WriteEndpointsAuthorizationTests`; `FakeRelatorioMensalRepository` espelha o SQL
    (preso à obra, só rascunho, `UNIQUE`); `StateMachineTests` migrou para os métodos novos do repositório.
- **Financeiro admin, front** (`feat/financeiro-admin`, 20/10). `modules/financeiro-admin`, rota `/admin/obras/:obraId/financeiro`, item
  "Financeiro" (ícone `Wallet`) em `ADMIN_NAV.obra` **entre Medições e Contratos** (ordem do SPEC §6: 7 Medições, 8 Financeiro, 9 Contratos;
  antes o Contratos vinha logo depois de Medições). Sem Importar/Exportar, sem pagador, sem abas Resumo/Por categoria.
  - **Nomes reais do contrato** (o pedido dizia `data`/`competencia`; o DTO é `dataLancamento`/`mesCompetencia`): tipo `LancamentoAdmin extends
    LancamentoCliente` + `visivelCliente`, `createdAt` (`interfaces/financeiroAdmin.ts`; `createdByUserId` vem no JSON mas não é tipado nem exibido).
    Categoria entra snake_case (`CategoriaRequest`) e sai PascalCase; `utils/lancamentoCategoria` tem `CATEGORIA_LABEL` (subiu de
    `modules/financeiro`, que re-exporta) e `categoriaParaRequest`.
  - **Chaves de cache:** `['obra', id, 'financeiro-admin', 'lista'|'resumo', ...]`; toda escrita (criar, editar, excluir, flag unitária e em lote,
    enviar/remover anexo) invalida essa família **e** `['obra', id, 'financeiro']` (lista do cliente). Categorias: `['financeiro', 'categorias']`,
    `staleTime: Infinity`; se `GET /financeiro/categorias` falhar, o select usa as 3 categorias do enum (`CATEGORIAS_PADRAO`).
  - **KPIs** (`GET .../financeiro/resumo`): Total lançado, Liberado ao cliente, Não liberado (+ "N lançamentos"). É custo real, **só no admin**; se
    falhar (ou enquanto carrega) mostra "—" sem derrubar a tela.
  - **Tabela** (20/página, `keepPreviousData`, `components/Pagination`): checkbox, Data, Competência (`formatMonthYearTitle`), Categoria (Badge
    neutro), Descrição (truncate + `title`), Valor (direita, `tabular-nums`), Anexos (clipe + contagem; "—" sem anexo), Visível ao cliente
    (Badge "Liberado" success / "Oculto" neutro + interruptor), Ações (Editar, Excluir em botões-ícone). `table-fixed` + `colgroup`:
    **colunas fixas = 744px** (36 + 84 + 128 + 112 + 128 + 56 + 128 + 72; padding de 6px por lado) → em 1280 (998px úteis) a Descrição fica com
    **~254px** (~239px com barra de rolagem), em 1440 com ~414px; sem rolagem horizontal. Altura de linha uniforme (células de controle com `h-7`).
  - **Filtros** (visibilidade → `visivelCliente=true|false`; categoria do endpoint; competência `<input type="month">` → `competencia=yyyy-MM`):
    mudar volta à página 1 e limpa a seleção/confirmação; competência incompleta (navegador sem input de mês) não vai à API (seria 400).
  - **Flag por linha:** novo `components/ui/switch` (`role="switch"`, `aria-checked`, `loading` com spinner; escrito à mão porque `@radix-ui/react-switch`
    não está instalado e o registro do shadcn é bloqueado na nuvem; trocar pelo do shadcn quando houver acesso). `PATCH .../visibilidade`, um por vez
    (as outras linhas travam enquanto uma grava); sucesso e erro em `Alert`.
  - **Lote:** seleção só da página atual (limpa ao trocar de página/filtro e conta só o que ainda está na lista), barra "N selecionados — Liberar ao
    cliente / Ocultar do cliente / Limpar seleção", `PATCH .../lancamentos/visibilidade` (trava de 200 ids no cliente; o 400 `errors.Ids`
    tudo-ou-nada cai como mensagem genérica do servidor num `Alert`). Checkbox do cabeçalho seleciona/limpa a página (estado indeterminado).
  - **Novo/Editar** (`Dialog`, RHF + zod em `lancamentoForm.ts`, mesmas regras do `LancamentoRegras`: categoria do enum, descrição ≤255, valor > 0 com
    2 casas e ≤ 999999999999,99, datas e competência entre 2000 e 2100). **`visivelCliente` começa FALSO** com texto explicando que o cliente só vê os
    liberados; competência = `yyyy-MM` no formulário e `yyyy-MM-01` no corpo. No PUT o formulário manda a flag atual explicitamente. 400 `errors` →
    campo (`Categoria`, `Descricao`, `Valor`, `DataLancamento`, `MesCompetencia`), o resto + 403/404/500 em `Alert` (500 com `requestId`). Novo lançamento
    não tem comprovantes (precisam do id): anexar depois, em Editar. A edição usa a versão mais nova da lista (anexos enviados/removidos refletem na hora).
  - **Comprovantes (Editar):** lista (nome truncado + tamanho + data), Baixar (`apiDownload` + `saveBlob`), Remover com confirmação inline na linha
    (`DELETE /financeiro/anexos/{id}`), Enviar (`POST .../anexos` multipart, campo `file`; **`apiUpload` novo em `services/apiClient`**). Validação no
    cliente em `utils/anexo.ts`, espelhando o `FileUploadValidator`: vazio, ≤10 MB, extensão (jpg, jpeg, png, webp, gif, pdf, doc, docx, xls, xlsx, txt);
    `prepararAnexo` regrava o MIME pela extensão (o backend recusa MIME incompatível); limite de 10 por lançamento (campo travado no limite). Magic bytes
    e MIME seguem só no servidor. Erros 400 `{ message }`/403/404/500 em `Alert`.
  - **Excluir:** confirmação inline (`Alert` warning com foco em "Cancelar"): "Excluir definitivamente? Os comprovantes também serão removidos."
    → `DELETE`; se era o único item da última página, volta uma página.
  - **Base nova/movida** (módulo não importa módulo): `utils/serverErrors` (`mapServerErrors`; `contratos-admin/serverErrors` re-exporta),
    `isDataValida` em `utils/dates`, `VALOR_MAX` em `utils/decimal` (`contratoForm` re-exporta), `formatBytes` em `utils/format`, `utils/anexo`,
    `utils/lancamentoCategoria`, `components/ui/switch`. Testes unitários dos puros: `utils/anexo.test`, `utils/lancamentoCategoria.test`,
    `modules/financeiro-admin/lancamentoForm.test`.
  - **Testes antigos afetados:** `ContratosAdmin.test` ("Contratos fica depois de Medições na sidebar do admin") assume que Contratos vem logo
    depois de Medições; com o Financeiro no meio (ordem do SPEC) o assert fica obsoleto. Não editado (é do tester): trocar por "depois de Financeiro".

- **Relatório fotográfico admin, front** (`feat/fotos-admin`, 20/10). `modules/relatorio-fotografico-admin`; item "Relatório fotográfico" (ícone `Camera`)
  em `ADMIN_NAV.obra` **depois de Contratos** (SPEC §6 item 11; Rentabilidade, item 10, ainda não existe; Projetos admin virá depois).
  - **Rotas:** lista `/admin/obras/:obraId/relatorio-fotografico` e gerenciador `.../relatorio-fotografico/:relatorioId` (página, não Dialog: o
    `ImageDialog` e o Dialog do Radix disputam o foco). Detalhe lê `GET /relatorios-fotograficos/{id}`; relatório de outra obra na URL =
    "não encontrado nesta obra".
  - **Lista:** tabs Mensal/Etapa (como no cliente), cards em 3 colunas de altura uniforme (título = `tituloDoRelatorio`, badge do tipo, título digitado,
    data de registro, N fotos, "Gerenciar fotos", Editar, Excluir). Sem capa (o backend não tem miniatura: seria baixar a imagem inteira por card).
    Excluir = confirmação inline "Excluir definitivamente este relatório e suas N fotos?" (lista e detalhe). Criar/editar abre a aba do tipo salvo.
  - **Formulário (Dialog, RHF + zod):** tipo, etapa (select de `useEtapas`), título (obrigatório, ≤150), competência (`<input type="month">`, opcional,
    2000–2100). O backend **não** exige etapa no tipo `etapa` nem competência no tipo `mensal`: a UI só sugere ("Recomendado no tipo Etapa...") sem travar.
    PUT manda os 4 campos (`null` limpa). 400 por campo (`EtapaId`, `Titulo`...), 403/404/500 em `Alert` (500 com requestId). O diálogo só monta o form com as
    etapas resolvidas (select nativo não reaplica o valor se as opções chegam depois).
  - **Fotos:** grade de 4 colunas (240px no 1280, 280px no 1440; cartão 265/295px de altura, igual para todos, com/sem descrição, data ou confirmação).
    Por foto: miniatura (blob autenticado, `components/FotoMiniatura`, ampliar), descrição e data truncadas, "N de M", setas, Editar (Dialog; PATCH só com os
    campos alterados, vazio = `null`), Remover (confirmação inline na própria linha). **Reordenar** por setas (acessível por teclado; arrastar não foi feito):
    troca com a vizinha, renumera 0..n-1 e manda só as fotos cuja ordem mudou; atualização otimista no detalhe com rollback (`onError`), uma troca por vez
    (sem `disabled`, para não perder o foco), foco devolvido ao botão depois de mover, `aria-live` com a nova posição.
  - **Upload:** `<input multiple>` dentro de uma label tracejada (soltar arquivos é só atalho), validação em `utils/foto` (jpg/jpeg/png/webp/gif, ≤10 MB,
    nome ≤255, vazio; limite de 100 contando as do servidor + fila; repetido = recusado), prévia local (object URL revogado), descrição e data do **lote**, fila
    **sequencial** (um POST por arquivo; `dataFoto`/`descricao` na query, `file` no multipart; sem `ordem` = fim), progresso (`ProgressBar`), status por
    arquivo, mensagem do 400 `{ message }` na linha, "Tentar de novo (N)", "Cancelar fila" (o envio em andamento **termina**, não é abortado, porque poderia
    gravar no servidor mesmo assim; pendentes viram "cancelada"), erro 403/404/401/rede interrompe a fila e deixa o resto pendente. Ao fim da rodada invalida a lista.
  - **Cache:** lista `['obra', id, 'relatorios-fotograficos']` (a mesma do cliente) e detalhe sob o mesmo prefixo; toda escrita invalida o prefixo.
    `useRelatoriosFotograficos` subiu para `hooks/` (o `modules/relatorio-fotografico/hooks.ts` reexporta; o `api.ts` dele saiu).
  - **Base nova/movida:** `components/FotoMiniatura` (FotoThumb do cliente usa), `components/ErroAlert` + `utils/erros` (financeiro-admin reexporta),
    `utils/foto`, `utils/relatorioFotografico` (`tituloDoRelatorio`, `ordenarFotos`, rótulos), `interfaces/relatorioFotografico` (requests e `quantidadeFotos`).
    Testes unitários dos puros: `utils/foto`, `reordenar`, `uploadFila`, `fotoForm`, `relatorioForm`.
  - **Rodada 1 (tester):** `useAuthenticatedObjectUrl` deriva o object URL com `useMemo` (revoga no cleanup) em vez de `setUrl` em efeito: com 100 miniaturas
    resolvendo juntas o ciclo estourava "Maximum update depth". Sem lazy-load (o e2e espera as 100 imagens). Excluir pelo detalhe remove a query do detalhe antes de
    navegar (sem piscar 404); 400 `errors.Fotos` ao reordenar mostra a mensagem do servidor; `PageSection` limita o h1 a 2 linhas (`line-clamp-2`, `title`).
  - **Testes antigos afetados:** nenhum falhou (871 verdes). O de ordem do menu do admin só vale se não assumir que Contratos é o último item.

- **Projetos admin, front** (`feat/projetos-admin`, 21/10). `modules/projetos-admin`, rota `/admin/obras/:obraId/projetos`, item "Projetos" (ícone `FolderOpen`)
  em `ADMIN_NAV.obra` **depois de Relatório fotográfico** (SPEC §6 item 12).
  - **Base subida (módulo não importa módulo; comportamento idêntico, testes do tester intactos):** fila de upload de arquivos genérica em `utils/uploadFila`
    (tipos, `filaReducer`, `resumoFila`, `prepararItens` com `validar`/`limite`/`mensagemLimite`, `plural`) + `hooks/useUploadFila` (laço sequencial, cancelar,
    repetir, interrupção por 403/404/401/rede; recebe `enviar` e `aoTerminar`); componentes `UploadDropzone`, `UploadRecusadosAlert`, `UploadFilaPainel`,
    `UploadFilaAcoes`, `UploadItemLinha` (miniatura por slot). O módulo de fotos virou só a regra de foto (limite 100, `uploadFoto`, prévia local) sobre essa base;
    `modules/relatorio-fotografico-admin/uploadFila.ts` reexporta a base e mantém `prepararItens(fila, arquivos, jaNoRelatorio, novoId)`.
    Do cliente de Projetos: `utils/arquivoTipo` (`arquivoTipo`, `podeVisualizar`, ícones), `components/ArquivoIcone`, `utils/agruparProjetos` (títulos dos grupos de
    exceção por parâmetro) e `hooks/useProjetos` (`projetosKey`, `useProjetos`, `useAcaoProjeto`; `modules/projetos/{hooks,constants,agrupar}.ts` reexportam; o `api.ts` dele saiu).
  - **Rota e menu:** `/admin/obras/:obraId/projetos` (`ProjetosAdminPage`), item "Projetos" (`FolderOpen`) logo depois de "Relatório fotográfico" em `ADMIN_NAV.obra`.
  - **Lista:** um `Card` por etapa (mesma agregação do cliente, `utils/agruparProjetos`; sem etapa = "Sem etapa" por último; etapa que não pôde ser nomeada =
    "Etapa não identificada"), cabeçalho com o nome da etapa e "N documentos". A etapa **não é coluna** (ela é o título do card; repetir em toda linha só ocuparia
    largura). Tabela de 4 colunas `table-fixed` + `colgroup`: Nome (flexível, ícone por extensão + `truncate` + `title`), Tipo 160px (badge truncado, `title`),
    Enviado em 100px (dd/mm/aaaa), Ações 272px (Visualizar só PDF/imagem, Baixar, Editar, Excluir; botões de 28px, altura de linha uniforme de 49px com ou sem
    "Visualizar"). Contador "A obra tem N de 200 documentos" na ajuda da área de upload (um só lugar). Sem paginação (o backend entrega até 200).
  - **Visualizar/Baixar:** as mesmas ações do cliente (`useAcaoProjeto`: `apiDownload` -> blob; `openBlobInNewTab` só abre `application/pdf` e `image/(jpeg|png|webp|gif)`,
    o resto baixa); botões da linha travados durante a ação; erro em `ErroAlert` (403, 404, 500 com código).
  - **Upload:** mesmo padrão e componentes do de fotos (dropzone acessível `#upload-projetos`, fila sequencial, progresso, status por linha, mensagem do 400 na linha,
    "Tentar de novo (N)", "Cancelar fila", "Limpar finalizadas", interrupção por 403/404/401/rede). Validação no cliente (`projetoRegras`): pdf, jpg, jpeg, png, webp, gif, doc,
    docx, xls, xlsx (sem txt/dwg/zip), ≤10 MB, nome 1..255 sem `/`, `\` nem controle, vazio, repetido na fila; limite de 200 contando os da obra + fila (obra cheia
    desabilita a área). Etapa e tipo de documento valem para o **lote** (`etapaId`/`tipoDocumento` na query com `encodeURIComponent`, `file` no multipart; um POST por arquivo;
    `tipoDocumento` ≤50). Item da fila sem prévia (documento): ícone do tipo. Concordância: "2 de 3 documentos enviados" (a base aceita o particípio por prop).
    400 de campo (`errors.EtapaId`) na linha da fila vira o texto do campo (mudança na base, vale para fotos: antes "Dados inválidos."). Ao fim da rodada invalida
    `['obra', id, 'projetos']`.
  - **Editar (Dialog, RHF + zod):** nome (1..255, sem barras/controle, **mantém a extensão do arquivo**, sem diferenciar maiúsculas), tipo (≤50, vazio = `null`), etapa (select
    nativo com "Sem etapa"; "Etapa atual" se a etapa do documento não está na lista). PUT manda os três campos; nada mudou = fecha sem chamar a API; 400 por campo
    (`Nome`, `TipoDocumento`, `EtapaId`) nos campos, o resto em `ErroAlert`. O diálogo só monta o formulário com as etapas resolvidas.
  - **Excluir:** confirmação inline em faixa âmbar "Excluir definitivamente o documento <nome>?" (nome em até 2 linhas, `title`), foco em "Cancelar"; botões
    "Excluir definitivamente" / "Cancelar"; 204 -> "Documento excluído."; 404 = "Documento não encontrado. Atualize a página." e a lista é relida mesmo assim.
  - **Estados:** carregando (Skeleton em `role="status"`, enquanto lista **ou** etapas carregam), erro (`ErrorState` com requestId e "Tentar novamente"; 403 = mensagem do
    cliente da API), vazio (tracejado, com a área de upload acima), sucesso (alerta `role="status"` após editar/excluir).
  - **Medidas** (Chromium, mock normal e de estresse com 200 documentos, nomes de 255, tipo de 50, etapas de 140 caracteres, fila com nomes de 255; `e2e/mocks/projetos-admin.json` e
    `projetos-admin-estresse.json`): 1280 = Nome 464px, 1440 = Nome 624px (sobra bem acima dos 110px de 8f); colunas idênticas nos 5-6 cards; linha 49px em todas as 200; nenhuma
    célula transborda; sem rolagem horizontal da página nem das tabelas; linhas da fila 48px com nome de 255 (truncado); faixa de exclusão 123px com nome de 255; diálogo 512x413 sem transbordo.
    Sem miniaturas (documento não tem prévia), então não há carga de imagens a medir.
  - **Testes antigos afetados:** nenhum (1008 verdes). O de ordem do menu do admin só vale se Projetos for aceito depois de Relatório fotográfico.
  - **Falta (tester):** ver relatório: tela, e2e, mocks de captura; segurança (escrita) e design.
  - **Editar documento: só o nome, sem a extensão** (`feat/projetos-nome-sem-extensao`, pedido do Guilherme). O campo "Nome do documento" edita só a base; a extensão
    (caixa original, `partirNome`) aparece fixa ao lado, não editável, e é reanexada no PUT (`toProjetoBody(values, extensao)`). Validação local: base não vazia, base + extensão
    ≤ 255, sem barras/controle; base que já termina com a extensão vale ("x.pdf.pdf"). Só front: o backend segue exigindo a extensão no nome (proteção).

- **Relatório ao cliente, front** (`feat/relatorio-admin`, 21/10). `modules/relatorio-mensal-admin`, item "Relatório ao cliente" (`FileText`) em `ADMIN_NAV.obra`
  **depois de Projetos** (SPEC §6 item 13; Notificar cliente, item 14, ainda não existe).
  - **Rotas (páginas, não Dialog):** `/admin/obras/:obraId/relatorio-ao-cliente` (lista), `.../novo` e `.../:relatorioId` (detalhe/edição). Página e não Dialog porque o texto
    chega a 20000 caracteres e a pré-visualização fica ao lado do formulário; `novo` é rota estática (ganha de `:relatorioId`). Criar leva ao detalhe com a mensagem em
    `location.state`. Relatório de outra obra na URL = "Relatório não encontrado nesta obra." (o backend deixa o admin ler, a tela confere `obraId`).
  - **Base subida (módulo não importa módulo):** `components/RelatorioMensalCard` (era do módulo do cliente; agora aceita `contentClassName` e usa
    `whitespace-pre-wrap` + `overflow-wrap:anywhere`, antes `pre-line`), `hooks/useRelatoriosMensais` (`relatoriosMensaisKey`, `useRelatoriosMensais`; o `api.ts` do cliente
    saiu), `interfaces/relatorioMensal` (`RelatorioMensalAdmin` = cliente + `updatedAt`; **sem `createdByUserId` no tipo**, de propósito), `utils/dates.formatDateTime`.
    `components/ui/textarea.tsx`: **escrito à mão** com o código do registro do shadcn porque `npx shadcn add textarea` falhou sem acesso à rede (mesmo estilo do `Input`);
    reinstalar pelo CLI quando houver acesso.
  - **Cache:** leituras do admin ficam **abaixo** da chave do cliente (`['obra', id, 'relatorios-mensais', 'admin', lista|detalhe|historico]`). Toda escrita invalida o prefixo, então
    publicar atualiza a tela do cliente e as do admin. Editar também grava o relatório salvo no detalhe. Excluir pelo detalhe, no sucesso, **não relê** o detalhe nem o histórico do relatório apagado (a invalidação pula as chaves terminadas no id; em erro/409 relê tudo
    de propósito); a página navega e só ao desmontar remove essas chaves do cache (`removerRelatorioDoCache`). Remover com a página montada fazia o observer buscar de novo (404 piscando). Skeleton de página só com a query principal (`isPending`); o histórico tem o próprio `isLoading`/erro e não derruba a tela.
  - **Lista:** `Card` + tabela de 6 colunas `table-fixed` + `colgroup`: Competência 144, Resumo (flexível, 1ª linha do texto, `truncate` + `title`), Status 96, Publicado em 96,
    Atualizado em 96, Ações 80 (botões de 28px; rascunho = editar + excluir, publicado = só ver; linha de 49px nos dois casos). Mês mais novo primeiro; filtro "Status" (select
    nativo: Todos/Rascunho/Publicado). Status por `Badge` (Rascunho = neutral, Publicado = success). Vazio, filtro sem resultado, erro, 403/404 (`ErrorState`).
  - **Formulário** (RHF + zod, `relatorioForm`): competência `input month` (ano 2000..2100) e conteúdo em textarea com contador `x/20000`; recusa vazio/só espaços, > 20000,
    controle (menos `\n \r \t`) e U+202A–202E/U+2066–2069 (mesma regra do backend); o texto vai **sem aparar**; competência vai como dia 1. 400 por campo (`Competencia`, `Conteudo`);
    409 de mês repetido no campo Competência ("Já existe um relatório desta obra para este mês…"); 409 "publicado" no `ErroAlert`. Pré-visualização ao vivo "Como o cliente vê"
    (mesmo `RelatorioMensalCard` da tela do cliente; texto puro, rolagem em 28rem).
  - **Publicar:** faixa azul inline "Publicar para o cliente? Depois de publicado não pode ser editado nem excluído." (foco em "Cancelar"; publica a versão **salva**). Publicado =
    aviso "somente leitura", pré-visualização, sem editar/excluir. **Excluir** (só rascunho, lista e detalhe): faixa âmbar "Excluir definitivamente este rascunho?". 409 nas duas
    ações vira texto da tela e a leitura é refeita.
  - **Histórico** (card no detalhe, rolagem em 28rem): data e hora, ação em português (Relatório criado/editado/publicado; desconhecida = "Alteração no relatório"), "por <nome>"
    ("Usuário removido" se `userName` null) e, na edição, "alterou: Competência e Conteúdo". Nunca mostra o texto anterior nem ids.
  - **Medidas** (Chromium, mock normal e de estresse: 60 relatórios com resumo de 300 "W" seguidos, texto de 20000 caracteres com linhas sem espaço, histórico com 100 entradas e
    nome de ~170 caracteres; `e2e/mocks/relatorio-admin*.json`): tabela 996px em 1280 (Resumo 484px, sobra bem acima dos 110px) e 1156px em 1440 (Resumo 644px); linhas de 49px nas 60;
    nenhuma célula transborda, sem rolagem horizontal da página nem filho fora de card, em lista, novo, rascunho, publicado e rascunho de estresse (1280, 1440 e escuro).
  - **Testes antigos afetados:** nenhum (1089 verdes, incluindo os 8+ novos dos utilitários puros). O de ordem do menu do admin só vale se Relatório ao cliente for aceito depois de Projetos.
  - **Falta (tester):** tela, e2e, mocks de captura; segurança (escrita) e design.

- **Relatório ao cliente, editor Markdown** (`feat/relatorio-editor-markdown`, 23/11; pedido do Guilherme; o backend **não muda**: `conteudo` segue 1..20000 caracteres, sem controle
  exceto `\n \r \t` e sem U+202A–202E/U+2066–2069, e o front continua validando isso no **texto cru**; o contador também conta o Markdown cru).
  - **Markdown simples, de propósito:** barra acima do textarea com Negrito (`**x**`), Itálico (`*x*`), Título (`## x`), Lista (`- x`) e Lista numerada (`1. x`); atalhos Ctrl/Cmd+B e Ctrl/Cmd+I.
    **Sem link, imagem, HTML cru, tabela nem código** (superfície de ataque e de erro menor para um texto que o cliente lê). O texto continua no campo `conteudo`, como texto.
  - **Edição pura** em `modules/relatorio-mensal-admin/markdownEdicao.ts` (texto + seleção entram, texto + seleção saem): com seleção envolve/prefixa e **alterna** (já formatado = desfaz, seja o marcador
    dentro ou em volta da seleção); sem seleção insere o par com o cursor no meio (ou prefixa a linha; `**|**` vazio desfaz); espaços das pontas ficam fora do marcador; em várias linhas formata/prefixa
    cada linha (Markdown não atravessa parágrafos), lista numerada só numera linhas com texto, e trocar de lista para título (ou o contrário) substitui o prefixo.
  - **Editor** (`ConteudoMarkdownEditor` + `MarkdownBarra`): abas **Escrever | Pré-visualizar** (Radix `Tabs`; o textarea fica montado nas duas, o rótulo "Conteúdo" continua valendo), barra com `role="toolbar"`,
    botões `type="button"` com `aria-label` em português, `title` e `aria-keyshortcuts`; `mousedown` sem ação padrão mantém foco/seleção no textarea, que ganha o foco e a seleção de volta depois do clique.
    Sem `aria-pressed` (não há estado persistente do botão). O painel "Escrever" tem `tabIndex={-1}` (o padrão do Radix, `0`, criava uma parada de Tab a mais antes da barra). Campo ligado ao RHF por `Controller`.
  - **Renderização segura** (`components/MarkdownTexto`, compartilhada com o cliente): `react-markdown` **10.1.0** (versão exata; compatível com React 19), **sem `rehype-raw`** (HTML cru aparece como texto),
    `allowedElements` = p, br, strong, em, h2, h3, ul, ol, li **mais h1 e h4–h6 só para remapear** (`#` vira h2, `####` vira h3: a página já tem h1; sem permitir h1 o `#` virava texto), `unwrapDisallowed`
    (link vira só o texto, imagem some, código/citação/tabela viram texto). Sem `dangerouslySetInnerHTML`. `whitespace-pre-line` em `p`/`li` preserva a quebra de linha simples dos **relatórios antigos em texto puro**
    (Markdown a juntaria); linhas em branco viram parágrafos; recuo de 4+ espaços vira bloco de código no parse, mas o `<code>` é desembrulhado e o `<pre>` vira `div` com `whitespace-pre-line` (texto simples, sem monoespaço). Usado no `RelatorioMensalCard` (tela do cliente, detalhe publicado e "Como o cliente vê") e na aba Pré-visualizar.
  - **Prévias curtas** (coluna "Resumo" da lista): `utils/markdownTexto.markdownParaTexto` tira os marcadores (só o começo do texto, 2000 caracteres, é convertido) para não quebrar a linha da tabela.
  - **Testes:** `markdownEdicao.test.ts` (25), `utils/markdownTexto.test.ts`, `components/MarkdownTexto.test.tsx` (script, `<img onerror>`, HTML cru, `javascript:`, imagem e tabela não viram elementos; h1 nunca),
    `ConteudoMarkdownEditor.test.tsx` (botões, atalhos, foco/seleção, abas), `RelatorioAdminMarkdown.test.tsx` (novo, editar, publicado, lista) e casos novos na visão do cliente; e2e `relatorio-admin` ganhou o passo do Negrito (**não executado na nuvem: sem navegador**).
  - **Testes antigos afetados:** `RelatorioMensalCard.test` ("preserva quebras de linha e espaços... exatamente como veio") deixou de valer: o recuo e a linha em branco agora passam pelo Markdown. Troquei pelo equivalente
    (texto legível, quebras preservadas, HTML não interpretado) e adicionei o do Markdown renderizado.
  - **Texto patológico e falhas (revisão de segurança, `MarkdownTexto`):** o relatório publicado não pode ser editado/excluído (409), então o texto não pode quebrar a tela do cliente. `'+ '.repeat(10000)`,
    `'> '.repeat(10000)`, `'1. '.repeat(6666)` e `'>'.repeat(20000)` estouravam a pilha (RangeError) ou levavam ~13 s no `react-markdown`. Decisão: (i) pré-checagem `utils/markdownSeguro.markdownPatologico` antes do
    parse: se alguma linha tiver **mais de 6** contêineres de bloco seguidos no início (`>`, `-`/`+`/`*`, `1.`/`1)`, com espaços entre eles; limite 6 inclusive passa) ou o texto tiver **mais de 2000 linhas** de
    item/citação, renderiza o texto cru em `<p class="whitespace-pre-wrap">` (mesmo visual do texto puro antigo); (ii) `components/ErrorBoundary` (reutilizável, `key` remonta ao mudar o conteúdo) em volta do
    `Markdown` com o mesmo fallback, e outro no `Outlet` do `AppShell` (`key` = rota; mostra `ErrorState` com "Tentar novamente") para que nenhuma falha de renderização deixe a SPA em branco.
    **Limitações:** aninhamento por recuo (`  - ` com espaços crescentes) não conta na profundidade (custa ~100 níveis em 20000 caracteres, sem estouro observado); acima do limite o Markdown legítimo (ex.: lista
    com 7+ níveis na mesma linha) aparece com os marcadores à mostra, de propósito.
  - **Entidades bidi:** `&#x202E;`, `&rlm;`, `&zwj;`, `&#x200B;`, `&#xFEFF;`, `&#x061C;`, `&#x2066;`... são decodificadas pelo micromark e passavam o filtro do backend/`relatorioForm` (que só vê o literal).
    Plugin rehype `rehypeSemBidi` remove `U+061C U+200B–200F U+202A–202E U+2066–2069 U+FEFF` dos nós de texto depois do parse (sem habilitar HTML cru); o fallback de texto cru aplica `removerBidi` na exibição.
    O backend continua só recusando o literal (não muda). `markdownParaTexto`: regex de link/imagem limitados (`[^\]\n]{0,200}`, endereço com no máximo 2000 trechos), sem custo quadrático em `'['.repeat(20000)`.
  - **Dependências:** `npm audit` aponta `undici` (alta) vindo do **`jsdom`** (só dev/teste); `npm audit --omit=dev` = **0 vulnerabilidades**, nada disso vai para o bundle.
  - **Pendente:** sem `\_` / escape de marcador na barra; sem desfazer específico (o Ctrl+Z do navegador pode não restaurar a
    seleção em textarea controlado depois de formatar); revisão de design (captura da barra e da aba Pré-visualizar em 1280/1440 e escuro) a cargo do `design-reviewer`.

- **Robustez sob lentidão (fix/testes-robustos-2, 27/10):** (1) excluir pelo detalhe do Relatório fotográfico admin não relê o detalhe apagado
  (`useExcluirRelatorio(obraId, false)` invalida com `predicate` que pula a chave do id; a página chama `removerRelatorioDoCache` ao desmontar; mesmo padrão do
  Relatório ao cliente admin). (2) **Envio duplo de formulário era bug real:** o React Router troca a tela dentro de uma transição, então o formulário ficava
  montado e o botão voltava a habilitar depois da resposta; um segundo clique criava de novo. Novo `hooks/useEnvioUnico` (trava síncrona por `ref`; `concluir()`
  antes de `onSaved` mantém a trava 3 s; erro solta na hora), aplicado nos 10 formulários admin com `handleSubmit` (Medição, Emitir NF, Lançamento, Etapa, Contrato,
  Pagamento, Relatório fotográfico, Editar foto, Relatório ao cliente, Editar projeto). O `LoginPage` ficou de fora.

- **Notificações do cliente, sino no topbar (feat/notificacoes-cliente, 14/12):**
  - **Contrato real** (a `API.md` estava desatualizada e foi corrigida): `GET /notificacoes/minhas` devolve **array puro** `[{ id, obraId, userId, modulos[], canal, enviadoAt, lidaAt|null }]`
    (sem paginação, sem filtros, sem `assunto`/`lida`/`mensagem`); `POST /notificacoes/{id}/marcar-lida` = 204 (403 se não for dona, 404 se não existir). Não lida = `lidaAt === null`.
  - **Estrutura:** `modules/notificacoes/` (`api.ts`, `hooks.ts` com chave `['notificacoes','minhas']`, `constants.ts` com `MODULO_LABEL`/`labelDoModulo`/`descreverNotificacao`,
    `components/NotificacoesBell` e `NotificacaoItem`), `interfaces/notificacao.ts`. Texto do item: "Atualizamos: Fechamento e Financeiro" (medicoes→Fechamento; módulo desconhecido vira texto legível,
    nunca HTML; conteúdo da API só como texto). Mais recentes primeiro; não lida com destaque `info-soft` + ponto + texto para leitor de tela; badge some em 0 e vira "9+" acima de 9.
  - **Slot no shell:** `AppShell` ganhou `topbarActions` (à esquerda do nome). Como o lint proíbe `layouts/` de importar `modules/`, o sino é montado em `routes/AppRoutes.tsx`
    (`<ClientLayout topbarActions={<NotificacoesBell />} />`); só a visão cliente recebe o sino, a admin não ganha nada nesta unidade.
  - **Clique no item:** leva ao Dashboard da obra (`/cliente/obras/:obraId`, rota que já existe), fecha o painel e, se não lida, chama `marcar-lida` e invalida a query. Sem polling nem tempo real
    (SPEC §10): só busca ao montar e ao focar a janela (padrão do TanStack Query).
  - **Popover veio do npm, não do registro:** `ui.shadcn.com` estava bloqueado nesta sessão (HTTP 403 no proxy). Autorizado pelo Guilherme: `@radix-ui/react-popover` instalado pelo npm e
    `components/ui/popover.tsx` escrito à mão no padrão do `dialog.tsx` (new-york-v4, tokens do tema). **Reconciliar um dia** com `npx shadcn@latest add popover` (deve gerar o mesmo arquivo).
  - **DECISÃO A CONFIRMAR (Guilherme):** a regra 6 do CLAUDE.md diz que a única escrita do cliente é aprovar medição. Marcar notificação como lida é uma escrita do cliente sobre o próprio estado,
    permitida pelo backend (só da dona; 403/404 caso contrário). Foi implementada; confirmar que esta exceção vale e atualizar a regra 6 (CLAUDE.md raiz e `frontend/CLAUDE.md` item 8) se sim.
  - **Ajustes da revisão de design (rodada 1):** badge usa `border-danger bg-danger-soft text-danger-soft-foreground` (antes branco sobre `bg-danger`, 3,9:1 no escuro; agora 8,98:1 claro e 8,04:1 escuro,
    borda `danger` vs card 7,07:1 e 4,25:1); hover do item não lido é `hover:bg-info/25` (muda de fato; texto `info-soft-foreground` 6,69:1 claro e 5,65:1 escuro); a lista tem `px-1 py-1` para o anel de foco
    (3px) não ser cortado pelo `overflow-y-auto`, inclusive no primeiro e no último item.
  - **Teste:** `test/server.ts` ganhou um handler inicial de `GET /notificacoes/minhas` (lista vazia), porque toda tela do cliente passa a buscar as notificações e o MSW está com `onUnhandledFrame: 'error'`.
    `server.use(...)` sobrescreve. Nenhum teste existente foi alterado.
  - **Risco anotado:** o backend filtra por usuário, não por obra; notificação de obra a que o cliente perdeu acesso ainda aparece, e o clique leva a uma rota que o backend recusa (403, tela "sem permissão").
    Não filtrado no front de propósito.

- **Notificar cliente, backend (feat/notificar-cliente, 14/12):** contrato que a tela consome (detalhes em `backend/docs/API.md`, Módulo Notificações):
  - `GET /obras/{obraId}/notificacoes/destinatarios` (Admin/Master) → `200 [{ id, nome }]` (clientes ativos da obra, por nome; sem e-mail). `404` obra; `403` cliente. A tela mostra "Será enviado para: Ana, Bruno" e, com lista vazia, avisa que não há cliente e desabilita o envio.
  - `POST /obras/{obraId}/notificacoes` (Admin/Master) corpo `{ modulos: string[] }` → `201 { enviadas }`; `400` módulos inválidos; `404` obra; `403`; `409 { message }` se a obra não tem cliente ativo (nada criado).
    Chaves aceitas (minúsculas, mesmas de `MODULO_LABEL`): `dashboard, cronograma, fechamento, financeiro, contratos, relatorio-fotografico, relatorio-mensal, projetos`; `medicoes` é aceito e gravado como `fechamento`.
  - `POST /notificacoes` (um destinatário) agora segue a ordem 404 obra → 403 → 400 corpo → 400 destinatário (usuário que não é cliente ativo da obra; mesma resposta para inexistente/inativo/outra role/outra obra, para não revelar usuários) → INSERT.
  - **Decisões (SPEC omisso):** canal gravado pelo endpoint por obra = `app` (coluna `canal` é texto livre; o sino não filtra por canal); módulos em lista fechada numa constante única (`Domain/Notificacoes/NotificacaoModulos.cs`),
    sem duplicados (400, inclusive `medicoes` + `fechamento`); destinatário inválido = 400 (não 404) para não confirmar existência de usuário; admin sem acesso à obra não existe no modelo atual (Admin/Master acessam toda obra existente),
    então o 403 vem só da política; auditoria `notificacao_enviada` (entidade `obra`, detalhes `{ modulos, destinatarios }`); gravação em lote numa transação (`CreateManyAsync`).
  - **Não compilado/não rodado:** este ambiente não tem `dotnet`. Validar no Mac: `dotnet build backend/KhazObras.slnx` e `dotnet test backend/tests/KhazObras.Security.Tests`. Sem script SQL novo.

- **Notificar cliente, tela (feat/notificar-cliente, 14/12; testes/design/segurança pendentes):**
  - **Rota e menu:** `/admin/obras/:obraId/notificar-cliente` dentro de `AdminLayout`/`ADMIN_ROLES` (Admin e Master); item "Notificar cliente" (ícone `BellRing`) por último no bloco da obra, depois de "Relatório ao cliente" (SPEC §6: 13 → 14).
  - **Módulo** `modules/notificar-cliente/` (`api.ts`, `hooks.ts` com `['obra', obraId, 'notificar', 'destinatarios']`, `constants.ts`, `components/DestinatariosCard|ModulosCheckboxes|NotificarConfirmDialog`, `pages/NotificarClientePage`), tipos em `interfaces/notificarCliente.ts`. O POST só revalida a lista de destinatários; nada do sino do cliente.
  - **Rótulos compartilhados:** `MODULO_LABEL`, `labelDoModulo`, `juntarRotulos` e `descreverNotificacao` subiram de `modules/notificacoes/constants.ts` (removido) para `src/utils/modulos.ts` (com teste unitário); o sino e a nova tela usam a mesma fonte. O front só envia `fechamento` (nunca o sinônimo legado `medicoes`).
  - **Fluxo:** quadro "Quem vai receber" (Skeleton, `ErrorState` com "Tentar novamente", vazio = aviso âmbar "Esta obra ainda não tem cliente vinculado" com link para Gestão de usuários só para Master; Admin vê o texto "peça a um Master", porque a rota é MASTER) → 8 checkboxes na ordem da sidebar do cliente + "Marcar todos"/"Limpar" → botão "Notificar cliente" (desabilitado sem destinatário ou sem módulo) → diálogo "Avisar N cliente(s) sobre: A e B?".
  - **Duplicidade:** `useEnvioUnico` (trava síncrona por `ref`, mantida 3 s após o sucesso) no diálogo; enquanto envia, botões desabilitados, sem X, e Esc/clique fora não fecham. Sucesso: alerta "Aviso enviado a N cliente(s)." e seleção limpa. Foco devolvido ao botão de origem (`useDevolverFoco`).
  - **Erros no diálogo (seleção preservada):** 409 = "Esta obra não tem cliente ativo vinculado." (texto fixo; só "Fechar", e a lista de destinatários é revalidada); 400 = módulos inválidos; 404 = obra não encontrada; 403 = mensagem da API; 500/rede = mensagem com o `requestId` e botão "Tentar novamente". Textos do servidor só como texto.
  - **Checkbox veio do npm, não do registro:** `ui.shadcn.com` bloqueado; `@radix-ui/react-checkbox` instalado e `components/ui/checkbox.tsx` escrito à mão no padrão de `dialog.tsx`/`popover.tsx` (tokens do tema). **Reconciliar um dia** com `npx shadcn@latest add checkbox`.
  - **Decisões onde o SPEC é omisso:** o SPEC cita WhatsApp/e-mail + modal no topbar; hoje só existe o sino do app, então a tela promete só isso. Sem "voltar à obra" próprio (o shell já tem o "← Minhas obras" e o item ativo na sidebar, igual às outras telas da obra).
  - **Teste antigo afetado:** `UsuariosAdminAcesso.test.tsx` ("o bloco da obra do admin continua com os 8 itens") passa a ter 9 itens com "Notificar cliente"; fica para o tester atualizar.

## Registro

- 2026-12-21 — `feat/cliente-na-obra`: Adicionar script 013 com a coluna cliente_nome da obra; Acrescentar clienteNome na obra: entidade, DTOs, validador, servico e repositorios; Documentar clienteNome nos endpoints de obra e registrar a varredura do modulo; Testar clienteNome da obra: POST, PUT, GETs, auditoria, acesso e DTOs do Client; Mostrar o cliente da obra na capa do PDF consolidado; Documentar o campo Cliente da obra: API, exemplos, aceite, changelog, README e deploy; docs: registro; Mostrar e editar o Cliente da obra no front (formulario, card e cabecalho dos dashboards); docs: registro; test: obras-admin e2e usa rótulo exato 'Nome' (o novo campo Cliente também casa por substring). Files: other (5), backend (18), testes backend (6), banco (1), docs (2), front (21), modules/dashboard-admin (2), modules/dashboard (2), modules/kpis (1), modules/obras (10), modules/rentabilidade (1).
- 2026-12-21 — `feat/pdf-consolidado`: feat(pdf): pacote QuestPDF e interface IRelatorioConsolidadoPdf; feat(pdf): modelo imutavel do PDF consolidado e utilitarios de texto; feat(pdf): documento QuestPDF do relatorio consolidado; feat(pdf): servico, limitador e GET /obras/{obraId}/relatorio-consolidado; test(pdf): testes do PDF consolidado (HTTP, modelo, utilitarios e adaptador real); docs(pdf): Dockerfile com fontes, API.md, CHANGELOG, deploy, aceitacao e plano vivo do PDF consolidado; docs: registro; fix(pdf): remover ocorrencias e observacoes do RDO do PDF consolidado; docs: registro; feat(pdf): botao Gerar relatorio consolidado (PDF) no dashboard admin da obra; test(pdf): e2e e mock do relatorio consolidado; docs: changelog e aceitacao 5.24/5.25; docs: registro; fix(pdf): limitar dimensoes das fotos do PDF consolidado (decompression bomb); docs: registro; fix(pdf): GIF nunca embutido, limite de 25 MP e testes de borda das dimensoes; docs(pdf): GIF recusado, limite de 25 MP e conta de memoria no deploy; docs: registro. Files: other (3), backend (14), testes backend (9), docs (2), front (2), modules/dashboard-admin (1), modules/historico (2), modules/relatorio-consolidado (7), front/rotas-layouts (1).
- 2026-12-21 — `feat/contraste-tokens`: fix(tema): contraste AA dos tokens globais (input, primary/danger no escuro, anel de foco, skeleton); docs: registro; docs: backlog do contraste e registro. Files: other (1), front (6), front/rotas-layouts (1).
- 2026-12-21 — `feat/rdo`: feat(rdo): script 012 com a tabela rdo e decisoes do RDO no plano vivo; feat(rdo): entidade, DTOs, validator, service e repositorio Dapper do RDO; feat(rdo): endpoints do RDO (lista paginada, detalhe, criar, atualizar, remover); test(rdo): testes HTTP do RDO, fake do repositorio e rotas na lista de autorizacao; docs(rdo): API do modulo RDO, contrato no plano vivo, changelog e item de aceitacao; docs: registro; feat(rdo): tipos, api, hooks, schema do formulario e constantes do front do RDO; feat(rdo): pagina do RDO, formulario com equipe, detalhe, remocao, rota, menu e rotulos do historico; test(rdo): testes da tela, fixtures, mock de captura e fluxo e2e do RDO; invalida so a lista apos escrita; docs(rdo): tela entregue no plano vivo, CHANGELOG, roteiro de aceitacao 5.23 e script 012 no README e no deploy; docs: registro; Corrige coluna Clima do RDO e texto do detalhe; docs: registro. Files: other (3), backend (15), testes backend (3), banco (1), docs (2), front (8), front/rotas-layouts (2), modules/estoque (1), modules/historico (2), modules/notificar-cliente (1), modules/prestadores (1), modules/proximas-acoes (1), modules/rdo (25), modules/usuarios-admin (1).
- 2026-12-20 — `chore/deploy-seguranca`: Restringe o documento OpenAPI ao ambiente de desenvolvimento; Cria o primeiro Master pela ferramenta, sem INSERT manual; docs: registro. Files: other (5), backend (4), testes backend (3), docs (1).
- 2026-12-20 — `feat/obras-admin`: feat(obras): PUT /obras/{id}, lista do cliente por JOIN, limites do POST e auditoria obra_atualizada; docs(obras): contrato de PUT /obras/{id} e correção dos exemplos de POST/GET em API.md, curl e Postman; feat(obras): criar e editar obra no hub admin (Nova obra, Editar, diálogo RHF + Zod); test(obras-admin): formulário, contrato com o backend, cache, acesso do cliente e lista cheia; test(obras-admin): e2e de criar e editar obra (Admin, Master, erros 400/500/403, Cliente barrado); fix(obras-admin): corrige achados da rodada de revisão (rótulo do histórico, encodeURIComponent, ordem estável, teste do PUT sem corpo); test(historico): inclui obra_atualizada na lista de ações reais do backend. Files: other (3), backend (8), testes backend (5), docs (1), front (5), modules/historico (2), modules/obras (16), front/rotas-layouts (1).
- 2026-12-20 — `feat/versao-1-0-0`: feat(versao): versao 1.0.0 da API e em GET /healthcheck, com teste e docs; feat(versao): mostrar v1.0.0 no rodape da sidebar (package.json, define __APP_VERSION__); docs: CHANGELOG da 1.0.0 e README com versao e scripts 007 a 011; docs: registro; docs: CHANGELOG honesto sobre contraste, RDO e PDF consolidado. Files: other (5), backend (2), testes backend (1), front (4), front/rotas-layouts (2).
- 2026-12-20 — `feat/kpis`: feat(kpis): GET /obras/{id}/kpis com SPI/CPI, prazo, custo e serie mensal (formulas provisorias); docs(kpis): API.md, exemplos curl e colecao Postman do modulo KPIs; docs: registro; feat(kpis): tipos, api, hooks, helpers e fixtures do front; feat(kpis): tela de KPIs, rota, item de menu, mock de captura e testes minimos; docs: registro; test: kpis - indicadores, gráfico em casos de borda, estados, lista cheia e isolamento do cliente; test: kpis - e2e (Admin, Master, 500, Client barrado, deslogado); test: kpis - contrato do front com KpisResponse.cs; test: kpis - ResizeObserver do gráfico sem parameter property (erasableSyntaxOnly). Files: other (3), backend (4), testes backend (3), front (8), front/rotas-layouts (2), modules/estoque (1), modules/kpis (18), modules/notificar-cliente (1), modules/prestadores (1), modules/proximas-acoes (1), modules/rentabilidade (1), modules/usuarios-admin (1).
- 2026-12-20 — `feat/rentabilidade`: feat(rentabilidade): GET /obras/{id}/rentabilidade com receita, custo, margem, projecao e serie mensal (formulas provisorias); docs(rentabilidade): modulo Rentabilidade na API.md, exemplo curl, colecao Postman e registro do plano vivo; feat(rentabilidade): tipos, api, hooks, helpers e fixtures do front; feat(rentabilidade): tela, rota, item de menu, mock de captura e testes minimos; test: rentabilidade da obra - conteudo, cliente sem custo, lista cheia e e2e; test: medicao admin detalhe - checagem de custo/margem so no conteudo, nao no menu com Rentabilidade. Files: other (3), backend (7), testes backend (4), front (7), front/rotas-layouts (2), modules/estoque (1), modules/medicoes-admin (1), modules/notificar-cliente (1), modules/prestadores (1), modules/proximas-acoes (1), modules/rentabilidade (17), modules/usuarios-admin (1).
- 2026-12-20 — `feat/cronograma-curva-s`: feat(curva-s): GET /obras/{id}/curva-s com planejado x real mensal (real estimado, formulas provisorias); feat(cronograma): Cronograma do admin com Curva S (planejado x real estimado); test: Curva S do cronograma admin (KPIs, avisos, vazio, erros, acesso por role, serie de 120 pontos); test: e2e do Cronograma admin com Curva S (admin, master, 500, client barrado, cliente sem curva, deslogado); test: e2e do menu da obra do admin com 13 itens (Cronograma entrou no bloco); fix(cronograma): evita cortar o último rótulo do eixo X da Curva S. Files: other (3), backend (5), testes backend (3), front (7), front/rotas-layouts (2), modules/cronograma (14), modules/estoque (1), modules/notificar-cliente (1), modules/prestadores (1), modules/proximas-acoes (1), modules/usuarios-admin (1).
- 2026-12-18 — `feat/proximas-acoes`: Adicionar backend de Próximas ações por obra (script 011 e CRUD); Adicionar tela Próximas ações (SPEC §6 item 3); test: Próximas ações (acesso, lista, filtros, formulário, status, exclusão, lista cheia, contrato e e2e); test: Próximas ações, e2e com handler do dashboard admin (tela inicial da obra após o merge). Files: other (3), backend (11), testes backend (3), banco (1), front (7), front/rotas-layouts (2), modules/estoque (1), modules/historico (2), modules/notificar-cliente (1), modules/prestadores (1), modules/proximas-acoes (17), modules/usuarios-admin (1).
- 2026-12-18 — `feat/dashboard-admin`: feat(dashboard-admin): GET /obras/{id}/dashboard-admin e GET /dashboard/comparativo com indicadores provisorios; docs: registro do plano vivo (dashboard admin, backend); feat(dashboard-admin): dashboard da obra e comparativo entre obras (SPEC 6 item 2); test: dashboard-admin - acesso, KPIs, avisos, série mensal, etapas, comparativo, filtros, limite, menu e e2e; fix: exibir rotuloFormulas do backend nos avisos do dashboard admin e do comparativo; test: dashboard-admin - ajustar e2e de estoque, prestadores e fornecedores (mock do dashboard da obra e ordem do menu); fix: margem negativa em vermelho na tabela do comparativo; fix(dashboard-admin): devolver largura a coluna Obra do comparativo em 1280px. Files: other (3), backend (10), testes backend (3), front (9), front/rotas-layouts (3), modules/dashboard-admin (23), modules/dashboard (1), modules/pipeline (1), modules/usuarios-admin (1).
- 2026-12-17 — `feat/historico-log`: Histórico/Log: listagem geral de auditoria (Master), opções, máscara de detalhes e auditoria plugada em obra, etapa, lançamento e relatório fotográfico; docs: registro; feat(historico): tela Histórico/Log (auditoria, somente Master); docs: registro; test: historico - acesso, lista, paginação, filtros, detalhes, limites, dicionário vs backend e e2e; fix(historico): altura de linha uniforme na tabela e valores alinhados na arvore de detalhes; test: historico - coluna de rotulos por nivel (9rem, -17px por nivel, piso 4rem) e altura uniforme das linhas; fix(historico): rótulo longo sem espaço quebra dentro da coluna; mock de captura com registros profundo e de texto longo; test: historico - rótulos <dt> com min-w-0/break-words e mock de captura (15 registros, total 47, detalhe profundo e chave longa). Files: other (3), backend (12), testes backend (7), front (4), front/rotas-layouts (2), modules/historico (23), modules/usuarios-admin (1).
- 2026-12-16 — `feat/pipeline`: Pipeline: rotas completas com validação, etapas do funil, auditoria e testes HTTP; Adiciona a tela Pipeline (CRM de oportunidades) em /admin/pipeline; test: pipeline - acesso, lista, indicadores, filtros, formulário, mover de etapa, remoção, foco, limite e e2e; fix(pipeline): KPIs em 3 colunas e rótulo curto para etapa antiga; test: pipeline - nome acessível do seletor da etapa antiga. Files: other (3), backend (11), testes backend (3), front (4), front/rotas-layouts (2), modules/fornecedores (1), modules/pipeline (17), modules/usuarios-admin (1).
- 2026-12-16 — `feat/estoque`: Estoque por obra: rotas aninhadas com acesso, validação, auditoria e saldo transacional; Adicionar tipos e mock de captura do Estoque; Adicionar a tela de Estoque da obra (itens, movimentações e histórico); test: estoque - lista, formulários, movimentação com saldo, histórico, remoção, foco, acesso, limite e e2e. Files: other (3), backend (12), testes backend (3), front (5), front/rotas-layouts (2), modules/estoque (24), modules/notificar-cliente (1), modules/prestadores (1), modules/usuarios-admin (1).
- 2026-12-15 — `feat/prestadores`: Prestadores por obra: rotas aninhadas com acesso, validação, auditoria e CRUD completo; Adicionar módulo de Prestadores da obra (tela, formulário e mock de captura); Ligar Prestadores à rota da obra e ao menu, e ajustar testes de menu; test: Prestadores (lista, cartão de total, busca, formulário, remoção, foco, acesso, lista cheia e e2e). Files: other (3), backend (10), testes backend (3), front (4), front/rotas-layouts (2), modules/notificar-cliente (1), modules/prestadores (18), modules/usuarios-admin (1).
- 2026-12-15 — `feat/fornecedores`: Completa o backend de Fornecedores (categoria, ativo, PUT, DELETE, filtros); Mover regras de documento e caracteres de controle para utils; Adicionar tela de Fornecedores com cadastro, filtros e menu; test: Fornecedores (lista, filtros, formulário, remoção, foco, acesso, lista cheia, utils e e2e). Files: other (2), backend (14), testes backend (3), banco (1), front (8), front/rotas-layouts (2), modules/administracao (2), modules/fornecedores (18), modules/usuarios-admin (1).
- 2026-12-15 — `feat/administracao`: feat(administracao): empresa, equipe e troca da propria senha (script 009); docs(administracao): contrato de empresa, equipe e troca de senha no API.md; feat(administracao): tela Administração com empresa, equipe e troca da própria senha; test(administracao): mock de captura da tela Administração; test(administracao): testes da tela Administração (empresa, equipe, segurança, acesso, foco, lista cheia) e e2e; Corrige achados da revisão da Administração (design e segurança). Files: other (2), backend (25), testes backend (8), banco (1), docs (1), front (7), front/rotas-layouts (2), modules/administracao (23), modules/usuarios-admin (3).
- 2026-12-14 — `feat/notificar-cliente`: feat(notificacoes): valida obra, acesso e destinatario em POST /notificacoes e notifica a obra inteira; test(notificacoes): testes HTTP de envio, destinatarios, isolamento entre obras e marcar-lida; feat(notificar-cliente): tela Notificar cliente (admin por obra); test: notificar-cliente testes de acesso, destinatarios, selecao, envio, erros, lista longa e e2e; fix(notificar-cliente): borda do checkbox desmarcado com contraste >= 3:1 nos dois temas. Files: other (1), backend (11), testes backend (5), front (9), front/rotas-layouts (2), modules/notificacoes (1), modules/notificar-cliente (11), modules/usuarios-admin (1).
- 2026-12-14 — `feat/usuarios-admin`: feat(usuarios): detalhe, ativar/desativar e desvincular obra (Master); test(usuarios): testes HTTP do modulo de usuarios (401, 403, 404, 409, login inativo); docs(usuarios): contrato dos endpoints de usuarios em API.md; feat(usuarios): tela de Gestão de usuários (Master); test(usuarios): testes de Gestão de usuários (acesso por perfil, criar, ativar/desativar, vínculo de obras, lista cheia) e e2e; fix(usuarios-admin): devolve o foco ao botão de origem ao fechar os diálogos; test(usuarios): foco ao fechar os diálogos de Gestão de usuários (ação, linha atualizada, outra linha, origem removida). Files: other (1), backend (11), testes backend (4), front (7), front/rotas-layouts (3), modules/usuarios-admin (17).
- 2026-12-14 — `feat/notificacoes-cliente`: feat(notificacoes): sino de notificações no topbar do cliente; test: notificações do cliente (sino no topbar) - componente, limite, e2e e mock de captura; fix(notificacoes): contraste do badge no escuro, hover do item não lido e anel de foco dentro do painel; test: notificações do cliente - mock de dashboard na captura, foco por teclado em lista longa e e2e de outras telas com o sino. Files: other (1), front (9), front/rotas-layouts (3), modules/notificacoes (7).
- 2026-12-04 — `chore/adotar-trellis`: Adota o Trellis no KhazObras. Files: infra (51), other (3), docs (2), front (3).
- 2026-11-23 — `feat/relatorio-editor-markdown`: feat(relatorio): funções puras de edição Markdown e texto simples para prévias; feat(relatorio): componente MarkdownTexto seguro (sem HTML cru, links nem imagens) no cartão do relatório; feat(relatorio-mensal-admin): editor Markdown simples com barra, abas Escrever/Pre-visualizar e resumo em texto simples; docs: registro; fix(relatorio): resumo em texto simples remove negrito com itálico dentro e link com parênteses; test(relatorio): casos adversariais do editor Markdown, limite de 20000, caracteres proibidos e envio cru; test: casos adversariais do editor Markdown (parcial); fix(relatorio): texto patológico e entidades bidi não derrubam nem enganam a tela; test(e2e): relatorio admin cobre editor Markdown (foco, seleção, atalhos, abas, emoji, envio cru); test(relatorio): texto cru (aninhamento extremo), listas por recuo e entidades bidi no editor e no cartao; test(e2e): relatorio barra de formatação, prévia igual ao cliente, envio cru e visão do cliente sem HTML/links/imagens; docs: relatorio da manha, backlog e capturas do editor Markdown. Arquivos: docs (20), front (15), front/rotas-layouts (1), modules/relatorio-mensal-admin (9), modules/relatorio-mensal (1).
- 2026-11-23 — `feat/projetos-nome-sem-extensao`: feat(projetos-admin): editar documento altera so o nome, com a extensao fixa. Arquivos: front (1), modules/projetos-admin (6).
- 2026-10-27 — `fix/testes-robustos-2`: (sem commits ainda; descreva o que está staged). Arquivos: modules/relatorio-fotografico-admin (2).
- 2026-10-25 — `fix/testes-robustos`: test: timeouts folgados e espera das requisições em voo no afterEach; test: esperar o estado final em vez de checar logo após o primeiro elemento; docs: regras de teste anti-flaky em frontend-testes.md. Arquivos: infra (1), modules/contratos-admin (1), modules/financeiro-admin (2), modules/medicoes-admin (1), modules/relatorio-fotografico-admin (3), modules/relatorio-mensal-admin (1), front (2).
- 2026-10-21 — `feat/projetos-dwg`: feat(backend): validador aceita DWG (AutoCAD) so para projetos. Arquivos: backend (1), testes backend (1). Pendente: front incluir `.dwg` nos tipos aceitos e no ícone; decidir limite de 10 MB para DWG; build/test não rodados (sem .NET no ambiente).
- 2026-10-21 — `feat/relatorio-admin`: feat(relatorio-mensal): backend admin com editar, excluir, publicar atomico, historico e auditoria, tudo preso a obra e a draft no SQL; docs(relatorio-mensal): contrato do modulo em API.md e exemplos de curl; docs: registro; refactor(relatorio-mensal): card, chave de cache e tipos admin sobem para a base; Textarea e formatDateTime; feat(relatorio-mensal-admin): tela Relatório ao cliente com lista, criar/editar rascunho, publicar, excluir e histórico; test: relatorio ao cliente (admin) lista, novo, detalhe, historico, papeis, cache e e2e; fix(relatorio-mensal-admin): excluir pelo detalhe não relê o detalhe nem o histórico apagados; docs: capturas da revisao de design do Relatorio ao cliente admin; docs: relatorio da manha do Relatorio ao cliente admin, status e backlog. Arquivos: outros (2), backend (9), testes backend (5), docs (19), front (13), front/rotas-layouts (2), modules/relatorio-mensal-admin (22), modules/relatorio-mensal (4).
- 2026-10-21 — `feat/projetos-admin`: feat(projetos): backend admin com PUT/DELETE, limite por obra travado, tipos restritos e auditoria; test(projetos): upload, PUT, DELETE, limite, etapa, R2 limpo, auditoria e DTO sem chave; docs(projetos): contrato da API de projetos (lista, upload, PUT, DELETE, download); docs: registro; refactor(upload): fila de envio e componentes de upload sobem para a base; fotos usa a base sem mudar comportamento; refactor(upload): 400 de campo vira texto na linha da fila e o resumo concorda com o substantivo; feat(projetos-admin): tela Projetos admin (lista por etapa, upload em fila, editar, excluir) e mocks de captura; test: projetos-admin (lista, editar, excluir, upload em fila, papel, e2e) e regressao do 400 de campo no upload de fotos; fix(etapas): useEtapas nao refaz a query em erro ao montar (evita loop de skeleton no dialogo de edicao); fix(upload): area de soltar desabilitada mantem o texto legivel (opacidade so no icone); docs: capturas da revisao de design de Projetos admin; fix(projetos): nome recusa caracteres Unicode de formatacao e rollback protegido; docs: relatorio da manha de Projetos admin. Arquivos: outros (1), backend (7), testes backend (5), docs (13), front (17), front/rotas-layouts (2), modules/projetos-admin (21), modules/projetos (5), modules/relatorio-fotografico-admin (5).
- 2026-10-20 — `feat/fotos-admin`: feat(financeiro): backend admin com edicao, exclusao, lote de visibilidade, resumo, filtros e anexos limitados, tudo preso a obra e auditado; docs: registro do financeiro admin (backend); feat(financeiro-admin): base compartilhada (switch, upload multipart, validacao de anexo, tipos, utilitarios movidos); feat(financeiro-admin): tela Financeiro admin com KPIs, tabela, flag por linha, lote, novo/editar com comprovantes e exclusao; test: financeiro-admin lista, KPIs, filtros, paginacao, papel e datas; ordem do menu em contratos-admin; test: financeiro-admin selecao, lote, interruptor por linha, novo e editar lancamento; test: financeiro-admin comprovantes (baixar, remover, enviar, limite) e exclusao de lancamento; test: financeiro-admin bordas dos utilitarios (anexo, categoria, formulario, datas no fuso de Sao Paulo); test: financeiro-admin mocks de captura (normal e estresse com 20 itens, descricoes longas e 10 anexos); test: financeiro-admin e2e (liberar, lote, criar/editar com anexo, excluir, larguras 1280/1440, acesso negado); test: financeiro-admin remove import sem uso; docs: capturas do financeiro-admin (claro, escuro, 1280, estresse); fix(financeiro): remove busca de lancamento sem filtro de obra e valida nome do anexo antes do R2; docs: relatorio da manha do Financeiro admin, status e registro; feat(fotos-admin): backend do relatorio fotografico admin (PUT/DELETE, fotos PATCH/DELETE, lote de ordem, limite, auditoria); docs: registro do backend fotos-admin; feat(fotos-admin): base compartilhada (FotoMiniatura, ErroAlert, validacao de foto, titulo e ordem do relatorio, lista na base); feat(fotos-admin): tela Relatorio fotografico admin (lista, formulario, gerenciador de fotos, upload em fila, reordenar); test: fotos-admin lista, detalhe, fotos, reordenar, upload em fila, papel, e2e e mocks de captura (normal e estresse); fix(fotos-admin): object URL derivado (100 miniaturas), sem piscar 404 ao excluir, mensagem do 400 ao reordenar, h1 limitado a 2 linhas; docs: capturas da revisao de design do relatorio fotografico admin; fix(backend): trava o pai antes de ler chaves no delete de relatorio e lancamento (evita arquivo orfao no R2). Arquivos: outros (1), backend (29), testes backend (11), docs (18), front (33), front/rotas-layouts (2), modules/contratos-admin (3), modules/financeiro-admin (23), modules/financeiro (1), modules/relatorio-fotografico-admin (29), modules/relatorio-fotografico (4).
- 2026-10-20 — `feat/financeiro-admin`: feat(financeiro): backend admin com edicao, exclusao, lote de visibilidade, resumo, filtros e anexos limitados, tudo preso a obra e auditado; docs: registro do financeiro admin (backend); feat(financeiro-admin): base compartilhada (switch, upload multipart, validacao de anexo, tipos, utilitarios movidos); feat(financeiro-admin): tela Financeiro admin com KPIs, tabela, flag por linha, lote, novo/editar com comprovantes e exclusao; test: financeiro-admin lista, KPIs, filtros, paginacao, papel e datas; ordem do menu em contratos-admin; test: financeiro-admin selecao, lote, interruptor por linha, novo e editar lancamento; test: financeiro-admin comprovantes (baixar, remover, enviar, limite) e exclusao de lancamento; test: financeiro-admin bordas dos utilitarios (anexo, categoria, formulario, datas no fuso de Sao Paulo); test: financeiro-admin mocks de captura (normal e estresse com 20 itens, descricoes longas e 10 anexos); test: financeiro-admin e2e (liberar, lote, criar/editar com anexo, excluir, larguras 1280/1440, acesso negado); test: financeiro-admin remove import sem uso; docs: capturas do financeiro-admin (claro, escuro, 1280, estresse); fix(financeiro): remove busca de lancamento sem filtro de obra e valida nome do anexo antes do R2. Arquivos: outros (1), backend (16), testes backend (7), docs (5), front (17), front/rotas-layouts (2), modules/contratos-admin (3), modules/financeiro-admin (23), modules/financeiro (1).
- 2026-10-20 — `feat/dashboard-cliente`: feat(dashboard): GET /obras/{id}/dashboard com DTO unico seguro para o cliente, 4 consultas agregadas presas a obra e relogio injetavel; docs: registro; feat(dashboard): base do grafico (recharts 3.10.1 fixa, tipos, moeda compacta, stub de ResizeObserver) e rotulo truncado na ProgressBar; feat(dashboard): tela Dashboard do cliente com 4 KPIs, avanco por etapa e grafico de custo acumulado; test: dashboard do cliente (estados, KPIs, etapas, gráfico, papéis, regra 7); test: dashboard ProgressBar (rótulo truncado) e formatCurrencyCompact; test: dashboard e2e (Chromium) e mock de estresse para captura; fix(dashboard): eixo X com passo fixo e cards da linha com a mesma altura; docs: capturas do dashboard do cliente (claro, escuro, 1280, estresse). Arquivos: outros (1), backend (6), testes backend (2), docs (6), front (12), modules/dashboard (16), front/rotas-layouts (2).
- 2026-10-20 — `feat/contratos`: feat(contratos): contratos e pagamentos com DTO reduzido ao cliente, totais no SQL, acesso preso a obra e auditoria; docs: registro; feat(contratos): telas Contratos do cliente (somente leitura) e do admin (novo contrato, registrar pagamento); docs: registro; test: contratos (cliente e admin) com Vitest + MSW; test: contratos e2e (cliente e admin) e mocks de captura; docs: capturas de contratos e contratos-admin (claro, escuro, 1280). Arquivos: outros (1), backend (17), testes backend (4), docs (6), front (13), front/rotas-layouts (2), modules/contratos-admin (14), modules/contratos (5), modules/medicoes-admin (1).
- 2026-10-19 — `feat/medicoes-admin`: feat(medicoes): DTO reduzido ao cliente, acesso preso a obra, validacao, lista admin e auditoria; docs(medicoes): API.md atualizada e registro no PLAN-09; feat(medicoes-admin): tipos do admin, rotulo de item na base e plano da tela A3; feat(medicoes-admin): lista de acompanhamento, criacao de medicao e emissao de NF; test: medicoes-admin lista, criar, detalhe, emitir NF, papel e e2e com mocks de captura; fix(medicoes-admin): passa o total da página ao MedicoesKpis e evita consulta duplicada; fix(medicoes-admin): NF sem quebra de linha na lista e link Voltar alinhado ao botao no detalhe; fix(medicoes-admin): tabela da lista cabe em 1280 com table-fixed e colgroup; fix(medicoes-admin): larguras da tabela pelo conteudo real (NF 112px com truncate+title, Competencia 128px); docs: capturas de medicoes-admin (claro, escuro, 1280). Arquivos: outros (1), backend (10), testes backend (6), docs (13), front (5), front/rotas-layouts (2), modules/fechamento (1), modules/medicoes-admin (21), infra (1).
- 2026-10-19 — `feat/etapas-admin`: feat(etapas): PUT /etapas/{id} com percentual concluido (script 008); docs: CLAUDE.md cita os scripts 001..008; feat(etapas-admin): hub admin e Gantt editável com edição de etapas; % concluído no cronograma do cliente; docs: registro; docs: registro (base feat/projetos); test: etapas-admin (hub admin, Gantt editável, zod, e2e e mocks de captura) e % no cronograma do cliente; docs: capturas do Gantt editável, hub admin e cronograma com %; docs: relatório da manhã do Gantt editável; harness: builder não apaga assert obsoleto, reporta ao tester. Arquivos: infra (1), outros (1), backend (8), testes backend (2), banco (1), docs (10), front (16), front/rotas-layouts (4), modules/cronograma (4), modules/etapas-admin (12), modules/obras (4).
- 2026-10-19 — `feat/projetos`: fix(projetos): download preso a obra e liberado ao cliente, upload valida etapa; feat(projetos): tela do cliente com documentos por etapa, visualizar e baixar; test: projetos (unit, página, e2e e mocks de captura); fix(projetos): colunas de largura fixa e igual em todos os cards; fix(projetos): visualizar só PDF/imagem pelo blob.type, espaço na rota; docs: capturas de projetos (claro, escuro, 1280); test: projetos cobre regra de tipos do openBlobInNewTab (html/svg/vazio baixam); docs: relatório da manhã de Projetos. Arquivos: backend (4), testes backend (2), docs (4), front (6), front/rotas-layouts (2), modules/projetos (10), modules/relatorio-fotografico (3).
- 2026-10-18 — `feat/cronograma`: fix(etapas): detalhe preso a obra, acesso antes da validacao no POST, ordenacao da lista; feat(cronograma): tela do cliente com KPIs e linha do tempo mensal das etapas; test: cronograma (vitest, e2e e mocks de captura); fix(cronograma): meses de largura flexível, linhas mais altas, Hoje e período realizado com a mesma cor da legenda; harness: checklist visual cobre respiro de texto, legenda igual ao elemento e timeline cabendo no card; docs: capturas do cronograma (claro, escuro, 1280); test: cronograma - testes unitarios de timeline (barBox, todayLeft, buildRange); docs: relatório da manhã do Cronograma; harness: plano:registro com --base para branch empilhada. Arquivos: infra (3), backend (4), testes backend (2), docs (4), front (5), front/rotas-layouts (2), modules/cronograma (11).
- 2026-10-18 — `feat/financeiro`: fix(financeiro): download de anexo na mesma regua do download de foto; feat(financeiro): tela do cliente com lançamentos paginados e download de comprovante; docs: registro do financeiro; test: financeiro (cliente) - vitest, e2e e mocks de captura; docs: capturas do financeiro (claro, escuro, 1280); fix(financeiro): detalhe e visibilidade presos a obra, paginacao validada, anexos em lote; fix(financeiro): altura uniforme da célula de comprovante; espaço faltando na rota; docs: relatório da manhã do Financeiro; harness: varrer o módulo no gap-filler, altura de linha no checklist visual. Arquivos: infra (2), backend (4), testes backend (4), docs (4), front (4), front/rotas-layouts (2), modules/financeiro (8).
- 2026-10-18 — `feat/relatorio-fotografico`: feat(backend): download autenticado de fotos do relatório fotográfico; feat(relatorio-fotografico): tela do cliente com tabs Mensal e Etapa; chore(captura): mocks de imagem e chave com curinga no capturar-tela; test: relatorio-fotografico (unitários, e2e e mocks de captura); fix(relatorio-fotografico): overlay do diálogo escuro nos dois temas; docs: capturas do relatório fotográfico (claro, escuro, 1280); fix(backend): download de foto preso à obra no SQL, upload só de imagem, nome fixo; fix(api-client): nome de arquivo malformado não derruba o download; docs: relatório da manhã do Relatório fotográfico, PLAN-09 e npm run e2e. Arquivos: infra (2), backend (4), testes backend (2), docs (4), front (10), front/rotas-layouts (2), modules/relatorio-fotografico (8).
- 2026-10-18 — `refactor/estrutura-modules`: refactor(front): estrutura por módulos (modules/ + base plana em src/). Arquivos: infra (5), outros (1), front (36), front/rotas-layouts (10), modules/auth (2), modules/fechamento (10), modules/obras (6), modules/relatorio-mensal (5).
- 2026-10-18 — `feat/ajustes-relatorio-shell`: feat: voltar ao hub em toda tela da obra, hover escuro na sidebar, ajustes do relatório mensal. Arquivos: backend (4), testes backend (1), front/app (4), features/relatorio-mensal (1), front (4).
- 2026-10-16 — `feat/relatorio-mensal`: (sem commits ainda; descreva o que está staged). Arquivos: front/app (2), features/relatorio-mensal (5), front (1).
- 2026-10-16 — `chore/e2e-chrome-mac13`: e2e/captures: use installed Google Chrome on macOS 13 (Playwright 1.64 ships no browsers there). Arquivos: docs (1), front (1), infra (2).
- 2026-10-16 — `chore/e2e-chromium`: e2e: default to Chromium (Playwright has no WebKit on macOS 13); WebKit opt-in via PW_BROWSER. Arquivos: infra (1), docs (1), front (1).
- 2026-10-16 — `chore/execucao-noturna`: Night runs on the Mac: noite.sh (preflight, limits, resume, push+PR), guard hooks, launchd template, ciclo-tela night mode. Arquivos: infra (6), outros (2), docs (1).
- 2026-10-16 — `chore/plano-limpeza`: docs: PLAN-09 pós-merge — Fechamento ✅ (linha única), lacunas consolidadas, decisão de aprovação em Decisões.
- 2026-10-16 — `feat/fechamento`: feat(fechamento): tela Fechamento do cliente (medições, itens e aprovação); test: fechamento (cliente) — unitários, e2e de aprovação e mock de captura; fix(fechamento): tabelas responsivas no celular, texto neutro de aprovação, 409 amigável, limpa cache ao sair; test: fechamento reteste (texto neutro, 409 amigável, tela estreita, limpeza de cache ao trocar sessão); test: fechamento remove testes de tela estreita (sistema é desktop-only); docs: relatório da manhã do Fechamento + status no PLAN-09. Arquivos: docs (7), front (9), front/app (2), features/fechamento (10).
- 2026-10-16 — `feat/backend-aprovacao-cliente`: Backend: aprovação de medição só pelo cliente (política `ClientOnly`), UPDATE condicional por status (409), testes HTTP. Mesclado (PR #1). Pendente: B3 (DTO reduzido ao cliente).
- 2026-10-16 — `chore/design-somente-web`: Design check is desktop-only (SPEC §10): drop 390px requirement, use 1440/1280. Arquivos: infra (3), docs (1), front (1).
- 2026-10-16 — `chore/relatorio-manha`: Morning report: template with metrics, written by ciclo-tela on finish or stop. Arquivos: infra (1), outros (1), docs (1).
- 2026-10-16 — `chore/design-sistema`: Design reference: anonymize CREA and invoice numbers; Design system from the engineer's prototype: theme, app shell, base components, design guide, reference captures, design-reviewer in the loop. Arquivos: infra (8), outros (1), docs (18), front (15), front/app (5), features/obras (3).
- 2026-10-16 — `chore/design-referencia`: Design reference: anonymized prototype HTML in docs/design. Arquivos: outros (1), docs (2).
- 2026-10-16 — `chore/loop-agentes`: Loop builder↔tester: ciclo-tela skill, tester report contract, builder fix mode. Arquivos: infra (4), outros (1).
- 2026-10-15 — `chore/padroes-componentes`: Frontend conventions: explicit oxlint config, shared/interfaces, component structure rule. Arquivos: infra (2), outros (1), front (14), front/app (4), features/auth (1), features/obras (6).
- 2026-10-14 — `chore/skill-tela-shadcn`: Skill nova-tela-frontend: shadcn/ui guidance and Skeleton loading state. Arquivos: infra (1), front (2), features/obras (1).
- 2026-10-14 — `chore/revisao-infra`: Review of Claude infra: slim root CLAUDE.md, shadcn/ui setup, auth to shared/, gaps moved to PLAN-09. Arquivos: infra (2), outros (1), front (17), front/app (4), features/auth (1), features/obras (1).
- 2026-10-14 — `chore/registro-upsert`: Registro: one line per branch (upsert); agents resolve hook blocks on their own. Arquivos: infra (6), outros (1), front (1).
- 2026-10-14 — `chore/plano-automatico`: trava de commit (`.githooks/pre-commit`) exige este plano em mudanças de tela/rota/endpoint/schema; `npm run plano:registro` gera a linha do Registro a partir do git. Arquivos: infra (6), outros (1), front (2).
- 2026-10-14 — `feat/hub-cliente`: Hub do cliente (lista de obras, 4 estados), 27 testes. Navbar ainda
  não existe (layout só tem o cabeçalho).
- 2026-10-13 — Esqueleto: login, sessão, guardas de rota por papel, cliente de API, 22 testes.

### Backlog — Foco ao fechar diálogo (14/12, builder, correção do tester em Gestão de usuários)
- Baixo, acessibilidade: outros módulos montam diálogos com `{estado && <Dialog open />}` sem `DialogTrigger` (medições-admin, financeiro-admin, contratos-admin, projetos-admin, relatório fotográfico admin, etc.) e provavelmente perdem o foco ao fechar (cai no `body`). Não confirmado nem alterado. Correção provável: `useDevolverFoco` (`src/hooks`) em cada `*Dialog` + teste de foco.

### Backlog — Gestão de usuários (14/12, security-reviewer, todos baixos)
- **Último Master sem trava:** a guarda "não desativar o último Master ativo" é feita no service (contagem e depois escrita); dois Masters desativando um ao outro ao mesmo tempo podem deixar zero ativos. `tools/ResetMasterPassword` só troca a senha e não reativa, então a saída hoje é `UPDATE users SET is_active = TRUE` manual. Correção: guarda e escrita num único `UPDATE` condicional (ou `FOR UPDATE`), e opção `--reativar` no ResetMasterPassword.
- **JWT de conta desativada vale até expirar (8h):** lacuna aceita do V1. Decisão do usuário: checar `is_active` no banco a cada requisição (pelo menos em `MasterOnly`) e bloquear a autorreativação.
- **Tempo de resposta do login revela e-mail ativo:** e-mail inexistente ou inativo não roda o `Verify` do hasher; rodar `Verify` contra um hash fixo de mentira (preexistente, `AuthService.cs`).
- **Testes de segurança que provam pouco:** o caso "DELETE vínculo negado" não cria vínculo antes; o de desvincular confere o fake, não uma rota de obra (Client → `GET /obras/{id}` 200 e depois 403).
- **E-mail sem normalizar caixa:** `Ana@x.com` e `ana@x.com` são contas distintas (`UNIQUE` e busca sensíveis a caixa; preexistente). Normalizar no service ou índice em `lower(email)` (script 009).
- **FK no vínculo:** violação 23503 (obra ou usuário excluído entre a checagem e o INSERT) vira 500; tratar como 404.
- Fora da 1.0.0: editar nome/e-mail/perfil, redefinir senha de outro usuário, busca e paginação em `GET /users`.

### Backlog — Notificações do cliente (14/12, security-reviewer)
- ~~Médio, preexistente: `POST /notificacoes` sem `EnsureAccessAsync`~~ **Fechado** em `feat/notificar-cliente` (14/12).
- ~~Baixo: sem teste HTTP de `marcar-lida`~~ **Fechado** (401, 403 de outro usuário, 404, 204 com `lidaAt`).
- Baixo: `npm audit --omit=dev` aponta 2 alertas altos em `react-router`/`react-router-dom` 7.0.0–7.18.4 (SSR e modo framework; o app é SPA com `BrowserRouter`, provavelmente não se aplicam). Subir a versão em PR de manutenção.

### Backlog — Notificações do cliente (14/12, builder)
- Backend sem "marcar todas como lidas" e sem paginação: o limite prático é a lista inteira de `GET /notificacoes/minhas` (o painel rola dentro de 24rem). Se crescer, pedir paginação/endpoint em lote ao backend.
- Reconciliar `components/ui/popover.tsx` com `npx shadcn@latest add popover` quando o registro estiver acessível.
- Sino na visão admin (e a tela "Notificar cliente", item 14) ficam para depois.

### Backlog — Notificar cliente (14/12, security-reviewer, todos baixos)
- `marcar-lida` lê a notificação sem filtrar o dono e compara em memória: 403 se o id existe e 404 se não existe (permite saber se um id existe; UUID v4, sem vazamento de dado). Correção: `GetByIdAsync(id, userId)` com `AND user_id = @UserId` e 404 nos dois casos (preexistente, `NotificacaoService.cs`).
- Reenvio: erro de rede ou 500 oferece "Tentar novamente" e um segundo clique pode duplicar a notificação por cliente (a auditoria é gravada fora da transação, lacuna conhecida). Correção futura: auditoria na mesma transação ou chave de idempotência.
- `canal` em `POST /notificacoes` é texto livre (até 30 caracteres): aceitar só `NotificacaoModulos.CanalApp`.
- O SQL do JOIN de destinatários (`GetDestinatariosDaObraAsync`) e o rollback do lote (`CreateManyAsync`) nunca rodam contra Postgres real: teste de integração.
- Dois alertas altos do `npm audit` em `react-router`/`react-router-dom` (SSR; o app é SPA): subir a versão em PR de manutenção.
- Decisão do usuário: reenvio ilimitado pelo Admin/Master e histórico visível dos envios na tela. Cliente desvinculado ainda vê as notificações antigas da obra em `/minhas`.

### Backlog — Notificar cliente (14/12, backend)
- E-mail/WhatsApp: pendentes da decisão do provedor; nada é enviado fora do app.
- Histórico de envios (quem avisou, quando, quais módulos): hoje só na auditoria (`notificacao_enviada`, Master); sem endpoint para o Admin.
- "Marcar todas como lidas" (cliente) e paginação de `GET /notificacoes/minhas`.
- Sem proteção contra reenvio repetido (clicar duas vezes cria duas notificações por cliente): a tela deve desabilitar o botão durante o envio.
- Destinatário do `POST /notificacoes` é conferido antes do INSERT (não na mesma instrução SQL); janela mínima se o cliente for desativado/desvinculado entre as duas.

### Backlog — Notificar cliente (14/12, builder da tela)
- Histórico de envios para o Admin (quem avisou, quando, quais módulos): precisa de endpoint; hoje só na auditoria (Master).
- E-mail/WhatsApp (provedor não decidido) e agendamento do aviso: fora desta tela; o texto da tela diz só "aparece no sino do cliente".
- Reconciliar `components/ui/checkbox.tsx` com `npx shadcn@latest add checkbox` quando o registro estiver acessível.
- O SQL real de destinatários (`JOIN user_obra/users`, role `client`, `is_active`) não é coberto por teste automático (os testes HTTP usam repositório falso que reproduz a regra).
- Auditoria gravada depois do INSERT, fora da transação (lacuna geral).
- `marcar-lida` devolve 403 para notificação de outro usuário e 404 para inexistente (distingue existência; contrato antigo mantido).

### Backlog — Contraste do `--input` (14/12, design-reviewer; RESOLVIDO em 20/12 na `feat/contraste-tokens`)
> **Nota para todos os backlogs de tela:** onde está escrito "seguem como DECISÃO DO USUÁRIO" (contraste de `--input`, `--primary`/`--destructive`/`--danger`
> no escuro, anel de foco, `KpiCard`, Skeleton, paginação), vale a resolução global abaixo; o texto antigo foi mantido só como histórico.
>
> **Resolução (20/12), razões WCAG antes → depois** (script Node + guarda `src/test/contraste.test.ts`, 54 casos nos dois temas):
>
> | Token / par | Tema | Antes | Depois |
> |---|---|---|---|
> | `--input` / card | claro | 1,41 (`rgb(0 0 0 / .15)`) | 3,35 (`rgb(0 0 0 / .45)`) |
> | `--input` / background | claro | 1,41 | 3,27 |
> | `--input` / card, background | escuro | 1,55 / 1,50 (`rgb(255 255 255 / .14)`) | 3,21 / 3,22 (`/ .35`) |
> | `--primary` (e `--info`, `--ring`, `--sidebar-primary`, `--sidebar-ring`) | escuro | `#378add` | `#4a96e3` (texto sobre card 4,64 → 5,38; sobre muted 4,00 → 4,63) |
> | `--primary-foreground`, `--sidebar-primary-foreground` / primary | escuro | `#ffffff`: 3,59 | `#141412`: 5,94 |
> | `--primary-foreground` / `--primary-hover` | escuro | 2,11 | 8,76 |
> | `--destructive` e `--danger` / card | escuro | `#e24b4a`: 4,25 | `#ec6c6b`: 5,51 |
> | `--danger` / muted (KpiCard) | escuro | 3,66 | 4,74 |
> | `--destructive-foreground` (novo; botão/badge destrutivo, antes `text-white`) | claro / escuro | branco: escuro 3,93 (e 3,03 com o vermelho novo) | `#ffffff` 7,07 / `#141412` 6,08 |
> | `--success` / muted (KpiCard) | escuro | `#639922`: 4,18 | `#6aa126`: 4,61 |
> | valor do `KpiCard` info / muted | escuro | 4,00 | 4,63 |
> | anel de foco `ring/70` (era `/50`: 2,29 claro e 2,12 escuro) | claro / escuro | 2,29 / 2,12 | ≥ 3,1 / ≥ 3 (cheio: 6,52 / 5,38) |
> | `--skeleton` (novo; antes `bg-accent`) / card | claro / escuro | 1,09 / 1,16 | 1,36 / 1,47 |
> | `muted-foreground` / card, background, muted | ambos | já ≥ 5,5 (claro) e ≥ 6,0 (escuro) | inalterado |
>
> Decisões: botão primário no escuro ficou com **texto escuro** (em vez de escurecer o azul, que quebraria link/ícone/KPI); `ring-ring/50` virou
> `/70` em `button`, `badge`, `checkbox` e `SidebarLink` (anel da sidebar e do botão primário); checkbox voltou a `border-input`.
> Não tratados (ver relatório da branch): `ring-ring/50` nos demais campos e cartões (também têm `focus-visible:border-ring` cheio), `--subtle-foreground`
> (só texto grande/decorativo, por regra), cores de gráfico e `*-soft`. O "texto da paginação a 4,25:1" não se reproduziu: `muted-foreground` já passa nos dois temas.

- O token global `--input` (`rgb(0 0 0 / 0.15)` no claro, `rgb(255 255 255 / 0.14)` no escuro) dá borda a **1,41:1 no claro e 1,55:1 no escuro**
  contra o `bg-card`, abaixo dos 3:1 do WCAG 1.4.11. Afeta o sistema inteiro: inputs, selects, textareas e botões outline. Não foi alterado
  (mexeria na aparência de todas as telas); decidir se escurece o `--input` (ou se o protótipo manda ficar assim).
- **Escolha feita só no checkbox** (`components/ui/checkbox.tsx`): borda desmarcada `border-muted-foreground/70`, em vez de `border-input`.
  Contraste calculado sobre o `bg-card`: claro 3,27:1 (`#5f5e5a` a 70% sobre `#ffffff`), escuro 4,13:1 (`#a8a8a2` a 70% sobre `#1e1e1c`).
  Com `/60` o claro daria 2,68:1 (reprovado). Estado marcado (`bg-primary` + check), foco, raio e tamanho inalterados.
  Único uso do checkbox hoje: `notificar-cliente/components/ModulosCheckboxes.tsx`.

### Backlog do contraste dos tokens (20/12, tester GREEN com suíte 2842 e e2e 150/150; design-reviewer GREEN)
- (a) Halo de foco ainda em `ring-ring/50` em `input`, `textarea`, `native-select`, `switch`, `dialog`, `UploadDropzone`, `LoginPage`, `ObraCard`, `NotificacaoItem`; na prática o design-reviewer não viu diferença perceptível ao lado do botão (`/70`); padronizar depois.
- (b) Observações de estilo (não falhas): borda neutra do claro mais perto do contorno vermelho de erro; botões outline mais "contornados" que o protótipo (0,5px); `--skeleton` claro pesado em cards grandes (suavizar se o dono achar); foco por Tab no botão primário em repouso pouco evidente (já era assim).
- (c) `border-input` sobre `bg-muted` (`MarkdownBarra.tsx`) não é coberto pelo guard `contraste.test.ts`; margens pequenas no escuro (`--success`/`--primary` sobre muted 4,61/4,63): qualquer ajuste de cor passa pelo guard.
- (d) Mocks de `notificar-cliente` e `dashboard` não cobrem `GET /notificacoes/minhas` (o sino do topo devolve 501 na captura); `capture-screen.mjs` não força foco, clique nem hover.

### Backlog — Projetos admin (21/10, security-reviewer, todos baixos)
- Auditoria gravada fora da transação da escrita (Projetos, Financeiro, Fotos, Contratos): lacuna geral; mover para a mesma `IDbTransaction`.
- `TryAddAsync`: commit ambíguo se a conexão cair no `Commit` (R2 apagado com linha gravada); `Rollback` agora protegido por try/catch.
- Nome do documento rejeita também caracteres Unicode de formatação (U+202E etc.); o front ainda não recusa C1 (0x80–0x9F), só o servidor.
- `FOR NO KEY UPDATE` do limite de 200 sem teste em Postgres real (dois uploads concorrentes na 200ª vaga).
- Sem substituir arquivo, sem lixeira, sem versionamento, sem paginação (máx. 200).

### Backlog — Relatório ao cliente admin (21/10, security-reviewer e design-reviewer, todos baixos)
- 404 antes de 403 nas rotas por id revela a existência de um relatório de outra obra (GUIDs aleatórios; padrão dos outros módulos).
- `UpdateAsync` calcula `campos` da auditoria com leitura anterior ao UPDATE: duas edições concorrentes podem registrar campos errados.
- `ConteudoSemCaracteresInvalidos` não recusa U+200E/U+200F/U+061C nem largura zero (U+200B–U+200D, U+FEFF); espelhar no front (`relatorioForm.ts`) e nos testes.
- `RelatorioMensalHistoricoResponse` devolve `userId` que a tela não usa; remover do DTO e do tipo.
- Sem versões do texto, sem despublicar, sem notificar cliente; conteúdo é Markdown simples (relatórios antigos em texto puro continuam legíveis).
- Design: badge "Rascunho" quase sem contorno sobre o fundo cinza no topo do detalhe; botões outline vermelhos perdem a cor no hover (`hover:text-danger`), padrão comum a outras telas.
- `components/ui/textarea.tsx` escrito à mão (shadcn sem rede): reinstalar pelo CLI.

### Backlog — Editor Markdown do relatório (23/11, security-reviewer, tester e design-reviewer, todos baixos)
- Ctrl+Z do navegador não desfaz a formatação feita pela barra/atalho (o `value` do textarea é trocado por código; `setRangeText` ou `execCommand('insertText')` resolveriam). O botão alterna o formato de volta.
- "Publicar" com texto editado e não salvo publica a versão salva e descarta a edição sem aviso (já existia; o editor torna mais provável).
- Selecionar um pedaço da marcação e formatar gera marcadores extras (`a ****b**** c`); caso raro, não corrompe o envio.
- Texto só com `****` ou `---` passa na validação e renderiza vazio; a prévia não avisa "nada para mostrar".
- Enter com erro de validação e a aba Pré-visualizar aberta tenta focar o textarea oculto.
- Markdown legítimo com mais de 6 níveis de marcador de bloco na mesma linha (ou mais de 2000 linhas de item/citação) cai em texto cru com os marcadores à mostra (decisão consciente contra estouro de pilha).
- Entidades bidi/largura zero são removidas só na exibição (front); o backend continua recusando apenas o caractere literal.
- Resumo da lista do admin cola título e parágrafo ("Trabalhos executados no mês O mês foi…"): juntar com " · " ou pular o título (`RelatorioLinha.tsx`).
- Alvos da barra com 28px (`size-7`), aceitável em desktop; `size-8` se reclamarem. Anel de foco da aba "Pré-visualizar" grosso depois do clique (conferir com mouse real).
- Rodar o e2e fora do container (Mac) e os testes de página com latência real continua sendo a checagem final do usuário.
