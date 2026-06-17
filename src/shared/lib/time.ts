export function estimateReadingMinutes(
	contentLength: number,
	charsPerMinute = 900,
): number {
	if (contentLength <= 0) {
		return 0;
	}

	return Math.max(1, Math.ceil(contentLength / charsPerMinute));
}
