import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import type { CopilotAnalysisEnvelope } from "../../../shared/types/copilot";

import { AnalysisResult } from "./analysis-result";

describe("AnalysisResult", () => {
	it("reveals evidence on demand and exposes more coverage action", () => {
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
			warning: "Partial coverage",
		};

		render(
			<AnalysisResult
				result={envelope}
				onLoadMore={onLoadMore}
				isLoadingMore={false}
			/>,
		);

		expect(screen.getByText(/2\/5 chunks analyzed/)).toBeInTheDocument();
		const evidenceButton = screen.getAllByRole("button", {
			name: /show evidence/i,
		})[0];
		expect(evidenceButton).toBeDefined();
		if (!evidenceButton) {
			throw new Error("Evidence button was not rendered");
		}
		fireEvent.click(evidenceButton);
		expect(screen.getByText("Exact supporting quote.")).toBeInTheDocument();
		fireEvent.click(screen.getByRole("button", { name: /more/i }));
		expect(onLoadMore).toHaveBeenCalledTimes(1);
	});
});
