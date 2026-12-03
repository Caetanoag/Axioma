import { showProjectFork } from "./project-fork";
import { showProjectMembers } from "./project-members";
import { AuthService, requestMessage } from "./shared/auth";
import {
	emptyProjectListMessage,
	projectRowActions,
} from "./shared/dashboard-view";
import {
	confirmManagementAction,
	showManagementDialog,
} from "./shared/management-dialog";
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

const projectRows = document.querySelector<HTMLUListElement>("#project-rows");
const navigationToggle = document.querySelector<HTMLButtonElement>(
	"#dashboard-menu-toggle",
);
const emptyCreateWorkspaceButton = document.querySelector<HTMLButtonElement>(
	"#empty-create-workspace-button",
);
const workspaceList = document.querySelector<HTMLDivElement>("#workspace-list");
const allProjectsButton = document.querySelector<HTMLButtonElement>(
	"#all-projects-button",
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
const selectionCard = document.querySelector<HTMLElement>("#selection-card");
const selectionCount = document.querySelector<HTMLElement>("#selection-count");
const archiveProjectsButton = document.querySelector<HTMLButtonElement>(
	"#archive-projects-button",
);
const projectDialogTitle = document.querySelector<HTMLElement>(
	"#project-dialog-title",
);
const workspaceSelectionCard = document.querySelector<HTMLElement>(
	"#workspace-selection-card",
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
let hasWorkspaces: boolean | undefined;
let projectListRequest = 0;
let currentUserId: string | undefined;
let archivingProjects = false;
let deletingWorkspace = false;
let editingProjectId: string | null = null;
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
};

const clearMessage = (): void => {
	if (!dashboardMessage) return;
	dashboardMessage.textContent = "";
};

const setDialogError = (element: HTMLElement | null, message: string): void => {
	if (!element) return;
	element.textContent = message;
};

const ownsProject = (project: Project): boolean =>
	currentUserId === String(project.owner_id);

const updateSelectionCard = (): void => {
	const count = selectedProjects.size;
	const hasProjects = count > 0;
	selectionCard?.classList.toggle("hidden", !hasProjects || showArchived);
	if (selectionCount) {
		selectionCount.textContent =
			count === 1 ? "1 project selected" : `${count} projects selected`;
	}
	if (archiveProjectsButton)
		archiveProjectsButton.disabled =
			archivingProjects ||
			!Array.from(selectedProjects.values()).some(ownsProject);

	const showWorkspace =
		!showArchived && !hasProjects && currentWorkspace !== undefined;
	workspaceSelectionCard?.classList.toggle("hidden", !showWorkspace);
	const workspaceTags =
		showWorkspace && currentWorkspace
			? (sharedWorkspaceTags.get(currentWorkspace.id) ?? [])
			: [];
	workspaceTagsGroup?.classList.toggle(
		"hidden",
		!showWorkspace || (workspaceTags.length === 0 && !workspaceTagsStatus),
	);
	if (showWorkspace) {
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
		deleteWorkspaceButton.disabled =
			deletingWorkspace || !showWorkspace || !actions.deleteWorkspace;
};

const clearSelection = (): void => {
	selectedProjects.clear();
	updateSelectionCard();
};

const renderView = (): void => {
	const allProjects = currentWorkspace === undefined;
	allProjectsButton?.setAttribute(
		"aria-pressed",
		String(allProjects && !showArchived),
	);
	projectRows?.setAttribute(
		"aria-label",
		showArchived ? "Archived projects" : "Projects",
	);
	for (const button of workspaceList?.querySelectorAll<HTMLButtonElement>(
		"button[data-workspace-id]",
	) ?? []) {
		button.setAttribute(
			"aria-pressed",
			String(button.dataset.workspaceId === currentWorkspace?.id),
		);
	}
	if (archivedButton) {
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
	showManagementDialog(dialog);
};

const renderOwnerCell = (cell: HTMLElement, owner?: OwnerProfile): void => {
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
	dialog.onclose = () => {
		if (!dialog.open) request.abort();
	};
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
	showManagementDialog(dialog);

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

type ProjectFocus = { id?: string; index: number; selector: string };

const captureProjectFocus = (): ProjectFocus | undefined => {
	const active = document.activeElement;
	if (!(active instanceof HTMLElement) || !projectRows) return;
	const rows = [...projectRows.children];
	const ownRow = active.closest<HTMLElement>("[data-project-row]");
	const row =
		ownRow ??
		(selectionCard?.contains(active)
			? rows.find((item) =>
					selectedProjects.has(item.getAttribute("data-project-row") ?? ""),
				)
			: undefined);
	if (!row && active !== emptyCreateWorkspaceButton) return;
	const selector = active.matches(".table-checkbox")
		? ".table-checkbox"
		: active.closest(".action-menu")
			? "summary"
			: ".project-title";
	return {
		id: row?.getAttribute("data-project-row") ?? undefined,
		index: row ? rows.indexOf(row) : 0,
		selector,
	};
};

const restoreProjectFocus = (focus: ProjectFocus | undefined): void => {
	if (!focus || document.activeElement !== document.body || !projectRows)
		return;
	const rows = [...projectRows.children];
	const row =
		rows.find((item) => item.getAttribute("data-project-row") === focus.id) ??
		rows[Math.max(0, Math.min(focus.index, rows.length - 1))];
	const destination =
		row?.querySelector<HTMLElement>(focus.selector) ??
		row?.querySelector<HTMLElement>(
			"summary, a.project-title, .project-title[tabindex]",
		);
	(destination ?? dashboardTitle)?.focus();
};

const addProjectMetadata = (
	metadata: HTMLElement,
	label: string,
	value: string | HTMLElement,
): HTMLElement => {
	const group = document.createElement("div");
	const term = document.createElement("dt");
	term.textContent = label;
	const description = document.createElement("dd");
	description.append(value);
	group.append(term, description);
	metadata.append(group);
	return description;
};

projectRows?.addEventListener(
	"toggle",
	(event) => {
		const opened = event.target;
		if (!(opened instanceof HTMLDetailsElement) || !opened.open) return;
		for (const menu of projectRows.querySelectorAll<HTMLDetailsElement>(
			".project-menu[open]",
		)) {
			if (menu !== opened) menu.open = false;
		}
	},
	true,
);

const projectApiPath = (id: string): string =>
	`/projects/${encodeURIComponent(id)}`;

const renderProjectMenu = (
	project: Project,
	chips: HTMLElement,
	archived: boolean,
): HTMLDetailsElement | undefined => {
	const actions = projectRowActions(
		String(project.owner_id),
		currentUserId,
		archived,
	);
	if (actions.length === 0) return;

	const menu = document.createElement("details");
	menu.className = "action-menu project-menu";
	const trigger = document.createElement("summary");
	trigger.className = "button";
	trigger.textContent = "Actions";
	trigger.setAttribute("aria-label", `Actions for ${project.title}`);
	const items = document.createElement("div");
	items.className = "action-menu-items";
	menu.append(trigger, items);

	const addAction = (
		label: string,
		action: () => void,
		danger = false,
	): void => {
		const button = document.createElement("button");
		button.type = "button";
		button.textContent = label;
		if (danger) button.classList.add("button-danger");
		button.disabled = pendingArchiveActions.has(project.id);
		button.addEventListener("click", () => {
			menu.open = false;
			trigger.focus();
			action();
		});
		items.append(button);
	};

	const edit = async (): Promise<void> => {
		try {
			const { project: detail } = await apiFetch<{ project: ProjectDetail }>(
				projectApiPath(project.id),
			);
			if (!menu.isConnected) return;
			if (canManageProject(detail.effectiveRole)) showEditProject(detail);
			else showMessage("You no longer have permission to edit this project.");
		} catch (error) {
			if (menu.isConnected)
				showMessage(requestMessage("Unable to load project.", error));
		}
	};

	for (const action of actions) {
		switch (action) {
			case "edit":
				addAction("Edit", () => void edit());
				break;
			case "tags":
				addAction("Tags", () => void openProjectTagsDialog(project, chips));
				break;
			case "share":
				addAction("Share", () => showProjectMembers(project));
				break;
			case "fork":
				addAction("Fork", () => showProjectFork(project));
				break;
			case "archive":
				addAction("Archive", () => void archiveProjects([project]));
				break;
			case "restore":
				addAction(
					"Restore",
					() => void updateArchivedProject(project, items, "restore"),
				);
				break;
			case "delete":
				addAction(
					"Delete permanently",
					() => void updateArchivedProject(project, items, "delete"),
					true,
				);
				break;
		}
	}

	if (!archived && !ownsProject(project)) {
		const status = document.createElement("span");
		status.className = "form-help";
		status.setAttribute("role", "status");
		items.append(status);
		let checking = false;
		let checked = false;
		menu.addEventListener("toggle", async () => {
			if (!menu.open || checking || checked) return;
			checking = true;
			status.textContent = "Checking project access…";
			try {
				const { project: detail } = await apiFetch<{ project: ProjectDetail }>(
					projectApiPath(project.id),
				);
				if (canForkProject(detail.effectiveRole))
					addAction("Fork", () => showProjectFork(project));
				checked = true;
				status.remove();
			} catch (error) {
				status.textContent = requestMessage(
					"Unable to check project access.",
					error,
				);
			} finally {
				checking = false;
			}
		});
	}

	return menu;
};

const renderProjectRow = (
	project: Project,
	archived: boolean,
	includeWorkspace: boolean,
	ownerCells: Map<string, HTMLElement[]>,
): HTMLLIElement => {
	const row = document.createElement("li");
	row.className = "project-row";
	row.dataset.projectRow = project.id;
	if (!archived) {
		const checkbox = document.createElement("input");
		checkbox.type = "checkbox";
		checkbox.className = "table-checkbox";
		checkbox.dataset.projectId = project.id;
		checkbox.setAttribute("aria-label", `Select ${project.title}`);
		checkbox.addEventListener("change", () => {
			if (checkbox.checked) selectedProjects.set(project.id, project);
			else selectedProjects.delete(project.id);
			updateSelectionCard();
		});
		row.append(checkbox);
	}

	const name = document.createElement("div");
	name.className = "project-name";
	const heading = document.createElement("h2");
	const title = archived
		? document.createElement("span")
		: document.createElement("a");
	title.className = archived
		? "project-title"
		: "project-title project-open-link";
	title.textContent = project.title;
	if (title instanceof HTMLAnchorElement)
		title.href = `./editor.html?projectId=${encodeURIComponent(project.id)}`;
	else title.tabIndex = -1;
	heading.append(title);
	const chips = document.createElement("div");
	chips.className = "tag-chips project-tag-chips";
	const titles = project.tags.map(({ title }) => title);
	renderTagChips(chips, titles, titles.length);
	name.append(heading, chips);
	row.append(name);

	const metadata = document.createElement("dl");
	metadata.className = "project-metadata";
	if (includeWorkspace)
		addProjectMetadata(
			metadata,
			"Workspace",
			workspaceNames.get(String(project.workspace_id)) ??
				`Workspace #${project.workspace_id}`,
		);
	const owner = addProjectMetadata(metadata, "Owner", "Loading profile…");
	const ownerId = String(project.owner_id);
	const cells = ownerCells.get(ownerId);
	if (cells) cells.push(owner);
	else ownerCells.set(ownerId, [owner]);
	const modified = document.createElement("time");
	modified.dateTime = project.updated_at;
	modified.textContent = relativeTime(project.updated_at);
	addProjectMetadata(metadata, "Updated", modified);
	row.append(metadata);

	const menu = renderProjectMenu(project, chips, archived);
	if (menu) row.append(menu);
	return row;
};

const showProjectsStatus = (message: string, loading = false): void => {
	if (!projectsStatus) return;
	projectsStatus.dataset.state = loading ? "loading" : "";
	projectsStatus.textContent = message;
};

const loadProjects = async (focus = captureProjectFocus()): Promise<void> => {
	if (!projectRows) return;
	const request = ++projectListRequest;
	const archived = showArchived;
	const workspace = currentWorkspace;

	clearMessage();
	clearSelection();
	projectRows.replaceChildren();
	if (emptyCreateWorkspaceButton) emptyCreateWorkspaceButton.hidden = true;
	showProjectsStatus("Loading projects…", true);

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
			showProjectsStatus(
				emptyProjectListMessage(archived, workspace?.name, hasWorkspaces),
			);
			if (emptyCreateWorkspaceButton)
				emptyCreateWorkspaceButton.hidden =
					archived || workspace !== undefined || hasWorkspaces !== false;
			return;
		}

		const ownerCells = new Map<string, HTMLElement[]>();
		for (const project of projects)
			projectRows.append(
				renderProjectRow(project, archived, !workspace, ownerCells),
			);
		showProjectsStatus("");
		if (currentUserId === undefined)
			showMessage(
				"Unable to verify project ownership. Reload to manage your projects.",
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
		showProjectsStatus(
			requestMessage(
				archived
					? "Unable to load archived projects."
					: "Unable to load projects.",
				error,
			),
		);
	} finally {
		if (request === projectListRequest) restoreProjectFocus(focus);
	}
};

const updateArchivedProject = async (
	project: Project,
	actions: HTMLElement,
	operation: "restore" | "delete",
): Promise<void> => {
	if (
		!showArchived ||
		!ownsProject(project) ||
		pendingArchiveActions.has(project.id)
	)
		return;

	const removing = operation === "delete";
	const focus = captureProjectFocus();
	const view = projectListRequest;
	const confirmed = await confirmManagementAction(
		removing ? "Delete project permanently?" : "Restore project?",
		removing
			? `“${project.title}” and its files, comments, and revision history will be permanently deleted.`
			: `“${project.title}” will return to the active project list.`,
		removing ? "Delete permanently" : "Restore",
		removing,
	);
	if (
		!confirmed ||
		view !== projectListRequest ||
		pendingArchiveActions.has(project.id)
	)
		return;

	pendingArchiveActions.add(project.id);
	for (const button of actions.querySelectorAll("button"))
		button.disabled = true;
	let message = removing
		? `Permanently deleted "${project.title}".`
		: `Restored "${project.title}".`;

	try {
		const path = projectApiPath(project.id);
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

	if (currentWorkspace && currentWorkspace.id !== String(project.workspace_id))
		return;
	const refreshView = projectListRequest;
	await loadProjects(view === refreshView ? focus : captureProjectFocus());
	if (projectListRequest === refreshView + 1) showMessage(message);
};

const renderWorkspaceButtons = (workspaces: Workspace[]): void => {
	if (!workspaceList) return;

	const active = document.activeElement;
	const focusedId =
		active instanceof HTMLButtonElement && workspaceList.contains(active)
			? active.dataset.workspaceId
			: undefined;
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
			localStorage.setItem(WORKSPACE_STORAGE_KEY, String(workspace.id));
			chooseNavigationView();
			renderView();
			void loadSelectedWorkspaceTags();
			void loadProjects();
		});
		workspaceList.appendChild(button);
		if (focusedId === workspace.id) button.focus();
	}
	if (focusedId && document.activeElement === document.body)
		allProjectsButton?.focus();
};

const loadWorkspaces = async (preferredId?: string): Promise<void> => {
	const view = projectListRequest;
	if (workspacesMessage) workspacesMessage.textContent = "Loading workspaces…";
	try {
		const { workspaces } = await apiFetch<{ workspaces: Workspace[] }>(
			"/workspaces",
		);
		const storedId =
			(view === projectListRequest ? preferredId : undefined) ??
			localStorage.getItem(WORKSPACE_STORAGE_KEY);
		currentWorkspace = workspaces.find(
			(workspace) => workspace.id === storedId,
		);
		if (currentWorkspace)
			localStorage.setItem(WORKSPACE_STORAGE_KEY, currentWorkspace.id);
		else localStorage.removeItem(WORKSPACE_STORAGE_KEY);
		hasWorkspaces = workspaces.length > 0;
		if (workspacesMessage)
			workspacesMessage.textContent = hasWorkspaces ? "" : "No workspaces yet.";
		workspaceNames = new Map(workspaces.map(({ id, name }) => [id, name]));
		for (const id of sharedWorkspaceTags.keys()) {
			if (!workspaceNames.has(id)) sharedWorkspaceTags.delete(id);
		}
		renderWorkspaceButtons(workspaces);
	} catch (error) {
		if (workspacesMessage)
			workspacesMessage.textContent = requestMessage(
				"Unable to load workspaces.",
				error,
			);
	}
	renderView();
	void loadSelectedWorkspaceTags();
	await loadProjects();
};

const chooseNavigationView = (): void => {
	if (!navigationToggle?.getClientRects().length) return;
	navigationToggle.setAttribute("aria-expanded", "false");
	dashboardTitle?.focus();
};

navigationToggle?.addEventListener("click", () => {
	const expanded = navigationToggle.getAttribute("aria-expanded") === "true";
	navigationToggle.setAttribute("aria-expanded", String(!expanded));
});

allProjectsButton?.addEventListener("click", () => {
	currentWorkspace = undefined;
	showArchived = false;
	localStorage.removeItem(WORKSPACE_STORAGE_KEY);
	chooseNavigationView();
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

const protectMetadataDialog = (
	dialog: HTMLDialogElement | null,
	submit: HTMLButtonElement | null,
	cancel: HTMLButtonElement | null,
) => {
	dialog?.addEventListener("cancel", (event) => {
		if (cancel?.disabled) event.preventDefault();
	});
	return (busy: boolean): void => {
		if (submit) submit.disabled = busy;
		if (cancel) cancel.disabled = busy;
	};
};
const setWorkspaceSubmitting = protectMetadataDialog(
	workspaceDialog,
	submitWorkspaceButton,
	cancelWorkspaceButton,
);
const setProjectSubmitting = protectMetadataDialog(
	projectDialog,
	submitProjectButton,
	cancelProjectButton,
);

const resetWorkspaceDialog = (): void => {
	editingWorkspaceId = null;
	if (workspaceDialogTitle)
		workspaceDialogTitle.textContent = "Create Workspace";
	if (submitWorkspaceButton) submitWorkspaceButton.textContent = "Create";
	setDialogError(workspaceDialogError, "");
	createWorkspaceForm?.reset();
};

const openCreateWorkspaceDialog = (): void => {
	if (workspaceDialog?.open || submitWorkspaceButton?.disabled) return;
	resetWorkspaceDialog();
	showManagementDialog(workspaceDialog);
	workspaceNameInput?.focus();
};
createWorkspaceButton?.addEventListener("click", openCreateWorkspaceDialog);
emptyCreateWorkspaceButton?.addEventListener(
	"click",
	openCreateWorkspaceDialog,
);

cancelWorkspaceButton?.addEventListener("click", () =>
	workspaceDialog?.close(),
);

const openEditWorkspaceDialog = async (workspaceId: string): Promise<void> => {
	if (workspaceDialog?.open || submitWorkspaceButton?.disabled) return;
	resetWorkspaceDialog();
	if (submitWorkspaceButton) submitWorkspaceButton.disabled = true;
	try {
		const { workspace } = await apiFetch<{ workspace: Workspace }>(
			`/workspaces/${workspaceId}`,
		);
		if (currentWorkspace?.id !== workspaceId || workspaceDialog?.open) return;
		editingWorkspaceId = workspaceId;
		if (workspaceDialogTitle)
			workspaceDialogTitle.textContent = "Edit Workspace";
		if (submitWorkspaceButton) submitWorkspaceButton.textContent = "Save";
		if (workspaceNameInput) workspaceNameInput.value = workspace.name;
		if (workspaceDescriptionInput)
			workspaceDescriptionInput.value = workspace.description ?? "";
		showManagementDialog(workspaceDialog);
		workspaceNameInput?.focus();
	} catch (error) {
		showMessage(requestMessage("Unable to load workspace.", error));
	} finally {
		if (submitWorkspaceButton) submitWorkspaceButton.disabled = false;
	}
};

workspaceInvitationsButton?.addEventListener("click", () => {
	const workspace = currentWorkspace;
	if (!workspace || !workspaceActions(workspace.role).inviteMember) return;
	showWorkspaceInvitations(workspace);
});

workspaceMembersButton?.addEventListener("click", () => {
	const workspace = currentWorkspace;
	if (!workspace) return;
	showWorkspaceMembers(workspace, currentUserId, () =>
		loadWorkspaces(workspace.id),
	);
});

workspaceTagsButton?.addEventListener("click", () => {
	const workspace = currentWorkspace;
	if (!workspace) return;
	showWorkspaceTags(workspace, publishWorkspaceTags);
});

editWorkspaceButton?.addEventListener("click", () => {
	if (!currentWorkspace || editWorkspaceButton.disabled) return;
	void openEditWorkspaceDialog(currentWorkspace.id);
});

deleteWorkspaceButton?.addEventListener("click", async () => {
	const workspace = currentWorkspace;
	if (!workspace || deleteWorkspaceButton.disabled) return;
	const restoreFocus = document.activeElement === deleteWorkspaceButton;
	const confirmed = await confirmManagementAction(
		"Delete workspace?",
		`“${workspace.name}” and its projects will no longer be available in the dashboard.`,
		"Delete workspace",
	);
	if (
		!confirmed ||
		currentWorkspace?.id !== workspace.id ||
		deleteWorkspaceButton.disabled
	)
		return;

	deletingWorkspace = true;
	updateSelectionCard();
	try {
		await apiFetch<void>(`/workspaces/${workspace.id}`, { method: "DELETE" });
		sharedWorkspaceTags.delete(workspace.id);
		if (localStorage.getItem(WORKSPACE_STORAGE_KEY) === workspace.id)
			localStorage.removeItem(WORKSPACE_STORAGE_KEY);
		if (currentWorkspace?.id === workspace.id) currentWorkspace = undefined;
		clearSelection();
		await loadWorkspaces();
	} catch (error) {
		showMessage(requestMessage("Unable to delete workspace.", error));
	} finally {
		deletingWorkspace = false;
		updateSelectionCard();
		if (restoreFocus && document.activeElement === document.body)
			(deleteWorkspaceButton.disabled
				? dashboardTitle
				: deleteWorkspaceButton
			)?.focus();
	}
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
	setDialogError(workspaceDialogError, "");
	setWorkspaceSubmitting(true);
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
		setWorkspaceSubmitting(false);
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
	showManagementDialog(projectDialog);
	projectTitleInput?.focus();
});

cancelProjectButton?.addEventListener("click", () => projectDialog?.close());

const showEditProject = (project: ProjectDetail): void => {
	if (!canManageProject(project.effectiveRole) || projectDialog?.open) return;
	resetProjectDialog();
	editingProjectId = project.id;
	if (projectDialogTitle) projectDialogTitle.textContent = "Edit Project";
	if (submitProjectButton) submitProjectButton.textContent = "Save";
	if (projectTitleInput) projectTitleInput.value = project.title;
	if (projectDescriptionInput)
		projectDescriptionInput.value = project.description ?? "";
	if (projectVisibilitySelect)
		projectVisibilitySelect.value = project.visibility;
	showManagementDialog(projectDialog);
	projectTitleInput?.focus();
};

archivedButton?.addEventListener("click", () => {
	showArchived = !showArchived;
	chooseNavigationView();
	renderView();
	void loadProjects();
});

const archiveProjects = async (selection: Project[]): Promise<void> => {
	const projects = selection.filter(ownsProject);
	if (archivingProjects || projects.length === 0) return;

	const label =
		projects.length === 1
			? `"${projects[0].title}"`
			: `${projects.length} projects`;
	const skipped = selection.length - projects.length;
	const scope =
		skipped > 0
			? ` ${skipped} selected ${skipped === 1 ? "project will" : "projects will"} stay in the active list because you do not own them.`
			: "";
	const focus = captureProjectFocus();
	const view = projectListRequest;
	const confirmed = await confirmManagementAction(
		"Archive projects?",
		`Archive ${label}? You can restore archived projects later.${scope}`,
		"Archive",
	);
	if (!confirmed || view !== projectListRequest || archivingProjects) return;
	archivingProjects = true;
	updateSelectionCard();
	const results = await Promise.allSettled(
		projects.map((project) =>
			apiFetch<void>(projectApiPath(project.id), { method: "DELETE" }),
		),
	);
	archivingProjects = false;
	updateSelectionCard();
	if (
		currentWorkspace &&
		!projects.some(
			(project) => String(project.workspace_id) === currentWorkspace?.id,
		)
	)
		return;
	const refreshView = projectListRequest;
	await loadProjects(view === refreshView ? focus : captureProjectFocus());
	if (projectListRequest !== refreshView + 1) return;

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
};

archiveProjectsButton?.addEventListener("click", () => {
	void archiveProjects([...selectedProjects.values()]);
});

document
	.querySelector("#clear-project-selection")
	?.addEventListener("click", () => {
		const focus = captureProjectFocus();
		if (focus && document.activeElement instanceof HTMLElement)
			document.activeElement.blur();
		clearSelection();
		projectRows
			?.querySelectorAll<HTMLInputElement>(".table-checkbox:checked")
			.forEach((checkbox) => {
				checkbox.checked = false;
			});
		restoreProjectFocus(focus);
	});

createProjectForm?.addEventListener("submit", async (event) => {
	event.preventDefault();
	if (submitProjectButton?.disabled) return;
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

	setDialogError(projectDialogError, "");
	setProjectSubmitting(true);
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
		setProjectSubmitting(false);
	}
});

renderView();

if (hasValidSession() && projectRows) {
	showProjectsStatus("Loading projects…", true);
	void loadWorkspaces();
}
