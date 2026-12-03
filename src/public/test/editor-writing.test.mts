import { expect, test } from "bun:test";
import {
	indentLatexSelection,
	nextSnippetStop,
} from "../shared/editor-writing";

test("Tab inserts spaces at a caret or indents selected lines without replacing text", () => {
	expect(indentLatexSelection("abc", 1, 1, false)).toEqual({
		from: 1,
		to: 1,
		text: "  ",
		start: 3,
		end: 3,
	});
	expect(indentLatexSelection("abc\ndef\nlast", 0, 8, false)).toEqual({
		from: 0,
		to: 7,
		text: "  abc\n  def",
		start: 2,
		end: 12,
	});
});

test("Shift+Tab removes one indentation level while keeping selection offsets", () => {
	expect(indentLatexSelection("  abc\n\tdef\nlast", 1, 11, true)).toEqual({
		from: 0,
		to: 10,
		text: "abc\ndef",
		start: 0,
		end: 8,
	});
	expect(indentLatexSelection("  abc", 1, 1, true)).toEqual({
		from: 0,
		to: 5,
		text: "abc",
		start: 0,
		end: 0,
	});
});

test("snippet navigation moves relative to the current stop without repeating the first stop", () => {
	expect(nextSnippetStop(0, 3, false)).toBe(1);
	expect(nextSnippetStop(2, 3, true)).toBe(1);
	expect(nextSnippetStop(0, 3, true)).toBe(0);
	expect(nextSnippetStop(2, 3, false)).toBeUndefined();
});
