import { showProjectFork } from "./project-fork";
import { showProjectMembers } from "./project-members";
import { AuthService, requestMessage } from "./shared/auth";
import { hasValidSession } from "./shared/page-guard";
import { canForkProject, canManageProject } from "./shared/project-access";
import { workspaceActions } from "./shared/workspace-access";
import { showWorkspaceInvitations } from "./workspace-invitations";
import { showWorkspaceMembers } from "./workspace-members";
import { getWorkspaceTags, showWorkspaceTags } from "./workspace-tags-dialog";

type Workspace = {
	id: string;
	name: string;
	description: string | null;
	role?: string;
};

type Project = {
	id: string;
	workspace_id: string;
	title: string;
	description: string | null;
	visibility: "private" | "workspace" | "public";
	owner_id: string;
	updated_at: string;
	tags: ProjectTag[];
};

type ProjectTag = { title: string };
type ProjectDetail = Project & { effectiveRole: string };

type OwnerProfile = {
	username: string;
	display_name: string;
	bio: string | null;
	created_at: string;
	last_login_at: string | null;
};

const WORKSPACE_STORAGE_KEY = "currentWorkspaceId";
const authService = new AuthService();
let currentWorkspace: Workspace | undefined;
let workspaceNames = new Map<string, string>();
const sharedWorkspaceTags = new Map<string, string[]>();
let workspaceTagsRequest: AbortController | undefined;
let workspaceTagsStatus = "";

const projectsBody =
	document.querySelector<HTMLTableSectionElement>("#projects-body");
const workspaceList = document.querySelector<HTMLDivElement>("#workspace-list");
const allProjectsButton = document.querySelector<HTMLButtonElement>(
	"#all-projects-button",
);
const projectWorkspaceHeader = document.querySelector<HTMLTableCellElement>(
	"#project-workspace-header",
);
const projectsStatus = document.querySelector<HTMLElement>("#projects-status");
const workspacesMessage = document.querySelector<HTMLElement>(
	"#workspaces-message",
);
const dashboardMessage =
	document.querySelector<HTMLElement>("#dashboard-message");
const createWorkspaceButton = document.querySelector<HTMLButtonElement>(
	"#create-workspace-button",
);
const workspaceDialog =
	document.querySelector<HTMLDialogElement>("#workspace-dialog");
const createWorkspaceForm = document.querySelector<HTMLFormElement>(
	"#create-workspace-form",
);
const workspaceNameInput =
	document.querySelector<HTMLInputElement>("#workspace-name");
const workspaceDescriptionInput = document.querySelector<HTMLTextAreaElement>(
	"#workspace-description",
);
const workspaceTagsGroup = document.querySelector<HTMLElement>(
	"#workspace-selection-tags",
);
const workspaceTagsButton = document.querySelector<HTMLButtonElement>(
	"#workspace-tags-button",
);
const workspaceTagStatus = document.querySelector<HTMLElement>(
	"#workspace-selection-tags-status",
);
const workspaceSelectionChips = document.querySelector<HTMLElement>(
	"#workspace-selection-chips",
);
const workspaceDialogError = document.querySelector<HTMLElement>(
	"#workspace-dialog-error",
);
const cancelWorkspaceButton = document.querySelector<HTMLButtonElement>(
	"#cancel-workspace-button",
);
const submitWorkspaceButton = document.querySelector<HTMLButtonElement>(
	"#submit-workspace-button",
);
const createProjectButton = document.querySelector<HTMLButtonElement>(
	"#create-project-button",
);
const projectDialog =
	document.querySelector<HTMLDialogElement>("#project-dialog");
const createProjectForm = document.querySelector<HTMLFormElement>(
	"#create-project-form",
);
const projectTitleInput =
	document.querySelector<HTMLInputElement>("#project-title");
const projectDescriptionInput = document.querySelector<HTMLTextAreaElement>(
	"#project-description",
);
const projectVisibilitySelect = document.querySelector<HTMLSelectElement>(
	"#project-visibility",
);
const projectDialogError = document.querySelector<HTMLElement>(
	"#project-dialog-error",
);
const cancelProjectButton = document.querySelector<HTMLButtonElement>(
	"#cancel-project-button",
);
const submitProjectButton = document.querySelector<HTMLButtonElement>(
	"#submit-project-button",
);
const dashboardTitle = document.querySelector<HTMLElement>("#dashboard-title");
const archivedButton =
	document.querySelector<HTMLButtonElement>("#archived-button");
const selectionHeader =
	document.querySelector<HTMLTableCellElement>("#selection-header");
