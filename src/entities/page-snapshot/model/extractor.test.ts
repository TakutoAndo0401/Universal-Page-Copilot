import { describe, expect, it } from "vitest";

import { extractPageSnapshot } from "./extractor";

describe("extractPageSnapshot", () => {
	it("prefers site specific roots", () => {
		document.body.innerHTML = `
      <article>short</article>
      <div class="znc">
        <h1>Zenn title</h1>
        <p>${"Zenn content ".repeat(20)}</p>
      </div>
    `;

		const snapshot = extractPageSnapshot(
			document,
			"https://zenn.dev/team/articles/copilot",
		);
		expect(snapshot.siteType).toBe("zenn");
		expect(snapshot.content).toContain("Zenn content");
	});

	it("removes excluded nodes", () => {
		document.body.innerHTML = `
      <article>
        <p>Main body</p>
        <aside>ignore me</aside>
        <nav>skip me</nav>
      </article>
    `;

		const snapshot = extractPageSnapshot(document, "https://example.com/post");
		expect(snapshot.content).toContain("Main body");
		expect(snapshot.content).not.toContain("ignore me");
		expect(snapshot.content).not.toContain("skip me");
	});
});
