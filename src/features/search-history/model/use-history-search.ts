import { useMemo } from "react";

import type { HistoryRecord } from "../../../shared/types/copilot";

export function useHistorySearch(
	history: HistoryRecord[],
	query: string,
): HistoryRecord[] {
	return useMemo(() => {
		const normalized = query.trim().toLowerCase();
		if (!normalized) {
			return history;
		}

		return history.filter((item) =>
			[item.title, item.summary, item.url].some((value) =>
				value.toLowerCase().includes(normalized),
			),
		);
	}, [history, query]);
}