const selectionCard = document.querySelector<HTMLElement>("#selection-card");
const selectionCount = document.querySelector<HTMLElement>("#selection-count");
const editProjectButton = document.querySelector<HTMLButtonElement>(
	"#edit-project-button",
);
const forkProjectButton = document.querySelector<HTMLButtonElement>(
	"#fork-project-button",
);
const archiveProjectsButton = document.querySelector<HTMLButtonElement>(
	"#archive-projects-button",
);
const projectDialogTitle = document.querySelector<HTMLElement>(
	"#project-dialog-title",
);
const workspaceSelectionCard = document.querySelector<HTMLElement>(
	"#workspace-selection-card",
);
const workspaceSelectionName = document.querySelector<HTMLElement>(
	"#workspace-selection-name",
);
const workspaceInvitationsButton = document.querySelector<HTMLButtonElement>(
	"#workspace-invitations-button",
);
const workspaceMembersButton = document.querySelector<HTMLButtonElement>(
	"#workspace-members-button",
);
const editWorkspaceButton = document.querySelector<HTMLButtonElement>(
	"#edit-workspace-button",
);
const deleteWorkspaceButton = document.querySelector<HTMLButtonElement>(
	"#delete-workspace-button",
);
const workspaceDialogTitle = document.querySelector<HTMLElement>(
	"#workspace-dialog-title",
);

const selectedProjects = new Map<string, Project>();
const pendingArchiveActions = new Set<string>();
let selectedProjectDetail: ProjectDetail | undefined;
let projectDetailRequest: AbortController | undefined;
let projectListRequest = 0;
let currentUserId: string | undefined;
let archivingProjects = false;
let editingProjectId: string | null = null;
let selectedWorkspaceId: string | null = null;
let editingWorkspaceId: string | null = null;
let showArchived = false;

const renderTagChips = (
	container: HTMLElement,
	tags: string[],
	limit: number,
): void => {
	container.replaceChildren();
	for (const tag of tags.slice(0, limit)) {
		const chip = document.createElement("span");
		chip.className = "tag-chip";
		chip.textContent = tag;
		container.appendChild(chip);
	}
	const hiddenCount = tags.length - limit;
	if (hiddenCount > 0) {
		const more = document.createElement("span");
		more.className = "tag-chip tag-chip-more";
		more.textContent = `+${hiddenCount}`;
		more.title = `${hiddenCount} more tags`;
		container.appendChild(more);
	}
};

const refreshWorkspaceTags = (workspaceId: string): void => {
	const button = [...(workspaceList?.querySelectorAll("button") ?? [])].find(
		(item) => item.dataset.workspaceId === workspaceId,
	);
	const chips = button?.querySelector<HTMLElement>(".tag-chips");
	if (chips)
		renderTagChips(chips, sharedWorkspaceTags.get(workspaceId) ?? [], 3);
	updateSelectionCard();
};

const publishWorkspaceTags = (workspaceId: string, tags: string[]): void => {
	sharedWorkspaceTags.set(workspaceId, tags);
	if (currentWorkspace?.id === workspaceId) {
		workspaceTagsRequest?.abort();
		workspaceTagsStatus = "";
	}
	refreshWorkspaceTags(workspaceId);
};

const loadSelectedWorkspaceTags = async (): Promise<void> => {
	workspaceTagsRequest?.abort();
	const workspaceId = currentWorkspace?.id;
	workspaceTagsStatus = workspaceId ? "Loading shared tags…" : "";
	updateSelectionCard();
	if (!workspaceId) return;

	const request = new AbortController();
	workspaceTagsRequest = request;
	try {
		const titles = await getWorkspaceTags(workspaceId, request.signal);
		if (request.signal.aborted || currentWorkspace?.id !== workspaceId) return;
		publishWorkspaceTags(workspaceId, titles);
	} catch (error) {
		if (request.signal.aborted || currentWorkspace?.id !== workspaceId) return;
		sharedWorkspaceTags.delete(workspaceId);
		workspaceTagsStatus = requestMessage("Unable to load shared tags.", error);
		refreshWorkspaceTags(workspaceId);
	}
};

const showMessage = (message: string): void => {
	if (!dashboardMessage) return;
	dashboardMessage.textContent = message;
	dashboardMessage.classList.remove("hidden");
};

const clearMessage = (): void => {
	if (!dashboardMessage) return;
	dashboardMessage.textContent = "";
	dashboardMessage.classList.add("hidden");
};

const setDialogError = (element: HTMLElement | null, message: string): void => {
	if (!element) return;
	element.textContent = message;
	element.classList.toggle("hidden", message === "");
};

const ownsProject = (project: Project): boolean =>
	currentUserId === String(project.owner_id);

const canEditProject = ({ effectiveRole }: ProjectDetail): boolean =>
	canManageProject(effectiveRole);

