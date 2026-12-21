---
data: 2026-12-21
tela: Campo "Cliente" no cadastro da obra (Admin e Master; visível ao Client da própria obra)
branch: feat/cliente-na-obra
resultado: entregue
pr: -
duracao_min: -
rodadas_correcao: 0
falhas_tester: 1
falhas_design: 0
achados_seguranca: 1
contestacoes: 0
motivo_parada: -
suite: verde
e2e: passou
---

# Relatório da manhã — Cliente na obra (2026-12-21)

Ciclo feito de dia, na sessão principal: gap-filler (backend e script 013), builder (front), tester, security-reviewer e design-reviewer.

## Em uma linha
PR pronto para revisar, com **script SQL novo (013)** e **backend nunca compilado**: aplique o script e rode `dotnet build` e `dotnet test` antes de mesclar. O engenheiro agora informa o nome do cliente ao criar ou editar a obra.

## Precisa de você
- **Aplicar o script no Mac:** `psql -d khazobras_db -f database/schema/013_obra_cliente_nome.sql` (além de 009 a 012, se ainda não aplicou). Sem ele, as telas de obra dão erro de banco.
- **Rodar no Mac** `dotnet build backend/KhazObras.slnx` e `dotnet test backend/tests/KhazObras.Security.Tests`. O ambiente não tem `dotnet`. Pontos a olhar se falhar: parâmetros opcionais novos dos records de obra (`ClienteNome = null`), `linhas.Add([...])` na capa do PDF (C# 12), literais JSON com `\u0000` e `\u202E` nos testes, e o teste de auditoria do PUT (o `FakeObraRepository` agora devolve um objeto novo, como o `UPDATE ... RETURNING`; se esse teste já passava, a troca é inofensiva).
- **Decisão de produto que tomei:** o campo é **texto livre e só informativo**. Ele não dá acesso a ninguém: o vínculo cliente↔obra continua exclusivo do Master em Gestão de usuários. A alternativa (escolher um usuário cliente numa lista) exigiria que o Admin listasse usuários, hoje restrito ao Master. Obras existentes ficam sem cliente até serem editadas.
- **Teste manual sugerido:** como Admin, criar uma obra com cliente, ver "Cliente: …" no card e no cabeçalho do dashboard, editar e limpar, gerar o PDF e ver a linha "Cliente" na capa; como Client, conferir que só vê o nome da própria obra e que continua sem botões "Nova obra" e "Editar".
- **Ainda sem resposta (anteriores):** badge "Pendente" cinza ou âmbar; fórmulas de SPI/CPI/margem e Curva S com o engenheiro; `is_active` a cada requisição; limite de reenvio em Notificar cliente; cortes de Administração e Fornecedores; auditar login sem gravar e-mail; ocorrências e observações do RDO no PDF.

## O que foi entregue
- **Backend:** coluna `obras.cliente_nome VARCHAR(150) NULL` (script 013, idempotente, com `CHECK` contra texto só de espaços). `POST /obras` e `PUT /obras/{id}` aceitam `clienteNome` (aparar, vazio vira null, até 150, sem controle nem bidi; no PUT é substituição completa). A resposta de obra, os dashboards do cliente e do admin e a capa do PDF consolidado trazem o campo. Auditoria só com o nome do campo, nunca o valor. Sem endpoint novo e sem mudança de permissão.
- **Front:** campo opcional "Cliente (nome do contratante)" no diálogo Nova obra/Editar, com a dica de que é só informativo; linha "Cliente: …" no card do hub (Admin, Master e Client) e na descrição do cabeçalho dos dashboards; `PageSection` ganhou `break-words`.
- Testes: suíte unitária **2966 verdes**; e2e **158** (um arquivo corrigido pelo tester); testes do backend escritos e **não rodados aqui**.
- Capturas só em `/tmp`.

## Como foi o loop
| Rodada | Quem achou | Falha (tipo) | Como foi corrigida |
|---|---|---|---|
| 0 | tester | `feature-bug`: 4 e2e de `obras-admin` falharam porque `getByLabel('Nome')` passou a casar também com "Cliente (nome do contratante)" | seletor `exact: true` nas 8 ocorrências, sem afrouxar asserção (o próprio tester corrigiu e rodou o arquivo: 5/5) |
| 0 | security-reviewer | GREEN; 1 baixo: caracteres de largura zero e U+2028/2029 passam na validação | backlog do plano |
| 0 | design-reviewer | nenhuma (GREEN); 5 observações de estilo | backlog |

## Decisões que os agentes tomaram sozinhos
- O `CHECK` do script usa `btrim` para impedir texto só de espaços (os scripts anteriores não têm `CHECK` assim; custo baixo).
- Sem rótulo do campo no Histórico: a auditoria grava uma lista de nomes de campo e hoje "nome" e "endereco" já aparecem crus, então não há tabela de tradução para estender.
- Nos dashboards o nome vai como prefixo da descrição ("Cliente: X · descrição"), por não haver lugar natural novo.
- Card sem espaço reservado quando não há cliente (a altura varia 20 px entre cards com e sem cliente).

## Sinais para o harness
- Seletor de teste por rótulo (`getByLabel('Nome')`) quebra ao acrescentar um campo cujo rótulo contém a mesma palavra: preferir `exact: true` desde o começo e rodar o e2e do módulo ao mexer em formulário.
- Um fake de repositório que devolve o mesmo objeto lido esconde bugs de comparação "antes e depois" (auditoria de campos alterados); o fake deve espelhar `UPDATE ... RETURNING`.
- O builder não rodou o e2e (sem Chromium no ambiente dele); o tester o pegou: manter o e2e do módulo na rodada do tester.
