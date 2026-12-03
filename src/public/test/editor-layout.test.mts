import { expect, test } from "bun:test";
import {
	editorLayoutMode,
	editorPaneGeometry,
	parseEditorPaneWidths,
} from "../shared/editor-layout";

test("editor layout switches at 768 and 1200 CSS pixels", () => {
	expect([767, 768, 1199, 1200].map(editorLayoutMode)).toEqual([
		"mobile",
		"medium",
		"medium",
		"wide",
	]);
});

test("stored pane widths are accepted independently and invalid values use defaults", () => {
	expect(parseEditorPaneWidths('{"files":320,"pdf":510}')).toEqual({
		files: 320,
		pdf: 510,
	});
	expect(parseEditorPaneWidths('{"files":-1,"pdf":"510"}')).toEqual({
		files: 240,
		pdf: 420,
	});
	expect(parseEditorPaneWidths('{"files":198,"pdf":1e200}')).toEqual({
		files: 198,
		pdf: 1e200,
	});
	expect(parseEditorPaneWidths(null)).toEqual({ files: 240, pdf: 420 });
	expect(parseEditorPaneWidths("{bad")).toEqual({ files: 240, pdf: 420 });
});

test("pane widths reserve code space and each divider has reachable limits", () => {
	const preferred = { files: 330, pdf: 520 };
	const wide = editorPaneGeometry(1440, preferred, true, true);
	const medium = editorPaneGeometry(768, preferred, true, true);
	expect(wide.files.value).toBe(330);
	expect(wide.pdf.value).toBe(520);
	expect(
		medium.files.value + medium.pdf.value + medium.code + medium.dividers,
	).toBe(768);
	expect(medium.files.value).toBeLessThan(330);
	expect(medium.pdf.value).toBeLessThan(520);
	expect(medium.code).toBeGreaterThanOrEqual(280);
	expect(
		medium.files.max + medium.pdf.value + medium.dividers,
	).toBeLessThanOrEqual(768 - 280);
	expect(
		medium.pdf.max + medium.files.value + medium.dividers,
	).toBeLessThanOrEqual(768 - 280);
	expect(editorPaneGeometry(1440, preferred, true, true)).toEqual(wide);
});

test("collapsed side panes leave their space and divider to the visible panes", () => {
	const preferred = { files: 240, pdf: 420 };
	const layout = editorPaneGeometry(1000, preferred, false, true);
	expect(layout.files.value).toBe(0);
	expect(layout.pdf.value).toBe(420);
	expect(layout.pdf.max).toBeGreaterThan(420);
	expect(layout.code + layout.pdf.value + layout.dividers).toBe(1000);
	expect(editorPaneGeometry(1300, preferred, false, false).code).toBe(1300);
});
