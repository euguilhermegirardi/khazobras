# KhazObras: o que é só deste projeto

As regras genéricas vêm do Trellis (`dotnet-backend`, `postgres-dapper`, `secure-endpoints`, `react-testing`,
`react-e2e`, skills e agentes). Este arquivo guarda o que o Trellis não sabe sobre o KhazObras. Responda em português.

## Onde estão as fontes

- Escopo e ordem: `docs/SPEC.md` (§5 cliente, §6 admin) e `docs/PLAN-09-frontend.md` (status, lacunas, decisões, Registro).
- Aparência: `.claude/rules/frontend-design.md` + capturas em `docs/design/capturas/` (abrir com Read antes de montar JSX).
- Relatório da manhã: `docs/relatorios/` (modelo em `MODELO.md`). Mocks de e2e/captura: `frontend/e2e/mocks/<tela>.json`.
- Molde de módulo do front: `frontend/src/modules/obras/`. Molde de endpoint: Etapas ou Medições.
- Lacuna de backend: sai da lista do PLAN-09 e a tela desbloqueada é atualizada.

## Domínio e nomes

- Medição: `pending_approval → approved → invoice_issued`. Relatório mensal: `draft → published`. Transição inválida = 409.
- Status de medição em inglês; os demais nomes em português.
- Enums do Postgres: `@Status::obra_status`, `@Role::user_role`, `::jsonb`. Banco local: `khazobras_db`
  (`psql -d khazobras_db -f database/schema/00N_*.sql`). Mudou o schema: avise o usuário para aplicar o script.
- Resposta paginada `{ totalItems, pageIndex, pageSize, items }`; enums PascalCase na resposta, snake_case no request;
  datas `yyyy-MM-dd`.
- Cliente: só valores previstos/contratados, nunca custo real/margem (DTO separado), só leitura (exceto aprovar medição).

## Backend (testes e acesso)

- Testes em `backend/tests/KhazObras.Security.Tests` (`Http/` = pipeline real; `Fakes/` = atualizar quando o repositório muda).
- Todo filtro de visibilidade no SQL: dono, obra **e status** (cliente só vê `published`). Nunca buscar tudo e filtrar no service.
- `ObraAccessService.EnsureAccessAsync` em todo endpoint que recebe id de algo de uma obra, **inclusive os só de Admin/Master**.
  Ordem: resolver só o `obra_id` → `EnsureAccessAsync` → ler/gravar com `AND obra_id = @ObraId` → só então o R2. Validar parâmetros depois do acesso.
- **Varra o módulo inteiro:** mexeu num endpoint, confira os outros com escopo de obra do mesmo módulo contra esse padrão e
  corrija junto, com teste (o security-reviewer bloqueia achado preexistente do mesmo módulo; Financeiro, 18/10).
- `dotnet` ausente no ambiente: diga isso; não declare sucesso sem ter compilado.

## Frontend

- Aparência e componentes: `.claude/rules/frontend-design.md` e `frontend-componentes.md`; `src/components/ui/` (shadcn) primeiro,
  faltou um → `npx shadcn@latest add <nome>` (sem acesso ao registro, pare e registre a pendência). Cores só por tokens do tema.
- `api.ts` sobre `apiClient` (sem `fetch` solto); `hooks.ts` com chaves estáveis (`['obra', obraId, 'medicoes', page]`).
- Rota com guarda de role dentro de `ClientLayout`/`AdminLayout`; item da sidebar em `src/layouts/navigation.ts`, na ordem do SPEC.
- Formulários admin: React Hook Form + Zod espelhando o validator do backend. Visão do cliente: linguagem simples.
- Testes: `renderApp(path, role?)` de `@/test/helpers`; MSW com `server` e `API` de `@/test/server`; toda chamada da página
  precisa de handler (`onUnhandledFrame: 'error'`). Esperas prontas em `@/test/esperas` (`esperarTitulo2`). Teste de lista
  cheia (200 itens, 100 fotos) em arquivo próprio `*Limite.test.tsx`, com `vi.mock('lucide-react')` e/ou miniatura stubada.
  Meta: < 10 s por teste sob CPU saturada. `sessionStorage` é limpo no `afterEach`.
- Formatação: `npm --prefix frontend run format` antes de commitar (o pre-commit confere o Prettier).
- Captura de tela: `node scripts/capture-screen.mjs --route <rota> --role <Client|Admin> --mocks frontend/e2e/mocks/<tela>.json --out docs/relatorios/capturas/<tela>/tela`
  (a sessão e as URLs estão em `.trellis/capture.json`).

## Execução noturna (Mac)

- Estado do ciclo em `.trellis/run/current.json` (gitignored); fila em `noite.fila`; logs e relatório de falha em `.trellis/run/logs/`.
- Sem worktree: nada de `isolation: worktree` nem `git worktree`; um subagente por vez, trocando de branch com `git checkout`.
- Sem mudança de schema à noite: lacuna que exige SQL = parar e explicar no relatório.
- Lacuna de backend sem schema: o `gap-filler` commita na **própria `feat/<tela>`**, antes da tela (o launcher só publica a branch do estado),
  com teste em `Security.Tests/Http/`, e o relatório destaca a correção em "Precisa de você".
- O tester instala `@playwright/test` no primeiro fluxo; sem navegador no ambiente, o design-reviewer devolve `BLOQUEADO`.
- Uma tela por noite. Guia: `docs/NOITE.md`.
