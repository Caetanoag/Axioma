import { z } from "zod";
import { workspaceRecordIdSchema } from "../workspaces/workspaces.schemas";

export const workspaceInvitationsParamsSchema = z.object({
	id: workspaceRecordIdSchema,
});

export const invitationIdParamsSchema = z.object({
	invitationId: workspaceRecordIdSchema,
});

export const workspaceInvitationParamsSchema =
	workspaceInvitationsParamsSchema.extend(invitationIdParamsSchema.shape);

export const invitationTokenParamsSchema = z.object({
	token: z.string().regex(/^[A-Za-z0-9_-]{43}$/, "Invalid invitation token"),
});

export const createInvitationSchema = z.object({
	email: z.string().trim().toLowerCase().max(255).pipe(z.email()),
	role: z.string().trim().min(1).max(50),
});

export type CreateInvitationInput = z.infer<typeof createInvitationSchema>;
