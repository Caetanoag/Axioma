import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { bindThemeControl } from "../shared/theme";

const pages = [
	"index.html",
	"html/register.html",
	"html/invite.html",
	"html/account.html",
	"html/dashboard.html",
	"html/editor.html",
];

describe("theme before the stylesheet", () => {
	for (const page of pages) {
		test(page, () => {
			const html = readFileSync(
				new URL(`../../../public/${page}`, import.meta.url),
				"utf8",
			);
			const bootstrap = html.match(/<script>([\s\S]+?)<\/script>/i);
			expect(bootstrap?.[1]).toBeDefined();
			expect(bootstrap?.index).toBeLessThan(html.indexOf('rel="stylesheet"'));
			expect(html).not.toContain("fonts.googleapis.com");
			expect(html).toContain('aria-label="Theme"');

			for (const preference of ["dark", "light", "system", "invalid", null]) {
				const dataset = {};
				runInNewContext(bootstrap?.[1] ?? "", {
					document: { documentElement: { dataset } },
					get localStorage() {
						if (preference === null) throw new Error("Storage blocked");
						return { getItem: () => preference };
					},
				});
				expect(dataset).toEqual(
					preference === "dark" || preference === "light"
						? { theme: preference }
						: {},
				);
			}
		});
	}
});

test("theme selection applies and saves explicit choices and restores system mode", () => {
	const control = Object.assign(new EventTarget(), { value: "" });
	const root = { dataset: { theme: "dark" } };
	const storage = new Map([["axioma.theme", "dark"]]);
	bindThemeControl(control, root, () => ({
		setItem: (key, value) => storage.set(key, value),
		removeItem: (key) => storage.delete(key),
	}));
	expect(control.value).toBe("dark");

	control.value = "light";
	control.dispatchEvent(new Event("change"));
	expect(root.dataset.theme).toBe("light");
	expect(storage.get("axioma.theme")).toBe("light");

	control.value = "system";
	control.dispatchEvent(new Event("change"));
	expect(root.dataset.theme).toBeUndefined();
	expect(storage.has("axioma.theme")).toBe(false);
});

test("theme selection still works when storage is blocked", () => {
	const control = Object.assign(new EventTarget(), { value: "" });
	const root: { dataset: DOMStringMap } = { dataset: {} };
	bindThemeControl(control, root, () => {
		throw new Error("Storage blocked");
	});
	expect(control.value).toBe("system");
	control.value = "dark";
	control.dispatchEvent(new Event("change"));
	expect(root.dataset.theme).toBe("dark");
});
