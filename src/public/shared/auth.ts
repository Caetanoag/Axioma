import { createInvitationLoginUrl, isInvitationPage } from "./invitation-link";

export type Session = {
	token: string;
	expiresAt: string; // ISO
};
export type SessionInfo = {
	id: string;
	maskedToken: string;
	created_at: string;
	expires_at: string;
	last_used_at: string | null;
	isCurrent: boolean;
};
export type User = {
	id: number;
	username: string;
	email: string;
	created_at: string;
	last_login_at: string | null;
};
export type LoginInput = { email: string; password: string };
export type RegisterInput = LoginInput & { username: string };
export type AuthResult = { user: User; session: Session };

export class AuthRequestError extends Error {
	constructor(
		message: string,
		public readonly status: number,
		public readonly code: string,
		public readonly log?: string,
	) {
		super(message);
	}
}

export const requestMessage = (context: string, error: unknown): string =>
	error instanceof AuthRequestError ? `${context} ${error.message}` : context;

const requestError = async (response: Response): Promise<AuthRequestError> => {
	const data = (await response.json().catch(() => undefined)) as
		| { error?: string; message?: string; log?: string }
		| undefined;
	return new AuthRequestError(
		data?.message ?? `Request failed with status ${response.status}`,
		response.status,
		data?.error ?? "unknown_error",
		data?.log,
	);
};

export class AuthService {
	private async postAuth(
		path: "/login" | "/register",
		body: LoginInput | RegisterInput,
	): Promise<AuthResult> {
		const response = await fetch(`/auth${path}`, {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify(body),
		});

		if (!response.ok) throw await requestError(response);

		const result = (await response.json()) as AuthResult;
		localStorage.setItem("session", JSON.stringify(result.session));
		return result;
	}
	public async fetchAuthenticated(
		path: string,
		init: RequestInit = {},
	): Promise<Response> {
		const session = this.getSession();
		if (!session) {
			this.endSession(true);
			throw new AuthRequestError(
				"Invalid or expired session",
				401,
				"invalid_session",
			);
		}

		const url = new URL(path, window.location.origin);
		if (url.origin !== window.location.origin)
			throw new Error("Invalid API URL");
		const headers = new Headers(init.headers);
		headers.set("Authorization", `Bearer ${session.token}`);
		if (init.body) headers.set("Content-Type", "application/json");

		const response = await fetch(url.toString(), {
			...init,
			headers,
		});
		if (!response.ok) {
			const error = await requestError(response);
			if (error.status === 401 && error.code === "invalid_session") {
				const current = this.getSession();
				if (!current || current.token === session.token) this.endSession(true);
			}
			throw error;
		}
		return response;
	}
	public getSession(): Session | undefined {
		const raw = localStorage.getItem("session");
		if (!raw) return undefined;
		try {
			const parsed: unknown = JSON.parse(raw);
			if (
				typeof parsed === "object" &&
				parsed !== null &&
				"token" in parsed &&
				typeof parsed.token === "string" &&
				parsed.token.length > 0 &&
				"expiresAt" in parsed &&
				typeof parsed.expiresAt === "string" &&
				Date.parse(parsed.expiresAt) > Date.now()
			) {
				return parsed as Session;
			}
		} catch {}
		return undefined;
	}
	public async getCurrentUser(): Promise<User> {
		const response = await this.fetchAuthenticated("/auth/me");
		const data = (await response.json()) as { user: User };
		return data.user;
	}
	public endSession(returnToPage: boolean): void {
		localStorage.removeItem("session");
		localStorage.removeItem("currentWorkspaceId");
		const { href, pathname, search, hash } = window.location;
		const loginUrl =
			(returnToPage && createInvitationLoginUrl(new URL(href))) ||
			new URL("../index.html", href);
		if (returnToPage && !isInvitationPage(pathname))
			loginUrl.searchParams.set("next", `${pathname}${search}${hash}`);
		window.location.replace(loginUrl.toString());
	}

	public async logOut(): Promise<void> {
		await this.fetchAuthenticated("/auth/logout", { method: "POST" });
	}
	public login(input: LoginInput): Promise<AuthResult> {
		return this.postAuth("/login", input);
	}

	public register(input: RegisterInput): Promise<AuthResult> {
		return this.postAuth("/register", input);
	}
	public async getSessions(): Promise<SessionInfo[]> {
		const response = await this.fetchAuthenticated("/auth/sessions");
		const data = (await response.json()) as { sessions: SessionInfo[] };
		return data.sessions;
	}
	public async revokeSession(id: string): Promise<void> {
		await this.fetchAuthenticated(`/auth/sessions/${id}`, { method: "DELETE" });
	}
	public async logoutAll(): Promise<void> {
		await this.fetchAuthenticated("/auth/logout-all", { method: "POST" });
	}
	public async deleteAccount(password: string): Promise<void> {
		await this.fetchAuthenticated("/auth/account", {
			method: "DELETE",
			body: JSON.stringify({ password }),
		});
	}
}
