import type { PoolClient } from "pg";
import pool from "../../db/pool";
import { ForbiddenError } from "../../lib/errors";
import {
	getLinkedTags,
	replaceLinkedTags,
	type Tag,
} from "../tags/tags.repository";
import { hasWorkspacePermission } from "../workspaces/workspaces.repository";

export type ProjectVisibility = "private" | "workspace" | "public";

export type Project = {
	id: number;
	workspace_id: number;
	owner_id: number;
	title: string;
	description: string | null;
	visibility: ProjectVisibility;
	forked_from_id: number | null;
	created_at: Date;
	updated_at: Date;
	archived_at: Date | null;
};

export type { Tag } from "../tags/tags.repository";

export type ProjectWithTags = Project & { tags: Tag[] };
const PROJECT_COLUMNS = `
  id, workspace_id, owner_id, title, description, visibility,
  forked_from_id, created_at, updated_at, archived_at
`;
const QUALIFIED_PROJECT_COLUMNS = PROJECT_COLUMNS.split(",")
	.map((column) => `p.${column.trim()}`)
	.join(", ");

const ACTIVE_WORKSPACE = `exists (
	select 1 from workspaces w where w.id = p.workspace_id and w.deleted_at is null
)`;

const PROJECT_ACCESS_JOINS = `
	left join project_members pm on pm.project_id = p.id and pm.user_id = $1
		and (pm.expires_at is null or pm.expires_at > statement_timestamp())
	left join roles project_role on project_role.id = pm.role_id
		and project_role.scope = 'project'
	left join workspace_members wm on p.visibility = 'workspace'
		and wm.workspace_id = p.workspace_id and wm.user_id = $1
	left join roles workspace_role on workspace_role.id = wm.role_id
		and workspace_role.scope = 'workspace'
`;

const VISIBILITY_ROLE = `case
	when p.visibility = 'public' then 'public'
	when workspace_role.id is not null then 'workspace'
end`;

const projectPermission = (placeholder: "$2" | "$3") => `exists (
	select 1 from role_permissions rp
	join permissions permission on permission.id = rp.permission_id
	where rp.role_id = project_role.id and permission.code = ${placeholder}
)`;

export type ProjectPermission = `project.${string}`;

const DEFAULT_MAIN_FILE_PATH = "/main.tex";
const DEFAULT_MAIN_FILE_CONTENT = `\\documentclass{article}

\\begin{document}
\tHello, world!
\\end{document}
`;

export const findProjectAccess = async (
	projectId: number | string,
	userId: number,
	permission: ProjectPermission,
	archived = false,
	client?: PoolClient,
): Promise<
	| { project: Project; effectiveRole: string | null; allowed: boolean }
	| undefined
> => {
	const archiveState = archived ? "not null" : "null";
	if (client) {
		// Read the grant after obtaining the project row lock.
		const lock = await client.query(
			`select p.id from projects p
			 where p.id = $1 and p.archived_at is ${archiveState} and ${ACTIVE_WORKSPACE}
			 for update of p`,
			[projectId],
		);
		if (lock.rowCount !== 1) return undefined;
	}

	const result = await (client ?? pool).query<
		Project & { effective_role: string | null; allowed: boolean }
	>(
		`
		select ${QUALIFIED_PROJECT_COLUMNS},
			coalesce(project_role.name, ${VISIBILITY_ROLE}) as effective_role,
			${projectPermission("$3")} or (
				$3 in ('project.view', 'project.file.read') and (${VISIBILITY_ROLE}) is not null
			) as allowed
		from projects p
		${PROJECT_ACCESS_JOINS}
		where p.id = $2 and ${ACTIVE_WORKSPACE}
			and p.archived_at is ${archiveState}
		`,
		[userId, projectId, permission],
	);

	const row = result.rows[0];
	if (!row) return undefined;
	const { effective_role, allowed, ...project } = row;
	return { project, effectiveRole: effective_role, allowed };
};

