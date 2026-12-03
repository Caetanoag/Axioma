import { setupEditorLayout } from "./editor-layout";
import { type FileVersionSummary, showFileHistory } from "./file-history";
import { showProjectComments } from "./project-comments";
import { AuthRequestError, AuthService } from "./shared/auth";
import { commentAnchor } from "./shared/comment-anchor";
import { indentLatexSelection, nextSnippetStop } from "./shared/editor-writing";
import {
	applyCompletion,
	type CompletionContext,
	findCompletionContext,
	getSuggestions,
	type Suggestion,
	shiftStops,
} from "./shared/latex-completion";
import { highlightLatex } from "./shared/latex-highlight";
import { macros } from "./shared/latex-macros";
import { hasValidSession } from "./shared/page-guard";
import { getProjectFileAccess } from "./shared/project-access";

type Project = {
	id: string;
	title: string;
	owner_id: string;
	effectiveRole: string;
};

type EditorFile = {
	id: string;
	project_id: string;
	file_path: string;
	file_content: string;
	is_main: boolean;
	created_at: string;
	updated_at: string;
};

type FileMeta = Omit<EditorFile, "file_content">;

type TreeNode = {
	name: string;
	path: string;
	children: Map<string, TreeNode>;
	file?: FileMeta;
};

const projectId = new URLSearchParams(window.location.search).get("projectId");
const authService = new AuthService();
const editorLayout = setupEditorLayout();

const projectTitle = document.querySelector<HTMLElement>(
	"#editor-project-title",
);
const fileHistoryButton = document.querySelector<HTMLButtonElement>(
	"#file-history-button",
);
const projectCommentsButton = document.querySelector<HTMLButtonElement>(
	"#project-comments-button",
);
const editorMessage = document.querySelector<HTMLElement>("#editor-message");
const editorError = document.getElementById("editor-error");
const draftStatus = document.getElementById("editor-draft-status");
const completionStatus = document.getElementById("editor-completion-status");
const previewStatus = document.getElementById("pdf-preview-status");
const fileTree = document.querySelector<HTMLElement>("#editor-file-tree");
const mainFileStatus = document.querySelector<HTMLElement>("#main-file-status");
const filePathLabel = document.querySelector<HTMLElement>("#editor-file-path");
const dirtyIndicator = document.querySelector<HTMLElement>(
	"#editor-dirty-indicator",
);
const codeEditor = document.querySelector<HTMLTextAreaElement>("#code-editor");
const autocompleteMenu =
	document.querySelector<HTMLElement>("#autocomplete-menu");
const highlightLayer = document.querySelector<HTMLElement>("#highlight-layer");
const pdfPreview = document.querySelector<HTMLIFrameElement>("#pdf-preview");
const pdfDownload = document.querySelector<HTMLAnchorElement>("#pdf-download");
const compileLog = document.querySelector<HTMLElement>("#compile-log");
const saveButton = document.querySelector<HTMLButtonElement>("#save-button");
const setMainButton =
	document.querySelector<HTMLButtonElement>("#set-main-button");
const deleteFileButton = document.querySelector<HTMLButtonElement>(
	"#delete-file-button",
);
const compileButton =
	document.querySelector<HTMLButtonElement>("#compile-button");
const newFileButton =
	document.querySelector<HTMLButtonElement>("#new-file-button");
const newFileDialog =
	document.querySelector<HTMLDialogElement>("#new-file-dialog");
const newFileForm = document.querySelector<HTMLFormElement>("#new-file-form");
const newFilePathInput =
	document.querySelector<HTMLInputElement>("#new-file-path");
const newFileError = document.querySelector<HTMLElement>("#new-file-error");
const cancelNewFile =
	document.querySelector<HTMLButtonElement>("#cancel-new-file");
const confirmNewFile =
	document.querySelector<HTMLButtonElement>("#confirm-new-file");

let project: Project | undefined;
let files: FileMeta[] = [];
let activeFile: EditorFile | undefined;
let fileAccess = getProjectFileAccess();
let dirty = false;
let openingFile: AbortController | undefined;
let fileSelection = 0;
let pendingSave:
	| { fileId: string; request: Promise<{ file: EditorFile }> }
	| undefined;
let changingFiles = false;
let compiling = false;
let pdfObjectUrl: string | null = null;
const collapsedPaths = new Set<string>();

type SnippetState = {
	stops: number[];
	index: number;
};

let completionContext: CompletionContext | null = null;
let suggestions: Suggestion[] = [];
let selectedSuggestion = 0;
let snippetState: SnippetState | null = null;
let lastEditorLength = 0;
let lastEditorCaret = 0;
let autocompleteMirror: HTMLDivElement | null = null;
let tabExit = false;

const showMessage = (
	message: string,
	state: "loading" | "success" | "" = "",
): void => {
	if (editorError) editorError.textContent = "";
	if (!editorMessage) return;
	editorMessage.dataset.state = state;
	editorMessage.textContent = message;
};

