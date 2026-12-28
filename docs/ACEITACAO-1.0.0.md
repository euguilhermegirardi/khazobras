# Roteiro de aceitação da 1.0.0 (ambiente publicado)

> **Este é um roteiro MANUAL**, para o Guilherme e o engenheiro executarem juntos no ambiente publicado no Render
> (ver [`DEPLOY-RENDER.md`](DEPLOY-RENDER.md)). Nada aqui é automático.
>
> **Tempo estimado:** 2h30 a 3h30 para as duas pessoas juntas, com dados de teste já em mãos (um arquivo PDF pequeno, uma
> imagem, um arquivo `.pdf` renomeado de outro tipo e um arquivo acima de 10 MB). Pode ser dividido em duas sessões: seções
> 1 a 3 (acesso, ~40 min), seção 4 (cliente, ~50 min), seção 5 (admin, ~80 min), seções 6 a 9 (~30 min).

**Como usar:** execute na ordem. Marque `[x]` quando o resultado esperado ocorreu. Se não ocorreu, **não marque**; anote na
seção 10 e siga. Use **dados fictícios** enquanto a decisão "dados reais ou fictícios" (PLAN-09) estiver aberta.

**Você vai precisar de:** 1 usuário Master (já criado, ver DEPLOY-RENDER seção 5), 2 e-mails fictícios para Admin e Client,
2 obras de teste (obra A e obra B) e um segundo Client para a obra B (ou o mesmo e-mail em outra janela anônima, ver 4.8).
Use duas janelas: uma normal (Master/Admin) e uma anônima (Client).

**Fora do escopo desta versão (não testar; são pendentes e não falham a aceitação):**
indicadores de qualidade (NCFs, acidentes, checklists), CRUD de categorias, pedidos/NFs de fornecedores,
e-mail e WhatsApp nas notificações, tela de troca de senha do cliente (só pela API) e layout mobile (só desktop, 1440 e 1280).

---

## 1. Saúde do ambiente

| # | Passo | Resultado esperado | OK |
|---|---|---|---|
| 1.1 | Abrir `https://<url-da-api>/healthcheck` no navegador | `{"status":"healthy","database":"connected","version":"1.0.0"}` | [ ] |
| 1.2 | Abrir a URL do front | Tela de login. Cadeado HTTPS. Sem erro vermelho no console | [ ] |
| 1.3 | Recarregar uma rota interna (ex.: `/admin`) depois de logado | A página volta (sem 404 do Render) | [ ] |
| 1.4 | Logar e olhar o rodapé da barra lateral | Mostra **v1.0.0** | [ ] |
| 1.5 | (Plano gratuito) a primeira chamada depois de ociosidade | Pode demorar; depois responde normal. Anotar o tempo | [ ] |

## 2. Login e usuários (perfil Master)

| # | Passo | Resultado esperado | OK |
|---|---|---|---|
| 2.1 | Login com senha errada | Mensagem de credenciais inválidas; não entra | [ ] |
| 2.2 | Login com o Master | Entra na visão admin (`Meus projetos`) | [ ] |
| 2.3 | Menu: **Administração**, trocar a senha do Master (senha atual + nova) | Sucesso. Senha atual errada = mensagem "Senha atual incorreta."; nova fraca ou igual à atual = erro de validação | [ ] |
| 2.4 | Sair e entrar com a senha nova | Entra. A senha antiga não funciona mais | [ ] |
| 2.5 | **Gestão de usuários** > Novo usuário: criar um **Admin** (e-mail fictício, senha forte) | Aparece na lista como Admin, ativo | [ ] |
| 2.6 | Criar um usuário **Client** | Aparece na lista como Client | [ ] |
| 2.7 | Criar usuário com e-mail repetido | Erro de e-mail já cadastrado (409); nada duplicado | [ ] |
| 2.8 | Criar usuário com senha fraca | Erro de validação (400) | [ ] |
| 2.9 | Na linha do Client, abrir o painel **Obras** e vincular à **obra A** (a obra precisa existir: ver 5.1) | O vínculo aparece; desvincular e vincular de novo funciona | [ ] |
| 2.10 | Desativar o Admin e tentar logar com ele | Login recusado (401). Reativar depois | [ ] |
| 2.11 | Tentar desativar o próprio Master | Recusado (409), mensagem clara | [ ] |
| 2.12 | Logar como **Admin**: o item **Gestão de usuários** e **Histórico** não aparecem; abrir `/admin/usuarios` e `/admin/historico` na barra de endereço | Vai para "sem permissão" | [ ] |
| 2.13 | **Troca de senha do Client:** não existe tela (1.0.0). Se quiser validar a API, use `POST /users/me/senha` com o token do Client (corpo `{ senhaAtual, novaSenha }`), sem colar o token em chat | 204; senha atual errada = 400 | [ ] |

