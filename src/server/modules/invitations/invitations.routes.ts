import { type Request, Router } from "express";
import { UnauthorizedError } from "../../lib/errors";
import { requireAuth } from "../../middleware/require-auth";
import {
	createInvitationSchema,
	invitationIdParamsSchema,
	invitationTokenParamsSchema,
	workspaceInvitationParamsSchema,
	workspaceInvitationsParamsSchema,
} from "./invitations.schemas";
import {
	acceptInvitationById,
	acceptInvitationByToken,
	createInvitation,
	listAccountInvitations,
	listWorkspaceInvitations,
	previewInvitation,
	revokeInvitation,
} from "./invitations.service";

const router = Router();

function requireUserId(req: Request): number {
	if (!req.user) throw new UnauthorizedError();
	return req.user.id;
}

router.post("/workspaces/:id/invitations", requireAuth, async (req, res) => {
	res.set("Cache-Control", "no-store");
	const { id } = workspaceInvitationsParamsSchema.parse(req.params);
	const input = createInvitationSchema.parse(req.body);
	const invitation = await createInvitation(id, requireUserId(req), input);
	res.status(201).json(invitation);
});

router.get("/workspaces/:id/invitations", requireAuth, async (req, res) => {
	res.set("Cache-Control", "no-store");
	const { id } = workspaceInvitationsParamsSchema.parse(req.params);
	const invitations = await listWorkspaceInvitations(id, requireUserId(req));
	res.json({ invitations });
});

router.delete(
	"/workspaces/:id/invitations/:invitationId",
	requireAuth,
	async (req, res) => {
		const { id, invitationId } = workspaceInvitationParamsSchema.parse(
			req.params,
		);
		await revokeInvitation(id, invitationId, requireUserId(req));
		res.status(204).end();
	},
);

router.get("/users/me/invitations", requireAuth, async (req, res) => {
	res.set("Cache-Control", "no-store");
	const invitations = await listAccountInvitations(requireUserId(req));
	res.json({ invitations });
});

router.post(
	"/users/me/invitations/:invitationId/accept",
	requireAuth,
	async (req, res) => {
		const { invitationId } = invitationIdParamsSchema.parse(req.params);
		const invitation = await acceptInvitationById(
			invitationId,
			requireUserId(req),
		);
		res.json({ invitation });
	},
);

router.use("/invite", (_req, res, next) => {
	res.set({ "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" });
	next();
});

router.get("/invite/:token", async (req, res) => {
	const { token } = invitationTokenParamsSchema.parse(req.params);
	const invitation = await previewInvitation(token);
	res.json({ invitation });
});

router.post("/invite/:token/accept", requireAuth, async (req, res) => {
	const { token } = invitationTokenParamsSchema.parse(req.params);
	const invitation = await acceptInvitationByToken(token, requireUserId(req));
	res.json({ invitation });
});

export default router;
