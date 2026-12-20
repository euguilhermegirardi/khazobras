# CLAUDE.md — KhazObras

Sistema de gerenciamento de obras (Khaz Engenharia): backend .NET 10 + Postgres + Cloudflare R2 (pronto),
frontend React em construção. O usuário (Guilherme) fala português — responda em português.

## Onde está cada coisa

- `docs/SPEC.md` — o quê (funcionalidades, perfis, modelo de dados).
- `docs/PLAN-00-roadmap.md` — fases e status. `PLAN-01`/`PLAN-02`: histórico de fases concluídas
  (consultar só para entender o porquê de uma decisão).
- `docs/design/` — referência visual (HTML anonimizado do engenheiro + capturas): aparência, não funcionalidades.
  Guia: `.claude/rules/frontend-design.md`.
- `docs/NOITE.md` — execução noturna no Mac (`scripts/run-unattended.sh`, launchd, guarda em `.claude/hooks/guard-unattended.sh`).
- `docs/relatorios/` — relatório da manhã de cada ciclo de tela (modelo em `MODELO.md`, métricas no cabeçalho).
- `docs/PLAN-09-frontend.md` — **plano vivo**: status por tela, lacunas do backend, decisões, registro.
- `frontend/CLAUDE.md` — regras do front (carrega ao mexer em `frontend/`).
- `.claude/rules/` — convenções por caminho, sob demanda. `khazobras-dominio.md` guarda o que é só deste projeto;
  o resto (`dotnet-backend`, `postgres-dapper`, `secure-endpoints`, `react-testing`, `react-e2e`, `pull-requests`) vem do Trellis.
- `.claude/agents/` e `.claude/skills/` — vêm do **Trellis** (`builder`, `tester`, `gap-filler`, `delivery-cycle`, `new-screen`,
  `new-endpoint`, `pre-commit-check`, `close-and-pr`, `living-doc`, `unattended-mode`), exceto `design-reviewer` e
  `security-reviewer`, que são deste projeto. Config do Trellis em `.trellis/` (plano vivo, ciclo, captura, execução noturna).
  Para atualizar: `scripts/install.sh <este repo> --stack react --stack dotnet` a partir do clone do Trellis.

Fluxo por tela (skill `delivery-cycle`, a sessão principal orquestra): lacuna? → `gap-filler` →
`builder` → `tester` → `design-reviewer` ⟲ (falhas voltam ao builder, máx. 3 rodadas, depois
escala ao usuário) → `security-reviewer` (telas com escrita/restrição) → `pre-commit-check` → `close-and-pr`.

## Estrutura

```
backend/src/KhazObras.{Api,Application,Domain,Infrastructure}   # Program.cs tem todos os endpoints
backend/tests/KhazObras.Security.Tests                           # inclui Http/ (WebApplicationFactory)
backend/tools/ResetMasterPassword
database/schema/001..010_*.sql                                   # nunca editar script já aplicado
frontend/                                                        # React + Vite + TS
docs/  scripts/  .githooks/
```

## Comandos

```bash
brew services start postgresql@16                              # Postgres local
cd backend && dotnet build && dotnet test tests/KhazObras.Security.Tests
cd backend && dotnet run --project src/KhazObras.Api           # API em :5285 (/healthcheck)
cd backend && dotnet run --project tools/ResetMasterPassword   # redefine a senha do master
cd frontend && npm run dev                                     # front em :5173 (Node 22 via `nvm use`; 20.19+ serve; 23+ não)
cd frontend && npm run format && npm run lint && npm run typecheck && npm test   # format: Prettier (pre-commit confere)
bash scripts/instalar-hooks.sh                                 # uma vez por clone
```

## Plano vivo e trava de commit

