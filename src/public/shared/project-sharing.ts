export const isProjectAccountId = (id: string): boolean =>
	/^[1-9][0-9]{0,18}$/.test(id) &&
	(id.length < 19 || id <= "9223372036854775807");

export const projectGrantExpired = (
	expiresAt: string | null,
	now = Date.now(),
): boolean => expiresAt !== null && Date.parse(expiresAt) <= now;

export const projectMemberExpiration = (
	mode: string,
	value: string,
	editing: boolean,
	now = Date.now(),
): string | null | undefined => {
	if (mode === "keep") return undefined;
	if (mode === "none") return editing ? null : undefined;

	const date = new Date(value);
	if (
		!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value) ||
		!Number.isFinite(date.getTime())
	)
		throw new Error("Enter a valid expiration date and time.");

	// Reject dates and local times that the Date constructor silently normalizes.
	const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
	if (local.toISOString().slice(0, 16) !== value)
		throw new Error("Enter a valid expiration date and time.");
	if (date.getTime() <= now)
		throw new Error("Expiration must be in the future.");
	return date.toISOString();
};
