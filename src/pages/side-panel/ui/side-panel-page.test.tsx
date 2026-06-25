import {
	act,
	fireEvent,
	render,
	screen,
	waitFor,
	within,
} from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useCopilotStore } from "../../../features/run-copilot-analysis/model/use-copilot-store";
import type {
	CopilotAnalysisEnvelope,
	PageSnapshot,
} from "../../../shared/types/copilot";

import { SidePanelPage } from "./side-panel-page";

function createSnapshot(): PageSnapshot {
	return {
		url: "https://example.com/article",
		title: "Example",
		metaDescription: "",
		h1: "Example",
		h2s: [],
		siteType: "generic",
		content: "Body copy",
		contentLength: 9,
		estimatedReadingMinutes: 1,
		capturedAt: new Date().toISOString(),
	};
}

function createAnalysisEnvelope(): CopilotAnalysisEnvelope {
	return {
		mode: "full",
		unavailableSections: [],
		result: {
			title: "Example",
			summary30sec: ["Short summary"],
			keyPoints: ["Point"],
			targetReaders: [],
			skippableSections: [],
			terms: [],
			todos: [],
			technicalCautions: [],
			readingValueScore: 4,
		},
	};
}

describe("SidePanelPage", () => {
	beforeEach(() => {
		useCopilotStore.setState({
			snapshot: null,
			availability: null,
			progress: { phase: "idle", message: "Ready" },
			result: null,
			error: null,
			theme: "light",
			autoOpen: false,
		});
	});

	it("renders unavailable mode guidance without summary history", () => {
		useCopilotStore.setState({
			snapshot: null,
			availability: {
				mode: "unavailable",
				reason: "Built-in AI APIs are not available in this environment.",
				ready: false,
				needsDownload: false,
			},
			progress: { phase: "idle", message: "Ready" },
			result: null,
			error: null,
			theme: "light",
			autoOpen: false,
		});

		render(<SidePanelPage skipInitialization />);
		expect(screen.getByText("Built-in AI unavailable")).toBeInTheDocument();
		expect(
			screen.getByRole("button", { name: /analyze/i }),
		).toBeInTheDocument();
		expect(screen.queryByLabelText("Search History")).not.toBeInTheDocument();
		expect(screen.queryByText("Summary History")).not.toBeInTheDocument();
	});

	it("omits the product title and local AI subtitle from the screen chrome", () => {
		render(<SidePanelPage skipInitialization />);

		expect(
			screen.queryByText("Universal Page Copilot"),
		).not.toBeInTheDocument();
		expect(
			screen.queryByText("Local AI reading copilot"),
		).not.toBeInTheDocument();
	});

	it("uses the provided snapshot for overlay mode and starts analysis automatically", async () => {
		const initialize = vi.fn().mockResolvedValue(undefined);
		const analyze = vi.fn().mockResolvedValue(undefined);
		const setAutoOpen = vi.fn().mockResolvedValue(undefined);
		const toggleTheme = vi.fn().mockResolvedValue(undefined);
		const copyMarkdown = vi.fn().mockResolvedValue(null);
		const chromeTabsQuery = vi.fn();
		const runtimeSendMessage = vi.fn();
		const onClose = vi.fn();
		const snapshot: PageSnapshot = {
			url: "https://example.com/article",
			title: "Example",
			metaDescription: "",
			h1: "Example",
			h2s: [],
			siteType: "generic",
			content: "Body copy",
			contentLength: 9,
			estimatedReadingMinutes: 1,
			capturedAt: new Date().toISOString(),
		};

		vi.stubGlobal("chrome", {
			tabs: {
				query: chromeTabsQuery,
			},
			runtime: {
				sendMessage: runtimeSendMessage,
			},
		});

		useCopilotStore.setState({
			initialize,
			analyze,
			setAutoOpen,
			toggleTheme,
			copyMarkdown,
		});

		const view = render(
			<SidePanelPage
				initialSnapshot={snapshot}
				autoAnalyze
				showAutoOpenToggle={false}
				onClose={onClose}
			/>,
		);

		await waitFor(() => expect(initialize).toHaveBeenCalledTimes(1));
		await waitFor(() =>
			expect(useCopilotStore.getState().snapshot).toEqual(snapshot),
		);
		await waitFor(() => expect(analyze).toHaveBeenCalledTimes(1));
		expect(chromeTabsQuery).not.toHaveBeenCalled();
		expect(runtimeSendMessage).not.toHaveBeenCalled();
		expect(
			within(view.container).queryByRole("button", { name: /auto-open/i }),
		).not.toBeInTheDocument();
		expect(
			within(view.container).getByRole("button", { name: /close copilot/i }),
		).toBeInTheDocument();
	});

	it("renders analysis diagnostics when an AI error includes details", () => {
		useCopilotStore.setState({
			snapshot: null,
			availability: null,
			progress: { phase: "error", message: "Analysis failed" },
			result: null,
			error: {
				code: "AI_ANALYSIS_FAILED",
				message: "Prompt API input exceeded the session context window.",
				details: [
					"API: Prompt API (LanguageModel)",
					"Error name: QuotaExceededError",
					"Requested tokens: 42000",
				],
			},
			theme: "light",
			autoOpen: false,
		});

		render(<SidePanelPage skipInitialization />);

		expect(screen.getAllByText(/AI_ANALYSIS_FAILED/).length).toBeGreaterThan(0);
		expect(
			screen.getAllByText(
				/Prompt API input exceeded the session context window\./,
			).length,
		).toBeGreaterThan(0);
		expect(
			screen.getAllByText("API: Prompt API (LanguageModel)").length,
		).toBeGreaterThan(0);
		expect(
			screen.getAllByText("Error name: QuotaExceededError").length,
		).toBeGreaterThan(0);
		expect(
			screen.getAllByText("Requested tokens: 42000").length,
		).toBeGreaterThan(0);
	});

	it("disables analysis actions and surfaces progress while analysis is running", () => {
		useCopilotStore.setState({
			snapshot: createSnapshot(),
			availability: null,
			progress: {
				phase: "analyzing",
				message: "Extracting grounded notes 1/2",
			},
			result: null,
			error: null,
			theme: "light",
			autoOpen: false,
		});

		const view = render(<SidePanelPage skipInitialization />);

		expect(
			within(view.container).getByRole("button", { name: /analyzing/i }),
		).toBeDisabled();
		const progressStatus = within(view.container).getByRole("status");
		expect(
			within(progressStatus).getByText("Analyzing page"),
		).toBeInTheDocument();
		expect(
			within(progressStatus).getByText("Extracting grounded notes 1/2"),
		).toBeInTheDocument();
		expect(
			within(view.container).getAllByText("Extracting grounded notes 1/2"),
		).toHaveLength(1);
	});

	it("confirms when markdown copy completes", async () => {
		const copyMarkdown = vi.fn().mockResolvedValue("# Example");
		useCopilotStore.setState({
			snapshot: createSnapshot(),
			availability: null,
			progress: { phase: "complete", message: "Analysis complete" },
			result: createAnalysisEnvelope(),
			error: null,
			theme: "light",
			autoOpen: false,
			copyMarkdown,
		});

		const view = render(<SidePanelPage skipInitialization />);

		fireEvent.click(
			within(view.container).getByRole("button", { name: /copy markdown/i }),
		);

		await waitFor(() => expect(copyMarkdown).toHaveBeenCalledTimes(1));
		expect(
			within(view.container).getByRole("button", { name: /copied/i }),
		).toBeInTheDocument();
	});

	it("shows copy failure feedback when markdown copy rejects", async () => {
		const copyMarkdown = vi
			.fn()
			.mockRejectedValue(new Error("Clipboard write failed"));
		useCopilotStore.setState({
			snapshot: createSnapshot(),
			availability: null,
			progress: { phase: "complete", message: "Analysis complete" },
			result: createAnalysisEnvelope(),
			error: null,
			theme: "light",
			autoOpen: false,
			copyMarkdown,
		});

		const view = render(<SidePanelPage skipInitialization />);

		fireEvent.click(
			within(view.container).getByRole("button", { name: /copy markdown/i }),
		);

		await waitFor(() => expect(copyMarkdown).toHaveBeenCalledTimes(1));
		expect(
			within(view.container).getByRole("button", { name: /copy failed/i }),
		).toBeInTheDocument();
	});

	it("resets copy feedback when a new analysis starts", async () => {
		const copyMarkdown = vi.fn().mockResolvedValue("# Example");
		useCopilotStore.setState({
			snapshot: createSnapshot(),
			availability: null,
			progress: { phase: "complete", message: "Analysis complete" },
			result: createAnalysisEnvelope(),
			error: null,
			theme: "light",
			autoOpen: false,
			copyMarkdown,
		});

		const view = render(<SidePanelPage skipInitialization />);

		fireEvent.click(
			within(view.container).getByRole("button", { name: /copy markdown/i }),
		);

		await waitFor(() =>
			expect(
				within(view.container).getByRole("button", { name: /copied/i }),
			).toBeInTheDocument(),
		);

		act(() => {
			useCopilotStore.setState({
				progress: {
					phase: "analyzing",
					message: "Extracting grounded notes 1/2",
				},
			});
		});

		await waitFor(() =>
			expect(
				within(view.container).getByRole("button", { name: /copy markdown/i }),
			).toBeDisabled(),
		);
	});
});
