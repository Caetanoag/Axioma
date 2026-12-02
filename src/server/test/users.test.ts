import { describe, expect, it } from "bun:test";
import pool from "../db/pool";
import { api, authHeaders, registerUser } from "./helpers";

function patchProfile(
	token: string | undefined,
	body: object,
	path = "/users/me/profile",
) {
	return api(path, {
		method: "PATCH",
		headers: {
			...(token ? authHeaders(token) : {}),
			"Content-Type": "application/json",
		},
		body: JSON.stringify(body),
	});
}

describe("Users", () => {
	it("returns a user by id without sensitive fields", async () => {
		const { user: registered, token } = await registerUser();
		const { res, data } = await api(`/users/${registered.id}`, {
			headers: authHeaders(token),
		});
		expect(res.status).toBe(200);
		expect(data.user.id).toBe(registered.id);
		expect(data.user.username).toBe(registered.username);
		expect(data.user.created_at).toBeTruthy();
		expect(data.user).not.toHaveProperty("email");
		expect(data.user).not.toHaveProperty("password_hash");
	});

	it("allows another authenticated user to read a profile", async () => {
		const target = await registerUser();
		const viewer = await registerUser();
		const { res } = await api(`/users/${target.user.id}`, {
			headers: authHeaders(viewer.token),
		});
		expect(res.status).toBe(200);
	});

	it("returns 404 for an unknown id", async () => {
		const { token } = await registerUser();
		const { res, data } = await api("/users/999999999", {
			headers: authHeaders(token),
		});
		expect(res.status).toBe(404);
		expect(data.error).toBe("not_found");
	});

	it("rejects an invalid id", async () => {
		const { token } = await registerUser();
		const { res, data } = await api("/users/abc", {
			headers: authHeaders(token),
		});
		expect(res.status).toBe(400);
		expect(data.error).toBe("validation_error");
	});

	it("requires authentication", async () => {
		const { user } = await registerUser();
		const { res } = await api(`/users/${user.id}`);
		expect(res.status).toBe(401);
	});
	it("returns the username and a null bio for an account without a profile", async () => {
		const [target, viewer] = await Promise.all([
			registerUser(),
			registerUser(),
		]);
		await pool.query("delete from user_profiles where user_id = $1", [
			target.user.id,
		]);
		const read = await api(`/users/${target.user.id}`, {
			headers: authHeaders(viewer.token),
		});
		expect(read.status).toBe(200);
		expect(read.data.user).toMatchObject({
			id: target.user.id,
			username: target.username,
			display_name: target.username,
			bio: null,
		});
		const created = await patchProfile(target.token, {
			bio: "Two paragraphs.\n\nSecond paragraph.",
		});
		expect(created.status).toBe(200);
		expect(created.data.user).toMatchObject({
			id: target.user.id,
			display_name: target.username,
			bio: "Two paragraphs.\n\nSecond paragraph.",
		});
		const saved = await pool.query(
			"select display_name, bio from user_profiles where user_id = $1",
			[target.user.id],
		);
		expect(saved.rows).toEqual([
			{ display_name: target.username, bio: created.data.user.bio },
		]);
	});

	it("edits only the authenticated profile and supports clearing a bio", async () => {
		const [owner, viewer] = await Promise.all([registerUser(), registerUser()]);
		expect(
			(await patchProfile(undefined, { bio: "Unauthorized" })).status,
		).toBe(401);
		expect(
			(
				await patchProfile(viewer.token, {
					userId: owner.user.id,
					bio: "Different account",
				})
			).status,
		).toBe(400);
		expect(
			(
				await patchProfile(
					viewer.token,
					{ bio: "Different account" },
					`/users/${owner.user.id}/profile`,
				)
			).status,
		).toBe(404);
		const changed = await patchProfile(owner.token, {
			displayName: "  Ada Lovelace  ",
			bio: "A short bio.",
		});
		expect(changed.status).toBe(200);
		expect(changed.data.user).toMatchObject({
			username: owner.username,
			display_name: "Ada Lovelace",
			bio: "A short bio.",
		});
		expect(changed.data.user).not.toHaveProperty("email");
		expect(changed.data.user).not.toHaveProperty("password_hash");
		const read = await api(`/users/${owner.user.id}`, {
			headers: authHeaders(viewer.token),
		});
		expect(read.data.user).toEqual(changed.data.user);
		const cleared = await patchProfile(owner.token, { bio: null });
		expect(cleared.status).toBe(200);
		expect(cleared.data.user).toMatchObject({
			display_name: "Ada Lovelace",
			bio: null,
		});
	});

	it("validates profile fields and preserves independent edits during concurrent first saves", async () => {
		const owner = await registerUser();
		for (const body of [
			{},
			{ displayName: " " },
			{ displayName: "a".repeat(101) },
			{ displayName: null },
			{ displayName: "Invalid\0name" },
			{ bio: 42 },
			{ bio: "Invalid\0text" },
		]) {
			expect((await patchProfile(owner.token, body)).status).toBe(400);
		}
		await pool.query("delete from user_profiles where user_id = $1", [
			owner.user.id,
		]);
		const changes = await Promise.all([
			patchProfile(owner.token, { displayName: "Concurrent name" }),
			patchProfile(owner.token, { bio: "Concurrent bio" }),
		]);
		expect(changes.map(({ status }) => status)).toEqual([200, 200]);
		const read = await api(`/users/${owner.user.id}`, {
			headers: authHeaders(owner.token),
		});
		expect(read.data.user).toMatchObject({
			display_name: "Concurrent name",
			bio: "Concurrent bio",
		});
	});
});