> Ordem prática: faça 5.1 (criar obras) logo depois de 2.6 para poder vincular em 2.9.

## 3. Cliente: acesso inicial

Janela anônima, logar como **Client** vinculado à obra A.

| # | Passo | Resultado esperado | OK |
|---|---|---|---|
| 3.1 | Login | Cai em `Minhas obras` (`/cliente`) | [ ] |
| 3.2 | Hub | Mostra **só a obra A** (a obra B não aparece) | [ ] |
| 3.3 | Menu lateral | Dashboard, Cronograma, Fechamento, Financeiro, Contratos, Relatório fotográfico, Relatório mensal, Projetos. **Nada** de Rentabilidade, KPIs, Estoque, Prestadores, Fornecedores, Pipeline, Curva S | [ ] |

## 4. Visão do cliente (SPEC §5, somente leitura)

Pré-requisito: os dados da obra A foram criados na seção 5 (etapas, medição pendente, lançamentos liberados, relatório
publicado, fotos, projeto, notificação). Se preferir, execute a seção 5 antes e volte aqui.

| # | Passo | Resultado esperado | OK |
|---|---|---|---|
| 4.1 | **Dashboard** | 4 cards: Avanço físico, Prazo restante, Custo acumulado, Valor restante; "Avanço por etapa"; gráfico "Custo acumulado, todos os meses". Linguagem simples (sem SPI, CPI, Curva S) | [ ] |
| 4.2 | **Cronograma** | Linha do tempo das etapas, com % concluído. **Sem Curva S** | [ ] |
| 4.3 | **Fechamento**: abrir uma medição pendente | Itens (mão de obra, material) com valores. Botão de aprovar visível só para medição pendente | [ ] |
| 4.4 | Aprovar a medição da obra A (com confirmação) | Status passa a aprovada; o botão some. No admin, a medição aparece aprovada (ver 5.5) | [ ] |
| 4.5 | **Financeiro** | Só os lançamentos que o admin **liberou** (`visivel_cliente`); sem botão de criar/editar/excluir; ícone de anexo baixa o comprovante dos liberados | [ ] |
| 4.6 | **Contratos** | Valor contratado, total pago, saldo e pagamentos. Sem custo real nem margem | [ ] |
| 4.7 | **Relatório fotográfico** (abas Mensal e Etapa) e **Relatório mensal** | Fotos aparecem (carregadas pela API, não por URL pública); relatório mensal mostra **só os publicados**, nunca rascunho | [ ] |
| 4.8 | **Projetos** | Documentos por etapa; Visualizar (PDF/imagem) abre; Baixar baixa o arquivo | [ ] |
| 4.9 | **Sino de notificações** no topo | Mostra a notificação enviada pelo admin (ver 5.12); marcar como lida atualiza o contador | [ ] |
| 4.10 | Em lugar nenhum da visão do cliente existe botão de criar, editar ou excluir (exceto aprovar medição e marcar notificação como lida) | Confirmado em todas as telas acima | [ ] |

### 4.A Tentativas que **devem falhar** (cliente)

