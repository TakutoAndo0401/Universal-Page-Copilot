import {
	AUTO_OPEN_STORAGE_KEY,
	getFromStorage,
	setInStorage,
} from "../../shared/lib/chrome";
import {
	GetAutoOpenMessageSchema,
	GetPageSnapshotMessageSchema,
	SetAutoOpenMessageSchema,
} from "../../shared/types/messages";
import { openSidePanelForTab } from "./open-side-panel";

async function resolveTabId(tabId?: number): Promise<number | null> {
	if (tabId) {
		return tabId;
	}

	const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
	return tab?.id ?? null;
}

async function maybeAutoOpen(tabId?: number) {
	const enabled = await getFromStorage<boolean>(AUTO_OPEN_STORAGE_KEY, false);
	if (!enabled || !tabId) {
		return;
	}

	const tab = await chrome.tabs.get(tabId);
	if (!tab.url?.startsWith("http")) {
		return;
	}

	await openSidePanelForTab(tabId);
}

chrome.runtime.onInstalled.addListener(() => {
	chrome.sidePanel
		.setPanelBehavior({ openPanelOnActionClick: true })
		.catch(() => undefined);
});

chrome.commands.onCommand.addListener(async (command) => {
	if (command !== "open-copilot-panel") {
		return;
	}

	const tabId = await resolveTabId();
	if (tabId) {
		await openSidePanelForTab(tabId);
	}
});

chrome.tabs.onActivated.addListener(async ({ tabId }) => {
	await maybeAutoOpen(tabId);
});

chrome.tabs.onUpdated.addListener(async (tabId, changeInfo) => {
	if (changeInfo.status === "complete") {
		await maybeAutoOpen(tabId);
	}
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
	const getSnapshot = GetPageSnapshotMessageSchema.safeParse(message);
	if (getSnapshot.success) {
		resolveTabId(getSnapshot.data.payload.tabId)
			.then(async (tabId) => {
				if (!tabId) {
					throw new Error("No active tab available.");
				}

				const snapshot = await chrome.tabs.sendMessage(tabId, getSnapshot.data);
				sendResponse(snapshot);
			})
			.catch((error) =>
				sendResponse({
					code: "PAGE_EXTRACTION_FAILED",
					message:
						error instanceof Error
							? error.message
							: "Failed to capture page snapshot",
				}),
			);
		return true;
	}

	const setAutoOpen = SetAutoOpenMessageSchema.safeParse(message);
	if (setAutoOpen.success) {
		setInStorage(AUTO_OPEN_STORAGE_KEY, setAutoOpen.data.payload.enabled)
			.then(() => sendResponse({ enabled: setAutoOpen.data.payload.enabled }))
			.catch((error) => sendResponse({ error: String(error) }));
		return true;
	}

	const getAutoOpen = GetAutoOpenMessageSchema.safeParse(message);
	if (getAutoOpen.success) {
		getFromStorage<boolean>(AUTO_OPEN_STORAGE_KEY, false)
			.then((enabled) => sendResponse({ enabled }))
			.catch((error) => sendResponse({ error: String(error) }));
		return true;
	}

	return false;
});
