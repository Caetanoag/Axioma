# LaTeX Editor

Editor de LaTeX self-hosted e open-source. A aplicação roda em um único servidor, expõe a interface e a API HTTP e guarda tudo no PostgreSQL. Basta acessar o endereço do servidor no navegador — não é preciso instalar nada nas máquinas dos usuários. A compilação dos documentos é feita no servidor com `latexmk`, e o PDF resultante aparece direto no editor.

Licença: AGPL-3.0-only (declarada em `package.json`).

## Visão geral

### O que já funciona

- **Contas e sessões:** cadastro, login, logout, consulta ao usuário atual (`/auth/me`), lista e revogação de sessões, logout de todos os dispositivos e exclusão da conta protegida por senha. O token é enviado no cabeçalho `Authorization: Bearer <token>` e armazenado no `localStorage` do navegador.
- **Workspaces e projetos:** criação, edição e exclusão lógica (soft delete) de workspaces e projetos. Projetos têm título, descrição e visibilidade (`private`, `workspace` ou `public`). Projetos arquivados podem ser restaurados.
- **Project tags:** active and archived projects display their saved tags. Open **Tags** on an active project to view them. Owners can add or remove tags and select **Save** to apply changes. Project tags are shared through the API.
- **Project actions:** the default API role matrix grants project metadata updates, archiving, and restoration to project owners. When a selection includes projects owned by different users, the archive confirmation shows how many projects will be skipped. The dashboard refreshes the list and reports failed requests after the batch.
- **Workspace tags:** select a workspace and open **Tags** to view its shared tags. Owners and admins can add, remove, or clear the set and select **Save** to publish it. To reuse tags saved in this browser by an older version, review the local list, select the tags to add to the draft, and save the resulting shared set. The local list remains available after import.
- **Workspace invitations:** open **Invitations** in a selected workspace to invite an admin, renew a link, or revoke a pending invitation. Copy the link when it appears. Recipients can open the link or accept from **Account → Workspace invitations** while signed in with the invited email.
- **Workspace members:** select a workspace and open **Members** to see active members and their roles. Owners can promote eligible members to admin and transfer ownership to an active member. The former owner becomes an admin. Owners and admins can remove eligible members.
- **All projects:** browse projects you can access across workspaces, including public projects and projects shared with your account. Use **Archived** to switch the current list. Select a workspace to filter the list or create a project.
- **Permanent project deletion:** owners can open **Archived**, choose **Delete permanently** for an archived project, and confirm removal of its files and history. **Archive** and **Restore** remain available for reversible changes. Existing forks retain their content.
- **Forks:** select a single active project and choose **Fork**. Eligible members can make a private copy in a workspace where they can create projects. The editor opens the new project with the source's current files, main file, and tags.
- **Direct project sharing:** owners can select **Share** on an active project and enter the recipient's **Account ID** from their Account page. Choose a role and optional expiration. The recipient can find the project under **All projects**, including a private project in a workspace they haven't joined. Owners can update or revoke access from the same dialog.
- **Owner profiles:** select an owner in the project list to see their username, display name, biography, account creation date, and last login when available. Edit your display name and biography in **Account → Profile**. Clearing the biography removes it from your public profile.
- **Editor de arquivos:** árvore de arquivos por caminho (`/main.tex`, `capitulos/intro.tex`, etc.), criação e exclusão de arquivos, definição do arquivo principal, edição com destaque de sintaxe LaTeX, autocomplete de comandos e trechos (snippets) com tab stops.
- **File limits and unsaved edits:** use an absolute path such as `/sections/intro.tex` with up to 255 characters. Files can contain up to 500,000 characters. The editor warns before discarding unsaved changes and keeps the current draft open when creating another file. If the project has no main file, select a replacement and choose **Set as main**.
- **Compilação para PDF:** todos os arquivos do projeto são copiados para um diretório temporário e compilados com `latexmk`. A resposta é o PDF ou o log de erro; compilações que excedem o timeout retornam HTTP 504.
- **File history:** open **History** for the current file to inspect and restore its revisions. **Save version** saves the draft with an optional note. During the ten-minute interval or when the content matches the latest revision, the file can be saved without a new revision. Restoring different saved content records a new revision.
- **Project comments:** open **Comments** in the editor to start or read a thread on the project, open file, or current line. Eligible members can reply and resolve or reopen a thread. Resolved discussions remain visible. Line anchors refer to the line number at the time of posting.
- **PDF preview:** the editor shows the project's main file and compiles it from any open file. Unsaved changes to the open file are saved before compiling. The latest successful PDF remains available to preview and download while you fix a compiler error.
- **Controle de acesso na API:** o dono tem acesso total; papéis de membro e a visibilidade do projeto definem quem pode ler ou editar. A triagem de acesso acontece no backend.

