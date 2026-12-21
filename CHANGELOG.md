# Changelog

Todas as mudanças relevantes do KhazObras. Formato inspirado em [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/);
versionamento [SemVer](https://semver.org/lang/pt-BR/) (`MAJOR.MINOR.PATCH`: PATCH = correção, MINOR = recurso novo
compatível, MAJOR = quebra de contrato da API).

## [Não lançado]

### Adicionado

- **Cliente da obra** (campo de texto livre "Cliente" no cadastro da obra): `POST /obras` e `PUT /obras/{id}` aceitam `clienteNome`
  (opcional, até 150 caracteres, aparado; vazio vira `null`; sem caracteres de controle nem de direção do texto). No `PUT` é
  substituição completa: omitir o campo limpa o cliente. `GET /obras`, `GET /obras/{id}` e o cabeçalho (`obra`) dos dashboards passam a
  devolver `clienteNome`; o Client vê o da própria obra (não é custo nem margem). A capa do PDF consolidado ganha a linha
  "Cliente" quando houver. **É só informativo: não concede acesso a ninguém.** O vínculo cliente↔obra continua exclusivo do Master em
  Gestão de usuários. Exige o script `database/schema/013_obra_cliente_nome.sql`. A auditoria `obra_atualizada` lista `clienteNome`
  entre os campos alterados (só o nome do campo, nunca o valor). Backend ainda não compilado nem testado.
  No front: campo opcional **Cliente (nome do contratante)** no diálogo Nova obra/Editar (com a dica de que é só informativo e de que o
  acesso continua em Gestão de usuários), linha "Cliente: ..." no card do hub (Admin, Master e Client) e no cabeçalho dos dashboards
  do cliente e do admin.

## [1.0.0] - 2026-12-20

Primeira versão entregue. A versão aparece como "v1.0.0" no rodapé da barra lateral e em `GET /healthcheck`
(`{ status, database, version }`).

### Visão do cliente (SPEC §5, somente leitura)

- Hub de obras (seleção da obra).
- Dashboard em linguagem simples: avanço físico, prazo restante, custo acumulado (previsto/contratado), valor restante,
  avanço por etapa e gráfico de custo acumulado.
- Cronograma em linha do tempo (sem Curva S).
- Fechamento: medições item a item, com **aprovação da medição da própria obra** (única escrita do cliente além de marcar
  notificação como lida).
- Financeiro com valores previstos/contratados: só os lançamentos que o admin liberou, com download autenticado de
  comprovantes.
- Contratos e pagamentos (versão reduzida, sem custo real nem margem).
- Relatório fotográfico (abas Mensal e Etapa) e relatório mensal publicado.
- Projetos: visualizar ou baixar os documentos técnicos por etapa.
- Notificações no sino do topo (marcar como lida).
- Troca da própria senha: **somente pela API** (`POST /users/me/senha`); não há tela para isso na 1.0.0.

### Visão admin/master (SPEC §6)

- Gestão de usuários e vínculo com obras (somente Master) e Administração (dados da empresa, equipe, troca de senha).
- Fornecedores, Prestadores (por obra), Estoque (itens e movimentações, por obra) e Pipeline (CRM de oportunidades).
- Histórico/Log: listagem geral de auditoria (somente Master), com filtros e dados sensíveis mascarados.
- Hub "Meus projetos"; dashboard admin da obra e Comparativo entre obras.
- Próximas ações (por obra).
- Cronograma com Curva S (planejado x real estimado) e Gantt editável.
- RDO (diário de obra, por obra, entre o Gantt e as Medições): um registro por dia com clima da manhã e da tarde, condição
  de trabalho, equipe presente (função e quantidade, total calculado), serviços executados, ocorrências e observações;
  lista paginada com filtro de período, ver, editar e remover (definitivo). Dia repetido na mesma obra é recusado. **O cliente
  não vê o RDO.** Exige o script `database/schema/012_rdo.sql`.
- Rentabilidade (receita, custo, margem e projeção) e KPIs (SPI/CPI, prazo e custo, evolução mensal).
- Medições (criar, acompanhar status, emitir NF) e Contratos (criar contrato, registrar pagamento).
- Financeiro completo: lançamentos, liberação ao cliente (`visivel_cliente`), anexos e ações em lote.
- Relatório fotográfico (upload e gestão de fotos), Projetos (upload e gestão de documentos) e Relatório ao cliente
  (rascunho, publicação e histórico).
- Notificar cliente (módulos atualizados, notificação no app).

### Segurança

- Perfis Master, Admin e Client; isolamento por obra e por dono no SQL; cliente nunca recebe custo real nem margem (DTO
  separado); uploads validados (tamanho, extensão, MIME e magic bytes) e downloads só pela API autenticada; CORS restrito à
  origem exata do front; auditoria das ações sensíveis; testes de segurança com o pipeline HTTP real
  (`backend/tests/KhazObras.Security.Tests`).

### Não entregue nesta versão

