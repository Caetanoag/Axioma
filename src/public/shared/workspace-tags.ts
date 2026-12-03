export const normalizeWorkspaceTag = (value: string): string => {
	const title = value.trim();
	// The API's string length check uses UTF-16 code units.
	if (!title || title.length > 50)
		throw new Error("Enter a tag with 1–50 characters.");
	if (title.includes("\0"))
		throw new Error("Tags must not contain null characters.");
	return title;
};

export const includesWorkspaceTag = (
	titles: string[],
	title: string,
): boolean =>
	titles.some((existing) => existing.toLowerCase() === title.toLowerCase());

export const mergeWorkspaceTags = (
	titles: string[],
	selected: string[],
): string[] => {
	const draft = [...titles];
	for (const value of selected) {
		const title = normalizeWorkspaceTag(value);
		if (!includesWorkspaceTag(draft, title)) draft.push(title);
	}
	if (draft.length > 20) throw new Error("Use up to 20 shared tags.");
	return draft;
};

export const readWorkspaceTags = (
	workspaceId: string,
	storage?: Pick<Storage, "getItem">,
): string[] => {
	try {
		const raw = (storage ?? localStorage).getItem(
			`workspaceTags:${workspaceId}`,
		);
		if (raw !== null) {
			const parsed: unknown = JSON.parse(raw);
			if (
				Array.isArray(parsed) &&
				parsed.every((item) => typeof item === "string")
			)
				return parsed;
		}
	} catch {
		// A missing or unreadable legacy value offers nothing to import.
	}
	return [];
};
