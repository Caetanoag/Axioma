import pool from "../../db/pool";

export type UserProfile = {
	id: number;
	username: string;
	display_name: string;
	bio: string | null;
	created_at: Date;
	last_login_at: Date | null;
};

const PROFILE_COLUMNS = `
	u.id, u.username, coalesce(p.display_name, u.username::text) as display_name,
	p.bio, u.created_at, u.last_login_at
`;

export const findUserById = async (
	id: number,
): Promise<UserProfile | undefined> => {
	const result = await pool.query<UserProfile>(
		`select ${PROFILE_COLUMNS} from users u
		 left join user_profiles p on p.user_id = u.id
		 where u.id = $1 and u.deleted_at is null`,
		[id],
	);
	return result.rows[0];
};

export const updateUserProfile = async (
	id: number,
	input: { displayName?: string; bio?: string | null },
): Promise<UserProfile | undefined> => {
	const result = await pool.query<UserProfile>(
		`with updated_profile as (
			insert into user_profiles (user_id, display_name, bio)
			select u.id, coalesce($2::text, u.username::text), $3::text
			from users u where u.id = $1 and u.deleted_at is null
			for share of u
			on conflict (user_id) do update
			set display_name = coalesce($2::text, user_profiles.display_name),
				bio = case when $4 then excluded.bio else user_profiles.bio end,
				updated_at = now()
			returning user_id, display_name, bio
		 )
		 select ${PROFILE_COLUMNS} from updated_profile p join users u on u.id = p.user_id`,
		[id, input.displayName ?? null, input.bio ?? null, input.bio !== undefined],
	);
	return result.rows[0];
};
