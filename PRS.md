# Pull request specifications

The IDs below are planning IDs. [ROADMAP.md](ROADMAP.md) defines the approved sequence and status. Every PR targets `main` from its own worktree. PRs 01–07 were limited to frontend parity. PRs 08–16 cover backend functionality, integration tests, and documentation. All PRs leave the database schema untouched. Open each PR with its acceptance criteria, actual verification results, and known limitations. Record any mandatory check that could not run and keep the PR in draft while it is blocked. For the backend phase, authorized maintainers can merge on GitHub after the required checks and approvals pass.

## PR 01 — Project tags

- **Branch** `feature-project-tags-ui` → `main`
- **Title** `feat: manage project tags in the dashboard`
- **Predecessor** None

Display API-backed project tags in the dashboard. Use tags embedded in list responses for project rows, and read and replace the selected project's tags through `GET` and `PUT /projects/:id/tags`.

- [ ] Active projects display their tags. Archived rows display tags from the archive listing.
- [ ] An owner or editor can add, remove, and clear tags. Read-only roles can view them. After saving, show the server's canonical tag titles and order, including after reload.
- [ ] Accept up to 20 tags of 1–50 characters after trimming. Reject case-insensitive duplicates, retain input on failure, and show validation or permission feedback.
- [ ] Existing browser-local workspace tags continue to work independently.

Verify create, replace, clear, read-only access, and reload. Global tag administration and workspace tag changes are outside scope.

### Verification results

