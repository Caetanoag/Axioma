import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { fileVersionPreviewLabel } from "../shared/file-history";
import { commentNestingDepth } from "../shared/project-comments";

const publicFile = (path: string): string =>
	readFileSync(new URL(`../../../public/${path}`, import.meta.url), "utf8");

const dialogContents = (html: string, id: string): string => {
	const start = html.indexOf(`id="${id}"`);
	expect(start).toBeGreaterThan(-1);
	const end = html.indexOf("</dialog>", start);
	expect(end).toBeGreaterThan(start);
	return html.slice(start, end);
};

describe("file history dialog hierarchy", () => {
	test("summarizes the selected version and keeps an explicit empty note", () => {
		expect(fileVersionPreviewLabel("3 Dec 2026, 12:00", "  Fix proof ")).toBe(
			"3 Dec 2026, 12:00 · Fix proof",
		);
		expect(fileVersionPreviewLabel("3 Dec 2026, 12:00", null)).toBe(
			"3 Dec 2026, 12:00 · No version note",
		);
		expect(fileVersionPreviewLabel("3 Dec 2026, 12:00", "   ")).toBe(
			"3 Dec 2026, 12:00 · No version note",
		);
	});

	test("groups the version list, note composer and preview in labelled sections", () => {
		const dialog = dialogContents(
			publicFile("html/editor.html"),
			"file-history-dialog",
		);
		expect(dialog).toContain('<h3 id="file-history-list-title">Versions</h3>');
		expect(dialog).toContain(
			'<ol id="file-history-list" aria-labelledby="file-history-list-title">',
		);
		expect(dialog).toContain('<h3 id="save-file-version-title">');
		expect(dialog).toContain(
			'<h3 id="file-version-preview-title">Preview</h3>',
		);
		expect(dialog).toContain('id="file-version-preview-summary"');
		expect(dialog).toContain('id="file-history-count"');
		expect(dialog.indexOf('id="file-history-list"')).toBeLessThan(
			dialog.indexOf('id="file-version-preview"'),
		);
		const preview = dialog.slice(
			dialog.indexOf('id="file-version-preview-title"'),
		);
		expect(preview).toContain('id="restore-file-version"');
	});

	test("keeps the list and preview internally scrollable and stacks on narrow dialogs", () => {
		const css = publicFile("style/components.css");
		expect(css).toMatch(
			/#file-history-list\s*{[^}]*max-height:[^}]*overflow:\s*auto/s,
		);
		expect(css).toMatch(
			/#file-version-preview\s*{[^}]*max-height:[^}]*overflow:\s*auto/s,
		);
		expect(css).toMatch(
			/@media \(max-width: 40rem\)\s*{[\s\S]*?\.file-history-layout\s*{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)/,
		);
	});
});

describe("project comments dialog hierarchy", () => {
	test("caps visual reply nesting while keeping the thread relationship", () => {
		expect(commentNestingDepth(null)).toBe(0);
		expect(commentNestingDepth(0)).toBe(1);
		expect(commentNestingDepth(1)).toBe(2);
		expect(commentNestingDepth(2)).toBe(3);
		expect(commentNestingDepth(3)).toBe(3);
		expect(commentNestingDepth(9)).toBe(3);
	});

	test("presents the discussion before a separately labelled composer", () => {
		const dialog = dialogContents(
			publicFile("html/editor.html"),
			"project-comments-dialog",
		);
		expect(dialog).toContain(
			'<h3 id="comment-discussion-title">Discussion</h3>',
		);
		expect(dialog).toContain('id="comment-composer-section"');
		expect(dialog).toContain('aria-labelledby="comment-composer-title"');
		expect(dialog.indexOf('id="project-comments-list"')).toBeLessThan(
			dialog.indexOf('id="comment-form"'),
		);
	});

	test("collapses nested indentation on narrow screens instead of squeezing text", () => {
		const css = publicFile("style/components.css");
		expect(css).toMatch(
			/@media \(max-width: 40rem\)\s*{[\s\S]*?#project-comments-list ol\[data-depth\][\s\S]*?margin-inline-start:\s*0/,
		);
		expect(css).toMatch(
			/#project-comments-list ol\[data-depth\][^}]*border-inline-start/s,
		);
	});
});
