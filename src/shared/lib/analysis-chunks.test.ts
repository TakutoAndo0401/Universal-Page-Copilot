import { describe, expect, it } from "vitest";

import { chunkArticleContent, pickNextChunkBatch } from "./analysis-chunks";

describe("chunkArticleContent", () => {
	it("splits long content on paragraph boundaries", () => {
		const content = [
			"Intro paragraph.",
			"",
			"Second paragraph with more detail.".repeat(20),
			"",
			"Third paragraph with a closing section.".repeat(20),
		].join("\n");

		const chunks = chunkArticleContent(content, 500);

		expect(chunks.length).toBeGreaterThan(1);
		expect(chunks[0]?.text).toContain("Intro paragraph.");
		expect(chunks.every((chunk) => chunk.text.length <= 500)).toBe(true);
	});
});

describe("pickNextChunkBatch", () => {
	it("returns a bounded chunk window for progressive analysis", () => {
		const chunks = [
			{ id: "chunk-1", text: "a".repeat(800), characterCount: 800 },
			{ id: "chunk-2", text: "b".repeat(1200), characterCount: 1200 },
			{ id: "chunk-3", text: "c".repeat(2200), characterCount: 2200 },
			{ id: "chunk-4", text: "d".repeat(1800), characterCount: 1800 },
		];

		const batch = pickNextChunkBatch(chunks, 1, {
			maxCharacters: 2500,
			maxChunks: 2,
		});

		expect(batch.map((chunk) => chunk.id)).toEqual(["chunk-2", "chunk-3"]);
	});
});
