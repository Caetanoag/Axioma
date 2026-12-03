import { expect, test } from "bun:test";
import { invitationState } from "../shared/workspace-invitation-state";

const now = Date.parse("2026-12-01T12:00:00Z");

test("accepted invitations stay accepted after their expiration date", () => {
	expect(
		invitationState(
			{
				accepted_at: "2026-11-29T10:00:00Z",
				expires_at: "2026-11-30T00:00:00Z",
			},
			now,
		),
	).toBe("Accepted");
});

test("unaccepted invitations are pending strictly before expiration", () => {
	expect(
		invitationState(
			{ accepted_at: null, expires_at: "2026-12-01T12:00:01Z" },
			now,
		),
	).toBe("Pending");
	expect(
		invitationState(
			{ accepted_at: null, expires_at: "2026-12-01T12:00:00Z" },
			now,
		),
	).toBe("Expired");
	expect(
		invitationState(
			{ accepted_at: null, expires_at: "2026-12-01T11:59:59Z" },
			now,
		),
	).toBe("Expired");
});
