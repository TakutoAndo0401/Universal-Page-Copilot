import { History } from "lucide-react";

import type { HistoryRecord } from "../../../shared/types/copilot";
import { Card } from "../../../shared/ui/card";

export function HistoryList({ history }: { history: HistoryRecord[] }) {
	return (
		<Card className="space-y-3">
			<div className="flex items-center gap-2">
				<History className="h-4 w-4" />
				<h2 className="m-0 text-sm font-semibold">Summary History</h2>
			</div>
			<div className="space-y-2">
				{history.length === 0 ? (
					<p className="m-0 text-sm text-[var(--muted-foreground)]">
						No analysis history yet.
					</p>
				) : (
					history.map((item) => (
						<div
							key={item.id}
							className="rounded-xl border border-[var(--border)] p-3"
						>
							<p className="m-0 text-sm font-medium">{item.title}</p>
							<p className="m-0 text-xs text-[var(--muted-foreground)]">
								{item.url}
							</p>
							<p className="mt-2 mb-0 text-sm text-[var(--muted-foreground)]">
								{item.summary || "No summary available."}
							</p>
						</div>
					))
				)}
			</div>
		</Card>
	);
}
