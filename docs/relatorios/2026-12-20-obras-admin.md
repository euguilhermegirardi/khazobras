---
data: 2026-12-20
tela: Criar e editar obra no hub admin (Admin e Master)
branch: feat/obras-admin
resultado: entregue
pr: -
duracao_min: -
rodadas_correcao: 1
falhas_tester: 2
falhas_design: 0
achados_seguranca: 2
contestacoes: 1
motivo_parada: -
suite: verde
e2e: passou
---

# Relatório da manhã — Criar e editar obra (2026-12-20)

Ciclo feito de dia, na sessão principal: gap-filler, builder, tester e security-reviewer em paralelo, design-reviewer, uma rodada de correção e reteste.

## Em uma linha
PR pronto para revisar, **sem script SQL**, mas com **backend nunca compilado** (rode `dotnet build` e `dotnet test` antes de mesclar). Agora o engenheiro cria e edita obras pela tela, sem usar a API.

## Precisa de você
- **Rodar no Mac** `dotnet build backend/KhazObras.slnx` e `dotnet test backend/tests/KhazObras.Security.Tests`. O ambiente não tem `dotnet`; a revisão de segurança foi estática. Dois pontos para olhar se algo falhar: a inferência de tipos nos `Assert.Equal` do `ObrasAdminTests` (`string[]` contra `List<string?>`, `Guid` contra `Guid?`) e o `PrecisionScale(14, 2, true)` do FluentValidation. O teste `Put_sem_corpo_retorna_400` agora envia corpo JSON vazio; se ainda der 415, ajustar o helper.
- **Teste manual sugerido:** como Admin, abrir `/admin`, criar uma obra, editá-la (inclusive status e redução do valor contratado) e abrir o dashboard dela; como Client, conferir que o hub não mostra "Nova obra" nem "Editar".
- **Decisão de produto:** a obra **não tem campo de cliente**. O vínculo cliente↔obra continua em Gestão de usuários (só Master); o formulário avisa isso. Se o engenheiro quiser escolher o cliente no cadastro, é coluna nova e script SQL novo.
- **Decisão de produto:** reduzir o valor contratado abaixo do já medido **não é bloqueado** (o dashboard do cliente já aceita saldo negativo); a tela só avisa. Qualquer transição de status é aceita, inclusive reabrir obra concluída. Exclusão de obra não existe na 1.0.0 (cascata em tudo); para encerrar, usar "concluída" ou "pausada".
- **Antes de publicar:** scripts 009, 010 e 011 aplicados no Mac.
- **Ainda sem resposta (anteriores):** RDO e PDF consolidado na 1.0.0; contraste dos tokens abaixo de AA (PR dedicado); badge "Pendente" cinza ou âmbar; fórmulas de SPI/CPI/margem e Curva S com o engenheiro; `is_active` a cada requisição; limite de reenvio em Notificar cliente; cortes de Administração e Fornecedores; auditar login sem gravar e-mail.

## O que foi entregue
- **Backend** (sem script SQL): `PUT /obras/{id}` (`AdminOrMaster`; sem token 401, Client 403 sem corpo, obra inexistente 404). Ordem: obra 404, `EnsureAccessAsync`, corpo 400, `UPDATE ... RETURNING`, auditoria `obra_atualizada` (só nomes de campos, nunca valores). Corpo `{ nome, endereco?, valorContratado, dataInicio?, dataPrevisaoTermino?, status }`, com `status` em snake_case (`em_andamento|concluida|pausada`) e resposta em PascalCase.
  - **Achados preexistentes corrigidos (varredura do módulo):** `GET /obras` dava 500 com `pageIndex` negativo ou `pageSize` 0 ou enorme (agora 400, `pageSize` de 1 a 100); a lista do cliente fazia N+1 e ignorava a paginação (agora um JOIN com `user_obra` no SQL); `POST /obras` aceitava endereço e valor acima dos limites do banco e caractere de controle (500), e gravava a obra antes de falhar na auditoria com usuário do token inexistente (agora 401 antes de gravar); lista de Admin/Master com `ORDER BY` instável (agora `created_at DESC, id`).
  - Exemplos de obras em `API.md`, `CURL-EXAMPLES.md` e Postman estavam desatualizados e foram corrigidos.
