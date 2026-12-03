type InvitationDates = {
	accepted_at: string | null;
	expires_at: string;
};

export const invitationState = (
	invitation: InvitationDates,
	now = Date.now(),
) => {
	if (invitation.accepted_at !== null) return "Accepted";
	return Date.parse(invitation.expires_at) > now ? "Pending" : "Expired";
};