const showEditorError = (message: string): void => {
	if (editorMessage) editorMessage.textContent = "";
	if (editorError) editorError.textContent = message;
};

const showError = (error: unknown, fallback: string): void => {
	showEditorError(error instanceof AuthRequestError ? error.message : fallback);
};

const setPreviewStatus = (
	message: string,
	state: "loading" | "success" | "error",
): void => {
	if (!previewStatus) return;
	previewStatus.dataset.state = state;
	previewStatus.textContent = message;
};

const showCompileError = (message: string): void => {
	const preview = pdfObjectUrl
		? "Showing the last successful PDF."
		: "No PDF preview available.";
	setPreviewStatus(preview, "error");
	showEditorError(`${message} ${preview}`);
};

const warnBeforeLeaving = (event: BeforeUnloadEvent): void => {
	event.preventDefault();
	event.returnValue = true;
};

const setDirty = (value: boolean): void => {
	if (dirty === value) return;
	dirty = value;
	dirtyIndicator?.classList.toggle("hidden", !value);
	if (draftStatus)
		draftStatus.textContent = value
			? "Unsaved changes."
			: "No unsaved changes.";
	if (value) window.addEventListener("beforeunload", warnBeforeLeaving);
	else window.removeEventListener("beforeunload", warnBeforeLeaving);
};

const toMeta = (file: EditorFile): FileMeta => ({
	id: file.id,
	project_id: file.project_id,
	file_path: file.file_path,
	is_main: file.is_main,
	created_at: file.created_at,
	updated_at: file.updated_at,
});

const apiFetch = async <T>(
	path: string,
	init: RequestInit = {},
): Promise<T> => {
	const response = await authService.fetchAuthenticated(path, init);
	if (response.status === 204) return undefined as T;
	return (await response.json()) as T;
};

const refreshActions = (): void => {
	if (saveButton) saveButton.textContent = pendingSave ? "Saving…" : "Save";
	const opened = activeFile !== undefined;
	const canEdit = fileAccess.canWrite && !openingFile && !changingFiles;
	const canChangeFiles = canEdit && !pendingSave && !compiling;
	if (saveButton) saveButton.disabled = !opened || !canChangeFiles;
	if (setMainButton)
		setMainButton.disabled =
			!canChangeFiles || !opened || activeFile?.is_main === true;
	if (deleteFileButton)
		deleteFileButton.disabled =
			!fileAccess.canDelete || !opened || !canChangeFiles;
	if (newFileButton) newFileButton.disabled = !canChangeFiles;
	if (fileHistoryButton)
		fileHistoryButton.disabled =
			!opened ||
			Boolean(openingFile || pendingSave) ||
			changingFiles ||
			compiling;
	if (projectCommentsButton)
		projectCommentsButton.disabled =
			!project || Boolean(openingFile) || changingFiles;
	if (compileButton) {
		compileButton.disabled =
			!opened ||
			!files.some((file) => file.is_main) ||
			!!openingFile ||
			!!pendingSave ||
			changingFiles ||
			compiling;
		const label = compiling ? "Compiling…" : "Compile PDF";
		if (compileButton.textContent !== label) compileButton.textContent = label;
	}
	if (codeEditor) {
		codeEditor.disabled = !opened;
		codeEditor.readOnly = !canEdit;
	}
};

const closeAutocomplete = (): void => {
	completionContext = null;
	suggestions = [];
	selectedSuggestion = 0;
	autocompleteMenu?.replaceChildren();
	autocompleteMenu?.classList.add("hidden");
	codeEditor?.removeAttribute("aria-activedescendant");
	if (completionStatus) completionStatus.textContent = "";
};

const resetEditorTracking = (): void => {
	closeAutocomplete();
	snippetState = null;
	lastEditorLength = codeEditor?.value.length ?? 0;
	lastEditorCaret = codeEditor?.selectionStart ?? 0;
};

const syncHighlightScroll = (): void => {
	if (!codeEditor || !highlightLayer) return;
	highlightLayer.scrollTop = codeEditor.scrollTop;
	highlightLayer.scrollLeft = codeEditor.scrollLeft;
};

const renderHighlight = (): void => {
	if (!codeEditor || !highlightLayer) return;
	highlightLayer.replaceChildren();
	for (const token of highlightLatex(codeEditor.value)) {
		if (token.type === "text") {
			highlightLayer.appendChild(document.createTextNode(token.value));
			continue;
		}
		const span = document.createElement("span");
		span.className = `latex-${token.type}`;
		span.textContent = token.value;
		highlightLayer.appendChild(span);
	}
	// A textarea counts the empty final line when its value ends with a newline.
	if (codeEditor.value.endsWith("\n")) highlightLayer.append("\u200b");
	syncHighlightScroll();
};

const getAutocompleteMirror = (): HTMLDivElement => {
	if (autocompleteMirror) return autocompleteMirror;
	const mirror = document.createElement("div");
	mirror.setAttribute("aria-hidden", "true");
	mirror.style.position = "absolute";
	mirror.style.visibility = "hidden";
	mirror.style.left = "-9999px";
	mirror.style.top = "0";
	mirror.style.overflow = "hidden";
	document.body.appendChild(mirror);
	autocompleteMirror = mirror;
	return mirror;
};

