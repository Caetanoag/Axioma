import { describe, expect, it } from "bun:test";
import {
	commentActions,
	describeCommentAnchor,
	getCommentAnchorInput,
	indexProjectComments,
	type ProjectComment,
	removeCommentSubtree,
} from "../shared/project-comments";

const file = { id: "9223372036854775801", lineNumber: 2, lineCount: 3 };
const paths = new Map([[file.id, "/chapters/introduction.tex"]]);
const comment = (
	id: string,
	parent_id: string | null = null,
): ProjectComment => ({
	id,
	parent_id,
	content: "Discuss the introduction.",
	file_id: file.id,
	line_number: 2,
	created_by: "52",
	created_at: "2026-12-03T12:00:00Z",
	resolved_at: null,
});

describe("project comment anchors", () => {
	it("builds project, current-file and current-line request bodies with string IDs", () => {
		expect(getCommentAnchorInput("project", undefined)).toEqual({});
		expect(getCommentAnchorInput("file", file)).toEqual({ fileId: file.id });
		expect(getCommentAnchorInput("line", file)).toEqual({
			fileId: file.id,
			lineNumber: 2,
		});
	});

	it("rejects unavailable file and line selections", () => {
		expect(getCommentAnchorInput("file", undefined)).toBeUndefined();
		expect(getCommentAnchorInput("line", undefined)).toBeUndefined();
		expect(
			getCommentAnchorInput("line", { ...file, lineNumber: 0 }),
		).toBeUndefined();
		expect(
			getCommentAnchorInput("line", { ...file, lineNumber: 4 }),
		).toBeUndefined();
	});

	it("continues to show a stored position after the open file is shortened", () => {
		expect(describeCommentAnchor(comment("1"), paths, file)).toBe(
			"/chapters/introduction.tex · Line 2",
		);
		expect(
			describeCommentAnchor(comment("1"), paths, { ...file, lineCount: 1 }),
		).toBe("/chapters/introduction.tex · Line 2 (unavailable)");
		expect(
			describeCommentAnchor(comment("1"), paths, {
				...file,
				id: "other",
				lineCount: 1,
			}),
		).toBe("/chapters/introduction.tex · Line 2");
		expect(describeCommentAnchor(comment("1"), new Map(), file)).toBe(
			"Unavailable file · Line 2",
		);
	});
});

describe("project comment controls", () => {
	it("allows authors to manage their own comments after a read-only downgrade", () => {
		expect(commentActions(comment("1"), "public", "52", "7")).toEqual({
			reply: false,
			edit: true,
			remove: true,
			resolve: false,
		});
	});

	it("lets the project owner remove, while authors alone edit", () => {
		expect(commentActions(comment("1"), "owner", "7", "7")).toEqual({
			reply: true,
			edit: false,
			remove: true,
			resolve: true,
		});
	});

	it.each(["owner", "editor", "commenter"])(
		"offers %s resolution for roots and reply actions for descendants",
		(role) => {
			expect(commentActions(comment("1"), role, "53", "7").resolve).toBe(true);
			expect(commentActions(comment("2", "1"), role, "53", "7")).toEqual({
				reply: true,
				edit: false,
				remove: false,
				resolve: false,
			});
		},
	);

	it.each(["reader", "workspace", "public"])(
		"limits %s to reading other authors' comments",
		(role) => {
			expect(commentActions(comment("1"), role, "53", "7")).toEqual({
				reply: false,
				edit: false,
				remove: false,
				resolve: false,
			});
		},
	);
});

describe("project comment threads", () => {
	const root = comment("1");
	const reply = comment("2", "1");
	const nested = comment("3", "2");
	const resolvedRoot = { ...comment("4"), resolved_at: "2026-12-03T13:00:00Z" };
	const comments = [root, reply, nested, resolvedRoot];

	it("indexes nested replies and retains resolved roots in list order", () => {
		const index = indexProjectComments(comments);
		expect(index.get(null)).toEqual([root, resolvedRoot]);
		expect(index.get(root.id)).toEqual([reply]);
		expect(index.get(reply.id)).toEqual([nested]);
	});

	it("removes a deleted reply and all its descendants", () => {
		expect(removeCommentSubtree(comments, reply.id)).toEqual([
			root,
			resolvedRoot,
		]);
		expect(removeCommentSubtree(comments, root.id)).toEqual([resolvedRoot]);
	});
});
