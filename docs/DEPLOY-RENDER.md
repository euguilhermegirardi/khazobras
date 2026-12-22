# Guia de deploy no Render (KhazObras 1.0.0)

Passo a passo para publicar o sistema no Render com a **sua** conta. O assistente não tem acesso ao Render, ao
Cloudflare R2 nem ao banco: todos os passos abaixo são feitos por você. Depois do deploy, use o
[`ACEITACAO-1.0.0.md`](ACEITACAO-1.0.0.md) para validar.

**Regras deste guia**

- Nunca cole URL de banco, senha, `Jwt__Secret` ou chave do R2 em chat, issue, PR, commit ou arquivo versionado.
  Aqui só aparecem **nomes** de variáveis e placeholders como `<...>`.
- Onde o texto diz "(conferir no painel)", o nome do botão, do campo ou do plano depende de uma tela do Render que
  muda com o tempo e não foi verificada por quem escreveu este guia. Na dúvida, vale a documentação oficial
  (render.com/docs).
- Tempo estimado: 1h30 a 2h30 na primeira vez (a maior parte é espera de build e criação da conta do R2).

---

## 1. Visão geral e ordem

Três recursos no Render, mais o bucket no Cloudflare R2 (que já existe se você usa o R2 localmente):

| # | Recurso | Tipo no Render | O que é |
|---|---|---|---|
| 1 | Banco | PostgreSQL | Dados do sistema (23 tabelas, scripts `database/schema/001..013`). |
| 2 | API | Web Service (Docker) | .NET 10, `backend/Dockerfile`. Health check em `/healthcheck`. |
| 3 | Front | Static Site | React + Vite, build estático em `frontend/dist`. |
| - | Arquivos | Cloudflare R2 (fora do Render) | Bucket privado; só a API fala com ele. |

**Ordem** (cada passo depende do anterior):

1. Criar o Postgres e aplicar os scripts (seção 2).
2. Criar o Web Service da API, sem `Cors__AllowedOrigins__0` ainda, para descobrir a URL da API (seção 3).
3. Criar o Static Site com `VITE_API_URL` apontando para a API; anotar a URL do front (seção 4).
4. Voltar na API, preencher `Cors__AllowedOrigins__0` com a URL exata do front e refazer o deploy da API.
5. Criar o primeiro Master (seção 5) e rodar o roteiro de aceitação.

Mantenha banco, API e (se houver escolha) o front na **mesma região**, para a conexão interna funcionar e a latência
ser baixa (conferir no painel).

---

## 2. Postgres no Render

### 2.1 Criar

1. No painel do Render: **New** > **PostgreSQL**.
2. Nome livre (ex.: `khazobras-db`), banco e usuário podem ficar com o padrão sugerido.
3. **Versão: 16**, a mesma do desenvolvimento local (README). Se o painel não oferecer a 16, escolha a mais próxima e
   avise: o sistema só foi exercitado na 16 (conferir no painel).
4. Plano: veja a seção 7 (backups). O plano gratuito costuma ter prazo de validade e não tem backup (conferir no painel).

### 2.2 Duas URLs de conexão

Na página do banco, o Render mostra (conferir no painel):

- **Internal Database URL**: só funciona de dentro do Render, **na mesma região**. É a que a API usa.
- **External Database URL**: funciona da sua máquina (para `psql` e para o `ResetMasterPassword`). Exige TLS e pode
  exigir liberar seu IP na lista de acesso do banco (conferir no painel).

As duas vêm no formato `postgresql://<usuario>:<senha>@<host>/<banco>`. **A API não aceita esse formato.** O Npgsql lê
`ConnectionStrings__Postgres` no formato de pares chave=valor:

```text
Host=<host>;Port=5432;Database=<banco>;Username=<usuario>;Password=<senha>
```

- Para a **API** (URL interna), use o host da URL interna.
- Para o **`ResetMasterPassword` da sua máquina** (URL externa), use o host da URL externa e acrescente
  `;SSL Mode=Require` (se o certificado for recusado, acrescente também `;Trust Server Certificate=true`, ver seção 8).