const positionAutocomplete = (): void => {
	if (!codeEditor || !autocompleteMenu) return;

	const mirror = getAutocompleteMirror();
	const style = window.getComputedStyle(codeEditor);
	for (const property of [
		"box-sizing",
		"width",
		"padding",
		"border",
		"font-family",
		"font-size",
		"font-weight",
		"font-variant-ligatures",
		"line-height",
		"letter-spacing",
		"tab-size",
		"white-space",
		"overflow-wrap",
		"word-break",
		"text-indent",
		"scrollbar-gutter",
	])
		mirror.style.setProperty(property, style.getPropertyValue(property));
	mirror.textContent = codeEditor.value.slice(0, codeEditor.selectionStart);

	const marker = document.createElement("span");
	marker.textContent =
		codeEditor.value.slice(codeEditor.selectionStart) || "\u200b";
	mirror.appendChild(marker);

	const lineHeight = Number.parseFloat(style.lineHeight);
	const left = marker.offsetLeft - codeEditor.scrollLeft;
	const top =
		marker.offsetTop -
		codeEditor.scrollTop +
		(Number.isFinite(lineHeight) ? lineHeight : 0);

	autocompleteMenu.style.bottom = "auto";
	if (!Number.isFinite(left) || !Number.isFinite(top)) {
		autocompleteMenu.style.left = "1rem";
		autocompleteMenu.style.top = "auto";
		autocompleteMenu.style.bottom = "1rem";
		return;
	}

	const pane = document.querySelector<HTMLElement>("#editor-pane");
	const paneRect = pane?.getBoundingClientRect();
	const editorRect = codeEditor.getBoundingClientRect();
	const editorLeft = paneRect
		? editorRect.left - paneRect.left
		: codeEditor.offsetLeft;
	const editorTop = paneRect
		? editorRect.top - paneRect.top
		: codeEditor.offsetTop;
	const maxLeft = pane
		? pane.clientWidth - autocompleteMenu.offsetWidth - 8
		: left;
	const maxTop = pane
		? pane.clientHeight - autocompleteMenu.offsetHeight - 8
		: top;
	autocompleteMenu.style.left = `${Math.max(
		0,
		Math.min(editorLeft + left, maxLeft),
	)}px`;
	autocompleteMenu.style.top = `${Math.max(
		0,
		Math.min(editorTop + top, maxTop),
	)}px`;
};

const acceptSuggestion = (index: number): void => {
	if (!codeEditor || codeEditor.readOnly || !completionContext) return;
	const suggestion = suggestions[index];
	if (!suggestion) return;

	const previousLength = codeEditor.value.length;
	const { value, stops } = applyCompletion(
		codeEditor.value,
		completionContext,
		suggestion,
	);
	codeEditor.value = value;
	renderHighlight();
	const fallback = Math.min(
		completionContext.end + (value.length - previousLength),
		value.length,
	);
	const caret = stops[0] ?? fallback;

	codeEditor.focus();
	codeEditor.setSelectionRange(caret, caret);
	snippetState = stops.length > 0 ? { stops, index: 0 } : null;
	lastEditorLength = value.length;
	lastEditorCaret = caret;
	setDirty(true);
	refreshActions();
	closeAutocomplete();
};

const EDITOR_OPTION = "editor-suggestion-";

const renderAutocomplete = (): void => {
	if (!autocompleteMenu) return;
	autocompleteMenu.replaceChildren();
	if (suggestions.length === 0) {
		closeAutocomplete();
		return;
	}

	suggestions.forEach((item, index) => {
		const button = document.createElement("button");
		button.type = "button";
		button.className = "autocomplete-item";
		button.tabIndex = -1;
		button.id = EDITOR_OPTION + index;
		if (index === selectedSuggestion) button.classList.add("is-active");
		button.textContent = item.text;
		button.setAttribute("role", "option");
		button.setAttribute("aria-selected", String(index === selectedSuggestion));
		button.addEventListener("mousedown", (event) => event.preventDefault());
		button.addEventListener("click", () => acceptSuggestion(index));
		autocompleteMenu.appendChild(button);
	});

	autocompleteMenu.classList.remove("hidden");
	codeEditor?.setAttribute(
		"aria-activedescendant",
		EDITOR_OPTION + selectedSuggestion,
	);
	const selected = suggestions[selectedSuggestion];
	const announcement = selected
		? selected.text +
			", suggestion " +
			(selectedSuggestion + 1) +
			" of " +
			suggestions.length +
			"."
		: "";
	if (completionStatus && completionStatus.textContent !== announcement)
		completionStatus.textContent = announcement;
	positionAutocomplete();
};

const moveSuggestion = (step: number): void => {
	if (suggestions.length === 0) return;
	selectedSuggestion =
		(selectedSuggestion + step + suggestions.length) % suggestions.length;
	renderAutocomplete();
};

