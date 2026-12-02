import type { PoolClient } from "pg";
import pool from "../../db/pool";
export type ProjectFile = {
	id: number;
	project_id: number;
	file_path: string;
	file_content: string;
	is_main: boolean;
	created_at: Date;
	updated_at: Date;
};
export type ProjectFileMeta = Omit<ProjectFile, "file_content">;

const FILE_COLUMNS = `
  id, project_id, file_path, file_content, is_main,
  created_at, updated_at
`;

const FILE_META_COLUMNS = `
  id, project_id, file_path, is_main,
  created_at, updated_at
`;

export const createFile = async (input: {
	projectId: number;
	filePath: string;
	fileContent: string;
	isMain: boolean;
}): Promise<ProjectFile> => {
	const result = await pool.query<ProjectFile>(
		`
		insert into project_files (project_id, file_path, file_content, is_main)
		values ($1, $2, $3, $4)
		returning ${FILE_COLUMNS}	
	`,
		[input.projectId, input.filePath, input.fileContent, input.isMain],
	);
	return result.rows[0];
};

export const listProjectFiles = async (
	projectId: number,
): Promise<ProjectFileMeta[]> => {
	const result = await pool.query<ProjectFileMeta>(
		`
			select ${FILE_META_COLUMNS} from project_files
			where project_id = $1
			order by file_path
		`,
		[projectId],
	);
	return result.rows;
};

export const findFileById = async (
	id: number | string,
	client?: PoolClient,
): Promise<ProjectFile | undefined> => {
	const result = await (client ?? pool).query<ProjectFile>(
		`
			select ${FILE_COLUMNS} from project_files
			where id = $1 ${client ? "for update" : ""}
		`,
		[id],
	);
	return result.rows[0];
};

export const findFileByPath = async (
	projectId: number,
	filePath: string,
): Promise<ProjectFile | undefined> => {
	const result = await pool.query<ProjectFile>(
		`
		select ${FILE_COLUMNS} from project_files
		where project_id = $1
		and file_path = $2	
	`,
		[projectId, filePath],
	);
	return result.rows[0];
};

export const listProjectFilesWithContent = async (
	projectId: number,
): Promise<ProjectFile[]> => {
	const result = await pool.query<ProjectFile>(
		`
			select ${FILE_COLUMNS} from project_files
			where project_id = $1
			order by file_path
		`,
		[projectId],
	);
	return result.rows;
};

export const updateFileContent = async (
	id: number | string,
	fileContent: string,
	client?: PoolClient,
): Promise<ProjectFile | undefined> => {
	const result = await (client ?? pool).query<ProjectFile>(
		`
		update project_files
		set file_content = $1, updated_at = statement_timestamp()
		where id = $2
		returning ${FILE_COLUMNS}	
	`,
		[fileContent, id],
	);
	return result.rows[0];
};

export const withFileTransaction = async <T>(
	operation: (client: PoolClient) => Promise<T>,
): Promise<T> => {
	const client = await pool.connect();
	try {
		await client.query("begin");
		const result = await operation(client);
		await client.query("commit");
		return result;
	} catch (error) {
		await client.query("rollback");
		throw error;
	} finally {
		client.release();
	}
};

export const setMainFile = async (
	projectId: number,
	fileId: number,
): Promise<ProjectFile | undefined> =>
	withFileTransaction(async (client) => {
		await client.query(
			`
			update project_files
			set is_main = false, updated_at = now()
			where project_id = $1
			and is_main = true
		`,
			[projectId],
		);

		const result = await client.query<ProjectFile>(
			`
			update project_files
			set is_main = true, updated_at = now()
			where id = $1
			and project_id = $2
			returning ${FILE_COLUMNS}	
		`,
			[fileId, projectId],
		);
		return result.rows[0];
	});

export const deleteFile = async (id: number): Promise<void> => {
	await pool.query("delete from project_files where id = $1", [id]);
};

export type FileVersionSummary = {
	id: string;
	file_id: string;
	version_hash: string;
	message: string | null;
	author_id: string;
	created_at: Date;
};

export type FileVersion = FileVersionSummary & { content: string };

const VERSION_SUMMARY_COLUMNS =
	"id, file_id, version_hash, message, author_id, created_at";

export const listFileVersions = async (
	fileId: string,
): Promise<FileVersionSummary[]> => {
	const result = await pool.query<FileVersionSummary>(
		`select ${VERSION_SUMMARY_COLUMNS} from file_versions where file_id = $1 order by id desc`,
		[fileId],
	);
	return result.rows;
};

export const findFileVersion = async (
	fileId: string,
	versionId: string,
	client?: PoolClient,
): Promise<FileVersion | undefined> => {
	const result = await (client ?? pool).query<FileVersion>(
		`select ${VERSION_SUMMARY_COLUMNS}, content from file_versions where file_id = $1 and id = $2`,
		[fileId, versionId],
	);
	return result.rows[0];
};

export const findLatestFileVersion = async (
	fileId: string,
	client: PoolClient,
): Promise<(FileVersion & { cooldown_elapsed: boolean }) | undefined> => {
	const result = await client.query<
		FileVersion & { cooldown_elapsed: boolean }
	>(
		`select ${VERSION_SUMMARY_COLUMNS}, content,
		        created_at <= statement_timestamp() - interval '10 minutes' as cooldown_elapsed
		 from file_versions where file_id = $1 order by id desc limit 1`,
		[fileId],
	);
	return result.rows[0];
};

export const createFileVersion = async (
	input: {
		fileId: string;
		hash: string;
		content: string;
		authorId: number;
		message: string | null;
	},
	client: PoolClient,
): Promise<FileVersion> => {
	const result = await client.query<FileVersion>(
		`insert into file_versions (file_id, version_hash, message, content, author_id, created_at)
		 values ($1, $2, $3, $4, $5, statement_timestamp())
		 returning ${VERSION_SUMMARY_COLUMNS}, content`,
		[input.fileId, input.hash, input.message, input.content, input.authorId],
	);
	return result.rows[0];
};
