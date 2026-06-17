import { afterEach, describe, expect, it, vi } from "vitest";

import type { PageSnapshot } from "../types/copilot";

import { checkBuiltInAIAvailability, runCopilotAnalysis } from "./ai";

const snapshot: PageSnapshot = {
	url: "https://example.com/post",
	title: "Example Post",
	metaDescription: "",
	h1: "Example Post",
	h2s: [],
	siteType: "generic",
	content: "This article explains a rollout plan and lists a few next steps.",
	contentLength: 64,
	estimatedReadingMinutes: 1,
	capturedAt: new Date().toISOString(),
};

afterEach(() => {
	vi.unstubAllGlobals();
});

describe("checkBuiltInAIAvailability", () => {
	it("returns unavailable when no API exists", async () => {
		expect((await checkBuiltInAIAvailability()).mode).toBe("unavailable");
	});
});

describe("runCopilotAnalysis", () => {
	it("returns limited mode when only summarizer exists", async () => {
		vi.stubGlobal("Summarizer", {
			availability: vi.fn().mockResolvedValue("readily"),
			create: vi.fn().mockResolvedValue({
				summarize: vi.fn().mockResolvedValue("One. Two. Three."),
				destroy: vi.fn(),
			}),
		});

		const result = await runCopilotAnalysis(snapshot);
		expect(result.mode).toBe("limited");
		expect(result.result.summary30sec.length).toBeGreaterThan(0);
		expect(result.unavailableSections).toContain("todos");
	});

	it("returns full mode when a language model exists", async () => {
		vi.stubGlobal("LanguageModel", {
			availability: vi.fn().mockResolvedValue("readily"),
			create: vi.fn().mockResolvedValue({
				prompt: vi.fn().mockResolvedValue(
					JSON.stringify({
						title: "Example Post",
						summary30sec: ["A"],
						keyPoints: ["B"],
						targetReaders: ["C"],
						skippableSections: ["D"],
						terms: [
							{ term: "Rollout", explanation: "A staged release process." },
						],
						todos: ["Verify"],
						technicalCautions: ["Validate claims"],
						readingValueScore: 4,
					}),
				),
				destroy: vi.fn(),
			}),
		});

		const result = await runCopilotAnalysis(snapshot);
		expect(result.mode).toBe("full");
		expect(result.result.terms[0]?.term).toBe("Rollout");
	});
});