const updateAutocomplete = (): void => {
	if (!codeEditor || codeEditor.readOnly || codeEditor.disabled) {
		closeAutocomplete();
		return;
	}

	const context = findCompletionContext(
		codeEditor.value,
		codeEditor.selectionStart,
	);
	if (!context) {
		closeAutocomplete();
		return;
	}

	const next = getSuggestions(context, macros);
	if (next.length === 0) {
		closeAutocomplete();
		return;
	}

	const same =
		completionContext?.start === context.start &&
		completionContext?.kind === context.kind &&
		completionContext?.query === context.query;
	completionContext = context;
	suggestions = next;
	selectedSuggestion = same ? Math.min(selectedSuggestion, next.length - 1) : 0;
	renderAutocomplete();
};

const createNode = (name: string, path: string): TreeNode => ({
	name,
	path,
	children: new Map<string, TreeNode>(),
});

const buildTree = (items: FileMeta[]): TreeNode => {
	const root = createNode("", "");
	for (const file of items) {
		const segments = file.file_path.split("/").filter(Boolean);
		if (segments.length === 0) continue;

		let node = root;
		let prefix = "";
		for (const segment of segments.slice(0, -1)) {
			prefix += `/${segment}`;
			let child = node.children.get(segment);
			if (!child) {
				child = createNode(segment, prefix);
				node.children.set(segment, child);
			}
			node = child;
		}

		const name = segments[segments.length - 1] ?? "";
		let leaf = node.children.get(name);
		if (!leaf) {
			leaf = createNode(name, `${prefix}/${name}`);
			node.children.set(name, leaf);
		}
		leaf.file = file;
	}
	return root;
};

const sortedChildren = (node: TreeNode): TreeNode[] =>
	[...node.children.values()].sort((left, right) => {
		const leftIsFolder = left.children.size > 0 ? 0 : 1;
		const rightIsFolder = right.children.size > 0 ? 0 : 1;
		return leftIsFolder - rightIsFolder || left.name.localeCompare(right.name);
	});

const appendNode = (
	container: HTMLElement,
	node: TreeNode,
	prefix: string,
	isLast: boolean,
	isRoot: boolean,
): void => {
	if (!isRoot) {
		const row = document.createElement("div");
		row.className = "tree-row";

		const branch = document.createElement("span");
		branch.className = "tree-prefix";
		branch.setAttribute("aria-hidden", "true");
		branch.textContent = `${prefix}${isLast ? "└── " : "├── "}`;
		row.appendChild(branch);

		if (node.file) {
			const file = node.file;
			const button = document.createElement("button");
			button.type = "button";
			button.className = "tree-file";
			button.textContent = node.name;
			button.title = file.file_path;
			button.dataset.treePath = node.path;
			if (file.id === activeFile?.id) {
				button.setAttribute("aria-current", "true");
			}
			button.addEventListener("click", async () => {
				if (changingFiles) return;
				await openFile(file);
				if (activeFile?.id === file.id) editorLayout?.showSelectedFile();
			});
			row.appendChild(button);

			if (file.is_main) {
				const badge = document.createElement("span");
				badge.className = "tree-main-badge";
				badge.textContent = "main";
				row.appendChild(badge);
			}
		} else {
			const label = document.createElement("button");
			label.type = "button";
			label.className = "tree-directory";
			const collapsed = collapsedPaths.has(node.path);
			const marker = document.createElement("span");
			marker.setAttribute("aria-hidden", "true");
			marker.textContent = collapsed ? "▸ " : "▾ ";
			label.append(marker, `${node.name}/`);
			label.setAttribute("aria-expanded", String(!collapsed));
			label.title = node.path;
			label.dataset.treePath = node.path;
			label.addEventListener("click", () => {
				if (collapsed) collapsedPaths.delete(node.path);
				else collapsedPaths.add(node.path);
				renderTree();
			});
			row.appendChild(label);
		}

		container.appendChild(row);
	}

	if (collapsedPaths.has(node.path)) return;
	const children = sortedChildren(node);
	const nextPrefix = isRoot ? "" : `${prefix}${isLast ? "    " : "│   "}`;
	children.forEach((child, index) => {
		appendNode(
			container,
			child,
			nextPrefix,
			index === children.length - 1,
			false,
		);
	});
};

