import {
	AuthRequestError,
	AuthService,
	requestMessage,
	type SessionInfo,
} from "./shared/auth";
import { clearFormError, showFormError } from "./shared/auth-form";
import {
	confirmManagementAction,
	showManagementDialog,
} from "./shared/management-dialog";
import { hasValidSession } from "./shared/page-guard";
import {
	type ProfileDraft,
	ProfileValidationError,
	profileChanges,
} from "./shared/profile-changes";

type AccountInvitation = {
	id: string;
	workspace_id: string;
	workspace_name: string;
	role: string;
	expires_at: string;
};

type PublicProfile = {
	username: string;
	display_name: string;
	bio: string | null;
};

const authService = new AuthService();

const accountMessage = document.querySelector<HTMLElement>("#account-message");
const retryAccountButton = document.querySelector<HTMLButtonElement>(
	"#retry-account-button",
);
const accountId = document.querySelector<HTMLElement>("#account-id");
const usernameElement =
	document.querySelector<HTMLElement>("#account-username");
const emailElement = document.querySelector<HTMLElement>("#account-email");
const createdElement = document.querySelector<HTMLElement>("#account-created");
const lastLoginElement = document.querySelector<HTMLElement>(
	"#account-last-login",
);
const profileForm = document.querySelector<HTMLFormElement>(
	"#account-profile-form",
);
const displayNameInput = profileForm?.querySelector<HTMLInputElement>(
	"#account-display-name",
);
const bioInput =
	profileForm?.querySelector<HTMLTextAreaElement>("#account-bio");
const saveProfileButton = profileForm?.querySelector<HTMLButtonElement>(
	"#save-profile-button",
);
const profileStatus = profileForm?.querySelector<HTMLElement>(
	"#account-profile-status",
);
const profileError = document.getElementById("account-profile-error");
const sessionsTitle = document.getElementById("account-sessions-title");
const invitationsRegion = document.getElementById("account-invitations-region");
const sessionsBody =
	document.querySelector<HTMLTableSectionElement>("#sessions-body");
const invitationsTable = document.querySelector<HTMLTableElement>(
	"#account-invitations-table",
);
const invitationsBody = invitationsTable?.tBodies[0];
const invitationsStatus = document.querySelector<HTMLElement>(
	"#invitation-inbox-status",
);
const refreshInvitationsButton = document.querySelector<HTMLButtonElement>(
	"#refresh-invitations-button",
);
const openWorkspaceLink = document.querySelector<HTMLAnchorElement>(
	"#open-joined-workspace",
);
const logoutButton =
	document.querySelector<HTMLButtonElement>("#logout-button");
const logoutAllButton =
	document.querySelector<HTMLButtonElement>("#logout-all-button");
const deleteAccountButton = document.querySelector<HTMLButtonElement>(
	"#delete-account-button",
);
const deleteAccountDialog = document.querySelector<HTMLDialogElement>(
	"#delete-account-dialog",
);
const deleteAccountForm = document.querySelector<HTMLFormElement>(
	"#delete-account-form",
);
const deleteAccountPassword = document.querySelector<HTMLInputElement>(
	"#delete-account-password",
);
const deleteAccountError = document.querySelector<HTMLElement>(
	"#delete-account-error",
);
const cancelDeleteAccount = document.querySelector<HTMLButtonElement>(
	"#cancel-delete-account",
);
const confirmDeleteAccount = document.querySelector<HTMLButtonElement>(
	"#confirm-delete-account",
);

const showMessage = (
	message: string,
	state: "loading" | "success" | "info" = "info",
): void => {
	if (!accountMessage) return;
	accountMessage.dataset.state = state;
	accountMessage.textContent = message;
};

const formatDate = (value: string | null): string => {
	if (!value) return "Never";
	const date = new Date(value);
	if (Number.isNaN(date.getTime())) return "Unknown";
	return new Intl.DateTimeFormat(undefined, {
		dateStyle: "medium",
		timeStyle: "short",
	}).format(date);
};

const textCell = (text: string): HTMLTableCellElement => {
	const cell = document.createElement("td");
	cell.textContent = text;
	return cell;
};

let savedProfile: ProfileDraft | undefined;
let profileSessionToken: string | undefined;

const readProfile = (profile: PublicProfile): ProfileDraft => ({
	displayName: (profile.display_name ?? profile.username).replace(
		/[\r\n]/g,
		"",
	),
	bio: (profile.bio ?? "").replace(/\r\n?/g, "\n"),
});

