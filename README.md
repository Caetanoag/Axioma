# Axioma

Editor LaTeX de código aberto para hospedar no seu próprio servidor. A aplicação roda em um único servidor, expõe a interface e a API HTTP e guarda tudo no PostgreSQL. Basta acessar o endereço do servidor no navegador — não é preciso instalar nada nas máquinas dos usuários. A compilação dos documentos é feita no servidor com `latexmk`, e o PDF resultante aparece direto no editor.

Licença: AGPL-3.0-only (declarada em `package.json`).

## Visão geral

### O que já funciona

- **Contas e sessões:** cadastro, login, logout, consulta ao usuário atual (`/auth/me`), lista e revogação de sessões, logout de todos os dispositivos e exclusão da conta protegida por senha. O token é enviado no cabeçalho `Authorization: Bearer <token>` e armazenado no `localStorage` do navegador.
- **Espaços de trabalho e projetos:** criação, edição e exclusão lógica de espaços de trabalho e projetos. Projetos têm título, descrição e visibilidade (`private`, `workspace` ou `public`). Projetos arquivados podem ser restaurados.
- **Etiquetas de projeto:** projetos ativos e arquivados exibem as etiquetas salvas. Em um projeto ativo, abra **Tags** para consultá-las. Proprietários podem adicionar ou remover etiquetas e clicar em **Save** para aplicar as alterações. A API compartilha as etiquetas entre os usuários do projeto.
- **Ações de projeto:** pelas permissões padrão, o proprietário pode alterar os dados do projeto, arquivá-lo e restaurá-lo. Se a seleção incluir projetos de outros proprietários, a confirmação informa quantos serão ignorados. O painel atualiza a lista e mostra as falhas após a operação.
- **Etiquetas de espaços de trabalho:** selecione um espaço de trabalho e abra **Tags** para consultar as etiquetas compartilhadas. Proprietários e administradores podem adicionar, remover ou limpar as etiquetas e clicar em **Save** para publicá-las. Para aproveitar etiquetas de uma versão anterior salvas no navegador, revise a lista local, selecione as etiquetas a incluir no rascunho e salve o conjunto compartilhado. A lista local continua disponível após a importação.
- **Convites para espaços de trabalho:** abra **Invitations** no espaço de trabalho selecionado para convidar um administrador, renovar um link ou revogar um convite pendente. Copie o link quando ele aparecer. O destinatário pode abrir o link ou aceitar o convite em **Account → Workspace invitations**, usando a conta com o e-mail convidado.
- **Membros de espaço de trabalho:** selecione um espaço de trabalho e abra **Members** para ver os membros ativos e seus papéis. O proprietário pode promover membros elegíveis a administradores e transferir a propriedade a um membro ativo. O antigo proprietário passa a administrador. Proprietários e administradores podem remover membros elegíveis.
- **Todos os projetos:** use **All projects** para acessar projetos de diferentes espaços de trabalho, incluindo projetos públicos e projetos compartilhados com sua conta. Use **Archived** para alternar para os arquivados. Selecione um espaço de trabalho para filtrar a lista ou criar um projeto.
- **Exclusão permanente de projetos:** o proprietário pode abrir **Archived**, escolher **Delete permanently** no projeto arquivado e confirmar a remoção dos arquivos e do histórico. **Archive** e **Restore** permitem arquivar e restaurar projetos. Cópias feitas com **Fork** preservam seu conteúdo.
- **Cópias de projetos:** selecione um único projeto ativo e clique em **Fork**. Membros com permissão podem criar uma cópia privada em um espaço de trabalho no qual possam criar projetos. O editor abre o novo projeto com os arquivos atuais, o arquivo principal e as etiquetas da origem.
- **Compartilhamento direto:** o proprietário pode selecionar **Share** em um projeto ativo e informar o **Account ID** exibido na página da conta do destinatário. Escolha o papel e, se quiser, um prazo de acesso. O projeto aparece em **All projects** para o destinatário, inclusive se for privado e estiver em um espaço de trabalho do qual ele não faz parte. O proprietário pode alterar ou revogar o acesso na mesma janela.
- **Perfis de proprietários:** selecione um proprietário na lista de projetos para ver nome de usuário, nome de exibição, biografia, data de criação da conta e último acesso, quando disponível. Edite seu nome de exibição e sua biografia em **Account → Profile**. Limpar a biografia a remove do perfil público.
- **Editor de arquivos:** árvore de arquivos por caminho (`/main.tex`, `capitulos/intro.tex`, etc.), criação e exclusão de arquivos, definição do arquivo principal, edição com destaque de sintaxe LaTeX, preenchimento automático de comandos e trechos com pontos de navegação pela tecla Tab.
- **Limites e alterações em arquivos:** use um caminho absoluto de até 255 caracteres, como `/sections/intro.tex`. Cada arquivo suporta até 500.000 caracteres. O editor avisa antes de descartar alterações e mantém o rascunho aberto ao criar outro arquivo. Se o projeto estiver sem arquivo principal, selecione um arquivo e clique em **Set as main**.
- **Compilação para PDF:** todos os arquivos do projeto são copiados para um diretório temporário e compilados com `latexmk`. A resposta é o PDF ou o log de erro; compilações que excedem o timeout retornam HTTP 504.
- **Histórico de arquivos:** abra **History** para consultar e restaurar versões do arquivo atual. **Save version** salva o rascunho com uma nota opcional. Durante o intervalo de dez minutos, ou se o conteúdo for igual ao da última versão, é possível salvar o arquivo sem criar uma nova versão. Restaurar um conteúdo diferente do arquivo salvo registra uma nova versão.
- **Comentários de projeto:** abra **Comments** no editor para iniciar ou ler uma discussão sobre o projeto, o arquivo aberto ou a linha atual. Membros com permissão podem responder, resolver e reabrir discussões. As discussões resolvidas continuam visíveis. As referências de linha registram o número da linha no momento do comentário.
- **Prévia de PDF:** o editor indica o arquivo principal e pode compilá-lo mesmo com outro arquivo aberto. Antes de compilar, salva as alterações do arquivo aberto. O último PDF gerado com sucesso fica disponível para consulta e download enquanto você corrige um erro de compilação.
- **Controle de acesso na API:** o proprietário tem acesso total; papéis de membro e a visibilidade do projeto definem quem pode ler ou editar. O servidor verifica o acesso.