const updateSelectionCard = (): void => {
	const count = selectedProjects.size;
	const hasProjects = count > 0;
	selectionCard?.classList.toggle("hidden", !hasProjects || showArchived);
	if (selectionCount) {
		selectionCount.textContent =
			count === 1 ? "1 project selected" : `${count} projects selected`;
	}
	if (editProjectButton)
		editProjectButton.disabled =
			!selectedProjectDetail || !canEditProject(selectedProjectDetail);
	if (forkProjectButton)
		forkProjectButton.disabled =
			!hasProjects ||
			showArchived ||
			!canForkProject(selectedProjectDetail?.effectiveRole);
	if (archiveProjectsButton)
		archiveProjectsButton.disabled =
			archivingProjects ||
			!Array.from(selectedProjects.values()).some(ownsProject);

	const showWorkspace =
		!showArchived &&
		!hasProjects &&
		selectedWorkspaceId !== null &&
		currentWorkspace?.id === selectedWorkspaceId;
	workspaceSelectionCard?.classList.toggle("hidden", !showWorkspace);
	const workspaceTags =
		showWorkspace && selectedWorkspaceId
			? (sharedWorkspaceTags.get(selectedWorkspaceId) ?? [])
			: [];
	workspaceTagsGroup?.classList.toggle(
		"hidden",
		!showWorkspace || (workspaceTags.length === 0 && !workspaceTagsStatus),
	);
	if (showWorkspace) {
		if (workspaceSelectionName)
			workspaceSelectionName.textContent = currentWorkspace?.name ?? "";
		if (workspaceTagStatus)
			workspaceTagStatus.textContent = workspaceTagsStatus;
		if (workspaceSelectionChips)
			renderTagChips(
				workspaceSelectionChips,
				workspaceTags,
				workspaceTags.length,
			);
	}
	const actions = workspaceActions(currentWorkspace?.role);
	workspaceInvitationsButton?.classList.toggle("hidden", !actions.inviteMember);
	if (editWorkspaceButton)
		editWorkspaceButton.disabled = !showWorkspace || !actions.edit;
	if (deleteWorkspaceButton)
		deleteWorkspaceButton.disabled = !showWorkspace || !actions.deleteWorkspace;
};

const clearSelection = (): void => {
	projectDetailRequest?.abort();
	selectedProjectDetail = undefined;
	selectedProjects.clear();
	updateSelectionCard();
};

const renderView = (): void => {
	const allProjects = currentWorkspace === undefined;
	if (selectionHeader) selectionHeader.hidden = showArchived;
	if (projectWorkspaceHeader) projectWorkspaceHeader.hidden = !allProjects;
	allProjectsButton?.setAttribute("aria-pressed", String(allProjects));
	for (const button of workspaceList?.querySelectorAll<HTMLButtonElement>(
		"button[data-workspace-id]",
	) ?? []) {
		button.setAttribute(
			"aria-pressed",
			String(button.dataset.workspaceId === currentWorkspace?.id),
		);
	}
	if (archivedButton) {
		archivedButton.textContent = showArchived ? "Back to projects" : "Archived";
		archivedButton.setAttribute("aria-pressed", String(showArchived));
	}
	createProjectButton?.classList.toggle(
		"hidden",
		showArchived || !workspaceActions(currentWorkspace?.role).createProject,
	);
	if (dashboardTitle) {
		const name = currentWorkspace?.name ?? "All projects";
		dashboardTitle.textContent = showArchived ? `Archived · ${name}` : name;
	}
	updateSelectionCard();
};

const apiFetch = async <T>(
	path: string,
	init: RequestInit = {},
): Promise<T> => {
	const response = await authService.fetchAuthenticated(path, init);
	if (response.status === 204) return undefined as T;
	return (await response.json()) as T;
};

const loadSelectedProjectDetail = async (): Promise<void> => {
	projectDetailRequest?.abort();
	selectedProjectDetail = undefined;
	updateSelectionCard();
	if (selectedProjects.size !== 1) return;

	const [project] = selectedProjects.values();
	const request = new AbortController();
	projectDetailRequest = request;
	try {
		const { project: detail } = await apiFetch<{ project: ProjectDetail }>(
			`/projects/${project.id}`,
			{ signal: request.signal },
		);
		if (request.signal.aborted) return;
		selectedProjectDetail = detail;
		updateSelectionCard();
	} catch (error) {
		if (!request.signal.aborted)
			showMessage(
				error instanceof Error
					? error.message
					: "Unable to load project permissions.",
			);
	}
};

const relativeTime = (isoDate: string): string => {
	const date = new Date(isoDate).getTime();
	if (Number.isNaN(date)) return "unknown";

	const seconds = Math.floor((Date.now() - date) / 1000);
	const minutes = Math.floor(seconds / 60);
	const hours = Math.floor(minutes / 60);
	const days = Math.floor(hours / 24);
	const years = Math.floor(days / 365.25);
	const rtf = new Intl.RelativeTimeFormat("en", { numeric: "auto" });

	if (Math.abs(years) > 0) return rtf.format(-years, "year");
	if (Math.abs(days) > 0) return rtf.format(-days, "day");
	if (Math.abs(hours) > 0) return rtf.format(-hours, "hour");
	if (Math.abs(minutes) > 0) return rtf.format(-minutes, "minute");
	return rtf.format(-seconds, "second");
};

const textCell = (text: string): HTMLTableCellElement => {
	const cell = document.createElement("td");
	cell.textContent = text;
	return cell;
};