- Se a senha tiver `;` ou aspas, envolva o valor da senha em aspas duplas na string.

### 2.3 Aplicar o schema (001 a 013, na ordem)

Pré-requisito: `psql` instalado na sua máquina (no macOS, `brew install libpq` ou `postgresql@16`).

Guarde a URL **externa** só na sessão do terminal, sem ecoar na tela e sem gravar em arquivo:

```bash
read -rs DATABASE_URL    # cole a External Database URL e tecle Enter
export DATABASE_URL
```

Na raiz do repositório, aplique cada script em uma transação (se um falhar, nada dele fica pela metade):

```bash
for f in database/schema/0*.sql; do echo "== $f"; psql "$DATABASE_URL" -v ON_ERROR_STOP=1 --single-transaction -f "$f" || break; done
```

O glob `0*.sql` já ordena `001` a `013`. Os scripts **não são idempotentes** (`CREATE TYPE`, `CREATE TABLE`):
**não rode de novo** um script que já foi aplicado e nunca edite um script aplicado. Se o `for` parou num erro, corrija a
causa e rode apenas os scripts que faltam, a partir do que falhou.

O `001` executa `CREATE EXTENSION "uuid-ossp"`. Se o Render recusar por permissão, o erro aparece ali (conferir no
painel / documentação do Render sobre extensões).

### 2.4 Conferir

```bash
psql "$DATABASE_URL" -c "\dt"
```

```bash
psql "$DATABASE_URL" -c "SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE';"
```

Esperado: lista de tabelas e contagem **23** (as 22 do SPEC §9 mais a tabela `rdo`, do script 012). Se a contagem diferir, compare com `\dt` antes de seguir.
Ao terminar a sessão: `unset DATABASE_URL`.

---

## 3. API (Web Service)

### 3.1 Docker ou runtime nativo?

O repositório **não tinha `Dockerfile`**. O Render não tem runtime .NET nativo na lista padrão de linguagens (conferir
no painel), então o caminho mais simples e reproduzível é Docker. Foram adicionados para isso:

- `backend/Dockerfile`: multi-stage, `mcr.microsoft.com/dotnet/sdk:10.0` (build) e `mcr.microsoft.com/dotnet/aspnet:10.0`
  (execução), publica `src/KhazObras.Api`, roda como usuário sem privilégios e **sem segredos**.
- `backend/.dockerignore`: deixa fora `bin/`, `obj/`, `appsettings.Development.json`, `tests/` e `tools/`.

**Revise os dois arquivos antes de publicar.** Eles não foram compilados no ambiente onde foram escritos (não há Docker
nem `dotnet` lá): o primeiro build no Render é o teste. Se falhar, o log do build mostra o passo.

**PDF consolidado (QuestPDF): fontes e bibliotecas no Docker.** O QuestPDF usa o SkiaSharp, que no Linux precisa de
`libfontconfig1` e de fontes do sistema. O `backend/Dockerfile` ganhou uma camada própria na imagem de execução (antes de
`USER app`): `apt-get update`, `apt-get install -y --no-install-recommends libfontconfig1 fonts-liberation` e limpeza das listas.
O PDF usa a fonte padrão do QuestPDF (Lato, embutida no pacote; os acentos do português renderizam), então as fontes do sistema
são só uma rede de segurança. **O Dockerfile continua nunca compilado**: o primeiro build no Render é o teste; se o PDF falhar com
erro de biblioteca nativa (`libfontconfig`, `libSkiaSharp`), o log da requisição mostra qual faltou.

**PDF consolidado: licença, memória e tempo.**

- **Licença:** QuestPDF Community (grátis abaixo de US$ 1 milhão por ano de faturamento); o dono confirma que se aplica (CHANGELOG).
- **Memória do plano:** a geração mantém as imagens em RAM (teto de 4 MB por foto e 80 MB por geração; 1 geração por vez,
  então ~80 MB de fotos no pior caso, mais a decodificação e o PDF). O plano gratuito/Starter do Render (512 MB, conferir no painel)
  é **apertado** para uma obra com 60 fotos grandes: se o serviço for reiniciado por falta de memória (OOM) ao gerar, suba de plano
  ou reduza `MaxBytesTotalFotos`/`MaxGeracoesSimultaneas` em `RelatorioConsolidadoLimites`. Acompanhe o gráfico de memória do
  serviço na primeira geração real.
