type ProjectAction =
	| "edit"
	| "tags"
	| "share"
	| "fork"
	| "archive"
	| "restore"
	| "delete";

export function projectRowActions(
	ownerId: string,
	accountId: string | undefined,
	archived: boolean,
): ProjectAction[] {
	const ownsProject = ownerId === accountId;
	if (archived) return ownsProject ? ["restore", "delete"] : [];
	return ownsProject ? ["edit", "tags", "share", "fork", "archive"] : ["tags"];
}

export function emptyProjectListMessage(
	archived: boolean,
	workspace: string | undefined,
	hasWorkspaces: boolean | undefined,
): string {
	const projects = archived ? "archived projects" : "projects";
	if (workspace) return `No ${projects} in this workspace.`;
	if (!archived && hasWorkspaces === false) return "No workspaces yet.";
	return `No accessible ${projects}.`;
}