const renderTree = (): void => {
	if (!fileTree) return;
	const focused = document.activeElement;
	const focusedPath =
		focused instanceof HTMLElement && fileTree.contains(focused)
			? focused.dataset.treePath
			: undefined;
	if (mainFileStatus) {
		const main = files.find((file) => file.is_main);
		let status = "This project has no main file.";
		if (main) status = `Main file · ${main.file_path}`;
		else if (fileAccess.canWrite)
			status =
				files.length > 0
					? "No main file. Open a file and choose Set as main."
					: "Create a file to set the project's main file.";
		if (mainFileStatus.textContent !== status)
			mainFileStatus.textContent = status;
		mainFileStatus.classList.remove("hidden");
	}
	fileTree.replaceChildren();

	const root = buildTree(files);
	const rootRow = document.createElement("div");
	rootRow.className = "tree-row tree-root";
	rootRow.textContent = `${project?.title ?? "project"}/`;
	fileTree.appendChild(rootRow);

	if (files.length === 0) {
		const empty = document.createElement("div");
		empty.className = "tree-empty";
		empty.textContent = "No files yet.";
		fileTree.appendChild(empty);
		if (focusedPath) fileTree.focus();
		return;
	}

	const children = sortedChildren(root);
	children.forEach((child, index) => {
		appendNode(fileTree, child, "", index === children.length - 1, false);
	});
	if (focusedPath) {
		const replacement = [
			...fileTree.querySelectorAll<HTMLElement>("[data-tree-path]"),
		].find((button) => button.dataset.treePath === focusedPath);
		(
			replacement ??
			fileTree.querySelector<HTMLElement>('[aria-current="true"]') ??
			fileTree
		).focus();
	}
};

const selectFile = (file?: EditorFile): void => {
	fileSelection++;
	activeFile = file;
	if (codeEditor) codeEditor.value = file?.file_content ?? "";
	resetEditorTracking();
	renderHighlight();
	if (filePathLabel) {
		filePathLabel.textContent = file?.file_path ?? "No file selected";
		filePathLabel.title = file?.file_path ?? "";
	}
	setDirty(false);
	renderTree();
};

const openFile = async (file: FileMeta): Promise<void> => {
	if (activeFile?.id === file.id) {
		openingFile?.abort();
		openingFile = undefined;
		refreshActions();
		return;
	}
	if (dirty && !window.confirm("Discard unsaved changes?")) return;
	openingFile?.abort();
	const request = new AbortController();
	openingFile = request;
	closeAutocomplete();
	refreshActions();

	try {
		if (pendingSave?.fileId === file.id)
			await pendingSave.request.catch(() => undefined);
		if (request.signal.aborted) return;
		const { file: loaded } = await apiFetch<{ file: EditorFile }>(
			`/files/${file.id}`,
			{ signal: request.signal },
		);
		if (!request.signal.aborted) selectFile(loaded);
	} catch (error) {
		if (!request.signal.aborted) showError(error, "Unable to open file.");
	} finally {
		if (openingFile === request) {
			openingFile = undefined;
			refreshActions();
		}
	}
};

const loadFiles = async (): Promise<void> => {
	if (!projectId) return;
	try {
		const { files: loaded } = await apiFetch<{ files: FileMeta[] }>(
			`/projects/${projectId}/files`,
		);
		files = loaded;
		const selected = files.find((file) => file.id === activeFile?.id);
		if (activeFile && selected) activeFile = { ...activeFile, ...selected };
		renderTree();
	} catch (error) {
		showError(error, "Unable to load files.");
	}
	refreshActions();
};

const saveFile = async (announce = true): Promise<void> => {
	if (
		!activeFile ||
		!codeEditor ||
		!fileAccess.canWrite ||
		pendingSave ||
		openingFile ||
		changingFiles
	)
		return;
	const fileId = activeFile.id;
	const selection = fileSelection;
	const fileContent = codeEditor.value;
	if (fileContent.length > 500_000)
		throw new AuthRequestError(
			"File content must be 500,000 characters or fewer.",
			400,
			"validation_error",
		);
	const request = apiFetch<{ file: EditorFile }>(`/files/${fileId}`, {
		method: "PUT",
		body: JSON.stringify({ fileContent }),
	});
	pendingSave = { fileId, request };
	if (announce) showMessage("Saving file…", "loading");
	refreshActions();
	try {
		const { file } = await request;
		files = files.map((item) => (item.id === file.id ? toMeta(file) : item));
		if (fileSelection === selection) {
			activeFile = file;
			setDirty(codeEditor.value !== fileContent);
		}
		renderTree();
		if (announce)
			showMessage(
				`Saved ${file.file_path}.${dirty ? " New edits are unsaved." : ""}`,
				"success",
			);
	} finally {
		pendingSave = undefined;
		refreshActions();
	}
};

const saveWithFeedback = async (): Promise<void> => {
	try {
		await saveFile();
	} catch (error) {
		showError(error, "Unable to save file.");
	}
};

const setDialogError = (message: string): void => {
	if (!newFileError) return;
	newFileError.textContent = message;
	newFileError.classList.toggle("hidden", message === "");
};

