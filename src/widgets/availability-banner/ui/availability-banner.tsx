import { Bot, TriangleAlert } from "lucide-react";

import type { AiAvailability } from "../../../shared/types/copilot";
import { Card } from "../../../shared/ui/card";

export function AvailabilityBanner({
	availability,
}: {
	availability: AiAvailability | null;
}) {
	if (!availability) {
		return null;
	}

	const isUnavailable = availability.mode === "unavailable";
	return (
		<Card className={isUnavailable ? "border-[var(--warning)]" : ""}>
			<div className="flex items-start gap-3">
				{isUnavailable ? (
					<TriangleAlert className="mt-0.5 h-4 w-4" />
				) : (
					<Bot className="mt-0.5 h-4 w-4" />
				)}
				<div className="space-y-1">
					<p className="m-0 text-sm font-semibold">
						{isUnavailable
							? "Built-in AI unavailable"
							: availability.mode === "limited"
								? "Limited AI mode"
								: "Built-in AI ready"}
					</p>
					<p className="m-0 text-sm text-[var(--muted-foreground)]">
						{availability.reason}
					</p>
					{isUnavailable ? (
						<p className="m-0 text-xs text-[var(--muted-foreground)]">
							Enable Chrome Built-in AI / Gemini Nano in a supported Chrome
							build, then reopen the panel.
						</p>
					) : null}
				</div>
			</div>
		</Card>
	);
}
