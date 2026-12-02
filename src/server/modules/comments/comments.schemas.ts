import { z } from "zod";
import { databaseIdSchema } from "../../lib/id-schema";

const bodyIdSchema = z.union([
	databaseIdSchema,
	z.number().int().positive().transform(String),
]);

const contentSchema = z
	.string()
	.refine((value) => value.trim().length > 0, "Comment content is required")
	.refine(
		(value) => !value.includes("\0"),
		"Comment must not contain null characters",
	);

export const commentsParamsSchema = z.object({ id: databaseIdSchema });
export const commentParamsSchema = commentsParamsSchema.extend({
	commentId: databaseIdSchema,
});

export const createCommentSchema = z.strictObject({
	content: contentSchema,
	fileId: bodyIdSchema.nullable().optional(),
	lineNumber: z.number().int().positive().max(2147483647).nullable().optional(),
	parentId: bodyIdSchema.nullable().optional(),
});

export const updateCommentSchema = z.strictObject({ content: contentSchema });
export const resolveCommentSchema = z.strictObject({ resolved: z.boolean() });

export type CreateCommentInput = z.infer<typeof createCommentSchema>;
