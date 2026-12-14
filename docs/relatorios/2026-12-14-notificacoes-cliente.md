---
data: 2026-12-14
tela: Notificações do cliente (sino no topbar)
branch: feat/notificacoes-cliente
resultado: entregue
pr: -
duracao_min: -
rodadas_correcao: 1
falhas_tester: 0
falhas_design: 2
achados_seguranca: 3
contestacoes: 0
motivo_parada: -
suite: verde
e2e: passou
---

# Relatório da manhã — Notificações do cliente (2026-12-14)

Ciclo feito de dia, na sessão principal (não foi noturno).

## Em uma linha
PR pronto para revisar. Sino com contador de não lidas no topbar do cliente; o achado médio preexistente em `POST /notificacoes` ficou registrado e vai para a unidade "Notificar cliente".

## Precisa de você
- **Rodar no Mac** `dotnet build backend/KhazObras.slnx` e `dotnet test backend/tests/KhazObras.Security.Tests`. Nada de backend mudou nesta branch, mas o ambiente do ciclo não tem `dotnet`: esses checks ficaram `not run`.
- **Achado médio preexistente (decidido no ciclo, revise):** `POST /notificacoes` (Admin/Master) não chama `ObraAccessService.EnsureAccessAsync` nem confere se o destinatário é cliente da obra (regra 4). O diff desta branch é só front, então o PR segue; a correção entra na unidade "Notificar cliente", que usa o mesmo endpoint, com teste em `Security.Tests/Http/` (403 sem acesso, 404 obra inexistente).
- **Regra 6 atualizada:** marcar a própria notificação como lida passou a ser a segunda escrita permitida ao cliente (CLAUDE.md raiz e `frontend/CLAUDE.md`, item 8). O backend restringe ao dono. Se discordar, reverta essas duas linhas.
- `npm audit --omit=dev` aponta 2 alertas altos em `react-router` (SSR/modo framework); o app é SPA, provavelmente não se aplicam. Fica para um PR de manutenção.

## O que foi entregue
- Sino no topbar da visão cliente (só Client; Admin/Master não veem nem chamam o endpoint), com contador de não lidas ("9+" acima de 9) e painel com a lista em ordem decrescente de data, com estados de carregando, vazio e erro.
- Clicar numa notificação não lida marca como lida e leva à obra; item já lido só navega.
- Novo slot `topbarActions` no `AppShell`; o sino é montado em `routes/AppRoutes.tsx`.
- Endpoints consumidos: `GET /notificacoes/minhas`, `POST /notificacoes/{id}/marcar-lida`.
- Dependência nova: `@radix-ui/react-popover` 1.3.4 (o `npx shadcn add popover` foi bloqueado no ambiente); `components/ui/popover.tsx` escrito à mão, para reconciliar com o shadcn depois.
- `backend/docs/API.md` corrigido para o contrato real (array puro, sem paginação, 204/403/404).
- Capturas: `docs/relatorios/capturas/notificacoes/` (claro, escuro, 1280px, painel em vários estados); não versionadas.
- Testes: suíte 1395 verdes; e2e do sino e das telas afetadas passando.

## Como foi o loop
| Rodada | Quem achou | Falha (tipo) | Como foi corrigida |
|---|---|---|---|
| 0 | tester | nenhuma (GREEN) | - |
| 0 | design-reviewer | badge no escuro com contraste ~3,9:1 (design) | badge `bg-danger-soft`/`text-danger-soft-foreground` (8,04:1 escuro, 8,98:1 claro) |
| 0 | design-reviewer | anel de foco cortado e hover do não lido igual ao normal (design) | `px-1 py-1` na lista; hover `bg-info/25` no não lido |
| 1 | tester | nenhuma (GREEN); mocks de e2e do dashboard e do relatório admin sem `/notificacoes/minhas` ajustados | mocks devolvem `[]` |
| 1 | design-reviewer | nenhuma (GREEN) | - |
| 1 | security-reviewer | FINDING 1 médio preexistente (`POST /notificacoes`); FINDING 2 baixo (sem teste HTTP de `marcar-lida`); FINDING 3 baixo (`react-router`) | registrados; ver "Precisa de você" e PLAN-09 |

## Decisões que os agentes tomaram sozinhos
- Sem polling: o contador atualiza ao abrir a página/painel e após marcar como lida.
- Frase do item vem do mapa de módulos (`constants.ts`); módulo desconhecido aparece com a primeira letra maiúscula e sem acento.
- Backend filtra por usuário, não por obra: notificação de obra sem acesso aparece e o clique leva a um 403.
- Sem "marcar todas como lidas" nem paginação (o backend não oferece): backlog.
- Todo e2e novo da visão cliente precisa mockar `/notificacoes/minhas`.

## Sinais para o harness
- `npx shadcn add` falha sem acesso ao registro; o builder parou e perguntou. Vale uma regra: sem acesso, instalar o pacote Radix do npm e registrar a pendência no PLAN-09.
- `capture-screen.mjs` não abre painéis (sem `--click`); o design-reviewer usou Playwright avulso.
- O security-reviewer precisou de decisão humana porque o contrato diz "bloqueia preexistente do mesmo módulo" e a unidade era só front: vale deixar explícito quando um achado preexistente fora do diff pode seguir com registro.
- O ambiente do ciclo não tem `dotnet`; os dois checks de backend de `cycle.json` ficam `not run` aqui.
