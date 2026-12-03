import { expect, test } from "bun:test";
import {
	emptyProjectListMessage,
	projectRowActions,
} from "../shared/dashboard-view";

test("row actions preserve ownership and archive boundaries", () => {
	expect(projectRowActions("123", "123", false)).toEqual([
		"edit",
		"tags",
		"share",
		"fork",
		"archive",
	]);
	expect(projectRowActions("123", "456", false)).toEqual(["tags"]);
	expect(projectRowActions("123", undefined, false)).toEqual(["tags"]);
	expect(projectRowActions("123", "123", true)).toEqual(["restore", "delete"]);
	expect(projectRowActions("123", "456", true)).toEqual([]);
	expect(projectRowActions("123", undefined, true)).toEqual([]);
});

test("the empty dashboard distinguishes project and workspace scopes", () => {
	expect(emptyProjectListMessage(false, "Research", true)).toBe(
		"No projects in this workspace.",
	);
	expect(emptyProjectListMessage(false, undefined, false)).toBe(
		"No workspaces yet.",
	);
	expect(emptyProjectListMessage(false, undefined, undefined)).toBe(
		"No accessible projects.",
	);
	expect(emptyProjectListMessage(true, "Research", true)).toBe(
		"No archived projects in this workspace.",
	);
	expect(emptyProjectListMessage(true, undefined, false)).toBe(
		"No accessible archived projects.",
	);
});
