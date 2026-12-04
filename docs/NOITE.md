# Execução noturna dos agentes (Mac)

O ciclo de tela (skill `delivery-cycle`) roda sozinho no seu Mac enquanto você dorme. De manhã você encontra um PR aberto com o relatório
da manhã na descrição (ou, se não rodou, `.trellis/run/logs/AAAA-MM-DD-<tela>-FAILED.md` dizendo por quê).

## Como funciona

```
launchd (1h) → scripts/run-unattended.sh → confere ambiente → claude -p (skill delivery-cycle, TRELLIS_UNATTENDED=1)
                                 → limite de tempo/turnos/custo → retoma 1x se cair → push da feat/<tela> + PR
```

- **O agente** constrói, testa, revisa, commita na `feat/<tela>` e escreve o relatório. Não tem permissão de push.
- **O script** faz o que é arriscado e mecânico: pré-checagem, limites, retomada, push e PR.
- **Guardas** (`.claude/hooks/guard-unattended.sh`, só com `TRELLIS_UNATTENDED=1`): bloqueiam push, `gh`, `--no-verify`,
  `SKIP_PLAN_CHECK`, `reset --hard`, commit na main, `sudo`, `rm -rf` fora do projeto e arquivos de segredo.
  Permissões negadas: o script tira do JSON de cada tentativa e põe no log, no `…-FALHA.md` e no fim do PR.

## Instalação (uma vez)

1. **Pré-requisitos no Mac:** `claude` (o Claude Code **de linha de comando**; a extensão do VS Code não instala o comando),
   `node`, `dotnet`, `gh`, Postgres, Google Chrome (macOS 13), e no `frontend/`:
   ```bash
   npm install -g @anthropic-ai/claude-code
   claude --version
   cd frontend && npm install && npx playwright install chromium
   # macOS 13: o Playwright 1.64 não baixa navegadores nesse sistema; ele usa o Google Chrome instalado
   # (automático). Basta ter o Chrome em /Applications. Pode pular o "playwright install".
   gh auth login        # se ainda não estiver autenticado
   ```
2. **Token do Claude para execução sem você** (sessões agendadas não usam bem o login interativo):
   ```bash
   claude setup-token
   mkdir -p ~/.config/trellis && chmod 700 ~/.config/trellis
   read -rs "TK?Cole o token e aperte Enter: "
   printf %s "$TK" | tr -d '[:space:]' > ~/.config/trellis/claude-oauth-token && unset TK && chmod 600 ~/.config/trellis/claude-oauth-token
   env -u ANTHROPIC_API_KEY CLAUDE_CODE_OAUTH_TOKEN="$(cat ~/.config/trellis/claude-oauth-token)" claude -p "Responda apenas: OK"
   ```
   O token aparece quebrado em 2 linhas no terminal: copie as duas. O `read -s` evita depender da área de
   transferência (o `pbpaste` grava o que foi copiado por último). Não cole o token em chat nenhum.
   Nunca dentro do repositório. Se `ANTHROPIC_API_KEY` estiver no seu ambiente, o script remove na execução
   (para não cobrar pela API).
3. **Confiar na pasta** (uma vez): rode `claude` na raiz do repo, responda **Yes** em "Do you trust the files in
   this folder?" e saia com `/exit`. Sem isso o Claude Code ignora as permissões e os hooks de guarda; o script
   confere e não roda.
4. **Agendamento:**
   ```bash
   sed "s#CAMINHO_DO_REPO#$(pwd)#g" scripts/launchd/com.khazobras.noite.plist > ~/Library/LaunchAgents/com.khazobras.noite.plist
   mkdir -p .trellis/run/logs
   launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/com.khazobras.noite.plist
   ```
5. **Mac acordado à noite:** na tomada, tampa aberta (fechada ele dorme) e, em Ajustes → Bateria → Opções,
   "Impedir repouso automático com a tela desligada" ligado. Para acordar sozinho antes da 1h:
   `sudo pmset repeat wakeorpoweron MTWRFSU 00:55:00`. Durante a execução o script segura o repouso (`caffeinate`).

## Uso

```bash
echo "Relatório mensal" > noite.fila        # uma tela por linha; a primeira roda na próxima noite
./scripts/run-unattended.sh                          # rodar agora (teste com você acordado)
launchctl kickstart gui/$(id -u)/com.khazobras.noite   # dispara o agendamento agora
```

- Tela **entregue** sai da fila; tela **parada** fica (você decide o que o relatório pede e ela roda de novo).
- Tela com PR aberto não roda de novo (evita repetir a mesma tela). Para retomar uma parada na mesma branch depois
  de ajustar: `TRELLIS_REPEAT=1 ./scripts/run-unattended.sh "<tela>"`.
- Limites (variáveis de ambiente no plist ou no terminal): `TRELLIS_LIMIT_SEC` (padrão 18000 = 5 h),
  `TRELLIS_MAX_TURNS` (400), `TRELLIS_MAX_USD` (25, estimativa), `TRELLIS_MODEL` (`opus`, o maestro), `TRELLIS_ATTEMPTS` (2).
- Logs: `.trellis/run/logs/` (texto + JSON de cada tentativa com custo estimado e `session_id`).
- Desinstalar: `launchctl bootout gui/$(id -u)/com.khazobras.noite`.

## Primeira vez: teste acordado

Rode `./scripts/run-unattended.sh "Relatório mensal"` com você por perto, **num terminal comum** (não dentro de uma sessão
`claude`). Confira: pré-checagem passa, o `claude -p` começa,
`.trellis/run/current.json` vai sendo atualizado, e no fim aparecem o push e o PR. Ajuste o que travar (o log lista as
permissões negadas) antes de deixar o launchd rodar sozinho.

Worktree extra (de uma execução que caiu) faz a pré-checagem parar: confira com `git worktree list` e remova com
`git worktree remove --force <caminho>`.
