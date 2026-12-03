import { expect, test } from "bun:test";
import { workspaceActions } from "../shared/workspace-access";

test("owners can manage roles and delete a workspace", () => {
	expect(workspaceActions("owner")).toEqual({
		edit: true,
		createProject: true,
		deleteWorkspace: true,
		updateMember: true,
		removeMember: true,
		inviteMember: true,
	});
});

test("admins can edit the workspace, create projects and remove eligible members", () => {
	expect(workspaceActions("admin")).toEqual({
		edit: true,
		createProject: true,
		deleteWorkspace: false,
		updateMember: false,
		removeMember: true,
		inviteMember: true,
	});
});

test("unknown or missing roles are not treated as default administrators", () => {
	for (const role of [undefined, "editor", "custom"]) {
		expect(Object.values(workspaceActions(role))).not.toContain(true);
	}
});
