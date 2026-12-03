import { expect, test } from "bun:test";
import { commentAnchor } from "../shared/comment-anchor";

test("counts empty and trailing lines as selectable positions", () => {
	expect(commentAnchor("", 0)).toEqual({ lineNumber: 1, lineCount: 1 });
	expect(commentAnchor("one\n\n", 5)).toEqual({ lineNumber: 3, lineCount: 3 });
});

test("uses UTF-16 cursor offsets and resolves the line before a newline", () => {
	expect(commentAnchor("🧪\nsecond", 2)).toEqual({
		lineNumber: 1,
		lineCount: 2,
	});
	expect(commentAnchor("🧪\nsecond", 3)).toEqual({
		lineNumber: 2,
		lineCount: 2,
	});
});
