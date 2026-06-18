import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { runCopilotAnalysis } = vi.hoisted(() => ({
	runCopilotAnalysis: vi.fn(),
}));
const { runCopilotAnalysisStep } = vi.hoisted(() => ({
	runCopilotAnalysisStep: vi.fn(),
}));

vi.mock("../../../shared/lib/ai", () => ({
	checkBuiltInAIAvailability: vi.fn().mockResolvedValue({
		mode: "full",
		reason: "LanguageModel available",
		ready: true,
		needsDownload: false,
	}),
	runCopilotAnalysis,
	runCopilotAnalysisStep,
}));

vi.mock("../../../entities/history/model/history-storage", () => ({
	loadHistory: vi.fn().mockResolvedValue([]),
	saveHistoryRecord: vi.fn().mockResolvedValue([]),
}));

vi.mock("../../../features/copy-markdown/model/copy-markdown", () => ({
	copyAnalysisMarkdown: vi.fn().mockResolvedValue(""),
}));

vi.mock("../../../shared/lib/chrome", () => ({
	AUTO_OPEN_STORAGE_KEY: "settings:autoOpen",
	THEME_STORAGE_KEY: "settings:theme",
	getFromStorage: vi.fn(),
	setInStorage: vi.fn(),
}));

import type { PageSnapshot } from "../../../shared/types/copilot";

import { useCopilotStore } from "./use-copilot-store";

const snapshot: PageSnapshot = {
	url: "https://example.com/post",
	title: "Example Post",
	metaDescription: "",
	h1: "Example Post",
	h2s: [],
	siteType: "generic",
	content: "Example content",
	contentLength: 15,
	estimatedReadingMinutes: 1,
	capturedAt: new Date().toISOString(),
};

describe("useCopilotStore.analyze", () => {
	beforeEach(() => {
		runCopilotAnalysis.mockReset();
		runCopilotAnalysisStep.mockReset();
		useCopilotStore.setState({
			snapshot,
			availability: null,
			progress: { phase: "idle", message: "Ready" },
			result: null,
			history: [],
			query: "",
			error: null,
			theme: "light",
			autoOpen: false,
			themeTarget: null,
		});
	});

	afterEach(() => {
		vi.clearAllMocks();
	});

	it("keeps structured diagnostics when analysis fails", async () => {
		runCopilotAnalysis.mockResolvedValue({
			mode: "limited",
			unavailableSections: [
				"targetReaders",
				"skippableSections",
				"terms",
				"todos",
				"technicalCautions",
			],
			warning: "Structured generation failed.",
			result: {
				title: "Example Post",
				summary30sec: ["Fallback summary"],
				keyPoints: ["Fallback point"],
				targetReaders: [],
				skippableSections: [],
				terms: [],
				todos: [],
				technicalCautions: [],
				readingValueScore: 3,
			},
		});
		runCopilotAnalysisStep.mockRejectedValue(
			Object.assign(
				new Error("Prompt API input exceeded the session context window."),
				{
					details: [
						"API: Prompt API (LanguageModel)",
						"Error name: QuotaExceededError",
						"Requested tokens: 42000",
						"Context window tokens: 32768",
					],
				},
			),
		);

		await useCopilotStore.getState().analyze();

		expect(useCopilotStore.getState().error).toBeNull();
		expect(useCopilotStore.getState().result?.mode).toBe("limited");
		expect(useCopilotStore.getState().result?.result.summary30sec).toEqual([
			"Fallback summary",
		]);
		expect(runCopilotAnalysis).toHaveBeenCalledWith(snapshot);
	});
});
