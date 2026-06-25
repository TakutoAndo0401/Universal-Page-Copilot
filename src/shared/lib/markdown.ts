import type { CopilotAnalysisEnvelope, PageSnapshot } from "../types/copilot";

type FormatMarkdownInput = {
	envelope: CopilotAnalysisEnvelope;
	snapshot: PageSnapshot;
};

function escapeMarkdownText(input: string): string {
	return input
		.replaceAll("&", "&amp;")
		.replaceAll("<", "&lt;")
		.replaceAll(">", "&gt;");
}

function renderBulletSection(title: string, items: string[]): string {
	if (items.length === 0) {
		return "";
	}

	const body = items.map((item) => `- ${escapeMarkdownText(item)}`).join("\n");
	return `## ${title}\n${body}\n`;
}

function renderTerms(
	items: CopilotAnalysisEnvelope["result"]["terms"],
): string {
	if (items.length === 0) {
		return "";
	}

	const body = items
		.map(
			(item) =>
				`- **${escapeMarkdownText(item.term)}**: ${escapeMarkdownText(item.explanation)}`,
		)
		.join("\n");
	return `## Terms\n${body}\n`;
}

export function formatResultAsMarkdown({
	envelope,
	snapshot,
}: FormatMarkdownInput): string {
	const sections = [
		`# ${escapeMarkdownText(snapshot.title)}`,
		"",
		`- URL: ${snapshot.url}`,
		`- Mode: ${envelope.mode}`,
		`- Reading value score: ${envelope.result.readingValueScore}/5`,
		`- Generated at: ${new Date().toISOString()}`,
		"",
		renderBulletSection("30-Second Summary", envelope.result.summary30sec),
		renderBulletSection("Key Points", envelope.result.keyPoints),
		renderBulletSection("Best For", envelope.result.targetReaders),
		renderBulletSection(
			"Skippable Sections",
			envelope.result.skippableSections,
		),
		renderTerms(envelope.result.terms),
		renderBulletSection("TODOs", envelope.result.todos),
		renderBulletSection(
			"Technical Cautions",
			envelope.result.technicalCautions,
		),
	];

	return sections.filter(Boolean).join("\n").trim();
}