const loadProfile = async (): Promise<void> => {
	const sessionToken = authService.getSession()?.token;
	const user = await authService.getCurrentUser();
	if (sessionToken !== authService.getSession()?.token) return;
	if (accountId) accountId.textContent = String(user.id);
	if (usernameElement) usernameElement.textContent = user.username;
	if (emailElement) emailElement.textContent = user.email;
	if (createdElement) createdElement.textContent = formatDate(user.created_at);
	if (lastLoginElement)
		lastLoginElement.textContent = formatDate(user.last_login_at);

	if (!displayNameInput || !bioInput || !saveProfileButton || savedProfile)
		return;

	const response = await authService.fetchAuthenticated(`/users/${user.id}`);
	const data = (await response.json()) as { user: PublicProfile };
	if (sessionToken !== authService.getSession()?.token || savedProfile) return;
	savedProfile = readProfile(data.user);
	profileSessionToken = sessionToken;
	displayNameInput.value = savedProfile.displayName;
	bioInput.value = savedProfile.bio;
	displayNameInput.disabled = false;
	bioInput.disabled = false;
	saveProfileButton.disabled = false;
};

profileForm?.addEventListener("input", (event) => {
	if (
		profileError &&
		event.target instanceof HTMLElement &&
		event.target.getAttribute("aria-errormessage") === profileError.id
	)
		clearFormError(profileForm, profileError);
});

profileForm?.addEventListener("submit", async (event) => {
	event.preventDefault();
	if (
		!savedProfile ||
		!displayNameInput ||
		!bioInput ||
		!saveProfileButton ||
		saveProfileButton.disabled ||
		!profileStatus ||
		!profileError
	)
		return;

	clearFormError(profileForm, profileError);
	profileStatus.textContent = "";
	if (profileSessionToken !== authService.getSession()?.token) {
		showFormError(profileForm, profileError, {
			message: "Your session changed. Reload to edit your profile.",
		});
		return;
	}

	const draft = { displayName: displayNameInput.value, bio: bioInput.value };
	let changes: ReturnType<typeof profileChanges>;
	try {
		changes = profileChanges(savedProfile, draft);
	} catch (error) {
		showFormError(profileForm, profileError, {
			message:
				error instanceof Error ? error.message : "Enter a valid profile.",
			field: error instanceof ProfileValidationError ? error.field : undefined,
		});
		return;
	}
	if (changes.displayName === undefined && changes.bio === undefined) {
		profileStatus.textContent = "No changes to save.";
		return;
	}

	saveProfileButton.disabled = true;
	saveProfileButton.textContent = "Saving profile…";
	profileForm.setAttribute("aria-busy", "true");
	profileStatus.textContent = "Saving profile…";
	try {
		const response = await authService.fetchAuthenticated("/users/me/profile", {
			method: "PATCH",
			body: JSON.stringify(changes),
		});
		const { user } = (await response.json()) as { user: PublicProfile };
		if (profileSessionToken !== authService.getSession()?.token) {
			profileStatus.textContent =
				"Your session changed. Reload to edit your profile.";
			return;
		}

		savedProfile = readProfile(user);
		const nameEdited = displayNameInput.value !== draft.displayName;
		const bioEdited = bioInput.value !== draft.bio;
		if (!nameEdited) displayNameInput.value = savedProfile.displayName;
		if (!bioEdited) bioInput.value = savedProfile.bio;
		profileStatus.textContent =
			nameEdited || bioEdited
				? "Profile saved. You have unsaved changes."
				: "Profile saved.";
	} catch (error) {
		profileStatus.textContent = "";
		profileForm.removeAttribute("aria-busy");
		showFormError(profileForm, profileError, {
			message: requestMessage("Unable to save profile.", error),
		});
	} finally {
		saveProfileButton.disabled = false;
		saveProfileButton.textContent = "Save profile";
		profileForm.removeAttribute("aria-busy");
	}
});

let sessionsRequest = 0;
const loadSessions = async (): Promise<void> => {
	if (!sessionsBody) return;
	const request = ++sessionsRequest;
	const sessions = await authService.getSessions();
	if (request !== sessionsRequest) return;
	sessionsBody.replaceChildren();
	if (sessions.length === 0) {
		const row = document.createElement("tr");
		const cell = textCell("No active sessions.");
		cell.colSpan = 5;
		row.appendChild(cell);
		sessionsBody.appendChild(row);
		return;
	}

	for (const session of sessions) {
		const row = document.createElement("tr");

		const tokenCell = textCell(session.maskedToken);
		if (session.isCurrent) {
			const badge = document.createElement("span");
			badge.className = "session-badge";
			badge.textContent = "Current";
			tokenCell.append(" ", badge);
		}
		row.appendChild(tokenCell);
		row.appendChild(textCell(formatDate(session.created_at)));
		row.appendChild(textCell(formatDate(session.expires_at)));
		row.appendChild(textCell(formatDate(session.last_used_at)));

		const actionCell = document.createElement("td");
		const revokeButton = document.createElement("button");
		revokeButton.type = "button";
		revokeButton.className = "account-button";
		revokeButton.textContent = "Revoke";
		revokeButton.setAttribute(
			"aria-label",
			session.isCurrent
				? "Revoke current session"
				: `Revoke session ${session.maskedToken}`,
		);
		revokeButton.addEventListener("click", () => {
			void revokeSession(session, revokeButton);
		});
		actionCell.appendChild(revokeButton);
		row.appendChild(actionCell);

		sessionsBody.appendChild(row);
	}
};

