import { type Request, Router } from "express";
import { UnauthorizedError } from "../../lib/errors";
import {
	commentParamsSchema,
	commentsParamsSchema,
	createCommentSchema,
	resolveCommentSchema,
	updateCommentSchema,
} from "./comments.schemas";
import {
	createComment,
	deleteComment,
	listComments,
	resolveComment,
	updateComment,
} from "./comments.service";

const router = Router({ mergeParams: true });

function requireUserId(req: Request): number {
	if (!req.user) throw new UnauthorizedError();
	return req.user.id;
}

router.get("/", async (req, res) => {
	const { id } = commentsParamsSchema.parse(req.params);
	const comments = await listComments(id, requireUserId(req));
	res.json({ comments });
});

router.post("/", async (req, res) => {
	const { id } = commentsParamsSchema.parse(req.params);
	const input = createCommentSchema.parse(req.body);
	const comment = await createComment(id, requireUserId(req), input);
	res.status(201).json({ comment });
});

router.patch("/:commentId", async (req, res) => {
	const { id, commentId } = commentParamsSchema.parse(req.params);
	const { content } = updateCommentSchema.parse(req.body);
	const comment = await updateComment(
		id,
		commentId,
		requireUserId(req),
		content,
	);
	res.json({ comment });
});

router.delete("/:commentId", async (req, res) => {
	const { id, commentId } = commentParamsSchema.parse(req.params);
	await deleteComment(id, commentId, requireUserId(req));
	res.status(204).end();
});

router.patch("/:commentId/resolution", async (req, res) => {
	const { id, commentId } = commentParamsSchema.parse(req.params);
	const { resolved } = resolveCommentSchema.parse(req.body);
	const comment = await resolveComment(
		id,
		commentId,
		requireUserId(req),
		resolved,
	);
	res.json({ comment });
});

export default router;
