import { z } from "zod";

export const SiteTypeSchema = z.enum([
	"zenn",
	"qiita",
	"github-readme",
	"github-pr",
	"note",
	"medium",
	"generic",
]);

export const AiAvailabilityModeSchema = z.enum([
	"full",
	"limited",
	"unavailable",
]);

export const AiProgressSchema = z.object({
	phase: z.enum([
		"idle",
		"checking",
		"downloading-model",
		"creating-session",
		"analyzing",
		"complete",
		"error",
	]),
	message: z.string(),
	value: z.number().min(0).max(1).optional(),
});

export const CopilotResultSchema = z.object({
	title: z.string(),
	summary30sec: z.array(z.string()),
	keyPoints: z.array(z.string()),
	targetReaders: z.array(z.string()),
	skippableSections: z.array(z.string()),
	terms: z.array(
		z.object({
			term: z.string(),
			explanation: z.string(),
		}),
	),
	todos: z.array(z.string()),
	technicalCautions: z.array(z.string()),
	readingValueScore: z.number().min(1).max(5),
});

export const EvidenceSnippetSchema = z.object({
	chunkId: z.string(),
	excerpt: z.string(),
});

export const EvidencedTextItemSchema = z.object({
	text: z.string(),
	evidence: z.array(EvidenceSnippetSchema),
});

export const EvidencedTermItemSchema = z.object({
	term: z.string(),
	explanation: z.string(),
	evidence: z.array(EvidenceSnippetSchema),
});

export const CopilotEvidenceSchema = z.object({
	summary30sec: z.array(EvidencedTextItemSchema),
	keyPoints: z.array(EvidencedTextItemSchema),
	targetReaders: z.array(EvidencedTextItemSchema),
	skippableSections: z.array(EvidencedTextItemSchema),
	terms: z.array(EvidencedTermItemSchema),
	todos: z.array(EvidencedTextItemSchema),
	technicalCautions: z.array(EvidencedTextItemSchema),
});

export const AnalysisCoverageSchema = z.object({
	analyzedChunkCount: z.number().int().nonnegative(),
	totalChunkCount: z.number().int().positive(),
	analyzedCharacterCount: z.number().int().nonnegative(),
	totalCharacterCount: z.number().int().positive(),
	hasMore: z.boolean(),
});

export const CopilotAnalysisEnvelopeSchema = z.object({
	mode: AiAvailabilityModeSchema,
	result: CopilotResultSchema,
	unavailableSections: z.array(z.string()),
	warning: z.string().optional(),
	evidence: CopilotEvidenceSchema.optional(),
	coverage: AnalysisCoverageSchema.optional(),
});

export const AiAvailabilitySchema = z.object({
	mode: AiAvailabilityModeSchema,
	reason: z.string(),
	ready: z.boolean(),
	needsDownload: z.boolean(),
});

export const PageSnapshotSchema = z.object({
	url: z.string().url(),
	title: z.string(),
	metaDescription: z.string(),
	h1: z.string(),
	h2s: z.array(z.string()),
	siteType: SiteTypeSchema,
	content: z.string(),
	contentLength: z.number().int().nonnegative(),
	estimatedReadingMinutes: z.number().int().positive(),
	capturedAt: z.string(),
});

export const HistoryRecordSchema = z.object({
	id: z.string(),
	url: z.string().url(),
	title: z.string(),
	summary: z.string(),
	createdAt: z.string(),
	readingValueScore: z.number().min(1).max(5),
	siteType: SiteTypeSchema,
});

export type AiAvailability = z.infer<typeof AiAvailabilitySchema>;
export type AiProgress = z.infer<typeof AiProgressSchema>;
export type CopilotAnalysisEnvelope = z.infer<
	typeof CopilotAnalysisEnvelopeSchema
>;
export type CopilotEvidence = z.infer<typeof CopilotEvidenceSchema>;
export type AnalysisCoverage = z.infer<typeof AnalysisCoverageSchema>;
export type CopilotResult = z.infer<typeof CopilotResultSchema>;
export type HistoryRecord = z.infer<typeof HistoryRecordSchema>;
export type PageSnapshot = z.infer<typeof PageSnapshotSchema>;
export type SiteType = z.infer<typeof SiteTypeSchema>;
