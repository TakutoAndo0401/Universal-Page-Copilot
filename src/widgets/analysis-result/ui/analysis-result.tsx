import { ChevronDown, ChevronUp } from "lucide-react";
import { useState } from "react";
import ReactMarkdown from "react-markdown";

import type { CopilotAnalysisEnvelope } from "../../../shared/types/copilot";
import { Button } from "../../../shared/ui/button";
import { Card } from "../../../shared/ui/card";

function ListSection({
	title,
	items,
	evidence,
}: {
	title: string;
	items: string[];
	evidence?: { evidence: { chunkId: string; excerpt: string }[] }[];
}) {
	const [expanded, setExpanded] = useState(false);
	if (items.length === 0) {
		return null;
	}

	const hasEvidence =
		evidence?.some((item) => item.evidence.length > 0) ?? false;

	return (
		<section className="space-y-2">
			<div className="flex items-center justify-between gap-3">
				<h3 className="m-0 text-sm font-semibold">{title}</h3>
				{hasEvidence ? (
					<Button
						className="bg-[var(--accent)] px-2 py-1 text-xs text-[var(--accent-foreground)]"
						onClick={() => setExpanded((value) => !value)}
					>
						{expanded ? (
							<ChevronUp className="mr-1 h-3 w-3" />
						) : (
							<ChevronDown className="mr-1 h-3 w-3" />
						)}
						{expanded ? "Hide evidence" : "Show evidence"}
					</Button>
				) : null}
			</div>
			<ul className="m-0 list-disc space-y-1 pl-5 text-sm">
				{items.map((item, index) => (
					<li key={`${title}-${item}`}>
						{item}
						{expanded && evidence?.[index]?.evidence.length ? (
							<div className="mt-1 space-y-1 text-xs text-[var(--muted-foreground)]">
								{evidence[index].evidence.map((entry) => (
									<p key={`${entry.chunkId}-${entry.excerpt}`} className="m-0">
										{entry.excerpt}
									</p>
								))}
							</div>
						) : null}
					</li>
				))}
			</ul>
		</section>
	);
}

export function AnalysisResult({
	result,
	onLoadMore,
	isLoadingMore = false,
}: {
	result: CopilotAnalysisEnvelope | null;
	onLoadMore?: (() => void) | undefined;
	isLoadingMore?: boolean;
}) {
	if (!result) {
		return (
			<Card>
				<p className="m-0 text-sm text-[var(--muted-foreground)]">
					Run analysis to generate a summary in the side panel.
				</p>
			</Card>
		);
	}

	return (
		<Card className="space-y-4">
			<div className="space-y-1">
				<p className="m-0 text-xs uppercase tracking-[0.18em] text-[var(--muted-foreground)]">
					Analysis
				</p>
				<h2 className="m-0 text-base font-semibold">{result.result.title}</h2>
				<p className="m-0 text-sm text-[var(--muted-foreground)]">
					Mode: {result.mode} · Reading value: {result.result.readingValueScore}
					/5
				</p>
				{result.coverage ? (
					<p className="m-0 text-xs text-[var(--muted-foreground)]">
						{result.coverage.analyzedChunkCount}/
						{result.coverage.totalChunkCount} chunks analyzed
					</p>
				) : null}
			</div>
			{result.warning ? (
				<div className="prose prose-sm max-w-none text-[var(--muted-foreground)]">
					<ReactMarkdown>{result.warning}</ReactMarkdown>
				</div>
			) : null}
			<ListSection
				title="30秒で理解"
				items={result.result.summary30sec}
				evidence={result.evidence?.summary30sec}
			/>
			<ListSection
				title="要点"
				items={result.result.keyPoints}
				evidence={result.evidence?.keyPoints}
			/>
			<ListSection
				title="読むべき人"
				items={result.result.targetReaders}
				evidence={result.evidence?.targetReaders}
			/>
			<ListSection
				title="スキップしてよい部分"
				items={result.result.skippableSections}
				evidence={result.evidence?.skippableSections}
			/>
			<ListSection
				title="TODO"
				items={result.result.todos}
				evidence={result.evidence?.todos}
			/>
			<ListSection
				title="技術的注意点"
				items={result.result.technicalCautions}
				evidence={result.evidence?.technicalCautions}
			/>
			{result.result.terms.length > 0 ? (
				<ListSection
					title="用語解説"
					items={result.result.terms.map(
						(term) => `${term.term}: ${term.explanation}`,
					)}
					evidence={result.evidence?.terms.map((term) => ({
						evidence: term.evidence,
					}))}
				/>
			) : null}
			{result.coverage?.hasMore && onLoadMore ? (
				<div className="pt-2">
					<Button onClick={() => onLoadMore()} disabled={isLoadingMore}>
						More
					</Button>
				</div>
			) : null}
		</Card>
	);
}
