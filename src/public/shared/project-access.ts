export const canManageProject = (role?: string): boolean => role === "owner";

export const getProjectFileAccess = (role?: string) => ({
	canWrite: role === "owner" || role === "editor",
	canDelete: role === "owner",
});
