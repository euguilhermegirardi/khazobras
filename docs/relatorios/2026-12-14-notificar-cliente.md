---
data: 2026-12-14
tela: Notificar cliente (Admin/Master, por obra)
branch: feat/notificar-cliente
resultado: entregue
pr: -
duracao_min: -
rodadas_correcao: 1
falhas_tester: 0
falhas_design: 1
achados_seguranca: 5
contestacoes: 0
motivo_parada: -
suite: verde
e2e: passou
---

# Relatório da manhã — Notificar cliente (2026-12-14)

Ciclo feito de dia, na sessão principal (não foi noturno).

## Em uma linha
PR pronto para revisar, **mas o backend desta branch nunca foi compilado**: rode `dotnet build` e `dotnet test` no Mac antes de mesclar.

## Precisa de você
- **Rodar no Mac** `dotnet build backend/KhazObras.slnx` e `dotnet test backend/tests/KhazObras.Security.Tests`. O gap-filler escreveu o backend (e o security-reviewer o leu como compilador, sem achar erro provável), mas o ambiente do ciclo não tem `dotnet`. O SQL novo (JOIN de destinatários, lote em transação) também não é coberto por teste contra Postgres real: vale um teste manual, criando uma notificação para uma obra com dois clientes vinculados e conferindo o sino de cada um.
- **O achado médio de 14/12 foi corrigido aqui:** `POST /notificacoes` agora confere obra, acesso e destinatário (cliente ativo vinculado à obra), como pede a regra 4.
- **Decisão: contraste do `--input`.** A borda de inputs e botões outline do sistema inteiro tem 1,41:1 no tema claro e 1,55:1 no escuro (abaixo dos 3:1 de WCAG 1.4.11). Só o checkbox novo foi corrigido (`border-muted-foreground/70`: 3,27:1 e 4,13:1). Subir o `--input` mexe em todas as telas; decida se vale um PR só disso.
- **Decisão: limite de reenvio e histórico.** Admin e Master podem reenviar o mesmo aviso sem limite e a tela não mostra o que já foi enviado (só o log de auditoria, que apenas o Master consulta). Quer um histórico na tela?
- **Ainda sem resposta (Gestão de usuários):** checar `is_active` a cada requisição para a desativação valer na hora, e uma opção `--reativar` no `ResetMasterPassword`.
- E-mail e WhatsApp continuam fora: o aviso aparece só no sino do cliente, e a tela diz isso.

## O que foi entregue
- **Tela** `/admin/obras/:obraId/notificar-cliente` (Admin e Master; item "Notificar cliente" no fim do bloco da obra): quadro "Quem vai receber" (clientes ativos vinculados; vazio explica como vincular, com link só para Master), 8 módulos em checkboxes na linguagem do cliente (com "Marcar todos" e "Limpar"), diálogo de confirmação ("Avisar N cliente(s) sobre: ..."), botão e diálogo travados durante o envio (um clique, uma notificação por cliente) e mensagens claras para 409, 400/403/404, 500 e rede, sempre preservando a seleção.
- **Backend** (sem SQL novo): `POST /notificacoes` corrigido (obra 404, acesso 403, corpo 400, destinatário cliente ativo da obra 400, só então grava) com lista fechada de módulos (`NotificacaoModulos.cs`; `medicoes` vira `fechamento`); `POST /obras/{obraId}/notificacoes` (uma notificação por cliente ativo vinculado, canal `app`, numa transação, 409 sem clientes, auditoria `notificacao_enviada`); `GET /obras/{obraId}/notificacoes/destinatarios` (só id e nome). Contrato em `backend/docs/API.md`.
- O mapa de rótulos dos módulos subiu para `src/utils/modulos.ts` e o sino do cliente usa a mesma fonte (o texto do sino não mudou). Novo componente `components/ui/checkbox.tsx` sobre `@radix-ui/react-checkbox` (instalado do npm: `ui.shadcn.com` é bloqueado aqui; reconciliar depois com `npx shadcn add checkbox`).
- Capturas: `docs/relatorios/capturas/notificar-cliente/` (claro, escuro, 1440 e 1280, e cerca de 30 estados); não versionadas.
- Testes: suíte unitária 1522 verdes; e2e 103 de 103 (4 desta unidade); testes HTTP do backend escritos e **não rodados aqui**.

## Como foi o loop
| Rodada | Quem achou | Falha (tipo) | Como foi corrigida |
|---|---|---|---|
| 0 | tester | nenhuma (GREEN) | ajuste do teste antigo de menu da obra (8 para 9 itens) |
| 0 | design-reviewer | borda do checkbox desmarcado com contraste 1,41:1 e 1,55:1 (design) | `border-muted-foreground/70` (3,28:1 e 4,15:1 medidos) |
| 1 | tester | nenhuma (GREEN) | - |
| 1 | design-reviewer | nenhuma (GREEN) | - |
| 1 | security-reviewer | 5 achados baixos, nenhum bloqueante | no backlog do PLAN-09 |

## Decisões que os agentes tomaram sozinhos
- Destinatário inválido em `POST /notificacoes` devolve sempre 400 com a mesma resposta (não enumera usuários).
- Canal é `app` (a coluna é texto livre, sem valor "oficial"); `medicoes` aceito e gravado como `fechamento`.
- Admin sem acesso à obra não existe no modelo atual (Admin e Master veem todas as obras), então o 403 só vem da política `AdminOrMaster`.
- A tela não tem botão "voltar" próprio: o shell já traz o caminho e o item ativo na sidebar.
- O diálogo congela o N de clientes no momento em que abre.
- A ordem do array `modulos` no POST segue a ordem dos cliques; a ordem previsível vale só para a frase da confirmação.

## Sinais para o harness
- O builder rodou o grep de segredos com erro de sintaxe e seguiu sem repetir; o security-reviewer refez a varredura. Vale uma regra: o grep do pre-commit-check não pode falhar em silêncio.
- A trava de commit não roda a suíte; o builder deixou um teste antigo vermelho (menu da obra com 8 itens) que só o tester pegou. Vale lembrar o builder de rodar a suíte inteira depois da última edição.
- O design-reviewer mede contraste de controles de formulário (WCAG 1.4.11) e pegou o token `--input` do sistema inteiro; o guia de design ainda não tem essa regra escrita.
