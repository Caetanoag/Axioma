import type { NextFunction, Request, Response } from "express";
import express from "express";
import { errorHandler } from "./middleware/error-handler";
import { authRouter } from "./modules/auth/auth.index";
import { compileRouter } from "./modules/compile/compile.index";
import { filesRouter } from "./modules/files/files.index";
import { invitationsRouter } from "./modules/invitations/invitations.index";
import { projectsRouter } from "./modules/projects/projects.index";
import { usersRouter } from "./modules/users/users.index";
import { workspacesRouter } from "./modules/workspaces/workspaces.index";
export const app = express();
app.use(express.json());

app.use((req: Request, res: Response, next: NextFunction) => {
	res.header("Access-Control-Allow-Origin", "*");
	res.header(
		"Access-Control-Allow-Methods",
		"GET, POST, PUT, PATCH, DELETE, OPTIONS",
	);
	res.header("Access-Control-Allow-Headers", "Content-Type, Authorization");
	if (req.method === "OPTIONS") {
		return res.sendStatus(204);
	}
	next();
});
app.use(express.static("public"));
app.use("/auth", authRouter);
app.use("/", invitationsRouter);
app.use("/users", usersRouter);
app.use("/workspaces", workspacesRouter);
app.use("/projects", projectsRouter);
app.use("/", filesRouter);
app.use("/", compileRouter);
app.use(errorHandler);
export default app;