const compile = async (): Promise<void> => {
	const main = files.find((file) => file.is_main);
	if (
		!main ||
		!activeFile ||
		openingFile ||
		pendingSave ||
		changingFiles ||
		compiling
	)
		return;
	compiling = true;
	if (compileLog) {
		compileLog.textContent = "";
		compileLog.classList.add("hidden");
	}
	showMessage("Compiling PDF…", "loading");
	setPreviewStatus(
		pdfObjectUrl
			? "Compiling… The previous PDF remains available."
			: "Compiling PDF…",
		"loading",
	);
	refreshActions();
	try {
		if (fileAccess.canWrite && dirty) {
			try {
				await saveFile(false);
			} catch (error) {
				showCompileError(
					error instanceof AuthRequestError
						? error.message
						: "Unable to save file before compiling.",
				);
				return;
			}
		}
		const response = await authService.fetchAuthenticated(
			`/files/${main.id}/compile`,
			{
				method: "POST",
			},
		);
		const contentType = response.headers.get("content-type") ?? "";
		if (!contentType.includes("application/pdf")) {
			showCompileError("The server did not return a PDF.");
			return;
		}
		const filename =
			response.headers
				.get("Content-Disposition")
				?.match(/(?:^|;)\s*filename="([^"]+)"/i)?.[1] ?? "document.pdf";
		const duration = response.headers.get("X-Compile-Duration-Ms");
		const url = URL.createObjectURL(await response.blob());
		const previousUrl = pdfObjectUrl;
		pdfObjectUrl = url;
		if (pdfPreview) {
			pdfPreview.src = url;
			pdfPreview.title = filename;
			pdfPreview.hidden = false;
		}
		if (pdfDownload) {
			pdfDownload.href = url;
			pdfDownload.download = filename;
			pdfDownload.classList.remove("hidden");
		}
		if (previousUrl) URL.revokeObjectURL(previousUrl);
		setPreviewStatus("PDF compiled successfully.", "success");
		showMessage(
			duration && /^\d+$/.test(duration)
				? `PDF compiled in ${duration} ms.`
				: "PDF compiled.",
			"success",
		);
	} catch (error) {
		if (error instanceof AuthRequestError && error.code === "compile_timeout") {
			showCompileError(`Compilation timed out. ${error.message}`);
			return;
		}
		showCompileError(
			error instanceof AuthRequestError
				? error.message
				: "Unable to compile the project.",
		);
		if (
			error instanceof AuthRequestError &&
			error.code === "compile_error" &&
			error.log &&
			compileLog
		) {
			compileLog.textContent = error.log;
			compileLog.classList.remove("hidden");
		}
	} finally {
		compiling = false;
		refreshActions();
	}
};

saveButton?.addEventListener("click", () => {
	void saveWithFeedback();
});

setMainButton?.addEventListener("click", async () => {
	const file = activeFile;
	if (!file || setMainButton.disabled) return;
	changingFiles = true;
	refreshActions();
	try {
		const { file: updated } = await apiFetch<{ file: EditorFile }>(
			`/files/${file.id}/main`,
			{ method: "PATCH" },
		);
		activeFile = { ...file, ...toMeta(updated) };
		files = files.map((item) =>
			item.id === updated.id ? toMeta(updated) : { ...item, is_main: false },
		);
		renderTree();
		showMessage(`${updated.file_path} is now the main file.`);
		await loadFiles();
	} catch (error) {
		showError(error, "Unable to set the main file.");
	} finally {
		changingFiles = false;
		refreshActions();
	}
});

deleteFileButton?.addEventListener("click", async () => {
	const file = activeFile;
	if (!file || deleteFileButton.disabled) return;
	const warning = dirty ? " Unsaved changes to this file will be lost." : "";
	if (!window.confirm(`Delete ${file.file_path}?${warning}`)) return;
	changingFiles = true;
	closeAutocomplete();
	refreshActions();
	try {
		await apiFetch<void>(`/files/${file.id}`, { method: "DELETE" });
		files = files.filter((item) => item.id !== file.id);
		selectFile();
		showMessage(`Deleted ${file.file_path}.`);
		await loadFiles();
		const next = files.find((item) => item.is_main) ?? files[0];
		if (next) await openFile(next);
	} catch (error) {
		showError(error, "Unable to delete file.");
	} finally {
		changingFiles = false;
		refreshActions();
	}
});

fileHistoryButton?.addEventListener("click", () => {
	if (fileHistoryButton.disabled || !activeFile || !codeEditor) return;
	const { id: fileId, file_path: filePath } = activeFile;
	let selection = fileSelection;
	const isCurrentFile = (): boolean =>
		activeFile?.id === fileId && fileSelection === selection;

	const changeVersion = async (
		endpoint: string,
		snapshot?: { fileContent: string; message?: string },
	): Promise<{ version: FileVersionSummary | null }> => {
		if (
			!isCurrentFile() ||
			!fileAccess.canWrite ||
			openingFile ||
			pendingSave ||
			changingFiles ||
			compiling
		)
			throw new Error("The file is busy or access has changed.");
		changingFiles = true;
		refreshActions();

		try {
			const { file, version } = await apiFetch<{
				file: EditorFile;
				version: FileVersionSummary | null;
			}>(endpoint, {
				method: "POST",
				body: snapshot ? JSON.stringify(snapshot) : undefined,
			});
			files = files.map((item) => (item.id === file.id ? toMeta(file) : item));
			if (isCurrentFile()) {
				if (snapshot) {
					activeFile = file;
					setDirty(codeEditor.value !== snapshot.fileContent);
					renderTree();
				} else {
					selectFile(file);
					selection = fileSelection;
				}
			}
			return { version };
		} finally {
			changingFiles = false;
			refreshActions();
		}
	};

	const path = `/files/${fileId}/versions`;
	showFileHistory({
		fileId,
		filePath,
		canWrite: fileAccess.canWrite,
		isCurrentFile,
		hasUnsavedChanges: () => dirty,
		saveVersion: (message) => {
			const fileContent = codeEditor.value;
			if (fileContent.length > 500_000)
				throw new AuthRequestError(
					"File content must be 500,000 characters or fewer.",
					400,
					"validation_error",
				);
			if (fileContent.includes("\0"))
				throw new AuthRequestError(
					"File content must not contain null characters.",
					400,
					"validation_error",
				);
			return changeVersion(path, { fileContent, message });
		},
		restoreVersion: (versionId) =>
			changeVersion(`${path}/${versionId}/restore`),
	});
});

