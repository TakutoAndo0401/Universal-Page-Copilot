import { describe, expect, it } from "vitest";

import type { CopilotAnalysisEnvelope, PageSnapshot } from "../types/copilot";

import { formatResultAsMarkdown } from "./markdown";

const snapshot: PageSnapshot = {
	url: "https://example.com/post",
	title: "Example Post",
	metaDescription: "",
	h1: "Example Post",
	h2s: [],
	siteType: "generic",
	content: "Body",
	contentLength: 4,
	estimatedReadingMinutes: 1,
	capturedAt: new Date().toISOString(),
};

describe("formatResultAsMarkdown", () => {
	it("omits unavailable sections in limited mode", () => {
		const envelope: CopilotAnalysisEnvelope = {
			mode: "limited",
			unavailableSections: ["TODOs", "Technical Cautions"],
			result: {
				title: "Example Post",
				summary30sec: ["One", "Two"],
				keyPoints: ["Point"],
				targetReaders: [],
				skippableSections: [],
				terms: [],
				todos: [],
				technicalCautions: [],
				readingValueScore: 4,
			},
			warning: "Limited mode",
		};

		const markdown = formatResultAsMarkdown({ envelope, snapshot });
		expect(markdown).toContain("30-Second Summary");
		expect(markdown).not.toContain("## TODOs");
		expect(markdown).not.toContain("## Technical Cautions");
	});
});
