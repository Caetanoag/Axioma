import { describe, expect, test } from "bun:test";
import { profileChanges } from "../shared/profile-changes";

const fallback = { displayName: "username", bio: "" };

describe("profile changes", () => {
	test("does not update a fallback profile when the form is unchanged", () => {
		expect(profileChanges(fallback, fallback)).toEqual({});
		expect(
			profileChanges(fallback, { displayName: "  username  ", bio: "" }),
		).toEqual({});
	});

	test("sends only the field that changed", () => {
		expect(
			profileChanges(fallback, { displayName: "  Ada Lovelace  ", bio: "" }),
		).toEqual({ displayName: "Ada Lovelace" });
		expect(
			profileChanges(fallback, {
				displayName: "username",
				bio: " first\nline ",
			}),
		).toEqual({ bio: " first\nline " });
	});

	test("sends null when the user clears the biography", () => {
		expect(profileChanges({ ...fallback, bio: "Saved bio" }, fallback)).toEqual(
			{
				bio: null,
			},
		);
	});

	test("counts Unicode code points and rejects blank or oversized names", () => {
		const displayName = "🐱".repeat(100);
		expect(profileChanges(fallback, { ...fallback, displayName })).toEqual({
			displayName,
		});
		for (const name of ["    ", "🐱".repeat(101)]) {
			expect(() =>
				profileChanges(fallback, { ...fallback, displayName: name }),
			).toThrow("Display name must contain 1 to 100 characters.");
		}
	});

	test("rejects null characters from either field", () => {
		expect(() =>
			profileChanges(fallback, { ...fallback, displayName: "Ada\0" }),
		).toThrow("Display name must not contain null characters.");
		expect(() =>
			profileChanges(fallback, { ...fallback, bio: "Invalid\0bio" }),
		).toThrow("Bio must not contain null characters.");
	});
});
