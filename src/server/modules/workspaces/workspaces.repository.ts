import type { PoolClient } from "pg";
import pool from "../../db/pool";

export type Workspace = {
	id: number;
	name: string;
	url_identifier: string;
	description: string | null;
	owner_id: number;
	created_at: Date;
	updated_at: Date;
	deleted_at: Date | null;
};

const WORKSPACE_COLUMNS = `
  id, name, url_identifier, description, owner_id,
  created_at, updated_at, deleted_at
`;

export const getRoleId = async (
	scope: "workspace" | "project",
	name: string,
	client?: PoolClient,
): Promise<number | undefined> => {
	const result = await (client ?? pool).query<{ id: number }>(
		`
           select id from roles where scope = $1 and name = $2
        `,
		[scope, name],
	);
	return result.rows[0]?.id;
};
export const withWorkspaceTransaction = async <T>(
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

export const createWorkspace = async (input: {
	name: string;
	urlIdentifier: string;
	description?: string | null;
	ownerId: number;
}): Promise<Workspace> => {
	return withWorkspaceTransaction(async (client) => {
		const roleId = await getRoleId("workspace", "owner", client);
		if (!roleId)
			throw new Error("Role 'owner' not found for scope 'workspace'");
		const result = await client.query<Workspace>(
			`
                insert into workspaces (name, url_identifier, description, owner_id)
                values ($1, $2, $3, $4)
                returning ${WORKSPACE_COLUMNS}
            `,
			[input.name, input.urlIdentifier, input.description, input.ownerId],
		);
		const workspace = result.rows[0];
		await client.query(
			"insert into workspace_members (workspace_id, user_id, role_id) values ($1, $2, $3)",
			[workspace.id, input.ownerId, roleId],
		);
		return workspace;
	});
};

export const findWorkspaceById = async (
	id: number | string,
	client?: PoolClient,
): Promise<Workspace | undefined> => {
	const result = await (client ?? pool).query<Workspace>(
		`select ${WORKSPACE_COLUMNS} from workspaces where id = $1 and deleted_at is null ${client ? "for update" : ""}`,
		[id],
	);
	return result.rows[0] as Workspace | undefined;
};

export const findWorkspaceByUrlIdentifier = async (
	urlIdentifier: string,
): Promise<Workspace | undefined> => {
	const result = await pool.query<Workspace>(
		`select ${WORKSPACE_COLUMNS} from workspaces where url_identifier = $1 and deleted_at is null`,
		[urlIdentifier],
	);
	return result.rows[0] as Workspace | undefined;
};
export const findMemberRole = async (
	workspaceId: number | string,
	userId: number | string,
	client?: PoolClient,
): Promise<string | undefined> => {
	const result = await (client ?? pool).query<{ role: string }>(
		`
    select r.name as role
    from workspace_members wm
    join roles r on r.id = wm.role_id and r.scope = 'workspace'
    where wm.workspace_id = $1
      and wm.user_id = $2
    `,
		[workspaceId, userId],
	);
	return result.rows[0]?.role;
};
export type WorkspacePermission = `workspace.${string}`;

export const hasWorkspacePermission = async (
	workspaceId: number | string,
	userId: number,
	permission: WorkspacePermission,
	client?: PoolClient,
): Promise<boolean> => {
	const result = await (client ?? pool).query(
		`
		select 1 from workspaces w
		join workspace_members wm on wm.workspace_id = w.id
		join roles r on r.id = wm.role_id and r.scope = 'workspace'
		join role_permissions rp on rp.role_id = r.id
		join permissions permission on permission.id = rp.permission_id
		where w.id = $1 and w.deleted_at is null
			and wm.user_id = $2 and permission.code = $3
		${client ? "for share of w" : ""}
		`,
		[workspaceId, userId, permission],
	);
	return result.rows.length > 0;
};

export type WorkspaceWithRole = Workspace & { role: string };

export const listWorkspacesForUser = async (
	userId: number,
): Promise<WorkspaceWithRole[]> => {
	const result = await pool.query<WorkspaceWithRole>(
		`
            select ${WORKSPACE_COLUMNS.split(",")
							.map((c) => `w.${c.trim()}`)
							.join(", ")}, r.name as role
            from workspaces w
            join workspace_members wm on w.id = wm.workspace_id
            join roles r on wm.role_id = r.id and r.scope = 'workspace'
            where wm.user_id = $1 and w.deleted_at is null
        `,
		[userId],
	);
	return result.rows as WorkspaceWithRole[];
};

export const updateWorkspace = async (
	id: number,
	input: { name?: string; description?: string | null },
	client?: PoolClient,
): Promise<Workspace | undefined> => {
	const fields: string[] = [];
	const values: (number | string | null)[] = [];
	let index = 1;

	if (input.name !== undefined) {
		fields.push(`name = $${index++}`);
		values.push(input.name);
	}
	if (input.description !== undefined) {
		fields.push(`description = $${index++}`);
		values.push(input.description);
	}
	if (fields.length === 0) {
		return findWorkspaceById(id, client);
	}
	fields.push(`updated_at = now()`);
	values.push(id);

	const result = await (client ?? pool).query<Workspace>(
		`
            update workspaces
            set ${fields.join(", ")}
            where id = $${index}
            and deleted_at is null
            returning ${WORKSPACE_COLUMNS}
        `,
		values,
	);
	if (!result.rows[0]) {
		throw new Error("Workspace does not exist or is deleted");
	}
	return result.rows[0];
};

export const deleteWorkspace = async (
	id: number,
	client?: PoolClient,
): Promise<void> => {
	await (client ?? pool).query(
		`
            update workspaces
            set deleted_at = now(), updated_at = now()
            where id = $1
                and deleted_at is null
        `,
		[id],
	);
};

export type WorkspaceMember = {
	user_id: string;
	username: string;
	role: string;
	joined_at: Date;
};

const ACTIVE_WORKSPACE_MEMBERS = `
	select wm.user_id, u.username, r.name as role, wm.joined_at
	from workspace_members wm
	join roles r on r.id = wm.role_id and r.scope = 'workspace'
	join users u on u.id = wm.user_id and u.deleted_at is null
	where wm.workspace_id = $1
`;

export const listWorkspaceMembers = async (
	workspaceId: string,
): Promise<WorkspaceMember[]> => {
	const result = await pool.query<WorkspaceMember>(
		`${ACTIVE_WORKSPACE_MEMBERS} order by wm.joined_at, wm.user_id`,
		[workspaceId],
	);
	return result.rows;
};

export const findActiveWorkspaceMember = async (
	workspaceId: string,
	userId: string,
	client: PoolClient,
): Promise<WorkspaceMember | undefined> => {
	const result = await client.query<WorkspaceMember>(
		`${ACTIVE_WORKSPACE_MEMBERS} and wm.user_id = $2 for share of u`,
		[workspaceId, userId],
	);
	return result.rows[0];
};

export const setWorkspaceMemberRole = async (
	workspaceId: string,
	userId: number | string,
	roleId: number,
	client: PoolClient,
): Promise<void> => {
	await client.query(
		"update workspace_members set role_id = $3 where workspace_id = $1 and user_id = $2",
		[workspaceId, userId, roleId],
	);
};

export const removeWorkspaceMember = async (
	workspaceId: string,
	userId: string,
	client: PoolClient,
): Promise<void> => {
	await client.query(
		"delete from workspace_members where workspace_id = $1 and user_id = $2",
		[workspaceId, userId],
	);
};