const updateInvitationInbox = async (selection?: {
	id: string;
	button: HTMLButtonElement;
}): Promise<void> => {
	if (
		!invitationsTable ||
		!invitationsBody ||
		!invitationsStatus ||
		!refreshInvitationsButton ||
		refreshInvitationsButton.disabled
	)
		return;

	const restoreFocus = selection?.button === document.activeElement;
	refreshInvitationsButton.disabled = true;
	invitationsTable.setAttribute("aria-busy", "true");
	for (const button of invitationsBody.querySelectorAll("button"))
		button.disabled = true;

	const path = "/users/me/invitations";
	const messages: string[] = [];
	let accepted = false;
	invitationsStatus.textContent = selection
		? "Accepting invitation…"
		: "Loading invitations…";
	if (selection) {
		try {
			const response = await authService.fetchAuthenticated(
				`${path}/${encodeURIComponent(selection.id)}/accept`,
				{ method: "POST" },
			);
			const { invitation } = (await response.json()) as {
				invitation: AccountInvitation;
			};
			localStorage.setItem("currentWorkspaceId", invitation.workspace_id);
			selection.button.closest("tr")?.remove();
			accepted = true;
			if (openWorkspaceLink) {
				openWorkspaceLink.textContent = `Open ${invitation.workspace_name}`;
				openWorkspaceLink.hidden = false;
			}
			messages.push(`Invitation to ${invitation.workspace_name} accepted.`);
		} catch (error) {
			messages.push(requestMessage("Unable to accept invitation.", error));
		}
	}

	try {
		const response = await authService.fetchAuthenticated(path);
		const { invitations } = (await response.json()) as {
			invitations: AccountInvitation[];
		};
		invitationsBody.replaceChildren();
		for (const invitation of invitations) {
			const row = invitationsBody.insertRow();
			row.append(
				textCell(invitation.workspace_name),
				textCell(invitation.role),
				textCell(formatDate(invitation.expires_at)),
			);
			const button = document.createElement("button");
			button.type = "button";
			button.className = "account-button";
			button.textContent = "Accept";
			button.setAttribute(
				"aria-label",
				`Accept invitation to ${invitation.workspace_name}`,
			);
			button.addEventListener(
				"click",
				() => void updateInvitationInbox({ id: invitation.id, button }),
			);
			row.insertCell().append(button);
		}
		if (invitations.length === 0) messages.push("No pending invitations.");
	} catch (error) {
		messages.push(requestMessage("Unable to load invitations.", error));
	} finally {
		if (invitationsRegion)
			invitationsRegion.hidden = invitationsBody.rows.length === 0;
		invitationsTable.removeAttribute("aria-busy");
		for (const button of invitationsBody.querySelectorAll("button"))
			button.disabled = false;
		refreshInvitationsButton.disabled = false;
		invitationsStatus.textContent = messages.join(" ");
		if (restoreFocus && document.activeElement === document.body) {
			if (accepted && openWorkspaceLink) openWorkspaceLink.focus();
			else if (selection?.button.isConnected) selection.button.focus();
			else refreshInvitationsButton.focus();
		}
	}
};

refreshInvitationsButton?.addEventListener(
	"click",
	() => void updateInvitationInbox(),
);

const loadAccount = async (): Promise<void> => {
	if (retryAccountButton) retryAccountButton.disabled = true;
	showMessage("Loading account…", "loading");
	const [profile, sessions] = await Promise.allSettled([
		loadProfile(),
		loadSessions(),
	]);
	const messages: string[] = [];
	if (profile.status === "rejected")
		messages.push(
			requestMessage("Unable to load account information.", profile.reason),
		);
	if (sessions.status === "rejected")
		messages.push(requestMessage("Unable to load sessions.", sessions.reason));
	showMessage(messages.join(" "));
	if (retryAccountButton) {
		retryAccountButton.disabled = false;
		retryAccountButton.classList.toggle("hidden", messages.length === 0);
	}
};

