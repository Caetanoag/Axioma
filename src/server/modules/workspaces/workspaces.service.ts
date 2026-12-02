import type { PoolClient } from "pg";
import {
	ConflictError,
	ForbiddenError,
	NotFoundError,
	ValidationError,
} from "../../lib/errors";
import {
	getLinkedTags,
	replaceLinkedTags,
	type Tag,
} from "../tags/tags.repository";
import { getTagTitles, type PutTagsInput } from "../tags/tags.schemas";
import {
	createWorkspace as createWorkspaceRepo,
	deleteWorkspace as deleteWorkspaceRepo,
	findActiveWorkspaceMember,
	findMemberRole,
	findWorkspaceById,
	findWorkspaceByUrlIdentifier,
	getRoleId,
	hasWorkspacePermission,
	listWorkspaceMembers as listWorkspaceMembersRepo,
	listWorkspacesForUser,
	removeWorkspaceMember as removeWorkspaceMemberRepo,
	setWorkspaceMemberRole,
	updateWorkspace as updatedWorkspaceRepo,
	type Workspace,
	type WorkspaceMember,
	type WorkspacePermission,
	type WorkspaceWithRole,
	withWorkspaceTransaction,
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
	workspaceId: number | string,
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
	workspaceId: number | string,
	userId: number,
	permission: WorkspacePermission,
	client?: PoolClient,
): Promise<void> => {
	const workspace = await findWorkspaceById(workspaceId, client);
	if (!workspace) {
		throw new NotFoundError(`Workspace with id ${workspaceId} not found`);
	}

	if (
		!(await hasWorkspacePermission(workspaceId, userId, permission, client))
	) {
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
	return withWorkspaceTransaction(async (client) => {
		await ensureWorkspacePermission(
			workspaceId,
			userId,
			"workspace.update",
			client,
		);

		const updated = await updatedWorkspaceRepo(
			workspaceId,
			{ name: input.name, description: input.description },
			client,
		);
		if (!updated) {
			throw new NotFoundError(`Workspace with id ${workspaceId} not found`);
		}
		return updated;
	});
};

export const deleteWorkspace = async (
	workspaceId: number,
	userId: number,
): Promise<void> => {
	await withWorkspaceTransaction(async (client) => {
		await ensureWorkspacePermission(
			workspaceId,
			userId,
			"workspace.delete",
			client,
		);
		await deleteWorkspaceRepo(workspaceId, client);
	});
};

export const listWorkspaceMembers = async (
	workspaceId: string,
	userId: number,
): Promise<WorkspaceMember[]> => {
	await ensureMembership(workspaceId, userId);
	return listWorkspaceMembersRepo(workspaceId);
};

export const updateWorkspaceMember = async (
	workspaceId: string,
	actorId: number,
	memberId: string,
	role: string,
): Promise<WorkspaceMember> => {
	return withWorkspaceTransaction(async (client) => {
		await ensureWorkspacePermission(
			workspaceId,
			actorId,
			"workspace.member.update_role",
			client,
		);
		const member = await findActiveWorkspaceMember(
			workspaceId,
			memberId,
			client,
		);
		if (!member) throw new NotFoundError("Workspace member not found");
		if (member.role === "owner") {
			throw new ConflictError(
				"Transfer ownership to change the workspace owner's role",
			);
		}

		const roleId = await getRoleId("workspace", role, client);
		if (roleId === undefined) {
			throw new ValidationError([
				{ code: "custom", path: ["role"], message: "Unknown workspace role" },
			]);
		}
		if (role === "owner") {
			const actorRole = await findMemberRole(workspaceId, actorId, client);
			if (actorRole !== "owner") {
				throw new ForbiddenError(
					"Only the workspace owner can transfer ownership",
				);
			}
			const adminId = await getRoleId("workspace", "admin", client);
			if (adminId === undefined)
				throw new Error("Workspace admin role not found");
			await setWorkspaceMemberRole(workspaceId, actorId, adminId, client);
		}

		await setWorkspaceMemberRole(workspaceId, memberId, roleId, client);
		return { ...member, role };
	});
};

export const removeWorkspaceMember = async (
	workspaceId: string,
	actorId: number,
	memberId: string,
): Promise<void> => {
	await withWorkspaceTransaction(async (client) => {
		await ensureWorkspacePermission(
			workspaceId,
			actorId,
			"workspace.member.remove",
			client,
		);
		const memberRole = await findMemberRole(workspaceId, memberId, client);
		if (!memberRole) throw new NotFoundError("Workspace member not found");
		if (memberRole === "owner") {
			throw new ConflictError(
				"Transfer ownership before removing the workspace owner",
			);
		}
		await removeWorkspaceMemberRepo(workspaceId, memberId, client);
	});
};

export const getWorkspaceTags = async (
	workspaceId: string,
	userId: number,
): Promise<Tag[]> => {
	await ensureMembership(workspaceId, userId);
	return getLinkedTags("workspace", workspaceId);
};

export const replaceWorkspaceTags = async (
	workspaceId: string,
	userId: number,
	input: PutTagsInput,
): Promise<Tag[]> => {
	const titles = getTagTitles(input);
	return withWorkspaceTransaction(async (client) => {
		await ensureWorkspacePermission(
			workspaceId,
			userId,
			"workspace.update",
			client,
		);
		return replaceLinkedTags("workspace", workspaceId, titles, client);
	});
};
