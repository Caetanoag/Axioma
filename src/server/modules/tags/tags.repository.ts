import type { PoolClient } from "pg";
import pool from "../../db/pool";

export type Tag = {
	id: number;
	title: string;
	description: string;
};

const TAG_LINKS = {
	project: { table: "project_tags", ownerColumn: "project_id" },
	workspace: { table: "workspace_tags", ownerColumn: "workspace_id" },
} as const;

type TagScope = keyof typeof TAG_LINKS;

export const getLinkedTags = async (
	scope: TagScope,
	ownerId: number | string,
	client?: PoolClient,
): Promise<Tag[]> => {
	const { table, ownerColumn } = TAG_LINKS[scope];
	const result = await (client ?? pool).query<Tag>(
		`select t.id, t.title, t.description
		 from ${table} links join tags t on t.id = links.tag_id
		 where links.${ownerColumn} = $1 order by t.title asc`,
		[ownerId],
	);
	return result.rows;
};

export const replaceLinkedTags = async (
	scope: TagScope,
	ownerId: number | string,
	titles: string[],
	client: PoolClient,
): Promise<Tag[]> => {
	const { table, ownerColumn } = TAG_LINKS[scope];

	await client.query(`delete from ${table} where ${ownerColumn} = $1`, [
		ownerId,
	]);
	if (titles.length > 0) {
		// Keep the insert order consistent when resources share new tag titles.
		await client.query(
			`insert into tags (title, description)
			 select distinct on (title::citext) title, ''
			 from unnest($1::text[]) with ordinality as input(title, position)
			 order by title::citext, position
			 on conflict (title) do nothing`,
			[titles],
		);
		await client.query(
			`insert into ${table} (${ownerColumn}, tag_id)
			 select distinct $1::bigint, t.id
			 from tags t join unnest($2::text[]) as input(title) on t.title = input.title::citext`,
			[ownerId, titles],
		);
	}
	return getLinkedTags(scope, ownerId, client);
};
