import type { PoolClient } from "pg";
import pool from "../../db/pool";

export type Invitation = {
	id: string;
	workspace_id: string;
	workspace_name: string;
	email: string;
	role: string;
	invited_by: string;
	expires_at: Date;
	accepted_at: Date | null;
	created_at: Date;
};

export type InvitationPreview = Pick<
	Invitation,
	"workspace_name" | "role" | "expires_at"
>;

export type InvitationReference = {
	field: "id" | "token";
	value: string;
};

const INVITATION_COLUMNS = `
	i.id, i.workspace_id, w.name as workspace_name, i.email, r.name as role,
	i.invited_by, i.expires_at, i.accepted_at, i.created_at
`;

const ACTIVE_WORKSPACE_AND_ROLE = `
	join workspaces w on w.id = i.workspace_id and w.deleted_at is null
	join roles r on r.id = i.role_id and r.scope = 'workspace' and r.name <> 'owner'
`;

const PENDING = "i.accepted_at is null and i.expires_at > clock_timestamp()";

export const createInvitation = async (
	input: {
		workspaceId: string;
		email: string;
		roleId: number;
		invitedBy: number;
		tokenHash: string;
	},
	client: PoolClient,
): Promise<Invitation> => {
	await client.query(
		`delete from workspace_invitations i
		 where i.workspace_id = $1 and i.email = $2 and ${PENDING}`,
		[input.workspaceId, input.email],
	);

	const result = await client.query<Invitation>(
		`with created as (
			insert into workspace_invitations (workspace_id, email, role_id, invited_by, token, expires_at)
			values ($1, $2, $3, $4, $5, clock_timestamp() + interval '7 days')
			returning id, workspace_id, email, role_id, invited_by, expires_at, accepted_at, created_at
		 )
		 select ${INVITATION_COLUMNS} from created i
		 ${ACTIVE_WORKSPACE_AND_ROLE}`,
		[
			input.workspaceId,
			input.email,
			input.roleId,
			input.invitedBy,
			input.tokenHash,
		],
	);
	const invitation = result.rows[0];
	if (!invitation)
		throw new Error("Invitation role or workspace changed during creation");
	return invitation;
};

export const listWorkspaceInvitations = async (
	workspaceId: string,
): Promise<Invitation[]> => {
	const result = await pool.query<Invitation>(
		`select ${INVITATION_COLUMNS} from workspace_invitations i
		 ${ACTIVE_WORKSPACE_AND_ROLE}
		 where i.workspace_id = $1 order by i.id desc`,
		[workspaceId],
	);
	return result.rows;
};

export const revokeInvitation = async (
	workspaceId: string,
	invitationId: string,
	client: PoolClient,
): Promise<boolean> => {
	const result = await client.query(
		`delete from workspace_invitations i
		 where i.workspace_id = $1 and i.id = $2 and ${PENDING}`,
		[workspaceId, invitationId],
	);
	return result.rowCount === 1;
};

export const listAccountInvitations = async (
	userId: number,
): Promise<Invitation[]> => {
	const result = await pool.query<Invitation>(
		`select ${INVITATION_COLUMNS} from workspace_invitations i
		 ${ACTIVE_WORKSPACE_AND_ROLE}
		 join users u on u.email = i.email and u.deleted_at is null
		 where u.id = $1 and ${PENDING} order by i.id desc`,
		[userId],
	);
	return result.rows;
};

export const findInvitationPreview = async (
	tokenHash: string,
): Promise<InvitationPreview | undefined> => {
	const result = await pool.query<InvitationPreview>(
		`select w.name as workspace_name, r.name as role, i.expires_at
		 from workspace_invitations i ${ACTIVE_WORKSPACE_AND_ROLE}
		 where i.token = $1 and ${PENDING}`,
		[tokenHash],
	);
	return result.rows[0];
};

export const lockPendingInvitationWorkspace = async (
	reference: InvitationReference,
	client: PoolClient,
): Promise<boolean> => {
	const result = await client.query(
		`select w.id from workspace_invitations i
		 join workspaces w on w.id = i.workspace_id and w.deleted_at is null
		 where i.${reference.field} = $1 and ${PENDING} for update of w`,
		[reference.value],
	);
	return result.rowCount === 1;
};

export const findInvitationForAcceptance = async (
	reference: InvitationReference,
	userId: number,
	client: PoolClient,
): Promise<
	(Invitation & { email_matches: boolean; role_id: number }) | undefined
> => {
	const result = await client.query<
		Invitation & { email_matches: boolean; role_id: number }
	>(
		`select ${INVITATION_COLUMNS}, i.role_id, u.email = i.email as email_matches
		 from workspace_invitations i ${ACTIVE_WORKSPACE_AND_ROLE}
		 join users u on u.id = $2 and u.deleted_at is null
		 where i.${reference.field} = $1 and ${PENDING}
		 for share of u, r`,
		[reference.value, userId],
	);
	return result.rows[0];
};

export const markInvitationAccepted = async (
	invitationId: string,
	client: PoolClient,
): Promise<Date | undefined> => {
	const result = await client.query<{ accepted_at: Date }>(
		`update workspace_invitations i set accepted_at = clock_timestamp()
		 where i.id = $1 and ${PENDING} returning accepted_at`,
		[invitationId],
	);
	return result.rows[0]?.accepted_at;
};

export const addInvitedMember = async (
	workspaceId: string,
	userId: number,
	roleId: number,
	invitedBy: string,
	client: PoolClient,
): Promise<void> => {
	await client.query(
		`insert into workspace_members (workspace_id, user_id, role_id, invited_by)
		 values ($1, $2, $3, $4) on conflict (workspace_id, user_id) do nothing`,
		[workspaceId, userId, roleId, invitedBy],
	);
};
