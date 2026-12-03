# Plano de desenvolvimento do LaTeX Editor

## Fase concluída — Paridade da interface com a API

### Escopo

Disponibilizar a API existente pelo navegador e alinhar os fluxos da interface às suas regras de validação, permissões e respostas. O esquema do PostgreSQL fica fora do escopo. Os PRs de implementação da interface 01–07 excluem `src/server/`, `db/` e as definições, migrações e artefatos gerados do esquema do banco. Os testes da interface usam a API existente com dados de teste ou respostas simuladas.

O ponto de partida é o commit `b6145f4` de `main`. Nessa versão, a interface já chama as rotas de autenticação, espaços de trabalho, usuários, arquivos e compilação. Também permite criar, editar, arquivar e restaurar projetos. As rotas de etiquetas de projetos ainda carecem de integração com o navegador. As etiquetas de espaços de trabalho são um recurso separado, armazenado localmente no navegador. As rotas operacionais do repositório e as funcionalidades que ainda precisam de uma rota na API ficam fora desta fase.

### Fluxo de desenvolvimento da interface

- Siga `AGENTS.md` e a especificação correspondente em [PRS.md](PRS.md). Use uma branch, uma árvore de trabalho dedicada e um PR por etapa.
- Crie a primeira branch a partir de `main` atualizada. Crie cada branch seguinte a partir de `main` atualizada depois que o proprietário do repositório integrar o PR anterior no GitHub. O proprietário realiza todas as integrações manualmente no GitHub.
- Use mensagens curtas em inglês no padrão Conventional Commits. Altere um arquivo por commit. Divida alterações grandes em um mesmo arquivo em commits menores quando cada etapa fizer sentido por si só. Inclua os arquivos regenerados em `public/js/` no mesmo PR que os arquivos-fonte correspondentes, em commits próprios.
- Execute os testes existentes da interface com `bun test src/public/test` e verifique os novos comportamentos no navegador. Execute `bun run build` após mudanças no código-fonte e `bun run check` antes de cada commit. Execute os testes de integração aplicáveis com a API em execução e PostgreSQL de teste. A verificação da compilação também exige `latexmk`.
- Revise todas as alterações do PR quanto a mudanças no servidor e no esquema. Registre no PR as verificações realizadas, os resultados no navegador e as limitações. Registre a implementação e a integração em campos distintos.

### Etapas concluídas

