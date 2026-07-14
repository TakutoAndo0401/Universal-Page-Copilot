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
							? "LiteRT-LM unavailable"
							: availability.mode === "limited"
								? "Local limited mode"
								: "LiteRT-LM ready"}
					</p>
					<p className="m-0 text-sm text-[var(--muted-foreground)]">
						{availability.reason}
					</p>
					{isUnavailable ? (
						<p className="m-0 text-xs text-[var(--muted-foreground)]">
							Use a Chrome version with WebGPU enabled, then reopen the panel.
						</p>
					) : null}
				</div>
			</div>
		</Card>
	);
}
