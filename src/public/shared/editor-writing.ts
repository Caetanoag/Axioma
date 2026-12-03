export function indentLatexSelection(
	value: string,
	start: number,
	end: number,
	outdent: boolean,
) {
	if (!outdent && start === end)
		return { from: start, to: end, text: "  ", start: start + 2, end: end + 2 };

	const from = start === 0 ? 0 : value.lastIndexOf("\n", start - 1) + 1;
	const last = end > start && value[end - 1] === "\n" ? end - 1 : end;
	const newline = value.indexOf("\n", last);
	const to = newline < 0 ? value.length : newline;
	let offset = from;
	let nextStart = start;
	let nextEnd = end;
	const text = value
		.slice(from, to)
		.split("\n")
		.map((line) => {
			const removed = outdent
				? (line.match(/^(?:\t| {1,2})/)?.[0].length ?? 0)
				: 0;
			const change = (position: number): number => {
				if (outdent) return -Math.min(removed, Math.max(0, position - offset));
				return position >= offset ? 2 : 0;
			};
			nextStart += change(start);
			nextEnd += change(end);
			offset += line.length + 1;
			return outdent ? line.slice(removed) : `  ${line}`;
		})
		.join("\n");
	return { from, to, text, start: nextStart, end: nextEnd };
}

export function nextSnippetStop(
	index: number,
	length: number,
	backwards: boolean,
): number | undefined {
	const next = Math.max(0, index + (backwards ? -1 : 1));
	return next < length ? next : undefined;
}