- **Conta da decodificação (estimativa, nunca medida):** uma imagem decodificada ocupa largura x altura x 4 bytes. O PDF só embute
  fotos de até **25 megapixels e 10.000 px de lado** (GIF nunca; fora disso vira "(imagem indisponível)"): 25 MP = **100 MB por
  foto** (uma câmera de 24 MP, 6000x4000, ocupa ~96 MB). Com **2 gerações simultâneas**, o pico de decodificação é de ~200 MB se cada
  geração tiver uma foto decodificada por vez (mais, se a biblioteca mantiver várias decodificadas ao mesmo tempo), somado a até
  ~160 MB de bytes comprimidos (2 x 80 MB) e a ~100 a 150 MB do próprio .NET: **perto do teto de 512 MB**.
  **Pior caso:** um JPEG progressivo (ou 4:4:4/CMYK) de 25 MP guarda também os coeficientes da imagem inteira (cerca de
  2 bytes por pixel por componente), então uma única foto assim pode chegar a **250 a 300 MB** decodificada (segundo a
  revisão de segurança; estimativa, nunca medida).
- **Decisão do dono (21/12/2026): `MaxGeracoesSimultaneas = 1` é o padrão do código**, pensado para planos de 512 MB. Se a memória
  ainda estourar, baixe `MaxPixelsFoto`. Em plano maior, dá para subir para 2.
- **Onde ajustar:** `backend/src/KhazObras.Application/Relatorios/RelatorioConsolidadoLimites.cs` (a segunda pessoa que pedir
  enquanto uma geração roda recebe 429 com `Retry-After`); também dá para baixar `MaxPixelsFoto` (hoje 25_000_000) ou `MaxBytesTotalFotos`.
- **O que monitorar no Render na primeira geração real:** (1) o gráfico de **memória** do serviço durante a geração, com uma obra
  de ~60 fotos; (2) os **eventos do serviço** por reinícios com "Out of memory"; (3) no log, os avisos "foto(s) sem imagem" e
  "passou do tempo máximo"; (4) as respostas **504** (passou de 60 s) e **429** (já há gerações em andamento).
- **Tempo:** a API corta a geração em 60 s (resposta 504). O Render também tem um limite próprio de tempo de resposta por requisição
  (conferir no painel); 60 s costuma caber. Um serviço do plano gratuito que estava dormindo leva dezenas de segundos para acordar:
  gere o PDF com o serviço já acordado (`/healthcheck`).
- **429:** com 1 PDF em geração, o pedido seguinte espera 5 s e recebe 429 com `Retry-After: 10`.

**Como a porta é lida.** O `Program.cs` não define porta nem `UseUrls`: o ASP.NET usa `ASPNETCORE_URLS`. O Render
informa a porta na variável `PORT` e exige escutar em `0.0.0.0` (conferir no painel: o padrão costuma ser 10000). Por isso o
`ENTRYPOINT` do Dockerfile monta `ASPNETCORE_URLS=http://0.0.0.0:${PORT:-8080}` na hora de subir. **Nenhuma mudança em
`Program.cs` foi necessária.**

**HTTPS.** O Render termina o TLS e fala HTTP com o container. O `Program.cs` chama `UseHttpsRedirection()`, mas sem
porta HTTPS configurada o ASP.NET apenas registra um aviso e não redireciona. É inofensivo; o HTTPS para o usuário vem do
Render.

### 3.2 Criar o serviço

1. **New** > **Web Service** > conectar o repositório do GitHub (branch `main` depois do merge deste PR).
2. **Language/Runtime: Docker.** **Root Directory: `backend`.** **Dockerfile Path: `./Dockerfile`** (relativo ao Root
   Directory; conferir no painel).
