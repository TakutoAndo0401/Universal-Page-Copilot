import { extractPageSnapshot } from "../../entities/page-snapshot/model/extractor";
import {
	GetPageSnapshotMessageSchema,
	OpenOverlayAndAnalyzeMessageSchema,
} from "../../shared/types/messages";
import { openOverlay } from "./overlay-host";

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
	const parsed = GetPageSnapshotMessageSchema.safeParse(message);
	if (!parsed.success) {
		const openOverlayMessage =
			OpenOverlayAndAnalyzeMessageSchema.safeParse(message);
		if (!openOverlayMessage.success) {
			return false;
		}

		const snapshot = extractPageSnapshot(document, window.location.href);
		openOverlay(document, snapshot);
		sendResponse({ ok: true });
		return true;
	}

	const snapshot = extractPageSnapshot(document, window.location.href);
	sendResponse(snapshot);
	return true;
});
