import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { useCopilotStore } from "../../../features/run-copilot-analysis/model/use-copilot-store";

import { SidePanelPage } from "./side-panel-page";

describe("SidePanelPage", () => {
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
});
