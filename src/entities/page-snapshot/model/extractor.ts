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
const PREFERRED_ROOT_LENGTH_RATIO = 0.5;

const SITE_SPECIFIC_ROOTS: Record<SiteType, string[]> = {
	zenn: [".znc article", ".znc", "article"],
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

function rootCandidates(siteType: SiteType): string[] {
	return [...SITE_SPECIFIC_ROOTS[siteType], ...ROOT_PRIORITY].filter(
		(selector, index, values) => values.indexOf(selector) === index,
	);
}

function selectRootContent(
	siteType: SiteType,
	candidates: Array<{ selector: string; text: string }>,
): string {
	const preferred = candidates.find((candidate) =>
		SITE_SPECIFIC_ROOTS[siteType].includes(candidate.selector),
	);
	if (preferred) {
		return preferred.text;
	}

	const longestCandidateLength = candidates.reduce(
		(longest, candidate) => Math.max(longest, candidate.text.length),
		0,
	);

	return (
		candidates.find(
			(candidate) =>
				candidate.text.length >=
				longestCandidateLength * PREFERRED_ROOT_LENGTH_RATIO,
		)?.text ??
		candidates[0]?.text ??
		""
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
	return normalizePageText(clone.innerText ?? clone.textContent ?? "");
}

export function extractPageSnapshot(doc: Document, href: string): PageSnapshot {
	const siteType = detectSiteType(href);
	const candidates = rootCandidates(siteType)
		.map((selector) => ({
			selector,
			text: extractRootText(doc.querySelector(selector)),
		}))
		.filter((candidate) => candidate.text.length > 0);
	const content =
		selectRootContent(siteType, candidates) ||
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