3. **Region:** a mesma do banco.
4. **Health Check Path:** `/healthcheck`.
5. Plano: ver seção 8 sobre o plano gratuito dormir.
6. **Environment Variables:** a tabela abaixo.

### 3.3 Variáveis de ambiente da API (só nomes)

| Variável | De onde vem o valor |
|---|---|
| `ConnectionStrings__Postgres` | Formato `Host=...;Port=5432;Database=...;Username=...;Password=...` montado com a **URL interna** do Postgres (seção 2.2). |
| `Jwt__Secret` | Você gera (abaixo). Mínimo 32 caracteres; use 64+. Nunca reutilize o de desenvolvimento. |
| `Jwt__Issuer` | Texto não secreto à sua escolha (ex.: `KhazObras`). Obrigatório. |
| `Jwt__Audience` | Texto não secreto à sua escolha (ex.: `KhazObras.Frontend`). Obrigatório. |
| `R2__Endpoint` | Painel da Cloudflare, R2 > seu bucket > detalhes (`https://<id-da-conta>.r2.cloudflarestorage.com`). |
| `R2__BucketName` | Nome do bucket. |
| `R2__AccessKey` | ID da chave criada em R2 > **Manage R2 API Tokens** (seção 6). |
| `R2__SecretKey` | Segredo dessa mesma chave (a Cloudflare mostra uma vez só). |
| `Cors__AllowedOrigins__0` | URL **exata** do front, com `https://`, **sem barra final** e sem caminho. Preencha depois da seção 4. |

Não defina `ASPNETCORE_ENVIRONMENT` (a imagem já usa `Production`) e **não** crie `appsettings.Development.json` no
servidor. Sem `Cors__AllowedOrigins__0` em produção a lista fica vazia e **nenhuma origem** é liberada (o navegador
bloqueia o front), o que é o comportamento seguro.

Gerar um `Jwt__Secret` forte localmente (não grave a saída em arquivo; copie direto para o painel):

```bash
openssl rand -base64 48
```

A API **não sobe** (ou não valida tokens) se `Jwt__Secret`, `Jwt__Issuer` ou `Jwt__Audience` faltarem, e os
serviços de R2 lançam erro de configuração se alguma `R2__*` faltar.

### 3.4 Conferir a API

Depois do deploy, abra `https://<url-da-api>/healthcheck` no navegador. Esperado:

```json
{"status":"healthy","database":"connected","version":"1.0.0"}
```

A `version` vem do `<Version>` de `KhazObras.Api.csproj`. `database: connected` prova que a connection string interna
funciona. Resposta 500 com "Banco de dados indisponível" = connection string errada ou banco em outra região.

---

## 4. Front (Static Site)

1. **New** > **Static Site**, mesmo repositório.
2. **Root Directory:** `frontend`.
3. **Build Command:** `npm ci && npm run build` (o `build` roda `tsc -b && vite build`).
4. **Publish Directory:** `dist`.
5. **Node:** o `package.json` aceita `>=20.19.0 <23` (o repo usa Node 22, há `.nvmrc`). Se o build do Render usar um Node
   fora dessa faixa, defina a variável `NODE_VERSION` = `22` (conferir no painel).
6. **Environment Variables:** só uma, `VITE_API_URL` = URL da API (ex.: `https://<servico-da-api>.onrender.com`), **sem
   barra final**. Ela é embutida no bundle **durante o build**: se mudar depois, é preciso **refazer o deploy do front**.
   Nunca coloque segredo em variável `VITE_*` (vai para o bundle público).
7. **Regra de rewrite (obrigatória).** O front usa `BrowserRouter`: abrir ou recarregar `/admin/obras/...` direto pede um
   caminho que não existe como arquivo. Em **Redirects/Rewrites** (conferir no painel) crie:
   - Source: `/*`
   - Destination: `/index.html`
   - Action: **Rewrite** (não Redirect)

