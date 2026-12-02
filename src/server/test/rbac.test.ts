import { describe, expect, it } from "bun:test";
import pool from "../db/pool";
import { api, authHeaders, registerUser, uid } from "./helpers";

function request(token: string, path: string, method = "GET", body?: object) {
	return api(path, {
		method,
		headers: { ...authHeaders(token), "Content-Type": "application/json" },
		body: body === undefined ? undefined : JSON.stringify(body),
	});
}

async function createProject(visibility = "private") {
	const owner = await registerUser();
	const workspace = await request(owner.token, "/workspaces", "POST", {
		name: `rbac-${uid()}`,
	});
	expect(workspace.status).toBe(201);
	const workspaceId: string = workspace.data.workspace.id;
	const project = await request(owner.token, "/projects", "POST", {
		workspaceId,
		title: "RBAC project",
		visibility,
	});
	expect(project.status).toBe(201);
	const projectId: string = project.data.project.id;
	const files = await request(owner.token, `/projects/${projectId}/files`);
	expect(files.status).toBe(200);
	const fileId: string = files.data.files[0].id;
	return { owner, workspaceId, projectId, fileId };
}

async function grantProjectRole(
	projectId: string,
	userId: string,
	scope: string,
	role: string,
	expired = false,
) {
	const result = await pool.query(
		`insert into project_members (project_id, user_id, role_id, granted_at, expires_at)
		 select $1, $2, id, now() - interval '2 days',
		        case when $5 then now() - interval '1 day' end
		 from roles where scope = $3 and name = $4`,
		[projectId, userId, scope, role, expired],
	);
	expect(result.rowCount).toBe(1);
}

