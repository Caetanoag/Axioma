import { createHash, randomBytes } from "node:crypto";
import {
	ForbiddenError,
	NotFoundError,
	ValidationError,
} from "../../lib/errors";
import {
	getRoleId,
	withWorkspaceTransaction,
} from "../workspaces/workspaces.repository";
import { ensureWorkspacePermission } from "../workspaces/workspaces.service";
import {
	addInvitedMember,
	createInvitation as createInvitationRepo,
	findInvitationForAcceptance,
	findInvitationPreview,
	type Invitation,
	type InvitationReference,
	listWorkspaceInvitations as listWorkspaceInvitationsRepo,
	lockPendingInvitationWorkspace,
	markInvitationAccepted,
	revokeInvitation as revokeInvitationRepo,
} from "./invitations.repository";
import type { CreateInvitationInput } from "./invitations.schemas";

export { listAccountInvitations } from "./invitations.repository";

const INVITE_PERMISSION = "workspace.member.invite";

const hashToken = (token: string): string =>
	createHash("sha256").update(token).digest("hex");

export const createInvitation = async (
	workspaceId: string,
	userId: number,
	input: CreateInvitationInput,
): Promise<{ invitation: Invitation; inviteUrl: string }> =>
	withWorkspaceTransaction(async (client) => {
		await ensureWorkspacePermission(
			workspaceId,
			userId,
			INVITE_PERMISSION,
			client,
		);

		const roleId =
			input.role === "owner"
				? undefined
				: await getRoleId("workspace", input.role, client);
		if (roleId === undefined) {
			throw new ValidationError([
				{ code: "custom", path: ["role"], message: "Invalid invitation role" },
			]);
		}

		const token = randomBytes(32).toString("base64url");
		const invitation = await createInvitationRepo(
			{
				workspaceId,
				email: input.email,
				roleId,
				invitedBy: userId,
				tokenHash: hashToken(token),
			},
			client,
		);
		return { invitation, inviteUrl: `/invite/${token}` };
	});

export const listWorkspaceInvitations = async (
	workspaceId: string,
	userId: number,
) => {
	await ensureWorkspacePermission(workspaceId, userId, INVITE_PERMISSION);
	return listWorkspaceInvitationsRepo(workspaceId);
};

export const revokeInvitation = async (
	workspaceId: string,
	invitationId: string,
	userId: number,
): Promise<void> => {
	await withWorkspaceTransaction(async (client) => {
		await ensureWorkspacePermission(
			workspaceId,
			userId,
			INVITE_PERMISSION,
			client,
		);
		if (!(await revokeInvitationRepo(workspaceId, invitationId, client))) {
			throw new NotFoundError("Pending invitation not found");
		}
	});
};

export const previewInvitation = async (token: string) => {
	const preview = await findInvitationPreview(hashToken(token));
	if (!preview) throw new NotFoundError("Pending invitation not found");
	return preview;
};

const acceptInvitation = async (
	reference: InvitationReference,
	userId: number,
): Promise<Invitation> =>
	withWorkspaceTransaction(async (client) => {
		// Re-read the invitation after taking the workspace lock used by renewal and revocation.
		if (!(await lockPendingInvitationWorkspace(reference, client))) {
			throw new NotFoundError("Pending invitation not found");
		}
		const candidate = await findInvitationForAcceptance(
			reference,
			userId,
			client,
		);
		if (!candidate || (!candidate.email_matches && reference.field === "id")) {
			throw new NotFoundError("Pending invitation not found");
		}
		if (!candidate.email_matches) {
			throw new ForbiddenError(
				"This invitation belongs to a different email address",
			);
		}

		const { email_matches: _emailMatches, role_id, ...invitation } = candidate;
		const acceptedAt = await markInvitationAccepted(invitation.id, client);
		if (!acceptedAt) throw new NotFoundError("Pending invitation not found");

		await addInvitedMember(
			invitation.workspace_id,
			userId,
			role_id,
			invitation.invited_by,
			client,
		);
		return { ...invitation, accepted_at: acceptedAt };
	});

export const acceptInvitationById = (id: string, userId: number) =>
	acceptInvitation({ field: "id", value: id }, userId);

export const acceptInvitationByToken = (token: string, userId: number) =>
	acceptInvitation({ field: "token", value: hashToken(token) }, userId);
