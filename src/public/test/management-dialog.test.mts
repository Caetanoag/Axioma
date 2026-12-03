import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";

const dashboard = readFileSync(
	new URL("../../../public/html/dashboard.html", import.meta.url),
	"utf8",
);

test("management confirmations default to Cancel and require a distinct affirmative action", () => {
	const dialog = dashboard
		.split('id="management-confirmation"')[1]
		?.split("</dialog>")[0];
	expect(dialog).toBeDefined();
	expect(dialog).toContain('aria-labelledby="management-confirmation-title"');
	expect(dialog).toContain(
		'aria-describedby="management-confirmation-message"',
	);
	expect(dialog).toContain('method="dialog"');
	expect(dialog).toContain('value="cancel" autofocus');
	expect(dialog).toContain('value="confirm"');
});

test("dashboard management actions use the shared in-page confirmation", () => {
	for (const name of [
		"dashboard",
		"workspace-members",
		"workspace-invitations",
		"project-members",
	]) {
		const source = readFileSync(
			new URL(`../${name}.ts`, import.meta.url),
			"utf8",
		);
		expect(source).toContain("confirmManagementAction");
		expect(source).not.toContain("window.confirm");
	}
});
