import { Router } from "express";
import { z } from "zod";
import { UnauthorizedError } from "../../lib/errors";
import { databaseIdSchema } from "../../lib/id-schema";
import { requireAuth } from "../../middleware/require-auth";
import { commentsRouter } from "../comments/comments.index";
import {
	confirmProjectPurgeSchema,
	createProjectSchema,
	forkProjectSchema,
	grantProjectMemberSchema,
	listProjectsQuerySchema,
	projectMemberParamsSchema,
	projectMembersParamsSchema,
	putProjectTagsSchema,
	updateProjectMemberSchema,
	updateProjectSchema,
} from "./projects.schemas";
import {
	createProject,
	deleteProject,
	forkProject,
	getProjectInformation,
	getProjectTagsForUser,
	grantProjectMember,
	listProjectMembers,
	listProjects,
	permanentlyDeleteProject,
	removeProjectMember,
	replaceProjectTagsForUser,
	restoreProject,
	updateProject,
	updateProjectMember,
} from "./projects.service";

const router = Router();
const projectIdParamSchema = z.coerce.number().int().positive();

const requireUserId = (userId: number | undefined): number => {
	if (userId === undefined) throw new UnauthorizedError();
	return userId;
};

router.use(requireAuth);
router.use("/:id/comments", commentsRouter);

router.post("/", async (req, res) => {
	const input = createProjectSchema.parse(req.body);
	const userId = requireUserId(req.user?.id);
	const project = await createProject(input, userId);
	res.status(201).json({ project });
});

router.get("/", async (req, res) => {
	const { workspaceId, archived } = listProjectsQuerySchema.parse(req.query);
	const userId = requireUserId(req.user?.id);
	const projects = await listProjects(userId, workspaceId, archived);
	res.json({ projects });
});

router.get("/:id", async (req, res) => {
	const projectId = projectIdParamSchema.parse(req.params.id);
	const userId = requireUserId(req.user?.id);
	const project = await getProjectInformation(userId, projectId);
	res.json({ project });
});

router.get("/:id/tags", async (req, res) => {
	const projectId = projectIdParamSchema.parse(req.params.id);
	const userId = requireUserId(req.user?.id);
	const tags = await getProjectTagsForUser(projectId, userId);
	res.json({ tags });
});

router.put("/:id/tags", async (req, res) => {
	const projectId = projectIdParamSchema.parse(req.params.id);
	const input = putProjectTagsSchema.parse(req.body);
	const userId = requireUserId(req.user?.id);
	const tags = await replaceProjectTagsForUser(projectId, userId, input);
	res.json({ tags });
});

router.patch("/:id", async (req, res) => {
	const projectId = projectIdParamSchema.parse(req.params.id);
	const input = updateProjectSchema.parse(req.body);
	const userId = requireUserId(req.user?.id);
	const updated = await updateProject(userId, projectId, input);
	res.json({ updated });
});

router.delete("/:id", async (req, res) => {
	const projectId = projectIdParamSchema.parse(req.params.id);
	const userId = requireUserId(req.user?.id);
	await deleteProject(projectId, userId);
	res.status(204).end();
});

router.post("/:id/restore", async (req, res) => {
	const projectId = projectIdParamSchema.parse(req.params.id);
	const userId = requireUserId(req.user?.id);
	const project = await restoreProject(projectId, userId);
	res.json({ project });
});

router.get("/:id/members", async (req, res) => {
	const { id } = projectMembersParamsSchema.parse(req.params);
	const members = await listProjectMembers(id, requireUserId(req.user?.id));
	res.json({ members });
});

router.post("/:id/members", async (req, res) => {
	const { id } = projectMembersParamsSchema.parse(req.params);
	const input = grantProjectMemberSchema.parse(req.body);
	const member = await grantProjectMember(
		id,
		requireUserId(req.user?.id),
		input,
	);
	res.status(201).json({ member });
});

router.patch("/:id/members/:userId", async (req, res) => {
	const { id, userId } = projectMemberParamsSchema.parse(req.params);
	const input = updateProjectMemberSchema.parse(req.body);
	const member = await updateProjectMember(
		id,
		requireUserId(req.user?.id),
		userId,
		input,
	);
	res.json({ member });
});

router.delete("/:id/members/:userId", async (req, res) => {
	const { id, userId } = projectMemberParamsSchema.parse(req.params);
	await removeProjectMember(id, requireUserId(req.user?.id), userId);
	res.status(204).end();
});

router.post("/:id/fork", async (req, res) => {
	const projectId = databaseIdSchema.parse(req.params.id);
	const { workspaceId } = forkProjectSchema.parse(req.body);
	const project = await forkProject(
		projectId,
		workspaceId,
		requireUserId(req.user?.id),
	);
	res.status(201).json({ project });
});

router.delete("/:id/permanent", async (req, res) => {
	const projectId = databaseIdSchema.parse(req.params.id);
	confirmProjectPurgeSchema.parse(req.body);
	await permanentlyDeleteProject(projectId, requireUserId(req.user?.id));
	res.status(204).end();
});

export default router;
