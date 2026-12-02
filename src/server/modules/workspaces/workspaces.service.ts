import { ForbiddenError, NotFoundError } from "../../lib/errors";
import {
	createWorkspace as createWorkspaceRepo,
	deleteWorkspace as deleteWorkspaceRepo,
	findMemberRole,
	findWorkspaceById,
	findWorkspaceByUrlIdentifier,
	hasWorkspacePermission,
	listWorkspacesForUser,
	updateWorkspace as updatedWorkspaceRepo,
	type Workspace,
	type WorkspacePermission,
	type WorkspaceWithRole,
} from "./workspaces.repository";
import type {
	CreateWorkspaceInput,
	UpdateWorkspaceInput,
} from "./workspaces.schemas";

const slugify = (name: string): string => {
	const slug = name
		.toLowerCase()
		.normalize("NFD")
		.replace(/[\u0300-\u036f]/g, "") // remove diacríticos
		.replace(/[^a-z0-9]+/g, "-") // troca não-alfanuméricos por hífen
		.replace(/^-+|-+$/g, "") // remove hífens nas pontas
		.slice(0, 50);

	return slug || "workspace";
};

const generateUniqueUrlIdentifier = async (name: string): Promise<string> => {
	const baseSlug = slugify(name);

	let candidate = baseSlug;
	let number = 1;

	while (await findWorkspaceByUrlIdentifier(candidate)) {
		candidate = `${baseSlug}-${number++}`;
		if (number > 100) {
			return `base-slug-${Date.now()}`;
		}
	}
	return candidate;
};
const ensureMembership = async (
	workspaceId: number,
	userId: number,
): Promise<{ workspace: Workspace; role: string }> => {
	const workspace = await findWorkspaceById(workspaceId);
	if (!workspace) {
		throw new NotFoundError(`Workspace with id ${workspaceId} not found`);
	}

	const role = await findMemberRole(workspaceId, userId);
	if (!role) {
		throw new ForbiddenError(
			`User with id ${userId} is not a member of workspace with id ${workspaceId}`,
		);
	}
	return { workspace, role };
};

export const ensureWorkspacePermission = async (
	workspaceId: number,
	userId: number,
	permission: WorkspacePermission,
): Promise<void> => {
	const workspace = await findWorkspaceById(workspaceId);
	if (!workspace) {
		throw new NotFoundError(`Workspace with id ${workspaceId} not found`);
	}

	if (!(await hasWorkspacePermission(workspaceId, userId, permission))) {
		throw new ForbiddenError(
			"You do not have permission for this workspace action",
		);
	}
};

export const createWorkspace = async (
	input: CreateWorkspaceInput,
	userId: number,
): Promise<Workspace> => {
	const url = await generateUniqueUrlIdentifier(input.name);

	return createWorkspaceRepo({
		name: input.name,
		urlIdentifier: url,
		description: input.description,
		ownerId: userId,
	});
};

export const listWorkspaces = async (
	userId: number,
): Promise<WorkspaceWithRole[]> => {
	return listWorkspacesForUser(userId);
};

export const getWorkspace = async (
	workspaceId: number,
	userId: number,
): Promise<WorkspaceWithRole> => {
	const { workspace, role } = await ensureMembership(workspaceId, userId);
	return { ...workspace, role };
};

export const updateWorkspace = async (
	workspaceId: number,
	userId: number,
	input: UpdateWorkspaceInput,
): Promise<Workspace> => {
	await ensureWorkspacePermission(workspaceId, userId, "workspace.update");

	const updated = await updatedWorkspaceRepo(workspaceId, {
		name: input.name,
		description: input.description,
	});

	if (!updated) {
		throw new NotFoundError(`Workspace with id ${workspaceId} not found`);
	}
	return updated;
};
export const deleteWorkspace = async (
	workspaceId: number,
	userId: number,
): Promise<void> => {
	await ensureWorkspacePermission(workspaceId, userId, "workspace.delete");
	await deleteWorkspaceRepo(workspaceId);
};
