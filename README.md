<div align="center">

<img src=".github/assets/images/header.svg" width="100%" alt="Base ACL API: who can do what, decided before the controller runs. A matrix shows the users permissions of each role.">

<p>
  <a href="https://github.com/gabrielmaialva33/base-acl-api/actions/workflows/ci.yml"><img alt="CI" src="https://img.shields.io/github/actions/workflow/status/gabrielmaialva33/base-acl-api/ci.yml?branch=master&style=flat-square&label=CI&labelColor=0F1822&logo=githubactions&logoColor=white"></a>
  <a href="https://adonisjs.com/"><img alt="AdonisJS 7" src="https://img.shields.io/badge/AdonisJS-7-5A45FF?style=flat-square&labelColor=0F1822&logo=adonisjs&logoColor=white"></a>
  <a href=".nvmrc"><img alt="Node.js 24" src="https://img.shields.io/badge/Node.js-24-5FA04E?style=flat-square&labelColor=0F1822&logo=nodedotjs&logoColor=white"></a>
  <a href="tsconfig.json"><img alt="TypeScript 6" src="https://img.shields.io/badge/TypeScript-6-3178C6?style=flat-square&labelColor=0F1822&logo=typescript&logoColor=white"></a>
  <a href="docker-compose.yml"><img alt="PostgreSQL 16" src="https://img.shields.io/badge/PostgreSQL-16-4169E1?style=flat-square&labelColor=0F1822&logo=postgresql&logoColor=white"></a>
  <a href="docker-compose.yml"><img alt="Redis" src="https://img.shields.io/badge/Redis-cache-FF4438?style=flat-square&labelColor=0F1822&logo=redis&logoColor=white"></a>
  <a href="LICENSE"><img alt="MIT" src="https://img.shields.io/badge/license-MIT-8FA6BD?style=flat-square&labelColor=0F1822"></a>
</p>

<p><b>English</b> · <a href="README-pt.md">Português (Brasil)</a></p>

> A starting point for APIs that need users, roles and permissions: JWT sign-in, five roles with inheritance,
> permissions checked per route and every decision written to an audit log.

<img src=".github/assets/images/demo.svg" width="88%" alt="Terminal: bob signs in with the user role, reads their own account with 200, is refused a delete with 403, and both decisions are in audit_logs.">

</div>

> [!NOTE]
> **This is a base to clone, not a library to install.** Copy the repository, keep the modules you need and add your own
> resources to the permission catalogue.

## Contents

