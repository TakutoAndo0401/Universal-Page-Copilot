import type { HTMLAttributes } from "react";

import { cn } from "../lib/utils";

export function Card({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
	return (
		<div
			className={cn(
				"rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4 text-[var(--card-foreground)]",
				className,
			)}
			{...props}
		/>
	);
}
