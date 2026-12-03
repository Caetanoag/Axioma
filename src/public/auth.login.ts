import { AuthRequestError, AuthService } from "./shared/auth";
import { bindAuthForm } from "./shared/auth-form";

bindAuthForm(document.querySelector<HTMLFormElement>("#auth-form"), {
	alternate: "register",
	pendingLabel: "Signing in…",
	authenticate: (data) =>
		new AuthService().login({
			email: String(data.get("email") ?? ""),
			password: String(data.get("password") ?? ""),
		}),
	explainError: (error) => {
		if (error instanceof AuthRequestError) {
			if (error.code === "invalid_credentials")
				return {
					message: "Email or password is incorrect.",
					field: "password",
				};
			return { message: error.message };
		}
		return { message: "Unable to sign in. Try again." };
	},
});
