import { AuthService } from "./auth";

const authService = new AuthService();

export const hasValidSession = (): boolean =>
	authService.getSession() !== undefined;

const isPublicPage = (): boolean => {
	const { pathname } = window.location;
	return (
		pathname === "/" ||
		pathname.endsWith("/index.html") ||
		pathname.endsWith("/register.html")
	);
};

if (!isPublicPage() && !hasValidSession()) {
	authService.endSession(true);
}
