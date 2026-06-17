import { describe, expect, it } from "vitest";

import { detectSiteType } from "./site-type";

describe("detectSiteType", () => {
	it("detects known article sites", () => {
		expect(detectSiteType("https://zenn.dev/foo/articles/bar")).toBe("zenn");
		expect(detectSiteType("https://qiita.com/foo/items/bar")).toBe("qiita");
		expect(detectSiteType("https://note.com/foo/n/bar")).toBe("note");
	});

	it("detects github readmes and pull requests", () => {
		expect(detectSiteType("https://github.com/octo/repo")).toBe(
			"github-readme",
		);
		expect(detectSiteType("https://github.com/octo/repo/pull/42")).toBe(
			"github-pr",
		);
	});

	it("falls back to generic", () => {
		expect(detectSiteType("https://example.com/blog/post")).toBe("generic");
	});
});
