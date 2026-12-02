import { z } from "zod";
import { ValidationError } from "../../lib/errors";

export const putTagsSchema = z.strictObject({
	tags: z
		.array(
			z.strictObject({
				title: z.string().trim().min(1).max(50),
			}),
		)
		.max(20),
});

export type PutTagsInput = z.infer<typeof putTagsSchema>;

export const getTagTitles = (input: PutTagsInput): string[] => {
	const titles = input.tags.map((tag) => tag.title.trim());
	const seen = new Set<string>();
	for (const title of titles) {
		const key = title.toLowerCase();
		if (seen.has(key)) {
			throw new ValidationError([
				{
					code: "custom",
					message: "Duplicate tag titles are not allowed",
					path: ["tags"],
				},
			]);
		}
		seen.add(key);
	}
	return titles;
};