Commit que mexe em telas (`frontend/src/modules/**`, exceto testes), `routes/AppRoutes.tsx`, `Program.cs` ou
`database/schema/**` é bloqueado pelo hook se `docs/PLAN-09-frontend.md` não estiver junto.
**Se bloquear, o agente resolve sozinho, sem esperar o usuário**: atualiza status/lacunas/decisões a partir
do `git diff --cached`, roda `node scripts/living-doc-log.mjs --write` (uma linha por branch no Registro),
`git add docs/PLAN-09-frontend.md` e commita de novo. Não há variável que desligue a trava; branch `wip/*` só se o
usuário pedir. Antes do merge: `node scripts/living-doc-log.mjs --write` com tudo commitado + commit `docs: registro`.
Os gatilhos estão em `.trellis/living-doc.json`; a formatação (Prettier) é checada por `.githooks/pre-commit.d/10-prettier`.

## Commits e pull requests

**Autor dos commits é o usuário.** Antes do primeiro commit da sessão, confira `git config user.name` e `user.email`;
devem ser `Guilherme Girardi` e `48716406+euguilhermegirardi@users.noreply.github.com` (config local do repo, nunca
global). Nunca commitar como "Claude". O trailer `Co-Authored-By` pode continuar.
O motivo é o gráfico de contribuições do GitHub, que só conta o e-mail de autor vinculado à conta; commits como "Claude" não
aparecem lá. Trava: `.githooks/pre-commit.d/05-autor` bloqueia o commit se o autor for outro. Bloqueou: rode os dois
`git config` que a mensagem mostra (local) e commite de novo. Troca de ambiente zera a config: confira antes de commitar.

**Sem assinaturas no PR.** O título e a descrição do PR não levam rodapé de autoria nem de ferramenta (por exemplo
"Generated with Claude Code", links de sessão ou `Co-Authored-By`). A descrição traz só o conteúdo: o que muda,
como foi verificado e o que ficou de fora.

**Formato da descrição do PR** (escolha pelo tipo; título no imperativo e curto, em português):
- **Correção:** `Problema` (o que o usuário via/o que quebrava) → `Causa` (uma linha) → `Solução`.
- **Nova feature:** descrição completa: o que a funcionalidade faz e para quem, telas/endpoints envolvidos, regras
  de acesso e decisões de design relevantes.
- **Adição ou manutenção** (docs, chore, refactor, testes): `O que foi adicionado/alterado` e `Por quê`.

Todos terminam com `Como foi verificado` (testes rodados e checagem manual) e `Fora do escopo` (o que ficou para depois).

## Regras de segurança (inegociáveis — dados extremamente sensíveis)

1. **Nenhum segredo em arquivo versionado.** Só em `appsettings.Development.json` (gitignored) ou variáveis
   de ambiente. `appsettings.json` contém apenas Logging + AllowedHosts.
2. **Antes de todo commit**: `git diff --cached` + grep por segredos (chaves R2, JWT secret, senhas, hashes).
   Achou algo: parar.
3. Sem seed com hash de senha no repositório. O primeiro master é criado fora do git.
4. Endpoint com escopo de obra → `ObraAccessService.EnsureAccessAsync`; `UnauthorizedAccessException` →
   `Results.Forbid()`.
5. Módulos internos (fornecedores, prestadores, estoque, pipeline) → `RequireAuthorization("AdminOrMaster")`.
   Criação de usuários e auditoria → `MasterOnly`.
6. Cliente é somente leitura; únicas escritas: aprovar medição da própria obra, marcar como lida a própria
   notificação (`POST /notificacoes/{id}/marcar-lida`, restrito ao dono no SQL) e trocar a própria senha em
   `POST /users/me/senha` (id do token, exige a senha atual).
7. Cliente nunca vê custo real/margem — só valores previstos/contratados (DTO separado no backend).
8. Todo upload passa por `FileUploadValidator` (10 MB, extensão + MIME + magic bytes). Downloads sempre pela
   API autenticada, nunca URL pública do bucket.
9. Filtrar também por dono no SQL (defense in depth): `WHERE id = @Id AND user_id = @UserId`.
10. CORS só para a origem exata do front (política `Frontend`; dev `http://localhost:5173`, produção
    `Cors__AllowedOrigins__0`). Nunca `AllowAnyOrigin`.
