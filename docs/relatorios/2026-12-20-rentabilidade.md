---
data: 2026-12-20
tela: Rentabilidade da obra (Admin e Master)
branch: feat/rentabilidade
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

# Relatório da manhã — Rentabilidade (2026-12-20)

Ciclo feito de dia, na sessão principal: gap-filler, builder, tester, security-reviewer e design-reviewer, todos GREEN na primeira passada (sem rodada de correção).

## Em uma linha
PR pronto para revisar, **sem script SQL**, mas com **backend nunca compilado** (rode `dotnet build` e `dotnet test` antes de mesclar) e com **fórmulas de margem, projeção e recebido ainda provisórias**.

## Precisa de você
- **Rodar no Mac** `dotnet build backend/KhazObras.slnx` e `dotnet test backend/tests/KhazObras.Security.Tests`. O ambiente não tem `dotnet`; a revisão de segurança foi estática. Teste manual sugerido: abrir `/admin/obras/<obra>/rentabilidade` como Admin e Master e conferir que a margem e o custo real batem com os do Dashboard admin da mesma obra; como Client, conferir que o item não aparece no menu e que digitar a URL leva a "Sem permissão".
- **Confirmar com o engenheiro** (fórmulas provisórias, exibidas na tela pelo `rotuloFormulas`): recebido = soma dos pagamentos dos contratos da obra (sem nenhum pagamento a tela mostra "n/d" com aviso, não R$ 0); faturado = só medições `invoice_issued`; margem = medido − custo real; projeção no término = custo real ÷ avanço real (instável com avanço < 10%, com aviso; sem cálculo com avanço 0); receita da série mensal pela competência da medição.
- **Antes de publicar:** `npm audit` (4 vulnerabilidades no `npm ci`); scripts 009, 010 e 011 aplicados no Mac.
- **Ainda sem resposta (anteriores):** badge "Pendente" cinza ou âmbar; Curva S real estimada ou com snapshots (script 012); peso da etapa visível ao cliente; PR só dos tokens globais de contraste (recomendado antes do Render); `is_active` a cada requisição; `--reativar` no `ResetMasterPassword`; limite de reenvio em Notificar cliente; cortes de Administração e Fornecedores; auditar login sem gravar e-mail.

## O que foi entregue
- **Backend** (sem script SQL): `GET /obras/{obraId}/rentabilidade`, `AdminOrMaster` (sem token 401, Client 403 sem corpo, obra inexistente 404), sem parâmetros de query.
  - Ordem: obra 404, `EnsureAccessAsync`, consultas presas a `obra_id` (faturado e recebido; o recebido chega à obra por JOIN em `contratos.obra_id`), cálculo puro em `RentabilidadeCalculo`.
  - Resposta: receita (contratado, medido, faturado, recebido|null, saldo a medir), custo real com as 3 categorias, margem (R$, %, de caixa), projeção, série mensal (até 120 meses, `truncado`), `avisos`, `rotuloFormulas`. DTO próprio, fora do grafo de tipos do dashboard do cliente (teste por reflexão).
  - Testes: `RentabilidadeCalculoTests`, `Http/RentabilidadeTests` (401, 403 sem vazar nome, 404, 200 Admin e Master, isolamento entre obras, consistência com o dashboard) e rota nas listas de `WriteEndpointsAuthorizationTests`. API.md, CURL-EXAMPLES e Postman atualizados.
- **Tela** em `modules/rentabilidade`: rota `/admin/obras/:obraId/rentabilidade`, item "Rentabilidade" no bloco da obra entre Contratos e Relatório fotográfico (14 itens).
  - 8 KPIs em duas linhas (Receita medida, Custo real, Margem, Saldo a medir; Contratado, Faturado, Recebido, Margem de caixa), com "n/d" para nulos e margem verde/vermelha.
  - Card "Receita vs. custo por mês" com abas Mensal, Acumulado e Tabela; "Custo por categoria"; "Projeção no término"; alertas com `rotuloFormulas` e `avisos`; estados carregando, erro (com código do suporte e "Tentar novamente"), 403/404 e vazio.
  - **O cliente nunca chama `/rentabilidade` nem vê custo/margem** (testes de unidade, e2e e varredura estática de `src/**`).
- Capturas em `docs/relatorios/capturas/rentabilidade/` (claro 1440 e 1280, escuro, abas Acumulado e Tabela); não versionadas.
- Testes: suíte unitária **2528 verdes**; e2e **140 de 140**; testes do backend escritos e **não rodados aqui**.

## Como foi o loop
| Rodada | Quem achou | Falha (tipo) | Como foi corrigida |
|---|---|---|---|
| 0 | tester | nenhuma de feature (GREEN); corrigiu 1 teste existente (`MedicaoAdminDetalhe`, regex de "custo/margem/rentabilidade" casava com o novo item do menu) e conferiu os ajustes de contagem 13→14 feitos pelo builder | busca restrita ao conteúdo principal |
| 0 | security-reviewer | 1 baixo (sem teste de bordas extremas do cálculo) | no backlog do PLAN-09 |
| 0 | design-reviewer | nenhuma (GREEN) | - |

A suíte completa rodou antes da correção do teste da Medição; depois dela só o arquivo corrigido (40/40) foi repetido. O e2e completo rodou depois.

## Decisões que os agentes tomaram sozinhos
- Rentabilidade é por obra, no menu da obra; o cruzamento entre obras já existe no Comparativo.
- Contratado vem de `obras.valor_contratado`; recebido = soma dos pagamentos dos contratos (nulo + aviso se não houver); faturado = só `invoice_issued`; receita da série pela competência; teto de 120 meses.
- Projeção nula com avanço 0 e com aviso abaixo de 10%; as 3 categorias de custo sempre presentes.
- Na tela: margem cinza quando zero ou nula; título fixo "Rentabilidade" (a resposta não traz o nome da obra); aba Tabela visível; reserva local de `rotuloFormulas` só se vier vazio.
- "Indicadores de qualidade" do protótipo (NCFs, acidentes, checklists) ficaram para a unidade de KPIs: não há modelo de dados.

## Sinais para o harness
- Pela terceira unidade seguida o menu novo quebrou testes vizinhos; dessa vez o builder já ajustou contagens e índices por instrução expressa, e o tester só achou o caso do regex sobre a página inteira. Vale ir para as regras do Trellis: checagens de "não exibe custo/margem" olham só o `main`, e e2e comparam a ordem relativa do menu, não a contagem.
- O script de captura não clica em abas nem gera estados vazio/erro/carregando (repetido do Curva S).
- Branch criada da `main` atualizada (`git pull --ff-only`): sem conflitos.
