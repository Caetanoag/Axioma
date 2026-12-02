import { NotFoundError } from "../../lib/errors";
import {
	findUserById,
	type UserProfile,
	updateUserProfile,
} from "./users.repository";
import type { UpdateProfileInput } from "./users.schemas";

export const getUserById = async (id: number): Promise<UserProfile> => {
	const user = await findUserById(id);
	if (!user) throw new NotFoundError(`User with id ${id} not found`);
	return user;
};

export const updateProfile = async (
	id: number,
	input: UpdateProfileInput,
): Promise<UserProfile> => {
	const user = await updateUserProfile(id, input);
	if (!user) throw new NotFoundError(`User with id ${id} not found`);
	return user;
};
