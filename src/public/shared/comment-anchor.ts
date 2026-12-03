export const commentAnchor = (text: string, cursorOffset: number) => {
	let lineNumber = 1;
	let lineCount = 1;
	for (
		let newline = text.indexOf("\n");
		newline !== -1;
		newline = text.indexOf("\n", newline + 1)
	) {
		lineCount++;
		if (newline < cursorOffset) lineNumber++;
	}
	return { lineNumber, lineCount };
};
