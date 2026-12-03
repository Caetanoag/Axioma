import { AuthRequestError, AuthService, requestMessage } from "./shared/auth";
import {
	createAuthSwitchUrl,
	createInvitationLoginUrl,
	getInvitationToken,
} from "./shared/invitation-link";

type InvitationPreview = {
	workspace_name: string;
	role: string;
	expires_at: string;
};

const workspaceName = document.querySelector<HTMLElement>("#invite-workspace");
const status = document.querySelector<HTMLElement>("#invite-status");
const details = document.querySelector<HTMLElement>("#invite-details");
const role = document.querySelector<HTMLElement>("#invite-role");
const expiration = document.querySelector<HTMLElement>("#invite-expiration");
const error = document.querySelector<HTMLElement>("#invite-error");
const signIn = document.querySelector<HTMLAnchorElement>("#invite-sign-in");
const signUp = document.querySelector<HTMLAnchorElement>("#invite-sign-up");
const accept = document.querySelector<HTMLButtonElement>("#invite-accept");
const switchAccount = document.querySelector<HTMLButtonElement>(
	"#invite-switch-account",
);

const initInvitation = (): void => {
	if (
		!workspaceName ||
		!status ||
		!details ||
		!role ||
		!expiration ||
		!error ||
		!signIn ||
		!signUp ||
		!accept ||
		!switchAccount
	)
		return;

	const auth = new AuthService();
	let request: AbortController | undefined;

	const showError = (message: string): void => {
		error.textContent = message;
	};

	const showUnavailable = (): void => {
		workspaceName.textContent = "Invitation details";
		details.classList.add("hidden");
		accept.classList.add("hidden");
		status.textContent = "This invitation is no longer available.";
	};

	const loadPreview = async (): Promise<void> => {
		request?.abort();
		const load = new AbortController();
		request = load;
		const page = new URL(window.location.href);
		const token = getInvitationToken(page.hash);
		workspaceName.textContent = "Invitation details";
		details.classList.add("hidden");
		signIn.classList.add("hidden");
		signUp.classList.add("hidden");
		accept.classList.add("hidden");
		switchAccount.classList.add("hidden");
		accept.disabled = false;
		accept.textContent = "Accept invitation";
		switchAccount.disabled = false;
		showError("");

		if (!token) {
			status.textContent = "This invitation link is invalid.";
			return;
		}

		status.textContent = "Loading invitation…";
		try {
			const response = await fetch(`/invite/${token}`, {
				signal: load.signal,
				cache: "no-store",
				referrerPolicy: "no-referrer",
			});
			if (load.signal.aborted) return;
			if (response.status === 404) {
				showUnavailable();
				return;
			}
			if (!response.ok) throw new Error("Invitation preview failed.");
			const { invitation } = (await response.json()) as {
				invitation: InvitationPreview;
			};
			if (load.signal.aborted) return;
			workspaceName.textContent = invitation.workspace_name;
			role.textContent = invitation.role;
			expiration.textContent = new Date(invitation.expires_at).toLocaleString();
			details.classList.remove("hidden");
			if (auth.getSession()) {
				status.textContent = "";
				accept.classList.remove("hidden");
			} else {
				status.textContent =
					"Use the email address that received this invitation.";
				const login = createInvitationLoginUrl(page);
				if (login) {
					signIn.href = login.href;
					signIn.classList.remove("hidden");
					signUp.href = createAuthSwitchUrl(login, "register").href;
					signUp.classList.remove("hidden");
				}
			}
		} catch {
			if (load.signal.aborted) return;
			status.textContent = "";
			showError(
				"Unable to load the invitation. Refresh the page to try again.",
			);
		}
	};

	accept.addEventListener("click", async () => {
		const token = getInvitationToken(window.location.hash);
		const active = request;
		if (
			!token ||
			!active ||
			accept.disabled ||
			accept.classList.contains("hidden")
		)
			return;
		accept.disabled = true;
		accept.textContent = "Accepting invitation…";
		showError("");
		try {
			const response = await auth.fetchAuthenticated(
				`/invite/${token}/accept`,
				{
					method: "POST",
					signal: active.signal,
					referrerPolicy: "no-referrer",
				},
			);
			const { invitation } = (await response.json()) as {
				invitation: { workspace_id: string };
			};
			if (active.signal.aborted) return;
			localStorage.setItem("currentWorkspaceId", invitation.workspace_id);
			window.location.replace(
				new URL("./dashboard.html", window.location.href),
			);
		} catch (cause) {
			if (active.signal.aborted) return;
			if (cause instanceof AuthRequestError && cause.status === 404) {
				showUnavailable();
				status.focus();
			} else if (cause instanceof AuthRequestError && cause.status === 403) {
				accept.classList.add("hidden");
				showError(cause.message);
				switchAccount.classList.remove("hidden");
				switchAccount.focus();
			} else {
				showError(requestMessage("Unable to accept the invitation.", cause));
				error.focus();
			}
		} finally {
			if (!active.signal.aborted) {
				accept.disabled = false;
				accept.textContent = "Accept invitation";
			}
		}
	});

	switchAccount.addEventListener("click", async () => {
		if (switchAccount.disabled || switchAccount.classList.contains("hidden"))
			return;
		switchAccount.disabled = true;
		try {
			await auth.logOut();
			auth.endSession(true);
		} catch (cause) {
			showError(requestMessage("Unable to sign out.", cause));
		} finally {
			switchAccount.disabled = false;
		}
	});

	window.addEventListener("hashchange", () => void loadPreview());
	void loadPreview();
};

initInvitation();
