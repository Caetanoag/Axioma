import { describe, expect, it } from "bun:test";
import {
	createInvitationLink,
	createInvitationLoginUrl,
	getInvitationToken,
	resolveLoginDestination,
} from "../shared/invitation-link";

const token = `${"aB12_-".repeat(7)}z`;
const dashboard = "https://latex.invalid/app/html/dashboard.html";
const invitationPage = new URL(`./invite.html#${token}`, dashboard);
const loginPage = "https://latex.invalid/app/index.html";

describe("workspace invitation links", () => {
	it("points at a static invitation page and carries the API token in the fragment", () => {
		const link = createInvitationLink(`/invite/${token}`, dashboard);
		expect(link?.href).toBe(invitationPage.href);
		expect(link?.search).toBe("");
		expect(getInvitationToken(link?.hash ?? "")).toBe(token);
	});

	it.each([
		"//other.invalid/invite/",
		"https://other.invalid/invite/",
		"/other/",
		"/invite//",
	])("rejects unexpected API link prefixes: %s", (prefix) => {
		expect(createInvitationLink(prefix + token, dashboard)).toBeUndefined();
	});

	it("rejects malformed tokens and API links with extra URL components", () => {
		expect(getInvitationToken("#bad")).toBeUndefined();
		expect(getInvitationToken(`#${token}/extra`)).toBeUndefined();
		expect(
			createInvitationLink(`/invite/${token}?next=x`, dashboard),
		).toBeUndefined();
		expect(
			createInvitationLink(`/invite/${token}#extra`, dashboard),
		).toBeUndefined();
	});

	it("preserves the invitation through sign-in with no token in the query", () => {
		const login = createInvitationLoginUrl(invitationPage);
		expect(login?.pathname).toBe("/app/index.html");
		expect(login?.search).toBe("");
		expect(login?.hash).toBe(`#invite=${token}`);
		expect(resolveLoginDestination(login ?? new URL(loginPage)).href).toBe(
			invitationPage.href,
		);
	});

	it("preserves safe conventional next destinations", () => {
		const login = new URL(loginPage);
		login.searchParams.set(
			"next",
			"/app/html/editor.html?projectId=17#section",
		);
		expect(resolveLoginDestination(login).href).toBe(
			"https://latex.invalid/app/html/editor.html?projectId=17#section",
		);
	});

	it("ignores malformed invitation fragments and cross-origin next destinations", () => {
		const login = new URL(loginPage);
		login.hash = "#invite=https://other.invalid";
		login.searchParams.set("next", "//other.invalid/session");
		expect(resolveLoginDestination(login).href).toBe(dashboard);
		expect(createInvitationLoginUrl(new URL(dashboard))).toBeUndefined();
	});
});
