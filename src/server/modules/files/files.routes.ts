import { type Request, Router } from "express";
import { UnauthorizedError } from "../../lib/errors";
import { requireAuth } from "../../middleware/require-auth";
import {
	createFileSchema,
	fileVersionParamsSchema,
	fileVersionsParamsSchema,
	snapshotFileSchema,
	updateFileSchema,
} from "./files.schemas";
import {
	createFile,
	deleteFile,
	getFile,
	getFileVersion,
	getFileVersions,
	listFiles,
	markAsMain,
	restoreFileVersion,
	snapshotFile,
	updateFile,
} from "./files.service";

const router = Router();
router.use(requireAuth);

function requireUserId(req: Request): number {
	if (!req.user) throw new UnauthorizedError();
	return req.user.id;
}

router.post("/projects/:projectId/files", async (req, res) => {
	const projectId = Number(req.params.projectId);
	const projectInput = createFileSchema.parse(req.body);
	const file = await createFile(projectId, requireUserId(req), projectInput);
	res.status(201).json({ file });
});

router.get("/projects/:projectId/files", async (req, res) => {
	const projectId = Number(req.params.projectId);
	const files = await listFiles(projectId, requireUserId(req));
	res.json({ files });
});

router.get("/files/:id", async (req, res) => {
	const fileId = Number(req.params.id);
	const file = await getFile(fileId, requireUserId(req));
	res.json({ file });
});
router.put("/files/:id", async (req, res) => {
	const fileId = Number(req.params.id);
	const input = updateFileSchema.parse(req.body);
	const file = await updateFile(fileId, requireUserId(req), input);
	res.json({ file });
});
router.patch("/files/:id/main", async (req, res) => {
	const fileId = Number(req.params.id);
	const file = await markAsMain(fileId, requireUserId(req));
	res.json({ file });
});
router.delete("/files/:id", async (req, res) => {
	const fileId = Number(req.params.id);
	await deleteFile(fileId, requireUserId(req));
	res.status(204).end();
});

router.get("/files/:id/versions", async (req, res) => {
	const { id } = fileVersionsParamsSchema.parse(req.params);
	const versions = await getFileVersions(id, requireUserId(req));
	res.json({ versions });
});

router.post("/files/:id/versions", async (req, res) => {
	const { id } = fileVersionsParamsSchema.parse(req.params);
	const input = snapshotFileSchema.parse(req.body);
	const result = await snapshotFile(id, requireUserId(req), input);
	res.status(result.version ? 201 : 200).json(result);
});

router.get("/files/:id/versions/:versionId", async (req, res) => {
	const { id, versionId } = fileVersionParamsSchema.parse(req.params);
	const version = await getFileVersion(id, versionId, requireUserId(req));
	res.json({ version });
});

router.post("/files/:id/versions/:versionId/restore", async (req, res) => {
	const { id, versionId } = fileVersionParamsSchema.parse(req.params);
	const result = await restoreFileVersion(id, versionId, requireUserId(req));
	res.json(result);
});

export default router;
