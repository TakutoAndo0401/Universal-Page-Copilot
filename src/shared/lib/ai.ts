import { z } from "zod";
import {
	type AiProgress,
	type AnalysisCoverage,
	type CopilotAnalysisEnvelope,
	CopilotAnalysisEnvelopeSchema,
	type CopilotEvidence,
	type PageSnapshot,
} from "../types/copilot";
import {
	type ArticleChunk,
	chunkArticleContent,
	pickNextChunkBatch,
} from "./analysis-chunks";
import { checkLiteRtAvailability, promptWithLiteRt } from "./litert-lm";
import { normalizePageText } from "./text";

type ProgressHandler = (progress: AiProgress) => void;
type AnalysisApiName = "LiteRT-LM";

type DiagnosticError = {
	name?: string;
	message?: string;
	requested?: number;
	contextWindow?: number;
};

const CHUNK_MAX_CHARACTERS = 2400;
const CHUNK_PASS_MAX_CHARACTERS = 5000;
const CHUNK_PASS_MAX_COUNT = 2;

const ChunkNoteSchema = z.object({
	heading: z.string().default(""),
	facts: z.array(z.string()).default([]),
	entities: z.array(z.string()).default([]),
	cautions: z.array(z.string()).default([]),
	snippets: z.array(z.string()).default([]),
});

const AggregatedTextItemSchema = z.object({
	text: z.string(),
	noteIds: z.array(z.string()).default([]),
});

const AggregatedTermSchema = z.object({
	term: z.string(),
	explanation: z.string(),
	noteIds: z.array(z.string()).default([]),
});

const AggregatedResultSchema = z.object({
	title: z.string(),
	summary30sec: z.array(AggregatedTextItemSchema),
	keyPoints: z.array(AggregatedTextItemSchema),
	targetReaders: z.array(AggregatedTextItemSchema),
	skippableSections: z.array(AggregatedTextItemSchema),
	terms: z.array(AggregatedTermSchema),
	todos: z.array(AggregatedTextItemSchema),
	technicalCautions: z.array(AggregatedTextItemSchema),
	readingValueScore: z.number(),
});

type ChunkNote = z.infer<typeof ChunkNoteSchema> & {
	chunkId: string;
};

type AggregatedResult = z.infer<typeof AggregatedResultSchema>;

export type IncrementalAnalysisCursor = {
	chunks: ArticleChunk[];
	notes: ChunkNote[];
	nextChunkIndex: number;
};

type IncrementalAnalysisStepResult = {
	cursor: IncrementalAnalysisCursor;
	envelope: CopilotAnalysisEnvelope;
};

export class CopilotAnalysisError extends Error {
	readonly details: string[];

	constructor(message: string, details: string[]) {
		super(message);
		this.name = "CopilotAnalysisError";
		this.details = details;
	}
}

function emitProgress(
	onProgress: ProgressHandler | undefined,
	progress: AiProgress,
): void {
	onProgress?.(progress);
}

