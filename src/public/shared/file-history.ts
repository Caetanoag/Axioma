export const fileVersionMessage = (value: string): string | undefined => {
	if (value.includes("\0"))
		throw new Error("Version messages must not contain null characters.");
	return value.trim() || undefined;
};

export const fileVersionPreviewLabel = (
	time: string,
	message: string | null,
): string => `${time} · ${message?.trim() || "No version note"}`;

export const fileVersionResultMessage = (
	action: "save" | "restore",
	createdVersion: boolean,
): string => {
	if (action === "save") {
		return createdVersion
			? "Version saved."
			: "File saved. A new version needs different content and at least 10 minutes since the last version.";
	}
	return createdVersion
		? "Version restored."
		: "Version restored. The saved file already matched this version.";
};