export const withProjectTransaction = async <T>(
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

export const createProject = async (input: {
	workspaceId: number;
	ownerId: number;
	title: string;
	description: string | null;
	visibility: ProjectVisibility;
}): Promise<Project> => {
	const ownerRole = await pool.query<{ id: number }>(
		`
            select id from roles where scope = 'project' and name = 'owner'
        `,
	);
	const ownerRoleId = ownerRole.rows[0]?.id;

	if (!ownerRoleId) throw new Error("Role owner (project) not found");

	return withProjectTransaction(async (client) => {
		if (
			!(await hasWorkspacePermission(
				input.workspaceId,
				input.ownerId,
				"workspace.project.create",
				client,
			))
		) {
			throw new ForbiddenError(
				"You do not have permission to create projects in this workspace",
			);
		}
		const projectResult = await client.query<Project>(
			`
                insert into projects (workspace_id, owner_id, title, description, visibility)
                values ($1, $2, $3, $4, $5)
                returning ${PROJECT_COLUMNS}
            `,
			[
				input.workspaceId,
				input.ownerId,
				input.title,
				input.description,
				input.visibility,
			],
		);
		const project = projectResult.rows[0];

		await client.query(
			`
            insert into project_members (project_id, user_id, role_id, granted_by)
            values ($1, $2, $3, $4)
            `,

			[project.id, input.ownerId, ownerRoleId, input.ownerId],
		);

		await client.query(
			`
            insert into project_files (project_id, file_path, file_content, is_main)
            values ($1, $2, $3, true)
            `,
			[project.id, DEFAULT_MAIN_FILE_PATH, DEFAULT_MAIN_FILE_CONTENT],
		);
		return project;
	});
};

export const findProjectById = async (
	id: number,
): Promise<Project | undefined> => {
	const result = await pool.query<Project>(
		`
            select ${PROJECT_COLUMNS} from projects p
            where id = $1
            and archived_at is null and ${ACTIVE_WORKSPACE}
        `,
		[id],
	);
	return result.rows[0];
};

export const listProjectsForUser = async (
	userId: number,
	workspaceId?: number,
	archived = false,
): Promise<Project[]> => {
	const params: (number | ProjectPermission)[] = [userId, "project.view"];

	let workspaceFilter = "";
	if (workspaceId !== undefined) {
		params.push(workspaceId);
		workspaceFilter = `and p.workspace_id = $${params.length}`;
	}

	const archivedFilter = archived
		? "p.archived_at is not null"
		: "p.archived_at is null";

	const result = await pool.query<Project>(
		`
    select ${QUALIFIED_PROJECT_COLUMNS}
    from projects p
    ${PROJECT_ACCESS_JOINS}
    where ${archivedFilter} and ${ACTIVE_WORKSPACE}
      ${workspaceFilter}
      and (${projectPermission("$2")} or (${VISIBILITY_ROLE}) is not null)
    order by p.updated_at desc
    `,
		params,
	);
	return result.rows;
};

export const updateProject = async (
	id: number,
	input: {
		title?: string;
		description?: string | null;
		visibility?: ProjectVisibility;
	},
): Promise<Project | undefined> => {
	const fields: string[] = [];
	const values: (string | number | null)[] = [];
	let index = 1;

	if (input.title !== undefined) {
		fields.push(`title = $${index++}`);
		values.push(input.title);
	}
	if (input.description !== undefined) {
		fields.push(`description = $${index++}`);
		values.push(input.description);
	}
	if (input.visibility !== undefined) {
		fields.push(`visibility = $${index++}`);
		values.push(input.visibility);
	}
	if (fields.length === 0) return findProjectById(id);
	fields.push(`updated_at = now()`);
	values.push(id);
	const result = await pool.query<Project>(
		`
            update projects p
            set ${fields.join(", ")}
            where id = $${index}
            and archived_at is null and ${ACTIVE_WORKSPACE}
            returning ${PROJECT_COLUMNS}
        `,
		values,
	);
	return result.rows[0];
};

export const deleteProject = async (id: number): Promise<void> => {
	await pool.query(
		`
            update projects p
            set archived_at = now(), updated_at = now()
            where id = $1
            and archived_at is null and ${ACTIVE_WORKSPACE}
        `,
		[id],
	);
};

export const restoreProject = async (
	id: number,
): Promise<Project | undefined> => {
	const result = await pool.query<Project>(
		`
            update projects p
            set archived_at = null, updated_at = now()
            where id = $1
            and archived_at is not null and ${ACTIVE_WORKSPACE}
            returning ${PROJECT_COLUMNS}
        `,
		[id],
	);
	return result.rows[0];
};

export const getProjectTags = (
	projectId: number,
	client?: PoolClient,
): Promise<Tag[]> => getLinkedTags("project", projectId, client);

export const getTagsByProjectIds = async (
	projectIds: number[],
): Promise<Map<string, Tag[]>> => {
	const map = new Map<string, Tag[]>();
	for (const id of projectIds) map.set(String(id), []);
	if (projectIds.length === 0) return map;

	const result = await pool.query<Tag & { project_id: number | string }>(
		`
            select pt.project_id, t.id, t.title, t.description
            from project_tags pt
            join tags t on t.id = pt.tag_id
            where pt.project_id = any($1::bigint[])
            order by t.title asc
        `,
		[projectIds],
	);
	for (const row of result.rows) {
		const key = String(row.project_id);
		const tags = map.get(key);
		const tag: Tag = {
			id: row.id,
			title: row.title,
			description: row.description,
		};
		if (tags) tags.push(tag);
		else map.set(key, [tag]);
	}
	return map;
};

export const replaceProjectTags = async (
	projectId: number,
	userId: number,
	titles: string[],
): Promise<Tag[] | null> =>
	withProjectTransaction(async (client) => {
		const access = await findProjectAccess(
			projectId,
			userId,
			"project.update",
			false,
			client,
		);
		if (!access) return null;
		if (!access.allowed) {
			throw new ForbiddenError(
				"You do not have permission to edit this project",
			);
		}

		const tags = await replaceLinkedTags("project", projectId, titles, client);
		await client.query(`update projects set updated_at = now() where id = $1`, [
			projectId,
		]);
		return tags;
	});

export type ProjectMember = {
	user_id: string;
	username: string;
	role: string;
	granted_by: string | null;
	granted_at: Date;
	expires_at: Date | null;
};

const MEMBER_COLUMNS =
	"pm.user_id, u.username, r.name as role, pm.granted_by, pm.granted_at, pm.expires_at";
const MEMBER_JOINS = `
	join roles r on r.id = pm.role_id and r.scope = 'project'
	join users u on u.id = pm.user_id and u.deleted_at is null
`;

export const listProjectMembers = async (
	projectId: string,
): Promise<ProjectMember[]> => {
	const result = await pool.query<ProjectMember>(
		`select ${MEMBER_COLUMNS} from project_members pm ${MEMBER_JOINS}
		 where pm.project_id = $1 order by pm.granted_at, pm.user_id`,
		[projectId],
	);
	return result.rows;
};

export const lockActiveProjectMemberAccount = async (
	userId: string,
	client: PoolClient,
): Promise<boolean> => {
	const result = await client.query(
		"select id from users where id = $1 and deleted_at is null for share",
		[userId],
	);
	return result.rowCount === 1;
};

export const addProjectMember = async (
	projectId: string,
	input: {
		userId: string;
		roleId: number;
		grantedBy: number;
		expiresAt: Date | null;
	},
	client: PoolClient,
): Promise<ProjectMember | undefined> => {
	const result = await client.query<ProjectMember>(
		`with changed as (
			insert into project_members (project_id, user_id, role_id, granted_by, expires_at)
			values ($1, $2, $3, $4, $5)
			on conflict (project_id, user_id) do nothing
			returning user_id, role_id, granted_by, granted_at, expires_at
		 )
		 select ${MEMBER_COLUMNS} from changed pm ${MEMBER_JOINS}`,
		[projectId, input.userId, input.roleId, input.grantedBy, input.expiresAt],
	);
	return result.rows[0];
};

const MANAGEABLE_MEMBER_ROLE =
	"r.id = pm.role_id and r.scope = 'project' and r.name <> 'owner'";

export const updateProjectMember = async (
	projectId: string,
	userId: string,
	input: { roleId?: number; expiresAt?: Date | null },
	client: PoolClient,
): Promise<ProjectMember | undefined> => {
	const result = await client.query<ProjectMember>(
		`with changed as (
			update project_members pm
			set role_id = coalesce($3, pm.role_id),
				expires_at = case when $4 then $5::timestamptz else pm.expires_at end
			from roles r
			where pm.project_id = $1 and pm.user_id = $2 and ${MANAGEABLE_MEMBER_ROLE}
			returning pm.user_id, pm.role_id, pm.granted_by, pm.granted_at, pm.expires_at
		 )
		 select ${MEMBER_COLUMNS} from changed pm ${MEMBER_JOINS}`,
		[
			projectId,
			userId,
			input.roleId ?? null,
			input.expiresAt !== undefined,
			input.expiresAt ?? null,
		],
	);
	return result.rows[0];
};

export const removeProjectMember = async (
	projectId: string,
	userId: string,
	client: PoolClient,
): Promise<boolean> => {
	const result = await client.query(
		`delete from project_members pm using roles r
		 where pm.project_id = $1 and pm.user_id = $2 and ${MANAGEABLE_MEMBER_ROLE}`,
		[projectId, userId],
	);
	return result.rowCount === 1;
};

export const forkProject = async (
	sourceId: string,
	workspaceId: string,
	ownerId: number,
	ownerRoleId: number,
	client: PoolClient,
): Promise<Project | undefined> => {
	const result = await client.query<Project>(
		`with fork as (
			insert into projects (workspace_id, owner_id, title, description, visibility, forked_from_id)
			select $2, $3, p.title, p.description, 'private', p.id
			from projects p where p.id = $1 and p.archived_at is null and ${ACTIVE_WORKSPACE}
			returning ${PROJECT_COLUMNS}
		 ), copied_files as (
			insert into project_files (project_id, file_path, file_content, is_main)
			select fork.id, source.file_path, source.file_content, source.is_main
			from fork join project_files source on source.project_id = fork.forked_from_id
		 ), copied_tags as (
			insert into project_tags (project_id, tag_id)
			select fork.id, source.tag_id
			from fork join project_tags source on source.project_id = fork.forked_from_id
		 ), owner_membership as (
			insert into project_members (project_id, user_id, role_id, granted_by)
			select id, owner_id, $4, owner_id from fork
		 )
		 select ${PROJECT_COLUMNS} from fork`,
		[sourceId, workspaceId, ownerId, ownerRoleId],
	);
	return result.rows[0];
};

export const purgeArchivedProject = async (
	projectId: string,
	client: PoolClient,
): Promise<boolean> => {
	const result = await client.query(
		`delete from projects p where p.id = $1 and p.archived_at is not null and ${ACTIVE_WORKSPACE}`,
		[projectId],
	);
	return result.rowCount === 1;
};
