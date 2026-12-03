import { AuthService, requestMessage } from "./shared/auth";
import {
	type ActiveCommentFile,
	canDiscussProject,
	commentActions,
	commentNestingDepth,
	describeCommentAnchor,
	getCommentAnchorInput,
	indexProjectComments,
	type ProjectComment,
	removeCommentSubtree,
} from "./shared/project-comments";

export type ProjectCommentsContext = {
	projectId: string;
	role: string;
	ownerId: string;
	files: readonly { id: string; file_path: string }[];
	activeFile?: ActiveCommentFile;
};

type Composer =
	| { kind: "new" }
	| { kind: "reply" | "edit"; comment: ProjectComment };
type Mutation = {
	path: string;
	method: "POST" | "PATCH" | "DELETE";
	body?: object;
	success: string;
	removeId?: string;
	resetComposer?: boolean;
};

const auth = new AuthService();
let commentsRequest: AbortController | undefined;

export const showProjectComments = (context: ProjectCommentsContext): void => {
	const dialog = document.querySelector<HTMLDialogElement>(
		"#project-comments-dialog",
	);
	const form = dialog?.querySelector<HTMLFormElement>("#comment-form");
	const composerSection = dialog?.querySelector("#comment-composer-section");
	const anchor = dialog?.querySelector<HTMLSelectElement>("#comment-anchor");
	const content =
		dialog?.querySelector<HTMLTextAreaElement>("#comment-content");
	const submit = dialog?.querySelector<HTMLButtonElement>("#comment-submit");
	const cancel = dialog?.querySelector<HTMLButtonElement>("#comment-cancel");
	const close = dialog?.querySelector<HTMLButtonElement>("#comment-close");
	const heading = dialog?.querySelector("#comment-composer-title");
	const anchorFields = dialog?.querySelector("#comment-anchor-fields");
	const status = dialog?.querySelector("#project-comments-status");
	const error = dialog?.querySelector("#project-comments-error");
	const list = dialog?.querySelector<HTMLOListElement>(
		"#project-comments-list",
	);
	if (
		!dialog ||
		dialog.open ||
		!form ||
		!composerSection ||
		!anchor ||
		!content ||
		!submit ||
		!cancel ||
		!close ||
		!heading ||
		!anchorFields ||
		!status ||
		!error ||
		!list
	)
		return;

	const basePath = `/projects/${encodeURIComponent(context.projectId)}/comments`;
	const paths = new Map(
		context.files.map(({ id, file_path }) => [id, file_path]),
	);
	const active = context.activeFile;
	const canDiscuss = canDiscussProject(context.role);
	commentsRequest?.abort();
	const controller = new AbortController();
	const { signal } = controller;
	commentsRequest = controller;
	let userId = "";
	let comments: ProjectComment[] = [];
	let mode: Composer = { kind: "new" };
	let ready = false;
	let busy = false;

	const initialContent = (): string =>
		mode.kind === "edit" ? mode.comment.content : "";
	const hasDraft = (): boolean => content.value !== initialContent();
	const mayDiscardDraft = (): boolean =>
		!hasDraft() || window.confirm("Discard the current comment draft?");

	const refreshControls = (): void => {
		const composerHidden = !ready || (!canDiscuss && mode.kind === "new");
		composerSection.classList.toggle("hidden", composerHidden);
		form.classList.toggle("hidden", composerHidden);
		anchorFields.classList.toggle("hidden", mode.kind !== "new");
		cancel.classList.toggle("hidden", mode.kind === "new");
		anchor.disabled = busy;
		content.disabled = busy;
		submit.disabled = busy;
		cancel.disabled = busy;
		close.disabled = busy;
		for (const button of list.querySelectorAll("button"))
			button.disabled = busy;
	};

	const resetComposer = (next: Composer = { kind: "new" }): void => {
		mode = next;
		heading.textContent =
			next.kind === "edit"
				? "Edit comment"
				: next.kind === "reply"
					? "Reply"
					: "New comment";
		submit.textContent =
			next.kind === "edit"
				? "Save changes"
				: next.kind === "reply"
					? "Post reply"
					: "Post comment";
		content.value = initialContent();
		refreshControls();
	};

	const chooseComposer = (next: Composer): void => {
		if (busy || !mayDiscardDraft()) return;
		error.textContent = "";
		resetComposer(next);
		if (form.classList.contains("hidden")) close.focus();
		else content.focus();
	};

	const render = (): void => {
		list.replaceChildren();
		const replies = indexProjectComments(comments);
		const pending = [
			{ items: replies.get(null) ?? [], target: list, depth: 0 },
		];
		while (pending.length > 0) {
			const group = pending.pop();
			if (!group) break;
			for (const comment of group.items) {
				const item = group.target.appendChild(document.createElement("li"));
				const article = item.appendChild(document.createElement("article"));
				article.className = "project-comment";
				article.dataset.commentId = comment.id;
				article.classList.toggle("resolved", comment.resolved_at !== null);
				const meta = article.appendChild(document.createElement("p"));
				meta.className = "form-help";
				const author =
					comment.created_by === userId ? "You" : `User #${comment.created_by}`;
				meta.textContent = `${author} · ${new Date(comment.created_at).toLocaleString()}`;
				if (comment.parent_id === null) {
					const anchorLabel = article.appendChild(document.createElement("p"));
					anchorLabel.className = "project-comment-anchor";
					anchorLabel.textContent = describeCommentAnchor(
						comment,
						paths,
						active,
					);
					if (comment.resolved_at !== null) {
						const state = anchorLabel.appendChild(
							document.createElement("span"),
						);
						state.className = "project-comment-state";
						state.textContent = "Resolved";
					}
				}
				const text = article.appendChild(document.createElement("p"));
				text.className = "project-comment-content";
				text.textContent = comment.content;
				const actions = commentActions(
					comment,
					context.role,
					userId,
					context.ownerId,
				);
				const buttons = article.appendChild(document.createElement("div"));
				buttons.className = "project-comment-actions";
				const addAction = (
					action: string,
					label: string,
					run: () => void,
				): void => {
					const button = buttons.appendChild(document.createElement("button"));
					button.type = "button";
					button.dataset.commentAction = action;
					button.textContent = label;
					button.addEventListener("click", run);
				};
				const path = `${basePath}/${encodeURIComponent(comment.id)}`;
				if (actions.reply)
					addAction("reply", "Reply", () =>
						chooseComposer({ kind: "reply", comment }),
					);
				if (actions.edit)
					addAction("edit", "Edit", () =>
						chooseComposer({ kind: "edit", comment }),
					);
				const children = replies.get(comment.id);
				if (actions.remove) {
					addAction("delete", "Delete", () => {
						const prompt = children?.length
							? "Delete this comment and all its replies?"
							: "Delete this comment?";
						const draftId = mode.kind === "new" ? undefined : mode.comment.id;
						const losingDraft =
							draftId !== undefined &&
							hasDraft() &&
							!removeCommentSubtree(comments, comment.id).some(
								(other) => other.id === draftId,
							);
						const warning = losingDraft
							? " The current draft will be discarded."
							: "";
						if (window.confirm(prompt + warning))
							void mutate({
								path,
								method: "DELETE",
								removeId: comment.id,
								success: "Comment deleted.",
							});
					});
				}
				if (actions.resolve) {
					const resolved = comment.resolved_at === null;
					addAction(
						"resolve",
						resolved ? "Resolve" : "Reopen",
						() =>
							void mutate({
								path: `${path}/resolution`,
								method: "PATCH",
								body: { resolved },
								success: resolved ? "Thread resolved." : "Thread reopened.",
							}),
					);
				}
				if (children?.length) {
					const depth = commentNestingDepth(group.depth);
					const target = item.appendChild(document.createElement("ol"));
					target.dataset.depth = String(depth);
					pending.push({ items: children, target, depth });
				}
			}
		}
		refreshControls();
	};

	const mutate = async (mutation: Mutation): Promise<void> => {
		if (busy) return;
		const trigger = document.activeElement;
		busy = true;
		error.textContent = "";
		status.textContent = "";
		refreshControls();
		try {
			const response = await auth.fetchAuthenticated(mutation.path, {
				method: mutation.method,
				body: mutation.body ? JSON.stringify(mutation.body) : undefined,
				signal,
			});
			if (signal.aborted) return;
			if (mutation.removeId !== undefined) {
				comments = removeCommentSubtree(comments, mutation.removeId);
			} else {
				const { comment } = (await response.json()) as {
					comment: ProjectComment;
				};
				if (signal.aborted) return;
				comments =
					mutation.method === "POST"
						? [...comments, comment]
						: comments.map((item) => (item.id === comment.id ? comment : item));
			}
			const referencedComment =
				mode.kind === "new" ? undefined : mode.comment.id;
			if (
				mutation.resetComposer ||
				(referencedComment !== undefined &&
					!comments.some(({ id }) => id === referencedComment))
			)
				resetComposer();
			render();
			status.textContent = mutation.success;
		} catch (cause) {
			if (!signal.aborted)
				error.textContent = requestMessage("Unable to update comments.", cause);
		} finally {
			if (!signal.aborted) {
				busy = false;
				refreshControls();
				if (error.textContent && mutation.resetComposer) content.focus();
				else if (trigger instanceof HTMLElement && trigger.isConnected)
					trigger.focus({ preventScroll: true });
				else close.focus({ preventScroll: true });
			}
		}
	};

	const fileOption = anchor.querySelector<HTMLOptionElement>(
		'option[value="file"]',
	);
	const lineOption = anchor.querySelector<HTMLOptionElement>(
		'option[value="line"]',
	);
	if (fileOption) {
		fileOption.disabled = !active;
		fileOption.textContent = active
			? `Current file · ${paths.get(active.id) ?? active.id}`
			: "Current file";
	}
	if (lineOption) {
		lineOption.disabled = !getCommentAnchorInput("line", active);
		lineOption.textContent = lineOption.disabled
			? "Current line"
			: `Current line · ${active?.lineNumber}`;
	}
	anchor.value = "project";

	form.addEventListener(
		"submit",
		(event) => {
			event.preventDefault();
			if (busy || !ready || form.classList.contains("hidden")) return;
			const text = content.value;
			if (!text.trim() || text.includes("\0")) {
				error.textContent = "Enter a comment.";
				content.focus();
				return;
			}
			if (mode.kind === "edit") {
				void mutate({
					path: `${basePath}/${encodeURIComponent(mode.comment.id)}`,
					method: "PATCH",
					body: { content: text },
					success: "Comment updated.",
					resetComposer: true,
				});
				return;
			}
			const attachment =
				mode.kind === "reply"
					? { parentId: mode.comment.id }
					: getCommentAnchorInput(anchor.value, active);
			if (!attachment) {
				error.textContent = "Choose an available comment anchor.";
				return;
			}
			void mutate({
				path: basePath,
				method: "POST",
				body: { content: text, ...attachment },
				success: mode.kind === "reply" ? "Reply posted." : "Comment posted.",
				resetComposer: true,
			});
		},
		{ signal },
	);
	cancel.addEventListener("click", () => chooseComposer({ kind: "new" }), {
		signal,
	});
	close.addEventListener(
		"click",
		() => {
			if (!busy && mayDiscardDraft()) dialog.close();
		},
		{ signal },
	);
	dialog.addEventListener(
		"cancel",
		(event) => {
			if (busy || !mayDiscardDraft()) event.preventDefault();
		},
		{ signal },
	);
	dialog.addEventListener(
		"close",
		() => {
			if (dialog.open) return;
			controller.abort();
			commentsRequest = undefined;
		},
		{ signal },
	);

	const load = async (): Promise<void> => {
		try {
			const [response, user] = await Promise.all([
				auth.fetchAuthenticated(basePath, { signal }),
				auth.getCurrentUser(),
			]);
			const result = (await response.json()) as { comments: ProjectComment[] };
			if (signal.aborted) return;
			userId = String(user.id);
			comments = result.comments;
			ready = true;
			render();
			status.textContent = comments.length === 0 ? "No comments yet." : "";
		} catch (cause) {
			if (signal.aborted) return;
			status.textContent = "";
			error.textContent = requestMessage("Unable to load comments.", cause);
		}
	};

	list.replaceChildren();
	status.textContent = "Loading comments…";
	error.textContent = "";
	resetComposer();
	dialog.showModal();
	void load();
};
