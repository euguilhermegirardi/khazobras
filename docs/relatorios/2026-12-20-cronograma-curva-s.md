---
data: 2026-12-20
tela: Cronograma do admin com Curva S (Admin e Master)
branch: feat/cronograma-curva-s
resultado: entregue
pr: -
duracao_min: -
rodadas_correcao: 1
falhas_tester: 0
falhas_design: 1
achados_seguranca: 1
contestacoes: 0
motivo_parada: -
suite: verde
e2e: passou
---

# Relatório da manhã — Cronograma com Curva S (2026-12-20)

Ciclo feito de dia, na sessão principal. O limite semanal de uso derrubou o primeiro builder sem deixar nada salvo; a tela foi refeita do zero em um builder novo, com commit e push ao fim de cada etapa grande.

## Em uma linha
PR pronto para revisar, **sem script SQL**, mas com **backend nunca compilado** (rode `dotnet build` e `dotnet test` antes de mesclar) e com a **curva real sendo uma estimativa provisória**.

## Precisa de você
- **Rodar no Mac** `dotnet build backend/KhazObras.slnx` e `dotnet test backend/tests/KhazObras.Security.Tests`. O ambiente não tem `dotnet`; a revisão de segurança foi estática. Teste manual sugerido: abrir `/admin/obras/<obra>/cronograma` como Admin e Master e conferir que o "Planejado hoje" e o "Real hoje" batem com os do Dashboard da mesma obra; abrir `/cliente/obras/<obra>/cronograma` como Client e conferir que a Curva S não aparece.
- **Decisão de produto (a curva real é estimada):** não existe histórico do avanço, então o "real" do passado é calculado a partir das datas reais de início e fim de cada etapa e do % atual (rampa linear). Só o ponto de **hoje** é exato (bate com o dashboard). Para uma curva real de verdade seria preciso gravar um snapshot do % a cada `PUT /etapas/{id}` (script 012) e ela só valeria daqui para a frente. Vale gravar desde já, ou aceitar a estimativa na 1.0.0?
- **Perguntar ao engenheiro:** a Curva S pondera por peso da etapa (como está) ou por valor previsto? Precisa de granularidade semanal? As fórmulas seguem provisórias, como as do dashboard.
- **Decisão sobre o peso para o cliente:** `GET /obras/{id}/etapas`, que o cliente chama no Cronograma dele, devolve `percentualPeso`. Já era assim antes desta unidade; peso não é custo nem margem. Se o engenheiro considerar o peso um dado interno, tirar do DTO do cliente.
- **Numeração do próximo script:** a tabela de snapshots seria o 012, que é o mesmo número reservado ao índice de `log_auditoria` (backlog do Histórico/Log); um dos dois passa a 013.
- **Antes de publicar:** `npm audit` (4 vulnerabilidades no `npm ci`); scripts 009, 010 e 011 aplicados no Mac.
- **Ainda sem resposta (anteriores):** badge "Pendente" cinza ou âmbar; fórmulas de SPI/CPI/margem com o engenheiro; PR só dos tokens globais de contraste (recomendado antes do Render); `is_active` a cada requisição; `--reativar` no `ResetMasterPassword`; limite de reenvio em Notificar cliente; cortes de Administração e Fornecedores; auditar login sem gravar e-mail.

## O que foi entregue
- **Backend** (sem script SQL): `GET /obras/{obraId}/curva-s`, `AdminOrMaster` (sem token 401, Client 403 sem corpo, obra inexistente 404), sem parâmetros de query.
  - Ordem: obra 404, depois `EnsureAccessAsync`, depois leitura presa a `obra_id` (reuso de `GetByObraIdAsync`), depois cálculo puro em `CurvaSCalculo`.
  - Resposta só com percentuais e datas (sem custo, margem nem R$): `{ obraId, hoje, avancoPlanejado, avancoReal, desvioPontos, etapasSemDatas, avisos[], formulasProvisorias, rotuloFormulas, truncado, pontos[] }`. Pontos no dia 1 de cada mês mais um ponto em "hoje"; no máximo 120; `real` é `null` depois de hoje.
  - **Planejado**: igual ao avanço planejado do dashboard admin (linear por etapa, ponderado por peso). **Real**: estimado, e o valor de "hoje" é igual ao `avancoReal` do dashboard por construção (testado).
  - `IndicadoresObraCalculo` ganhou `MediaPonderada` e `Peso` públicos para reuso; o resultado dos dashboards não mudou (revisado).
  - Testes HTTP em `Http/CurvaSTests.cs` e 16 casos unitários em `CurvaSCalculoTests.cs`; rota na lista de rotas protegidas; API.md, CURL-EXAMPLES e Postman atualizados.
