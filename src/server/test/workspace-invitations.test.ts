import { describe, expect, it } from "bun:test";
import { createHash } from "node:crypto";
import pool from "../db/pool";
import { api, authHeaders, registerUser, uid } from "./helpers";

const ACCOUNT_INVITATIONS = "/users/me/invitations";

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
	const name = `invitations-${uid()}`;
	const response = await request("/workspaces", token, "POST", { name });
	expect(response.status).toBe(201);
	const id: string = response.data.workspace.id;
	return { id, name, path: `/workspaces/${id}/invitations` };
}

async function invite(path: string, token: string, email: string) {
	const response = await request(path, token, "POST", { email, role: "admin" });
	expect(response.status).toBe(201);
	return response.data as { inviteUrl: string; invitation: { id: string } };
}

describe("Workspace invitations", () => {
	it("lets permission holders manage invitations and stores only a hash and returns the link on creation", async () => {
		const [owner, admin, outsider] = await Promise.all([
			registerUser(),
			registerUser(),
			registerUser(),
		]);
		const workspace = await createWorkspace(owner.token);
		expect((await request(workspace.path, outsider.token)).status).toBe(403);
		expect(
			(
				await request(workspace.path, outsider.token, "POST", {
					email: outsider.email,
					role: "admin",
				})
			).status,
		).toBe(403);
		await pool.query(
			`insert into workspace_members (workspace_id, user_id, role_id)
			 select $1, $2, id from roles where scope = 'workspace' and name = 'admin'`,
			[workspace.id, admin.user.id],
		);
		for (const role of ["owner", "editor"]) {
			expect(
				(
					await request(workspace.path, admin.token, "POST", {
						email: outsider.email,
						role,
					})
				).status,
			).toBe(400);
		}
		expect(
			(
				await request(workspace.path, admin.token, "POST", {
					email: "invalid",
					role: "admin",
				})
			).status,
		).toBe(400);
		const pending = await invite(workspace.path, admin.token, outsider.email);
		const otherWorkspace = await createWorkspace(admin.token);
		expect(
			(
				await request(
					`${otherWorkspace.path}/${pending.invitation.id}`,
					admin.token,
					"DELETE",
				)
			).status,
		).toBe(404);
		expect(pending.inviteUrl).toMatch(/^\/invite\/[A-Za-z0-9_-]{43}$/);
		const hash = createHash("sha256")
			.update(pending.inviteUrl.slice("/invite/".length))
			.digest("hex");
		const stored = await pool.query(
			"select token from workspace_invitations where id = $1",
			[pending.invitation.id],
		);
		expect(stored.rows[0].token).toBe(hash);
		expect(pending.invitation).not.toHaveProperty("token");
		const list = await request(workspace.path, admin.token);
		expect(list.status).toBe(200);
		expect(list.data.invitations).toEqual([pending.invitation]);
		expect(JSON.stringify(list.data)).not.toContain(hash);
		expect(
			(
				await request(
					`${workspace.path}/${pending.invitation.id}`,
					outsider.token,
					"DELETE",
				)
			).status,
		).toBe(403);
		expect(
			(
				await request(
					`${workspace.path}/${pending.invitation.id}`,
					admin.token,
					"DELETE",
				)
			).status,
		).toBe(204);
		expect((await request(pending.inviteUrl)).status).toBe(404);
	});

	it("keeps link lookup read-only and confines pending invitations to the matching email", async () => {
		const [owner, guest, outsider] = await Promise.all([
			registerUser(),
			registerUser(),
			registerUser(),
		]);
		const workspace = await createWorkspace(owner.token);
		const invitation = await invite(
			workspace.path,
			owner.token,
			guest.email.toUpperCase(),
		);
		const preview = await request(invitation.inviteUrl);
		expect(
			(await request(`${invitation.inviteUrl}/accept`, undefined, "POST"))
				.status,
		).toBe(401);
		expect(preview.status).toBe(200);
		expect(preview.res.headers.get("cache-control")).toBe("no-store");
		expect(preview.data).toEqual({
			invitation: {
				workspace_name: workspace.name,
				role: "admin",
				expires_at: expect.any(String),
			},
		});
		expect((await request(invitation.inviteUrl, guest.token)).status).toBe(200);
		expect(
			(await request(`/workspaces/${workspace.id}`, guest.token)).status,
		).toBe(403);
		expect((await request(ACCOUNT_INVITATIONS)).status).toBe(401);
		const account = await request(ACCOUNT_INVITATIONS, guest.token);
		expect(account.status).toBe(200);
		expect(account.data.invitations).toEqual([invitation.invitation]);
		expect(
			(await request(ACCOUNT_INVITATIONS, outsider.token)).data.invitations,
		).toEqual([]);
		expect(
			(await request(`${invitation.inviteUrl}/accept`, outsider.token, "POST"))
				.status,
		).toBe(403);
		expect(
			(
				await request(
					`${ACCOUNT_INVITATIONS}/${invitation.invitation.id}/accept`,
					outsider.token,
					"POST",
				)
			).status,
		).toBe(404);
		expect(
			(await request(`${invitation.inviteUrl}/accept`, guest.token, "POST"))
				.status,
		).toBe(200);
		expect(
			(await request(`/workspaces/${workspace.id}`, guest.token)).data.workspace
				.role,
		).toBe("admin");
		expect(
			(await request(ACCOUNT_INVITATIONS, guest.token)).data.invitations,
		).toEqual([]);
		expect((await request(invitation.inviteUrl)).status).toBe(404);
		expect(
			(
				await request(
					`${workspace.path}/${invitation.invitation.id}`,
					owner.token,
					"DELETE",
				)
			).status,
		).toBe(404);
		const management = await request(workspace.path, owner.token);
		expect(management.data.invitations[0].accepted_at).toEqual(
			expect.any(String),
		);
	});

	it("renews pending invitations safely and excludes expired or deleted workspaces from acceptance", async () => {
		const [owner, guest] = await Promise.all([registerUser(), registerUser()]);
		const workspace = await createWorkspace(owner.token);
		const original = await invite(workspace.path, owner.token, guest.email);
		const replacements = await Promise.all([
			invite(workspace.path, owner.token, guest.email),
			invite(workspace.path, owner.token, guest.email.toUpperCase()),
		]);
		expect((await request(original.inviteUrl)).status).toBe(404);
		const previews = await Promise.all(
			replacements.map(({ inviteUrl }) => request(inviteUrl)),
		);
		expect(previews.map(({ status }) => status).sort()).toEqual([200, 404]);
		const pending = await request(ACCOUNT_INVITATIONS, guest.token);
		expect(pending.data.invitations).toHaveLength(1);
		const id = pending.data.invitations[0].id;
		await pool.query(
			"update workspace_invitations set expires_at = now() - interval '1 second' where id = $1",
			[id],
		);
		expect(
			(
				await request(
					`${ACCOUNT_INVITATIONS}/${id}/accept`,
					guest.token,
					"POST",
				)
			).status,
		).toBe(404);
		expect(
			(await request(`${workspace.path}/${id}`, owner.token, "DELETE")).status,
		).toBe(404);
		const last = await invite(workspace.path, owner.token, guest.email);
		expect(
			(await request(`/workspaces/${workspace.id}`, owner.token, "DELETE"))
				.status,
		).toBe(204);
		expect((await request(last.inviteUrl)).status).toBe(404);
		expect(
			(await request(`${last.inviteUrl}/accept`, guest.token, "POST")).status,
		).toBe(404);
		expect(
			(await request(ACCOUNT_INVITATIONS, guest.token)).data.invitations,
		).toEqual([]);
	});

	it("accepts the same invitation at most once across both acceptance endpoints", async () => {
		const [owner, guest] = await Promise.all([registerUser(), registerUser()]);
		const workspace = await createWorkspace(owner.token);
		const pending = await invite(workspace.path, owner.token, guest.email);
		const recipients = await Promise.all([
			request(
				`${ACCOUNT_INVITATIONS}/${pending.invitation.id}/accept`,
				guest.token,
				"POST",
			),
			request(`${pending.inviteUrl}/accept`, guest.token, "POST"),
		]);
		expect(recipients.map(({ status }) => status).sort()).toEqual([200, 404]);
		const { rows } = await pool.query(
			`select wm.user_id, wm.invited_by, wi.accepted_at
			 from workspace_members wm
			 join workspace_invitations wi on wi.workspace_id = wm.workspace_id
			 where wm.workspace_id = $1 and wm.user_id = $2 and wi.id = $3`,
			[workspace.id, guest.user.id, pending.invitation.id],
		);
		expect(rows).toEqual([
			{
				user_id: guest.user.id,
				invited_by: owner.user.id,
				accepted_at: expect.any(Date),
			},
		]);
	});

	it("accepts by account ID, preserves existing membership, and rejects out-of-scope roles at acceptance", async () => {
		const [owner, guest] = await Promise.all([registerUser(), registerUser()]);
		const workspace = await createWorkspace(owner.token);
		const existing = await invite(workspace.path, owner.token, owner.email);
		expect(
			(
				await request(
					`${ACCOUNT_INVITATIONS}/${existing.invitation.id}/accept`,
					owner.token,
					"POST",
				)
			).status,
		).toBe(200);
		expect(
			(await request(`/workspaces/${workspace.id}`, owner.token)).data.workspace
				.role,
		).toBe("owner");

		const invalid = await invite(workspace.path, owner.token, guest.email);
		await pool.query(
			`update workspace_invitations set role_id = (
			select id from roles where scope = 'project' and name = 'editor'
		) where id = $1`,
			[invalid.invitation.id],
		);
		expect(
			(await request(`${invalid.inviteUrl}/accept`, guest.token, "POST"))
				.status,
		).toBe(404);
		expect(
			(await request(`/workspaces/${workspace.id}`, guest.token)).status,
		).toBe(403);
		expect(
			(await request(ACCOUNT_INVITATIONS, guest.token)).data.invitations,
		).toEqual([]);
		const row = await pool.query(
			"select accepted_at from workspace_invitations where id = $1",
			[invalid.invitation.id],
		);
		expect(row.rows[0].accepted_at).toBeNull();
	});
});
