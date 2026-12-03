import { describe, expect, test } from "bun:test";
import {
	mergeWorkspaceTags,
	normalizeWorkspaceTag,
	readWorkspaceTags,
} from "../shared/workspace-tags";

describe("shared workspace tags", () => {
	test("trims titles using the same 50-code-unit limit as the API", () => {
		expect(normalizeWorkspaceTag("   LaTeX ")).toBe("LaTeX");
		expect(normalizeWorkspaceTag("😀".repeat(25))).toBe("😀".repeat(25));
		for (const invalid of ["   ", "a".repeat(51), "😀".repeat(26), "a\0b"]) {
			expect(() => normalizeWorkspaceTag(invalid)).toThrow();
		}
	});

	test("imports only the selected local tags without dropping or renaming existing shared tags", () => {
		const shared = ["LaTeX", "Shared"];
		const local = ["latex", "Private", "  New  ", "new"];
		const selected = local.filter((tag) => tag !== "Private");
		expect(mergeWorkspaceTags(shared, selected)).toEqual([
			"LaTeX",
			"Shared",
			"New",
		]);
		expect(shared).toEqual(["LaTeX", "Shared"]);
		expect(local).toEqual(["latex", "Private", "  New  ", "new"]);
	});

	test("accepts an empty shared set and rejects an over-limit draft without partially merging", () => {
		const existing = Array.from({ length: 19 }, (_, index) => `Tag ${index}`);
		expect(mergeWorkspaceTags([], [])).toEqual([]);
		expect(mergeWorkspaceTags(existing, ["extra"])).toHaveLength(20);
		expect(() => mergeWorkspaceTags(existing, ["extra", "other"])).toThrow(
			"Use up to 20 shared tags.",
		);
		expect(existing).toHaveLength(19);
	});
});

describe("legacy workspace tags", () => {
	test("reads the original workspace key without rewriting it", () => {
		const raw = JSON.stringify(["one", "Two words", "😀"]);
		const store = new Map([["workspaceTags:41", raw]]);
		const storage = { getItem: (key: string) => store.get(key) ?? null };
		expect(readWorkspaceTags("41", storage)).toEqual([
			"one",
			"Two words",
			"😀",
		]);
		expect(readWorkspaceTags("42", storage)).toEqual([]);
		expect(store.get("workspaceTags:41")).toBe(raw);
	});

	test("ignores missing or malformed values", () => {
		for (const raw of [null, "not JSON", "null", '["tag",2]', '{"tag":1}']) {
			expect(readWorkspaceTags("41", { getItem: () => raw })).toEqual([]);
		}
	});

	test("tolerates browsers where storage cannot be read", () => {
		expect(
			readWorkspaceTags("41", {
				getItem: () => {
					throw new Error("Storage disabled");
				},
			}),
		).toEqual([]);
	});
});
