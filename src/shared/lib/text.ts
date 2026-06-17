const WHITESPACE_PATTERN = /[^\S\r\n]+/g;
const MULTI_LINE_PATTERN = /\n{3,}/g;

export function normalizePageText(input: string, maxLength = 16000): string {
	return input
		.replace(/\r/g, "")
		.replace(WHITESPACE_PATTERN, " ")
		.replace(/\n[ \t]+/g, "\n")
		.replace(/[ \t]+\n/g, "\n")
		.replace(MULTI_LINE_PATTERN, "\n\n")
		.trim()
		.slice(0, maxLength);
}

export function cleanTextList(values: string[]): string[] {
	return values.map((value) => normalizePageText(value, 500)).filter(Boolean);
}
