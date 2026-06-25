import { Clock3, Globe } from "lucide-react";

import type { PageSnapshot } from "../../../shared/types/copilot";
import { Badge } from "../../../shared/ui/badge";
import { Card } from "../../../shared/ui/card";

export function PageSnapshotSummary({
	snapshot,
}: {
	snapshot: PageSnapshot | null;
}) {
	if (!snapshot) {
		return (
			<Card>
				<p className="m-0 text-sm text-[var(--muted-foreground)]">
					Open a supported page to capture its content.
				</p>
			</Card>
		);
	}

	return (
		<Card className="space-y-3">
			<div className="space-y-1">
				<p className="m-0 text-xs uppercase tracking-[0.18em] text-[var(--muted-foreground)]">
					Current Page
				</p>
				<h1 className="m-0 text-lg font-semibold">{snapshot.title}</h1>
				<p className="m-0 break-all text-xs text-[var(--muted-foreground)]">
					{snapshot.url}
				</p>
			</div>
			<div className="flex flex-wrap gap-2">
				<Badge>
					<Globe className="mr-1 h-3 w-3" />
					{snapshot.siteType}
				</Badge>
				<Badge>
					<Clock3 className="mr-1 h-3 w-3" />
					{snapshot.estimatedReadingMinutes} min read
				</Badge>
			</div>
			{snapshot.metaDescription ? (
				<p className="m-0 text-sm text-[var(--muted-foreground)]">
					{snapshot.metaDescription}
				</p>
			) : null}
		</Card>
	);
}
