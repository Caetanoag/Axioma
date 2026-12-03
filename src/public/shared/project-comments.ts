export type ProjectComment = {
	id: string;
	parent_id: string | null;
	content: string;
	file_id: string | null;
	line_number: number | null;
	created_by: string;
	created_at: string;
	resolved_at: string | null;
};

export type ActiveCommentFile = {
	id: string;
	lineNumber?: number;
	lineCount: number;
};

export const MAX_VISIBLE_COMMENT_DEPTH = 3;

export const commentNestingDepth = (parentDepth: number | null): number =>
	parentDepth === null
		? 0
		: Math.min(parentDepth + 1, MAX_VISIBLE_COMMENT_DEPTH);

export const canDiscussProject = (role: string): boolean =>
	role === "owner" || role === "editor" || role === "commenter";

export const commentActions = (
	comment: ProjectComment,
	role: string,
	userId: string,
	ownerId: string,
) => {
	const canDiscuss = canDiscussProject(role);
	const isAuthor = comment.created_by === userId;
	return {
		reply: canDiscuss,
		edit: isAuthor,
		remove: isAuthor || ownerId === userId,
		resolve: canDiscuss && comment.parent_id === null,
	};
};

export const getCommentAnchorInput = (
	anchor: string,
	file: ActiveCommentFile | undefined,
): { fileId?: string; lineNumber?: number } | undefined => {
	if (anchor === "project") return {};
	if (!file) return undefined;
	if (anchor === "file") return { fileId: file.id };
	const { lineNumber } = file;
	if (
		anchor === "line" &&
		lineNumber !== undefined &&
		Number.isInteger(lineNumber) &&
		lineNumber > 0 &&
		lineNumber <= file.lineCount
	) {
		return { fileId: file.id, lineNumber };
	}
	return undefined;
};

export const describeCommentAnchor = (
	comment: Pick<ProjectComment, "file_id" | "line_number">,
	paths: ReadonlyMap<string, string>,
	activeFile: ActiveCommentFile | undefined,
): string => {
	if (comment.file_id === null) return "Project";
	const file = paths.get(comment.file_id) ?? "Unavailable file";
	if (comment.line_number === null) return file;
	const unavailable =
		activeFile?.id === comment.file_id &&
		comment.line_number > activeFile.lineCount;
	return `${file} · Line ${comment.line_number}${unavailable ? " (unavailable)" : ""}`;
};

export const indexProjectComments = (
	comments: readonly ProjectComment[],
): Map<string | null, ProjectComment[]> => {
	const replies = new Map<string | null, ProjectComment[]>();
	for (const comment of comments) {
		const siblings = replies.get(comment.parent_id);
		if (siblings) siblings.push(comment);
		else replies.set(comment.parent_id, [comment]);
	}
	return replies;
};

export const removeCommentSubtree = (
	comments: readonly ProjectComment[],
	commentId: string,
): ProjectComment[] => {
	const replies = indexProjectComments(comments);
	const pending = [commentId];
	const deleted = new Set<string>();
	for (const id of pending) {
		deleted.add(id);
		for (const reply of replies.get(id) ?? []) pending.push(reply.id);
	}
	return comments.filter(({ id }) => !deleted.has(id));
};
