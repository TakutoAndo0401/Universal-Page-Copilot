import { z } from "zod";

import {
	AiProgressSchema,
	CopilotAnalysisEnvelopeSchema,
	PageSnapshotSchema,
} from "./copilot";

export const MessageTypeSchema = z.enum([
	"GET_PAGE_SNAPSHOT",
	"OPEN_OVERLAY_AND_ANALYZE",
	"RUN_COPILOT_ANALYSIS",
	"AI_PROGRESS",
	"AI_RESULT",
	"AI_ERROR",
	"SET_AUTO_OPEN",
	"GET_AUTO_OPEN",
]);

export const GetPageSnapshotMessageSchema = z.object({
	type: z.literal("GET_PAGE_SNAPSHOT"),
	payload: z.object({
		tabId: z.number().int().optional(),
	}),
});

export const OpenOverlayAndAnalyzeMessageSchema = z.object({
	type: z.literal("OPEN_OVERLAY_AND_ANALYZE"),
	payload: z.object({}),
});

export const RunCopilotAnalysisMessageSchema = z.object({
	type: z.literal("RUN_COPILOT_ANALYSIS"),
	payload: PageSnapshotSchema,
});

export const AiProgressMessageSchema = z.object({
	type: z.literal("AI_PROGRESS"),
	payload: AiProgressSchema,
});

export const AiResultMessageSchema = z.object({
	type: z.literal("AI_RESULT"),
	payload: CopilotAnalysisEnvelopeSchema,
});

export const AiErrorMessageSchema = z.object({
	type: z.literal("AI_ERROR"),
	payload: z.object({
		code: z.enum([
			"PAGE_EXTRACTION_FAILED",
			"AI_UNAVAILABLE",
			"MODEL_PREPARING",
			"AI_ANALYSIS_FAILED",
		]),
		message: z.string(),
	}),
});

export const SetAutoOpenMessageSchema = z.object({
	type: z.literal("SET_AUTO_OPEN"),
	payload: z.object({
		enabled: z.boolean(),
	}),
});

export const GetAutoOpenMessageSchema = z.object({
	type: z.literal("GET_AUTO_OPEN"),
	payload: z.object({}),
});

export const ExtensionMessageSchema = z.discriminatedUnion("type", [
	GetPageSnapshotMessageSchema,
	OpenOverlayAndAnalyzeMessageSchema,
	RunCopilotAnalysisMessageSchema,
	AiProgressMessageSchema,
	AiResultMessageSchema,
	AiErrorMessageSchema,
	SetAutoOpenMessageSchema,
	GetAutoOpenMessageSchema,
]);

export type ExtensionMessage = z.infer<typeof ExtensionMessageSchema>;
