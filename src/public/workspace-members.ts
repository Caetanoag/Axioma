import { AuthRequestError, AuthService, requestMessage } from "./shared/auth";
import {
	confirmManagementAction,
	showManagementDialog,
} from "./shared/management-dialog";
import { workspaceActions } from "./shared/workspace-access";

type Workspace = { id: string; name: string };
type Member = {
	user_id: string;
	username: string;
	role: string;
	joined_at: string;
};

const authService = new AuthService();
let membersRequest: AbortController | undefined;

export const showWorkspaceMembers = (
	workspace: Workspace,
	userId: string | undefined,
	refreshWorkspace: () => Promise<void>,
): void => {
	const dialog = document.querySelector<HTMLDialogElement>(
		"#workspace-members-dialog",
	);
	const title = dialog?.querySelector("h2");
	const status = dialog?.querySelector<HTMLElement>(
		"#workspace-members-status",
	);
	const error = dialog?.querySelector<HTMLElement>("#workspace-members-error");
	const body = dialog?.querySelector("tbody");
	const close = dialog?.querySelector<HTMLButtonElement>("button[value=close]");
	if (!dialog || dialog.open || !title || !status || !error || !body || !close)
		return;

	const path = `/workspaces/${workspace.id}/members`;
	membersRequest?.abort();
	const read = new AbortController();
	membersRequest = read;
	let busy = false;

	const load = async (): Promise<void> => {
		body.replaceChildren();
		status.textContent = "Loading members…";
		try {
			const response = await authService.fetchAuthenticated(path, {
				signal: read.signal,
			});
			const { members } = (await response.json()) as { members: Member[] };
			if (read.signal.aborted) return;
			const role = members.find((member) => member.user_id === userId)?.role;
			const actions = workspaceActions(role);
			status.textContent = members.length === 0 ? "No active members." : "";

			for (const member of members) {
				const row = body.insertRow();
				row.insertCell().textContent = member.username;
				row.insertCell().textContent = member.role;
				row.insertCell().textContent = new Date(
					member.joined_at,
				).toLocaleDateString();
				const actionCell = row.insertCell();
				if (member.role === "owner") continue;

				const addAction = (
					label: string,
					action: () => Promise<void>,
				): void => {
					const button = document.createElement("button");
					button.type = "button";
					button.textContent = label;
					button.setAttribute("aria-label", `${label} · ${member.username}`);
					button.addEventListener("click", () => void action());
					actionCell.append(button);
				};

				if (actions.updateMember) {
					if (member.role !== "admin") {
						addAction("Make admin", () => mutate(member, "admin"));
					}
					addAction("Transfer ownership", async () => {
						if (busy) return;
						const accepted = await confirmManagementAction(
							"Transfer workspace ownership?",
							`Make ${member.username} the owner of “${workspace.name}”? Your workspace role will become admin.`,
							"Transfer ownership",
						);
						if (accepted && dialog.open && !read.signal.aborted)
							await mutate(member, "owner");
					});
				}
				if (actions.removeMember) {
					addAction("Remove", async () => {
						if (busy) return;
						const accepted = await confirmManagementAction(
							"Remove workspace member?",
							`${member.username} will lose their workspace membership in “${workspace.name}”.`,
							"Remove member",
						);
						if (accepted && dialog.open && !read.signal.aborted)
							await mutate(member);
					});
				}
			}
		} catch (cause) {
			if (read.signal.aborted) return;
			status.textContent = "";
			error.textContent = requestMessage("Unable to load members.", cause);
		}
	};

	const mutate = async (member: Member, role?: string): Promise<void> => {
		if (busy) return;
		busy = true;
		close.disabled = true;
		for (const button of body.querySelectorAll("button"))
			button.disabled = true;
		error.textContent = "";
		let result = "";
		try {
			await authService.fetchAuthenticated(`${path}/${member.user_id}`, {
				method: role ? "PATCH" : "DELETE",
				body: role ? JSON.stringify({ role }) : undefined,
			});
			result = role
				? `${member.username} is now ${role}.`
				: `${member.username} was removed.`;
		} catch (cause) {
			error.textContent = requestMessage("Unable to change membership.", cause);
			if (
				!(cause instanceof AuthRequestError) ||
				![403, 404, 409].includes(cause.status)
			) {
				for (const button of body.querySelectorAll("button"))
					button.disabled = false;
				close.disabled = false;
				busy = false;
				return;
			}
		}

		const mutationError = error.textContent;
		await Promise.all([refreshWorkspace(), load()]);
		if (mutationError && error.textContent !== mutationError)
			error.textContent = `${mutationError} ${error.textContent}`;
		if (result) status.textContent = result;
		close.disabled = false;
		close.focus();
		busy = false;
	};

	const preventCancel = (event: Event): void => {
		if (busy) event.preventDefault();
	};

	dialog.addEventListener("cancel", preventCancel, { signal: read.signal });
	dialog.addEventListener(
		"close",
		() => {
			// A close event from the previous opening can arrive after reopening.
			if (dialog.open) return;
			read.abort();
			membersRequest = undefined;
		},
		{ signal: read.signal },
	);
	title.textContent = `Members · ${workspace.name}`;
	error.textContent = "";
	showManagementDialog(dialog);
	void load();
};
