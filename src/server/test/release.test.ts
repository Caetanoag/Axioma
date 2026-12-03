import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";

const repository = "Caetanoag/Axioma";
const image = "ghcr.io/caetanoag/axioma";

const rootFile = (path: string): string =>
	readFileSync(new URL(`../../../${path}`, import.meta.url), "utf8");

describe("release workflow", () => {
	it("publishes from the current repository and package image", () => {
		const packageJson = JSON.parse(rootFile("package.json")) as {
			repository: string;
		};
		const workflow = rootFile(".github/workflows/docker-image.yml");
		const guards = [
			...workflow.matchAll(/github\.repository == '([^']+)'/g),
		].map((match) => match[1]);

		expect(packageJson.repository.toLowerCase()).toContain(
			repository.toLowerCase(),
		);
		expect(workflow).toContain(`IMAGE: ${image}`);
		expect(guards.length).toBeGreaterThan(0);
		for (const guard of guards)
			expect(guard.toLowerCase()).toBe(repository.toLowerCase());
	});
});
