<div align="center">

<img src=".github/assets/images/header.svg" width="100%" alt="Base ACL API: quem pode fazer o quê, decidido antes de o controller rodar. Uma matriz mostra as permissões de users de cada papel.">

<p>
  <a href="https://github.com/gabrielmaialva33/base-acl-api/actions/workflows/ci.yml"><img alt="CI" src="https://img.shields.io/github/actions/workflow/status/gabrielmaialva33/base-acl-api/ci.yml?branch=master&style=flat-square&label=CI&labelColor=0F1822&logo=githubactions&logoColor=white"></a>
  <a href="https://adonisjs.com/"><img alt="AdonisJS 7" src="https://img.shields.io/badge/AdonisJS-7-5A45FF?style=flat-square&labelColor=0F1822&logo=adonisjs&logoColor=white"></a>
  <a href=".nvmrc"><img alt="Node.js 24" src="https://img.shields.io/badge/Node.js-24-5FA04E?style=flat-square&labelColor=0F1822&logo=nodedotjs&logoColor=white"></a>
  <a href="tsconfig.json"><img alt="TypeScript 6" src="https://img.shields.io/badge/TypeScript-6-3178C6?style=flat-square&labelColor=0F1822&logo=typescript&logoColor=white"></a>
  <a href="docker-compose.yml"><img alt="PostgreSQL 16" src="https://img.shields.io/badge/PostgreSQL-16-4169E1?style=flat-square&labelColor=0F1822&logo=postgresql&logoColor=white"></a>
  <a href="docker-compose.yml"><img alt="Redis" src="https://img.shields.io/badge/Redis-cache-FF4438?style=flat-square&labelColor=0F1822&logo=redis&logoColor=white"></a>
  <a href="LICENSE"><img alt="MIT" src="https://img.shields.io/badge/license-MIT-8FA6BD?style=flat-square&labelColor=0F1822"></a>
</p>

<p><a href="README.md">English</a> · <b>Português (Brasil)</b></p>

> Um ponto de partida para APIs que precisam de usuários, papéis e permissões: login com JWT, cinco papéis com herança,
> permissão conferida por rota e cada decisão gravada em um log de auditoria.

<img src=".github/assets/images/demo.svg" width="88%" alt="Terminal: bob entra com o papel user, lê a própria conta com 200, tem uma exclusão recusada com 403, e as duas decisões estão em audit_logs.">

</div>

> [!NOTE]
> **Isto é uma base para clonar, não uma lib para instalar.** Copie o repositório, fique com os módulos de que precisa e
> acrescente os seus recursos ao catálogo de permissões.

## Sumário

