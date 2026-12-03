# Pull request specifications

The IDs below are planning IDs. [ROADMAP.md](ROADMAP.md) defines the approved sequence and status. Every PR uses its own worktree and ultimately targets `main`. For an authorized stack, each pending successor initially targets its predecessor's branch. PRs 01–07 were limited to frontend parity. PRs 08–16 cover backend functionality, integration tests, and documentation. PRs 17–25 expose those backend capabilities in the browser. All PRs leave the database schema untouched. Open each PR with its acceptance criteria, actual verification results, and known limitations. Record any mandatory check that could not run and keep the PR in draft while it is blocked. For the backend phase, authorized maintainers can merge on GitHub after the required checks and approvals pass.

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

## Frontend phase — Common acceptance criteria

PRs 17–25 use the existing APIs and follow the frontend phase workflow in [ROADMAP.md](ROADMAP.md). The browser uses workspace `role` and project detail `effectiveRole` to guide controls for the default roles. The API decides access on every operation. It exposes role names, so the browser cannot derive the effective permission set of customized roles. Handle denied or stale access without showing success or losing editable drafts. Keep bigint IDs as strings and render API-provided text safely.

Each PR includes relevant failing frontend tests before implementation, the matching existing API integration checks, keyboard-accessible browser verification, and a README update for the user-facing workflow. Exercise successful and denied operations with separate accounts. Record commands and results, browser scenarios, and any limitations under **Verification results**.

## PR 17 — Workspace members and access controls

- **Branch** `feature-workspace-members-ui` → `main`
- **Title** `feat: manage workspace members and align access controls`
- **Predecessor** 16
- **Backend coverage** 08, 09

Add member management to the active workspace. Align the existing dashboard and editor actions with the default permission matrix so a user's ability to save files does not expose unrelated owner actions.

- [ ] List active members with username, role, and join date using `GET /workspaces/:id/members`. Workspace owners can update roles with `PATCH /workspaces/:id/members/:userId`. Owners and admins can remove eligible members with `DELETE` on that resource. Protect the current owner from direct demotion and removal.
- [ ] Give the current owner a confirmed transfer action for another active member using `{ "role": "owner" }`. Refresh the member list and active workspace controls so the former owner immediately sees admin actions. Determine current ownership from the membership role because `owner_id` identifies the creator.
- [ ] Apply the default roles to workspace edit, delete, and project creation controls. In the editor, allow project editors to create, save, and set the main file. Reserve file deletion, project metadata and tag changes, and archiving and restoration for owners. Preserve visibility-based reading and compilation.
- [ ] Verify owner, admin, editor, read-only and lost-access states, including a denied action after role or access changes.

**Outside scope** — Custom role administration and permission discovery endpoints.

### Verification results

The frontend suite passed all 34 tests. The browser build and Biome check passed with existing backend warnings. All 22 applicable API integration tests passed against disposable PostgreSQL and a working `latexmk`, including real PDF compilation. Chromium verified keyboard focus and dismissal, rapid reopening, ownership transfer and cancellation, member removal, stale access, and editor actions for owner, editor, workspace, and public roles. The editor browser check used a simulated PDF response.

## PR 18 — Workspace invitations

- **Branch** `feature-workspace-invitations-ui` → `main`
- **Title** `feat: manage and accept workspace invitations in the browser`
- **Predecessor** 17
- **Backend coverage** 10

Use the workspace and account surfaces to complete the sender and recipient flows, including a browser link that works with the existing JSON endpoints.

- [ ] List invitations with pending, accepted, and expired states. Let authorized workspace users create or renew invitations by email and a supported non-owner role, and revoke pending invitations using `GET/POST /workspaces/:id/invitations` and `DELETE /workspaces/:id/invitations/:invitationId`.
- [ ] Offer a copyable link on creation using the one-time `inviteUrl` response. Point the link at a public static invitation page with the token in its fragment. Use `GET /invite/:token` for the read-only preview and `POST /invite/:token/accept` for explicit acceptance. Preserve the destination across same-origin sign-in without placing the invitation token in a document query string, browser storage, or client logs.
- [ ] List invitations for the signed-in account via `GET /users/me/invitations` and accept via `POST /users/me/invitations/:invitationId/accept`. Refresh invitations and make the joined workspace available in the dashboard after either acceptance path.
- [ ] Verify a matching email, a different email, a renewed or revoked link, an expired or used invitation, and acceptance by an existing member who keeps their role.

**Outside scope** — Email delivery and changes to the invitation API.

### Verification results

