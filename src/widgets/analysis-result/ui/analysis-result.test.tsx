import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { CopilotAnalysisEnvelope } from "../../../shared/types/copilot";

import { AnalysisResult } from "./analysis-result";

afterEach(() => {
	cleanup();
});

describe("AnalysisResult", () => {
	it("shows progress instead of an empty placeholder while analysis is running", () => {
		render(
			<AnalysisResult
				result={null}
				progress={{
					phase: "analyzing",
					message: "Extracting grounded notes 1/2",
				}}
			/>,
		);

		expect(screen.getByText("Analyzing page")).toBeInTheDocument();
		expect(
			screen.getByText("Extracting grounded notes 1/2"),
		).toBeInTheDocument();
		expect(
			screen.queryByText(
				"Run analysis to generate a summary in the side panel.",
			),
		).not.toBeInTheDocument();
	});

	it("does not show evidence controls and exposes more coverage action", () => {
		const onLoadMore = vi.fn();
		const envelope: CopilotAnalysisEnvelope = {
			mode: "full",
			unavailableSections: [],
			result: {
				title: "Example Post",
				summary30sec: ["Short summary"],
				keyPoints: ["Point A"],
				targetReaders: [],
				skippableSections: [],
				terms: [],
				todos: [],
				technicalCautions: [],
				readingValueScore: 4,
			},
			evidence: {
				summary30sec: [
					{
						text: "Short summary",
						evidence: [
							{ chunkId: "chunk-1", excerpt: "Exact supporting quote." },
						],
					},
				],
				keyPoints: [
					{
						text: "Point A",
						evidence: [{ chunkId: "chunk-1", excerpt: "Point evidence." }],
					},
				],
				targetReaders: [],
				skippableSections: [],
				todos: [],
				technicalCautions: [],
				terms: [],
			},
			coverage: {
				analyzedChunkCount: 2,
				totalChunkCount: 5,
				analyzedCharacterCount: 4000,
				totalCharacterCount: 9000,
				hasMore: true,
			},
			warning: "Partial coverage with **plain markdown markers**",
		};

		render(
			<AnalysisResult
				result={envelope}
				onLoadMore={onLoadMore}
				isLoadingMore={false}
			/>,
		);

		expect(screen.getByText(/2\/5 chunks analyzed/)).toBeInTheDocument();
		expect(
			screen.getByText("Partial coverage with **plain markdown markers**"),
		).toBeInTheDocument();
		expect(
			screen.queryByRole("button", { name: /show evidence/i }),
		).not.toBeInTheDocument();
		expect(
			screen.queryByText("Exact supporting quote."),
		).not.toBeInTheDocument();
		fireEvent.click(screen.getByRole("button", { name: /more/i }));
		expect(onLoadMore).toHaveBeenCalledTimes(1);
	});

	it("omits removed sections and renders remaining content with section-specific structure", () => {
		const envelope: CopilotAnalysisEnvelope = {
			mode: "full",
			unavailableSections: [],
			result: {
				title: "Example Post",
				summary30sec: ["Short summary", ""],
				keyPoints: ["Point A", "Point B"],
				targetReaders: ["Frontend engineers"],
				skippableSections: ["Intro recap"],
				terms: [
					{
						term: "Rollout",
						explanation: "段階的に機能を公開すること。",
					},
				],
				todos: ["Verify release notes"],
				technicalCautions: ["Validate claims"],
				readingValueScore: 4,
			},
		};

		render(<AnalysisResult result={envelope} />);

		expect(
			screen.queryByRole("heading", { name: "読むべき人" }),
		).not.toBeInTheDocument();
		expect(
			screen.queryByRole("heading", { name: "技術的注意点" }),
		).not.toBeInTheDocument();
		expect(
			screen.queryByRole("heading", { name: "スキップしてよい部分" }),
		).not.toBeInTheDocument();
		expect(
			screen.queryByRole("heading", { name: "TODO" }),
		).not.toBeInTheDocument();
		expect(screen.queryByText("Frontend engineers")).not.toBeInTheDocument();
		expect(screen.queryByText("Validate claims")).not.toBeInTheDocument();
		expect(screen.queryByText("Intro recap")).not.toBeInTheDocument();
		expect(screen.queryByText("Verify release notes")).not.toBeInTheDocument();

		const summarySection = screen.getByRole("region", { name: "30秒で理解" });
		expect(summarySection.querySelectorAll("p")).toHaveLength(1);
		expect(summarySection).toHaveTextContent("Short summary");

		expect(screen.getByRole("list", { name: "要点" })).toBeInTheDocument();
		expect(screen.getByText("Rollout").tagName).toBe("DT");
		expect(screen.getByText("段階的に機能を公開すること。").tagName).toBe("DD");
	});
});