const showOwnerProfile = (owner: OwnerProfile): void => {
	const dialog = document.querySelector<HTMLDialogElement>(
		"#owner-profile-dialog",
	);
	const username = document.querySelector<HTMLElement>(
		"#owner-profile-username",
	);
	const displayName = document.querySelector<HTMLElement>(
		"#owner-profile-display-name",
	);
	const bio = document.querySelector<HTMLElement>("#owner-profile-bio");
	const created = document.querySelector<HTMLElement>("#owner-profile-created");
	const lastLogin = document.querySelector<HTMLElement>(
		"#owner-profile-last-login",
	);
	if (
		!dialog ||
		dialog.open ||
		!username ||
		!displayName ||
		!bio ||
		!created ||
		!lastLogin
	)
		return;

	const format = new Intl.DateTimeFormat(undefined, {
		dateStyle: "medium",
		timeStyle: "short",
	});
	username.textContent = owner.username;
	displayName.textContent = owner.display_name || owner.username;
	bio.textContent = owner.bio?.trim() ? owner.bio : "No biography provided.";
	created.textContent = format.format(new Date(owner.created_at));
	lastLogin.textContent = owner.last_login_at
		? format.format(new Date(owner.last_login_at))
		: "Never";
	dialog.showModal();
};

const renderOwnerCell = (
	cell: HTMLTableCellElement,
	owner?: OwnerProfile,
): void => {
	if (!owner) {
		cell.textContent = "Profile unavailable";
		return;
	}

	const button = document.createElement("button");
	button.type = "button";
	button.className = "project-owner-button";
	button.textContent = owner.username;
	button.setAttribute("aria-haspopup", "dialog");
	button.setAttribute("aria-label", `View profile for ${owner.username}`);
	button.addEventListener("click", () => showOwnerProfile(owner));
	cell.replaceChildren(button);
};

const openProjectTagsDialog = async (
	project: Project,
	rowChips: HTMLElement,
): Promise<void> => {
	const dialog = document.querySelector<HTMLDialogElement>(
		"#project-tags-dialog",
	);
	if (!dialog || dialog.open) return;

	const form = dialog.querySelector<HTMLFormElement>("#project-tags-form");
	const title = dialog.querySelector<HTMLElement>("#project-tags-title");
	const status = dialog.querySelector<HTMLElement>("#project-tags-status");
	const list = dialog.querySelector<HTMLElement>("#project-tags-list");
	const entry = dialog.querySelector<HTMLElement>("#project-tag-entry");
	const input = dialog.querySelector<HTMLInputElement>("#project-tag-input");
	const add = dialog.querySelector<HTMLButtonElement>("#add-project-tag");
	const close = dialog.querySelector<HTMLButtonElement>("#close-project-tags");
	const save = dialog.querySelector<HTMLButtonElement>("#save-project-tags");
	const error = dialog.querySelector<HTMLElement>("#project-tags-error");
	if (
		!form ||
		!title ||
		!status ||
		!list ||
		!entry ||
		!input ||
		!add ||
		!close ||
		!save
	)
		return;
	const request = new AbortController();
	const { signal } = request;
	const projectPath = `/projects/${encodeURIComponent(project.id)}`;
	let titles: string[] = [];
	let canWrite = false;
	let saving = false;

	const renderTags = (): void => {
		status.textContent = titles.length === 0 ? "No project tags." : "";
		if (!canWrite) {
			renderTagChips(list, titles, titles.length);
			return;
		}

		list.replaceChildren();
		for (const [index, tag] of titles.entries()) {
			const remove = document.createElement("button");
			remove.type = "button";
			remove.className = "tag-chip";
			remove.textContent = `${tag} ×`;
			remove.setAttribute("aria-label", `Remove tag ${tag}`);
			remove.addEventListener("click", () => {
				titles.splice(index, 1);
				setDialogError(error, "");
				renderTags();
				input.focus();
			});
			list.appendChild(remove);
		}
	};

	const addTag = (): boolean => {
		const tag = input.value.trim();
		if (tag.length === 0 || tag.length > 50) {
			setDialogError(error, "Enter a tag with 1–50 characters.");
		} else if (
			titles.some((title) => title.toLowerCase() === tag.toLowerCase())
		) {
			setDialogError(error, "This tag is already in the list.");
		} else if (titles.length >= 20) {
			setDialogError(error, "A project can have up to 20 tags.");
		} else {
			titles.push(tag);
			input.value = "";
			setDialogError(error, "");
			renderTags();
			return true;
		}
		input.focus();
		return false;
	};

	title.textContent = `Tags for ${project.title}`;
	status.textContent = "Loading project tags…";
	list.replaceChildren();
	form.reset();
	entry.classList.add("hidden");
	save.classList.add("hidden");
	setDialogError(error, "");
	close.onclick = () => dialog.close();
	dialog.onclose = () => request.abort();
	dialog.oncancel = (event) => {
		if (saving) event.preventDefault();
	};
	add.onclick = () => {
		addTag();
		input.focus();
	};
	form.onsubmit = async (event) => {
		event.preventDefault();
		if (!canWrite || saving) return;
		if (input.value.trim() && !addTag()) return;

		saving = true;
		entry.inert = list.inert = true;
		save.disabled = close.disabled = true;
		setDialogError(error, "");
		try {
			const { tags } = await apiFetch<{ tags: ProjectTag[] }>(
				`${projectPath}/tags`,
				{
					method: "PUT",
					body: JSON.stringify({ tags: titles.map((title) => ({ title })) }),
					signal,
				},
			);
			const savedTitles = tags.map(({ title }) => title);
			renderTagChips(rowChips, savedTitles, savedTitles.length);
			dialog.close();
			showMessage("Project tags saved.");
		} catch (failure) {
			setDialogError(
				error,
				failure instanceof Error
					? failure.message
					: "Unable to save project tags.",
			);
		} finally {
			saving = false;
			entry.inert = list.inert = false;
			save.disabled = close.disabled = false;
		}
	};
	dialog.showModal();

	try {
		const [{ tags }, { project: detail }] = await Promise.all([
			apiFetch<{ tags: ProjectTag[] }>(`${projectPath}/tags`, { signal }),
			apiFetch<{ project: { effectiveRole: string } }>(projectPath, { signal }),
		]);
		if (signal.aborted || !dialog.open) return;
		titles = tags.map(({ title }) => title);
		canWrite = canManageProject(detail.effectiveRole);
		entry.classList.toggle("hidden", !canWrite);
		save.classList.toggle("hidden", !canWrite);
		renderTags();
	} catch (failure) {
		if (signal.aborted || !dialog.open) return;
		status.textContent = "";
		setDialogError(
			error,
			failure instanceof Error
				? failure.message
				: "Unable to load project tags.",
		);
	}
};

