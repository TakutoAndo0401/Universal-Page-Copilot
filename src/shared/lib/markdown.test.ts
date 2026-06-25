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

	it("escapes angle brackets in dynamic text", () => {
		const markdown = formatResultAsMarkdown({
			snapshot: {
				...snapshot,
				title: "`cp` <src> <dest>",
			},
			envelope: {
				mode: "limited",
				unavailableSections: [],
				result: {
					title: "`cp` <src> <dest>",
					summary30sec: ["Use cp <src> <dest> when needed."],
					keyPoints: ["HTML <span> noise should not render as a tag."],
					targetReaders: [],
					skippableSections: [],
					terms: [],
					todos: [],
					technicalCautions: [],
					readingValueScore: 3,
				},
			},
		});

		expect(markdown).toContain("# `cp` &lt;src&gt; &lt;dest&gt;");
		expect(markdown).toContain(
			"- Use cp &lt;src&gt; &lt;dest&gt; when needed.",
		);
		expect(markdown).toContain(
			"- HTML &lt;span&gt; noise should not render as a tag.",
		);
	});

	it("omits removed secondary sections", () => {
		const markdown = formatResultAsMarkdown({
			snapshot,
			envelope: {
				mode: "full",
				unavailableSections: [],
				result: {
					title: "Example Post",
					summary30sec: ["One"],
					keyPoints: ["Point"],
					targetReaders: ["Frontend engineers"],
					skippableSections: ["Intro recap"],
					terms: [],
					todos: ["Verify release notes"],
					technicalCautions: ["Validate claims"],
					readingValueScore: 3,
				},
			},
		});

		expect(markdown).not.toContain("## Best For");
		expect(markdown).not.toContain("Frontend engineers");
		expect(markdown).not.toContain("## Technical Cautions");
		expect(markdown).not.toContain("Validate claims");
		expect(markdown).not.toContain("## Skippable Sections");
		expect(markdown).not.toContain("Intro recap");
		expect(markdown).not.toContain("## TODOs");
		expect(markdown).not.toContain("Verify release notes");
	});
});
