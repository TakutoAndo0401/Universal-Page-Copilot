export type ArticleChunk = {
	id: string;
	text: string;
	characterCount: number;
};

type BatchOptions = {
	maxCharacters: number;
	maxChunks: number;
};

function splitOversizedParagraph(
	paragraph: string,
	maxCharacters: number,
): string[] {
	if (paragraph.length <= maxCharacters) {
		return [paragraph];
	}

	const slices: string[] = [];
	let offset = 0;
	while (offset < paragraph.length) {
		slices.push(paragraph.slice(offset, offset + maxCharacters).trim());
		offset += maxCharacters;
	}
	return slices.filter(Boolean);
}

export function chunkArticleContent(
	content: string,
	maxCharacters = 2400,
): ArticleChunk[] {
	const paragraphs = content
		.split(/\n{2,}/u)
		.map((paragraph) => paragraph.trim())
		.filter(Boolean)
		.flatMap((paragraph) => splitOversizedParagraph(paragraph, maxCharacters));

	const chunks: ArticleChunk[] = [];
	let buffer = "";

	for (const paragraph of paragraphs) {
		const candidate = buffer ? `${buffer}\n\n${paragraph}` : paragraph;
		if (candidate.length <= maxCharacters) {
			buffer = candidate;
			continue;
		}

		if (buffer) {
			chunks.push({
				id: `chunk-${chunks.length + 1}`,
				text: buffer,
				characterCount: buffer.length,
			});
		}
		buffer = paragraph;
	}

	if (buffer) {
		chunks.push({
			id: `chunk-${chunks.length + 1}`,
			text: buffer,
			characterCount: buffer.length,
		});
	}

	return chunks.length > 0
		? chunks
		: [
				{
					id: "chunk-1",
					text: content.trim(),
					characterCount: content.trim().length,
				},
			].filter((chunk) => chunk.text.length > 0);
}

export function pickNextChunkBatch(
	chunks: ArticleChunk[],
	startIndex: number,
	options: BatchOptions,
): ArticleChunk[] {
	const batch: ArticleChunk[] = [];
	let totalCharacters = 0;

	for (let index = startIndex; index < chunks.length; index += 1) {
		if (batch.length >= options.maxChunks) {
			break;
		}

		const chunk = chunks[index];
		if (!chunk) {
			break;
		}

		batch.push(chunk);
		totalCharacters += chunk.characterCount;
		if (totalCharacters >= options.maxCharacters) {
			break;
		}
	}

	return batch;
}
