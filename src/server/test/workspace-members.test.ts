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

async function workspace(token: string) {
	const response = await request(token, "/workspaces", "POST", {
		name: `members-${uid()}`,
	});
	expect(response.status).toBe(201);
	return response.data.workspace.id as string;
}

async function addMember(
	workspaceId: string,
	userId: string,
	scope = "workspace",
) {
	const role = scope === "workspace" ? "admin" : "owner";
	const result = await pool.query(
		`insert into workspace_members (workspace_id, user_id, role_id)
		 select $1, $2, id from roles where scope = $3 and name = $4`,
		[workspaceId, userId, scope, role],
	);
	expect(result.rowCount).toBe(1);
}

describe("Workspace members", () => {
	it("lists active workspace members for members and denies outsiders", async () => {
		const [owner, admin, outsider, retired, wrongScope] = await Promise.all(
			Array.from({ length: 5 }, () => registerUser()),
		);
		const workspaceId = await workspace(owner.token);
		await addMember(workspaceId, admin.user.id);
		await addMember(workspaceId, retired.user.id);
		await addMember(workspaceId, wrongScope.user.id, "project");
		await pool.query("update users set deleted_at = now() where id = $1", [
			retired.user.id,
		]);
		const path = `/workspaces/${workspaceId}/members`;
		const list = await request(admin.token, path);
		expect(list.status).toBe(200);
		expect(list.data.members).toEqual([
			{
				user_id: owner.user.id,
				username: owner.username,
				role: "owner",
				joined_at: expect.any(String),
			},
			{
				user_id: admin.user.id,
				username: admin.username,
				role: "admin",
				joined_at: expect.any(String),
			},
		]);
		expect((await api(path)).status).toBe(401);
		expect((await request(outsider.token, path)).status).toBe(403);
		expect((await request(wrongScope.token, path)).status).toBe(403);
		expect(
			(await request(owner.token, "/workspaces/9223372036854775808/members"))
				.status,
		).toBe(400);
		expect(
			(await request(owner.token, "/workspaces/9223372036854775807/members"))
				.status,
		).toBe(404);
		expect(
			(await request(owner.token, `/workspaces/${workspaceId}`, "DELETE"))
				.status,
		).toBe(204);
		expect((await request(owner.token, path)).status).toBe(404);
	});

	it("uses role-change and removal permissions and protects the owner", async () => {
		const [owner, admin, target, outsider] = await Promise.all(
			Array.from({ length: 4 }, () => registerUser()),
		);
		const workspaceId = await workspace(owner.token);
		await addMember(workspaceId, admin.user.id);
		await addMember(workspaceId, target.user.id);
		const path = `/workspaces/${workspaceId}/members`;
		const targetPath = `${path}/${target.user.id}`;
		const ownerPath = `${path}/${owner.user.id}`;
		const limitedRole = `limited-${uid()}`;
		await pool.query(
			"insert into roles (scope, name) values ('workspace', $1)",
			[limitedRole],
		);
		expect(
			(await request(admin.token, targetPath, "PATCH", { role: limitedRole }))
				.status,
		).toBe(403);
		expect((await request(outsider.token, targetPath, "DELETE")).status).toBe(
			403,
		);
		expect(
			(await request(owner.token, targetPath, "PATCH", { role: "editor" }))
				.status,
		).toBe(400);
		expect(
			(
				await request(owner.token, `${path}/${outsider.user.id}`, "PATCH", {
					role: "owner",
				})
			).status,
		).toBe(404);
		expect(
			(await request(owner.token, ownerPath, "PATCH", { role: "admin" }))
				.status,
		).toBe(409);
		expect((await request(admin.token, ownerPath, "DELETE")).status).toBe(409);
		const changed = await request(owner.token, targetPath, "PATCH", {
			role: limitedRole,
		});
		expect(changed.status).toBe(200);
		expect(changed.data.member).toMatchObject({
			user_id: target.user.id,
			role: limitedRole,
		});
		expect(
			(await request(target.token, `${path}/${admin.user.id}`, "DELETE"))
				.status,
		).toBe(403);
		expect((await request(admin.token, targetPath, "DELETE")).status).toBe(204);
		expect((await request(target.token, path)).status).toBe(403);
		expect((await request(owner.token, targetPath, "DELETE")).status).toBe(404);
	});

	it("transfers ownership to an active member and keeps the creator ID", async () => {
		const [owner, nextOwner, retired] = await Promise.all(
			Array.from({ length: 3 }, () => registerUser()),
		);
		const workspaceId = await workspace(owner.token);
		await addMember(workspaceId, nextOwner.user.id);
		await addMember(workspaceId, retired.user.id);
		await pool.query("update users set deleted_at = now() where id = $1", [
			retired.user.id,
		]);
		const workspacePath = `/workspaces/${workspaceId}`;
		const path = `${workspacePath}/members`;
		expect(
			(
				await request(owner.token, `${path}/${retired.user.id}`, "PATCH", {
					role: "owner",
				})
			).status,
		).toBe(404);
		const transferred = await request(
			owner.token,
			`${path}/${nextOwner.user.id}`,
			"PATCH",
			{ role: "owner" },
		);
		expect(transferred.status).toBe(200);
		expect(transferred.data.member).toMatchObject({
			user_id: nextOwner.user.id,
			role: "owner",
		});
		const oldDetails = await request(owner.token, workspacePath);
		expect(oldDetails.data.workspace).toMatchObject({
			role: "admin",
			owner_id: owner.user.id,
		});
		expect((await request(owner.token, workspacePath, "DELETE")).status).toBe(
			403,
		);
		expect(
			(await request(nextOwner.token, `${path}/${owner.user.id}`, "DELETE"))
				.status,
		).toBe(204);
		const newDetails = await request(nextOwner.token, workspacePath);
		expect(newDetails.data.workspace).toMatchObject({
			role: "owner",
			owner_id: owner.user.id,
		});
		expect(
			(await request(nextOwner.token, workspacePath, "DELETE")).status,
		).toBe(204);
	});

	it("serializes simultaneous transfers and prevents delegated roles from taking ownership", async () => {
		const [owner, first, second, delegate] = await Promise.all(
			Array.from({ length: 4 }, () => registerUser()),
		);
		const workspaceId = await workspace(owner.token);
		await addMember(workspaceId, first.user.id);
		await addMember(workspaceId, second.user.id);
		await addMember(workspaceId, delegate.user.id);
		const path = `/workspaces/${workspaceId}/members`;
		const role = `delegate-${uid()}`;
		await pool.query(
			`with new_role as (
				insert into roles (scope, name) values ('workspace', $1) returning id
			)
			insert into role_permissions (role_id, permission_id)
			select new_role.id, permissions.id from new_role cross join permissions
			where permissions.code = 'workspace.member.update_role'`,
			[role],
		);
		expect(
			(
				await request(owner.token, `${path}/${delegate.user.id}`, "PATCH", {
					role,
				})
			).status,
		).toBe(200);
		expect(
			(
				await request(delegate.token, `${path}/${first.user.id}`, "PATCH", {
					role: "owner",
				})
			).status,
		).toBe(403);
		const transfers = await Promise.all(
			[first, second].map((member) =>
				request(owner.token, `${path}/${member.user.id}`, "PATCH", {
					role: "owner",
				}),
			),
		);
		expect(transfers.map(({ status }) => status).sort()).toEqual([200, 403]);
		const succeeded = transfers.find(({ status }) => status === 200);
		const list = await request(owner.token, path);
		expect(
			list.data.members.filter(
				(member: { role: string }) => member.role === "owner",
			),
		).toEqual([succeeded?.data.member]);
	});
	it("serializes workspace deletion against transfer by the current owner", async () => {
		const [owner, nextOwner] = await Promise.all([
			registerUser(),
			registerUser(),
		]);
		const workspaceId = await workspace(owner.token);
		await addMember(workspaceId, nextOwner.user.id);

		const path = `/workspaces/${workspaceId}`;
		const [transfer, deletion] = await Promise.all([
			request(owner.token, `${path}/members/${nextOwner.user.id}`, "PATCH", {
				role: "owner",
			}),
			request(owner.token, path, "DELETE"),
		]);
		expect([
			[200, 403],
			[404, 204],
		]).toContainEqual([transfer.status, deletion.status]);
	});
});