Anote a URL do front. Volte à API, preencha `Cors__AllowedOrigins__0` com ela e **refaça o deploy da API**
(variável nova só vale após novo deploy ou reinício; conferir no painel).

Teste: abra a URL do front; a tela de login deve aparecer e o rodapé da barra lateral (depois do login) mostra
"v1.0.0".

---

## 5. Primeiro Master, fora do git

O repositório não tem seed de usuário e nenhum hash de senha é versionado. A ferramenta
`backend/tools/ResetMasterPassword` tem dois modos: `--criar` cria o **primeiro** Master (só quando o banco não tem
nenhum) e, sem `--criar`, **redefine a senha** de um Master que já existe.

**Passo 1: criar o primeiro Master**, da sua máquina, apontando para o banco do Render. Precisa do SDK .NET 10 local e
de um terminal interativo (a senha é digitada sem aparecer, duas vezes). Rode **a partir da pasta `backend/`**:

```bash
read -rs ConnectionStrings__Postgres    # cole a string no formato chave=valor com a URL EXTERNA + SSL Mode=Require
export ConnectionStrings__Postgres
```

```bash
dotnet run --project tools/ResetMasterPassword -- --criar --nome "<seu nome>" --email "<seu e-mail>"
```

O que a ferramenta faz e garante:

- Lê a connection string **somente** da variável `ConnectionStrings__Postgres` (nenhum `appsettings` entra neste modo).
- **Só cria se não existir nenhum Master** (ativo ou não). Se existir, recusa e manda usar o reset (Passo 1b).
- A senha **nunca vai por argumento** (vazaria no histórico do shell): é digitada sem eco e confirmada, e precisa
  seguir as mesmas regras do sistema (mínimo 8 caracteres, maiúscula, minúscula e número). Sem terminal interativo
  (ex.: script), defina a variável `MASTER_SENHA` (use `read -rs MASTER_SENHA; export MASTER_SENHA` e depois
  `unset MASTER_SENHA`).
- Valida nome (até 150 caracteres) e e-mail (formato, até 255) com o mesmo validador da tela Gestão de usuários, grava
  o hash com o **mesmo hasher do login** e cria o usuário `master` ativo.
- Não imprime senha nem hash. Erros saem em português, com código de saída diferente de zero e sem stack trace.
- Não grava log de auditoria (o reset também não grava: a ferramenta fala direto com o banco).

Depois, limpe a sessão:

```bash
unset ConnectionStrings__Postgres
```

```bash
unset DATABASE_URL
```

**Passo 1b (só se precisar trocar a senha de um Master existente):** defina de novo a `ConnectionStrings__Postgres`
(`read -rs ConnectionStrings__Postgres` e `export ConnectionStrings__Postgres`, como no Passo 1), porque o `unset` acima a
removeu e, sem ela, o reset cai no banco local. Depois rode:

```bash
dotnet run --project tools/ResetMasterPassword -- <e-mail do Master>
```

Nesse modo, se existir `appsettings.Development.json` ele é lido primeiro e a variável de ambiente prevalece; confira na
saída ("Master: ...") que o e-mail é o do banco do Render, não o do banco local.

**Alternativa, só se a ferramenta falhar** (por exemplo, sem SDK .NET): criar a linha com senha provisória inutilizável
por SQL (com `DATABASE_URL` da seção 2.3 na sessão) e depois definir a senha com o reset (Passo 1b):

```bash
psql "$DATABASE_URL" -c "INSERT INTO users (name, email, password_hash, role) VALUES ('<seu nome>', '<seu e-mail>', 'pendente-redefinir', 'master');"
```

O texto `pendente-redefinir` não é um hash válido: ninguém consegue logar com ele. Os demais campos (id, `is_active`,
datas) usam o padrão da tabela.

**Passo 2: trocar a senha no primeiro acesso.** Entre no front com o Master e troque a senha em **Administração**
(a tela chama `POST /users/me/senha`, que exige a senha atual). Use uma senha longa e única, guardada em gerenciador de
senhas. Não use a senha que usa em desenvolvimento.

Daí em diante, os demais usuários (Admin, Client) são criados pela tela **Gestão de usuários** (somente Master).