const loadProjects = async (): Promise<void> => {
	if (!projectsBody) return;
	const request = ++projectListRequest;
	const archived = showArchived;
	const workspace = currentWorkspace;

	clearMessage();
	clearSelection();
	projectsBody.replaceChildren();
	setDialogError(projectsStatus, "Loading projects…");

	try {
		const query = new URLSearchParams();
		if (workspace) query.set("workspaceId", workspace.id);
		if (archived) query.set("archived", "true");
		const path = query.size > 0 ? `/projects?${query}` : "/projects";
		const [{ projects }, userId] = await Promise.all([
			apiFetch<{ projects: Project[] }>(path),
			currentUserId ??
				apiFetch<{ user: { id: string | number } }>("/auth/me")
					.then(({ user }) => String(user.id))
					.catch(() => undefined),
		]);
		if (request !== projectListRequest) return;
		currentUserId = userId;
		if (projects.length === 0) {
			const projectType = archived ? "archived projects" : "projects";
			setDialogError(
				projectsStatus,
				workspace
					? `No ${projectType} in this workspace.`
					: `No accessible ${projectType}.`,
			);
			return;
		}

		const ownerCells = new Map<string, HTMLTableCellElement[]>();
		for (const project of projects) {
			const row = document.createElement("tr");

			if (!archived) {
				const checkboxCell = document.createElement("td");
				const checkbox = document.createElement("input");
				checkbox.type = "checkbox";
				checkbox.className = "table-checkbox";
				checkbox.dataset.projectId = project.id;
				checkbox.setAttribute("aria-label", `Select ${project.title}`);
				checkbox.addEventListener("change", () => {
					if (checkbox.checked) selectedProjects.set(project.id, project);
					else selectedProjects.delete(project.id);
					void loadSelectedProjectDetail();
				});
				checkboxCell.appendChild(checkbox);
				row.appendChild(checkboxCell);
			}

			const titleCell = textCell(project.title);
			const chips = document.createElement("div");
			chips.className = "tag-chips project-tag-chips";
			const titles = project.tags.map(({ title }) => title);
			renderTagChips(chips, titles, titles.length);
			titleCell.appendChild(chips);
			row.appendChild(titleCell);
			if (!workspace)
				row.appendChild(
					textCell(
						workspaceNames.get(String(project.workspace_id)) ??
							`Workspace #${project.workspace_id}`,
					),
				);
			const ownerCell = textCell("Loading profile…");
			const cells = ownerCells.get(project.owner_id);
			if (cells) cells.push(ownerCell);
			else ownerCells.set(project.owner_id, [ownerCell]);
			row.appendChild(ownerCell);
			row.appendChild(textCell(relativeTime(project.updated_at)));

			const actionsCell = document.createElement("td");
			if (archived && ownsProject(project)) {
				actionsCell.classList.add("project-row-actions");
				const restoreButton = document.createElement("button");
				restoreButton.type = "button";
				restoreButton.textContent = "Restore";
				restoreButton.setAttribute("aria-label", `Restore ${project.title}`);
				restoreButton.disabled = pendingArchiveActions.has(project.id);
				restoreButton.addEventListener("click", () => {
					void updateArchivedProject(project, actionsCell, "restore");
				});

				const purgeButton = document.createElement("button");
				purgeButton.type = "button";
				purgeButton.className = "account-button account-button-danger";
				purgeButton.textContent = "Delete permanently";
				purgeButton.setAttribute(
					"aria-label",
					`Permanently delete ${project.title}`,
				);
				purgeButton.disabled = pendingArchiveActions.has(project.id);
				purgeButton.addEventListener("click", () => {
					void updateArchivedProject(project, actionsCell, "delete");
				});
				actionsCell.append(restoreButton, purgeButton);
			} else if (!archived) {
				actionsCell.classList.add("project-row-actions");
				const editorLink = document.createElement("a");
				editorLink.className = "project-open-link";
				editorLink.href = `./editor.html?projectId=${encodeURIComponent(project.id)}`;
				editorLink.textContent = "Open";
				editorLink.setAttribute(
					"aria-label",
					`Open ${project.title} in the editor`,
				);
				actionsCell.appendChild(editorLink);
				const tagsButton = document.createElement("button");
				tagsButton.type = "button";
				tagsButton.textContent = "Tags";
				tagsButton.setAttribute("aria-label", `Tags for ${project.title}`);
				tagsButton.addEventListener("click", () => {
					void openProjectTagsDialog(project, chips);
				});
				actionsCell.appendChild(tagsButton);
				if (ownsProject(project)) {
					const shareButton = document.createElement("button");
					shareButton.type = "button";
					shareButton.textContent = "Share";
					shareButton.setAttribute("aria-label", `Share ${project.title}`);
					shareButton.addEventListener("click", () =>
						showProjectMembers(project),
					);
					actionsCell.appendChild(shareButton);
				}
			}
			row.appendChild(actionsCell);

			projectsBody.appendChild(row);
		}
		setDialogError(projectsStatus, "");
		if (currentUserId === undefined)
			showMessage(
				"Unable to verify project ownership. Reload to enable archive and restore for your projects.",
			);
		for (const [id, cells] of ownerCells) {
			void apiFetch<{ user: OwnerProfile }>(`/users/${encodeURIComponent(id)}`)
				.then(({ user }) => {
					if (request === projectListRequest)
						for (const cell of cells) renderOwnerCell(cell, user);
				})
				.catch(() => {
					if (request === projectListRequest)
						for (const cell of cells) renderOwnerCell(cell);
				});
		}
	} catch (error) {
		if (request !== projectListRequest) return;
		setDialogError(
			projectsStatus,
			requestMessage(
				archived
					? "Unable to load archived projects."
					: "Unable to load projects.",
				error,
			),
		);
	}
};

