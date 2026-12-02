import type { PoolClient } from "pg";
import {
	ConflictError,
	ForbiddenError,
	NotFoundError,
	ValidationError,
} from "../../lib/errors";
import { getTagTitles } from "../tags/tags.schemas";
import {
	getRoleId,
	hasWorkspacePermission,
} from "../workspaces/workspaces.repository";
import {
	addProjectMember,
	deleteProject as archiveProjectRepo,
	createProject as createProjectRepo,
	findProjectAccess,
	forkProject as forkProjectRepo,
	getProjectTags,
	getTagsByProjectIds,
	listProjectMembers as listProjectMembersRepo,
	listProjectsForUser,
	lockActiveProjectMemberAccount,
	type Project,
	type ProjectMember,
	type ProjectPermission,
	type ProjectWithTags,
	purgeArchivedProject,
	removeProjectMember as removeProjectMemberRepo,
	replaceProjectTags,
	restoreProject as restoreProjectRepo,
	type Tag,
	updateProject as updatedProjectRepo,
	updateProjectMember as updateProjectMemberRepo,
	withProjectTransaction,
} from "./projects.repository";
import type {
	CreateProjectInput,
	GrantProjectMemberInput,
	PutProjectTagsInput,
	UpdateProjectInput,
	UpdateProjectMemberInput,
} from "./projects.schemas";

export const ensureProjectAccess = async (
	projectId: number | string,
	userId: number,
	permission: ProjectPermission = "project.view",
	archived = false,
	client?: PoolClient,
): Promise<{ project: Project; effectiveRole: string }> => {
	const access = await findProjectAccess(
		projectId,
		userId,
		permission,
		archived,
		client,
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
	const tags = await replaceProjectTags(projectId, userId, getTagTitles(input));
	if (tags === null) throw new NotFoundError("Project not found");
	return tags;
};

const ensureProjectMemberManager = async (
	projectId: string,
	userId: number,
	client?: PoolClient,
): Promise<void> => {
	const { project } = await ensureProjectAccess(
		projectId,
		userId,
		"project.member.manage",
		false,
		client,
	);
	if (String(project.owner_id) !== String(userId)) {
		throw new ForbiddenError("Only the project owner can manage members");
	}
};

const ensureProjectMemberTarget = (ownerId: number, targetId: string): void => {
	if (String(ownerId) === targetId) {
		throw new ConflictError("The project owner membership is protected");
	}
};

const validateExpiration = (expiration: Date | null | undefined): void => {
	if (expiration && expiration.getTime() <= Date.now()) {
		throw new ValidationError([
			{
				code: "custom",
				path: ["expiresAt"],
				message: "Expiration must be in the future",
			},
		]);
	}
};

const getProjectMemberRoleId = async (
	role: string,
	client: PoolClient,
): Promise<number> => {
	const roleId = await getRoleId("project", role, client);
	if (roleId === undefined)
		throw new Error("Project membership role is missing");
	return roleId;
};

export const listProjectMembers = async (
	projectId: string,
	actorId: number,
): Promise<ProjectMember[]> => {
	await ensureProjectMemberManager(projectId, actorId);
	return listProjectMembersRepo(projectId);
};

export const grantProjectMember = async (
	projectId: string,
	actorId: number,
	input: GrantProjectMemberInput,
): Promise<ProjectMember> =>
	withProjectTransaction(async (client) => {
		await ensureProjectMemberManager(projectId, actorId, client);
		ensureProjectMemberTarget(actorId, input.userId);
		validateExpiration(input.expiresAt);
		if (!(await lockActiveProjectMemberAccount(input.userId, client))) {
			throw new NotFoundError("User not found");
		}
		const roleId = await getProjectMemberRoleId(input.role, client);
		const member = await addProjectMember(
			projectId,
			{
				userId: input.userId,
				roleId,
				grantedBy: actorId,
				expiresAt: input.expiresAt ?? null,
			},
			client,
		);
		if (!member)
			throw new ConflictError("The user already has a project membership");
		return member;
	});

export const updateProjectMember = async (
	projectId: string,
	actorId: number,
	memberId: string,
	input: UpdateProjectMemberInput,
): Promise<ProjectMember> =>
	withProjectTransaction(async (client) => {
		await ensureProjectMemberManager(projectId, actorId, client);
		ensureProjectMemberTarget(actorId, memberId);
		validateExpiration(input.expiresAt);
		if (!(await lockActiveProjectMemberAccount(memberId, client))) {
			throw new NotFoundError("Project member not found");
		}
		const roleId = input.role
			? await getProjectMemberRoleId(input.role, client)
			: undefined;
		const member = await updateProjectMemberRepo(
			projectId,
			memberId,
			{ roleId, expiresAt: input.expiresAt },
			client,
		);
		if (!member) throw new NotFoundError("Project member not found");
		return member;
	});

export const removeProjectMember = async (
	projectId: string,
	actorId: number,
	memberId: string,
): Promise<void> => {
	await withProjectTransaction(async (client) => {
		await ensureProjectMemberManager(projectId, actorId, client);
		ensureProjectMemberTarget(actorId, memberId);
		if (!(await removeProjectMemberRepo(projectId, memberId, client))) {
			throw new NotFoundError("Project member not found");
		}
	});
};

export const forkProject = async (
	projectId: string,
	workspaceId: string,
	userId: number,
): Promise<ProjectWithTags> =>
	withProjectTransaction(async (client) => {
		await ensureProjectAccess(projectId, userId, "project.fork", false, client);
		if (
			!(await hasWorkspacePermission(
				workspaceId,
				userId,
				"workspace.project.create",
				client,
			))
		) {
			throw new ForbiddenError(
				"You do not have permission to create projects in this workspace",
			);
		}
		const ownerRoleId = await getRoleId("project", "owner", client);
		if (ownerRoleId === undefined)
			throw new Error("Project owner role is missing");

		const project = await forkProjectRepo(
			projectId,
			workspaceId,
			userId,
			ownerRoleId,
			client,
		);
		if (!project) throw new NotFoundError("Project not found");
		return { ...project, tags: await getProjectTags(project.id, client) };
	});

export const permanentlyDeleteProject = async (
	projectId: string,
	userId: number,
): Promise<void> => {
	await withProjectTransaction(async (client) => {
		const archived = await findProjectAccess(
			projectId,
			userId,
			"project.delete",
			true,
			client,
		);
		const access =
			archived ??
			(await findProjectAccess(
				projectId,
				userId,
				"project.delete",
				false,
				client,
			));
		if (!access) throw new NotFoundError("Project not found");
		if (!access.allowed || String(access.project.owner_id) !== String(userId)) {
			throw new ForbiddenError(
				"Only an authorized project owner can permanently delete this project",
			);
		}
		if (!archived)
			throw new ConflictError(
				"Archive the project before permanently deleting it",
			);
		if (!(await purgeArchivedProject(projectId, client)))
			throw new NotFoundError("Archived project not found");
	});
};
