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

export const resolveLoginDestination = (page: URL): URL => {
	const token = /^#invite=([A-Za-z0-9_-]{43})$/.exec(page.hash)?.[1];
	if (token) return new URL(`html/invite.html#${token}`, page);

	const requestedPath = page.searchParams.get("next");
	if (requestedPath?.startsWith("/") && !requestedPath.startsWith("//")) {
		try {
			const destination = new URL(requestedPath, page.origin);
			if (destination.origin === page.origin) return destination;
		} catch {}
	}
	return new URL("html/dashboard.html", page);
};
