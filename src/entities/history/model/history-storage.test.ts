import { describe, expect, it } from "vitest";

import { loadHistory, saveHistoryRecord } from "./history-storage";

describe("history storage", () => {
	it("trims history to twenty items", async () => {
		for (let index = 0; index < 22; index += 1) {
			await saveHistoryRecord({
				id: `id-${index}`,
				url: `https://example.com/${index}`,
				title: `Title ${index}`,
				summary: `Summary ${index}`,
				createdAt: new Date().toISOString(),
				readingValueScore: 3,
				siteType: "generic",
			});
		}

		const history = await loadHistory();
		expect(history).toHaveLength(20);
		expect(history[0]?.id).toBe("id-21");
	});
});
