import { AuthService, requestMessage } from "./shared/auth";
import { createInvitationLink } from "./shared/invitation-link";
import {
	confirmManagementAction,
	showManagementDialog,
} from "./shared/management-dialog";
import { invitationState } from "./shared/workspace-invitation-state";

type Invitation = {
	id: string;
	email: string;
	role: string;
	expires_at: string;
	accepted_at: string | null;
};

const authService = new AuthService();
let invitationsRequest: AbortController | undefined;

export const showWorkspaceInvitations = (workspace: {
	id: string;
	name: string;
}): void => {
	const dialog = document.querySelector<HTMLDialogElement>(
		"#workspace-invitations-dialog",
	);
	const title = dialog?.querySelector("h2");
	const createForm = dialog?.querySelector<HTMLFormElement>(
		"#workspace-invite-form",
	);
	const controls = dialog?.querySelector("fieldset");
	const emailInput =
		createForm?.querySelector<HTMLInputElement>("input[type=email]");
	const body = dialog?.querySelector("tbody");
	const status = dialog?.querySelector("#workspace-invitations-status");
	const error = dialog?.querySelector("#workspace-invitations-error");
	const linkGroup = dialog?.querySelector("#workspace-invitation-link");
	const linkInput = linkGroup?.querySelector("input");
	const copy = linkGroup?.querySelector("button");
	const close = dialog?.querySelector<HTMLButtonElement>("button[value=close]");
	if (
		!dialog ||
		dialog.open ||
		!title ||
		!createForm ||
		!controls ||
		!emailInput ||
		!body ||
		!status ||
		!error ||
		!linkGroup ||
		!linkInput ||
		!copy ||
		!close
	)
		return;

	invitationsRequest?.abort();
	const read = new AbortController();
	invitationsRequest = read;
	const signal = read.signal;
	const path = `/workspaces/${workspace.id}/invitations`;
	const dateFormat = new Intl.DateTimeFormat(undefined, {
		dateStyle: "medium",
		timeStyle: "short",
	});
	let busy = false;

	const clearLink = (): void => {
		linkInput.value = "";
		linkGroup.classList.add("hidden");
	};

	const load = async (): Promise<void> => {
		body.replaceChildren();
		status.textContent = "Loading invitations…";
		try {
			const response = await authService.fetchAuthenticated(path, { signal });
			const { invitations } = (await response.json()) as {
				invitations: Invitation[];
			};
			if (signal.aborted) return;
			status.textContent = invitations.length ? "" : "No invitations.";
			for (const invitation of invitations) {
				const state = invitationState(invitation);
				const row = body.insertRow();
				row.insertCell().textContent = invitation.email;
				row.insertCell().textContent = invitation.role;
				row.insertCell().textContent = state;
				row.insertCell().textContent = dateFormat.format(
					new Date(invitation.expires_at),
				);
				const actions = row.insertCell();
				const addAction = (label: string, handler: () => void): void => {
					const button = document.createElement("button");
					button.type = "button";
					button.textContent = label;
					button.setAttribute("aria-label", `${label} · ${invitation.email}`);
					button.addEventListener("click", handler, { signal });
					actions.append(button);
				};
				if (state !== "Accepted") {
					addAction("Renew", async () => {
						if (busy) return;
						const accepted = await confirmManagementAction(
							"Renew workspace invitation?",
							`Issue a new link for ${invitation.email}? The previous link will stop working.`,
							"Renew invitation",
							false,
						);
						if (accepted && dialog.open && !signal.aborted)
							await saveInvitation(invitation.email, invitation.role);
					});
				}
				if (state === "Pending") {
					addAction("Revoke", async () => {
						if (busy) return;
						const accepted = await confirmManagementAction(
							"Revoke workspace invitation?",
							`The invitation link for ${invitation.email} will stop working.`,
							"Revoke invitation",
						);
						if (accepted && dialog.open && !signal.aborted)
							await mutate(`/${invitation.id}`, { method: "DELETE" });
					});
				}
			}
		} catch (cause) {
			if (signal.aborted) return;
			error.textContent = requestMessage("Unable to load invitations.", cause);
			status.textContent = "";
		}
	};

	const mutate = async (suffix: string, init: RequestInit): Promise<void> => {
		if (busy) return;
		busy = true;
		controls.disabled = true;
		close.disabled = true;
		error.textContent = "";
		status.textContent = "Updating invitations…";
		try {
			const response = await authService.fetchAuthenticated(
				path + suffix,
				init,
			);
			clearLink();
			if (response.status === 201) {
				const { inviteUrl } = (await response.json()) as { inviteUrl: string };
				const link = createInvitationLink(inviteUrl, window.location.href);
				createForm.reset();
				await load();
				if (link) {
					linkInput.value = link.href;
					linkGroup.classList.remove("hidden");
					status.textContent = "Invitation created. Copy the link now.";
				} else {
					error.textContent =
						"The invitation was created, but its link could not be opened. Renew it to issue a new link.";
				}
			} else {
				await load();
				status.textContent = "Invitation revoked.";
			}
		} catch (cause) {
			status.textContent = "";
			error.textContent = requestMessage(
				"Unable to change the invitation.",
				cause,
			);
		} finally {
			controls.disabled = false;
			close.disabled = false;
			busy = false;
			if (!linkGroup.classList.contains("hidden")) copy.focus();
			else close.focus();
		}
	};

	const saveInvitation = (email: string, role: string): Promise<void> =>
		mutate("", { method: "POST", body: JSON.stringify({ email, role }) });

	createForm.addEventListener(
		"submit",
		(event) => {
			event.preventDefault();
			void saveInvitation(emailInput.value.trim(), "admin");
		},
		{ signal },
	);
	copy.addEventListener(
		"click",
		async () => {
			const value = linkInput.value;
			if (!value) return;
			try {
				await navigator.clipboard.writeText(value);
				if (!signal.aborted && value === linkInput.value)
					status.textContent = "Invitation link copied.";
			} catch {
				if (signal.aborted || value !== linkInput.value) return;
				linkInput.focus();
				linkInput.select();
				status.textContent = "Select and copy the invitation link.";
			}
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
			clearLink();
			read.abort();
			invitationsRequest = undefined;
		},
		{ signal },
	);

	clearLink();
	error.textContent = "";
	title.textContent = `Invitations · ${workspace.name}`;
	showManagementDialog(dialog);
	void load();
};
