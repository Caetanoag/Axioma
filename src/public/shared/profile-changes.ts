export type ProfileDraft = { displayName: string; bio: string };

export class ProfileValidationError extends Error {
	constructor(
		public readonly field: keyof ProfileDraft,
		message: string,
	) {
		super(message);
	}
}

export const profileChanges = (
	saved: ProfileDraft,
	draft: ProfileDraft,
): { displayName?: string; bio?: string | null } => {
	const changes: { displayName?: string; bio?: string | null } = {};
	const displayName = draft.displayName.trim();

	if (displayName !== saved.displayName.trim()) {
		if (displayName.includes("\0"))
			throw new ProfileValidationError(
				"displayName",
				"Display name must not contain null characters.",
			);
		if (!/^[\s\S]{1,100}$/u.test(displayName))
			throw new ProfileValidationError(
				"displayName",
				"Display name must contain 1 to 100 characters.",
			);
		changes.displayName = displayName;
	}

	if (draft.bio !== saved.bio) {
		if (draft.bio.includes("\0"))
			throw new ProfileValidationError(
				"bio",
				"Bio must not contain null characters.",
			);
		changes.bio = draft.bio === "" ? null : draft.bio;
	}
	return changes;
};
