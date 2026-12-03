import {
	clampPaneWidth,
	EDITOR_DIVIDER_WIDTH,
	type EditorPane,
	type EditorSidePane,
	editorLayoutMode,
	editorPaneGeometry,
	parseEditorPaneWidths,
} from "./shared/editor-layout";

const storageKey = "axioma.editor.paneWidths";
const sidePanes = ["files", "pdf"] as const;
const paneNames = ["files", "code", "pdf"] as const;

export function setupEditorLayout():
	| { showSelectedFile: () => void }
	| undefined {
	const workspace = document.getElementById("editor-workspace");
	const files = document.getElementById("editor-sidebar");
	const code = document.getElementById("editor-pane");
	const pdf = document.getElementById("preview-pane");
	const filesDivider = document.getElementById("editor-files-divider");
	const pdfDivider = document.getElementById("editor-pdf-divider");
	const filesButton =
		document.querySelector<HTMLButtonElement>("#show-editor-files");
	const codeButton =
		document.querySelector<HTMLButtonElement>("#show-editor-code");
	const pdfButton =
		document.querySelector<HTMLButtonElement>("#show-editor-pdf");
	if (
		!workspace ||
		!files ||
		!code ||
		!pdf ||
		!filesDivider ||
		!pdfDivider ||
		!filesButton ||
		!codeButton ||
		!pdfButton
	)
		return;

	const panels = { files, code, pdf };
	const buttons = { files: filesButton, code: codeButton, pdf: pdfButton };
	const dividers = { files: filesDivider, pdf: pdfDivider };
	const codeEditor =
		document.querySelector<HTMLTextAreaElement>("#code-editor");

	let stored: string | null = null;
	try {
		stored = window.localStorage.getItem(storageKey);
	} catch {
		// Pane sizes can still change when storage is unavailable.
	}
	const preferred = parseEditorPaneWidths(stored);
	const persistWidths = (): void => {
		try {
			window.localStorage.setItem(storageKey, JSON.stringify(preferred));
		} catch {
			// The resized panes remain usable for this page.
		}
	};

	let mobilePane: EditorPane = "code";
	let wideFiles = true;
	let mediumFiles = false;
	let widePdf = true;
	let mode = editorLayoutMode(window.innerWidth);
	let geometry = editorPaneGeometry(0, preferred, false, false);

	const render = (): void => {
		const focused = document.activeElement;
		mode = editorLayoutMode(window.innerWidth);
		const mobile = mode === "mobile";
		const showFiles = mode === "wide" ? wideFiles : mediumFiles;
		const showPdf = mode !== "wide" || widePdf;
		const visible = mobile
			? {
					files: mobilePane === "files",
					code: mobilePane === "code",
					pdf: mobilePane === "pdf",
				}
			: { files: showFiles, code: true, pdf: showPdf };

		workspace.dataset.editorLayout = mode;
		geometry = editorPaneGeometry(
			workspace.clientWidth,
			preferred,
			!mobile && showFiles,
			!mobile && showPdf,
		);
		workspace.style.gridTemplateColumns = [
			...(!mobile && showFiles
				? [`${geometry.files.value}px`, `${EDITOR_DIVIDER_WIDTH}px`]
				: []),
			"minmax(0, 1fr)",
			...(!mobile && showPdf
				? [`${EDITOR_DIVIDER_WIDTH}px`, `${geometry.pdf.value}px`]
				: []),
		].join(" ");
		for (const pane of paneNames) {
			panels[pane].hidden = !visible[pane];
			buttons[pane].setAttribute("aria-pressed", String(visible[pane]));
		}
		codeButton.hidden = !mobile;
		pdfButton.hidden = mode === "medium";
		for (const side of sidePanes) {
			const divider = dividers[side];
			const range = geometry[side];
			divider.hidden = mobile || !visible[side];
			divider.setAttribute("aria-valuemin", String(range.min));
			divider.setAttribute("aria-valuemax", String(range.max));
			divider.setAttribute("aria-valuenow", String(range.value));
			divider.setAttribute("aria-valuetext", `${range.value} pixels`);
		}
		if (focused instanceof HTMLElement && focused.closest("[hidden]")) {
			if (mobile) buttons[mobilePane].focus();
			else if (codeEditor && !codeEditor.disabled) codeEditor.focus();
			else filesButton.focus();
		}
	};

	for (const pane of paneNames) {
		buttons[pane].addEventListener("click", () => {
			if (mode === "mobile") mobilePane = pane;
			else if (pane === "files") {
				if (mode === "wide") wideFiles = !wideFiles;
				else mediumFiles = !mediumFiles;
			} else if (pane === "pdf" && mode === "wide") widePdf = !widePdf;
			render();
		});
	}

	const resize = (side: EditorSidePane, width: number): void => {
		const { min, max, value } = geometry[side];
		const next = clampPaneWidth(width, min, max);
		if (next === value) return;
		preferred[side] = next;
		render();
	};

	for (const side of sidePanes) {
		const divider = dividers[side];
		const direction = side === "files" ? 1 : -1;
		let drag: { pointer: number; x: number; width: number } | undefined;
		divider.addEventListener("keydown", (event) => {
			const range = geometry[side];
			const step = (event.shiftKey ? 48 : 16) * direction;
			let width: number;
			switch (event.key) {
				case "ArrowLeft":
					width = range.value - step;
					break;
				case "ArrowRight":
					width = range.value + step;
					break;
				case "Home":
					width = range.min;
					break;
				case "End":
					width = range.max;
					break;
				default:
					return;
			}
			event.preventDefault();
			resize(side, width);
			persistWidths();
		});
		divider.addEventListener("pointerdown", (event) => {
			if (event.button !== 0 || workspace.classList.contains("is-resizing"))
				return;
			event.preventDefault();
			divider.focus();
			drag = {
				pointer: event.pointerId,
				x: event.clientX,
				width: geometry[side].value,
			};
			divider.setPointerCapture(event.pointerId);
			workspace.classList.add("is-resizing");
		});
		divider.addEventListener("pointermove", (event) => {
			if (drag?.pointer !== event.pointerId || divider.hidden) return;
			resize(side, drag.width + (event.clientX - drag.x) * direction);
		});
		const finish = (event: PointerEvent): void => {
			if (drag?.pointer !== event.pointerId) return;
			drag = undefined;
			workspace.classList.remove("is-resizing");
			persistWidths();
		};
		divider.addEventListener("pointerup", finish);
		divider.addEventListener("pointercancel", finish);
		divider.addEventListener("lostpointercapture", finish);
	}

	const fileActions = document.querySelector<HTMLDetailsElement>(
		"#editor-file-actions",
	);
	fileActions?.addEventListener(
		"click",
		(event) => {
			if (!(event.target instanceof HTMLButtonElement) || event.target.disabled)
				return;
			fileActions.open = false;
			fileActions.querySelector("summary")?.focus();
		},
		true,
	);

	window.addEventListener("resize", render);
	render();

	return {
		showSelectedFile: () => {
			if (mode !== "mobile" || mobilePane !== "files") return;
			mobilePane = "code";
			render();
		},
	};
}
