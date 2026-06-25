import type { ButtonHTMLAttributes } from "react";

import { cn } from "../lib/utils";

export function Button({
	className,
	type = "button",
	...props
}: ButtonHTMLAttributes<HTMLButtonElement>) {
	return (
		<button
			type={type}
			className={cn(
				"inline-flex cursor-pointer items-center justify-center rounded-xl border border-transparent bg-[var(--primary)] px-3 py-2 text-sm font-semibold text-[var(--primary-foreground)] transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50",
				className,
			)}
			{...props}
		/>
	);
}