- [Visão geral](#visão-geral)
- [Começo rápido](#começo-rápido)
- [Como uma requisição é autorizada](#como-uma-requisição-é-autorizada)
- [Papéis e permissões](#papéis-e-permissões)
- [Endpoints](#endpoints)
- [Configuração](#configuração)
- [Docker](#docker)
- [Desenvolvimento](#desenvolvimento)
- [Licença](#licença)

## Visão geral

<table>
<tr>
<td width="33%" valign="top">

### 🔐 Login com JWT

Cadastro e login por e-mail ou username, senhas com hash Argon2id, access token de 15 minutos e refresh token de 3
dias.

</td>
<td width="33%" valign="top">

### 👥 Papéis com herança

`root`, `admin`, `editor`, `user` e `guest`. Um papel recebe as permissões dos papéis abaixo dele, e um usuário também
pode ter permissões diretas com data de validade.

</td>
<td width="33%" valign="top">

### 🎯 Permissão por rota

`recurso.ação`, com um contexto opcional como `own`. Declarada na rota e conferida por um middleware antes de o
controller rodar.

</td>
</tr>
<tr>
<td valign="top">

### 📋 Log de auditoria

Cada verificação de permissão fica em `audit_logs` com usuário, recurso, ação, resultado, motivo, IP e user agent.

</td>
<td valign="top">

### 🚦 Limite de requisições

Limites separados para login, API, administração e uploads, guardados em Redis, PostgreSQL ou memória.

</td>
<td valign="top">

### 📤 Uploads e i18n

Arquivos de até 5 MB em disco local, S3, R2, Spaces ou Google Cloud Storage. Mensagens em inglês, português e espanhol.

</td>
</tr>
</table>

## Começo rápido

Você precisa de **Node.js 24** ou mais novo, **pnpm** e **Docker**.

```bash
git clone https://github.com/gabrielmaialva33/base-acl-api.git
cd base-acl-api
pnpm install

cp .env.example .env
node ace generate:key                                             # preenche a APP_KEY, que também assina os tokens

docker compose -f docker-compose.dev.yml up -d postgres redis
docker run -d --name mailpit -p 1025:1025 -p 8025:8025 axllent/mailpit
```

O cadastro envia um e-mail de verificação e falha sem um servidor SMTP. Para usar o container do Mailpit acima, ajuste
no `.env`:

```ini
SMTP_HOST=127.0.0.1
SMTP_PORT=1025
```

Depois crie as tabelas e suba a API:

```bash
node ace migration:run      # também cria os papéis e permissões padrão
pnpm dev                    # http://localhost:3333
curl http://localhost:3333/api/v1/health
```

Os e-mails chegam em <http://localhost:8025>. O `node ace db:seed` cria 20 usuários de exemplo com a senha `123456`.

### Crie o primeiro administrador

Todo cadastro recebe o papel `user`. Promova a primeira conta no banco:

```sql
insert into user_roles (user_id, role_id)
select u.id, r.id from users u, roles r
where u.email = 'voce@example.com' and r.slug = 'root';
```

Depois disso, use `PUT /api/v1/admin/roles/attach` para os demais. Ele substitui os papéis atuais do usuário, e só `root`
pode dar ou tirar `root` e `admin`.

## Como uma requisição é autorizada

```mermaid
flowchart LR
  client([Cliente]) -->|Bearer token| auth["auth<br/>valida o JWT"]
  auth --> limit["throttle<br/>limite por usuário"]
  limit --> perm["permission<br/>recurso.ação"]
  perm -->|concedida| ctrl["controller<br/>e service"]
  perm -->|negada| no["403"]
  perm <-->|cache de 1 h| redis[("Redis")]
  perm --> audit[("audit_logs")]
  ctrl --> pg[("PostgreSQL")]

  classDef step fill:#38587A,stroke:#0F1822,color:#fff
  classDef data fill:#3FC4A5,stroke:#0F1822,color:#0F1822
  classDef deny fill:#EA5167,stroke:#0F1822,color:#fff
  class auth,limit,perm,ctrl step
  class redis,audit,pg data
  class no deny
```

- Se a lista em cache não tem a permissão, a checagem volta ao banco, então uma concessão nova vale na hora. Revogar
  pela API ou pelo `node ace permission:sync` limpa o cache, então também vale na hora; uma mudança feita direto no banco
  pode levar até 1 h.
- Só o access token vale como credencial; o refresh token recebe 401. O
  `POST /sessions/refresh` o troca por um par novo, uma única vez: um refresh token já usado é recusado, e trocar a senha
  invalida os anteriores. Os access tokens não têm estado e valem pelos seus 15 minutos.
- As rotas de papéis (`/api/v1/admin/roles`) conferem o próprio papel pelo middleware `acl` e não são auditadas.

## Papéis e permissões

Permissões efetivas depois da herança, como as migrations criam:

| Recurso       | `root` | `admin`    | `editor`           | `user`             | `guest`    |
| :------------ | :----- | :--------- | :----------------- | :----------------- | :--------- |
| `users`       | todas  | todas      | read, update       | read, update       | read       |
| `roles`       | todas  | todas      | –                  | read, list         | read, list |
| `permissions` | todas  | read, list | –                  | –                  | –          |
| `files`       | todas  | todas      | create, read, list | create, read, list | read, list |
| `settings`    | todas  | todas      | –                  | read               | read       |
| `reports`     | todas  | todas      | –                  | read               | read       |
| `audit`       | todas  | todas      | –                  | –                  | –          |

Os padrões ficam em
[`assign_default_permissions_service.ts`](app/modules/permission/services/assign-permissions/assign_default_permissions_service.ts)
e a hierarquia em [`role_interface.ts`](app/modules/role/interfaces/role_interface.ts). Depois de editar, rode
`node ace permission:sync`.

> [!IMPORTANT]
> As permissões padrão têm o contexto `any`: valem para **todos** os registros do recurso. Por exemplo,
> `files.read` alcança os arquivos de qualquer usuário. Para limitar uma rota aos registros do próprio usuário, dê um
> contexto a ela, como fazem as rotas `/users/:id`.

### Proteja uma rota

```ts
router
  .put('/:id', [UsersController, 'update'])
  .use(
    middleware.permission({ permissions: 'users.update', context: 'own', resourceIdParam: 'id' })
  )
```

| Contexto             | O que é aplicado hoje                                                                                                                                                                                                                                                                                                                                                       |
| :------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `any`                | Basta ter a permissão                                                                                                                                                                                                                                                                                                                                                       |
| `own`                | O registro precisa ser do próprio usuário, ou o usuário precisa ser `root` ou `admin`. Um `admin` não altera nem exclui uma conta `root`. A checagem de dono existe para `users`; nos outros recursos, só administradores passam até você criar uma regra em [`optimized_permission_service.ts`](app/modules/permission/services/optimized/optimized_permission_service.ts) |
| `team`, `department` | Nomes reservados. **Não aplicados**: não há tabelas de time ou departamento, e a checagem passa                                                                                                                                                                                                                                                                             |

## Endpoints

Tudo fica em `/api/v1`, menos `GET /`, que devolve as informações do pacote.

| Método   | Caminho                                   | Exige                                                    |
| :------- | :---------------------------------------- | :------------------------------------------------------- |
| `GET`    | `/health`                                 | –                                                        |
| `POST`   | `/sessions/sign-up` · `/sessions/sign-in` | –                                                        |
| `POST`   | `/sessions/refresh`                       | Um refresh token no corpo                                |
| `GET`    | `/verify-email?token=`                    | –                                                        |
| `POST`   | `/resend-verification-email`              | Token                                                    |
| `GET`    | `/me` · `/me/permissions` · `/me/roles`   | Token                                                    |
| `GET`    | `/users`                                  | `users.list`                                             |
| `GET`    | `/users/:id`                              | `users.read`, na própria conta, salvo `root` e `admin`   |
| `POST`   | `/users`                                  | `users.create`                                           |
| `PUT`    | `/users/:id`                              | `users.update`, na própria conta, salvo `root` e `admin` |
| `DELETE` | `/users/:id`                              | `users.delete`, na própria conta, salvo `root` e `admin` |
| `POST`   | `/files/upload`                           | `files.create`                                           |

<details>
<summary><b>Administração</b></summary>

| Método | Caminho                                               | Exige                   |
| :----- | :---------------------------------------------------- | :---------------------- |
| `GET`  | `/admin/roles`                                        | Papel `root` ou `admin` |
| `PUT`  | `/admin/roles/attach`                                 | Papel `root` ou `admin` |
| `GET`  | `/admin/permissions`                                  | `permissions.list`      |
| `POST` | `/admin/permissions`                                  | `permissions.create`    |
| `PUT`  | `/admin/roles/permissions/sync` · `attach` · `detach` | `permissions.update`    |
| `PUT`  | `/admin/users/permissions/sync`                       | `permissions.update`    |
| `GET`  | `/admin/users/:id/permissions`                        | `permissions.list`      |
| `POST` | `/admin/users/:id/permissions/check`                  | `permissions.list`      |

</details>

<details>
<summary><b>Limites de requisição</b></summary>

| Rotas                                                            | Limite                                                     |
| :--------------------------------------------------------------- | :--------------------------------------------------------- |
| Login e cadastro                                                 | 5 a cada 15 min por IP e login; depois, bloqueio de 30 min |
| `/sessions/refresh`                                              | 10 por min por IP anônimo                                  |
| `/users`                                                         | 100 por min por usuário                                    |
| `/admin/permissions`, `/admin/users`, `/admin/roles/permissions` | 200 por min por usuário                                    |
| `/files/upload`                                                  | 10 por hora por usuário; depois, bloqueio de 1 h           |
| `GET /`                                                          | 60 por min por usuário, 20 por min por IP anônimo          |

Definidos em [`start/limiter.ts`](start/limiter.ts); `LIMITER_STORE` escolhe `redis`, `database` ou `memory`.

</details>

Os formatos de requisição e resposta estão em [`docs/openapi.yaml`](docs/openapi.yaml), com requisições prontas em
[`docs/api.http`](docs/api.http). Para navegar na referência, rode `pnpm dlx serve docs` e abra `/redoc.html`.

## Configuração

O [`.env.example`](.env.example) lista todas as variáveis e o [`start/env.ts`](start/env.ts) as valida na subida. As que
importam primeiro:

| Variável           | O que faz                                                               |
| :----------------- | :---------------------------------------------------------------------- |
| `APP_KEY`          | Chave de criptografia e segredo do JWT. Trocar invalida todos os tokens |
| `APP_URL`          | Base do link no e-mail de verificação                                   |
| `DB_*` · `REDIS_*` | Conexões com PostgreSQL e Redis                                         |
| `SMTP_*`           | Servidor e remetente dos e-mails                                        |
| `DRIVE_DISK`       | `fs`, `s3`, `r2`, `spaces` ou `gcs`                                     |

<details>
<summary><b>Configurado, mas ainda sem uso nas rotas</b></summary>

- **Login social:** as credenciais de Discord, Facebook, GitHub, Google, LinkedIn, Spotify e Twitter são lidas por
  [`config/ally.ts`](config/ally.ts), sem rota de callback.
- **Filas:** nenhuma. Os e-mails saem durante a requisição.
- **PostgREST:** sobe com os arquivos do compose, mas o papel `web_anon` que ele usa precisa ser criado antes no banco.

</details>

## Docker

O compose roda a API, PostgreSQL, Redis e PostgREST. No `.env`, defina `HOST=0.0.0.0` para a API responder fora do
container e um `SMTP_HOST` que o container alcance.

```bash
docker compose up -d --build
docker compose exec app node ace migration:run --force
curl http://localhost:3334/api/v1/health
```

## Desenvolvimento

```bash
pnpm test            # testes unitários
pnpm test:e2e        # testes unitários e funcionais
pnpm lint
pnpm typecheck
pnpm format
pnpm build           # build de produção em ./build
```

Os testes precisam do PostgreSQL com o banco `db_testing`, que o compose cria, e do Redis. A conexão vem do
[`.env.test`](.env.test). **A execução esvazia as tabelas e desfaz as migrations**, então nunca aponte para dados que
você quer manter.

<details>
<summary><b>Layout do repositório</b></summary>

| Caminho                | O que é                                                                                     |
| :--------------------- | :------------------------------------------------------------------------------------------ |
| `app/modules/`         | Uma pasta por domínio: `user`, `role`, `permission`, `ownership`, `file`, `audit`, `health` |
| `app/auth/guards/jwt/` | O guard JWT                                                                                 |
| `app/middleware/`      | `auth`, `permission`, `acl`, `ownership` e detecção de idioma                               |
| `app/shared/`          | Repositório base do Lucid e serviço de JWT                                                  |
| `config/` · `start/`   | Configuração, validação do ambiente, rotas, middlewares e limites                           |
| `database/`            | Migrations, factories e seeders                                                             |
| `resources/`           | Traduções e templates de e-mail                                                             |
| `tests/`               | Suítes `unit` e `functional` (Japa)                                                         |
| `docs/`                | OpenAPI, Redoc e requisições HTTP                                                           |

</details>

<details>
<summary><b>Modelo de dados</b></summary>

```mermaid
erDiagram
  users ||--o{ user_roles : has
  roles ||--o{ user_roles : "assigned in"
  roles ||--o{ role_permissions : has
  permissions ||--o{ role_permissions : "granted in"
  users ||--o{ user_permissions : has
  permissions ||--o{ user_permissions : "granted in"
  users ||--o{ files : uploads
  users ||--o{ audit_logs : generates

  users {
    int id PK
    string full_name
    string email UK
    string username UK
    string password
    boolean is_deleted
    jsonb metadata
  }
  roles {
    int id PK
    string name
    string slug UK
  }
  permissions {
    int id PK
    string name UK
    string resource
    string action
    string context
  }
  user_roles {
    int user_id FK
    int role_id FK
  }
  role_permissions {
    int role_id FK
    int permission_id FK
  }
  user_permissions {
    int user_id FK
    int permission_id FK
    boolean granted
    timestamp expires_at
  }
  files {
    int id PK
    int owner_id FK
    string file_name
    string file_category
    string url
  }
  audit_logs {
    int id PK
    int user_id FK
    string resource
    string action
    string result
    string reason
  }
```

</details>

## Licença

[MIT](LICENSE) © [Gabriel Maia](https://github.com/gabrielmaialva33)

<div align="center">
<img src=".github/assets/images/footer.svg" width="100%" alt="">
</div>
