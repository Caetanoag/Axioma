import { describe, expect, test } from "bun:test";
import {
	fileVersionMessage,
	fileVersionResultMessage,
} from "../shared/file-history";

describe("file history", () => {
	test("omits an empty version note and trims a note before saving", () => {
		expect(fileVersionMessage("   ")).toBeUndefined();
		expect(fileVersionMessage("  Fix the theorem  ")).toBe("Fix the theorem");
		expect(() => fileVersionMessage("note\0")).toThrow(
			"Version messages must not contain null characters.",
		);
	});

	test("reports a saved file even when the API returns no new version", () => {
		expect(fileVersionResultMessage("save", true)).toBe("Version saved.");
		const message = fileVersionResultMessage("save", false);
		expect(message).toContain("File saved.");
		expect(message).toContain("different content");
		expect(message).toContain("10 minutes");
	});

	test("confirms restoration even when saved content is already identical", () => {
		expect(fileVersionResultMessage("restore", true)).toBe("Version restored.");
		expect(fileVersionResultMessage("restore", false)).toContain(
			"The saved file already matched this version.",
		);
	});
});