11. Mudou regra de acesso → teste em `KhazObras.Security.Tests` (pipeline HTTP real em `Http/`).

Lacunas aceitas no V1: sem rate limit em `/auth/login`; sem rate limit também em `POST /users/me/senha`; JWT sem revogação/refresh (8h); `.txt` e ZIP
renomeado para `.docx/.xlsx` com checagem fraca.

## Lacunas do backend

O backend não cobre todo o SPEC. A lista e quais telas cada lacuna bloqueia estão no
`docs/PLAN-09-frontend.md`. Ao esbarrar numa, implementar no backend (`gap-filler`) antes da tela.

## Decisão em aberto

Possível transformação em SaaS (multi-tenant, nome neutro). Adiada até depois do frontend — não iniciar
sem o usuário pedir.

<!-- trellis:begin commands-rule -->
## Commands: one per call

Applies always, and is mandatory in unattended runs.

Run **one command per shell call**: no `&&`, `;`, `|`, `&`, `$(...)`, here-documents or redirection to a
file. A compound command passes permission checks only if every part is allowed, and in an unattended
run nobody is there to approve the rest.

- Write files with the editor tools (Write/Edit), not with shell redirection.
- Change directory by passing a path or a directory flag to the tool
  (for example `npm --prefix <dir> run test`), not with `cd <dir> && ...`.
- Before committing, run the project's formatter on the files you touched. A pre-commit hook may
  reject files that are not formatted.
<!-- trellis:end commands-rule -->

<!-- trellis:begin report-contract -->
## Agent report contract

Every reviewing or testing agent ends its work with a report in this exact shape. The orchestrator
parses the first line to decide what happens next, so the format is a contract, not a suggestion.

### Shape

```
RESULT: GREEN | FAILURES | BLOCKED
<one summary line with the facts the orchestrator needs: counts, commands run, artifacts>

FAILURE 1
- Type: <one of the types allowed for this agent>
- Where: <test name, file, component or screen>
- Scenario: <what the user does, or the data involved>
- Expected: <behavior>  (Source: <spec section | project rule | rule file>)
- Actual: <behavior or a short error message>
- Hint: <likely file or line, without fixing it>
```

### Rules for `RESULT`

- `GREEN`: everything passed and nothing needs attention.
- `FAILURES`: at least one failure the builder can fix. The orchestrator sends the report back to the
  builder.
- `BLOCKED`: only failures that no builder can fix: the specification contradicts the backend, or the
  environment could not run the checks. The orchestrator stops and escalates to the human.

### Failure types

Types are declared per agent so the orchestrator can route them. A sensible starting set:

| Type | Raised by | Routed to |
|---|---|---|
| `feature-bug` | tester, design reviewer, security reviewer | builder |
| `design` | design reviewer | builder |
| `spec-backend-mismatch` | tester | human (`BLOCKED`) |
| `environment` | any | human (`BLOCKED`) |

### Honesty rules

- **Never fake a result.** If a check could not run (for example end-to-end tests without a browser),
  say `not run` and give the reason. A missing check is `BLOCKED` or reported as skipped, never "passed".
- **Never weaken a check to make it pass.** Do not delete, skip or replace the expected value with the
  actual one when the expectation comes from the specification, a project rule or a role test.
- **Retest rounds:** run everything again and state which failures from the previous round disappeared,
  which remain and which are new.
- If nothing was found, say what was verified. Do not invent findings to look useful.

### Variant for security findings

A security reviewer replaces `FAILURE n` with `FINDING n` and adds:

- `Severity: critical | high | medium | low`
- `Confidence: confirmed | suspected, to verify`
- `Attack scenario: <who does what and what they gain>`
- `Suggested fix: <short>`

Medium severity or above blocks the cycle and returns to the builder. Violating a written project
security rule is at least medium, even with no impact today.
<!-- trellis:end report-contract -->
