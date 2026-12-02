import { ConflictError, NotFoundError } from "../../lib/errors";
import type { ProjectPermission } from "../projects/projects.repository";
import { ensureProjectAccess } from "../projects/projects.service";
import {
	createFile as createFileRepo,
	deleteFile as deleteFileRepo,
	findFileById,
	findFileByPath,
	listProjectFiles,
	listProjectFilesWithContent as listProjectFilesWithContentRepo,
	type ProjectFile,
	type ProjectFileMeta,
	setMainFile,
	updateFileContent,
} from "./files.repository";
import type { CreateFileInput, UpdateFileInput } from "./files.schemas";

const ensureFileAccess = async (
	fileId: number,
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
