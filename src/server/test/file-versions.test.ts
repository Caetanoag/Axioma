import { describe, expect, it } from "bun:test";
import { createHash } from "node:crypto";
import pool from "../db/pool";
import { api, authHeaders, registerUser, uid } from "./helpers";

function request(path: string, token: string, method = "GET", body?: object) {
	return api(path, {
		method,
		headers: { ...authHeaders(token), "Content-Type": "application/json" },
		body: body === undefined ? undefined : JSON.stringify(body),
	});
}

async function fixture() {
	const owner = await registerUser();
	const workspace = await request("/workspaces", owner.token, "POST", {
		name: `versions-${uid()}`,
	});
	expect(workspace.status).toBe(201);
	const project = await request("/projects", owner.token, "POST", {
		workspaceId: workspace.data.workspace.id,
		title: "Versioned project",
	});
	expect(project.status).toBe(201);
	const projectPath = `/projects/${project.data.project.id}`;
	const files = await request(`${projectPath}/files`, owner.token);
	const file = `/files/${files.data.files[0].id}`;
	return { owner, projectPath, file, versions: `${file}/versions` };
}

const snapshot = (
	path: string,
	token: string,
	fileContent: string,
	message?: string,
) => request(path, token, "POST", { fileContent, message });

describe("File versions", () => {
	it("saves during cooldown, deduplicates snapshots, and chains revision hashes", async () => {
		const { owner, file, versions } = await fixture();
		expect((await request(versions, owner.token)).data).toEqual({
			versions: [],
		});
		const first = await snapshot(versions, owner.token, "First", "Initial");
		expect(first.status).toBe(201);
		expect(first.data.version).toMatchObject({
			content: "First",
			message: "Initial",
			author_id: owner.user.id,
		});
		const early = await snapshot(versions, owner.token, "Working");
		expect(early.status).toBe(200);
		expect(early.data.version).toBeNull();
		expect((await request(file, owner.token)).data.file.file_content).toBe(
			"Working",
		);
		await pool.query(
			"update file_versions set created_at = now() - interval '11 minutes' where id = $1",
			[first.data.version.id],
		);
		const duplicate = await snapshot(versions, owner.token, "First");
		expect(duplicate.status).toBe(200);
		expect(duplicate.data.version).toBeNull();
		const second = await snapshot(versions, owner.token, "Second");
		expect(second.status).toBe(201);
		expect(second.data.version.version_hash).toBe(
			createHash("sha256")
				.update(first.data.version.version_hash)
				.update("\0")
				.update("Second")
				.digest("hex"),
		);
		const list = (await request(versions, owner.token)).data.versions;
		expect(list.map((version: { id: string }) => version.id)).toEqual([
			second.data.version.id,
			first.data.version.id,
		]);
		expect(list[0]).not.toHaveProperty("content");
		expect(
			(await request(`${versions}/${second.data.version.id}`, owner.token)).data
				.version.content,
		).toBe("Second");
	});

	it("restores immediately, scopes version IDs to their file, and skips unchanged restores", async () => {
		const { owner, file, versions, projectPath } = await fixture();
		const first = await snapshot(versions, owner.token, "Original");
		expect(first.status).toBe(201);
		const id = first.data.version.id;
		const other = await request(`${projectPath}/files`, owner.token, "POST", {
			filePath: "/other.tex",
		});
		const wrongScope = `/files/${other.data.file.id}/versions/${id}`;
		expect((await request(wrongScope, owner.token)).status).toBe(404);
		expect(
			(await request(`${wrongScope}/restore`, owner.token, "POST")).status,
		).toBe(404);
		expect(
			(await request(file, owner.token, "PUT", { fileContent: "Working copy" }))
				.status,
		).toBe(200);
		const restored = await request(
			`${versions}/${id}/restore`,
			owner.token,
			"POST",
		);
		expect(restored.status).toBe(200);
		expect(restored.data.file.file_content).toBe("Original");
		expect(restored.data.version.id).not.toBe(id);
		expect(restored.data.version.version_hash).not.toBe(
			first.data.version.version_hash,
		);
		expect(
			(await request(`${versions}/${id}/restore`, owner.token, "POST")).data
				.version,
		).toBeNull();
		expect((await request(versions, owner.token)).data.versions).toHaveLength(
			2,
		);
	});

	it("enforces read and write grants and serializes concurrent snapshots", async () => {
		const { owner, versions, projectPath } = await fixture();
		const [reader, editor, outsider] = await Promise.all([
			registerUser(),
			registerUser(),
			registerUser(),
		]);
		for (const [userId, role] of [
			[reader.user.id, "reader"],
			[editor.user.id, "editor"],
		]) {
			expect(
				(
					await request(`${projectPath}/members`, owner.token, "POST", {
						userId,
						role,
					})
				).status,
			).toBe(201);
		}
		expect((await request(versions, outsider.token)).status).toBe(403);
		expect((await request(versions, reader.token)).status).toBe(200);
		expect((await snapshot(versions, reader.token, "Denied")).status).toBe(403);
		const both = await Promise.all(
			["One", "Two"].map((content) =>
				snapshot(versions, editor.token, content),
			),
		);
		expect(both.map(({ status }) => status).sort()).toEqual([200, 201]);
		const list = (await request(versions, reader.token)).data.versions;
		expect(list).toHaveLength(1);
		expect(list[0].author_id).toBe(editor.user.id);
		expect(
			(await request(`${versions}/${list[0].id}/restore`, reader.token, "POST"))
				.status,
		).toBe(403);
	});

	it("rolls back the file save when a snapshot cannot be inserted", async () => {
		const { owner, file, versions } = await fixture();
		const before = (await request(file, owner.token)).data.file;
		await pool.query(`alter table file_versions add constraint test_rejected_version
			check (message <> 'rejected snapshot') not valid`);
		try {
			expect(
				(
					await snapshot(
						versions,
						owner.token,
						"Should roll back",
						"rejected snapshot",
					)
				).status,
			).toBe(500);
			expect((await request(file, owner.token)).data.file).toEqual(before);
			expect((await request(versions, owner.token)).data.versions).toEqual([]);
		} finally {
			await pool.query(
				"alter table file_versions drop constraint test_rejected_version",
			);
		}
	});
});