- PDF consolidado: **entregue em `feat/pdf-consolidado`** (botão "Gerar relatório consolidado (PDF)" no Dashboard admin da obra, só Admin e
  Master; backend ainda não compilado nem testado, ver `docs/PLAN-09-frontend.md`, item 23); a inclusão na 1.0.0 ainda depende do engenheiro.
  Assinatura do RDO e fotos no RDO ficam para depois. O PDF traz o RDO só com data, clima, condição, equipe e serviços:
  **ocorrências e observações do RDO não entram** (anotações internas; o PDF pode ir ao cliente). Fotos no PDF: até 60, no máximo 4 MB
  por foto e **10.000 px de lado / 25 megapixels** (acima disso ou com cabeçalho ilegível: "(imagem indisponível)"), protegendo a memória.
  **GIF não é embutido no PDF** (sempre "(imagem indisponível)"; foto de obra quase nunca é GIF).
- **Nota de licença do QuestPDF:** o PDF consolidado usa o pacote QuestPDF com a licença **Community**, gratuita para quem fatura menos
  de US$ 1 milhão por ano. **O dono precisa confirmar que essa condição se aplica** antes de publicar; se não se aplicar, é preciso
  contratar outra licença do QuestPDF. A licença é configurada uma vez, no construtor estático do adaptador
  (`backend/src/KhazObras.Infrastructure/Pdf/QuestPdfRelatorioConsolidado.cs`). Fontes e `libfontconfig1` no Docker:
  [`docs/DEPLOY-RENDER.md`](docs/DEPLOY-RENDER.md).
- Indicadores de qualidade (NCFs, acidentes, checklists), CRUD de categorias, pedidos/NFs de fornecedores, WhatsApp e
  e-mail para notificações e tela de troca de senha do cliente (só pela API): não entregues nesta versão.

### Limitações conhecidas

- Sem limite de tentativas (rate limit) em `/auth/login` e em `POST /users/me/senha`.
- JWT de 8 horas, sem refresh e sem revogação (trocar a senha não derruba tokens já emitidos).
- Upload de `.txt` e de ZIP renomeado para `.docx`/`.xlsx` com checagem fraca de conteúdo.
- Fórmulas de SPI/CPI, margem, projeção e Curva S são **provisórias**, a confirmar com o engenheiro; a Curva S "real" e a
  evolução mensal do passado são **estimadas** (não há histórico de avanço). As telas exibem esse aviso.
- Indicadores de qualidade não entregues nesta versão (sem modelo de dados). O RDO foi entregue com o escopo definido pelo
  dono (um registro por obra e por dia; só Admin e Master) e **ainda precisa da confirmação do engenheiro**.
- O backend não tem teste de integração com Postgres real: os testes HTTP usam repositórios em memória, então o SQL
  (`FOR UPDATE`, `ON CONFLICT`, `RETURNING`, filtros por obra) não é coberto por teste automático.
- Só desktop (larguras de referência 1440 e 1280); não há layout mobile.
- Contraste do tema: os tokens que ficavam abaixo de AA (borda de campos, botão primário e vermelho de erro no escuro, valor
  dos KPIs, anel de foco, skeleton) foram corrigidos nos dois temas por decisão do dono do produto, com teste de regressão
  (`frontend/src/test/contraste.test.ts`). Fora do escopo da correção: cores de gráfico e de status (`*-soft`) e o halo de foco
  (`ring-ring/50`) de alguns campos, que também têm borda de foco em cor cheia.

### Notas de instalação

1. Banco: PostgreSQL 16 com o banco `khazobras_db`. Aplique os scripts **001 a 013, na ordem**:
   `psql -d khazobras_db -f database/schema/00N_*.sql` (use o nome completo de cada arquivo em `database/schema/`).
   Nunca edite um script já aplicado.
2. Primeiro Master: criado **fora do git**, a partir de `backend/`, com
   `ConnectionStrings__Postgres` na variável de ambiente e
   `dotnet run --project tools/ResetMasterPassword -- --criar --nome "<nome>" --email "<e-mail>"` (a senha é pedida sem
   eco; só funciona se não existir nenhum Master). Para redefinir a senha de um Master existente, a mesma ferramenta sem
   `--criar`. Troque a senha no primeiro acesso. Nenhum hash de senha é versionado.
   `/openapi/v1.json` só existe em desenvolvimento (404 em produção).
3. Variáveis de ambiente do backend (ou `backend/src/KhazObras.Api/appsettings.Development.json`, não versionado):
   `ConnectionStrings__Postgres`, `Jwt__Secret`, `Jwt__Issuer`, `Jwt__Audience`, `R2__AccessKey`, `R2__SecretKey`,
   `R2__Endpoint`, `R2__BucketName` e `Cors__AllowedOrigins__0` (origem exata do front). Nenhum segredo vai para o
   repositório. Detalhes de execução local no [`README.md`](README.md).
4. Front: `VITE_API_URL` apontando para a API (veja `frontend/.env.example`); Node 22.
5. Publicação no Render: [`docs/DEPLOY-RENDER.md`](docs/DEPLOY-RENDER.md) (guia passo a passo; `backend/Dockerfile` da API);
   validação no ambiente publicado: [`docs/ACEITACAO-1.0.0.md`](docs/ACEITACAO-1.0.0.md) (roteiro manual).
