export function showManagementDialog(dialog: HTMLDialogElement | null): void {
	if (!dialog || dialog.open) return;
	const opener = document.activeElement;
	dialog.showModal();
	dialog.addEventListener("close", function restoreFocus() {
		if (dialog.open) return;
		dialog.removeEventListener("close", restoreFocus);
		// With a removed opener, the browser can leave focus in the closed dialog.
		const active = document.activeElement;
		if (
			active &&
			active !== document.body &&
			active !== document.documentElement &&
			!active.closest("dialog:not([open])")
		)
			return;

		if (opener instanceof HTMLElement && opener.isConnected) {
			opener.focus();
			if (document.activeElement === opener) return;
		}
		const parent = [...document.querySelectorAll("dialog[open]")].at(-1);
		const fallback =
			parent?.querySelector<HTMLElement>("[autofocus]") ??
			document.querySelector<HTMLElement>('h1[tabindex="-1"]');
		fallback?.focus();
	});
}

let confirming = false;

export function confirmManagementAction(
	title: string,
	message: string,
	action: string,
	danger = true,
): Promise<boolean> {
	const dialog = document.querySelector<HTMLDialogElement>(
		"#management-confirmation",
	);
	const heading = dialog?.querySelector("h2");
	const description = dialog?.querySelector("p");
	const confirm = dialog?.querySelector<HTMLButtonElement>(
		'button[value="confirm"]',
	);
	if (
		!dialog ||
		!heading ||
		!description ||
		!confirm ||
		dialog.open ||
		confirming
	)
		return Promise.resolve(false);

	heading.textContent = title;
	description.textContent = message;
	confirm.textContent = action;
	confirm.classList.toggle("button-danger", danger);
	dialog.returnValue = "";
	showManagementDialog(dialog);
	confirming = true;

	return new Promise((resolve) => {
		dialog.addEventListener(
			"close",
			() => {
				confirming = false;
				resolve(dialog.returnValue === "confirm");
			},
			{ once: true },
		);
	});
}
