import { type Request, type Response, Router } from "express";
import { UnauthorizedError } from "../../lib/errors";
import { databaseIdSchema } from "../../lib/id-schema";
import { requireAuth } from "../../middleware/require-auth";
import { putTagsSchema } from "../tags/tags.schemas";
import {
	createWorkspaceSchema,
	updateWorkspaceMemberSchema,
	updateWorkspaceSchema,
	workspaceMemberParamsSchema,
	workspaceMembersParamsSchema,
} from "./workspaces.schemas";
import {
	createWorkspace,
	deleteWorkspace,
	getWorkspace,
	getWorkspaceTags,
	listWorkspaceMembers,
	listWorkspaces,
	removeWorkspaceMember,
	replaceWorkspaceTags,
	updateWorkspace,
	updateWorkspaceMember,
} from "./workspaces.service";

const router: Router = Router();
router.use(requireAuth);

function requireUserId(req: Request): number {
	if (!req.user) throw new UnauthorizedError();
	return req.user.id;
}

router.post("/", async (req: Request, res: Response) => {
	const input = createWorkspaceSchema.parse(req.body);
	const workspace = await createWorkspace(input, requireUserId(req));
	res.status(201).json({ workspace });
});

router.get("/", async (req: Request, res: Response) => {
	const workspaces = await listWorkspaces(requireUserId(req));
	res.json({ workspaces });
});

router.get("/:id", async (req: Request, res: Response) => {
	const workspaceId = Number(req.params.id);
	const workspace = await getWorkspace(workspaceId, requireUserId(req));
	res.json({ workspace });
});

router.patch("/:id", async (req: Request, res: Response) => {
	const workspaceId = Number(req.params.id);
	const input = updateWorkspaceSchema.parse(req.body);
	const workspace = await updateWorkspace(
		workspaceId,
		requireUserId(req),
		input,
	);
	res.json({ workspace });
});

router.delete("/:id", async (req: Request, res: Response) => {
	const workspaceId = Number(req.params.id);
	await deleteWorkspace(workspaceId, requireUserId(req));
	res.status(204).end();
});

router.get("/:id/members", async (req, res) => {
	const { id } = workspaceMembersParamsSchema.parse(req.params);
	const members = await listWorkspaceMembers(id, requireUserId(req));
	res.json({ members });
});

router.patch("/:id/members/:userId", async (req, res) => {
	const { id, userId } = workspaceMemberParamsSchema.parse(req.params);
	const { role } = updateWorkspaceMemberSchema.parse(req.body);
	const member = await updateWorkspaceMember(
		id,
		requireUserId(req),
		userId,
		role,
	);
	res.json({ member });
});

router.delete("/:id/members/:userId", async (req, res) => {
	const { id, userId } = workspaceMemberParamsSchema.parse(req.params);
	await removeWorkspaceMember(id, requireUserId(req), userId);
	res.status(204).end();
});

router.get("/:id/tags", async (req, res) => {
	const workspaceId = databaseIdSchema.parse(req.params.id);
	const tags = await getWorkspaceTags(workspaceId, requireUserId(req));
	res.json({ tags });
});

router.put("/:id/tags", async (req, res) => {
	const workspaceId = databaseIdSchema.parse(req.params.id);
	const input = putTagsSchema.parse(req.body);
	const tags = await replaceWorkspaceTags(
		workspaceId,
		requireUserId(req),
		input,
	);
	res.json({ tags });
});

export default router;
