---
data: 2026-12-14
tela: Gestão de usuários (Master)
branch: feat/usuarios-admin
resultado: entregue
pr: -
duracao_min: -
rodadas_correcao: 1
falhas_tester: 1
falhas_design: 0
achados_seguranca: 6
contestacoes: 0
motivo_parada: -
suite: verde
e2e: passou
---

# Relatório da manhã — Gestão de usuários (2026-12-14)

Ciclo feito de dia, na sessão principal (não foi noturno).

## Em uma linha
PR pronto para revisar, **mas o backend desta branch nunca foi compilado**: rode `dotnet build` e `dotnet test` no Mac antes de mesclar.

## Precisa de você
- **Rodar no Mac** `dotnet build backend/KhazObras.slnx` e `dotnet test backend/tests/KhazObras.Security.Tests`. O gap-filler escreveu o backend (e o security-reviewer o leu como compilador, sem achar erro provável), mas o ambiente do ciclo não tem `dotnet`: esses checks ficaram `not run`. O SQL novo (contagem de Masters, JOIN de obras, DELETE de vínculo) também não é coberto por teste contra Postgres real; vale um teste manual uma vez: criar, desativar, vincular e desvincular um cliente.
- **Decisão: desativar usuário deve valer na hora?** Hoje desativar só impede um novo login; o JWT já emitido vale até 8h (lacuna aceita do V1). Um Master desativado ainda pode, nesse prazo, se reativar e criar outro Master. Caminho barato: checar `is_active` no banco a cada requisição (ao menos em `MasterOnly`) e bloquear a autorreativação.
- **Decisão: `ResetMasterPassword` reativa o Master?** Hoje só troca a senha. Se todos os Masters ficarem inativos (corrida rara entre dois Masters desativando um ao outro), a saída é um `UPDATE` manual no Postgres. Posso acrescentar `--reativar` ao utilitário e uma guarda atômica no banco.
- O vínculo a obra só é oferecido para perfil Cliente (decisão de tela; o backend aceita qualquer usuário).

## O que foi entregue
- **Tela** `/admin/usuarios` (somente Master; Admin cai em "sem permissão"; item "Gestão de usuários" na sidebar só para Master): lista com perfil, situação e data; "Novo usuário" (validação igual à do backend, erro de e-mail repetido no campo); ativar/desativar com confirmação e aviso de sessão; diálogo "Obras" para clientes (vincular e desvincular).
- **Backend** (sem SQL novo; `is_active` e `user_obra` já existiam): `GET /users/{id}`, `PATCH /users/{id}/ativo` (409 ao desativar a si mesmo ou o último Master ativo), `DELETE /users/{userId}/obras/{obraId}`, vínculo agora valida existência e é idempotente, `POST /users` devolve 409 em e-mail duplicado (antes dava 500) e grava auditoria. Contrato em `backend/docs/API.md`.
- Menu da sidebar filtrado por perfil (`roles?` em `navigation.ts`), novo hook `useDevolverFoco`.
- Capturas: `docs/relatorios/capturas/usuarios-admin/` (claro, escuro, 1440 e 1280, diálogos e estados); não versionadas.
- Testes: suíte unitária 1479 verdes; e2e 99 de 99 (8 desta unidade); testes HTTP do backend escritos e **não rodados aqui**.

## Como foi o loop
| Rodada | Quem achou | Falha (tipo) | Como foi corrigida |
|---|---|---|---|
| 0 | tester | foco não volta ao botão de origem ao fechar os diálogos com Esc (feature-bug) | hook `useDevolverFoco` nos 3 diálogos |
| 1 | tester | nenhuma (GREEN), +9 testes de foco | - |
| 0 | design-reviewer | nenhuma (GREEN) | - |
| 0 | security-reviewer | 6 achados baixos, nenhum bloqueante | no backlog do PLAN-09 |

## Decisões que os agentes tomaram sozinhos
- Um único endpoint para ativar e desativar (`PATCH .../ativo` com `{isActive}`); 409 (e não 400) nas guardas de estado; idempotente.
- Texto fixo em português no 409 de desativação (o servidor responde sem acento).
- Seletor de obras: `GET /obras?pageIndex=0&pageSize=100` com aviso quando há mais de 100; Master vê todas.
- Um diálogo só mostra o formulário enquanto está aberto (a senha é descartada ao fechar).
- Aviso das 100 obras dispara com mais de 100 (com exatamente 100 todas aparecem).

## Sinais para o harness
- Os diálogos montados com `{estado && <Dialog open />}` perdem o foco ao fechar; o mesmo padrão provavelmente existe em medições, financeiro, contratos e projetos admin (backlog no PLAN-09). Vale uma regra em `frontend-componentes.md`.
- O design-reviewer não tem Write; scripts avulsos precisam ir inline em `node -e`.
- O gap-filler sem `dotnet` escreve às cegas; o security-reviewer como "compilador humano" ajuda, mas não substitui o build no Mac.
