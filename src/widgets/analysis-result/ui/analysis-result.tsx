import ReactMarkdown from "react-markdown";

import type { CopilotAnalysisEnvelope } from "../../../shared/types/copilot";
import { Card } from "../../../shared/ui/card";

function ListSection({ title, items }: { title: string; items: string[] }) {
	if (items.length === 0) {
		return null;
	}

	return (
		<section className="space-y-2">
			<h3 className="m-0 text-sm font-semibold">{title}</h3>
			<ul className="m-0 list-disc space-y-1 pl-5 text-sm">
				{items.map((item) => (
					<li key={`${title}-${item}`}>{item}</li>
				))}
			</ul>
		</section>
	);
}

export function AnalysisResult({
	result,
}: { result: CopilotAnalysisEnvelope | null }) {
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
			</div>
			{result.warning ? (
				<div className="prose prose-sm max-w-none text-[var(--muted-foreground)]">
					<ReactMarkdown>{result.warning}</ReactMarkdown>
				</div>
			) : null}
			<ListSection title="30秒で理解" items={result.result.summary30sec} />
			<ListSection title="要点" items={result.result.keyPoints} />
			<ListSection title="読むべき人" items={result.result.targetReaders} />
			<ListSection
				title="スキップしてよい部分"
				items={result.result.skippableSections}
			/>
			<ListSection title="TODO" items={result.result.todos} />
			<ListSection
				title="技術的注意点"
				items={result.result.technicalCautions}
			/>
			{result.result.terms.length > 0 ? (
				<section className="space-y-2">
					<h3 className="m-0 text-sm font-semibold">用語解説</h3>
					<ul className="m-0 list-disc space-y-1 pl-5 text-sm">
						{result.result.terms.map((term) => (
							<li key={term.term}>
								<strong>{term.term}</strong>: {term.explanation}
							</li>
						))}
					</ul>
				</section>
			) : null}
		</Card>
	);
}
