import {
	type AiAvailability,
	AiAvailabilitySchema,
	type AiProgress,
	type CopilotAnalysisEnvelope,
	CopilotAnalysisEnvelopeSchema,
	CopilotResultSchema,
	type PageSnapshot,
} from "../types/copilot";

type ProgressHandler = (progress: AiProgress) => void;
type AvailabilityValue = "readily" | "after-download" | "no";

type Monitor = (monitor: {
	addEventListener: (
		name: string,
		listener: (event: { loaded?: number; total?: number }) => void,
	) => void;
}) => void;

type LanguageModelLike = {
	availability: () => Promise<AvailabilityValue>;
	create: (options?: { monitor?: Monitor }) => Promise<{
		prompt: (input: string) => Promise<string>;
		destroy?: () => void;
	}>;
};

type SummarizerLike = {
	availability: () => Promise<AvailabilityValue>;
	create: (options?: {
		monitor?: Monitor;
		length?: string;
		type?: string;
		format?: string;
	}) => Promise<{
		summarize: (input: string) => Promise<string>;
		destroy?: () => void;
	}>;
};

type BuiltInAIGlobals = typeof globalThis & {
	LanguageModel?: LanguageModelLike;
	Summarizer?: SummarizerLike;
};

function emitProgress(
	onProgress: ProgressHandler | undefined,
	progress: AiProgress,
): void {
	onProgress?.(progress);
}

function modeFromAvailability(
	availability: AvailabilityValue,
): Pick<AiAvailability, "ready" | "needsDownload"> {
	return {
		ready: availability === "readily",
		needsDownload: availability === "after-download",
	};
}

function buildPrompt(snapshot: PageSnapshot): string {
	return `
You are analyzing a web page for fast comprehension.
Return strict JSON matching this schema:
{
  "title": string,
  "summary30sec": string[],
  "keyPoints": string[],
  "targetReaders": string[],
  "skippableSections": string[],
  "terms": [{"term": string, "explanation": string}],
  "todos": string[],
  "technicalCautions": string[],
  "readingValueScore": number
}
Do not wrap in markdown fences. Do not invent facts not grounded in the content.

Page URL: ${snapshot.url}
Page title: ${snapshot.title}
Meta description: ${snapshot.metaDescription}
H1: ${snapshot.h1}
H2s: ${snapshot.h2s.join(" | ")}
Content:
${snapshot.content}
  `.trim();
}

