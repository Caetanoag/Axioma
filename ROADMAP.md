# Axioma roadmap

## Completed phase — Frontend parity

### Scope

Expose the existing application API through the browser and align current flows with its validation, permissions, and responses. The PostgreSQL schema is strictly off limits. Keep all of `src/server/`, `db/`, and database definitions, migrations, and generated schema artifacts outside frontend implementation PRs 01–07. Use the existing API and test fixtures or mocked responses for frontend tests.

The baseline is `main` at `b6145f4`. The frontend already calls the authentication, workspace, user, file, and compilation routes and supports project creation, editing, archiving, and restoration. The project tag routes have no browser integration at this baseline. Workspace tags are a separate browser-local feature. The repository's operational routes and features that lack an application endpoint are outside the frontend phase.

### Frontend development workflow

- Follow `AGENTS.md` and the matching specification in [PRS.md](PRS.md). Use one branch, one dedicated worktree, and one PR per increment.
- Start the first branch from updated `main`. Start each subsequent branch from updated `main` after the repository owner merges the preceding PR on GitHub. The owner performs every merge manually on GitHub.
- Use short English Conventional Commits. Each commit changes one file. Split a large change to one file into multiple commits when each step is coherent. Include regenerated `public/js/` files in the same PR as their source changes, in their own commits.
- Run the existing frontend tests with `bun test src/public/test`. This roadmap uses browser verification for new frontend behavior. Use `bun run build` after source changes and `bun run check` before each commit. Run applicable existing API integration tests against a running test API and PostgreSQL. Compilation verification also needs `latexmk`.
- Review the complete PR diff for backend and schema changes. Record checks actually run, browser verification, and any limitations in the PR. Track implementation and merge separately.

### Completed increments

