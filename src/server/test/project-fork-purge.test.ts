import { describe, expect, it } from "bun:test";
import pool from "../db/pool";
import { api, authHeaders, registerUser, uid } from "./helpers";

function request(path: string, token: string, method = "GET", body?: object) {
	return api(path, {
		method,
		headers: { ...authHeaders(token), "Content-Type": "application/json" },
		body: body === undefined ? undefined : JSON.stringify(body),
	});
}

async function workspace(token: string) {
	const res = await request("/workspaces", token, "POST", {
		name: `fork-${uid()}`,
	});
	expect(res.status).toBe(201);
	return res.data.workspace.id as string;
}

async function project(
	token: string,
	workspaceId: string,
	visibility = "private",
) {
	const title = `source-${uid()}`;
	const res = await request("/projects", token, "POST", {
		workspaceId,
		title,
		description: "Source description",
		visibility,
	});
	expect(res.status).toBe(201);
	const id: string = res.data.project.id;
	return { id, title, path: `/projects/${id}` };
}

async function grant(
	projectPath: string,
	token: string,
	userId: string,
	role = "reader",
) {
	expect(
		(await request(`${projectPath}/members`, token, "POST", { userId, role }))
			.status,
	).toBe(201);
}

async function writeSource(source: { path: string }, token: string) {
	const added = await request(`${source.path}/files`, token, "POST", {
		filePath: "/chapter.tex",
		fileContent: "Chapter",
	});
	expect(added.status).toBe(201);
	const fileId: string = added.data.file.id;
	expect((await request(`/files/${fileId}/main`, token, "PATCH")).status).toBe(
		200,
	);
	expect(
		(
			await request(`/files/${fileId}/versions`, token, "POST", {
				fileContent: "Current main source",
			})
		).status,
	).toBe(201);
	const comment = await request(`${source.path}/comments`, token, "POST", {
		content: "Source note",
		fileId,
		lineNumber: 1,
	});
	expect(comment.status).toBe(201);
	const tags = await request(`${source.path}/tags`, token, "PUT", {
		tags: [{ title: `Shared-${uid()}` }],
	});
	expect(tags.status).toBe(200);
	const tagId: string = tags.data.tags[0].id;
	return { fileId, tagId, tags: tags.data.tags };
}

const fork = (source: string, token: string, workspaceId: string) =>
	request(`${source}/fork`, token, "POST", { workspaceId });

const purge = (source: string, token: string, body?: object) =>
	request(`${source}/permanent`, token, "DELETE", body);

