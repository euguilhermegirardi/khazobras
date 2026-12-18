---
data: 2026-12-18
tela: Dashboard admin da obra + Comparativo entre obras (Admin e Master)
branch: feat/dashboard-admin
resultado: entregue
pr: -
duracao_min: -
rodadas_correcao: 3
falhas_tester: 2
falhas_design: 2
achados_seguranca: 1
contestacoes: 0
motivo_parada: -
suite: verde
e2e: passou
---

# Relatório da manhã — Dashboard admin + Comparativo (2026-12-18)

Ciclo feito de dia, na sessão principal. O backend ficou só no clone local por causa do limite de uso de 5 horas (17/12); foi enviado ao retomar, antes de qualquer outra coisa.

## Em uma linha
PR pronto para revisar, **sem script SQL, mas com o backend nunca compilado**: rode `dotnet build` e `dotnet test` no Mac antes de mesclar. **Os indicadores (SPI, CPI, margem) usam fórmulas provisórias** até o engenheiro confirmar.

## Precisa de você
- **Rodar no Mac** `dotnet build backend/KhazObras.slnx` e `dotnet test backend/tests/KhazObras.Security.Tests`. O ambiente não tem `dotnet`; a revisão de segurança foi estática. Incertezas que só o compilador e o Postgres real resolvem: o SQL de `DashboardAdminRepository` (`FILTER`, `ILIKE ... ESCAPE`, `obra_id = ANY(@ObraIds)`, casts). Teste manual sugerido: abrir `/admin/obras/<obra>` e `/admin/comparativo` como Admin e como Master, filtrar por status e busca (`%`, `_`) e conferir os números contra os lançamentos e medições da obra.
- **Perguntar ao engenheiro (fórmulas provisórias):** avanço real = soma(peso × % concluído) / soma(pesos); avanço planejado = linear entre início e fim previstos de cada etapa, ponderado pelo peso (etapas sem datas ficam de fora, com aviso); SPI = real / planejado; valor agregado = avanço real × valor contratado; CPI = valor agregado / custo real; margem = valor medido (aprovado + NF emitida) − custo real, em % sobre o medido; valor a medir = contratado − medido. Os cortes de cor (SPI e CPI: 1 ou mais verde, 0,9 a menos de 1 âmbar, abaixo vermelho) também são meus. A tela mostra o aviso "fórmulas provisórias" enquanto o backend mandar `formulasProvisorias: true`; trocar as fórmulas é mexer só em `IndicadoresObraCalculo`.
- **Decisão de produto:** o Comparativo virou tela própria (`/admin/comparativo`, primeiro item do bloco da empresa) em vez de um card dentro do dashboard como na captura de referência. Se preferir o card, é mudança só de tela.
- **Segurança (1 baixo):** o comparativo lista todas as obras confiando só na política Admin/Master (hoje correto, pois Admin vê tudo). Só vira problema se o acesso de Admin passar a ser por obra (SaaS). Está no backlog.
- **Revisão de segurança anterior às correções finais:** o security-reviewer olhou o HEAD `3cf1798`. As três correções seguintes (cor da margem, largura das colunas e ajustes de e2e) mexem só em CSS/testes do front, sem tocar em acesso, DTO ou backend; não repeti a revisão de segurança.
- **Antes de publicar:** `npm audit` (o `npm ci` aponta 4 vulnerabilidades, 3 altas e 1 crítica); scripts 009 e 010 aplicados no Mac.
- **Ainda sem resposta (anteriores):** PR só dos tokens globais de contraste e do foco do botão outline (recomendado antes do Render); `is_active` a cada requisição; `--reativar` no `ResetMasterPassword`; limite de reenvio em Notificar cliente; cortes de Administração e Fornecedores; auditar login sem gravar e-mail; escolhas de Estoque, Pipeline e Histórico.

## O que foi entregue
- **Backend** (sem script SQL), ambas `AdminOrMaster` (Client 403, sem token 401), DTOs separados do dashboard do cliente:
  - `GET /obras/{obraId}/dashboard-admin`: obra 404 → `EnsureAccessAsync` → 5 consultas agregadas presas a `obra_id`. Devolve valores (contratado, medido, a medir, custo real, valor agregado, margem em R$ e %), indicadores (avanço real e planejado, SPI, CPI, etapas sem datas), prazo, custo por categoria, série mensal (com meses vazios preenchidos) e etapas.
  - `GET /dashboard/comparativo?status=&busca=`: filtros no SQL, busca literal com `ILIKE ... ESCAPE`, sem N+1, teto de 200 obras com `truncado`, 400 para `status` ou `busca` inválidos.
  - Fórmulas isoladas em `IndicadoresObraCalculo`; `DashboardClienteService` passou a reaproveitar o cálculo do avanço físico, sem mudar o resultado nem o DTO do cliente.