All 45 frontend tests and 19 applicable API integration tests passed. The browser build, Biome, and strict TypeScript entrypoint check passed. Chromium against the live API covered creation and renewal, revocation and cancellation, accepted state, public preview, wrong-account denial and sign-in recovery, successful link acceptance, acceptance by ID, stale invitations, and selection of the joined workspace.

## PR 19 — Project members and direct sharing

- **Branch** `feature-project-members-ui` → `main`
- **Title** `feat: manage direct project access in the dashboard`
- **Predecessor** 18
- **Backend coverage** 11

Let owners share private projects directly with existing accounts, including accounts outside the parent workspace.

- [ ] Expose the member list and grant form through `GET/POST /projects/:id/members`. Use the account ID and the supported `editor`, `commenter`, and `reader` roles. Show useful feedback for an unavailable account or a duplicate grant.
- [ ] Update or revoke eligible grants through `PATCH/DELETE /projects/:id/members/:userId`. Show expired grants, allow renewal, and protect the owner. Validate optional future expiration and serialize it as ISO 8601. An omitted expiration preserves the existing value on update and `null` removes the expiry.
- [ ] Verify that a recipient outside the workspace sees the private project in **All projects** while their grant is active and loses access when it expires or is revoked. Verify role changes in the editor and denied member-management requests.

**Outside scope** — A directory, email or username search, and additional sharing roles.

### Verification results

All 50 frontend tests and 15 applicable API integration tests passed. The browser build, Biome, and strict TypeScript entrypoint check passed. Chromium against the live API covered account IDs, protected owners, external private sharing, a role-only update, clearing and renewing expiration, recipient access, and revocation.

## PR 20 — Editable user profiles

- **Branch** `feature-user-profiles-ui` → `main`
- **Title** `feat: edit and display user profiles`
- **Predecessor** 19
- **Backend coverage** 12

Show profile fields on the account page and in the dashboard's existing owner profile dialog.

- [ ] Load display name and biography with `GET /users/:id`. Keep private account information sourced from `/auth/me`. Show the username fallback and handle an empty biography.
- [ ] Save changes via `PATCH /users/me/profile`, including the first save for an account without a profile. Trim and validate the display name at 1–100 characters, allow updating either field independently, and use `bio: null` to clear the biography. Keep the edited values on failed requests.
- [ ] Verify first save, partial update, cleared biography, and a second account viewing the owner's public profile without seeing private account data.

**Outside scope** — Avatars and editing another account's profile.

### Verification results

All 55 frontend tests and 14 applicable API integration tests passed. The browser build, Biome, and strict TypeScript entrypoint check passed. Chromium with separate test accounts verified the username fallback, first save, partial updates, clearing the biography, safe rendering and public field privacy, and draft preservation after a failed or delayed save.

## PR 21 — Shared workspace tags

- **Branch** `feature-workspace-tags-ui` → `main`
- **Title** `feat: manage shared workspace tags in the dashboard`
- **Predecessor** 20
- **Backend coverage** 13

Make the API the source of truth for shared tags. Give authorized editors an explicit way to review and publish selected tags from the current browser's existing workspace data.

- [ ] Load shared tags using `GET /workspaces/:id/tags` and render the server's canonical results. Replace them via `PUT /workspaces/:id/tags` with `{ "tags": [{ "title": "Example" }] }`, including an empty array to clear the set. Allow up to 20 trimmed titles of 1–50 characters with case-insensitive duplicate checks.
- [ ] Import only after the user reviews the saved local tags and confirms the resulting shared set. Keep the existing shared tags in the proposed set by default. Preserve local data after import, cancellation, or an API error. Respect the workspace edit permission and keep local data distinct from the published tags.
- [ ] Verify reload and a second browser or account reading the saved tags. Verify invalid input, denied edits, failed reads and writes, and switching workspaces during a request. If tags can be saved during workspace creation, a failed tag request must be retryable without creating a duplicate workspace.

**Outside scope** — Automatic upload of local tags and global tag administration.

### Verification results

All 39 frontend tests and 14 applicable API integration tests passed. The browser build, Biome, and strict TypeScript entrypoint check passed. Chromium verified API-backed tags, workspace switching during a delayed response, selection and explicit publication of local tags, retry after a failed save, preservation of local data, reading from a second account, clearing tags, and read-only access. Workspace metadata and tag updates use separate dialogs.

## PR 22 — Project comment threads

- **Branch** `feature-project-comments-ui` → `main`
- **Title** `feat: discuss projects and files in the editor`
- **Predecessor** 21
- **Backend coverage** 14

Add an editor discussion panel for project, file, and line threads with visible resolved history.

