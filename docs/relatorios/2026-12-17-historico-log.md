---
data: 2026-12-17
tela: Histórico/Log (somente Master)
branch: feat/historico-log
resultado: entregue
pr: -
duracao_min: -
rodadas_correcao: 2
falhas_tester: 0
falhas_design: 3
achados_seguranca: 5
contestacoes: 0
motivo_parada: -
suite: verde
e2e: passou
---

# Relatório da manhã — Histórico/Log (2026-12-17)

Ciclo feito de dia, na sessão principal (não foi noturno). A primeira tentativa (16/12) foi perdida: a branch só existia no ambiente da nuvem, que foi substituído antes do push, e a unidade foi refeita do zero em 17/12. Daqui em diante cada etapa termina em commit e push.

## Em uma linha
PR pronto para revisar, **sem script SQL novo, mas com o backend nunca compilado**: rode `dotnet build` e `dotnet test` no Mac antes de mesclar.

## Precisa de você
- **Rodar no Mac** `dotnet build backend/KhazObras.slnx` e `dotnet test backend/tests/KhazObras.Security.Tests`. O ambiente do ciclo não tem `dotnet`; o security-reviewer leu o backend como compilador, sem achar erro provável. Incertezas que só o compilador e o Postgres real resolvem: `public const` em interface (`ILogAuditoriaRepository`), mapeamento de `DateTime` UTC no Dapper/Npgsql, casts `::uuid`/`::timestamptz`/`::text` com parâmetro nulo, `ExecuteScalarAsync<int>` sobre `COUNT`, `ILIKE ... ESCAPE '\'`. Vale um teste manual: abrir `/admin/historico` como Master, filtrar por ação, período e busca (`%`, `_`), paginar, abrir os detalhes e conferir que nenhum valor sensível aparece.
- **Mudança de contrato (sem consumidor):** `GET /auditoria/{entidade}/{entidadeId}` foi mantida, mas `detalhes` agora passa pela máscara. Há duas rotas novas: `GET /auditoria` (listagem paginada) e `GET /auditoria/opcoes`. O trecho antigo do `API.md` descrevia um contrato que nunca existiu e foi reescrito.
- **Auditoria nova gravada (decisão minha, baixo risco):** `obra_criada`, `etapa_criada`, `etapa_atualizada`, `lancamento_criado`, `relatorio_fotografico_criado`, só com ids. `ObraService` e `EtapaService` passaram a depender de `LogAuditoriaService`. Ficaram de fora: login, uploads de anexo e foto, `marcar-lida`.
- **Escolhas do produto a confirmar:** só o Master lê a auditoria (SPEC §3); o dia do filtro é o dia UTC (a tela avisa); não há filtro por autor na tela (`userId` existe na API); valores monetários de contrato e pagamento continuam gravados nos detalhes (só o Master lê).
- **Segurança de login (lacuna conhecida):** o login não é auditado e não há limite de tentativas, então uma força bruta não deixa rastro. Sugestão: auditar `login_falhou`/`login_ok` sem gravar o e-mail digitado.
- **Antes de publicar:** `npm ci` aponta 4 vulnerabilidades (3 altas, 1 crítica) e a suíte mostra um aviso de MSW sobre `.../dashboard` sem handler (não vem deste módulo). Rodar `npm audit`.
- **Decisão: contraste de tokens globais (PR separado?).** Continuam como estavam (`--input`, botão primário no escuro, `--destructive`/`--danger` no escuro, anel de foco da sidebar e do botão primário, valor do `KpiCard` no escuro). O foco dos botões outline e do X do diálogo também é quase invisível (componentes compartilhados). Recomendo um PR só disso antes de publicar no Render.
- **Ainda sem resposta (anteriores):** checar `is_active` a cada requisição; `--reativar` no `ResetMasterPassword`; limite de reenvio e histórico em Notificar cliente; confirmar o corte das categorias da Administração e o de pedidos/NFs em Fornecedores. Scripts 009 e 010 precisam estar aplicados no Mac.

