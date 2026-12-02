import { AuthService } from "./shared/auth";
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

type Project = {
	id: string;
	title: string;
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

class EditorApiError extends Error {
	constructor(
		message: string,
		public readonly status: number,
		public readonly code: string,
		public readonly log?: string,
	) {
		super(message);
	}
}

const projectId = new URLSearchParams(window.location.search).get("projectId");
const authService = new AuthService(`${window.location.origin}/auth`);

const projectTitle = document.querySelector<HTMLElement>(
	"#editor-project-title",
);
const editorMessage = document.querySelector<HTMLElement>("#editor-message");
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
let canWrite = false;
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

const showMessage = (message: string): void => {
	if (!editorMessage) return;
	editorMessage.textContent = message;
	editorMessage.classList.remove("hidden");
};

const showError = (error: unknown, fallback: string): void => {
	showMessage(error instanceof EditorApiError ? error.message : fallback);
};

const warnBeforeLeaving = (event: BeforeUnloadEvent): void => {
	event.preventDefault();
	event.returnValue = true;
};

const setDirty = (value: boolean): void => {
	if (dirty === value) return;
	dirty = value;
	dirtyIndicator?.classList.toggle("hidden", !value);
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

const errorFromResponse = async (
	response: Response,
): Promise<EditorApiError> => {
	const data = (await response.json().catch(() => undefined)) as
		| { error?: string; message?: string; log?: string }
		| undefined;
	return new EditorApiError(
		data?.message ?? `Request failed with ${response.status}`,
		response.status,
		data?.error ?? "unknown_error",
		data?.log,
	);
};

const authFetch = async (
	path: string,
	init: RequestInit = {},
): Promise<Response> => {
	const token = authService.getSession()?.token;
	if (!token) throw new EditorApiError("No session", 401, "invalid_session");

	const headers = new Headers(init.headers);
	headers.set("Authorization", `Bearer ${token}`);
	if (init.body) headers.set("Content-Type", "application/json");

	const response = await fetch(`${window.location.origin}${path}`, {
		...init,
		headers,
	});

	if (response.status === 401) {
		authService.clearSession();
		window.location.replace(
			new URL("../index.html", window.location.href).toString(),
		);
		throw new EditorApiError("Unauthorized", 401, "invalid_session");
	}
	if (!response.ok) throw await errorFromResponse(response);
	return response;
};

const apiFetch = async <T>(
	path: string,
	init: RequestInit = {},
): Promise<T> => {
	const response = await authFetch(path, init);
	if (response.status === 204) return undefined as T;
	return (await response.json()) as T;
};

const refreshActions = (): void => {
	const opened = activeFile !== undefined;
	const canEdit = canWrite && !openingFile && !changingFiles;
	const canChangeFiles = canEdit && !pendingSave && !compiling;
	if (saveButton) saveButton.disabled = !opened || !canChangeFiles;
	if (setMainButton)
		setMainButton.disabled =
			!canChangeFiles || !opened || activeFile?.is_main === true;
	if (deleteFileButton) deleteFileButton.disabled = !opened || !canChangeFiles;
	if (newFileButton) newFileButton.disabled = !canChangeFiles;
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
	mirror.style.whiteSpace = "pre-wrap";
	mirror.style.wordWrap = "break-word";
	mirror.style.overflowWrap = "break-word";
	document.body.appendChild(mirror);
	autocompleteMirror = mirror;
	return mirror;
};

const positionAutocomplete = (): void => {
	if (!codeEditor || !autocompleteMenu) return;

	const mirror = getAutocompleteMirror();
	const style = window.getComputedStyle(codeEditor);
	mirror.style.boxSizing = style.boxSizing;
	mirror.style.width = style.width;
	mirror.style.padding = style.padding;
	mirror.style.border = style.border;
	mirror.style.fontFamily = style.fontFamily;
	mirror.style.fontSize = style.fontSize;
	mirror.style.fontWeight = style.fontWeight;
	mirror.style.lineHeight = style.lineHeight;
	mirror.style.letterSpacing = style.letterSpacing;
	mirror.style.tabSize = style.tabSize;
	mirror.textContent = codeEditor.value.slice(0, codeEditor.selectionStart);

	const marker = document.createElement("span");
	marker.textContent = codeEditor.value.slice(codeEditor.selectionStart) || ".";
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
		if (index === selectedSuggestion) button.classList.add("is-active");
		button.textContent = item.text;
		button.setAttribute("role", "option");
		button.setAttribute("aria-selected", String(index === selectedSuggestion));
		button.addEventListener("mousedown", (event) => event.preventDefault());
		button.addEventListener("click", () => acceptSuggestion(index));
		autocompleteMenu.appendChild(button);
	});

	autocompleteMenu.classList.remove("hidden");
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
		branch.textContent = `${prefix}${isLast ? "└── " : "├── "}`;
		row.appendChild(branch);

		if (node.file) {
			const file = node.file;
			const button = document.createElement("button");
			button.type = "button";
			button.className = "tree-file";
			button.textContent = node.name;
			button.title = file.file_path;
			if (file.id === activeFile?.id) {
				button.setAttribute("aria-current", "true");
			}
			button.addEventListener("click", () => {
				if (!changingFiles) void openFile(file);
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
			label.textContent = `${collapsed ? "▸" : "▾"} ${node.name}/`;
			label.setAttribute("aria-expanded", String(!collapsed));
			label.title = node.path;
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
	if (mainFileStatus) {
		const main = files.find((file) => file.is_main);
		let status = "This project has no main file.";
		if (main) status = `Main file · ${main.file_path}`;
		else if (canWrite)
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
		return;
	}

	const children = sortedChildren(root);
	children.forEach((child, index) => {
		appendNode(fileTree, child, "", index === children.length - 1, false);
	});
};

const selectFile = (file?: EditorFile): void => {
	fileSelection++;
	activeFile = file;
	if (codeEditor) codeEditor.value = file?.file_content ?? "";
	resetEditorTracking();
	renderHighlight();
	if (filePathLabel)
		filePathLabel.textContent = file?.file_path ?? "No file selected";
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
		!canWrite ||
		pendingSave ||
		openingFile ||
		changingFiles
	)
		return;
	const fileId = activeFile.id;
	const selection = fileSelection;
	const fileContent = codeEditor.value;
	if (fileContent.length > 500_000)
		throw new EditorApiError(
			"File content must be 500,000 characters or fewer.",
			400,
			"validation_error",
		);
	const request = apiFetch<{ file: EditorFile }>(`/files/${fileId}`, {
		method: "PUT",
		body: JSON.stringify({ fileContent }),
	});
	pendingSave = { fileId, request };
	refreshActions();
	try {
		const { file } = await request;
		files = files.map((item) => (item.id === file.id ? toMeta(file) : item));
		if (fileSelection === selection) {
			activeFile = file;
			setDirty(codeEditor.value !== fileContent);
		}
		renderTree();
		if (announce) showMessage(`Saved ${file.file_path}.`);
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
	showMessage("Compiling PDF…");
	refreshActions();
	try {
		if (canWrite && dirty) {
			try {
				await saveFile(false);
			} catch (error) {
				showError(error, "Unable to save file before compiling.");
				return;
			}
		}
		const response = await authFetch(`/files/${main.id}/compile`, {
			method: "POST",
		});
		const contentType = response.headers.get("content-type") ?? "";
		if (!contentType.includes("application/pdf")) {
			showMessage("The server did not return a PDF.");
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
		}
		if (pdfDownload) {
			pdfDownload.href = url;
			pdfDownload.download = filename;
			pdfDownload.classList.remove("hidden");
		}
		if (previousUrl) URL.revokeObjectURL(previousUrl);
		showMessage(
			duration && /^\d+$/.test(duration)
				? `PDF compiled in ${duration} ms.`
				: "PDF compiled.",
		);
	} catch (error) {
		if (error instanceof EditorApiError && error.code === "compile_timeout") {
			showMessage(`Compilation timed out. ${error.message}`);
			return;
		}
		showError(error, "Unable to compile the project.");
		if (
			error instanceof EditorApiError &&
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
		!canWrite ||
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
			error instanceof EditorApiError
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

codeEditor?.addEventListener("blur", closeAutocomplete);
codeEditor?.addEventListener("scroll", syncHighlightScroll);

codeEditor?.addEventListener("keydown", (event) => {
	if (!codeEditor || codeEditor.readOnly) return;
	if (event.key === "Escape" && completionContext) {
		event.preventDefault();
		closeAutocomplete();
		return;
	}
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
		(event.key === "Enter" || event.key === "Tab") &&
		completionContext &&
		suggestions.length > 0
	) {
		event.preventDefault();
		acceptSuggestion(selectedSuggestion);
		return;
	}
	if (event.key !== "Tab") return;
	if (snippetState && snippetState.index < snippetState.stops.length) {
		event.preventDefault();
		const stop = snippetState.stops[snippetState.index];
		snippetState = { ...snippetState, index: snippetState.index + 1 };
		codeEditor.setSelectionRange(stop, stop);
		lastEditorCaret = stop;
		return;
	}
	event.preventDefault();
	codeEditor.setRangeText(
		"  ",
		codeEditor.selectionStart,
		codeEditor.selectionEnd,
		"end",
	);
	setDirty(true);
	refreshActions();
});

document.addEventListener("keydown", (event) => {
	if (document.body.dataset.page !== "editor") return;
	if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== "s") {
		return;
	}
	event.preventDefault();
	if (saveButton?.disabled) return;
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
		canWrite = ["owner", "editor"].includes(loaded.effectiveRole);
		if (projectTitle) projectTitle.textContent = loaded.title;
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
