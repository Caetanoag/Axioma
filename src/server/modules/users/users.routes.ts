import { type Request, type Response, Router } from "express";
import { UnauthorizedError } from "../../lib/errors";
import { requireAuth } from "../../middleware/require-auth";
import { updateProfileSchema, userIdParamSchema } from "./users.schemas";
import { getUserById, updateProfile } from "./users.service";

const router: Router = Router();

router.use(requireAuth);

router.get("/:id", async (req: Request, res: Response) => {
	const { id } = userIdParamSchema.parse(req.params);
	const user = await getUserById(id);
	res.json({ user });
});

router.patch("/me/profile", async (req, res) => {
	if (!req.user) throw new UnauthorizedError();

	const input = updateProfileSchema.parse(req.body);
	const user = await updateProfile(req.user.id, input);
	res.json({ user });
});

export default router;