## O que foi entregue
- **Backend** (sem script novo; tabela do 006), todas `MasterOnly` (Admin e Cliente 403 antes de validar a query e sem consultar o repositório, sem token 401): `GET /auditoria?pageIndex=&pageSize=&acao=&entidade=&userId=&de=&ate=&busca=` (paginado, `pageSize` 1–100, ordem `created_at DESC, id DESC`, filtros todos no SQL, busca literal com `ILIKE ... ESCAPE`, datas UTC inclusivas, 400 `{ errors: { campo: [...] } }`), `GET /auditoria/opcoes` (ações e entidades distintas) e a rota por entidade. O `LEFT JOIN` em `users` traz só nome e e-mail. A máscara `AuditoriaDetalhesMascara` troca por `"***"` o valor de chaves sensíveis, em qualquer nível, nas três leituras (lista, rota por entidade e histórico do relatório mensal); JSON ilegível vira `null`. Nenhum `RegistrarAsync` grava senha, hash, token, e-mail, telefone ou CPF/CNPJ.
- **Tela** `/admin/historico` (só Master; "Histórico" no fim do bloco da empresa, depois de Administração): tabela paginada de 20 em 20 com linhas de altura fixa (57 px), data no fuso do navegador, autor (nome e e-mail, "Sistema", "Usuário removido"), ação e entidade em português (52 ações e 17 entidades; código cru para as desconhecidas), diálogo "Ver detalhes" somente leitura (pares chave/valor, aninhados recuados, "Oculto", "Conteúdo omitido" a partir do nível 7, chaves e valores longos quebrando dentro da coluna), busca com debounce de 300 ms, selects de ação e entidade (vindos de `/auditoria/opcoes`), período com validação (`Até` antes de `De` não chama a API), dica de UTC e estados de carregando, vazio, vazio por filtro, erro, 403, 400 e opções com falha.
- Capturas em `docs/relatorios/capturas/historico/` (claro e escuro, 1440 e 1280, estados e diálogos); não versionadas.
- Testes: suíte unitária 2247 verdes (135 arquivos); e2e 3 de 3; testes HTTP do backend escritos e **não rodados aqui**.

## Como foi o loop
| Rodada | Quem achou | Falha (tipo) | Como foi corrigida |
|---|---|---|---|
| 0 | tester | nenhuma (GREEN) | - |
| 0 | design-reviewer | 2 design: linhas com 57 px e 49 px; coluna de rótulos fixa de 9rem desalinhando os níveis do diálogo | `h-[57px]`; coluna `max(4rem, calc(9rem - nível × 17px))` |
| 0 | security-reviewer | 5 low (ver backlog) | no backlog do PLAN-09 |
| 1 | tester (reteste) | nenhuma (GREEN); 4 testes de layout acrescentados | - |
| 1 | design-reviewer | 1 design nova: rótulo longo sem espaço vazava por cima do valor e da borda do diálogo | `min-w-0 break-words` nos três `<dt>`; mock enriquecido |
| 2 | tester (reteste) | nenhuma (GREEN); 5 testes acrescentados (classes dos `<dt>`, mock) | - |
| 2 | design-reviewer | nenhuma (GREEN) | - |

## Decisões que os agentes tomaram sozinhos
- Sem referência visual do Histórico: a tela segue Gestão de usuários e Pipeline.
- `detalhes` na listagem como objeto JSON; na rota por entidade segue como texto (contrato anterior).
- `de`/`ate` aceitam só anos 2000–2100; caractere de controle em `acao`, `entidade` e `busca` dá 400 (um NUL derrubaria o Postgres com 500).
- Rótulos de chaves de `detalhes`, status, perfil e tipo de movimentação em português; `valor` e `valorContratado` em R$.
- O teste de menu de Gestão de usuários teve a expectativa atualizada (spec mudou).

## Sinais para o harness
- **Branch não enviada = trabalho perdido.** Um ciclo inteiro (backend, tela, testes) se perdeu porque o ambiente foi trocado antes do push. Todo agente que commita agora termina com `git push`, e o orquestrador confere `git ls-remote` ao fim de cada etapa. Vale registrar no `delivery-cycle` do Trellis.
- O ambiente novo vinha com o git configurado como "Claude" e sem `node_modules`: o orquestrador deve conferir `git config user.name/email`, rodar `scripts/instalar-hooks.sh` e `npm ci` ao retomar.
- Dois agentes no mesmo diretório não podem rodar juntos se um escreve: o tester (suíte de ~500 s) e o builder (edita código) foram serializados de propósito.
- O design-reviewer não consegue guardar o script de estados no repo e refaz as capturas auxiliares a cada rodada; vale um script de captura de estados por tela. O mock oficial deve cobrir os casos extremos (profundo, chaves longas) para a revisão não precisar injetar dados.
- Limite de uso de 5 horas derrubou duas revisões no meio; os agentes falhos não têm o que retomar além do que foi commitado.