### Distribuição da v1.0.0

A [versão 1.0.0](https://github.com/Caetanoag/Axioma/releases/tag/v1.0.0) está publicada com a imagem `linux/amd64` em `ghcr.io/caetanoag/axioma@sha256:c90b35368b5721ba58942286aae893083b6acd84a6758cf35dcf5be35a3caa8d`. O `compose.yaml` anexado à publicação instala exatamente essa versão, e o canal `1.0` recebe correções compatíveis. O temporizador opcional do systemd acompanha esse canal. Veja o [roadmap da distribuição](ROADMAP.md#completed-phase--v100-docker-distribution).

A edição colaborativa em tempo real está fora do roadmap atual.

## Capturas de tela

As imagens usam dados fictícios, criados em uma instalação descartável, e não contêm credenciais nem informações pessoais.

### Entrar e criar conta

<img src="assets/login-screen.png" alt="Tela de login" width="49%"> <img src="assets/register-screen.png" alt="Tela de cadastro" width="49%">

### Painel

<img src="assets/dashboard.png" alt="Painel com projetos, etiquetas e proprietários" width="49%"> <img src="assets/dashboard-empty.png" alt="Painel sem projetos, com a opção de criar um espaço de trabalho" width="49%">

<img src="assets/dashboard-dark.png" alt="Painel no tema escuro" width="49%"> <img src="assets/dashboard-narrow.png" alt="Navegação do painel em tela estreita" width="24%">

### Editor e conta

<img src="assets/editor.png" alt="Editor com código LaTeX e PDF compilado" width="49%"> <img src="assets/editor-dark.png" alt="Editor no tema escuro" width="49%">

<img src="assets/profile.png" alt="Página da conta com perfil e sessões" width="49%">

## Tecnologias

| Camada     | Tecnologia                                                                |
| ---------- | ------------------------------------------------------------------------- |
| Servidor    | Bun, TypeScript, Express 5, Zod (validação) e `pg`                        |
| Interface   | HTML, CSS e TypeScript compilado para JavaScript, sem framework           |
| Banco      | PostgreSQL (schema em `db/schema.sql`)                                    |
| Compilação | `latexmk` + TeX Live no servidor                                          |
| Compilação e desenvolvimento | Bun (`dev/build.ts` gera `public/js/`; `dev/serve.ts` serve a interface isolada) |
| Contêiner  | Docker + Docker Compose                                                   |

## Estrutura do repositório

```text
src/server/                 API (Express)
  app.ts                    intermediários e montagem das rotas
  server.ts                 servidor HTTP, /health e limpeza de sessões
  modules/<feature>/        rotas, serviços, repositórios, esquemas (Zod) e índice
  test/                     testes com bun:test
src/public/                 TypeScript do navegador (uma entrada por arquivo)
  main.ts                   ponto de entrada compartilhado pelas páginas
  dashboard.ts, editor.ts, account.ts, auth.*.ts
public/                     raiz estática servida pelo Express
  index.html                login
  html/                     register, dashboard, editor e account
  js/                       JavaScript gerado (commitado junto com o código)
  style/                    CSS
db/schema.sql               schema de referência do PostgreSQL
db/seed.sql                 dados de exemplo opcionais
docs/database/              decisões e consultas de referência
dev/build.ts                compilação do código do navegador
dev/serve.ts                servidor estático apenas para a UI
compose.yaml                instalação com a imagem pública
docker-compose.yaml         desenvolvimento a partir do código-fonte
Dockerfile                  imagem com Bun e TeX Live
```

## Requisitos

### Com Docker

- Docker daemon e Docker Compose. A imagem já instala Bun, as dependências e os pacotes TeX Live necessários (`latexmk`, `texlive-latex-*`, fontes e pacote em português).

### Rodando nativamente

- [Bun](https://bun.sh) 1.x.
- PostgreSQL em execução, com o banco já criado. O schema usa a extensão `citext`, então o usuário do banco precisa poder criá-la (ou ela já deve existir).
- `latexmk` disponível no `PATH`, com uma instalação de TeX Live. Sem ele, a compilação de PDF falha.

## Configuração do ambiente de desenvolvimento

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

## Instalação com Docker Compose

A instalação foi testada em Linux `amd64` com Docker Engine 29.10.0 e Docker Compose 5.8.0. Baixe o `compose.yaml` anexado à [versão 1.0.0](https://github.com/Caetanoag/Axioma/releases/download/v1.0.0/compose.yaml) ou copie o conteúdo do [compose.yaml](compose.yaml) do repositório para um arquivo chamado `compose.yaml` em uma pasta vazia com nome único no host, como `axioma-producao`. Abra o terminal nessa pasta e execute:

```bash
docker compose up -d
```

Acesse `http://127.0.0.1:3000` no host. O Compose baixa as imagens públicas, gera uma senha exclusiva e só inicia a aplicação depois de preparar o PostgreSQL 16.16. O banco fica na rede interna e os volumes `postgres_data` e `credentials` guardam os dados e a senha. Preserve ambos ao recriar os contêineres.

As opções abaixo podem ser exportadas no ambiente ou definidas em um `.env` ao lado do Compose.

| Variável | Padrão | Uso |
| --- | --- | --- |
| `AXIOMA_BIND_ADDR` | `127.0.0.1` | Endereço de escuta no host. Para acesso pela rede, informe o IP do servidor ou `0.0.0.0`. |
| `AXIOMA_PORT` | `3000` | Porta de acesso no host. |
| `AXIOMA_IMAGE` | Versão 1.0.0 fixada no Compose | Referência da imagem do Axioma. |
| `SESSION_TTL_DAYS` | `30` | Duração das sessões, em dias. |
| `COMPILE_TIMEOUT_MS` | `15000` | Tempo máximo da compilação LaTeX, em milissegundos. |

```bash
docker compose ps
docker compose logs -f app
docker compose down
```

`docker compose down` para os serviços e mantém os volumes.

### Atualizar manualmente

Para instalar uma versão exata, defina `AXIOMA_IMAGE=ghcr.io/caetanoag/axioma:1.0.0` no `.env` da pasta de instalação e siga o comando de instalação. Para atualizar uma instalação existente, defina a versão exata desejada no `.env` e execute:

```bash
docker compose pull app
docker compose up -d --no-deps --wait app
```

### Ativar atualizações automáticas no Linux

Instalações em Linux com systemd, Docker Engine, Docker Compose e `flock` podem ativar a atualização diária pelo canal estável `1.0`. O temporizador baixa correções da série `1.0.x`. Ele substitui somente a aplicação e só registra sucesso depois que o teste de prontidão passa. Se a nova imagem falhar, o serviço tenta restaurar o digest anterior.

Com o Axioma rodando em `/opt/axioma`, obtenha os três arquivos da pasta [deploy](deploy) e execute os comandos abaixo a partir do diretório em que você os salvou. Para usar outra pasta de instalação, ajuste `WorkingDirectory` no arquivo `axioma-update.service`. Se o projeto foi criado com um nome explícito, defina `COMPOSE_PROJECT_NAME` no `.env` dessa pasta. Mantenha os arquivos da instalação sob controle dos administradores do Docker.

```bash
sudo install -d -m 0755 /etc/axioma
sudo install -m 0644 axioma-update.sh /etc/axioma/axioma-update.sh
sudo install -m 0644 axioma-update.service axioma-update.timer /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now axioma-update.timer
systemctl list-timers axioma-update.timer
sudo systemctl start axioma-update.service
sudo journalctl -u axioma-update.service -n 50
```

Para desativar, execute `sudo systemctl disable --now axioma-update.timer`. Quando o temporizador estiver ativo, use o serviço para buscar correções. O serviço mantém o digest aplicado no contêiner em execução. Se você recriar a pilha inteira com o Compose, ela usará a imagem definida em `AXIOMA_IMAGE` ou a candidata fixada no arquivo.

Se a recuperação automática falhar, desative o temporizador e copie o digest anterior informado no diário para `AXIOMA_IMAGE` no `.env` (no formato `ghcr.io/caetanoag/axioma@sha256:…`). Na pasta da instalação, rode:

```bash
docker compose up -d --no-deps --pull never --wait app
```

Se o digest já tiver sido removido do host, execute `docker compose pull app` antes de repetir a recuperação. Preserve os volumes de dados e credenciais.

### Migrar dados da instalação a partir do código-fonte

Use uma pasta nova, com nome diferente da pasta da instalação de origem. Durante a migração, pare o serviço da aplicação de origem para que o backup inclua todas as alterações feitas até a troca. Na raiz do repositório usado na instalação antiga, execute:

```bash
docker compose -f docker-compose.yaml stop app
docker compose -f docker-compose.yaml exec -T postgres sh -c \
  'exec pg_dump -Fc -U "$POSTGRES_USER" -d "$POSTGRES_DB"' > axioma-backup.dump
```

Copie o backup e o [compose.yaml](compose.yaml) para a nova pasta. Inicie somente o banco. Restaure o arquivo no banco vazio antes de subir os demais serviços.

```bash
docker compose up -d --wait postgres
docker compose exec -T postgres pg_restore --no-owner --no-privileges \
  --single-transaction --exit-on-error -U postgres -d axioma < axioma-backup.dump
docker compose up -d --wait
```

Entre com uma conta existente e abra um projeto. Mantenha o backup e os volumes de origem até concluir a verificação.

## Rodando com Docker a partir do código-fonte

Na raiz do repositório clonado, inicie a aplicação e o PostgreSQL.

```bash
docker compose -f docker-compose.yaml up -d --build
```

O Compose atual constrói a imagem localmente usando o [Dockerfile](Dockerfile). Use o [arquivo de exemplo](.env.example) se quiser ajustar as portas ou as credenciais antes de iniciar.

A aplicação fica em `http://localhost:3000` (ou na porta definida em `APP_PORT`). Na primeira inicialização, o Postgres aplica `db/schema.sql` automaticamente; o volume `postgres_data` preserva os dados entre reinícios.

```bash
docker compose -f docker-compose.yaml logs -f app
docker compose -f docker-compose.yaml down
```

### Preparação e validação da imagem

O fluxo **Docker image** no GitHub Actions compila a imagem para `linux/amd64` e testa o acesso à interface e a geração de PDF com um PostgreSQL descartável. A imagem inclui os arquivos compilados da interface, o esquema de referência em `/app/db/schema.sql` e o TeX Live. A aplicação roda com o usuário `app`.

Para reproduzir os testes, use Docker Engine, Docker Compose, Bash, OpenSSL e Python 3.

```bash
docker build --platform linux/amd64 -t axioma:ci .
bash dev/smoke-image.sh axioma:ci
bash dev/smoke-compose.sh axioma:ci
```

O fluxo publica candidatas no pacote `ghcr.io/caetanoag/axioma` com a etiqueta `sha-<commit>`. Uma etiqueta Git como `v1.0.0` promove a imagem validada do mesmo commit para a etiqueta exata `1.0.0`. O fluxo só avança o canal `1.0` depois de validar a instalação, a atualização e a compatibilidade do banco. Ele gera um artefato baixável chamado `compose.yaml` e fixa nele o digest da versão exata. Use o arquivo anexado à publicação oficial para instalar essa versão.

O pacote publicado é público e o fluxo confirma o download anônimo antes de promover uma versão. Consulte as [configurações de visibilidade de pacotes do GitHub](https://docs.github.com/en/packages/learn-github-packages/configuring-a-packages-access-control-and-visibility#configuring-visibility-of-packages-for-your-personal-account) se precisar alterar essa visibilidade.

## Rodando nativamente com Bun

```bash
bun install                  # instalar dependências
# Configure .env com POSTGRES_HOST=localhost e os dados do seu Postgres.
bun run build                # gera public/js/ a partir de src/public/
bun run dev                  # servidor com recarregamento automático (ou: bun run start)
```

Acesse `http://localhost:3000` (ou a porta definida em `PORT`). O Express serve os arquivos estáticos de `public/` e as rotas da API no mesmo processo.

Sempre que alterar algo em `src/public/`, rode `bun run build` novamente. O resultado em `public/js/` é versionado e deve ser commitado junto; o antigo `public/bundle.js` não é usado e está ignorado pelo Git. `bun run serve` inicia um servidor estático em porta aleatória apenas para pré-visualizar a interface; ele **não** atende às rotas da API.

## Primeiro uso

1. Acesse a página de login (`/`) e crie uma conta em [Registrar](public/html/register.html).
2. No painel, crie um espaço de trabalho e selecione-o na barra lateral.
3. Crie um projeto dentro do espaço de trabalho e abra-o pelo link na tabela de projetos.
4. O projeto já vem com `/main.tex` marcado como arquivo principal. Abra-o no editor e escreva o documento.
5. Clique em **Compile PDF** para gerar o PDF. O editor mostra o log quando a compilação falha.

Quando a sessão expira ou é revogada, o aplicativo abre a página de login. Após entrar, o navegador retorna à página protegida indicada em `next`, desde que ela seja uma página local válida. A API exige um token Bearer nas rotas protegidas.

Na [página da conta](public/html/account.html), use **Retry loading account** se o perfil ou a lista de sessões não carregar. Se você informar a senha errada ao excluir a conta, a sessão atual permanece ativa.

## API (resumo)

Em geral as rotas retornam JSON; logout e exclusões respondem `204` sem corpo, e a compilação bem-sucedida retorna `application/pdf`. Erros seguem o formato `{ "error", "message", "details?" }`. Como as colunas de ID são `bigint`, os IDs chegam ao cliente como **strings**.

| Grupo        | Rotas                                                                                                                                                                              |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Autenticação | `POST /auth/register`, `POST /auth/login`, `POST /auth/logout`, `GET /auth/me`, `GET /auth/sessions`, `DELETE /auth/sessions/:id`, `POST /auth/logout-all`, `DELETE /auth/account` |
| Perfis de usuário | `GET /users/:id`, `PATCH /users/me/profile` |
| Espaços de trabalho | `GET /workspaces`, `POST /workspaces`, `GET /workspaces/:id`, `PATCH /workspaces/:id`, `DELETE /workspaces/:id`                                                                    |
| Membros de espaço de trabalho | `GET /workspaces/:id/members`, `PATCH /workspaces/:id/members/:userId`, `DELETE /workspaces/:id/members/:userId` |
| Convites de espaço de trabalho | `GET/POST /workspaces/:id/invitations`, `DELETE /workspaces/:id/invitations/:invitationId` |
| Consulta e aceitação de convites | `GET /invite/:token`, `POST /invite/:token/accept`, `GET /users/me/invitations`, `POST /users/me/invitations/:invitationId/accept` |
| Projetos     | `GET /projects`, `POST /projects`, `GET /projects/:id`, `PATCH /projects/:id`, `DELETE /projects/:id`, `POST /projects/:id/restore`                                                |
| Cópia e exclusão permanente | `POST /projects/:id/fork`, `DELETE /projects/:id/permanent` |
| Etiquetas de projeto | `GET /projects/:id/tags`, `PUT /projects/:id/tags` |
| Etiquetas de espaço de trabalho | `GET /workspaces/:id/tags`, `PUT /workspaces/:id/tags` |
| Membros de projeto | `GET/POST /projects/:id/members`, `PATCH/DELETE /projects/:id/members/:userId` |
| Comentários de projeto | `GET/POST /projects/:id/comments`, `PATCH/DELETE /projects/:id/comments/:commentId`, `PATCH /projects/:id/comments/:commentId/resolution` |
| Arquivos     | `GET/POST /projects/:projectId/files`, `GET/PUT/DELETE /files/:id`, `PATCH /files/:id/main`                                                                                        |
| Histórico de arquivos | `GET/POST /files/:id/versions`, `GET /files/:id/versions/:versionId`, `POST /files/:id/versions/:versionId/restore` |
| Compilação   | `POST /files/:id/compile`                                                                                                                                                          |

`GET /projects` aceita `workspaceId` e `archived=true` para listar projetos arquivados. `GET /health` serve para checar se a API está viva.

Usuários autenticados podem consultar os campos públicos do perfil em `GET /users/:id`. A resposta inclui `display_name` e `bio`, além do ID da conta, do nome de usuário, da data de criação e do último acesso. Contas sem perfil usam o nome de usuário como nome de exibição e retornam `null` na biografia.

Atualize seu perfil em `PATCH /users/me/profile` com `{ "displayName": "Ada Lovelace", "bio": "A short biography." }`. Cada campo pode ser atualizado separadamente. O servidor remove os espaços das extremidades do nome de exibição e limita o resultado a 100 caracteres. Envie `"bio": null` para limpar a biografia. O primeiro salvamento cria o perfil, se necessário.

A API verifica os papéis e as permissões no banco para cada operação de espaço de trabalho ou projeto. Pelas regras padrão, proprietários e administradores podem editar o espaço de trabalho e criar projetos. Excluir o espaço de trabalho exige o papel de proprietário. Editores de projeto podem criar arquivos, salvar conteúdo e definir o arquivo principal. Proprietários de projeto também podem alterar dados e etiquetas do projeto, arquivar, restaurar e excluir arquivos.

Usuários autenticados podem ler e compilar projetos públicos. Projetos com visibilidade de espaço de trabalho permitem essas operações aos membros do espaço de trabalho. O acesso concedido diretamente ao projeto vale até expirar. Excluir um espaço de trabalho oculta seus projetos ativos e arquivados, arquivos e etiquetas, e impede a compilação. O painel e o editor exibem controles com base nos papéis padrão. Permissões personalizadas podem divergir dessas regras e a API verifica cada ação.

Membros podem listar as contas ativas do espaço de trabalho. A resposta contém `{ members }`, com `user_id`, `username`, `role` e `joined_at` para cada membro. Para alterar o papel de outro membro, envie `{ "role": "<workspace role>" }` em uma requisição PATCH. Uma alteração bem-sucedida retorna `{ member }`, e uma remoção retorna `204`. A API verifica `workspace.member.update_role` e `workspace.member.remove` para as operações correspondentes.

O proprietário atual transfere a propriedade atribuindo `owner` a um membro ativo. Na mesma transação, o proprietário anterior passa a `admin`. O campo `owner_id` do espaço de trabalho continua identificando quem o criou. Tentar rebaixar ou remover diretamente o proprietário atual retorna `409`.

Gerenciar convites de espaço de trabalho exige `workspace.member.invite`. Envie `{ "email": "guest@example.com", "role": "admin" }` para criar um convite. A resposta `201` contém `{ invitation, inviteUrl }`. A API retorna a URL relativa `inviteUrl` uma única vez e o convite expira em sete dias. Criar outro convite para o mesmo espaço de trabalho e e-mail substitui o convite pendente. A lista de gerenciamento inclui convites aceitos e expirados. Convites pendentes podem ser revogados.

Qualquer pessoa com um link válido pode consultar o nome do espaço de trabalho, o papel oferecido e a data de expiração. O destinatário pode usar o e-mail convidado para entrar e aceitar pelo endpoint `POST /invite/:token/accept` ou pela lista de convites pendentes da conta, usando o ID. Membros existentes mantêm o papel atual. Quem criou o convite pode compartilhar o link diretamente com o destinatário.

Proprietários com `project.member.manage` podem compartilhar um projeto diretamente com uma conta existente. Envie `{ "userId": "42", "role": "editor", "expiresAt": "2030-01-01T12:00:00Z" }` para conceder acesso. Os papéis são `editor`, `commenter` e `reader`. O campo opcional `expiresAt` aceita uma data futura em ISO 8601. A concessão direta funciona em projetos privados mesmo para contas de fora do espaço de trabalho.

A lista retorna `{ members }`, incluindo concessões expiradas. Conceder ou atualizar acesso retorna `{ member }`. Remover acesso retorna `204`. Envie um novo `role`, um novo `expiresAt` ou ambos para atualizar a concessão. Em uma atualização, omita `expiresAt` para manter o prazo atual ou envie `null` para conceder acesso por tempo indeterminado. O vínculo do proprietário é protegido.

Crie uma cópia com `POST /projects/:id/fork` e envie `{ "workspaceId": "42" }`. A operação exige `project.fork` no projeto de origem e `workspace.project.create` no destino. O solicitante se torna proprietário da cópia privada. A operação copia os arquivos atuais, o arquivo principal e as etiquetas, e grava o projeto de origem em `forked_from_id`. Os demais vínculos, comentários e versões ficam no projeto de origem.

A rota `DELETE /projects/:id` arquiva um projeto. Para excluir permanentemente um projeto arquivado, o proprietário precisa da permissão `project.delete` e deve enviar `{ "confirm": true }` para `DELETE /projects/:id/permanent`. As cópias existentes preservam seu conteúdo e passam a ter `null` na referência ao projeto de origem.

Usuários autenticados com acesso de leitura ao projeto podem listar comentários, incluindo discussões resolvidas. Criar um comentário exige `project.comment`. Envie `{ "content": "Review this section", "fileId": "42", "lineNumber": 3 }` para vincular uma nova discussão a um arquivo e uma linha. Omita a linha para vincular a discussão ao arquivo inteiro. Omita os dois campos para associá-la ao projeto. Respostas usam `parentId` e herdam a referência do comentário original.

Autores com acesso ativo ao projeto podem editar o `content` dos próprios comentários. O autor ou o proprietário do projeto pode excluir um comentário e suas respostas. Use o ID do primeiro comentário da discussão e envie `{ "resolved": true }` para resolvê-la ou `{ "resolved": false }` para reabri-la. A operação exige `project.comment.resolve`.

Consultar o histórico de arquivos exige `project.file.read`. A listagem retorna os metadados das versões, e a consulta individual inclui o conteúdo. Salvar e restaurar exigem `project.file.write`. Envie `{ "fileContent": "...", "message": "Optional note" }` para `POST /files/:id/versions`. A operação salva o conteúdo e registra uma versão se ele diferir da última versão e tiverem passado pelo menos dez minutos. A primeira requisição registra a versão inicial. A resposta contém `{ file, version }` com `201` quando uma nova versão é criada ou `200` com `version: null` quando o arquivo apenas é salvo.

A restauração registra a alteração imediatamente se o conteúdo salvo for diferente da versão selecionada, inclusive quando desfaz edições salvas sem uma nova versão. Restaurar conteúdo idêntico retorna `version: null`. Para registrar versões, use o endpoint de criação de versões.

Membros do espaço de trabalho podem consultar etiquetas em `GET /workspaces/:id/tags`. Substituí-las em `PUT /workspaces/:id/tags` exige `workspace.update` e aceita o mesmo formato das etiquetas de projeto, como `{ "tags": [{ "title": "Documentation" }] }`. Envie `{ "tags": [] }` para limpar as etiquetas do espaço de trabalho. A resposta contém `{ tags }`, com `id`, `title` e `description` para cada tag. As etiquetas compartilhadas com outros espaços de trabalho ou projetos continuam disponíveis nesses locais.

## Desenvolvimento

| Comando          | Finalidade                                             |
| ---------------- | ------------------------------------------------------ |
| `bun install`    | instalar dependências                                  |
| `bun run dev`    | reiniciar a API ao alterar arquivos            |
| `bun run start`  | iniciar a API                                          |
| `bun run build`  | compilar o interface para `public/js/`                  |
| `bun run serve`  | servidor estático da UI (sem API)                      |
| `bun run test`   | testes; os de integração exigem API e Postgres rodando |
| `bun run check`  | verificar estilo, formatação e ordem das importações        |
| `bun run format` | aplicar formatação                                     |

Os scripts `dev`, `start`, `build`, `serve`, `test`, `check` e `format` estão em `package.json`. Não há script `typecheck` nem `tsconfig.json`. Antes de commitar, rode `bun run check` e, se houver alterações em `src/`, `bun run build`.

## Banco de dados

`db/schema.sql` é a fonte da verdade: cria tabelas, papéis/permissões, espaços de trabalho, projetos, arquivos, sessões e dados iniciais de permissões. O Compose monta esse arquivo na pasta de inicialização do Postgres, então ele é aplicado apenas quando o volume está vazio. `db/seed.sql` é dados de exemplo opcionais, não aplicados automaticamente.

- [Decisões de arquitetura do banco](docs/database/SCHEMA.md)
- [Consultas de referência](docs/database/QUERIES.md)
- [Diagrama do schema](db/generated/diagram.png)
- [Schema em DBML](db/generated/schema.dbml)
