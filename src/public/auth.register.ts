import { AuthRequestError, AuthService } from "./shared/auth";
import { bindAuthForm } from "./shared/auth-form";

bindAuthForm(document.querySelector<HTMLFormElement>("#register-form"), {
	alternate: "login",
	pendingLabel: "Creating account…",
	validate: (data) =>
		data.get("password") !== data.get("confirm-password")
			? { message: "The passwords do not match.", field: "confirm-password" }
			: undefined,
	authenticate: (data) =>
		new AuthService().register({
			username: String(data.get("username") ?? ""),
			email: String(data.get("email") ?? ""),
			password: String(data.get("password") ?? ""),
		}),
	explainError: (error) => {
		if (error instanceof AuthRequestError) {
			if (error.code === "email_in_use")
				return {
					message: "This email address is already registered.",
					field: "email",
				};
			if (error.code === "username_in_use")
				return {
					message: "This username is already taken.",
					field: "username",
				};
			return { message: error.message };
		}
		return { message: "Unable to create the account. Try again." };
	},
});
