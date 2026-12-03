import { AuthRequestError, AuthService, requestMessage } from "./shared/auth";
import {
	confirmManagementAction,
	showManagementDialog,
} from "./shared/management-dialog";
import {
	isProjectAccountId,
	projectGrantExpired,
	projectMemberExpiration,
} from "./shared/project-sharing";

type ProjectMember = {
	user_id: string;
	username: string;
	role: string;
	expires_at: string | null;
};

const authService = new AuthService();
let membersRequest: AbortController | undefined;

export const showProjectMembers = (project: {
	id: string;
	title: string;
	owner_id: string;
}): void => {
	const dialog = document.querySelector<HTMLDialogElement>(
		"#project-members-dialog",
	);
	const title = dialog?.querySelector("h2");
	const form = dialog?.querySelector<HTMLFormElement>("#project-members-form");
	const controls = dialog?.querySelector("fieldset");
	const userId = form?.querySelector<HTMLInputElement>(
		"#project-member-user-id",
	);
	const role = form?.querySelector<HTMLSelectElement>("#project-member-role");
	const keepRole = role?.querySelector<HTMLOptionElement>("option[value='']");
	const expirationMode = form?.querySelector<HTMLSelectElement>(
		"#project-member-expiration-mode",
	);
	const keepExpiration =
		expirationMode?.querySelector<HTMLOptionElement>("option[value=keep]");
	const expirationDate = form?.querySelector<HTMLElement>(
		"#project-member-expiration-date",
	);
	const expiration = form?.querySelector<HTMLInputElement>(
		"#project-member-expires-at",
	);
	const submit = form?.querySelector<HTMLButtonElement>(
		"#project-member-submit",
	);
	const cancelEdit = form?.querySelector<HTMLButtonElement>(
		"#project-member-cancel-edit",
	);
	const body = dialog?.querySelector("tbody");
	const status = dialog?.querySelector("#project-members-status");
	const error = dialog?.querySelector("#project-members-error");
	const close = dialog?.querySelector<HTMLButtonElement>("button[value=close]");
	if (
		!dialog ||
		dialog.open ||
		!title ||
		!form ||
		!controls ||
		!userId ||
		!role ||
		!keepRole ||
		!expirationMode ||
		!keepExpiration ||
		!expirationDate ||
		!expiration ||
		!submit ||
		!cancelEdit ||
		!body ||
		!status ||
		!error ||
		!close
	)
		return;

	membersRequest?.abort();
	const request = new AbortController();
	membersRequest = request;
	const { signal } = request;
	const path = `/projects/${project.id}/members`;
	const dateFormat = new Intl.DateTimeFormat(undefined, {
		dateStyle: "medium",
		timeStyle: "short",
	});
	let members: ProjectMember[] = [];
	let editing: ProjectMember | undefined;
	let busy = false;
	let canManage = false;

	const updateDateVisibility = (): void => {
		expirationDate.hidden = expirationMode.value !== "date";
	};

	const setEdit = (member?: ProjectMember): void => {
		editing = member;
		userId.value = member?.user_id ?? "";
		userId.readOnly = Boolean(member);
		keepRole.hidden = keepRole.disabled = !member;
		role.value = member?.role ?? "reader";
		if (member && !role.value) role.value = keepRole.value;
		keepExpiration.hidden = keepExpiration.disabled = !member;
		expirationMode.value = member ? "keep" : "none";
		expiration.value = "";
		updateDateVisibility();
		cancelEdit.hidden = !member;
		submit.textContent = member ? "Save changes" : "Grant access";
	};

	const renderMembers = (): void => {
		body.replaceChildren();
		for (const member of members) {
			const row = body.insertRow();
			row.insertCell().textContent = member.username;
			row.insertCell().textContent = member.role;
			row.insertCell().textContent = member.expires_at
				? `${projectGrantExpired(member.expires_at) ? "Expired · " : ""}${dateFormat.format(new Date(member.expires_at))}`
				: "No expiration";
			const actions = row.insertCell();
			if (member.role === "owner" || member.user_id === project.owner_id)
				continue;

			const addAction = (label: string, handler: () => void): void => {
				const button = document.createElement("button");
				button.type = "button";
				button.textContent = label;
				button.setAttribute(
					"aria-label",
					`${label} access for ${member.username}`,
				);
				button.addEventListener("click", handler);
				actions.append(button);
			};
			addAction("Edit", () => {
				setEdit(member);
				error.textContent = "";
				role.focus();
			});
			addAction("Revoke", async () => {
				if (busy || !canManage) return;
				const accepted = await confirmManagementAction(
					"Revoke direct project access?",
					`Remove the direct access grant for ${member.username} on “${project.title}”?`,
					"Revoke access",
				);
				if (accepted && dialog.open && !signal.aborted)
					await mutate(member.user_id, "DELETE");
			});
		}
	};

	const load = async (): Promise<void> => {
		try {
			const response = await authService.fetchAuthenticated(path, { signal });
			const data = (await response.json()) as { members: ProjectMember[] };
			if (signal.aborted) return;
			members = data.members;
			renderMembers();
			canManage = true;
			controls.disabled = false;
			status.textContent = members.length ? "" : "No project members.";
		} catch (cause) {
			if (signal.aborted) return;
			status.textContent = "";
			error.textContent = requestMessage(
				"Unable to load project members.",
				cause,
			);
		}
	};

	const mutate = async (
		id: string,
		method: "POST" | "PATCH" | "DELETE",
		payload?: object,
	): Promise<void> => {
		if (busy || !canManage) return;
		busy = true;
		controls.disabled = true;
		close.disabled = true;
		error.textContent = "";
		status.textContent = "Updating access…";
		let changed = false;

		try {
			const endpoint = method === "POST" ? path : `${path}/${id}`;
			const response = await authService.fetchAuthenticated(endpoint, {
				method,
				signal,
				body: payload && JSON.stringify(payload),
			});
			if (signal.aborted) return;

			if (method === "DELETE") {
				members = members.filter((member) => member.user_id !== id);
				if (editing?.user_id === id) setEdit();
				status.textContent = "Access revoked.";
			} else {
				const { member } = (await response.json()) as { member: ProjectMember };
				if (signal.aborted) return;
				members =
					method === "POST"
						? [...members, member]
						: members.map((entry) => (entry.user_id === id ? member : entry));
				setEdit();
				status.textContent =
					method === "POST" ? "Access granted." : "Access updated.";
			}
			renderMembers();
			changed = true;
		} catch (cause) {
			if (signal.aborted) return;
			if (cause instanceof AuthRequestError && cause.status === 403)
				canManage = false;
			status.textContent = "";
			error.textContent = requestMessage(
				`Unable to ${method === "POST" ? "grant" : method === "PATCH" ? "update" : "revoke"} access.`,
				cause,
			);
		} finally {
			if (!signal.aborted) {
				busy = false;
				controls.disabled = !canManage;
				close.disabled = false;
				if (changed || !canManage || method === "DELETE") close.focus();
				else submit.focus();
			}
		}
	};

	form.addEventListener(
		"submit",
		(event) => {
			event.preventDefault();
			if (busy || !canManage) return;
			error.textContent = "";
			status.textContent = "";
			const id = userId.value.trim();
			if (!isProjectAccountId(id) || id === project.owner_id) {
				error.textContent =
					id === project.owner_id
						? "The project owner already has access."
						: "Enter a valid account ID.";
				userId.focus();
				return;
			}

			let expiresAt: string | null | undefined;
			try {
				expiresAt = projectMemberExpiration(
					expirationMode.value,
					expiration.value,
					Boolean(editing),
				);
			} catch (cause) {
				error.textContent =
					cause instanceof Error ? cause.message : "Invalid expiration.";
				expiration.focus();
				return;
			}

			const nextRole = role.value || undefined;
			if (!editing && !nextRole) {
				error.textContent = "Select a role.";
				role.focus();
				return;
			}
			if (editing) {
				const updatedRole = nextRole === editing.role ? undefined : nextRole;
				if (updatedRole === undefined && expiresAt === undefined) {
					status.textContent = "No changes to save.";
					return;
				}
				void mutate(id, "PATCH", { role: updatedRole, expiresAt });
			} else {
				void mutate(id, "POST", { userId: id, role: nextRole, expiresAt });
			}
		},
		{ signal },
	);
	expirationMode.addEventListener("change", updateDateVisibility, { signal });
	cancelEdit.addEventListener(
		"click",
		() => {
			setEdit();
			error.textContent = "";
			status.textContent = "";
			userId.focus();
		},
		{ signal },
	);
	dialog.addEventListener(
		"cancel",
		(event) => {
			if (busy) event.preventDefault();
		},
		{ signal },
	);
	dialog.addEventListener(
		"close",
		() => {
			if (dialog.open) return;
			request.abort();
			membersRequest = undefined;
		},
		{ signal },
	);

	title.textContent = `Share · ${project.title}`;
	body.replaceChildren();
	error.textContent = "";
	status.textContent = "Loading project members…";
	controls.disabled = true;
	close.disabled = false;
	setEdit();
	showManagementDialog(dialog);
	void load();
};
