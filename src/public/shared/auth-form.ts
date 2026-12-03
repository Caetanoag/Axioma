import {
	createAuthSwitchUrl,
	resolveLoginDestination,
} from "./invitation-link";

type AuthFormError = { message: string; field?: string };

export function clearFormError(
	form: HTMLFormElement,
	feedback: HTMLElement,
): void {
	feedback.textContent = "";
	for (const field of form.querySelectorAll("[aria-errormessage]")) {
		if (field.getAttribute("aria-errormessage") !== feedback.id) continue;
		field.removeAttribute("aria-errormessage");
		field.removeAttribute("aria-invalid");
	}
}

export function showFormError(
	form: HTMLFormElement,
	feedback: HTMLElement,
	error: AuthFormError,
): void {
	const field = error.field ? form.elements.namedItem(error.field) : null;
	feedback.textContent = error.message;
	if (field instanceof HTMLElement) {
		field.setAttribute("aria-invalid", "true");
		field.setAttribute("aria-errormessage", feedback.id);
		field.focus();
	} else {
		feedback.focus();
	}
}

export function bindAuthForm(
	form: HTMLFormElement | null,
	options: {
		alternate: "login" | "register";
		pendingLabel: string;
		authenticate: (data: FormData) => Promise<unknown>;
		explainError: (error: unknown) => AuthFormError;
		validate?: (data: FormData) => AuthFormError | undefined;
	},
): void {
	const error = document.getElementById("error-container");
	const submit = form?.querySelector<HTMLButtonElement>("button[type=submit]");
	const alternate = document.querySelector<HTMLAnchorElement>("#auth-switch");
	if (!form || !error || !submit || !alternate) return;
	const updateAlternate = () => {
		alternate.href = createAuthSwitchUrl(
			new URL(window.location.href),
			options.alternate,
		).href;
	};
	updateAlternate();
	window.addEventListener("hashchange", updateAlternate);

	let submitting = false;
	const submitLabel = submit.textContent;
	form.addEventListener("input", (event) => {
		if (
			event.target instanceof HTMLElement &&
			event.target.getAttribute("aria-errormessage") === error.id
		)
			clearFormError(form, error);
	});
	form.addEventListener("submit", async (event) => {
		event.preventDefault();
		if (submitting) return;
		clearFormError(form, error);
		const input = new FormData(form);
		const validation = options.validate?.(input);
		if (validation) {
			showFormError(form, error, validation);
			return;
		}

		submitting = true;
		const destination = resolveLoginDestination(new URL(window.location.href));
		submit.disabled = true;
		submit.textContent = options.pendingLabel;
		form.setAttribute("aria-busy", "true");
		try {
			await options.authenticate(input);
			window.location.assign(destination);
		} catch (cause) {
			submitting = false;
			submit.disabled = false;
			submit.textContent = submitLabel;
			form.removeAttribute("aria-busy");
			showFormError(form, error, options.explainError(cause));
		}
	});
}
