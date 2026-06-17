import { detectSiteType } from "../../../shared/lib/site-type";
import { cleanTextList, normalizePageText } from "../../../shared/lib/text";
import { estimateReadingMinutes } from "../../../shared/lib/time";
import {
	type PageSnapshot,
	PageSnapshotSchema,
	type SiteType,
} from "../../../shared/types/copilot";

const EXCLUDED_SELECTORS = [
	"script",
	"style",
	"nav",
	"header",
	"footer",
	"aside",
	"iframe",
	"noscript",
];
const ROOT_PRIORITY = [
	"article",
	"main",
	'[role="main"]',
	".markdown-body",
	".znc",
	".it-MdContent",
	"body",
];

function rootCandidates(siteType: SiteType): string[] {
	const siteSpecific: Record<SiteType, string[]> = {
		zenn: [".znc", "article"],
		qiita: [".it-MdContent", "article"],
		"github-readme": [".markdown-body", "article"],
		"github-pr": [
			'[data-testid="issue-body"]',
			".comment-body",
			".js-comment-body",
			"article",
		],
		note: ["article", "main"],
		medium: ["article", "main"],
		generic: [],
	};

	return [...siteSpecific[siteType], ...ROOT_PRIORITY].filter(
		(selector, index, values) => values.indexOf(selector) === index,
	);
}

function extractRootText(root: Element | null): string {
	if (!root) {
		return "";
	}

	const clone = root.cloneNode(true) as HTMLElement;
	for (const element of clone.querySelectorAll(EXCLUDED_SELECTORS.join(","))) {
		element.remove();
	}
	return normalizePageText(clone.textContent ?? clone.innerText ?? "");
}

export function extractPageSnapshot(doc: Document, href: string): PageSnapshot {
	const siteType = detectSiteType(href);
	const candidates = rootCandidates(siteType)
		.map((selector) => extractRootText(doc.querySelector(selector)))
		.filter(Boolean);
	const content =
		candidates.sort((left, right) => right.length - left.length)[0] ??
		normalizePageText(doc.body?.innerText ?? doc.body?.textContent ?? "");

	const snapshot = {
		url: href,
		title:
			doc.title ||
			normalizePageText(doc.querySelector("h1")?.textContent ?? "") ||
			"Untitled page",
		metaDescription: normalizePageText(
			doc.querySelector('meta[name="description"]')?.getAttribute("content") ??
				"",
			400,
		),
		h1: normalizePageText(doc.querySelector("h1")?.textContent ?? "", 200),
		h2s: cleanTextList(
			Array.from(doc.querySelectorAll("h2"))
				.map((node) => node.textContent ?? "")
				.slice(0, 12),
		),
		siteType,
		content,
		contentLength: content.length,
		estimatedReadingMinutes: estimateReadingMinutes(content.length),
		capturedAt: new Date().toISOString(),
	};

	return PageSnapshotSchema.parse(snapshot);
}