const updateArchivedProject = async (
	project: Project,
	actions: HTMLTableCellElement,
	operation: "restore" | "delete",
): Promise<void> => {
	if (
		!showArchived ||
		!ownsProject(project) ||
		pendingArchiveActions.has(project.id)
	)
		return;

	const removing = operation === "delete";
	const confirmation = removing
		? `Permanently delete "${project.title}"? This permanently removes its files, comments, and revision history.`
		: `Restore "${project.title}"?`;
	if (!window.confirm(confirmation)) return;

	pendingArchiveActions.add(project.id);
	for (const button of actions.querySelectorAll("button"))
		button.disabled = true;
	let message = removing
		? `Permanently deleted "${project.title}".`
		: `Restored "${project.title}".`;

	try {
		const path = `/projects/${project.id}`;
		if (removing) {
			await apiFetch<void>(`${path}/permanent`, {
				method: "DELETE",
				body: JSON.stringify({ confirm: true }),
			});
		} else {
			await apiFetch(`${path}/restore`, { method: "POST" });
		}
	} catch (error) {
		const action = removing ? "permanently delete" : "restore";
		message = requestMessage(`Unable to ${action} "${project.title}".`, error);
	} finally {
		pendingArchiveActions.delete(project.id);
	}

	await loadProjects();
	showMessage(message);
};

const renderWorkspaceButtons = (workspaces: Workspace[]): void => {
	if (!workspaceList) return;

	workspaceList.replaceChildren();
	for (const workspace of workspaces) {
		const button = document.createElement("button");
		button.type = "button";
		button.dataset.workspaceId = workspace.id;
		button.setAttribute("aria-label", workspace.name);

		const name = document.createElement("span");
		name.className = "workspace-name";
		name.textContent = workspace.name;
		button.appendChild(name);

		const chips = document.createElement("div");
		chips.className = "tag-chips";
		chips.setAttribute("aria-hidden", "true");
		renderTagChips(chips, sharedWorkspaceTags.get(workspace.id) ?? [], 3);
		button.appendChild(chips);

		button.addEventListener("click", () => {
			currentWorkspace = workspace;
			selectedWorkspaceId = workspace.id;
			localStorage.setItem(WORKSPACE_STORAGE_KEY, String(workspace.id));
			renderView();
			void loadSelectedWorkspaceTags();
			void loadProjects();
		});
		workspaceList.appendChild(button);
	}
};

const loadWorkspaces = async (preferredId?: string): Promise<void> => {
	setDialogError(workspacesMessage, "");
	try {
		const { workspaces } = await apiFetch<{ workspaces: Workspace[] }>(
			"/workspaces",
		);
		const storedId = preferredId ?? localStorage.getItem(WORKSPACE_STORAGE_KEY);
		currentWorkspace = workspaces.find(
			(workspace) => workspace.id === storedId,
		);
		if (currentWorkspace)
			localStorage.setItem(WORKSPACE_STORAGE_KEY, currentWorkspace.id);
		else localStorage.removeItem(WORKSPACE_STORAGE_KEY);
		if (selectedWorkspaceId !== currentWorkspace?.id)
			selectedWorkspaceId = null;
		workspaceNames = new Map(workspaces.map(({ id, name }) => [id, name]));
		for (const id of sharedWorkspaceTags.keys()) {
			if (!workspaceNames.has(id)) sharedWorkspaceTags.delete(id);
		}
		renderWorkspaceButtons(workspaces);
	} catch (error) {
		setDialogError(
			workspacesMessage,
			requestMessage("Unable to load workspaces.", error),
		);
	}
	renderView();
	void loadSelectedWorkspaceTags();
	await loadProjects();
};

