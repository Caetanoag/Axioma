import { z } from "zod";

export const userIdParamSchema = z.object({
	id: z.coerce.number().int().positive(),
});

export type UserIdParam = z.infer<typeof userIdParamSchema>;

export const updateProfileSchema = z
	.strictObject({
		displayName: z
			.string()
			.trim()
			.regex(
				/^[\s\S]{1,100}$/u,
				"Display name must contain 1 to 100 characters",
			)
			.refine(
				(value) => !value.includes("\0"),
				"Display name must not contain null characters",
			)
			.optional(),
		bio: z
			.string()
			.refine(
				(value) => !value.includes("\0"),
				"Bio must not contain null characters",
			)
			.nullable()
			.optional(),
	})
	.refine(
		(input) => input.displayName !== undefined || input.bio !== undefined,
		"Provide a display name or bio",
	);

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
