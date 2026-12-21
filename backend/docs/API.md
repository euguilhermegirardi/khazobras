# API KhazObras — Documentação Completa

**Stack:** .NET 10 | ASP.NET Core Minimal APIs | PostgreSQL 16 | Dapper | Cloudflare R2

**Base URL (Produção):** `https://khazobras.example.com/api` *(será atualizada)*  
**Base URL (Local):** `http://localhost:5285`

**Documentação OpenAPI:** `/openapi/v1.json`, **somente em desenvolvimento** (`ASPNETCORE_ENVIRONMENT=Development`). Em
produção a rota responde 404. Não há Swagger UI nem Scalar, só o documento JSON.

---

## Índice

1. [Autenticação](#autenticação)
2. [Modelos de Resposta](#modelos-de-resposta)
3. [Módulo Auth](#módulo-auth)
4. [Módulo Usuários](#módulo-usuários)
5. [Módulo Obras](#módulo-obras)
6. [Módulo Etapas](#módulo-etapas)
7. [Módulo Medições](#módulo-medições)
   - 7b. [Módulo Contratos e Pagamentos](#módulo-contratos-e-pagamentos)
   - 7c. [Módulo Dashboard do Cliente](#módulo-dashboard-do-cliente)
   - 7d. [Módulo Dashboard Admin](#módulo-dashboard-admin) (custo real e margem: só Admin/Master; comparativo entre obras)
   - 7e. [Módulo Curva S](#módulo-curva-s) (só Admin/Master; real estimado, fórmulas provisórias)
   - 7f. [Módulo Rentabilidade](#módulo-rentabilidade) (custo real e margem por obra: só Admin/Master; fórmulas provisórias)
   - 7g. [Módulo KPIs](#módulo-kpis) (SPI/CPI, prazo e custo por obra: só Admin/Master; fórmulas provisórias; qualidade fora do escopo)
8. [Módulo Financeiro](#módulo-financeiro)
9. [Módulo Relatórios Fotográficos](#módulo-relatórios-fotográficos)
10. [Módulo Relatórios Mensais](#módulo-relatórios-mensais)
11. [Módulo Projetos/Documentos](#módulo-projetosdocumentos)
12. [Módulo Fornecedores](#módulo-fornecedores)
13. [Módulo Prestadores](#módulo-prestadores)
14. [Módulo Estoque](#módulo-estoque)
    - 14b. [Módulo Próximas ações](#módulo-próximas-ações)
    - 14c. [Módulo RDO](#módulo-rdo) (diário de obra: só Admin/Master; o cliente não vê)
    - 14d. [Módulo Relatório consolidado (PDF)](#módulo-relatório-consolidado-pdf) (PDF final da obra: só Admin/Master; nunca traz custo real nem margem)
15. [Módulo Pipeline](#módulo-pipeline)
16. [Módulo Notificações](#módulo-notificações)
16b. [Módulo Administração](#módulo-administração) (empresa e equipe; troca da própria senha em [Usuários](#módulo-usuários))
17. [Módulo Auditoria](#módulo-auditoria)
18. [Codes de Erro](#codes-de-erro)

---

## Autenticação

Todos os endpoints (exceto `/healthcheck` e `/auth/login`) requerem autenticação JWT.

### Header de Autenticação
```
Authorization: Bearer <jwt_token>
```

### Roles (Papéis de Acesso)
- **Master**: Acesso completo (criação de usuários, auditoria, todas as obras)
- **Admin**: Gestão administrativa (obras, aprovações, internals)
- **Client**: Leitura e ações limitadas (próprias obras, aprovação de medições)

---

## Modelos de Resposta

### Resposta Paginada
```json
{
  "totalItems": 100,
  "pageIndex": 0,
  "pageSize": 10,
  "items": [...]
}
```

### Erro (HTTP 400, 403, 404, 500)
```json
{
  "type": "https://tools.ietf.org/html/rfc9110#section-15.5.5",
  "title": "One or more validation errors occurred.",
  "status": 400,
  "detail": "...",
  "requestId": "0HMVJ8LGVJ0G5:00000001"
}
```

### Status de Transição
Alguns recursos possuem máquinas de estado:
- **Medição:** `pending_approval` → `approved` → `invoice_issued`
- **Relatório Mensal:** `draft` → `published`

---

## Módulo Auth

### 1. Login
**POST** `/auth/login`

Autentica usuário e retorna JWT token com 8h de expiração.

**Request:**
```bash
curl -X POST http://localhost:5285/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "user@example.com",
    "password": "senha123"
  }'
```

**Response (200 OK):**
```json
{
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "expiresAt": "2026-10-12T18:00:00Z",
  "userId": "550e8400-e29b-41d4-a716-446655440000",
  "name": "João Silva",
  "email": "joao@example.com",
  "role": "Client"
}
```

**Response (401 Unauthorized):** Credenciais inválidas

---

## Módulo Usuários

### 1. Criar Usuário
**POST** `/users`

Cria novo usuário (somente Master). Roles disponíveis: Master, Admin, Client.

**Autorização:** Master

**Request:**
```bash
curl -X POST http://localhost:5285/users \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Maria Silva",
    "email": "maria@example.com",
    "password": "senha_segura_123",
    "role": "Admin"
  }'
```

**Response (201 Created):**
```json
{
  "id": "550e8400-e29b-41d4-a716-446655440001",
  "name": "Maria Silva",
  "email": "maria@example.com",
  "role": "Admin",
  "isActive": true,
  "createdAt": "2026-10-12T10:00:00Z"
}
```

### 2. Listar Usuários
**GET** `/users`

Lista todos os usuários (somente Master).

**Autorização:** Master

**Request:**
```bash
curl -X GET http://localhost:5285/users \
  -H "Authorization: Bearer <token>"
```

**Response (200 OK):**
```json
[
  {
    "id": "550e8400-e29b-41d4-a716-446655440000",
    "name": "João Silva",
    "email": "joao@example.com",
    "role": "Client",
    "isActive": true,
    "createdAt": "2026-10-01T10:00:00Z"
  }
]
```

### 3. Obter Dados do Usuário Autenticado
**GET** `/users/me`

Retorna dados do usuário autenticado.

**Autorização:** Qualquer usuário autenticado

**Request:**
```bash
curl -X GET http://localhost:5285/users/me \
  -H "Authorization: Bearer <token>"
```

**Response (200 OK):**
```json
{
  "id": "550e8400-e29b-41d4-a716-446655440000",
  "name": "João Silva",
  "email": "joao@example.com",
  "role": "Client",
  "isActive": true,
  "createdAt": "2026-10-01T10:00:00Z"
}
```

### 4. Vincular Usuário a Obra
**POST** `/users/{userId}/obras/{obraId}`

Vincula usuário a uma obra (somente Master).

**Autorização:** Master

**Request:**
```bash
curl -X POST http://localhost:5285/users/550e8400-e29b-41d4-a716-446655440000/obras/660e8400-e29b-41d4-a716-446655440000 \
  -H "Authorization: Bearer <token>"
```

**Response (204 No Content):** vínculo criado. Repetir a chamada também devolve 204 e não duplica (nem audita de novo).

**Erros:** 401 sem token; 403 (Admin/Client); **404** se o usuário **ou** a obra não existir.

Auditoria: `usuario_vinculado_obra` (entidade `user`, `detalhes` = `{"obraId": "..."}`).

### 5. Desvincular Usuário de Obra
**DELETE** `/users/{userId}/obras/{obraId}`

Remove o vínculo (somente Master).

**Autorização:** Master

**Response (204 No Content):** vínculo removido.

**Erros:** 401; 403; **404** se o vínculo não existir (inclui usuário ou obra inexistentes e repetir a chamada).

Auditoria: `usuario_desvinculado_obra`.

### 6. Detalhe do Usuário
**GET** `/users/{id}`

Dados do usuário e as obras vinculadas (somente Master). Nunca devolve hash de senha; a obra traz só `id` e `nome` (sem valores financeiros).

**Autorização:** Master

**Response (200 OK):**
```json
{
  "id": "550e8400-e29b-41d4-a716-446655440000",
  "name": "João Silva",
  "email": "joao@example.com",
  "role": "Client",
  "isActive": true,
  "createdAt": "2026-10-01T10:00:00Z",
  "obras": [
    { "id": "660e8400-e29b-41d4-a716-446655440000", "nome": "Residência João Silva" }
  ]
}
```
`obras` vem ordenada por nome (vazia se não houver vínculo).

**Erros:** 401; 403; **404** se o usuário não existir.

### 7. Desativar / Reativar Usuário
**PATCH** `/users/{id}/ativo`

Liga ou desliga o login do usuário (somente Master). Escolhido um único endpoint com corpo, no mesmo estilo de `PATCH .../visibilidade`.

**Autorização:** Master

**Request:**
```json
{ "isActive": false }
```
`isActive` é obrigatório (corpo `{}` = 400; não assume `false`).

**Response (204 No Content):** sem corpo. Idempotente: pedir o estado em que o usuário já está devolve 204, sem alterar nada e sem nova auditoria.

**Erros:**
| Status | Quando |
|---|---|
| 401 / 403 | sem token / não é Master |
| 404 | usuário não existe |
| 400 | corpo sem `isActive` (ProblemDetails de validação) |
| **409** | desativar **a si mesmo**, ou desativar o **último Master ativo** (corpo `{ "message": "..." }`) |

Escolha do 409 (e não 400): o corpo é válido, o que bloqueia é o estado atual do sistema.

Efeito no login: `POST /auth/login` de usuário inativo devolve **401**, igual a senha errada (não revela o motivo). **Token já emitido não é revogado**: continua valendo até expirar (8h; lacuna aceita no V1). Reativar libera o login de novo.

Auditoria: `usuario_desativado` / `usuario_reativado` (entidade `user`, `entidadeId` = usuário alterado), gravada logo depois da escrita (fora da transação, como os demais módulos).

### 8. Trocar a própria senha
**POST** `/users/me/senha`

**Autorização:** qualquer usuário autenticado (Client, Admin ou Master; **confirmada pelo usuário** que o Client pode trocar a própria senha, sempre com a senha atual; a tela do cliente não existe na 1.0.0, só a API). Só altera **a própria senha**: o usuário é sempre o dono do token. O corpo não tem campo de usuário e qualquer `userId`/`id`/`email` enviado nele é ignorado.

**Request:**
```json
{ "senhaAtual": "Senha1234", "novaSenha": "NovaSenha567" }
```

A nova senha segue exatamente a regra do `POST /users` (mesma classe `SenhaRegras`): mínimo 8 caracteres, com maiúscula, minúscula e número. Além disso: não pode ser igual à atual e ambas aceitam no máximo 256 caracteres.

**Response (204 No Content):** sem corpo.

| Status | Quando |
|---|---|
| 204 | senha trocada |
| **400** `{ "message": "Senha atual incorreta." }` | a senha atual não confere. Mensagem fixa, sem mais nada. Escolhido 400 (e **não 401**) porque o front trata 401 como sessão expirada e desloga |
| **400** (ProblemDetails de validação, `errors.NovaSenha` / `errors.SenhaAtual`) | nova senha fraca, igual à atual, campo ausente/vazio ou acima de 256 caracteres |
| 401 | sem token (ou token de usuário que não existe mais) |
| 403 | conta desativada com token ainda dentro do prazo (conta inativa não altera credenciais) |

Efeitos: grava só `users.password_hash` (mesmo hasher do login) e `updated_at`. Auditoria `senha_alterada` (entidade `user`, `entidadeId` = o próprio usuário, sem detalhes: nunca senha nem hash). **Tentativa com senha atual incorreta** (o 400 acima) grava `senha_alteracao_falhou` (entidade `user`, `entidadeId` e autor = o dono do token, sem detalhes, nunca a senha informada nem hash); 400 de validação (nova senha fraca etc.) não audita, pois a senha atual nem chega a ser conferida. Senha nunca vai para log. O teto de 256 caracteres vale também para `POST /users` (`SenhaRegras.Maxima`, antes do hasher).

**O JWT não é revogado:** tokens já emitidos (inclusive o da sessão atual e o de outro dispositivo) continuam válidos até expirar (8h; lacuna aceita no V1). O front pode manter a sessão aberta depois da troca. Sem limite de tentativas (mesma lacuna do `/auth/login`; aceita no V1 também para esta rota).

**Token de usuário desativado:** a API só valida assinatura e prazo do JWT, sem consultar `is_active`; um token emitido antes da desativação continua funcionando em quase todas as rotas (ex.: `GET /users/me` devolve 200) até expirar. Só o **login** é recusado (401). Nesta rota a conta inativa recebe 403.

### 9. Observações do módulo
- `POST /users`: e-mail repetido = **409** `{ "message": "Ja existe um usuario com esse e-mail." }`; senha fraca = 400. A resposta nunca traz hash. Audita `usuario_criado` (só o perfil, nunca senha/hash).
- Todas as rotas `/users*` exigem a política **MasterOnly**, exceto `GET /users/me` e `POST /users/me/senha` (qualquer autenticado).

---

## Módulo Obras

### 1. Criar Obra
**POST** `/obras`

Cria uma obra nova, sempre em andamento (`status = EmAndamento`). Para mudar o status depois, use o `PUT`.

**Autorização:** Admin ou Master (política `AdminOrMaster`). Client = 403.

**Corpo (camelCase):**

| Campo | Tipo | Regra |
|---|---|---|
| `nome` | string | obrigatório, 1 a 150 caracteres, sem caracteres de controle |
| `endereco` | string? | opcional, até 255 caracteres, sem caracteres de controle |
| `clienteNome` | string? | opcional, nome do cliente/contratante em **texto livre** (ex.: "Construtora X Ltda"). Aparado (`Trim`); vazio ou só espaços vira `null`; até 150 caracteres **depois de aparar**; sem caracteres de controle nem de direção do texto (U+200E, U+200F, U+061C, U+202A a U+202E, U+2066 a U+2069). Acentos e Unicode normal são aceitos. **Só informativo: não concede acesso a ninguém** (o vínculo cliente↔obra é `user_obra`, só o Master, em Gestão de usuários). Exige o script `013_obra_cliente_nome.sql` |
| `valorContratado` | decimal | obrigatório, > 0, até 12 dígitos inteiros e 2 casas decimais (`NUMERIC(14,2)`) |
| `dataInicio` | `yyyy-MM-dd`? | opcional |
| `dataPrevisaoTermino` | `yyyy-MM-dd`? | opcional; se as duas datas existem, não pode ser anterior a `dataInicio` |

**Request:**
```bash
curl -X POST http://localhost:5285/obras \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{
    "nome": "Residência João Silva",
    "endereco": "Rua das Flores, 123, São Paulo, SP",
    "clienteNome": "João e Maria Silva",
    "valorContratado": 500000.00,
    "dataInicio": "2026-10-15",
    "dataPrevisaoTermino": "2027-06-30"
  }'
```

**Response (201 Created)**, com o header `Location: /obras/{id}`:
```json
{
  "id": "770e8400-e29b-41d4-a716-446655440000",
  "nome": "Residência João Silva",
  "endereco": "Rua das Flores, 123, São Paulo, SP",
  "valorContratado": 500000.00,
  "dataInicio": "2026-10-15",
  "dataPrevisaoTermino": "2027-06-30",
  "status": "EmAndamento",
  "createdAt": "2026-10-12T10:00:00Z",
  "clienteNome": "João e Maria Silva"
}
```
`clienteNome` é sempre devolvido (string já normalizada, ou `null` se não informado). Ausente, `null`, `""` e `"   "` gravam `null`.

**Erros:** 400 (validação, `{ errors: { campo: [...] } }`), 401 (sem token, ou usuário do token não existe mais; nada é gravado), 403 (Client).
**Auditoria:** `obra_criada` (ator = id do token, entidade `obra`, sem detalhes).

### 2. Editar Obra
**PUT** `/obras/{id}`

Substitui os campos editáveis da obra (substituição completa: campo opcional omitido vira `null`, **inclusive `clienteNome`: omitir, `null`, `""` ou só espaços limpa o cliente da obra**). Não apaga nada:
etapas, medições, financeiro e demais dados da obra continuam intactos, qualquer que seja o novo status.

**Autorização:** Admin ou Master (`AdminOrMaster`). Client = 403 sem corpo, inclusive em obra alheia ou inexistente.

**Ordem das checagens:** obra inexistente 404 → acesso 403 → corpo 400 → gravação (`UPDATE ... WHERE id = @Id`) → auditoria.
Ressalva: JSON malformado ou corpo ausente devolve 400 **antes** do handler (model binding), então nem o 404 é
checado nesse caso; isso só vale para Admin/Master, porque o Client é barrado pela política com 403 antes do binding.

**Corpo (camelCase):** os mesmos campos do `POST` (mesmas regras) mais:

| Campo | Tipo | Regra |
|---|---|---|
| `status` | string | **obrigatório**, em snake_case: `em_andamento`, `concluida` ou `pausada` (qualquer outro texto, ou PascalCase, = 400) |

**Request:**
```bash
curl -X PUT http://localhost:5285/obras/770e8400-e29b-41d4-a716-446655440000 \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{
    "nome": "Residência João Silva",
    "endereco": "Rua das Flores, 123, São Paulo, SP",
    "clienteNome": "João e Maria Silva",
    "valorContratado": 520000.00,
    "dataInicio": "2026-10-15",
    "dataPrevisaoTermino": "2027-08-31",
    "status": "pausada"
  }'
```

**Response (200 OK):** a obra atualizada, no mesmo formato do `POST` (`status` em PascalCase: `EmAndamento`, `Concluida`, `Pausada`; `clienteNome` normalizado ou `null`).

**Erros:** 400 (validação), 401 (sem token, ou usuário do token não existe mais), 403 (Client), 404 (obra inexistente).
**Auditoria:** `obra_atualizada` (entidade `obra`), com `detalhes = {"campos":["nome","clienteNome","status",...]}`: só os NOMES dos campos que mudaram (`clienteNome` entra quando o cliente mudou ou foi limpo), nunca os valores.

**Regras de negócio (decisões):**
- **Reduzir `valorContratado` abaixo do já medido não é bloqueado** (sem 409): os dashboards já tratam saldo negativo
  (`valorRestante = valorContratado - valorMedidoAcumulado` pode ser negativo; margem e SPI/CPI recalculam com o novo valor).
  A tela deve avisar o usuário antes de salvar. O histórico de medições e contratos (`contratos.valor_contratado`, outra tabela) não é alterado.
- **Mudar o status não apaga nada** e qualquer transição entre `em_andamento`, `concluida` e `pausada` é aceita (inclusive reabrir uma obra concluída);
  não há máquina de estados para a obra.
- **Exclusão de obra não existe** (nem `DELETE /obras/{id}`): apagaria em cascata etapas, medições, financeiro, arquivos e vínculos.
  Fora da versão 1.0.0; para encerrar uma obra, use `status = concluida` (ou `pausada`).
- A resposta de obra é a mesma para todos os perfis e só tem valores contratados/previstos: não existe campo de custo real nem margem
  (coberto por teste de reflexão em `ObrasAdminTests`).
- **`clienteNome` é texto informativo e não concede acesso.** Quem enxerga a obra continua sendo definido só por `user_obra` (Master, Gestão de
  usuários). O Client vê o `clienteNome` da **própria** obra (não é custo nem margem); a obra de outro Client segue 403. Também aparece na capa
  do PDF consolidado ("Cliente: ...", linha omitida se `null`) e em `obra.clienteNome` do dashboard do cliente e do dashboard admin.

### 3. Listar Obras
**GET** `/obras?pageIndex=0&pageSize=10`

Lista as obras (paginado, mais nova primeiro). Admin/Master veem todas; **Client vê só as vinculadas ao seu login** (filtro por `user_obra` no SQL,
com a mesma paginação).

**Autorização:** Qualquer usuário autenticado

**Parâmetros:** `pageIndex` (>= 0, padrão 0) e `pageSize` (1 a 100, padrão 20). Fora disso = 400 `{ message }` (para todos os perfis).

**Request:**
```bash
curl -X GET "http://localhost:5285/obras?pageIndex=0&pageSize=10" \
  -H "Authorization: Bearer <token>"
```

**Response (200 OK):**
```json
{
  "totalItems": 5,
  "pageIndex": 0,
  "pageSize": 10,
  "items": [
    {
      "id": "770e8400-e29b-41d4-a716-446655440000",
      "nome": "Residência João Silva",
      "endereco": "Rua das Flores, 123, São Paulo, SP",
      "valorContratado": 500000.00,
      "dataInicio": "2026-10-15",
      "dataPrevisaoTermino": "2027-06-30",
      "status": "EmAndamento",
      "createdAt": "2026-10-12T10:00:00Z",
      "clienteNome": "João e Maria Silva"
    }
  ]
}
```
Cada item traz `clienteNome` (string, ou `null` se a obra não tem cliente informado), para Admin/Master e para o Client (só das obras dele).

### 4. Obter Obra por ID
**GET** `/obras/{id}`

Retorna uma obra (acesso restrito por obra).

**Autorização:** Qualquer usuário autenticado; Admin/Master em qualquer obra, Client só nas vinculadas.

**Request:**
```bash
curl -X GET http://localhost:5285/obras/770e8400-e29b-41d4-a716-446655440000 \
  -H "Authorization: Bearer <token>"
```

**Response (200 OK):** mesmo formato do `POST` (inclui `clienteNome`).

**Erros:** 401, 403 (Client sem vínculo; também para obra inexistente, para não revelar quais ids existem), 404 (Admin/Master, obra inexistente).

---

## Módulo Etapas

### 1. Criar Etapa
**POST** `/etapas`

Cria etapa (fase) em uma obra.

**Autorização:** Admin, Master

**Request:**
```bash
curl -X POST http://localhost:5285/etapas \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{
    "obraId": "770e8400-e29b-41d4-a716-446655440000",
    "name": "Fundação e Estrutura",
    "dataInicio": "2026-10-15",
    "dataTermino": "2026-12-30",
    "orcado": 100000.00
  }'
```

**Response (201 Created):**
```json
{
  "id": "880e8400-e29b-41d4-a716-446655440000",
  "obraId": "770e8400-e29b-41d4-a716-446655440000",
  "name": "Fundação e Estrutura",
  "dataInicio": "2026-10-15",
  "dataTermino": "2026-12-30",
  "orcado": 100000.00,
  "realizado": 0.00,
  "percentualConcluido": 0,
  "createdAt": "2026-10-12T10:00:00Z"
}
```

### 2. Listar Etapas de uma Obra
**GET** `/etapas?obraId={id}`

Lista todas as etapas de uma obra.

**Autorização:** Qualquer usuário (acesso validado por ObraAccessService)

**Request:**
```bash
curl -X GET "http://localhost:5285/etapas?obraId=770e8400-e29b-41d4-a716-446655440000" \
  -H "Authorization: Bearer <token>"
```

**Response (200 OK):** Array de etapas (ver CreateEtapa para estrutura)

### 3. Obter Etapa por ID
**GET** `/etapas/{id}`

Retorna detalhes de uma etapa específica.

**Autorização:** Qualquer usuário (acesso validado por ObraAccessService)

---

## Módulo Medições

Controla medições de progresso de obra com máquina de estados.

### Estados
- `pending_approval`: Aguardando aprovação do cliente
- `approved`: Aprovada pelo cliente, aguardando fatura
- `invoice_issued`: Nota fiscal emitida (finalizada)

### 1. Criar Medição
**POST** `/medicoes`

Cria medição para uma obra. Estados: `pending_approval` → `approved` → `invoice_issued`.

**Autorização:** Admin, Master

Ordem de verificação em todos os endpoints com id: 404 (medição/obra inexistente) → 403 (sem acesso à obra) →
400 (corpo/parâmetros inválidos) → 409 (transição inválida). Enums em requests: snake_case; em respostas: PascalCase.
Cliente recebe a visão reduzida (`MedicaoClienteResponse`, sem `approvedByUserId`); Admin/Master, a completa.
Toda mudança de status grava `log_auditoria` (`entidade = "medicao"`; ações `medicao_criada`, `medicao_aprovada`,
`medicao_nf_emitida`; payload só com ids e status).

**Request:**
```json
{
  "obraId": "770e8400-e29b-41d4-a716-446655440000",
  "etapaId": "880e8400-e29b-41d4-a716-446655440000",
  "numero": 3,
  "competencia": "2026-10-01",
  "itens": [
    { "tipo": "mao_de_obra", "descricao": "Alvenaria", "quantidade": 10, "valorUnitario": 500.00 },
    { "tipo": "material", "descricao": "Cimento", "quantidade": 2.5, "valorUnitario": 100.10 }
  ]
}
```

`etapaId` é opcional e, se enviado, precisa ser da mesma obra (400 `errors.EtapaId`). `numero` é único por obra (409).
`tipo`: `mao_de_obra`, `material` ou `equipamento`. Quantidade > 0; valor unitário >= 0; no máximo 2 casas decimais.
O total de cada item e da medição é calculado no servidor.

**Response (201 Created, `Location: /medicoes/{id}`):**
```json
{
  "id": "990e8400-e29b-41d4-a716-446655440000",
  "obraId": "770e8400-e29b-41d4-a716-446655440000",
  "etapaId": "880e8400-e29b-41d4-a716-446655440000",
  "numero": 3,
  "competencia": "2026-10-01",
  "valorTotal": 5250.25,
  "status": "PendingApproval",
  "approvedAt": null,
  "approvedByUserId": null,
  "nfNumber": null,
  "nfIssuedAt": null,
  "createdAt": "2026-10-12T10:00:00Z",
  "itens": [
    { "id": "...", "tipo": "MaoDeObra", "descricao": "Alvenaria", "quantidade": 10, "valorUnitario": 500.00, "valorTotal": 5000.00 }
  ]
}
```

**Erros:** 400 `{ "errors": { "Itens[0].Tipo": ["..."] } }`, 403, 404 (obra inexistente), 409 `{ "message": "..." }`.

### 2. Listar Medições de uma Obra
**GET** `/obras/{obraId}/medicoes`

Array puro (sem paginação) com itens. Cliente: `MedicaoClienteResponse` (mesmos campos, sem `approvedByUserId`).

**Autorização:** Qualquer usuário com acesso à obra

### 2b. Lista de acompanhamento (admin)
**GET** `/obras/{obraId}/medicoes/resumo?pageIndex=0&pageSize=20&status=approved`

Paginada (`pageIndex >= 0`, `pageSize` 1..100, senão 400), mais nova primeiro, sem itens. `status` opcional:
`pending_approval`, `approved` ou `invoice_issued`.

**Autorização:** Admin, Master

```json
{
  "totalItems": 1, "pageIndex": 0, "pageSize": 20,
  "items": [
    {
      "id": "990e8400-e29b-41d4-a716-446655440000", "obraId": "770e8400-e29b-41d4-a716-446655440000",
      "etapaId": "880e8400-e29b-41d4-a716-446655440000", "etapaNome": "Fundação",
      "numero": 3, "competencia": "2026-10-01", "valorTotal": 5250.25, "status": "Approved",
      "quantidadeItens": 2, "createdAt": "2026-10-12T10:00:00Z", "approvedAt": "2026-10-13T09:00:00Z",
      "nfIssuedAt": null, "nfNumber": null
    }
  ]
}
```

### 3. Obter Medição por ID
**GET** `/medicoes/{id}`

Retorna a medição com itens (cliente: visão reduzida).

**Autorização:** Qualquer usuário com acesso à obra da medição

### 4. Aprovar Medição
**POST** `/medicoes/{id}/approve`

Aprova medição (transição: `pending_approval` → `approved`). Realizado pelo cliente.

**Autorização:** Client (propriedade da obra)

Sem corpo. Resposta 200 na visão do cliente (`MedicaoClienteResponse`, sem `approvedByUserId`). Admin/Master = 403;
medição que não está `pending_approval` = 409.

### 5. Emitir Nota Fiscal
**POST** `/medicoes/{id}/issue-invoice`

Emite nota fiscal para medição (transição: `approved` → `invoice_issued`). Somente Admin/Master.

**Autorização:** Admin, Master

**Request:**
```json
{ "nfNumber": "NF-2026-001" }
```

`nfNumber`: obrigatório, até 50 caracteres, sem caracteres de controle (400 `{ "errors": { "NfNumber": ["..."] } }`).
Medição fora de `approved` = 409 `{ "message": "..." }`.

**Response (200 OK):** `MedicaoResponse` completo, com `"status": "InvoiceIssued"`, `nfNumber` e `nfIssuedAt`.

---

## Módulo Contratos e Pagamentos

Contratos da obra e pagamentos recebidos do cliente (SPEC §5 item 6, §8). Tabelas `contratos` e `pagamentos` (script 004,
sem schema novo). Datas em `yyyy-MM-dd`; valores em `decimal` com no máximo 2 casas (`NUMERIC(14,2)`, até
999.999.999.999,99). Enums: nenhum. Sem `PUT`/`DELETE` e sem upload do documento no V1.

Ordem de verificação em todos os endpoints: 404 (contrato/obra inexistente) → 403 (sem acesso à obra) → 400 (corpo) →
409 (número repetido). `storage_key` nunca é exposta. Cliente nunca recebe custo real/margem: só valor contratado e o
que ele pagou.

`totalPago` = `SUM(pagamentos.valor)` (SQL agregado, sem N+1). `saldoAPagar` = `valorContratado - totalPago` e **pode ser
negativo** (a API não impede pagamento acima do contratado: adiantamentos e aditivos existem).

### 1. Criar Contrato
**POST** `/contratos`

**Autorização:** Admin, Master (cliente = 403, mesmo com corpo inválido)

**Request:**
```json
{ "obraId": "770e8400-e29b-41d4-a716-446655440000", "numero": "CT-2026/01", "valorContratado": 125000.55, "dataAssinatura": "2026-03-15" }
```

`numero`: obrigatório, até 50 caracteres, sem caracteres de controle, único por obra (409, inclusive em corrida pela UNIQUE;
espaços nas pontas são removidos antes de comparar). `valorContratado` > 0. `dataAssinatura` opcional (2000..2100).

**Response (201 Created, `Location: /contratos/{id}`):** `ContratoResponse`
```json
{
  "id": "aa0e8400-e29b-41d4-a716-446655440000", "obraId": "770e8400-e29b-41d4-a716-446655440000",
  "numero": "CT-2026/01", "valorContratado": 125000.55, "dataAssinatura": "2026-03-15",
  "totalPago": 0, "saldoAPagar": 125000.55,
  "createdAt": "2026-10-19T10:00:00Z", "updatedAt": "2026-10-19T10:00:00Z"
}
```

**Erros:** 400 `{ "errors": { "Numero": ["..."], "ValorContratado": ["..."] } }`, 403, 404 (obra inexistente),
409 `{ "message": "Ja existe um contrato com este numero nesta obra." }`.

Auditoria: `log_auditoria` com `entidade = "contrato"`, ação `contrato_criado`, `detalhes` = `{ obraId, numero, valorContratado }`.

### 2. Listar Contratos de uma Obra
**GET** `/obras/{obraId}/contratos`

Array puro (poucos contratos por obra; sem paginação), mais antigo primeiro.

**Autorização:** Qualquer usuário com acesso à obra (cliente de outra obra = 403)

Admin/Master: `ContratoResponse` (mesmo JSON do 201). Cliente: `ContratoClienteResponse`:
```json
[
  {
    "id": "aa0e8400-e29b-41d4-a716-446655440000", "obraId": "770e8400-e29b-41d4-a716-446655440000",
    "numero": "CT-2026/01", "valorContratado": 125000.55, "dataAssinatura": "2026-03-15",
    "totalPago": 5500.50, "saldoAPagar": 119500.05
  }
]
```
Sem `createdAt`, `updatedAt` nem `storageKey`.

### 3. Obter Contrato por ID (com pagamentos)
**GET** `/contratos/{id}`

**Autorização:** Qualquer usuário com acesso à obra do contrato. Pagamentos ordenados por `dataPagamento` desc
(depois `createdAt` desc). Sem paginação.

Admin/Master: `ContratoDetalheResponse` (campos de `ContratoResponse` + `pagamentos` de `PagamentoResponse`).
Cliente: `ContratoDetalheClienteResponse`:
```json
{
  "id": "aa0e8400-e29b-41d4-a716-446655440000", "obraId": "770e8400-e29b-41d4-a716-446655440000",
  "numero": "CT-2026/01", "valorContratado": 125000.55, "dataAssinatura": "2026-03-15",
  "totalPago": 5500.50, "saldoAPagar": 119500.05,
  "pagamentos": [
    { "id": "bb0e8400-e29b-41d4-a716-446655440000", "referenteMedicaoId": "990e8400-e29b-41d4-a716-446655440000",
      "referenteMedicaoNumero": 3, "valor": 2500.50, "dataPagamento": "2026-06-01", "formaPagamento": "TED" },
    { "id": "cc0e8400-e29b-41d4-a716-446655440000", "referenteMedicaoId": null,
      "referenteMedicaoNumero": null, "valor": 3000.00, "dataPagamento": "2026-04-01", "formaPagamento": null }
  ]
}
```
Para Admin/Master, cada pagamento também traz `contratoId` e `createdAt`.

### 4. Registrar Pagamento
**POST** `/contratos/{id}/pagamentos`

**Autorização:** Admin, Master (cliente = 403, mesmo com corpo inválido)

**Request:**
```json
{ "valor": 2500.50, "dataPagamento": "2026-06-01", "formaPagamento": "TED", "referenteMedicaoId": "990e8400-e29b-41d4-a716-446655440000" }
```

`valor` > 0. `dataPagamento` obrigatória, de 2000 até **hoje + 1 dia** (UTC; pagamento já recebido, o dia a mais cobre fuso).
`formaPagamento` opcional (≤ 50, vazio vira `null`). `referenteMedicaoId` opcional: a medição precisa ser **da mesma obra do
contrato** e estar com **NF emitida** (`invoice_issued`, SPEC §8); senão 400 `errors.ReferenteMedicaoId` com a mesma
mensagem para inexistente, de outra obra ou sem NF (não revela medições de outras obras). Várias parcelas da mesma medição
são aceitas. Não há limite de soma ao valor contratado.

**Response (201 Created, `Location: /contratos/{id}`):** `PagamentoResponse`
```json
{
  "id": "bb0e8400-e29b-41d4-a716-446655440000", "contratoId": "aa0e8400-e29b-41d4-a716-446655440000",
  "referenteMedicaoId": "990e8400-e29b-41d4-a716-446655440000", "referenteMedicaoNumero": null,
  "valor": 2500.50, "dataPagamento": "2026-06-01", "formaPagamento": "TED", "createdAt": "2026-10-19T10:00:00Z"
}
```
(`referenteMedicaoNumero` só vem preenchido nas leituras; no 201 é `null`.)

**Erros:** 400 `{ "errors": { "Valor": ["..."], "DataPagamento": ["..."], "ReferenteMedicaoId": ["A medicao informada deve ser desta obra e ter nota fiscal emitida."] } }`,
403, 404 (contrato inexistente).

Auditoria: `entidade = "pagamento"`, ação `pagamento_registrado`, `detalhes` = `{ obraId, contratoId, valor, referenteMedicaoId }`
(valor entra por ser auditoria financeira; só o Master lê o log).

---

## Módulo Dashboard do Cliente

Resumo da obra para a tela Dashboard do cliente (SPEC §5 item 2). Sem schema novo: lê `obras`, `etapas`, `medicoes`,
`contratos` e `pagamentos`. Leitura, sem auditoria. Datas em `yyyy-MM-dd`; valores como número JSON (`decimal`).

### 1. Dashboard da Obra
**GET** `/obras/{obraId}/dashboard`

**Autorização:** qualquer usuário autenticado com acesso à obra (cliente de outra obra = 403; Admin/Master sempre).
Ordem: 401 → 403 (sem acesso) → 404 (obra inexistente; só Admin/Master chegam aqui, o cliente recebe 403).

**DTO único** (`DashboardClienteResponse`): Admin/Master recebem exatamente o mesmo JSON do cliente. **Nunca** traz custo real,
margem, lançamentos do financeiro, peso das etapas, `storageKey` nem ids de usuário (regra 7 do CLAUDE.md).

**Response (200):**
```json
{
  "obra": { "id": "770e8400-e29b-41d4-a716-446655440000", "nome": "Residencial Aurora", "dataInicio": "2026-01-10",
            "dataPrevisaoTermino": "2026-12-31", "status": "EmAndamento" },
  "avancoFisicoPercentual": 70.0,
  "prazo": { "diasRestantes": 72, "dataPrevisaoTermino": "2026-12-31" },
  "valores": { "valorContratado": 100000.00, "valorMedidoAcumulado": 50000.00, "valorRestante": 50000.00, "totalPago": 12000.00 },
  "avancoPorEtapa": [
    { "etapaId": "aa0e8400-e29b-41d4-a716-446655440000", "nome": "Fundacao", "ordem": 1, "percentualConcluido": 100.00,
      "status": "concluida", "dataInicioPrevista": "2026-02-01", "dataFimPrevista": "2026-03-15" }
  ],
  "medidoPorMes": [
    { "competencia": "2026-08-01", "valorMedido": 30000.00, "valorMedidoAcumulado": 30000.00 },
    { "competencia": "2026-10-01", "valorMedido": 20000.00, "valorMedidoAcumulado": 50000.00 }
  ]
}
```

| Campo | Regra |
|---|---|
| `obra.status` | `EmAndamento`, `Concluida` ou `Pausada` (igual ao `GET /obras/{id}`). `dataInicio`/`dataPrevisaoTermino` podem ser `null`. |
| `obra.clienteNome` | Nome do cliente/contratante (texto livre informativo) ou `null`; o mesmo valor do `GET /obras/{id}`. Também no dashboard admin. |
| `avancoFisicoPercentual` | Média de `percentualConcluido` ponderada pelo peso das etapas (`Σ(pct × peso) / Σ(peso)`); pesos todos 0 = média simples; sem etapas = 0. Uma casa decimal. |
| `prazo.diasRestantes` | `dataPrevisaoTermino − hoje`; **negativo = atrasado**, 0 = vence hoje, `null` sem data de previsão. "Hoje" = data UTC do servidor menos 3h (America/Sao_Paulo). |
| `valores.valorContratado` | `obras.valor_contratado`. |
| `valores.valorMedidoAcumulado` | Soma de `valor_total` das medições `approved` e `invoice_issued` da obra (o que o cliente já aprovou). É o "Custo acumulado" da tela do cliente: custo **para ele**, nunca o custo real da empresa. |
| `valores.valorRestante` | `valorContratado − valorMedidoAcumulado`; **pode ser negativo**. |
| `valores.totalPago` | Soma dos pagamentos dos contratos da obra. |
| `avancoPorEtapa` | Ordenado por `ordem`. `status`: `nao_iniciada`, `em_andamento` ou `concluida`. Datas previstas podem ser `null`. Sem peso. |
| `medidoPorMes` | Um item por mês de competência com medição aprovada (`competencia` = dia 1), em ordem crescente, **sem meses vazios**. `valorMedidoAcumulado` é corrido; o último item é igual a `valores.valorMedidoAcumulado`. Medição `pending_approval` não entra. Sem medição = `[]`. |

Uma única ida ao banco (4 consultas agregadas, todas com `WHERE obra_id`).

**Erros:** 401 sem token, 403 sem acesso à obra, 404 obra inexistente (Admin/Master).

---

## Módulo Dashboard Admin

Dashboard interno por obra e Comparativo entre obras (SPEC §6 item 2). **Traz custo real, margem, SPI e CPI: só
Admin/Master** (`RequireAuthorization("AdminOrMaster")`; Client = 403, sem token = 401). Rotas e DTOs **separados** do
dashboard do cliente: nenhuma rota de cliente devolve estes tipos (há teste que garante). Sem schema novo: lê `obras`, `etapas`,
`financeiro_lancamentos` (custo real = **todos** os lançamentos, liberados ou não ao cliente) e `medicoes`. Leitura, sem auditoria.
Datas `yyyy-MM-dd`; dinheiro como número JSON (`decimal`).

> **FÓRMULAS PROVISÓRIAS.** As fórmulas de SPI, CPI e margem do engenheiro ainda **não foram confirmadas**. Toda a resposta leva
> `formulasProvisorias: true` e `rotuloFormulas` (texto para a tela exibir). Elas vivem numa única classe pura,
> `IndicadoresObraCalculo` (`backend/src/KhazObras.Application/Services/`); quando o engenheiro responder, troca-se só lá
> (e nos testes `IndicadoresObraCalculoTests`), e `formulasProvisorias` vira `false` (o `rotuloFormulas` vira `null`).

### Fórmulas provisórias (exatas)

"Hoje" = data UTC do servidor menos 3h (America/Sao_Paulo, sem horário de verão), igual ao dashboard do cliente.
Cálculo em `decimal`; **nada é arredondado no cálculo**, só na resposta (afastando de zero):
percentuais 1 casa, SPI e CPI 2 casas, dinheiro 2 casas.

| Indicador | Fórmula |
|---|---|
| Avanço real % | `Σ(peso × percentual_concluido) / Σ(peso)`. Peso negativo = 0; `Σ(peso) = 0` = média simples; sem etapas = 0. **Mesma função** do dashboard do cliente. |
| Fração planejada da etapa | Linear entre `data_inicio_prevista` e `data_fim_prevista`: hoje < início = 0; hoje ≥ fim = 1; entre os dois = `(hoje − início) / (fim − início)` em dias. Etapa sem as duas datas previstas fica **fora** do planejado. |
| Avanço planejado % | `Σ(peso × fração) / Σ(peso) × 100`, só com as etapas que têm as duas datas (mesma regra de peso do real). Nenhuma etapa com datas = 0. |
| SPI | `avanço real / avanço planejado`; `null` se o planejado = 0. |
| Valor agregado (EV) | `avanço real / 100 × valor_contratado`. |
| Custo real (AC) | Soma de `financeiro_lancamentos.valor` da obra. |
| CPI | `EV / AC`; `null` se AC = 0. |
| Valor medido | Soma de `valor_total` das medições `approved` + `invoice_issued` (o mesmo "medido" do cliente). |
| Valor a medir | `valor_contratado − valor medido` (pode ser negativo). |
| Margem realizada (R$) | `valor medido − custo real` (pode ser negativa). |
| Margem % | `margem / valor medido × 100`; `null` se medido = 0. |
| Dias restantes | `data_previsao_termino − hoje` (negativo = passou da data; `null` sem previsão). |
| Atraso (dias) | `hoje − data_previsao_termino` se a previsão já passou e a obra não está `Concluida`; senão 0. |
| Desvio projetado (dias) | Ritmo constante: `dias decorridos desde data_inicio / (avanço real / 100) − (previsão − início)`, arredondado para dia inteiro e limitado a ±36500. Positivo = termina depois da previsão. `null` sem início/previsão, com avanço real 0, obra que ainda não começou ou previsão ≤ início. |
| Etapa atrasada | Status diferente de `concluida`, `percentualConcluido < 100` e `data_fim_prevista < hoje`. |

Limitação conhecida: o avanço **real** considera todas as etapas e o **planejado** só as que têm datas. Com etapas sem datas
os dois ficam em bases diferentes e o SPI engana; por isso a resposta traz `etapasSemDatas` e um aviso em `avisos`.

### 1. Dashboard admin da obra
**GET** `/obras/{obraId}/dashboard-admin`

Ordem: 401 → 403 (Client) → 404 (obra inexistente) → `EnsureAccessAsync` (403) → consultas presas a `obra_id`.
Uma ida ao banco (5 consultas agregadas, todas com `WHERE obra_id = @ObraId`).

**Response (200)** (`DashboardAdminResponse`, valores do cenário de teste):
```json
{
  "obra": { "id": "770e8400-e29b-41d4-a716-446655440000", "nome": "Residencial Aurora", "dataInicio": "2026-01-10",
            "dataPrevisaoTermino": "2026-12-31", "status": "EmAndamento" },
  "valores": { "valorContratado": 100000.00, "valorMedido": 50000.00, "valorAMedir": 50000.00, "custoReal": 30000.00,
               "valorAgregado": 70000.00, "margemReais": 20000.00, "margemPercentual": 40.0 },
  "indicadores": { "avancoReal": 70.0, "avancoPlanejado": 50.0, "spi": 1.40, "cpi": 2.33, "etapasSemDatas": 0 },
  "prazo": { "dataInicio": "2026-01-10", "dataPrevisaoTermino": "2026-12-31", "diasRestantes": 72, "atrasoDias": 0,
             "desvioProjetadoDias": 49 },
  "custoPorCategoria": [
    { "categoria": "MaoDeObra", "valor": 15000.00 },
    { "categoria": "Material", "valor": 10000.00 },
    { "categoria": "Equipamento", "valor": 5000.00 }
  ],
  "serieMensal": [
    { "competencia": "2026-07-01", "custoReal": 25000.00, "valorMedido": 0.00, "custoRealAcumulado": 25000.00, "valorMedidoAcumulado": 0.00 },
    { "competencia": "2026-08-01", "custoReal": 0.00, "valorMedido": 30000.00, "custoRealAcumulado": 25000.00, "valorMedidoAcumulado": 30000.00 },
    { "competencia": "2026-09-01", "custoReal": 0.00, "valorMedido": 0.00, "custoRealAcumulado": 25000.00, "valorMedidoAcumulado": 30000.00 },
    { "competencia": "2026-10-01", "custoReal": 5000.00, "valorMedido": 20000.00, "custoRealAcumulado": 30000.00, "valorMedidoAcumulado": 50000.00 }
  ],
  "etapas": [
    { "etapaId": "aa0e8400-e29b-41d4-a716-446655440000", "nome": "Fundacao", "ordem": 1, "peso": 40.00, "status": "concluida",
      "percentualConcluido": 100.00, "percentualPlanejado": 100.0,
      "dataInicioPrevista": "2026-02-01", "dataFimPrevista": "2026-03-15", "dataInicioReal": "2026-02-03", "dataFimReal": "2026-03-20",
      "atrasada": false }
  ],
  "formulasProvisorias": true,
  "rotuloFormulas": "Fórmulas provisórias: SPI, CPI e margem ainda não foram confirmados com o engenheiro.",
  "avisos": [],
  "geradoEm": "2026-10-20T15:00:00+00:00"
}
```

| Campo | Regra |
|---|---|
| `obra.status` | `EmAndamento`, `Concluida` ou `Pausada`. |
| `valores.*` | Ver a tabela de fórmulas. `margemPercentual` é `null` sem medição. |
| `indicadores.spi` / `cpi` | `null` quando o denominador é 0 (planejado = 0 / custo real = 0). A tela mostra "n/d", nunca 0. |
| `indicadores.etapasSemDatas` | Etapas fora do avanço planejado por falta de data prevista. Se > 0, `avisos` traz um texto para exibir. |
| `custoPorCategoria` | **Sempre as três**, nesta ordem (`MaoDeObra`, `Material`, `Equipamento`), com 0 se não houver custo. PascalCase, como no módulo Financeiro. |
| `serieMensal` | Ordenada; um ponto por mês entre o primeiro e o último mês com dado (custo **ou** medição), **meses vazios = 0**; acumulados correm desde o primeiro mês. `competencia` = dia 1. Custo agrupa por `mes_competencia`; medido por `competencia` da medição. Intervalo maior que 240 meses (datas absurdas): só os meses com dado. Sem dado nenhum = `[]`. |
| `etapas` | Ordenadas por `ordem`. `percentualPlanejado` (hoje, 1 casa) é `null` sem as duas datas previstas. `peso` é interno (só admin). `status`: `nao_iniciada`, `em_andamento`, `concluida`. |
| `formulasProvisorias` / `rotuloFormulas` | `true` / texto enquanto as fórmulas não forem confirmadas. |
| `geradoEm` | Instante UTC da geração. |

**Obra sem etapas, lançamentos ou medições:** 200 com zeros, indicadores `null`, `etapas: []`, `serieMensal: []` e as três categorias zeradas
(nunca divisão por zero, nunca 500).

**Erros:** 401 sem token, 403 Client (qualquer obra, existente ou não), 404 obra inexistente (Admin/Master).

### 2. Comparativo entre obras
**GET** `/dashboard/comparativo?status=&busca=`

Todas as obras visíveis ao Admin/Master. Não tem `obraId` na rota: o acesso é só pela política `AdminOrMaster`
(`ObraAccessService.EnsureAccessAsync` hoje libera **toda** obra a Admin e Master; se um dia existir restrição por obra para
admin, este filtro deve entrar no SQL do repositório). Não é lista paginada: devolve até 200 obras e `truncado`.

| Parâmetro | Regra |
|---|---|
| `status` | Opcional: `em_andamento`, `concluida` ou `pausada` (snake_case, como no request das outras rotas). Outro valor = **400** `errors.status`. Filtro no SQL. |
| `busca` | Opcional, ≤ 150 caracteres (depois do trim; mais = **400** `errors.busca`). Texto literal no nome da obra (`ILIKE ... ESCAPE '\'`; `\`, `%` e `_` valem como texto). Em branco = sem filtro. |

Sem N+1: uma consulta para as obras (filtradas, `ORDER BY nome, id`, `LIMIT 201`) e uma consulta agregada por bloco para todas as
obras da lista (etapas, lançamentos, medições), com montagem em memória.

**Response (200)** (`ComparativoResponse`):
```json
{
  "items": [
    { "obraId": "770e8400-e29b-41d4-a716-446655440000", "nome": "Residencial Aurora", "status": "EmAndamento",
      "valorContratado": 100000.00, "valorMedido": 50000.00, "custoReal": 30000.00, "margemPercentual": 40.0,
      "avancoReal": 70.0, "avancoPlanejado": 50.0, "spi": 1.40, "cpi": 2.33, "diasRestantes": 72 }
  ],
  "truncado": false,
  "limite": 200,
  "formulasProvisorias": true,
  "rotuloFormulas": "Fórmulas provisórias: SPI, CPI e margem ainda não foram confirmados com o engenheiro.",
  "geradoEm": "2026-10-20T15:00:00+00:00"
}
```

`items` ordenado por `nome`. `margemPercentual`, `spi`, `cpi` e `diasRestantes` podem ser `null` (mesmas regras do dashboard).
`truncado: true` = havia mais de 200 obras; as 200 primeiras por nome voltam (refine por `status`/`busca`).

**Erros:** 401 sem token, 403 Client (antes de validar a query), 400 `status`/`busca` inválidos.

---

## Módulo Curva S

Cronograma com Curva S da obra (SPEC §6 item 4). **Exclusivo do admin**: `RequireAuthorization("AdminOrMaster")` (Client = 403,
sem token = 401); o cliente **não** vê Curva S (SPEC §5). DTO próprio (`CurvaSResponse`), separado dos do cliente. Sem schema novo:
lê só `etapas` (`WHERE obra_id = @ObraId`). Só percentuais e datas: sem custo, margem nem R$. Leitura, sem auditoria.

> **FÓRMULAS PROVISÓRIAS.** O sistema **não guarda histórico de avanço** (não há snapshot do % ao longo do tempo), então a curva
> **real** do passado não pode ser reconstruída: é uma **estimativa** a partir das datas reais e do % atual. A resposta leva
> `formulasProvisorias: true` e `rotuloFormulas`. As fórmulas vivem em `CurvaSCalculo` (`backend/src/KhazObras.Application/Services/`),
> que reusa `IndicadoresObraCalculo` (planejado, média ponderada e peso); testes em `CurvaSCalculoTests`.

### Fórmulas provisórias (exatas)

"Hoje" = data UTC do servidor menos 3h (America/Sao_Paulo). Cálculo em `decimal`; arredondamento só na resposta (1 casa, afastando de zero).
Pesos como no dashboard: negativo = 0; `Σ(peso) = 0` = média simples.

| Item | Regra |
|---|---|
| Planejado(d) | Igual ao avanço planejado do dashboard avaliado na data `d`: por etapa, linear entre `data_inicio_prevista` e `data_fim_prevista` (antes do início = 0; a partir do fim = 1), ponderado pelo peso; etapa sem as duas datas previstas fica **fora**. `null` se nenhuma etapa tem as duas datas. |
| Real(d), `d ≤ hoje` | Por etapa, com `P = percentual_concluido` **atual** (`P = 0` vale 0): `início = data_inicio_real`, senão `data_inicio_prevista`, senão hoje; `fim = data_fim_real`, senão `data_fim_prevista` se `P ≥ 100`, senão hoje; `início` e `fim` são limitados a hoje. Valor = `P × fração linear de d entre início e fim` (0 antes do início, 1 a partir do fim; `fim ≤ início` vira degrau no início). Real(d) = média ponderada pelo peso de **todas** as etapas. |
| Real(d), `d > hoje` | `null`. |
| Garantia do ponto de hoje | Como `fim ≤ hoje`, cada etapa vale exatamente `P` em hoje: `real` de hoje = `avancoReal` do dashboard admin e `planejado` de hoje = `avancoPlanejado` (por construção, para qualquer dado, e por teste). |
| Etapa concluída | Dado consistente (fim real com 100%): vai de 0 a 100% entre início real e fim real. Com fim real e `P < 100` (dado inconsistente) o alvo é `P`, para a soma bater com o dashboard. |
| Etapa com avanço e sem nenhuma data de início | Não dá para situá-la no tempo: vale 0 antes de hoje e `P` em hoje (degrau em hoje). Conta em `etapasSemDatas`. |
| Desvio | `desvioPontos = avancoReal − avancoPlanejado`, dos valores já arredondados (1 casa); `null` se um dos dois for `null`. |

**Pontos.** Dia 1 de cada mês, do mês da **menor** data (prevista ou real, qualquer etapa) até o dia 1 **igual ou posterior** à
**maior data prevista** (a própria data se já for dia 1; senão, o dia 1 do mês seguinte: assim o planejado fecha em 100). Sem nenhuma data
prevista, o fim vem da maior data real. Mais um ponto exatamente em **hoje** quando hoje cai dentro desse intervalo (sem duplicar o dia 1).
Ordenados por data. **Teto de 120 pontos**: acima disso o fim é cortado e `truncado: true` (com aviso). Sem datas em nenhuma etapa, `pontos: []`.
`avancoPlanejado`, `avancoReal` e `desvioPontos` de topo são sempre os de **hoje**, mesmo quando hoje cai fora do intervalo (sem ponto de hoje).

### 1. Curva S da obra
**GET** `/obras/{obraId}/curva-s`

Sem parâmetros de query na 1.0.0 (qualquer parâmetro é ignorado; não há `granularidade`). Ordem: 401 → 403 (Client) → 404 (obra
inexistente) → `EnsureAccessAsync` (403) → leitura das etapas presas a `obra_id`.

**Response (200)** (`CurvaSResponse`, cenário de teste com hoje = 2026-10-20):
```json
{
  "obraId": "770e8400-e29b-41d4-a716-446655440000",
  "hoje": "2026-10-20",
  "avancoPlanejado": 50.0,
  "avancoReal": 70.0,
  "desvioPontos": 20.0,
  "etapasSemDatas": 0,
  "avisos": [],
  "formulasProvisorias": true,
  "rotuloFormulas": "Fórmulas provisórias: o sistema não guarda o histórico de avanço, então o realizado ao longo do tempo é uma estimativa feita a partir das datas reais e do percentual atual de cada etapa. O planejado é linear entre o início e o fim previstos de cada etapa, ponderado pelo peso. Ainda não confirmado com o engenheiro.",
  "truncado": false,
  "pontos": [
    { "data": "2026-02-01", "planejado": 0.0, "real": 0.0 },
    { "data": "2026-03-01", "planejado": 26.7, "real": 23.1 },
    { "data": "2026-10-01", "planejado": 40.0, "real": 40.0 },
    { "data": "2026-10-20", "planejado": 50.0, "real": 70.0 },
    { "data": "2026-11-01", "planejado": 100.0, "real": null }
  ]
}
```

| Campo | Regra |
|---|---|
| `avancoPlanejado` / `avancoReal` | % de hoje (0–100, 1 casa). `avancoReal` = `null` sem etapas; `avancoPlanejado` = `null` se nenhuma etapa tem as duas datas previstas. |
| `etapasSemDatas` | Etapas fora do planejado (sem as duas datas previstas) **ou** com avanço e sem data de início. Se > 0, `avisos` explica. |
| `avisos` | Textos para exibir (obra sem etapas, etapas sem datas, nenhum peso positivo, truncamento). |
| `pontos[].planejado` | `null` se nenhuma etapa tem as duas datas previstas. |
| `pontos[].real` | `null` depois de hoje (a tela para a linha do real em hoje). |
| `truncado` | `true` se havia mais de 120 pontos (o fim foi cortado). |

**Obra sem etapas** (ou sem nenhuma data): 200 com `pontos: []` (a tela mostra o estado vazio), nunca 404.

**Erros:** 401 sem token, 403 Client (qualquer obra, existente ou não), 404 obra inexistente (Admin/Master).

---

## Módulo Rentabilidade

Rentabilidade **por obra** (SPEC §6 item 10: margem real, receita × custo). **Exclusivo do admin**: `RequireAuthorization("AdminOrMaster")`
(Client = 403, sem token = 401); o cliente **nunca** vê custo real nem margem (SPEC §5, regra 7). DTO próprio (`RentabilidadeResponse`),
fora do grafo de tipos de qualquer DTO do cliente (teste por reflexão). Sem schema novo (sem script SQL). Leitura, sem auditoria. A
comparação entre obras fica no [Comparativo](#módulo-dashboard-admin).

> **FÓRMULAS PROVISÓRIAS.** As fórmulas de margem e de projeção ainda não foram confirmadas com o engenheiro. A resposta leva
> `formulasProvisorias: true` e `rotuloFormulas` (a tela deve exibir). As fórmulas vivem em `RentabilidadeCalculo` e
> `IndicadoresObraCalculo` (`backend/src/KhazObras.Application/Services/`); testes em `RentabilidadeCalculoTests` e
> `IndicadoresObraCalculoTests`. Trocar nesses dois lugares e só neles.

### Fórmulas provisórias (exatas)

"Hoje" = data UTC do servidor menos 3h (America/Sao_Paulo). Cálculo em `decimal`; arredondamento só na resposta (dinheiro 2 casas,
percentuais 1 casa, afastando de zero). Os mesmos dados do [dashboard admin](#módulo-dashboard-admin) dão os mesmos `valorMedido`,
`custoReal`, `margemReais` e `margemPercentual` (a leitura é a mesma).

| Campo | Regra | `null` quando |
|---|---|---|
| `receita.valorContratado` | `obras.valor_contratado` (o mesmo do dashboard; não é a soma de `contratos.valor_contratado`). | nunca |
| `receita.valorMedido` | Soma de `medicoes.valor_total` com status `approved` + `invoice_issued`. | nunca (0 sem medição) |
| `receita.valorFaturado` | Soma das medições só `invoice_issued` (NF emitida). | nunca |
| `receita.valorRecebido` | Soma de `pagamentos.valor` dos contratos da obra (a tabela só guarda pagamentos já recebidos). | nenhum pagamento registrado na obra (aviso) |
| `receita.saldoAMedir` | `valorContratado − valorMedido` (negativo se medido passou do contratado). | nunca |
| `custo.custoReal` | Soma de **todos** os `financeiro_lancamentos` da obra (liberados ou não ao cliente). | nunca |
| `custo.custoPorCategoria[]` | Sempre as 3 categorias (`MaoDeObra`, `Material`, `Equipamento`), mesmo com valor 0. `percentualDoCusto = valor ÷ custoReal × 100`; `percentualDaReceita = valor ÷ valorMedido × 100`. | `percentualDoCusto` se `custoReal = 0`; `percentualDaReceita` se `valorMedido = 0` |
| `margem.margemReais` | `valorMedido − custoReal` (pode ser negativa). | nunca |
| `margem.margemPercentual` | `margemReais ÷ valorMedido × 100`. | `valorMedido = 0` |
| `margem.margemDeCaixaReais` | `valorRecebido − custoReal`. | `valorRecebido` é `null` |
| `projecao.avancoReal` | Avanço real % do dashboard (média ponderada pelo peso do `percentual_concluido` das etapas; 0 sem etapas). | nunca |
| `projecao.custoEstimadoNoTermino` | `custoReal ÷ avancoReal × 100` (ritmo de custo constante até o fim). | `avancoReal = 0` |
| `projecao.margemProjetadaReais` | `valorContratado − custoEstimadoNoTermino`. | `custoEstimadoNoTermino` é `null` |
| `projecao.margemProjetadaPercentual` | `margemProjetadaReais ÷ valorContratado × 100`. | projeção `null` ou `valorContratado = 0` |

**Série mensal.** Um ponto por mês (dia 1), do primeiro ao último mês com dado de custo **ou** de medição, sem buracos (mês sem
movimento = 0). A receita medida entra no mês de `medicoes.competencia` (o mesmo campo do dashboard); o custo, no de
`financeiro_lancamentos.mes_competencia`. `margem = receitaMedida − custoReal`; os três acumulados correm desde o primeiro mês e o último
fecha com os totais. Se o intervalo passar de 240 meses, só saem os meses com dado (regra do dashboard). **Teto de 120 meses**: acima
disso saem os 120 primeiros, `truncado: true` e aviso (os totais seguem completos). Sem nenhum dado, `serieMensal: []`.

**Avisos** (`avisos[]`, texto pronto para exibir): nenhuma medição aprovada (`valorMedido = 0`); nenhum pagamento registrado
(`valorRecebido` `null`); avanço real 0% (projeção indisponível); avanço real abaixo de 10% (projeção instável); série truncada.

### 1. Rentabilidade da obra
**GET** `/obras/{obraId}/rentabilidade`

Sem parâmetros de query (qualquer parâmetro é ignorado). Ordem: 401 → 403 (Client) → 404 (obra inexistente) → `EnsureAccessAsync` (403) →
consultas presas a `obra_id` (obra, etapas, lançamentos, medições e, via `contratos.obra_id`, pagamentos).

**Response (200)** (`RentabilidadeResponse`, cenário de teste com hoje = 2026-10-20: contratado 100.000; medido 50.000; faturado 20.000;
recebido 20.000; custo 47.000; avanço real 70):
```json
{
  "obraId": "770e8400-e29b-41d4-a716-446655440000",
  "hoje": "2026-10-20",
  "receita": {
    "valorContratado": 100000.00,
    "valorMedido": 50000.00,
    "valorFaturado": 20000.00,
    "valorRecebido": 20000.00,
    "saldoAMedir": 50000.00
  },
  "custo": {
    "custoReal": 47000.00,
    "custoPorCategoria": [
      { "categoria": "MaoDeObra", "valor": 15000.00, "percentualDoCusto": 31.9, "percentualDaReceita": 30.0 },
      { "categoria": "Material", "valor": 22000.00, "percentualDoCusto": 46.8, "percentualDaReceita": 44.0 },
      { "categoria": "Equipamento", "valor": 10000.00, "percentualDoCusto": 21.3, "percentualDaReceita": 20.0 }
    ]
  },
  "margem": { "margemReais": 3000.00, "margemPercentual": 6.0, "margemDeCaixaReais": -27000.00 },
  "projecao": {
    "avancoReal": 70.0,
    "custoEstimadoNoTermino": 67142.86,
    "margemProjetadaReais": 32857.14,
    "margemProjetadaPercentual": 32.9
  },
  "serieMensal": [
    { "mes": "2026-06-01", "receitaMedida": 0.00, "custoReal": 15000.00, "margem": -15000.00,
      "receitaMedidaAcumulada": 0.00, "custoRealAcumulado": 15000.00, "margemAcumulada": -15000.00 },
    { "mes": "2026-07-01", "receitaMedida": 0.00, "custoReal": 0.00, "margem": 0.00,
      "receitaMedidaAcumulada": 0.00, "custoRealAcumulado": 15000.00, "margemAcumulada": -15000.00 },
    { "mes": "2026-08-01", "receitaMedida": 30000.00, "custoReal": 22000.00, "margem": 8000.00,
      "receitaMedidaAcumulada": 30000.00, "custoRealAcumulado": 37000.00, "margemAcumulada": -7000.00 },
    { "mes": "2026-09-01", "receitaMedida": 20000.00, "custoReal": 0.00, "margem": 20000.00,
      "receitaMedidaAcumulada": 50000.00, "custoRealAcumulado": 37000.00, "margemAcumulada": 13000.00 },
    { "mes": "2026-10-01", "receitaMedida": 0.00, "custoReal": 10000.00, "margem": -10000.00,
      "receitaMedidaAcumulada": 50000.00, "custoRealAcumulado": 47000.00, "margemAcumulada": 3000.00 }
  ],
  "truncado": false,
  "limiteMeses": 120,
  "avisos": [],
  "formulasProvisorias": true,
  "rotuloFormulas": "Fórmulas provisórias: margem (medido − custo real, sobre o medido) e projeção no término (custo real ÷ avanço real) ainda não foram confirmadas com o engenheiro."
}
```

**Obra sem dados:** 200 com zeros, os campos anuláveis `null`, `serieMensal: []` e avisos (nunca 404).

**Erros:** 401 sem token (sem corpo), 403 Client (qualquer obra, existente ou não; sem corpo), 404 obra inexistente (Admin/Master).

---

## Módulo KPIs

KPIs **por obra** (SPEC §6 item 19: SPI/CPI). **Exclusivo do admin**: `RequireAuthorization("AdminOrMaster")` (Client = 403, sem token = 401);
o cliente **nunca** vê custo real (SPEC §5, regra 7). DTO próprio (`KpisResponse`), fora do grafo de tipos de qualquer DTO do cliente
(teste por reflexão). Sem schema novo (sem script SQL) e sem repositório novo: a leitura é a do [dashboard admin](#módulo-dashboard-admin)
(obra, etapas e custo por mês, tudo preso a `obra_id`). Leitura, sem auditoria.

> **FÓRMULAS PROVISÓRIAS.** Ainda não confirmadas com o engenheiro. A resposta leva `formulasProvisorias: true` e `rotuloFormulas` (a tela deve
> exibir). As fórmulas vivem em `KpisCalculo`, que **reusa** `IndicadoresObraCalculo` (SPI, CPI, EV, avanço real e planejado, desvio de prazo) e
> `CurvaSCalculo` (pontos da série); trocar nas classes de origem. Testes em `KpisCalculoTests`.

> **Indicadores de qualidade ficam FORA do escopo.** O item 19 do SPEC cita "qualidade" (não conformidades, acidentes, checklists, fotos de
> RDO), mas o sistema **não tem modelo de dados** para nenhum deles. Esta rota entrega só SPI/CPI (prazo e custo). Qualidade exige schema novo
> (backlog 1.1).

### Fórmulas provisórias (exatas)

"Hoje" = data UTC do servidor menos 3h (America/Sao_Paulo). Cálculo em `decimal`; arredondamento só na resposta (percentuais 1 casa; SPI e
CPI 2 casas; dinheiro 2 casas; afastando de zero). Os mesmos dados do dashboard admin dão os mesmos valores **de hoje**.

| Campo | Regra | `null` quando |
|---|---|---|
| `prazo.avancoReal` | Média ponderada pelo peso do `percentual_concluido` das etapas (0 sem etapas). | nunca |
| `prazo.avancoPlanejado` | Linear entre início e fim previstos de cada etapa, ponderado pelo peso; só etapas com as duas datas previstas (0 se nenhuma). | nunca |
| `prazo.spi` | `avancoReal ÷ avancoPlanejado`. | `avancoPlanejado = 0` |
| `prazo.desvioPontos` | `avancoReal − avancoPlanejado` (pontos percentuais, já arredondados). | nunca |
| `prazo.inicioPrevisto` / `fimPrevisto` | `obras.data_inicio` / `obras.data_previsao_termino`. | a data não está cadastrada |
| `prazo.desvioPrazoDias` | Projeção linear do ritmo: `duracaoProjetada = (hoje − inicioPrevisto) ÷ (avancoReal ÷ 100)`; `desvio = round(duracaoProjetada − (fimPrevisto − inicioPrevisto))` em dias, limitado a ±36500. Positivo = atraso. (A mesma fórmula do `desvioProjetadoDias` do dashboard.) | sem início ou fim previstos, `avancoReal = 0`, obra ainda não iniciada (`inicioPrevisto ≥ hoje`), `fimPrevisto ≤ inicioPrevisto` ou projeção fora do calendário (depois de 9999-12-31) |
| `prazo.fimProjetado` | `fimPrevisto + desvioPrazoDias` (= `inicioPrevisto + duracaoProjetada`). | `desvioPrazoDias` é `null` |
| `custo.valorContratado` | `obras.valor_contratado`. | nunca |
| `custo.valorAgregado` (EV) | `avancoReal ÷ 100 × valorContratado`. | nunca |
| `custo.custoReal` (AC) | Soma de **todos** os `financeiro_lancamentos` da obra (liberados ou não ao cliente). | nunca |
| `custo.cpi` | `valorAgregado ÷ custoReal`. | `custoReal = 0` (ou divisão fora do alcance de `decimal`) |
| `custo.desvioCusto` | `custoReal − valorAgregado`. Positivo = custo acima do previsto para o avanço. | nunca |

**Série mensal** (`serieMensal`, até 120 pontos). Os pontos são os da [Curva S](#módulo-curva-s): dia 1 de cada mês entre o primeiro mês com
data (prevista ou real das etapas) e o fim previsto, **mais o ponto de hoje** (quando cai dentro do intervalo), que traz a data de hoje (não dia 1)
no campo `mes`. Por ponto:

- `avancoPlanejado`: planejado da Curva S naquela data (`null` se nenhuma etapa tem as duas datas previstas).
- `avancoReal`: real da Curva S; **ESTIMADO para o passado** (o sistema não guarda histórico de avanço; vem das datas reais e do % atual de cada
  etapa) e `null` depois de hoje. **Só o ponto de hoje é exato e bate com o dashboard admin.**
- `spi`: `avancoReal ÷ avancoPlanejado` do ponto (`null` se o planejado for `null` ou 0, ou o real for `null`).
- `valorAgregado`: `avancoReal do ponto ÷ 100 × valorContratado` (`null` quando `avancoReal` é `null`).
- `custoRealAcumulado`: soma dos lançamentos com `mes_competencia` até o mês do ponto (mês sem lançamento repete o acumulado); **do ponto de hoje
  em diante vale o custo real total** (o mesmo do dashboard, para a série não decrescer e o ponto de hoje bater).
- `cpi`: `valorAgregado do ponto ÷ custoRealAcumulado` (`null` se `valorAgregado` é `null` ou o acumulado é 0).

Obra sem etapas ou sem nenhuma data: `serieMensal: []` (200). `truncado: true` quando a série passaria de 120 pontos (o fim é cortado; os
totais de `prazo` e `custo` seguem completos).

**Avisos** (`avisos[]`, texto pronto para exibir): obra sem etapas; etapas sem data prevista (ficam fora do planejado); etapas com avanço mas
sem data de início; nenhuma etapa com datas; obra sem início ou fim previstos; prazo não projetável; avanço real 0%; nenhum custo real
lançado (CPI indisponível); série cortada em 120 pontos. O `rotuloFormulas` avisa em texto fixo que a evolução do passado é estimada.

**Robustez:** divisão que estoura o `decimal` vira `null`; soma e diferença de dinheiro saturam em `decimal.MaxValue`/`MinValue`; datas de
0001 a 9999 não geram 500.

### 1. KPIs da obra
**GET** `/obras/{obraId}/kpis`

Sem parâmetros de query (qualquer parâmetro é ignorado). Ordem: 401 → 403 (Client) → 404 (obra inexistente) → `EnsureAccessAsync` (403) →
leitura presa a `obra_id` (obra, etapas e lançamentos) → cálculo puro.

**Response (200)** (`KpisResponse`, cenário de teste com hoje = 2026-10-20: contratado 100.000; início 2026-08-01, fim previsto 2026-12-01;
uma etapa a 50%; custo 60.000 = ago 20.000 + set 30.000 + out 10.000):
```json
{
  "obraId": "770e8400-e29b-41d4-a716-446655440000",
  "hoje": "2026-10-20",
  "prazo": {
    "avancoPlanejado": 65.6,
    "avancoReal": 50.0,
    "spi": 0.76,
    "desvioPontos": -15.6,
    "inicioPrevisto": "2026-08-01",
    "fimPrevisto": "2026-12-01",
    "fimProjetado": "2027-01-08",
    "desvioPrazoDias": 38
  },
  "custo": {
    "valorContratado": 100000.00,
    "valorAgregado": 50000.00,
    "custoReal": 60000.00,
    "cpi": 0.83,
    "desvioCusto": 10000.00
  },
  "serieMensal": [
    { "mes": "2026-08-01", "avancoPlanejado": 0.0, "avancoReal": 0.0, "spi": null,
      "custoRealAcumulado": 20000.00, "valorAgregado": 0.00, "cpi": 0.00 },
    { "mes": "2026-09-01", "avancoPlanejado": 25.4, "avancoReal": 19.4, "spi": 0.76,
      "custoRealAcumulado": 50000.00, "valorAgregado": 19375.00, "cpi": 0.39 },
    { "mes": "2026-10-01", "avancoPlanejado": 50.0, "avancoReal": 38.1, "spi": 0.76,
      "custoRealAcumulado": 60000.00, "valorAgregado": 38125.00, "cpi": 0.64 },
    { "mes": "2026-10-20", "avancoPlanejado": 65.6, "avancoReal": 50.0, "spi": 0.76,
      "custoRealAcumulado": 60000.00, "valorAgregado": 50000.00, "cpi": 0.83 },
    { "mes": "2026-11-01", "avancoPlanejado": 75.4, "avancoReal": null, "spi": null,
      "custoRealAcumulado": 60000.00, "valorAgregado": null, "cpi": null },
    { "mes": "2026-12-01", "avancoPlanejado": 100.0, "avancoReal": null, "spi": null,
      "custoRealAcumulado": 60000.00, "valorAgregado": null, "cpi": null }
  ],
  "truncado": false,
  "limiteMeses": 120,
  "avisos": [],
  "formulasProvisorias": true,
  "rotuloFormulas": "Fórmulas provisórias, ainda não confirmadas com o engenheiro: SPI = avanço real ÷ planejado; CPI = valor agregado (avanço real × contratado) ÷ custo real. O sistema não guarda o histórico de avanço: a evolução mensal do passado (avanço real, valor agregado, SPI e CPI) é uma ESTIMATIVA; só o ponto de hoje é exato e bate com o dashboard. Indicadores de qualidade (não conformidades, acidentes, checklists) ainda não existem no sistema."
}
```

**Obra sem dados:** 200 com `avancoReal`/`avancoPlanejado` 0, `spi`/`cpi`/`fimProjetado`/`desvioPrazoDias` `null`, `serieMensal: []` e avisos (nunca 404).

**Erros:** 401 sem token (sem corpo), 403 Client (qualquer obra, existente ou não; sem corpo), 404 obra inexistente (Admin/Master).

---

## Módulo Financeiro

Lançamentos de custo de uma obra, com a flag `visivelCliente` (SPEC §5 item 5): o cliente só enxerga o que o
Admin/Master liberou (padrão `false`), em DTO reduzido; o filtro é feito no SQL. Todo endpoint com id de lançamento ou
anexo resolve o `obra_id`, chama `EnsureAccessAsync` (403) e só então lê/grava com `WHERE id AND obra_id`.
Ordem de erros: 401 sem token → 403 (cliente / sem acesso à obra, **antes** de validar o corpo) → 404 → 400.

**Formatos:** datas `yyyy-MM-dd`; `createdAt`/`uploadedAt` ISO 8601 UTC; `valor` decimal com ponto (`NUMERIC(14,2)`:
> 0, no máximo 2 casas, até 999999999999.99); IDs GUID; JSON em camelCase. `categoria` **entra** em snake_case
(`mao_de_obra`, `material`, `equipamento`; o PascalCase também é aceito) e **sai** em PascalCase (`MaoDeObra`, `Material`,
`Equipamento`, o `ToString()` do enum `item_tipo`). Erro de validação (400): `{ "title", "status", "errors": { "Campo": ["msg"] } }`;
outros 400: `{ "message": "..." }`.

**DTO admin (`FinanceiroLancamentoResponse`):**
```json
{
  "id": "aa0e8400-e29b-41d4-a716-446655440000",
  "obraId": "770e8400-e29b-41d4-a716-446655440000",
  "categoria": "Material",
  "descricao": "Cimento CP-II",
  "valor": 1500.00,
  "dataLancamento": "2026-09-10",
  "mesCompetencia": "2026-09-01",
  "createdByUserId": "11111111-1111-1111-1111-111111111111",
  "visivelCliente": false,
  "createdAt": "2026-09-10T13:00:00Z",
  "anexos": [
    { "id": "bb0e8400-e29b-41d4-a716-446655440000", "nomeArquivo": "nota-fiscal.pdf", "contentType": "application/pdf", "tamanhoBytes": 10240, "uploadedAt": "2026-09-10T13:05:00Z" }
  ]
}
```

**DTO cliente (`FinanceiroLancamentoClienteResponse`):** `id, obraId, categoria, descricao, valor, dataLancamento, mesCompetencia, anexos`
(sem `createdByUserId`, `visivelCliente`, `createdAt`).

### 1. Categorias (select do front)
**GET** `/financeiro/categorias` — Admin, Master

```json
[
  { "valor": "mao_de_obra", "rotulo": "Mão de obra" },
  { "valor": "material", "rotulo": "Material" },
  { "valor": "equipamento", "rotulo": "Equipamento" }
]
```
A categoria é o enum `item_tipo` do Postgres; a tabela `categorias` do SPEC §9 ainda não é usada pelo financeiro
(`categoria_id` fica nulo). CRUD de categorias é backlog (exige script novo).

### 2. Criar lançamento
**POST** `/financeiro/lancamentos` — Admin, Master

```json
{ "obraId": "770e8400-...", "categoria": "material", "descricao": "Cimento CP-II", "valor": 1500.00,
  "dataLancamento": "2026-09-10", "mesCompetencia": "2026-09-01", "visivelCliente": false }
```
`visivelCliente` é opcional (padrão `false`). Respostas: **201** (DTO admin, `Location: /financeiro/lancamentos/{id}`),
400 (validação), 403 (sem acesso à obra), **404** (obra inexistente).

### 3. Listar lançamentos da obra
**GET** `/obras/{obraId}/financeiro/lancamentos?pageIndex=0&pageSize=20` — qualquer usuário com acesso à obra

Mais recente primeiro (`dataLancamento`, `createdAt`). `pageIndex >= 0`, `pageSize` 1..100 (400 `{ message }`).
Resposta paginada `{ totalItems, pageIndex, pageSize, items }`:
- **Admin/Master:** todos os lançamentos (liberados ou não), DTO admin. Filtros opcionais (todos parametrizados no SQL,
  valores inválidos = 400 `{ message }`): `visivelCliente=true|false`, `categoria=mao_de_obra|material|equipamento`,
  `competencia=yyyy-MM` (mês inteiro de `mesCompetencia`). Vazio = sem filtro. Ex.: `?visivelCliente=false&competencia=2026-10`.
- **Cliente:** só os liberados, DTO cliente; os filtros são ignorados.

### 4. Resumo da obra (custo real: só Admin/Master)
**GET** `/obras/{obraId}/financeiro/resumo` — Admin, Master (cliente = **403**, mesmo da própria obra)

```json
{ "totalLancado": 2000.50, "totalLiberadoCliente": 1500.00, "totalNaoLiberado": 500.50,
  "quantidadeLancamentos": 2, "quantidadeLiberada": 1, "quantidadeNaoLiberada": 1 }
```
Um único SQL agregado (`WHERE obra_id`). Obra sem lançamentos = zeros (200). "Liberado" = `visivelCliente = true`.

### 5. Detalhe
**GET** `/financeiro/lancamentos/{id}` — qualquer usuário com acesso à obra. Admin: DTO admin (qualquer lançamento da obra).
Cliente: DTO cliente; lançamento não liberado ou de outra obra = **404**.

### 6. Editar lançamento
**PUT** `/financeiro/lancamentos/{id}` — Admin, Master

```json
{ "categoria": "equipamento", "descricao": "Betoneira alugada", "valor": 2300.75,
  "dataLancamento": "2026-10-05", "mesCompetencia": "2026-10-01", "visivelCliente": true }
```
Mesmos campos do POST, **sem** `obraId` (a obra nunca troca; se vier no JSON, é ignorado). `visivelCliente` omitido/`null` mantém
o valor atual. `UPDATE ... WHERE id AND obra_id`. Respostas: **200** (DTO admin atualizado), 400, 403, 404.
Auditoria `lancamento_editado` (entidade `financeiro_lancamento`): `{ "obraId": "...", "campos": ["valor","descricao"] }`
(só nomes dos campos alterados; nada alterado = sem registro).

### 7. Excluir lançamento
**DELETE** `/financeiro/lancamentos/{id}` — Admin, Master. **204**, 403, 404.

Exclusão **definitiva** (sem lixeira): os anexos saem do banco por `ON DELETE CASCADE` e os arquivos são apagados do R2 em
seguida (falha no R2 não desfaz: responde 204 e registra aviso no log). Auditoria `lancamento_excluido`:
`{ "obraId": "...", "quantidadeAnexos": 1 }`.

### 8. Liberar/ocultar para o cliente
**PATCH** `/financeiro/lancamentos/{id}/visibilidade` — Admin, Master. Body `{ "visivelCliente": true }`.
**200** (DTO admin), 403 (cliente, antes de validar o corpo), 404. Auditoria `lancamento_visibilidade_alterada`:
`{ "obraId", "statusAnterior": "oculto", "statusNovo": "liberado", "lote": false }` (sem registro se o valor não mudou).

**PATCH** `/obras/{obraId}/financeiro/lancamentos/visibilidade` — Admin, Master (lote)

```json
{ "ids": ["aa0e8400-...", "cc0e8400-..."], "visivelCliente": true }
```
Máximo **200** ids (repetidos contam uma vez). Tudo-ou-nada: `UPDATE ... WHERE id = ANY(@Ids) AND obra_id = @ObraId` só grava se a
contagem bater; se **algum** id não for desta obra (inexistente ou de outra obra, indistinguíveis) → **400**
`{ "errors": { "Ids": ["Um ou mais lancamentos informados nao pertencem a esta obra."] } }` sem alterar nenhum. Sucesso:
**200** `{ "atualizados": 2, "visivelCliente": true }`. Auditoria: um registro `lancamento_visibilidade_alterada` por lançamento
cujo valor mudou (`"lote": true`). 400 também para lista vazia, > 200 ou id vazio.

### 9. Anexar arquivo
**POST** `/financeiro/lancamentos/{id}/anexos` — Admin, Master. `multipart/form-data`, campo `file`.

Máx 10 MB; extensão + MIME + magic bytes (`FileUploadValidator`: jpg, jpeg, png, webp, gif, pdf, doc, docx, xls, xlsx, txt).
Máximo **10 anexos por lançamento** (o 11º = **400** `{ "message": "Cada lancamento aceita no maximo 10 anexos." }`, nada vai ao R2).
Nome do arquivo vazio ou com mais de **255 caracteres** = **400** `{ "message": "O nome do arquivo deve ter de 1 a 255 caracteres." }` (nada vai ao R2).
Se o banco falhar depois do upload, o objeto é removido do R2 e a API responde 500.
**201** `{ "id", "nomeArquivo", "contentType", "tamanhoBytes", "uploadedAt" }` (`Location: /financeiro/anexos/{id}`), 400, 403, 404.
A chave no R2 é `obras/{obraId}/financeiro/{lancamentoId}/{guid}{ext}` (sem o nome original, nunca exposta).

### 10. Baixar anexo
**GET** `/financeiro/anexos/{anexoId}/download` — qualquer usuário com acesso à obra. Cliente só baixa de lançamento liberado da
própria obra (oculto = 404). Resposta: arquivo, `X-Content-Type-Options: nosniff`. O front busca com o token (fetch → blob).

### 11. Remover anexo
**DELETE** `/financeiro/anexos/{anexoId}` — Admin, Master. **204**, 403, 404. Resolve a obra pelo anexo →
`EnsureAccessAsync` → `DELETE ... WHERE a.id AND l.obra_id` → apaga do R2 (falha no R2 = 204 + aviso no log).
Auditoria `lancamento_anexo_removido` (entidade `financeiro_lancamento`, id do lançamento): `{ "obraId", "anexoId" }`.

---

## Módulo Relatórios Fotográficos

Registro visual da obra, por **mês** (`tipo = "mensal"`, usa `competencia`) ou por **etapa** (`tipo = "etapa"`, usa `etapaId`)
(SPEC §6 item 11 e §7). O schema (script 005) não tem rascunho/publicação nem unicidade: **o cliente da obra vê o mesmo que o
admin**, e pode haver mais de um relatório por mês/etapa. Todo endpoint com id de relatório ou foto resolve o `obra_id`, chama
`EnsureAccessAsync` (403) e só então lê/grava com `WHERE id AND obra_id`. Ordem de erros: 401 sem token → 403 (cliente /
sem acesso à obra, **antes** de validar o corpo) → 404 → 400. O cliente é somente leitura: toda escrita é `AdminOrMaster`.

**Formatos:** datas `yyyy-MM-dd`; `createdAt` ISO 8601 UTC; IDs GUID; JSON em camelCase. Erro de validação de corpo JSON (400):
`{ "title", "status", "errors": { "Campo": ["msg"] } }`; outros 400 (upload): `{ "message": "..." }`. A chave do bucket
(`storage_key`) **nunca** aparece em resposta nenhuma; a imagem sai só por `GET /fotos/{id}/arquivo`.

**DTO do relatório (`RelatorioFotograficoResponse`, admin e cliente):**
```json
{
  "id": "cc0e8400-e29b-41d4-a716-446655440000",
  "obraId": "770e8400-e29b-41d4-a716-446655440000",
  "tipo": "mensal",
  "etapaId": null,
  "titulo": "Setembro",
  "competencia": "2026-09-01",
  "createdAt": "2026-10-12T10:00:00Z",
  "quantidadeFotos": 2,
  "fotos": [
    { "id": "dd0e8400-...", "dataFoto": "2026-09-05", "descricao": "Fundacao", "ordem": 0, "createdAt": "2026-10-12T10:10:00Z" },
    { "id": "ee0e8400-...", "dataFoto": null, "descricao": null, "ordem": 1, "createdAt": "2026-10-12T10:11:00Z" }
  ]
}
```
Fotos em ordem estável (`ordem`, `createdAt`, `id`); relatórios do mais novo para o mais antigo (`createdAt DESC`, `id`).

### 1. Listar relatórios da obra
**GET** `/obras/{obraId}/relatorios-fotograficos` — qualquer usuário com acesso à obra. **200** array de `RelatorioFotograficoResponse`
(cada um com suas fotos e `quantidadeFotos`, numa consulta só), 403. Sem paginação (backlog).

### 2. Detalhe
**GET** `/relatorios-fotograficos/{id}` — qualquer usuário com acesso à obra. **200**, 403, 404.

### 3. Criar relatório
**POST** `/relatorios-fotograficos` — Admin, Master

```json
{ "obraId": "770e8400-...", "tipo": "mensal", "etapaId": null, "titulo": "Outubro", "competencia": "2026-10-01" }
```
`tipo`: `mensal` ou `etapa` (qualquer caixa; sai minúsculo). `titulo`: 1 a 150 caracteres (aparado). `competencia`: opcional,
anos 2000–2100. `etapaId`: opcional; se vier, **precisa ser da mesma obra**. Ordem: acesso à obra (403) → validação (400) →
obra existe (404) → etapa da obra (400). **201** (DTO, `Location: /relatorios-fotograficos/{id}`, `fotos: []`), 400, 403, **404** (obra inexistente).
Etapa inexistente e etapa de outra obra dão o **mesmo** 400:
`{ "errors": { "EtapaId": ["A etapa informada deve ser desta obra."] } }`.

### 4. Editar relatório
**PUT** `/relatorios-fotograficos/{id}` — Admin, Master

```json
{ "tipo": "etapa", "etapaId": "ff0e8400-...", "titulo": "Fundacao concluida", "competencia": null }
```
Substitui `tipo`, `etapaId`, `titulo` e `competencia` (mande todos; `null` limpa etapa/competência). A obra **nunca** troca (um `obraId`
no JSON é ignorado). **200** (DTO com as fotos), 400 (inclui o 400 de `EtapaId` acima), 403, 404. Auditoria
`relatorio_fotografico_editado` (entidade `relatorio_fotografico`): `{ "obraId": "...", "campos": ["titulo","competencia"] }`
(só nomes dos campos que mudaram; nada alterado = sem registro).

### 5. Excluir relatório
**DELETE** `/relatorios-fotograficos/{id}` — Admin, Master. **204**, 403, 404. Exclusão **definitiva** (sem lixeira): as chaves das
fotos são lidas e o relatório apagado na mesma transação (fotos saem por `ON DELETE CASCADE`); depois os arquivos saem do R2 (falha
no R2 não desfaz: 204 + aviso no log). Auditoria `relatorio_fotografico_excluido`: `{ "obraId", "quantidadeFotos": 2 }`.

### 6. Enviar foto
**POST** `/relatorios-fotograficos/{id}/fotos?dataFoto=2026-10-01&descricao=Viga&ordem=3` — Admin, Master. `multipart/form-data`,
campo `file`; **`dataFoto`, `descricao` e `ordem` vão na query string** (todos opcionais).

- Arquivo: máx 10 MB, extensão + MIME + magic bytes (`FileUploadValidator`) e **só imagem**: `.jpg`, `.jpeg`, `.png`, `.webp`, `.gif`
  (outro tipo = 400 `{ message }`).
- Máximo **100 fotos por relatório**: a 101ª = **400** `{ "message": "Cada relatorio aceita no maximo 100 fotos." }`, nada vai ao R2.
  A contagem é refeita dentro de uma transação que trava o relatório (`FOR UPDATE`), então uploads simultâneos não passam do limite.
- Nome do arquivo vazio ou com mais de **255 caracteres** = **400** `{ "message": "O nome do arquivo deve ter de 1 a 255 caracteres." }`
  (antes do R2; o nome não é gravado, só a extensão entra na chave).
- `descricao` até 255 caracteres (aparada; vazia vira `null`); `dataFoto` entre 2000-01-01 e **amanhã** (UTC); `ordem` de 0 a 100000.
  Fora disso = 400 `{ "message": "..." }` (antes do R2). **Sem `ordem`, a foto vai para o fim** (maior ordem + 1).
- Se o banco falhar depois do upload, ou se a corrida estourar o limite, o objeto é removido do R2 (500 / 400 respectivamente).
- Chave no R2: `obras/{obraId}/relatorios-fotograficos/{relatorioId}/{guid}{ext}` (sem o nome original, nunca exposta).

**201** (`Location: /fotos/{id}`), 400, 403, 404:
```json
{ "id": "dd0e8400-...", "dataFoto": "2026-10-01", "descricao": "Viga", "ordem": 3, "createdAt": "2026-10-12T10:10:00Z" }
```

### 7. Editar foto
**PATCH** `/fotos/{fotoId}` — Admin, Master. **Parcial**: só muda o campo que estiver no JSON; `descricao` e `dataFoto` aceitam
`null` (limpam); `ordem` não aceita `null`. Fotos de outro relatório não são alcançáveis: o `UPDATE` é preso à obra (`JOIN` com o relatório).

```json
{ "descricao": "Fachada norte", "dataFoto": null, "ordem": 4 }
```
**200** (`FotoResponse` atualizada), 403, 404, 400 (`{ "errors": { "Descricao" | "DataFoto" | "Ordem" | "Body": ["msg"] } }`: corpo vazio / sem
nenhum dos três campos, tipo errado, descrição > 255, data fora de 2000–amanhã ou fora de `yyyy-MM-dd`, ordem fora de 0–100000).
Auditoria `foto_editada` (entidade `relatorio_fotografico`, id do relatório): `{ "obraId", "fotoId", "campos": ["descricao","ordem"] }`
(nomes dos campos **enviados**, sem a descrição).

### 8. Remover foto
**DELETE** `/fotos/{fotoId}` — Admin, Master. **204**, 403, 404. Foto → obra → acesso → `DELETE ... WHERE f.id AND r.obra_id` → apaga do R2
(falha no R2 = 204 + aviso no log). Auditoria `foto_removida`: `{ "obraId", "fotoId" }`.

### 9. Reordenar em lote
**PATCH** `/relatorios-fotograficos/{id}/fotos/ordem` — Admin, Master

```json
{ "fotos": [ { "id": "ee0e8400-...", "ordem": 0 }, { "id": "dd0e8400-...", "ordem": 1 } ] }
```
Máximo **200** fotos; `ordem` de 0 a 100000; ids sem repetição; as fotos não citadas ficam como estão. Tudo-ou-nada numa transação com o
relatório travado: se **alguma** foto não for **deste relatório** (inexistente, de outro relatório ou de outra obra, indistinguíveis) → **400**
`{ "errors": { "Fotos": ["Uma ou mais fotos informadas nao pertencem a este relatorio."] } }` sem alterar nenhuma. Sucesso: **200** com
**todas** as fotos do relatório (`FotoResponse[]`) na nova ordem. 400 também para lista vazia, > 200, id vazio, id repetido ou ordem inválida;
403 (cliente, antes de validar o corpo); 404 (relatório inexistente). Auditoria `fotos_reordenadas` (um registro): `{ "obraId", "quantidade": 2 }`.

### 10. Baixar foto
**GET** `/fotos/{fotoId}/arquivo` — qualquer usuário com acesso à obra (cliente só da própria). Resposta: a imagem
(`image/jpeg|png|webp|gif` pela extensão da chave), `Content-Disposition` fixo `foto-{id}{ext}`, `X-Content-Type-Options: nosniff`.
O front busca com o token (fetch → blob → object URL), pois `<img src>` não envia `Authorization`.

---

## Módulo Relatórios Mensais

"Relatório ao cliente" no admin (SPEC §6 item 13: edição + histórico) e "Relatório mensal" somente leitura no cliente (SPEC §5 item 8).
Máquina de estados: `draft` → `published` (sem despublicar). Um relatório por obra e mês (`UNIQUE (obra_id, competencia)`); a
`competencia` é sempre gravada no **dia 1** do mês informado. Todo endpoint com id de relatório resolve só o `obra_id`, chama
`EnsureAccessAsync` (403) e só então lê/grava com `WHERE id = @Id AND obra_id = @ObraId`. Ordem de erros: 401 → 403 (cliente / sem acesso à
obra, **antes** de ler o corpo) → 404 → 400 (corpo) → 409 (estado). Cliente é somente leitura. Editar, publicar e excluir são um único
comando SQL condicionado a `status = 'draft'`, então não há corrida entre editar e publicar (quem perde recebe 409).

**Formatos:** datas ISO 8601 UTC (`competencia` = `yyyy-MM-dd`); IDs GUID; JSON em camelCase. 400 de corpo:
`{ "title", "status", "errors": { "Campo": ["msg"] } }` (campos `ObraId`, `Competencia`, `Conteudo`). 409: `{ "message": "..." }`.
`conteudo` é **texto puro** (até **20000** caracteres, não vazio, quebras de linha e tabulação permitidas; recusa caracteres de controle e de
direção do texto U+202A–202E / U+2066–2069): o servidor não interpreta HTML e o front deve exibir como texto.

**DTO Admin/Master (`RelatorioMensalResponse`):**
```json
{
  "id": "ee0e8400-e29b-41d4-a716-446655440000",
  "obraId": "770e8400-e29b-41d4-a716-446655440000",
  "competencia": "2026-10-01",
  "conteudo": "Obra segue no prazo.",
  "status": "draft",
  "publishedAt": null,
  "createdByUserId": "550e8400-e29b-41d4-a716-446655440000",
  "createdAt": "2026-10-21T10:00:00Z",
  "updatedAt": "2026-10-21T10:00:00Z"
}
```
**DTO do cliente (`RelatorioMensalClienteResponse`):** `id, obraId, competencia, conteudo, status, publishedAt, createdAt` (sem
`createdByUserId` nem `updatedAt`; só publicados; rascunho = 404 por id e ausente da lista, independentemente de `onlyPublished`).

### 1. Criar relatório (rascunho)
**POST** `/relatorios-mensais` — Admin, Master
```json
{ "obraId": "770e8400-...", "competencia": "2026-10-17", "conteudo": "Obra segue no prazo." }
```
Ordem: acesso à obra (403 para cliente) → corpo (400) → obra existe → mês livre. **201** (`Location: /relatorios-mensais/{id}`, DTO admin,
`competencia` = `2026-10-01`), 400, 403, **404** (obra inexistente), **409** (já existe relatório da obra nesse mês).
Auditoria `relatorio_mensal_criado` (entidade `relatorio_mensal`): `{ "obraId": "..." }`.

### 2. Listar relatórios da obra
**GET** `/obras/{obraId}/relatorios-mensais?onlyPublished=false` — qualquer usuário com acesso à obra. **200** array (competência mais nova
primeiro). Admin/Master: todos (DTO admin; `onlyPublished=true` filtra no SQL). Cliente: **sempre** só publicados (DTO cliente). Sem paginação:
há no máximo um por mês (limitado pelo `UNIQUE`). 403 sem acesso à obra.

### 3. Detalhe
**GET** `/relatorios-mensais/{id}` — qualquer usuário com acesso à obra. **200** (admin: DTO admin; cliente: DTO cliente), 403, 404 (inexistente;
para o cliente, também rascunho).

### 4. Editar rascunho
**PUT** `/relatorios-mensais/{id}` — Admin, Master
```json
{ "competencia": "2026-10-01", "conteudo": "Texto novo." }
```
Substitui os dois campos (a obra, o status e o autor não mudam). Ordem: 404 → 403 → 400 (corpo) → 409. **200** (DTO admin), 400, 403, 404,
**409** `{ "message": "Relatorio publicado nao pode ser editado." }` (publicado) ou `{ "message": "Ja existe um relatorio desta obra para a
competencia informada." }` (mês já usado por outro relatório). Auditoria `relatorio_mensal_editado`: `{ "obraId", "campos": ["competencia","conteudo"] }`
(só os nomes dos campos que mudaram; nada alterado = sem registro).

### 5. Excluir rascunho
**DELETE** `/relatorios-mensais/{id}` — Admin, Master. Definitivo (sem lixeira). **204**, 403, 404, **409**
`{ "message": "Relatorio publicado nao pode ser excluido." }`. Auditoria `relatorio_mensal_excluido`: `{ "obraId" }`.

### 6. Publicar
**POST** `/relatorios-mensais/{id}/publish` — Admin, Master (sem corpo). **200** (DTO admin com `status = "published"` e `publishedAt`), 403, 404,
**409** `{ "message": "Relatorio ja esta publicado." }`. Auditoria `relatorio_mensal_publicado`: `{ "obraId" }`.

### 7. Histórico
**GET** `/relatorios-mensais/{id}/historico` — Admin, Master. **200** array do mais novo para o mais antigo (até 100):
```json
[
  { "acao": "relatorio_mensal_publicado", "userId": "550e8400-...", "userName": "Ana Admin", "createdAt": "2026-10-21T12:00:00Z", "campos": [] },
  { "acao": "relatorio_mensal_editado", "userId": "550e8400-...", "userName": "Ana Admin", "createdAt": "2026-10-21T11:00:00Z", "campos": ["conteudo"] },
  { "acao": "relatorio_mensal_criado", "userId": "550e8400-...", "userName": "Ana Admin", "createdAt": "2026-10-21T10:00:00Z", "campos": [] }
]
```
Vem da auditoria (`log_auditoria`), nunca traz o texto. `userName` é `null` se o usuário não existir mais. Relatórios publicados antes da
auditoria (ou criados por outro caminho) devolvem lista vazia. 403 (cliente), 404 (inexistente). Excluído não tem histórico (o relatório some).

---

## Módulo Projetos/Documentos

Documentos técnicos (plantas, memoriais) de uma obra, opcionalmente ligados a uma etapa (SPEC §5 item 9 e §6 item 12). Todo
endpoint com id de documento resolve o `obra_id`, chama `EnsureAccessAsync` (403) e só então lê/grava com `WHERE id AND obra_id`.
Ordem de erros: 401 sem token → 403 (cliente / sem acesso à obra, **antes** de ler o corpo ou o arquivo) → 404 → 400. O cliente é
somente leitura (lista e download da própria obra); toda escrita é `AdminOrMaster`.

**Formatos:** `uploadedAt` ISO 8601 UTC; IDs GUID; JSON em camelCase. Validação de corpo JSON (400):
`{ "title", "status", "errors": { "Campo": ["msg"] } }`; outros 400 do upload: `{ "message": "..." }`. A chave do bucket
(`storage_key`) **nunca** aparece em resposta; o arquivo sai só por `GET /projetos/{id}/download`.

**DTO do documento (`ProjetoDocumentoResponse`, admin e cliente; não há campo interno):**
```json
{
  "id": "ff0e8400-e29b-41d4-a716-446655440000",
  "obraId": "770e8400-e29b-41d4-a716-446655440000",
  "etapaId": "aa0e8400-e29b-41d4-a716-446655440000",
  "nome": "planta-baixa.pdf",
  "tipoDocumento": "Planta baixa",
  "uploadedAt": "2026-10-12T10:15:00Z"
}
```
`etapaId` e `tipoDocumento` podem ser `null`. Lista ordenada por ordem da etapa (sem etapa por último), `uploadedAt` mais novo primeiro,
`nome`, `id`.

### 1. Listar documentos da obra
**GET** `/obras/{obraId}/projetos` — qualquer usuário com acesso à obra. **200** array de `ProjetoDocumentoResponse` (sem paginação; no
máximo 200 por obra), 403. Obra inexistente devolve `[]` para Admin/Master.

### 2. Enviar documento
**POST** `/obras/{obraId}/projetos?etapaId={guid}&tipoDocumento=Planta%20baixa` — Admin, Master. `multipart/form-data`, campo `file`;
`etapaId` e `tipoDocumento` vão na **query string** (opcionais).

- Arquivo: máx 10 MB, extensão + MIME + magic bytes (`FileUploadValidator`) e **só estes tipos**: `.pdf`, `.jpg`, `.jpeg`, `.png`,
  `.webp`, `.gif` (o cliente visualiza) e `.doc`, `.docx`, `.xls`, `.xlsx`, `.dwg` (o cliente baixa). `.txt` (aceito pelo validador
  genérico) e ZIP = 400 `{ message }`.
- **DWG (AutoCAD)**, só neste endpoint (`FileUploadValidator.IsValidProjeto`; financeiro, fotos e demais módulos continuam recusando):
  extensão `.dwg` em qualquer caixa (a chave no R2 fica `{guid}.dwg`, minúscula); MIME `application/octet-stream`, `application/acad`,
  `application/x-acad`, `application/autocad_dwg`, `application/dwg`, `image/vnd.dwg`, `drawing/dwg` ou vazio (valem **só** para `.dwg`);
  magic bytes: os 6 primeiros bytes ASCII `AC1012`, `AC1014`, `AC1015`, `AC1018`, `AC1021`, `AC1024`, `AC1027` ou `AC1032` (R13 a
  2018+). Qualquer outro cabeçalho (texto, PDF, ZIP, EXE, DWG antigo `AC1.xx`/`AC1002`..`AC1009`/`MC0.0`), arquivo com menos de 6 bytes
  ou vazio = 400 `{ message }`, nada vai ao R2. No R2 o objeto é gravado como `application/octet-stream`. DWG é binário proprietário e
  pode conter OLE/links externos: o sistema só armazena e serve como download (anexo), nunca abre, converte nem gera prévia.
- Nome do arquivo: 1 a **255** caracteres, sem `/`, `\` nem caracteres de controle (400 `{ message }`, antes do R2). O nome vira o
  `nome` exibido/baixado; a chave no R2 é `obras/{obraId}/projetos/{guid}{ext}` (sem o nome original, nunca exposta).
- `tipoDocumento`: texto livre aparado, até **50** caracteres, sem controle (vazio = `null`); acima disso 400 `{ message }`.
- `etapaId`: precisa ser **da mesma obra**; inexistente e de outra obra dão o **mesmo** 400
  `{ "errors": { "EtapaId": ["A etapa informada deve ser desta obra."] } }`.
- Limite de **200 documentos por obra**: o 201º = **400** `{ "message": "Cada obra aceita no maximo 200 documentos de projeto." }`, nada
  vai ao R2. A contagem é refeita numa transação que trava a linha da obra (`FOR NO KEY UPDATE`), então uploads simultâneos não passam do
  limite. Se o `INSERT` falhar (500) ou o limite estourar na corrida (400), o objeto é removido do R2.
- Ordem: acesso (403) → arquivo (400) → obra existe (**404**) → limite → etapa → nome → tipo → extensão → R2.

**201** (`Location: /projetos/{id}`, corpo = DTO), 400, 403, 404 (obra inexistente). Auditoria `projeto_enviado` (entidade
`projeto_documento`, id do documento): `{ "obraId": "...", "etapaId": "..." | null }` (sem nome nem tipo).

### 3. Editar metadados
**PUT** `/projetos/{id}` — Admin, Master

```json
{ "nome": "Planta baixa rev. 2.pdf", "tipoDocumento": "Planta baixa", "etapaId": null }
```
**Substitui** os três campos: mande sempre todos (`tipoDocumento` e `etapaId` ausentes ou `null` **limpam**). O arquivo, a obra e a data
de envio nunca mudam (um `obraId` no JSON é ignorado). Regras: `nome` 1 a 255, sem barras/controle e **com a mesma extensão do arquivo**
(sem diferenciar maiúsculas; `planta` ou `planta.docx` num PDF = 400 `errors.Nome`); `tipoDocumento` até 50; `etapaId` da mesma obra
(senão o 400 `errors.EtapaId` acima). **200** (DTO atualizado), 400, 403, 404. Auditoria `projeto_editado`:
`{ "obraId", "campos": ["nome","tipoDocumento","etapaId"] }` (só nomes dos campos que mudaram; nada alterado = sem registro).

### 4. Excluir documento
**DELETE** `/projetos/{id}` — Admin, Master. **204**, 403, 404. Exclusão **definitiva** (sem lixeira): `DELETE ... WHERE id AND obra_id
RETURNING` e, com o banco confirmado, o arquivo sai do R2 (falha no R2 não desfaz: 204 + aviso no log, objeto órfão). Auditoria
`projeto_excluido`: `{ "obraId", "etapaId" }`. Se a auditoria falhar, o arquivo ainda é removido do R2 e a requisição responde 500.

### 5. Baixar documento
**GET** `/projetos/{id}/download` — qualquer usuário com acesso à obra (cliente só da própria). Resposta: o arquivo, com `Content-Type`
pela extensão da **chave** do R2 (não do nome editável), `X-Content-Type-Options: nosniff` e `Content-Disposition` com o `nome` do
documento (se o nome estiver vazio, tiver barras/controle ou extensão diferente da do arquivo: `projeto-{id}{ext}`). O front busca com o
token (fetch → blob); só PDF e imagem abrem no navegador, o resto baixa. Para `.dwg` o `Content-Type` é sempre
`application/octet-stream` (genérico, de propósito: nada tenta abrir) com `nosniff` e `Content-Disposition: attachment`. **200**, 403, 404.

---

## Módulo Fornecedores

Cadastro global de fornecedores de material (SPEC §6 item 15), sem escopo de obra (não usa `ObraAccessService`). **Uso interno:**
todas as rotas exigem `AdminOrMaster` (sem token = 401; Client = 403). Sem custo nem margem em nenhuma resposta.
**Schema novo: `database/schema/010_fornecedores_categoria_ativo.sql` precisa ser aplicado antes de usar**
(`psql -d khazobras_db -f database/schema/010_fornecedores_categoria_ativo.sql`): acrescenta `categoria` e `ativo`.

**Fora da 1.0.0 (backlog 1.1, sem modelo de dados):** pedidos, NFs, último pedido, total pago e aba Prestadores. O 1.0.0 é só o cadastro.

**DTO (`FornecedorResponse`):**
```json
{
  "id": "550e8400-e29b-41d4-a716-446655440000",
  "nome": "Cimento Forte Ltda",
  "cnpjCpf": "12.345.678/0001-95",
  "contato": "vendas@cimento.example.com",
  "categoria": "Cimento",
  "ativo": true,
  "createdAt": "2026-12-15T10:00:00Z",
  "updatedAt": "2026-12-15T10:00:00Z"
}
```
`cnpjCpf`, `contato` e `categoria` podem ser `null`. `cnpjCpf` volta como foi digitado. (Mudança em relação à versão anterior: o
corpo do POST passou a ter `categoria`/`ativo`, a resposta ganhou `categoria`, `ativo` e `updatedAt`; os campos antigos continuam.)

**Regras de corpo (POST e PUT):**

| Campo | Regra |
|---|---|
| `nome` | **Obrigatório**, até 150 caracteres. |
| `cnpjCpf` | Opcional, até 20. Só formato plausível: 11 (CPF) ou 14 (CNPJ) dígitos, com ou sem `.`, `-`, `/` e espaços (mesma regra da Empresa; **dígito verificador não é conferido**). |
| `contato` | Opcional, até 150 (texto livre). |
| `categoria` | Opcional, até 100 (texto livre; a tela pode sugerir as já usadas). |
| `ativo` | POST: opcional, padrão `true`. PUT: **obrigatório**. Booleano JSON (`"abc"`, `1` e `"true"` = 400). |

Textos são aparados (trim); vazio ou só espaços vira `null`; caracteres de controle (quebra de linha, tabulação, NUL) = 400.
400 vem como `{ "title", "status", "errors": { "Nome": ["..."] } }` (campos em PascalCase). JSON quebrado ou tipo errado também é 400
(nunca 500), já no binding, **antes** do 404 do PUT.

**Duplicidade de CNPJ/CPF (409):** comparação só pelos dígitos (`12.345.678/0001-95` = `12345678000195`), apenas quando informado.
Sem índice único: a checagem é da aplicação (script 010 só cria um índice comum de apoio, para não falhar em bases que já tenham
repetidos). **Corrida possível:** duas requisições simultâneas com o mesmo documento novo podem passar as duas; aceito (tela interna,
poucos usuários). A resposta não revela qual fornecedor tem o documento: `{ "message": "Já existe um fornecedor com este CNPJ/CPF." }`.

**Ativar/desativar:** só pelo `PUT` (substituição completa, sem `PATCH`), para manter pouca superfície. A tela deve mandar **todos** os
campos lidos do GET; se outro usuário editou o registro nesse meio tempo, o PUT sobrescreve (aceito, internamente são poucos usuários).
O fornecedor inativo continua listado e legível; "inativo" só filtra e sinaliza.

### 1. Criar fornecedor
**POST** `/fornecedores` — Admin, Master

```json
{ "nome": "Cimento Forte Ltda", "cnpjCpf": "12.345.678/0001-95", "contato": "vendas@cimento.example.com", "categoria": "Cimento", "ativo": true }
```
**201** (`Location: /fornecedores/{id}`, corpo = DTO). **Erros:** 400, 401 (sem token **ou token de usuário que não existe mais**, conferido
antes de gravar), 403, **409** (CNPJ/CPF já cadastrado). Auditoria: `fornecedor_criado` (entidade `fornecedor`, só o id; sem nome, documento nem contato).

### 2. Listar fornecedores
**GET** `/fornecedores?busca=&ativo=&categoria=` — Admin, Master

**200** array de DTO (lista simples, **sem paginação**: dezenas de fornecedores; ordenada por `nome`, depois `id`). Filtros opcionais, todos no SQL:

| Query | Efeito |
|---|---|
| `busca` | Texto **literal** (`%` e `_` não são curingas), sem diferenciar caixa, contido em `nome`, `contato` ou `cnpjCpf`. Os dígitos digitados também casam com o documento sem pontuação (`12345678000195` acha `12.345.678/0001-95`). Até 150 caracteres. |
| `ativo` | `true` ou `false`. Omitido = todos. Outro valor = 400. |
| `categoria` | Igual, sem diferenciar caixa. Até 100 caracteres. |

Parâmetro vazio ou só espaços equivale a omitido (menos `ativo=`: omita o parâmetro em vez de mandá-lo vazio). **Erros:** 400 (`ativo` inválido, `busca`/`categoria` longos), 401, 403.

### 3. Obter fornecedor
**GET** `/fornecedores/{id}` — Admin, Master. **200** (DTO), 401, 403, **404**.

### 4. Atualizar fornecedor
**PUT** `/fornecedores/{id}` — Admin, Master

Substituição completa (campo omitido vira `null`; `ativo` obrigatório). Ordem: 404 (existe?) → 400 (corpo) → 401 (usuário do token existe?) →
**409** (documento de **outro** registro; manter o próprio documento, com qualquer pontuação, não é conflito) → grava.

**200** (DTO atualizado). **Erros:** 400, 401, 403, **404**, **409**. Auditoria (só o id, sem dados): `fornecedor_atualizado` e, se `ativo`
mudou, também `fornecedor_ativado` ou `fornecedor_desativado`.

### 5. Remover fornecedor
**DELETE** `/fornecedores/{id}` — Admin, Master

**204**. Exclusão definitiva: nenhuma tabela referencia `fornecedores` (sem FK), então não há 409 por vínculo hoje. **Quando a 1.1 criar
pedidos/NFs com FK, a remoção com vínculo deve virar 409** ("desative em vez de remover") em vez de 500. **Erros:** 401, 403, **404**
(inclusive ao repetir a chamada). Auditoria: `fornecedor_removido`.

---

## Módulo Prestadores

Prestadores de serviço **por obra** (SPEC §6 item 17 e §9). Todas as rotas são aninhadas em `/obras/{obraId}/prestadores`. **Uso
interno:** exigem `AdminOrMaster` (sem token = 401; Client = 403). `valorContrato` é valor interno da obra: **nenhuma rota de cliente
expõe prestadores**. Não há script SQL novo (usa as colunas do script 006: `nome`, `funcao`, `valor_contrato`).

**Ordem de checagens em todas as rotas** (regra de escopo de obra): obra inexistente **404** → `ObraAccessService.EnsureAccessAsync`
(negado = **403**, `Results.Forbid()`) → prestador lido/gravado com `AND obra_id = @ObraId` (id de **outra obra = 404**, nada muda) →
corpo/parâmetros (**400**) → grava. Hoje `ObraAccessService` libera toda obra existente para Admin e Master (só o Client depende de
vínculo, e ele já cai na política), então o 403 de obra só ocorreria se esse modelo mudar.

**Mudança de contrato (sem consumidor, o front nunca usou):** as rotas planas antigas **`POST /prestadores`** (com `obraId` no corpo,
sem validação, auditoria nem checagem de acesso à obra) e **`GET /prestadores/{id}`** (sem filtro de obra) foram **removidas**; o
`obraId` agora vem só da rota. Achado preexistente do módulo corrigido: todas as rotas liam/gravavam sem `EnsureAccessAsync` nem
filtro de obra no SQL.

**DTO (`PrestadorResponse`):**
```json
{
  "id": "550e8400-e29b-41d4-a716-446655440000",
  "obraId": "0b1c2d3e-0000-4000-8000-000000000001",
  "nome": "Carlos Pedreiro",
  "funcao": "Pedreiro",
  "valorContrato": 15000.50,
  "createdAt": "2026-12-15T10:00:00Z",
  "updatedAt": "2026-12-15T10:00:00Z"
}
```
`funcao` e `valorContrato` podem ser `null`. Contato, status e pagamentos por prestador **não existem** (backlog 1.1).

**Regras de corpo (POST e PUT):**

| Campo | Regra |
|---|---|
| `nome` | **Obrigatório**, até 150 caracteres. |
| `funcao` | Opcional, até 100. |
| `valorContrato` | Opcional, número ≥ 0, até 999.999.999.999,99 (`NUMERIC(14,2)`) e no máximo 2 casas decimais. Texto no lugar de número = 400. |

Textos aparados (trim); vazio ou só espaços vira `null`; caracteres de controle = 400. `obraId` no corpo é ignorado (vale o da rota).
400 vem como `{ "title", "status", "errors": { "Nome": ["..."] } }`. JSON quebrado ou tipo errado também é 400 (nunca 500), já no binding.

### 1. Listar prestadores da obra
**GET** `/obras/{obraId}/prestadores?busca=` — Admin, Master

**200** array de DTO (lista simples, **sem paginação**, ordenada por `nome`, depois `id`). `busca` (opcional, até 150 caracteres): texto
**literal** (`%` e `_` não são curingas), sem diferenciar caixa, contido em `nome` ou `funcao`, no SQL; vazio equivale a omitido.
**Erros:** 400 (`busca` longa, só depois do acesso), 401, 403, **404** (obra).

### 2. Obter prestador
**GET** `/obras/{obraId}/prestadores/{id}` — Admin, Master. **200** (DTO). **Erros:** 401, 403, **404** (obra, prestador inexistente ou de outra obra).

### 3. Cadastrar prestador
**POST** `/obras/{obraId}/prestadores` — Admin, Master

```json
{ "nome": "Carlos Pedreiro", "funcao": "Pedreiro", "valorContrato": 15000.50 }
```
**201** (`Location: /obras/{obraId}/prestadores/{id}`, corpo = DTO). **Erros:** 400, 401 (sem token **ou token de usuário que não existe
mais**, conferido antes de gravar), 403, **404** (obra, antes do corpo). Auditoria: `prestador_criado` (entidade `prestador`, só o id;
sem nome, função nem valor).

### 4. Atualizar prestador
**PUT** `/obras/{obraId}/prestadores/{id}` — Admin, Master

Substituição completa (campo omitido vira `null`; só `nome` é obrigatório). Ordem: obra 404 → acesso 403 → prestador desta obra 404 →
corpo 400 → 401 (usuário do token existe?) → grava. **200** (DTO atualizado). **Erros:** 400, 401, 403, **404**. Auditoria: `prestador_atualizado`.

### 5. Remover prestador
**DELETE** `/obras/{obraId}/prestadores/{id}` — Admin, Master

**204**. Exclusão definitiva: nenhuma tabela referencia `prestadores` (sem FK), então não há 409 por vínculo hoje; quando uma tabela de
pagamentos por prestador (1.1) referenciar, a remoção com vínculo deve virar 409 em vez de 500. **Erros:** 401, 403, **404** (inclusive
ao repetir a chamada ou id de outra obra). Auditoria: `prestador_removido`.

---

## Módulo Estoque

Itens de estoque **por obra** e suas movimentações (SPEC §6 item 16 e §9). Todas as rotas são aninhadas em
`/obras/{obraId}/estoque/itens`. **Uso interno:** exigem `AdminOrMaster` (sem token = 401; Client = 403); **nenhuma rota de cliente
expõe estoque** (SPEC §5). Não há script SQL novo (usa `estoque_itens` e `estoque_movimentacoes` do script 006).

**Ordem de checagens em todas as rotas**: obra inexistente **404** → `ObraAccessService.EnsureAccessAsync` (negado = **403**,
`Results.Forbid()`) → item lido/gravado com `AND obra_id = @ObraId` (item de **outra obra = 404**, nada muda; a movimentação não tem
`obra_id`, então toda consulta a junta com o item e filtra pela obra) → corpo/parâmetros (**400**, depois do 404 do item nas rotas por
id) → saldo/vínculos (**409**) → grava. Hoje `ObraAccessService` libera toda obra existente para Admin e Master.

**Mudança de contrato (sem consumidor, o front nunca usou):** as rotas planas antigas **`POST /estoque/itens`** (com `obraId` no
corpo) e **`POST /estoque/itens/{itemId}/movimentacoes`** foram **removidas**; o `obraId` vem só da rota. Achado preexistente
corrigido: essas rotas e a listagem não chamavam `EnsureAccessAsync`, não filtravam `obra_id` no SQL, não validavam nem auditavam; a
movimentação e a atualização do saldo eram duas operações em conexões separadas (sem transação, com leitura-e-soma no serviço) e o saldo
podia ficar negativo. Agora movimentação + saldo são uma transação com `UPDATE ... SET quantidade_atual = quantidade_atual + @Delta
WHERE ... AND quantidade_atual + @Delta >= 0 RETURNING`, o que também protege contra duas saídas simultâneas.

**DTO do item (`EstoqueItemResponse`):**
```json
{
  "id": "550e8400-e29b-41d4-a716-446655440000",
  "obraId": "0b1c2d3e-0000-4000-8000-000000000001",
  "nome": "Cimento CP-II",
  "unidade": "saco",
  "quantidadeAtual": 100.00,
  "createdAt": "2026-12-16T10:00:00Z",
  "updatedAt": "2026-12-16T10:00:00Z"
}
```

**DTO da movimentação (`EstoqueMovimentacaoResponse`):** `{ id, itemId, tipo, quantidade, data, createdAt }`, com `tipo` em PascalCase
na resposta (`"Entrada"` ou `"Saida"`) e `data` em `yyyy-MM-dd`.

**Decisões onde o SPEC é omisso:**
- **Quantidade inicial:** não existe. O item nasce com saldo 0 e o saldo só muda por movimentação (registre uma entrada). Um campo
  `quantidadeInicial` no corpo é ignorado.
- **Remoção:** item **sem** movimentações é removido (204); item **com** movimentações = **409** (a FK é `ON DELETE CASCADE`, e a
  remoção apagaria o histórico). Não há exclusão em cascata.
- **Movimentações são imutáveis** na 1.0.0 (sem PUT nem DELETE). Erro de lançamento se corrige com a movimentação oposta.
- **Data da movimentação:** de 2000-01-01 até hoje (UTC); data futura = 400.
- **Saldo:** nunca negativo (saída maior que o saldo = 409) e no máximo 9.999.999.999,99 (entrada que estoura = 409); nada é gravado.
- **Fora da 1.0.0 (backlog 1.1):** estoque mínimo/alertas, custo unitário, vínculo com fornecedor, transferência entre obras,
  edição/estorno de movimentação.

**Regras de corpo do item (POST e PUT):** `nome` obrigatório, até 150 caracteres; `unidade` obrigatória, texto livre até 20
caracteres (sem enum). Textos aparados (trim); caracteres de controle = 400. 400 vem como `{ "title", "status", "errors": { ... } }`;
JSON quebrado ou tipo errado também é 400 (nunca 500), já no binding.

### 1. Listar itens da obra
**GET** `/obras/{obraId}/estoque/itens?busca=` — Admin, Master

**200** array de DTO (lista simples, **sem paginação**, ordenada por `nome`, depois `id`). `busca` (opcional, até 150 caracteres): texto
**literal** (`%` e `_` não são curingas), sem diferenciar caixa, contido em `nome` ou `unidade`, no SQL; vazio equivale a omitido.
**Erros:** 400 (`busca` longa, só depois do acesso), 401, 403, **404** (obra).

### 2. Obter item
**GET** `/obras/{obraId}/estoque/itens/{itemId}` — Admin, Master. **200** (DTO com o saldo atual). **Erros:** 401, 403, **404** (obra, item
inexistente ou de outra obra).

### 3. Cadastrar item
**POST** `/obras/{obraId}/estoque/itens` — Admin, Master

```json
{ "nome": "Cimento CP-II", "unidade": "saco" }
```
**201** (`Location: /obras/{obraId}/estoque/itens/{itemId}`, corpo = DTO com `quantidadeAtual` 0). **Erros:** 400, 401 (sem token **ou
token de usuário que não existe mais**, conferido antes de gravar), 403, **404** (obra). Auditoria: `estoque_item_criado` (entidade
`estoque_item`, só o id).

### 4. Atualizar item
**PUT** `/obras/{obraId}/estoque/itens/{itemId}` — Admin, Master

```json
{ "nome": "Cimento CP-III", "unidade": "kg" }
```
Altera nome e unidade; **nunca o saldo**. Ordem: obra 404 → acesso 403 → item desta obra 404 → corpo 400 → 401 (usuário do token
existe?) → grava. **200** (DTO). **Erros:** 400, 401, 403, **404**. Auditoria: `estoque_item_atualizado`.

### 5. Remover item
**DELETE** `/obras/{obraId}/estoque/itens/{itemId}` — Admin, Master

**204** se o item não tem movimentações. **409** `{ "message": "Este item tem movimentações e não pode ser removido." }` se tem. **Erros:**
401, 403, **404** (inclusive ao repetir a chamada ou item de outra obra). Auditoria: `estoque_item_removido`.

### 6. Histórico de movimentações do item
**GET** `/obras/{obraId}/estoque/itens/{itemId}/movimentacoes` — Admin, Master

**200** array de `EstoqueMovimentacaoResponse`, **limitado às 500 mais recentes**, ordenado por `data` desc, depois `createdAt` desc
(sem paginação). **Erros:** 401, 403, **404** (obra, item inexistente ou de outra obra).

### 7. Registrar movimentação
**POST** `/obras/{obraId}/estoque/itens/{itemId}/movimentacoes` — Admin, Master

```json
{ "tipo": "saida", "quantidade": 25.5, "data": "2026-12-16" }
```
`tipo`: `entrada` ou `saida` (snake_case no request, sem diferenciar caixa); `quantidade`: > 0, até 9.999.999.999,99 e 2 casas;
`data`: `yyyy-MM-dd` (ver decisões acima).

**201** (`Location: /obras/{obraId}/estoque/itens/{itemId}/movimentacoes`), corpo:
```json
{
  "movimentacao": {
    "id": "6a1f0000-0000-4000-8000-000000000002",
    "itemId": "550e8400-e29b-41d4-a716-446655440000",
    "tipo": "Saida",
    "quantidade": 25.50,
    "data": "2026-12-16",
    "createdAt": "2026-12-16T14:30:00Z"
  },
  "quantidadeAtual": 74.50
}
```
`quantidadeAtual` é o saldo do item logo depois do lançamento (o front não precisa reler o item). **Erros:** 400, 401 (inclui usuário do
token inexistente), 403, **404** (obra, item inexistente ou de outra obra; antes do corpo), **409** (`Saldo insuficiente: a saída é
maior que a quantidade em estoque.` ou entrada que passa do limite do saldo). Auditoria: `estoque_movimentacao_registrada` (entidade
`estoque_movimentacao`, id da movimentação; `detalhes` só com `{ tipo, quantidade }`, sem nome do item).

---

## Módulo Próximas ações

Lista de ações a fazer **por obra**, com responsável, prazo e status (SPEC §6 item 3; tabela Ação | Responsável | Prazo | Status do
protótipo). Todas as rotas são aninhadas em `/obras/{obraId}/proximas-acoes`. **Uso interno:** exigem `AdminOrMaster` (sem token = 401;
Client = 403 sem corpo); **nenhuma rota de cliente expõe próximas ações**. **Script SQL novo: `database/schema/011_proximas_acoes.sql`**
(tabela `proximas_acoes`; aplicar com `psql -d khazobras_db -f database/schema/011_proximas_acoes.sql` antes de usar).

**Ordem de checagens em todas as rotas**: obra inexistente **404** → `ObraAccessService.EnsureAccessAsync` (negado = **403**,
`Results.Forbid()`) → parâmetros da query (**400**, só na listagem) ou ação lida/gravada com `AND obra_id = @ObraId` (ação de **outra
obra = 404**, nada muda) → corpo (**400**, depois do 404 da ação nas rotas por id) → grava. Não há máquina de estados, então não há 409.

**DTO (`ProximaAcaoResponse`):**
```json
{
  "id": "550e8400-e29b-41d4-a716-446655440000",
  "obraId": "0b1c2d3e-0000-4000-8000-000000000001",
  "descricao": "Pedir cimento para a laje do 2º andar",
  "responsavel": "Fornecedor Silva",
  "prazo": "2026-12-20",
  "status": "EmAndamento",
  "atrasada": true,
  "createdAt": "2026-12-16T10:00:00Z",
  "updatedAt": "2026-12-16T10:00:00Z"
}
```
`responsavel` e `prazo` podem ser `null`. `status` na resposta em PascalCase (`Pendente`, `EmAndamento`, `Concluida`); no **request**
(corpo e filtro) em snake_case (`pendente`, `em_andamento`, `concluida`; aparado e sem diferenciar caixa).

**Decisões onde o SPEC é omisso:**
- **`atrasada`** não é coluna: é calculada no serviço a cada resposta = `prazo` anterior a **hoje em São Paulo** (UTC-3 fixo, o mesmo
  "hoje" do dashboard do cliente) **e** status diferente de `Concluida`. Prazo igual a hoje **não** está atrasado; sem prazo nunca está
  atrasada. Concluir uma ação vencida tira a marca.
- **Responsável é texto livre** (até 120): pode ser prestador, fornecedor, equipe ou pessoa; sem FK para usuário ou prestador.
- **Status** sem máquina de estados: qualquer status pode virar qualquer outro em qualquer direção (reabrir uma concluída é permitido).
- **Remoção** definitiva (nenhuma tabela referencia ações), auditada.
- **Sem notificação** ao cliente e **sem histórico** de mudanças de status/prazo (só a auditoria de criar, atualizar e remover).

**Regras de corpo (POST e PUT):** `descricao` obrigatória, aparada, até 300 caracteres; `responsavel` opcional, até 120; `prazo`
opcional, `yyyy-MM-dd`, entre 2000-01-01 e 2100-12-31 (**prazo no passado é aceito**, p.ex. para registrar algo já vencido); caractere
de controle (NUL, tab, quebra de linha) em texto = 400. `responsavel` só com espaços vira `null`. 400 vem como
`{ "title", "status", "errors": { ... } }`; JSON quebrado ou tipo errado também é 400 (nunca 500). O `obraId`, o `id`, `atrasada` e
datas de criação no corpo são ignorados.

### 1. Listar ações da obra
**GET** `/obras/{obraId}/proximas-acoes?busca=&status=` — Admin, Master

**200** array de DTO (lista simples, **sem paginação**, **teto de 500**). Ordem: **concluídas por último**; dentro de cada grupo,
`prazo` crescente com as **sem prazo no fim**; depois `createdAt` e `id`. `busca` (opcional, até 150 caracteres, sem caractere de
controle): texto **literal** (`%` e `_` não são curingas), sem diferenciar caixa, contido em `descricao` ou `responsavel`, no SQL
(`ILIKE ... ESCAPE '\'`); vazio equivale a omitido. `status` (opcional): `pendente`, `em_andamento` ou `concluida`; vazio = todos;
outro valor = 400. **Erros:** 400 (só depois do acesso), 401, 403, **404** (obra).

### 2. Obter ação
**GET** `/obras/{obraId}/proximas-acoes/{id}` — Admin, Master. **200** (DTO). **Erros:** 401, 403, **404** (obra, ação inexistente ou de
outra obra).

### 3. Cadastrar ação
**POST** `/obras/{obraId}/proximas-acoes` — Admin, Master

```json
{ "descricao": "Pedir cimento", "responsavel": "Fornecedor Silva", "prazo": "2026-12-20", "status": "pendente" }
```
Só `descricao` é obrigatória; `status` ausente = `pendente`. **201** (`Location: /obras/{obraId}/proximas-acoes/{id}`, corpo = DTO).
**Erros:** 400, 401 (sem token **ou token de usuário que não existe mais**, conferido antes de gravar), 403, **404** (obra). Auditoria:
`proxima_acao_criada` (entidade `proxima_acao`, só o id; sem `detalhes`).

### 4. Atualizar ação (substituição completa)
**PUT** `/obras/{obraId}/proximas-acoes/{id}` — Admin, Master

```json
{ "descricao": "Pedir cimento CP-II", "responsavel": null, "prazo": "2026-12-22", "status": "concluida" }
```
Substitui **todos** os campos: `responsavel` e `prazo` ausentes ou nulos **limpam** o campo; `status` é **obrigatório**. Ordem: obra 404 →
acesso 403 → ação desta obra 404 → corpo 400 → 401 (usuário do token existe?) → grava. **200** (DTO). **Erros:** 400, 401, 403, **404**.
Auditoria: `proxima_acao_atualizada`.

### 5. Remover ação
**DELETE** `/obras/{obraId}/proximas-acoes/{id}` — Admin, Master. **204** sem corpo. **Erros:** 401, 403, **404** (inclusive ao repetir a
chamada ou ação de outra obra). Auditoria: `proxima_acao_removida`.

---

## Módulo RDO

RDO, o diário de obra (SPEC §6 item 6, que só cita o nome; o escopo abaixo é decisão do dono): **um registro por obra e por dia**, feito
pelo engenheiro. Todas as rotas são aninhadas em `/obras/{obraId}/rdo`. **Uso interno:** exigem `AdminOrMaster` (sem token = 401; Client
= 403 sem corpo, **com ou sem corpo na requisição**); **o cliente não vê o RDO** (nenhuma rota de cliente, nenhum DTO de cliente alcança estes
tipos; há teste de reflexão). **Script SQL novo: `database/schema/012_rdo.sql`** (tabela `rdo`; aplicar com
`psql -d khazobras_db -f database/schema/012_rdo.sql` antes de usar).

**Ordem de checagens em todas as rotas**: obra inexistente **404** → `ObraAccessService.EnsureAccessAsync` (negado = **403**,
`Results.Forbid()`) → parâmetros da query (**400**, só na listagem) ou RDO lido/gravado com `AND obra_id = @ObraId` (RDO de **outra obra =
404**, nada muda; PUT e DELETE também) → corpo (**400**, depois do 404 do RDO no PUT) → data repetida na obra (**409**) → grava. Token de
usuário que não existe mais = **401** antes de gravar. (JSON quebrado ou de tipo errado é recusado pelo binder com 400 antes do handler,
como nos demais módulos.)

**DTO de detalhe (`RdoResponse`):**
```json
{
  "id": "550e8400-e29b-41d4-a716-446655440000",
  "obraId": "0b1c2d3e-0000-4000-8000-000000000001",
  "data": "2026-12-18",
  "climaManha": "Sol",
  "climaTarde": "ChuvaForte",
  "condicaoTrabalho": "Parcial",
  "equipe": [ { "funcao": "Pedreiro", "quantidade": 4 }, { "funcao": "Servente", "quantidade": 2 } ],
  "totalPessoas": 6,
  "servicosExecutados": "Concretagem da laje do 2º pavimento.",
  "ocorrencias": "Chuva forte às 15h; serviço externo parado.",
  "observacoes": null,
  "criadoPor": "Nome do engenheiro",
  "createdAt": "2026-12-18T21:00:00Z",
  "updatedAt": "2026-12-18T21:00:00Z"
}
```
`ocorrencias`, `observacoes` e `criadoPor` podem ser `null`. `totalPessoas` (soma das quantidades) é calculado pela API.

**DTO de resumo da listagem (`RdoResumoResponse`):** `{ id, data, climaManha, climaTarde, condicaoTrabalho, totalPessoas,
servicosExecutados, temOcorrencias }`; sem `equipe`, `ocorrencias`, `observacoes`, `obraId`, `criadoPor`. `servicosExecutados` vem
**truncado em 200 caracteres no total** (corta e termina em `…`, que conta no limite); o detalhe traz o texto inteiro.
`temOcorrencias` = há texto de ocorrências.

**Vocabulário.** No **response**, PascalCase: clima `Sol`, `Nublado`, `Chuva`, `ChuvaForte`; condição `Normal`, `Parcial`, `Paralisado`. No
**request**, snake_case (aparado, sem diferenciar caixa): clima `sol`, `nublado`, `chuva`, `chuva_forte`; condição `normal`, `parcial`,
`paralisado`. Datas `yyyy-MM-dd`.

**Regras de corpo (POST e PUT, iguais):**
- `data`: obrigatória; **não futura** (pelo "hoje" de São Paulo, UTC-3) e não anterior a 2000-01-01.
- `climaManha`, `climaTarde`, `condicaoTrabalho`: obrigatórios, dentro do vocabulário acima.
- `equipe`: opcional (ausente ou `null` = lista vazia); 0 a 30 itens `{ funcao, quantidade }`; `funcao` 1 a 80 (aparada, **sem caractere de
  controle**), **distinta** na lista sem diferenciar maiúsculas; `quantidade` inteira de 1 a 999 (obrigatória em cada item).
- `servicosExecutados`: obrigatório, 1 a 4000 (aparado). `ocorrencias`: opcional, até 4000. `observacoes`: opcional, até 2000. Vazio ou só
  espaços em opcional vira `null`.
- Texto longo aceita quebra de linha e tabulação (é texto de diário), mas **recusa os outros caracteres de controle** (NUL derrubaria o
  Postgres) e os de direção do texto, como o relatório ao cliente. `funcao` é de uma linha: recusa qualquer controle.
- `obraId`, `id`, `totalPessoas`, `criadoPor` e datas de criação no corpo são ignorados. 400 vem como `{ "title", "status", "errors": { ... } }`;
  erros de equipe aparecem como `Equipe`, `Equipe[0].Funcao`, `Equipe[1].Quantidade`.

### 1. Listar RDOs da obra
**GET** `/obras/{obraId}/rdo?pageIndex=0&pageSize=20&dataInicio=&dataFim=` — Admin, Master

**200** `{ "totalItems", "pageIndex", "pageSize", "items": [RdoResumoResponse] }`. `pageIndex` base 0 (padrão 0); `pageSize` 1 a 100 (padrão
20); `dataInicio` e `dataFim` (`yyyy-MM-dd`, ano 2000 a 2100, **inclusivos**, opcionais; vazio = ausente; `dataFim` não pode ser anterior a
`dataInicio`). Ordem: **data mais nova primeiro**, desempate por `id` (estável entre páginas). `totalItems` é o total **do filtro**.
**Erros:** 400 (`errors.paginacao`, `errors.dataInicio`, `errors.dataFim`; **só depois do acesso**), 401, 403, **404** (obra).

### 2. Obter RDO
**GET** `/obras/{obraId}/rdo/{id}` — Admin, Master. **200** (`RdoResponse`). **Erros:** 401, 403, **404** (obra, RDO inexistente ou de outra
obra).

### 3. Registrar RDO
**POST** `/obras/{obraId}/rdo` — Admin, Master

```json
{
  "data": "2026-12-18",
  "climaManha": "sol",
  "climaTarde": "chuva_forte",
  "condicaoTrabalho": "parcial",
  "equipe": [ { "funcao": "Pedreiro", "quantidade": 4 }, { "funcao": "Servente", "quantidade": 2 } ],
  "servicosExecutados": "Concretagem da laje do 2º pavimento.",
  "ocorrencias": "Chuva forte às 15h; serviço externo parado.",
  "observacoes": null
}
```
**201** (`Location: /obras/{obraId}/rdo/{id}`, corpo = `RdoResponse`; o autor é o usuário do token). **Erros:** 400, 401 (sem token **ou token
de usuário que não existe mais**), 403, **404** (obra), **409** (já existe RDO desta obra nesta data: `{ "message": "Ja existe um RDO desta
obra nesta data." }`; vale também quando a duplicata só aparece na gravação, por corrida, via violação de unicidade do Postgres). Auditoria:
`rdo_criado` (entidade `rdo`, só o id; sem `detalhes`).

### 4. Atualizar RDO (substituição completa)
**PUT** `/obras/{obraId}/rdo/{id}` — Admin, Master. Mesmo corpo do POST. Substitui **todos** os campos editáveis: `equipe`, `ocorrencias` e
`observacoes` ausentes ou nulos **limpam** o campo; obra e autor nunca mudam. Ordem: obra 404 → acesso 403 → RDO desta obra 404 → corpo 400 →
401 (usuário do token existe?) → data 409 → grava. Mudar a `data` para a de **outro** RDO da obra = **409**; manter a própria data é permitido.
**200** (`RdoResponse`). **Erros:** 400, 401, 403, **404**, **409**. Auditoria: `rdo_atualizado` com `detalhes` =
`{ "campos": ["climaManha", "servicosExecutados"] }` (só **nomes** dos campos alterados, nunca valores; lista vazia se nada mudou).

### 5. Remover RDO
**DELETE** `/obras/{obraId}/rdo/{id}` — Admin, Master. **204** sem corpo; exclusão definitiva (libera a data). **Erros:** 401, 403, **404**
(inclusive ao repetir a chamada ou RDO de outra obra). Auditoria: `rdo_removido` (só o id).

**Fora desta versão:** fotos no RDO (o relatório fotográfico já existe; pós-1.0.0), assinatura e PDF do RDO.

---

## Módulo Relatório consolidado (PDF)

PDF único com todos os registros da obra, por seção (SPEC §7). Gerado **na hora**, nada é salvo no R2. **Somente Admin e Master**
(`AdminOrMaster`): o cliente recebe o PDF entregue pelo engenheiro, por isso o conteúdo é só o que o cliente já pode ver. **O PDF nunca
tem custo real nem margem** (nada de Rentabilidade, KPIs, custo por categoria, lançamentos do Financeiro): o modelo do documento é um
conjunto de records próprio, sem nenhum tipo de custo (teste de reflexão em `RelatorioConsolidadoModeloTests`).

### 1. Gerar o PDF
**GET** `/obras/{obraId}/relatorio-consolidado` — Admin, Master. Sem parâmetros de query nem corpo.

**200** `Content-Type: application/pdf`, corpo binário (começa com `%PDF-`). Cabeçalhos:

| Cabeçalho | Valor |
|---|---|
| `Content-Disposition` | `attachment; filename="relatorio-consolidado-<slug>-<yyyy-MM-dd>.pdf"`. `<slug>` é o nome da obra só com `[a-z0-9-]` (sem acento, no máximo 60 caracteres; `obra` se não sobrar nada); a data é a de geração em São Paulo. O nome bruto da obra **nunca** vai ao cabeçalho. Só `filename` (ASCII), sem `filename*`. |
| `Cache-Control` | `no-store` |
| `X-Content-Type-Options` | `nosniff` |

Seções, nesta ordem (seção sem dados mostra "Sem registros."; nunca é erro): **capa** (obra, **cliente** (`clienteNome`, linha omitida se a obra não tem cliente informado), endereço, situação, datas, valor contratado, data de
geração, nome da empresa); **1. Resumo e avanço físico** (os mesmos números do dashboard do cliente); **2. Etapas**; **3. Medições** (status em
português, datas de aprovação e NF, itens que o cliente já vê); **4. Contratos e pagamentos recebidos**; **5. Relatórios mensais** (**só os
publicados**; o Markdown vira texto simples, HTML nunca é renderizado); **6. Relatório fotográfico** (por relatório mensal e por etapa, **imagens
embutidas**, no máximo **60 fotos**; as demais entram só como lista de legendas com a nota "N fotos adicionais não incluídas"; foto que não
pôde ser baixada, é maior que 4 MB, passa de **10.000 px de lado ou 25 megapixels** (dimensões lidas só do cabeçalho, sem decodificar; cabeçalho
ilegível também conta), é **GIF (nunca embutido no PDF)** ou não decodifica vira "legenda + (imagem indisponível)"); **7. Projetos e documentos técnicos** (lista,
sem embutir arquivos); **8. Diário de obra (RDO)** (todos em ordem cronológica crescente; limite de **400**: acima disso entram os 400 mais
recentes e uma nota; cada dia traz só data, clima da manhã e da tarde, condição de trabalho, equipe com função, quantidade e total, e
serviços executados. **`ocorrencias` e `observacoes` NÃO entram**: são anotações internas e o PDF pode ir ao cliente; nem existem no modelo
do documento). Rodapé em todas as páginas: nome da obra e "Página X de Y". Textos em português do Brasil; datas `dd/MM/yyyy`;
moeda `R$ 1.234,56` (formato fixo, não depende do servidor).

**Fora do PDF (pós-1.0.0):** Financeiro (custos), Rentabilidade, KPIs, Curva S, gráficos, assinatura digital, fotos de RDO, fornecedores,
prestadores, estoque, pipeline, notificações. O PDF não é armazenado nem enviado por e-mail.

**Erros** (todos sem corpo, exceto 429 e 504, que trazem `{ "message": "..." }` em português):

| Status | Quando |
|---|---|
| **401** | Sem token, ou token de usuário que não existe mais (checado **antes** de gerar e de gravar a auditoria). |
| **403** | Client (qualquer obra, inclusive a própria), sem corpo. |
| **404** | Obra inexistente. |
| **429** | Já há 2 PDFs sendo gerados nesta instância e a espera por uma vaga (5 s) acabou. Traz `Retry-After: 10`. A tela pode tentar de novo. |
| **504** | A geração passou de 60 s (consultas, fotos e PDF). A tela pede para tentar de novo. |

**Ordem dos checks:** obra 404 → acesso (`EnsureAccessAsync`, 403) → usuário do token 401 → vaga de geração 429 → leituras do banco, **todas
presas a `obra_id`** → só então o R2 (fotos, uma por vez, nunca URL pública) → PDF (fora do thread da requisição) → auditoria.

**Tamanho e tempo esperados:** poucos MB para uma obra típica (as fotos são reduzidas a ~144 dpi pelo QuestPDF); até algumas dezenas de MB
com 60 fotos grandes. Memória: as imagens ficam em RAM durante a geração (teto de 4 MB por foto e 80 MB por geração, no máximo 2 gerações
simultâneas; a decodificação é protegida pelo limite de 10.000 px / 25 MP por foto e GIF recusado, contra imagens de poucos bytes e muitos pixels). Uma obra grande pode levar dezenas de segundos: a tela precisa de carregamento longo e botão desabilitado enquanto gera.

**Auditoria:** `relatorio_consolidado_gerado` (entidade `obra`, `entidadeId` = obra, ator = id do token), `detalhes` =
`{ "secoes": ["capa","resumo","etapas","medicoes","contratos","relatorios_mensais","relatorio_fotografico","projetos_documentos","rdo"], "totalRdo": 12, "totalFotos": 40 }`
(só nomes de seção e contagens; nunca conteúdo). Gravada depois de o PDF existir; 429, 504 e erros não geram registro.

CORS: `Content-Disposition` e `Retry-After` são expostos ao navegador.

---

## Módulo Pipeline

CRM de oportunidades (SPEC §6 item 18): cadastro **global**, sem escopo de obra (não usa `ObraAccessService`). **Todas as
rotas são `AdminOrMaster`** (Client = 403 sem corpo, sem token = 401). `valorEstimado` e `probabilidade` são **internos**:
nenhuma rota de cliente expõe o pipeline. Sem script SQL novo (usa a tabela `pipeline` do 006).

**Etapas do funil** (lista fixa na aplicação, `PipelineEtapas` no Domain): `lead`, `contato`, `proposta`, `negociacao`,
`ganho`, `perdido`. No **request**, em minúsculas (sem acento; o PascalCase também é aceito, a caixa é ignorada); na
**resposta**, em PascalCase (`Lead`, `Contato`, `Proposta`, `Negociacao`, `Ganho`, `Perdido`). A coluna `etapa_funil` guarda o
código em minúsculas. **Dado antigo** com etapa fora da lista (a tabela não tem `CHECK`): o GET **não quebra** e devolve o
texto guardado como está (a tela não tem coluna "Outras": o texto cru aparece na linha e o usuário corrige com `PUT`); ele só aparece na lista **sem** filtro de
etapa. **Mover entre etapas é um `PUT`** com a nova `etapaFunil` (qualquer etapa para qualquer outra, inclusive voltar; não
há 409).

**DTO (`PipelineResponse`):**
```json
{
  "id": "5b0e8400-e29b-41d4-a716-446655440000",
  "nomeClientePotencial": "Reforma Silva",
  "valorEstimado": 150000.50,
  "probabilidade": 60.00,
  "etapaFunil": "Proposta",
  "createdAt": "2026-12-16T10:00:00Z",
  "updatedAt": "2026-12-16T10:00:00Z"
}
```
`valorEstimado` e `probabilidade` podem ser `null`.

**Regras do corpo (POST e PUT):** `nomeClientePotencial` obrigatório, até 150 caracteres (aparado), sem caracteres de controle;
`etapaFunil` obrigatória e uma das seis etapas; `valorEstimado` opcional, ≥ 0, até 999.999.999.999,99 (NUMERIC(14,2)) e 2 casas;
`probabilidade` opcional, de 0 a 100 e 2 casas. **Não há regra cruzada**: `ganho` não força probabilidade 100 e `perdido` não força
0 (decisão: ficam livres). 400 vem como `{ "title", "status", "errors": { "NomeClientePotencial": ["..."], ... } }` (campos em
PascalCase); JSON quebrado ou tipo errado também é 400 (nunca 500).

### 1. Cadastrar oportunidade
**POST** `/pipeline` — Admin, Master

```json
{ "nomeClientePotencial": "Reforma Silva", "valorEstimado": 150000.50, "probabilidade": 60, "etapaFunil": "proposta" }
```
**201** (`Location: /pipeline/{id}`, corpo = DTO). **Erros:** 400, 401 (sem token **ou token de usuário que não existe mais**,
conferido antes de gravar), 403. Auditoria: `pipeline_criado` (entidade `pipeline`, só o id).

### 2. Listar oportunidades
**GET** `/pipeline?busca=&etapa=` — Admin, Master

**200** array simples de DTO (**sem paginação**), **mais recentes primeiro** (`createdAt` desc). `busca` (opcional, até 150
caracteres): texto **literal** (`\`, `%` e `_` não são curingas), sem diferenciar caixa, contido em `nomeClientePotencial`, no SQL.
`etapa` (opcional): filtra por uma etapa válida (request em minúsculas); valor fora da lista = **400**. Vazio equivale a omitido.
**Erros:** 400, 401, 403.

### 3. Obter oportunidade
**GET** `/pipeline/{id}` — Admin, Master. **200** (DTO). **Erros:** 401, 403, **404**.

### 4. Atualizar oportunidade (inclui mover de etapa)
**PUT** `/pipeline/{id}` — Admin, Master

```json
{ "nomeClientePotencial": "Reforma Silva Ltda", "valorEstimado": 200000, "probabilidade": 80, "etapaFunil": "negociacao" }
```
Substituição completa (omitido = sem valor, exceto nome e etapa, obrigatórios). Ordem: 404 → corpo 400 → 401 (usuário do token
existe?) → grava. **200** (DTO). **Erros:** 400, 401, 403, **404**. Auditoria: `pipeline_atualizado`.

### 5. Remover oportunidade
**DELETE** `/pipeline/{id}` — Admin, Master

**204**. Exclusão definitiva (nenhuma tabela referencia `pipeline`). **Erros:** 401, 403, **404** (inclusive ao repetir a chamada).
Auditoria: `pipeline_removido`.

Auditoria do módulo: `pipeline_criado`, `pipeline_atualizado`, `pipeline_removido` (entidade `pipeline`, **só o id**; nunca
nome, valor nem probabilidade).

---

## Módulo Notificações

Gerencia notificações de usuários. **Só existe a notificação no app (o sino do cliente).** Nenhum e-mail nem
WhatsApp é enviado: o provedor ainda não foi decidido (lacuna registrada no PLAN-09).

**Módulos aceitos** (lista fechada, constante `NotificacaoModulos` no Domain; chaves em minúsculas, as mesmas do front):
`dashboard`, `cronograma`, `fechamento`, `financeiro`, `contratos`, `relatorio-fotografico`, `relatorio-mensal`, `projetos`.
`medicoes` é aceito como sinônimo legado e gravado como `fechamento`. O backend normaliza (trim + minúsculas). A lista
deve ter ao menos 1 módulo, sem desconhecidos e sem repetidos (inclusive `medicoes` + `fechamento`), senão 400.

**Ordem de checagem dos endpoints de envio:** obra inexistente = 404 → sem acesso à obra = 403 (`Results.Forbid()`) →
corpo inválido = 400 → regra de destinatário (400 ou 409) → só então a gravação. Admin e Master têm acesso a toda obra
existente; o 403 vem da política `AdminOrMaster` (cliente) e do `ObraAccessService`.

### 1. Criar Notificação (um destinatário)
**POST** `/notificacoes`

Cria uma notificação do app para **um** cliente. O destinatário precisa ser um **cliente (role Client) ativo
vinculado à obra** informada. Audita `notificacao_enviada` (entidade `obra`).

**Autorização:** Admin, Master

**Request:**
```bash
curl -X POST http://localhost:5285/notificacoes \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{
    "userId": "550e8400-e29b-41d4-a716-446655440000",
    "obraId": "770e8400-e29b-41d4-a716-446655440000",
    "modulos": ["fechamento", "financeiro"],
    "canal": "app"
  }'
```

`canal` é obrigatório (até 30 caracteres); o sino do cliente lê todas as notificações, qualquer que seja o canal. A tela
de Notificar cliente usa o endpoint por obra (abaixo), que grava `app`. Não existem `assunto` nem `mensagem`.

**Response (201 Created):**
```json
{
  "id": "ll0e8400-e29b-41d4-a716-446655440000",
  "obraId": "770e8400-e29b-41d4-a716-446655440000",
  "userId": "550e8400-e29b-41d4-a716-446655440000",
  "modulos": ["fechamento", "financeiro"],
  "canal": "app",
  "enviadoAt": "2026-10-12T10:00:00Z",
  "lidaAt": null
}
```

**Erros:** `401` sem token; `403` cliente (política) ; `404` obra inexistente; `400` corpo inválido (módulos, canal, ids
vazios) **ou destinatário que não é cliente ativo da obra** (usuário inexistente, inativo, Admin/Master, ou cliente de outra
obra: a **mesma** resposta `{ errors: { UserId: ["O destinatario deve ser um cliente ativo desta obra."] } }`, para não
revelar quais usuários existem).

### 1a. Notificar a Obra (todos os clientes ativos)
**POST** `/obras/{obraId}/notificacoes`

Cria **uma notificação (canal `app`) para cada cliente ativo vinculado à obra**, numa única transação (tudo ou nada).
É o endpoint da tela "Notificar cliente". Audita `notificacao_enviada` (entidade `obra`, detalhes: módulos e número de
destinatários; sem dados pessoais).

**Autorização:** Admin, Master

**Request:**
```json
{ "modulos": ["financeiro", "relatorio-mensal"] }
```

**Response (201 Created):**
```json
{ "enviadas": 2 }
```

**Erros:** `401`; `403` cliente; `404` obra inexistente; `400` módulos inválidos (vazia, desconhecido, repetido, ausente);
`409` `{ "message": "..." }` se a obra não tem nenhum cliente ativo vinculado (nada é criado).

### 1b. Destinatários da Obra
**GET** `/obras/{obraId}/notificacoes/destinatarios`

Clientes ativos vinculados à obra (quem receberia o aviso), ordenados por nome. Só `id` e `nome`: sem e-mail, sem hash,
sem role. Lista vazia = `[]` (a tela deve avisar que o envio daria 409).

**Autorização:** Admin, Master

**Response (200 OK):**
```json
[
  { "id": "550e8400-e29b-41d4-a716-446655440000", "nome": "Ana" },
  { "id": "660e8400-e29b-41d4-a716-446655440000", "nome": "Bruno" }
]
```

**Erros:** `401`; `403` cliente; `404` obra inexistente.

### 2. Listar Minhas Notificações
**GET** `/notificacoes/minhas`

Lista as notificações do usuário autenticado (só as dele; filtro `user_id` no SQL, sem parâmetro de usuário). Devolve um **array puro**: sem paginação
(`totalItems`/`items`), sem query params e sem filtro `lidas`.

**Autorização:** Qualquer usuário autenticado

**Response (200 OK):**
```json
[
  {
    "id": "ll0e8400-e29b-41d4-a716-446655440000",
    "obraId": "770e8400-e29b-41d4-a716-446655440000",
    "userId": "550e8400-e29b-41d4-a716-446655440000",
    "modulos": ["medicoes"],
    "canal": "Email",
    "enviadoAt": "2026-10-12T10:00:00Z",
    "lidaAt": null
  }
]
```

Não existem `assunto`, `lida` nem `mensagem`. Não lida = `lidaAt` nulo.

### 3. Marcar Notificação como Lida
**POST** `/notificacoes/{id}/marcar-lida`

Marca notificação como lida (IDOR prevention).

**Autorização:** Qualquer usuário autenticado (somente próprias notificações)

**Request:**
```bash
curl -X POST http://localhost:5285/notificacoes/ll0e8400-e29b-41d4-a716-446655440000/marcar-lida \
  -H "Authorization: Bearer <token>"
```

**Response (204 No Content):** sem corpo.

**Erros:** `403` se a notificação não for do usuário; `404` se não existir.

---

## Módulo Administração

Dados da empresa (linha única) e equipe fixa (SPEC §6 item 21). **Uso interno:** todas as rotas exigem a política
`AdminOrMaster` (sem token = 401; Client = 403). Não têm escopo de obra, então não usam `ObraAccessService`.
**Schema novo: `database/schema/009_empresa_equipe.sql` precisa ser aplicado antes de usar**
(`psql -d khazobras_db -f database/schema/009_empresa_equipe.sql`).

Fora da 1.0.0 (a confirmar): CRUD de categorias (a tabela `categorias` não tem uso; o financeiro usa o enum `item_tipo`).

### 1. Obter dados da empresa
**GET** `/empresa`

**Response (200 OK):**
```json
{
  "nome": "Khaz Engenharia",
  "cnpjCpf": "12.345.678/0001-95",
  "engenheiroResponsavel": "Maria Souza",
  "crea": "CREA-SP 123456",
  "telefone": "(11) 4002-8922",
  "email": "contato@khaz.example.com",
  "endereco": "Rua A, 100 - São Paulo/SP",
  "updatedAt": "2026-12-14T10:00:00Z"
}
```
Empresa ainda não cadastrada: **200** (nunca 404) com `nome: ""`, os demais campos `null` e `updatedAt: null`. O front usa
`updatedAt == null` para saber que falta preencher.

### 2. Salvar dados da empresa
**PUT** `/empresa`

Substituição completa: a primeira chamada cria a linha, as seguintes atualizam a mesma (um único `INSERT ... ON CONFLICT`).
Campo omitido, vazio ou só com espaços vira `null`; textos são aparados (trim).

**Request:**
```json
{
  "nome": "Khaz Engenharia",
  "cnpjCpf": "12.345.678/0001-95",
  "engenheiroResponsavel": "Maria Souza",
  "crea": "CREA-SP 123456",
  "telefone": "(11) 4002-8922",
  "email": "contato@khaz.example.com",
  "endereco": "Rua A, 100 - São Paulo/SP"
}
```

| Campo | Regra |
|---|---|
| `nome` | **Obrigatório**, até 150 caracteres. |
| `cnpjCpf` | Opcional, até 20 caracteres. Só formato plausível: 11 (CPF) ou 14 (CNPJ) dígitos, com ou sem `.`, `-`, `/` e espaços. **O dígito verificador não é conferido** (decisão: não recusar documento válido por regra mal implementada). Guardado como digitado. |
| `engenheiroResponsavel` | Opcional, até 150. |
| `crea` | Opcional, até 30. |
| `telefone` | Opcional, até 30 (texto livre). |
| `email` | Opcional, até 255, formato de e-mail válido se informado. |
| `endereco` | Opcional, até 300. |

Todos os textos recusam caracteres de controle (quebra de linha, NUL).

**Response (200 OK):** o registro salvo (mesmo formato do GET). **Erros:** 400 (`errors` por campo, nome em PascalCase: `Nome`, `Email`, `CnpjCpf`...), 401 (sem token **ou token de usuário que não existe mais**, conferido antes do upsert), 403. `Email` e `CnpjCpf` recusam caracteres de controle (`\r`, `\n`, `\t`, NUL), inclusive entre os dígitos do documento.

Auditoria: `empresa_atualizada` (entidade `empresa`, `entidadeId` nulo porque a linha não tem UUID; detalhes `{ "primeiraGravacao": true|false }`, sem dados da empresa). Não aparece em `GET /auditoria/{entidade}/{id}`, que exige um UUID.

### 3. Listar equipe
**GET** `/equipe`

Colaboradores fixos ordenados por nome (sem paginação: array puro). **Inclui `valorDiaria`, custo interno: nenhuma rota de cliente devolve este DTO.**

**Response (200 OK):**
```json
[
  {
    "id": "550e8400-e29b-41d4-a716-446655440000",
    "nome": "João Silva",
    "funcao": "Pedreiro",
    "contato": "11 90000-0000",
    "valorDiaria": 200.00,
    "status": "Ativo",
    "createdAt": "2026-12-14T10:00:00Z",
    "updatedAt": "2026-12-14T10:00:00Z"
  }
]
```
`status`: `Ativo` ou `Inativo` (PascalCase na resposta). `funcao`, `contato` e `valorDiaria` podem ser `null`.

### 4. Cadastrar colaborador
**POST** `/equipe`

**Request:**
```json
{ "nome": "João Silva", "funcao": "Pedreiro", "contato": "11 90000-0000", "valorDiaria": 200.00, "status": "ativo" }
```

| Campo | Regra |
|---|---|
| `nome` | **Obrigatório**, até 150. |
| `funcao` | Opcional, até 100. |
| `contato` | Opcional, até 150. |
| `valorDiaria` | Opcional, `>= 0`, no máximo 2 casas decimais, até `9999999999.99`. |
| `status` | Opcional; `ativo` ou `inativo` (snake_case no request). Padrão `ativo`. |

**Response (201 Created):** o colaborador (formato do item 3), cabeçalho `Location: /equipe/{id}`. **Erros:** 400, 401, 403.
Auditoria: `equipe_criada` (entidade `equipe_membro`, só o id; sem nome, contato nem valor).

### 5. Atualizar colaborador
**PUT** `/equipe/{id}`

Substituição completa dos campos do item 4, mas **`status` é obrigatório**. Ordem das checagens: colaborador existe (404) → corpo (400) → escrita.

**Response (200 OK):** o colaborador atualizado. **Erros:** 400, 401, 403, **404** (id inexistente, mesmo com corpo inválido).
Auditoria: `equipe_atualizada`.

### 6. Remover colaborador
**DELETE** `/equipe/{id}`

Exclusão definitiva (nada referencia a tabela). **Response (204 No Content).** **Erros:** 401, 403, **404** (id inexistente, inclusive ao repetir a chamada).
Auditoria: `equipe_removida`.

---

## Módulo Auditoria

Log de auditoria (tabela `log_auditoria`, SPEC §6 item 22 "Histórico/Log"). **Todas as rotas são somente Master** (política
`MasterOnly`): sem token = 401, Admin ou Cliente = **403 antes de validar a query e sem consultar o banco**. O log é global (sem id de
obra na rota). Três rotas: listagem geral, opções dos filtros e consulta por entidade.

### 1. Listagem geral
**GET** `/auditoria?pageIndex=0&pageSize=20&acao=&entidade=&userId=&de=&ate=&busca=`

Paginada, **mais recente primeiro** (`created_at DESC, id DESC`: o `id` desempata registros do mesmo instante). Todos os filtros são
opcionais, aplicados no SQL e combinados com **E**. Texto vazio ou só espaços equivale a filtro ausente.

| Query | Regra |
|---|---|
| `pageIndex` | inteiro >= 0 (base zero), padrão 0 |
| `pageSize` | 1 a 100, padrão 20 |
| `acao` | igualdade exata (diferencia caixa), até 100 caracteres, sem caractere de controle |
| `entidade` | igualdade exata, até 100 caracteres, sem caractere de controle |
| `userId` | GUID do autor |
| `de` | `yyyy-MM-dd`, **inclusivo, em UTC** (a partir de 00:00 UTC), ano entre 2000 e 2100 |
| `ate` | `yyyy-MM-dd`, **inclusivo, em UTC** (até 23:59:59.999 UTC do dia), ano entre 2000 e 2100, não pode ser anterior a `de` |
| `busca` | até 150 caracteres (depois de aparado), sem caractere de controle; **texto literal** (`%`, `_` e `\` valem como caracteres, não como curingas), sem diferenciar caixa, em `acao`, `entidade`, nome e e-mail do autor |

**Response (200 OK):**
```json
{
  "totalItems": 2,
  "pageIndex": 0,
  "pageSize": 20,
  "items": [
    {
      "id": "cccccccc-0000-0000-0000-000000000006",
      "userId": "aaaaaaaa-0000-0000-0000-000000000001",
      "usuarioNome": "Maria Souza",
      "usuarioEmail": "maria@example.com",
      "acao": "contrato_criado",
      "entidade": "contrato",
      "entidadeId": "bbbbbbbb-0000-0000-0000-000000000005",
      "detalhes": { "obraId": "...", "numero": "CT-01", "valorContratado": 150000.50 },
      "createdAt": "2026-12-12T12:00:00Z"
    },
    {
      "id": "cccccccc-0000-0000-0000-000000000004",
      "userId": null,
      "usuarioNome": null,
      "usuarioEmail": null,
      "acao": "empresa_atualizada",
      "entidade": "empresa",
      "entidadeId": null,
      "detalhes": { "primeiraGravacao": true },
      "createdAt": "2026-12-11T08:00:00Z"
    }
  ]
}
```

Campos do item (e só estes; do usuário vêm apenas **nome e e-mail**, nunca hash nem outra coluna):

- `userId`, `usuarioNome`, `usuarioEmail`: o autor. **Sem autor** (`userId` nulo) = ação do sistema. **`userId` com `usuarioNome` nulo** =
  usuário removido (o LEFT JOIN não achou o usuário).
- `entidadeId`: pode ser **nulo** (ex.: `empresa_atualizada`, a empresa não tem UUID).
- `detalhes`: **objeto JSON** (ou array), já mascarado; **`null`** se vazio ou ilegível. Todo valor `"***"` está oculto (ver
  "Máscara de dados sensíveis" abaixo). Não é texto, ao contrário da rota por entidade.
- `createdAt`: instante em UTC (`...Z`).

**Erros:** 401, 403, **400** no formato `{ "type": ..., "title": ..., "status": 400, "errors": { "campo": ["mensagem"] } }`. Campos
possíveis em `errors`: `paginacao` (`pageIndex`/`pageSize` fora da faixa), `acao`, `entidade`, `userId`, `de`, `ate`, `busca`. Vários erros
vêm juntos. Um `pageIndex`/`pageSize` que nem é número cai no 400 genérico do binder (sem `errors.paginacao`).

### 2. Opções dos filtros
**GET** `/auditoria/opcoes`

Valores distintos já gravados, **ordenados** (ordem do banco), para montar os seletores de ação e entidade. No máximo **500 ações** e
**200 entidades**. Registrada antes de `/auditoria/{entidade}/{entidadeId}`; as rotas não colidem (um segmento contra dois).

**Response (200 OK):**
```json
{
  "acoes": ["contrato_criado", "obra_criada", "pagamento_registrado"],
  "entidades": ["contrato", "obra", "pagamento"]
}
```

### 3. Consulta por entidade (contrato anterior mantido)
**GET** `/auditoria/{entidade}/{entidadeId}`

Registros de uma entidade específica (`entidadeId` é GUID; rota que não casa com GUID = 404 do roteamento). Sem paginação, mais recente
primeiro. `entidade`: até 100 caracteres e sem caractere de controle, senão **400** `errors.entidade`.

**Response (200 OK):** array de
`{ id, userId, acao, entidade, entidadeId, detalhes, createdAt }`, em que **`detalhes` continua sendo TEXTO** (string JSON; `null` se
vazio ou ilegível), **com a mesma máscara** da listagem. Esta rota alimenta também o histórico do relatório mensal
(`GET /relatorios-mensais/{id}/historico`), que portanto também sai mascarado.

### Máscara de dados sensíveis
Aplicada **na leitura**, em todas as consultas (listagem, rota por entidade e histórico do relatório mensal). Nenhuma ação gravada hoje
guarda dado sensível (só ids, nomes de campos, status e, nas ações financeiras, valores), mas a máscara protege registros futuros ou
antigos:

- Chave sensível, em **qualquer nível** (objetos e arrays), tem o **valor inteiro** trocado por `"***"`. A comparação ignora caixa e
  qualquer caractere que não seja letra ou dígito (`_`, `-`, espaço), e vale se a chave **contém** um dos termos: `senha`, `password`,
  `passwd`, `hash`, `token`, `secret`, `chave`, `apikey`, `accesskey`, `storagekey`, `authorization`, `cpf`, `cnpj`, `telefone`,
  `phone`, `celular`, `email` (logo `senha_atual`, `passwordHash` e `E-Mail` são ocultados).
- JSON ilegível, profundo demais (> 64 níveis) ou cuja raiz não é objeto/array vira `null`: **nunca** devolve texto cru.
- Valores monetários de `contrato_criado` e `pagamento_registrado` (`valorContratado`, `valor`) **continuam visíveis**: é auditoria
  financeira e só o Master lê.

### Ações gravadas (vocabulário)
O vocabulário completo vem de `GET /auditoria/opcoes`. Plugadas nesta entrega (ator = id do token, só ids, gravadas **depois** da
escrita e fora da transação, como no resto do projeto): `obra_criada` (entidade `obra`, sem `detalhes`), `etapa_criada` e `etapa_atualizada`
(entidade `etapa`, `{ "obraId" }`), `lancamento_criado` (entidade `financeiro_lancamento`, `{ "obraId" }`, sem valor nem descrição) e
`relatorio_fotografico_criado` (entidade `relatorio_fotografico`, `{ "obraId" }`, sem título). **Ainda sem auditoria** (backlog): `POST
/auth/login`, uploads de anexo e de foto, `POST /notificacoes/{id}/marcar-lida`.

> Índice: a ordenação por `created_at` não tem índice próprio (só `user_id` e `(entidade, entidade_id)`); com dezenas de milhares de
> linhas, criar o script 011 (`CREATE INDEX ... ON log_auditoria (created_at DESC, id DESC)`).

---

## Health Check

### Verificar Saúde da API
**GET** `/healthcheck`

Verifica a saúde da API e conectividade com o banco de dados. Anônimo. Informa também a versão da API
(`version`, formato `MAJOR.MINOR.PATCH`); nenhuma outra informação do ambiente é exposta.

**Request:**
```bash
curl -X GET http://localhost:5285/healthcheck
```

**Response (200 OK):**
```json
{
  "status": "healthy",
  "database": "connected",
  "version": "1.0.0"
}
```

**Response (500 Service Unavailable):** problem details (`title: "Servico indisponivel"`), sem `version`.

---

## Codes de Erro

| HTTP Status | Código | Descrição |
|---|---|---|
| **200** | OK | Requisição bem-sucedida |
| **201** | Created | Recurso criado com sucesso |
| **204** | No Content | Sucesso, sem corpo na resposta |
| **400** | Bad Request | Validação falhou (veja `errors` no body) |
| **401** | Unauthorized | Token ausente ou inválido |
| **403** | Forbidden | Sem permissão (acesso a obra de outro usuário, role insuficiente) |
| **404** | Not Found | Recurso não encontrado |
| **409** | Conflict | Transição de estado inválida (ex: aprovar medição já aprovada) |
| **500** | Internal Server Error | Erro no servidor (veja `requestId` para investigação) |

---

## Observações Importantes

### Segurança
1. **CORS:** Ainda não configurado. Ao conectar o frontend, será liberar apenas a origem exata. Nunca usar `AllowAnyOrigin`.
2. **Rate Limiting:** Não implementado em `/auth/login`. Recomendado implementar em produção.
3. **JWT Refresh:** Tokens têm 8h de expiração, sem refresh token. Usuário precisa fazer login novamente.
4. **Uploads:** Todos os uploads são validados (magic bytes + tamanho + extensão). Máximo 10MB.
5. **IDOR Prevention:** Todo endpoint com escopo de obra valida acesso via `ObraAccessService`. Filtros SQL adicionais por `user_id`.

### Convenções
1. **Paginação:** `pageIndex` começa em **0** (não 1).
2. **Valores Monetários:** Sempre `decimal` com até 2 casas decimais.
3. **Datas:** ISO 8601 (ex: `2026-10-12T10:00:00Z`).
4. **Enums (Respostas):** PascalCase (`PendingApproval`, `Approved`, `Draft`, `Published`).
5. **Enums (Requests):** snake_case aceito (`pending_approval`, `draft`).

### Próximas Fases
- **Fase 9:** Frontend React + Vite (começando pela visão do cliente)
- **Fase 10:** PDF consolidado e integração de email real
- **SaaS Transformation:** Adiada até posterior feedback do usuário

---

**Atualizado em:** 2026-10-12  
**Versão:** 1.0 (Backend Fases 1-8)  
**Documentação OpenAPI:** `/openapi/v1.json` (somente em desenvolvimento)
