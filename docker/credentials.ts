import { randomBytes } from "node:crypto";
import { link, mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";

const passwordFile = "/run/axioma/postgres-password";

try {
	const password = await readFile(passwordFile, "utf8");
	if (!/^[0-9a-f]{64}$/.test(password)) {
		throw new Error("Restore the original Axioma database password file.");
	}
} catch (error) {
	if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;

	const initializedDatabase = await stat(
		"/var/lib/postgresql/data/PG_VERSION",
	).catch((error: NodeJS.ErrnoException) => {
		if (error.code !== "ENOENT") throw error;
		return undefined;
	});
	if (initializedDatabase) {
		throw new Error(
			"The database already exists. Restore its Axioma credentials volume.",
		);
	}

	// Publish the complete file atomically. Both non-root consumers mount this volume read-only.
	const temporaryDirectory = await mkdtemp("/run/axioma/.password-");
	try {
		const temporaryFile = `${temporaryDirectory}/password`;
		await writeFile(temporaryFile, randomBytes(32).toString("hex"), {
			mode: 0o444,
		});
		await link(temporaryFile, passwordFile).catch(
			(error: NodeJS.ErrnoException) => {
				if (error.code !== "EEXIST") throw error;
			},
		);
	} finally {
		await rm(temporaryDirectory, { recursive: true });
	}
}
