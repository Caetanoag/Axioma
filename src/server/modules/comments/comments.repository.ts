import type { PoolClient } from "pg";
import pool from "../../db/pool";

export type ProjectComment = {
	id: string;
	project_id: string;
	file_id: string | null;
	line_number: number | null;
	parent_id: string | null;
	content: string;
	created_by: string;
	resolved_by: string | null;
	created_at: Date;
	updated_at: Date;
	resolved_at: Date | null;
};

const COMMENT_COLUMNS = `
	id, project_id, file_id, line_number, parent_id, content, created_by,
	resolved_by, created_at, updated_at, resolved_at
`;

export const listComments = async (
	projectId: string,
): Promise<ProjectComment[]> => {
	const result = await pool.query<ProjectComment>(
		`select ${COMMENT_COLUMNS} from comments
		 where project_id = $1 order by created_at, id`,
		[projectId],
	);
	return result.rows;
};

export const findComment = async (
	projectId: string,
	commentId: string,
	client: PoolClient,
): Promise<ProjectComment | undefined> => {
	const result = await client.query<ProjectComment>(
		`select ${COMMENT_COLUMNS} from comments
		 where project_id = $1 and id = $2`,
		[projectId, commentId],
	);
	return result.rows[0];
};

export const lockCommentFile = async (
	projectId: string,
	fileId: string,
	client: PoolClient,
): Promise<boolean> => {
	const result = await client.query(
		"select id from project_files where project_id = $1 and id = $2 for key share",
		[projectId, fileId],
	);
	return result.rowCount === 1;
};

export const insertComment = async (
	input: {
		projectId: string;
		authorId: number;
		content: string;
		fileId: string | null;
		lineNumber: number | null;
		parentId: string | null;
	},
	client: PoolClient,
): Promise<ProjectComment> => {
	const result = await client.query<ProjectComment>(
		`insert into comments (project_id, created_by, content, file_id, line_number, parent_id, created_at, updated_at)
		 values ($1, $2, $3, $4, $5, $6, statement_timestamp(), statement_timestamp()) returning ${COMMENT_COLUMNS}`,
		[
			input.projectId,
			input.authorId,
			input.content,
			input.fileId,
			input.lineNumber,
			input.parentId,
		],
	);
	return result.rows[0];
};

export const updateComment = async (
	projectId: string,
	commentId: string,
	content: string,
	client: PoolClient,
): Promise<ProjectComment | undefined> => {
	const result = await client.query<ProjectComment>(
		`update comments set content = $3, updated_at = statement_timestamp()
		 where project_id = $1 and id = $2 returning ${COMMENT_COLUMNS}`,
		[projectId, commentId, content],
	);
	return result.rows[0];
};

export const deleteComment = async (
	projectId: string,
	commentId: string,
	client: PoolClient,
): Promise<boolean> => {
	const result = await client.query(
		"delete from comments where project_id = $1 and id = $2",
		[projectId, commentId],
	);
	return result.rowCount === 1;
};

export const setCommentResolution = async (
	projectId: string,
	commentId: string,
	resolverId: number | null,
	client: PoolClient,
): Promise<ProjectComment | undefined> => {
	const result = await client.query<ProjectComment>(
		`update comments
		 set resolved_by = $3,
		     resolved_at = case when $3::bigint is null then null else statement_timestamp() end,
		     updated_at = statement_timestamp()
		 where project_id = $1 and id = $2 returning ${COMMENT_COLUMNS}`,
		[projectId, commentId, resolverId],
	);
	return result.rows[0];
};
