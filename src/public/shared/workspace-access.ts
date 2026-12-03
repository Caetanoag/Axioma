export const workspaceActions = (role: string | undefined) => {
	const owner = role === "owner";
	const admin = role === "admin";
	return {
		edit: owner || admin,
		createProject: owner || admin,
		deleteWorkspace: owner,
		updateMember: owner,
		removeMember: owner || admin,
		inviteMember: owner || admin,
	};
};
