import { describe, expect, it } from "bun:test";
import {
	canForkProject,
	canManageProject,
	getProjectFileAccess,
} from "../shared/project-access";

describe("default project file access", () => {
	it("lets owners write and delete files", () => {
		expect(getProjectFileAccess("owner")).toEqual({
			canWrite: true,
			canDelete: true,
		});
	});

	it("lets editors write files and reserves deletion for owners", () => {
		expect(getProjectFileAccess("editor")).toEqual({
			canWrite: true,
			canDelete: false,
		});
	});

	it.each(["commenter", "reader", "workspace", "public", "custom", undefined])(
		"keeps file mutations disabled for %s",
		(role) => {
			expect(getProjectFileAccess(role)).toEqual({
				canWrite: false,
				canDelete: false,
			});
		},
	);
});

describe("default project management access", () => {
	it("lets only owners manage project metadata and tags", () => {
		expect(canManageProject("owner")).toBe(true);
		expect(canManageProject("editor")).toBe(false);
		expect(canManageProject("commenter")).toBe(false);
		expect(canManageProject("reader")).toBe(false);
		expect(canManageProject("workspace")).toBe(false);
		expect(canManageProject("public")).toBe(false);
		expect(canManageProject(undefined)).toBe(false);
	});
});

describe("default project fork access", () => {
	it.each(["owner", "editor", "commenter", "reader"])(
		"allows the direct project role %s to fork",
		(role) => expect(canForkProject(role)).toBe(true),
	);

	it.each(["workspace", "public", "custom", undefined])(
		"does not offer a fork for visibility or unknown role %s",
		(role) => expect(canForkProject(role)).toBe(false),
	);
});
