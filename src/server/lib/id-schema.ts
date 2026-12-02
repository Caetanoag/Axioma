import { z } from "zod";

export const databaseIdSchema = z
	.string()
	.regex(/^[1-9][0-9]{0,18}$/)
	.refine(
		(id) => id.length < 19 || id <= "9223372036854775807",
		"ID exceeds the PostgreSQL bigint range",
	);
