import { z } from "zod";
import { databaseIdSchema } from "../../lib/id-schema";

const VISIBILITIES = ["private", "workspace", "public"] as const;

export const createProjectSchema = z.object({
	workspaceId: z.coerce.number().int().positive(),

	title: z
		.string()
		.trim()
		.min(1, "Title is required")
		.max(200, "Title must be less than 200 characters"),

	description: z
		.string()
		.trim()
		.max(1000, "Description must be less than 1000 characters")
		.optional()
		.nullable()
		.transform((v) => (v === "" ? null : v)),

	visibility: z.enum(VISIBILITIES).optional().default("private"),
});

export const updateProjectSchema = z.object({
	title: z
		.string()
		.trim()
		.min(1, "Title is required")
		.max(200, "Title must be less than 200 characters")
		.optional(),

	description: z
		.string()
		.trim()
		.max(1000, "Description must be less than 1000 characters")
		.optional()
		.nullable()
		.transform((v) => (v === "" ? null : v)),

	visibility: z.enum(VISIBILITIES).optional(),
});

export const listProjectsQuerySchema = z.object({
	workspaceId: z.coerce.number().int().positive().optional(),
	archived: z
		.enum(["true", "false"])
		.default("false")
		.transform((value) => value === "true"),
});

export {
	type PutTagsInput as PutProjectTagsInput,
	putTagsSchema as putProjectTagsSchema,
} from "../tags/tags.schemas";

export type CreateProjectInput = z.infer<typeof createProjectSchema>;
export type UpdateProjectInput = z.infer<typeof updateProjectSchema>;

const memberRoleSchema = z.enum(["editor", "commenter", "reader"]);
const expirationSchema = z.iso
	.datetime({ offset: true })
	.transform((value) => new Date(value))
	.nullable()
	.optional();

export const projectMembersParamsSchema = z.object({
	id: databaseIdSchema,
});

export const projectMemberParamsSchema = projectMembersParamsSchema.extend({
	userId: databaseIdSchema,
});

export const grantProjectMemberSchema = z.strictObject({
	userId: z.union([
		databaseIdSchema,
		z.number().int().positive().transform(String),
	]),
	role: memberRoleSchema,
	expiresAt: expirationSchema,
});

export const updateProjectMemberSchema = z
	.strictObject({
		role: memberRoleSchema.optional(),
		expiresAt: expirationSchema,
	})
	.refine(
		(input) => input.role !== undefined || input.expiresAt !== undefined,
		"Provide a role or expiration",
	);

export type GrantProjectMemberInput = z.infer<typeof grantProjectMemberSchema>;
export type UpdateProjectMemberInput = z.infer<
	typeof updateProjectMemberSchema
>;

export const forkProjectSchema = z.strictObject({
	workspaceId: z.union([
		databaseIdSchema,
		z.number().int().positive().transform(String),
	]),
});

export const confirmProjectPurgeSchema = z.strictObject({
	confirm: z.literal(true),
});
