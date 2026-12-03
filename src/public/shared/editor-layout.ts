export type EditorPane = "files" | "code" | "pdf";
export type EditorSidePane = Exclude<EditorPane, "code">;
export type EditorPaneWidths = Record<EditorSidePane, number>;

const defaults: EditorPaneWidths = { files: 240, pdf: 420 };
export const EDITOR_DIVIDER_WIDTH = 10;
const minimumCodeWidth = 280;
const minimumFilesWidth = 144;
const minimumPdfWidth = 240;

export const editorLayoutMode = (
	width: number,
): "wide" | "medium" | "mobile" =>
	width >= 1200 ? "wide" : width >= 768 ? "medium" : "mobile";

export function parseEditorPaneWidths(raw: string | null): EditorPaneWidths {
	try {
		const value: unknown = JSON.parse(raw ?? "null");
		if (value && typeof value === "object") {
			const stored = value as Partial<Record<EditorSidePane, unknown>>;
			const width = (name: EditorSidePane): number => {
				const size = stored[name];
				return typeof size === "number" && Number.isFinite(size) && size > 0
					? size
					: defaults[name];
			};
			return { files: width("files"), pdf: width("pdf") };
		}
	} catch {
		// Invalid or stale storage falls back to the initial layout.
	}
	return { ...defaults };
}

export const clampPaneWidth = (
	value: number,
	min: number,
	max: number,
): number => Math.min(max, Math.max(min, Math.round(value)));

export function editorPaneGeometry(
	width: number,
	preferred: EditorPaneWidths,
	showFiles: boolean,
	showPdf: boolean,
) {
	const dividers = EDITOR_DIVIDER_WIDTH * (Number(showFiles) + Number(showPdf));
	const available = Math.max(0, Math.floor(width) - dividers);
	const budget = Math.max(0, available - minimumCodeWidth);
	const pdfMin = showPdf ? Math.min(minimumPdfWidth, budget) : 0;
	const filesMin = showFiles ? Math.min(minimumFilesWidth, budget - pdfMin) : 0;
	const files = showFiles
		? clampPaneWidth(preferred.files, filesMin, budget - pdfMin)
		: 0;
	const pdf = showPdf
		? clampPaneWidth(preferred.pdf, pdfMin, budget - files)
		: 0;

	return {
		files: { min: filesMin, max: showFiles ? budget - pdf : 0, value: files },
		pdf: { min: pdfMin, max: showPdf ? budget - files : 0, value: pdf },
		code: available - files - pdf,
		dividers,
	};
}
