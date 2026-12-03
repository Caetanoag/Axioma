export const isInvitationPage = (pathname: string): boolean =>
	pathname.endsWith("/html/invite.html");

export const getInvitationToken = (fragment: string): string | undefined =>
	/^#([A-Za-z0-9_-]{43})$/.exec(fragment)?.[1];

export const createInvitationLink = (
	inviteUrl: string,
	dashboardHref: string,
): URL | undefined => {
	const token = /^\/invite\/([A-Za-z0-9_-]{43})$/.exec(inviteUrl)?.[1];
	if (!token) return undefined;
	const link = new URL("./invite.html", dashboardHref);
	link.hash = token;
	return link;
};

export const createInvitationLoginUrl = (page: URL): URL | undefined => {
	if (!isInvitationPage(page.pathname)) return undefined;
	const token = getInvitationToken(page.hash);
	if (!token) return undefined;
	const login = new URL("../index.html", page);
	login.hash = `invite=${token}`;
	return login;
};

const authRoot = (page: URL): URL =>
	new URL(page.pathname.endsWith("/html/register.html") ? "../" : "./", page);

const authInvitationToken = (fragment: string): string | undefined =>
	/^#invite=([A-Za-z0-9_-]{43})$/.exec(fragment)?.[1];

const localDestination = (page: URL): URL | undefined => {
	const requestedPath = page.searchParams.get("next");
	if (!requestedPath?.startsWith("/") || requestedPath.startsWith("//")) return;
	try {
		const destination = new URL(requestedPath, page.origin);
		if (destination.origin === page.origin) {
			if (isInvitationPage(destination.pathname)) destination.search = "";
			return destination;
		}
	} catch {}
};

export const createAuthSwitchUrl = (
	page: URL,
	target: "login" | "register",
): URL => {
	const destination = new URL(
		target === "register" ? "html/register.html" : "index.html",
		authRoot(page),
	);
	const next = localDestination(page);
	const invitation = next && isInvitationPage(next.pathname) ? next : undefined;
	const token =
		authInvitationToken(page.hash) ??
		(invitation ? getInvitationToken(invitation.hash) : undefined);
	if (token) destination.hash = `invite=${token}`;
	else if (next && !invitation)
		destination.searchParams.set(
			"next",
			next.pathname + next.search + next.hash,
		);
	return destination;
};

export const resolveLoginDestination = (page: URL): URL => {
	const token = authInvitationToken(page.hash);
	if (token) return new URL(`html/invite.html#${token}`, authRoot(page));
	return (
		localDestination(page) ?? new URL("html/dashboard.html", authRoot(page))
	);
};
