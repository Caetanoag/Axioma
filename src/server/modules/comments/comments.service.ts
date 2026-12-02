import type { PoolClient } from "pg";
import {
	ConflictError,
	ForbiddenError,
	NotFoundError,
	ValidationError,
} from "../../lib/errors";
import { withProjectTransaction } from "../projects/projects.repository";
import { ensureProjectAccess } from "../projects/projects.service";
import {
	deleteComment as deleteCommentRepo,
	findComment,
	insertComment,
	listComments as listCommentsRepo,
	lockCommentFile,
	type ProjectComment,
	setCommentResolution,
	updateComment as updateCommentRepo,
} from "./comments.repository";
import type { CreateCommentInput } from "./comments.schemas";

const requireComment = (
	comment: ProjectComment | undefined,
): ProjectComment => {
	if (!comment) throw new NotFoundError("Project comment not found");
	return comment;
};

const findExistingComment = async (
	projectId: string,
	commentId: string,
	client: PoolClient,
): Promise<ProjectComment> =>
	requireComment(await findComment(projectId, commentId, client));

const invalidAnchor = (field: "fileId" | "lineNumber", message: string) =>
	new ValidationError([{ code: "custom", path: [field], message }]);

export const listComments = async (
	projectId: string,
	userId: number,
): Promise<ProjectComment[]> => {
	await ensureProjectAccess(projectId, userId);
	return listCommentsRepo(projectId);
};

export const createComment = async (
	projectId: string,
	userId: number,
	input: CreateCommentInput,
): Promise<ProjectComment> =>
	withProjectTransaction(async (client) => {
		await ensureProjectAccess(
			projectId,
			userId,
			"project.comment",
			false,
			client,
		);

		const { content, parentId } = input;
		let { fileId, lineNumber } = input;

		if (parentId) {
			const parent = await findExistingComment(projectId, parentId, client);
			if (fileId !== undefined && fileId !== parent.file_id) {
				throw invalidAnchor("fileId", "Reply file must match its parent");
			}
			if (lineNumber !== undefined && lineNumber !== parent.line_number) {
				throw invalidAnchor("lineNumber", "Reply line must match its parent");
			}
			fileId = parent.file_id;
			lineNumber = parent.line_number;
		}

		if (!fileId && lineNumber != null) {
			throw invalidAnchor("lineNumber", "A line anchor requires a file");
		}
		if (fileId && !(await lockCommentFile(projectId, fileId, client))) {
			throw invalidAnchor("fileId", "Comment file must belong to this project");
		}

		return insertComment(
			{
				projectId,
				authorId: userId,
				content,
				fileId: fileId ?? null,
				lineNumber: lineNumber ?? null,
				parentId: parentId ?? null,
			},
			client,
		);
	});

export const updateComment = async (
	projectId: string,
	commentId: string,
	userId: number,
	content: string,
): Promise<ProjectComment> =>
	withProjectTransaction(async (client) => {
		await ensureProjectAccess(projectId, userId, "project.view", false, client);
		const comment = await findExistingComment(projectId, commentId, client);
		if (comment.created_by !== String(userId)) {
			throw new ForbiddenError("Only the author can edit this comment");
		}
		return requireComment(
			await updateCommentRepo(projectId, commentId, content, client),
		);
	});

export const deleteComment = async (
	projectId: string,
	commentId: string,
	userId: number,
): Promise<void> => {
	await withProjectTransaction(async (client) => {
		const { project } = await ensureProjectAccess(
			projectId,
			userId,
			"project.view",
			false,
			client,
		);
		const comment = await findExistingComment(projectId, commentId, client);
		if (
			comment.created_by !== String(userId) &&
			String(project.owner_id) !== String(userId)
		) {
			throw new ForbiddenError(
				"Only the author or project owner can delete this comment",
			);
		}
		if (!(await deleteCommentRepo(projectId, commentId, client))) {
			throw new NotFoundError("Project comment not found");
		}
	});
};

export const resolveComment = async (
	projectId: string,
	commentId: string,
	userId: number,
	resolved: boolean,
): Promise<ProjectComment> =>
	withProjectTransaction(async (client) => {
		await ensureProjectAccess(
			projectId,
			userId,
			"project.comment.resolve",
			false,
			client,
		);
		const comment = await findExistingComment(projectId, commentId, client);
		if (comment.parent_id !== null) {
			throw new ConflictError("Only a thread root can be resolved or reopened");
		}
		if (resolved === (comment.resolved_at !== null)) return comment;
		return requireComment(
			await setCommentResolution(
				projectId,
				commentId,
				resolved ? userId : null,
				client,
			),
		);
	});
