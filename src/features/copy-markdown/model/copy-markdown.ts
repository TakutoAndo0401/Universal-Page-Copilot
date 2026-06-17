import { formatResultAsMarkdown } from "../../../shared/lib/markdown";
import type {
	CopilotAnalysisEnvelope,
	PageSnapshot,
} from "../../../shared/types/copilot";

export async function copyAnalysisMarkdown(
	snapshot: PageSnapshot,
	envelope: CopilotAnalysisEnvelope,
): Promise<string> {
	const markdown = formatResultAsMarkdown({ snapshot, envelope });
	if (navigator.clipboard?.writeText) {
		await navigator.clipboard.writeText(markdown);
	}
	return markdown;
}