- [ ] List and create threads via `GET/POST /projects/:id/comments`. Show each anchor and let users attach a thread to the project, the open file, or a positive line number in that file. Send `parentId` for replies and let the API inherit the anchor.
- [ ] Allow eligible authors to edit their comments and the author or project owner to delete through `PATCH/DELETE /projects/:id/comments/:commentId`. Confirm deletion that removes replies.
- [ ] Resolve or reopen the root thread through `PATCH /projects/:id/comments/:commentId/resolution` as an eligible owner, editor, or commenter under the default matrix. Keep resolved threads available to readers.
- [ ] Verify project, file, and line anchors, replies, resolved history, read-only access, and role or author restrictions. Treat line anchors as stored positions, including when later edits make an anchor unavailable.

**Outside scope** — Live updates, collaborative editing, and automatic line-anchor remapping.

### Verification results

All 54 frontend tests and 13 applicable API integration tests passed. The browser build, Biome, and strict TypeScript entrypoint check passed. Chromium verified project, file, and line anchors, inert rendering, inherited replies, resolution and reopening, a read-only view, author edits after a role downgrade, stale positions, draft retention after a denied write, and deletion cancellation and cascades.

## PR 23 — File history and restoration

- **Branch** `feature-file-versions-ui` → `main`
- **Title** `feat: inspect and restore file versions in the editor`
- **Predecessor** 22
- **Backend coverage** 15

Add history for the current file and an explicit **Save version** action. The existing Save and compile-time save retain their current behavior.

- [ ] Use `GET /files/:id/versions` to list revisions and `GET /files/:id/versions/:versionId` to preview revision content without replacing the current draft.
- [ ] Use `POST /files/:id/versions` for the explicit version save, with current content and an optional message. Handle `201` with a revision and `200` with `version: null` as successful saves. Explain that duplicate content or the ten-minute interval can prevent a new revision.
- [ ] Restore via `POST /files/:id/versions/:versionId/restore`. Confirm the effect on unsaved edits before sending the request. Apply the returned file and refresh editor and history only after success, including restoration to identical content.
- [ ] Verify read-only browsing, write restrictions, a save without a revision, a failed restore that preserves the draft, and switching files without displaying a late response in the wrong file.

**Outside scope** — Automatic snapshots, background sync, and a version diff viewer.

### Verification results

All 57 frontend tests and 11 applicable API integration tests passed. The build, Biome, and strict TypeScript entrypoint check passed. Chromium covered explicit snapshots, cooldown saves without new revisions, preview without changing source, canceled and denied restoration with draft retention, successful restoration, delayed reads while updating or switching files, and read-only access.

## PR 24 — Project forks

- **Branch** `feature-project-fork-ui` → `main`
- **Title** `feat: fork projects from the dashboard`
- **Predecessor** 23
- **Backend coverage** 16

Let an eligible user fork an active project into a workspace where they can create projects.

- [ ] Offer the action using available source role data and present destinations using workspace creation eligibility in the default role matrix. Show an empty state when no eligible destination exists.
- [ ] Submit `POST /projects/:id/fork` with a destination `workspaceId`. Prevent duplicate submissions and refresh the destination or open the new project from the returned project ID. Show permission or availability errors and retain the selected destination for correction.
- [ ] Explain that the fork is private, belongs to the caller, and copies current files, the main file, and project tags. Verify that the fork opens independently and that the source remains accessible as permitted.

**Outside scope** — Copying memberships, comments, or revision history, and changing fork behavior in the API.

### Verification results

All 65 frontend tests and 11 applicable API integration tests passed. The browser build, Biome, and strict TypeScript entrypoint check passed. Chromium verified forks by direct readers, visibility-only access, empty destinations, rejection after a grant revocation or archive, retained destination, duplicate-submit prevention, the private fork and its copied files, main file and tags, and independent source access.

## PR 25 — Permanent project deletion

- **Branch** `feature-project-permanent-deletion-ui` → `main`
- **Title** `feat: permanently delete archived projects from the dashboard`
- **Predecessor** 24
- **Backend coverage** 16

Expose irreversible deletion as a distinct single-project action in the archived list for the owner.

- [ ] Require an explicit confirmation that identifies the project and explains that permanent deletion removes its content and associated history. Cancel without a mutation. On confirmation, send `DELETE /projects/:id/permanent` with `{ "confirm": true }` and prevent duplicate submissions.
- [ ] Refresh the archived list after the `204` response. Handle stale archive state, lost access, and unavailable projects without reporting deletion. Keep Archive and Restore available through their existing workflows.
- [ ] Verify cancellation, permission denial, stale state, and successful deletion exclusively with disposable projects. Confirm an existing fork remains accessible with its own content.

**Outside scope** — Bulk permanent deletion and permanent deletion of workspaces.

### Verification results