describe("Project fork and permanent deletion", () => {
	it("requires both permissions and copies only current project state into a private fork", async () => {
		const [owner, reader, outsider] = await Promise.all([
			registerUser(),
			registerUser(),
			registerUser(),
		]);
		const ownerWorkspace = await workspace(owner.token);
		const readerWorkspace = await workspace(reader.token);
		const outsiderWorkspace = await workspace(outsider.token);
		const source = await project(owner.token, ownerWorkspace, "public");
		const { tags } = await writeSource(source, owner.token);
		expect(
			(await fork(source.path, outsider.token, outsiderWorkspace)).status,
		).toBe(403);
		await grant(source.path, owner.token, reader.user.id);
		expect((await fork(source.path, reader.token, ownerWorkspace)).status).toBe(
			403,
		);
		const created = await fork(source.path, reader.token, readerWorkspace);
		expect(created.status).toBe(201);
		expect(created.data.project).toMatchObject({
			title: source.title,
			description: "Source description",
			visibility: "private",
			workspace_id: readerWorkspace,
			owner_id: reader.user.id,
			forked_from_id: source.id,
			tags,
		});
		const copied = `/projects/${created.data.project.id}`;
		expect((await request(copied, outsider.token)).status).toBe(403);
		const files = (await request(`${copied}/files`, reader.token)).data.files;
		expect(
			files.map(
				({ file_path, is_main }: { file_path: string; is_main: boolean }) => [
					file_path,
					is_main,
				],
			),
		).toEqual([
			["/chapter.tex", true],
			["/main.tex", false],
		]);
		const main = (await request(`/files/${files[0].id}`, reader.token)).data
			.file;
		expect(main.file_content).toBe("Current main source");
		expect(
			(await request(`/files/${main.id}/versions`, reader.token)).data.versions,
		).toEqual([]);
		expect(
			(await request(`${copied}/comments`, reader.token)).data.comments,
		).toEqual([]);
		expect(
			(await request(`${copied}/members`, reader.token)).data.members,
		).toEqual([
			expect.objectContaining({ user_id: reader.user.id, role: "owner" }),
		]);
		expect(
			(await request(`${source.path}/comments`, owner.token)).data.comments,
		).toHaveLength(1);
	});

	it("rolls back the entire fork if copying a file fails", async () => {
		const owner = await registerUser();
		const source = await project(owner.token, await workspace(owner.token));
		const destination = await workspace(owner.token);
		const added = await request(`${source.path}/files`, owner.token, "POST", {
			filePath: "/fork-test-reject.tex",
		});
		expect(added.status).toBe(201);
		await pool.query(`alter table project_files add constraint test_fork_copy_rejection
			check (file_path <> '/fork-test-reject.tex') not valid`);
		try {
			expect((await fork(source.path, owner.token, destination)).status).toBe(
				500,
			);
			const projects = await request(
				`/projects?workspaceId=${destination}`,
				owner.token,
			);
			expect(projects.data.projects).toEqual([]);
			expect(
				(await request(`${source.path}/files`, owner.token)).data.files,
			).toHaveLength(2);
		} finally {
			await pool.query(
				"alter table project_files drop constraint test_fork_copy_rejection",
			);
		}
	});

	it("requires confirmation, archive, project.delete and ownership; cascades only the source", async () => {
		const [owner, other] = await Promise.all([registerUser(), registerUser()]);
		const workspaceId = await workspace(owner.token);
		const source = await project(owner.token, workspaceId);
		const { fileId, tagId, tags } = await writeSource(source, owner.token);
		expect((await fork(source.path, owner.token, workspaceId)).status).toBe(
			201,
		);
		const before = await request(
			`/projects?workspaceId=${workspaceId}`,
			owner.token,
		);
		const survivor = before.data.projects.find(
			(item: { forked_from_id: string }) => item.forked_from_id === source.id,
		);
		const role = `purger-${uid()}`;
		await pool.query(
			`with granted_role as (
				insert into roles (scope, name) values ('project', $1) returning id
			), grant_permission as (
				insert into role_permissions (role_id, permission_id)
				select granted_role.id, p.id from granted_role cross join permissions p where p.code = 'project.delete'
			)
			insert into project_members (project_id, user_id, role_id)
			select $2, $3, id from granted_role`,
			[role, source.id, other.user.id],
		);
		expect((await purge(source.path, owner.token)).status).toBe(400);
		expect(
			(await purge(source.path, owner.token, { confirm: false })).status,
		).toBe(400);
		expect(
			(await purge(source.path, owner.token, { confirm: true })).status,
		).toBe(409);
		expect((await request(source.path, owner.token, "DELETE")).status).toBe(
			204,
		);
		expect(
			(await purge(source.path, other.token, { confirm: true })).status,
		).toBe(403);
		await pool.query(
			`update project_members set role_id = (select id from roles where scope = 'project' and name = 'reader')
			where project_id = $1 and user_id = $2`,
			[source.id, owner.user.id],
		);
		expect(
			(await purge(source.path, owner.token, { confirm: true })).status,
		).toBe(403);
		await pool.query(
			`update project_members set role_id = (select id from roles where scope = 'project' and name = 'owner')
			where project_id = $1 and user_id = $2`,
			[source.id, owner.user.id],
		);
		expect(
			(await purge(source.path, owner.token, { confirm: true })).status,
		).toBe(204);
		expect(
			(await request(`${source.path}/restore`, owner.token, "POST")).status,
		).toBe(404);
		const remaining = await request(`/projects/${survivor.id}`, owner.token);
		expect(remaining.data.project).toMatchObject({
			forked_from_id: null,
			tags,
		});
		const { rows } = await pool.query(
			`select
				exists (select 1 from projects where id = $1) as project_exists,
				exists (select 1 from project_files where project_id = $1) as files_exist,
				exists (select 1 from project_members where project_id = $1) as members_exist,
				exists (select 1 from comments where project_id = $1) as comments_exist,
				exists (select 1 from project_tags where project_id = $1) as links_exist,
				exists (select 1 from file_versions where file_id = $2) as versions_exist,
				exists (select 1 from tags where id = $3) as shared_tag_exists`,
			[source.id, fileId, tagId],
		);
		expect(rows[0]).toEqual({
			project_exists: false,
			files_exist: false,
			members_exist: false,
			comments_exist: false,
			links_exist: false,
			versions_exist: false,
			shared_tag_exists: true,
		});
	});
});
