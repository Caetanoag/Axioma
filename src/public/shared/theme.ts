export function bindThemeControl(
	control: Pick<HTMLSelectElement, "value" | "addEventListener">,
	root: Pick<HTMLElement, "dataset">,
	getStorage: () => Pick<Storage, "setItem" | "removeItem">,
): void {
	control.value = root.dataset.theme ?? "system";
	control.addEventListener("change", () => {
		const preference = control.value;
		const explicit = preference === "light" || preference === "dark";

		if (explicit) {
			root.dataset.theme = preference;
		} else {
			delete root.dataset.theme;
		}

		try {
			const storage = getStorage();
			if (explicit) {
				storage.setItem("axioma.theme", preference);
			} else {
				storage.removeItem("axioma.theme");
			}
		} catch {
			// A browser that blocks storage can still apply the theme on this page.
		}
	});
}
