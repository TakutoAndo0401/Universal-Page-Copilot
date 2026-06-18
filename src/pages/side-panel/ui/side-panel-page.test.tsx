import { render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useCopilotStore } from "../../../features/run-copilot-analysis/model/use-copilot-store";
import type { PageSnapshot } from "../../../shared/types/copilot";

import { SidePanelPage } from "./side-panel-page";

describe("SidePanelPage", () => {
	beforeEach(() => {
		useCopilotStore.setState({
			snapshot: null,
			availability: null,
			progress: { phase: "idle", message: "Ready" },
			result: null,
			history: [],
			query: "",
			error: null,
			theme: "light",
			autoOpen: false,
		});
	});

	it("renders unavailable mode guidance and history search", () => {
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
			history: [
				{
					id: "1",
					url: "https://example.com",
					title: "Example",
					summary: "Summary",
					createdAt: new Date().toISOString(),
					readingValueScore: 3,
					siteType: "generic",
				},
			],
			query: "",
			error: null,
			theme: "light",
			autoOpen: false,
		});

		render(<SidePanelPage skipInitialization />);
		expect(screen.getByText("Built-in AI unavailable")).toBeInTheDocument();
		expect(
			screen.getByRole("button", { name: /analyze/i }),
		).toBeInTheDocument();
		expect(screen.getByLabelText("Search History")).toBeInTheDocument();
	});

	it("uses the provided snapshot for overlay mode and starts analysis automatically", async () => {
		const initialize = vi.fn().mockResolvedValue(undefined);
		const analyze = vi.fn().mockResolvedValue(undefined);
		const setAutoOpen = vi.fn().mockResolvedValue(undefined);
		const toggleTheme = vi.fn().mockResolvedValue(undefined);
		const copyMarkdown = vi.fn().mockResolvedValue(null);
		const setQuery = vi.fn();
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
			setQuery,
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
			history: [],
			query: "",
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
});