- [Overview](#overview)
- [Quick start](#quick-start)
- [How a request is authorized](#how-a-request-is-authorized)
- [Roles and permissions](#roles-and-permissions)
- [Endpoints](#endpoints)
- [Configuration](#configuration)
- [Docker](#docker)
- [Development](#development)
- [License](#license)

## Overview

<table>
<tr>
<td width="33%" valign="top">

### 🔐 JWT sign-in

Sign-up and sign-in by email or username, passwords hashed with Argon2id, a 15-minute access token and a 3-day refresh
token.

</td>
<td width="33%" valign="top">

### 👥 Roles that inherit

`root`, `admin`, `editor`, `user` and `guest`. A role receives the permissions of the roles below it, and a user can
also hold direct permissions with an expiry date.

</td>
<td width="33%" valign="top">

### 🎯 Permissions per route

`resource.action`, with an optional context such as `own`. Declared in the route, checked by a middleware before the
controller runs.

</td>
</tr>
<tr>
<td valign="top">

### 📋 Audit log

Each permission check is stored in `audit_logs` with user, resource, action, result, reason, IP and user agent.

</td>
<td valign="top">

### 🚦 Rate limits

Separate limits for sign-in, API, admin and uploads, backed by Redis, PostgreSQL or memory.

</td>
<td valign="top">

### 📤 Uploads and i18n

Files up to 5 MB on local disk, S3, R2, Spaces or Google Cloud Storage. Messages in English, Portuguese and Spanish.

</td>
</tr>
</table>

## Quick start

You need **Node.js 24** or newer, **pnpm** and **Docker**.

```bash
git clone https://github.com/gabrielmaialva33/base-acl-api.git
cd base-acl-api
pnpm install

cp .env.example .env
node ace generate:key                                             # fills APP_KEY, which also signs the tokens

docker compose -f docker-compose.dev.yml up -d postgres redis
docker run -d --name mailpit -p 1025:1025 -p 8025:8025 axllent/mailpit
```

Sign-up sends a verification email and fails without an SMTP server. To use the Mailpit container above, set these in
`.env`:

```ini
SMTP_HOST=127.0.0.1
SMTP_PORT=1025
```

Then create the tables and start the API:

```bash
node ace migration:run      # also creates the default roles and permissions
pnpm dev                    # http://localhost:3333
curl http://localhost:3333/api/v1/health
```

Emails arrive at <http://localhost:8025>. `node ace db:seed` adds 20 sample users with the password `123456`.

### Create the first administrator

Every sign-up gets the `user` role. Promote the first account in the database:

```sql
insert into user_roles (user_id, role_id)
select u.id, r.id from users u, roles r
where u.email = 'you@example.com' and r.slug = 'root';
```

After that, use `PUT /api/v1/admin/roles/attach` for everyone else. It replaces the current roles of the user, and only
`root` can grant or remove `root` and `admin`.

## How a request is authorized

```mermaid
flowchart LR
  client([Client]) -->|Bearer token| auth["auth<br/>validates the JWT"]
  auth --> limit["throttle<br/>limit per user"]
  limit --> perm["permission<br/>resource.action"]
  perm -->|granted| ctrl["controller<br/>and service"]
  perm -->|denied| no["403"]
  perm <-->|1 h cache| redis[("Redis")]
  perm --> audit[("audit_logs")]
  ctrl --> pg[("PostgreSQL")]

  classDef step fill:#38587A,stroke:#0F1822,color:#fff
  classDef data fill:#3FC4A5,stroke:#0F1822,color:#0F1822
  classDef deny fill:#EA5167,stroke:#0F1822,color:#fff
  class auth,limit,perm,ctrl step
  class redis,audit,pg data
  class no deny
```

- If the cached list does not contain the permission, the check goes back to the database, so a new grant works at once. Revoking through the API or
  `node ace permission:sync` clears the cache, so it works at once too; a change made directly in the database can take up
  to 1 h.
- Only the access token is accepted as a credential; the refresh token gets a 401. `POST /sessions/refresh`
  exchanges it for a new pair, once: a used refresh token is refused, and changing the password invalidates the ones
  issued before. Access tokens are stateless and stay valid for their 15 minutes.
- The role routes (`/api/v1/admin/roles`) check the role itself through the `acl` middleware and are not audited.

## Roles and permissions

Effective permissions after inheritance, as created by the migrations:

| Resource      | `root` | `admin`    | `editor`           | `user`             | `guest`    |
| :------------ | :----- | :--------- | :----------------- | :----------------- | :--------- |
| `users`       | all    | all        | read, update       | read, update       | read       |
| `roles`       | all    | all        | –                  | read, list         | read, list |
| `permissions` | all    | read, list | –                  | –                  | –          |
| `files`       | all    | all        | create, read, list | create, read, list | read, list |
| `settings`    | all    | all        | –                  | read               | read       |
| `reports`     | all    | all        | –                  | read               | read       |
| `audit`       | all    | all        | –                  | –                  | –          |

The defaults live in
[`assign_default_permissions_service.ts`](app/modules/permission/services/assign-permissions/assign_default_permissions_service.ts)
and the hierarchy in [`role_interface.ts`](app/modules/role/interfaces/role_interface.ts). After editing them, run
`node ace permission:sync`.

> [!IMPORTANT]
> Default permissions have the context `any`: they apply to **every** record of the resource. For example, `files.read`
> covers the files of every user. To limit a route to the user's own records, give it a context, as the `/users/:id` routes do.

### Protect a route

```ts
router
  .put('/:id', [UsersController, 'update'])
  .use(
    middleware.permission({ permissions: 'users.update', context: 'own', resourceIdParam: 'id' })
  )
```

| Context              | What is enforced today                                                                                                                                                                                                                                                                                                                                    |
| :------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `any`                | The permission is enough                                                                                                                                                                                                                                                                                                                                  |
| `own`                | The record must belong to the user, or the user must be `root` or `admin`. An `admin` cannot change or delete a `root` account. Ownership is implemented for `users`; for other resources only administrators pass until you add a rule in [`optimized_permission_service.ts`](app/modules/permission/services/optimized/optimized_permission_service.ts) |
| `team`, `department` | Reserved names. **Not enforced**: there are no team or department tables, and the check passes                                                                                                                                                                                                                                                            |

## Endpoints

Everything is under `/api/v1`, except `GET /`, which returns the package information.

| Method   | Path                                      | Requires                                                     |
| :------- | :---------------------------------------- | :----------------------------------------------------------- |
| `GET`    | `/health`                                 | –                                                            |
| `POST`   | `/sessions/sign-up` · `/sessions/sign-in` | –                                                            |
| `POST`   | `/sessions/refresh`                       | A refresh token in the body                                  |
| `GET`    | `/verify-email?token=`                    | –                                                            |
| `POST`   | `/resend-verification-email`              | Token                                                        |
| `GET`    | `/me` · `/me/permissions` · `/me/roles`   | Token                                                        |
| `GET`    | `/users`                                  | `users.list`                                                 |
| `GET`    | `/users/:id`                              | `users.read`, on your own account unless `root` or `admin`   |
| `POST`   | `/users`                                  | `users.create`                                               |
| `PUT`    | `/users/:id`                              | `users.update`, on your own account unless `root` or `admin` |
| `DELETE` | `/users/:id`                              | `users.delete`, on your own account unless `root` or `admin` |
| `POST`   | `/files/upload`                           | `files.create`                                               |

<details>
<summary><b>Administration</b></summary>

| Method | Path                                                  | Requires               |
| :----- | :---------------------------------------------------- | :--------------------- |
| `GET`  | `/admin/roles`                                        | Role `root` or `admin` |
| `PUT`  | `/admin/roles/attach`                                 | Role `root` or `admin` |
| `GET`  | `/admin/permissions`                                  | `permissions.list`     |
| `POST` | `/admin/permissions`                                  | `permissions.create`   |
| `PUT`  | `/admin/roles/permissions/sync` · `attach` · `detach` | `permissions.update`   |
| `PUT`  | `/admin/users/permissions/sync`                       | `permissions.update`   |
| `GET`  | `/admin/users/:id/permissions`                        | `permissions.list`     |
| `POST` | `/admin/users/:id/permissions/check`                  | `permissions.list`     |

</details>

<details>
<summary><b>Rate limits</b></summary>

| Routes                                                           | Limit                                                  |
| :--------------------------------------------------------------- | :----------------------------------------------------- |
| Sign-in and sign-up                                              | 5 per 15 min per IP and login, then blocked for 30 min |
| `/sessions/refresh`                                              | 10 per min per anonymous IP                            |
| `/users`                                                         | 100 per min per user                                   |
| `/admin/permissions`, `/admin/users`, `/admin/roles/permissions` | 200 per min per user                                   |
| `/files/upload`                                                  | 10 per hour per user, then blocked for 1 h             |
| `GET /`                                                          | 60 per min per user, 20 per min per anonymous IP       |

Defined in [`start/limiter.ts`](start/limiter.ts); `LIMITER_STORE` picks `redis`, `database` or `memory`.

</details>

Request and response formats are in [`docs/openapi.yaml`](docs/openapi.yaml), with ready-made requests in
[`docs/api.http`](docs/api.http). To browse the reference, run `pnpm dlx serve docs` and open `/redoc.html`.

## Configuration

[`.env.example`](.env.example) lists every variable and [`start/env.ts`](start/env.ts) validates them at boot. The ones
that matter first:

| Variable           | What it does                                                      |
| :----------------- | :---------------------------------------------------------------- |
| `APP_KEY`          | Encryption key and JWT secret. Changing it invalidates all tokens |
| `APP_URL`          | Base of the link in the verification email                        |
| `DB_*` · `REDIS_*` | PostgreSQL and Redis connections                                  |
| `SMTP_*`           | Server and sender of the emails                                   |
| `DRIVE_DISK`       | `fs`, `s3`, `r2`, `spaces` or `gcs`                               |

<details>
<summary><b>Configured but not wired to a route yet</b></summary>

- **Social sign-in:** credentials for Discord, Facebook, GitHub, Google, LinkedIn, Spotify and Twitter are read by
  [`config/ally.ts`](config/ally.ts), with no callback route.
- **Queues:** none. Emails are sent during the request.
- **PostgREST:** starts with the compose files, but the `web_anon` role it uses must be created in the database first.

</details>

## Docker

The compose file runs the API, PostgreSQL, Redis and PostgREST. In `.env`, set `HOST=0.0.0.0` so the API is reachable
from outside the container, and an `SMTP_HOST` the container can reach.

```bash
docker compose up -d --build
docker compose exec app node ace migration:run --force
curl http://localhost:3334/api/v1/health
```

## Development

```bash
pnpm test            # unit tests
pnpm test:e2e        # unit and functional tests
pnpm lint
pnpm typecheck
pnpm format
pnpm build           # production build in ./build
```

The tests need PostgreSQL with a `db_testing` database, created by the compose files, and Redis. Connection settings come
from [`.env.test`](.env.test). **The run truncates the tables and rolls back the migrations**, so never point it at data
you want to keep.

<details>
<summary><b>Repository layout</b></summary>

| Path                   | What it is                                                                                  |
| :--------------------- | :------------------------------------------------------------------------------------------ |
| `app/modules/`         | One folder per domain: `user`, `role`, `permission`, `ownership`, `file`, `audit`, `health` |
| `app/auth/guards/jwt/` | The JWT guard                                                                               |
| `app/middleware/`      | `auth`, `permission`, `acl`, `ownership` and locale detection                               |
| `app/shared/`          | Base Lucid repository and JWT service                                                       |
| `config/` · `start/`   | Configuration, environment validation, routes, middleware and rate limits                   |
| `database/`            | Migrations, factories and seeders                                                           |
| `resources/`           | Translations and email templates                                                            |
| `tests/`               | `unit` and `functional` suites (Japa)                                                       |
| `docs/`                | OpenAPI, Redoc and HTTP requests                                                            |

</details>

<details>
<summary><b>Data model</b></summary>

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

## License

[MIT](LICENSE) © [Gabriel Maia](https://github.com/gabrielmaialva33)

<div align="center">
<img src=".github/assets/images/footer.svg" width="100%" alt="">
</div>
