import { afterEach, describe, expect, it, vi } from "vitest";

import type { PageSnapshot } from "../types/copilot";

import {
	checkBuiltInAIAvailability,
	runCopilotAnalysis,
	runCopilotAnalysisStep,
} from "./ai";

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

	it("treats current LanguageModel availability values as ready", async () => {
		const availability = vi.fn().mockResolvedValue("available");

		vi.stubGlobal("LanguageModel", {
			availability,
			create: vi.fn(),
		});

		const result = await checkBuiltInAIAvailability();

		expect(result).toEqual(
			expect.objectContaining({
				mode: "full",
				ready: true,
				needsDownload: false,
			}),
		);
		expect(availability).toHaveBeenCalledWith({
			expectedInputs: [{ type: "text", languages: ["en", "ja"] }],
			expectedOutputs: [{ type: "text", languages: ["ja"] }],
		});
	});

	it("falls back to limited mode when LanguageModel is unavailable", async () => {
		vi.stubGlobal("LanguageModel", {
			availability: vi.fn().mockResolvedValue("unavailable"),
			create: vi.fn(),
		});
		vi.stubGlobal("Summarizer", {
			availability: vi.fn().mockResolvedValue("available"),
			create: vi.fn(),
		});

		const result = await checkBuiltInAIAvailability();

		expect(result).toEqual(
			expect.objectContaining({
				mode: "limited",
				ready: true,
				needsDownload: false,
			}),
		);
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
		const prompt = vi
			.fn()
			.mockResolvedValueOnce(
				JSON.stringify({
					heading: "Example Post",
					facts: ["A"],
					entities: ["Rollout"],
					cautions: ["Validate claims"],
					snippets: ["This article explains a rollout plan."],
				}),
			)
			.mockResolvedValueOnce(
				JSON.stringify({
					title: "Example Post",
					summary30sec: [{ text: "A", noteIds: ["chunk-1"] }],
					keyPoints: [{ text: "B", noteIds: ["chunk-1"] }],
					targetReaders: [{ text: "C", noteIds: ["chunk-1"] }],
					skippableSections: [{ text: "D", noteIds: ["chunk-1"] }],
					terms: [
						{
							term: "Rollout",
							explanation: "A staged release process.",
							noteIds: ["chunk-1"],
						},
					],
					todos: [{ text: "Verify", noteIds: ["chunk-1"] }],
					technicalCautions: [
						{ text: "Validate claims", noteIds: ["chunk-1"] },
					],
					readingValueScore: 4,
				}),
			);
		const create = vi.fn().mockResolvedValue({
			prompt,
			destroy: vi.fn(),
		});

		vi.stubGlobal("LanguageModel", {
			availability: vi.fn().mockResolvedValue("readily"),
			create,
		});

		const result = await runCopilotAnalysis(snapshot);
		expect(result.mode).toBe("full");
		expect(result.result.terms[0]?.term).toBe("Rollout");
		expect(result.evidence?.summary30sec[0]?.evidence[0]?.excerpt).toContain(
			"rollout plan",
		);
		expect(prompt).toHaveBeenNthCalledWith(
			1,
			expect.any(String),
			expect.objectContaining({
				responseConstraint: expect.objectContaining({
					type: "object",
					required: ["heading", "facts", "entities", "cautions", "snippets"],
				}),
			}),
		);
		expect(prompt).toHaveBeenNthCalledWith(
			2,
			expect.any(String),
			expect.objectContaining({
				responseConstraint: expect.objectContaining({
					type: "object",
					required: [
						"title",
						"summary30sec",
						"keyPoints",
						"targetReaders",
						"skippableSections",
						"terms",
						"todos",
						"technicalCautions",
						"readingValueScore",
					],
				}),
			}),
		);
		expect(prompt.mock.calls[1]?.[0]).toContain(
			'For "terms", include only specialized or potentially unfamiliar terms from the page.',
		);
		expect(prompt.mock.calls[1]?.[0]).toContain(
			'Each "explanation" must define what the term means in plain Japanese.',
		);
		expect(prompt.mock.calls[1]?.[0]).toContain(
			'Set "targetReaders", "skippableSections", "todos", and "technicalCautions" to empty arrays.',
		);
		expect(prompt.mock.calls[1]?.[0]).toContain(
			'"summary30sec" should be 1-3 concise Japanese sentences.',
		);
		expect(prompt.mock.calls[1]?.[0]).toContain(
			'"keyPoints" should be concrete takeaways with a clear subject and outcome.',
		);
		expect(create).toHaveBeenCalledWith(
			expect.objectContaining({
				expectedInputs: [{ type: "text", languages: ["en", "ja"] }],
				expectedOutputs: [{ type: "text", languages: ["ja"] }],
			}),
		);
	});

	it("retries without responseConstraint when Prompt API rejects structured output options", async () => {
		const prompt = vi
			.fn()
			.mockRejectedValueOnce(
				Object.assign(
					new Error(
						"The request is invalid - the input or options could not be processed.",
					),
					{ name: "NotSupportedError" },
				),
			)
			.mockResolvedValueOnce(
				JSON.stringify({
					heading: "Example Post",
					facts: ["A"],
					entities: [],
					cautions: [],
					snippets: ["This article explains a rollout plan."],
				}),
			)
			.mockResolvedValueOnce(
				JSON.stringify({
					title: "Example Post",
					summary30sec: [{ text: "Recovered summary", noteIds: ["chunk-1"] }],
					keyPoints: [],
					targetReaders: [],
					skippableSections: [],
					terms: [],
					todos: [],
					technicalCautions: [],
					readingValueScore: 3,
				}),
			);

		vi.stubGlobal("LanguageModel", {
			availability: vi.fn().mockResolvedValue("available"),
			create: vi.fn().mockResolvedValue({
				prompt,
				destroy: vi.fn(),
			}),
		});

		const result = await runCopilotAnalysis(snapshot);

		expect(result.mode).toBe("full");
		expect(result.result.summary30sec[0]).toBe("Recovered summary");
		expect(prompt).toHaveBeenNthCalledWith(
			1,
			expect.any(String),
			expect.objectContaining({
				responseConstraint: expect.objectContaining({ type: "object" }),
			}),
		);
		expect(prompt).toHaveBeenNthCalledWith(2, expect.any(String));
	});

	it("clamps reading value score when the model returns a score above five", async () => {
		vi.stubGlobal("LanguageModel", {
			availability: vi.fn().mockResolvedValue("available"),
			create: vi.fn().mockResolvedValue({
				prompt: vi
					.fn()
					.mockResolvedValueOnce(
						JSON.stringify({
							heading: "Example Post",
							facts: ["A"],
							entities: [],
							cautions: [],
							snippets: ["A"],
						}),
					)
					.mockResolvedValueOnce(
						JSON.stringify({
							title: "Example Post",
							summary30sec: [{ text: "A", noteIds: ["chunk-1"] }],
							keyPoints: [{ text: "B", noteIds: ["chunk-1"] }],
							targetReaders: [{ text: "C", noteIds: ["chunk-1"] }],
							skippableSections: [{ text: "D", noteIds: ["chunk-1"] }],
							terms: [],
							todos: [{ text: "Verify", noteIds: ["chunk-1"] }],
							technicalCautions: [
								{ text: "Validate claims", noteIds: ["chunk-1"] },
							],
							readingValueScore: 7,
						}),
					),
				destroy: vi.fn(),
			}),
		});

		const result = await runCopilotAnalysis(snapshot);

		expect(result.mode).toBe("full");
		expect(result.result.readingValueScore).toBe(5);
	});

	it("falls back to limited mode when prompt input exceeds the context window", async () => {
		vi.stubGlobal("LanguageModel", {
			availability: vi.fn().mockResolvedValue("available"),
			create: vi.fn().mockResolvedValue({
				prompt: vi.fn().mockRejectedValue(
					Object.assign(new Error("The input is too large."), {
						name: "QuotaExceededError",
						requested: 42000,
						contextWindow: 32768,
					}),
				),
				destroy: vi.fn(),
			}),
		});
		vi.stubGlobal("Summarizer", {
			availability: vi.fn().mockResolvedValue("unavailable"),
			create: vi.fn(),
		});

		const result = await runCopilotAnalysis(snapshot);

		expect(result.mode).toBe("limited");
		expect(result.result.summary30sec.length).toBeGreaterThan(0);
		expect(result.warning).toContain(
			"Structured generation failed (Prompt API input exceeded the session context window.)",
		);
		expect(result.warning).toContain(
			"Built-in summarizer is unavailable, so this result uses a local heuristic summary instead of AI generation.",
		);
	});

	it("supports progressive coverage expansion for long pages", async () => {
		const longSnapshot: PageSnapshot = {
			...snapshot,
			content: [
				`Section 1:\n${"alpha ".repeat(200)}`,
				`Section 2:\n${"beta ".repeat(200)}`,
				`Section 3:\n${"gamma ".repeat(200)}`,
				`Section 4:\n${"delta ".repeat(200)}`,
			].join("\n\n"),
			contentLength: 0,
		};
		longSnapshot.contentLength = longSnapshot.content.length;

		const prompt = vi
			.fn()
			.mockResolvedValueOnce(
				JSON.stringify({
					heading: "Section 1",
					facts: ["Alpha fact"],
					entities: [],
					cautions: [],
					snippets: ["alpha"],
				}),
			)
			.mockResolvedValueOnce(
				JSON.stringify({
					heading: "Section 2",
					facts: ["Beta fact"],
					entities: [],
					cautions: [],
					snippets: ["beta"],
				}),
			)
			.mockResolvedValueOnce(
				JSON.stringify({
					title: "Example Post",
					summary30sec: [{ text: "Alpha summary", noteIds: ["chunk-1"] }],
					keyPoints: [{ text: "Beta point", noteIds: ["chunk-2"] }],
					targetReaders: [],
					skippableSections: [],
					terms: [],
					todos: [],
					technicalCautions: [],
					readingValueScore: 3,
				}),
			)
			.mockResolvedValueOnce(
				JSON.stringify({
					heading: "Section 3",
					facts: ["Gamma fact"],
					entities: [],
					cautions: [],
					snippets: ["gamma"],
				}),
			)
			.mockResolvedValueOnce(
				JSON.stringify({
					heading: "Section 4",
					facts: ["Delta fact"],
					entities: [],
					cautions: [],
					snippets: ["delta"],
				}),
			)
			.mockResolvedValueOnce(
				JSON.stringify({
					title: "Example Post",
					summary30sec: [{ text: "Expanded summary", noteIds: ["chunk-3"] }],
					keyPoints: [{ text: "Delta point", noteIds: ["chunk-4"] }],
					targetReaders: [],
					skippableSections: [],
					terms: [],
					todos: [],
					technicalCautions: [],
					readingValueScore: 4,
				}),
			);

		vi.stubGlobal("LanguageModel", {
			availability: vi.fn().mockResolvedValue("available"),
			create: vi.fn().mockResolvedValue({
				prompt,
				destroy: vi.fn(),
			}),
		});

		const firstPass = await runCopilotAnalysisStep(longSnapshot);
		expect(firstPass.envelope.coverage?.hasMore).toBe(true);
		expect(firstPass.envelope.coverage?.analyzedChunkCount).toBe(2);

		const secondPass = await runCopilotAnalysisStep(
			longSnapshot,
			firstPass.cursor,
		);
		expect(secondPass.envelope.coverage?.hasMore).toBe(false);
		expect(secondPass.envelope.coverage?.analyzedChunkCount).toBe(
			secondPass.envelope.coverage?.totalChunkCount,
		);
		expect(secondPass.envelope.result.summary30sec[0]).toBe("Expanded summary");
	});

	it("falls back to limited mode when step analysis cannot recover valid json but summarizer is available", async () => {
		vi.stubGlobal("LanguageModel", {
			availability: vi.fn().mockResolvedValue("available"),
			create: vi.fn().mockResolvedValue({
				prompt: vi
					.fn()
					.mockResolvedValueOnce(
						"CPU backendFastest inferenceTopK: 3, Temp: 1User: You are extracting grounded notes from one chunk of a web page.",
					)
					.mockResolvedValueOnce(
						"CPU backendFastest inferenceTopK: 3, Temp: 1User: Your previous response was not valid JSON. Extract the single valid JSON object or array from the text below.",
					)
					.mockResolvedValueOnce(
						"CPU backendFastest inferenceTopK: 3, Temp: 1User: Your previous answer was not valid JSON. Answer the original task again. Return strict JSON only.",
					),
				destroy: vi.fn(),
			}),
		});
		vi.stubGlobal("Summarizer", {
			availability: vi.fn().mockResolvedValue("available"),
			create: vi.fn().mockResolvedValue({
				summarize: vi
					.fn()
					.mockResolvedValue("Recovered limited summary. Key point."),
				destroy: vi.fn(),
			}),
		});

		const result = await runCopilotAnalysisStep(snapshot);

		expect(result.envelope.mode).toBe("limited");
		expect(result.envelope.result.summary30sec[0]).toContain(
			"Recovered limited summary",
		);
		expect(result.envelope.warning).toContain("Structured generation failed");
	});

	it("falls back to local limited mode when neither prompt json nor summarizer are available", async () => {
		vi.stubGlobal("LanguageModel", {
			availability: vi.fn().mockResolvedValue("available"),
			create: vi.fn().mockResolvedValue({
				prompt: vi
					.fn()
					.mockResolvedValueOnce(
						"CPU backendFastest inferenceTopK: 3, Temp: 1User: You are extracting grounded notes from one chunk of a web page.",
					)
					.mockResolvedValueOnce(
						"CPU backendFastest inferenceTopK: 3, Temp: 1User: Your previous response was not valid JSON. Extract the single valid JSON object or array from the text below.",
					)
					.mockResolvedValueOnce(
						"CPU backendFastest inferenceTopK: 3, Temp: 1User: Your previous answer was not valid JSON. Answer the original task again. Return strict JSON only.",
					),
				destroy: vi.fn(),
			}),
		});
		vi.stubGlobal("Summarizer", {
			availability: vi.fn().mockResolvedValue("unavailable"),
			create: vi.fn(),
		});

		const result = await runCopilotAnalysisStep(snapshot);

		expect(result.envelope.mode).toBe("limited");
		expect(result.envelope.result.summary30sec.length).toBeGreaterThan(0);
		expect(result.envelope.result.keyPoints.length).toBeGreaterThan(0);
		expect(result.envelope.warning).toContain("Structured generation failed");
		expect(result.envelope.warning).toContain(
			"Built-in summarizer is unavailable",
		);
	});

	it("falls back to local limited mode when prompt json and summarizer generation both fail", async () => {
		vi.stubGlobal("LanguageModel", {
			availability: vi.fn().mockResolvedValue("available"),
			create: vi.fn().mockResolvedValue({
				prompt: vi
					.fn()
					.mockResolvedValueOnce(
						"CPU backendFastest inferenceTopK: 3, Temp: 1User: You are extracting grounded notes from one chunk of a web page.",
					)
					.mockResolvedValueOnce(
						"CPU backendFastest inferenceTopK: 3, Temp: 1User: Your previous response was not valid JSON.",
					)
					.mockResolvedValueOnce(
						"CPU backendFastest inferenceTopK: 3, Temp: 1User: Your previous answer was not valid JSON.",
					),
				destroy: vi.fn(),
			}),
		});
		vi.stubGlobal("Summarizer", {
			availability: vi.fn().mockResolvedValue("available"),
			create: vi.fn().mockResolvedValue({
				summarize: vi.fn().mockRejectedValue(new Error("Summarizer failed")),
				destroy: vi.fn(),
			}),
		});

		const result = await runCopilotAnalysisStep(snapshot);

		expect(result.envelope.mode).toBe("limited");
		expect(result.envelope.result.summary30sec.length).toBeGreaterThan(0);
		expect(result.envelope.warning).toContain("Structured generation failed");
		expect(result.envelope.warning).toContain(
			"Built-in summarizer failed, so this result uses a local heuristic summary instead of AI generation.",
		);
	});

	it("repairs non-json model output before failing", async () => {
		const create = vi
			.fn()
			.mockResolvedValueOnce({
				prompt: vi
					.fn()
					.mockResolvedValueOnce("CPU backend selected.")
					.mockResolvedValueOnce(
						JSON.stringify({
							heading: "Example Post",
							facts: ["A"],
							entities: [],
							cautions: [],
							snippets: ["This article explains a rollout plan."],
						}),
					),
				destroy: vi.fn(),
			})
			.mockResolvedValueOnce({
				prompt: vi.fn().mockResolvedValueOnce(
					JSON.stringify({
						title: "Example Post",
						summary30sec: [{ text: "Recovered summary", noteIds: ["chunk-1"] }],
						keyPoints: [],
						targetReaders: [],
						skippableSections: [],
						terms: [],
						todos: [],
						technicalCautions: [],
						readingValueScore: 3,
					}),
				),
				destroy: vi.fn(),
			});

		vi.stubGlobal("LanguageModel", {
			availability: vi.fn().mockResolvedValue("available"),
			create,
		});

		const result = await runCopilotAnalysis(snapshot);

		expect(result.result.summary30sec[0]).toBe("Recovered summary");
		expect(create).toHaveBeenCalledTimes(2);
	});

	it("extracts the final valid json object when prompt output includes echoed schema text", async () => {
		const pollutedChunkResponse = `CPU backendFastest inferenceTopK: 3, Temp: 1User: Return strict JSON matching this schema:
{
  "heading": string,
  "facts": string[],
  "entities": string[],
  "cautions": string[],
  "snippets": string[]
}
Assistant: {"heading":"Example Post","facts":["A"],"entities":[],"cautions":[],"snippets":["This article explains a rollout plan."]}`;

		const create = vi
			.fn()
			.mockResolvedValueOnce({
				prompt: vi.fn().mockResolvedValueOnce(pollutedChunkResponse),
				destroy: vi.fn(),
			})
			.mockResolvedValueOnce({
				prompt: vi.fn().mockResolvedValueOnce(
					JSON.stringify({
						title: "Example Post",
						summary30sec: [{ text: "Recovered summary", noteIds: ["chunk-1"] }],
						keyPoints: [],
						targetReaders: [],
						skippableSections: [],
						terms: [],
						todos: [],
						technicalCautions: [],
						readingValueScore: 3,
					}),
				),
				destroy: vi.fn(),
			});

		vi.stubGlobal("LanguageModel", {
			availability: vi.fn().mockResolvedValue("available"),
			create,
		});

		const result = await runCopilotAnalysis(snapshot);

		expect(result.result.summary30sec[0]).toBe("Recovered summary");
		expect(create).toHaveBeenCalledTimes(2);
	});

	it("retries the original task when the repair prompt is echoed back instead of returning json", async () => {
		const create = vi
			.fn()
			.mockResolvedValueOnce({
				prompt: vi
					.fn()
					.mockResolvedValueOnce("CPU backend selected.")
					.mockResolvedValueOnce(
						"CPU backendFastest inferenceTopK: 3, Temp: 1User: Your previous response was not valid JSON. Extract the single valid JSON object or array from the text below.",
					)
					.mockResolvedValueOnce(
						JSON.stringify({
							heading: "Example Post",
							facts: ["A"],
							entities: [],
							cautions: [],
							snippets: ["This article explains a rollout plan."],
						}),
					),
				destroy: vi.fn(),
			})
			.mockResolvedValueOnce({
				prompt: vi.fn().mockResolvedValueOnce(
					JSON.stringify({
						title: "Example Post",
						summary30sec: [{ text: "Recovered summary", noteIds: ["chunk-1"] }],
						keyPoints: [],
						targetReaders: [],
						skippableSections: [],
						terms: [],
						todos: [],
						technicalCautions: [],
						readingValueScore: 3,
					}),
				),
				destroy: vi.fn(),
			});

		vi.stubGlobal("LanguageModel", {
			availability: vi.fn().mockResolvedValue("available"),
			create,
		});

		const result = await runCopilotAnalysis(snapshot);

		expect(result.result.summary30sec[0]).toBe("Recovered summary");
		expect(create).toHaveBeenCalledTimes(2);
	});
});