### Distribuição planejada para a v1.0.0

A v1.0.0 planeja uma imagem pública no GitHub Container Registry e um `compose.yaml` independente, com PostgreSQL persistente. A instalação planejada exige apenas o arquivo Compose e um host com Docker e Compose. No Linux, um timer opcional do systemd aplicará patches estáveis da série `1.0.x` somente na aplicação.

O [roadmap da v1.0.0](ROADMAP.md#planned-phase--v100-docker-distribution) detalha a publicação da imagem, a instalação e os testes de atualização e recuperação. Para instalar a versão atual, siga o [guia com Docker a partir do código-fonte](#rodando-com-docker-a-partir-do-código-fonte).

A edição colaborativa em tempo real está fora do roadmap atual.

## Stack

| Camada     | Tecnologia                                                                |
| ---------- | ------------------------------------------------------------------------- |
| Backend    | Bun, TypeScript, Express 5, Zod (validação) e `pg`                        |
| Frontend   | HTML, CSS e TypeScript compilado para JavaScript, sem framework           |
| Banco      | PostgreSQL (schema em `db/schema.sql`)                                    |
| Compilação | `latexmk` + TeX Live no servidor                                          |
| Build/dev  | Bun (`dev/build.ts` gera `public/js/`; `dev/serve.ts` serve a UI isolada) |
| Container  | Docker + Docker Compose                                                   |

## Estrutura do repositório

```text
src/server/                 API (Express)
  app.ts                    middlewares e montagem das rotas
  server.ts                 listener, /health e limpeza de sessões
  modules/<feature>/        routes, service, repository, schemas (Zod) e index
  test/                     testes com bun:test
src/public/                 TypeScript do navegador (uma entrada por arquivo)
  main.ts                   entrypoint compartilhado carregado pelas páginas
  dashboard.ts, editor.ts, account.ts, auth.*.ts
public/                     raiz estática servida pelo Express
  index.html                login
  html/                     register, dashboard, editor e account
  js/                       JavaScript gerado (commitado junto com o código)
  style/                    CSS
db/schema.sql               schema de referência do PostgreSQL
db/seed.sql                 dados de exemplo opcionais
docs/database/              decisões e consultas de referência
dev/build.ts                build do frontend
dev/serve.ts                servidor estático apenas para a UI
docker-compose.yaml         app + Postgres
Dockerfile                  imagem com Bun e TeX Live
```

## Requisitos

### Com Docker

- Docker daemon e Docker Compose. A imagem já instala Bun, as dependências e os pacotes TeX Live necessários (`latexmk`, `texlive-latex-*`, fontes e pacote em português).

### Rodando nativamente

- [Bun](https://bun.sh) 1.x.
- PostgreSQL em execução, com o banco já criado. O schema usa a extensão `citext`, então o usuário do banco precisa poder criá-la (ou ela já deve existir).
- `latexmk` disponível no `PATH`, com uma instalação de TeX Live. Sem ele, a compilação de PDF falha.

## Configuração

Copie o arquivo de exemplo e ajuste o que for necessário:

```bash
cp .env.example .env
```

O `.env` não é versionado. As variáveis são:

| Variável             | Padrão     | Descrição                                                                       |
| -------------------- | ---------- | ------------------------------------------------------------------------------- |
| `POSTGRES_USER`      | `postgres` | Usuário do banco de dados.                                                      |
| `POSTGRES_PASSWORD`  | `postgres` | Senha do banco de dados.                                                        |
| `POSTGRES_DB`        | `app_db`   | Nome do banco de dados.                                                         |
| `POSTGRES_HOST`      | `postgres` | Host do banco: nome do serviço no Compose; use `localhost` rodando nativamente. |
| `POSTGRES_PORT`      | `5432`     | Porta do banco de dados.                                                        |
| `POSTGRES_HOST_PORT` | `5439`     | Porta do PostgreSQL exposta no host (apenas Docker).                            |
| `SESSION_TTL_DAYS`   | `30`       | Tempo de vida das sessões de autenticação, em dias.                             |
| `COMPILE_TIMEOUT_MS` | `15000`    | Timeout da compilação LaTeX, em milissegundos.                                  |
| `APP_PORT`           | `3000`     | Porta da aplicação no host (apenas Docker).                                     |

O servidor também lê `PORT` (padrão `3000`) para a porta em que escuta. Rodando nativamente, defina `PORT` no ambiente se quiser usar outra porta.

No Docker Compose, `POSTGRES_HOST`, `POSTGRES_PORT` e a porta interna do app são fixos (`postgres`, `5432` e `3000`). O valor de `COMPILE_TIMEOUT_MS` definido no `.env` é repassado ao contêiner; se ausente, o padrão é 15 s.

## Rodando com Docker a partir do código-fonte

Na raiz do repositório clonado, inicie a aplicação e o PostgreSQL.

```bash
docker compose up -d --build
```

O Compose atual constrói a imagem localmente usando o [Dockerfile](Dockerfile). Use o [arquivo de exemplo](.env.example) se quiser ajustar as portas ou as credenciais antes de iniciar.

A aplicação fica em `http://localhost:3000` (ou na porta definida em `APP_PORT`). Na primeira inicialização, o Postgres aplica `db/schema.sql` automaticamente; o volume `postgres_data` preserva os dados entre reinícios.

```bash
docker compose logs -f app   # acompanhar os logs
docker compose down          # parar os serviços (mantém os dados)
docker compose down --volumes # parar e apagar o volume do banco
```

## Rodando nativamente com Bun

```bash
bun install                  # instalar dependências
# Configure .env com POSTGRES_HOST=localhost e os dados do seu Postgres.
bun run build                # gera public/js/ a partir de src/public/
bun run dev                  # servidor com watch (ou: bun run start)
```

Acesse `http://localhost:3000` (ou a porta definida em `PORT`). O Express serve os arquivos estáticos de `public/` e as rotas da API no mesmo processo.

Sempre que alterar algo em `src/public/`, rode `bun run build` novamente. O resultado em `public/js/` é versionado e deve ser commitado junto; o antigo `public/bundle.js` não é usado e está ignorado pelo Git. `bun run serve` inicia um servidor estático em porta aleatória apenas para pré-visualizar a interface; ele **não** atende às rotas da API.

## Primeiro uso

1. Acesse a página de login (`/`) e crie uma conta em [Registrar](public/html/register.html).
2. No dashboard, crie um workspace e selecione-o na barra lateral.
3. Crie um projeto dentro do workspace e abra-o pelo link na tabela de projetos.
4. O projeto já vem com `/main.tex` marcado como arquivo principal. Abra-o no editor e escreva o documento.
5. Clique em **Compile PDF** para gerar o PDF. O editor mostra o log quando a compilação falha.

When the app detects an expired or revoked session, it opens the login page. After signing in, the browser returns to the protected page recorded in `next` if the destination is a valid local page. The API requires a Bearer token for protected routes.

On the [account page](public/html/account.html), use **Retry loading account** if the profile or session list fails to load. Entering the wrong password during account deletion leaves your current session active.

<img src="assets/editor.png" alt="Visão do editor de LaTeX">

## API (resumo)

Em geral as rotas retornam JSON; logout e exclusões respondem `204` sem corpo, e a compilação bem-sucedida retorna `application/pdf`. Erros seguem o formato `{ "error", "message", "details?" }`. Como as colunas de ID são `bigint`, os IDs chegam ao cliente como **strings**.

| Grupo        | Rotas                                                                                                                                                                              |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Autenticação | `POST /auth/register`, `POST /auth/login`, `POST /auth/logout`, `GET /auth/me`, `GET /auth/sessions`, `DELETE /auth/sessions/:id`, `POST /auth/logout-all`, `DELETE /auth/account` |
| User profiles | `GET /users/:id`, `PATCH /users/me/profile` |
| Workspaces   | `GET /workspaces`, `POST /workspaces`, `GET /workspaces/:id`, `PATCH /workspaces/:id`, `DELETE /workspaces/:id`                                                                    |
| Workspace members | `GET /workspaces/:id/members`, `PATCH /workspaces/:id/members/:userId`, `DELETE /workspaces/:id/members/:userId` |
| Workspace invitations | `GET/POST /workspaces/:id/invitations`, `DELETE /workspaces/:id/invitations/:invitationId` |
| Invitation lookup and acceptance | `GET /invite/:token`, `POST /invite/:token/accept`, `GET /users/me/invitations`, `POST /users/me/invitations/:invitationId/accept` |
| Projetos     | `GET /projects`, `POST /projects`, `GET /projects/:id`, `PATCH /projects/:id`, `DELETE /projects/:id`, `POST /projects/:id/restore`                                                |
| Project forks and permanent deletion | `POST /projects/:id/fork`, `DELETE /projects/:id/permanent` |
| Project tags | `GET /projects/:id/tags`, `PUT /projects/:id/tags` |
| Workspace tags | `GET /workspaces/:id/tags`, `PUT /workspaces/:id/tags` |
| Project members | `GET/POST /projects/:id/members`, `PATCH/DELETE /projects/:id/members/:userId` |
| Project comments | `GET/POST /projects/:id/comments`, `PATCH/DELETE /projects/:id/comments/:commentId`, `PATCH /projects/:id/comments/:commentId/resolution` |
| Arquivos     | `GET/POST /projects/:projectId/files`, `GET/PUT/DELETE /files/:id`, `PATCH /files/:id/main`                                                                                        |
| File history | `GET/POST /files/:id/versions`, `GET /files/:id/versions/:versionId`, `POST /files/:id/versions/:versionId/restore` |
| Compilação   | `POST /files/:id/compile`                                                                                                                                                          |

`GET /projects` aceita `workspaceId` e `archived=true` para listar projetos arquivados. `GET /health` serve para checar se a API está viva.

Authenticated users can read public profile fields through `GET /users/:id`. The response includes `display_name` and `bio` alongside the account's ID, username, creation date, and last login. Accounts without a profile use their username as the display name and return a null bio.

Update your own profile through `PATCH /users/me/profile` with `{ "displayName": "Ada Lovelace", "bio": "A short biography." }`. Send either field to update it independently. Display names are trimmed and limited to 100 characters. Send `"bio": null` to clear the bio. The first save creates a profile if needed.

The API checks the database role and permission grants for workspace and project operations. In the default matrix, workspace owners and admins can edit the workspace and create projects. Workspace deletion requires the owner role. Project editors can create files, save content, and set the main file. Project owners can also edit project metadata, replace project tags, archive or restore the project, and delete files.

Public projects allow authenticated users to read and compile. Workspace-visible projects extend that access to workspace members. Project membership grants apply until their expiration. Deleting a workspace hides its active and archived projects, files, and tags and prevents compilation. The dashboard and editor guide controls by the default roles. Custom permission grants can differ from those roles, and the API checks each action.

Workspace members can list active accounts in their workspace. The response contains `{ members }`, with `user_id`, `username`, `role`, and `joined_at` for each member. To change another member's role, send `{ "role": "<workspace role>" }` in a PATCH request. A successful update returns `{ member }`, and a successful removal returns `204`. The API checks `workspace.member.update_role` and `workspace.member.remove` for the corresponding operation.

The current owner transfers ownership by setting an active member's role to `owner`. The same transaction changes the previous owner's role to `admin`. The workspace's `owner_id` continues to identify its creator. Attempts to demote or remove the current owner directly return `409`.

Workspace invitation management requires `workspace.member.invite`. Send `{ "email": "guest@example.com", "role": "admin" }` to create an invitation. The `201` response contains `{ invitation, inviteUrl }`. The relative `inviteUrl` is returned once, and the invitation expires after seven days. Creating another invitation for the same workspace and email replaces any pending one. The management list includes accepted and expired invitations, and only pending invitations can be revoked.

Anyone with a valid link can read the workspace name, offered role, and expiration. Signing in with the invited email lets the recipient accept through `POST /invite/:token/accept` or use their account's pending invitation list to accept by ID. Existing members keep their current role. The sender can share the returned link directly with the recipient.

Project owners with `project.member.manage` can share a project directly with an existing account. Send `{ "userId": "42", "role": "editor", "expiresAt": "2030-01-01T12:00:00Z" }` to grant access. Roles are `editor`, `commenter`, and `reader`. The optional `expiresAt` accepts a future ISO 8601 timestamp. A direct grant works for a private project without requiring membership in the project's workspace.

The list returns `{ members }`, including expired grants. A grant or update returns `{ member }`. Removal returns `204`. Send a new `role`, a new `expiresAt`, or both to update a grant. Omit `expiresAt` in an update to retain the current expiration, or send `null` to grant indefinite access. The project owner membership is protected.

Fork a project through `POST /projects/:id/fork` with `{ "workspaceId": "42" }`. The source requires `project.fork` and the destination requires `workspace.project.create`. The caller owns the private fork. It copies the current files, main file, and project tags, and records the source in `forked_from_id`. Other memberships, comments, and revisions stay with the source.

`DELETE /projects/:id` archives a project. To permanently delete an archived project, its owner must have `project.delete` and send `{ "confirm": true }` to `DELETE /projects/:id/permanent`. Existing forks retain their content, and their source reference becomes null.

Authenticated users with project read access can list comments, including resolved threads. Creating a comment requires `project.comment`. Send `{ "content": "Review this section", "fileId": "42", "lineNumber": 3 }` to anchor a new thread to a file and line. Omit the line for a file-level thread and omit both anchor fields for a project-level thread. Replies use `parentId` and inherit the parent's anchor.

Authors with active project access can edit their own comment's `content`. The author or project owner can delete a comment and its replies. Resolve or reopen a thread through its root comment ID with `{ "resolved": true }` or `{ "resolved": false }`. This requires `project.comment.resolve`.

File history reads require `project.file.read`. Listing returns revision metadata, and reading one revision includes its content. Saving and restoring require `project.file.write`. Send `{ "fileContent": "...", "message": "Optional note" }` to `POST /files/:id/versions`. It saves the content and records a revision if the latest revision differs and is at least ten minutes old. The first request records an initial revision. The response contains `{ file, version }` with status `201` for a new revision or `200` with a null version for a save only.

Restoring a revision records the change immediately if the saved file differs from the selected revision, including when unsnapshotted edits are undone. Restoring identical content returns a null version. Call the snapshot endpoint to record revisions.

Workspace members can read tags through `GET /workspaces/:id/tags`. Replacing tags through `PUT /workspaces/:id/tags` requires `workspace.update` and accepts the project tag format `{ "tags": [{ "title": "Documentation" }] }`. Send `{ "tags": [] }` to clear the workspace's tags. The response contains `{ tags }` with each tag's `id`, `title`, and `description`. Tags shared with other workspaces or projects remain available there.

## Desenvolvimento

| Comando          | Finalidade                                             |
| ---------------- | ------------------------------------------------------ |
| `bun install`    | instalar dependências                                  |
| `bun run dev`    | API com watch, reinicia ao alterar arquivos            |
| `bun run start`  | API sem watch                                          |
| `bun run build`  | compilar o frontend para `public/js/`                  |
| `bun run serve`  | servidor estático da UI (sem API)                      |
| `bun run test`   | testes; os de integração exigem API e Postgres rodando |
| `bun run check`  | lint, checagem de formatação e ordem de imports        |
| `bun run format` | aplicar formatação                                     |

Os scripts `dev`, `start`, `build`, `serve`, `test`, `check` e `format` estão em `package.json`. Não há script `typecheck` nem `tsconfig.json`. Antes de commitar, rode `bun run check` e, se houver alterações em `src/`, `bun run build`.

## Banco de dados

`db/schema.sql` é a fonte da verdade: cria tabelas, papéis/permissões, workspaces, projetos, arquivos, sessões e dados iniciais de permissões. O Compose monta esse arquivo na pasta de inicialização do Postgres, então ele é aplicado apenas quando o volume está vazio. `db/seed.sql` é dados de exemplo opcionais, não aplicados automaticamente.

- [Decisões de arquitetura do banco](docs/database/SCHEMA.md)
- [Consultas de referência](docs/database/QUERIES.md)
- [Diagrama do schema](db/generated/diagram.png)
- [Schema em DBML](db/generated/schema.dbml)