describe("Database role permissions", () => {
	it("allows editors to save files but denies project metadata, tags, archive and file deletion", async () => {
		const { owner, projectId, fileId } = await createProject();
		const editor = await registerUser();
		await grantProjectRole(projectId, editor.user.id, "project", "editor");
		const detail = await request(editor.token, `/projects/${projectId}`);
		expect(detail.status).toBe(200);
		expect(detail.data.project.effectiveRole).toBe("editor");
		expect(
			(
				await request(editor.token, `/files/${fileId}`, "PUT", {
					fileContent: "Edited",
				})
			).status,
		).toBe(200);
		const secondary = await request(
			editor.token,
			`/projects/${projectId}/files`,
			"POST",
			{ filePath: "/other.tex", fileContent: "Other" },
		);
		expect(secondary.status).toBe(201);
		expect(
			(
				await request(editor.token, `/projects/${projectId}`, "PATCH", {
					title: "Changed",
				})
			).status,
		).toBe(403);
		expect(
			(
				await request(editor.token, `/projects/${projectId}/tags`, "PUT", {
					tags: [],
				})
			).status,
		).toBe(403);
		expect(
			(await request(editor.token, `/projects/${projectId}`, "DELETE")).status,
		).toBe(403);
		expect(
			(
				await request(
					editor.token,
					`/files/${secondary.data.file.id}`,
					"DELETE",
				)
			).status,
		).toBe(403);
		expect(
			(await request(owner.token, `/files/${secondary.data.file.id}`, "DELETE"))
				.status,
		).toBe(204);
	});

	it("denies expired and wrong-scope project members on every read path", async () => {
		const { workspaceId, projectId, fileId } = await createProject();
		const expired = await registerUser();
		const wrongScope = await registerUser();
		await grantProjectRole(
			projectId,
			expired.user.id,
			"project",
			"reader",
			true,
		);
		await grantProjectRole(projectId, wrongScope.user.id, "workspace", "owner");

		for (const { token } of [expired, wrongScope]) {
			const listing = await request(
				token,
				`/projects?workspaceId=${workspaceId}`,
			);
			expect(listing.status).toBe(200);
			expect(listing.data.projects).toEqual([]);
			for (const path of [
				`/projects/${projectId}`,
				`/projects/${projectId}/tags`,
				`/projects/${projectId}/files`,
				`/files/${fileId}`,
			]) {
				expect((await request(token, path)).status).toBe(403);
			}
			expect(
				(await request(token, `/files/${fileId}/compile`, "POST")).status,
			).toBe(403);
		}
	});

	it("uses permission grants for custom project roles and keeps file reads separate from project detail", async () => {
		const { owner, projectId, fileId } = await createProject();
		const member = await registerUser();
		await pool.query(
			`update project_members set expires_at = now() - interval '1 day',
			        granted_at = now() - interval '2 days'
			 where project_id = $1 and user_id = $2`,
			[projectId, owner.user.id],
		);
		expect((await request(owner.token, `/projects/${projectId}`)).status).toBe(
			403,
		);
		const name = `view-${uid()}`;
		const {
			rows: [role],
		} = await pool.query(
			"insert into roles (scope, name) values ('project', $1) returning id",
			[name],
		);
		await grantProjectRole(projectId, member.user.id, "project", name);
		expect((await request(member.token, `/projects/${projectId}`)).status).toBe(
			403,
		);
		await pool.query(
			"insert into role_permissions (role_id, permission_id) select $1, id from permissions where code = 'project.view'",
			[role.id],
		);
		const detail = await request(member.token, `/projects/${projectId}`);
		expect(detail.status).toBe(200);
		expect(detail.data.project.effectiveRole).toBe(name);
		expect(
			(await request(member.token, `/projects/${projectId}/files`)).status,
		).toBe(403);
		expect((await request(member.token, `/files/${fileId}`)).status).toBe(403);
		expect(
			(await request(member.token, `/files/${fileId}/compile`, "POST")).status,
		).toBe(403);
		await pool.query(
			"insert into role_permissions (role_id, permission_id) select $1, id from permissions where code = 'project.update'",
			[role.id],
		);
		const updated = await request(
			member.token,
			`/projects/${projectId}/tags`,
			"PUT",
			{ tags: [{ title: "RBAC" }] },
		);
		expect(updated.status).toBe(200);
		expect(updated.data.tags[0].title).toBe("RBAC");
	});

	it("allows public and workspace visibility to read and compile with the correct scope", async () => {
		const publicProject = await createProject("public");
		const { workspaceId, projectId, fileId } = await createProject("workspace");
		const other = await registerUser();
		await pool.query(
			`insert into workspace_members (workspace_id, user_id, role_id)
			select $1, $2, id from roles where scope = 'project' and name = 'owner'`,
			[workspaceId, other.user.id],
		);
		expect((await request(other.token, "/workspaces")).data.workspaces).toEqual(
			[],
		);
		expect((await request(other.token, `/projects/${projectId}`)).status).toBe(
			403,
		);
		expect(
			(await request(other.token, `/files/${fileId}/compile`, "POST")).status,
		).toBe(403);
		await pool.query(
			`update workspace_members set role_id = (select id from roles where scope = 'workspace' and name = 'admin')
			where workspace_id = $1 and user_id = $2`,
			[workspaceId, other.user.id],
		);
		for (const source of [publicProject, { projectId, fileId }]) {
			expect(
				(await request(other.token, `/projects/${source.projectId}/tags`))
					.status,
			).toBe(200);
			expect(
				(await request(other.token, `/files/${source.fileId}`)).status,
			).toBe(200);
			expect(
				(await request(other.token, `/files/${source.fileId}/compile`, "POST"))
					.status,
			).toBe(200);
			expect(
				(
					await request(other.token, `/files/${source.fileId}`, "PUT", {
						fileContent: "Changed",
					})
				).status,
			).toBe(403);
		}
	});

	it("uses workspace grants for workspace mutations and project creation", async () => {
		const { owner, workspaceId } = await createProject();
		const member = await registerUser();
		const {
			rows: [role],
		} = await pool.query(
			"insert into roles (scope, name) values ('workspace', $1) returning id",
			[`custom-${uid()}`],
		);
		await pool.query(
			"insert into workspace_members (workspace_id, user_id, role_id) values ($1, $2, $3)",
			[workspaceId, member.user.id, role.id],
		);
		const create = () =>
			request(member.token, "/projects", "POST", {
				workspaceId,
				title: "New project",
			});
		const update = () =>
			request(member.token, `/workspaces/${workspaceId}`, "PATCH", {
				name: "Updated workspace",
			});
		expect((await create()).status).toBe(403);
		expect((await update()).status).toBe(403);
		await pool.query(
			"insert into role_permissions (role_id, permission_id) select $1, id from permissions where code in ('workspace.project.create', 'workspace.update')",
			[role.id],
		);
		expect((await create()).status).toBe(201);
		expect((await update()).status).toBe(200);
		expect(
			(await request(member.token, `/workspaces/${workspaceId}`, "DELETE"))
				.status,
		).toBe(403);
		expect(
			(await request(owner.token, `/workspaces/${workspaceId}`, "DELETE"))
				.status,
		).toBe(204);
	});

	it("hides active and archived projects when the parent workspace is deleted", async () => {
		const { owner, workspaceId, projectId, fileId } =
			await createProject("public");
		const archived = await request(owner.token, "/projects", "POST", {
			workspaceId,
			title: "Archived project",
		});
		expect(archived.status).toBe(201);
		const archivedId = archived.data.project.id;
		expect(
			(await request(owner.token, `/projects/${archivedId}`, "DELETE")).status,
		).toBe(204);
		expect(
			(await request(owner.token, `/workspaces/${workspaceId}`, "DELETE"))
				.status,
		).toBe(204);
		for (const query of ["", "&archived=true"]) {
			const listing = await request(
				owner.token,
				`/projects?workspaceId=${workspaceId}${query}`,
			);
			expect(listing.status).toBe(200);
			expect(listing.data.projects).toEqual([]);
		}
		for (const path of [
			`/projects/${projectId}`,
			`/projects/${projectId}/tags`,
			`/projects/${projectId}/files`,
			`/files/${fileId}`,
		]) {
			expect((await request(owner.token, path)).status).toBe(404);
		}
		expect(
			(await request(owner.token, `/files/${fileId}/compile`, "POST")).status,
		).toBe(404);
		expect(
			(await request(owner.token, `/projects/${archivedId}/restore`, "POST"))
				.status,
		).toBe(404);
		expect(
			(
				await request(owner.token, "/projects", "POST", {
					workspaceId,
					title: "Unavailable",
				})
			).status,
		).toBe(403);
	});
});