projectCommentsButton?.addEventListener("click", () => {
	if (!project || projectCommentsButton.disabled) return;
	showProjectComments({
		projectId: project.id,
		role: project.effectiveRole,
		ownerId: String(project.owner_id),
		files,
		activeFile:
			activeFile && codeEditor
				? {
						id: activeFile.id,
						...commentAnchor(codeEditor.value, codeEditor.selectionStart),
					}
				: undefined,
	});
});

compileButton?.addEventListener("click", () => {
	void compile();
});

newFileButton?.addEventListener("click", () => {
	if (newFileButton.disabled) return;
	setDialogError("");
	newFileForm?.reset();
	newFileDialog?.showModal();
	newFilePathInput?.focus();
});

cancelNewFile?.addEventListener("click", () => {
	if (!changingFiles) newFileDialog?.close();
});
newFileDialog?.addEventListener("cancel", (event) => {
	if (changingFiles) event.preventDefault();
});

newFileForm?.addEventListener("submit", async (event) => {
	event.preventDefault();
	if (
		!projectId ||
		!fileAccess.canWrite ||
		openingFile ||
		pendingSave ||
		changingFiles ||
		compiling
	)
		return;

	const filePath = newFilePathInput?.value.trim() ?? "";
	if (filePath.length > 255) {
		setDialogError("Paths must be 255 characters or fewer.");
		return;
	}
	if (
		!/^\/[a-zA-Z0-9._\-/]+$/.test(filePath) ||
		filePath.includes("..") ||
		filePath.includes("//")
	) {
		setDialogError(
			"Use an absolute path with letters, digits, dots, underscores or hyphens. Avoid '..' and '//'.",
		);
		return;
	}
	if (!/\.(tex|bib|sty|cls|txt)$/.test(filePath)) {
		setDialogError("Use a .tex, .bib, .sty, .cls or .txt extension.");
		return;
	}
	changingFiles = true;
	refreshActions();
	if (confirmNewFile) confirmNewFile.disabled = true;
	if (cancelNewFile) cancelNewFile.disabled = true;
	if (newFilePathInput) newFilePathInput.readOnly = true;
	setDialogError("");
	try {
		const { file } = await apiFetch<{ file: EditorFile }>(
			`/projects/${projectId}/files`,
			{
				method: "POST",
				body: JSON.stringify({
					filePath,
					fileContent: `% ${filePath}\n\n`,
					isMain: files.length === 0,
				}),
			},
		);
		newFileDialog?.close();
		files = [...files, toMeta(file)];
		if (!dirty) selectFile(file);
		else renderTree();
		showMessage(`Created ${file.file_path}.`);
		await loadFiles();
	} catch (error) {
		setDialogError(
			error instanceof AuthRequestError
				? error.message
				: "Unable to create file.",
		);
	} finally {
		changingFiles = false;
		if (confirmNewFile) confirmNewFile.disabled = false;
		if (cancelNewFile) cancelNewFile.disabled = false;
		if (newFilePathInput) newFilePathInput.readOnly = false;
		refreshActions();
	}
});

codeEditor?.addEventListener("beforeinput", () => {
	if (!codeEditor || !snippetState) return;
	if (
		codeEditor.selectionStart !== codeEditor.selectionEnd ||
		codeEditor.selectionStart !== lastEditorCaret
	)
		snippetState = null;
});

codeEditor?.addEventListener("input", () => {
	if (!codeEditor) return;
	const caret = codeEditor.selectionStart;
	if (snippetState) {
		snippetState = {
			...snippetState,
			stops: shiftStops(
				snippetState.stops,
				lastEditorCaret,
				codeEditor.value.length - lastEditorLength,
			),
		};
	}
	lastEditorLength = codeEditor.value.length;
	lastEditorCaret = caret;
	setDirty(true);
	refreshActions();
	renderHighlight();
	updateAutocomplete();
});

