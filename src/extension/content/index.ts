import { extractPageSnapshot } from "../../entities/page-snapshot/model/extractor";
import { GetPageSnapshotMessageSchema } from "../../shared/types/messages";

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
	const parsed = GetPageSnapshotMessageSchema.safeParse(message);
	if (!parsed.success) {
		return false;
	}

	const snapshot = extractPageSnapshot(document, window.location.href);
	sendResponse(snapshot);
	return true;
});
