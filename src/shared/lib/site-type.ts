import type { SiteType } from "../types/copilot";

export function detectSiteType(url: string): SiteType {
	const target = new URL(url);
	const hostname = target.hostname.replace(/^www\./, "");
	const pathname = target.pathname;

	if (hostname === "zenn.dev") {
		return "zenn";
	}

	if (hostname === "qiita.com") {
		return "qiita";
	}

	if (hostname === "note.com") {
		return "note";
	}

	if (hostname === "medium.com" || hostname.endsWith(".medium.com")) {
		return "medium";
	}

	if (hostname === "github.com") {
		if (pathname.includes("/pull/")) {
			return "github-pr";
		}

		return "github-readme";
	}

	return "generic";
}
