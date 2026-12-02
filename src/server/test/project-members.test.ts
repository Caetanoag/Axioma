import { describe, expect, it } from "bun:test";
import pool from "../db/pool";
import { api, authHeaders, registerUser, uid } from "./helpers";

function request(path: string, token?: string, method = "GET", body?: object) {
	return api(path, {
		method,
		headers: {
			...(token ? authHeaders(token) : {}),
			"Content-Type": "application/json",
		},
		body: body === undefined ? undefined : JSON.stringify(body),
	});
}

async function createWorkspace(token: string) {
	const response = await request("/workspaces", token, "POST", {
		name: `project-members-${uid()}`,
	});
	expect(response.status).toBe(201);
	return response.data.workspace.id as string;
}

async function createProject(
	token: string,
	workspaceId: string,
	visibility = "private",
) {
	const response = await request("/projects", token, "POST", {
		workspaceId,
		title: "Project members",
		visibility,
	});
	expect(response.status).toBe(201);
	const id: string = response.data.project.id;
	return { id, path: `/projects/${id}`, members: `/projects/${id}/members` };
}

describe("Project members", () => {
	it("grants private project access to an account outside the workspace and isolates other projects", async () => {
		const [owner, guest] = await Promise.all([registerUser(), registerUser()]);
		const workspaceId = await createWorkspace(owner.token);
		const project = await createProject(owner.token, workspaceId);
		const other = await createProject(owner.token, workspaceId);
		expect((await request(project.members)).status).toBe(401);
		const granted = await request(project.members, owner.token, "POST", {
			userId: guest.user.id,
			role: "editor",
		});
		expect(granted.status).toBe(201);
		expect(granted.data.member).toEqual({
			user_id: guest.user.id,
			username: guest.username,
			role: "editor",
			expires_at: null,
			granted_at: expect.any(String),
			granted_by: owner.user.id,
		});
		const listed = await request(project.members, owner.token);
		expect(listed.status).toBe(200);
		expect(
			listed.data.members.map((member: { role: string }) => member.role),
		).toEqual(["owner", "editor"]);
		expect((await request(project.members, guest.token)).status).toBe(403);
		expect(
			(await request(`/workspaces/${workspaceId}`, guest.token)).status,
		).toBe(403);
		const visible = await request(
			`/projects?workspaceId=${workspaceId}`,
			guest.token,
		);
		expect(
			visible.data.projects.map((item: { id: string }) => item.id),
		).toEqual([project.id]);
		expect(
			(await request(project.path, guest.token)).data.project.effectiveRole,
		).toBe("editor");
		expect((await request(other.path, guest.token)).status).toBe(403);
		expect((await request(`${project.path}/files`, guest.token)).status).toBe(
			200,
		);
		expect((await request(`${project.path}/tags`, guest.token)).status).toBe(
			200,
		);
	});

	it("updates role and expiration independently, renews an expired grant, and removes access", async () => {
		const [owner, guest] = await Promise.all([registerUser(), registerUser()]);
		const workspaceId = await createWorkspace(owner.token);
		const project = await createProject(owner.token, workspaceId);
		const member = `${project.members}/${guest.user.id}`;
		const expiresAt = new Date(Date.now() + 600_000).toISOString();
		expect(
			(
				await request(project.members, owner.token, "POST", {
					userId: guest.user.id,
					role: "reader",
					expiresAt,
				})
			).status,
		).toBe(201);
		const changed = await request(member, owner.token, "PATCH", {
			role: "commenter",
		});
		expect(changed.status).toBe(200);
		expect(changed.data.member).toMatchObject({
			role: "commenter",
			expires_at: expiresAt,
		});
		await pool.query(
			`update project_members set granted_at = now() - interval '2 days', expires_at = now() - interval '1 day'
			 where project_id = $1 and user_id = $2`,
			[project.id, guest.user.id],
		);
		expect((await request(project.path, guest.token)).status).toBe(403);
		expect((await request(`${project.path}/files`, guest.token)).status).toBe(
			403,
		);
		expect(
			(await request(`/projects?workspaceId=${workspaceId}`, guest.token)).data
				.projects,
		).toEqual([]);
		expect(
			(await request(project.members, owner.token)).data.members,
		).toContainEqual(
			expect.objectContaining({
				user_id: guest.user.id,
				expires_at: expect.any(String),
			}),
		);
		const renewed = await request(member, owner.token, "PATCH", {
			expiresAt: null,
		});
		expect(renewed.status).toBe(200);
		expect(renewed.data.member).toMatchObject({
			role: "commenter",
			expires_at: null,
		});
		expect((await request(project.path, guest.token)).status).toBe(200);
		expect((await request(member, owner.token, "DELETE")).status).toBe(204);
		expect((await request(project.path, guest.token)).status).toBe(403);
		expect((await request(member, owner.token, "DELETE")).status).toBe(404);
	});

	it("validates grant inputs, existing active accounts, and the owner membership", async () => {
		const [owner, guest, retired] = await Promise.all([
			registerUser(),
			registerUser(),
			registerUser(),
		]);
		const project = await createProject(
			owner.token,
			await createWorkspace(owner.token),
		);
		await pool.query("update users set deleted_at = now() where id = $1", [
			retired.user.id,
		]);
		const provide = (userId: string, role: string, expiresAt?: string) =>
			request(project.members, owner.token, "POST", {
				userId,
				role,
				expiresAt,
			});
		expect((await provide(guest.user.id, "owner")).status).toBe(400);
		expect((await provide(guest.user.id, "admin")).status).toBe(400);
		expect(
			(await provide(guest.user.id, "reader", "2000-01-01T00:00:00Z")).status,
		).toBe(400);
		expect((await provide("9223372036854775808", "reader")).status).toBe(400);
		expect((await provide("9223372036854775807", "reader")).status).toBe(404);
		expect((await provide(retired.user.id, "reader")).status).toBe(404);
		expect((await provide(owner.user.id, "reader")).status).toBe(409);
		const ownerPath = `${project.members}/${owner.user.id}`;
		expect(
			(await request(ownerPath, owner.token, "PATCH", { role: "reader" }))
				.status,
		).toBe(409);
		expect((await request(ownerPath, owner.token, "DELETE")).status).toBe(409);
		const grant = await provide(guest.user.id, "reader");
		expect(grant.status).toBe(201);
		expect((await provide(guest.user.id, "editor")).status).toBe(409);
		expect(
			(
				await request(
					`${project.members}/${guest.user.id}`,
					owner.token,
					"PATCH",
					{},
				)
			).status,
		).toBe(400);
	});

	it("denies management without ownership and respects archived projects and deleted workspaces", async () => {
		const [owner, guest] = await Promise.all([registerUser(), registerUser()]);
		const workspaceId = await createWorkspace(owner.token);
		const project = await createProject(owner.token, workspaceId, "public");
		expect((await request(project.members, guest.token)).status).toBe(403);
		const role = `project-manager-${uid()}`;
		await pool.query(
			`with manager_role as (
				insert into roles (scope, name) values ('project', $1) returning id
			), manager_permission as (
				insert into role_permissions (role_id, permission_id)
				select manager_role.id, p.id from manager_role cross join permissions p
				where p.code = 'project.member.manage'
			)
			insert into project_members (project_id, user_id, role_id)
			select $2, $3, id from manager_role`,
			[role, project.id, guest.user.id],
		);
		expect((await request(project.members, guest.token)).status).toBe(403);
		expect(
			(
				await request(project.members, guest.token, "POST", {
					userId: guest.user.id,
					role: "editor",
				})
			).status,
		).toBe(403);
		expect((await request(project.path, owner.token, "DELETE")).status).toBe(
			204,
		);
		expect((await request(project.members, owner.token)).status).toBe(404);
		expect(
			(await request(`${project.path}/restore`, owner.token, "POST")).status,
		).toBe(200);
		expect(
			(await request(`/workspaces/${workspaceId}`, owner.token, "DELETE"))
				.status,
		).toBe(204);
		expect((await request(project.members, owner.token)).status).toBe(404);
		expect(
			(
				await request(project.members, owner.token, "POST", {
					userId: guest.user.id,
					role: "editor",
				})
			).status,
		).toBe(404);
	});
});