function parseJsonResponseCandidates(raw: string): unknown[] {
	const cleaned = raw
		.replace(/^```json\s*/u, "")
		.replace(/^```\s*/u, "")
		.replace(/```$/u, "")
		.trim();

	const parsed: unknown[] = [];

	try {
		parsed.push(JSON.parse(cleaned));
	} catch {
		for (const candidate of extractJsonCandidates(cleaned)) {
			try {
				parsed.push(JSON.parse(candidate));
			} catch {}
		}
	}

	if (parsed.length === 0) {
		throw new SyntaxError(`Invalid JSON response: ${cleaned.slice(0, 120)}`);
	}

	return parsed;
}

function extractJsonCandidates(input: string): string[] {
	const candidates: string[] = [];

	for (let start = 0; start < input.length; start += 1) {
		const char = input[start];
		if (char !== "{" && char !== "[") {
			continue;
		}

		const stack = [char];
		let inString = false;
		let escaped = false;

		for (let index = start + 1; index < input.length; index += 1) {
			const current = input[index];

			if (inString) {
				if (escaped) {
					escaped = false;
					continue;
				}

				if (current === "\\") {
					escaped = true;
					continue;
				}

				if (current === '"') {
					inString = false;
				}
				continue;
			}

			if (current === '"') {
				inString = true;
				continue;
			}

			if (current === "{" || current === "[") {
				stack.push(current);
				continue;
			}

			if (current === "}" || current === "]") {
				const last = stack.at(-1);
				if (
					(last === "{" && current === "}") ||
					(last === "[" && current === "]")
				) {
					stack.pop();
					if (stack.length === 0) {
						candidates.push(input.slice(start, index + 1));
						break;
					}
				}
			}
		}
	}

	return candidates;
}

function normalizeCopilotResult(raw: unknown) {
	if (!raw || typeof raw !== "object") {
		return raw;
	}

	const candidate = { ...raw } as Record<string, unknown>;
	if (typeof candidate.readingValueScore === "number") {
		candidate.readingValueScore = Math.min(
			5,
			Math.max(1, Math.round(candidate.readingValueScore)),
		);
	}
	return candidate;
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

function emptyEvidence(): CopilotEvidence {
	return {
		summary30sec: [],
		keyPoints: [],
		targetReaders: [],
		skippableSections: [],
		terms: [],
		todos: [],
		technicalCautions: [],
	};
}

function normalizeDiagnosticError(error: unknown): DiagnosticError {
	if (error instanceof Error) {
		return error as Error & DiagnosticError;
	}
	if (error && typeof error === "object") {
		return error as DiagnosticError;
	}
	return {};
}

function buildAnalysisError(
	error: unknown,
	snapshot: PageSnapshot,
	api: AnalysisApiName,
	inputLabel: "Prompt chars" | "Input chars",
	inputLength: number,
): CopilotAnalysisError {
	const diagnostic = normalizeDiagnosticError(error);
	const rawName = diagnostic.name?.trim() || "UnknownError";
	const rawMessage = diagnostic.message?.trim() || "Unknown analysis failure";
	const details = [
		`API: ${api}`,
		`Error name: ${rawName}`,
		`Raw message: ${rawMessage}`,
		`${inputLabel}: ${inputLength}`,
		`Page content chars: ${snapshot.contentLength}`,
	];

	if (typeof diagnostic.requested === "number") {
		details.push(`Requested tokens: ${diagnostic.requested}`);
	}

	if (typeof diagnostic.contextWindow === "number") {
		details.push(`Context window tokens: ${diagnostic.contextWindow}`);
	}

	if (
		rawName === "QuotaExceededError" ||
		rawMessage.toLowerCase().includes("input is too large")
	) {
		return new CopilotAnalysisError(
			`${api} input exceeded the session context window.`,
			details,
		);
	}

	return new CopilotAnalysisError(`${api} request failed.`, details);
}

function buildInvalidJsonError(
	error: unknown,
	snapshot: PageSnapshot,
	prompt: string,
	rawResponse: string,
	finalAttemptResponse?: string,
): CopilotAnalysisError {
	const message =
		error instanceof Error ? error.message : "Invalid JSON response";
	const details = [
		"API: LiteRT-LM",
		`Error name: ${error instanceof Error ? error.name : "SyntaxError"}`,
		`Raw message: ${message}`,
		`Prompt chars: ${prompt.length}`,
		`Page content chars: ${snapshot.contentLength}`,
		`Response preview: ${rawResponse.slice(0, 160)}`,
	];

	if (finalAttemptResponse) {
		details.push(
			`Final attempt preview: ${finalAttemptResponse.slice(0, 160)}`,
		);
	}

	return new CopilotAnalysisError("LiteRT-LM returned invalid JSON.", details);
}

function buildRepairPrompt(rawResponse: string): string {
	return `
Your previous response was not valid JSON.
Extract the single valid JSON object or array from the text below.
If the text includes instructions, schema examples, or conversation labels, ignore them.
Rewrite the extracted content as strict JSON only.
Do not add any explanation, prefix, suffix, or markdown fences.

Response to repair:
${rawResponse}
`.trim();
}

function buildRetryPrompt(originalPrompt: string): string {
	return `
Your previous answer was not valid JSON.
Answer the original task again.
Return strict JSON only.
Do not include any explanation, labels, markdown fences, or schema examples.

Original task:
${originalPrompt}
`.trim();
}

function shouldFallbackToLimited(error: unknown): boolean {
	if (!(error instanceof CopilotAnalysisError)) {
		return false;
	}

	return error.details.some((detail) => detail === "API: LiteRT-LM");
}

function withAdditionalWarning(
	envelope: CopilotAnalysisEnvelope,
	warning: string,
): CopilotAnalysisEnvelope {
	return CopilotAnalysisEnvelopeSchema.parse({
		...envelope,
		warning: envelope.warning ? `${warning}\n\n${envelope.warning}` : warning,
	});
}

function splitFallbackSentences(content: string): string[] {
	return normalizePageText(content, 4000)
		.split(/(?<=[.!?。！？])\s+|\n+/u)
		.map((line) => line.trim())
		.filter(Boolean)
		.slice(0, 5);
}

function buildLocalLimitedEnvelope(
	snapshot: PageSnapshot,
): CopilotAnalysisEnvelope {
	const sentences = splitFallbackSentences(snapshot.content);
	const summary = sentences.slice(0, 3);
	const keyPoints = sentences.slice(0, 5);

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
			"LiteRT-LM is unavailable, so this result uses a local heuristic summary instead of AI generation.",
		result: {
			...emptyResult(snapshot.title),
			title: snapshot.title,
			summary30sec: summary.length > 0 ? summary : [snapshot.title],
			keyPoints: keyPoints.length > 0 ? keyPoints : [snapshot.title],
		},
	});
}

function buildChunkNotePrompt(
	snapshot: PageSnapshot,
	chunk: ArticleChunk,
): string {
	return `
You are extracting grounded notes from one chunk of a web page.
Return strict JSON matching this schema:
{
  "heading": string,
  "facts": string[],
  "entities": string[],
  "cautions": string[],
  "snippets": string[]
}
Rules:
- Use only information explicitly present in the chunk.
- Do not infer, summarize beyond the chunk, or add outside knowledge.
- "snippets" must be short supporting excerpts from the chunk.
- Keep every list concise. Empty arrays are allowed.

Page title: ${snapshot.title}
Chunk ID: ${chunk.id}
Chunk text:
${chunk.text}
`.trim();
}

function buildAggregatePrompt(
	snapshot: PageSnapshot,
	notes: ChunkNote[],
	coverage: AnalysisCoverage,
): string {
	return `
You are composing a grounded article summary from extracted notes only.
Return strict JSON matching this schema:
{
  "title": string,
  "summary30sec": [{"text": string, "noteIds": string[]}],
  "keyPoints": [{"text": string, "noteIds": string[]}],
  "targetReaders": [{"text": string, "noteIds": string[]}],
  "skippableSections": [{"text": string, "noteIds": string[]}],
  "terms": [{"term": string, "explanation": string, "noteIds": string[]}],
  "todos": [{"text": string, "noteIds": string[]}],
  "technicalCautions": [{"text": string, "noteIds": string[]}],
  "readingValueScore": number
}
Rules:
- Use only the notes below. If support is weak, omit the item.
- Every returned item must cite one or more noteIds from the notes.
- Prefer exact, grounded phrasing over broad interpretation.
- Keep the result useful but conservative.
- Set "targetReaders", "skippableSections", "todos", and "technicalCautions" to empty arrays.
- "summary30sec" should be 1-3 concise Japanese sentences.
- "keyPoints" should be concrete takeaways with a clear subject and outcome.
- For "terms", include only specialized or potentially unfamiliar terms from the page.
- Each "explanation" must define what the term means in plain Japanese.
- Do not use "terms" for generic keywords, article conclusions, TODOs, or restated key points.
- Set readingValueScore to an integer from 1 to 5.

Page title: ${snapshot.title}
Coverage: ${coverage.analyzedChunkCount}/${coverage.totalChunkCount} chunks analyzed
Notes:
${notes
	.map(
		(note) => `- ${note.chunkId}
  heading: ${note.heading}
  facts: ${note.facts.join(" | ")}
  entities: ${note.entities.join(" | ")}
  cautions: ${note.cautions.join(" | ")}
  snippets: ${note.snippets.join(" | ")}`,
	)
	.join("\n")}
`.trim();
}

async function promptForJson<T>(
	snapshot: PageSnapshot,
	prompt: string,
	schema: z.ZodType<T>,
	onProgress: ProgressHandler | undefined,
	progressMessage: string,
): Promise<T> {
	try {
		emitProgress(onProgress, {
			phase: "analyzing",
			message: progressMessage,
		});
		const raw = await promptWithLiteRt(prompt, { onProgress });
		const parsedRaw = tryParseSchemaCandidate(raw, schema);
		if (parsedRaw.success) {
			return parsedRaw.data;
		}

		const repairedRaw = await promptWithLiteRt(buildRepairPrompt(raw), {
			onProgress,
		});
		const parsedRepair = tryParseSchemaCandidate(repairedRaw, schema);
		if (parsedRepair.success) {
			return parsedRepair.data;
		}

		const retriedRaw = await promptWithLiteRt(buildRetryPrompt(prompt), {
			onProgress,
		});
		const parsedRetry = tryParseSchemaCandidate(retriedRaw, schema);
		if (parsedRetry.success) {
			return parsedRetry.data;
		}

		throw buildInvalidJsonError(
			parsedRetry.error ?? parsedRepair.error ?? parsedRaw.error,
			snapshot,
			prompt,
			raw,
			retriedRaw,
		);
	} catch (error) {
		if (error instanceof CopilotAnalysisError) {
			throw error;
		}
		throw buildAnalysisError(
			error,
			snapshot,
			"LiteRT-LM",
			"Prompt chars",
			prompt.length,
		);
	}
}

function tryParseSchemaCandidate<T>(
	raw: string,
	schema: z.ZodType<T>,
): { success: true; data: T } | { success: false; error: Error } {
	try {
		for (const candidate of parseJsonResponseCandidates(raw)) {
			const parsed = schema.safeParse(candidate);
			if (parsed.success) {
				return { success: true, data: parsed.data };
			}
		}
		return {
			success: false,
			error: new SyntaxError("No JSON candidate matched the expected schema."),
		};
	} catch (error) {
		return {
			success: false,
			error:
				error instanceof Error
					? error
					: new SyntaxError("Invalid JSON response."),
		};
	}
}

function normalizeChunkNote(note: ChunkNote): ChunkNote {
	return {
		chunkId: note.chunkId,
		heading: note.heading.trim(),
		facts: note.facts
			.map((item) => item.trim())
			.filter(Boolean)
			.slice(0, 6),
		entities: note.entities
			.map((item) => item.trim())
			.filter(Boolean)
			.slice(0, 6),
		cautions: note.cautions
			.map((item) => item.trim())
			.filter(Boolean)
			.slice(0, 4),
		snippets: note.snippets
			.map((item) => item.trim())
			.filter(Boolean)
			.slice(0, 3),
	};
}

function buildCoverage(cursor: IncrementalAnalysisCursor): AnalysisCoverage {
	const analyzedChunks = cursor.chunks.slice(0, cursor.nextChunkIndex);
	return {
		analyzedChunkCount: cursor.nextChunkIndex,
		totalChunkCount: cursor.chunks.length,
		analyzedCharacterCount: analyzedChunks.reduce(
			(sum, chunk) => sum + chunk.characterCount,
			0,
		),
		totalCharacterCount: cursor.chunks.reduce(
			(sum, chunk) => sum + chunk.characterCount,
			0,
		),
		hasMore: cursor.nextChunkIndex < cursor.chunks.length,
	};
}

function snippetsForNoteIds(noteIds: string[], notes: ChunkNote[]) {
	const noteMap = new Map(notes.map((note) => [note.chunkId, note] as const));
	return noteIds.flatMap((noteId) => {
		const note = noteMap.get(noteId);
		if (!note) {
			return [];
		}
		return note.snippets.map((excerpt) => ({ chunkId: noteId, excerpt }));
	});
}

function buildEvidence(
	aggregated: AggregatedResult,
	notes: ChunkNote[],
): CopilotEvidence {
	return {
		summary30sec: aggregated.summary30sec.map((item) => ({
			text: item.text,
			evidence: snippetsForNoteIds(item.noteIds, notes),
		})),
		keyPoints: aggregated.keyPoints.map((item) => ({
			text: item.text,
			evidence: snippetsForNoteIds(item.noteIds, notes),
		})),
		targetReaders: [],
		skippableSections: [],
		todos: [],
		technicalCautions: [],
		terms: aggregated.terms.map((item) => ({
			term: item.term,
			explanation: item.explanation,
			evidence: snippetsForNoteIds(item.noteIds, notes),
		})),
	};
}

function buildWarning(coverage: AnalysisCoverage): string | undefined {
	if (!coverage.hasMore) {
		return undefined;
	}
	return `Partial coverage: ${coverage.analyzedChunkCount}/${coverage.totalChunkCount} chunks analyzed. Use More to expand grounded coverage.`;
}

async function extractChunkNotes(
	snapshot: PageSnapshot,
	batch: ArticleChunk[],
	onProgress?: ProgressHandler,
): Promise<ChunkNote[]> {
	const notes: ChunkNote[] = [];
	for (const [index, chunk] of batch.entries()) {
		const parsed = await promptForJson(
			snapshot,
			buildChunkNotePrompt(snapshot, chunk),
			ChunkNoteSchema,
			onProgress,
			`Extracting grounded notes ${index + 1}/${batch.length}`,
		);
		notes.push(
			normalizeChunkNote({
				chunkId: chunk.id,
				...parsed,
			}),
		);
	}
	return notes;
}

async function aggregateNotesIntoEnvelope(
	snapshot: PageSnapshot,
	notes: ChunkNote[],
	coverage: AnalysisCoverage,
	onProgress?: ProgressHandler,
): Promise<CopilotAnalysisEnvelope> {
	if (notes.length === 0) {
		return CopilotAnalysisEnvelopeSchema.parse({
			mode: "full",
			result: emptyResult(snapshot.title),
			unavailableSections: [],
			evidence: emptyEvidence(),
			coverage,
			warning: buildWarning(coverage),
		});
	}

	const aggregated = await promptForJson(
		snapshot,
		buildAggregatePrompt(snapshot, notes, coverage),
		AggregatedResultSchema,
		onProgress,
		"Aggregating grounded summary",
	);

	return CopilotAnalysisEnvelopeSchema.parse({
		mode: "full",
		unavailableSections: [],
		result: normalizeCopilotResult({
			title: aggregated.title,
			summary30sec: aggregated.summary30sec.map((item) => item.text),
			keyPoints: aggregated.keyPoints.map((item) => item.text),
			targetReaders: [],
			skippableSections: [],
			terms: aggregated.terms.map((item) => ({
				term: item.term,
				explanation: item.explanation,
			})),
			todos: [],
			technicalCautions: [],
			readingValueScore: aggregated.readingValueScore,
		}),
		evidence: buildEvidence(aggregated, notes),
		coverage,
		warning: buildWarning(coverage),
	});
}

export { checkLiteRtAvailability } from "./litert-lm";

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
		message: "Checking LiteRT-LM availability",
	});
	const availability = await checkLiteRtAvailability();

	if (availability.mode === "full") {
		const step = await runCopilotAnalysisStep(snapshot, undefined, onProgress);
		emitProgress(onProgress, {
			phase: "complete",
			message: "Analysis complete",
		});
		return step.envelope;
	}

	if (availability.mode === "limited") {
		const envelope = buildLocalLimitedEnvelope(snapshot);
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

export async function runCopilotAnalysisStep(
	snapshot: PageSnapshot,
	cursor?: IncrementalAnalysisCursor,
	onProgress?: ProgressHandler,
): Promise<IncrementalAnalysisStepResult> {
	const chunks =
		cursor?.chunks ??
		chunkArticleContent(snapshot.content, CHUNK_MAX_CHARACTERS);
	const batch = pickNextChunkBatch(chunks, cursor?.nextChunkIndex ?? 0, {
		maxCharacters: CHUNK_PASS_MAX_CHARACTERS,
		maxChunks: CHUNK_PASS_MAX_COUNT,
	});

	try {
		const nextNotes = await extractChunkNotes(snapshot, batch, onProgress);
		const nextCursor: IncrementalAnalysisCursor = {
			chunks,
			notes: [...(cursor?.notes ?? []), ...nextNotes],
			nextChunkIndex: (cursor?.nextChunkIndex ?? 0) + batch.length,
		};
		const coverage = buildCoverage(nextCursor);
		return {
			cursor: nextCursor,
			envelope: await aggregateNotesIntoEnvelope(
				snapshot,
				nextCursor.notes,
				coverage,
				onProgress,
			),
		};
	} catch (error) {
		if (!shouldFallbackToLimited(error)) {
			throw error;
		}
		const fallbackReason =
			error instanceof Error
				? error.message
				: "Unknown structured generation failure";

		try {
			const limitedEnvelope = buildLocalLimitedEnvelope(snapshot);
			return {
				cursor: cursor ?? {
					chunks,
					notes: [],
					nextChunkIndex: 0,
				},
				envelope: withAdditionalWarning(
					limitedEnvelope,
					`Structured generation failed (${fallbackReason}). Showing limited summary instead.`,
				),
			};
		} catch {
			const localEnvelope = buildLocalLimitedEnvelope(snapshot);
			return {
				cursor: cursor ?? {
					chunks,
					notes: [],
					nextChunkIndex: 0,
				},
				envelope: withAdditionalWarning(
					{
						...localEnvelope,
						warning:
							"LiteRT-LM failed, so this result uses a local heuristic summary instead of AI generation.",
					},
					`Structured generation failed (${fallbackReason}). Showing limited summary instead.`,
				),
			};
		}
	}
}