| ID | Feature | Branch | Predecessor | Implementation | Merge |
| --- | --- | --- | --- | --- | --- |
| 01 | Project tags | `feature-project-tags-ui` | None | Implemented ([PR #1](https://github.com/Caetanoag/LaTeX-Editor/pull/1)) | Merged (`2bf9db3`) |
| 02 | Project permissions | `feature-project-permissions-ui` | 01 | Implemented ([PR #2](https://github.com/Caetanoag/LaTeX-Editor/pull/2)) | Merged (`2a3ad7a`) |
| 03 | All accessible projects | `feature-all-accessible-projects` | 02 | Implemented ([PR #3](https://github.com/Caetanoag/LaTeX-Editor/pull/3)) | Merged (`499fe72`) |
| 04 | Editor file operations | `feature-editor-file-operations` | 03 | Implemented ([PR #4](https://github.com/Caetanoag/LaTeX-Editor/pull/4)) | Merged (`ccde388`) |
| 05 | Compilation and PDF | `feature-compilation-pdf-ui` | 04 | Implemented ([PR #5](https://github.com/Caetanoag/LaTeX-Editor/pull/5)) | Merged (`f3ce666`) |
| 06 | Account and session states | `feature-account-session-states` | 05 | Implemented ([PR #6](https://github.com/Caetanoag/LaTeX-Editor/pull/6)) | Merged (`1268943`) |
| 07 | Project owner profile | `feature-project-owner-profile` | 06 | Implemented ([PR #7](https://github.com/Caetanoag/LaTeX-Editor/pull/7)) | Merged (`11ec729`) |

An increment is implemented when its acceptance criteria and applicable checks are complete. Record it as merged after verifying the merge on GitHub.

## Completed phase — Schema-backed APIs

Implement the capabilities already modeled in `db/schema.sql`. This phase covers the backend, integration tests, and documentation. UI controls and the database schema stay as they are during this phase.

- Use one branch and one worktree per PR. Start each increment from updated `main` once GitHub confirms its predecessor is merged. Authorized maintainers can merge after the required checks and approvals pass.
- Write failing integration tests first. Initialize disposable PostgreSQL with `db/schema.sql` alone, run `bun run check` and affected integration tests, and run the complete backend suite with the API, PostgreSQL, and `latexmk` before closing the phase.
- Use atomic, one-file Conventional Commits. Review each PR for schema and frontend changes and record actual verification results in its description.

| ID | Feature | Branch | Predecessor | Implementation | Merge |
| -- | ------- | ------ | ----------- | -------------- | ----- |
| 08 | Database-backed permissions | `feature-backend-rbac` | 07 | Implemented ([PR #8](https://github.com/Caetanoag/LaTeX-Editor/pull/8)) | Merged (`faab4ee`) |
| 09 | Workspace members | `feature-workspace-members` | 08 | Implemented ([PR #9](https://github.com/Caetanoag/LaTeX-Editor/pull/9)) | Merged (`ed7ece2`) |
| 10 | Workspace invitations | `feature-workspace-invitations` | 09 | Implemented ([PR #10](https://github.com/Caetanoag/LaTeX-Editor/pull/10)) | Merged (`e09e2f1`) |
| 11 | Project members | `feature-project-members` | 10 | Implemented ([PR #11](https://github.com/Caetanoag/LaTeX-Editor/pull/11)) | Merged (`ff06d21`) |
| 12 | Editable user profiles | `feature-user-profiles` | 11 | Implemented ([PR #12](https://github.com/Caetanoag/LaTeX-Editor/pull/12)) | Merged (`5190f1e`) |
| 13 | Workspace tags | `feature-workspace-tags` | 12 | Implemented ([PR #13](https://github.com/Caetanoag/LaTeX-Editor/pull/13)) | Merged (`3c66d99`) |
| 14 | Project comments | `feature-project-comments` | 13 | Implemented ([PR #14](https://github.com/Caetanoag/LaTeX-Editor/pull/14)) | Merged (`edd83bc`) |
| 15 | File history | `feature-file-versions` | 14 | Implemented ([PR #15](https://github.com/Caetanoag/LaTeX-Editor/pull/15)) | Merged (`d43a471`) |
| 16 | Project forks and permanent deletion | `feature-project-fork-and-purge` | 15 | Implemented ([PR #16](https://github.com/Caetanoag/LaTeX-Editor/pull/16)) | Merged (`6ee76f4`) |

All nine backend increments have merged. The final backend suite passed 107 tests with the API, disposable PostgreSQL initialized from `db/schema.sql`, and real `latexmk` compilation. The build and Biome check passed. The phase diff preserves the database schema and frontend files.

## Completed phase — Frontend for the schema-backed APIs

Expose the APIs delivered in 08–16 through the dashboard, account page, and editor. The baseline is `main` at `502643e`. Begin with access and sharing, then add profile and content workflows. Workspace tags saved in the browser are available for manual review and import by an authorized workspace editor.

### Development workflow

- Follow `AGENTS.md` and [PRS.md](PRS.md). Implement the approved order with one branch, one dedicated worktree, and one PR per increment. Start from updated `main` after the preceding merge is confirmed. When the owner authorizes stacked PRs, base each new branch on its immediate predecessor and target that branch on GitHub. Link the PRs as a GitHub stack and verify each layer's base, diff, and merge status. The repository owner performs merges on GitHub.
- Keep implementation in the browser client and its tests and documentation. Use the existing API contracts. Leave `src/server/`, `db/`, and generated schema artifacts outside these PRs.
- Write the relevant failing frontend tests first. Run `bun test src/public/test`, `bun run build` after source changes, and `bun run check` before each commit. Include the generated `public/js/` outputs in the PR. Follow the commit authorization, identity, and English Conventional Commit rules in AGENTS.md.
- Run relevant existing API integration tests against a test API and disposable PostgreSQL. Use real `latexmk` when verifying compilation. Verify the browser flows with separate test accounts and disposable projects. Record automated checks and browser verification separately, along with any blockers and the merge status.

| ID | Feature | Branch | Predecessor | Backend coverage | Implementation | Merge |
| --- | --- | --- | --- | --- | --- | --- |
| 17 | Workspace members and access controls | `feature-workspace-members-ui` | 16 | 08, 09 | Implemented | Merged ([PR #18](https://github.com/Caetanoag/LaTeX-Editor/pull/18)) |
| 18 | Workspace invitations | `feature-workspace-invitations-ui` | 17 | 10 | Implemented | Merged ([PR #19](https://github.com/Caetanoag/LaTeX-Editor/pull/19)) |
| 19 | Project members and direct sharing | `feature-project-members-ui` | 18 | 11 | Implemented | Merged ([PR #21](https://github.com/Caetanoag/LaTeX-Editor/pull/21)) |
| 20 | Editable user profiles | `feature-user-profiles-ui` | 19 | 12 | Implemented | Merged ([PR #22](https://github.com/Caetanoag/LaTeX-Editor/pull/22)) |
| 21 | Shared workspace tags | `feature-workspace-tags-ui` | 20 | 13 | Implemented | Merged ([PR #23](https://github.com/Caetanoag/LaTeX-Editor/pull/23)) |
| 22 | Project comment threads | `feature-project-comments-ui` | 21 | 14 | Implemented | Merged ([PR #24](https://github.com/Caetanoag/LaTeX-Editor/pull/24)) |
| 23 | File history and restoration | `feature-file-versions-ui` | 22 | 15 | Implemented | Merged ([PR #25](https://github.com/Caetanoag/LaTeX-Editor/pull/25)) |
| 24 | Project forks | `feature-project-fork-ui` | 23 | 16 | Implemented | Merged ([PR #26](https://github.com/Caetanoag/LaTeX-Editor/pull/26)) |
| 25 | Permanent project deletion | `feature-project-permanent-deletion-ui` | 24 | 16 | Implemented | Merged ([PR #27](https://github.com/Caetanoag/LaTeX-Editor/pull/27)) |

Mark implementation complete when the acceptance criteria, applicable checks, and documentation are complete. Record a merge after confirming it on GitHub.

All nine frontend increments were integrated into `main` in [commit `59bd98b`](https://github.com/Caetanoag/LaTeX-Editor/commit/59bd98b610410b4a5dfa83c8672ccd27c4caf9c4). The final stack passed 65 frontend tests, the full 107-test server suite against disposable PostgreSQL with real PDF compilation, the browser build, and the strict TypeScript entrypoint check. Biome passed with existing server warnings. Browser verification for each increment is recorded in [PRS.md](PRS.md).

## Completed phase — v1.0.0 Docker distribution

Ship a public application image and a standalone Compose file. A new installation on a supported host needs Docker Engine, Compose, access to the public registry, and an available application port. It starts from the copied `compose.yaml` with `docker compose up -d`. Provide optional unattended Linux updates for compatible application patches in the 1.0 series.

| ID | Feature | Branch | Predecessor | Implementation | Merge |
| --- | --- | --- | --- | --- | --- |
| 26 | Versioned application image and publication pipeline | `feature-v1-docker-image` | 25 | Implemented | Merged ([PR #30](https://github.com/Caetanoag/LaTeX-Editor/pull/30)) |
| 27 | Standalone Compose installation | `feature-v1-standalone-compose` | 26 | Implemented | Merged ([PR #31](https://github.com/Caetanoag/LaTeX-Editor/pull/31)) |
| 28 | Optional automatic patch updates and release validation | `feature-v1-docker-auto-updates` | 27 | Implemented | Merged ([PR #32](https://github.com/Caetanoag/Axioma/pull/32)) |

- Use one worktree and one PR per increment. Start each from updated `main` after the preceding merge is confirmed. Follow `AGENTS.md` and [PRS.md](PRS.md) for commits, checks, and merge authorization.
- Publish the application image to GitHub Container Registry. Keep the PostgreSQL service on an explicitly pinned PostgreSQL 16 image. Treat `db/schema.sql` as the source of truth for provisioning and keep application API and schema changes outside this release phase.
- Make installation independent of a source checkout, a local image build, an environment file, and a separate SQL file. Document access defaults, persistence, and the procedure for adopting an existing installation.
- Use an opt-in systemd timer on supported Linux hosts. Track compatible stable patches through the `1.0` image tag, with exact version tags available for manual installs and recovery. Publish to the moving tag only after validating the candidate.
- The owner publishes `v1.0.0` after these increments merge and the installation, PDF compilation, persistence, update, and recovery checks pass against the candidate image. Record the release URL and published image digest after verification.
- Published [v1.0.0](https://github.com/Caetanoag/Axioma/releases/tag/v1.0.0) with `linux/amd64` image `ghcr.io/caetanoag/axioma@sha256:c90b35368b5721ba58942286aae893083b6acd84a6758cf35dcf5be35a3caa8d`. The release attaches a `compose.yaml` pinned to that digest, and the `1.0` tag points to the same verified image.

## Completed phase — v1.0.0 interface refinement

Apply the approved Axioma design to the six existing screens using HTML, CSS, and TypeScript. Start each increment in its own branch and PR from updated `main` after its predecessor merges. Record implementation, verification, and merge separately. See [PRS.md](PRS.md) for acceptance criteria and PR prompts.

| ID | Feature | Branch | Predecessor | Implementation | Merge |
| --- | --- | --- | --- | --- | --- |
| 29 | Identity and themes | `feature-ui-design-tokens` | [28](https://github.com/Caetanoag/Axioma/pull/32) | Implemented | Merged ([PR #33](https://github.com/Caetanoag/Axioma/pull/33)) |
| 30 | Shared components and interaction states | `feature-ui-component-states` | 29 | Implemented | Merged ([PR #34](https://github.com/Caetanoag/Axioma/pull/34)) |
| 31 | Dashboard, projects, and archive | `feature-ui-dashboard-navigation` | 30 | Implemented | Merged ([PR #35](https://github.com/Caetanoag/Axioma/pull/35)) |
| 32 | Management, invitations, and sharing | `feature-ui-sharing-dialogs` | 31 | Implemented | Merged ([PR #36](https://github.com/Caetanoag/Axioma/pull/36)) |
| 33 | Authentication, account, and invitation acceptance | `feature-ui-account-and-auth` | 32 | Implemented | Merged ([PR #37](https://github.com/Caetanoag/Axioma/pull/37)) |
| 34 | Editor layout and panes | `feature-ui-editor-layout` | 33 | Implemented | Merged ([PR #38](https://github.com/Caetanoag/Axioma/pull/38)) |
| 35 | Writing, keyboard, and compilation | `feature-ui-editor-writing` | 34 | Implemented | Merged ([PR #39](https://github.com/Caetanoag/Axioma/pull/39)) |
| 36 | History and comments | `feature-ui-editor-dialogs` | 35 | Implemented | Merged ([PR #40](https://github.com/Caetanoag/Axioma/pull/40)) |
| 37 | Visual validation and documentation | `feature-ui-v1-release-validation` | 36 | Implemented | Merged ([PR #41](https://github.com/Caetanoag/Axioma/pull/41)) |

The v1.0.0 release required PR 37 to merge, essential workflows to pass without regressions, and the final candidate to pass validation. [v1.0.0](https://github.com/Caetanoag/Axioma/releases/tag/v1.0.0) was published after those checks passed.
