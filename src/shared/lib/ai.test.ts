import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { PageSnapshot } from "../types/copilot";

const litertMocks = vi.hoisted(() => ({
	checkLiteRtAvailability: vi.fn(),
	promptWithLiteRt: vi.fn(),
}));

vi.mock("./litert-lm", () => litertMocks);

import { checkLiteRtAvailability, runCopilotAnalysis } from "./ai";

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

const fullAvailability = {
	mode: "full" as const,
	reason: "LiteRT-LM is ready",
	ready: true,
	needsDownload: true,
};

function chunkNote(overrides: Record<string, unknown> = {}) {
	return JSON.stringify({
		heading: "Example Post",
		facts: ["A"],
		entities: ["Rollout"],
		cautions: ["Validate claims"],
		snippets: ["This article explains a rollout plan."],
		...overrides,
	});
}

function aggregateResult(overrides: Record<string, unknown> = {}) {
	return JSON.stringify({
		title: "Example Post",
		summary30sec: [{ text: "A", noteIds: ["chunk-1"] }],
		keyPoints: [{ text: "B", noteIds: ["chunk-1"] }],
		targetReaders: [],
		skippableSections: [],
		terms: [
			{
				term: "Rollout",
				explanation: "A staged release process.",
				noteIds: ["chunk-1"],
			},
		],
		todos: [],
		technicalCautions: [],
		readingValueScore: 4,
		...overrides,
	});
}

describe("checkLiteRtAvailability", () => {
	beforeEach(() => {
		litertMocks.checkLiteRtAvailability.mockResolvedValue(fullAvailability);
	});

	afterEach(() => {
		vi.clearAllMocks();
	});

	it("delegates availability checks to LiteRT-LM", async () => {
		expect(await checkLiteRtAvailability()).toEqual(fullAvailability);
		expect(litertMocks.checkLiteRtAvailability).toHaveBeenCalledOnce();
	});
});

describe("runCopilotAnalysis", () => {
	beforeEach(() => {
		litertMocks.checkLiteRtAvailability.mockResolvedValue(fullAvailability);
	});

	afterEach(() => {
		vi.clearAllMocks();
	});

	it("keeps structured analysis and evidence on LiteRT-LM", async () => {
		litertMocks.promptWithLiteRt
			.mockResolvedValueOnce(chunkNote())
			.mockResolvedValueOnce(aggregateResult());

		const result = await runCopilotAnalysis(snapshot);

		expect(result.mode).toBe("full");
		expect(result.result.terms[0]?.term).toBe("Rollout");
		expect(result.evidence?.summary30sec[0]?.evidence[0]?.excerpt).toContain(
			"rollout plan",
		);
		expect(litertMocks.promptWithLiteRt).toHaveBeenCalledTimes(2);
		expect(litertMocks.promptWithLiteRt.mock.calls[0]?.[0]).toContain(
			"grounded notes",
		);
		expect(litertMocks.promptWithLiteRt.mock.calls[1]?.[0]).toContain(
			"Every returned item must cite one or more noteIds",
		);
	});

	it("repairs invalid JSON through the LiteRT-LM adapter", async () => {
		litertMocks.promptWithLiteRt
			.mockResolvedValueOnce("not json")
			.mockResolvedValueOnce(chunkNote({ facts: ["Recovered"] }))
			.mockResolvedValueOnce(aggregateResult({ summary30sec: [] }));

		const result = await runCopilotAnalysis(snapshot);

		expect(result.mode).toBe("full");
		expect(result.result.summary30sec).toEqual([]);
		expect(litertMocks.promptWithLiteRt).toHaveBeenCalledTimes(3);
		expect(litertMocks.promptWithLiteRt.mock.calls[1]?.[0]).toContain(
			"Your previous response was not valid JSON",
		);
	});

	it("falls back to a local limited result when LiteRT-LM fails", async () => {
		litertMocks.promptWithLiteRt.mockRejectedValue(
			new Error("WebGPU device lost"),
		);

		const result = await runCopilotAnalysis(snapshot);

		expect(result.mode).toBe("limited");
		expect(result.warning).toContain("LiteRT-LM");
		expect(result.result.summary30sec.length).toBeGreaterThan(0);
	});

	it("returns unavailable without prompting when WebGPU is unavailable", async () => {
		litertMocks.checkLiteRtAvailability.mockResolvedValue({
			mode: "unavailable",
			reason: "WebGPU is unavailable. LiteRT-LM requires WebGPU.",
			ready: false,
			needsDownload: false,
		});

		const result = await runCopilotAnalysis(snapshot);

		expect(result.mode).toBe("unavailable");
		expect(result.warning).toContain("WebGPU");
		expect(litertMocks.promptWithLiteRt).not.toHaveBeenCalled();
	});
});
