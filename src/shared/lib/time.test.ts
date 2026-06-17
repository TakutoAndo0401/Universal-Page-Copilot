import { describe, expect, it } from "vitest";

import { estimateReadingMinutes } from "./time";

describe("estimateReadingMinutes", () => {
	it("returns zero for empty content", () => {
		expect(estimateReadingMinutes(0)).toBe(0);
	});

	it("returns at least one minute for non-empty content", () => {
		expect(estimateReadingMinutes(1)).toBe(1);
	});
});