retryAccountButton?.addEventListener("click", () => void loadAccount());

let revokingSession = false;

const revokeSession = async (
	session: SessionInfo,
	button: HTMLButtonElement,
): Promise<void> => {
	if (revokingSession) return;
	const restoreFocus = button === document.activeElement;
	const confirmed = await confirmManagementAction(
		session.isCurrent ? "Revoke current session?" : "Revoke session?",
		session.isCurrent
			? "You will be signed out of this device."
			: "The device using this session will be signed out.",
		"Revoke session",
	);
	if (!confirmed || revokingSession || !button.isConnected) return;
	revokingSession = true;
	button.disabled = true;
	try {
		await authService.revokeSession(session.id);
		if (session.isCurrent) {
			authService.endSession(false);
			return;
		}
		button.closest("tr")?.remove();
		showMessage("Session revoked.", "success");
		try {
			await loadSessions();
		} catch (error) {
			showMessage(
				requestMessage("Session revoked. Unable to refresh sessions.", error),
			);
			retryAccountButton?.classList.remove("hidden");
		}
	} catch (error) {
		showMessage(requestMessage("Unable to revoke session.", error));
	} finally {
		revokingSession = false;
		button.disabled = false;
		if (restoreFocus && document.activeElement === document.body)
			(button.isConnected ? button : sessionsTitle)?.focus();
	}
};

logoutButton?.addEventListener("click", async () => {
	logoutButton.disabled = true;
	try {
		await authService.logOut();
		authService.endSession(false);
	} catch (error) {
		showMessage(requestMessage("Unable to log out.", error));
	} finally {
		logoutButton.disabled = false;
	}
});

logoutAllButton?.addEventListener("click", async () => {
	if (logoutAllButton.disabled) return;
	const confirmed = await confirmManagementAction(
		"Log out from all devices?",
		"All active sessions, including this one, will end.",
		"Log out everywhere",
	);
	if (!confirmed || logoutAllButton.disabled) return;
	logoutAllButton.disabled = true;
	try {
		await authService.logoutAll();
		authService.endSession(false);
	} catch (error) {
		showMessage(requestMessage("Unable to log out from all devices.", error));
	} finally {
		logoutAllButton.disabled = false;
	}
});

deleteAccountButton?.addEventListener("click", () => {
	if (!deleteAccountForm || !deleteAccountError || deleteAccountDialog?.open)
		return;
	clearFormError(deleteAccountForm, deleteAccountError);
	deleteAccountForm.reset();
	showManagementDialog(deleteAccountDialog);
});

cancelDeleteAccount?.addEventListener("click", () =>
	deleteAccountDialog?.close(),
);

deleteAccountDialog?.addEventListener("cancel", (event) => {
	if (confirmDeleteAccount?.disabled) event.preventDefault();
});

deleteAccountPassword?.addEventListener("input", () => {
	if (deleteAccountForm && deleteAccountError)
		clearFormError(deleteAccountForm, deleteAccountError);
});

deleteAccountForm?.addEventListener("submit", async (event) => {
	event.preventDefault();
	if (
		!deleteAccountError ||
		!confirmDeleteAccount ||
		confirmDeleteAccount.disabled
	)
		return;
	clearFormError(deleteAccountForm, deleteAccountError);
	const password = deleteAccountPassword?.value ?? "";
	if (!password) {
		showFormError(deleteAccountForm, deleteAccountError, {
			message: "Password is required.",
			field: "password",
		});
		return;
	}

	confirmDeleteAccount.disabled = true;
	confirmDeleteAccount.textContent = "Deleting account…";
	if (cancelDeleteAccount) cancelDeleteAccount.disabled = true;
	deleteAccountForm.setAttribute("aria-busy", "true");
	try {
		await authService.deleteAccount(password);
		authService.endSession(false);
	} catch (error) {
		const incorrect =
			error instanceof AuthRequestError && error.code === "invalid_credentials";
		deleteAccountForm.removeAttribute("aria-busy");
		showFormError(deleteAccountForm, deleteAccountError, {
			message: incorrect
				? "Incorrect password. Try again."
				: requestMessage("Unable to delete account.", error),
			field: incorrect ? "password" : undefined,
		});
		confirmDeleteAccount.disabled = false;
		confirmDeleteAccount.textContent = "Delete account";
		if (cancelDeleteAccount) cancelDeleteAccount.disabled = false;
	}
});

if (document.body.dataset.page === "account" && hasValidSession()) {
	void loadAccount();
	void updateInvitationInbox();
}