All 65 frontend tests and the full 107-test backend suite passed against disposable PostgreSQL with real PDF compilation. The browser build, Biome, and strict TypeScript entrypoint check passed. Chromium with disposable projects verified owner-only archive controls, cancellation, a denied deletion, conflicting archive state, the existing Restore action, duplicate-submit prevention, completed deletion, and survival of an existing fork.

## PR 26 — Versioned application image and publication pipeline

- **Branch** `feature-v1-docker-image` → `main`
- **Title** `feat: build and publish versioned Docker images`
- **Predecessor** 25

Package Bun, the compiled browser assets, the existing database schema, and TeX Live with `latexmk` in the application image. Add a GitHub Actions publication pipeline for `ghcr.io/caetanoag/axioma`. A release candidate must be testable without advancing the stable update channel.

### Acceptance criteria

- [x] Build from a clean checkout using the locked dependencies. Ensure frontend assets match their source and keep the running image free of local environment files and credentials. Verify the app and LaTeX compiler run as a non-root user.
- [x] Build and verify the image on each advertised architecture. Record the supported architecture list based on those checks.
- [x] Publish an identifiable candidate and verify that an unauthenticated Docker client can pull it. Define Git-tag-based exact release image tags such as `1.0.0`. Publish or advance the stable `1.0` tag only after the release checks in PR 28 pass. Keep already published exact versions available for recovery.
- [x] Run `bun run check`, the browser build, and a container smoke test against disposable PostgreSQL. Verify the frontend loads and compiles a real LaTeX document to PDF.

### Outside scope

Standalone Compose installation, scheduled updates, and publishing the final GitHub Release before validation.

### Verification results