codeEditor?.addEventListener("click", () => {
	if (!codeEditor) return;
	if (
		snippetState &&
		codeEditor.selectionStart !== snippetState.stops[snippetState.index]
	) {
		snippetState = null;
	}
	updateAutocomplete();
});

codeEditor?.addEventListener("keyup", (event) => {
	if (!codeEditor) return;
	if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
	if (
		snippetState &&
		codeEditor.selectionStart !== snippetState.stops[snippetState.index]
	) {
		snippetState = null;
	}
	updateAutocomplete();
});

codeEditor?.addEventListener("blur", () => {
	tabExit = false;
	closeAutocomplete();
});
codeEditor?.addEventListener("scroll", () => {
	syncHighlightScroll();
	if (completionContext) positionAutocomplete();
});
if (codeEditor) {
	const editorResize = new ResizeObserver(() => {
		syncHighlightScroll();
		if (completionContext) positionAutocomplete();
	});
	editorResize.observe(codeEditor);
}

codeEditor?.addEventListener("keydown", (event) => {
	if (
		!codeEditor ||
		codeEditor.readOnly ||
		event.isComposing ||
		event.defaultPrevented
	)
		return;
	if (event.key === "Escape") {
		event.preventDefault();
		if (completionContext) {
			closeAutocomplete();
			if (completionStatus)
				completionStatus.textContent = "Suggestions closed.";
		} else {
			tabExit = true;
			if (completionStatus)
				completionStatus.textContent = "Tab moves focus out of the editor.";
		}
		return;
	}
	if (event.key === "Shift" || event.ctrlKey || event.metaKey || event.altKey)
		return;
	const exit = tabExit && event.key === "Tab";
	tabExit = false;
	if (exit) return;

	if (event.key === "ArrowDown" && suggestions.length > 0) {
		event.preventDefault();
		moveSuggestion(1);
		return;
	}
	if (event.key === "ArrowUp" && suggestions.length > 0) {
		event.preventDefault();
		moveSuggestion(-1);
		return;
	}
	if (
		(event.key === "Enter" || (event.key === "Tab" && !event.shiftKey)) &&
		completionContext &&
		suggestions.length > 0
	) {
		event.preventDefault();
		acceptSuggestion(selectedSuggestion);
		return;
	}
	if (event.key !== "Tab" || event.ctrlKey || event.metaKey || event.altKey)
		return;
	event.preventDefault();
	if (event.shiftKey) closeAutocomplete();
	if (
		codeEditor.selectionStart !== codeEditor.selectionEnd ||
		codeEditor.selectionStart !== lastEditorCaret
	)
		snippetState = null;
	if (snippetState) {
		const next = nextSnippetStop(
			snippetState.index,
			snippetState.stops.length,
			event.shiftKey,
		);
		if (next !== undefined) {
			snippetState.index = next;
			const stop = snippetState.stops[next];
			codeEditor.setSelectionRange(stop, stop);
			lastEditorCaret = stop;
			return;
		}
		snippetState = null;
	}
	closeAutocomplete();
	const { value, selectionStart, selectionEnd, selectionDirection } =
		codeEditor;
	const edit = indentLatexSelection(
		value,
		selectionStart,
		selectionEnd,
		event.shiftKey,
	);
	if (value.slice(edit.from, edit.to) === edit.text) return;
	codeEditor.setRangeText(edit.text, edit.from, edit.to);
	codeEditor.setSelectionRange(edit.start, edit.end, selectionDirection);
	codeEditor.dispatchEvent(new Event("input", { bubbles: true }));
});

document.addEventListener("keydown", (event) => {
	if (
		document.body.dataset.page !== "editor" ||
		event.defaultPrevented ||
		event.isComposing
	)
		return;
	if (
		!(event.ctrlKey || event.metaKey) ||
		event.altKey ||
		event.key.toLowerCase() !== "s"
	)
		return;
	event.preventDefault();
	if (
		event.repeat ||
		!saveButton ||
		saveButton.disabled ||
		document.querySelector("dialog[open]")
	)
		return;
	void saveWithFeedback();
});

const initEditor = async (): Promise<void> => {
	if (!projectId) {
		showMessage("Missing project id.");
		return;
	}

	try {
		const { project: loaded } = await apiFetch<{ project: Project }>(
			`/projects/${projectId}`,
		);
		project = loaded;
		fileAccess = getProjectFileAccess(loaded.effectiveRole);
		if (projectTitle) {
			projectTitle.textContent = loaded.title;
			projectTitle.title = loaded.title;
		}
	} catch (error) {
		showError(error, "Unable to load project.");
		return;
	}

	await loadFiles();
	const preferred =
		files.find((file) => file.is_main) ??
		files.find((file) => file.file_path.endsWith(".tex")) ??
		files[0];
	if (preferred) await openFile(preferred);
};

if (document.body.dataset.page === "editor" && hasValidSession()) {
	window.addEventListener("pagehide", (event) => {
		if (!event.persisted && pdfObjectUrl) URL.revokeObjectURL(pdfObjectUrl);
	});
	void initEditor();
}
