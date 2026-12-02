import { z } from "zod";
import { databaseIdSchema } from "../../lib/id-schema";

const FILE_PATH_REGEX = /^\/[a-zA-Z0-9._\-/]+$/;
const ALLOWED_EXTENSIONS = /\.(tex|bib|sty|cls|txt)$/;

const filePathSchema = z
	.string()
	.trim()
	.min(2, "Path is required")
	.max(255, "Path must be less than 255 characters")
	.refine((p) => p.startsWith("/"), "Path must start with /")
	.refine((p) => !p.includes(".."), "Path cannot contain '..'")
	.refine((p) => !p.includes("//"), "Path cannot contain '//'")
	.refine((p) => FILE_PATH_REGEX.test(p), "Path contains invalid characters")
	.refine(
		(p) => ALLOWED_EXTENSIONS.test(p),
		"Path must have a valid extension (.tex, .bib, .sty, .cls, .txt)",
	);

export const createFileSchema = z.object({
	filePath: filePathSchema,
	fileContent: z
		.string()
		.max(500_000, "File content must be less than 500KB")
		.optional()
		.default(""),
	isMain: z.boolean().optional().default(false),
});

export const updateFileSchema = z.object({
	fileContent: z.string().max(500_000, "File content must be less than 500KB"),
});

export type CreateFileInput = z.infer<typeof createFileSchema>;
export type UpdateFileInput = z.infer<typeof updateFileSchema>;

const postgresText = (value: string) => !value.includes("\0");

export const fileVersionsParamsSchema = z.object({ id: databaseIdSchema });
export const fileVersionParamsSchema = fileVersionsParamsSchema.extend({
	versionId: databaseIdSchema,
});

export const snapshotFileSchema = z.strictObject({
	fileContent: updateFileSchema.shape.fileContent.refine(
		postgresText,
		"File content must not contain null characters",
	),
	message: z
		.string()
		.refine(postgresText, "Version message must not contain null characters")
		.nullable()
		.optional(),
});

export type SnapshotFileInput = z.infer<typeof snapshotFileSchema>;
