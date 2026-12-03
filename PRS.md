# Especificações dos pull requests

Os IDs abaixo identificam as etapas do planejamento. O [ROADMAP.md](ROADMAP.md) define a ordem aprovada e o andamento. Cada PR usa uma árvore de trabalho própria e tem a `main` como destino final. Em uma pilha autorizada, cada sucessor pendente aponta inicialmente para a branch do seu antecessor. Os PRs 01–07 tratam da paridade da interface. Os PRs 08–16 cobrem as funcionalidades do servidor, os testes de integração e a documentação. Os PRs 17–25 expõem essas funcionalidades no navegador. Todos os PRs preservam o esquema do banco. Abra cada PR com seus critérios de aceitação, os resultados das verificações executadas e as limitações conhecidas. Registre qualquer verificação obrigatória que não pôde ser executada e mantenha o PR como rascunho enquanto houver bloqueio. Na fase do servidor, os responsáveis autorizados podem integrar os PRs no GitHub após as verificações e aprovações exigidas.

## PR 01 — Etiquetas de projeto

- **Branch** `feature-project-tags-ui` → `main`
- **Título** `feat: manage project tags in the dashboard`
- **Antecessor** Nenhum

Exiba no painel as etiquetas de projeto fornecidas pela API. Use as etiquetas presentes nas respostas de listagem para preencher as linhas e consulte ou substitua as etiquetas do projeto selecionado com `GET` e `PUT /projects/:id/tags`.

- [ ] Projetos ativos exibem suas etiquetas. Para projetos arquivados, as etiquetas vêm da listagem de projetos arquivados.
- [ ] Proprietários e editores podem adicionar, remover e limpar etiquetas. Papéis com acesso de leitura podem consultá-las. Após salvar e após recarregar a página, exiba os títulos e a ordem devolvidos pelo servidor.
- [ ] Aceite até 20 etiquetas de 1 a 50 caracteres após remover espaços nas extremidades. Rejeite duplicatas independentemente de maiúsculas e minúsculas, preserve a entrada em caso de falha e informe erros de validação ou permissão.
- [ ] As etiquetas de espaço de trabalho que já estavam no navegador continuam funcionando de forma independente.

Verifique criação, substituição, limpeza, acesso de leitura e recarregamento. A administração global de etiquetas e mudanças nas etiquetas de espaço de trabalho ficam fora do escopo.

### Resultados da verificação

