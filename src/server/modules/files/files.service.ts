import { createHash } from "node:crypto";
import type { PoolClient } from "pg";
import { ConflictError, NotFoundError } from "../../lib/errors";
import type { ProjectPermission } from "../projects/projects.repository";
import { ensureProjectAccess } from "../projects/projects.service";
import {
	createFile as createFileRepo,
	createFileVersion,
	deleteFile as deleteFileRepo,
	type FileVersion,
	type FileVersionSummary,
	findFileById,
	findFileByPath,
	findFileVersion,
	findLatestFileVersion,
	listFileVersions,
	listProjectFiles,
	listProjectFilesWithContent as listProjectFilesWithContentRepo,
	type ProjectFile,
	type ProjectFileMeta,
	setMainFile,
	updateFileContent,
	withFileTransaction,
} from "./files.repository";
import type {
	CreateFileInput,
	SnapshotFileInput,
	UpdateFileInput,
} from "./files.schemas";

const ensureFileAccess = async (
	fileId: number | string,
	userId: number,
	permission: ProjectPermission,
): Promise<ProjectFile> => {
	const file = await findFileById(fileId);
	if (!file) throw new NotFoundError("File not found");
	await ensureProjectAccess(file.project_id, userId, permission);
	return file;
};

export const createFile = async (
	projectId: number,
	userId: number,
	input: CreateFileInput,
): Promise<ProjectFile> => {
	await ensureProjectAccess(projectId, userId, "project.file.write");

	const existing = await findFileByPath(projectId, input.filePath);
	if (existing) throw new ConflictError("A file with this path already exists");
	return createFileRepo({
		projectId: projectId,
		filePath: input.filePath,
		fileContent: input.fileContent,
		isMain: input.isMain,
	});
};

export const listFiles = async (
	projectId: number,
	userId: number,
): Promise<ProjectFileMeta[]> => {
	await ensureProjectAccess(projectId, userId, "project.file.read");
	return await listProjectFiles(projectId);
};
export const getFile = async (
	fileId: number,
	userId: number,
): Promise<ProjectFile> => {
	return ensureFileAccess(fileId, userId, "project.file.read");
};

export const updateFile = async (
	fileId: number,
	userId: number,
	input: UpdateFileInput,
): Promise<ProjectFile> => {
	await ensureFileAccess(fileId, userId, "project.file.write");
	const updated = await updateFileContent(fileId, input.fileContent);
	if (!updated) throw new NotFoundError("File not found");
	return updated;
};

export const deleteFile = async (
	fileId: number,
	userId: number,
): Promise<void> => {
	const file = await ensureFileAccess(fileId, userId, "project.file.delete");
	if (file.is_main) {
		const files = await listProjectFiles(file.project_id);
		if (files.length <= 1) {
			throw new ConflictError("Cannot delete the only file of the project");
		}
	}
	await deleteFileRepo(fileId);
};

export const markAsMain = async (
	fileId: number,
	userId: number,
): Promise<ProjectFile> => {
	const file = await ensureFileAccess(fileId, userId, "project.file.write");
	if (file.is_main) return file;

	const updated = await setMainFile(file.project_id, fileId);
	if (!updated) throw new NotFoundError("File not found");
	return updated;
};

export const listProjectFilesWithContent = async (
	projectId: number,
	userId: number,
): Promise<ProjectFile[]> => {
	await ensureProjectAccess(projectId, userId, "project.file.read");
	return listProjectFilesWithContentRepo(projectId);
};

type VersionSave = { file: ProjectFile; version: FileVersion | null };

const requireFile = (file: ProjectFile | undefined): ProjectFile => {
	if (!file) throw new NotFoundError("File not found");
	return file;
};

const requireVersion = (version: FileVersion | undefined): FileVersion => {
	if (!version) throw new NotFoundError("File version not found");
	return version;
};

const saveFileVersion = (
	fileId: string,
	authorId: number,
	content: string,
	message: string | null,
	previousHash: string | undefined,
	client: PoolClient,
): Promise<FileVersion> =>
	createFileVersion(
		{
			fileId,
			authorId,
			content,
			message,
			hash: createHash("sha256")
				.update(previousHash ?? "")
				.update("\0")
				.update(content)
				.digest("hex"),
		},
		client,
	);

export const getFileVersions = async (
	fileId: string,
	userId: number,
): Promise<FileVersionSummary[]> => {
	await ensureFileAccess(fileId, userId, "project.file.read");
	return listFileVersions(fileId);
};

export const getFileVersion = async (
	fileId: string,
	versionId: string,
	userId: number,
): Promise<FileVersion> => {
	await ensureFileAccess(fileId, userId, "project.file.read");
	return requireVersion(await findFileVersion(fileId, versionId));
};

export const snapshotFile = async (
	fileId: string,
	userId: number,
	input: SnapshotFileInput,
): Promise<VersionSave> => {
	await ensureFileAccess(fileId, userId, "project.file.write");
	return withFileTransaction(async (client) => {
		const current = requireFile(await findFileById(fileId, client));
		const latest = await findLatestFileVersion(fileId, client);
		const file =
			current.file_content === input.fileContent
				? current
				: requireFile(
						await updateFileContent(fileId, input.fileContent, client),
					);
		if (
			latest &&
			(!latest.cooldown_elapsed || latest.content === input.fileContent)
		) {
			return { file, version: null };
		}
		const version = await saveFileVersion(
			fileId,
			userId,
			input.fileContent,
			input.message ?? null,
			latest?.version_hash,
			client,
		);
		return { file, version };
	});
};

export const restoreFileVersion = async (
	fileId: string,
	versionId: string,
	userId: number,
): Promise<VersionSave> => {
	await ensureFileAccess(fileId, userId, "project.file.write");
	return withFileTransaction(async (client) => {
		const current = requireFile(await findFileById(fileId, client));
		const target = requireVersion(
			await findFileVersion(fileId, versionId, client),
		);
		if (current.file_content === target.content)
			return { file: current, version: null };
		const latest = await findLatestFileVersion(fileId, client);
		const file = requireFile(
			await updateFileContent(fileId, target.content, client),
		);
		const version = await saveFileVersion(
			fileId,
			userId,
			target.content,
			`Restored version ${versionId}`,
			latest?.version_hash,
			client,
		);
		return { file, version };
	});
};