- **Tela** em `modules/cronograma`: rota `/admin/obras/:obraId/cronograma` e item "Cronograma" no bloco da obra do admin, entre "Próximas ações" e "Gantt editável" (13 itens). A página do cliente ganhou a prop `mostrarCurvaS`, que só a rota do admin passa.
  - Ordem: KPIs de etapas, card "Curva S" e linha do tempo (a mesma do cliente).
  - Card: avisos (`rotuloFormulas`, `avisos`, `etapasSemDatas`, `truncado`), KPIs (Planejado hoje, Real hoje (estimado) e Desvio em pontos percentuais, vermelho se negativo), abas Gráfico e Tabela, legenda igual ao desenhado. Gráfico Recharts com planejado em linha cheia (`--chart-1`), real tracejada (`--chart-3`) e linha vertical "Hoje".
  - Estados do card: carregando (skeleton), erro com código do suporte e "Tentar novamente" (sem derrubar a linha do tempo), vazio.
  - **O cliente nunca chama `/curva-s` nem vê o texto "Curva S"** (teste de unidade e de e2e).
- Capturas em `docs/relatorios/capturas/cronograma-admin/` (claro e escuro 1440, claro 1280); não versionadas.
- Testes: suíte unitária **2477 verdes** (150 arquivos); e2e **135 de 135**; testes do backend escritos e **não rodados aqui**.

## Como foi o loop
| Rodada | Quem achou | Falha (tipo) | Como foi corrigida |
|---|---|---|---|
| 0 | tester | nenhuma (GREEN); corrigiu 3 e2e (estoque, prestadores, proximas-acoes) que esperavam 12 itens no menu da obra e agora têm 13 | só a contagem nos testes |
| 0 | security-reviewer | 1 baixo (`CancellationToken` não repassado) | no backlog do PLAN-09 |
| 0 | design-reviewer | 1 design: último rótulo do eixo X cortado ("Mar/2" em vez de "Mar/27") por margem direita de 16 px | `ComposedChart` com `right: 28` |
| 1 | tester (reteste) | nenhuma (GREEN) | - |
| 1 | design-reviewer | nenhuma (GREEN) | - |

Segurança foi revisada no HEAD 2e0a6cc; a única correção posterior (margem do gráfico, 416b4bb) é de CSS do front e não repetiu a revisão.

## Decisões que os agentes tomaram sozinhos
- "Hoje" bate com o dashboard por construção: o fim da rampa de cada etapa é limitado a hoje; o real usa o denominador de todas as etapas; etapa com avanço e sem data de início vira degrau em hoje; etapa 100% sem fim real usa o fim previsto, nunca depois de hoje.
- `planejado` é `null` (no campo e nos pontos) quando nenhuma etapa tem as duas datas previstas, enquanto o dashboard devolve 0 nesse caso.
- O último ponto é o dia 1 igual ou posterior à maior data prevista (fim em 30/12 gera ponto em 01/01 com planejado 100); os valores de topo são sempre os de hoje, mesmo com hoje fora do intervalo.
- Obra sem etapas: 200 com `pontos: []`; a tela mostra só o vazio do cronograma e não monta o card.
- Eixo X em "Mar/26" (maiúscula), igual à linha do tempo logo abaixo.
- `desvioPontos` é calculado sobre os valores já arredondados; datas absurdas não geram 500 (`AddMonths` protegido).

## Sinais para o harness
- **Limite semanal de uso mata o agente sem deixar nada salvo se ele só commita no fim.** O builder foi relançado do zero, com "commit e push ao fim de cada etapa grande" no pedido. Vale ir para o `delivery-cycle` do Trellis: todo agente que escreve commita e envia por etapa, não só no final.
- **O builder deixa de fora e2e que dependem da contagem do menu.** Pela segunda unidade seguida o tester corrigiu e2e de estoque e prestadores por causa de "12 para 13 itens". Melhor que os testes de e2e comparem a ordem relativa dos itens, e não a contagem, para uma tela nova no menu não quebrar telas vizinhas.
- Dessa vez dei `git pull --ff-only` na `main` antes de abrir a branch: sem merge nem conflito.
- O script de captura continua só gerando o estado padrão: aba Tabela, estados vazio/erro/carregando e tooltip seguem sem revisão visual (backlog).
