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
		name: `tags-${uid()}`,
	});
	expect(response.status).toBe(201);
	const id: string = response.data.workspace.id;
	return { id, path: `/workspaces/${id}/tags` };
}

async function projectTagsPath(token: string, workspaceId: string) {
	const response = await request("/projects", token, "POST", {
		workspaceId,
		title: "Tags project",
	});
	expect(response.status).toBe(201);
	return `/projects/${response.data.project.id}/tags`;
}

function putTags(path: string, token: string, titles: string[]) {
	return request(path, token, "PUT", {
		tags: titles.map((title) => ({ title })),
	});
}

describe("Workspace tags", () => {
	it("returns shared tags in project format and clears only the selected workspace links", async () => {
		const owner = await registerUser();
		const first = await createWorkspace(owner.token);
		const second = await createWorkspace(owner.token);
		const project = await projectTagsPath(owner.token, first.id);
		const originalTitle = `Zulu-${uid()}`;
		const projectTags = await putTags(project, owner.token, [originalTitle]);
		expect(projectTags.status).toBe(200);
		const original = projectTags.data.tags[0];
		await pool.query(
			"update tags set description = 'Shared description' where id = $1",
			[original.id],
		);
		original.description = "Shared description";

		expect((await request(first.path, owner.token)).data).toEqual({ tags: [] });
		const firstTags = await putTags(first.path, owner.token, [
			`  ${originalTitle.toUpperCase()}  `,
			`Alpha-${uid()}`,
		]);
		expect(firstTags.status).toBe(200);
		expect(firstTags.data.tags).toEqual([
			{
				id: expect.any(String),
				title: expect.stringMatching(/^Alpha-/),
				description: "",
			},
			original,
		]);
		expect((await request(first.path, owner.token)).data.tags).toEqual(
			firstTags.data.tags,
		);
		expect(
			(await putTags(second.path, owner.token, [originalTitle])).data.tags,
		).toEqual([original]);
		expect((await putTags(first.path, owner.token, [])).data).toEqual({
			tags: [],
		});
		expect((await request(first.path, owner.token)).data).toEqual({ tags: [] });
		expect((await request(second.path, owner.token)).data.tags).toEqual([
			original,
		]);
		expect((await request(project, owner.token)).data.tags).toEqual([original]);
	});

	it("requires membership for reads and a workspace update grant for replacements", async () => {
		const [owner, reader, outsider] = await Promise.all([
			registerUser(),
			registerUser(),
			registerUser(),
		]);
		const workspace = await createWorkspace(owner.token);
		await pool.query(
			`with new_role as (
				insert into roles (scope, name) values ('workspace', $3) returning id
			)
			insert into workspace_members (workspace_id, user_id, role_id)
			select $1, $2, id from new_role`,
			[workspace.id, reader.user.id, `tags-reader-${uid()}`],
		);
		expect((await request(workspace.path)).status).toBe(401);
		expect((await request(workspace.path, outsider.token)).status).toBe(403);
		expect((await request(workspace.path, reader.token)).status).toBe(200);
		expect(
			(await putTags(workspace.path, reader.token, ["Denied"])).status,
		).toBe(403);
		expect(
			(await putTags(workspace.path, owner.token, ["Repeated", " repeated "]))
				.status,
		).toBe(400);
		expect(
			(
				await request(workspace.path, owner.token, "PUT", {
					tags: [{ title: "tag", description: "extra" }],
				})
			).status,
		).toBe(400);
		expect((await request(workspace.path, owner.token)).data.tags).toEqual([]);
		expect(
			(await request(`/workspaces/${workspace.id}`, owner.token, "DELETE"))
				.status,
		).toBe(204);
		expect((await request(workspace.path, owner.token)).status).toBe(404);
		expect((await putTags(workspace.path, owner.token, [])).status).toBe(404);
	});

	it("replaces a set atomically under concurrent shared updates and allows PUT preflight", async () => {
		const owner = await registerUser();
		const workspace = await createWorkspace(owner.token);
		const project = await projectTagsPath(owner.token, workspace.id);
		const preflight = await api(workspace.path, {
			method: "OPTIONS",
			headers: {
				Origin: "https://example.com",
				"Access-Control-Request-Method": "PUT",
			},
		});
		expect(preflight.status).toBe(204);
		expect(
			preflight.res.headers.get("access-control-allow-methods")?.split(/,\s*/),
		).toContain("PUT");

		const titles = [`Alpha-${uid()}`, `Beta-${uid()}`];
		const writes = await Promise.all([
			putTags(workspace.path, owner.token, titles),
			putTags(project, owner.token, [...titles].reverse()),
			putTags(workspace.path, owner.token, [`Other-${uid()}`]),
		]);
		expect(writes.map(({ status }) => status)).toEqual([200, 200, 200]);
		expect(writes[0].data.tags).toEqual(writes[1].data.tags);
		const current = await request(workspace.path, owner.token);
		expect([writes[0].data.tags, writes[2].data.tags]).toContainEqual(
			current.data.tags,
		);
	});
});