| # | Tentativa | Resultado esperado | OK |
|---|---|---|---|
| 4.11 | Digitar na barra de endereço `/admin`, `/admin/obras/<id-da-obra-A>`, `/admin/usuarios` | "Sem permissão" (nada de tela admin) | [ ] |
| 4.12 | Copiar o `id` da **obra B** (pelo admin) e abrir `/cliente/obras/<id-da-obra-B>` e as subrotas (financeiro, medições, projetos) | Sem permissão ou 403/404; **nenhum dado** da obra B | [ ] |
| 4.13 | Com a medição já aprovada, tentar aprovar de novo (se houver botão, ou recarregando) | Não aprova de novo (409 ou botão ausente) | [ ] |
| 4.14 | Tentar baixar o comprovante de um lançamento **não liberado** (se tiver o id, pela API) | Recusado (404/403) | [ ] |
| 4.15 | O Admin/Master tenta aprovar a medição (se houver rota ou botão) | Não é permitido: aprovar é ato do cliente | [ ] |

## 5. Visão admin/master (SPEC §6)

Janela normal, logado como **Master** (depois repita o essencial como **Admin**, ver 5.20).

| # | Passo | Resultado esperado | OK |
|---|---|---|---|
| 5.1 | **Criar obra.** Em `Meus projetos`, clique em **Nova obra** e crie as obras A e B pela tela (nome, endereço, **cliente**, valor contratado, início e previsão de término; o campo **Cliente (nome do contratante)** fica no diálogo, entre Endereço e Valor contratado, é opcional e exige o script `013_obra_cliente_nome.sql` aplicado). Depois confira **Editar** (mudar a situação e reduzir o valor mostra o aviso). O campo Cliente é só um texto informativo: o **vínculo de acesso** do cliente continua sendo feito em Gestão de usuários (2.9), não no formulário da obra. Ver também 5.26 | Obras A e B aparecem em `Meus projetos` com o aviso "Obra criada."; log de auditoria `obra_criada` (e `obra_atualizada` na edição) | [ ] |
| 5.2 | **Gantt editável** da obra A: criar 3 etapas com datas previstas e % concluído; editar uma | Etapas aparecem no Gantt e (para o cliente) no Cronograma | [ ] |
| 5.3 | **Medições** > criar medição com itens (mão de obra, material) | Nasce `pending_approval` | [ ] |
| 5.4 | Tentar emitir NF **antes** da aprovação | Recusado (409), mensagem clara | [ ] |
| 5.5 | Depois da aprovação do cliente (4.4), **Emitir NF** | Status passa a `invoice_issued`. Fluxo completo: pendente, aprovada, NF emitida | [ ] |
| 5.6 | **Financeiro**: criar lançamento com comprovante anexado; marcar um como **liberado ao cliente** e outro **não**; testar ação em lote; editar; excluir (com confirmação) | KPIs internos (custo real) visíveis só aqui; a liberação muda o que o cliente vê (4.5) | [ ] |
| 5.7 | **Contratos**: criar contrato, **registrar pagamento** | Total pago e saldo atualizam; refletem no Contratos do cliente | [ ] |
| 5.8 | **Relatório fotográfico**: criar relatório, enviar fotos, reordenar, editar legenda, excluir uma | Fotos aparecem para o cliente (4.7) | [ ] |
| 5.9 | **Projetos**: enviar um PDF por etapa; renomear; excluir um | Aparece para o cliente (4.8) | [ ] |
| 5.10 | **Relatório ao cliente**: criar **rascunho**, pré-visualizar ("Como o cliente vê"), conferir que o cliente **não** o vê; **publicar**; ver o histórico | Após publicar, o cliente vê (4.7). Editar um publicado é recusado | [ ] |
| 5.11 | Excluir um relatório rascunho | Remove; publicado não pode ser excluído | [ ] |
| 5.12 | **Notificar cliente**: marcar módulos atualizados e enviar | O Client da obra A recebe no sino (4.9). Só notificação no app (sem e-mail/WhatsApp) | [ ] |
| 5.13 | **Fornecedores**: criar, editar, desativar, buscar, filtrar; CNPJ/CPF repetido | Lista funciona; duplicado = 409. (Pedidos/NFs de fornecedor são pendentes) | [ ] |
| 5.14 | **Prestadores** (por obra): criar, editar, excluir | Total contratado da obra bate com a soma dos valores | [ ] |
| 5.15 | **Estoque** (por obra): criar item, entrada, saída, saída maior que o saldo; excluir item com movimentação | Saldo correto; saída acima do saldo = 409; excluir item com movimentação = 409 | [ ] |
| 5.16 | **Pipeline**: criar oportunidade, mover de etapa, excluir | Funil atualiza | [ ] |
| 5.17 | **Próximas ações**: criar, mudar status, excluir; ação com prazo vencido | Marcada como atrasada (calculada pela API) | [ ] |
| 5.18 | **Dashboard admin** da obra e **Comparativo entre obras** | Cards e tabela carregam; aviso de **fórmulas provisórias** visível | [ ] |
| 5.19 | **Cronograma (Curva S)**, **Rentabilidade** e **KPIs** da obra A | Telas carregam com os avisos de fórmulas provisórias e de histórico estimado; valores "n/d" quando não houver dado (nunca 0 enganoso) | [ ] |
| 5.20 | Repetir como **Admin**: 5.2, 5.3, 5.6 e 5.14 | Funcionam. Admin **não** vê Gestão de usuários nem Histórico | [ ] |
| 5.21 | **Histórico** (só Master): filtrar por ação, entidade, usuário, datas e busca | Lista as ações dos passos acima (obra criada, lançamento criado, etc.); dados sensíveis aparecem como "oculto" | [ ] |
| 5.22 | **Administração**: dados da empresa (salvar), equipe (criar, editar, excluir) | Persistem ao recarregar | [ ] |
| 5.23 | **RDO** (diário de obra, por obra; menu "RDO" entre "Gantt editável" e "Medições"; exige o script `012_rdo.sql` aplicado): criar o RDO de um dia (clima da manhã e da tarde, condição, equipe com 2 funções, serviços, ocorrências), **ver** o detalhe, editar, **criar outro no mesmo dia** e **mudar a data de um para a de outro**, filtrar a lista por período e remover um RDO; abrir a mesma obra como Client | Criar e editar persistem e o total de pessoas bate com a equipe (também ao vivo no formulário); dia repetido na mesma obra = mensagem clara no campo Data (409); o filtro respeita o período e recusa data final anterior à inicial; remover pede confirmação e libera a data; **o Client não vê o RDO** (sem item no menu; a rota cai em "Sem permissão"; a API responde 403) | [ ] |
| 5.24 | **PDF consolidado** (como Master ou Admin: abrir a obra, no **Dashboard** clicar em **Gerar relatório consolidado (PDF)** no topo, à direita, ler a confirmação e clicar em **Gerar PDF**; esperar até um minuto; o arquivo baixa sozinho e a janela mostra "PDF gerado e baixado."). Numa obra **com dados** (etapas, medições, contrato com pagamento, relatório mensal **publicado** e um **rascunho**, relatório fotográfico com fotos, projetos e RDOs), como **Master** ou **Admin**, gerar o PDF da obra A e abri-lo. Repetir numa obra **sem nenhum dado** | O arquivo se chama `relatorio-consolidado-<nome-da-obra>-<data>.pdf`. Conferir **seções**: capa (obra, empresa, data de geração), 1 resumo (avanço e valores batem com o dashboard do cliente), 2 etapas, 3 medições (status em português), 4 contratos e pagamentos, 5 relatórios mensais (**só o publicado**, texto simples), 6 relatório fotográfico (**fotos embutidas**; até 60, as demais só como legenda com a nota "N fotos adicionais não incluídas"), 7 projetos e documentos (só a lista), 8 RDO (ordem cronológica; clima, condição, equipe com total e serviços; **ocorrências e observações NÃO aparecem**: use um RDO com ocorrência e observação preenchidas e confirme que esses textos não estão em nenhuma página). Acentos corretos; moeda `R$ 1.234,56`; datas `dd/MM/aaaa`; rodapé "Página X de Y" com o nome da obra em todas as páginas. **Ausência de custo/margem:** nenhuma página mostra custo real, margem, rentabilidade, SPI/CPI nem lançamentos do Financeiro. Obra vazia: PDF válido com "Sem registros." em cada seção. Log de auditoria `relatorio_consolidado_gerado` (só nomes de seção e contagens) | [ ] |
| 5.25 | **PDF consolidado, tentativas que devem falhar:** como **Client**, conferir que o Dashboard/menu da obra **não mostra** o botão de gerar PDF; e (inclusive da própria obra), chamar `GET /obras/{id}/relatorio-consolidado`; sem token; com o id de uma obra inexistente. Gerar o PDF 2 vezes ao mesmo tempo (duas abas, clicando quase juntas) numa obra pesada | Client = **403** sem corpo; sem token = 401; obra inexistente = 404. O serviço gera **1 PDF por vez** (plano de 512 MB): com 2 pedidos simultâneos, o segundo espera 5 s e recebe **429** com `Retry-After: 10` (a tela mostra mensagem para tentar de novo); o serviço **não reinicia** (acompanhar a memória no painel do Render). Uma foto ausente no R2 aparece como "(imagem indisponível)" sem derrubar o PDF. Buscar no PDF (Cmd+F) o texto das ocorrências e observações de um RDO: **zero resultados** | [ ] |
| 5.26 | **Cliente na obra** (exige o script `013_obra_cliente_nome.sql` aplicado). **Onde preencher:** em `Meus projetos`, **Nova obra** (ou **Editar** no card), campo **Cliente (nome do contratante)**; a dica abaixo dele lembra que é só informativo e que o acesso é dado pelo Master em Gestão de usuários. Como Admin ou Master: **criar** a obra A com Cliente "João e Maria Silva" e a obra B **sem** cliente; **editar** a obra A trocando o Cliente por "Construtora Alfa Ltda"; editar de novo **apagando** o campo (limpar); preencher de novo e conferir o **card** da obra em `Meus projetos`; gerar o **PDF consolidado** da obra A (com cliente) e da obra B (sem). Tentar salvar um Cliente com mais de 150 caracteres. Entrar como o **Client vinculado só à obra A** e abrir `Meus projetos` e o dashboard. Entrar como um Client **sem vínculo** com a obra A | O Cliente aparece no card e a edição persiste; apagar o campo remove a linha do card; o campo longo demais é recusado com mensagem no próprio campo (400). Na capa do PDF a linha "Cliente" aparece só na obra A (omitida na B). O Client da obra A vê o nome do cliente **dela** e **não** vê a obra B nem o cliente da B; o Client sem vínculo **não** vê a obra A (preencher o nome dele no campo Cliente **não** dá acesso). O log de auditoria `obra_atualizada` lista `clienteNome` entre os campos, sem o valor | [ ] |