| ID | Funcionalidade | Branch | Etapa anterior | Implementação | Integração |
| --- | --- | --- | --- | --- | --- |
| 01 | Etiquetas de projetos | `feature-project-tags-ui` | Nenhuma | Implementada ([PR #1](https://github.com/Caetanoag/LaTeX-Editor/pull/1)) | Integrada (`2bf9db3`) |
| 02 | Permissões de projetos | `feature-project-permissions-ui` | 01 | Implementada ([PR #2](https://github.com/Caetanoag/LaTeX-Editor/pull/2)) | Integrada (`2a3ad7a`) |
| 03 | Lista de todos os projetos acessíveis | `feature-all-accessible-projects` | 02 | Implementada ([PR #3](https://github.com/Caetanoag/LaTeX-Editor/pull/3)) | Integrada (`499fe72`) |
| 04 | Operações com arquivos no editor | `feature-editor-file-operations` | 03 | Implementada ([PR #4](https://github.com/Caetanoag/LaTeX-Editor/pull/4)) | Integrada (`ccde388`) |
| 05 | Compilação e PDF | `feature-compilation-pdf-ui` | 04 | Implementada ([PR #5](https://github.com/Caetanoag/LaTeX-Editor/pull/5)) | Integrada (`f3ce666`) |
| 06 | Estados da conta e das sessões | `feature-account-session-states` | 05 | Implementada ([PR #6](https://github.com/Caetanoag/LaTeX-Editor/pull/6)) | Integrada (`1268943`) |
| 07 | Perfil do proprietário do projeto | `feature-project-owner-profile` | 06 | Implementada ([PR #7](https://github.com/Caetanoag/LaTeX-Editor/pull/7)) | Integrada (`11ec729`) |

Considere uma etapa implementada quando atender aos critérios de aceitação e passar nas verificações aplicáveis. Registre a integração após confirmá-la no GitHub.

## Fase do servidor — APIs baseadas no esquema do banco

Implementar os recursos já modelados em `db/schema.sql`. Esta fase cobre o servidor, os testes de integração e a documentação. Os controles da interface e o esquema do banco ficam fora do escopo.

- Use uma branch e uma árvore de trabalho por PR. Comece cada etapa a partir de `main` atualizada após o GitHub confirmar a integração da etapa anterior. Mantenedores autorizados podem integrar os PRs após as verificações e aprovações exigidas.
- Primeiro, escreva testes de integração que falhem. Inicialize um PostgreSQL descartável apenas com `db/schema.sql`, execute `bun run check` e os testes de integração afetados. Antes de encerrar a fase, execute toda a suíte do servidor com a API, PostgreSQL e `latexmk`.
- Faça commits atômicos de um único arquivo no padrão Conventional Commits. Revise cada PR quanto a mudanças no esquema e na interface e registre na descrição os resultados das verificações realizadas.

| ID | Funcionalidade | Branch | Etapa anterior | Implementação | Integração |
| --- | --- | --- | --- | --- | --- |
| 08 | Permissões definidas no banco de dados | `feature-backend-rbac` | 07 | Implementada ([PR #8](https://github.com/Caetanoag/LaTeX-Editor/pull/8)) | Integrada (`faab4ee`) |
| 09 | Membros dos espaços de trabalho | `feature-workspace-members` | 08 | Implementada ([PR #9](https://github.com/Caetanoag/LaTeX-Editor/pull/9)) | Integrada (`ed7ece2`) |
| 10 | Convites para espaços de trabalho | `feature-workspace-invitations` | 09 | Implementada ([PR #10](https://github.com/Caetanoag/LaTeX-Editor/pull/10)) | Integrada (`e09e2f1`) |
| 11 | Membros dos projetos | `feature-project-members` | 10 | Implementada ([PR #11](https://github.com/Caetanoag/LaTeX-Editor/pull/11)) | Integrada (`ff06d21`) |
| 12 | Perfis de usuário editáveis | `feature-user-profiles` | 11 | Implementada ([PR #12](https://github.com/Caetanoag/LaTeX-Editor/pull/12)) | Integrada (`5190f1e`) |
| 13 | Etiquetas dos espaços de trabalho | `feature-workspace-tags` | 12 | Implementada ([PR #13](https://github.com/Caetanoag/LaTeX-Editor/pull/13)) | Integrada (`3c66d99`) |
| 14 | Comentários dos projetos | `feature-project-comments` | 13 | Implementada ([PR #14](https://github.com/Caetanoag/LaTeX-Editor/pull/14)) | Integrada (`edd83bc`) |
| 15 | Histórico de arquivos | `feature-file-versions` | 14 | Implementada ([PR #15](https://github.com/Caetanoag/LaTeX-Editor/pull/15)) | Integrada (`d43a471`) |
| 16 | Cópia e exclusão permanente de projetos | `feature-project-fork-and-purge` | 15 | Implementada ([PR #16](https://github.com/Caetanoag/LaTeX-Editor/pull/16)) | Integrada (`6ee76f4`) |

As nove etapas do servidor foram integradas. Os 107 testes da suíte final do servidor passaram com a API, um PostgreSQL descartável inicializado a partir de `db/schema.sql` e compilação real com `latexmk`. A compilação do projeto e a verificação do Biome passaram. As alterações desta fase preservaram o esquema do banco e os arquivos da interface.

## Fase concluída — Interface para as APIs baseadas no esquema do banco

Disponibilizar as APIs das etapas 08–16 no painel, na página da conta e no editor. O ponto de partida é o commit `502643e` de `main`. As primeiras etapas tratam de acesso e compartilhamento, seguidas pelos fluxos de perfil e conteúdo. Um usuário com permissão para editar o espaço de trabalho pode revisar e importar manualmente as etiquetas salvas no navegador.

### Fluxo de desenvolvimento

- Siga `AGENTS.md` e [PRS.md](PRS.md). Implemente na ordem aprovada, com uma branch, uma árvore de trabalho dedicada e um PR por etapa. Comece a partir de `main` atualizada após confirmar a integração da etapa anterior. Quando o proprietário autorizar PRs empilhados, crie cada nova branch a partir da anterior e use a branch anterior como destino no GitHub. Vincule os PRs em uma pilha no GitHub e confira a base, as alterações e o estado da integração de cada etapa. O proprietário do repositório realiza as integrações no GitHub.
- Restrinja a implementação ao cliente no navegador, aos seus testes e à documentação. Use os contratos existentes da API. `src/server/`, `db/` e os artefatos gerados do esquema ficam fora desses PRs.
- Primeiro, escreva os testes pertinentes da interface que falhem. Execute `bun test src/public/test`, rode `bun run build` após alterações no código-fonte e `bun run check` antes de cada commit. Inclua no PR os arquivos gerados em `public/js/`. Siga as regras de autorização, identidade e mensagens em inglês no padrão Conventional Commits descritas em `AGENTS.md`.
- Execute os testes existentes de integração pertinentes com uma API de teste e PostgreSQL descartável. Use `latexmk` para verificar a compilação real. Verifique os fluxos no navegador com contas de teste distintas e projetos descartáveis. Registre separadamente as verificações automatizadas e as feitas no navegador, além dos impedimentos e do estado da integração.

| ID | Funcionalidade | Branch | Etapa anterior | Cobertura do servidor | Implementação | Integração |
| --- | --- | --- | --- | --- | --- | --- |
| 17 | Membros e controle de acesso dos espaços de trabalho | `feature-workspace-members-ui` | 16 | 08, 09 | Implementada | Integrada ([PR #18](https://github.com/Caetanoag/LaTeX-Editor/pull/18)) |
| 18 | Convites para espaços de trabalho | `feature-workspace-invitations-ui` | 17 | 10 | Implementada | Integrada ([PR #19](https://github.com/Caetanoag/LaTeX-Editor/pull/19)) |
| 19 | Membros e compartilhamento direto de projetos | `feature-project-members-ui` | 18 | 11 | Implementada | Integrada ([PR #21](https://github.com/Caetanoag/LaTeX-Editor/pull/21)) |
| 20 | Perfis de usuário editáveis | `feature-user-profiles-ui` | 19 | 12 | Implementada | Integrada ([PR #22](https://github.com/Caetanoag/LaTeX-Editor/pull/22)) |
| 21 | Etiquetas compartilhadas dos espaços de trabalho | `feature-workspace-tags-ui` | 20 | 13 | Implementada | Integrada ([PR #23](https://github.com/Caetanoag/LaTeX-Editor/pull/23)) |
| 22 | Tópicos de comentários dos projetos | `feature-project-comments-ui` | 21 | 14 | Implementada | Integrada ([PR #24](https://github.com/Caetanoag/LaTeX-Editor/pull/24)) |
| 23 | Histórico e restauração de arquivos | `feature-file-versions-ui` | 22 | 15 | Implementada | Integrada ([PR #25](https://github.com/Caetanoag/LaTeX-Editor/pull/25)) |
| 24 | Cópia de projetos | `feature-project-fork-ui` | 23 | 16 | Implementada | Integrada ([PR #26](https://github.com/Caetanoag/LaTeX-Editor/pull/26)) |
| 25 | Exclusão permanente de projetos | `feature-project-permanent-deletion-ui` | 24 | 16 | Implementada | Integrada ([PR #27](https://github.com/Caetanoag/LaTeX-Editor/pull/27)) |

Marque a implementação como concluída depois de atender aos critérios de aceitação, realizar as verificações aplicáveis e finalizar a documentação. Registre a integração após confirmá-la no GitHub.

As nove etapas da interface foram integradas a `main` no [commit `59bd98b`](https://github.com/Caetanoag/LaTeX-Editor/commit/59bd98b610410b4a5dfa83c8672ccd27c4caf9c4). A pilha final passou nos 65 testes da interface e nos 107 testes da suíte completa do servidor, com PostgreSQL descartável e compilação real de PDF. A compilação do código para o navegador e a checagem estrita de TypeScript do ponto de entrada passaram. O Biome passou com avisos preexistentes no servidor. As verificações no navegador estão registradas por etapa em [PRS.md](PRS.md).

## Fase planejada — Distribuição Docker da v1.0.0

Distribuir uma imagem pública da aplicação e um arquivo Compose autônomo. A instalação em uma máquina compatível exige Docker Engine, Compose, acesso ao registro público de imagens e uma porta disponível para a aplicação. Depois de copiar o `compose.yaml`, execute `docker compose up -d`. Fornecer atualizações automáticas opcionais no Linux para as correções compatíveis da série 1.0.

| ID | Funcionalidade | Branch | Etapa anterior | Implementação | Integração |
| --- | --- | --- | --- | --- | --- |
| 26 | Imagem versionada da aplicação e fluxo de publicação | `feature-v1-docker-image` | 25 | Planejada | Pendente |
| 27 | Instalação por Compose autônomo | `feature-v1-standalone-compose` | 26 | Planejada | Pendente |
| 28 | Atualizações automáticas opcionais e validação do lançamento | `feature-v1-docker-auto-updates` | 27 | Planejada | Pendente |

- Use uma árvore de trabalho e um PR por etapa. Comece cada etapa a partir de `main` atualizada após confirmar a integração da anterior. Siga `AGENTS.md` e [PRS.md](PRS.md) para commits, verificações e autorização de integração.
- Publique a imagem da aplicação no GitHub Container Registry. Fixe explicitamente a versão da imagem do PostgreSQL 16 usada pelo serviço de banco de dados. Use `db/schema.sql` como fonte de referência para a inicialização do banco. Mudanças na API e no esquema ficam fora do escopo desta fase.
- Permita instalar a aplicação apenas com o arquivo Compose, sem clonar o código-fonte, construir a imagem localmente ou baixar arquivos de configuração e SQL à parte. Documente os padrões de acesso, a persistência dos dados e o procedimento para adotar o Compose em uma instalação existente.
- Ofereça um temporizador opcional do systemd nos sistemas Linux compatíveis. Use a etiqueta `1.0` da imagem para acompanhar correções estáveis e compatíveis. Disponibilize etiquetas de versões exatas para instalação manual e recuperação. Atualize a etiqueta `1.0` após validar a versão candidata.
- O proprietário publica `v1.0.0` depois que os PRs das etapas forem integrados e a imagem candidata passar nas verificações de instalação, compilação de PDF, persistência, atualização e recuperação. Após a verificação, registre a URL do lançamento e o identificador de conteúdo da imagem publicada.
