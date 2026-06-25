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

	it("keeps the site-specific article root instead of a longer page shell", () => {
		document.body.innerHTML = `
      <div class="znc">
        <article>
          <h1>cp article</h1>
          <p>cp <code>&lt;src&gt;</code> <code>&lt;dest&gt;</code> copies a file.</p>
          <p>reflink can avoid copying data blocks immediately.</p>
        </article>
        <section>Discussion</section>
        <footer>Zennについて 利用規約 プライバシーポリシー</footer>
      </div>
    `;

		const snapshot = extractPageSnapshot(
			document,
			"https://zenn.dev/team/articles/copilot",
		);

		expect(snapshot.content).toContain("reflink can avoid copying");
		expect(snapshot.content).not.toContain("Discussion");
		expect(snapshot.content).not.toContain("利用規約");
	});

	it("prefers the Zenn article body over metadata in the article shell", () => {
		document.body.innerHTML = `
      <article>
        <h1>Published title</h1>
        <p>Author profile, likes, tags, and social actions.</p>
        <div class="znc">
          <p>The implementation notes start here.</p>
          <p>Use the body root for stable grounded summaries.</p>
        </div>
      </article>
    `;

		const snapshot = extractPageSnapshot(
			document,
			"https://zenn.dev/team/articles/copilot",
		);

		expect(snapshot.content).toContain("implementation notes");
		expect(snapshot.content).not.toContain("Author profile");
	});

	it("keeps a GitHub pull request body even when the page shell is longer", () => {
		document.body.innerHTML = `
      <main>
        <h1>Fix infinite loop</h1>
        <nav>${"Repository navigation ".repeat(40)}</nav>
        <div class="comment-body js-comment-body markdown-body">
          Fixes #63580
        </div>
        <section>${"Review chrome and sidebar content ".repeat(80)}</section>
      </main>
    `;

		const snapshot = extractPageSnapshot(
			document,
			"https://github.com/microsoft/TypeScript/pull/63581",
		);

		expect(snapshot.content).toContain("Fixes #63580");
		expect(snapshot.content).not.toContain("Review chrome");
	});
});