## 6. Verificações cruzadas

| # | Passo | Resultado esperado | OK |
|---|---|---|---|
| 6.1 | Comparar na obra A: **Rentabilidade** (receita, custo real, margem) e **KPIs** (custo real, valor agregado) com o **Dashboard admin** | Os valores de hoje **batem** entre as telas (as fórmulas são provisórias, mas devem ser coerentes entre si). Divergência = anotar as duas telas e os valores | [ ] |
| 6.2 | Somar os lançamentos do Financeiro admin e comparar com o custo real da Rentabilidade | Coerente (mesma base) | [ ] |
| 6.3 | **Cliente sem custo/margem:** como Client, percorrer **todas** as telas (3 a 4.8) olhando só valores | Só valores previstos/contratados. Nenhuma tela mostra "custo real", "margem", SPI/CPI ou Curva S | [ ] |
| 6.4 | **Aba Rede do navegador** (DevTools > Network) como Client: abrir cada tela e inspecionar as respostas JSON | Nenhuma resposta contém campos de custo real, margem, `createdByUserId` ou notas internas. Qualquer ocorrência = **falha de segurança crítica**: anotar o endpoint e parar | [ ] |
| 6.5 | Como Client, na aba Rede, conferir os downloads (fotos, comprovante, projeto) | URLs são da **API** (`<url-da-api>/...`), nunca do bucket do R2 | [ ] |

