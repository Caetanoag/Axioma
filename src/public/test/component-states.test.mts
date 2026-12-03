import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";

const publicFile = (path: string): string =>
	readFileSync(new URL(`../../../public/${path}`, import.meta.url), "utf8");

test("native dialogs have a visible heading label and an initial focus target", () => {
	for (const page of ["dashboard", "editor", "account"]) {
		const html = publicFile(`html/${page}.html`);
		const dialogs = [
			...html.matchAll(/<dialog\b([^>]*)>([\s\S]*?)<\/dialog>/gi),
		];
		expect(dialogs.length).toBeGreaterThan(0);
		for (const [, attributes, contents] of dialogs) {
			const label = attributes.match(/\baria-labelledby="([^"]+)"/)?.[1];
			expect(label).toBeDefined();
			expect(contents).toContain(`id="${label}"`);
			expect(contents.match(/\bautofocus\b/g)).toHaveLength(1);
		}
	}
});

test("authentication pages expose an empty live alert before a request fails", () => {
	for (const page of ["index.html", "html/register.html"]) {
		const html = publicFile(page);
		expect(html).toMatch(
			/<(?:div|p)\b[^>]*class="[^"]*\berror-container\b[^"]*"[^>]*role="alert"[^>]*>\s*<\//i,
		);
		expect(html).not.toContain("Error-Message-Template");
	}
});

test("the dashboard links use an accessible native disclosure", () => {
	const html = publicFile("html/dashboard.html");
	const disclosure = html.match(
		/<details\b[^>]*class="action-menu"[^>]*>([\s\S]*?)<\/details>/i,
	)?.[1];
	expect(disclosure).toBeDefined();
	expect(disclosure).toContain("<summary");
	expect(disclosure).toContain('href="./account.html"');
	expect(disclosure).toContain('href="https://github.com/Caetanoag/Axioma"');
});

test("authentication forms declare autofill purposes and focusable validation feedback", () => {
	const login = publicFile("index.html");
	const registration = publicFile("html/register.html");
	expect(login).toContain('autocomplete="current-password"');
	expect(registration.match(/autocomplete="new-password"/g)).toHaveLength(2);
	expect(registration).toContain('autocomplete="username"');
	for (const page of [login, registration]) {
		expect(page).toContain('autocomplete="email"');
		expect(page).toContain('role="alert" tabindex="-1"');
		expect(page).toContain('id="auth-switch"');
	}
});

test("compact controls keep a WCAG 2.2 minimum target size", () => {
	const css = [
		"components.css",
		"dashboard.css",
		"account.css",
		"editor-layout.css",
	]
		.map((file) => publicFile(`style/${file}`))
		.join("\n");
	const ruleBodies = (selector: string): string[] => {
		const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
		return [
			...css.matchAll(new RegExp(`${escaped}\\s*\\{([^}]*)\\}`, "g")),
		].map((match) => match[1]);
	};
	for (const selector of [
		".project-owner-button",
		"#pdf-download",
		".account-back-link",
	]) {
		expect(
			ruleBodies(selector).some((body) =>
				body.includes("min-block-size: 1.5rem"),
			),
		).toBe(true);
	}
});