- **Tela:** `ObraHubAdminPage` na rota `/admin` (embrulha a `ObraHubPage` compartilhada, que ganhou só props opcionais): botão "Nova obra" no cabeçalho e "Editar" em cada card, num diálogo com React Hook Form + Zod espelhando o backend (valor em `1.500.000,00` e variações, datas `yyyy-MM-dd`, status só na edição), aviso âmbar na redução do valor, erros 400 por campo, 403/404/500 dentro do diálogo (500 com código do suporte e "Tentar novamente"), sucesso como `Alert`, foco devolvido ao fechar. Invalida hub, seletor de obras, comparativo e as telas da obra editada.
  - **A visão do cliente continua somente leitura:** não vê os botões nem monta o diálogo (testes de unidade, e2e e varredura estática).
- `docs/ACEITACAO-1.0.0.md` item 5.1 agora manda criar a obra pela tela.
- Capturas em `docs/relatorios/capturas/obras-admin/` (hub, diálogos, estados, claro e escuro, 1440 e 1280); não versionadas.
- Testes: suíte unitária **2788 verdes**; e2e **150 de 150**; testes do backend escritos e **não rodados aqui**.

## Como foi o loop
| Rodada | Quem achou | Falha (tipo) | Como foi corrigida |
|---|---|---|---|
| 0 | tester | `feature-bug`: `historico/constants.test.ts` (varredura: `obra_atualizada` sem rótulo na tela Histórico) | rótulo "Obra atualizada" |
| 0 | tester | `feature-bug`: `RentabilidadeClienteSemCusto.test.tsx` (palavra "rentabilidade" em comentário de `modules/obras/hooks.ts`) | comentário reescrito |
| 0 | security-reviewer | 2 baixos: `updateObra` sem `encodeURIComponent`; lista de Admin/Master com ordem instável | corrigidos na rodada 1 |
| 0 | design-reviewer | nenhuma (GREEN), com comparação direta com o protótipo | - |
| 1 | builder (contestação) | com o rótulo, o teste "o dicionário não tem lixo" falhava porque a lista `ACOES_DO_BACKEND` não tinha `obra_atualizada` | decidi a favor do builder: o tester atualizou a lista (a ação existe em `ObraService.cs`), sem enfraquecer asserção |
| 1 | tester (reteste) | nenhuma (GREEN); suíte repetida inteira | - |

## Decisões que os agentes tomaram sozinhos
- Depois de criar, o hub volta à página 1 (a API ordena da mais nova para a mais antiga); depois de editar, fica na página atual.
- Botão "Editar" fora do `Link` do card, numa linha abaixo dele (botão dentro de link não é HTML válido e o clique navegaria); "Nova obra" visível mesmo se a lista falhar.
- Auditoria só com nomes de campos; usuário do token inexistente dá 401 antes de gravar.
- Valor aceito em `1.500.000,00`, `1500000,5`, `1500000.50` e `1500000`; rejeitado `abc`, negativo, zero, acima do limite e mais de 2 casas.

## Sinais para o harness
- **Varreduras estáticas pegam regressão de verdade:** duas dos testes antigos (rótulos de auditoria no Histórico e "rentabilidade" fora do módulo) acusaram problemas desta unidade. O builder deveria rodar os testes de `historico` e as varreduras da regra 7 quando mexer em auditoria ou em módulos compartilhados.
- **Disputa builder × tester com solução limpa:** quando um teste mantém uma lista própria dos fatos do backend e o comentário manda atualizá-la, atualizar a lista não é enfraquecer o teste. Vale registrar a regra no `delivery-cycle` do Trellis.
- O `capture-screen.mjs` continua sem aceitar `--tab`/`--variant`/diálogos; os estados foram capturados com script avulso de novo.
- Reteste na árvore corrigida e design em paralelo (design só lê) economizou uma rodada inteira.