---

## 6. Cloudflare R2

- **Bucket privado.** Não ative acesso público nem domínio público (`r2.dev`). O código nunca entrega URL do bucket:
  downloads passam pela API autenticada (CLAUDE.md, regra 8).
- **CORS do bucket: não é necessário.** Conferido no código: o upload e o download passam pela API; o
  `R2StorageService` (AWS SDK no servidor) fala com o R2 e **não há URL pré-assinada** que o navegador use. O navegador só
  fala com a API.
- **Chave com permissão mínima.** Em R2 > **Manage R2 API Tokens**, crie um token com permissão de **Object Read &
  Write** **restrito a este bucket** (não use token de administrador da conta; nomes exatos no painel da Cloudflare,
  conferir). Copie `Access Key ID` e `Secret Access Key` direto para as variáveis `R2__AccessKey` e `R2__SecretKey`.
- Use um bucket **de produção separado** do bucket de desenvolvimento.
- A `R2__Endpoint` é o endpoint S3 da conta (`https://<id-da-conta>.r2.cloudflarestorage.com`), sem o nome do bucket no
  caminho.

---

## 7. Checklist de segurança pós-deploy

- [ ] O front e a API abrem por **HTTPS** (cadeado). Nenhum recurso HTTP misturado.
- [ ] `Cors__AllowedOrigins__0` é a origem **exata** do front (esquema + host, sem barra, sem `*`). Teste: de outra
      origem, a chamada à API é bloqueada pelo navegador.
- [ ] `GET /healthcheck` anônimo devolve só `status`, `database` e `version`. Nada de string de conexão, nomes de
      servidor ou stack trace.
- [ ] `GET /openapi/v1.json` responde **404** em produção (anônimo). O `MapOpenApi()` só roda em `Development`, e o
      `Dockerfile` já fixa `ASPNETCORE_ENVIRONMENT=Production` (não defina `Development` no Render). Teste:
      `curl -s -o /dev/null -w "%{http_code}" https://<sua-api>/openapi/v1.json` deve imprimir `404`.
- [ ] Nenhum `appsettings.Development.json` no servidor (a imagem o exclui pelo `.dockerignore`).
- [ ] Segredos **só** em variáveis de ambiente do Render. `git log -p` e o código não contêm chave, senha ou hash.
- [ ] `Jwt__Secret` de produção é diferente do de desenvolvimento e tem 64+ caracteres.
- [ ] Bucket R2 privado e token com permissão mínima (seção 6).
- [ ] Senha do Master trocada e guardada em gerenciador de senhas.
- [ ] Limitações aceitas na 1.0.0 (CHANGELOG): sem limite de tentativas no login e em `/users/me/senha`; JWT de 8 h sem
      revogação; trocar a senha não derruba tokens já emitidos.
- [ ] **Backups.** O que o plano do Render oferece (backup automático, restauração a um ponto no tempo, retenção) depende
      do plano e muda: **conferir no painel**. O plano gratuito, em geral, não oferece backup e tem prazo de validade.
      Independentemente do plano, faça `pg_dump` periódico por sua conta (semanal e antes de cada atualização), da sua
      máquina, e guarde o arquivo fora do repositório e criptografado, pois contém dados sensíveis:

```bash
pg_dump "$DATABASE_URL" --format=custom --file=<arquivo-de-backup>.dump
```

  Para restaurar: `pg_restore --dbname=<url-do-banco-destino> <arquivo-de-backup>.dump` (teste a restauração uma vez,
  num banco descartável). Os arquivos no R2 **não** estão no `pg_dump`; o R2 tem versionamento próprio (conferir no
  painel da Cloudflare) ou use uma cópia periódica do bucket.

---

## 8. Problemas comuns

