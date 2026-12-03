import { AuthService, requestMessage } from "./shared/auth";
import {
	fileVersionMessage,
	fileVersionPreviewLabel,
	fileVersionResultMessage,
} from "./shared/file-history";

export type FileVersionSummary = {
	id: string;
	file_id: string;
	version_hash: string;
	message: string | null;
	author_id: string;
	created_at: string;
};

type FileVersion = FileVersionSummary & { content: string };

type FileHistoryContext = {
	fileId: string;
	filePath: string;
	canWrite: boolean;
	isCurrentFile: () => boolean;
	hasUnsavedChanges: () => boolean;
	saveVersion: (
		message: string | undefined,
	) => Promise<{ version: FileVersionSummary | null }>;
	restoreVersion: (
		versionId: string,
	) => Promise<{ version: FileVersionSummary | null }>;
};

const authService = new AuthService();
let historyRequest: AbortController | undefined;

export const showFileHistory = (context: FileHistoryContext): void => {
	const dialog = document.querySelector<HTMLDialogElement>(
		"#file-history-dialog",
	);
	const heading = dialog?.querySelector("h2");
	const status = dialog?.querySelector("#file-history-status");
	const error = dialog?.querySelector("#file-history-error");
	const list = dialog?.querySelector<HTMLOListElement>("#file-history-list");
	const count = dialog?.querySelector("#file-history-count");
	const preview = dialog?.querySelector<HTMLElement>("#file-version-preview");
	const previewSummary = dialog?.querySelector("#file-version-preview-summary");
	const previewStatus = dialog?.querySelector("#file-version-preview-status");
	const form = dialog?.querySelector<HTMLFormElement>(
		"#save-file-version-form",
	);
	const note = form?.querySelector<HTMLInputElement>("#file-version-message");
	const save = form?.querySelector<HTMLButtonElement>("#save-file-version");
	const restore = dialog?.querySelector<HTMLButtonElement>(
		"#restore-file-version",
	);
	const close = dialog?.querySelector<HTMLButtonElement>("#close-file-history");
	if (
		!dialog ||
		dialog.open ||
		!heading ||
		!status ||
		!error ||
		!list ||
		!count ||
		!preview ||
		!previewSummary ||
		!previewStatus ||
		!form ||
		!note ||
		!save ||
		!restore ||
		!close ||
		!context.isCurrentFile()
	)
		return;

	historyRequest?.abort();
	const request = new AbortController();
	historyRequest = request;
	const { signal } = request;
	const path = `/files/${encodeURIComponent(context.fileId)}/versions`;
	const versionPath = (id: string): string =>
		`${path}/${encodeURIComponent(id)}`;
	const dateFormat = new Intl.DateTimeFormat(undefined, {
		dateStyle: "medium",
		timeStyle: "medium",
	});
	const formatTime = (value: string): string => {
		const date = new Date(value);
		return Number.isNaN(date.getTime())
			? "Unknown time"
			: dateFormat.format(date);
	};
	let listRequest: AbortController | undefined;
	let previewRequest: AbortController | undefined;
	let selectedId: string | undefined;
	let previewLoaded = false;
	let mutating = false;

	signal.addEventListener(
		"abort",
		() => {
			listRequest?.abort();
			previewRequest?.abort();
		},
		{ once: true },
	);

	const isActive = (): boolean =>
		dialog.open && !signal.aborted && context.isCurrentFile();

	const showError = (message: string): void => {
		error.textContent = message;
		error.classList.toggle("hidden", !message);
	};

	const refreshControls = (): void => {
		const ready = isActive() && context.canWrite && !mutating;
		note.disabled = save.disabled = !ready;
		restore.disabled = !ready || !previewLoaded;
		close.disabled = mutating;
		list.inert = mutating;
	};

	const markSelected = (): void => {
		for (const button of list.querySelectorAll("button"))
			button.setAttribute(
				"aria-pressed",
				String(button.dataset.versionId === selectedId),
			);
	};

	const selectVersion = async (version: FileVersionSummary): Promise<void> => {
		if (!isActive() || mutating) return;
		previewRequest?.abort();
		const read = new AbortController();
		previewRequest = read;
		selectedId = version.id;
		previewLoaded = false;
		preview.hidden = true;
		preview.textContent = "";
		previewSummary.textContent = fileVersionPreviewLabel(
			formatTime(version.created_at),
			version.message,
		);
		previewStatus.textContent = "Loading version…";
		showError("");
		markSelected();
		refreshControls();
		try {
			const response = await authService.fetchAuthenticated(
				versionPath(version.id),
				{
					signal: read.signal,
				},
			);
			const { version: selected } = (await response.json()) as {
				version: FileVersion;
			};
			if (!isActive() || read.signal.aborted || previewRequest !== read) return;
			if (selected.file_id !== context.fileId || selected.id !== selectedId)
				throw new Error("Unexpected file version.");

			preview.textContent = selected.content;
			preview.hidden = false;
			previewLoaded = true;
			previewStatus.textContent = selected.content
				? ""
				: "This version is empty.";
			refreshControls();
		} catch (failure) {
			if (!isActive() || read.signal.aborted || previewRequest !== read) return;
			previewStatus.textContent = "";
			showError(requestMessage("Unable to load version preview.", failure));
		}
	};

	const loadVersions = async (afterMutation?: string): Promise<void> => {
		listRequest?.abort();
		const read = new AbortController();
		listRequest = read;
		try {
			const response = await authService.fetchAuthenticated(path, {
				signal: read.signal,
			});
			const { versions } = (await response.json()) as {
				versions: FileVersionSummary[];
			};
			if (!isActive() || read.signal.aborted) return;

			list.replaceChildren();
			for (const version of versions) {
				const time = formatTime(version.created_at);
				const details =
					version.message?.trim() ||
					`No version note · ${version.version_hash.slice(0, 8)}`;
				const item = document.createElement("li");
				const button = document.createElement("button");
				button.type = "button";
				button.dataset.versionId = version.id;
				button.setAttribute("aria-label", `${time}. ${details}`);
				const timeLabel = document.createElement("span");
				timeLabel.className = "file-version-time";
				timeLabel.textContent = time;
				const detail = document.createElement("span");
				detail.className = "file-version-detail";
				detail.textContent = details;
				button.append(timeLabel, detail);
				button.addEventListener("click", () => void selectVersion(version));
				item.append(button);
				list.append(item);
			}
			count.textContent = versions.length
				? versions.length === 1
					? "1 version"
					: `${versions.length} versions`
				: "";
			markSelected();
			status.textContent =
				afterMutation ?? (versions.length ? "" : "No versions yet.");
		} catch (failure) {
			if (!isActive() || read.signal.aborted) return;
			status.textContent = afterMutation ?? "";
			showError(requestMessage("Unable to load file history.", failure));
		}
	};

	const mutate = async (
		kind: "save" | "restore",
		action: () => Promise<{ version: FileVersionSummary | null }>,
	): Promise<void> => {
		if (!isActive() || !context.canWrite || mutating) return;
		listRequest?.abort();
		if (previewRequest && !previewLoaded) {
			previewRequest.abort();
			selectedId = undefined;
			previewSummary.textContent = "Select a version to preview.";
			previewStatus.textContent = "";
			markSelected();
			refreshControls();
		}
		mutating = true;
		refreshControls();
		showError("");
		status.textContent =
			kind === "save" ? "Saving version…" : "Restoring version…";
		let success = false;
		try {
			const { version } = await action();
			if (!isActive()) return;
			success = true;
			if (kind === "save" && version) note.value = "";
			const message = fileVersionResultMessage(kind, version !== null);
			status.textContent = message;
			await loadVersions(message);
		} catch (failure) {
			if (!isActive()) return;
			status.textContent = "";
			showError(
				requestMessage(
					kind === "save"
						? "Unable to save version."
						: "Unable to restore version.",
					failure,
				),
			);
		} finally {
			if (!signal.aborted && dialog.open) {
				mutating = false;
				refreshControls();
				if (success || !isActive()) close.focus();
				else if (kind === "save") save.focus();
				else restore.focus();
			}
		}
	};

	form.addEventListener(
		"submit",
		(event) => {
			event.preventDefault();
			if (!context.canWrite || mutating || !isActive()) return;
			let message: string | undefined;
			try {
				message = fileVersionMessage(note.value);
			} catch (failure) {
				if (failure instanceof Error) showError(failure.message);
				note.focus();
				return;
			}
			void mutate("save", () => context.saveVersion(message));
		},
		{ signal },
	);
	restore.addEventListener(
		"click",
		() => {
			const id = selectedId;
			if (!id || restore.disabled || mutating || !isActive()) return;
			const warning = context.hasUnsavedChanges()
				? " Unsaved changes to this file will be discarded."
				: "";
			if (
				window.confirm(`Restore this version of ${context.filePath}?${warning}`)
			)
				void mutate("restore", () => context.restoreVersion(id));
		},
		{ signal },
	);
	close.addEventListener(
		"click",
		() => {
			if (!mutating) dialog.close();
		},
		{ signal },
	);
	dialog.addEventListener(
		"cancel",
		(event) => {
			if (mutating) event.preventDefault();
		},
		{ signal },
	);
	dialog.addEventListener(
		"close",
		() => {
			if (dialog.open) return;
			request.abort();
			historyRequest = undefined;
		},
		{ signal },
	);

	list.replaceChildren();
	count.textContent = "";
	preview.textContent = "";
	preview.hidden = true;
	previewSummary.textContent = "Select a version to preview.";
	previewStatus.textContent = "";
	form.reset();
	form.hidden = restore.hidden = !context.canWrite;
	heading.textContent = `History · ${context.filePath}`;
	status.textContent = "Loading file history…";
	showError("");
	dialog.showModal();
	refreshControls();
	void loadVersions();
};
