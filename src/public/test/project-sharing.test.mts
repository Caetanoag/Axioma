import { describe, expect, test } from "bun:test";
import {
	isProjectAccountId,
	projectGrantExpired,
	projectMemberExpiration,
} from "../shared/project-sharing";

describe("project sharing", () => {
	test("accepts only positive database account IDs without rounding large IDs", () => {
		expect(isProjectAccountId("1")).toBe(true);
		expect(isProjectAccountId("9223372036854775807")).toBe(true);
		for (const value of ["", "0", "01", "-1", "1e2", "9223372036854775808"])
			expect(isProjectAccountId(value)).toBe(false);
	});

	test("omits unchanged expiry and distinguishes a cleared expiry on edit", () => {
		const keep = projectMemberExpiration("keep", "", true);
		const clear = projectMemberExpiration("none", "", true);
		const newGrant = projectMemberExpiration("none", "", false);
		expect(JSON.stringify({ expiresAt: keep })).toBe("{}");
		expect(JSON.stringify({ expiresAt: clear })).toBe('{"expiresAt":null}');
		expect(JSON.stringify({ expiresAt: newGrant })).toBe("{}");
	});

	test("converts a future local datetime to the ISO value sent to the API", () => {
		const value = "2032-08-17T14:35";
		const timestamp = new Date(value);
		expect(
			projectMemberExpiration("date", value, false, timestamp.getTime() - 1),
		).toBe(timestamp.toISOString());
	});

	test("rejects missing, invalid and non-future datetimes", () => {
		for (const value of ["", "2032-02-31T09:00", "2032-08-17T24:01"])
			expect(() => projectMemberExpiration("date", value, true, 0)).toThrow(
				"Enter a valid expiration date and time.",
			);

		const value = "2032-08-17T14:35";
		expect(() =>
			projectMemberExpiration("date", value, true, new Date(value).getTime()),
		).toThrow("Expiration must be in the future.");
	});

	test("distinguishes unlimited, active and expired grants", () => {
		const boundary = Date.parse("2032-08-17T14:35:00Z");
		expect(projectGrantExpired(null, boundary)).toBe(false);
		expect(projectGrantExpired("2032-08-17T14:35:01Z", boundary)).toBe(false);
		expect(projectGrantExpired("2032-08-17T14:35:00Z", boundary)).toBe(true);
		expect(projectGrantExpired("2032-08-17T14:34:59Z", boundary)).toBe(true);
	});
});