allProjectsButton?.addEventListener("click", () => {
	currentWorkspace = undefined;
	selectedWorkspaceId = null;
	localStorage.removeItem(WORKSPACE_STORAGE_KEY);
	renderView();
	void loadSelectedWorkspaceTags();
	void loadProjects();
});

const createWorkspace = async (
	name: string,
	description: string,
): Promise<Workspace> => {
	const { workspace } = await apiFetch<{ workspace: Workspace }>(
		"/workspaces",
		{
			method: "POST",
			body: JSON.stringify({
				name,
				description: description === "" ? null : description,
			}),
		},
	);
	return workspace;
};

const resetWorkspaceDialog = (): void => {
	editingWorkspaceId = null;
	if (workspaceDialogTitle)
		workspaceDialogTitle.textContent = "Create Workspace";
	if (submitWorkspaceButton) submitWorkspaceButton.textContent = "Create";
	setDialogError(workspaceDialogError, "");
	createWorkspaceForm?.reset();
};

createWorkspaceButton?.addEventListener("click", () => {
	resetWorkspaceDialog();
	workspaceDialog?.showModal();
	workspaceNameInput?.focus();
});

cancelWorkspaceButton?.addEventListener("click", () =>
	workspaceDialog?.close(),
);

const openEditWorkspaceDialog = async (workspaceId: string): Promise<void> => {
	resetWorkspaceDialog();
	if (submitWorkspaceButton) submitWorkspaceButton.disabled = true;
	try {
		const { workspace } = await apiFetch<{ workspace: Workspace }>(
			`/workspaces/${workspaceId}`,
		);
		editingWorkspaceId = workspaceId;
		if (workspaceDialogTitle)
			workspaceDialogTitle.textContent = "Edit Workspace";
		if (submitWorkspaceButton) submitWorkspaceButton.textContent = "Save";
		if (workspaceNameInput) workspaceNameInput.value = workspace.name;
		if (workspaceDescriptionInput)
			workspaceDescriptionInput.value = workspace.description ?? "";
		workspaceDialog?.showModal();
		workspaceNameInput?.focus();
	} catch (error) {
		showMessage(requestMessage("Unable to load workspace.", error));
	} finally {
		if (submitWorkspaceButton) submitWorkspaceButton.disabled = false;
	}
};

workspaceInvitationsButton?.addEventListener("click", () => {
	const workspace = currentWorkspace;
	if (
		!workspace ||
		workspace.id !== selectedWorkspaceId ||
		!workspaceActions(workspace.role).inviteMember
	)
		return;
	showWorkspaceInvitations(workspace);
});

workspaceMembersButton?.addEventListener("click", () => {
	const workspace = currentWorkspace;
	if (!workspace || workspace.id !== selectedWorkspaceId) return;
	showWorkspaceMembers(workspace, currentUserId, () =>
		loadWorkspaces(workspace.id),
	);
});

workspaceTagsButton?.addEventListener("click", () => {
	const workspace = currentWorkspace;
	if (!workspace || workspace.id !== selectedWorkspaceId) return;
	showWorkspaceTags(workspace, publishWorkspaceTags);
});

editWorkspaceButton?.addEventListener("click", () => {
	if (!selectedWorkspaceId || editWorkspaceButton.disabled) return;
	void openEditWorkspaceDialog(selectedWorkspaceId);
});

deleteWorkspaceButton?.addEventListener("click", () => {
	const workspaceId = selectedWorkspaceId;
	if (
		!workspaceId ||
		currentWorkspace?.id !== workspaceId ||
		deleteWorkspaceButton.disabled
	)
		return;
	if (!window.confirm(`Delete workspace "${currentWorkspace.name}"?`)) return;

	void (async () => {
		try {
			await apiFetch<void>(`/workspaces/${workspaceId}`, {
				method: "DELETE",
			});
			sharedWorkspaceTags.delete(workspaceId);
			if (localStorage.getItem(WORKSPACE_STORAGE_KEY) === workspaceId) {
				localStorage.removeItem(WORKSPACE_STORAGE_KEY);
			}
			if (currentWorkspace?.id === workspaceId) {
				selectedWorkspaceId = null;
				currentWorkspace = undefined;
			}
			clearSelection();
			await loadWorkspaces();
		} catch (error) {
			showMessage(requestMessage("Unable to delete workspace.", error));
		}
	})();
});