function parseJsonResponse(raw: string) {
	const cleaned = raw
		.replace(/^```json\s*/u, "")
		.replace(/^```\s*/u, "")
		.replace(/```$/u, "")
		.trim();
	return JSON.parse(cleaned);
}

function emptyResult(title: string) {
	return {
		title,
		summary30sec: [],
		keyPoints: [],
		targetReaders: [],
		skippableSections: [],
		terms: [],
		todos: [],
		technicalCautions: [],
		readingValueScore: 3,
	};
}

export async function checkBuiltInAIAvailability(): Promise<AiAvailability> {
	const runtime = globalThis as BuiltInAIGlobals;
	if (runtime.LanguageModel) {
		const availability = await runtime.LanguageModel.availability();
		return AiAvailabilitySchema.parse({
			mode: "full",
			reason:
				availability === "no"
					? "LanguageModel unavailable"
					: "LanguageModel available",
			...modeFromAvailability(availability),
		});
	}

	if (runtime.Summarizer) {
		const availability = await runtime.Summarizer.availability();
		return AiAvailabilitySchema.parse({
			mode: "limited",
			reason:
				availability === "no"
					? "Summarizer unavailable"
					: "Summarizer available",
			...modeFromAvailability(availability),
		});
	}

	return AiAvailabilitySchema.parse({
		mode: "unavailable",
		reason: "Built-in AI APIs are not available in this environment.",
		ready: false,
		needsDownload: false,
	});
}

async function createLanguageModel(onProgress?: ProgressHandler) {
	const runtime = globalThis as BuiltInAIGlobals;
	if (!runtime.LanguageModel) {
		return null;
	}

	emitProgress(onProgress, {
		phase: "creating-session",
		message: "Preparing language model",
	});
	return runtime.LanguageModel.create({
		monitor(monitor) {
			monitor.addEventListener("downloadprogress", (event) => {
				emitProgress(onProgress, {
					phase: "downloading-model",
					message: "Downloading model",
					value:
						event.total && typeof event.loaded === "number"
							? event.loaded / event.total
							: 0,
				});
			});
		},
	});
}

async function createSummarizer(onProgress?: ProgressHandler) {
	const runtime = globalThis as BuiltInAIGlobals;
	if (!runtime.Summarizer) {
		return null;
	}

	emitProgress(onProgress, {
		phase: "creating-session",
		message: "Preparing summarizer",
	});
	return runtime.Summarizer.create({
		type: "tl;dr",
		length: "medium",
		format: "plain-text",
		monitor(monitor) {
			monitor.addEventListener("downloadprogress", (event) => {
				emitProgress(onProgress, {
					phase: "downloading-model",
					message: "Downloading summarizer model",
					value:
						event.total && typeof event.loaded === "number"
							? event.loaded / event.total
							: 0,
				});
			});
		},
	});
}

async function generateStructuredResult(
	snapshot: PageSnapshot,
	onProgress?: ProgressHandler,
) {
	const session = await createLanguageModel(onProgress);
	if (!session) {
		return null;
	}

	try {
		emitProgress(onProgress, {
			phase: "analyzing",
			message: "Generating structured analysis",
		});
		const raw = await session.prompt(buildPrompt(snapshot));
		return CopilotResultSchema.parse(parseJsonResponse(raw));
	} finally {
		session.destroy?.();
	}
}

async function summarizeWithFallback(
	snapshot: PageSnapshot,
	onProgress?: ProgressHandler,
): Promise<CopilotAnalysisEnvelope> {
	const summarizer = await createSummarizer(onProgress);
	if (!summarizer) {
		throw new Error("Summarizer unavailable");
	}

	try {
		emitProgress(onProgress, {
			phase: "analyzing",
			message: "Summarizing page",
		});
		const summary = await summarizer.summarize(snapshot.content);
		return CopilotAnalysisEnvelopeSchema.parse({
			mode: "limited",
			unavailableSections: [
				"targetReaders",
				"skippableSections",
				"terms",
				"todos",
				"technicalCautions",
			],
			warning:
				"Built-in summarizer is available, but structured generation is not.",
			result: {
				...emptyResult(snapshot.title),
				title: snapshot.title,
				summary30sec: summary
					.split(/\n|\. /u)
					.map((line) => line.trim())
					.filter(Boolean)
					.slice(0, 3),
				keyPoints: summary
					.split(/\n|\. /u)
					.map((line) => line.trim())
					.filter(Boolean)
					.slice(0, 5),
			},
		});
	} finally {
		summarizer.destroy?.();
	}
}

export async function summarizePage(snapshot: PageSnapshot): Promise<string[]> {
	return (await runCopilotAnalysis(snapshot)).result.summary30sec;
}

export async function extractKeyPoints(
	snapshot: PageSnapshot,
): Promise<string[]> {
	return (await runCopilotAnalysis(snapshot)).result.keyPoints;
}

export async function explainTerms(snapshot: PageSnapshot) {
	return (await runCopilotAnalysis(snapshot)).result.terms;
}

export async function extractTodos(snapshot: PageSnapshot): Promise<string[]> {
	return (await runCopilotAnalysis(snapshot)).result.todos;
}

export async function reviewTechnicalClaims(
	snapshot: PageSnapshot,
): Promise<string[]> {
	return (await runCopilotAnalysis(snapshot)).result.technicalCautions;
}

export async function runCopilotAnalysis(
	snapshot: PageSnapshot,
	onProgress?: ProgressHandler,
): Promise<CopilotAnalysisEnvelope> {
	emitProgress(onProgress, {
		phase: "checking",
		message: "Checking Built-in AI availability",
	});
	const availability = await checkBuiltInAIAvailability();

	if (availability.mode === "full") {
		const result = await generateStructuredResult(snapshot, onProgress);
		if (result) {
			emitProgress(onProgress, {
				phase: "complete",
				message: "Analysis complete",
			});
			return CopilotAnalysisEnvelopeSchema.parse({
				mode: "full",
				unavailableSections: [],
				result,
			});
		}
	}

	if (availability.mode === "limited") {
		const envelope = await summarizeWithFallback(snapshot, onProgress);
		emitProgress(onProgress, {
			phase: "complete",
			message: "Limited analysis complete",
		});
		return envelope;
	}

	emitProgress(onProgress, { phase: "error", message: availability.reason });
	return CopilotAnalysisEnvelopeSchema.parse({
		mode: "unavailable",
		warning: availability.reason,
		unavailableSections: [
			"summary30sec",
			"keyPoints",
			"targetReaders",
			"skippableSections",
			"terms",
			"todos",
			"technicalCautions",
		],
		result: emptyResult(snapshot.title),
	});
}