## 7. Upload (qualquer tela com envio: Financeiro anexo, Fotos, Projetos)

| # | Passo | Resultado esperado | OK |
|---|---|---|---|
| 7.1 | Enviar arquivo válido (PDF ou imagem pequena) | Aceito; baixa de volta idêntico | [ ] |
| 7.2 | Enviar um arquivo de outro tipo **renomeado** para `.pdf` ou `.jpg` | **Recusado** com mensagem de erro; nada aparece na lista | [ ] |
| 7.3 | Enviar arquivo **acima de 10 MB** | **Recusado**; nada aparece na lista | [ ] |
| 7.4 | Enviar extensão não permitida (ex.: `.exe`) | **Recusado** | [ ] |
| 7.5 | Limitação conhecida (CHANGELOG): `.txt` e ZIP renomeado para `.docx/.xlsx` têm checagem fraca | Apenas anotar o comportamento; não é falha da 1.0.0 | [ ] |

## 8. Sessão

| # | Passo | Resultado esperado | OK |
|---|---|---|---|
| 8.1 | Logado, abrir DevTools > Application > Session Storage e **apagar** a sessão; clicar em qualquer tela | Volta ao login (401 tratado); não fica tela em branco | [ ] |
| 8.2 | Abrir uma rota interna **sem estar logado** | Redireciona para o login | [ ] |
| 8.3 | Sair (logout) e usar o botão "voltar" do navegador | Não mostra dados protegidos | [ ] |
| 8.4 | (Opcional, 8 horas depois) usar uma sessão antiga | 401, volta ao login. O JWT dura 8 h e não é renovado | [ ] |

