import { readFile } from "node:fs/promises";
import { Client } from "pg";

const operation = process.argv[2];
if (operation !== "provision" && operation !== "health") {
	throw new Error("Expected provision or health.");
}

if (operation === "health") {
	const response = await fetch("http://127.0.0.1:3000/", {
		signal: AbortSignal.timeout(2_000),
	});
	await response.body?.cancel();
	if (!response.ok) process.exit(1);
}

const client = new Client({
	host: process.env.POSTGRES_HOST,
	database: process.env.POSTGRES_DB,
	user: process.env.POSTGRES_USER,
	password: await readFile("/run/axioma/postgres-password", "utf8"),
	connectionTimeoutMillis: 2_000,
});

try {
	await client.connect();
	if (operation === "health") {
		await client.query("SELECT 1 FROM public.users LIMIT 1");
	} else {
		const schema = await readFile("/app/db/schema.sql", "utf8");
		const requiredTables = Array.from(
			schema.matchAll(/^create table ([a-z_]+) \(/gim),
			([, name]) => name,
		);
		if (requiredTables.length === 0)
			throw new Error("No tables found in the packaged schema.");

		await client.query("BEGIN");
		// Concurrent provisioners must check and initialize the database in sequence.
		await client.query(
			"SELECT pg_advisory_xact_lock(hashtext('axioma.schema'))",
		);
		await client.query("SET LOCAL search_path TO public");
		const { rows } = await client.query<{ relname: string; relkind: string }>(`
			SELECT relname, relkind
			FROM pg_class
			WHERE relnamespace = 'public'::regnamespace
				AND relkind IN ('r', 'p', 'v', 'm', 'S', 'f')
		`);
		const tables = new Set(
			rows
				.filter(({ relkind }) => relkind === "r" || relkind === "p")
				.map(({ relname }) => relname),
		);
		if (rows.length === 0) {
			await client.query(schema);
			console.log("Initialized the Axioma database.");
		} else {
			const missing = requiredTables.filter((table) => !tables.has(table));
			if (missing.length > 0)
				throw new Error(
					`Incomplete Axioma database. Missing tables: ${missing.join(", ")}`,
				);
			console.log("Reusing the initialized Axioma database.");
		}
		await client.query("COMMIT");
	}
} finally {
	// Closing the session also rolls back an unfinished provisioning transaction.
	await client.end();
}
