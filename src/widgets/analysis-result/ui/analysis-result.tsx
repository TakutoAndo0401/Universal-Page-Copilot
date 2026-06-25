import { LoaderCircle } from "lucide-react";

import type {
	AiProgress,
	CopilotAnalysisEnvelope,
} from "../../../shared/types/copilot";
import { Button } from "../../../shared/ui/button";
import { Card } from "../../../shared/ui/card";

function compactItems(items: string[]) {
	return items.map((item) => item.trim()).filter(Boolean);
}

function SummarySection({ items }: { items: string[] }) {
	const visibleItems = compactItems(items);
	if (visibleItems.length === 0) {
		return null;
	}

	return (
		<section
			aria-label="30秒で理解"
			className="space-y-2 border-l-2 border-[var(--primary)] pl-3"
		>
			<h3 className="m-0 text-sm font-semibold">30秒で理解</h3>
			<div className="space-y-2 text-sm leading-6">
				{visibleItems.map((item) => (
					<p key={`summary-${item}`} className="m-0">
						{item}
					</p>
				))}
			</div>
		</section>
	);
}

function ListSection({
	title,
	items,
	ordered = false,
}: {
	title: string;
	items: string[];
	ordered?: boolean;
}) {
	const visibleItems = compactItems(items);
	if (visibleItems.length === 0) {
		return null;
	}

	const ListTag = ordered ? "ol" : "ul";

	return (
		<section aria-label={title} className="space-y-2">
			<h3 className="m-0 text-sm font-semibold">{title}</h3>
			<ListTag
				aria-label={title}
				className={`m-0 space-y-2 pl-5 text-sm leading-6 ${
					ordered ? "list-decimal" : "list-disc"
				}`}
			>
				{visibleItems.map((item) => (
					<li key={`${title}-${item}`}>{item}</li>
				))}
			</ListTag>
		</section>
	);
}

function TermsSection({
	terms,
}: {
	terms: CopilotAnalysisEnvelope["result"]["terms"];
}) {
	const visibleTerms = terms
		.map((term) => ({
			term: term.term.trim(),
			explanation: term.explanation.trim(),
		}))
		.filter((term) => term.term.length > 0 && term.explanation.length > 0);
	if (visibleTerms.length === 0) {
		return null;
	}

	return (
		<section aria-label="用語解説" className="space-y-2">
			<h3 className="m-0 text-sm font-semibold">用語解説</h3>
			<dl className="m-0 space-y-3 text-sm leading-6">
				{visibleTerms.map((term) => (
					<div
						key={`${term.term}-${term.explanation}`}
						className="border-t border-[var(--border)] pt-2 first:border-t-0 first:pt-0"
					>
						<dt className="font-semibold">{term.term}</dt>
						<dd className="m-0 text-[var(--muted-foreground)]">
							{term.explanation}
						</dd>
					</div>
				))}
			</dl>
		</section>
	);
}

export function AnalysisResult({
	result,
	progress,
	onLoadMore,
	isLoadingMore = false,
}: {
	result: CopilotAnalysisEnvelope | null;
	progress?: AiProgress | undefined;
	onLoadMore?: (() => void) | undefined;
	isLoadingMore?: boolean;
}) {
	if (!result) {
		if (
			progress &&
			[
				"checking",
				"downloading-model",
				"creating-session",
				"analyzing",
			].includes(progress.phase)
		) {
			return (
				<output className="block" aria-live="polite">
					<Card className="space-y-3">
						<div className="flex items-center gap-3">
							<LoaderCircle className="h-4 w-4 animate-spin text-[var(--primary)]" />
							<div className="space-y-1">
								<p className="m-0 text-sm font-semibold">Analyzing page</p>
								<p className="m-0 text-sm text-[var(--muted-foreground)]">
									{progress.message}
								</p>
							</div>
						</div>
						{typeof progress.value === "number" ? (
							<div className="h-2 overflow-hidden rounded-full bg-[var(--muted)]">
								<div
									className="h-full rounded-full bg-[var(--primary)] transition-[width]"
									style={{ width: `${Math.round(progress.value * 100)}%` }}
								/>
							</div>
						) : null}
					</Card>
				</output>
			);
		}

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
					読む価値: {result.result.readingValueScore}/5
				</p>
				{result.coverage ? (
					<p className="m-0 text-xs text-[var(--muted-foreground)]">
						{result.coverage.analyzedChunkCount}/
						{result.coverage.totalChunkCount} chunks analyzed
					</p>
				) : null}
			</div>
			{result.warning ? (
				<div className="whitespace-pre-wrap text-sm text-[var(--muted-foreground)]">
					{result.warning}
				</div>
			) : null}
			<SummarySection items={result.result.summary30sec} />
			<ListSection title="要点" items={result.result.keyPoints} ordered />
			<TermsSection terms={result.result.terms} />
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