createWorkspaceForm?.addEventListener("submit", async (event) => {
	event.preventDefault();
	if (submitWorkspaceButton?.disabled) return;
	const name = workspaceNameInput?.value.trim() ?? "";
	if (!name) {
		setDialogError(workspaceDialogError, "Name is required.");
		return;
	}

	const description = workspaceDescriptionInput?.value.trim() ?? "";
	const payload = {
		name,
		description: description === "" ? null : description,
	};
	const wasCreating = editingWorkspaceId === null;
	if (submitWorkspaceButton) submitWorkspaceButton.disabled = true;
	try {
		const workspace = editingWorkspaceId
			? (
					await apiFetch<{ workspace: Workspace }>(
						`/workspaces/${editingWorkspaceId}`,
						{ method: "PATCH", body: JSON.stringify(payload) },
					)
				).workspace
			: await createWorkspace(name, description);
		workspaceDialog?.close();
		selectedWorkspaceId = workspace.id;
		await loadWorkspaces(workspace.id);
	} catch (error) {
		setDialogError(
			workspaceDialogError,
			requestMessage(
				wasCreating
					? "Unable to create workspace."
					: "Unable to update workspace.",
				error,
			),
		);
	} finally {
		if (submitWorkspaceButton) submitWorkspaceButton.disabled = false;
	}
});

const resetProjectDialog = (): void => {
	editingProjectId = null;
	if (projectDialogTitle) projectDialogTitle.textContent = "Create Project";
	if (submitProjectButton) submitProjectButton.textContent = "Create";
	setDialogError(projectDialogError, "");
	createProjectForm?.reset();
};

createProjectButton?.addEventListener("click", () => {
	if (showArchived || !workspaceActions(currentWorkspace?.role).createProject)
		return;

	resetProjectDialog();
	projectDialog?.showModal();
	projectTitleInput?.focus();
});

cancelProjectButton?.addEventListener("click", () => projectDialog?.close());

forkProjectButton?.addEventListener("click", () => {
	const project = selectedProjectDetail;
	if (!project || forkProjectButton.disabled) return;
	showProjectFork(project);
});

editProjectButton?.addEventListener("click", () => {
	const project = selectedProjectDetail;
	if (!project || !canEditProject(project)) return;

	resetProjectDialog();
	editingProjectId = project.id;
	if (projectDialogTitle) projectDialogTitle.textContent = "Edit Project";
	if (submitProjectButton) submitProjectButton.textContent = "Save";
	if (projectTitleInput) projectTitleInput.value = project.title;
	if (projectDescriptionInput)
		projectDescriptionInput.value = project.description ?? "";
	if (projectVisibilitySelect)
		projectVisibilitySelect.value = project.visibility;
	projectDialog?.showModal();
	projectTitleInput?.focus();
});

archivedButton?.addEventListener("click", () => {
	showArchived = !showArchived;
	renderView();
	void loadProjects();
});

archiveProjectsButton?.addEventListener("click", async () => {
	const projects = [...selectedProjects.values()].filter(ownsProject);
	if (archivingProjects || projects.length === 0) return;

	const label =
		projects.length === 1
			? `"${projects[0].title}"`
			: `${projects.length} projects`;
	const skipped = selectedProjects.size - projects.length;
	const scope =
		skipped > 0
			? ` Only projects you own will be archived. Other selected projects: ${skipped}.`
			: "";
	if (!window.confirm(`Archive ${label}?${scope}`)) return;

	archivingProjects = true;
	updateSelectionCard();
	const results = await Promise.allSettled(
		projects.map((project) =>
			apiFetch<void>(`/projects/${project.id}`, { method: "DELETE" }),
		),
	);
	await loadProjects();
	archivingProjects = false;
	updateSelectionCard();

	const failures = results.flatMap((result, index) => {
		if (result.status === "fulfilled") return [];
		const reason =
			result.reason instanceof Error
				? result.reason.message
				: "Request failed.";
		return [`Failed to archive "${projects[index].title}": ${reason}`];
	});
	const archived = projects.length - failures.length;
	showMessage(
		[
			`Archived ${archived} of ${projects.length} ${projects.length === 1 ? "project" : "projects"}.`,
			...failures,
		].join(" "),
	);
});

createProjectForm?.addEventListener("submit", async (event) => {
	event.preventDefault();
	if (
		!editingProjectId &&
		(showArchived || !workspaceActions(currentWorkspace?.role).createProject)
	)
		return;

	const title = projectTitleInput?.value.trim() ?? "";
	if (!title) {
		setDialogError(projectDialogError, "Title is required.");
		return;
	}

	const description = projectDescriptionInput?.value.trim() ?? "";
	const payload = {
		title,
		description: description === "" ? null : description,
		visibility: projectVisibilitySelect?.value ?? "private",
	};

	if (submitProjectButton) submitProjectButton.disabled = true;
	try {
		if (editingProjectId) {
			await apiFetch<void>(`/projects/${editingProjectId}`, {
				method: "PATCH",
				body: JSON.stringify(payload),
			});
		} else if (currentWorkspace) {
			await apiFetch("/projects", {
				method: "POST",
				body: JSON.stringify({
					workspaceId: currentWorkspace.id,
					...payload,
				}),
			});
		}
		projectDialog?.close();
		clearSelection();
		await loadProjects();
	} catch (error) {
		setDialogError(
			projectDialogError,
			requestMessage(
				editingProjectId
					? "Unable to update project."
					: "Unable to create project.",
				error,
			),
		);
	} finally {
		if (submitProjectButton) submitProjectButton.disabled = false;
	}
});

renderView();

if (hasValidSession() && projectsBody) {
	setDialogError(projectsStatus, "Loading projects…");
	void loadWorkspaces();
}
