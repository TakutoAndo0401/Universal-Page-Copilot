import { describe, expect, it } from "vitest";

describe("workspace smoke test", () => {
	it("runs vitest in the extension workspace", () => {
		expect(true).toBe(true);
	});
});