## 9. Fechamento

| # | Passo | Resultado esperado | OK |
|---|---|---|---|
| 9.1 | Rever a seção 10: cada falha tem URL, usuário, horário e `requestId` | Preenchido | [ ] |
| 9.2 | Backup: rodar um `pg_dump` (DEPLOY-RENDER seção 7) e guardar fora do repositório | Arquivo gerado | [ ] |
| 9.3 | Conferir o checklist de segurança da DEPLOY-RENDER seção 7 | Todos marcados | [ ] |
| 9.4 | Decisão do engenheiro: **aceita a 1.0.0?** (anotar data, quem decidiu, pendências combinadas) | Registrado abaixo | [ ] |

---

## 10. Se algo falhar, anote

Para cada falha, uma linha. **Nunca** cole senha, token, URL do banco ou chave aqui.

| Passo | URL da tela | Usuário (e-mail) e perfil | Data e horário | `requestId` (se houver erro 500) | O que aconteceu | O que era esperado |
|---|---|---|---|---|---|---|
|   |   |   |   |   |   |   |
|   |   |   |   |   |   |   |
|   |   |   |   |   |   |   |

**Onde achar o `requestId`:** quando a API devolve erro 500, a tela mostra uma mensagem com um código (`requestId`).
Copie esse código. Para investigar, procure o mesmo `requestId` nos **Logs** do serviço da API no Render (conferir no
painel). Erros 4xx (400, 403, 404, 409) são regras do sistema e **não** trazem `requestId`: anote a mensagem exibida.

**Registro da decisão de aceite**

- Data:
- Participantes:
- Resultado: aceita / aceita com pendências / não aceita
- Pendências combinadas:
