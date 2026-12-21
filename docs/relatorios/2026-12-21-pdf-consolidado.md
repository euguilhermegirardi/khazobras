---
data: 2026-12-21
tela: PDF consolidado final da obra (botão no Dashboard admin; Admin e Master)
branch: feat/pdf-consolidado
resultado: entregue
pr: -
duracao_min: -
rodadas_correcao: 2
falhas_tester: 0
falhas_design: 0
achados_seguranca: 5
contestacoes: 0
motivo_parada: -
suite: verde
e2e: passou
---

# Relatório da manhã — PDF consolidado (2026-12-21)

Ciclo feito de dia, na sessão principal: gap-filler (backend, QuestPDF), builder (botão), tester, security-reviewer (3 passagens) e design-reviewer.

## Em uma linha
PR pronto para revisar, **sem SQL novo**, mas com **backend nunca compilado e com pacote novo (QuestPDF)**: rode `dotnet build` e `dotnet test` antes de mesclar. É a unidade de maior risco de erro de compilação desta versão.

## Precisa de você
- **Rodar no Mac** `dotnet build backend/KhazObras.slnx` e `dotnet test backend/tests/KhazObras.Security.Tests`. O ambiente não tem `dotnet` nem Docker; a API do QuestPDF foi escrita de memória. Pontos a olhar se falhar: `IDocument.GetSettings()`/`DocumentSettings`, `Image.FromBinaryData` e `.FitArea()`, `Settings.CheckIfAllTextGlyphsAreAvailable`, collection expressions nos testes, e os bytes de imagem de teste em `ImagensDeTeste`/`ImagemDimensoesTests` (escritos à mão). Se o teste nativo (`Categoria=PdfNativo`) falhar por biblioteca, use `--filter "Categoria!=PdfNativo"`.
- **Fixar a versão do QuestPDF** (hoje `2025.7.*` em `KhazObras.Infrastructure.csproj`) depois do primeiro restore, e considerar `RestorePackagesWithLockFile`; considerar fixar a imagem base do Docker por digest.
- **Confirmar a licença Community do QuestPDF** (gratuita abaixo de US$ 1 milhão de faturamento por ano) para o seu caso.
- **Teste manual no Mac** (roteiro 5.24 e 5.25 de `docs/ACEITACAO-1.0.0.md`): gerar o PDF de uma obra com dados, abrir e conferir seções, fotos, RDO sem ocorrências/observações e ausência de custo/margem; como Client, conferir que o botão não aparece e que a rota devolve 403.
- **Memória no Render:** em plano de 512 MB use `MaxGeracoesSimultaneas = 1` (recomendação firme em `docs/DEPLOY-RENDER.md`) e acompanhe o gráfico de memória na primeira geração real. Um JPEG progressivo de 25 MP pode chegar a 250–300 MB decodificado.
- **Decisões de produto que tomei:** o PDF nunca traz custo real nem margem (pode ir ao cliente); o RDO entra sem ocorrências e observações (anotações internas); o Financeiro ficou fora; GIF nunca é embutido; fotos acima de 25 MP, 10.000 px de lado, ou entre 4 e 10 MB aparecem como "(imagem indisponível)"; o upload não foi restringido. Confirmar com o engenheiro se quer ocorrências e observações no PDF (exigiria um campo de visibilidade e SQL novo).
- **Ainda sem resposta (anteriores):** badge "Pendente" cinza ou âmbar; fórmulas de SPI/CPI/margem e Curva S com o engenheiro; `is_active` a cada requisição; limite de reenvio em Notificar cliente; cortes de Administração e Fornecedores; auditar login sem gravar e-mail.

## O que foi entregue
- **Backend:** `GET /obras/{obraId}/relatorio-consolidado` (`AdminOrMaster`; sem token 401, Client 403, obra inexistente 404, 429 com `Retry-After`, 504). Seções: capa, resumo e avanço, etapas, medições, contratos e pagamentos, relatórios mensais publicados, relatório fotográfico (até 60 fotos), projetos, RDO (até 400, só data, clima, condição, equipe e serviços). Modelo próprio sem custo/margem, com teste de reflexão. Nome do arquivo com slug seguro, `no-store`, `nosniff`. Auditoria `relatorio_consolidado_gerado` só com contagens. Limite de 2 gerações simultâneas e timeout de 60 s. `Dockerfile` com `libfontconfig1` e `fonts-liberation`.
- **Tela:** botão "Gerar relatório consolidado (PDF)" no cabeçalho do Dashboard admin da obra, com confirmação, gerando, sucesso e erros em português simples, cancelamento por `AbortController` e download autenticado. Rótulo novo no Histórico.
- Testes: suíte unitária **2933 verdes**; e2e **158 de 158**; testes do backend escritos e **não rodados aqui**.
- Capturas só em `/tmp`.

## Como foi o loop
| Rodada | Quem achou | Falha (tipo) | Como foi corrigida |
|---|---|---|---|
| 0 | gap-filler | pergunta: o PDF traria ocorrências e observações do RDO, que o cliente não vê | decisão: removidas do modelo, com teste de marcador e de reflexão |
| 0 | tester | nenhuma (GREEN, 2933, 158/158); 3 lacunas baixas | backlog |
| 0 | security-reviewer | `feature-bug` MEDIUM: imagem de poucos bytes e muitos pixels derruba a API na decodificação | leitura de dimensões pelo cabeçalho e limite de 10.000 px / 40 MP |
| 1 | security-reviewer (retest) | `feature-bug` MEDIUM: GIF com tela 1x1 e quadro 30000x30000 contornava a checagem; 3 baixos (catch errado, JPEG sem testes, memória) | GIF nunca embutido; limite baixou para 25 MP; catch e fuzz; mais testes de JPEG |
| 2 | security-reviewer (retest) | GREEN; 1 baixo: JPEG progressivo pode passar de 100 MB decodificado | recomendação firme de `MaxGeracoesSimultaneas = 1` em 512 MB |
| 0 | design-reviewer | nenhuma (GREEN) | - |

## Decisões que os agentes tomaram sozinhos
- Botão no cabeçalho do Dashboard admin, sem rota nem item de menu novos; módulo não importa módulo (slot `renderAcoes` preenchido em `AppRoutes`).
- Fechar o diálogo (X, Esc, Cancelar) durante a geração cancela a requisição; clique fora não fecha.
- `Retry-After` não é lido pela tela (o cliente de API não expõe cabeçalhos): mensagem diz "alguns segundos".
- Resumo reutiliza o `DashboardClienteService`, sem reimplementar a fórmula; fotos acima de 4 MB aparecem como indisponíveis para proteger a memória.

## Sinais para o harness
- O security-reviewer encontrou duas vezes o mesmo tipo de falha (limite em bytes quando o custo real está em pixels): vale uma regra em `secure-endpoints` do Trellis: "limite de recurso deve valer para a unidade que consome memória (dimensões, não só bytes)".
- Retestar a correção de segurança na mesma árvore enquanto o tester do front rodava (backend e front não se tocam) economizou uma rodada.
- Limite de uso de 5 horas já matou um agente no meio; retomar por mensagem preserva o trabalho.
