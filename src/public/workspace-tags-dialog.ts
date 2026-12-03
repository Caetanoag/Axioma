import { AuthService, requestMessage } from "./shared/auth";
import { showManagementDialog } from "./shared/management-dialog";
import { workspaceActions } from "./shared/workspace-access";
import {
	includesWorkspaceTag,
	mergeWorkspaceTags,
	normalizeWorkspaceTag,
	readWorkspaceTags,
} from "./shared/workspace-tags";

const authService = new AuthService();
let dialogRequest: AbortController | undefined;

const tagsPath = (workspaceId: string): string =>
	`/workspaces/${encodeURIComponent(workspaceId)}/tags`;

const tagTitles = async (response: Response): Promise<string[]> => {
	const { tags } = (await response.json()) as { tags: { title: string }[] };
	return tags.map(({ title }) => title);
};

export const getWorkspaceTags = async (
	workspaceId: string,
	signal: AbortSignal,
): Promise<string[]> =>
	tagTitles(
		await authService.fetchAuthenticated(tagsPath(workspaceId), { signal }),
	);

export const showWorkspaceTags = (
	workspace: { id: string; name: string; role?: string },
	onSaved: (workspaceId: string, titles: string[]) => void,
): void => {
	const dialog = document.querySelector<HTMLDialogElement>(
		"#workspace-tags-dialog",
	);
	const form = dialog?.querySelector("form");
	const heading = dialog?.querySelector("h2");
	const status = dialog?.querySelector("#workspace-tags-status");
	const error = dialog?.querySelector("#workspace-tags-error");
	const list = dialog?.querySelector<HTMLElement>("#workspace-tags-list");
	const entry = dialog?.querySelector<HTMLElement>("#workspace-tag-entry");
	const input = entry?.querySelector("input");
	const add = entry?.querySelector<HTMLButtonElement>("#add-workspace-tag");
	const clear = entry?.querySelector<HTMLButtonElement>(
		"#clear-workspace-tags",
	);
	const localGroup = dialog?.querySelector<HTMLFieldSetElement>(
		"#workspace-local-tags",
	);
	const localOptions = localGroup?.querySelector(
		"#workspace-local-tag-options",
	);
	const importButton = localGroup?.querySelector("button");
	const save = dialog?.querySelector<HTMLButtonElement>("#save-workspace-tags");
	const close = dialog?.querySelector<HTMLButtonElement>(
		"#close-workspace-tags",
	);
	if (
		!dialog ||
		dialog.open ||
		!form ||
		!heading ||
		!status ||
		!error ||
		!list ||
		!entry ||
		!input ||
		!add ||
		!clear ||
		!localGroup ||
		!localOptions ||
		!importButton ||
		!save ||
		!close
	)
		return;

	dialogRequest?.abort();
	const request = new AbortController();
	dialogRequest = request;
	const { signal } = request;
	const localChoices: {
		savedTitle: string;
		checkbox: HTMLInputElement;
		note: HTMLElement;
	}[] = [];
	let stored: string[] = [];
	let draft: string[] = [];
	let editable = false;
	let saving = false;

	const showError = (message: string): void => {
		error.textContent = message;
	};

	const updateLocalChoices = (): void => {
		for (const { savedTitle, checkbox, note } of localChoices) {
			const inDraft = includesWorkspaceTag(draft, savedTitle);
			checkbox.disabled = inDraft;
			if (inDraft) checkbox.checked = false;
			note.textContent = inDraft ? " (in draft)" : "";
		}
		importButton.disabled = !localChoices.some(
			({ checkbox }) => !checkbox.disabled && checkbox.checked,
		);
	};

	const render = (): void => {
		list.replaceChildren();
		list.setAttribute(
			"aria-label",
			editable ? "Shared tag draft" : "Shared tags",
		);
		status.textContent = draft.length ? "" : "No shared tags.";
		for (const [index, tag] of draft.entries()) {
			if (!editable) {
				const chip = document.createElement("span");
				chip.className = "tag-chip";
				chip.textContent = tag;
				list.append(chip);
				continue;
			}
			const chip = document.createElement("button");
			chip.type = "button";
			chip.className = "tag-chip";
			chip.textContent = `${tag} ×`;
			chip.setAttribute("aria-label", `Remove tag ${tag}`);
			chip.addEventListener("click", () => {
				if (saving) return;
				draft.splice(index, 1);
				showError("");
				render();
				input.focus();
			});
			list.append(chip);
		}
		clear.disabled = draft.length === 0;
		save.disabled = draft.join("\0") === stored.join("\0");
		updateLocalChoices();
	};

	const showLegacyOptions = (): void => {
		const seen = new Set<string>();
		for (const original of readWorkspaceTags(workspace.id)) {
			const title = original.trim();
			const key = title.toLowerCase();
			if (!title || seen.has(key)) continue;
			seen.add(key);

			const label = document.createElement("label");
			try {
				const savedTitle = normalizeWorkspaceTag(title);
				const checkbox = document.createElement("input");
				checkbox.type = "checkbox";
				checkbox.value = savedTitle;
				const note = document.createElement("span");
				localChoices.push({ savedTitle, checkbox, note });
				label.append(checkbox, ` ${savedTitle}`, note);
			} catch {
				label.textContent = `${title} (cannot be shared)`;
			}
			localOptions.append(label);
		}
		localGroup.hidden = !localOptions.childElementCount;
	};

	const addTag = (): void => {
		if (!editable || saving) return;
		try {
			const title = normalizeWorkspaceTag(input.value);
			if (includesWorkspaceTag(draft, title))
				throw new Error("This tag is already in the list.");
			draft = mergeWorkspaceTags(draft, [title]);
			input.value = "";
			showError("");
			render();
		} catch (failure) {
			showError(failure instanceof Error ? failure.message : "Invalid tag.");
		}
		input.focus();
	};

	add.addEventListener("click", addTag, { signal });
	input.addEventListener(
		"keydown",
		(event) => {
			if (event.key !== "Enter" || event.isComposing) return;
			event.preventDefault();
			addTag();
		},
		{ signal },
	);
	clear.addEventListener(
		"click",
		() => {
			if (!editable || saving) return;
			draft = [];
			showError("");
			render();
			input.focus();
		},
		{ signal },
	);
	localOptions.addEventListener("change", updateLocalChoices, { signal });
	importButton.addEventListener(
		"click",
		() => {
			if (!editable || saving) return;
			try {
				const selected = localChoices
					.filter(({ checkbox }) => checkbox.checked && !checkbox.disabled)
					.map(({ savedTitle }) => savedTitle);
				draft = mergeWorkspaceTags(draft, selected);
				showError("");
				render();
				input.focus();
			} catch (failure) {
				showError(failure instanceof Error ? failure.message : "Invalid tags.");
			}
		},
		{ signal },
	);
	form.addEventListener(
		"submit",
		async (event) => {
			event.preventDefault();
			if (!editable || saving || save.disabled) return;
			if (input.value.trim()) {
				showError("Add or clear the new tag before saving.");
				input.focus();
				return;
			}
			saving = true;
			list.inert = entry.inert = true;
			localGroup.disabled = save.disabled = close.disabled = true;
			showError("");
			status.textContent = "Saving shared tags…";
			try {
				const response = await authService.fetchAuthenticated(
					tagsPath(workspace.id),
					{
						method: "PUT",
						body: JSON.stringify({ tags: draft.map((title) => ({ title })) }),
						signal,
					},
				);
				const saved = await tagTitles(response);
				if (signal.aborted || !dialog.open) return;
				stored = saved;
				draft = [...saved];
				render();
				status.textContent = "Shared tags saved.";
				onSaved(workspace.id, saved);
			} catch (failure) {
				if (signal.aborted || !dialog.open) return;
				status.textContent = "";
				showError(requestMessage("Unable to save shared tags.", failure));
			} finally {
				if (!signal.aborted && dialog.open) {
					saving = false;
					list.inert = entry.inert = false;
					localGroup.disabled = close.disabled = false;
					save.disabled = draft.join("\0") === stored.join("\0");
					if (save.disabled) close.focus();
					else save.focus();
				}
			}
		},
		{ signal },
	);
	close.addEventListener("click", () => dialog.close(), { signal });
	dialog.addEventListener(
		"cancel",
		(event) => {
			if (saving) event.preventDefault();
		},
		{ signal },
	);
	dialog.addEventListener(
		"close",
		() => {
			if (dialog.open) return;
			request.abort();
			dialogRequest = undefined;
		},
		{ signal },
	);

	form.reset();
	list.replaceChildren();
	localOptions.replaceChildren();
	list.inert = entry.inert = false;
	localGroup.disabled = close.disabled = false;
	entry.hidden = localGroup.hidden = save.hidden = save.disabled = true;
	heading.textContent = `Tags · ${workspace.name}`;
	status.textContent = "Loading shared tags…";
	showError("");
	showManagementDialog(dialog);

	void getWorkspaceTags(workspace.id, signal).then(
		(titles) => {
			if (signal.aborted || !dialog.open) return;
			stored = titles;
			draft = [...titles];
			editable = workspaceActions(workspace.role).edit;
			entry.hidden = save.hidden = !editable;
			if (editable) showLegacyOptions();
			render();
		},
		(failure) => {
			if (signal.aborted || !dialog.open) return;
			status.textContent = "";
			showError(requestMessage("Unable to load shared tags.", failure));
		},
	);
};