- **Tela** `modules/dashboard-admin`:
  - Dashboard da obra em `/admin/obras/:obraId` (substitui o placeholder): KPIs, avisos de fórmulas provisórias e de etapas sem datas, prazo, custo por categoria, gráfico mensal e acumulado (Recharts, tokens `--chart-1` e `--chart-3`) e tabela de etapas com badge "Atrasada".
  - Comparativo em `/admin/comparativo`: tabela por obra (status, contratado, medido, custo real, margem, SPI, CPI, avanço real e planejado, link ao dashboard), busca com atraso de 300 ms, filtro de status, aviso de lista truncada e "Limpar filtros". Margem, SPI e CPI coloridos por token (negativa em vermelho).
  - Client cai em `/sem-permissao` sem nenhuma chamada à API. Custo real, margem, SPI, CPI e valor agregado existem só neste módulo e em `interfaces/dashboardAdmin.ts`.
- Capturas em `docs/relatorios/capturas/dashboard-admin/` e `comparativo/` (claro, escuro e 1280); não versionadas.
- Testes: suíte unitária **2327 verdes** (140 arquivos); e2e **126 de 126**; testes HTTP do backend (`DashboardAdminTests`, `IndicadoresObraCalculoTests`) escritos e **não rodados aqui**.

## Como foi o loop
| Rodada | Quem achou | Falha (tipo) | Como foi corrigida |
|---|---|---|---|
| 0 | tester | 2 feature-bug: a tela ignorava o `rotuloFormulas` do backend e mostrava texto fixo (dashboard e comparativo) | `AvisosIndicadores` recebe `rotuloFormulas`; a constante vira reserva |
| 0 | design-reviewer | 1 design: margem negativa (-11,0%) sem cor na tabela do comparativo | `margemTone` aplicado à célula; teste novo |
| 0 | security-reviewer | 1 baixo (ver backlog) | no backlog do PLAN-09 |
| 1 | tester (reteste) | nenhuma (GREEN); acrescentou os handlers do dashboard admin e a ordem do menu nos e2e de estoque, prestadores e fornecedores | - |
| 2 | design-reviewer | 1 design nova, vista só em 1280 px: coluna "Obra" com ~100 px, dois nomes idênticos | `<colgroup>`: Margem `w-[4.5rem]`, Avanço `w-28` (~124 px) |
| 2 | tester (reteste) | nenhuma (GREEN) | - |
| 3 | design-reviewer | nenhuma (GREEN) | - |
| 3 | tester (reteste) | nenhuma (GREEN) | - |

## Decisões que os agentes tomaram sozinhos
- Comparativo como tela própria, primeiro item de `ADMIN_NAV.empresa` (SPEC põe o Dashboard antes do item 15).
- Cores de SPI/CPI e margem por tokens; valor a medir negativo vira "Medido acima do contratado" em vermelho; o tom da margem no comparativo usa o sinal do percentual (a lista não traz `margemReais`).
- Gráfico com abas Mensal (barras) e Acumulado (linhas); aviso de etapas sem datas usa o texto de `avisos` do backend quando vier.
- Dois testes antigos que esperavam o placeholder de `/admin/obras/:obraId` foram trocados por cobertura do dashboard admin (o placeholder foi removido de propósito); testes de menu de Pipeline e Gestão de usuários ajustados à nova ordem da sidebar.
- Larguras das colunas Status e Dashboard/Abrir mantidas: reduzi-las cortava o badge e o cabeçalho.

## Sinais para o harness
- **Push ao fim de cada etapa funcionou:** desta vez o backend foi enviado antes de qualquer outra coisa ao retomar, e todo agente terminou com `git ls-remote` confirmando o hash.
- **Um commit que muda tela arrasta e2e de outras telas.** Trocar o placeholder da página inicial da obra no admin quebrou os e2e de estoque, prestadores e fornecedores (faltava handler). O tester só viu isso porque rodou o e2e completo, não só o da tela; vale o builder já rodar o e2e das telas vizinhas.
- **Revisar em 1280 px desde a primeira rodada** teria pego a coluna "Obra" mais cedo: a falha da rodada 2 existia desde o início, mas só apareceu quando o reviewer abriu a captura de 1280.
- Tester (suíte de ~500 s) e builder seguiram serializados; design-reviewer e security-reviewer (somente leitura) rodaram em paralelo com o tester.
- O limite de uso de 5 horas interrompeu o gap-filler no meio; o commit local existia, mas sem push: por isso a regra "push ao fim de cada etapa".