| Sintoma | Causa provável | O que fazer |
|---|---|---|
| Login/listas falham; no console do navegador aparece erro de CORS | `Cors__AllowedOrigins__0` ausente, com barra final, `http` em vez de `https`, ou URL de outro serviço | Ajuste para a origem exata do front e refaça o deploy da API. |
| Abrir ou recarregar `/admin/...` dá **404** (mas a raiz funciona) | Falta o rewrite `/*` > `/index.html` no Static Site | Crie a regra como **Rewrite** (seção 4, item 7). |
| Front chama `localhost` ou a URL errada da API | `VITE_API_URL` errada ou definida depois do build | Corrija a variável e **refaça o deploy do front** (é embutida no build). |
| Primeira resposta demora dezenas de segundos | Plano gratuito do Web Service "dorme" por inatividade (conferir no painel) | Esperar a primeira chamada; para uso real, plano pago. |
| `/healthcheck` devolve 500 "Banco de dados indisponível" | `ConnectionStrings__Postgres` no formato de URL em vez de chave=valor; host interno em outra região; senha errada | Seção 2.2; confira o log do serviço. |
| API não sobe e o log cita configuração (`R2:...` ou JWT) | Variável obrigatória ausente | Confira a tabela da seção 3.3. |
| Build do front falha em `tsc` ou `npm ci` | Node fora da faixa suportada | Defina `NODE_VERSION=22` (seção 4). |
| `ResetMasterPassword` não conecta | URL interna usada da sua máquina; falta `SSL Mode=Require`; IP não liberado | Use a URL **externa**, acrescente `SSL Mode=Require` e, se o certificado for recusado, `Trust Server Certificate=true` (aceitável só para esta ferramenta, uma vez); confira a liberação de IP (conferir no painel). |
| `ResetMasterPassword`: "Nenhum usuario Master encontrado" | Banco sem Master (rodou o reset em vez do `--criar`) | Passo 1 da seção 5 (`--criar`). |
| `ResetMasterPassword --criar`: "Ja existe um usuario Master" | O banco já tem Master | Use o reset (Passo 1b); confira se a string aponta para o banco certo. |
| Tela mostra erro 500 com um código | Exceção na API; a resposta traz `{ requestId, message }` | Copie o `requestId`, procure-o nos **Logs** do serviço da API no Render e anote-o no roteiro de aceitação. |
| Upload falha com erro de armazenamento | `R2__*` errada, token sem permissão no bucket ou endpoint com o bucket no caminho | Confira a seção 6 e o log da API. |

---

## 9. O que o assistente não consegue fazer daqui

Só você pode: criar a conta e os recursos no Render; ver ou copiar as URLs de conexão; criar o token e o bucket no R2;
preencher as variáveis de ambiente; rodar `psql`, `pg_dump` e o `ResetMasterPassword` contra o banco do Render; escolher
o plano (e, com ele, backup e "dormir"); configurar domínio próprio; e conferir no painel tudo o que este guia marca
como "(conferir no painel)". O assistente também não compilou o `Dockerfile` nem rodou `dotnet build` neste ambiente.
Se algo falhar, mande o **trecho do log sem segredos** e o `requestId`, nunca a URL do banco nem as chaves.

---

## Propostas de mudança de código

1. ~~**Criar o primeiro Master sem SQL manual.**~~ **Feito** (`chore/deploy-seguranca`): modo `--criar` em
   `backend/tools/ResetMasterPassword` (seção 5); lógica em `PrimeiroMasterService` (Application), testada em
   `Security.Tests/PrimeiroMasterServiceTests.cs`. O `INSERT` manual ficou só como alternativa.
2. ~~**Restringir `MapOpenApi()` a `Development`**~~ **Feito** (`chore/deploy-seguranca`): `Program.cs` só mapeia o
   documento em `Development`; teste em `Security.Tests/Http/OpenApiAmbienteTests.cs`.
3. **Aceitar `DATABASE_URL`/URL `postgresql://`** na `NpgsqlConnectionFactory` (converter para chave=valor), para colar a
   URL do Render sem montar a string à mão. Conveniência, não segurança.
4. **Encaminhar cabeçalhos do proxy** (`UseForwardedHeaders`) se um dia o IP real do cliente for necessário (log,
   limite de tentativas no login). Hoje não é usado.
