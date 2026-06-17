import { describe, expect, it } from "vitest";

import { normalizePageText } from "./text";

describe("normalizePageText", () => {
	it("collapses whitespace and trims", () => {
		expect(normalizePageText("  hello   world  \n\n\n test ")).toBe(
			"hello world\n\ntest",
		);
	});

	it("truncates long text", () => {
		const text = "a".repeat(16010);
		expect(normalizePageText(text).length).toBe(16000);
	});
});