[PR #1](https://github.com/Caetanoag/LaTeX-Editor/pull/1) was merged into `main` on GitHub. The browser build, Biome check, and GitHub CodeQL checks passed. All 22 existing frontend tests and 15 project tag and archive API integration tests passed. Chromium verification covered owner and editor updates, canonical titles after reload, duplicate feedback, read-only access, archive visibility, and clearing tags.

## PR 02 — Project permissions

- **Branch** `feature-project-permissions-ui` → `main`
- **Title** `fix: align project actions with API permissions`
- **Predecessor** 01

Use the active project's `effectiveRole` from `GET /projects/:id` to determine whether the account can edit it. For archive and restore, compare the project list's `owner_id` with the identity from `GET /auth/me` using string IDs. Use the archived list for archived projects, whose detail endpoint returns 404.

- [ ] Owners and editors can edit project metadata. Only owners can archive or restore. Users with read access can still open active projects.
- [ ] Mixed selections apply archive only to eligible projects and make that scope clear before confirmation.
- [ ] After a partially successful archive, refresh the list and report which operations failed. Surface a server rejection if access changes between selection and submission.

Verify owner, editor, read-only, and mixed-selection scenarios. Changes to permission rules and membership management are outside scope.

### Verification results

[PR #2](https://github.com/Caetanoag/LaTeX-Editor/pull/2) was merged into `main` on GitHub. The browser build, Biome check, 22 existing frontend tests, and 20 project, archive, and tag API integration tests passed. Chromium verification covered owner and editor controls, read-only navigation, mixed selection, a partial failure after an ownership change, and owner-only restoration.

## PR 03 — All accessible projects

- **Branch** `feature-all-accessible-projects` → `main`
- **Title** `feat: list all projects accessible to the account`
- **Predecessor** 02

Add a dashboard view backed by `GET /projects` without `workspaceId`. Preserve the existing workspace-filtered view and use `archived=true` for the general archived list.

- [ ] An authenticated account can find accessible projects across workspaces, including public projects and projects it belongs to directly, even when its workspace list is empty.
- [ ] A project remains reachable when its workspace details are unavailable to the account. The view shows loading, empty, and error states.
- [ ] Switching the workspace or archive view during a request keeps the latest selection on screen. Project creation still requires an active workspace in the workspace-filtered view.
- [ ] General and workspace-filtered views use the same action permissions from PR 02.

Verify the general view with projects from multiple workspaces and with an account that has no workspace. Anonymous browsing and membership changes are outside scope.

### Verification results

[PR #3](https://github.com/Caetanoag/LaTeX-Editor/pull/3) was merged into `main` on GitHub. The browser build, Biome check, 22 existing frontend tests, and 20 project, archive, and tag API integration tests passed. Chromium verification covered a no-workspace account, public and directly shared projects, workspace filtering, loading, empty and error states, delayed responses, and archived project permissions.

## PR 04 — Editor file operations

- **Branch** `feature-editor-file-operations` → `main`
- **Title** `fix: align editor file operations with API constraints`
- **Predecessor** 03

Keep the existing list, open, create, save, set-main, and delete flows. Reflect the current path and content constraints from the file API and manage unsaved changes when applying responses.

- [ ] File creation validates the absolute path, allowed characters and extensions (`.tex`, `.bib`, `.sty`, `.cls`, `.txt`), and 255-character path limit. Save respects the API's 500,000-character content limit.
- [ ] Duplicate paths and API rejections leave the form or editor input available for correction. Read-only accounts can open files, and write controls follow the effective role.
- [ ] Switching files or leaving the editor warns when it would discard edits. A late file-open or save response cannot overwrite a newer editor selection or mark newer edits as saved.
- [ ] The file tree reflects server state after setting or deleting the main file. If the API rejects deletion of the sole main file, keep it selected and show the conflict. If deletion leaves a project without a main file, show that state and allow an authorized user to select a replacement.

Verify nested paths, invalid paths, duplicate names, conflicting main-file actions, and concurrent editor interactions. Rename, move, binary uploads, and file version history are outside scope.

### Verification results

[PR #4](https://github.com/Caetanoag/LaTeX-Editor/pull/4) was merged into `main` on GitHub. The browser build, Biome check, 40 existing unit tests, and 10 file and project API integration tests passed. Chromium verification covered path and content limits, conflict feedback, preservation of unsaved edits, delayed responses, main file replacement, and read-only controls.

## PR 05 — Compilation and PDF

- **Branch** `feature-compilation-pdf-ui` → `main`
- **Title** `feat: show compilation status and PDF details`
- **Predecessor** 04

Use `POST /files/:id/compile` and show the main file that the server will compile. The server compiles the saved project files and resolves its entry point from the project's main file.

- [ ] With a valid main file, compilation works from a secondary file and from a read-only session with access to the project. An authorized user's required save completes before compilation starts. A failed save stops the request.
- [ ] Missing main files show actionable feedback. While compiling, the UI prevents duplicate requests.
- [ ] A successful PDF response updates the preview. Use `Content-Disposition` for the PDF's filename and `X-Compile-Duration-Ms` for elapsed time when available.
- [ ] Show a `422 compile_error` with its log and a `504 compile_timeout` with timeout feedback. Old logs clear as new results arrive. After a failure, the controls allow another attempt.

Verify a real multi-file PDF and a compiler error with `latexmk`. A controlled `504` response can cover timeout handling in frontend tests. Compiler settings and server execution changes are outside scope.

### Verification results

[PR #5](https://github.com/Caetanoag/LaTeX-Editor/pull/5) was merged into `main` on GitHub. The browser build, Biome check, 40 existing unit tests, and seven compilation and file API integration tests passed. Chromium verification covered a real multi-file PDF with the saved chapter, filename and duration, a failed save, a real compiler error, a controlled timeout response, and compilation from read-only access.

## PR 06 — Account and session states

- **Branch** `feature-account-session-states` → `main`
- **Title** `fix: distinguish invalid sessions from account request failures`
- **Predecessor** 05

Align the account, dashboard, and editor with the existing error response and the page guard's return-to-login flow.

- [ ] An expired or revoked session clears local authentication and redirects to login. A protected page retains a safe local return path.
- [ ] An incorrect password when deleting an account shows `invalid_credentials` feedback and preserves the current session, even though the response is HTTP 401.
- [ ] Permission, validation, and transient request failures surface in context and preserve a valid session. Account data can be retried after a temporary failure.
- [ ] Listing sessions, revoking the current or another session, logging out, logging out everywhere, and deleting an account preserve their existing successful behavior.

Verify two sessions, a revoked session, an incorrect deletion password, and transient API failures. Changes to token storage, account settings, and authentication endpoints are outside scope.

### Verification results

[PR #6](https://github.com/Caetanoag/LaTeX-Editor/pull/6) was merged into `main` on GitHub. The browser build, Biome check, 40 existing unit tests, and 15 authentication and account integration tests passed. Chromium verification covered retry after a temporary failure, the incorrect-password response, expired and revoked sessions, a safe return to the editor, and successful account and session actions.

## PR 07 — Project owner profile

- **Branch** `feature-project-owner-profile` → `main`
- **Title** `feat: show project owner profiles in the dashboard`
- **Predecessor** 06

Make the owner name actionable and display the existing `GET /users/:id` response from the project dashboard.

- [ ] An authenticated user can open an owner's read-only profile from a project row and see the username, account creation date, and last login when present.
- [ ] A missing last login or unavailable profile has clear feedback. A profile failure leaves the project list and editor navigation usable.
- [ ] The control is keyboard accessible and displays only the public profile fields returned by the endpoint.

Verify another account's profile, an absent last login, and an unavailable user. Profile editing and user directory search are outside scope.

### Verification results

[PR #7](https://github.com/Caetanoag/LaTeX-Editor/pull/7) was merged into `main` on GitHub. The browser build, Biome check, GitHub CodeQL checks, 40 existing unit tests, and 14 user, project, and archive API integration tests passed. Chromium verification covered another account's profile, keyboard access and focus restoration, missing last login, and editor navigation after a delayed 404 response.

## PR 08 — Database-backed permissions

- **Branch** `feature-backend-rbac` → `main`
- **Title** `feat: enforce database role permissions in the API`
- **Predecessor** 07

- [x] Authorize existing workspace and project operations using `roles`, `permissions`, and `role_permissions`. Preserve API response formats.
- [x] Check role scope and project membership expiration on project listing, detail, tags, files, and compilation.
- [x] Preserve authenticated reading and compilation for public projects and for workspace members on workspace-visible projects.
- [x] Allow editors to save files. Deny edits to project metadata, tag replacement, and file deletion under the default editor role.
- [x] Hide active and archived projects of soft-deleted workspaces.

### Verification results

The six RBAC integration tests failed against the original API and passed with the implementation. The complete backend suite passed all 76 tests with the API, a disposable PostgreSQL database initialized from `db/schema.sql`, and real PDF compilation through `latexmk`. The Biome check and browser build passed. The PR diff contains backend, tests, and documentation only.

## PR 09 — Workspace members

- **Branch** `feature-workspace-members` → `main`
- **Title** `feat: manage workspace members`
- **Predecessor** 08

- [x] Add `GET /workspaces/:id/members` and `PATCH` and `DELETE /workspaces/:id/members/:userId`.
- [x] Apply `workspace.member.update_role` and `workspace.member.remove`. Reject roles from other scopes and protect the owner from generic role changes and removal.
- [x] Transfer ownership to an active member in a transaction, demote the previous owner to `admin`, and keep `workspaces.owner_id` as the creator ID.

### Verification results

The four initial integration tests demonstrated that the previous API lacked the member endpoints. The complete backend suite passed all 81 tests with the API, disposable PostgreSQL initialized from `db/schema.sql`, and real `latexmk` compilation. The five membership tests include concurrent transfers and workspace deletion racing with a transfer. The Biome check and browser build passed.

## PR 10 — Workspace invitations

- **Branch** `feature-workspace-invitations` → `main`
- **Title** `feat: invite users to workspaces`
- **Predecessor** 09

- [x] Manage invitations through `/workspaces/:id/invitations`. Renewal replaces a pending invitation for the same workspace and email. Revocation removes only pending invitations.
- [x] Store a hash of a random token and expose the link `/invite/:token` only on creation. Looking up the link is read-only.
- [x] Let authenticated users list pending invitations for their own email and accept one by ID or through `POST /invite/:token/accept`.
- [x] Validate email, role scope, and expiration. Record membership and acceptance in one transaction and test concurrent acceptance and an email mismatch.

### Verification results

The five invitation integration tests failed against the previous API and passed after implementation. The complete backend suite passed all 86 tests against the API and a disposable PostgreSQL database initialized only with `db/schema.sql`, with real compilation through `latexmk`. The Biome check and browser build passed.

## PR 11 — Project members

- **Branch** `feature-project-members` → `main`
- **Title** `feat: manage project members`
- **Predecessor** 10

- [x] Add listing and grants at `/projects/:id/members` and updates and removal at `/projects/:id/members/:userId`.
- [x] Let the project owner grant existing accounts `editor`, `commenter`, or `reader` with optional expiration. Protect the owner membership.
- [x] Grant access to private projects while membership is active, regardless of membership in the parent workspace. Verify isolation and expiration.

### Verification results

The four project member integration tests failed against the previous API and passed after implementation. The complete backend suite passed all 90 tests against the API and a disposable PostgreSQL database initialized only with `db/schema.sql`, with real compilation through `latexmk`. The Biome check and browser build passed.

## PR 12 — Editable user profiles

- **Branch** `feature-user-profiles` → `main`
- **Title** `feat: allow users to edit their profiles`
- **Predecessor** 11

- [x] Add `display_name` and `bio` to authenticated `GET /users/:id` responses. Default the display name to the username for accounts without a profile.
- [x] Add `PATCH /users/me/profile` for the authenticated account and create its profile on the first save.

### Verification results

The three new profile integration tests failed against the previous API. All 32 tests covering users, authentication, accounts, workspace invitations, and project membership passed with the API and disposable PostgreSQL initialized only from `db/schema.sql`. The Biome check and browser build passed.

## PR 13 — Workspace tags

- **Branch** `feature-workspace-tags` → `main`
- **Title** `feat: manage workspace tags in the API`
- **Predecessor** 12

- [x] Add `GET` and `PUT /workspaces/:id/tags` using the project tag format.
- [x] Replace workspace tag links transactionally, including clearing them with an empty list. Preserve tag records and links used by other workspaces and projects.

### Verification results

The three workspace tag tests failed against the previous API. All 32 affected integration tests passed against the API and disposable PostgreSQL initialized only with `db/schema.sql`. Coverage includes permission checks, shared tag preservation, overlapping replacements, and PUT preflight. The Biome check and browser build passed.

## PR 14 — Project comments

- **Branch** `feature-project-comments` → `main`
- **Title** `feat: add project comment threads`
- **Predecessor** 13

- [x] Add listing and creation at `/projects/:id/comments`, updates and deletion by `:commentId`, and `PATCH /projects/:id/comments/:commentId/resolution`.
- [x] Support project, file, and line anchors. Replies inherit their thread anchor. Reject anchors and parents from another project or mismatched contexts.
- [x] Let active authors edit their comments. Let the author or project owner delete a comment. Require `project.comment.resolve` for resolution and reopening and retain resolved threads in history.

### Verification results

The four new comment tests failed against the previous API and passed after implementation. All 36 affected integration tests passed against the API and disposable PostgreSQL initialized from `db/schema.sql`. Coverage includes anchor inheritance, project isolation, author permissions, resolution, and retention of resolved threads. The Biome check and browser build passed.

## PR 15 — File history

- **Branch** `feature-file-versions` → `main`
- **Title** `feat: track and restore file versions`
- **Predecessor** 14

- [x] Add `GET` and `POST /files/:id/versions`, a lookup by `:versionId`, and `POST /files/:id/versions/:versionId/restore`.
- [x] Save the file content and eligible snapshot in one transaction. Deduplicate consecutive identical content and enforce a ten-minute minimum interval between client-requested snapshots.
- [x] Derive `version_hash` from the previous revision and content. Serialize writes and restoration per file. Restoring different content creates a revision immediately.

### Verification results

The four new version tests failed against the previous API. All 104 backend tests passed with schema-only PostgreSQL and real `latexmk` compilation. The build and Biome check passed. Tests cover cooldown, deduplication, the hash chain, concurrent saves, restoration, permission checks, and rollback.

## PR 16 — Project forks and permanent deletion

- **Branch** `feature-project-fork-and-purge` → `main`
- **Title** `feat: fork and permanently delete projects`
- **Predecessor** 15

- [x] Add `POST /projects/:id/fork`. Require `project.fork` on the source and `workspace.project.create` on the destination.
- [x] Create a private fork owned by the caller and copy the current files, main file, and tag links in one transaction. Record `forked_from_id`. Source memberships, comments, and history stay with the source.
- [x] Add `DELETE /projects/:id/permanent`. Require ownership, `project.delete`, prior archiving, and explicit body confirmation. Verify schema cascades and survival of existing forks exclusively with disposable test projects. The existing `DELETE` archives projects.

### Verification results

The three new fork and purge tests failed against the previous API. All 107 backend tests passed with the API, disposable PostgreSQL initialized only from `db/schema.sql`, and real compilation through `latexmk`. Coverage includes both fork permissions, private copies, transaction rollback, archive and confirmation requirements, cascades, and fork survival. The build and Biome check passed.
