import { describe, expect, it } from "bun:test";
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
		name: `comments-${uid()}`,
	});
	expect(response.status).toBe(201);
	return response.data.workspace.id as string;
}

async function createProject(token: string, workspaceId: string) {
	const response = await request("/projects", token, "POST", {
		workspaceId,
		title: "Comments project",
	});
	expect(response.status).toBe(201);
	const id: string = response.data.project.id;
	const project = `/projects/${id}`;
	const files = await request(`${project}/files`, token);
	const fileId: string = files.data.files[0].id;
	return { id, project, fileId, comments: `${project}/comments` };
}

async function addComment(path: string, token: string, body: object) {
	const response = await request(path, token, "POST", body);
	expect(response.status).toBe(201);
	return response.data.comment;
}

async function grant(
	project: string,
	token: string,
	userId: string,
	role: string,
) {
	expect(
		(await request(`${project}/members`, token, "POST", { userId, role }))
			.status,
	).toBe(201);
}

describe("Project comments", () => {
	it("creates project, file, and line comments and inherits the anchor through replies", async () => {
		const owner = await registerUser();
		const context = await createProject(
			owner.token,
			await createWorkspace(owner.token),
		);
		expect((await request(context.comments)).status).toBe(401);
		expect((await request(context.comments, owner.token)).data).toEqual({
			comments: [],
		});

		const root = await addComment(context.comments, owner.token, {
			content: "Project note",
		});
		expect(root).toMatchObject({
			project_id: context.id,
			file_id: null,
			line_number: null,
			parent_id: null,
			created_by: owner.user.id,
		});
		const fileNote = await addComment(context.comments, owner.token, {
			content: "File note",
			fileId: context.fileId,
		});
		expect(fileNote).toMatchObject({
			file_id: context.fileId,
			line_number: null,
		});
		const line = await addComment(context.comments, owner.token, {
			content: "Line note",
			fileId: context.fileId,
			lineNumber: 3,
		});
		const first = await addComment(context.comments, owner.token, {
			content: "Reply",
			parentId: line.id,
		});
		const nested = await addComment(context.comments, owner.token, {
			content: "Nested",
			parentId: first.id,
			fileId: context.fileId,
			lineNumber: 3,
		});
		expect(first).toMatchObject({
			parent_id: line.id,
			file_id: context.fileId,
			line_number: 3,
		});
		expect(nested).toMatchObject({
			parent_id: first.id,
			file_id: context.fileId,
			line_number: 3,
		});
		expect(
			(await request(context.comments, owner.token)).data.comments,
		).toEqual([root, fileNote, line, first, nested]);
	});

	it("rejects invalid inputs and file, parent, or comment IDs from a different context", async () => {
		const owner = await registerUser();
		const workspace = await createWorkspace(owner.token);
		const first = await createProject(owner.token, workspace);
		const second = await createProject(owner.token, workspace);
		const parent = await addComment(first.comments, owner.token, {
			content: "Line note",
			fileId: first.fileId,
			lineNumber: 2,
		});
		for (const body of [
			{ content: " " },
			{ content: "Line only", lineNumber: 1 },
			{ content: "Invalid line", fileId: first.fileId, lineNumber: 0 },
			{ content: "Wrong file", fileId: second.fileId },
			{ content: "Wrong line", parentId: parent.id, lineNumber: 4 },
			{ content: "Different anchor", parentId: parent.id, fileId: null },
		]) {
			expect(
				(await request(first.comments, owner.token, "POST", body)).status,
			).toBe(400);
		}
		expect(
			(
				await request(second.comments, owner.token, "POST", {
					content: "Other project",
					parentId: parent.id,
				})
			).status,
		).toBe(404);
		expect(
			(
				await request(`${second.comments}/${parent.id}`, owner.token, "PATCH", {
					content: "Other project",
				})
			).status,
		).toBe(404);
		expect(
			(
				await request(
					`${second.comments}/${parent.id}/resolution`,
					owner.token,
					"PATCH",
					{ resolved: true },
				)
			).status,
		).toBe(404);
		expect(
			(await request(`${second.comments}/${parent.id}`, owner.token, "DELETE"))
				.status,
		).toBe(404);
		expect((await request(first.comments, owner.token)).data.comments).toEqual([
			parent,
		]);
	});

	it("enforces author edits, active access and owner or author deletion", async () => {
		const [owner, author, reader, outsider] = await Promise.all([
			registerUser(),
			registerUser(),
			registerUser(),
			registerUser(),
		]);
		const context = await createProject(
			owner.token,
			await createWorkspace(owner.token),
		);
		await grant(context.project, owner.token, author.user.id, "commenter");
		await grant(context.project, owner.token, reader.user.id, "reader");
		expect((await request(context.comments, outsider.token)).status).toBe(403);
		expect(
			(
				await request(context.comments, reader.token, "POST", {
					content: "Denied",
				})
			).status,
		).toBe(403);
		const root = await addComment(context.comments, author.token, {
			content: "From commenter",
		});
		const own = await addComment(context.comments, author.token, {
			content: "Owner can remove this",
		});
		const path = `${context.comments}/${root.id}`;
		expect(
			(await request(path, owner.token, "PATCH", { content: "Not the author" }))
				.status,
		).toBe(403);
		expect((await request(path, reader.token, "DELETE")).status).toBe(403);
		expect(
			(
				await request(
					`${context.project}/members/${author.user.id}`,
					owner.token,
					"PATCH",
					{ role: "reader" },
				)
			).status,
		).toBe(200);
		const changed = await request(path, author.token, "PATCH", {
			content: "Edited as an active reader",
		});
		expect(changed.status).toBe(200);
		expect(changed.data.comment.content).toBe("Edited as an active reader");
		expect((await request(path, author.token, "DELETE")).status).toBe(204);
		expect(
			(
				await request(
					`${context.project}/members/${author.user.id}`,
					owner.token,
					"DELETE",
				)
			).status,
		).toBe(204);
		expect(
			(
				await request(`${context.comments}/${own.id}`, author.token, "PATCH", {
					content: "No access",
				})
			).status,
		).toBe(403);
		expect(
			(await request(`${context.comments}/${own.id}`, owner.token, "DELETE"))
				.status,
		).toBe(204);
		expect(
			(await request(context.comments, reader.token)).data.comments,
		).toEqual([]);
	});

	it("resolves and reopens a thread with the matrix permission and preserves resolved history", async () => {
		const [owner, resolver, reader] = await Promise.all([
			registerUser(),
			registerUser(),
			registerUser(),
		]);
		const context = await createProject(
			owner.token,
			await createWorkspace(owner.token),
		);
		await grant(context.project, owner.token, resolver.user.id, "commenter");
		await grant(context.project, owner.token, reader.user.id, "reader");
		const root = await addComment(context.comments, owner.token, {
			content: "Thread",
			fileId: context.fileId,
			lineNumber: 1,
		});
		const reply = await addComment(context.comments, resolver.token, {
			content: "Reply",
			parentId: root.id,
		});
		const path = `${context.comments}/${root.id}/resolution`;
		expect(
			(await request(path, reader.token, "PATCH", { resolved: true })).status,
		).toBe(403);
		expect(
			(
				await request(
					`${context.comments}/${reply.id}/resolution`,
					resolver.token,
					"PATCH",
					{ resolved: true },
				)
			).status,
		).toBe(409);
		const closed = await request(path, resolver.token, "PATCH", {
			resolved: true,
		});
		expect(closed.status).toBe(200);
		expect(closed.data.comment).toMatchObject({
			resolved_by: resolver.user.id,
			resolved_at: expect.any(String),
		});
		expect(
			(await request(path, owner.token, "PATCH", { resolved: true })).data
				.comment,
		).toEqual(closed.data.comment);
		expect(
			(await request(context.comments, reader.token)).data.comments,
		).toEqual([closed.data.comment, reply]);
		const reopened = await request(path, owner.token, "PATCH", {
			resolved: false,
		});
		expect(reopened.status).toBe(200);
		expect(reopened.data.comment).toMatchObject({
			resolved_at: null,
			resolved_by: null,
		});
		expect(
			(await request(context.comments, reader.token)).data.comments,
		).toEqual([reopened.data.comment, reply]);
		expect(
			(await request(`${context.comments}/${root.id}`, owner.token, "DELETE"))
				.status,
		).toBe(204);
		expect(
			(await request(context.comments, reader.token)).data.comments,
		).toEqual([]);
	});
});
