import { create } from "zustand";

import {
	loadHistory,
	saveHistoryRecord,
} from "../../../entities/history/model/history-storage";
import { copyAnalysisMarkdown } from "../../../features/copy-markdown/model/copy-markdown";
import {
	type IncrementalAnalysisCursor,
	checkBuiltInAIAvailability,
	runCopilotAnalysis,
	runCopilotAnalysisStep,
} from "../../../shared/lib/ai";
import {
	AUTO_OPEN_STORAGE_KEY,
	THEME_STORAGE_KEY,
	getFromStorage,
	setInStorage,
} from "../../../shared/lib/chrome";
import type {
	AiAvailability,
	AiProgress,
	CopilotAnalysisEnvelope,
	HistoryRecord,
	PageSnapshot,
} from "../../../shared/types/copilot";

type CopilotError = {
	code:
		| "PAGE_EXTRACTION_FAILED"
		| "AI_UNAVAILABLE"
		| "MODEL_PREPARING"
		| "AI_ANALYSIS_FAILED";
	message: string;
	details?: string[];
} | null;

type ThemeMode = "light" | "dark";

type CopilotState = {
	snapshot: PageSnapshot | null;
	availability: AiAvailability | null;
	progress: AiProgress;
	result: CopilotAnalysisEnvelope | null;
	history: HistoryRecord[];
	query: string;
	error: CopilotError;
	theme: ThemeMode;
	autoOpen: boolean;
	themeTarget: HTMLElement | null;
	analysisCursor: IncrementalAnalysisCursor | null;
	setSnapshot: (snapshot: PageSnapshot) => void;
	setThemeTarget: (themeTarget: HTMLElement | null) => void;
	setQuery: (query: string) => void;
	initialize: () => Promise<void>;
	analyze: () => Promise<void>;
	loadMore: () => Promise<void>;
	setAutoOpen: (enabled: boolean) => Promise<void>;
	toggleTheme: () => Promise<void>;
	copyMarkdown: () => Promise<string | null>;
};

const defaultProgress: AiProgress = { phase: "idle", message: "Ready" };

function extractErrorDetails(error: unknown): string[] | undefined {
	if (!error || typeof error !== "object" || !("details" in error)) {
		return undefined;
	}

	const details = (error as { details?: unknown }).details;
	if (!Array.isArray(details)) {
		return undefined;
	}

	return details.filter(
		(detail): detail is string => typeof detail === "string",
	);
}

export const useCopilotStore = create<CopilotState>((set, get) => ({
	snapshot: null,
	availability: null,
	progress: defaultProgress,
	result: null,
	history: [],
	query: "",
	error: null,
	theme: "light",
	autoOpen: false,
	themeTarget: null,
	analysisCursor: null,
	setSnapshot: (snapshot) => set({ snapshot }),
	setThemeTarget: (themeTarget) => set({ themeTarget }),
	setQuery: (query) => set({ query }),
	initialize: async () => {
		const [history, availability, theme, autoOpen] = await Promise.all([
			loadHistory(),
			checkBuiltInAIAvailability(),
			getFromStorage<ThemeMode>(THEME_STORAGE_KEY, "light"),
			getFromStorage<boolean>(AUTO_OPEN_STORAGE_KEY, false),
		]);

		(get().themeTarget ?? document.documentElement).dataset.theme = theme;
		set({
			history,
			availability,
			theme,
			autoOpen,
			progress: { phase: "idle", message: availability.reason },
		});
	},
	analyze: async () => {
		const snapshot = get().snapshot;
		if (!snapshot) {
			set({
				error: {
					code: "PAGE_EXTRACTION_FAILED",
					message: "No page snapshot available.",
				},
			});
			return;
		}

		try {
			set({
				error: null,
				progress: { phase: "checking", message: "Checking availability" },
			});
			const firstStep = await runCopilotAnalysisStep(
				snapshot,
				undefined,
				(progress) => set({ progress }),
			);
			const historyRecord: HistoryRecord = {
				id: `${snapshot.url}::${Date.now()}`,
				url: snapshot.url,
				title: snapshot.title,
				summary: firstStep.envelope.result.summary30sec.join(" "),
				createdAt: new Date().toISOString(),
				readingValueScore: firstStep.envelope.result.readingValueScore,
				siteType: snapshot.siteType,
			};
			const history = await saveHistoryRecord(historyRecord);
			set({
				result: firstStep.envelope,
				analysisCursor: firstStep.cursor,
				history,
				progress: { phase: "complete", message: "Analysis complete" },
			});
		} catch (error) {
			try {
				const fallbackEnvelope = await runCopilotAnalysis(snapshot);
				const historyRecord: HistoryRecord = {
					id: `${snapshot.url}::${Date.now()}`,
					url: snapshot.url,
					title: snapshot.title,
					summary: fallbackEnvelope.result.summary30sec.join(" "),
					createdAt: new Date().toISOString(),
					readingValueScore: fallbackEnvelope.result.readingValueScore,
					siteType: snapshot.siteType,
				};
				const history = await saveHistoryRecord(historyRecord);
				set({
					error: null,
					result: fallbackEnvelope,
					analysisCursor: null,
					history,
					progress: { phase: "complete", message: "Limited analysis complete" },
				});
			} catch {
				const details = extractErrorDetails(error);
				set({
					error: {
						code: "AI_ANALYSIS_FAILED",
						message:
							error instanceof Error
								? error.message
								: "Unknown analysis failure",
						details,
					},
					progress: { phase: "error", message: "Analysis failed" },
				});
			}
		}
	},
	loadMore: async () => {
		const snapshot = get().snapshot;
		const analysisCursor = get().analysisCursor;
		if (!snapshot || !analysisCursor) {
			return;
		}

		try {
			set({
				error: null,
				progress: { phase: "analyzing", message: "Expanding coverage" },
			});
			const nextStep = await runCopilotAnalysisStep(
				snapshot,
				analysisCursor,
				(progress) => set({ progress }),
			);
			set({
				result: nextStep.envelope,
				analysisCursor: nextStep.cursor,
				progress: { phase: "complete", message: "Coverage expanded" },
			});
		} catch (error) {
			try {
				const fallbackEnvelope = await runCopilotAnalysis(snapshot);
				set({
					error: null,
					result: fallbackEnvelope,
					analysisCursor: null,
					progress: { phase: "complete", message: "Limited analysis complete" },
				});
			} catch {
				const details = extractErrorDetails(error);
				set({
					error: {
						code: "AI_ANALYSIS_FAILED",
						message:
							error instanceof Error
								? error.message
								: "Unknown analysis failure",
						details,
					},
					progress: { phase: "error", message: "Analysis failed" },
				});
			}
		}
	},
	setAutoOpen: async (enabled) => {
		await setInStorage(AUTO_OPEN_STORAGE_KEY, enabled);
		if (chrome.runtime?.sendMessage) {
			await chrome.runtime.sendMessage({
				type: "SET_AUTO_OPEN",
				payload: { enabled },
			});
		}
		set({ autoOpen: enabled });
	},
	toggleTheme: async () => {
		const nextTheme = get().theme === "light" ? "dark" : "light";
		(get().themeTarget ?? document.documentElement).dataset.theme = nextTheme;
		await setInStorage(THEME_STORAGE_KEY, nextTheme);
		set({ theme: nextTheme });
	},
	copyMarkdown: async () => {
		const snapshot = get().snapshot;
		const result = get().result;
		if (!snapshot || !result) {
			return null;
		}

		return copyAnalysisMarkdown(snapshot, result);
	},
}));