The local Linux amd64 image built from the locked dependencies. The container smoke test passed for the browser assets and real PDF compilation using disposable PostgreSQL. It verified that the application runs as a non-root user and the packaged schema initializes the test database. The browser build, Biome check, and Compose configuration check passed. Biome reported existing warnings. The publication pipeline verified an anonymous pull, recorded the manifest digest, and ran the image smoke test on Linux amd64. The first verified Axioma candidate was `ghcr.io/caetanoag/axioma@sha256:d0d0957a6589ea65b2652d2550883113ae143756e3f9dd37ae0b9845331e6951`. [GitHub Actions run](https://github.com/Caetanoag/LaTeX-Editor/actions/runs/47146992281)

## PR 27 — Standalone Compose installation

- **Branch** `feature-v1-standalone-compose` → `main`
- **Title** `feat: install Axioma from a standalone Docker Compose file`
- **Predecessor** 26

Provide a documented `compose.yaml` that can be copied into an empty directory and started with `docker compose up -d`. Use the prebuilt application image and a pinned PostgreSQL 16 image. Keep the existing source-based development path available.

### Acceptance criteria

- [x] Install on a supported clean Docker host by copying the Compose file and running the startup command. Verify pulls without registry login, local builds, a source checkout, a `.env` file, or a separately downloaded schema. Document the Docker and Compose versions tested and how to change the application port and bind address.
- [x] Bootstrap an empty PostgreSQL database from the packaged `db/schema.sql` with a provisioner that can be retried safely. Wait for successful initialization before the app serves requests. Verify an existing initialized volume is reused without reapplying the schema. Keep the database on the internal network, generate installation-specific database credentials on first run, and retain them across restarts.
- [x] Verify app health with PostgreSQL ready, registration, project and file creation, and real PDF compilation. Recreate the containers using the same named volumes and verify the account and project remain usable. Include the literal Compose example and the supported configuration overrides in the installation documentation.
- [x] Document backup and restore for installations using the existing source Compose. Exercise the documented migration path with a disposable populated installation and verify data is available in the new stack. Keep this migration separate from clean installation.

### Outside scope

Automatic updates, PostgreSQL major upgrades, and changes to the schema.

### Verification results

The image build, base smoke test, and standalone smoke test passed on Linux amd64 with Docker Engine 29.10.0 and Docker Compose 5.8.0. They verified browser assets, signup, project and file creation, real PDF compilation, and login and data after recreating the containers. Passwords persisted across recreation and differed across installations. An incomplete test database kept the app stopped. A subsequent run initialized the same database after the test fixture was removed. The migration test restored a custom-format backup made by the source Compose into the empty standalone database, then verified existing credentials, project files, and PDF compilation. Biome passed with existing server warnings.

The example pins `ghcr.io/caetanoag/axioma@sha256:6ddd60d60e3ef1b54f70c898bd559f63a01d46bb3efa982b419383ed04e62477`. GitHub Actions pulled this candidate anonymously and passed the image smoke test. The literal `docker compose up -d` command started the pinned image on `127.0.0.1:3000` from a directory containing only `compose.yaml`, using an unauthenticated Docker config. [Publication run](https://github.com/Caetanoag/LaTeX-Editor/actions/runs/47149456530)

## PR 28 — Optional automatic patch updates and release validation

- **Branch** `feature-v1-docker-auto-updates` → `main`
- **Title** `feat: add optional automatic Docker patch updates`
- **Predecessor** 27

Provide a documented systemd service and timer for supported Linux hosts. The operator opts in after the application is installed. The timer follows the stable `1.0` image tag and updates only the app. The base Compose installation also supports selecting an exact release image and updating manually.

### Acceptance criteria

- [x] Install, enable, inspect, and disable the timer using the documented procedure. Run the updater against the intended Compose project with the host's Docker CLI. Keep the app and other containers free of a Docker socket mount. Prevent overlapping update runs and record outcomes in the service logs.
- [x] Verify that an unchanged image causes no container restart, a registry failure leaves the running release available, and a new compatible patch replaces only the application. Confirm the PostgreSQL container, image, named volumes, and seeded project data remain intact. Test the upgrade with two distinct, testable image versions before rollout.
- [x] Check application readiness before reporting success. On a failed rollout, restore the previously running application digest and report the outcome. Exercise recovery using an unhealthy candidate. Document exact-version pinning, the manual update path, and how to recover if the previous digest cannot be restored automatically.
- [x] Restrict the stable channel to verified, schema-compatible `1.0.x` patches. Make a schema change or a PostgreSQL version change a separately planned operation. Verify a clean install from the release candidate and an upgrade with existing data, including real PDF compilation and login after the update.
- [x] Record the candidate and release image digests, supported platform results, install and recovery outcomes, and any limitations. After the owner publishes `v1.0.0`, confirm the GitHub Release, that its standalone Compose example pulls the public image, and that the `1.0` tag points to the validated release.

### Outside scope

Windows or macOS update automation, a containerized updater, and database upgrades.

### Verification results

The updater smoke test passed with real Docker on Linux amd64. It used two distinct images in a disposable registry. It verified concurrent run exclusion, a no-op that preserved the app container, a registry outage that left the app available, an upgrade that recreated only the app, and rollback by digest after an unhealthy candidate. After both the upgrade and rollback, login and compilation to PDF worked with the seeded project. PostgreSQL, the provisioning containers, and volume mounts remained identical. Bash syntax, Biome, and offline systemd unit and calendar validation passed. The pull request workflow ran `dev/smoke-update-timer.sh` with a running systemd manager, covering installation, enabling, listing, execution and disablement of the timer; the job passed on [PR #32](https://github.com/Caetanoag/Axioma/actions/runs/47153945584/job/144422711905).

A previous public candidate, `ghcr.io/caetanoag/axioma@sha256:6f49b130c6574d59beb9aa9a48e238efe154e9788945f7562be0493c6eed44f2`, passed an anonymous pull on [GitHub Actions](https://github.com/Caetanoag/LaTeX-Editor/actions/runs/47151697041). A clean installation of that exact digest through the standalone Compose file passed on Linux amd64 with Docker Engine 29.10.0: creation, recreation persistence, login, project access and real PDF compilation, followed by the documented source-Compose backup and standalone restore. The tag workflow checks schema and PostgreSQL compatibility with the current stable release, verifies the upgrade, and produces a `compose.yaml` artifact pinned to the new digest for the release maintainer to attach.

[v1.0.0](https://github.com/Caetanoag/Axioma/releases/tag/v1.0.0) was published on 2026-12-03. The [release workflow](https://github.com/Caetanoag/Axioma/actions/runs/47187266743) verified the public candidate for the tagged commit, ran the upgrade smoke test, promoted the exact `1.0.0` tag and the stable `1.0` channel, and passed. Both tags point to `ghcr.io/caetanoag/axioma@sha256:c90b35368b5721ba58942286aae893083b6acd84a6758cf35dcf5be35a3caa8d` for Linux amd64. The release attaches a `compose.yaml` pinned to the same digest; an unauthenticated Docker client pulled the exact image, and the downloaded release asset matched the pinned Compose file. The repository `compose.yaml` now installs the same digest. The only known limitation is the missing dedicated screen-reader pass recorded in PR 37.

## v1.0.0 interface refinement

The specifications below follow the order in [ROADMAP.md](ROADMAP.md). Use the existing API contracts and database schema. Write regression tests before implementation, run `bun run check` before committing, and rebuild and include generated browser assets after frontend source changes.

## PR 29 — Identity and themes

- **Branch** `feature-ui-design-tokens` → `main`
- **Predecessor** [28](https://github.com/Caetanoag/Axioma/pull/32)

- **Objective and scope** — Define semantic tokens for surfaces, text, borders, focus, states, and LaTeX syntax. Use a 4 px spacing scale, subtle borders, Inter for the interface, and JetBrains Mono for code. Bundle the WOFF2 files and their licenses.
- **Acceptance and validation** — Apply light, dark, and system themes across all six pages. Default to the system theme, store explicit preferences locally, and put the selector in common headers and secondary editor actions. Check reloads, navigation, live system changes, and loading with external network requests blocked.
- **Risk** — Late theme initialization can flash the wrong colors. Different text metrics can move the cursor or the syntax overlay.
- **PR prompt** — “Define Axioma’s semantic CSS tokens, self-host Inter and JetBrains Mono, and apply a consistent theme preference across all existing pages. Preserve editor text and overlay alignment.”

### Verification results

The eight new theme regressions passed. All 73 frontend tests and 107 server tests passed with PostgreSQL initialized from the schema and real PDF compilation through `latexmk`. The build, strict TypeScript check, and Biome check passed. Biome reported existing server diagnostics. Chromium 158 verified all six pages with external requests blocked, including live system changes, explicit preferences across reloads and navigation, local font loading, and matching font metrics between the textarea and syntax spans. Fonts are from Inter v4.1 and JetBrains Mono v2.304.

## PR 30 — Shared components and interaction states

- **Branch** `feature-ui-component-states` → `main`
- **Predecessor** 29

- **Objective and scope** — Consolidate shared styles for buttons, links, inputs, tables, menus, tooltips, badges, dialogs, and feedback. Standardize focus, hover, disabled, loading, success, and error states. Reuse native controls and separate page and layout styles as they move out of components.css.
- **Acceptance and validation** — Open menus by keyboard, dismiss with Escape, and return focus to the trigger. Give dialogs accessible names and predictable initial focus. Name functional icons, hide decorative icons from accessibility APIs, and announce feedback with status or alert according to urgency. Test with the keyboard in both themes.
- **Risk** — New display rules can override hidden states. Global changes can affect controls that have not yet adopted the shared styles.
- **PR prompt** — “Consolidate shared interface styles and native interaction patterns. Verify accessible names, focus behavior, announcements, and hidden states without changing feature handlers.”

### Verification results

The three new component regression tests passed. The full frontend suite passed 76 tests. All 107 server tests passed with disposable PostgreSQL and real compilation through `latexmk`. The build, strict browser TypeScript check, and Biome check passed. Biome reported existing server diagnostics. Chromium 158 verified keyboard activation, Escape and focus restoration in the dashboard disclosure and four dialogs, hidden completions, decorative tree markers, and the authentication alert in light and dark modes.

## PR 31 — Dashboard, projects, and archive

- **Branch** `feature-ui-dashboard-navigation` → `main`
- **Predecessor** 30

- **Objective and scope** — Group All projects, workspaces, and Archived in compact navigation. Put Create project in the header when an eligible workspace is active. Use linked titles, row menus, and a selection toolbar. Preserve workspace scope and role-based visibility.
- **Acceptance and validation** — Distinguish loading, failure, a workspace without projects, and an installation without workspaces. Restore workspace actions after reload. Collapse navigation on narrow screens while keeping the title, selection, menu, and metadata accessible within each row. Test long names, mixed selection, archive, restore, permanent deletion, and focus after updates.
- **Risk** — A layout change can hide allowed actions, change the active workspace, or apply a bulk action to the wrong projects.
- **PR prompt** — “Refine dashboard navigation and project rows. Use linked titles, permission-aware row menus, and a bulk-action bar. Preserve workspace selection, archived operations, and focus after list updates.”

### Verification results

The two new dashboard regressions passed. The full frontend suite passed 78 tests. All 107 backend tests passed with disposable PostgreSQL and real PDF compilation through `latexmk`. The build, strict browser TypeScript check, and Biome passed with existing server diagnostics. Chromium 158 with the live API verified empty and failed lists, workspace restoration, owner and admin controls, direct and public access, keyboard menus, long names at 320, 375, and 768 px, mixed selection, archive, restore, permanent deletion and cancellation, and focus after list updates.

## PR 32 — Management, invitations, and sharing

- **Branch** `feature-ui-sharing-dialogs` → `main`
- **Predecessor** 31

- **Objective and scope** — Apply shared patterns to workspace, project, member, tag, invitation, sharing, owner-profile, and fork dialogs. Use visual confirmations for destructive actions, with default focus on the safe action and Escape to cancel.
- **Acceptance and validation** — Verify owners, admins, members, and users with direct grants. Preserve manual local-tag imports, expiration, link copying, ownership transfers, and the fork destination. Check errors, narrow forms, cancellation without mutation, and focus restoration to the opener or a logical fallback.
- **Risk** — An early request can cross the confirmation boundary. Dialog changes can discard drafts or expose actions to the wrong role.
- **PR prompt** — “Migrate management and sharing dialogs to the shared patterns. Preserve existing permissions, drafts, validation, and confirmation boundaries.”

### Verification results

The two new confirmation regressions passed. All 80 frontend tests and 107 backend tests passed with disposable PostgreSQL and real PDF compilation through `latexmk`. The browser build, strict TypeScript check, and Biome passed with existing server diagnostics. Chromium 158 at 320 px verified owner and admin controls, a read-only workspace member, a direct reader, confirmation and cancellation without a request, focus after closing or removing the opener, retained drafts after errors, tag import, invitation renewal and clipboard access, expiring project grants, fork destination, ownership transfer, archive, restore, and permanent deletion.

## PR 33 — Authentication, account, and invitation acceptance

- **Branch** `feature-ui-account-and-auth` → `main`
- **Predecessor** 32

- **Objective and scope** — Refine sign-in, registration, profile, sessions, invitation inbox, invitation acceptance, and account deletion. Give forms consistent titles, appropriate autocomplete, associated feedback, and a pending state that prevents duplicate submissions.
- **Acceptance and validation** — Verify sign-in, registration, return to an invitation, profile edits, session revocation, and account deletion at 320 px and wider. Keep the token in the fragment and preserve the referrer policy across sign-in and registration. Contain table scrolling in its component. Test invalid credentials, expired sessions and invitations, and focus recovery after errors.
- **Risk** — Authentication changes can lose the return destination, expose the invitation token, or leave no clear way to recover.
- **PR prompt** — “Refine authentication, account, session, and invitation screens. Preserve session handling and the invitation fragment across sign-in and registration, and verify recovery from errors on narrow screens.”

### Verification results

The four new authentication and invitation regressions passed. All 84 frontend and 107 backend tests passed with disposable PostgreSQL and real PDF compilation through `latexmk`. The browser build, strict TypeScript check, and Biome passed with existing server diagnostics. Chromium 158 at 320 px verified invalid credentials and validation focus, duplicate submissions, authentication and registration round trips with invitation fragments, no-referrer requests, expired invitations and sessions, account switching, profile editing, session revocation, invitation inbox acceptance, account deletion, and horizontal scrolling confined to table regions.

## PR 34 — Editor layout and panes

- **Branch** `feature-ui-editor-layout` → `main`
- **Predecessor** 33

- **Objective and scope** — At 1200 px and wider, show Files, Code, and PDF with collapsible side panes and pointer- and keyboard-adjustable dividers. From 768 to 1199 px, show Code and PDF with Files collapsible. Below 768 px, switch among Files, Code, and PDF, starting on Code when the project loads. Store pane widths locally and clamp them to available space.
- **Acceptance and validation** — Preserve drafts, selected files, and the last successful PDF across resizing, collapsing, and switching. Give separators accessible names and values and support arrow keys. Make Compile PDF primary, keep Save visible as a secondary action, keep History and Comments on the toolbar, and move Set as main and Delete file to the file menu. Test transitions with long project names and paths.
- **Risk** — Recreating the textarea or preview can lose state. Resizing can introduce nested scrolling or make a pane inaccessible.
- **PR prompt** — “Refine the editor toolbar and implement responsive, collapsible, keyboard-resizable panes. Preserve the live editor and PDF preview when switching views or resizing.”

### Verification results

The four new editor layout tests passed. All 88 frontend and 107 backend tests passed with disposable PostgreSQL and real PDF compilation through `latexmk`. The browser build, strict TypeScript check, and Biome passed with existing server diagnostics. Chromium 158 verified widths of 320, 767, 768, 1024, 1199, 1200, and 1440 px, keyboard and pointer resizing, width persistence and clamping, long names and paths, reader controls, file menu dismissal, focus recovery, and preservation of textarea identity, draft, selection, and the last PDF while switching and resizing panes.

## PR 35 — Writing, keyboard, and compilation

- **Branch** `feature-ui-editor-writing` → `main`
- **Predecessor** 34

- **Objective and scope** — Align font metrics, line height, and wrapping across the textarea, syntax highlight, and suggestion positioning. Improve tree focus and announce suggestions, pending edits, saves, and compilation. Distinguish compiling, success, failure, and a previous preview.
- **Acceptance and validation** — Keep Tab and Shift+Tab for indentation and snippets. Instruct users to press Escape then Tab to leave the editor. The first Escape closes open suggestions and the next Escape followed by Tab moves focus out. Test selection, paste, indentation, save shortcuts, read/write permissions, failed compilation with a previous PDF, and download.
- **Risk** — Typography changes can misalign the overlay or break snippets. Save shortcuts can trigger while a dialog is open.
- **PR prompt** — “Improve editor focus, syntax contrast, completions, and save/compile feedback. Provide a documented keyboard exit while preserving snippets and the last successful PDF.”

### Verification results

The three new writing regressions passed. All 91 frontend and 107 backend tests passed with disposable PostgreSQL and real PDF compilation through `latexmk`. The browser build, strict TypeScript check, and Biome passed with existing server diagnostics. Chromium 158 verified tree focus, Escape and Tab in both directions, snippet stops, indentation with a selection, real paste, equal editor and overlay scroll geometry, the modal save shortcut guard, reader access, and download of the previous PDF after a real LaTeX error.

## PR 36 — History and comments

- **Branch** `feature-ui-editor-dialogs` → `main`
- **Predecessor** 35

- **Objective and scope** — Refine history and comments in native dialogs. Give the history list, preview, note, and restore action clear hierarchy. Separate the discussion and composer, and limit reply indentation on narrow screens.
- **Acceptance and validation** — Test empty and populated history, version preview, restoration with a pending draft, permissions, and version creation limits. Check project, file, and line anchors, replies, resolution, reopening, and draft preservation. Verify keyboard, focus, and internal scrolling in both themes.
- **Risk** — Restoration can overwrite a draft without confirmation. Comment changes can lose the anchor or expose editing to read-only users.
- **PR prompt** — “Refine file history and project comments with the shared dialog patterns. Preserve permissions, anchors, draft safeguards, and version restoration behavior.”

### Verification results

The six new dialog regressions passed; all 97 frontend and 107 backend tests passed with disposable PostgreSQL and real PDF compilation through `latexmk`. The browser build, strict TypeScript check, and Biome passed with existing server diagnostics. Chromium 158 verified the empty and populated history list, version hierarchy, preview summary, restore confirmation with an unsaved draft, project/line anchors, draft preservation, replies, capped reply indentation at 320 px, resolution and reopening, internal scrolling, the dark theme, and reader restrictions.

## PR 37 — Visual validation and documentation

- **Branch** `feature-ui-v1-release-validation` → `main`
- **Predecessor** 36

- **Objective and scope** — Verify the integrated interface in a disposable Docker installation. Update the Portuguese README and replace old screenshots with fictitious data free of credentials and personal information. Cover login, registration, dashboard with and without projects, the editor with a PDF, and account, including both themes and narrow navigation.
- **Acceptance and validation** — Run `bun run check`, `bun run build`, `bun test src/public/test`, and `bun run test` with the API, PostgreSQL, and latexmk. Test Chromium at 320, 375, 768, 1024, and 1440 px, at 200% zoom, with keyboard and both themes. Check WCAG 2.2 AA contrast, visible unobstructed focus, target sizes, accessible names, announcements, and navigation. Record the screen reader, environment, flows tested, and gaps. [WCAG 2.2](https://www.w3.org/TR/WCAG22/)
- **Risk** — Static screenshots can hide state, permission, and focus regressions. Repeat registration, project creation, editing, real compilation, sharing and acceptance, history, comments, and archiving against persisted data.
- **PR prompt** — “Validate the complete pre-release UI in a disposable Docker installation. Record browser, keyboard, accessibility, and test results, then publish anonymized screenshots and update the Portuguese README.”

### Verification results

Validated on Arch Linux with Bun 1.4.3, Chromium 158.0.8127.36, Docker 29.10.0, PostgreSQL 18.7 and TeX Live through `latexmk`. `bun run check`, `bun run build`, the 98 frontend tests and the 107 backend tests passed. The `linux/amd64` image built successfully and both `dev/smoke-image.sh` and `dev/smoke-compose.sh` passed, covering the standalone installation, persistence after recreation, source installation, database backup and restore. Chromium exercised registration, login, workspace and project creation, editing, real PDF compilation, file history, comments, archiving and restoring, invitation acceptance and direct project sharing. Layouts were checked at 320, 375, 768, 1024 and 1440 px, plus 720 px as the effective 200% zoom of a 1440 px window, without horizontal overflow. Both themes passed contrast checks; keyboard focus stayed visible; controls exposed accessible names; navigation and live regions were present; target sizes reached 24 px after the compact controls were adjusted. Nine screenshots were regenerated with fictitious data. Gap: no dedicated screen reader was available in this environment, so accessibility relied on Chromium's accessibility tree, keyboard navigation and computed contrast; a final manual pass with NVDA or Orca is still recommended before publication.