O [PR #1](https://github.com/Caetanoag/LaTeX-Editor/pull/1) foi integrado à `main` no GitHub. A compilação do código para o navegador e as verificações do Biome e do CodeQL passaram. Passaram os 22 testes existentes da interface e 15 testes de integração de etiquetas e arquivamento pela API. A verificação no Chromium cobriu alterações por proprietários e editores, os títulos retornados pelo servidor após recarregar, mensagens de duplicidade, acesso de leitura, visibilidade no arquivo e limpeza de etiquetas.

## PR 02 — Permissões de projeto

- **Branch** `feature-project-permissions-ui` → `main`
- **Título** `fix: align project actions with API permissions`
- **Antecessor** 01

Use `effectiveRole` de `GET /projects/:id` para determinar se a conta pode editar o projeto ativo. Para arquivar e restaurar, compare o `owner_id` da listagem com a identidade de `GET /auth/me`, tratando os IDs como strings. Para projetos arquivados, use a listagem de arquivados, pois a consulta individual retorna 404.

- [ ] Proprietários e editores podem editar os metadados do projeto. Somente proprietários podem arquivar ou restaurar. Usuários com acesso de leitura podem abrir projetos ativos.
- [ ] Uma seleção mista arquiva somente os projetos elegíveis e informa o alcance da operação antes da confirmação.
- [ ] Após um arquivamento parcialmente bem-sucedido, atualize a lista e informe quais operações falharam. Exiba a rejeição do servidor se o acesso mudar entre a seleção e o envio.

Verifique os cenários de proprietário, editor, leitor e seleção mista. As regras de permissão e o gerenciamento de membros ficam fora do escopo.

### Resultados da verificação

O [PR #2](https://github.com/Caetanoag/LaTeX-Editor/pull/2) foi integrado à `main` no GitHub. Passaram a compilação do código para o navegador, a verificação do Biome, os 22 testes existentes da interface e 20 testes de integração de projetos, arquivamento e etiquetas pela API. O Chromium cobriu controles de proprietário e editor, navegação em modo de leitura, seleção mista, falha parcial após mudança de proprietário e restauração restrita aos proprietários.

## PR 03 — Todos os projetos acessíveis

- **Branch** `feature-all-accessible-projects` → `main`
- **Título** `feat: list all projects accessible to the account`
- **Antecessor** 02

Adicione uma visualização ao painel baseada em `GET /projects` sem `workspaceId`. Preserve o filtro por espaço de trabalho e use `archived=true` na listagem geral dos projetos arquivados.

- [ ] Uma conta autenticada consegue encontrar os projetos acessíveis em vários espaços de trabalho, incluindo projetos públicos e projetos dos quais é membro direto, mesmo que a lista de espaços de trabalho esteja vazia.
- [ ] O projeto continua acessível quando a conta não pode consultar os detalhes do workspace. A interface exibe os estados de carregamento, lista vazia e erro.
- [ ] Trocar de espaço de trabalho ou alternar a visualização de arquivados durante uma requisição mantém a seleção mais recente na tela. A criação de projetos continua exigindo um espaço de trabalho ativo na visualização filtrada.
- [ ] A visualização geral e a filtrada por espaço de trabalho aplicam as mesmas permissões definidas no PR 02.

Verifique a visualização geral com projetos de vários espaços de trabalho e com uma conta sem workspace. A navegação anônima e mudanças nas associações de membros ficam fora do escopo.

### Resultados da verificação

O [PR #3](https://github.com/Caetanoag/LaTeX-Editor/pull/3) foi integrado à `main` no GitHub. Passaram a compilação do código para o navegador, a verificação do Biome, os 22 testes existentes da interface e 20 testes de integração de projetos, arquivamento e etiquetas pela API. O Chromium cobriu uma conta sem espaço de trabalho, projetos públicos e compartilhados diretamente, filtragem por espaço de trabalho, estados de carregamento, lista vazia e erro, respostas atrasadas e permissões em projetos arquivados.

## PR 04 — Operações de arquivo no editor

- **Branch** `feature-editor-file-operations` → `main`
- **Título** `fix: align editor file operations with API constraints`
- **Antecessor** 03

Mantenha os fluxos de listagem, abertura, criação, salvamento, definição do arquivo principal e exclusão. Aplique as restrições de caminho e conteúdo da API de arquivos e trate alterações ainda não salvas ao processar as respostas.

- [ ] A criação valida o caminho absoluto, os caracteres e extensões permitidos (`.tex`, `.bib`, `.sty`, `.cls`, `.txt`) e o limite de 255 caracteres do caminho. O salvamento respeita o limite de 500.000 caracteres da API para o conteúdo.
- [ ] Caminhos duplicados e rejeições da API mantêm o formulário ou o conteúdo do editor disponível para correção. Contas com acesso de leitura podem abrir arquivos, e os controles de escrita seguem o papel efetivo.
- [ ] Trocar de arquivo ou sair do editor avisa quando a operação descartaria alterações. Uma resposta atrasada de abertura ou salvamento preserva a seleção mais recente e o estado das edições posteriores.
- [ ] A árvore de arquivos reflete o estado do servidor após definir ou excluir o arquivo principal. Se a API rejeitar a exclusão do único arquivo principal, mantenha-o selecionado e informe o conflito. Se a exclusão deixar o projeto sem arquivo principal, indique a situação e permita que um usuário autorizado escolha outro arquivo.

Verifique caminhos aninhados, caminhos inválidos, nomes duplicados, ações conflitantes no arquivo principal e interações simultâneas no editor. Renomear, mover, enviar arquivos binários e consultar o histórico de versões ficam fora do escopo.

### Resultados da verificação

O [PR #4](https://github.com/Caetanoag/LaTeX-Editor/pull/4) foi integrado à `main` no GitHub. Passaram a compilação do código para o navegador, a verificação do Biome, os 40 testes unitários existentes e 10 testes de integração de arquivos e projetos pela API. O Chromium cobriu limites de caminho e conteúdo, mensagens de conflito, preservação de edições ainda não salvas, respostas atrasadas, substituição do arquivo principal e controles em modo de leitura.

## PR 05 — Compilação e PDF

- **Branch** `feature-compilation-pdf-ui` → `main`
- **Título** `feat: show compilation status and PDF details`
- **Antecessor** 04

Use `POST /files/:id/compile` e mostre o arquivo principal que o servidor vai compilar. O servidor compila os arquivos salvos e usa o arquivo principal do projeto como ponto de entrada.

- [ ] Com um arquivo principal válido, a compilação funciona a partir de um arquivo secundário e de uma sessão com acesso de leitura ao projeto. Quando o usuário autorizado precisa salvar, o salvamento termina antes do início da compilação. Uma falha ao salvar interrompe a requisição.
- [ ] A ausência de arquivo principal gera uma mensagem com orientação. Durante a compilação, a interface impede requisições duplicadas.
- [ ] Uma resposta bem-sucedida com o PDF atualiza a prévia. Quando disponíveis, use `Content-Disposition` para o nome do PDF e `X-Compile-Duration-Ms` para o tempo decorrido.
- [ ] Exiba o registro de compilação para `422 compile_error` e informe o tempo limite excedido para `504 compile_timeout`. Limpe registros anteriores quando chegarem novos resultados. Após uma falha, os controles permitem outra tentativa.

Verifique a geração de um PDF real com vários arquivos e um erro do compilador com `latexmk`. Uma resposta `504` controlada pode cobrir o tratamento do tempo limite nos testes da interface. As configurações do compilador e as mudanças na execução pelo servidor ficam fora do escopo.

### Resultados da verificação

O [PR #5](https://github.com/Caetanoag/LaTeX-Editor/pull/5) foi integrado à `main` no GitHub. Passaram a compilação do código para o navegador, a verificação do Biome, os 40 testes unitários existentes e sete testes de integração de compilação e arquivos pela API. O Chromium cobriu um PDF real com vários arquivos e o capítulo salvo, nome e duração, uma falha ao salvar, um erro real do compilador, uma resposta controlada de tempo limite excedido e a compilação em modo de leitura.

## PR 06 — Estados de conta e sessão

- **Branch** `feature-account-session-states` → `main`
- **Título** `fix: distinguish invalid sessions from account request failures`
- **Antecessor** 05

Alinhe a página de conta, o painel e o editor às respostas de erro existentes e ao fluxo de redirecionamento para a tela de login nas páginas protegidas.

- [ ] Uma sessão expirada ou revogada limpa a autenticação local e direciona à tela de login. Uma página protegida mantém um caminho local seguro para o retorno.
- [ ] Uma senha incorreta durante a exclusão da conta exibe a mensagem de `invalid_credentials` e preserva a sessão atual mesmo com a resposta HTTP 401.
- [ ] Falhas de permissão, validação e requisições que falham temporariamente são exibidas no contexto da operação e preservam uma sessão válida. A consulta dos dados da conta pode ser repetida após uma falha temporária.
- [ ] Listar sessões, revogar a sessão atual ou outra sessão, sair da sessão atual, encerrar todas as sessões e excluir a conta preservam o comportamento de sucesso existente.

Verifique duas sessões, uma sessão revogada, senha incorreta ao excluir a conta e falhas temporárias da API. Mudanças no armazenamento de tokens, nas configurações da conta e nas rotas de autenticação ficam fora do escopo.

### Resultados da verificação

O [PR #6](https://github.com/Caetanoag/LaTeX-Editor/pull/6) foi integrado à `main` no GitHub. Passaram a compilação do código para o navegador, a verificação do Biome, os 40 testes unitários existentes e 15 testes de integração de autenticação e conta. O Chromium cobriu uma nova tentativa após falha temporária, a resposta de senha incorreta, sessões expiradas e revogadas, o retorno seguro ao editor e o sucesso das ações de conta e sessão.

## PR 07 — Perfil do proprietário do projeto

- **Branch** `feature-project-owner-profile` → `main`
- **Título** `feat: show project owner profiles in the dashboard`
- **Antecessor** 06

Permita abrir o perfil a partir do nome do proprietário no painel de projetos e exiba a resposta existente de `GET /users/:id`.

- [ ] Um usuário autenticado pode abrir o perfil do proprietário em modo de leitura a partir de uma linha de projeto e ver o nome de usuário, a data de criação da conta e a última entrada quando disponível.
- [ ] Informe quando a última entrada ou o perfil estiver indisponível. Uma falha ao carregar o perfil mantém a lista de projetos e a navegação pelo editor utilizáveis.
- [ ] O controle funciona pelo teclado e exibe somente os campos públicos do perfil retornados pela rota.

Verifique o perfil de outra conta, a ausência de uma última entrada e um usuário indisponível. A edição do perfil e a busca em um diretório de usuários ficam fora do escopo.

### Resultados da verificação

O [PR #7](https://github.com/Caetanoag/LaTeX-Editor/pull/7) foi integrado à `main` no GitHub. Passaram a compilação do código para o navegador, as verificações do Biome e do CodeQL, os 40 testes unitários existentes e 14 testes de integração de usuários, projetos e arquivamento pela API. O Chromium cobriu o perfil de outra conta, acesso pelo teclado e restauração do foco, ausência de última entrada e navegação para o editor após uma resposta 404 atrasada.

## PR 08 — Permissões definidas no banco de dados

- **Branch** `feature-backend-rbac` → `main`
- **Título** `feat: enforce database role permissions in the API`
- **Antecessor** 07

- [x] Autorize as operações existentes em espaços de trabalho e projetos com `roles`, `permissions` e `role_permissions`. Preserve os formatos de resposta da API.
- [x] Confira o escopo do papel e o vencimento da associação ao projeto na listagem, na consulta individual, nas etiquetas, nos arquivos e na compilação.
- [x] Preserve a leitura e a compilação por usuários autenticados em projetos públicos e por membros do espaço de trabalho em projetos visíveis ao workspace.
- [x] Permita que editores salvem arquivos. No papel de editor padrão, negue a edição de metadados do projeto, a substituição de etiquetas e a exclusão de arquivos.
- [x] Oculte projetos ativos e arquivados de espaços de trabalho excluídos logicamente.

### Resultados da verificação

Os seis testes de integração de controle de acesso por papéis falharam na API original e passaram com a implementação. A suíte completa do servidor passou nos 76 testes com a API, PostgreSQL descartável inicializado com `db/schema.sql` e compilação real de PDF via `latexmk`. A verificação do Biome e a compilação do código para o navegador passaram. O diff do PR contém apenas mudanças no servidor, nos testes e na documentação.

## PR 09 — Membros do espaço de trabalho

- **Branch** `feature-workspace-members` → `main`
- **Título** `feat: manage workspace members`
- **Antecessor** 08

- [x] Adicione `GET /workspaces/:id/members` e `PATCH` e `DELETE /workspaces/:id/members/:userId`.
- [x] Aplique `workspace.member.update_role` e `workspace.member.remove`. Rejeite papéis de outros escopos e proteja o proprietário de alterações genéricas de papel e de remoção.
- [x] Transfira a propriedade a um membro ativo em uma transação, passe o proprietário anterior para `admin` e mantenha `workspaces.owner_id` como o ID do criador.

### Resultados da verificação

Os quatro testes de integração iniciais demonstraram que as rotas de membros estavam ausentes na API anterior. A suíte completa do servidor passou nos 81 testes com a API, PostgreSQL descartável inicializado com `db/schema.sql` e compilação real com `latexmk`. Os cinco testes de membros incluem transferências simultâneas e exclusão de espaço de trabalho concorrente com uma transferência. A verificação do Biome e a compilação do código para o navegador passaram.

## PR 10 — Convites para espaços de trabalho

- **Branch** `feature-workspace-invitations` → `main`
- **Título** `feat: invite users to workspaces`
- **Antecessor** 09

- [x] Gerencie convites por `/workspaces/:id/invitations`. A renovação substitui o convite pendente para o mesmo espaço de trabalho e endereço de e-mail. A revogação remove somente convites pendentes.
- [x] Armazene o hash de um token aleatório e revele o link `/invite/:token` somente na criação. A consulta pelo link é uma operação de leitura.
- [x] Permita que usuários autenticados listem convites pendentes para o próprio e-mail e aceitem um convite pelo ID ou por `POST /invite/:token/accept`.
- [x] Valide o endereço de e-mail, o escopo do papel e a expiração. Registre a associação ao espaço de trabalho e a aceitação na mesma transação. Teste a aceitação concorrente e a divergência do endereço de e-mail.

### Resultados da verificação

Os cinco testes de integração de convites falharam na API anterior e passaram após a implementação. A suíte completa do servidor passou nos 86 testes com a API e PostgreSQL descartável inicializado apenas com `db/schema.sql`, com compilação real via `latexmk`. A verificação do Biome e a compilação do código para o navegador passaram.

## PR 11 — Membros do projeto

- **Branch** `feature-project-members` → `main`
- **Título** `feat: manage project members`
- **Antecessor** 10

- [x] Adicione listagem e concessões em `/projects/:id/members` e alterações e remoções em `/projects/:id/members/:userId`.
- [x] Permita que o proprietário do projeto conceda os papéis `editor`, `commenter` ou `reader` a contas existentes, com expiração opcional. Proteja a associação do proprietário.
- [x] Conceda acesso a projetos privados enquanto a associação estiver ativa, independentemente de o usuário ser membro do espaço de trabalho do projeto. Verifique isolamento e expiração.

### Resultados da verificação

Os quatro testes de integração de membros de projeto falharam na API anterior e passaram após a implementação. A suíte completa do servidor passou nos 90 testes com a API e PostgreSQL descartável inicializado apenas com `db/schema.sql`, com compilação real via `latexmk`. A verificação do Biome e a compilação do código para o navegador passaram.

## PR 12 — Perfis de usuário editáveis

- **Branch** `feature-user-profiles` → `main`
- **Título** `feat: allow users to edit their profiles`
- **Antecessor** 11

- [x] Adicione `display_name` e `bio` às respostas autenticadas de `GET /users/:id`. Use o nome de usuário como nome de exibição para contas sem perfil.
- [x] Adicione `PATCH /users/me/profile` para a conta autenticada e crie o perfil no primeiro salvamento.

### Resultados da verificação

Os três novos testes de integração de perfis falharam na API anterior. Todos os 32 testes que cobrem usuários, autenticação, contas, convites para espaços de trabalho e membros de projeto passaram com a API e PostgreSQL descartável inicializado apenas com `db/schema.sql`. A verificação do Biome e a compilação do código para o navegador passaram.

## PR 13 — Etiquetas de espaço de trabalho

- **Branch** `feature-workspace-tags` → `main`
- **Título** `feat: manage workspace tags in the API`
- **Antecessor** 12

- [x] Adicione `GET` e `PUT /workspaces/:id/tags` com o formato das etiquetas de projeto.
- [x] Substitua os vínculos de etiquetas do espaço de trabalho em uma transação, permitindo limpá-los com uma lista vazia. Preserve os registros e vínculos de etiquetas usados por outros espaços de trabalho e projetos.

### Resultados da verificação

Os três testes de etiquetas de espaço de trabalho falharam na API anterior. Os 32 testes de integração afetados passaram com a API e PostgreSQL descartável inicializado apenas com `db/schema.sql`. A cobertura inclui permissões, preservação de etiquetas compartilhadas, substituições concorrentes e a requisição de verificação prévia do PUT. A verificação do Biome e a compilação do código para o navegador passaram.

## PR 14 — Comentários de projeto

- **Branch** `feature-project-comments` → `main`
- **Título** `feat: add project comment threads`
- **Antecessor** 13

- [x] Adicione listagem e criação em `/projects/:id/comments`, alterações e exclusão por `:commentId` e `PATCH /projects/:id/comments/:commentId/resolution`.
- [x] Aceite âncoras de projeto, arquivo e linha. As respostas herdam a âncora da conversa. Rejeite âncoras ou comentários pai de outro projeto ou de contextos incompatíveis.
- [x] Permita que autores com acesso ativo editem os próprios comentários. Permita que o autor ou o proprietário do projeto exclua o comentário. Exija `project.comment.resolve` para resolver e reabrir conversas e preserve no histórico as conversas resolvidas.

### Resultados da verificação

Os quatro novos testes de comentários falharam na API anterior e passaram após a implementação. Os 36 testes de integração afetados passaram com a API e PostgreSQL descartável inicializado com `db/schema.sql`. A cobertura inclui herança de âncoras, isolamento entre projetos, permissões do autor, resolução e preservação das conversas resolvidas. A verificação do Biome e a compilação do código para o navegador passaram.

## PR 15 — Histórico de arquivos

- **Branch** `feature-file-versions` → `main`
- **Título** `feat: track and restore file versions`
- **Antecessor** 14

- [x] Adicione `GET` e `POST /files/:id/versions`, a consulta por `:versionId` e `POST /files/:id/versions/:versionId/restore`.
- [x] Salve o conteúdo do arquivo e a versão elegível na mesma transação. Evite duplicatas de conteúdo idêntico em versões consecutivas e imponha um intervalo mínimo de dez minutos entre os pedidos de criação de versão do cliente.
- [x] Derive `version_hash` da versão anterior e do conteúdo. Serialize as escritas e restaurações por arquivo. Restaurar conteúdo diferente cria uma versão imediatamente.

### Resultados da verificação

Os quatro novos testes de versões falharam na API anterior. Os 104 testes do servidor passaram com PostgreSQL inicializado apenas com o esquema e compilação real com `latexmk`. A compilação e a verificação do Biome passaram. Os testes cobrem o intervalo mínimo, a eliminação de duplicatas, a cadeia de hashes, salvamentos simultâneos, restauração, permissões e reversão da transação.

## PR 16 — Cópias de projetos e exclusão permanente

- **Branch** `feature-project-fork-and-purge` → `main`
- **Título** `feat: fork and permanently delete projects`
- **Antecessor** 15

- [x] Adicione `POST /projects/:id/fork`. Exija `project.fork` na origem e `workspace.project.create` no destino.
- [x] Crie uma cópia privada que pertença ao solicitante e copie os arquivos atuais, o arquivo principal e os vínculos das etiquetas em uma única transação. Registre `forked_from_id`. As associações de membros, os comentários e o histórico do projeto de origem permanecem nele.
- [x] Adicione `DELETE /projects/:id/permanent`. Exija que o solicitante seja o proprietário, tenha `project.delete` e confirme explicitamente no corpo da requisição que deseja excluir o projeto já arquivado. Verifique as exclusões em cascata do esquema e a preservação de cópias existentes apenas com projetos de teste descartáveis. O `DELETE` existente arquiva projetos.

### Resultados da verificação

Os três novos testes de cópia e exclusão permanente falharam na API anterior. Todos os 107 testes do servidor passaram com a API, PostgreSQL descartável inicializado apenas com `db/schema.sql` e compilação real via `latexmk`. A cobertura inclui as duas permissões de cópia, cópias privadas, reversão da transação, requisitos de arquivamento e confirmação, exclusões em cascata e preservação das cópias. A compilação e a verificação do Biome passaram.

## Fase do interface — Critérios de aceitação comuns

Os PRs 17–25 usam as APIs existentes e seguem o fluxo da fase do interface no [ROADMAP.md](ROADMAP.md). O navegador usa `role` do espaço de trabalho e `effectiveRole` dos detalhes do projeto para orientar os controles dos papéis padrão. A API decide o acesso em cada operação. Ela expõe os nomes dos papéis, portanto o navegador não consegue deduzir o conjunto efetivo de permissões de papéis personalizados. Trate acessos negados ou desatualizados, preserve os rascunhos editáveis e sinalize sucesso somente quando a operação for concluída. Mantenha IDs do tipo bigint como strings e renderize com segurança o texto recebido da API.

Cada PR inclui testes de interface que falham antes da implementação, as verificações de integração existentes correspondentes, testes de navegação por teclado no navegador e uma atualização do README sobre o fluxo para o usuário. Teste operações bem-sucedidas e negadas com contas distintas. Registre os comandos, os resultados, os cenários testados no navegador e eventuais limitações em **Resultados da verificação**.

## PR 17 — Membros de espaço de trabalho e controles de acesso

- **Branch** `feature-workspace-members-ui` → `main`
- **Título** `feat: manage workspace members and align access controls`
- **Predecessor** 16
- **Cobertura do servidor** 08, 09

Adicione o gerenciamento de membros ao espaço de trabalho ativo. Alinhe as ações do painel e do editor à matriz de permissões padrão, reservando as ações do proprietário a quem tem esse papel mesmo quando outros usuários podem salvar arquivos.

- [ ] Liste os membros ativos com nome de usuário, papel e data de entrada usando `GET /workspaces/:id/members`. Proprietários podem alterar papéis com `PATCH /workspaces/:id/members/:userId`. Proprietários e administradores podem remover membros elegíveis com `DELETE` no mesmo recurso. Proteja o proprietário atual contra rebaixamento direto e remoção.
- [ ] Ofereça ao proprietário atual uma ação com confirmação para transferir a propriedade a outro membro ativo usando `{ "role": "owner" }`. Atualize a lista de membros e os controles do espaço de trabalho ativo para que o antigo proprietário veja imediatamente as ações de administrador. Determine a propriedade atual pelo papel do membro, pois `owner_id` identifica o criador.
- [ ] Aplique os papéis padrão aos controles de edição e exclusão de espaço de trabalho e de criação de projetos. No editor, permita que editores de projeto criem e salvem arquivos e definam o arquivo principal. Reserve aos proprietários a exclusão de arquivos, as alterações de metadados e etiquetas do projeto, o arquivamento e a restauração. Preserve a leitura e a compilação concedidas pela visibilidade do projeto.
- [ ] Verifique os estados de proprietário, administrador, editor, somente leitura e perda de acesso, incluindo uma ação negada após mudança de papel ou acesso.

**Fora do escopo** — Administração de papéis personalizados e rotas para consulta de permissões.

### Resultados da verificação

Todos os 34 testes de interface passaram. A compilação do código do navegador e a verificação do Biome passaram com avisos preexistentes no backend. Os 22 testes de integração da API aplicáveis passaram com PostgreSQL descartável e `latexmk` funcional, incluindo a compilação real de PDF. No Chromium, foram verificados o foco e o fechamento por teclado, a reabertura rápida, a transferência de propriedade e seu cancelamento, a remoção de membros, o acesso desatualizado e as ações do editor para os papéis de proprietário e editor e para acessos por visibilidade de espaço de trabalho ou pública. A verificação do editor no navegador usou uma resposta de PDF simulada.

## PR 18 — Convites de espaço de trabalho

- **Branch** `feature-workspace-invitations-ui` → `main`
- **Título** `feat: manage and accept workspace invitations in the browser`
- **Predecessor** 17
- **Cobertura do servidor** 10

Use as interfaces do espaço de trabalho e da conta para completar os fluxos de quem envia e de quem recebe, incluindo um link que funciona no navegador com as rotas JSON existentes.

- [ ] Liste convites pendentes, aceitos e expirados. Permita que usuários autorizados criem ou renovem convites por e-mail com um papel compatível diferente de proprietário e revoguem convites pendentes usando `GET/POST /workspaces/:id/invitations` e `DELETE /workspaces/:id/invitations/:invitationId`.
- [ ] Ofereça um link copiável na criação usando o campo `inviteUrl`, retornado uma única vez. Aponte para uma página estática e pública de convite, com o token no fragmento da URL. Use `GET /invite/:token` para a prévia de somente leitura e `POST /invite/:token/accept` para a aceitação explícita. Preserve o destino durante o login na mesma origem e mantenha o token fora dos parâmetros de consulta da página, do armazenamento do navegador e dos logs do cliente.
- [ ] Liste os convites da conta autenticada com `GET /users/me/invitations` e aceite-os com `POST /users/me/invitations/:invitationId/accept`. Atualize a lista de convites e disponibilize o espaço de trabalho no painel após a aceitação por qualquer um dos fluxos.
- [ ] Verifique a aceitação com o e-mail correspondente, a tentativa com outro e-mail, os links renovados ou revogados, os convites expirados ou já usados e a aceitação por um membro que mantém seu papel atual.

**Fora do escopo** — Envio de e-mails e alterações na API de convites.

### Resultados da verificação

Todos os 45 testes de interface e os 19 testes de integração da API aplicáveis passaram. A compilação do interface, o Biome e a checagem estrita do ponto de entrada do TypeScript passaram. Os testes no Chromium com a API em execução cobriram criação, renovação, revogação, cancelamento, estado aceito, prévia pública, recusa para a conta incorreta e recuperação por login, aceitação pelo link e pelo ID, convites desatualizados e seleção do espaço de trabalho recém-adicionado.

## PR 19 — Membros de projeto e compartilhamento direto

- **Branch** `feature-project-members-ui` → `main`
- **Título** `feat: manage direct project access in the dashboard`
- **Predecessor** 18
- **Cobertura do servidor** 11

Permita que proprietários compartilhem projetos privados diretamente com contas existentes, inclusive as que estão fora do espaço de trabalho do projeto.

- [ ] Disponibilize a lista de membros e o formulário de concessão de acesso por `GET/POST /projects/:id/members`. Use o ID da conta e os papéis compatíveis `editor`, `commenter` e `reader`. Mostre mensagens claras para contas indisponíveis e permissões de acesso duplicadas.
- [ ] Atualize ou revogue acessos elegíveis com `PATCH/DELETE /projects/:id/members/:userId`. Mostre acessos expirados, permita renová-los e proteja o proprietário. Valide a data de expiração futura opcional e serialize-a em ISO 8601. Na atualização, omitir a expiração mantém o valor atual e enviar `null` remove o prazo.
- [ ] Verifique se uma conta de fora do espaço de trabalho vê o projeto privado em **All projects** enquanto o acesso está ativo e se o perde ao expirar ou ser revogado. Verifique mudanças de papel no editor e a recusa de solicitações de gerenciamento de membros.

**Fora do escopo** — Diretório de usuários, busca por e-mail ou nome de usuário e papéis adicionais de compartilhamento.

### Resultados da verificação

Todos os 50 testes de interface e os 15 testes de integração da API aplicáveis passaram. A compilação do interface, o Biome e a checagem estrita do ponto de entrada do TypeScript passaram. Os testes no Chromium com a API em execução cobriram IDs de conta, a proteção do proprietário, o compartilhamento privado com contas externas ao espaço de trabalho, a atualização só do papel, a remoção e a renovação de prazos, o acesso por quem recebeu o compartilhamento e a revogação.

## PR 20 — Perfis de usuário editáveis

- **Branch** `feature-user-profiles-ui` → `main`
- **Título** `feat: edit and display user profiles`
- **Predecessor** 19
- **Cobertura do servidor** 12

Exiba os campos do perfil na página da conta e no diálogo de perfil do proprietário que já existe no painel.

- [ ] Carregue o nome de exibição e a biografia com `GET /users/:id`. Continue usando `/auth/me` para os dados privados da conta. Exiba o nome de usuário como alternativa e trate biografias vazias.
- [ ] Salve alterações com `PATCH /users/me/profile`, incluindo o primeiro salvamento de uma conta ainda sem perfil. Remova os espaços nas extremidades do nome de exibição e valide o limite de 1 a 100 caracteres. Permita atualizar cada campo separadamente e use `bio: null` para limpar a biografia. Preserve as edições quando a solicitação falhar.
- [ ] Verifique o primeiro salvamento, a atualização parcial, a remoção da biografia e a visualização do perfil público por outra conta, que deve ter acesso apenas aos dados públicos.

**Fora do escopo** — Avatares e edição do perfil de outra conta.

### Resultados da verificação

Todos os 55 testes de interface e os 14 testes de integração da API aplicáveis passaram. A compilação do interface, o Biome e a checagem estrita do ponto de entrada do TypeScript passaram. Os testes no Chromium com contas distintas verificaram o uso do nome de usuário como alternativa, o primeiro salvamento, atualizações parciais, a remoção da biografia, a renderização segura e a privacidade dos campos públicos, além da preservação de rascunhos após falha ou demora no salvamento.

## PR 21 — Etiquetas compartilhadas de espaço de trabalho

- **Branch** `feature-workspace-tags-ui` → `main`
- **Título** `feat: manage shared workspace tags in the dashboard`
- **Predecessor** 20
- **Cobertura do servidor** 13

Use a API como fonte de verdade para as etiquetas compartilhadas. Dê aos editores autorizados um meio explícito de revisar e publicar etiquetas selecionadas entre os dados do espaço de trabalho salvos no navegador atual.

- [ ] Carregue as etiquetas compartilhadas com `GET /workspaces/:id/tags` e mostre os valores retornados pelo servidor. Substitua o conjunto com `PUT /workspaces/:id/tags` e `{ "tags": [{ "title": "Example" }] }`. Use um array vazio para limpar o conjunto. Aceite até 20 títulos de 1 a 50 caracteres após remover espaços nas extremidades e verifique duplicatas sem distinguir maiúsculas de minúsculas.
- [ ] Importe as etiquetas locais somente após a revisão do usuário e a confirmação do conjunto compartilhado resultante. Inclua por padrão as etiquetas compartilhadas já existentes na proposta. Preserve os dados locais após importação, cancelamento ou erro da API. Respeite a permissão de edição do espaço de trabalho e diferencie os dados locais das etiquetas publicadas.
- [ ] Verifique a leitura das etiquetas após recarregar e em outro navegador ou conta. Verifique valores inválidos, edições negadas, falhas de leitura e gravação e a troca de espaço de trabalho durante uma solicitação. Se a criação de espaço de trabalho permitir salvar etiquetas, uma falha nessa etapa deve permitir nova tentativa sem criar um espaço de trabalho duplicado.

**Fora do escopo** — Publicação automática de etiquetas locais e administração global de tags.

### Resultados da verificação

Todos os 39 testes de interface e os 14 testes de integração da API aplicáveis passaram. A compilação do interface, o Biome e a checagem estrita do ponto de entrada do TypeScript passaram. Os testes no Chromium verificaram as etiquetas servidas pela API, a troca de espaço de trabalho durante uma resposta demorada, a seleção e publicação explícita de etiquetas locais, a nova tentativa após falha ao salvar, a preservação dos dados locais, a leitura por outra conta, a remoção de etiquetas e o acesso de somente leitura. A edição de metadados e de etiquetas do espaço de trabalho usa diálogos distintos.

## PR 22 — Conversas em comentários de projeto

- **Branch** `feature-project-comments-ui` → `main`
- **Título** `feat: discuss projects and files in the editor`
- **Predecessor** 21
- **Cobertura do servidor** 14

Adicione um painel de discussão ao editor para conversas vinculadas a projetos, arquivos e linhas, com histórico visível das conversas resolvidas.

- [ ] Liste e crie conversas com `GET/POST /projects/:id/comments`. Exiba cada âncora e permita vincular a conversa ao projeto, ao arquivo aberto ou a um número de linha positivo nesse arquivo. Envie `parentId` nas respostas para que a API herde a âncora.
- [ ] Permita que autores elegíveis editem seus comentários e que o autor ou o proprietário do projeto os exclua com `PATCH/DELETE /projects/:id/comments/:commentId`. Solicite confirmação em exclusões que também removem respostas.
- [ ] Resolva ou reabra a conversa no comentário raiz com `PATCH /projects/:id/comments/:commentId/resolution`, quando o proprietário, editor ou comentarista tiver permissão pela matriz padrão. Mantenha as conversas resolvidas disponíveis para leitura.
- [ ] Verifique âncoras de projeto, arquivo e linha, respostas, histórico de conversas resolvidas, acesso de somente leitura e restrições de papel ou autoria. Trate âncoras de linha como posições registradas, inclusive quando alterações posteriores tornam a âncora indisponível.

**Fora do escopo** — Atualizações em tempo real, edição colaborativa e remapeamento automático de âncoras de linha.

### Resultados da verificação

Todos os 54 testes de interface e os 13 testes de integração da API aplicáveis passaram. A compilação do interface, o Biome e a checagem estrita do ponto de entrada do TypeScript passaram. Os testes no Chromium verificaram âncoras de projeto, arquivo e linha, renderização sem executar o conteúdo, herança de âncoras nas respostas, resolução e reabertura, visualização de somente leitura, edição pelo autor após rebaixamento de papel, posições desatualizadas, preservação de rascunho após uma gravação negada, cancelamento de exclusão e exclusões em cascata.

## PR 23 — Histórico e restauração de arquivos

- **Branch** `feature-file-versions-ui` → `main`
- **Título** `feat: inspect and restore file versions in the editor`
- **Predecessor** 22
- **Cobertura do servidor** 15

Adicione o histórico do arquivo aberto e a ação explícita **Save version**. Preserve o comportamento de **Save** e do salvamento durante a compilação.

- [ ] Use `GET /files/:id/versions` para listar revisões e `GET /files/:id/versions/:versionId` para pré-visualizar o conteúdo de uma revisão, preservando o rascunho atual.
- [ ] Use `POST /files/:id/versions` para o salvamento explícito de uma versão, com o conteúdo atual e uma mensagem opcional. Trate `201` com uma revisão e `200` com `version: null` como salvamentos bem-sucedidos. Explique que conteúdo duplicado ou o intervalo de dez minutos pode impedir a criação de outra revisão.
- [ ] Restaure com `POST /files/:id/versions/:versionId/restore`. Confirme o efeito sobre as edições não salvas antes de enviar a solicitação. Aplique o arquivo retornado e atualize o editor e o histórico somente após o sucesso, inclusive quando a restauração resultar em conteúdo idêntico.
- [ ] Verifique a navegação de somente leitura, as restrições de gravação, o salvamento sem revisão, a preservação do rascunho após falha na restauração e a troca de arquivo durante uma solicitação, mantendo a resposta tardia associada ao arquivo correto.

**Fora do escopo** — Criação automática de versões, sincronização em segundo plano e visualização de diferenças entre versões.

### Resultados da verificação

Todos os 57 testes de interface e os 11 testes de integração da API aplicáveis passaram. A compilação, o Biome e a checagem estrita do ponto de entrada do TypeScript passaram. Os testes no Chromium cobriram a criação explícita de versões, os salvamentos sem nova revisão durante o intervalo, a prévia sem alteração do conteúdo atual, o cancelamento e a recusa de restauração com preservação do rascunho, a restauração bem-sucedida, as leituras demoradas durante atualizações ou troca de arquivo e o acesso de somente leitura.

## PR 24 — Cópias de projeto

- **Branch** `feature-project-fork-ui` → `main`
- **Título** `feat: fork projects from the dashboard`
- **Predecessor** 23
- **Cobertura do servidor** 16

Permita que um usuário elegível faça um cópia de um projeto ativo em um espaço de trabalho onde possa criar projetos.

- [ ] Ofereça a ação segundo os dados disponíveis sobre o papel na origem e mostre os destinos onde a matriz de papéis padrão permite criar projetos. Exiba um estado vazio quando não houver destino elegível.
- [ ] Envie `POST /projects/:id/fork` com o `workspaceId` do destino. Evite envios duplicados e atualize o destino ou abra o novo projeto pelo ID retornado. Mostre erros de permissão ou indisponibilidade e preserve o destino selecionado para correção.
- [ ] Explique que o cópia é privado, pertence a quem o criou e copia os arquivos atuais, o arquivo principal e as etiquetas do projeto. Verifique se o cópia abre de forma independente e se a origem continua acessível de acordo com as permissões.

**Fora do escopo** — Cópia de membros, comentários ou histórico de revisões e alterações no comportamento dos cópias na API.

### Resultados da verificação

Todos os 65 testes de interface e os 11 testes de integração da API aplicáveis passaram. A compilação do interface, o Biome e a checagem estrita do ponto de entrada do TypeScript passaram. Os testes no Chromium verificaram cópias por leitores com acesso direto, acesso apenas por visibilidade, ausência de destinos, recusa após revogação do acesso ou arquivamento, preservação do destino selecionado, prevenção de envios duplicados, criação do cópia privado com seus arquivos, arquivo principal e etiquetas, além do acesso independente ao projeto original.

## PR 25 — Exclusão permanente de projetos

- **Branch** `feature-project-permanent-deletion-ui` → `main`
- **Título** `feat: permanently delete archived projects from the dashboard`
- **Predecessor** 24
- **Cobertura do servidor** 16

Ofereça ao proprietário uma ação irreversível para excluir um único projeto diretamente na lista de arquivados.

- [ ] Exija uma confirmação explícita que identifique o projeto e explique que a exclusão permanente remove seu conteúdo e histórico associado. Ao cancelar, preserve os dados. Na confirmação, envie `DELETE /projects/:id/permanent` com `{ "confirm": true }` e impeça envios duplicados.
- [ ] Atualize a lista de arquivados após a resposta `204`. Trate estados de arquivamento desatualizados, perda de acesso e projetos indisponíveis, informando exclusão somente quando confirmada pela API. Preserve os fluxos existentes de **Archive** e **Restore**.
- [ ] Use apenas projetos descartáveis para verificar o cancelamento, a permissão negada, o estado desatualizado e a exclusão bem-sucedida. Confirme que um cópia existente continua acessível e preserva seu conteúdo.

**Fora do escopo** — Exclusão permanente em lote e exclusão permanente de workspaces.

### Resultados da verificação

Todos os 65 testes de interface e a suíte completa de 107 testes do servidor passaram com PostgreSQL descartável e compilação real de PDF. A compilação do interface, o Biome e a checagem estrita do ponto de entrada do TypeScript passaram. Os testes no Chromium com projetos descartáveis verificaram os controles de arquivamento exclusivos do proprietário, o cancelamento, uma exclusão negada, um conflito no estado de arquivamento, a ação existente **Restore**, a prevenção de envios duplicados, a exclusão concluída e a preservação de um cópia existente.

## PR 26 — Imagem versionada da aplicação e fluxo de publicação

- **Branch** `feature-v1-docker-image` → `main`
- **Título** `feat: build and publish versioned Docker images`
- **Predecessor** 25

Empacote Bun, os arquivos compilados do interface, o esquema existente do banco e o TeX Live com `latexmk` na imagem da aplicação. Adicione um fluxo de publicação no GitHub Actions para `ghcr.io/caetanoag/latex-editor`. Permita testar uma versão candidata antes de avançar o canal estável de atualização.

### Critérios de aceitação

- [ ] Construa a imagem a partir de uma cópia limpa do repositório usando as dependências fixadas. Garanta que os arquivos do interface correspondam ao código-fonte e que a imagem final fique livre de arquivos locais de ambiente e credenciais. Verifique se a aplicação e o compilador LaTeX executam com um usuário sem privilégios de root.
- [ ] Construa e verifique a imagem em cada arquitetura anunciada. Registre a lista de arquiteturas compatíveis com base nessas verificações.
- [ ] Publique uma versão candidata identificável e verifique se um cliente Docker consegue baixá-la sem autenticação. Defina etiquetas de imagem com versões exatas, como `1.0.0`, com base nas etiquetas Git. Publique ou avance a etiqueta estável `1.0` apenas após a aprovação das verificações de lançamento do PR 28. Mantenha as versões exatas já publicadas disponíveis para recuperação.
- [ ] Execute `bun run check`, compile o interface e faça um teste básico do contêiner com um PostgreSQL descartável. Verifique se o interface carrega e se é possível compilar um documento LaTeX real em PDF.

### Fora do escopo

Instalação com Compose independente, atualizações agendadas e publicação da versão final no GitHub Releases antes da validação.

### Resultados da verificação

Implementação pendente.

## PR 27 — Instalação com Compose independente

- **Branch** `feature-v1-standalone-compose` → `main`
- **Título** `feat: install LaTeX Editor from a standalone Docker Compose file`
- **Predecessor** 26

Documente um `compose.yaml` que possa ser copiado para um diretório vazio e iniciado com `docker compose up -d`. Use a imagem pré-construída da aplicação e uma imagem do PostgreSQL 16 com versão fixada. Mantenha disponível o fluxo existente de desenvolvimento a partir do código-fonte.

### Critérios de aceitação

- [ ] Instale em um host Docker limpo e compatível, copiando o arquivo Compose e executando o comando de inicialização. Verifique se as imagens podem ser baixadas sem autenticação no registro e se o fluxo dispensa construção local, cópia do código-fonte, arquivo `.env` ou download separado do esquema. Documente as versões testadas de Docker e Compose e como alterar a porta e o endereço em que a aplicação escuta.
- [ ] Inicialize um banco PostgreSQL vazio com o `db/schema.sql` incluído na imagem, usando um provisionador que aceite novas tentativas com segurança. Faça a aplicação atender solicitações somente após a inicialização bem-sucedida. Verifique se um volume já inicializado pode ser reutilizado sem reaplicar o esquema. Mantenha o banco na rede interna, gere credenciais específicas da instalação na primeira execução e preserve-as entre reinicializações.
- [ ] Verifique a saúde da aplicação com o PostgreSQL pronto, o cadastro, a criação de projetos e arquivos e a compilação real de PDF. Recrie os contêineres com os mesmos volumes nomeados e verifique se a conta e o projeto continuam utilizáveis. Inclua o exemplo completo de Compose e as opções compatíveis de personalização na documentação de instalação.
- [ ] Documente a cópia de segurança e a restauração para instalações que usam o Compose atual com o código-fonte. Execute a migração documentada em uma instalação descartável com dados e verifique se eles estão disponíveis na nova instalação. Descreva a migração em um fluxo separado da instalação limpa.

### Fora do escopo

Atualizações automáticas, mudanças de versão principal do PostgreSQL e alterações de esquema.

### Resultados da verificação

Implementação pendente.

## PR 28 — Atualizações automáticas opcionais de correções e validação do lançamento

- **Branch** `feature-v1-docker-auto-updates` → `main`
- **Título** `feat: add optional automatic Docker patch updates`
- **Predecessor** 27

Documente um serviço e um temporizador do systemd para hosts Linux compatíveis. A pessoa responsável pela instalação pode habilitá-los após instalar a aplicação. O temporizador acompanha a etiqueta estável `1.0` e atualiza somente a aplicação. A instalação base por Compose também permite selecionar uma versão exata da imagem e atualizar manualmente.

### Critérios de aceitação

- [ ] Instale, habilite, inspecione e desabilite o temporizador pelo procedimento documentado. Execute o atualizador no projeto Compose correto com a CLI do Docker do host. Mantenha a aplicação e os outros contêineres sem montagem do socket Docker. Impeça execuções simultâneas do atualizador e registre os resultados nos logs do serviço.
- [ ] Verifique que uma imagem igual à atual mantém o contêiner em execução, que uma falha no registro mantém a versão atual disponível e que uma nova correção compatível substitui apenas a aplicação. Confirme a preservação do contêiner e da imagem do PostgreSQL, dos volumes nomeados e dos dados de teste do projeto. Teste a atualização entre duas versões distintas da imagem antes da implantação.
- [ ] Verifique se a aplicação está pronta antes de relatar sucesso. Se a implantação falhar, restaure a imagem da aplicação pelo digest usado anteriormente e informe o resultado. Teste a recuperação com uma versão candidata que falhe na verificação de saúde. Documente como fixar uma versão exata, atualizar manualmente e recuperar a instalação caso o digest anterior não possa ser restaurado automaticamente.
- [ ] Restrinja o canal estável a correções `1.0.x` verificadas e compatíveis com o esquema. Planeje separadamente as mudanças de esquema ou de versão do PostgreSQL. Verifique a instalação limpa da versão candidata e a atualização com dados existentes, incluindo compilação real de PDF e login após a atualização.
- [ ] Registre os digests das imagens candidata e final, os resultados por plataforma compatível, os resultados de instalação e recuperação e eventuais limitações. Após o proprietário publicar `v1.0.0`, confirme a publicação no GitHub Releases, verifique se o exemplo independente de Compose baixa a imagem pública e se a etiqueta `1.0` aponta para a versão validada.

### Fora do escopo

Automação de atualizações em Windows ou macOS, atualizador em contêiner e atualizações do banco de dados.

### Resultados da verificação

Implementação pendente.
