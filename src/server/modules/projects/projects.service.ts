import {
	ForbiddenError,
	NotFoundError,
	ValidationError,
} from "../../lib/errors";
import {
	deleteProject as archiveProjectRepo,
	createProject as createProjectRepo,
	findProjectAccess,
	getProjectTags,
	getTagsByProjectIds,
	listProjectsForUser,
	type Project,
	type ProjectPermission,
	type ProjectWithTags,
	replaceProjectTags,
	restoreProject as restoreProjectRepo,
	type Tag,
	updateProject as updatedProjectRepo,
} from "./projects.repository";
import type {
	CreateProjectInput,
	PutProjectTagsInput,
	UpdateProjectInput,
} from "./projects.schemas";

export const ensureProjectAccess = async (
	projectId: number,
	userId: number,
	permission: ProjectPermission = "project.view",
	archived = false,
): Promise<{ project: Project; effectiveRole: string }> => {
	const access = await findProjectAccess(
		projectId,
		userId,
		permission,
		archived,
	);
	if (!access) {
		throw new NotFoundError(
			archived ? "Archived project not found" : "Project not found",
		);
	}
	if (!access.allowed || !access.effectiveRole) {
		throw new ForbiddenError(
			"You do not have permission for this project action",
		);
	}
	return { project: access.project, effectiveRole: access.effectiveRole };
};

const attachTags = async (project: Project): Promise<ProjectWithTags> => {
	const tags = await getProjectTags(project.id);
	return { ...project, tags };
};

export const createProject = async (
	input: CreateProjectInput,
	userId: number,
): Promise<ProjectWithTags> => {
	const project = await createProjectRepo({
		workspaceId: input.workspaceId,
		ownerId: userId,
		title: input.title,
		description: input.description ?? null,
		visibility: input.visibility,
	});
	return { ...project, tags: [] };
};

export const listProjects = async (
	userId: number,
	workspaceId: number | undefined,
	archived = false,
): Promise<ProjectWithTags[]> => {
	const projects = await listProjectsForUser(userId, workspaceId, archived);
	const tagsByProject = await getTagsByProjectIds(projects.map((p) => p.id));
	return projects.map((project) => ({
		...project,
		tags: tagsByProject.get(String(project.id)) ?? [],
	}));
};

export const getProjectInformation = async (
	userId: number,
	projectId: number,
): Promise<ProjectWithTags & { effectiveRole: string }> => {
	const { project, effectiveRole } = await ensureProjectAccess(
		projectId,
		userId,
	);
	const tags = await getProjectTags(project.id);
	return { ...project, effectiveRole, tags };
};

export const updateProject = async (
	userId: number,
	projectId: number,
	input: UpdateProjectInput,
): Promise<ProjectWithTags> => {
	await ensureProjectAccess(projectId, userId, "project.update");

	const updated = await updatedProjectRepo(projectId, {
		title: input.title,
		description: input.description,
		visibility: input.visibility,
	});
	if (!updated) throw new NotFoundError("Project not found");
	return attachTags(updated);
};

export const deleteProject = async (
	projectId: number,
	userId: number,
): Promise<void> => {
	await ensureProjectAccess(projectId, userId, "project.archive");
	await archiveProjectRepo(projectId);
};

export const restoreProject = async (
	projectId: number,
	userId: number,
): Promise<ProjectWithTags> => {
	await ensureProjectAccess(projectId, userId, "project.archive", true);

	const restored = await restoreProjectRepo(projectId);
	if (!restored) throw new NotFoundError("Archived project not found");
	return attachTags(restored);
};

export const getProjectTagsForUser = async (
	projectId: number,
	userId: number,
): Promise<Tag[]> => {
	await ensureProjectAccess(projectId, userId);
	return getProjectTags(projectId);
};

export const replaceProjectTagsForUser = async (
	projectId: number,
	userId: number,
	input: PutProjectTagsInput,
): Promise<Tag[]> => {
	const titles = input.tags.map((t) => t.title.trim());
	const seen = new Set<string>();
	for (const title of titles) {
		const key = title.toLowerCase();
		if (seen.has(key)) {
			throw new ValidationError([
				{
					code: "custom",
					message: "Duplicate tag titles are not allowed",
					path: ["tags"],
				},
			]);
		}
		seen.add(key);
	}

	const tags = await replaceProjectTags(projectId, userId, titles);
	if (tags === null) throw new NotFoundError("Project not found");
	return tags;
};
