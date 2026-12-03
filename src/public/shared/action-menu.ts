document.addEventListener("keydown", (event) => {
	if (event.key !== "Escape" || event.defaultPrevented) return;
	if (!(event.target instanceof HTMLElement)) return;

	const menu = event.target.closest<HTMLDetailsElement>(".action-menu[open]");
	const trigger = menu?.querySelector<HTMLElement>(":scope > summary");
	if (!menu || !trigger) return;

	event.preventDefault();
	menu.open = false;
	trigger.focus();
});
